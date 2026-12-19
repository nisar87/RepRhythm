import { Exercise } from '@reprhythm/contracts';
import { CATALOG_DIR, isExerciseFile, listJsonFiles, readJson } from './paths.js';

export interface LoadedFile {
  path: string;
  records: Exercise[];
  errors: string[];
}

/** Load every exercise file under content/catalog (schema-parsed; invalid records reported, not returned). */
export function loadCatalog(dir = CATALOG_DIR): LoadedFile[] {
  const files: LoadedFile[] = [];
  for (const path of listJsonFiles(dir).filter(isExerciseFile)) {
    const errors: string[] = [];
    const records: Exercise[] = [];
    let raw: unknown;
    try {
      raw = readJson(path);
    } catch (e) {
      files.push({ path, records, errors: [`invalid JSON: ${(e as Error).message}`] });
      continue;
    }
    if (!Array.isArray(raw)) {
      files.push({ path, records, errors: ['expected a JSON array of Exercise records'] });
      continue;
    }
    raw.forEach((item, i) => {
      const r = Exercise.safeParse(item);
      if (r.success) records.push(r.data);
      else {
        const id = (item as { id?: unknown })?.id;
        for (const issue of r.error.issues.slice(0, 8)) {
          errors.push(`[${i}${typeof id === 'string' ? ` ${id}` : ''}] ${issue.path.join('.') || '(root)'}: ${issue.message}`);
        }
      }
    });
    files.push({ path, records, errors });
  }
  return files;
}

export function allRecords(files: LoadedFile[]): Exercise[] {
  return files.flatMap((f) => f.records);
}
