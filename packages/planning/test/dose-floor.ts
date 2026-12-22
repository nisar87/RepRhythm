/**
 * Specialisation (D-41): with focus areas, focus muscles keep at least their balanced
 * dose and the rest keep at least two thirds of it (about double what maintains muscle,
 * Bickel 2011), still trained twice a week.
 */
export const doseFloor = (muscle: string, base: number, focus: readonly string[]): number =>
  focus.includes(muscle) ? base : Math.ceil((base * 2) / 3);
