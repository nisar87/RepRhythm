/**
 * Apply a reviewed batch.
 *   [BATCH_FILE=starter-batch-2.mjs] node apply-review.mjs repo
 *                                              edits the starter JSON (new version, back to draft, second check cleared);
 *                                              REVISED records (content already changed in the repo) get only the new version
 *   BASE=… REVIEWER=<number> node apply-review.mjs staging
 *                                              the same edits through the Review API, then approves each record with its notes
 * The reviewer number is read from the environment and never printed.
 */
import fs from 'node:fs';
const { BATCH, EDITS, noteFor, REVISED = [] } = await import(`./${process.env.BATCH_FILE ?? 'starter-batch-1.mjs'}`);

const mode = process.argv[2];
const FILES = ['gym', 'home-bands'].map((f) => new URL(`../starter/${f}.json`, import.meta.url));

if (mode === 'repo') {
  for (const file of FILES) {
    const list = JSON.parse(fs.readFileSync(file, 'utf8'));
    let n = 0;
    const out = list.map((e) => {
      const edit = EDITS[e.id] ?? (REVISED.includes(e.id) ? (x) => x : undefined);
      if (!edit) return e;
      n++;
      const next = edit(structuredClone(e));
      const { autoCheck, ...review } = next.review;
      return { ...next, version: e.version + 1, review: { ...review, status: 'draft' } };
    });
    fs.writeFileSync(file, JSON.stringify(out, null, 2) + '\n');
    console.log(`${file.pathname.split('/').pop()}: ${n} edited`);
  }
} else if (mode === 'staging') {
  const B = process.env.BASE + '/v1';
  const call = async (m, p, body, t) => {
    const r = await fetch(B + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: body && JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`${m} ${p}: ${r.status} ${JSON.stringify(j).slice(0, 300)}`);
    return j;
  };
  const t = (await call('POST', '/auth/enter', { number: process.env.REVIEWER })).token;
  const repo = new Map(FILES.flatMap((f) => JSON.parse(fs.readFileSync(f, 'utf8'))).map((e) => [e.id, e]));
  const report = [];
  for (const id of BATCH) {
    let cur = await call('GET', `/review/exercises/${id}`, undefined, t);
    const want = repo.get(id);
    if (cur.status === 'approved' && cur.exercise.version === want.version) { report.push({ id, version: cur.exercise.version, status: 'approved', note: 'already approved' }); continue; }
    if (REVISED.includes(id) && cur.exercise.version === want.version - 1) {
      // Approved content was changed in the repo: send the repo content as the next version.
      const { review, ...content } = structuredClone(want);
      await call('PUT', `/review/exercises/${id}`, { exercise: { ...content, version: cur.exercise.version, review: cur.exercise.review }, version: cur.exercise.version }, t);
      cur = await call('GET', `/review/exercises/${id}`, undefined, t);
    } else if (EDITS[id] && cur.exercise.version === want.version - 1) {
      await call('PUT', `/review/exercises/${id}`, { exercise: EDITS[id](structuredClone(cur.exercise)), version: cur.exercise.version }, t);
      cur = await call('GET', `/review/exercises/${id}`, undefined, t);
    }
    // The staging record must now match the repo record field for field (review metadata aside).
    const strip = ({ review, ...rest }) => rest;
    const sorted = (v) => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v);
    if (JSON.stringify(sorted(strip(cur.exercise))) !== JSON.stringify(sorted(strip(want)))) throw new Error(`${id}: staging differs from repo`);
    if (cur.usableAfterApproval?.length) throw new Error(`${id}: not usable after approval: ${cur.usableAfterApproval.join('; ')}`);
    await call('POST', `/review/exercises/${id}/decision`, { decision: 'approve', version: cur.exercise.version, notes: noteFor(id) }, t);
    const done = await call('GET', `/review/exercises/${id}`, undefined, t);
    report.push({ id, version: done.exercise.version, status: done.status, edited: Boolean(EDITS[id]), revised: REVISED.includes(id) });
  }
  fs.writeFileSync(process.env.OUT ?? '/dev/stdout', JSON.stringify(report, null, 1));
  console.error(`${report.filter((r) => r.status === 'approved').length}/${BATCH.length} approved`);
} else {
  console.error('usage: apply-review.mjs repo|staging');
  process.exit(1);
}
