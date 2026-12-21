import { useMemo } from 'react';
import type { PoseSet, Target } from '@reprhythm/contracts';
import { renderPair, renderPose, tileTheme, type MuscleRegion } from '@reprhythm/mannequin';

export const TILE = { lilac: '#E8EDF5', sage: '#E6EEFB', peach: '#FFF4D1', white: '#FFFFFF' } as const;

const REGION: Partial<Record<Target, MuscleRegion>> = {
  chest: 'chest', front_delts: 'shoulders', side_delts: 'shoulders', rear_delts: 'shoulders', triceps: 'triceps', biceps: 'biceps',
  lats: 'lats', upper_back: 'upper_back', traps: 'upper_back', glutes: 'glutes', glute_med: 'glutes', quads: 'quads',
  hamstrings: 'hamstrings', calves: 'calves', abs: 'abs', obliques: 'abs',
};
/** Overlay colour: red is reserved for the muscle overlay. */
export const MUSCLE_RED = '#D7372F';

const NAME: Partial<Record<Target, string>> = {
  chest: 'Chest', front_delts: 'Front delts', side_delts: 'Side delts', rear_delts: 'Rear delts', triceps: 'Triceps', biceps: 'Biceps',
  lats: 'Lats', upper_back: 'Upper back', traps: 'Traps', glutes: 'Glutes', glute_med: 'Side glutes', quads: 'Front thighs',
  hamstrings: 'Back of thighs', calves: 'Calves', abs: 'Abs', obliques: 'Obliques',
  adductors: 'Inner thighs', lower_back: 'Lower back', forearms: 'Forearms', hip_flexors: 'Hip flexors',
};
export const muscleName = (t: Target) => NAME[t] ?? t.replace(/_/g, ' ');

/** Main muscles for the overlay; older saved workouts only have the full primary list. */
export const overlayTargets = (i: { targets: readonly Target[]; mainTargets?: readonly Target[] }) => (i.mainTargets?.length ? i.mainTargets : i.targets);

/** "Targets: Chest, Triceps" — the text twin of the red overlay, so it never relies on colour alone. */
export function TargetsLabel({ targets, lead }: { targets: readonly Target[]; lead?: string }) {
  const names = [...new Set(targets.filter((t) => REGION[t]).map((t) => NAME[t] ?? t))];
  if (!names.length) return null;
  return (
    <p className="targets-label">
      <span className="targets-dot" aria-hidden="true" />
      {lead ? `${lead} · ` : ''}Targets: {names.join(', ')}
    </p>
  );
}

export const regionsFor = (targets: readonly Target[] = []) => [...new Set(targets.map((t) => REGION[t]).filter((r): r is MuscleRegion => !!r))];

/** Start → finish illustration on a tinted tile. */
export function ExerciseArt({ pose, targets, bg = TILE.lilac, frame, labels = true, title, layout = 'auto' }: { pose: PoseSet | null; targets?: readonly Target[]; bg?: string; frame?: 'start' | 'finish'; labels?: boolean; title: string; layout?: 'row' | 'column' | 'auto' }) {
  const svg = useMemo(() => {
    if (!pose) return null;
    try {
      const highlight = regionsFor(targets);
      const opts = { theme: { ...tileTheme(bg), highlight: MUSCLE_RED }, title, padding: 6, highlight };
      return frame ? renderPose(pose, frame, opts) : renderPair(pose, { ...opts, layout, labels });
    } catch {
      return null;
    }
  }, [pose, targets, bg, frame, labels, title, layout]);
  if (!svg) return <Placeholder title={title} />;
  return <div className="art" dangerouslySetInnerHTML={{ __html: svg }} />;
}

/** Shown until an exercise has reviewed artwork. */
function Placeholder({ title }: { title: string }) {
  return (
    <div className="art" role="img" aria-label={`${title} (illustration coming soon)`} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 72 }}>
      <svg viewBox="0 0 120 60" aria-hidden="true" style={{ width: 96, maxWidth: '40%', height: 'auto' }}>
        <rect x="8" y="26" width="104" height="8" rx="4" fill="#0A1B33" />
        <rect x="14" y="14" width="12" height="32" rx="4" fill="#0A1B33" />
        <rect x="94" y="14" width="12" height="32" rx="4" fill="#0A1B33" />
      </svg>
    </div>
  );
}
