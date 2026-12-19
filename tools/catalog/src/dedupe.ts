/**
 * Candidate duplicate / alias clusters across the catalog.
 *
 * Two records are linked when they share an equipment signature and primary
 * movement pattern AND their normalized name tokens are near-identical, or when
 * they share a similarity group, laterality and most name tokens. Nothing is
 * merged automatically: a reviewer decides which record survives and which
 * names become aliases (aliases are not distinct variants).
 */
import { join } from 'node:path';
import type { Exercise } from '@reprhythm/contracts';
import { allRecords, loadCatalog } from './catalog-io.js';
import { equipmentFamily } from './families.js';
import { IMPORTED_DIR, rel, writeJson } from './paths.js';
import { jaccard, nameTokens } from './text.js';

export function equipmentSignature(e: Exercise): string {
  return e.equipment
    .map((g) => [...g].sort().join('|'))
    .sort()
    .join('+') || 'bodyweight';
}

export interface DuplicateLink {
  a: string;
  b: string;
  score: number;
  reason: 'same_tokens' | 'same_equipment_pattern_similar_name' | 'same_similarity_group_similar_name';
}

export interface DuplicateCluster {
  clusterId: string;
  ids: string[];
  names: string[];
  equipment: string[];
  patterns: string[];
  links: DuplicateLink[];
  suggestion: string;
}

/** Tokens that make two names distinct variants even when everything else matches. */
const DISTINGUISHING = new Set([
  'incline', 'decline', 'close', 'wide', 'reverse', 'front', 'back', 'single', 'alternating', 'sumo', 'stiff', 'romanian',
  'seated', 'standing', 'lying', 'kneeling', 'hammer', 'preacher', 'overhead', 'jump', 'pause', 'deficit', 'box', 'split',
  'side', 'lateral', 'rear', 'internal', 'external', 'high', 'low', 'narrow', 'neutral', 'underhand', 'pronated', 'supinated',
  'chain', 'band', 'floor', 'hang', 'power', 'block', 'pull', 'balance', 'muscle', 'heaving', 'speed', 'plyo', 'handstand',
  'clock', 'jackknife', 'janda', 'plie', 'natural', 'pin', 'guillotine', 'bent', 'straight', 'double', 'advanced', 'extended',
  'jerk', 'press', 'snatch', 'clean', 'swing', 'para', 'prone', 'hack', 'full', 'knee', 'tuck', 'renegade', 'leg', 'arm', 'down', 'up', 'face', 'twist',
]);

export function linkScore(a: Exercise, b: Exercise): DuplicateLink | null {
  const ta = nameTokens(a.name);
  const tb = nameTokens(b.name);
  const diff = [...ta.filter((t) => !tb.includes(t)), ...tb.filter((t) => !ta.includes(t))];
  if (diff.some((t) => DISTINGUISHING.has(t))) return null;
  if (a.execution.laterality !== b.execution.laterality) return null;
  const score = jaccard(ta, tb);
  if (score === 1) return { a: a.id, b: b.id, score, reason: 'same_tokens' };
  // Different equipment families are distinct variants unless the names are identical.
  if (equipmentFamily(a.equipment) !== equipmentFamily(b.equipment)) return null;
  const samePattern = a.patterns[0] === b.patterns[0];
  if (samePattern && equipmentSignature(a) === equipmentSignature(b) && score >= 0.67) {
    return { a: a.id, b: b.id, score, reason: 'same_equipment_pattern_similar_name' };
  }
  if (a.similarityGroup === b.similarityGroup && samePattern && score >= 0.67) {
    return { a: a.id, b: b.id, score, reason: 'same_similarity_group_similar_name' };
  }
  return null;
}

export function findClusters(records: Exercise[]): DuplicateCluster[] {
  const sorted = [...records].sort((x, y) => x.id.localeCompare(y.id));
  const parent = new Map<string, string>(sorted.map((r) => [r.id, r.id]));
  const find = (x: string): string => {
    let p = parent.get(x)!;
    while (p !== parent.get(p)) p = parent.get(p)!;
    parent.set(x, p);
    return p;
  };
  const links: DuplicateLink[] = [];
  // Bucket by primary pattern to keep this O(n²) per bucket only.
  const buckets = new Map<string, Exercise[]>();
  for (const r of sorted) {
    const k = r.patterns[0]!;
    buckets.set(k, [...(buckets.get(k) ?? []), r]);
  }
  for (const bucket of buckets.values()) {
    for (let i = 0; i < bucket.length; i++) {
      for (let j = i + 1; j < bucket.length; j++) {
        const l = linkScore(bucket[i]!, bucket[j]!);
        if (!l) continue;
        links.push(l);
        const ra = find(l.a);
        const rb = find(l.b);
        if (ra !== rb) parent.set(ra < rb ? rb : ra, ra < rb ? ra : rb);
      }
    }
  }
  const byRoot = new Map<string, Exercise[]>();
  for (const r of sorted) {
    const root = find(r.id);
    byRoot.set(root, [...(byRoot.get(root) ?? []), r]);
  }
  const clusters: DuplicateCluster[] = [];
  for (const [root, members] of byRoot) {
    if (members.length < 2) continue;
    const ids = members.map((m) => m.id);
    clusters.push({
      clusterId: root,
      ids,
      names: members.map((m) => m.name),
      equipment: [...new Set(members.map(equipmentSignature))],
      patterns: [...new Set(members.map((m) => m.patterns[0]!))],
      links: links.filter((l) => ids.includes(l.a)).map((l) => ({ ...l, score: Math.round(l.score * 100) / 100 })),
      suggestion:
        members.length === 2 && links.some((l) => ids.includes(l.a) && l.reason === 'same_tokens')
          ? 'likely alias: keep one record, move the other name to aliases'
          : 'review: same movement under different names, or distinct variants?',
    });
  }
  return clusters.sort((x, y) => y.ids.length - x.ids.length || x.clusterId.localeCompare(y.clusterId));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const records = allRecords(loadCatalog());
  const clusters = findClusters(records);
  const out = join(IMPORTED_DIR, 'duplicates.json');
  writeJson(out, {
    note: 'Candidate clusters only. Nothing is merged automatically; aliases are not distinct variants.',
    recordsScanned: records.length,
    clusterCount: clusters.length,
    recordsInClusters: clusters.reduce((n, c) => n + c.ids.length, 0),
    clusters,
  });
  console.log(`${clusters.length} candidate duplicate clusters (${records.length} records scanned) → ${rel(out)}`);
}
