import fs from 'node:fs';
import { Exercise } from '/home/user/RepRhythm/packages/contracts/src/index.ts';
const dir = '/home/user/RepRhythm/content/catalog/starter';
const files = ['gym.json', 'home-bands.json'];
const all: any[] = [];
let errors = 0;
const err = (m: string) => { errors++; console.log('ERROR', m); };
const warn = (m: string) => console.log('WARN', m);
for (const f of files) {
  const raw = JSON.parse(fs.readFileSync(`${dir}/${f}`, 'utf8'));
  for (const r of raw) {
    const p = Exercise.safeParse(r);
    if (!p.success) err(`${f} ${r.id}: ${JSON.stringify(p.error.issues)}`);
    else {
      // ensure the file content is already in parsed (fully explicit) form
      if (JSON.stringify(p.data) !== JSON.stringify(r)) warn(`${r.id}: parse output differs from file (defaults/key order)`);
      all.push({ ...p.data, _file: f });
    }
  }
}
const byId = new Map<string, any>();
for (const e of all) { if (byId.has(e.id)) err(`duplicate id ${e.id}`); byId.set(e.id, e); }
const STRAIN = ['heavy_bracing', 'breath_hold_risk'];
const strains = (e: any) => e.demandTags.some((t: string) => STRAIN.includes(t));
for (const e of all) {
  const seen = new Set<string>();
  if (e.review.status !== 'draft' || e.version !== 1 || e.demandTagsReviewed !== false || e.media.pose || e.media.youtube) err(`${e.id}: lifecycle fields`);
  if (e.provenance.source !== 'manual' || e.provenance.promptVersion !== 'starter-v1') err(`${e.id}: provenance`);
  if (!e.media.alt?.start || !e.media.alt?.finish) err(`${e.id}: alt`);
  if (e.load.type === 'band_level' && !e.equipment.flat().some((x: string) => x.includes('band'))) err(`${e.id}: band load without band`);
  if (e.equipment.flat().includes('mini_loop_band') && e.load.type !== 'band_level') warn(`${e.id}: mini band but load ${e.load.type}`);
  if (e.execution.perSide && e.execution.laterality !== 'unilateral') err(`${e.id}: perSide not unilateral`);
  if (e.execution.laterality === 'unilateral' && !e.execution.perSide) warn(`${e.id}: unilateral without perSide`);
  for (const s of e.substitutions) {
    const t = byId.get(s.to);
    if (!t) { err(`${e.id} -> missing ${s.to}`); continue; }
    if (s.to === e.id) err(`${e.id}: self edge`);
    if (seen.has(s.to)) err(`${e.id}: dup edge ${s.to}`); seen.add(s.to);
    const applies = (s.settings ?? e.settings).filter((x: string) => e.settings.includes(x) || s.settings);
    const usable = applies.filter((x: string) => t.settings.includes(x));
    if (usable.length === 0) err(`${e.id} -> ${s.to}: target not available in edge settings ${applies}`);
    if (s.settings) for (const x of s.settings) if (!t.settings.includes(x)) err(`${e.id} -> ${s.to}: target lacks setting ${x}`);
    if (!s.settings && t.settings.length && !e.settings.some((x: string) => t.settings.includes(x))) err(`${e.id} -> ${s.to}: no shared setting`);
    if (s.roles) for (const r of s.roles) if (!e.roles.includes(r)) warn(`${e.id} -> ${s.to}: edge role ${r} not a role of source`);
    if (s.roles && !s.roles.some((r: string) => t.roles.includes(r))) warn(`${e.id} -> ${s.to}: edge roles ${s.roles} disjoint from target roles ${t.roles}`);
  }
  // Straining anchors/primaries need ≥2 non-straining subs (gym)
  if (strains(e) && e.roles.some((r: string) => r === 'anchor' || r === 'primary')) {
    const ok = e.substitutions.filter((s: any) => { const t = byId.get(s.to); return t && !strains(t) && (!s.settings || s.settings.includes('gym')); });
    if (ok.length < 2) err(`${e.id}: only ${ok.length} non-straining gym subs`);
  }
  const glute = e.primaryTargets.some((t: string) => t === 'glutes' || t === 'glute_med');
  if (glute && e.settings.length === 1) {
    const other = e.settings[0] === 'gym' ? 'home' : 'gym';
    if (!e.substitutions.some((s: any) => byId.get(s.to)?.settings.includes(other) && (s.settings?.includes(other) ?? true))) warn(`${e.id}: glute exercise without ${other} substitute`);
  }
}
// reverse coverage: every exercise reachable? anyone without subs?
for (const e of all) if (e.substitutions.length === 0) warn(`${e.id}: no substitutions`);
const count = (f: (e: any) => string[]) => { const m: Record<string, number> = {}; for (const e of all) for (const k of f(e)) m[k] = (m[k] ?? 0) + 1; return m; };
console.log('files', count((e) => [e._file]));
console.log('primary pattern', count((e) => [e.patterns[0]]));
console.log('roles', count((e) => e.roles));
console.log('similarityGroups', Object.keys(count((e) => [e.similarityGroup])).length);
console.log(errors ? `${errors} errors` : 'CLEAN');
