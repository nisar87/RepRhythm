import { describe, expect, it } from 'vitest';
import { MAX_JOB_TRIES, queueJob, runStoredJob, type Job, type JobStorage } from '../src/runner.js';

function memoryStorage() {
  const map = new Map<string, unknown>();
  const alarms: number[] = [];
  const storage: JobStorage = {
    get: async <T,>(k: string) => structuredClone(map.get(k)) as T | undefined,
    put: async <T,>(k: string, v: T) => void map.set(k, structuredClone(v)),
    delete: async (k: string) => map.delete(k),
    setAlarm: async (when: number) => void alarms.push(when),
  };
  return { map, alarms, storage };
}

describe('ProgramRunner job handling', () => {
  it('keeps the job in storage while it runs and clears it only after it finished', async () => {
    const m = memoryStorage();
    await queueJob(m.storage, { accountId: 'acc_1', force: false }, 1000);
    expect(m.alarms).toEqual([1000]);
    let seenDuringRun: Job | undefined;
    const out = await runStoredJob(m.storage, async () => {
      seenDuringRun = m.map.get('job') as Job;
    });
    expect(seenDuringRun?.accountId).toBe('acc_1');
    expect(out).toBe('done');
    expect(m.map.has('job')).toBe(false);
  });

  it('a crash mid-run leaves the job for the alarm retry, then drops it after the limit', async () => {
    const m = memoryStorage();
    await queueJob(m.storage, { accountId: 'acc_1', force: true }, 0);
    const boom = async () => {
      throw new Error('D1 unavailable');
    };
    for (let i = 1; i < MAX_JOB_TRIES; i++) {
      expect(await runStoredJob(m.storage, boom, 0)).toBe('retry');
      expect((m.map.get('job') as Job).tries).toBe(i);
    }
    expect(m.alarms.length).toBe(MAX_JOB_TRIES); // the queue alarm plus one per retry
    expect(await runStoredJob(m.storage, boom, 0)).toBe('dropped');
    expect(m.map.has('job')).toBe(false);
  });

  it('a job queued while another runs is kept for the next alarm', async () => {
    const m = memoryStorage();
    await queueJob(m.storage, { accountId: 'acc_1', force: false }, 0);
    await runStoredJob(m.storage, async () => {
      await queueJob(m.storage, { accountId: 'acc_1', force: true }, 5);
    });
    expect((m.map.get('job') as Job).force).toBe(true);
    expect(m.alarms).toEqual([0, 5]);
  });

  it('does nothing without a job', async () => {
    const m = memoryStorage();
    let ran = false;
    expect(await runStoredJob(m.storage, async () => void (ran = true))).toBe('idle');
    expect(ran).toBe(false);
  });
});
