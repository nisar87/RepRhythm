/// <reference types="node" />
/** The red overlay shows a lift's main muscles only, from the reviewed targets. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Exercise } from '@reprhythm/contracts';
import { mainTargetsOf } from '../src/index.js';

const load = (f: string) => (JSON.parse(readFileSync(new URL(`../../../content/catalog/starter/${f}.json`, import.meta.url), 'utf8')) as unknown[]).map((x) => Exercise.parse(x));
const all = [...load('gym'), ...load('home-bands')];
const byId = new Map(all.map((e) => [e.id, e]));

describe('overlay targets', () => {
  it('names the prime movers, not every helper', () => {
    expect(mainTargetsOf(byId.get('flat_dumbbell_press')!)).toEqual(['chest']);
    expect(mainTargetsOf(byId.get('cable_curl')!)).toEqual(['biceps']);
    expect(mainTargetsOf(byId.get('seated_dumbbell_shoulder_press')!)).toEqual(['front_delts']);
    expect(new Set(mainTargetsOf(byId.get('dumbbell_reverse_lunge')!))).toEqual(new Set(['glutes', 'quads']));
  });
  it('every catalog exercise gets at least one, drawn from its reviewed primary targets', () => {
    for (const e of all) {
      const m = mainTargetsOf(e);
      expect(m.length, e.id).toBeGreaterThan(0);
      for (const t of m) expect(e.primaryTargets, e.id).toContain(t);
    }
  });
});
