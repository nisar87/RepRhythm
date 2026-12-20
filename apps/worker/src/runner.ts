import { DurableObject } from 'cloudflare:workers';
import type { Env } from './env.js';
import { personaliseProgram } from './service.js';
import { loadUserState } from './state.js';

export interface Job {
  accountId: string;
  force: boolean;
  /** Set when queued; lets completion clear only the job that actually ran. */
  jobId?: string;
  /** Runs that ended in an unexpected error (the alarm is retried). */
  tries?: number;
}

/** Storage calls the runner needs (a Durable Object's storage, or a stand-in in tests). */
export interface JobStorage {
  get<T>(key: string): Promise<T | undefined>;
  put<T>(key: string, value: T): Promise<void>;
  delete(key: string): Promise<boolean>;
  setAlarm(when: number): Promise<void>;
}

/** After this many unexpected errors the job is dropped (the person can ask again). */
export const MAX_JOB_TRIES = 3;

export async function queueJob(storage: JobStorage, job: Job, now = Date.now()): Promise<void> {
  await storage.put('job', { accountId: job.accountId, force: job.force, jobId: crypto.randomUUID(), tries: 0 } satisfies Job);
  await storage.setAlarm(now);
}

/**
 * Runs the stored job and clears it only once it has finished, so a crash or
 * eviction mid-run leaves it in storage for the alarm retry. Duplicate paid
 * calls are still prevented by the generation ledger (one running row per
 * account; a stale one becomes `uncertain` and stays counted). A newer job
 * queued during the run is kept.
 */
export async function runStoredJob(storage: JobStorage, run: (job: Job) => Promise<void>, now = Date.now()): Promise<'idle' | 'done' | 'retry' | 'dropped'> {
  const job = await storage.get<Job>('job');
  if (!job) return 'idle';
  const clearIfSame = async () => {
    const current = await storage.get<Job>('job');
    if (current?.jobId === job.jobId) await storage.delete('job');
  };
  try {
    await run(job);
  } catch (e) {
    const tries = (job.tries ?? 0) + 1;
    const current = await storage.get<Job>('job');
    if (current?.jobId !== job.jobId) return 'retry'; // a newer job replaced it; its alarm is set
    if (tries >= MAX_JOB_TRIES) {
      await storage.delete('job');
      console.error(JSON.stringify({ job: 'program_runner', outcome: 'dropped', error: (e as Error)?.name ?? 'Error' }));
      return 'dropped';
    }
    await storage.put('job', { ...job, tries } satisfies Job);
    await storage.setAlarm(now + 30_000 * tries);
    return 'retry';
  }
  await clearIfSame();
  return 'done';
}

/**
 * Runs Claude program generation in the background (one object per account).
 * The phone gets an answer at once and keeps its starter plan; the alarm keeps
 * working even if the phone disconnects, and the new plan shows on next load.
 */
export class ProgramRunner extends DurableObject<Env> {
  async fetch(req: Request): Promise<Response> {
    const job = (await req.json()) as Job;
    await queueJob(this.ctx.storage, job);
    return Response.json({ status: 'started' });
  }

  async alarm(): Promise<void> {
    await runStoredJob(this.ctx.storage, async (job) => {
      const state = await loadUserState(this.env, job.accountId);
      if (!state.profile) return;
      await personaliseProgram(this.env, state, { force: job.force });
    });
  }
}
