import { GapsPanel } from './Gaps.js';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { DEMAND_TAGS, type DemandTag, type Exercise } from '@reprhythm/contracts';
import { renderPair } from '@reprhythm/mannequin';
import { api, ApiError } from '../api.js';
import { Chips, ErrorNote, MultiChips, Sheet, humanize } from '../ui.js';

// ---- Server shapes (apps/worker/src/routes/review.ts)

interface QueueItem {
  exercise: Exercise;
  status: string;
  flagged: boolean;
  priority: number;
  needsIndividualReview: boolean;
  individualReasons: string[];
  usableAfterApproval: string[];
}
interface QueueResponse {
  items: QueueItem[];
  nextOffset: number | null;
}
interface SummaryResponse {
  byStatus: { status: string; n: number; flagged: number | null }[];
}
interface BulkResponse {
  approved: string[];
  refused: { id: string; reason: string }[];
}

type SettingFilter = 'gym' | 'home' | 'all';

const PAGE = 20;
const BULK_MAX = 50;
const STRAINING: readonly string[] = ['heavy_bracing', 'breath_hold_risk', 'spinal_axial_loading', 'overhead_loading'];
const STATUS_ORDER = ['imported', 'draft', 'checked', 'approved', 'rejected', 'retired'];

const PROBLEM_TEXT: Record<string, string> = {
  missing_visual: 'a visual is added',
  missing_alt_text: 'start/finish text is added',
  missing_cues: 'at least 2 cues are added',
};

const equipmentText = (expr: Exercise['equipment']) =>
  expr.length === 0 ? 'Bodyweight' : expr.map((group) => group.map(humanize).join(' or ')).join(' + ');

const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);

const isConflict = (e: unknown) => e instanceof ApiError && e.status === 409;

// ---- Screen

export function ReviewScreen({ onBack }: { onBack?: () => void } = {}) {
  const [setting, setSetting] = useState<SettingFilter>('all');
  const [items, setItems] = useState<QueueItem[]>([]);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [summary, setSummary] = useState<SummaryResponse | null>(null);

  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirmBulk, setConfirmBulk] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkError, setBulkError] = useState<unknown>(null);
  const [bulkResult, setBulkResult] = useState<BulkResponse | null>(null);

  const [editing, setEditing] = useState<QueueItem | null>(null);
  const [rejecting, setRejecting] = useState<QueueItem | null>(null);
  /** Per-card messages (e.g. conflicts), keyed by exercise id. */
  const [notices, setNotices] = useState<Record<string, string>>({});

  const loadSummary = useCallback(async () => {
    try {
      setSummary(await api<SummaryResponse>('GET', '/review/summary'));
    } catch {
      // The summary is a nicety; the queue shows its own errors.
    }
  }, []);

  const loadPage = useCallback(
    async (offset: number) => {
      setLoading(true);
      setError(null);
      try {
        const q = new URLSearchParams({ status: 'pending', limit: String(PAGE), offset: String(offset) });
        if (setting !== 'all') q.set('setting', setting);
        const res = await api<QueueResponse>('GET', `/review/queue?${q.toString()}`);
        setItems((prev) => {
          if (offset === 0) return res.items;
          const seen = new Set(prev.map((i) => i.exercise.id));
          return [...prev, ...res.items.filter((i) => !seen.has(i.exercise.id))];
        });
        setNextOffset(res.nextOffset);
      } catch (e) {
        setError(e);
      } finally {
        setLoading(false);
      }
    },
    [setting],
  );

  const reloadAll = useCallback(() => {
    setSelected(new Set());
    void loadPage(0);
    void loadSummary();
  }, [loadPage, loadSummary]);

  useEffect(() => {
    reloadAll();
  }, [reloadAll]);

  const setNotice = (id: string, msg: string | null) =>
    setNotices((n) => {
      const next = { ...n };
      if (msg) next[id] = msg;
      else delete next[id];
      return next;
    });

  /** Re-fetch one record after a conflict or edit and swap it into the list. */
  const reloadItem = useCallback(async (id: string) => {
    try {
      const fresh = await api<QueueItem>('GET', `/review/exercises/${encodeURIComponent(id)}`);
      setItems((prev) => prev.map((i) => (i.exercise.id === id ? fresh : i)));
      setSelected((s) => {
        if (!s.has(id) || !fresh.needsIndividualReview) return s;
        const next = new Set(s);
        next.delete(id);
        return next;
      });
    } catch (e) {
      setNotice(id, `Couldn't reload: ${e instanceof Error ? e.message : String(e)}`);
    }
  }, []);

  const removeItem = (id: string) => {
    setItems((prev) => prev.filter((i) => i.exercise.id !== id));
    setSelected((s) => {
      const next = new Set(s);
      next.delete(id);
      return next;
    });
    setNotice(id, null);
  };

  const handleActionError = async (id: string, e: unknown) => {
    if (isConflict(e)) {
      setNotice(id, 'Someone changed this exercise since it was shown. The latest version is loaded below — please look again.');
      await reloadItem(id);
    } else {
      setNotice(id, e instanceof Error ? e.message : String(e));
    }
  };

  const decide = async (item: QueueItem, decision: 'approve' | 'reject', notes: string | null) => {
    const id = item.exercise.id;
    setNotice(id, null);
    try {
      await api('POST', `/review/exercises/${encodeURIComponent(id)}/decision`, { decision, version: item.exercise.version, notes });
      removeItem(id);
      void loadSummary();
      return true;
    } catch (e) {
      await handleActionError(id, e);
      return false;
    }
  };

  const toggleSelected = (id: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const selectable = items.filter((i) => !i.needsIndividualReview);
  const selectedItems = items.filter((i) => selected.has(i.exercise.id) && !i.needsIndividualReview);

  const runBulk = async () => {
    setBulkBusy(true);
    setBulkError(null);
    const result: BulkResponse = { approved: [], refused: [] };
    try {
      const payload = selectedItems.map((i) => ({ id: i.exercise.id, version: i.exercise.version }));
      for (let k = 0; k < payload.length; k += BULK_MAX) {
        const res = await api<BulkResponse>('POST', '/review/bulk-approve', { items: payload.slice(k, k + BULK_MAX) }, { timeoutMs: 60_000 });
        result.approved.push(...res.approved);
        result.refused.push(...res.refused);
      }
      setBulkResult(result);
      setConfirmBulk(false);
      setSelectMode(false);
      reloadAll();
    } catch (e) {
      if (result.approved.length || result.refused.length) {
        setBulkResult(result);
        reloadAll();
      }
      setBulkError(e);
    } finally {
      setBulkBusy(false);
    }
  };

  const nameOf = useMemo(() => {
    const m = new Map(items.map((i) => [i.exercise.id, i.exercise.name]));
    return (id: string) => m.get(id) ?? id;
  }, [items]);

  return (
    <div>
      {onBack && <button type="button" className="ghost back-link" onClick={onBack}>‹ Settings</button>}
      <h1 style={{ marginTop: 4 }}>Exercise review</h1>
      <SummaryLine summary={summary} />
      <GapsPanel />

      <Chips<SettingFilter>
        label="Setting"
        value={setting}
        onChange={(v) => setSetting(v)}
        options={[
          { value: 'gym', label: 'Gym' },
          { value: 'home', label: 'Home' },
          { value: 'all', label: 'All' },
        ]}
      />

      <div style={{ marginTop: 12 }}>
        {selectMode ? (
          <div className="card" style={{ position: 'sticky', top: 8, zIndex: 3, margin: '8px 0' }}>
            <p className="small" style={{ margin: '0 0 8px' }}>
              {selectedItems.length} selected · only items that don't need individual review can be picked.
            </p>
            <div className="row wrap">
              <button type="button" onClick={() => setSelected(new Set(selectable.map((i) => i.exercise.id)))} disabled={selectable.length === 0}>
                Select all eligible ({selectable.length})
              </button>
              <button type="button" onClick={() => setSelected(new Set())} disabled={selected.size === 0}>
                Clear
              </button>
            </div>
            <div className="row" style={{ marginTop: 8 }}>
              <button type="button" className="ghost" style={{ flex: 1, minHeight: 48 }} onClick={() => { setSelectMode(false); setSelected(new Set()); }}>
                Cancel
              </button>
              <button type="button" className="primary" style={{ flex: 2 }} disabled={selectedItems.length === 0} onClick={() => { setBulkError(null); setConfirmBulk(true); }}>
                Approve {selectedItems.length}…
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="full" onClick={() => { setBulkResult(null); setSelectMode(true); }} disabled={items.length === 0}>
            Select for bulk approve
          </button>
        )}
      </div>

      {bulkResult && <BulkResultCard result={bulkResult} nameOf={nameOf} onClose={() => setBulkResult(null)} />}

      <ErrorNote error={error} />

      {items.map((item) => (
        <ExerciseCard
          key={item.exercise.id}
          item={item}
          notice={notices[item.exercise.id] ?? null}
          selectMode={selectMode}
          selected={selected.has(item.exercise.id)}
          onToggle={() => toggleSelected(item.exercise.id)}
          onApprove={() => decide(item, 'approve', null)}
          onReject={() => { setNotice(item.exercise.id, null); setRejecting(item); }}
          onEdit={() => { setNotice(item.exercise.id, null); setEditing(item); }}
        />
      ))}

      {!loading && !error && items.length === 0 && <p className="muted">Nothing waiting for review{setting !== 'all' ? ` for ${setting}` : ''}. 🎉</p>}
      {loading && <p className="muted">Loading…</p>}
      {!loading && nextOffset !== null && (
        <button type="button" className="full" onClick={() => void loadPage(nextOffset)}>
          Load more
        </button>
      )}

      {rejecting && (
        <RejectSheet
          item={rejecting}
          onClose={() => setRejecting(null)}
          onConfirm={async (notes) => {
            const target = rejecting;
            setRejecting(null);
            await decide(target, 'reject', notes);
          }}
        />
      )}

      {editing && (
        <EditSheet
          item={editing}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            const id = editing.exercise.id;
            setEditing(null);
            setNotice(id, 'Saved. The edit sends it back to draft — review the new version below.');
            await reloadItem(id);
            void loadSummary();
          }}
          onConflict={async () => {
            const id = editing.exercise.id;
            setEditing(null);
            setNotice(id, 'Your edit was not saved: this exercise changed since you opened it. The latest version is loaded below — edit again if needed.');
            await reloadItem(id);
          }}
        />
      )}

      {confirmBulk && (
        <Sheet onClose={() => !bulkBusy && setConfirmBulk(false)}>
          <h2 style={{ marginTop: 0 }}>Approve {selectedItems.length} exercise{selectedItems.length === 1 ? '' : 's'}?</h2>
          <p className="muted small">Exactly these, at the version shown:</p>
          <ul className="plain">
            {selectedItems.map((i) => (
              <li key={i.exercise.id}>
                {i.exercise.name} <span className="muted small">v{i.exercise.version}</span>
              </li>
            ))}
          </ul>
          <ErrorNote error={bulkError} />
          <div className="stack" style={{ marginTop: 12 }}>
            <button type="button" className="primary" disabled={bulkBusy || selectedItems.length === 0} onClick={() => void runBulk()}>
              {bulkBusy ? 'Approving…' : `Approve ${selectedItems.length}`}
            </button>
            <button type="button" className="full" disabled={bulkBusy} onClick={() => setConfirmBulk(false)}>
              Back
            </button>
          </div>
        </Sheet>
      )}
    </div>
  );
}

// ---- Pieces

function SummaryLine({ summary }: { summary: SummaryResponse | null }) {
  if (!summary) return null;
  const rows = [...summary.byStatus].sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status));
  if (rows.length === 0) return <p className="muted small">Catalog is empty.</p>;
  return (
    <p className="muted small" style={{ marginTop: 0 }}>
      {rows.map((r) => `${r.n} ${r.status}${r.flagged ? ` (${r.flagged} flagged)` : ''}`).join(' · ')}
    </p>
  );
}

function BulkResultCard({ result, nameOf, onClose }: { result: BulkResponse; nameOf: (id: string) => string; onClose: () => void }) {
  return (
    <div className="card">
      <div className="spread">
        <strong>Approved {result.approved.length}</strong>
        <button type="button" className="ghost" onClick={onClose} aria-label="Dismiss">
          Dismiss
        </button>
      </div>
      {result.refused.length > 0 && (
        <>
          <p className="small" style={{ marginBottom: 4 }}>Refused {result.refused.length}:</p>
          <ul className="plain small">
            {result.refused.map((r) => (
              <li key={r.id} style={{ overflowWrap: 'anywhere' }}>
                <strong>{nameOf(r.id)}</strong> <span className="muted">({r.id})</span> — {r.reason}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function Pills({ values, warn }: { values: string[]; warn?: (v: string) => boolean }) {
  if (values.length === 0) return <span className="muted small">—</span>;
  return (
    <span className="row wrap" style={{ gap: 4 }}>
      {values.map((v) => (
        <span key={v} className={`pill ${warn?.(v) ? 'warn' : ''}`}>
          {humanize(v)}
        </span>
      ))}
    </span>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div style={{ margin: '8px 0' }}>
      <div className="muted small" style={{ marginBottom: 4 }}>{label}</div>
      <div style={{ overflowWrap: 'anywhere' }}>{children}</div>
    </div>
  );
}

function List({ items }: { items: string[] }) {
  if (items.length === 0) return <span className="muted small">None</span>;
  return (
    <ol style={{ margin: 0, paddingLeft: 20 }}>
      {items.map((s, i) => (
        <li key={i} style={{ margin: '2px 0' }}>{s}</li>
      ))}
    </ol>
  );
}

/** The exercise drawing, or a clear "visual missing" panel. */
function Visual({ exercise }: { exercise: Exercise }) {
  const svg = useMemo(() => {
    const pose = exercise.media.pose;
    if (!pose) return null;
    try {
      return renderPair(pose, { layout: 'row' });
    } catch {
      return 'error';
    }
  }, [exercise.media.pose]);
  if (svg && svg !== 'error') return <div className="rv-visual" dangerouslySetInnerHTML={{ __html: svg }} />;
  return (
    <div className="rv-visual rv-missing" role="img" aria-label={svg === 'error' ? 'The pose data could not be drawn' : 'Visual missing'}>
      <span>{svg === 'error' ? 'Pose data could not be drawn' : 'Visual missing'}</span>
    </div>
  );
}

function AltText({ exercise }: { exercise: Exercise }) {
  const alt = exercise.media.alt;
  if (!alt) return <span className="muted small">No start/finish description.</span>;
  return (
    <div className="alt">
      <div><strong>Start:</strong> {alt.start}</div>
      <div style={{ marginTop: 4 }}><strong>Finish:</strong> {alt.finish}</div>
    </div>
  );
}

function ExerciseCard(props: {
  item: QueueItem;
  notice: string | null;
  selectMode: boolean;
  selected: boolean;
  onToggle: () => void;
  onApprove: () => Promise<boolean>;
  onReject: () => void;
  onEdit: () => void;
}) {
  const { item, notice, selectMode, selected } = props;
  const e = item.exercise;
  const [busy, setBusy] = useState(false);
  const autoIssues = e.review.autoCheck?.issues ?? [];
  const blockers = item.usableAfterApproval.filter((p) => !p.startsWith('status_'));
  const [open, setOpen] = useState(false);
  const statusLine = [humanize(item.status), e.media.pose ? null : 'Visual missing', e.media.pose && !e.media.alt ? 'Text missing' : null].filter(Boolean).join(' · ');
  const mainIssue = autoIssues[0] ?? item.individualReasons[0] ?? (blockers[0] ? `Not usable until ${PROBLEM_TEXT[blockers[0]] ?? humanize(blockers[0])}` : null);

  return (
    <div className="card" style={selected ? { outline: '2px solid var(--accent)' } : undefined}>
      {selectMode && (
        item.needsIndividualReview ? (
          <div className="note" style={{ marginTop: 0 }}>
            Needs individual review: {item.individualReasons.join('; ')}
          </div>
        ) : (
          <label className="check" style={{ margin: '0 0 8px', color: 'var(--text)', minHeight: 44 }}>
            <input type="checkbox" checked={selected} onChange={props.onToggle} />
            Include in bulk approve
          </label>
        )
      )}

      <Visual exercise={e} />
      <h3 style={{ margin: '10px 0 2px', overflowWrap: 'anywhere' }}>{e.name}</h3>
      <div className="muted small" style={{ overflowWrap: 'anywhere' }}><code>{e.id}</code> · v{e.version}</div>
      <div className="rv-status">{statusLine}</div>
      {mainIssue && <div className="rv-issue"><b>{item.flagged ? 'Flagged: ' : 'Check: '}</b>{mainIssue}</div>}

      {notice && <div className="error" role="alert">{notice}</div>}

      <button type="button" className="ghost rv-more" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {open ? 'Hide details' : 'Full details'}
      </button>
      {open && (
        <div className="rv-details">
          <div className="row wrap" style={{ gap: 4 }}>
            <span className="pill">{humanize(e.provenance.source)}</span>
            <span className="pill">v{e.version}</span>
            <span className="pill">{humanize(e.level)}</span>
          </div>
          {e.description && <p className="small" style={{ margin: '8px 0' }}>{e.description}</p>}
          <Field label="Patterns"><Pills values={e.patterns} /></Field>
          <Field label="Equipment">{equipmentText(e.equipment)}</Field>
          <Field label="Settings"><Pills values={e.settings} /></Field>
          <Field label="Roles"><Pills values={e.roles} /></Field>
          <Field label={`Demand tags${e.demandTagsReviewed ? ' (reviewed)' : ''}`}>
            <Pills values={e.demandTags} warn={(t) => STRAINING.includes(t)} />
          </Field>
          <Field label="Setup"><List items={e.instructions.setup} /></Field>
          <Field label="Cues"><List items={e.instructions.cues} /></Field>
          <Field label="Common mistakes"><List items={e.instructions.mistakes} /></Field>
          <Field label="Start and finish text"><AltText exercise={e} /></Field>
          <Field label="Substitutions">
            {e.substitutions.length === 0 ? (
              <span className="muted small">None</span>
            ) : (
              <ul style={{ margin: 0, paddingLeft: 20 }}>
                {e.substitutions.map((x) => (
                  <li key={x.to} style={{ margin: '2px 0' }}>
                    <strong>{humanize(x.to)}</strong> <span className="muted">— {x.why}</span>
                  </li>
                ))}
              </ul>
            )}
          </Field>
          {e.review.autoCheck && (
            <Field label={`Auto-check: ${e.review.autoCheck.verdict} · ${Math.round(e.review.autoCheck.confidence * 100)}% confident`}>
              {autoIssues.length > 0 ? <List items={autoIssues} /> : <span className="muted small">No issues raised</span>}
            </Field>
          )}
        </div>
      )}

      {!selectMode && item.needsIndividualReview && (
        <p className="muted small">Review on its own: {item.individualReasons.join('; ')}</p>
      )}

      {blockers.length > 0 && (
        <div className="note">
          Approved but not usable in workouts until: {blockers.map((p) => PROBLEM_TEXT[p] ?? humanize(p)).join(', ')}.
        </div>
      )}

      {!selectMode && (
        <div className="stack" style={{ marginTop: 12 }}>
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await props.onApprove();
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? 'Approving…' : 'Approve'}
          </button>
          <div className="row">
            <button type="button" style={{ flex: 1 }} disabled={busy} onClick={props.onEdit}>
              Edit
            </button>
            <button type="button" className="danger" style={{ flex: 1 }} disabled={busy} onClick={props.onReject}>
              Reject
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function RejectSheet({ item, onClose, onConfirm }: { item: QueueItem; onClose: () => void; onConfirm: (notes: string | null) => Promise<void> }) {
  const [reason, setReason] = useState('');
  return (
    <Sheet onClose={onClose}>
      <h2 style={{ marginTop: 0 }}>Reject {item.exercise.name}?</h2>
      <label htmlFor="reject-reason">Reason (optional)</label>
      <textarea id="reject-reason" rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Unsafe cue, duplicate of another exercise" />
      <div className="stack" style={{ marginTop: 12 }}>
        <button type="button" className="danger full" style={{ minHeight: 52 }} onClick={() => void onConfirm(reason.trim() || null)}>
          Reject
        </button>
        <button type="button" className="full" onClick={onClose}>
          Cancel
        </button>
      </div>
    </Sheet>
  );
}

function EditSheet({ item, onClose, onSaved, onConflict }: { item: QueueItem; onClose: () => void; onSaved: () => Promise<void>; onConflict: () => Promise<void> }) {
  const e = item.exercise;
  const [name, setName] = useState(e.name);
  const [description, setDescription] = useState(e.description);
  const [setup, setSetup] = useState(e.instructions.setup.join('\n'));
  const [cues, setCues] = useState(e.instructions.cues.join('\n'));
  const [mistakes, setMistakes] = useState(e.instructions.mistakes.join('\n'));
  const [tags, setTags] = useState<DemandTag[]>(e.demandTags);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const setupL = lines(setup);
  const cuesL = lines(cues);
  const mistakesL = lines(mistakes);
  const problems: string[] = [];
  if (name.trim().length < 3 || name.trim().length > 80) problems.push('Name must be 3–80 characters.');
  if (description.length > 300) problems.push('Description must be at most 300 characters.');
  if (setupL.length < 1 || setupL.length > 4) problems.push('Setup needs 1–4 steps.');
  if (setupL.some((s) => s.length > 200)) problems.push('Each setup step must be at most 200 characters.');
  if (cuesL.length < 2 || cuesL.length > 3) problems.push('Cues need 2–3 lines.');
  if (cuesL.some((s) => s.length > 120)) problems.push('Each cue must be at most 120 characters.');
  if (mistakesL.length > 3) problems.push('At most 3 mistakes.');
  if (mistakesL.some((s) => s.length > 160)) problems.push('Each mistake must be at most 160 characters.');

  const save = async () => {
    setBusy(true);
    setError(null);
    const exercise: Exercise = {
      ...e,
      name: name.trim(),
      description: description.trim(),
      demandTags: tags,
      instructions: { setup: setupL, cues: cuesL, mistakes: mistakesL },
    };
    try {
      await api('PUT', `/review/exercises/${encodeURIComponent(e.id)}`, { exercise, version: e.version });
      await onSaved();
    } catch (err) {
      if (isConflict(err)) await onConflict();
      else setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet onClose={() => !busy && onClose()}>
      <h2 style={{ marginTop: 0 }}>Edit {e.name}</h2>
      <p className="muted small">Saving creates v{e.version + 1} and sends it back to draft.</p>

      <label htmlFor="ed-name">Name</label>
      <input id="ed-name" value={name} maxLength={80} onChange={(ev) => setName(ev.target.value)} />

      <label htmlFor="ed-desc">Description</label>
      <textarea id="ed-desc" rows={3} maxLength={300} value={description} onChange={(ev) => setDescription(ev.target.value)} />

      <label htmlFor="ed-setup">Setup steps (one per line, 1–4)</label>
      <textarea id="ed-setup" rows={4} value={setup} onChange={(ev) => setSetup(ev.target.value)} />

      <label htmlFor="ed-cues">Cues (one per line, 2–3)</label>
      <textarea id="ed-cues" rows={3} value={cues} onChange={(ev) => setCues(ev.target.value)} />

      <label htmlFor="ed-mistakes">Common mistakes (one per line, up to 3)</label>
      <textarea id="ed-mistakes" rows={3} value={mistakes} onChange={(ev) => setMistakes(ev.target.value)} />

      <label>Demand tags</label>
      <MultiChips<DemandTag> value={tags} onChange={setTags} options={DEMAND_TAGS.map((t) => ({ value: t, label: humanize(t) }))} />

      {problems.length > 0 && (
        <div className="note">
          {problems.map((p) => (
            <div key={p}>{p}</div>
          ))}
        </div>
      )}
      <ErrorNote error={error} />

      <div className="stack" style={{ marginTop: 12 }}>
        <button type="button" className="primary" disabled={busy || problems.length > 0} onClick={() => void save()}>
          {busy ? 'Saving…' : 'Save'}
        </button>
        <button type="button" className="full" disabled={busy} onClick={onClose}>
          Cancel
        </button>
      </div>
    </Sheet>
  );
}
