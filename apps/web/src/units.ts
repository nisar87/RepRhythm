/**
 * Load display units (ONB-04). Loads are stored and sent in kg; people who chose imperial see and
 * enter pounds. The choice comes from the profile (Today view) and is cached as a non-private pref.
 */
const KEY = 'rr.pref.units';
export const LB_PER_KG = 2.20462;

export type Units = 'metric' | 'imperial';
export const getUnits = (): Units => (localStorage.getItem(KEY) === 'imperial' ? 'imperial' : 'metric');
export const setUnits = (u: Units) => localStorage.setItem(KEY, u);
export const loadUnit = (u: Units = getUnits()) => (u === 'imperial' ? 'lb' : 'kg');

const r = (n: number, step: number) => Math.round(n / step) * step;
/** kg → number shown (lb rounded to 0.5, kg to 0.01). */
export function toShown(kg: number, u: Units = getUnits()): number {
  if (u === 'imperial') return Math.round(r(kg * LB_PER_KG, 0.5) * 10) / 10;
  // Plate steps (1.25, 2.5 …) stay exact; a weight converted from pounds shows one decimal, not 45.36.
  const quarter = Math.abs(kg * 4 - Math.round(kg * 4)) < 0.01;
  return quarter ? Math.round(kg * 100) / 100 : Math.round(kg * 10) / 10;
}
/** Number entered → kg to store. */
export function fromShown(v: number, u: Units = getUnits()): number {
  return u === 'imperial' ? Math.round((v / LB_PER_KG) * 100) / 100 : v;
}
/** "102.5 kg" or "226 lb". */
export const fmtLoad = (kg: number, u: Units = getUnits()) => `${toShown(kg, u)} ${loadUnit(u)}`;
/** Rewrites "100 kg" inside server text (progression notes) for imperial users. */
export function localizeText(text: string, u: Units = getUnits()): string {
  return u === 'imperial' ? text.replace(/(\d+(?:\.\d+)?) ?kg\b/g, (_, n: string) => fmtLoad(Number(n), u)) : text;
}
/** Stepper step in the shown unit: 5 lb for plates and dumbbells, 10 lb for machines. */
export const loadStep = (machine: boolean, u: Units = getUnits()) => (u === 'imperial' ? (machine ? 10 : 5) : machine ? 5 : 2.5);

/** Whole minutes read as minutes (cardio), shorter holds as seconds. */
export function fmtDur(s: number): string {
  return s >= 120 && s % 60 === 0 ? `${s / 60} min` : `${s}s`;
}

/**
 * One logged set, written the same way on every screen (final UX audit H5): weight first, then
 * reps — "12 kg × 10", "Medium band × 12", "45s", "10 reps".
 */
export function fmtSet(s: { reps: number | null; loadKg: number | null; bandLevel: string | null; durationSeconds: number | null }, u: Units = getUnits()): string {
  const amount = s.durationSeconds ? fmtDur(s.durationSeconds) : `${s.reps ?? 0}`;
  if (s.loadKg) return `${fmtLoad(s.loadKg, u)} × ${amount}`;
  if (s.bandLevel) return `${s.bandLevel[0]!.toUpperCase()}${s.bandLevel.slice(1)} band × ${amount}`;
  return s.durationSeconds ? amount : `${amount} ${s.reps === 1 ? 'rep' : 'reps'}`;
}
