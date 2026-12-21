/// <reference types="node" />
/**
 * A15: routine flows (today, start, log, swap, adapt, finish, history) never
 * call Claude. The only path to Claude is personaliseProgram, reached from the
 * prepare route and the background runner.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const src = new URL('../src/', import.meta.url);
const files = (dir: URL): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? files(new URL(`${d.name}/`, dir)).map((f) => `${d.name}/${f}`) : [d.name]));

describe('A15 zero Claude calls in routine flows', () => {
  const all = files(src).filter((f) => f.endsWith('.ts') && !f.includes('generated'));
  const read = (f: string) => readFileSync(new URL(f, src), 'utf8');
  it('only service.ts (and the staging-only D-36 build route) imports the Claude client', () => {
    expect(all.filter((f) => /from '\.\.?\/claude\.js'/.test(read(f))).sort()).toEqual(['routes/decisions-build.ts', 'service.ts']);
  });
  it('only the Claude client and the staging-only dev and build routes import the Anthropic SDK', () => {
    expect(all.filter((f) => /from '@anthropic-ai\/sdk'/.test(read(f))).sort()).toEqual(['claude.ts', 'routes/decisions-build.ts', 'routes/review.ts']);
  });
  it('only the prepare route and the runner reach personaliseProgram', () => {
    expect(all.filter((f) => f !== 'service.ts' && /personaliseProgram\(/.test(read(f))).sort()).toEqual(['routes/profile.ts', 'runner.ts']);
  });
  it.each(['routes/workouts.ts', 'routes/nutrition.ts', 'routes/feedback.ts', 'routes/reminders.ts', 'reminders.ts', 'push.ts'])('%s never touches Claude', (f) => {
    expect(read(f).replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/claude|personaliseProgram|anthropic/i);
  });
});
