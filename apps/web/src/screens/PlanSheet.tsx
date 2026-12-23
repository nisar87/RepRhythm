import { useEffect, useRef, useState } from 'react';
import type { Goal, PoseSet, Target } from '@reprhythm/contracts';
import { api } from '../api.js';
import { ExerciseArt, TILE, muscleName } from '../Art.js';
import { ErrorNote, WEEKDAYS } from '../ui.js';

/** The week's plan as a sheet to read, save as PDF or send to someone. */
type Item = { name: string; role: string; sets: number; repsMin: number | null; repsMax: number | null; durationSeconds: number | null; restSeconds: number; rirTarget: number | null; pose: PoseSet | null; alt: { start: string; finish: string } | null; mainTargets: Target[]; perSide?: boolean };
type Session = { title: string; weekdays: number[]; minutes: number | null; setting: 'gym' | 'home'; items: Item[] };
export type SheetData = { name: string | null; goals: Goal[]; primaryGoal: Goal; experience: string; focusAreas: Target[]; weekdays: number[]; sessionMinutes: number; startDate: string; blockWeeks: number; sessions: Session[] };
type Nutrition = { targets: { available: true; kcal: number; proteinG: number; carbsG: number; fatG: number } | { available: false }; recovery?: { fluids?: { litresLow: number; litresHigh: number } } };

const GOAL: Record<Goal, string> = { muscle_gain: 'Build muscle', strength: 'Get stronger', fat_loss: 'Lose fat', maintenance: 'Stay fit' };
const ROLE: Record<string, string> = { anchor: 'Main lift', primary: 'Main lift', conditioning: 'Cardio' };
const TINTS = [TILE.lilac, TILE.sage, TILE.peach];

export const dose = (i: Pick<Item, 'sets' | 'repsMin' | 'repsMax' | 'durationSeconds'> & { perSide?: boolean }) => {
  const side = i.perSide ? ' per side' : '';
  if (i.durationSeconds) return `${i.sets} × ${i.durationSeconds >= 60 && i.durationSeconds % 60 === 0 ? `${i.durationSeconds / 60} min` : `${i.durationSeconds}s`}${side}`;
  return `${i.sets} × ${i.repsMin === i.repsMax ? i.repsMin : `${i.repsMin}–${i.repsMax}`}${side}`;
};
/** The seven weekdays (0 = Monday) starting from the plan's first day, so a week can begin on Saturday. */
export const weekFrom = (startDate: string) => {
  const first = (new Date(`${startDate}T12:00:00Z`).getUTCDay() + 6) % 7;
  return [...Array(7).keys()].map((k) => (first + k) % 7);
};
export const restText = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s}s`);

export function PlanSheet({ onClose }: { onClose: () => void }) {
  const [data, setData] = useState<SheetData | null>(null);
  const [food, setFood] = useState<Nutrition | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api<SheetData>('GET', '/me/plan/sheet').then(setData).catch(setError);
    api<Nutrition>('GET', '/me/nutrition').then(setFood).catch(() => setFood(null));
  }, []);

  const save = async () => {
    if (!ref.current || !data) return;
    setBusy(true);
    setNote(null);
    try {
      const { sheetPdf } = await import('../pdf.js');
      const file = await sheetPdf(ref.current, `RepRhythm plan${data.name ? ` - ${data.name}` : ''}.pdf`);
      const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
      if (nav.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file], title: 'My training plan' }); } catch (e) { if ((e as Error).name !== 'AbortError') throw e; }
      } else {
        const url = URL.createObjectURL(file);
        const a = Object.assign(document.createElement('a'), { href: url, download: file.name });
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30_000);
        setNote('PDF saved to your downloads.');
      }
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  const t = food?.targets.available ? food.targets : null;
  const water = food?.recovery?.fluids;
  return (
    <div className="ps-wrap" role="dialog" aria-label="Your plan">
      <div className="ps-bar">
        <button className="ghost" onClick={onClose} aria-label="Close">‹ Back</button>
        <button className="primary ps-save" disabled={!data || busy} onClick={() => void save()}>{busy ? 'Making PDF…' : 'Save or share PDF'}</button>
      </div>
      {note && <p className="note-soft" role="status">{note}</p>}
      <ErrorNote error={error} />
      {!data && !error && <p className="muted">Loading your plan…</p>}
      {data && (
        <div className="ps" ref={ref}>
          <section className="ps-block ps-cover">
            <div className="ps-brand">RepRhythm</div>
            <h1 className="ps-title">{data.name ? `${data.name}’s` : 'Your'} training plan</h1>
            <div className="ps-chips">
              <span>{GOAL[data.primaryGoal]}</span>
              <span>{data.weekdays.length} days a week</span>
              <span>{data.sessionMinutes} min</span>
              <span>{data.sessions[0]?.setting === 'home' ? 'Home' : 'Gym'}</span>
              {data.focusAreas.length > 0 && <span>Focus: {data.focusAreas.map(muscleName).join(', ')}</span>}
            </div>
            <div className="ps-week" aria-label="Your week">
              {weekFrom(data.startDate).map((wd) => {
                const d = WEEKDAYS[wd]!;
                const s = data.sessions.find((x) => x.weekdays.includes(wd));
                return (
                  <div key={d} className={`ps-day ${s ? 'on' : ''}`}>
                    <b>{d}</b>
                    <span>{s ? s.title : 'Rest'}</span>
                  </div>
                );
              })}
            </div>
          </section>

          {t && (
            <section className="ps-block ps-food" aria-label="Daily food targets">
              <div className="ps-h">Every day</div>
              <div className="ps-macros">
                <div className="m kcal"><b>{t.kcal.toLocaleString('en')}</b><span>kcal</span></div>
                <div className="m"><b>{t.proteinG}<small>g</small></b><span>Protein</span></div>
                <div className="m"><b>{t.carbsG}<small>g</small></b><span>Carbs</span></div>
                <div className="m"><b>{t.fatG}<small>g</small></b><span>Fat</span></div>
                {water && <div className="m"><b>{water.litresLow === water.litresHigh ? water.litresLow : `${water.litresLow}–${water.litresHigh}`}<small>L</small></b><span>Water</span></div>}
              </div>
            </section>
          )}

          <section className="ps-block ps-rules" aria-label="How to train">
            <div className="r"><b>1–2</b><span>reps left in the tank on the last set</span></div>
            <div className="r"><b>+1</b><span>rep first; at the top of the range, add weight</span></div>
            <div className="r"><b>{data.blockWeeks}</b><span>weeks, then a few exercises change</span></div>
          </section>

          {data.sessions.map((s, si) => (
            <section key={si} className="ps-block ps-session">
              <header className="ps-sh">
                <div>
                  <div className="ps-days">{s.weekdays.map((w) => WEEKDAYS[w]).join(' · ') || `Day ${si + 1}`}</div>
                  <h2>{s.title}</h2>
                </div>
                <div className="ps-meta">{s.items.length} exercises{s.minutes ? <><br />~{s.minutes} min</> : null}</div>
              </header>
              <ol className="ps-list">
                {s.items.map((i, k) => (
                  <li key={k} className="ps-ex">
                    <div className="ps-art" style={{ background: TINTS[k % TINTS.length] }}>
                      <ExerciseArt pose={i.pose} targets={i.mainTargets} bg={TINTS[k % TINTS.length]} labels={false} layout="row" title={i.alt ? `${i.alt.start}. ${i.alt.finish}` : i.name} />
                    </div>
                    <div className="ps-txt">
                      <div className="ps-name"><span className="ps-n">{k + 1}</span>{i.name}</div>
                      <div className="ps-tags">
                        {ROLE[i.role] && <span className="lead">{ROLE[i.role]}</span>}
                        {i.mainTargets.slice(0, 1).map((m) => <span key={m}>{muscleName(m)}</span>)}
                      </div>
                    </div>
                    <div className="ps-dose">
                      <b>{dose(i)}</b>
                      <span>rest {restText(i.restSeconds)}</span>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          ))}
          <footer className="ps-block ps-foot">RepRhythm · plan from {new Date(`${data.startDate}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })} · stop any exercise that hurts</footer>
        </div>
      )}
    </div>
  );
}
