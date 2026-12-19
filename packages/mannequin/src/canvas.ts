import type { Vec } from './kinematics.js';

const f = (n: number) => (Math.round(n * 10) / 10).toString();

export interface Style {
  stroke?: string;
  fill?: string;
  width?: number;
  opacity?: number;
  /** Draw a halo (background-coloured outline) underneath. */
  halo?: boolean;
  dash?: string;
  cap?: 'round' | 'butt';
}

export type Layer = 'back' | 'far' | 'torso' | 'mid' | 'near' | 'front';
const ORDER: Layer[] = ['back', 'far', 'torso', 'mid', 'near', 'front'];

/**
 * Minimal SVG builder in world coordinates (y up). Mirrors x when the figure
 * faces left and tracks a bounding box for viewBox fitting.
 */
export class Canvas {
  readonly layers: Record<Layer, string[]> = { back: [], far: [], torso: [], mid: [], near: [], front: [] };
  minX = Infinity;
  maxX = -Infinity;
  minY = Infinity;
  maxY = -Infinity;
  current: Layer = 'torso';

  constructor(
    private readonly mirror: boolean,
    private readonly haloColor: string | null,
    private readonly haloWidth = 3,
  ) {}

  to(layer: Layer): this {
    this.current = layer;
    return this;
  }

  /** World → SVG coordinates. */
  px(p: Vec): [number, number] {
    return [this.mirror ? -p.x : p.x, -p.y];
  }

  track(p: Vec, r = 0) {
    const [x, y] = this.px(p);
    this.minX = Math.min(this.minX, x - r);
    this.maxX = Math.max(this.maxX, x + r);
    this.minY = Math.min(this.minY, y - r);
    this.maxY = Math.max(this.maxY, y + r);
  }

  private emit(svg: string) {
    this.layers[this.current].push(svg);
  }

  private attrs(s: Style, extraWidth = 0, color?: string): string {
    const parts: string[] = [];
    const stroke = color ?? s.stroke;
    parts.push(`stroke="${stroke ?? 'none'}"`);
    parts.push(`fill="${color && s.fill && s.fill !== 'none' ? color : s.fill ?? 'none'}"`);
    if (stroke && stroke !== 'none') {
      parts.push(`stroke-width="${f((s.width ?? 1) + extraWidth)}"`);
      parts.push(`stroke-linecap="${s.cap ?? 'round'}" stroke-linejoin="round"`);
    }
    if (s.dash && !color) parts.push(`stroke-dasharray="${s.dash}"`);
    if (s.opacity !== undefined && s.opacity < 1 && !color) parts.push(`opacity="${f(s.opacity)}"`);
    return parts.join(' ');
  }

  private withHalo(s: Style, render: (a: string) => string) {
    if (s.halo && this.haloColor) {
      const hs: Style = { ...s, stroke: s.stroke ?? s.fill, width: s.stroke && s.stroke !== 'none' ? s.width ?? 1 : 0 };
      this.emit(render(this.attrs(hs, this.haloWidth * 2, this.haloColor)));
    }
    this.emit(render(this.attrs(s)));
  }

  line(a: Vec, b: Vec, s: Style) {
    const r = (s.width ?? 1) / 2 + (s.halo ? this.haloWidth : 0);
    this.track(a, r);
    this.track(b, r);
    const [x1, y1] = this.px(a);
    const [x2, y2] = this.px(b);
    this.withHalo(s, (at) => `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" ${at}/>`);
  }

  polyline(points: Vec[], s: Style, closed = false) {
    const r = (s.width ?? 0) / 2 + (s.halo ? this.haloWidth : 0);
    points.forEach((p) => this.track(p, r));
    const d = points.map((p) => this.px(p).map(f).join(',')).join(' ');
    const tag = closed ? 'polygon' : 'polyline';
    this.withHalo(s, (at) => `<${tag} points="${d}" ${at}/>`);
  }

  circle(c: Vec, radius: number, s: Style) {
    const r = radius + (s.width ?? 0) / 2 + (s.halo ? this.haloWidth : 0);
    this.track(c, r);
    const [cx, cy] = this.px(c);
    this.withHalo(s, (at) => `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(radius)}" ${at}/>`);
  }

  /** Path given in world coordinates using M/L/Q/A-free commands: list of [cmd, ...points]. */
  path(cmds: [string, ...Vec[]][], s: Style, extentPoints: Vec[] = []) {
    const r = (s.width ?? 0) / 2 + (s.halo ? this.haloWidth : 0);
    const parts: string[] = [];
    for (const [cmd, ...pts] of cmds) {
      pts.forEach((p) => this.track(p, r));
      parts.push(cmd + pts.map((p) => this.px(p).map(f).join(',')).join(' '));
    }
    extentPoints.forEach((p) => this.track(p, r));
    const d = parts.join(' ');
    this.withHalo(s, (at) => `<path d="${d}" ${at}/>`);
  }

  /** Rotated ellipse; `angleDeg` is the world direction of the rx axis (CCW from +x). */
  ellipse(c: Vec, rx: number, ry: number, angleDeg: number, s: Style) {
    const r = Math.max(rx, ry) + (s.width ?? 0) / 2;
    this.track(c, r);
    const [cx, cy] = this.px(c);
    const svgAngle = this.mirror ? angleDeg : -angleDeg;
    this.withHalo(
      s,
      (at) => `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rx)}" ry="${f(ry)}" transform="rotate(${f(svgAngle)} ${f(cx)} ${f(cy)})" ${at}/>`,
    );
  }

  raw(svg: string, extent: Vec[] = []) {
    extent.forEach((p) => this.track(p));
    this.emit(svg);
  }

  merge(other: Canvas) {
    this.minX = Math.min(this.minX, other.minX);
    this.maxX = Math.max(this.maxX, other.maxX);
    this.minY = Math.min(this.minY, other.minY);
    this.maxY = Math.max(this.maxY, other.maxY);
  }

  content(): string {
    return ORDER.map((l) => this.layers[l].join('')).join('');
  }
}

export { f as fmt };
