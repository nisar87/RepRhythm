import { PoseSet } from '@reprhythm/contracts';
import type { Pose, PoseSetInput, PoseSet as PoseSetT } from '@reprhythm/contracts';
import { Canvas, fmt } from './canvas.js';
import { drawFigure, type MuscleRegion } from './figure.js';
import { solveFrame, type Skeleton, type Vec } from './kinematics.js';
import { drawProp } from './props.js';
import { resolveTheme, type Theme, type ThemeOption } from './theme.js';

export type Frame = 'start' | 'finish';

export interface RenderOptions {
  /** 'light' (default), 'dark', 'currentColor' or explicit colours. */
  theme?: ThemeOption;
  /** Padding around the fitted content, figure units. Default 10. */
  padding?: number;
  /**
   * 'pair' (default): fit the viewBox to BOTH frames so start/finish stills
   * share scale and position (good for side-by-side and animation).
   * 'frame': fit to this frame only.
   */
  fit?: 'pair' | 'frame';
  /** Optional pixel width/height attributes. Omit to size by CSS. */
  width?: number;
  height?: number;
  /** Accessible label (becomes <title> and aria-label). */
  title?: string;
  /** Draw the floor line. Default true. */
  floor?: boolean;
  /** Fill the background rectangle with the theme background. Default true (false for currentColor). */
  fillBackground?: boolean;
  /** Working muscles to tint (needs theme.highlight). */
  highlight?: readonly MuscleRegion[];
}

export interface PairOptions extends Omit<RenderOptions, 'fit'> {
  /** Show "Start" / "Finish" captions. Default true. */
  labels?: boolean | { start: string; finish: string };
  /** 'row' (default): side by side with →. 'column': stacked with ↓. 'auto': column for wide, flat poses (e.g. floor work). */
  layout?: 'row' | 'column' | 'auto';
  /** Small arrow beside the moving part in the second still. Default true. */
  motionArrow?: boolean;
}

function parse(set: PoseSetInput | PoseSetT): PoseSetT {
  return PoseSet.parse(set);
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Draw one pose (figure + props) into a fresh canvas. */
export function drawPose(set: PoseSetT, pose: Pose, theme: Theme, highlight?: readonly MuscleRegion[]): Canvas {
  const mirror = set.facing === 'left';
  const c = new Canvas(mirror, theme.background === 'none' ? null : theme.background, 2.5);
  const sk = solveFrame(set, pose);
  for (const p of set.props) drawProp(c, sk, p, theme);
  drawFigure(c, sk, theme, { highlight });
  return c;
}

interface Box {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

function boxOf(cs: Canvas[], pad: number): Box {
  const b = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
  for (const c of cs) {
    b.minX = Math.min(b.minX, c.minX);
    b.maxX = Math.max(b.maxX, c.maxX);
    b.minY = Math.min(b.minY, c.minY);
    b.maxY = Math.max(b.maxY, c.maxY);
  }
  // Floor is at svg y = 0; always include it plus a little below.
  b.maxY = Math.max(b.maxY, 3);
  // Keep a sensible minimum width so very thin poses are not huge.
  const minW = 90;
  if (b.maxX - b.minX < minW) {
    const cx = (b.maxX + b.minX) / 2;
    b.minX = cx - minW / 2;
    b.maxX = cx + minW / 2;
  }
  return { minX: b.minX - pad, maxX: b.maxX + pad, minY: b.minY - pad, maxY: b.maxY + pad * 0.6 };
}

function floorLine(box: Box, theme: Theme, dx = 0): string {
  return `<line x1="${fmt(box.minX + dx + 2)}" y1="1.5" x2="${fmt(box.maxX + dx - 2)}" y2="1.5" stroke="${theme.floor}" stroke-width="2.5" stroke-linecap="round"/>`;
}

function svgOpen(box: { x: number; y: number; w: number; h: number }, opts: RenderOptions, theme: Theme, label: string): string {
  const size = `${opts.width ? ` width="${opts.width}"` : ''}${opts.height ? ` height="${opts.height}"` : ''}`;
  const fillBg = opts.fillBackground ?? theme.background !== 'none';
  const bg = fillBg && theme.background !== 'none' ? `<rect x="${fmt(box.x)}" y="${fmt(box.y)}" width="${fmt(box.w)}" height="${fmt(box.h)}" fill="${theme.background}"/>` : '';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${fmt(box.x)} ${fmt(box.y)} ${fmt(box.w)} ${fmt(box.h)}"${size} role="img" aria-label="${esc(label)}">` +
    `<title>${esc(label)}</title>${bg}`
  );
}

type MotionPart = 'hands' | 'hips' | 'knees' | 'feet';
const partPoint = (sk: Skeleton, part: MotionPart): Vec =>
  part === 'hands' ? sk.near.grip : part === 'hips' ? sk.pelvis : part === 'knees' ? sk.near.knee : sk.near.ankle;

/** The part that moves (explicit or the one that travels furthest) and its start/finish positions. */
export function motionOf(set: PoseSetT): { part: MotionPart; from: Vec; to: Vec } | null {
  if (set.motion === 'none') return null;
  const a = solveFrame(set, set.start);
  const b = solveFrame(set, set.finish);
  const parts: MotionPart[] = set.motion === 'auto' ? ['hands', 'hips', 'knees', 'feet'] : [set.motion];
  let best: { part: MotionPart; from: Vec; to: Vec; d: number } | null = null;
  for (const part of parts) {
    const from = partPoint(a, part);
    const to = partPoint(b, part);
    const d = Math.hypot(to.x - from.x, to.y - from.y);
    if (!best || d > best.d) best = { part, from, to, d };
  }
  return best && best.d >= 6 ? best : null;
}

/** Small arrow beside the moving part, pointing the way it travels (SVG coords). */
function motionArrow(set: PoseSetT, theme: Theme): string {
  const m = motionOf(set);
  if (!m) return '';
  const sx = set.facing === 'left' ? -1 : 1;
  const to = { x: sx * m.to.x, y: -m.to.y };
  const from = { x: sx * m.from.x, y: -m.from.y };
  const len = Math.hypot(to.x - from.x, to.y - from.y);
  const d = { x: (to.x - from.x) / len, y: (to.y - from.y) / len };
  let n = { x: -d.y, y: d.x };
  // Hands: sit beside the arm, on the side away from the hips. Others: directly behind the part.
  let off = 0;
  if (m.part === 'hands') {
    const sk = solveFrame(set, set.finish);
    const pel = { x: sx * sk.pelvis.x, y: -sk.pelvis.y };
    if ((pel.x - to.x) * n.x + (pel.y - to.y) * n.y > 0) n = { x: -n.x, y: -n.y };
    off = 15;
  }
  const L = Math.min(18, Math.max(12, len * 0.5));
  let st: Vec;
  let end: Vec;
  if (m.part === 'hands') {
    end = { x: to.x - d.x * 9 + n.x * off, y: to.y - d.y * 9 + n.y * off };
    st = { x: end.x - d.x * L, y: end.y - d.y * L };
  } else {
    // Just past the part, pointing onward (e.g. above the hips, pointing up).
    st = { x: to.x + d.x * 13, y: to.y + d.y * 13 };
    end = { x: st.x + d.x * L, y: st.y + d.y * L };
  }
  const h = 5.5;
  const wing = (s: number) => `${fmt(end.x - d.x * h + n.x * h * s)},${fmt(end.y - d.y * h + n.y * h * s)}`;
  const path = `<line x1="${fmt(st.x)}" y1="${fmt(st.y)}" x2="${fmt(end.x)}" y2="${fmt(end.y)}"/><polyline points="${wing(1)} ${fmt(end.x)},${fmt(end.y)} ${wing(-1)}"/>`;
  const halo = theme.background === 'none' ? '' : `<g stroke="${theme.background}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" fill="none">${path}</g>`;
  return `${halo}<g class="motion" stroke="${theme.load}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" fill="none">${path}</g>`;
}

/** Render a single arbitrary pose (e.g. an interpolated animation frame) using the set's view/props. */
export function renderFramePose(setInput: PoseSetInput | PoseSetT, pose: Pose, opts: RenderOptions = {}): string {
  const set = parse(setInput);
  const theme = resolveTheme(opts.theme);
  const pad = opts.padding ?? 10;
  const c = drawPose(set, pose, theme, opts.highlight);
  const fitTo = opts.fit === 'frame' ? [c] : [c, drawPose(set, set.start, theme), drawPose(set, set.finish, theme)];
  const b = boxOf(fitTo, pad);
  const label = opts.title ?? 'Exercise pose';
  return (
    svgOpen({ x: b.minX, y: b.minY, w: b.maxX - b.minX, h: b.maxY - b.minY }, opts, theme, label) +
    (opts.floor === false ? '' : floorLine(b, theme)) +
    c.content() +
    '</svg>'
  );
}

/** Self-contained SVG for the START or FINISH still. */
export function renderPose(setInput: PoseSetInput | PoseSetT, frame: Frame, opts: RenderOptions = {}): string {
  const set = parse(setInput);
  return renderFramePose(set, set[frame], { title: frame === 'start' ? 'Start position' : 'Finish position', ...opts });
}

/** Side-by-side START → FINISH with a small arrow between, sharing one scale. */
export function renderPair(setInput: PoseSetInput | PoseSetT, opts: PairOptions = {}): string {
  const set = parse(setInput);
  const theme = resolveTheme(opts.theme);
  const pad = opts.padding ?? 10;
  const a = drawPose(set, set.start, theme, opts.highlight);
  const b = drawPose(set, set.finish, theme, opts.highlight);
  const box = boxOf([a, b], pad);
  const w = box.maxX - box.minX;
  const h = box.maxY - box.minY;
  const layout = opts.layout === 'auto' ? (w / h > 1.0 ? 'column' : 'row') : (opts.layout ?? 'row');
  const gap = 26;
  const labels = opts.labels ?? true;
  const capH = labels ? 18 : 0;
  const row = layout === 'row';
  const dx = row ? w + gap : 0;
  const dy = row ? 0 : h + capH + gap;
  const total = row
    ? { x: box.minX, y: box.minY - capH, w: w * 2 + gap, h: h + capH }
    : { x: box.minX, y: box.minY - capH, w, h: h * 2 + capH * 2 + gap };
  const stroke = `stroke="${theme.text}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"`;
  let arrow: string;
  if (row) {
    const midY = (box.minY + Math.min(box.maxY, 0)) / 2;
    const ax = box.maxX + gap / 2;
    arrow =
      `<g ${stroke}><line x1="${fmt(ax - 8)}" y1="${fmt(midY)}" x2="${fmt(ax + 8)}" y2="${fmt(midY)}"/>` +
      `<polyline points="${fmt(ax + 2)},${fmt(midY - 6)} ${fmt(ax + 8)},${fmt(midY)} ${fmt(ax + 2)},${fmt(midY + 6)}"/></g>`;
  } else {
    const cx = box.minX + w / 2;
    const ay = box.maxY + gap / 2 + 2;
    arrow =
      `<g ${stroke}><line x1="${fmt(cx)}" y1="${fmt(ay - 8)}" x2="${fmt(cx)}" y2="${fmt(ay + 6)}"/>` +
      `<polyline points="${fmt(cx - 6)},${fmt(ay)} ${fmt(cx)},${fmt(ay + 6)} ${fmt(cx + 6)},${fmt(ay)}"/></g>`;
  }
  const panel = (c: Canvas, caption: string, extra = '') => {
    let out = '';
    if (labels) {
      const style = `font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif" font-size="15" font-weight="700" fill="${theme.text}" text-anchor="middle"`;
      out += `<text x="${fmt(box.minX + w / 2)}" y="${fmt(box.minY - 4)}" ${style}>${esc(caption)}</text>`;
    }
    if (opts.floor !== false) out += floorLine(box, theme);
    return out + c.content() + extra;
  };
  const t = labels === true || labels === false ? (set.labels ?? { start: 'Start', finish: 'Finish' }) : labels;
  const label = opts.title ?? 'Exercise: start position, then finish position';
  return (
    svgOpen(total, opts, theme, label) +
    `<g>${panel(a, t.start)}</g>` +
    `<g transform="translate(${fmt(dx)} ${fmt(dy)})">${panel(b, t.finish, opts.motionArrow === false ? '' : motionArrow(set, theme))}</g>` +
    arrow +
    '</svg>'
  );
}
