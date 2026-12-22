import { useEffect, useState } from 'react';
import type { PoseSet, Target, Workout } from '@reprhythm/contracts';
import { api } from '../api.js';
import { ExerciseArt, TILE } from '../Art.js';
import { TRAINING_GUIDANCE } from '@reprhythm/planning';
import { ErrorNote, Sheet } from '../ui.js';

interface Line { kind: string; title: string; detail: string }
interface Cov { key: string; label: string; sets: number; balanced: number; sessions: number; priority: boolean; helper?: number; parts?: { key: string; label: string; sets: number; balanced: number }[] }
interface Fact { key: string; label: string; sets: number; sessions: number; starterSets: number; starterSessions: number }
/** A chip with no sets now and none in the starter week says nothing, so it is not shown. */
const hasFact = (f: Fact) => f.sets > 0 || f.starterSets > 0;
interface Reason { change: string; why: string; evidence: string[]; facts: Fact[]; exercises: { id: string; name: string; pose: PoseSet | null; mainTargets: Target[] }[] }
interface Why { source?: string; rationale?: Reason[]; guidanceVersion?: string | null; venue: 'gym' | 'home'; profileRevision: number; firstChoices: { key: string; label: string }[]; program: { id: string; revision: number }; lines: Line[]; coverage: Cov[]; minutes: { min: number; max: number; cap: number }; sessions: { title: string; minutes: number; exercises: number; sets: number }[]; block?: number; rotation?: { from: string; to: string; day?: string | null }[] }

/** Short citations ("Refalo 2023 · Singer 2024") for guidance rule ids. */
const cite = (ids: string[]) => [...new Set(ids.flatMap((id) => (TRAINING_GUIDANCE.find((g) => g.id === id)?.cite ?? id).split(/\s*;\s*/)))].join(' · ');

/** Small line icons, one per kind of reason. */
function Icon({ kind }: { kind: string }) {
  const p: Record<string, string> = {
    schedule: 'M5 6h14v13H5zM5 10h14M9 4v4M15 4v4',
    goal: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8',
    priority: 'M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7z',
    coverage: 'M4 18h16M6 18V9M10 18V6M14 18v-8M18 18v-5',
    consistency: 'M4 12a8 8 0 0 1 14-5M20 12a8 8 0 0 1-14 5M18 3v4h-4M6 21v-4h4',
    restriction: 'M12 3l8 4v5c0 5-3.5 8-8 9c-4.5-1-8-4-8-9V7z',
    equipment: 'M3 10v4M6 8v8M18 8v8M21 10v4M6 12h12',
    time: 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16M12 8v4l3 2',
    room: 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16M12 8v4l3 2M4 4l16 16',
    today: 'M4 12h10M10 6l6 6-6 6M20 5v14',
  };
  return <svg className="why-icon" viewBox="0 0 24 24" aria-hidden><path d={p[kind] ?? p.goal} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

/**
 * Why today's session time can differ from the plan's: a short, honest label.
 * Returns null when Today runs the session exactly as planned.
 */
export function todayDiffLabel(w: Workout, planned: number): string | null {
  if (w.estimatedMinutes === planned) return null;
  if (w.minutesCap) return `shortened to ${w.minutesCap} min`;
  if (w.explanation.some((e) => /^Lighter session/.test(e))) return 'lighter today';
  if (w.items.some((i) => i.substitutedFrom) || w.droppedItems.length > 0) return 'after today’s swaps';
  return 'adjusted for today';
}

export interface SummaryRow { key: 'focus' | 'limits' | 'kit' | 'schedule'; label: string; value: string; note?: string }

/**
 * The four things a person checks first (priorities, limits, kit, schedule), pulled from the
 * plan's own reason lines so the summary can never disagree with the details below it.
 */
export function whySummary(lines: Line[]): SummaryRow[] {
  const of = (kind: string) => lines.filter((l) => l.kind === kind);
  const prios = of('priority');
  const flat = prios.filter((l) => !/instead of/.test(l.detail)).map((l) => l.title.replace(/^Priority:\s*/, ''));
  const rows: SummaryRow[] = [{
    key: 'focus',
    label: 'Priorities',
    value: prios.length ? prios.map((l) => l.title.replace(/^Priority:\s*/, '')).join(' · ') : 'Balanced',
    ...(flat.length ? { note: `No extra sets for ${flat.join(', ')}` } : {}),
  }];
  const limits = of('restriction').map((l) => l.title);
  rows.push({ key: 'limits', label: 'Limits', value: limits.length ? limits.join(' · ') : 'None' });
  const kit = of('equipment')[0];
  if (kit) {
    const gap = /can’t load (.+?), so/.exec(kit.detail)?.[1];
    rows.push({ key: 'kit', label: 'Kit', value: kit.title.replace(/^(Gym|Home):\s*/, '$1 · '), ...(gap ? { note: `No direct work for ${gap}` } : {}) });
  }
  const days = of('schedule')[0]?.title.split(' →')[0];
  const time = /\d+ min/.exec(of('time')[0]?.title ?? '')?.[0];
  if (days || time) rows.push({ key: 'schedule', label: 'Schedule', value: [days, time?.replace(' ', '\u00a0')].filter(Boolean).join(' · ') });
  return rows;
}

export function WhySheet({ workout, today, onStale, onClose }: { workout: Workout; today: string[]; onStale: () => void; onClose: () => void }) {
  const setting = workout.setting;
  const [why, setWhy] = useState<Why | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = () => api<Why>('GET', `/me/plan/why?setting=${setting}`).then(setWhy).catch(setError);
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setting]);
  // The first priority gets session room first; this rebuilds the plan with the chosen one first.
  const putFirst = async (area: string) => {
    if (!why) return;
    setBusy(area);
    setError(null);
    try {
      await api('POST', '/me/profile/priority-first', { area, expectedRevision: why.profileRevision });
      await load();
      onStale();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(null);
    }
  };
  // Today was loaded from an older plan revision (the plan changed since): refresh it so both agree.
  const stale = !!why && why.program.id !== workout.programId && workout.status === 'planned';
  useEffect(() => {
    if (stale) onStale();
  }, [stale, onStale]);
  const samePlan = !!why && why.program.id === workout.programId;
  const todayIndex = why && samePlan ? workout.slotIndex % why.sessions.length : -1;
  const planned = why && todayIndex >= 0 ? why.sessions[todayIndex]!.minutes : null;
  const diff = planned !== null ? todayDiffLabel(workout, planned) : null;
  const todayNote = !why || stale
    ? null
    : !samePlan
      ? 'Today’s session started before your plan changed, so it keeps its own exercises.'
      : `Today: ${workout.title}, about ${workout.estimatedMinutes} min${diff ? ` (${diff}; planned ${planned} min)` : ', as planned'}.`;
  const max = why ? Math.max(...why.coverage.map((c) => Math.max(c.sets, c.balanced)), 1) : 1;
  return (
    <Sheet onClose={onClose}>
      <h2 style={{ marginTop: 0 }}>Why this plan?</h2>
      <ErrorNote error={error} />
      {!why && !error && <p className="muted">Loading…</p>}
      {why && (
        <>
          <dl className="why-sum" aria-label="At a glance">
            {whySummary(why.lines).map((r) => (
              <div key={r.key} className={`why-sum-row ${r.key}`}>
                <dt><Icon kind={r.key === 'focus' ? 'priority' : r.key === 'limits' ? 'restriction' : r.key === 'kit' ? 'equipment' : 'schedule'} />{r.label}</dt>
                <dd><b>{r.value}</b>{r.note && <span className="muted small">{r.note}</span>}</dd>
              </div>
            ))}
          </dl>
          {today.length > 0 && (
            <div className="why-line today">
              <Icon kind="today" />
              <div><b>Today</b><span className="muted small">{today.join(' ')}</span></div>
            </div>
          )}
          {(why.source === 'claude' || why.source === 'library') && (why.rationale?.length ?? 0) > 0 && (
            <>
              <h3 className="why-h">Designed for you</h3>
              {why.rationale!.map((r, k) => (
                <div key={k} className="why-line personal">
                  <Icon kind="goal" />
                  <div>
                    <b>{r.change}</b>
                    {r.facts.some(hasFact) && (
                      <span className="why-facts">
                        {r.facts.filter(hasFact).map((f) => (
                          <span key={f.key} className="fact" aria-label={`${f.label}: ${f.sets} sets a week on ${f.sessions} days; starter week ${f.starterSets} on ${f.starterSessions}`}>
                            {f.label} <b>{f.sets}</b> sets · {f.sessions} {f.sessions === 1 ? 'day' : 'days'}
                            {(f.sets !== f.starterSets || f.sessions !== f.starterSessions) && <small> (starter {f.starterSets} · {f.starterSessions})</small>}
                          </span>
                        ))}
                      </span>
                    )}
                    {r.why && <span className="muted small">{r.why}</span>}
                    {r.exercises.length > 0 && (
                      <span className="why-ex">
                        {r.exercises.map((x) => (
                          <span key={x.id} className="why-ex-item">
                            <span className="thumb"><ExerciseArt pose={x.pose} targets={x.mainTargets} bg={TILE.lilac} frame="finish" labels={false} title={x.name} /></span>
                            <small>{x.name}</small>
                          </span>
                        ))}
                      </span>
                    )}
                    {r.evidence.length > 0 && <span className="muted small evidence">Evidence: {cite(r.evidence)}</span>}
                  </div>
                </div>
              ))}
              <h3 className="why-h">Your inputs</h3>
            </>
          )}
          {why.lines.map((l) => (
            <div key={l.kind + l.title} className={`why-line ${l.kind}`}>
              <Icon kind={l.kind} />
              <div>
                <b>{l.title}</b><span className="muted small">{l.detail}</span>
                {l.kind === 'room' && why.firstChoices.length > 0 && (
                  <span className="row wrap" style={{ gap: 6, marginTop: 8 }}>
                    {why.firstChoices.map((c) => (
                      <button key={c.key} type="button" className="chip" disabled={busy !== null} onClick={() => void putFirst(c.key)}>
                        {busy === c.key ? 'Updating…' : `Put ${c.label} first`}
                      </button>
                    ))}
                  </span>
                )}
              </div>
            </div>
          ))}
          {(why.block ?? 1) > 1 && (
            <>
              <h3 className="why-h">New this block</h3>
              {why.rotation && why.rotation.length > 0 ? (
                <ul className="rot-list">
                  {why.rotation.map((r) => <li key={`${r.day}:${r.from}>${r.to}`}>{r.day && <span className="rot-day">{r.day}</span>}<span className="muted">{r.from}</span> → <b>{r.to}</b></li>)}
                </ul>
              ) : <p className="muted small" style={{ margin: 0 }}>No changes this block.</p>}
              <p className="muted small" style={{ marginTop: 6 }}>Smaller exercises change every block for a new angle on the same muscle; bigger lifts every 2–3 blocks, or sooner if they stall, so strength keeps building. Only approved exercises that fit your equipment and limits.</p>
            </>
          )}
          <details className="why-more">
            <summary>Weekly breakdown<span className="muted small">sets per muscle and each day</span></summary>
            <h3 className="why-h">Weekly sets per muscle</h3>
            <div className="cov" role="list">
              {why.coverage.map((c) => (
                <div key={c.key} className={`cov-row ${c.priority ? 'prio' : ''}`} role="listitem" aria-label={`${c.label}: ${c.sets} sets a week over ${c.sessions} sessions${c.priority ? `, ${c.balanced} in a balanced week` : ''}`}>
                  <span className="cov-label">{c.label}</span>
                  <span className="cov-track">
                    <span className="cov-bar" style={{ width: `${(c.sets / max) * 100}%` }} />
                    {c.balanced !== c.sets && <span className="cov-base" style={{ left: `${(c.balanced / max) * 100}%` }} title="Balanced week" />}
                  </span>
                  <span className="cov-n">{c.sets > 0 ? <>{c.sets}<small>×{c.sessions}</small></> : <small>help only</small>}</span>
                  {c.parts && <span className="cov-parts muted small">{c.parts.map((p) => `${p.label} ${p.sets}`).join(' · ')}</span>}
                </div>
              ))}
            </div>
            <p className="muted small" style={{ marginTop: 6 }}>Sets aimed at each muscle a week × sessions. Lifts that only help (a press for the triceps) count at half and aren’t in the bars.{why.coverage.some((c) => c.priority) ? ' The thin line marks a balanced week.' : ''}</p>
            <h3 className="why-h">Your week</h3>
            <div className="week-strip">
              {why.sessions.map((s, i) => (
                <div key={i} className={`week-day${i === todayIndex ? ' today' : ''}`} aria-current={i === todayIndex ? 'date' : undefined}>
                  <span className="wd-bar" style={{ height: Math.round(Math.min(1, s.minutes / why.minutes.cap) * 60) }} />
                  <b>{s.title}</b>
                  <span className="muted small">{s.minutes} min</span>
                </div>
              ))}
            </div>
          </details>
          {todayNote && <p className="wd-note"><span className="dot" aria-hidden />{todayNote}</p>}
        </>
      )}
      <button className="ghost full" style={{ marginTop: 10 }} onClick={onClose}>Close</button>
    </Sheet>
  );
}
