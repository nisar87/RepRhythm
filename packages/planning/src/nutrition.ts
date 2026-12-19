/**
 * NUT-01 / NUT-02: deterministic daily nutrition targets and recovery guidance.
 * No Claude call. Every number comes from the documented method below, so the
 * same inputs always give the same card. Method and sources: docs/nutrition.md.
 */
import type { Goal, ProfileData, RestrictionCode } from '@reprhythm/contracts';

export const NUTRITION_METHOD = 'nutrition-v1';

/** Non-exercise activity factor applied to resting energy (training is added separately). */
export const ACTIVITY_FACTOR = {
  mostly_sitting: 1.25,
  on_feet_some: 1.4,
  on_feet_most: 1.55,
  physical_job: 1.7,
} as const;

/** Mixed resistance training including rest between sets (Compendium of Physical Activities 2024, ~3.5–5 METs). */
export const TRAINING_MET = 4.0;

/**
 * Optional session energy estimate (PRG-02): a rounded range, never added to the
 * daily target. Gross kcal = MET × kg × hours, with the Compendium 2024 range for
 * resistance training including rest (3.5–5 METs). Duration is the actual time
 * between start and finish when known (capped at 3 h), otherwise the plan's.
 */
export function sessionEnergyRange(weightKg: number | null, minutes: number | null, basis: 'actual' | 'planned'): { lowKcal: number; highKcal: number; minutes: number; basis: 'actual' | 'planned'; source: string } | null {
  if (!weightKg || !minutes || minutes < 5) return null;
  const m = Math.min(minutes, 180);
  const kcal = (met: number) => Math.round((met * weightKg * (m / 60)) / 10) * 10;
  return { lowKcal: kcal(3.5), highKcal: kcal(5), minutes: Math.round(m), basis, source: 'Compendium of Physical Activities 2024: resistance training, 3.5–5 METs' };
}

export type NutritionInputs = Pick<ProfileData, 'ageYears' | 'heightCm' | 'weightKg' | 'equationSex' | 'baselineActivity' | 'primaryGoal' | 'experience' | 'weekdays' | 'sessionMinutes'>;

export type MissingInput = 'heightCm' | 'weightKg' | 'equationSex' | 'baselineActivity';

export interface NutritionTargets {
  available: true;
  method: typeof NUTRITION_METHOD;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  /** Maintenance estimate before the goal adjustment, for the explanation line. */
  maintenanceKcal: number;
  goalAdjustment: 'deficit' | 'surplus' | 'none';
  /** Short plain-language lines explaining where the numbers come from. */
  basis: string[];
}

export type NutritionResult = NutritionTargets | { available: false; method: typeof NUTRITION_METHOD; missing: MissingInput[] };

const round = (n: number, step: number) => Math.round(n / step) * step;

/** Mifflin-St Jeor (1990) resting energy expenditure, kcal/day. */
export function restingEnergy(weightKg: number, heightCm: number, ageYears: number, sex: 'male' | 'female'): number {
  return 10 * weightKg + 6.25 * heightCm - 5 * ageYears + (sex === 'male' ? 5 : -161);
}

/** Average daily energy from planned resistance training: net METs × kg × hours per week ÷ 7. */
export function trainingEnergyPerDay(weightKg: number, sessionsPerWeek: number, sessionMinutes: number): number {
  return ((TRAINING_MET - 1) * weightKg * (sessionsPerWeek * sessionMinutes)) / 60 / 7;
}

export function nutritionTargets(p: NutritionInputs): NutritionResult {
  const missing: MissingInput[] = [];
  if (p.heightCm == null) missing.push('heightCm');
  if (p.weightKg == null) missing.push('weightKg');
  if (p.equationSex == null) missing.push('equationSex');
  if (p.baselineActivity == null) missing.push('baselineActivity');
  if (missing.length) return { available: false, method: NUTRITION_METHOD, missing };
  const kg = p.weightKg!;
  const cm = p.heightCm!;

  const ree = restingEnergy(kg, cm, p.ageYears, p.equationSex!);
  const maintenance = ree * ACTIVITY_FACTOR[p.baselineActivity!] + trainingEnergyPerDay(kg, p.weekdays.length, p.sessionMinutes);

  let kcal = maintenance;
  let goalAdjustment: NutritionTargets['goalAdjustment'] = 'none';
  if (p.primaryGoal === 'fat_loss') {
    // ~20% deficit, at most 500 kcal, never below resting energy.
    kcal = Math.max(maintenance - Math.min(0.2 * maintenance, 500), ree);
    goalAdjustment = 'deficit';
  } else if (p.primaryGoal === 'muscle_gain') {
    // Small surplus; trained lifters gain muscle more slowly, so less for them.
    const pct = p.experience === 'intermediate' || p.experience === 'experienced' ? 0.05 : 0.1;
    kcal = maintenance + Math.min(pct * maintenance, 300);
    goalAdjustment = 'surplus';
  }
  kcal = round(kcal, 50);

  // Protein per kg; for BMI over 30 use the weight at BMI 27 so the target stays realistic.
  const bmi = kg / (cm / 100) ** 2;
  const refKg = bmi > 30 ? 27 * (cm / 100) ** 2 : kg;
  const perKg = p.primaryGoal === 'fat_loss' ? 2.0 : 1.6;
  const proteinG = round(perKg * refKg, 5);
  // Fat: 25% of energy, at least 0.6 g per kg of reference weight.
  const fatG = round(Math.max((0.25 * kcal) / 9, 0.6 * refKg), 5);
  const carbsG = Math.max(0, round((kcal - proteinG * 4 - fatG * 9) / 4, 5));

  const basis = [
    `About ${round(maintenance, 50)} kcal keeps your weight steady, from your height, weight, age, daily activity and ${p.weekdays.length} training days.`,
    goalAdjustment === 'deficit' ? 'Set a little below that for steady fat loss (about 0.5–1% of body weight a week).'
      : goalAdjustment === 'surplus' ? 'Set a little above that to support muscle gain with minimal fat gain.'
      : 'Set at that level to maintain.',
    `Protein ${perKg} g per kg${refKg !== kg ? ' of a reference weight' : ''} supports ${p.primaryGoal === 'fat_loss' ? 'keeping muscle while losing fat' : 'building and keeping muscle'}.`,
  ];
  return { available: true, method: NUTRITION_METHOD, kcal, proteinG, carbsG, fatG, maintenanceKcal: round(maintenance, 50), goalAdjustment, basis };
}

export interface RecoveryGuide {
  sleep: { minHours: number; maxHours: number; line: string };
  fluids: { litresLow: number; litresHigh: number; line: string; extra: string[] };
  /** Shown first when a clinician-relevant restriction is active. */
  clinicianNote: string | null;
  /** Short limits shown beside the guidance they apply to, from active restriction codes. */
  limits: { energy: string | null; fluids: string | null };
}

const CLINICIAN_CODES: RestrictionCode[] = ['high_blood_pressure', 'blood_sugar', 'other'];

/** Which doctor's limits to show next to each piece of guidance. */
function clinicianLimits(codes: RestrictionCode[]): RecoveryGuide['limits'] {
  const bp = codes.includes('high_blood_pressure');
  const sugar = codes.includes('blood_sugar');
  const other = codes.includes('other');
  const energy = sugar ? 'Blood sugar: your doctor’s carb and calorie advice comes first.' : other ? 'A doctor’s calorie or diet limits come first.' : null;
  const fluids = bp ? 'Blood pressure: your doctor’s fluid and salt limits come first.' : other ? 'A doctor’s fluid limits come first.' : null;
  return { energy, fluids };
}

/** NUT-02: age-based sleep range and a general fluid guide. Guidance only; nothing to log. */
export function recoveryGuide(p: Pick<ProfileData, 'ageYears' | 'equationSex' | 'sessionMinutes'>, activeCodes: RestrictionCode[] = []): RecoveryGuide {
  const sleep = p.ageYears >= 65 ? { minHours: 7, maxHours: 8 } : { minHours: 7, maxHours: 9 };
  // EFSA adequate total water 2.5 L (men) / 2.0 L (women); about 20% comes from food, so drinks ≈ 2.0 / 1.6 L.
  const fluids = p.equationSex === 'male' ? { litresLow: 2.0, litresHigh: 2.0 } : p.equationSex === 'female' ? { litresLow: 1.6, litresHigh: 1.6 } : { litresLow: 1.6, litresHigh: 2.0 };
  const fl = fluids.litresLow === fluids.litresHigh ? `${fluids.litresLow} L` : `${fluids.litresLow}–${fluids.litresHigh} L`;
  const hasClinician = activeCodes.some((c) => CLINICIAN_CODES.includes(c));
  return {
    sleep: { ...sleep, line: `Aim for ${sleep.minHours}–${sleep.maxHours} hours most nights. Muscle recovers and adapts while you sleep.` },
    fluids: {
      ...fluids,
      line: `About ${fl} of drinks a day, plus water from food.`,
      extra: [
        `On training days add roughly 0.5 L per hour of training${p.sessionMinutes >= 45 ? ` (about ${round(0.5 * (p.sessionMinutes / 60), 0.25)} L for your sessions)` : ''}.`,
        'In hot weather or when you sweat a lot, drink more. Pale yellow urine is a good sign.',
      ],
    },
    clinicianNote: hasClinician ? 'If a doctor has given you limits for fluids, salt, sugar or calories, follow those. They come before anything shown here.' : null,
    limits: clinicianLimits(activeCodes),
  };
}

export const goalLabel: Record<Goal, string> = { muscle_gain: 'Muscle gain', fat_loss: 'Fat loss', strength: 'Strength', maintenance: 'Maintenance' };
