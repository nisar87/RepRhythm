/// <reference types="node" />
/**
 * In-memory D1 stand-in on Node's built-in SQLite (no native dependency).
 * Covers what the Worker uses: prepare/bind/first/all/run/raw, batch (one
 * transaction, rolled back on error) and exec. SQL runs on real SQLite, so
 * unique indexes, upserts, RETURNING and conditional writes behave as in D1.
 */
import { DatabaseSync } from 'node:sqlite';
import { readdirSync, readFileSync } from 'node:fs';

type Param = string | number | bigint | null | Uint8Array;
const toParam = (v: unknown): Param => {
  if (v === undefined) throw new Error('D1_TYPE_ERROR: undefined is not a supported bind value');
  if (typeof v === 'boolean') return v ? 1 : 0;
  return v as Param;
};

class Statement {
  constructor(private readonly db: DatabaseSync, private readonly sql: string, private readonly params: Param[] = []) {}
  bind(...values: unknown[]): Statement {
    return new Statement(this.db, this.sql, values.map(toParam));
  }
  /** Runs the statement; returns rows and the number of rows it changed. */
  exec(): { rows: Record<string, unknown>[]; changes: number } {
    const stmt = this.db.prepare(this.sql);
    const rows = stmt.all(...this.params) as Record<string, unknown>[];
    const isWrite = /^\s*(INSERT|UPDATE|DELETE|REPLACE|WITH)/i.test(this.sql);
    const changes = isWrite ? Number((this.db.prepare('SELECT changes() AS c').get() as { c: number }).c) : 0;
    return { rows: rows.map((r) => ({ ...r })), changes };
  }
  async first<T = Record<string, unknown>>(col?: string): Promise<T | null> {
    const { rows } = this.exec();
    const row = rows[0];
    if (!row) return null;
    return (col ? row[col] : row) as T;
  }
  async all<T = Record<string, unknown>>(): Promise<{ results: T[]; success: true; meta: { changes: number } }> {
    const { rows, changes } = this.exec();
    return { results: rows as T[], success: true, meta: { changes } };
  }
  async run(): Promise<{ results: unknown[]; success: true; meta: { changes: number } }> {
    return this.all();
  }
  async raw<T = unknown[]>(): Promise<T[]> {
    const { rows } = this.exec();
    return rows.map((r) => Object.values(r)) as T[];
  }
}

export class TestD1 {
  readonly sqlite = new DatabaseSync(':memory:');
  /** Statements executed, for assertions (SQL text only). */
  readonly log: string[] = [];
  prepare(sql: string): Statement {
    this.log.push(sql);
    return new Statement(this.sqlite, sql);
  }
  async batch(stmts: Statement[]): Promise<{ results: unknown[]; success: true; meta: { changes: number } }[]> {
    this.sqlite.exec('BEGIN');
    try {
      const out = stmts.map((s) => {
        const { rows, changes } = s.exec();
        return { results: rows, success: true as const, meta: { changes } };
      });
      this.sqlite.exec('COMMIT');
      return out;
    } catch (e) {
      this.sqlite.exec('ROLLBACK');
      throw e;
    }
  }
  async exec(sql: string): Promise<{ count: number }> {
    this.sqlite.exec(sql);
    return { count: 1 };
  }
}

const MIGRATIONS = new URL('../../../../db/migrations/', import.meta.url);

/** A fresh database with every migration in db/migrations applied in order. */
export function migratedD1(): TestD1 {
  const db = new TestD1();
  for (const f of readdirSync(MIGRATIONS).filter((x) => x.endsWith('.sql')).sort()) db.sqlite.exec(readFileSync(new URL(f, MIGRATIONS), 'utf8'));
  return db;
}

export const asD1 = (db: TestD1) => db as unknown as D1Database;
