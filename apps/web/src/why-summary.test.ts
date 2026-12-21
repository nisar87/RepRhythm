import { expect, it } from 'vitest';
import { whySummary } from './screens/WhySheet.js';

it('pulls priorities, limits, kit gaps and schedule to the top', () => {
  const rows = whySummary([
    { kind: 'schedule', title: '7 days a week → upper, lower, push, pull and two leg days', detail: '' },
    { kind: 'priority', title: 'Priority: Glutes', detail: '37 sets a week instead of 36 (+3%).' },
    { kind: 'priority', title: 'Priority: Shoulders', detail: 'Your kit has no extra shoulders exercises here, so the dose stays at 12 sets a week.' },
    { kind: 'restriction', title: 'Avoid heavy straining', detail: '' },
    { kind: 'restriction', title: 'No jumping', detail: '' },
    { kind: 'equipment', title: 'Home: dumbbells', detail: 'Every exercise matches what you have. This kit can’t load lats or upper back, so they get no direct work here.' },
    { kind: 'time', title: 'Fits 45 min', detail: '' },
  ]);
  expect(rows).toEqual([
    { key: 'focus', label: 'Priorities', value: 'Glutes · Shoulders', note: 'No extra sets for Shoulders' },
    { key: 'limits', label: 'Limits', value: 'Avoid heavy straining · No jumping' },
    { key: 'kit', label: 'Kit', value: 'Home · dumbbells', note: 'No direct work for lats or upper back' },
    { key: 'schedule', label: 'Schedule', value: '7 days a week · 45\u00a0min' },
  ]);
});

it('says Balanced and None when there are no priorities or limits', () => {
  const rows = whySummary([{ kind: 'equipment', title: 'Gym: Standard gym', detail: 'Every exercise matches what you said you have there.' }]);
  expect(rows.map((r) => [r.value, r.note])).toEqual([['Balanced', undefined], ['None', undefined], ['Gym · Standard gym', undefined]]);
});
