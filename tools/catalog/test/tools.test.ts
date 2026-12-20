import { describe, expect, it } from 'vitest';
import { Exercise, type ExerciseInput } from '@reprhythm/contracts';
import { findClusters, linkScore } from '../src/dedupe.js';
import { evaluateScenario, matchesScenario, findGaps, type ScenarioFile } from '../src/coverage.js';
import { assertCatalogOnly, buildRequestBody, extractJson, jsonSchemaFor, sanitizeSchema, resolveConfig } from '../src/claude-client.js';
import { DraftExercise, acceptDrafts } from '../src/draft-gaps.js';
import { applyCheck } from '../src/autocheck.js';
import { validateFiles } from '../src/validate.js';
import { allRecords, loadCatalog } from '../src/catalog-io.js';

function ex(over: Partial<ExerciseInput> & { id: string; name: string }): Exercise {
  return Exercise.parse({
    version: 1,
    familyId: 'glute_bridge',
    patterns: ['hip_extension'],
    primaryTargets: ['glutes'],
    equipment: [['mini_loop_band']],
    settings: ['gym', 'home'],
    roles: ['primary', 'secondary'],
    level: 'beginner',
    execution: { laterality: 'bilateral', mode: 'reps' },
    load: { type: 'band_level', increment: 1 },
    similarityGroup: 'mini_band_glute_bridge',
    instructions: { setup: ['Lie on your back.'], cues: ['Squeeze glutes.', 'Ribs down.'] },
    media: {},
    provenance: { source: 'manual', license: 'test' },
    review: { status: 'draft' },
    demandTags: ['lying_supine', 'floor_transition'],
    ...over,
  });
}

describe('dedupe', () => {
  it('links aliases but not distinct variants', () => {
    const a = ex({ id: 'a_glute_bridge', name: 'Mini Band Glute Bridge' });
    const b = ex({ id: 'b_glute_bridge', name: 'Glute Bridge - Mini Band' });
    const c = ex({ id: 'c_glute_bridge', name: 'Single-Leg Mini Band Glute Bridge', execution: { laterality: 'unilateral', mode: 'reps', secondsPerRep: 3, perSide: true, setupSeconds: 30 } });
    expect(linkScore(a, b)?.reason).toBe('same_tokens');
    expect(linkScore(a, c)).toBeNull();
    expect(findClusters([a, b, c]).map((cl) => cl.ids)).toEqual([['a_glute_bridge', 'b_glute_bridge']]);
  });
});

describe('coverage', () => {
  const file: ScenarioFile = {
    version: 1,
    description: '',
    experienceLevels: { beginner: ['beginner'], returning: ['beginner'], intermediate: ['beginner', 'intermediate'], experienced: ['beginner', 'intermediate', 'advanced'] },
    restrictionPolicies: {
      no_floor_work: { blocksDemandTags: ['floor_transition'], requiresReviewedDemandTags: true, status: 'pending_review' },
    },
    inventoryPresets: { mini: { description: '', equipment: ['mini_loop_band'] } },
    scenarios: [],
  };
  const s = {
    id: 's1', priority: 'P1' as const, title: '', setting: 'home' as const, inventoryPreset: 'mini', experience: 'beginner' as const,
    restrictions: [], intent: { patterns: ['hip_extension' as const] }, role: 'primary' as const, minAlternatives: 1,
  };
  it('matches by setting, inventory, level, role, intent and restrictions', () => {
    const e = ex({ id: 'mini_band_glute_bridge', name: 'Mini Band Glute Bridge' });
    expect(matchesScenario(e, s, { file })).toBe(true);
    expect(matchesScenario(e, { ...s, restrictions: ['no_floor_work'] }, { file })).toBe(false);
    expect(matchesScenario(ex({ id: 'x_long', name: 'Long', equipment: [['long_loop_band']] }), s, { file })).toBe(false);
  });
  it('keeps dips out of an overhead-only scenario', () => {
    const intent = { patterns: ['vertical_push' as const], requiredDemandTags: ['overhead_loading' as const] };
    const press = ex({ id: 'press', name: 'Overhead Press', patterns: ['vertical_push'], demandTags: ['overhead_loading'] });
    const dip = ex({ id: 'dip', name: 'Dip', patterns: ['vertical_push'], demandTags: [] });
    expect(matchesScenario(press, { ...s, intent }, { file })).toBe(true);
    expect(matchesScenario(dip, { ...s, intent }, { file })).toBe(false);
  });
  it('requires a high-anchor kit for the new band pulldown and keeps the draft ineligible', () => {
    const records = allRecords(loadCatalog());
    const pulldown = records.find((record) => record.id === 'long_band_anchored_lat_pulldown');
    expect(pulldown).toBeDefined();
    expect(pulldown?.media.pose?.props.some((prop) => prop.type === 'long_loop_band' && prop.anchor)).toBe(true);
    const context: ScenarioFile = {
      ...file,
      inventoryPresets: {
        anchored: { description: '', equipment: ['long_loop_band', 'rated_anchor_point', 'chair'] },
        unanchored: { description: '', equipment: ['long_loop_band', 'chair'] },
      },
    };
    const scenario = { ...s, intent: { patterns: ['vertical_pull' as const] }, inventoryPreset: 'anchored' };
    expect(matchesScenario(pulldown!, scenario, { file: context })).toBe(true);
    expect(matchesScenario(pulldown!, { ...scenario, inventoryPreset: 'unanchored' }, { file: context })).toBe(false);
    expect(evaluateScenario([pulldown!], scenario, { file: context }).passes).toBe(false);
  });
  it('passes only with approved + prescribable records', () => {
    const draft = ex({ id: 'mini_band_glute_bridge', name: 'Mini Band Glute Bridge' });
    expect(evaluateScenario([draft], s, { file })).toMatchObject({ passes: false, matchingAnyStatus: 1, diagnosis: 'needs_review' });
    const approvedNoPose = ex({ id: 'bridge_two', name: 'Bridge Two', review: { status: 'approved' } });
    expect(evaluateScenario([approvedNoPose], s, { file }).passes).toBe(false);
  });
  it('requires a selected ankle cuff as well as cable or band resistance', () => {
    const records = allRecords(loadCatalog());
    const ids = ['low_cable_standing_leg_curl', 'long_band_standing_leg_curl', 'cable_standing_hip_abduction'];
    for (const id of ids) {
      const exercise = records.find((entry) => entry.id === id);
      expect(exercise, id).toBeDefined();
      expect(exercise?.equipment, id).toContainEqual(['ankle_cuff']);
      expect(exercise?.media.pose?.props.some((prop) => prop.type === 'ankle_cuff'), id).toBe(true);
    }
    const exercise = records.find((entry) => entry.id === ids[1])!;
    const s1 = { ...s, role: 'accessory' as const, intent: { patterns: ['knee_flexion' as const] } };
    const partial: ScenarioFile = { ...file, inventoryPresets: { mini: { description: '', equipment: ['long_loop_band', 'rated_anchor_point', 'chair'] } } };
    expect(matchesScenario(exercise, s1, { file: partial })).toBe(false);
    partial.inventoryPresets.mini!.equipment.push('ankle_cuff');
    expect(matchesScenario(exercise, s1, { file: partial })).toBe(true);
  });

  it('reports gaps below threshold', () => {
    const gaps = findGaps([ex({ id: 'mini_band_glute_bridge', name: 'Mini Band Glute Bridge' })]);
    expect(gaps.find((g) => g.pattern === 'hip_extension' && g.target === 'glutes' && g.equipmentFamily === 'mini_band')?.count).toBe(1);
  });
});

describe('claude client', () => {
  it('builds a structured-output request and strips unsupported keywords', () => {
    const schema = jsonSchemaFor(DraftExercise);
    const s = JSON.stringify(schema);
    expect(s).not.toMatch(/"maxLength"|"pattern"|"\$schema"|"default"/);
    expect((schema as { additionalProperties?: boolean }).additionalProperties).toBe(false);
    const cfg = resolveConfig({ ANTHROPIC_API_KEY: 'test-key' } as NodeJS.ProcessEnv);
    const body = buildRequestBody(cfg, { system: 'sys', user: 'u', schema });
    expect(body.model).toBe('claude-opus-5-5');
    expect((body.output_config as { format: { type: string } }).format.type).toBe('json_schema');
    expect(sanitizeSchema({ type: 'array', minItems: 2, items: { type: 'object', properties: {} } })).toEqual({
      type: 'array',
      items: { type: 'object', properties: {}, additionalProperties: false },
    });
  });
  it('routes to the proxy with the dev tools key', () => {
    const cfg = resolveConfig({ CLAUDE_PROXY_URL: 'https://staging.example/admin/claude', DEV_TOOLS_KEY: 'k' } as NodeJS.ProcessEnv);
    expect(cfg).toMatchObject({ mode: 'proxy', url: 'https://staging.example/admin/claude', headers: { 'x-dev-key': 'k' } });
    expect(() => resolveConfig({} as NodeJS.ProcessEnv)).toThrow();
  });
  it('extracts JSON and surfaces refusals', () => {
    expect(extractJson({ stop_reason: 'end_turn', content: [{ type: 'text', text: '{"a":1}' }] })).toEqual({ a: 1 });
    expect(() => extractJson({ stop_reason: 'refusal', content: [] })).toThrow(/refused/);
  });
  it('refuses to send personal fields', () => {
    expect(() => assertCatalogOnly({ records: [{ id: 'x', profile: {} }] })).toThrow();
    expect(() => assertCatalogOnly({ records: [{ id: 'x', name: 'Squat' }] })).not.toThrow();
  });
});

describe('draft acceptance and autocheck', () => {
  const raw = (id: string, name: string) => {
    const { version: _v, media: _m, provenance: _p, review: _r, ...rest } = ex({ id, name });
    return rest;
  };
  it('stamps drafts and rejects duplicates by id and name', () => {
    const existing = [ex({ id: 'mini_band_glute_bridge', name: 'Mini Band Glute Bridge' })];
    const gap = { pattern: 'hip_extension' as const, target: 'glutes' as const, equipmentFamily: 'mini_band' as const, count: 1 };
    const out = acceptDrafts(
      [raw('mini_band_glute_bridge', 'Other Name'), raw('new_one', 'Glute Bridge Mini Band'), raw('frog_pump_band', 'Mini Band Frog Pump'), { id: 'bad' }],
      existing,
      [],
      { model: 'claude-opus-5-5', gap },
    );
    expect(out.accepted.map((e) => e.id)).toEqual(['frog_pump_band']);
    expect(out.accepted[0]!.review.status).toBe('draft');
    expect(out.accepted[0]!.provenance).toMatchObject({ source: 'claude_draft', draftedBy: 'claude-opus-5-5', promptVersion: 'draft-gaps-v1' });
    expect(out.rejected.map((r) => r.reason)).toEqual(['duplicate id', 'duplicate name (normalized)', expect.stringMatching(/^schema/)]);
  });
  it('writes autoCheck and promotes passing drafts to checked', () => {
    const e = ex({ id: 'mini_band_glute_bridge', name: 'Mini Band Glute Bridge' });
    const passed = applyCheck(e, { id: e.id, verdict: 'pass', confidence: 0.9, issues: [] }, { model: 'm', checkedAt: '2026-01-01T00:00:00Z' });
    expect(passed.review.status).toBe('checked');
    expect(passed.review.autoCheck?.promptVersion).toBe('autocheck-v1');
    const flagged = applyCheck(e, { id: e.id, verdict: 'flag', confidence: 0.4, issues: ['demandTags: missing kneeling'] }, { model: 'm', checkedAt: 'x' });
    expect(flagged.review.status).toBe('draft');
  });
});

describe('validate', () => {
  it('reports duplicate ids and missing substitution targets', () => {
    const a = ex({ id: 'aaa', name: 'Aaa', substitutions: [{ to: 'zzz', why: 'test' }] });
    const res = validateFiles([
      { path: '/x/a.json', records: [a], errors: [] },
      { path: '/x/b.json', records: [a], errors: [] },
    ]);
    expect(res.errors.some((e) => e.includes('duplicate id'))).toBe(true);
    expect(res.warnings.some((w) => w.includes('zzz'))).toBe(true);
  });
});
