/**
 * First-time setup (and "Edit my setup"): one decision per screen, picture
 * cards and taps. Typing is only for age, height and weight. Progress is kept
 * on this device so a closed tab resumes where it left off.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { FULL_GYM_PRESET, type EquipmentId, type Experience, type Goal, type RestrictionCode, type Target } from '@reprhythm/contracts';
import { AREA_TARGET, PRIORITY_AREAS, priorityAreas, type PriorityArea } from '@reprhythm/planning';
import { api } from '../api.js';
import { ErrorNote, NumBox, WEEKDAYS, humanize } from '../ui.js';
import { BodyMap } from '../BodyMap.js';
import { EquipmentPicker, HOME_BASE, kitPayload, isStandardGym, type PlaceKit } from '../EquipmentPicker.js';
import { BalancePicto, BothPicto, CalendarPicto, ClockPicto, EquipPicto, ExperiencePicto, GoalPicto, GymPicto, HomePicto, LimitPicto, RulerPicto, StartPicto, TargetPicto, type StartingPoint } from '../Pictos.js';

export { HOME_OPTIONS } from '../EquipmentPicker.js';

export interface ProfileDraft {
  ageYears: number | null;
  experience: Experience | null;
  yearsTrained: number | null;
  goals: Goal[];
  startingPoint: StartingPoint | null;
  /** null = not answered yet; [] = balanced. */
  priorities: PriorityArea[] | null;
  weekdays: number[];
  sessionMinutes: number;
  defaultSetting: 'gym' | 'home';
  gym: PlaceKit | null;
  home: PlaceKit | null;
  restrictions: RestrictionCode[];
  /** Per selected limit: for now or ongoing, from a clinician, private note. */
  limitInfo: Partial<Record<RestrictionCode, LimitInfo>>;
  units: 'metric' | 'imperial';
  heightCm: number | null;
  weightKg: number | null;
  equationSex: 'male' | 'female' | null;
  baselineActivity: 'mostly_sitting' | 'on_feet_some' | 'on_feet_most' | 'physical_job' | null;
}

const GOALS: { value: Goal; label: string; hint: string }[] = [
  { value: 'muscle_gain', label: 'Build muscle', hint: 'More size' },
  { value: 'strength', label: 'Get stronger', hint: 'Lift more' },
  { value: 'fat_loss', label: 'Lose fat', hint: 'Keep muscle' },
  { value: 'maintenance', label: 'Stay fit', hint: 'Feel good' },
];
const EXPERIENCE: { value: Experience; label: string; hint: string }[] = [
  { value: 'beginner', label: 'New to it', hint: 'Under 6 months' },
  { value: 'returning', label: 'Coming back', hint: 'After a break' },
  { value: 'intermediate', label: '1–3 years', hint: 'Regular training' },
  { value: 'experienced', label: '3+ years', hint: 'Consistent' },
];
const STARTS: { value: StartingPoint; label: string }[] = [
  { value: 'muscular', label: 'Muscular' }, { value: 'fairly_lean', label: 'Lean' }, { value: 'extra_weight', label: 'Some extra weight' }, { value: 'unsure', label: 'Not sure' },
];
const LIMITS: { value: RestrictionCode; label: string; does: string }[] = [
  { value: 'avoid_heavy_straining', label: 'Avoid heavy straining', does: 'Every set stops 2+ reps short. Breathe out on effort.' },
  { value: 'high_blood_pressure', label: 'High blood pressure', does: 'No straining or head-down moves. 2+ reps in reserve.' },
  { value: 'no_jumping', label: 'No jumping', does: 'Jumps and hops are swapped out.' },
  { value: 'no_floor_work', label: 'No floor exercises', does: 'Nothing lying on the floor; standing or bench versions instead.' },
  { value: 'blood_sugar', label: 'Blood sugar condition', does: 'Recorded. Follow your doctor on food and timing.' },
];
export interface LimitInfo { temporary: boolean; clinician: boolean; note: string }
const DEFAULT_LIMIT: LimitInfo = { temporary: false, clinician: false, note: '' };
/** Limits where a clinician may have set exercise limits: ask once, kindly. */
const CLINICAL: ReadonlySet<RestrictionCode> = new Set(['high_blood_pressure', 'blood_sugar', 'avoid_heavy_straining']);
export const restrictionInput = (code: RestrictionCode, i: LimitInfo | undefined) => ({
  code,
  duration: i?.temporary ? 'temporary' : 'ongoing',
  note: i?.note.trim() ? i.note.trim().slice(0, 280) : null,
  clinicianProvided: !!i?.clinician,
});
const sameLimit = (i: LimitInfo, r: { duration?: string; clinicianProvided?: boolean; note?: string | null }) =>
  (i.temporary ? 'temporary' : 'ongoing') === (r.duration ?? 'ongoing') && i.clinician === !!r.clinicianProvided && (i.note.trim() || null) === (r.note ?? null);

/** Shown under a chosen limit: for now or ongoing; a doctor's limits; a private note. */
function LimitFollowUp({ code, info, onChange }: { code: RestrictionCode; info: LimitInfo; onChange: (i: LimitInfo) => void }) {
  const [noteOpen, setNoteOpen] = useState(info.note !== '');
  return (
    <div className="followup limit-fu">
      <div className="seg" role="group" aria-label="How long">
        <button type="button" className={info.temporary ? 'on' : ''} aria-pressed={info.temporary} onClick={() => onChange({ ...info, temporary: true })}>For now</button>
        <button type="button" className={!info.temporary ? 'on' : ''} aria-pressed={!info.temporary} onClick={() => onChange({ ...info, temporary: false })}>Ongoing</button>
      </div>
      {CLINICAL.has(code) && (
        <div>
          <span className="small" style={{ marginRight: 8 }}>Doctor gave you limits?</span>
          <span className="seg" role="group" aria-label="Doctor's limits">
            <button type="button" className={info.clinician ? 'on' : ''} aria-pressed={info.clinician} onClick={() => { onChange({ ...info, clinician: true }); setNoteOpen(true); }}>Yes</button>
            <button type="button" className={!info.clinician ? 'on' : ''} aria-pressed={!info.clinician} onClick={() => onChange({ ...info, clinician: false })}>No</button>
          </span>
          {info.clinician && <p className="small" style={{ margin: '6px 0 0' }}>Their limits come first. Skip anything they rule out with Swap → “I’d rather not”.</p>}
        </div>
      )}
      {noteOpen ? (
        <input style={{ marginTop: 8 }} aria-label="Private note" maxLength={280} placeholder={info.clinician ? 'What did they say? (private)' : 'Note (optional, only you see it)'} value={info.note} onChange={(e) => onChange({ ...info, note: e.target.value })} />
      ) : (
        <button type="button" className="ghost small" style={{ marginTop: 6 }} onClick={() => setNoteOpen(true)}>+ Add a private note</button>
      )}
      {info.temporary && <p className="muted small" style={{ margin: '6px 0 0' }}>Mark it resolved in Settings when it’s better.</p>}
    </div>
  );
}

const ACTIVITY: { value: NonNullable<ProfileDraft['baselineActivity']>; label: string }[] = [
  { value: 'mostly_sitting', label: 'Mostly sitting' }, { value: 'on_feet_some', label: 'On my feet some' },
  { value: 'on_feet_most', label: 'On my feet most' }, { value: 'physical_job', label: 'Physical job' },
];
const DAY_PRESETS: { label: string; days: number[] }[] = [
  { label: '2 days', days: [1, 4] }, { label: '3 days', days: [0, 2, 4] }, { label: '4 days', days: [0, 1, 3, 4] },
  { label: '5 days', days: [0, 1, 2, 3, 4] }, { label: '6 days', days: [0, 1, 2, 3, 4, 5] },
];
const MINUTES = [30, 45, 60, 75, 90];

export const emptyDraft = (): ProfileDraft => ({
  ageYears: null, experience: null, yearsTrained: null, goals: [], startingPoint: null, priorities: null, weekdays: [0, 2, 4], sessionMinutes: 60,
  defaultSetting: 'gym', gym: null, home: null, restrictions: [], limitInfo: {}, units: 'metric', heightCm: null, weightKg: null, equationSex: null, baselineActivity: null,
});

const listOf = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);

/** Same rule as the plan builder and “Why this plan?”: at most three areas, in stored order. */
export const areasFromTargets = (t: readonly Target[]): PriorityArea[] => priorityAreas(t);

export function toPayload(d: ProfileDraft, revision: number) {
  return {
    expectedRevision: revision,
    profile: {
      ageYears: d.ageYears, goals: d.goals, primaryGoal: d.goals[0], focusAreas: (d.priorities ?? []).map((a) => AREA_TARGET[a]), startingPoint: d.startingPoint,
      experience: d.experience, yearsTrained: d.yearsTrained, weekdays: [...d.weekdays].sort(), sessionMinutes: d.sessionMinutes,
      defaultSetting: d.defaultSetting, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, units: d.units,
      baselineActivity: d.baselineActivity, heightCm: d.heightCm, weightKg: d.weightKg, equationSex: d.equationSex,
    },
    equipment: [
      ...(d.gym ? [{ setting: 'gym', ...kitPayload(d.gym) }] : []),
      ...(d.home ? [{ setting: 'home', ...kitPayload(d.home) }] : []),
    ],
    restrictions: d.restrictions.map((code) => restrictionInput(code, d.limitInfo[code])),
  };
}

type StepId = 'goal' | 'level' | 'focus' | 'days' | 'time' | 'place' | 'gym' | 'home' | 'limits' | 'body' | 'summary';
const stepsFor = (d: ProfileDraft): StepId[] => ['goal', 'level', 'focus', 'days', 'time', 'place', ...(d.gym ? ['gym' as const] : []), ...(d.home ? ['home' as const] : []), 'limits', 'body', 'summary'];
const TITLES: Record<StepId, string> = {
  goal: 'What’s your main goal?', level: 'How much have you trained?', focus: 'Any area to prioritise?', days: 'Which days can you train?',
  time: 'How long per session?', place: 'Where do you train?', gym: 'Your gym', home: 'What do you have at home?',
  limits: 'Anything to work around?', body: 'A little about you', summary: 'Your setup',
};

const STORE = 'rr.setup.v2';
const loadSaved = (): { d: ProfileDraft; step: StepId } | null => {
  try {
    const s = JSON.parse(localStorage.getItem(STORE) ?? 'null');
    return s && s.d && s.step ? { d: { ...emptyDraft(), ...s.d }, step: s.step } : null;
  } catch {
    return null;
  }
};

export function Onboarding({ name, onDone, onCancel, initial, revision = 0, existing = [] }: { name: string; onDone: () => void; onCancel?: () => void; initial?: ProfileDraft; revision?: number; existing?: { id: string; code: RestrictionCode; duration?: string; clinicianProvided?: boolean; note?: string | null }[] }) {
  const editing = revision > 0;
  const saved = editing ? null : loadSaved();
  const [d, setD] = useState<ProfileDraft>(initial ?? saved?.d ?? emptyDraft());
  const [step, setStep] = useState<StepId>(editing ? 'summary' : saved?.step ?? 'goal');
  const [fromSummary, setFromSummary] = useState(editing);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [prioMode, setPrioMode] = useState(!!d.priorities?.length);
  const set = (p: Partial<ProfileDraft>) => setD((x) => ({ ...x, ...p }));

  useEffect(() => {
    if (!editing) localStorage.setItem(STORE, JSON.stringify({ d, step }));
  }, [d, step, editing]);

  const steps = stepsFor(d);
  const i = Math.max(0, steps.indexOf(step));
  const go = (s: StepId) => { setStep(s); window.scrollTo(0, 0); };
  const next = () => go(fromSummary && step !== 'place' ? 'summary' : steps[Math.min(i + 1, steps.length - 1)]!);
  const back = () => (i === 0 ? onCancel?.() : go(fromSummary && step !== 'summary' ? 'summary' : steps[i - 1]!));
  const edit = (s: StepId) => { setFromSummary(true); go(s); };

  const ageOk = d.ageYears !== null && d.ageYears >= 18 && d.ageYears <= 100;
  const bodyOk = ageOk && (d.heightCm === null || (d.heightCm >= 120 && d.heightCm <= 230)) && (d.weightKg === null || (d.weightKg >= 35 && d.weightKg <= 300));
  const valid: Record<StepId, boolean> = {
    goal: d.goals.length > 0, level: d.experience !== null, focus: d.priorities !== null && (!prioMode || d.priorities.length > 0),
    days: d.weekdays.length > 0, time: true, place: !!(d.gym || d.home), gym: !!d.gym && d.gym.items.length > 1, home: true,
    limits: true, body: bodyOk, summary: bodyOk && d.goals.length > 0 && d.experience !== null && d.priorities !== null && !!(d.gym || d.home),
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await api('PUT', '/me/profile', toPayload(d, revision));
      if (editing) {
        for (const r of existing) {
          const info = d.limitInfo[r.code];
          const changed = d.restrictions.includes(r.code) && info && !sameLimit(info, r);
          if (!d.restrictions.includes(r.code) || changed) await api('POST', `/me/restrictions/${r.id}/resolve`, {});
        }
        for (const code of d.restrictions) {
          const old = existing.find((r) => r.code === code);
          const info = d.limitInfo[code];
          if (!old || (info && !sameLimit(info, old))) await api('POST', '/me/restrictions', restrictionInput(code, info));
        }
      }
      localStorage.removeItem(STORE);
      // Personalise in the background; Today already has a starter plan.
      void api('POST', '/me/programs/prepare', { force: false }).catch(() => undefined);
      onDone();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  const pickPlace = (p: 'gym' | 'home' | 'both') => {
    const gym = p !== 'home' ? d.gym ?? { items: [...FULL_GYM_PRESET], mini: ['light', 'medium', 'heavy'], long: ['light', 'medium', 'heavy'] } : null;
    const home = p !== 'gym' ? d.home ?? { items: [...HOME_BASE], mini: [], long: [] } : null;
    set({ gym, home, defaultSetting: p === 'both' ? d.defaultSetting : p });
  };
  const place = d.gym && d.home ? 'both' : d.gym ? 'gym' : d.home ? 'home' : null;

  return (
    <div className="wizard">
      <div className="wz-top">
        {(i > 0 || onCancel) ? <button type="button" className="ghost wz-back" onClick={back} aria-label="Back">‹ Back</button> : <span />}
        <span className="small muted">{step === 'summary' ? '' : `${i + 1} of ${steps.length - 1}`}</span>
      </div>
      {step !== 'summary' && <div className="progress"><div style={{ width: `${((i + 1) / (steps.length - 1)) * 100}%` }} /></div>}
      {i === 0 && !editing && <p className="muted" style={{ margin: '8px 0 0' }}>Hi {name}! A few taps and your plan is ready.</p>}
      <h1 className="wz-title">{TITLES[step]}</h1>

      {step === 'goal' && (
        <>
          <p className="muted small wz-sub">Tap one. Add a second if you like.</p>
          <div className="pick-grid">
            {GOALS.map((g) => {
              const n = d.goals.indexOf(g.value);
              return (
                <button key={g.value} type="button" className={`pick ${n >= 0 ? 'on' : ''}`} aria-pressed={n >= 0}
                  onClick={() => set({ goals: n >= 0 ? d.goals.filter((x) => x !== g.value) : [...d.goals, g.value].slice(-2) })}>
                  {n >= 0 && d.goals.length > 1 && <span className="pick-badge">{n === 0 ? 'Main' : '2nd'}</span>}
                  <GoalPicto goal={g.value} size={64} /><b>{g.label}</b><span className="small muted">{g.hint}</span>
                </button>
              );
            })}
          </div>
          <h3 className="wz-h3">Where are you starting? <span className="muted small">(optional)</span></h3>
          <div className="pick-grid four">
            {STARTS.map((s) => (
              <button key={s.value} type="button" className={`pick xs ${d.startingPoint === s.value ? 'on' : ''}`} aria-pressed={d.startingPoint === s.value}
                onClick={() => set({ startingPoint: d.startingPoint === s.value ? null : s.value })}>
                <StartPicto kind={s.value} size={44} /><span>{s.label}</span>
              </button>
            ))}
          </div>
        </>
      )}

      {step === 'level' && (
        <div className="pick-grid">
          {EXPERIENCE.map((x) => (
            <button key={x.value} type="button" className={`pick ${d.experience === x.value ? 'on' : ''}`} aria-pressed={d.experience === x.value} onClick={() => set({ experience: x.value })}>
              <ExperiencePicto level={x.value} size={64} /><b>{x.label}</b><span className="small muted">{x.hint}</span>
            </button>
          ))}
        </div>
      )}

      {step === 'focus' && (
        <>
          <div className="pick-grid">
            <button type="button" className={`pick ${!prioMode && d.priorities?.length === 0 ? 'on' : ''}`} aria-pressed={!prioMode && d.priorities?.length === 0} onClick={() => { setPrioMode(false); set({ priorities: [] }); }}>
              <BalancePicto size={60} /><b>Balanced</b><span className="small muted">Even work everywhere</span>
            </button>
            <button type="button" className={`pick ${prioMode ? 'on' : ''}`} aria-pressed={prioMode}
              onClick={() => { setPrioMode(true); set({ priorities: d.priorities ?? [] }); }}>
              <TargetPicto size={60} /><b>Prioritise an area</b><span className="small muted">Extra work there</span>
            </button>
          </div>
          {prioMode && d.priorities && (
            <>
              <p className="muted small wz-sub">Tap the body. Up to three areas.</p>
              <BodyMap value={d.priorities} onChange={(priorities) => set({ priorities })} />
              <p className="note-soft">✓ You’ll still train your whole body every week.{d.priorities.length > 0 && ` ${listOf(d.priorities.map((a) => PRIORITY_AREAS[a].label))} get${d.priorities.length === 1 ? 's' : ''} extra sets.`}</p>
            </>
          )}
        </>
      )}

      {step === 'days' && (
        <>
          <div className="row wrap" style={{ marginBottom: 14 }}>
            {DAY_PRESETS.map((p) => {
              const on = p.days.length === d.weekdays.length && p.days.every((x) => d.weekdays.includes(x));
              return <button key={p.label} type="button" className={`chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => set({ weekdays: p.days })}>{p.label}</button>;
            })}
          </div>
          <div className="day-row" role="group" aria-label="Training days">
            {WEEKDAYS.map((w, n) => {
              const on = d.weekdays.includes(n);
              return (
                <button key={w} type="button" className={`day ${on ? 'on' : ''}`} aria-pressed={on} aria-label={w}
                  onClick={() => set({ weekdays: on ? d.weekdays.filter((x) => x !== n) : [...d.weekdays, n].sort() })}>{w.slice(0, 2)}</button>
              );
            })}
          </div>
          <p className="muted small" style={{ marginTop: 14 }}><CalendarInline /> {d.weekdays.length} day{d.weekdays.length === 1 ? '' : 's'} a week. Missed a day? The next workout waits for you.</p>
        </>
      )}

      {step === 'time' && (
        <>
          <div className="pick-grid three">
            {MINUTES.map((m) => (
              <button key={m} type="button" className={`pick sm ${d.sessionMinutes === m ? 'on' : ''}`} aria-pressed={d.sessionMinutes === m} onClick={() => set({ sessionMinutes: m })}>
                <ClockPicto minutes={m} size={48} /><b>{m} min</b>
              </button>
            ))}
          </div>
          <p className="muted small">Includes warm-up, rests and moving between exercises. You can shorten any single day.</p>
        </>
      )}

      {step === 'place' && (
        <>
          <div className="pick-grid three">
            {([['gym', 'Gym', <GymPicto size={56} />], ['home', 'Home', <HomePicto size={56} />], ['both', 'Both', <BothPicto size={56} />]] as const).map(([v, label, icon]) => (
              <button key={v} type="button" className={`pick ${place === v ? 'on' : ''}`} aria-pressed={place === v} onClick={() => pickPlace(v)}>{icon}<b>{label}</b></button>
            ))}
          </div>
          {place === 'both' && (
            <>
              <h3 className="wz-h3">Where do you usually train?</h3>
              <div className="pick-grid">
                {(['gym', 'home'] as const).map((s) => (
                  <button key={s} type="button" className={`pick sm row-pick ${d.defaultSetting === s ? 'on' : ''}`} aria-pressed={d.defaultSetting === s} onClick={() => set({ defaultSetting: s })}>
                    {s === 'gym' ? <GymPicto size={36} /> : <HomePicto size={36} />}<b>{s === 'gym' ? 'Gym' : 'Home'}</b>
                  </button>
                ))}
              </div>
              <p className="muted small">Switch any day on Today. Each place keeps its own equipment.</p>
            </>
          )}
        </>
      )}

      {step === 'gym' && d.gym && <EquipmentPicker setting="gym" value={d.gym} onChange={(gym) => set({ gym })} />}
      {step === 'home' && d.home && <EquipmentPicker setting="home" value={d.home} onChange={(home) => set({ home })} />}

      {step === 'limits' && (
        <>
          <div className="stack">
            <button type="button" className={`pick wide ${d.restrictions.length === 0 ? 'on' : ''}`} aria-pressed={d.restrictions.length === 0} onClick={() => set({ restrictions: [] })}>
              <LimitPicto code="none" size={44} /><span className="wide-text"><b>Nothing to work around</b></span>
            </button>
            {LIMITS.map((l) => {
              const on = d.restrictions.includes(l.value);
              return (
                <div key={l.value}>
                  <button type="button" className={`pick wide ${on ? 'on' : ''}`} aria-pressed={on}
                    onClick={() => set({ restrictions: on ? d.restrictions.filter((x) => x !== l.value) : [...d.restrictions, l.value] })}>
                    <LimitPicto code={l.value} size={44} />
                    <span className="wide-text"><b>{l.label}</b>{on && <span className="small">{l.does}</span>}</span>
                    <span className={`tick ${on ? 'on' : ''}`} aria-hidden>{on ? '✓' : ''}</span>
                  </button>
                  {on && <LimitFollowUp code={l.value} info={d.limitInfo[l.value] ?? DEFAULT_LIMIT} onChange={(i) => set({ limitInfo: { ...d.limitInfo, [l.value]: i } })} />}
                </div>
              );
            })}
          </div>
          <p className="muted small">Pain in one exercise? Tap “Hurts” during the workout and it’s swapped. RepRhythm isn’t medical advice.</p>
        </>
      )}

      {step === 'body' && <BodyStep d={d} set={set} />}

      {step === 'summary' && <Summary d={d} edit={edit} />}

      <ErrorNote error={error} />
      <div className="wz-actions">
        {step === 'summary' ? (
          <button type="button" className="primary" disabled={busy || !valid.summary} onClick={() => void save()}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Build my plan'}</button>
        ) : (
          <>
            <button type="button" className="primary" disabled={!valid[step]} onClick={next}>{fromSummary && step !== 'place' ? 'Done' : 'Next'}</button>
            {step === 'body' && ageOk && (d.heightCm === null || d.weightKg === null) && <p className="muted small center">Height and weight can wait. Add them later in Nutrition.</p>}
          </>
        )}
        {step === 'summary' && !valid.summary && <p className="muted small center">Add your age to finish.</p>}
      </div>
    </div>
  );
}

const SHORT: Partial<Record<EquipmentId, string>> = { mini_loop_band: 'Mini bands', long_loop_band: 'Long bands', dumbbell: 'Dumbbells', pullup_bar: 'Pull-up bar', step_or_box: 'Step', door_anchor: 'Door anchor' };

const CalendarInline = () => <span style={{ verticalAlign: 'middle', display: 'inline-block' }}><CalendarPicto size={20} /></span>;

function BodyStep({ d, set }: { d: ProfileDraft; set: (p: Partial<ProfileDraft>) => void }) {
  const imp = d.units === 'imperial';
  const fromCm = (cm: number | null) => {
    if (cm === null) return { ft: null, inch: null };
    let ft = Math.floor(cm / 2.54 / 12);
    let inch = Math.round(cm / 2.54 - ft * 12);
    if (inch === 12) { ft += 1; inch = 0; }
    return { ft, inch };
  };
  const [fi, setFi] = useState<{ ft: number | null; inch: number | null }>(() => fromCm(d.heightCm));
  const ft = fi.ft, inch = fi.inch;
  const setFtIn = (f: number | null, n: number | null) => {
    setFi({ ft: f, inch: n });
    set({ heightCm: f === null ? null : Math.round(((f * 12) + (n ?? 0)) * 2.54 * 10) / 10 });
  };
  return (
    <>
      <div className="card body-card">
        <label htmlFor="age">Age</label>
        <NumBox id="age" value={d.ageYears} unit="years" onChange={(v) => set({ ageYears: v === null ? null : Math.round(v) })} />
        {d.ageYears !== null && d.ageYears < 18 && <p className="note">RepRhythm is for adults (18+).</p>}
      </div>
      <div className="card body-card">
        <div className="spread">
          <div className="row"><RulerPicto size={32} /><b>Height and weight</b></div>
          <div className="seg" role="group" aria-label="Units">
            <button type="button" className={!imp ? 'on' : ''} aria-pressed={!imp} onClick={() => set({ units: 'metric' })}>cm · kg</button>
            <button type="button" className={imp ? 'on' : ''} aria-pressed={imp} onClick={() => { setFi(fromCm(d.heightCm)); set({ units: 'imperial' }); }}>ft · lb</button>
          </div>
        </div>
        <p className="muted small" style={{ margin: '6px 0 0' }}>Used only for your calorie and drinks guide. Optional.</p>
        <div className="row wrap" style={{ gap: 14, marginTop: 8 }}>
          {imp ? (
            <span className="row"><NumBox id="ft" width={56} value={ft} unit="ft" onChange={(v) => setFtIn(v, inch)} /><NumBox id="in" width={56} value={inch} unit="in" onChange={(v) => setFtIn(ft, v)} /></span>
          ) : (
            <NumBox id="h" value={d.heightCm} unit="cm" onChange={(v) => set({ heightCm: v })} />
          )}
          <NumBox id="w" value={d.weightKg === null ? null : imp ? Math.round(d.weightKg * 2.2046) : d.weightKg} unit={imp ? 'lb' : 'kg'}
            onChange={(v) => set({ weightKg: v === null ? null : imp ? Math.round((v / 2.2046) * 10) / 10 : v })} />
        </div>
        <label>For the calorie formula</label>
        <div className="row wrap">
          {(['female', 'male'] as const).map((s) => <button key={s} type="button" className={`chip ${d.equationSex === s ? 'on' : ''}`} aria-pressed={d.equationSex === s} onClick={() => set({ equationSex: d.equationSex === s ? null : s })}>{s === 'female' ? 'Female' : 'Male'}</button>)}
        </div>
        <label>Outside workouts, you’re…</label>
        <div className="row wrap">
          {ACTIVITY.map((a) => <button key={a.value} type="button" className={`chip ${d.baselineActivity === a.value ? 'on' : ''}`} aria-pressed={d.baselineActivity === a.value} onClick={() => set({ baselineActivity: d.baselineActivity === a.value ? null : a.value })}>{a.label}</button>)}
        </div>
      </div>
    </>
  );
}

function Summary({ d, edit }: { d: ProfileDraft; edit: (s: StepId) => void }) {
  const tile = (s: StepId, icon: ReactNode, label: string, value: string) => (
    <button key={s} type="button" className="sum-tile" onClick={() => edit(s)} aria-label={`${label}: ${value}. Change`}>
      <span className="sum-icon">{icon}</span>
      <span className="sum-text"><span className="small muted">{label}</span><b>{value}</b></span>
      <span className="sum-edit" aria-hidden>›</span>
    </button>
  );
  const kit = (k: PlaceKit | null, s: 'gym' | 'home') => {
    if (!k) return '';
    if (s === 'gym') return isStandardGym(k.items) ? 'Standard gym' : `${k.items.length} items`;
    const extras = k.items.filter((x) => !HOME_BASE.includes(x));
    if (extras.length === 0) return 'No equipment';
    const name = (x: EquipmentId) => {
      const band = x === 'mini_loop_band' ? k.mini : x === 'long_loop_band' ? k.long : null;
      const lv = band ? band.filter((b) => b !== 'unsure').map((b) => b[0]!.toUpperCase()).join('·') : '';
      return `${SHORT[x] ?? humanize(x)}${lv ? ` (${lv})` : ''}`;
    };
    return extras.map(name).join(', ');
  };
  const focus = d.priorities?.length ? `${d.priorities.map((a) => PRIORITY_AREAS[a].label).join(' + ')} first` : 'Balanced';
  const goal = d.goals.map((g) => GOALS.find((x) => x.value === g)!.label).join(' + ');
  return (
    <>
      <div className="sum-grid">
        {tile('goal', d.goals[0] ? <GoalPicto goal={d.goals[0]} size={36} /> : null, 'Goal', goal || 'Pick one')}
        {tile('level', d.experience ? <ExperiencePicto level={d.experience} size={36} /> : null, 'Experience', EXPERIENCE.find((x) => x.value === d.experience)?.label ?? '—')}
        {tile('focus', d.priorities?.length ? <TargetPicto size={36} /> : <BalancePicto size={36} />, 'Focus', focus)}
        {tile('days', <CalendarPicto size={36} />, 'Days', `${d.weekdays.length} a week · ${d.weekdays.map((n) => WEEKDAYS[n]!.slice(0, 2)).join(' ')}`)}
        {tile('time', <ClockPicto minutes={d.sessionMinutes} size={36} />, 'Each session', `${d.sessionMinutes} min`)}
        {d.gym && tile('gym', <GymPicto size={36} />, d.home && d.defaultSetting === 'gym' ? 'Gym · usual' : 'Gym', kit(d.gym, 'gym'))}
        {d.home && tile('home', <HomePicto size={36} />, d.gym && d.defaultSetting === 'home' ? 'Home · usual' : 'Home', kit(d.home, 'home'))}
        {tile('limits', <LimitPicto code={d.restrictions[0] ?? 'none'} size={36} />, 'Work around', d.restrictions.length ? d.restrictions.map((r) => LIMITS.find((l) => l.value === r)?.label ?? r).join(', ') : 'Nothing')}
        {tile('body', <EquipPicto id="bodyweight" size={36} />, 'About you', [d.ageYears ? `${d.ageYears} yrs` : 'Age needed', d.heightCm && d.weightKg ? 'height & weight' : 'add sizes later'].join(' · '))}
      </div>
      <p className="muted small">Tap anything to change it. Your plan uses all of this; “Why this plan?” on Today shows how.</p>
    </>
  );
}
