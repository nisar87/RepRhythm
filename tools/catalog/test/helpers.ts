import type { FedbRecord } from '../src/mapping.js';

export function rec(partial: Partial<FedbRecord> & { name: string }): FedbRecord {
  return {
    id: partial.name.replace(/\W+/g, '_'),
    force: 'push',
    level: 'beginner',
    mechanic: 'compound',
    equipment: 'body only',
    primaryMuscles: ['quadriceps'],
    secondaryMuscles: [],
    instructions: ['Stand tall with your feet shoulder width apart. This will be your starting position.', 'Lower yourself by bending the knees, keeping your chest up.', 'Drive through your heels to return to the start.'],
    category: 'strength',
    ...partial,
  };
}
