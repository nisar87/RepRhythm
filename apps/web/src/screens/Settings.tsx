import { useCallback, useEffect, useState } from 'react';
import type { EquipmentSetting, ProfileData, Restriction } from '@reprhythm/contracts';
import { api, prefs } from '../api.js';
import type { Me } from '../App.js';
import { Chips, ErrorNote, Sheet, humanize, shortDate } from '../ui.js';
import { Onboarding, areasFromTargets, type ProfileDraft } from './Onboarding.js';
import { PlanSheet } from './PlanSheet.js';
import { AiAssistants } from './AiAssistants.js';
import { bandSel } from '../EquipmentPicker.js';
import { currentSubscription, pushSupport, subscribeThisDevice, unsubscribeThisDevice } from '../push.js';

interface ProfileResponse {
  profile: ProfileData;
  revision: number;
  equipment: { gym: EquipmentSetting | null; home: EquipmentSetting | null };
  restrictions: Restriction[];
  hidden: { exerciseId: string; reason: string }[];
  exerciseNames?: Record<string, string>;
}

function toDraft(p: ProfileResponse): ProfileDraft {
  const kit = (e: EquipmentSetting | null) => e && {
    items: e.items,
    mini: bandSel(e.bandLevels.mini, e.items.includes('mini_loop_band')),
    long: bandSel(e.bandLevels.long, e.items.includes('long_loop_band') || e.items.includes('tube_band_handles')),
  };
  const f = p.profile;
  const limits = p.restrictions.filter((r) => r.status === 'active' && r.code !== 'pain_injury');
  return {
    ageYears: f.ageYears, experience: f.experience, yearsTrained: f.yearsTrained, goals: f.goals, startingPoint: f.startingPoint,
    priorities: areasFromTargets(f.focusAreas), weekdays: f.weekdays, sessionMinutes: f.sessionMinutes, defaultSetting: f.defaultSetting,
    gym: kit(p.equipment.gym), home: kit(p.equipment.home),
    restrictions: limits.map((r) => r.code),
    limitInfo: Object.fromEntries(limits.map((r) => [r.code, { temporary: r.duration === 'temporary', clinician: r.clinicianProvided, note: r.note ?? '' }])),
    units: f.units, heightCm: f.heightCm, weightKg: f.weightKg, equationSex: f.equationSex, baselineActivity: f.baselineActivity,
  };
}

export function SettingsScreen({ me, onSignOut, onOpenReview, onEditingChange }: { me: Me; onSignOut: () => void; onOpenReview?: () => void; onEditingChange?: (editing: boolean) => void }) {
  const [data, setData] = useState<ProfileResponse | null>(null);
  const [editing, setEditing] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  // The setup editor has its own Back/Save bar; the tab bar would cover it.
  useEffect(() => { onEditingChange?.(editing); return () => onEditingChange?.(false); }, [editing, onEditingChange]);
  const [error, setError] = useState<unknown>(null);
  const [rest, setRest] = useState(prefs.restTimer);
  const [vibrate, setVibrate] = useState(prefs.vibrate);
  const [confirmDelete, setConfirmDelete] = useState('');
  const [deleteNumber, setDeleteNumber] = useState('');
  const [deleteError, setDeleteError] = useState<unknown>(null);
  const [showDelete, setShowDelete] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [feedback, setFeedback] = useState(false);

  const [phones, setPhones] = useState(1);
  const [othersOut, setOthersOut] = useState(false);
  const load = () => api<ProfileResponse>('GET', '/me/profile').then(setData).catch(setError);
  useEffect(() => void load(), []);
  useEffect(() => void api<{ signedIn: number }>('GET', '/me/devices').then((d) => setPhones(d.signedIn)).catch(() => undefined), []);
  const signOutOthers = () => api<{ signedOut: number }>('POST', '/me/sign-out-others').then(() => { setPhones(1); setOthersOut(true); }).catch(setError);

  if (editing && data) {
    return (
      <Onboarding
        name={me.preferredName ?? ''}
        initial={toDraft(data)}
        revision={data.revision}
        onDone={() => { setEditing(false); void load(); }}
        onCancel={() => setEditing(false)}
      />
    );
  }

  if (planOpen) return <PlanSheet onClose={() => setPlanOpen(false)} />;

  const pains = data?.restrictions.filter((r) => r.status === 'active' && r.code === 'pain_injury') ?? [];
  const dislikes = data?.hidden.filter((h) => h.reason === 'dislike') ?? [];
  const limits = data?.restrictions.filter((r) => r.status === 'active' && r.code !== 'pain_injury') ?? [];

  return (
    <div>
      <h1>Settings</h1>
      <div className="card">
        <div className="spread"><b>{me.preferredName}</b><button onClick={() => setEditing(true)} disabled={!data}>Edit my setup</button></div>
        {data && (
          <p className="muted small" style={{ marginBottom: 0 }}>
            {data.profile.weekdays.length} days a week · {data.profile.sessionMinutes} min · usually {data.profile.defaultSetting === 'gym' ? 'at the gym' : 'at home'}
          </p>
        )}
        {data && (
          <label className="spread small" style={{ marginTop: 10 }}>
            <span>My week starts on</span>
            <select
              value={data.profile.weekStartsOn ?? 0}
              onChange={(e) => api('POST', '/me/profile/week-start', { weekStartsOn: Number(e.target.value), expectedRevision: data.revision }).then(load).catch(setError)}
            >
              {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((d, i) => <option key={d} value={i}>{d}</option>)}
            </select>
          </label>
        )}
        {data && <button className="full" style={{ marginTop: 10 }} onClick={() => setPlanOpen(true)}>Save or share my plan (PDF)</button>}
      </div>

      {pains.length > 0 && (
        <div className="card">
          <b>Paused because of pain</b>
          <ul className="plain">
            {pains.map((r) => (
              <li key={r.id} className="spread">
                <span>{(r.exerciseId && data?.exerciseNames?.[r.exerciseId]) ?? humanize(r.exerciseId ?? 'exercise')} <span className="muted small">and similar · since {shortDate(r.startedOn)}</span></span>
                <button onClick={() => api('POST', `/me/restrictions/${r.id}/resolve`, {}).then(load).catch(setError)}>It’s better</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {limits.length > 0 && (
        <div className="card">
          <b>Working around</b>
          <ul className="plain">
            {limits.map((r) => (
              <li key={r.id} className="spread">
                <span>{LIMIT_LABEL[r.code] ?? humanize(r.code)} <span className="muted small">· {r.duration === 'temporary' ? 'for now' : 'ongoing'}{r.clinicianProvided ? ' · doctor’s limits' : ''} · since {shortDate(r.startedOn)}</span></span>
                {r.duration === 'temporary' && <button onClick={() => api('POST', `/me/restrictions/${r.id}/resolve`, {}).then(load).catch(setError)}>It’s resolved</button>}
              </li>
            ))}
          </ul>
          <p className="muted small" style={{ margin: 0 }}>Change these under Edit my setup.</p>
        </div>
      )}

      {dislikes.length > 0 && (
        <div className="card">
          <b>Exercises you’ve hidden</b>
          <ul className="plain">
            {dislikes.map((h) => (
              <li key={h.exerciseId} className="spread">
                <span>{data?.exerciseNames?.[h.exerciseId] ?? humanize(h.exerciseId)}</span>
                <button onClick={() => api('DELETE', `/me/hidden/${h.exerciseId}`).then(load).catch(setError)}>Show again</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="card">
        <b>Rest timer</b>
        <div className="check"><input type="checkbox" id="rt" checked={rest} onChange={(e) => { prefs.restTimer = e.target.checked; setRest(e.target.checked); }} /><label htmlFor="rt" style={{ margin: 0, color: 'inherit' }}>Start the rest countdown automatically after each set</label></div>
        <p className="muted small" style={{ margin: '4px 0 0' }}>When off, tap Rest in the workout whenever you want one.</p>
        <div className="check"><input type="checkbox" id="vb" checked={vibrate} onChange={(e) => { prefs.vibrate = e.target.checked; setVibrate(e.target.checked); }} /><label htmlFor="vb" style={{ margin: 0, color: 'inherit' }}>Short vibration when rest ends (no sound)</label></div>
      </div>

      <Reminders />

      <AiAssistants />

      <div className="card">
        <div className="spread"><span><b>Feedback</b><br /><span className="muted small">Something wrong, missing or confusing?</span></span><button className="feedback-btn" onClick={() => setFeedback(true)}>Send feedback</button></div>
      </div>

      {onOpenReview && (
        <button className="tile white review-entry" onClick={onOpenReview}>
          <span><b>Exercise review</b><span className="muted small">Check and approve exercises before they appear in workouts</span></span>
          <span aria-hidden>›</span>
        </button>
      )}
      {me.role === 'admin' && <People />}
      {me.role === 'admin' && <ClaudeUsage />}
      {me.role === 'admin' && <FeedbackInbox />}

      <button className="tile white review-entry" onClick={() => setPrivacy(true)}>
        <span><b>How your data is used</b><span className="muted small">What stays here, what helps design your plan, and how to remove it</span></span>
        <span aria-hidden>›</span>
      </button>

      <div className="card stack">
        {data?.profile && <p className="muted small" style={{ margin: 0 }}>Days follow this phone’s time zone: {data.profile.timeZone.replace(/_/g, ' ')}</p>}
        <button className="full" onClick={() => api('GET', '/me/export', undefined, { timeoutMs: 60_000 }).then((d) => download(d)).catch(setError)}>Download my data</button>
        <button className="full" onClick={() => { if (window.confirm('Sign out of this phone? You’ll need your 6-digit number to get back in.')) onSignOut(); }}>Sign out of this phone</button>
        {phones > 1 && <button className="full" onClick={signOutOthers}>Sign out {phones - 1 === 1 ? 'the other phone' : `${phones - 1} other phones`}</button>}
        {othersOut && <p className="muted small" style={{ margin: 0 }} role="status">Other phones are signed out. They need your number to sign in again.</p>}
      </div>
      {/* Set apart from sign-out and styled as destructive (final UX audit M6). */}
      <div className="danger-zone">
        <button className="destructive-link" onClick={() => setShowDelete(true)}>Delete my account…</button>
        <p className="muted small" style={{ margin: 0 }}>Removes your profile, plans and workout history for good.</p>
      </div>
      <ErrorNote error={error} />

      {feedback && <FeedbackSheet onClose={() => setFeedback(false)} />}
      {privacy && (
        <Sheet onClose={() => setPrivacy(false)}>
          <h2 style={{ marginTop: 0 }}>How your data is used</h2>
          <ul className="privacy-list">
            <li><b>Stored for you.</b> Your profile, equipment, limits, workouts, body log and nutrition settings are kept in your account so the app can plan and show progress. Only you see them.</li>
            <li><b>Designing your plan.</b> Claude, an AI model, sees only your goals, priority areas, experience level, days and session length, limit types (for example “high blood pressure”), the exercises that fit your kit and a short summary of recent lifts. Never your name, number, dates, notes or body measurements. Everyday use (today’s workout, swaps, shortening) never calls it.</li>
            <li><b>AI assistants.</b> Off until you turn them on. An AI app you connect (Claude, ChatGPT) can read your whole account, including body measurements and notes, and ask for plan changes; RepRhythm checks each change and lists it with Undo. It runs on your own AI account. Disconnect it any time.</li>
            <li><b>Pictures.</b> Exercise pictures are drawings made by the app. Nothing is filmed or uploaded.</li>
            <li><b>Reminders.</b> Off until you turn them on; the lock screen shows only a short generic line.</li>
            <li><b>Your copy and removal.</b> “Download my data” saves everything as a file. “Delete my account” removes it all from the app.</li>
          </ul>
          <button className="ghost full" onClick={() => setPrivacy(false)}>Close</button>
        </Sheet>
      )}

      {showDelete && (
        <Sheet onClose={() => setShowDelete(false)}>
          <h2 style={{ marginTop: 0 }}>Delete everything?</h2>
          <p>This permanently deletes your profile, plans and full workout history. It can’t be undone.</p>
          <label htmlFor="del-number">Your RepRhythm number</label>
          <input id="del-number" inputMode="numeric" autoComplete="off" maxLength={7} value={deleteNumber} onChange={(e) => setDeleteNumber(e.target.value)} />
          <label htmlFor="del-confirm">Type DELETE to confirm</label>
          <input id="del-confirm" autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} value={confirmDelete} onChange={(e) => setConfirmDelete(e.target.value)} />
          <ErrorNote error={deleteError} />
          <div style={{ marginTop: 12 }}>
            <button className="destructive full" disabled={confirmDelete.trim().toUpperCase() !== 'DELETE' || deleteNumber.replace(/\D/g, '').length !== 6} onClick={() => { setDeleteError(null); api('DELETE', '/me/account', { confirm: 'DELETE', number: deleteNumber }).then(() => { localStorage.clear(); sessionStorage.setItem('rr.deleted', '1'); location.reload(); }).catch(setDeleteError); }}>Delete permanently</button>
          </div>
          <button className="ghost full" onClick={() => setShowDelete(false)}>Cancel</button>
        </Sheet>
      )}
    </div>
  );
}

function download(data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'reprhythm-export.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface Account { id: string; label: string | null; preferred_name: string | null; role: string; status: string; created_at: string; onboarded_at: string | null; last_seen: string | null }

interface Usage { since: string; caps: { perAccount: number; global: number }; total: { calls: number; inputTokens: number; outputTokens: number }; byStatus: { status: string; requests: number; calls: number }[]; byPerson: { label: string | null; preferred_name: string | null; calls: number }[] }
const STATUS_LABEL: Record<string, string> = { succeeded: 'Used', rejected: 'Checked and refused', failed: 'Failed', uncertain: 'No answer', running: 'Running' };

/** Admin: personal-plan (Claude) calls this month against the caps. */
function ClaudeUsage() {
  const [u, setU] = useState<Usage | null>(null);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => void api<Usage>('GET', '/admin/accounts/usage').then(setU).catch(setError), []);
  if (!u) return error ? <ErrorNote error={error} /> : null;
  const pct = Math.min(100, Math.round((100 * u.total.calls) / Math.max(1, u.caps.global)));
  const k = (n: number) => (n >= 10_000 ? `${Math.round(n / 1000)}k` : n.toLocaleString());
  return (
    <div className="card usage">
      <b>Personal plans this month</b>
      <div className="bar" role="img" aria-label={`${u.total.calls} of ${u.caps.global} calls`}><span style={{ width: `${pct}%` }} /></div>
      <p className="small" style={{ margin: '6px 0' }}><b>{u.total.calls}</b> of {u.caps.global} calls · up to {u.caps.perAccount} per person · {k(u.total.inputTokens)} in / {k(u.total.outputTokens)} out tokens</p>
      {u.byStatus.length > 0 && <p className="muted small" style={{ margin: 0 }}>{u.byStatus.map((r) => `${STATUS_LABEL[r.status] ?? r.status} ${r.calls}`).join(' · ')}</p>}
      {u.byPerson.length > 0 && (
        <ul className="usage-list">
          {u.byPerson.map((p, i) => <li key={i}><span>{p.preferred_name ?? p.label ?? 'Someone'}</span><b>{p.calls}</b></li>)}
        </ul>
      )}
    </div>
  );
}

function People() {
  const [list, setList] = useState<Account[]>([]);
  const [label, setLabel] = useState('');
  const [shown, setShown] = useState<{ who: string; number: string } | null>(null);
  const [confirmReplace, setConfirmReplace] = useState<Account | null>(null);
  const [error, setError] = useState<unknown>(null);
  const load = () => api<{ accounts: Account[] }>('GET', '/admin/accounts').then((r) => setList(r.accounts)).catch(setError);
  useEffect(() => void load(), []);

  const create = async () => {
    try {
      const r = await api<{ number: string }>('POST', '/admin/accounts', { label: label.trim(), role: 'user' });
      setShown({ who: label.trim(), number: r.number });
      setLabel('');
      void load();
    } catch (e) {
      setError(e);
    }
  };
  const replace = async (a: Account) => {
    try {
      const r = await api<{ number: string }>('POST', `/admin/accounts/${a.id}/replace-number`, {});
      setShown({ who: a.preferred_name ?? a.label ?? 'this person', number: r.number });
      setConfirmReplace(null);
    } catch (e) {
      setError(e);
    }
  };

  return (
    <div className="card">
      <b>People</b>
      <ul className="plain">
        {list.map((a) => (
          <li key={a.id} className="spread">
            <span>{a.preferred_name ?? a.label ?? 'Unnamed'}{a.label && a.preferred_name ? <span className="muted small"> ({a.label})</span> : null}<br />
              <span className="muted small">{a.role}{a.onboarded_at ? '' : ' · not set up yet'}{a.last_seen ? ` · seen ${a.last_seen.slice(0, 10)}` : ''}</span></span>
            <button onClick={() => setConfirmReplace(a)}>New number</button>
          </li>
        ))}
      </ul>
      <label>Add a person (a label only you see)</label>
      <div className="row">
        <input value={label} maxLength={40} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Sara" />
        <button disabled={!label.trim()} onClick={() => void create()}>Create</button>
      </div>
      <ErrorNote error={error} />

      {confirmReplace && (
        <Sheet onClose={() => setConfirmReplace(null)}>
          <h2 style={{ marginTop: 0 }}>Replace {confirmReplace.preferred_name ?? confirmReplace.label}’s number?</h2>
          <p>Only do this after confirming it’s really them (in person or on a call you started). The old number stops working and every phone they’re signed in on is signed out. Their history is kept.</p>
          <button className="primary" onClick={() => void replace(confirmReplace)}>Replace number</button>
          <button className="ghost full" onClick={() => setConfirmReplace(null)}>Cancel</button>
        </Sheet>
      )}
      {shown && (
        <Sheet onClose={() => setShown(null)}>
          <h2 style={{ marginTop: 0 }}>Number for {shown.who}</h2>
          <p className="big" style={{ fontVariantNumeric: 'tabular-nums', letterSpacing: '.04em', textAlign: 'center' }}>{shown.number}</p>
          <p className="note">This is shown once and isn’t stored readable. Send it privately; it works like a password.</p>
          <button className="full" onClick={() => navigator.clipboard?.writeText(shown.number)}>Copy</button>
          <button className="ghost full" onClick={() => setShown(null)}>Done</button>
        </Sheet>
      )}
    </div>
  );
}

type FeedbackKind = 'problem' | 'idea' | 'exercise' | 'other';

function FeedbackSheet({ onClose }: { onClose: () => void }) {
  const [kind, setKind] = useState<FeedbackKind | null>(null);
  const [message, setMessage] = useState('');
  const [contactOk, setContactOk] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const send = () => api('POST', '/me/feedback', { kind, message: message.trim(), screen: 'settings', contactOk }).then(() => setSent(true)).catch(setError);
  if (sent) {
    return (
      <Sheet onClose={onClose}>
        <h2 style={{ marginTop: 0 }}>Thank you</h2>
        <p>Your feedback was sent{contactOk ? '. We may reach out to you about it.' : ' without your name.'}</p>
        <button className="primary" onClick={onClose}>Done</button>
      </Sheet>
    );
  }
  return (
    <Sheet onClose={onClose}>
      <h2 style={{ marginTop: 0 }}>Send feedback</h2>
      <Chips label="What is it about?" options={[{ value: 'problem', label: 'Something’s wrong' }, { value: 'idea', label: 'An idea' }, { value: 'exercise', label: 'An exercise' }, { value: 'other', label: 'Other' }]} value={kind} onChange={setKind} />
      <label htmlFor="fbm">Tell us more</label>
      <textarea id="fbm" rows={5} maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="What happened, or what would help?" />
      <p className="note" style={{ margin: '4px 0 0' }}>Only what you type is sent. Please don’t include health details you’d rather keep private.</p>
      <div className="check"><input type="checkbox" id="fbc" checked={contactOk} onChange={(e) => setContactOk(e.target.checked)} /><label htmlFor="fbc" style={{ margin: 0, color: 'inherit' }}>It’s OK to contact me about this</label></div>
      <ErrorNote error={error} />
      <button className="primary" style={{ marginTop: 12 }} disabled={!kind || message.trim().length < 3} onClick={() => void send()}>Send</button>
      <button className="ghost full" onClick={onClose}>Cancel</button>
    </Sheet>
  );
}

interface FeedbackItem { id: string; kind: string; message: string; screen: string | null; status: string; created_at: string; sender: string | null }

function FeedbackInbox() {
  const [items, setItems] = useState<FeedbackItem[]>([]);
  const load = () => api<{ items: FeedbackItem[] }>('GET', '/admin/feedback').then((r) => setItems(r.items)).catch(() => undefined);
  useEffect(() => void load(), []);
  const open = items.filter((i) => i.status === 'new');
  return (
    <div className="card">
      <b>Feedback inbox</b> <span className="muted small">{open.length} new</span>
      {open.length === 0 && <p className="muted small" style={{ marginBottom: 0 }}>Nothing new.</p>}
      <ul className="plain">
        {open.map((f) => (
          <li key={f.id} className="spread" style={{ alignItems: 'flex-start' }}>
            <span><span className="muted small">{humanize(f.kind)} · {f.created_at.slice(0, 10)} · {f.sender ?? 'anonymous'}</span><br />{f.message}</span>
            <button onClick={() => api('POST', `/admin/feedback/${f.id}/done`, {}).then(load)}>Done</button>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface ReminderSettings { daily: boolean; missedPrompt: boolean; time: string; devices: number; publicKey: string | null }
const TIMES = Array.from({ length: 35 }, (_, i) => { const m = 5 * 60 + i * 30; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${m % 60 ? '30' : '00'}`; });
const clock = (t: string) => { const [h, m] = t.split(':').map(Number) as [number, number]; return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; };

/** REM-01: off until turned on; generic text only; this phone can opt in or out. */
function Reminders() {
  const [r, setR] = useState<ReminderSettings | null>(null);
  const [here, setHere] = useState<'on' | 'off' | 'denied' | 'needs_install' | 'unsupported'>('off');
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const support = pushSupport();

  const load = useCallback(async () => {
    try {
      setR(await api<ReminderSettings>('GET', '/me/reminders'));
      if (support !== 'ok') setHere(support);
      else setHere(Notification.permission === 'denied' ? 'denied' : (await currentSubscription()) ? 'on' : 'off');
    } catch (e) {
      setError(e);
    }
  }, [support]);
  useEffect(() => void load(), [load]);
  if (!r) return null;

  const save = async (next: Pick<ReminderSettings, 'daily' | 'missedPrompt' | 'time'>) => {
    setBusy(true);
    setMsg(null);
    setError(null);
    const before = r;
    setR({ ...r, ...next });
    const turningOn = (next.daily && !r.daily) || (next.missedPrompt && !r.missedPrompt);
    const blocked = () => {
      // Never leave a box ticked that can't deliver (final UX audit M8).
      setR(before);
      setHere('denied');
      setMsg('Reminders are blocked: notifications are turned off for RepRhythm on this phone. Allow them in the phone’s settings, then tap “Check again”.');
      setBusy(false);
    };
    if (turningOn && here === 'denied') { blocked(); return; }
    try {
      if ((next.daily || next.missedPrompt) && here === 'off' && r.publicKey) {
        const res = await subscribeThisDevice(r.publicKey).catch(() => 'failed' as const);
        if (res === 'denied' && turningOn) { blocked(); return; }
        if (res === 'denied') setMsg('Notifications are blocked for RepRhythm on this phone. You can allow them in the phone’s settings.');
        if (res === 'failed') setMsg('Saved, but this phone couldn’t be set up for reminders right now. Try “Set up this phone” again later.');
      }
      await api('PUT', '/me/reminders', next);
      await load();
    } catch (e) {
      setR(before);
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  const test = async () => {
    setMsg(null);
    try {
      const res = await api<{ sent: number; devices: number }>('POST', '/me/reminders/test', {});
      setMsg(res.sent ? 'Sent. It should appear in a few seconds.' : 'No phone is set up for reminders yet.');
    } catch (e) {
      setError(e);
    }
  };
  const anyOn = r.daily || r.missedPrompt;

  return (
    <div className="card" id="reminders" ref={(el) => { if (el && location.hash === '#reminders') { el.scrollIntoView({ block: 'start' }); history.replaceState(null, '', location.pathname + location.search); } }}>
      <b>Reminders</b>
      <p className="muted small" style={{ margin: '2px 0 8px' }}>Off unless you turn them on. Only on training days, at the time you choose. The message never mentions goals, health or body details.</p>
      <div className="check"><input type="checkbox" id="rmd" aria-busy={busy} checked={r.daily} onChange={(e) => { if (!busy) void save({ daily: e.target.checked, missedPrompt: r.missedPrompt, time: r.time }); }} /><label htmlFor="rmd" style={{ margin: 0, color: 'inherit' }}>Remind me on training days</label></div>
      <div className="check"><input type="checkbox" id="rmm" aria-busy={busy} checked={r.missedPrompt} onChange={(e) => { if (!busy) void save({ daily: r.daily, missedPrompt: e.target.checked, time: r.time }); }} /><label htmlFor="rmm" style={{ margin: 0, color: 'inherit' }}>If I miss 2 planned workouts in a row, let me know once</label></div>
      {anyOn && (
        <>
          <label htmlFor="rmt">Reminder time</label>
          <select id="rmt" disabled={busy} value={r.time} onChange={(e) => void save({ daily: r.daily, missedPrompt: r.missedPrompt, time: e.target.value })}>
            {(TIMES.includes(r.time) ? TIMES : [r.time, ...TIMES]).map((t) => <option key={t} value={t}>{clock(t)}</option>)}
          </select>
          <p className="small" style={{ margin: '8px 0 0' }}>
            {here === 'on' && 'This phone will get reminders.'}
            {here === 'off' && <>This phone isn’t set up yet. <button className="link" onClick={() => void save({ daily: r.daily, missedPrompt: r.missedPrompt, time: r.time })}>Set up this phone</button></>}
            {here === 'denied' && 'Notifications are blocked for RepRhythm on this phone. Allow them in the phone’s settings.'}
            {here === 'needs_install' && 'On iPhone, add RepRhythm to your Home Screen first (Share → Add to Home Screen), then open it from there to turn on reminders.'}
            {here === 'unsupported' && 'This browser can’t show reminders.'}
          </p>
          {here === 'on' && <button style={{ marginTop: 8 }} onClick={() => void test()}>Send a test</button>}
          {here === 'on' && <button className="ghost" style={{ marginTop: 8 }} onClick={() => void unsubscribeThisDevice().then(load)}>Stop on this phone</button>}
        </>
      )}
      {msg && <p className="note" role="status" style={{ marginTop: 8 }}>{msg}</p>}
      {here === 'denied' && (msg || anyOn) && <button className="ghost" style={{ paddingLeft: 0 }} onClick={() => { setMsg(null); void load(); }}>Check again</button>}
      <ErrorNote error={error} />
    </div>
  );
}

const LIMIT_LABEL: Record<string, string> = { avoid_heavy_straining: 'Avoid heavy straining', high_blood_pressure: 'High blood pressure', no_jumping: 'No jumping', no_floor_work: 'No floor exercises', blood_sugar: 'Blood sugar condition', other: 'Other' };
