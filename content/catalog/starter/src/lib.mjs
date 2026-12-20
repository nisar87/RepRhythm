// Helper for authoring starter records compactly. Output is plain Exercise input.
export const PROVENANCE = {
  source: 'manual',
  license: 'Original (RepRhythm)',
  draftedBy: 'claude-agent',
  promptVersion: 'starter-v1',
};

/** s(to, why, { set, roles }) → SubstitutionEdge */
export function s(to, why, opts = {}) {
  const e = { to };
  if (opts.set) e.settings = opts.set;
  if (opts.roles) e.roles = opts.roles;
  e.why = why;
  return e;
}

const LOADS = {
  barbell: ['external_kg', 2.5],
  dumbbell: ['external_kg', 2],
  kettlebell: ['external_kg', 2],
  machine: ['machine_kg', 5],
  cable: ['machine_kg', 2.5],
  assisted: ['assisted_kg', 5],
  band: ['band_level', 1],
  bodyweight: ['bodyweight', 0],
  none: ['none', 0],
};

export function E(o) {
  const [type, increment] = LOADS[o.load];
  if (!type) throw new Error(`bad load ${o.load} on ${o.id}`);
  return {
    id: o.id,
    version: 1,
    familyId: o.fam,
    name: o.name,
    aliases: o.al ?? [],
    description: o.d,
    patterns: o.pat,
    primaryTargets: o.pt,
    secondaryTargets: o.st ?? [],
    equipment: o.eq,
    settings: o.set ?? ['gym'],
    roles: o.roles,
    level: o.lvl,
    execution: {
      laterality: o.lat ?? 'bilateral',
      mode: o.mode ?? 'reps',
      secondsPerRep: o.spr ?? 3,
      perSide: o.ps ?? false,
      setupSeconds: o.su ?? 30,
    },
    load: { type, increment: o.inc ?? increment },
    demandTags: o.tags ?? [],
    demandTagsReviewed: false,
    similarityGroup: o.sim,
    substitutions: o.subs ?? [],
    instructions: { setup: o.setup, cues: o.cues, mistakes: o.mis ?? [] },
    media: { alt: { start: o.a0, finish: o.a1 } },
    provenance: { ...PROVENANCE, ...(o.draftedBy ? { draftedBy: o.draftedBy } : {}) },
    review: { status: 'draft' },
  };
}
