/** Local-date arithmetic. Dates are YYYY-MM-DD strings in the user's IANA zone. */

export function localDateInZone(instant: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(instant);
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function localHourInZone(instant: Date, timeZone: string): number {
  const h = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', hourCycle: 'h23' }).format(instant);
  return Number(h);
}

function toUtcNoon(date: string): Date {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d, 12));
}

export function addDays(date: string, days: number): string {
  const t = toUtcNoon(date);
  t.setUTCDate(t.getUTCDate() + days);
  return t.toISOString().slice(0, 10);
}

/** b − a in whole calendar days. */
export function daysBetween(a: string, b: string): number {
  return Math.round((toUtcNoon(b).getTime() - toUtcNoon(a).getTime()) / 86_400_000);
}

/** ISO weekday: 0 = Monday … 6 = Sunday. */
export function isoWeekday(date: string): number {
  return (toUtcNoon(date).getUTCDay() + 6) % 7;
}

/** The first day of the week holding `date`, for a week that begins on `startsOn` (0 = Monday … 6 = Sunday). */
export function weekStartOf(date: string, startsOn: number | null | undefined): string {
  return addDays(date, -((isoWeekday(date) - (startsOn ?? 0) + 7) % 7));
}

export type GreetingPart = 'morning' | 'afternoon' | 'evening' | 'night';

/** 05–11 morning, 12–16 afternoon, 17–21 evening, otherwise night. */
export function greetingPart(hour: number): GreetingPart {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 22) return 'evening';
  return 'night';
}

export function greeting(name: string | null, hour: number): string {
  const part = greetingPart(hour);
  // Late night still reads as evening until 3 am; from 3 am it is morning.
  const lead = part === 'night' ? (hour >= 22 || hour < 3 ? 'Good evening' : 'Good morning') : `Good ${part}`;
  return name ? `${lead}, ${name}` : lead;
}
