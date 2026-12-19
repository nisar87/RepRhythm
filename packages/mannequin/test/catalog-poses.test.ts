import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { PoseSet } from '@reprhythm/contracts';
import { PoseSet as PoseSetSchema } from '@reprhythm/contracts';
import { formatIssues, renderPair, validatePoseSet } from '../src/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const poseDir = join(here, '..', 'catalog-poses');
const starter = join(here, '..', '..', '..', 'content', 'catalog', 'starter');

type Rec = { id: string; media?: { pose?: unknown } };
const records: Rec[] = ['gym.json', 'home-bands.json'].flatMap((f) => JSON.parse(readFileSync(join(starter, f), 'utf8')) as Rec[]);
const files = readdirSync(poseDir)
  .filter((f) => f.endsWith('.ts') && f !== 'tool.ts')
  .map((f) => f.slice(0, -3))
  .sort();

describe('catalog poses', () => {
  it('every pose file belongs to a starter record', () => {
    const ids = new Set(records.map((r) => r.id));
    expect(files.filter((f) => !ids.has(f))).toEqual([]);
  });

  it('every starter record has a pose file and an applied media.pose', () => {
    const have = new Set(files);
    expect(records.filter((r) => !have.has(r.id)).map((r) => r.id)).toEqual([]);
    expect(records.filter((r) => !r.media?.pose).map((r) => r.id)).toEqual([]);
  });

  it.each(files)('%s validates, renders, and matches the catalog copy', async (id) => {
    const set = ((await import(pathToFileURL(join(poseDir, `${id}.ts`)).href)) as { default: PoseSet }).default;
    const v = validatePoseSet(set);
    expect(v.ok, formatIssues(v.issues)).toBe(true);
    expect(renderPair(set).length).toBeGreaterThan(200);
    const rec = records.find((r) => r.id === id);
    expect(rec?.media?.pose, 'run `tsx catalog-poses/tool.ts apply`').toEqual(PoseSetSchema.parse(set));
  });
});
