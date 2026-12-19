import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** tools/catalog */
export const TOOL_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const REPO_ROOT = resolve(TOOL_DIR, '../..');
export const CACHE_DIR = join(TOOL_DIR, '.cache');
export const CATALOG_DIR = join(REPO_ROOT, 'content/catalog');
export const IMPORTED_DIR = join(CATALOG_DIR, 'imported');
export const DRAFTS_DIR = join(CATALOG_DIR, 'drafts');

export function readJson<T = unknown>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

/** Stable, diff-friendly JSON output (2-space indent, trailing newline). */
export function writeJson(path: string, data: unknown): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(data, null, 2) + '\n');
}

export function rel(path: string): string {
  return relative(REPO_ROOT, path);
}

export function listJsonFiles(dir: string): string[] {
  const out: string[] = [];
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }
  for (const name of entries.sort()) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...listJsonFiles(p));
    else if (name.endsWith('.json')) out.push(p);
  }
  return out;
}

/**
 * Files under content/catalog that are NOT arrays of Exercise records
 * (reports, fixtures). Everything else is treated as catalog content.
 */
export function isExerciseFile(path: string): boolean {
  const base = path.split('/').pop() ?? '';
  return !/(\.report\.json|^duplicates\.json|^coverage-scenarios\.json|^coverage-report\.json|\.autocheck\.json)$/.test(base);
}

export function argValue(args: string[], flag: string): string | undefined {
  const i = args.indexOf(flag);
  if (i >= 0) return args[i + 1];
  const pref = args.find((a) => a.startsWith(flag + '='));
  return pref ? pref.slice(flag.length + 1) : undefined;
}
