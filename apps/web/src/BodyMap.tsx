import { useState } from 'react';
/** Front and back body you can tap to pick priority areas. */
import type { Target } from '@reprhythm/contracts';
import { MAX_PRIORITIES, PRIORITY_AREAS, type PriorityArea } from '@reprhythm/planning';

const OFF = '#EEF1F6';
const IDLE = '#D5DDE8';
const ON = '#0A1B33';
const EDGE = '#9FB0C8';

type Shape = { area: PriorityArea | null; el: 'rect' | 'ellipse' | 'circle' | 'path'; a: Record<string, number | string> };
const R = (area: PriorityArea | null, x: number, y: number, width: number, height: number, rx = 5): Shape => ({ area, el: 'rect', a: { x, y, width, height, rx } });
const E = (area: PriorityArea | null, cx: number, cy: number, rx: number, ry: number): Shape => ({ area, el: 'ellipse', a: { cx, cy, rx, ry } });
const P = (area: PriorityArea | null, d: string): Shape => ({ area, el: 'path', a: { d } });

const COMMON: Shape[] = [
  { area: null, el: 'circle', a: { cx: 50, cy: 15, r: 10 } },
  R(null, 45.5, 25, 9, 7, 3),
  E('shoulders', 30, 40, 9, 7), E('shoulders', 70, 40, 9, 7),
  R('arms', 18, 48, 10, 24), R('arms', 72, 48, 10, 24),
  R('arms', 16, 74, 9, 22, 4.5), R('arms', 75, 74, 9, 22, 4.5),
  { area: null, el: 'circle', a: { cx: 20.5, cy: 100, r: 4 } }, { area: null, el: 'circle', a: { cx: 79.5, cy: 100, r: 4 } },
  E(null, 43, 192, 6, 3), E(null, 57, 192, 6, 3),
];
const FRONT: Shape[] = [
  ...COMMON,
  P('chest', 'M39 33 H61 Q67 33 67 40 V53 Q67 60 59 60 H41 Q33 60 33 53 V40 Q33 33 39 33Z'),
  R('core', 38, 62, 24, 30, 6),
  P(null, 'M37 94 H63 L62 103 H38Z'),
  R('legs', 37.5, 105, 11.5, 42, 5.5), R('legs', 51, 105, 11.5, 42, 5.5),
  R('calves', 39, 150, 9, 38, 4.5), R('calves', 52, 150, 9, 38, 4.5),
];
const BACK: Shape[] = [
  ...COMMON,
  P('back', 'M37 33 H63 Q67 33 67 40 V68 Q60 82 50 84 Q40 82 33 68 V40 Q33 33 37 33Z'),
  R(null, 40, 86, 20, 9, 4),
  E('glutes', 43, 105, 8, 8.5), E('glutes', 57, 105, 8, 8.5),
  R('hamstrings', 37.5, 116, 11.5, 32, 5.5), R('hamstrings', 51, 116, 11.5, 32, 5.5),
  R('calves', 39, 151, 9, 37, 4.5), R('calves', 52, 151, 9, 37, 4.5),
];

function Figure({ shapes, side, value, onToggle }: { shapes: Shape[]; side: string; value: PriorityArea[]; onToggle?: (a: PriorityArea) => void }) {
  return (
    <figure className="bodymap-fig">
      <svg viewBox="0 0 100 200" role={onToggle ? 'group' : 'img'} aria-label={`${side} of body`}>
        {shapes.map((s, i) => {
          const on = !!s.area && value.includes(s.area);
          const props = {
            key: i,
            ...s.a,
            fill: s.area ? (on ? ON : IDLE) : OFF,
            stroke: s.area ? (on ? ON : EDGE) : 'none',
            strokeWidth: 1.2,
            className: s.area && onToggle ? 'bm-area' : undefined,
            onClick: s.area && onToggle ? () => onToggle(s.area!) : undefined,
          };
          const El = s.el;
          return s.area && onToggle ? <El {...props}><title>{PRIORITY_AREAS[s.area].label}</title></El> : <El {...props} />;
        })}
      </svg>
      <figcaption>{side}</figcaption>
    </figure>
  );
}

export const AREA_ORDER: PriorityArea[] = ['glutes', 'legs', 'hamstrings', 'calves', 'chest', 'back', 'shoulders', 'arms', 'core'];

export function BodyMap({ value, onChange, max = MAX_PRIORITIES }: { value: PriorityArea[]; onChange: (v: PriorityArea[]) => void; max?: number }) {
  const [full, setFull] = useState(false);
  // A 4th pick doesn't silently drop the first (UX audit B10).
  const toggle = (a: PriorityArea) => {
    if (value.includes(a)) { setFull(false); onChange(value.filter((x) => x !== a)); }
    else if (value.length >= max) setFull(true);
    else onChange([...value, a]);
  };
  return (
    <div>
      {full && <p className="note-soft" role="status">Up to {max === 3 ? 'three' : max}. Tap one to remove it first.</p>}
      <div className="bodymap">
        <Figure shapes={FRONT} side="Front" value={value} onToggle={toggle} />
        <Figure shapes={BACK} side="Back" value={value} onToggle={toggle} />
      </div>
      <div className="row wrap area-chips" role="group" aria-label="Priority areas">
        {AREA_ORDER.map((a) => (
          <button key={a} type="button" className={`chip ${value.includes(a) ? 'on' : ''}`} aria-pressed={value.includes(a)} onClick={() => toggle(a)}>
            {PRIORITY_AREAS[a].label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Where each muscle sits on the map. Hip flexors have no area of their own; they stay in the list only. */
export const MAP_AREA: Partial<Record<Target, PriorityArea>> = {
  chest: 'chest', front_delts: 'shoulders', side_delts: 'shoulders', rear_delts: 'shoulders',
  biceps: 'arms', triceps: 'arms', forearms: 'arms', abs: 'core', obliques: 'core',
  lats: 'back', upper_back: 'back', traps: 'back', lower_back: 'back',
  glutes: 'glutes', glute_med: 'glutes', quads: 'legs', adductors: 'legs', hamstrings: 'hamstrings', calves: 'calves',
};

/** Muscles seen only from one side: front delts, biceps and abs light the front view; rear delts, triceps and the back muscles the back view. */
const FRONT_ONLY = new Set<Target>(['front_delts', 'biceps', 'abs', 'obliques', 'quads', 'adductors', 'chest']);
const BACK_ONLY = new Set<Target>(['rear_delts', 'triceps', 'lats', 'upper_back', 'traps', 'lower_back', 'glutes', 'glute_med', 'hamstrings']);

/** Read-only front and back views with the given muscles' areas filled in plum. */
export function TrainedMap({ targets }: { targets: readonly Target[] }) {
  const areas = (skip: Set<Target>) => [...new Set(targets.filter((t) => !skip.has(t)).map((t) => MAP_AREA[t]).filter((a): a is PriorityArea => !!a))];
  return (
    <div className="bodymap compact" aria-hidden="true">
      <Figure shapes={FRONT} side="Front" value={areas(BACK_ONLY)} />
      <Figure shapes={BACK} side="Back" value={areas(FRONT_ONLY)} />
    </div>
  );
}
