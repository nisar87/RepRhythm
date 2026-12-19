import { describe, expect, it } from 'vitest';
import { STANDING } from '@reprhythm/contracts';
import { renderPair, renderPose, renderFramePose } from '../src/render.js';
import { interpolatePose } from '../src/interpolate.js';
import { validatePoseSet } from '../src/validate.js';
import { SAMPLES } from '../samples/index.js';

/** Small XML well-formedness check: balanced tags, quoted attributes, single <svg> root. */
function assertWellFormedSvg(svg: string) {
  expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
  expect(svg.endsWith('</svg>')).toBe(true);
  expect(svg).not.toMatch(/NaN|undefined|Infinity/);
  const stack: string[] = [];
  const re = /<(\/?)([a-zA-Z]+)((?:\s+[a-zA-Z0-9:-]+="[^"<]*")*)\s*(\/?)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  let consumed = 0;
  while ((m = re.exec(svg))) {
    if (m.index !== consumed) throw new Error(`malformed markup near: ${svg.slice(consumed, consumed + 60)}`);
    consumed = re.lastIndex;
    if (m[5] !== undefined) continue;
    const [, close, name, , selfClose] = m;
    if (close) {
      expect(stack.pop()).toBe(name);
      if (stack.length === 0) expect(re.lastIndex).toBe(svg.length);
    } else if (!selfClose) stack.push(name!);
  }
  expect(consumed).toBe(svg.length);
  expect(stack).toEqual([]);
  const vb = /viewBox="([^"]+)"/.exec(svg)![1]!.split(' ').map(Number);
  expect(vb).toHaveLength(4);
  expect(vb[2]).toBeGreaterThan(0);
  expect(vb[3]).toBeGreaterThan(0);
}

describe('samples', () => {
  for (const [name, set] of Object.entries(SAMPLES)) {
    it(`${name} validates cleanly`, () => {
      const r = validatePoseSet(set);
      expect(r.issues).toEqual([]);
    });
    it(`${name} renders well-formed SVG (start, finish, pair, themes, layouts)`, () => {
      assertWellFormedSvg(renderPose(set, 'start'));
      assertWellFormedSvg(renderPose(set, 'finish', { theme: 'dark', fit: 'frame', width: 200 }));
      assertWellFormedSvg(renderPose(set, 'finish', { theme: 'currentColor' }));
      assertWellFormedSvg(renderPair(set));
      assertWellFormedSvg(renderPair(set, { layout: 'column', labels: { start: 'Down', finish: 'Up' } }));
      assertWellFormedSvg(renderFramePose(set, interpolatePose(set.start, set.finish, 0.5)));
    });
  }
});

describe('renderer', () => {
  const curl = {
    schemaVersion: 1 as const,
    start: STANDING,
    finish: { ...STANDING, nearArm: { upper: 10, lower: 140 } },
    props: [{ type: 'dumbbell' as const, attach: 'near_hand' as const }],
  };

  it('uses the same viewBox for start and finish by default (pair fit)', () => {
    const vb = (s: string) => /viewBox="([^"]+)"/.exec(s)![1];
    expect(vb(renderPose(curl, 'start'))).toBe(vb(renderPose(curl, 'finish')));
    expect(vb(renderPose(curl, 'start', { fit: 'frame' }))).not.toBe(vb(renderPose(curl, 'finish', { fit: 'frame' })));
  });

  it('has an accessible title and escapes it', () => {
    const svg = renderPose(curl, 'start', { title: 'Curl <start> & "go"' });
    expect(svg).toContain('role="img"');
    expect(svg).toContain('<title>Curl &lt;start&gt; &amp; &quot;go&quot;</title>');
  });

  it('currentColor theme inherits text colour and drops the background', () => {
    const svg = renderPose(curl, 'start', { theme: 'currentColor' });
    expect(svg).toContain('currentColor');
    expect(svg).not.toContain('fill="#ffffff"');
  });

  it('mirrors when facing left', () => {
    const right = renderPose(curl, 'start');
    const left = renderPose({ ...curl, facing: 'left' }, 'start');
    const minX = (s: string) => Number(/viewBox="([^ ]+)/.exec(s)![1]);
    expect(left).not.toBe(right);
    expect(minX(left)).not.toBe(minX(right));
  });

  it('attached props follow the figure between frames', () => {
    const a = renderPose(curl, 'start');
    const b = renderPose(curl, 'finish');
    const dumbbellXs = (s: string) => s.match(/<line [^>]*stroke-width="3.5"[^>]*>/g);
    expect(dumbbellXs(a)).not.toEqual(dumbbellXs(b));
  });

  it('renders every prop type in side and front view', () => {
    const types = [
      'barbell', 'ez_bar', 'dumbbell', 'kettlebell', 'plate', 'flat_bench', 'incline_bench', 'box', 'chair', 'rack',
      'mini_loop_band', 'long_loop_band', 'cable', 'machine_seat', 'machine_pad', 'machine_handle', 'weight_stack',
      'pullup_bar', 'mat', 'wall',
    ] as const;
    for (const view of ['side', 'front'] as const) {
      for (const type of types) {
        const attach = ['dumbbell', 'kettlebell', 'barbell', 'ez_bar', 'cable', 'machine_handle', 'long_loop_band'].includes(type)
          ? ('hands' as const)
          : type === 'mini_loop_band' || type === 'machine_pad'
            ? ('knees' as const)
            : ('fixed' as const);
        const svg = renderPair({
          ...curl,
          view,
          props: [{ type, attach, at: attach === 'fixed' ? { x: 40, y: 40 } : undefined, anchor: { x: 80, y: 200 } }],
        });
        assertWellFormedSvg(svg);
      }
    }
  });
});
