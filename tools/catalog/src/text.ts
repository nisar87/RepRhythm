/** Small deterministic text helpers used by the importer. */

export function toSnakeId(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/¾/g, '3_4')
    .replace(/&/g, ' and ')
    .replace(/'/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_+/g, '_')
    .slice(0, 80)
    .replace(/_+$/g, '');
}

/** Split instruction paragraphs into sentences (keeps abbreviations like "approx." mostly intact). */
export function splitSentences(paragraphs: readonly string[]): string[] {
  const out: string[] = [];
  for (const p of paragraphs) {
    const clean = p.replace(/\s+/g, ' ').trim();
    if (!clean) continue;
    const parts = clean.split(/(?<=[.!?])\s+(?=[A-Z"(])/);
    for (const s of parts) {
      const t = s.trim();
      if (t) out.push(t);
    }
  }
  return out;
}

/** Shorten to max chars at a word boundary, preferring clause boundaries; ends with a period. */
export function shorten(text: string, max: number): string {
  let t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  // Try cutting at a clause boundary.
  const clauseCut = t.slice(0, max - 1).search(/[,;:—–-]\s[^,;:]*$/);
  if (clauseCut > max * 0.5) {
    t = t.slice(0, clauseCut).trim();
  } else {
    const cut = t.slice(0, max - 1);
    const sp = cut.lastIndexOf(' ');
    t = (sp > max * 0.5 ? cut.slice(0, sp) : cut).trim();
  }
  t = t.replace(/[,;:\-–—\s]+$/, '');
  if (!/[.!?]$/.test(t)) t += '.';
  return t.length <= max ? t : t.slice(0, max - 1) + '.';
}

export function capitalize(s: string): string {
  return s.length ? s[0]!.toUpperCase() + s.slice(1) : s;
}

const STOP = new Set(['a', 'an', 'the', 'with', 'on', 'of', 'to', 'and', 'or', 'for', 'in', 'version', 'exercise', 'style']);
const SYNONYMS: Record<string, string> = {
  flyes: 'fly',
  flye: 'fly',
  flys: 'fly',
  flies: 'fly',
  situps: 'situp',
  pullups: 'pullup',
  chinups: 'chinup',
  pushups: 'pushup',
  db: 'dumbbell',
  dumbbells: 'dumbbell',
  bb: 'barbell',
  kb: 'kettlebell',
  kettlebells: 'kettlebell',
  bands: 'band',
  raises: 'raise',
  presses: 'press',
  extensions: 'extension',
  curls: 'curl',
  rows: 'row',
  squats: 'squat',
  lunges: 'lunge',
  crunches: 'crunch',
  deadlifts: 'deadlift',
  dips: 'dip',
  shrugs: 'shrug',
  kickbacks: 'kickback',
  pulldowns: 'pulldown',
  pushdowns: 'pushdown',
  stiff: 'stiff',
  legged: 'leg',
  one: 'single',
  arm: 'arm',
  chins: 'chinup',
  chin: 'chinup',
  military: 'overhead',
  abdominal: 'ab',
  abs: 'ab',
};

/** Normalized token list for alias/duplicate detection. */
export function nameTokens(name: string): string[] {
  const t = name
    .toLowerCase()
    .replace(/¾/g, '3/4')
    .replace(/pull[- ]?ups?\b/g, 'pullup')
    .replace(/chin[- ]?ups?\b/g, 'chinup')
    .replace(/push[- ]?ups?\b/g, 'pushup')
    .replace(/sit[- ]?ups?\b/g, 'situp')
    .replace(/[^a-z0-9/]+/g, ' ')
    .split(' ')
    .filter(Boolean)
    .map((w) => SYNONYMS[w] ?? w)
    .map((w) => (w.length > 4 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w))
    .filter((w) => !STOP.has(w));
  return [...new Set(t)].sort();
}

export function jaccard(a: readonly string[], b: readonly string[]): number {
  const A = new Set(a);
  const B = new Set(b);
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  const union = A.size + B.size - inter;
  return union === 0 ? 0 : inter / union;
}
