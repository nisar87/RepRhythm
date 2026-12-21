import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it } from 'vitest';
import type { Target } from '@reprhythm/contracts';
import { TrainedMap } from './BodyMap.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const PLUM = '#0A1B33'; // BodyMap's trained colour

/** Plum shapes in the front and back views for the given muscles. */
function lit(targets: Target[]) {
  const host = document.createElement('div');
  const root = createRoot(host);
  act(() => root.render(<TrainedMap targets={targets} />));
  const [front, back] = [...host.querySelectorAll('svg')].map((s) => s.querySelectorAll(`[fill="${PLUM}"]`).length);
  act(() => root.unmount());
  return { front, back };
}

it('lights a muscle only on the side it sits on', () => {
  expect(lit(['front_delts'])).toEqual({ front: 2, back: 0 });
  expect(lit(['rear_delts'])).toEqual({ front: 0, back: 2 });
  expect(lit(['side_delts'])).toEqual({ front: 2, back: 2 });
  expect(lit(['chest'])).toEqual({ front: 1, back: 0 });
  expect(lit(['lats', 'upper_back'])).toEqual({ front: 0, back: 1 });
  expect(lit(['hip_flexors'])).toEqual({ front: 0, back: 0 });
});
