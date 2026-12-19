import { describe, expect, it } from 'vitest';
import { Exercise } from '@reprhythm/contracts';
import {
  ctxOf,
  fedbId,
  mapDemandTags,
  mapEquipment,
  mapLaterality,
  mapLevel,
  mapLoad,
  mapPatterns,
  mapRecord,
  mapRoles,
  mapSettings,
  mapTargets,
  mapInstructions,
  similarityGroupFor,
} from '../src/mapping.js';
import { equipmentFamily } from '../src/families.js';
import { shorten, splitSentences, toSnakeId, nameTokens } from '../src/text.js';
import { rec } from './helpers.js';

const eq = (r: Parameters<typeof ctxOf>[0]) => mapEquipment(ctxOf(r)).expr;
const pats = (r: Parameters<typeof ctxOf>[0]) => mapPatterns(ctxOf(r)).patterns;

describe('text helpers', () => {
  it('builds snake_case ids', () => {
    expect(toSnakeId('3/4 Sit-Up')).toBe('3_4_sit_up');
    expect(toSnakeId("Farmer's Walk")).toBe('farmers_walk');
    expect(toSnakeId('Squats - With Bands')).toBe('squats_with_bands');
    expect(fedbId('Leg Press')).toBe('fedb_leg_press');
  });
  it('splits and shortens sentences', () => {
    expect(splitSentences(['One thing. Two things! Three?'])).toEqual(['One thing.', 'Two things!', 'Three?']);
    const s = shorten('word '.repeat(80), 50);
    expect(s.length).toBeLessThanOrEqual(50);
    expect(s.endsWith('.')).toBe(true);
  });
  it('normalizes name tokens for alias detection', () => {
    expect(nameTokens('Pull-Ups')).toEqual(nameTokens('Pullup'));
    expect(nameTokens('Dumbbell Flyes')).toEqual(nameTokens('Dumbbell Fly'));
  });
});

describe('equipment mapping', () => {
  it('maps a mini band from walking-with-band-around-knees records', () => {
    expect(eq(rec({ name: 'Monster Walk', equipment: 'bands', instructions: ['Place a band around both ankles and another around both knees.'] }))).toEqual([['mini_loop_band']]);
  });
  it('maps long bands, handles and anchors', () => {
    expect(eq(rec({ name: 'Band Pull Apart', equipment: 'bands', instructions: ['Hold the band with both hands at shoulder height.'] }))).toEqual([['long_loop_band']]);
    expect(
      eq(rec({ name: 'External Rotation with Band', equipment: 'bands', instructions: ['Choke the band around a post at elbow height.'] })),
    ).toEqual([['long_loop_band'], ['door_anchor', 'rated_anchor_point']]);
    expect(eq(rec({ name: 'Squats - With Bands', equipment: 'bands', instructions: ['Stand on the band and hold the handles next to your face.'] }))).toEqual([
      ['long_loop_band', 'tube_band_handles'],
    ]);
  });
  it('maps machines by name keywords', () => {
    expect(eq(rec({ name: 'Leg Press', equipment: 'machine' }))).toEqual([['leg_press']]);
    expect(eq(rec({ name: 'Thigh Abductor', equipment: 'machine' }))).toEqual([['hip_abduction_machine']]);
    expect(eq(rec({ name: 'Smith Machine Incline Bench Press', equipment: 'machine' }))).toEqual([['smith_machine'], ['adjustable_bench']]);
    const r = mapEquipment(ctxOf(rec({ name: 'Standing Leg Curl', equipment: 'machine' })));
    expect(r.notes.warnings).toContain('standing_leg_curl_machine_not_in_vocabulary');
  });
  it('adds racks, stations and supports for free weights', () => {
    expect(eq(rec({ name: 'Barbell Bench Press - Medium Grip', equipment: 'barbell' }))).toEqual([['barbell'], ['bench_press_station']]);
    expect(eq(rec({ name: 'Barbell Squat', equipment: 'barbell' }))).toEqual([['barbell'], ['squat_rack']]);
    expect(eq(rec({ name: 'Incline Dumbbell Press', equipment: 'dumbbell' }))).toEqual([['dumbbell'], ['adjustable_bench']]);
    expect(eq(rec({ name: 'Pullups', equipment: 'body only' }))).toEqual([['pullup_bar']]);
    expect(eq(rec({ name: 'Wide-Grip Lat Pulldown', equipment: 'cable' }))).toEqual([['lat_pulldown']]);
  });
  it('flags foam rollers as unmapped and keeps body-only empty', () => {
    const r = mapEquipment(ctxOf(rec({ name: 'Quadriceps-SMR', equipment: 'foam roll', category: 'stretching' })));
    expect(r.expr).toEqual([]);
    expect(r.notes.unmapped).toContain('equipment:foam roll');
    expect(eq(rec({ name: 'Bodyweight Squat' }))).toEqual([]);
  });
});

describe('patterns, targets, level, laterality', () => {
  it('maps keywords to movement patterns', () => {
    expect(pats(rec({ name: 'Barbell Hip Thrust', primaryMuscles: ['glutes'] }))).toEqual(['hip_extension']);
    expect(pats(rec({ name: 'Romanian Deadlift', primaryMuscles: ['hamstrings'] }))).toEqual(['hinge']);
    expect(pats(rec({ name: 'Face Pull', primaryMuscles: ['shoulders'] }))).toEqual(['rear_delt']);
    expect(pats(rec({ name: 'Side Lateral Raise', primaryMuscles: ['shoulders'] }))).toEqual(['shoulder_raise']);
    expect(pats(rec({ name: 'Triceps Pushdown', primaryMuscles: ['triceps'] }))).toEqual(['elbow_extension']);
    expect(pats(rec({ name: 'Close-Grip Barbell Bench Press', primaryMuscles: ['triceps'] }))).toEqual(['horizontal_push', 'elbow_extension']);
    expect(pats(rec({ name: 'Hamstring Stretch', category: 'stretching' }))).toEqual(['mobility']);
    expect(pats(rec({ name: 'Box Jump (Multiple Response)', category: 'plyometrics' }))).toEqual(['squat', 'conditioning']);
  });
  it('falls back to primary muscle with a warning', () => {
    const r = mapPatterns(ctxOf(rec({ name: 'Mystery Move', primaryMuscles: ['lats'] })));
    expect(r.patterns).toEqual(['vertical_pull']);
    expect(r.notes.warnings).toContain('pattern_from_muscle_fallback');
  });
  it('maps muscles to targets', () => {
    const c = ctxOf(rec({ name: 'Side Lateral Raise', primaryMuscles: ['shoulders'], secondaryMuscles: ['traps'] }));
    expect(mapTargets(c, ['shoulder_raise']).primaryTargets).toEqual(['side_delts']);
    const c2 = ctxOf(rec({ name: 'Russian Twist', primaryMuscles: ['abdominals'] }));
    expect(mapTargets(c2, ['core_rotation']).primaryTargets).toEqual(['obliques', 'abs']);
    const c3 = ctxOf(rec({ name: 'Neck thing', primaryMuscles: ['neck'] }));
    const t3 = mapTargets(c3, ['scapular']);
    expect(t3.primaryTargets).toEqual(['traps']);
    expect(t3.notes.unmapped).toContain('muscle:neck');
  });
  it('maps level and laterality', () => {
    expect(mapLevel('expert')).toBe('advanced');
    expect(mapLaterality(ctxOf(rec({ name: 'One-Arm Dumbbell Row' })))).toEqual({ laterality: 'unilateral', perSide: true });
    expect(mapLaterality(ctxOf(rec({ name: 'Alternating Hammer Curl' })))).toEqual({ laterality: 'alternating', perSide: false });
    expect(mapLaterality(ctxOf(rec({ name: 'Single-Leg Glute Bridge' }))).laterality).toBe('unilateral');
    expect(mapLaterality(ctxOf(rec({ name: 'Barbell Squat' }))).laterality).toBe('bilateral');
  });
});

describe('roles, settings, load', () => {
  it('assigns anchor to heavy bilateral barbell lifts and accessory to isolation', () => {
    const c = ctxOf(rec({ name: 'Barbell Squat', equipment: 'barbell' }));
    expect(mapRoles(c, ['squat'], [['barbell'], ['squat_rack']], 'bilateral').roles).toEqual(['anchor', 'primary']);
    const iso = ctxOf(rec({ name: 'Dumbbell Curl', equipment: 'dumbbell', mechanic: 'isolation', primaryMuscles: ['biceps'] }));
    expect(mapRoles(iso, ['elbow_flexion'], [['dumbbell']], 'bilateral').roles).toEqual(['secondary', 'accessory']);
    const st = mapRoles(ctxOf(rec({ name: 'Quad Stretch', category: 'stretching' })), ['mobility'], [], 'bilateral');
    expect(st).toMatchObject({ roles: ['warmup'], mobility: true });
  });
  it('derives settings from equipment', () => {
    const c = ctxOf(rec({ name: 'x' }));
    expect(mapSettings(c, [['dumbbell']])).toEqual(['gym', 'home']);
    expect(mapSettings(c, [['leg_press']])).toEqual(['gym']);
    expect(mapSettings(c, [], ['climbing_rope_not_in_vocabulary'])).toEqual(['gym']);
    expect(mapSettings(ctxOf(rec({ name: 'Swimming, Freestyle', category: 'cardio' })), [])).toEqual(['gym']);
  });
  it('derives load type and increment', () => {
    const c = ctxOf(rec({ name: 'x' }));
    expect(mapLoad(c, [['barbell']], 'reps')).toEqual({ type: 'external_kg', increment: 2.5 });
    expect(mapLoad(c, [['mini_loop_band']], 'reps')).toEqual({ type: 'band_level', increment: 1 });
    expect(mapLoad(c, [['cable_station']], 'reps').type).toBe('machine_kg');
    expect(mapLoad(c, [], 'reps')).toEqual({ type: 'bodyweight', increment: 0 });
  });
});

describe('demand tags', () => {
  const tags = (name: string, equipment: string, patterns: Parameters<typeof mapDemandTags>[1], expr: Parameters<typeof mapDemandTags>[2], extra: Partial<Parameters<typeof rec>[0]> = {}) => {
    const c = ctxOf(rec({ name, equipment, ...extra }));
    return mapDemandTags(c, patterns, expr, mapLoad(c, expr, 'reps').type);
  };
  it('tags jumping and impact', () => {
    const t = tags('Box Jump (Multiple Response)', 'other', ['squat', 'conditioning'], [['step_or_box']], { category: 'plyometrics' });
    expect(t).toEqual(expect.arrayContaining(['jumping', 'high_impact']));
  });
  it('tags barbell squats as axial + bracing + breath-hold', () => {
    const t = tags('Barbell Squat', 'barbell', ['squat'], [['barbell'], ['squat_rack']]);
    expect(t).toEqual(expect.arrayContaining(['spinal_axial_loading', 'heavy_bracing', 'breath_hold_risk', 'deep_knee_flexion']));
  });
  it('tags overhead pressing', () => {
    expect(tags('Standing Dumbbell Press', 'dumbbell', ['vertical_push'], [['dumbbell']])).toContain('overhead_loading');
  });
  it('tags lying positions and decline', () => {
    expect(tags('Lying Leg Curls', 'machine', ['knee_flexion'], [['lying_leg_curl']])).toContain('lying_prone');
    expect(tags('Dumbbell Bench Press', 'dumbbell', ['horizontal_push'], [['dumbbell'], ['flat_bench']], { instructions: ['Lie down on a flat bench.'] })).toContain('lying_supine');
    expect(tags('Decline Dumbbell Flyes', 'dumbbell', ['horizontal_push'], [['dumbbell'], ['adjustable_bench']])).toContain('head_below_heart');
  });
  it('does not tag machine leg extension with heavy bracing', () => {
    expect(tags('Leg Extensions', 'machine', ['knee_extension'], [['leg_extension']], { mechanic: 'isolation' })).not.toContain('heavy_bracing');
  });
});

describe('instructions', () => {
  it('extracts setup and 2-3 cues within limits', () => {
    const r = rec({
      name: 'Dumbbell Row',
      instructions: [
        'Place your left knee and hand on a flat bench. Hold a dumbbell in your right hand. This will be your starting position.',
        'Pull the dumbbell up to your side, keeping your elbow close to your body.',
        'Squeeze your shoulder blade at the top, then lower under control.',
        'Do not twist your torso.',
      ],
    });
    const ins = mapInstructions(r, ['horizontal_pull']);
    expect(ins.setup.length).toBeGreaterThanOrEqual(1);
    expect(ins.setup.every((s) => s.length <= 200)).toBe(true);
    expect(ins.cues.length).toBeGreaterThanOrEqual(2);
    expect(ins.cues.every((s) => s.length <= 120)).toBe(true);
    expect(ins.mistakes[0]).toMatch(/twist/);
  });
  it('pads with generic cues when the source is thin', () => {
    const ins = mapInstructions(rec({ name: 'Hold', instructions: ['Hold the position.'] }), ['mobility']);
    expect(ins.cues.length).toBe(2);
    expect(ins.notes.warnings).toContain('cues_padded_with_generic');
  });
  it('never uses breath-holding sentences as cues', () => {
    const ins = mapInstructions(
      rec({ name: 'X', instructions: ['Stand up. This will be your starting position.', 'Hold your breath as you lower the bar.', 'Push the hips back.', 'Keep your back flat.'] }),
      ['hinge'],
    );
    expect(ins.cues.join(' ')).not.toMatch(/hold your breath/i);
  });
});

describe('mapRecord', () => {
  it('produces schema-valid imported exercises with provenance and no media', () => {
    const out = mapRecord(
      rec({ name: 'Barbell Squat', equipment: 'barbell', images: ['Barbell_Squat/0.jpg'], id: 'Barbell_Squat' }),
      'abc123',
    );
    const e = Exercise.parse(out.exercise);
    expect(e.id).toBe('fedb_barbell_squat');
    expect(e.review.status).toBe('imported');
    expect(e.version).toBe(1);
    expect(e.demandTagsReviewed).toBe(false);
    expect(e.media).toEqual({});
    expect(e.provenance).toEqual({ source: 'free_exercise_db', sourceId: 'Barbell_Squat', sourceRevision: 'abc123', license: 'Unlicense (text only)' });
    expect(JSON.stringify(e)).not.toMatch(/\.jpg/);
    expect(e.similarityGroup).toBe('barbell_squat');
  });
  it('similarity groups are family-level and equipment-scoped', () => {
    expect(similarityGroupFor('hip_thrust', [['barbell'], ['flat_bench']])).toBe('barbell_hip_thrust');
    expect(similarityGroupFor('glute_bridge', [['mini_loop_band']])).toBe('mini_band_glute_bridge');
    expect(equipmentFamily([['cable_station', 'seated_row_machine']])).toBe('cable');
  });
});
