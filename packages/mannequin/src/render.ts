import { PoseSet } from '@reprhythm/contracts';
import type { Pose, PoseSetInput, PoseSet as PoseSetT } from '@reprhythm/contracts';
import { Canvas, fmt } from './canvas.js';
import { drawFigure } from './figure.js';
import { solveFrame } from './kinematics.js';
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
}

export interface PairOptions extends Omit<RenderOptions, 'fit'> {
  /** Show "Start" / "Finish" captions. Default true. */
  labels?: boolean | { start: string; finish: string };
  /** 'row' (default): side by side with →. 'column': stacked with ↓. 'auto': column for wide, flat poses (e.g. floor work). */
  layout?: 'row' | 'column' | 'auto';
}

function parse(set: PoseSetInput | PoseSetT): PoseSetT {
  return PoseSet.parse(set);
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Draw one pose (figure + props) into a fresh canvas. */
export function drawPose(set: PoseSetT, pose: Pose, theme: Theme): Canvas {
  const mirror = set.facing === 'left';
  const c = new Canvas(mirror, theme.background === 'none' ? null : theme.background, 2.5);
  const sk = solveFrame(set, pose);
  for (const p of set.props) drawProp(c, sk, p, theme);
  drawFigure(c, sk, theme);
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

/** Render a single arbitrary pose (e.g. an interpolated animation frame) using the set's view/props. */
export function renderFramePose(setInput: PoseSetInput | PoseSetT, pose: Pose, opts: RenderOptions = {}): string {
  const set = parse(setInput);
  const theme = resolveTheme(opts.theme);
  const pad = opts.padding ?? 10;
  const c = drawPose(set, pose, theme);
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
  const a = drawPose(set, set.start, theme);
  const b = drawPose(set, set.finish, theme);
  const box = boxOf([a, b], pad);
  const w = box.maxX - box.minX;
  const h = box.maxY - box.minY;
  const layout = opts.layout === 'auto' ? (w / h > 1.9 ? 'column' : 'row') : (opts.layout ?? 'row');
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
  const panel = (c: Canvas, caption: string) => {
    let out = '';
    if (labels) {
      const style = `font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif" font-size="13" font-weight="600" fill="${theme.text}" text-anchor="middle"`;
      out += `<text x="${fmt(box.minX + w / 2)}" y="${fmt(box.minY - 4)}" ${style}>${esc(caption)}</text>`;
    }
    if (opts.floor !== false) out += floorLine(box, theme);
    return out + c.content();
  };
  const t = labels === true || labels === false ? { start: 'Start', finish: 'Finish' } : labels;
  const label = opts.title ?? 'Exercise: start position, then finish position';
  return (
    svgOpen(total, opts, theme, label) +
    `<g>${panel(a, t.start)}</g>` +
    `<g transform="translate(${fmt(dx)} ${fmt(dy)})">${panel(b, t.finish)}</g>` +
    arrow +
    '</svg>'
  );
}
