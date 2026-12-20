import { Exercise, STANDING, type ExerciseInput } from '@reprhythm/contracts';

type Partial2 = Partial<Omit<ExerciseInput, 'id'>>;

export function ex(id: string, o: Partial2): Exercise {
  return Exercise.parse({
    id,
    version: 1,
    familyId: o.familyId ?? id,
    name: o.name ?? id.replace(/_/g, ' '),
    patterns: o.patterns ?? ['squat'],
    primaryTargets: o.primaryTargets ?? ['quads'],
    equipment: o.equipment ?? [],
    settings: o.settings ?? ['gym'],
    roles: o.roles ?? ['anchor', 'primary', 'secondary'],
    level: o.level ?? 'intermediate',
    execution: o.execution ?? { laterality: 'bilateral', mode: 'reps', secondsPerRep: 3, setupSeconds: 30 },
    load: o.load ?? { type: 'external_kg', increment: 2.5 },
    demandTags: o.demandTags ?? [],
    similarityGroup: o.similarityGroup ?? id,
    substitutions: o.substitutions ?? [],
    instructions: { setup: ['Set up.'], cues: ['Cue one.', 'Cue two.'] },
    media: {
      pose: { schemaVersion: 1, start: STANDING, finish: STANDING },
      alt: { start: 'start', finish: 'finish' },
    },
    provenance: { source: 'manual', license: 'test' },
    demandTagsReviewed: (o.review?.status ?? 'approved') === 'approved',
    review: { status: o.review?.status ?? 'approved' },
  });
}

export const CATALOG: Exercise[] = [
  ex('barbell_back_squat', { equipment: [['barbell'], ['squat_rack']], demandTags: ['heavy_bracing', 'spinal_axial_loading'], similarityGroup: 'squat_barbell',
    substitutions: [{ to: 'leg_press', why: 'machine squat pattern' }, { to: 'mini_band_squat', settings: ['home'], why: 'home' }] }),
  ex('leg_press', { equipment: [['leg_press']], similarityGroup: 'leg_press' }),
  ex('hack_squat', { equipment: [['hack_squat']], similarityGroup: 'hack_squat' }),
  ex('mini_band_squat', { equipment: [['mini_loop_band']], settings: ['home'], load: { type: 'band_level', increment: 1 }, similarityGroup: 'squat_bodyweight' }),
  ex('dumbbell_bench_press', { patterns: ['horizontal_push'], primaryTargets: ['chest', 'triceps'], equipment: [['dumbbell'], ['flat_bench']], load: { type: 'external_kg', increment: 2 } }),
  ex('machine_chest_press', { patterns: ['horizontal_push'], primaryTargets: ['chest'], equipment: [['chest_press_machine']] }),
  ex('push_up', { patterns: ['horizontal_push'], primaryTargets: ['chest'], settings: ['gym', 'home'], load: { type: 'bodyweight', increment: 0 }, demandTags: ['floor_transition'] }),
  ex('lat_pulldown', { patterns: ['vertical_pull'], primaryTargets: ['lats'], equipment: [['lat_pulldown']] }),
  ex('machine_hip_thrust', { patterns: ['hip_extension'], primaryTargets: ['glutes'], equipment: [['hip_thrust_machine']], similarityGroup: 'hip_thrust_bridge',
    substitutions: [{ to: 'mini_band_glute_bridge', settings: ['home'], why: 'home glute' }] }),
  ex('mini_band_glute_bridge', { patterns: ['hip_extension'], primaryTargets: ['glutes'], equipment: [['mini_loop_band']], settings: ['home'], load: { type: 'band_level', increment: 1 }, similarityGroup: 'hip_thrust_bridge', demandTags: ['lying_supine', 'floor_transition'] }),
  ex('back_extension', { patterns: ['hip_extension', 'hinge'], primaryTargets: ['glutes', 'hamstrings'], equipment: [['back_extension_bench']], similarityGroup: 'back_extension' }),
  ex('dumbbell_lateral_raise', { patterns: ['shoulder_raise'], primaryTargets: ['side_delts'], roles: ['accessory'], equipment: [['dumbbell']] }),
  ex('dead_bug', { patterns: ['core_anti_extension'], primaryTargets: ['abs'], roles: ['accessory'], settings: ['gym', 'home'], load: { type: 'bodyweight', increment: 0 }, demandTags: ['lying_supine'] }),
  ex('unapproved_squat', { equipment: [], review: { status: 'draft' } }),
];
