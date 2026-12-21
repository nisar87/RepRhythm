import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { Exercise, FULL_GYM_PRESET, type SetLog } from '@reprhythm/contracts';
import {
  applyDecision,
  catalogView,
  checkPack,
  decisionPack,
  detectSituation,
  PROGRESSION_SCENARIOS,
  progressionKey,
  rankedSubstitutes,
  suggestNext,
  swapContexts,
  cautionFor,
  progressionDecision,
  SWAP_CONTEXT_KEYS,
  swapProfile,
  useDecisionPack,
  type DecisionPack,
  type PlanningContext,
  type SessionEvidence,
} from '../src/index.js';
import { CATALOG, ex } from './fixtures.js';

const set = (reps: number, loadKg: number | null = 50, extra: Partial<SetLog> = {}): SetLog => ({ id: 's', itemKey: 'i', exerciseId: 'x', setIndex: 0, reps, loadKg, bandLevel: null, durationSeconds: null, rir: null, loggedAt: '2026-01-01T00:00:00Z', ...extra });
const sess = (reps: number[], fb: SessionEvidence['effortFeedback'] = 'about_right', kg = 50): SessionEvidence => ({ effortFeedback: fb, sets: reps.map((r) => set(r, kg)) });
const T = { sets: 3, repsMin: 8, repsMax: 12, durationSeconds: null };

afterEach(() => useDecisionPack());

describe('detectSituation', () => {
  it('reads each situation, in priority order', () => {
    expect(detectSituation([], T)).toBeNull();
    expect(detectSituation([sess([10, 10, 10], 'too_hard'), sess([10, 10, 9], 'too_hard')], T)).toBe('too_hard_twice');
    expect(detectSituation([sess([7, 6, 6]), sess([7, 7, 6])], T)).toBe('below_range_twice');
    expect(detectSituation([sess([9, 9, 8]), sess([10, 9, 8]), sess([10, 9, 8])], T)).toBe('stalled_3');
    expect(detectSituation([sess([12, 12, 12], 'too_hard')], T)).toBe('top_too_hard');
    expect(detectSituation([sess([12, 12, 12])], T)).toBe('top_of_range');
    expect(detectSituation([sess([9, 7, 7])], T)).toBe('below_range');
    expect(detectSituation([sess([10, 9, 9], 'easy'), sess([9, 9, 9], 'easy')], T)).toBe('easy_twice');
    expect(detectSituation([sess([10, 9, 9])], T)).toBe('in_range');
  });
  it('ignores sessions with no working set, and a load change ends a stall', () => {
    const empty: SessionEvidence = { effortFeedback: null, sets: [set(0)] };
    expect(detectSituation([empty, sess([12, 12, 12])], T)).toBe('top_of_range');
    expect(detectSituation([sess([9, 9, 8], 'about_right', 52.5), sess([10, 9, 8]), sess([10, 9, 8])], T)).toBe('in_range');
  });
});

describe('applyDecision', () => {
  const bar = ex('bar', { load: { type: 'external_kg', increment: 2.5 } });
  const last = { workoutId: 'w', localDate: '2026-01-01', effortFeedback: null, sets: [set(12, 60), set(12, 60)] };
  const d = (action: string, amount: number | null = null) => ({ action, amount, note: 'Do this.', evidence: ['G-PROG'] }) as Parameters<typeof applyDecision>[0];

  it('steps the load by the exercise increment and rounds reductions to it', () => {
    expect(applyDecision(d('increase_load'), bar, last, []).loadKg).toBe(62.5);
    expect(applyDecision(d('increase_load'), bar, last, []).notes[1]).toBe('Do this. Next: 62.5 kg.');
    expect(applyDecision(d('reduce_load', 10), bar, last, []).loadKg).toBe(55); // 54 → nearest 2.5
    expect(applyDecision(d('hold'), bar, last, []).loadKg).toBe(60);
  });
  it('assisted: less assistance is harder', () => {
    const assisted = ex('assist', { load: { type: 'assisted_kg', increment: 5 } });
    const l = { ...last, sets: [set(8, 30)] };
    expect(applyDecision(d('reduce_assist'), assisted, l, []).loadKg).toBe(25);
    expect(applyDecision(d('increase_assist'), assisted, l, []).loadKg).toBe(35);
  });
  it('bands move one level and say so plainly at the end of the range', () => {
    const band = ex('band', { load: { type: 'band_level', increment: 1 } });
    const l = { ...last, sets: [set(15, null, { bandLevel: 'heavy' })] };
    expect(applyDecision(d('next_band'), band, l, ['light', 'medium', 'heavy']).notes[1]).toBe('Same load as last time; aim for one more rep.');
    expect(applyDecision(d('previous_band'), band, l, ['light', 'medium', 'heavy']).bandLevel).toBe('medium');
  });
});

describe('pack lookups', () => {
  const pack = (over: Partial<DecisionPack>): DecisionPack => ({ version: 't', catalogRelease: null, guidanceVersion: null, model: null, swaps: {}, progression: {}, ...over });
  const catalog = catalogView(CATALOG);
  const gym: PlanningContext = { setting: 'gym', inventory: new Set(FULL_GYM_PRESET), restrictions: [], hidden: [] };
  const from = catalog.get('barbell_back_squat')!;

  it('picks the first matching restriction profile', () => {
    expect(swapProfile([])).toBe('none');
    expect(swapProfile([{ code: 'no_jumping', status: 'active' }, { code: 'high_blood_pressure', status: 'active' }, { code: 'pain_injury', status: 'resolved' }] as never)).toBe('high_blood_pressure');
  });

  it('tries each ranked limit, most limiting first, then none', () => {
    const r = [{ code: 'no_floor_work', status: 'active' }, { code: 'avoid_heavy_straining', status: 'active' }, { code: 'pain_injury', status: 'active' }] as never;
    expect(swapContexts('home', r)).toEqual(['home/pain_injury', 'home/avoid_heavy_straining', 'home/none']);
    expect(swapContexts('gym', [])).toEqual(['gym/none']);
    expect(SWAP_CONTEXT_KEYS).toHaveLength(8);
  });

  it('falls through to a broader ranking when nothing in the closer one is eligible', () => {
    const hbp = [{ id: 'r', code: 'high_blood_pressure', status: 'active', duration: 'ongoing', note: null, clinicianProvided: false, startedOn: '2026-01-01', resolvedOn: null }] as never;
    useDecisionPack(pack({ swaps: { 'gym/high_blood_pressure': { barbell_back_squat: [{ id: 'not_in_catalog', fit: 'close', why: 'x', evidence: ['G-SWAP'] }] }, 'gym/none': { barbell_back_squat: [{ id: 'leg_press', fit: 'good', why: 'Machine squat.', evidence: ['G-STABLE'] }] } } }));
    expect(rankedSubstitutes({ from, role: 'anchor', ctx: { ...gym, restrictions: hbp }, catalog }).map((x) => x.exercise.id)).toEqual(['leg_press']);
  });

  it('uses the pre-decided ranking with its reasons, and falls back to the rules without one', () => {
    useDecisionPack(pack({}));
    const rule = rankedSubstitutes({ from, role: 'anchor', ctx: gym, catalog });
    expect(rule[0]!.why).toBeNull();
    useDecisionPack(pack({ swaps: { 'gym/none': { barbell_back_squat: [{ id: 'hack_squat', fit: 'close', why: 'Same squat, guided path.', evidence: ['G-SWAP'] }, { id: 'leg_press', fit: 'good', why: 'Machine squat.', evidence: ['G-STABLE'] }] } } }));
    const r = rankedSubstitutes({ from, role: 'anchor', ctx: gym, catalog });
    expect(r.map((x) => [x.exercise.id, x.why])).toEqual([['hack_squat', 'Same squat, guided path.'], ['leg_press', 'Machine squat.']]);
  });

  it('a pre-decided step drives the next-session suggestion for the right experience and role', () => {
    const bar = catalog.get('barbell_back_squat')!;
    const item = { repsMin: 8, repsMax: 12, durationSeconds: null, progressionRuleId: 'reps_then_load_v1', sets: 2 } as never;
    const hist = [{ workoutId: 'w', localDate: '2026-01-01', effortFeedback: 'about_right' as const, sets: [set(12, 60), set(12, 60)] }];
    useDecisionPack(pack({ progression: { [progressionKey('external_kg', 'top_of_range', 'beginner', 'main')]: { action: 'hold', amount: null, note: 'Own this weight one more time.', evidence: ['G-NOVICE'] } } }));
    expect(suggestNext(bar, item, hist, [], undefined, { experience: 'beginner', role: 'anchor' }).notes[1]).toBe('Own this weight one more time.');
    expect(suggestNext(bar, item, hist, [], undefined, { experience: 'experienced', role: 'anchor' }).loadKg).toBe(62.5); // no entry: built-in rule
  });

  it('limits pick a cautious decision, falling back to the general one', () => {
    const r = (code: string, status = 'active') => ({ code, status }) as never;
    expect(cautionFor([])).toBe('none');
    expect(cautionFor([r('high_blood_pressure')])).toBe('strain');
    expect(cautionFor([r('avoid_heavy_straining'), r('pain_injury')])).toBe('pain');
    expect(cautionFor([r('pain_injury', 'resolved')])).toBe('none');
    const general = { action: 'increase_load', amount: null, note: 'Add a step.', evidence: ['G-PROG'] } as const;
    const careful = { action: 'hold', amount: null, note: 'Hold the weight; keep reps in reserve.', evidence: ['G-RIR'] } as const;
    useDecisionPack(pack({ progression: { [progressionKey('external_kg', 'top_of_range', 'beginner', 'main')]: { ...general, evidence: [...general.evidence] }, [progressionKey('external_kg', 'top_of_range', 'beginner', 'main', 'strain')]: { ...careful, evidence: [...careful.evidence] } } }));
    expect(progressionDecision('external_kg', 'top_of_range', 'beginner', 'main', 'strain')!.action).toBe('hold');
    expect(progressionDecision('external_kg', 'top_of_range', 'beginner', 'main', 'pain')!.action).toBe('increase_load');
    expect(PROGRESSION_SCENARIOS).toHaveLength(1152);
  });

  it('checkPack rejects unknown ids, bad amounts and long text', () => {
    const bad = pack({
      swaps: { 'gym/none': { barbell_back_squat: [{ id: 'nope', fit: 'close', why: 'x'.repeat(101), evidence: ['G-X'] }] } },
      progression: { [progressionKey('band_level', 'in_range', 'beginner', 'main')]: { action: 'increase_load', amount: null, note: 'n', evidence: ['G-PROG'] }, [progressionKey('external_kg', 'stalled_3', 'beginner', 'main')]: { action: 'reduce_load', amount: 30, note: 'n', evidence: ['G-STALL'] } },
    });
    const issues = checkPack(bad, (id) => !!catalog.get(id));
    expect(issues.join('\n')).toMatch(/unknown exercise nope/);
    expect(issues.join('\n')).toMatch(/reason must be/);
    expect(issues.join('\n')).toMatch(/evidence/);
    expect(issues.join('\n')).toMatch(/increase_load is not allowed for band_level/);
    expect(issues.join('\n')).toMatch(/amount 30 not allowed/);
  });
});

// Catalog gaps (2026-12-21, r210): every sound option is a blocked variant or needs kit this setup
// lacks. Closing one needs a new approved exercise (e.g. a band chest press, a dumbbell floor press,
// a landmine press, a supported dumbbell row variant), not a longer list.
const KNOWN_GAP_LIST = [
  'homeDb:incline_dumbbell_row', 'homeDb:one_arm_dumbbell_row',
  'homeDb:seated_dumbbell_shoulder_press', 'homeDb:seated_single_arm_dumbbell_press',
  'homeBands:push_up', 'homeBands:knee_push_up', 'homeBands:long_band_push_up',
  'homeBands:long_band_overhead_press', 'homeBands:long_band_single_arm_overhead_press',
];

describe('the shipped pack', () => {
  const release = JSON.parse(readFileSync(new URL('../../../content/releases/catalog-r217.json', import.meta.url), 'utf8')) as { release: string; records: unknown[] };
  const records = release.records.map((r) => Exercise.parse(r));
  const ids = new Set(records.map((r) => r.id));
  const pack = decisionPack();
  const built = pack.version !== 'empty';

  it('passes every check against its catalog release', () => {
    expect(checkPack(pack, (id) => ids.has(id))).toEqual([]);
    if (built) expect(pack.catalogRelease).toBe(release.release);
  });
  it.runIf(built)('covers every progression scenario and every exercise with no restriction', () => {
    expect(PROGRESSION_SCENARIOS.filter((s) => !pack.progression[s.key])).toEqual([]);
    // Every exercise has a ranking in each place it can be done, with no limits.
    // A place with a no-limit ranking has one for every exercise usable there.
    expect(pack.swaps['gym/none']).toBeDefined();
    for (const st of ['gym', 'home'] as const) if (pack.swaps[`${st}/none`]) expect(records.filter((r) => r.settings.includes(st) && !pack.swaps[`${st}/none`]?.[r.id]).map((r) => r.id)).toEqual([]);
    for (const k of Object.keys(pack.swaps)) expect(SWAP_CONTEXT_KEYS).toContain(k);
  });
  // A pain report blocks the exercise's whole similarity group, so a pain list naming one of its
  // close variants is offering something that will never show.
  it.runIf(built)('pain lists never name a variant the pain report blocks', () => {
    const byId = new Map(records.map((r) => [r.id, r]));
    const bad: string[] = [];
    for (const st of ['gym', 'home'] as const)
      for (const [from, choices] of Object.entries(pack.swaps[`${st}/pain_injury`] ?? {}))
        for (const c of choices) if (byId.get(c.id)?.similarityGroup === byId.get(from)?.similarityGroup) bad.push(`${st} ${from} → ${c.id}`);
    expect(bad).toEqual([]);
  });
  // Pilot finding: a pain report on a dumbbell press left only Push-Up. With a full kit, every main
  // lift keeps at least two pre-decided options with reasons after a pain report.
  it.runIf(built)('every main lift keeps two reasoned options after a pain report', () => {
    const catalog = catalogView(records);
    const short: string[] = [];
    for (const setting of ['gym', 'home'] as const) {
      const inventory = new Set(records.flatMap((r) => r.equipment.flat()));
      for (const e of records.filter((r) => r.settings.includes(setting) && r.roles.some((x) => x === 'anchor' || x === 'primary'))) {
        const role = e.roles.includes('anchor') ? ('anchor' as const) : ('primary' as const);
        const pain = { id: 'p', code: 'pain_injury' as const, status: 'active' as const, duration: 'temporary' as const, note: null, clinicianProvided: false, exerciseId: e.id, similarityGroup: e.similarityGroup, startedOn: '2026-12-21', resolvedOn: null };
        const got = rankedSubstitutes({ from: e, role, ctx: { setting, inventory, restrictions: [pain], hidden: [] }, catalog, limit: 3 });
        if (got.length < 2 || got.some((g) => !g.why)) short.push(`${setting} ${e.id}: ${got.map((g) => g.exercise.id).join(', ') || 'none'}`);
      }
    }
    expect(short).toEqual([]);
  });
  // Options a person doesn't own are dropped, so the lists must also hold up in real kits, not
  // only a full one. Known gaps are catalog gaps: no sound option exists that isn't blocked.
  const KITS: Record<string, ['gym' | 'home', string[]]> = {
    gymMachines: ['gym', ['barbell', 'squat_rack', 'dumbbell', 'flat_bench', 'adjustable_bench', 'cable_station', 'lat_pulldown', 'leg_press', 'leg_extension', 'lying_leg_curl', 'chest_press_machine', 'seated_row_machine']],
    gymFree: ['gym', ['barbell', 'squat_rack', 'dumbbell', 'flat_bench', 'adjustable_bench', 'cable_station', 'lat_pulldown', 'pullup_bar']],
    homeDb: ['home', ['floor_mat', 'dumbbell', 'flat_bench', 'adjustable_bench', 'chair']],
    homeBands: ['home', ['floor_mat', 'mini_loop_band', 'long_loop_band', 'chair', 'wall']],
  };
  const KNOWN_GAPS = new Set<string>(KNOWN_GAP_LIST);
  it.runIf(built)('main lifts keep two reasoned pain options in common kits', () => {
    const catalog = catalogView(records);
    const short: string[] = [];
    const closed: string[] = [];
    for (const [kit, [setting, items]] of Object.entries(KITS)) {
      const inventory = new Set(['bodyweight', ...items]);
      for (const e of records.filter((r) => r.settings.includes(setting) && r.roles.some((x) => x === 'anchor' || x === 'primary'))) {
        if (!e.equipment.every((alt) => alt.some((i) => inventory.has(i)))) continue;
        const role = e.roles.includes('anchor') ? ('anchor' as const) : ('primary' as const);
        const pain = { id: 'p', code: 'pain_injury' as const, status: 'active' as const, duration: 'temporary' as const, note: null, clinicianProvided: false, exerciseId: e.id, similarityGroup: e.similarityGroup, startedOn: '2026-12-21', resolvedOn: null };
        const got = rankedSubstitutes({ from: e, role, ctx: { setting, inventory, restrictions: [pain], hidden: [] }, catalog, limit: 3 });
        const thin = got.length < 2 || got.some((g) => !g.why);
        if (thin && !KNOWN_GAPS.has(`${kit}:${e.id}`)) short.push(`${kit} ${e.id}: ${got.map((g) => g.exercise.id).join(', ') || 'none'}`);
        if (!thin && KNOWN_GAPS.has(`${kit}:${e.id}`)) closed.push(`${kit}:${e.id}`);
      }
    }
    expect(short).toEqual([]);
    // A gap that is now covered must leave the list, so the list stays honest.
    expect(closed).toEqual([]);
  });
});
