import { Hono } from 'hono';
import { z } from 'zod';
import { ProfileData } from '@reprhythm/contracts';
import { nutritionTargets, recoveryGuide, type NutritionInputs } from '@reprhythm/planning';
import type { AppEnv } from '../env.js';
import { loadUserState } from '../state.js';
import { canonical, fail, newId, nowIso, parseBody, sha256Hex } from '../util.js';

/** NUT-01 / NUT-02. Deterministic; never calls Claude. */
export const nutritionRoutes = new Hono<AppEnv>();

nutritionRoutes.get('/nutrition', async (c) => {
  const acc = c.get('account');
  const s = await loadUserState(c.env, acc.id);
  if (!s.profile) fail(409, 'invalid_input', 'Finish setup first');
  const p = s.profile!;
  const inputs: NutritionInputs = { ageYears: p.ageYears, heightCm: p.heightCm, weightKg: p.weightKg, equationSex: p.equationSex, baselineActivity: p.baselineActivity, primaryGoal: p.primaryGoal, experience: p.experience, weekdays: p.weekdays, sessionMinutes: p.sessionMinutes };
  const targets = nutritionTargets(inputs);
  const codes = s.restrictions.filter((r) => r.status === 'active').map((r) => r.code);
  if (targets.available) {
    const hash = await sha256Hex(canonical({ method: targets.method, inputs }));
    const last = await c.env.DB.prepare('SELECT inputs_hash FROM nutrition_snapshots WHERE account_id = ? ORDER BY created_at DESC LIMIT 1').bind(acc.id).first<{ inputs_hash: string }>();
    if (last?.inputs_hash !== hash) {
      await c.env.DB.prepare('INSERT INTO nutrition_snapshots (id, account_id, method, inputs_hash, inputs, targets, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(newId('nut_'), acc.id, targets.method, hash, JSON.stringify(inputs), JSON.stringify(targets), nowIso()).run();
    }
  }
  return c.json({
    targets,
    recovery: recoveryGuide(p, codes),
    body: { heightCm: p.heightCm, weightKg: p.weightKg, equationSex: p.equationSex, baselineActivity: p.baselineActivity, units: p.units },
    revision: s.profileRevision,
  });
});

const BodyInputs = ProfileData.pick({ heightCm: true, weightKg: true, equationSex: true, baselineActivity: true, units: true }).extend({ expectedRevision: z.number().int().min(1) });

/** ONB-04: update only the optional nutrition inputs. They are not part of the program signature, so no replanning. */
nutritionRoutes.put('/nutrition/inputs', async (c) => {
  const body = await parseBody(c, BodyInputs);
  const acc = c.get('account');
  const s = await loadUserState(c.env, acc.id);
  if (!s.profile) fail(409, 'invalid_input', 'Finish setup first');
  const { expectedRevision, ...fields } = body;
  const next = ProfileData.parse({ ...s.profile, ...fields });
  const res = await c.env.DB.prepare('UPDATE profiles SET revision = revision + 1, data = ?, updated_at = ? WHERE account_id = ? AND revision = ?')
    .bind(JSON.stringify(next), nowIso(), acc.id, expectedRevision).run();
  if (!res.meta.changes) fail(409, 'revision_conflict', 'Your profile changed on another device. Reload and try again.');
  return c.json({ revision: expectedRevision + 1 });
});
