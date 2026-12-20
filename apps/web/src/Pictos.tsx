/**
 * Small flat pictograms for setup choices. One visual language: plum strokes,
 * soft lilac/sage/peach fills, 64×64 boxes. Red stays reserved for the muscle
 * overlay, so "not allowed" marks are drawn in plum.
 */
import type { ReactNode } from 'react';
import type { EquipmentId, Experience, Goal, RestrictionCode } from '@reprhythm/contracts';

export const INK = '#5B2A63';
const LILAC = '#EDE6F6';
const SAGE = '#E3EDE0';
const PEACH = '#FBE6D8';
const SOFT = '#B79BC0';

export function Picto({ children, size = 56, bg }: { children: ReactNode; size?: number; bg?: string }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" fill="none" stroke={INK} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round">
      {bg && <circle cx="32" cy="32" r="30" fill={bg} stroke="none" />}
      {children}
    </svg>
  );
}

/** Stick figure helper: head + body lines. */
const Fig = ({ d, head = [32, 14] }: { d: string; head?: [number, number] }) => (
  <>
    <circle cx={head[0]} cy={head[1]} r="5" fill={INK} stroke="none" />
    <path d={d} />
  </>
);

// ---------- Goals ----------
export function GoalPicto({ goal, size }: { goal: Goal; size?: number }) {
  switch (goal) {
    case 'muscle_gain':
      return (
        <Picto size={size} bg={LILAC}>
          <Fig head={[32, 20]} d="M24 29 H40 M24 29 L14 30 L13 16 M40 29 L50 30 L51 16 M27 29 L29 46 H35 L37 29 M29 46 L26 58 M35 46 L38 58" />
          <ellipse cx="18" cy="26" rx="4" ry="3" fill={INK} stroke="none" />
          <ellipse cx="46" cy="26" rx="4" ry="3" fill={INK} stroke="none" />
        </Picto>
      );
    case 'strength':
      return (
        <Picto size={size} bg={SAGE}>
          <path d="M10 12 H54" strokeWidth={3.5} />
          <rect x="10" y="6" width="5" height="12" rx="1.5" fill={INK} stroke="none" />
          <rect x="49" y="6" width="5" height="12" rx="1.5" fill={INK} stroke="none" />
          <Fig head={[32, 24]} d="M20 12 L26 32 H38 L44 12 M32 30 V44 M32 44 L25 57 M32 44 L39 57" />
        </Picto>
      );
    case 'fat_loss':
      return (
        <Picto size={size} bg={PEACH}>
          <Fig head={[36, 13]} d="M34 20 L29 35 L37 41 L33 54 M29 35 L20 44 M33 24 L43 30 L49 26 M33 24 L24 28 L20 22" />
          <path d="M8 30 H16 M6 38 H14 M10 46 H17" stroke={SOFT} />
        </Picto>
      );
    case 'maintenance':
      return (
        <Picto size={size} bg={SAGE}>
          <path d="M32 50 C18 41 12 33 12 25 a9 9 0 0 1 20 -4 a9 9 0 0 1 20 4 C52 33 46 41 32 50Z" fill="#fff" />
          <path d="M16 31 H25 L28 25 L33 37 L36 31 H48" />
        </Picto>
      );
  }
}

// ---------- Experience ----------
const LEVEL: Record<Experience, number> = { beginner: 1, returning: 2, intermediate: 3, experienced: 4 };
export function ExperiencePicto({ level, size }: { level: Experience; size?: number }) {
  const n = LEVEL[level];
  return (
    <Picto size={size} bg={LILAC}>
      {[0, 1, 2, 3].map((i) => (
        <rect key={i} x={12 + i * 11} y={44 - i * 8} width="8" height={8 + i * 8} rx="2" fill={i < n ? INK : '#fff'} strokeWidth={2.2} />
      ))}
      {level === 'returning' && <path d="M44 14 a8 8 0 1 1 -8 -2 M36 8 V13 H41" strokeWidth={2.6} />}
    </Picto>
  );
}

// ---------- Starting point ----------
export type StartingPoint = 'muscular' | 'muscle_some_fat' | 'average' | 'fairly_lean' | 'extra_weight' | 'unsure';
export function StartPicto({ kind, size = 48 }: { kind: StartingPoint; size?: number }) {
  const body: Record<StartingPoint, string> = {
    muscular: 'M18 20 H46 L41 40 L39 58 H25 L23 40Z',
    // Broad shoulders with a softer middle: built, carrying some fat too.
    muscle_some_fat: 'M18 20 H46 L43 33 C47 39 46 46 41 50 L39 58 H25 L23 50 C18 46 17 39 21 33Z',
    average: 'M21 20 H43 L42 40 L40 58 H24 L22 40Z',
    fairly_lean: 'M24 20 H40 L39 40 L38 58 H26 L25 40Z',
    extra_weight: 'M22 20 H42 C50 30 50 42 42 50 L40 58 H24 L22 50 C14 42 14 30 22 20Z',
    unsure: 'M22 20 H42 L40 40 L39 58 H25 L24 40Z',
  };
  return (
    <Picto size={size}>
      <circle cx="32" cy="11" r="6" fill={kind === 'unsure' ? '#fff' : INK} stroke={INK} strokeWidth={2.4} />
      <path d={body[kind]} fill={kind === 'unsure' ? '#fff' : LILAC} strokeWidth={2.4} strokeDasharray={kind === 'unsure' ? '3 3' : undefined} />
      {kind === 'unsure' && <text x="32" y="44" textAnchor="middle" fontSize="16" fontWeight="800" fill={INK} stroke="none">?</text>}
    </Picto>
  );
}

// ---------- Places ----------
export const GymPicto = ({ size }: { size?: number }) => (
  <Picto size={size} bg={LILAC}>
    <path d="M18 32 H46" strokeWidth={4} />
    <rect x="11" y="22" width="7" height="20" rx="2" fill={INK} stroke="none" />
    <rect x="46" y="22" width="7" height="20" rx="2" fill={INK} stroke="none" />
    <rect x="6" y="26" width="4" height="12" rx="1.5" fill={INK} stroke="none" />
    <rect x="54" y="26" width="4" height="12" rx="1.5" fill={INK} stroke="none" />
  </Picto>
);
export const HomePicto = ({ size }: { size?: number }) => (
  <Picto size={size} bg={SAGE}>
    <path d="M12 30 L32 13 L52 30 M17 26 V51 H47 V26" fill="#fff" />
    <rect x="28" y="36" width="9" height="15" rx="1.5" fill={LILAC} strokeWidth={2.4} />
  </Picto>
);
export const BothPicto = ({ size }: { size?: number }) => (
  <Picto size={size} bg={PEACH}>
    <path d="M8 32 L22 20 L36 32 M12 29 V48 H32 V29" fill="#fff" strokeWidth={2.6} />
    <path d="M40 40 H56" strokeWidth={3.4} />
    <rect x="37" y="33" width="5" height="14" rx="1.5" fill={INK} stroke="none" />
    <rect x="54" y="33" width="5" height="14" rx="1.5" fill={INK} stroke="none" />
  </Picto>
);

// ---------- Equipment ----------
const BAND = '#C98BB9';
/** Band strength: the loop gets thicker as it gets harder. */
export function BandPicto({ kind, strength, size = 52 }: { kind: 'mini' | 'long'; strength?: 'light' | 'medium' | 'heavy' | 'unsure'; size?: number }) {
  const w = strength === 'light' ? 2.5 : strength === 'heavy' ? 8 : strength === 'unsure' ? 4 : 5;
  const dash = strength === 'unsure' ? '4 4' : undefined;
  return (
    <Picto size={size}>
      {kind === 'mini'
        ? <ellipse cx="32" cy="34" rx="20" ry="11" stroke={BAND} strokeWidth={w} strokeDasharray={dash} />
        : <rect x="23" y="6" width="18" height="52" rx="9" stroke={BAND} strokeWidth={w} strokeDasharray={dash} />}
      {strength === 'unsure' && <text x="32" y="40" textAnchor="middle" fontSize="16" fontWeight="800" fill={INK} stroke="none">?</text>}
    </Picto>
  );
}

const EQUIP_ART: Partial<Record<EquipmentId, ReactNode>> = {
  bodyweight: <Fig head={[32, 12]} d="M32 19 V38 M32 38 L24 56 M32 38 L40 56 M16 24 L32 24 L48 24" />,
  floor_mat: <><rect x="8" y="34" width="40" height="12" rx="3" fill={LILAC} /><circle cx="50" cy="40" r="7" fill={LILAC} /><circle cx="50" cy="40" r="2.5" /></>,
  wall: <><rect x="12" y="10" width="40" height="44" rx="2" fill={PEACH} /><path d="M12 21 H52 M12 32 H52 M12 43 H52 M24 10 V21 M40 21 V32 M28 32 V43 M44 43 V54" strokeWidth={2} /></>,
  chair: <path d="M20 8 V34 H44 V56 M20 34 V56 M20 34 H44 M24 8 H20 M44 34 V26" fill="none" />,
  step_or_box: <><path d="M10 48 H54 V36 H40 V24 H10Z" fill={LILAC} /></>,
  flat_bench: <><rect x="8" y="24" width="48" height="8" rx="4" fill={LILAC} /><path d="M16 32 V48 M48 32 V48 M10 48 H22 M42 48 H54" /></>,
  adjustable_bench: <><path d="M10 34 H34 L50 14" strokeWidth={7} stroke={LILAC} /><path d="M10 34 H34 L50 14 M18 34 V50 M40 34 V50 M12 50 H46" /></>,
  mini_loop_band: <ellipse cx="32" cy="34" rx="20" ry="11" stroke={BAND} strokeWidth={5} />,
  long_loop_band: <rect x="23" y="6" width="18" height="52" rx="9" stroke={BAND} strokeWidth={5} />,
  tube_band_handles: <><path d="M14 18 C20 48 44 48 50 18" stroke={BAND} strokeWidth={4} /><path d="M8 12 H20 M44 12 H56 M10 12 a4 6 0 0 0 8 0 M46 12 a4 6 0 0 0 8 0" /></>,
  door_anchor: <><rect x="14" y="6" width="30" height="52" rx="2" fill={PEACH} /><circle cx="38" cy="34" r="2" fill={INK} /><path d="M44 22 H54" stroke={BAND} strokeWidth={5} /></>,
  ankle_cuff: <><rect x="14" y="23" width="35" height="18" rx="6" /><path d="M24 23 V41 M38 23 V41" /><circle cx="51" cy="32" r="5" /></>,
  rated_anchor_point: <><path d="M10 10 V54" strokeWidth={5} /><circle cx="22" cy="28" r="7" /><path d="M29 28 H54" stroke={BAND} strokeWidth={4} /></>,
  dumbbell: <><path d="M18 32 H46" strokeWidth={4} /><rect x="10" y="22" width="9" height="20" rx="2.5" fill={INK} stroke="none" /><rect x="45" y="22" width="9" height="20" rx="2.5" fill={INK} stroke="none" /></>,
  kettlebell: <><path d="M24 26 V20 a8 8 0 0 1 16 0 V26" strokeWidth={4} /><path d="M18 40 a14 14 0 0 1 28 0 C46 50 40 54 32 54 C24 54 18 50 18 40Z" fill={INK} stroke="none" /></>,
  barbell: <><path d="M4 32 H60" strokeWidth={3} /><rect x="12" y="18" width="6" height="28" rx="2" fill={INK} stroke="none" /><rect x="46" y="18" width="6" height="28" rx="2" fill={INK} stroke="none" /></>,
  pullup_bar: <><path d="M10 14 H54" strokeWidth={4} /><path d="M10 8 V20 M54 8 V20" /><Fig head={[32, 28]} d="M26 14 L28 34 H36 L38 14 M32 34 V48 M32 48 L28 58 M32 48 L36 58" /></>,
  stability_ball: <><circle cx="32" cy="34" r="22" fill={LILAC} /><path d="M12 30 C24 38 40 38 52 30" strokeWidth={2.2} /></>,
  cable_station: <><path d="M14 6 V58 M14 10 H40 L40 30" /><rect x="34" y="30" width="12" height="6" rx="2" fill={INK} stroke="none" /><path d="M8 58 H24" /></>,
  squat_rack: <><path d="M14 8 V58 M50 8 V58 M8 58 H20 M44 58 H56 M14 24 H50" /><path d="M8 24 H56" strokeWidth={2.4} /></>,
  leg_press: <><path d="M10 50 L26 30 M26 30 L54 12" strokeWidth={4} stroke={LILAC} /><path d="M10 50 H40 M18 50 V58 M34 50 V58 M40 22 L50 36" /></>,
  treadmill: <><path d="M8 48 H52 L56 42 M44 48 L40 16 H48" /><circle cx="12" cy="48" r="3" /><circle cx="48" cy="48" r="3" /></>,
  stationary_bike: <><circle cx="18" cy="44" r="10" /><path d="M18 44 L30 26 H40 M30 26 L36 44 H46 M26 20 H34" /></>,
  jump_rope: <><path d="M14 18 C14 54 50 54 50 18" strokeWidth={2.4} /><rect x="11" y="8" width="6" height="12" rx="3" fill={INK} stroke="none" /><rect x="47" y="8" width="6" height="12" rx="3" fill={INK} stroke="none" /></>,
};

export function EquipPicto({ id, size = 48 }: { id: EquipmentId; size?: number }) {
  const art = EQUIP_ART[id];
  return <Picto size={size}>{art ?? <><rect x="14" y="18" width="36" height="28" rx="6" fill={LILAC} /><path d="M22 32 H42" /></>}</Picto>;
}

// ---------- Limits ----------
export function LimitPicto({ code, size }: { code: RestrictionCode | 'none'; size?: number }) {
  switch (code) {
    case 'none':
      return <Picto size={size} bg={SAGE}><path d="M20 33 L29 42 L45 24" strokeWidth={4} /></Picto>;
    case 'avoid_heavy_straining':
      return (
        <Picto size={size} bg={LILAC}>
          <path d="M14 44 a18 18 0 0 1 36 0" strokeWidth={5} stroke="#fff" />
          <path d="M14 44 a18 18 0 0 1 18 -18" strokeWidth={5} stroke={SOFT} />
          <path d="M32 44 L24 32" strokeWidth={3.4} />
          <circle cx="32" cy="44" r="3" fill={INK} stroke="none" />
        </Picto>
      );
    case 'high_blood_pressure':
      return (
        <Picto size={size} bg={PEACH}>
          <path d="M32 50 C18 41 12 33 12 25 a9 9 0 0 1 20 -4 a9 9 0 0 1 20 4 C52 33 46 41 32 50Z" fill="#fff" />
          <path d="M22 33 a10 10 0 0 1 20 0 M32 33 L37 27" strokeWidth={2.6} />
        </Picto>
      );
    case 'no_jumping':
      return (
        <Picto size={size} bg={LILAC}>
          <path d="M16 40 C22 18 42 18 48 40" strokeDasharray="4 5" strokeWidth={2.6} />
          <path d="M12 50 H22 M42 50 H52" strokeWidth={4} />
          <path d="M24 22 L40 38 M40 22 L24 38" strokeWidth={3.6} />
        </Picto>
      );
    case 'no_floor_work':
      return (
        <Picto size={size} bg={SAGE}>
          <rect x="8" y="42" width="48" height="7" rx="3" fill="#fff" strokeWidth={2.4} />
          <circle cx="14" cy="36" r="4" fill={INK} stroke="none" />
          <path d="M19 37 H46" />
          <path d="M24 14 L40 30 M40 14 L24 30" strokeWidth={3.6} />
        </Picto>
      );
    case 'blood_sugar':
      return (
        <Picto size={size} bg={PEACH}>
          <path d="M32 12 C40 24 46 32 46 40 a14 14 0 0 1 -28 0 C18 32 24 24 32 12Z" fill="#fff" />
          <path d="M26 40 H38 M32 34 V46" strokeWidth={2.6} />
        </Picto>
      );
    default:
      return <Picto size={size} bg={LILAC}><circle cx="32" cy="32" r="3" fill={INK} /></Picto>;
  }
}

// ---------- Time ----------
export function ClockPicto({ minutes, size }: { minutes: number; size?: number }) {
  const f = Math.min(1, minutes / 90);
  const a = f * 2 * Math.PI;
  const x = 32 + 20 * Math.sin(a);
  const y = 34 - 20 * Math.cos(a);
  return (
    <Picto size={size}>
      <circle cx="32" cy="34" r="22" fill="#fff" />
      {f >= 1 ? <circle cx="32" cy="34" r="20" fill={LILAC} stroke="none" /> : <path d={`M32 34 L32 14 A20 20 0 ${f > 0.5 ? 1 : 0} 1 ${x.toFixed(1)} ${y.toFixed(1)}Z`} fill={SOFT} stroke="none" />}
      <path d="M32 34 L32 20" strokeWidth={2.6} />
      <path d="M26 6 H38" />
    </Picto>
  );
}

export const CalendarPicto = ({ size }: { size?: number }) => (
  <Picto size={size}>
    <rect x="10" y="14" width="44" height="40" rx="6" fill="#fff" />
    <path d="M10 24 H54 M22 8 V18 M42 8 V18" />
    <circle cx="22" cy="34" r="3" fill={INK} stroke="none" /><circle cx="32" cy="34" r="3" fill={INK} stroke="none" /><circle cx="42" cy="44" r="3" fill={INK} stroke="none" />
  </Picto>
);

export const BalancePicto = ({ size }: { size?: number }) => (
  <Picto size={size} bg={SAGE}>
    <path d="M32 12 V50 M14 20 H50 M22 50 H42" />
    <path d="M14 20 L8 34 H20Z M50 20 L44 34 H56Z" fill="#fff" strokeWidth={2.4} />
  </Picto>
);
export const TargetPicto = ({ size }: { size?: number }) => (
  <Picto size={size} bg={LILAC}>
    <circle cx="32" cy="32" r="20" fill="#fff" /><circle cx="32" cy="32" r="12" /><circle cx="32" cy="32" r="4" fill={INK} stroke="none" />
  </Picto>
);
export const RulerPicto = ({ size }: { size?: number }) => (
  <Picto size={size}>
    <rect x="22" y="6" width="20" height="52" rx="3" fill={PEACH} />
    <path d="M22 16 H30 M22 26 H34 M22 36 H30 M22 46 H34" strokeWidth={2.2} />
  </Picto>
);
