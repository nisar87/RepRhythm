import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Chips, ErrorNote, LoadFailed, OfflineNote, Sheet, isOffline } from '../ui.js';
import { KEYS } from '../local.js';

type Activity = 'mostly_sitting' | 'on_feet_some' | 'on_feet_most' | 'physical_job';
interface Targets { available: true; kcal: number; proteinG: number; carbsG: number; fatG: number; maintenanceKcal: number; goalAdjustment: 'deficit' | 'surplus' | 'none'; basis: string[] }
interface Unavailable { available: false; missing: string[] }
interface Recovery { sleep: { minHours: number; maxHours: number; line: string }; fluids: { litresLow: number; litresHigh: number; line: string; extra: string[] }; clinicianNote: string | null; limits?: { energy: string | null; fluids: string | null } }
interface BodyInputs { heightCm: number | null; weightKg: number | null; equationSex: 'male' | 'female' | null; baselineActivity: Activity | null; units: 'metric' | 'imperial' }
interface View { targets: Targets | Unavailable; recovery: Recovery; body: BodyInputs; revision: number }

const ACTIVITY: { value: Activity; label: string; hint: string }[] = [
  { value: 'mostly_sitting', label: 'Mostly sitting', hint: 'Desk work, driving, studying' },
  { value: 'on_feet_some', label: 'On my feet some', hint: 'Teaching, retail, light walking' },
  { value: 'on_feet_most', label: 'On my feet most', hint: 'Nursing, waiting tables, lots of walking' },
  { value: 'physical_job', label: 'Physical job', hint: 'Building, farm work, carrying loads' },
];

export function NutritionScreen() {
  const [view, setView] = useState<View | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [editing, setEditing] = useState(false);
  const [how, setHow] = useState(false);
  const [recDetails, setRecDetails] = useState(false);
  const [offline, setOffline] = useState<false | 'offline' | 'stale'>(false);
  // The last copy stays on the phone (wiped on sign-out), so the targets still show offline.
  const [retrying, setRetrying] = useState(false);
  const load = () =>
    api<View>('GET', '/me/nutrition')
      .then((v) => { setView(v); setOffline(false); setError(null); localStorage.setItem(KEYS.nutrition, JSON.stringify(v)); })
      .catch((e) => {
        const cached = localStorage.getItem(KEYS.nutrition);
        // Offline or a server fault: the saved targets beat a blank screen (final UX audit H3).
        if (cached) { setView(JSON.parse(cached) as View); setOffline(isOffline(e) ? 'offline' : 'stale'); } else setError(e);
      });
  useEffect(() => {
    void load();
    const onOnline = () => void load();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, []);
  const retry = async () => { setRetrying(true); await load(); setRetrying(false); };

  if (!view) {
    return (
      <div>
        <h1 style={{ marginTop: 4 }}>Nutrition</h1>
        {error ? <LoadFailed what="your targets" error={error} busy={retrying} onRetry={() => void retry()} offlineText="Your calorie, protein, sleep and drinks targets show here once you’re back online." /> : <p className="muted loading" role="status" aria-busy="true">Loading…</p>}
      </div>
    );
  }
  const t = view.targets;
  const r = view.recovery;

  return (
    <div>
      <h1 style={{ marginTop: 4 }}>Nutrition</h1>
      {offline && <OfflineNote text={offline === 'offline' ? undefined : 'Couldn’t refresh · showing your saved copy'} />}

      {t.available ? (
        <>
          <div className="tile white">
            <div className="k">Daily target · starting estimate</div>
            <div className="nut-kcal"><span>{t.kcal.toLocaleString()}</span> kcal</div>
            <MacroBar t={t} />
            {r.limits?.energy && <Limit text={r.limits.energy} />}
          </div>
          <div className="bento3">
            <Macro label="Protein" grams={t.proteinG} cls="m-protein" />
            <Macro label="Carbs" grams={t.carbsG} cls="m-carbs" />
            <Macro label="Fat" grams={t.fatG} cls="m-fat" />
          </div>
          <div className="row" style={{ marginTop: 10, gap: 10, alignItems: 'stretch' }}>
            <button className="full" onClick={() => setHow(true)}>How it’s worked out</button>
            <button className="full" onClick={() => setEditing(true)}>Edit my details</button>
          </div>
        </>
      ) : (
        <div className="tile white">
          <div className="k">Daily target</div>
          <div className="v" style={{ fontSize: '1.2rem' }}>Add a few details to see your calories and protein</div>
          <div className="s" style={{ fontSize: '.9rem' }}>Optional. Your workouts work the same without them.</div>
          <button className="primary" style={{ marginTop: 12 }} onClick={() => setEditing(true)}>Add details</button>
        </div>
      )}

      <h2 style={{ margin: '22px 0 0' }}>Recovery</h2>
      <div className="bento2">
        <div className="tile lilac">
          <MoonIcon />
          <div className="k">Sleep</div>
          <div className="v">{r.sleep.minHours}–{r.sleep.maxHours} h</div>
          <div className="s">a night</div>
        </div>
        <div className="tile lilac">
          <DropIcon />
          <div className="k">Water and drinks</div>
          <div className="v">{r.fluids.litresLow === r.fluids.litresHigh ? r.fluids.litresLow : `${r.fluids.litresLow}–${r.fluids.litresHigh}`} L</div>
          <div className="s">a day, more in hot weather and on training days</div>
          {r.limits?.fluids && <Limit text={r.limits.fluids} />}
        </div>
      </div>
      <button className="ghost full" style={{ marginTop: 6 }} onClick={() => setRecDetails(true)}>Sleep and drinks details</button>
      <p className="note-soft" style={{ marginTop: 8 }}>General estimates, not medical advice. Nothing here needs logging.</p>

      {recDetails && (
        <Sheet onClose={() => setRecDetails(false)}>
          <h2 style={{ marginTop: 0 }}>Sleep and drinks</h2>
          {r.clinicianNote && <Limit text={r.clinicianNote} />}
          <p>{r.sleep.line}</p>
          <p>{r.fluids.line}</p>
          <ul>{r.fluids.extra.map((x) => <li key={x} style={{ marginBottom: 6 }}>{x}</li>)}</ul>
          <p className="note">Sleep ranges follow the US National Sleep Foundation and AASM. Drinks follow EFSA’s adequate water intake, less the share that comes from food. Both are general estimates.</p>
          <button className="ghost full" onClick={() => setRecDetails(false)}>Close</button>
        </Sheet>
      )}

      {how && t.available && (
        <Sheet onClose={() => setHow(false)}>
          <h2 style={{ marginTop: 0 }}>How this is worked out</h2>
          {r.limits?.energy && <Limit text={r.limits.energy} />}
          <ul>{t.basis.map((b) => <li key={b} style={{ marginBottom: 6 }}>{b}</li>)}</ul>
          <p className="note">Resting energy uses the Mifflin-St Jeor equation. Training energy uses published activity values for weight training. If your weight trend over 2–3 weeks doesn’t match your goal, adjust by about 100–200 kcal.</p>
          <button className="ghost full" onClick={() => setHow(false)}>Close</button>
        </Sheet>
      )}
      {editing && <InputsSheet view={view} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); void load(); }} />}
    </div>
  );
}

/** A doctor's limit, shown beside the guidance it overrides. */
function Limit({ text }: { text: string }) {
  return <div className="limit" role="note"><span aria-hidden>⚕</span> {text}</div>;
}

function Macro({ label, grams, cls }: { label: string; grams: number; cls: string }) {
  return (
    <div className="tile white">
      <div className={`dot ${cls}`} aria-hidden />
      <div className="k">{label}</div>
      <div className="v">{grams} g</div>
    </div>
  );
}

/** Share of calories from each macro, as one bar. */
function MacroBar({ t }: { t: Targets }) {
  const p = t.proteinG * 4, c = t.carbsG * 4, f = t.fatG * 9, sum = p + c + f || 1;
  const pct = (n: number) => `${Math.round((n / sum) * 100)}%`;
  return (
    <div className="macro-bar" role="img" aria-label={`Calories from protein ${pct(p)}, carbs ${pct(c)}, fat ${pct(f)}`}>
      <span className="m-protein" style={{ width: pct(p) }} />
      <span className="m-carbs" style={{ width: pct(c) }} />
      <span className="m-fat" style={{ width: pct(f) }} />
    </div>
  );
}

function InputsSheet({ view, onClose, onSaved }: { view: View; onClose: () => void; onSaved: () => void }) {
  const b = view.body;
  const [imperial, setImperial] = useState(b.units === 'imperial');
  const [cm, setCm] = useState<string>(b.heightCm ? String(b.heightCm) : '');
  const [kg, setKg] = useState<string>(b.weightKg ? String(b.weightKg) : '');
  // Round to whole inches first, so 182.8 cm reads 6 ft 0 in, never 5 ft 12 in.
  const totalIn = b.heightCm ? Math.round(b.heightCm / 2.54) : null;
  const [ft, setFt] = useState<string>(totalIn !== null ? String(Math.floor(totalIn / 12)) : '');
  const [inch, setInch] = useState<string>(totalIn !== null ? String(totalIn % 12) : '');
  const [lb, setLb] = useState<string>(b.weightKg ? String(Math.round(b.weightKg * 2.20462)) : '');
  const [sex, setSex] = useState(b.equationSex);
  const [activity, setActivity] = useState(b.baselineActivity);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  const heightCm = imperial ? (Number(ft) * 12 + Number(inch || 0)) * 2.54 : Number(cm);
  const weightKg = imperial ? Number(lb) / 2.20462 : Number(kg);
  const okH = heightCm >= 120 && heightCm <= 230;
  const okW = weightKg >= 35 && weightKg <= 300;
  const ready = okH && okW && sex && activity;

  const save = async () => {
    setBusy(true);
    try {
      await api('PUT', '/me/nutrition/inputs', { heightCm: Math.round(heightCm * 10) / 10, weightKg: Math.round(weightKg * 10) / 10, equationSex: sex, baselineActivity: activity, units: imperial ? 'imperial' : 'metric', expectedRevision: view.revision });
      onSaved();
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  };

  return (
    <Sheet onClose={onClose}>
      <h2 style={{ marginTop: 0 }}>Your details</h2>
      <p className="muted small" style={{ marginTop: 0 }}>Used only to estimate your daily calories and protein. They stay private.</p>
      <Chips label="Units" options={[{ value: 'metric', label: 'cm / kg' }, { value: 'imperial', label: 'ft / lb' }]} value={imperial ? 'imperial' : 'metric'} onChange={(v) => setImperial(v === 'imperial')} />

      <label htmlFor="nh">Height</label>
      {imperial ? (
        <div className="row"><span className="unit-field"><input id="nh" inputMode="numeric" placeholder="ft" aria-label="Height feet" value={ft} onChange={(e) => setFt(e.target.value)} /><span className="unit" aria-hidden="true">ft</span></span><span className="unit-field"><input inputMode="numeric" placeholder="in" aria-label="Height inches" value={inch} onChange={(e) => setInch(e.target.value)} /><span className="unit" aria-hidden="true">in</span></span></div>
      ) : (<span className="unit-field"><input id="nh" inputMode="decimal" placeholder="cm" value={cm} onChange={(e) => setCm(e.target.value)} /><span className="unit" aria-hidden="true">cm</span></span>)}
      <label htmlFor="nw">Weight</label>
      {imperial ? <span className="unit-field"><input id="nw" inputMode="decimal" placeholder="lb" value={lb} onChange={(e) => setLb(e.target.value)} /><span className="unit" aria-hidden="true">lb</span></span> : <span className="unit-field"><input id="nw" inputMode="decimal" placeholder="kg" value={kg} onChange={(e) => setKg(e.target.value)} /><span className="unit" aria-hidden="true">kg</span></span>}
      <p className="note" style={{ margin: '4px 0 0' }}>Height and weight set your resting energy and protein.</p>

      <label>For the calorie formula</label>
      <Chips label="For the calorie formula" options={[{ value: 'female', label: 'Female' }, { value: 'male', label: 'Male' }]} value={sex} onChange={setSex} />
      <p className="note" style={{ margin: '4px 0 0' }}>The equation differs by about 160 kcal between the two.</p>

      <label>Outside workouts, you’re…</label>
      <div className="stack">
        {ACTIVITY.map((a) => (
          <button key={a.value} type="button" role="radio" aria-checked={activity === a.value} className={`chip block ${activity === a.value ? 'on' : ''}`} onClick={() => setActivity(a.value)}>
            <b>{a.label}</b> <span className="small">· {a.hint}</span>
          </button>
        ))}
      </div>
      <p className="note" style={{ margin: '4px 0 0' }}>Your training days are added separately.</p>

      <ErrorNote error={error} />
      <button className="primary" style={{ marginTop: 14 }} disabled={!ready || busy} onClick={() => void save()}>Show my targets</button>
      <button className="ghost full" onClick={onClose}>Cancel</button>
    </Sheet>
  );
}

const MoonIcon = () => (
  <svg className="tile-icon" viewBox="0 0 24 24" aria-hidden><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" fill="currentColor" /></svg>
);
const DropIcon = () => (
  <svg className="tile-icon" viewBox="0 0 24 24" aria-hidden><path d="M12 3s6 6.6 6 11a6 6 0 0 1-12 0c0-4.4 6-11 6-11Z" fill="currentColor" /></svg>
);
