import { DurableObject } from 'cloudflare:workers';
import type { Env } from './env.js';
import { personaliseProgram } from './service.js';
import { loadUserState } from './state.js';

interface Job {
  accountId: string;
  force: boolean;
}

/**
 * Runs Claude program generation in the background (one object per account).
 * The phone gets an answer at once and keeps its starter plan; the alarm keeps
 * working even if the phone disconnects, and the new plan shows on next load.
 */
export class ProgramRunner extends DurableObject<Env> {
  async fetch(req: Request): Promise<Response> {
    const job = (await req.json()) as Job;
    await this.ctx.storage.put('job', job);
    await this.ctx.storage.setAlarm(Date.now());
    return Response.json({ status: 'started' });
  }

  async alarm(): Promise<void> {
    const job = await this.ctx.storage.get<Job>('job');
    await this.ctx.storage.delete('job');
    if (!job) return;
    const state = await loadUserState(this.env, job.accountId);
    if (!state.profile) return;
    await personaliseProgram(this.env, state, { force: job.force });
  }
}
