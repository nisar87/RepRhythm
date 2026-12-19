import { useState } from 'react';
import { FULL_GYM_PRESET, HOME_BANDS_PRESET, EQUIPMENT, type EquipmentId, type Experience, type Goal, type RestrictionCode, type Target } from '@reprhythm/contracts';
import { api } from '../api.js';
import { Chips, ErrorNote, MultiChips, WEEKDAYS, humanize } from '../ui.js';

export interface ProfileDraft {
  ageYears: number | null;
  experience: Experience | null;
  yearsTrained: number | null;
  goals: Goal[];
  focusAreas: Target[];
  weekdays: number[];
  sessionMinutes: number;
  defaultSetting: 'gym' | 'home';
  gym: EquipmentId[] | null;
  home: EquipmentId[] | null;
  miniBands: string;
  longBands: string;
  restrictions: RestrictionCode[];
}

const GOALS: { value: Goal; label: string }[] = [
  { value: 'muscle_gain', label: 'Build muscle' },
  { value: 'strength', label: 'Get stronger' },
  { value: 'fat_loss', label: 'Lose fat' },
  { value: 'maintenance', label: 'Stay fit' },
];
const FOCUS: { value: Target; label: string }[] = [
  { value: 'glutes', label: 'Glutes' },
  { value: 'quads', label: 'Legs' },
  { value: 'chest', label: 'Chest' },
  { value: 'lats', label: 'Back' },
  { value: 'side_delts', label: 'Shoulders' },
  { value: 'biceps', label: 'Arms' },
  { value: 'abs', label: 'Core' },
];
const RESTRICTIONS: { value: RestrictionCode; label: string; hint: string }[] = [
  { value: 'avoid_heavy_straining', label: 'Avoid heavy straining', hint: 'No max-effort lifts or breath-holding' },
  { value: 'high_blood_pressure', label: 'High blood pressure', hint: 'Avoids straining and head-down positions' },
  { value: 'no_jumping', label: 'No jumping', hint: '' },
  { value: 'no_floor_work', label: 'No lying on the floor', hint: '' },
  { value: 'blood_sugar', label: 'Blood sugar condition', hint: 'Recorded for your plan; no automatic changes yet' },
];
export const HOME_OPTIONS: EquipmentId[] = ['bodyweight', 'floor_mat', 'wall', 'chair', 'step_or_box', 'mini_loop_band', 'long_loop_band', 'tube_band_handles', 'door_anchor', 'dumbbell', 'kettlebell', 'pullup_bar', 'stability_ball'];

export const emptyDraft = (): ProfileDraft => ({
  ageYears: null, experience: null, yearsTrained: null, goals: [], focusAreas: [], weekdays: [0, 2, 4], sessionMinutes: 60,
  defaultSetting: 'gym', gym: [...FULL_GYM_PRESET], home: null, miniBands: 'light, medium, heavy', longBands: '', restrictions: [],
});

export const splitBands = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean).slice(0, 8);

export function toPayload(d: ProfileDraft, revision: number) {
  return {
    expectedRevision: revision,
    profile: {
      ageYears: d.ageYears, goals: d.goals, primaryGoal: d.goals[0], focusAreas: d.focusAreas, startingPoint: null,
      experience: d.experience, yearsTrained: d.yearsTrained, weekdays: [...d.weekdays].sort(), sessionMinutes: d.sessionMinutes,
      defaultSetting: d.defaultSetting, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, units: 'metric',
      baselineActivity: null, heightCm: null, weightKg: null, equationSex: null,
    },
    equipment: [
      ...(d.gym ? [{ setting: 'gym', items: d.gym, bandLevels: { mini: splitBands(d.miniBands), long: splitBands(d.longBands) } }] : []),
      ...(d.home ? [{ setting: 'home', items: d.home, bandLevels: { mini: splitBands(d.miniBands), long: splitBands(d.longBands) } }] : []),
    ],
    restrictions: d.restrictions.map((code) => ({ code, duration: 'ongoing', note: null, clinicianProvided: false })),
  };
}

const STEPS = ['About you', 'Goals', 'Schedule', 'Where you train', 'Equipment', 'Health'];

export function Onboarding({ name, onDone, initial, revision = 0, existing = [] }: { name: string; onDone: () => void; initial?: ProfileDraft; revision?: number; existing?: { id: string; code: RestrictionCode }[] }) {
  const [d, setD] = useState<ProfileDraft>(initial ?? emptyDraft());
  const [step, setStep] = useState(0);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<ProfileDraft>) => setD({ ...d, ...p });

  const valid = [
    d.ageYears !== null && d.ageYears >= 18 && d.ageYears <= 100 && d.experience !== null,
    d.goals.length > 0,
    d.weekdays.length > 0,
    !!(d.gym || d.home) && !!(d.defaultSetting === 'gym' ? d.gym : d.home),
    true,
    true,
  ][step];

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await api('PUT', '/me/profile', toPayload(d, revision));
      if (revision > 0) {
        // Edits: add newly ticked restrictions, resolve unticked ones.
        for (const code of d.restrictions) if (!existing.some((r) => r.code === code)) await api('POST', '/me/restrictions', { code, duration: 'ongoing', note: null, clinicianProvided: false });
        for (const r of existing) if (!d.restrictions.includes(r.code)) await api('POST', `/me/restrictions/${r.id}/resolve`, {});
      }
      // Personalise in the background; Today already has a starter plan.
      void api('POST', '/me/programs/prepare', { force: false }).catch(() => undefined);
      onDone();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <p className="muted small">{revision === 0 ? `Hi ${name} — ` : ''}Step {step + 1} of {STEPS.length}</p>
      <div className="progress"><div style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} /></div>
      <h1>{STEPS[step]}</h1>

      {step === 0 && (
        <>
          <label htmlFor="age">Age</label>
          <input id="age" inputMode="numeric" value={d.ageYears ?? ''} onChange={(e) => set({ ageYears: e.target.value ? Number(e.target.value.replace(/\D/g, '')) : null })} />
          {d.ageYears !== null && d.ageYears < 18 && <p className="note">RepRhythm is for adults (18+).</p>}
          <label>Training experience</label>
          <Chips value={d.experience} onChange={(experience) => set({ experience })} options={[
            { value: 'beginner', label: 'New to it' }, { value: 'returning', label: 'Coming back' },
            { value: 'intermediate', label: '1–3 years' }, { value: 'experienced', label: '3+ years' },
          ]} />
          <label htmlFor="yrs">Years of consistent training (optional)</label>
          <input id="yrs" inputMode="numeric" value={d.yearsTrained ?? ''} onChange={(e) => set({ yearsTrained: e.target.value ? Math.min(60, Number(e.target.value.replace(/\D/g, ''))) : null })} />
        </>
      )}

      {step === 1 && (
        <>
          <p className="muted">Pick one or more. The first one you pick is your main goal.</p>
          <MultiChips options={GOALS} value={d.goals} onChange={(goals) => set({ goals: goals.slice(0, 4) })} />
          <label>Extra focus (optional)</label>
          <MultiChips options={FOCUS} value={d.focusAreas} onChange={(focusAreas) => set({ focusAreas: focusAreas.slice(0, 4) })} />
        </>
      )}

      {step === 2 && (
        <>
          <label>Which days do you want to train?</label>
          <MultiChips options={WEEKDAYS.map((w, i) => ({ value: i, label: w }))} value={d.weekdays} onChange={(weekdays) => set({ weekdays })} />
          <label>Usual session length</label>
          <Chips value={d.sessionMinutes} onChange={(sessionMinutes) => set({ sessionMinutes })} options={[30, 45, 60, 75, 90].map((m) => ({ value: m, label: `${m} min` }))} />
          <p className="muted small">You can shorten any day when you’re short on time.</p>
        </>
      )}

      {step === 3 && (
        <>
          <div className="check"><input type="checkbox" id="g" checked={!!d.gym} onChange={(e) => set({ gym: e.target.checked ? [...FULL_GYM_PRESET] : null, defaultSetting: e.target.checked ? d.defaultSetting : 'home' })} /><label htmlFor="g" style={{ margin: 0, color: 'inherit' }}>I train at a gym</label></div>
          <div className="check"><input type="checkbox" id="h" checked={!!d.home} onChange={(e) => set({ home: e.target.checked ? [...HOME_BANDS_PRESET] : null, defaultSetting: e.target.checked ? d.defaultSetting : 'gym' })} /><label htmlFor="h" style={{ margin: 0, color: 'inherit' }}>I train at home</label></div>
          {d.gym && d.home && (
            <>
              <label>Where do you usually train?</label>
              <Chips value={d.defaultSetting} onChange={(defaultSetting) => set({ defaultSetting })} options={[{ value: 'gym', label: 'Gym' }, { value: 'home', label: 'Home' }]} />
              <p className="muted small">You can switch any day on the Today screen.</p>
            </>
          )}
        </>
      )}

      {step === 4 && (
        <>
          {d.gym && (
            <>
              <h2>Gym equipment</h2>
              <p className="muted small">We’ve ticked what a full commercial gym usually has. Untick anything yours doesn’t have.</p>
              <EquipmentList options={[...EQUIPMENT]} value={d.gym} onChange={(gym) => set({ gym })} />
            </>
          )}
          {d.home && (
            <>
              <h2>Home equipment</h2>
              <EquipmentList options={HOME_OPTIONS} value={d.home} onChange={(home) => set({ home })} />
            </>
          )}
          {(d.home?.includes('mini_loop_band') || d.gym?.includes('mini_loop_band')) && (
            <>
              <label>Your loop bands, lightest to heaviest (comma separated)</label>
              <input value={d.miniBands} onChange={(e) => set({ miniBands: e.target.value })} />
            </>
          )}
          {(d.home?.includes('long_loop_band') || d.gym?.includes('long_loop_band')) && (
            <>
              <label>Your long bands, lightest to heaviest</label>
              <input value={d.longBands} onChange={(e) => set({ longBands: e.target.value })} placeholder="e.g. red, black, purple" />
            </>
          )}
        </>
      )}

      {step === 5 && (
        <>
          <p className="muted">Tick anything that should shape your plan. You can change this any time.</p>
          {RESTRICTIONS.map((r) => (
            <div className="check" key={r.value}>
              <input type="checkbox" id={r.value} checked={d.restrictions.includes(r.value)} onChange={(e) => set({ restrictions: e.target.checked ? [...d.restrictions, r.value] : d.restrictions.filter((x) => x !== r.value) })} />
              <label htmlFor={r.value} style={{ margin: 0, color: 'inherit' }}>{r.label}{r.hint && <span className="muted small"> — {r.hint}</span>}</label>
            </div>
          ))}
          <p className="note">RepRhythm isn’t medical advice. If you have a condition, follow your clinician’s guidance on how hard to train.</p>
        </>
      )}

      <ErrorNote error={error} />
      <div className="row" style={{ marginTop: 20 }}>
        {step > 0 && <button type="button" onClick={() => setStep(step - 1)}>Back</button>}
        {step < STEPS.length - 1 ? (
          <button type="button" className="primary" disabled={!valid} onClick={() => setStep(step + 1)}>Next</button>
        ) : (
          <button type="button" className="primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : revision === 0 ? 'Build my plan' : 'Save'}</button>
        )}
      </div>
    </div>
  );
}

function EquipmentList({ options, value, onChange }: { options: EquipmentId[]; value: EquipmentId[]; onChange: (v: EquipmentId[]) => void }) {
  return (
    <div>
      {options.map((id) => (
        <div className="check" key={id}>
          <input type="checkbox" id={`eq-${id}`} checked={value.includes(id)} onChange={(e) => onChange(e.target.checked ? [...value, id] : value.filter((x) => x !== id))} />
          <label htmlFor={`eq-${id}`} style={{ margin: 0, color: 'inherit' }}>{humanize(id)}</label>
        </div>
      ))}
    </div>
  );
}
