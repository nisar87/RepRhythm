import fs from 'node:fs';
import lower from './gym-lower.mjs';
import upper from './gym-upper.mjs';
import cardio from './gym-cardio.mjs';
import home from './home.mjs';
const out = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
// Edge roles describe the slot being filled, so keep only roles the source itself holds; drop edges left with none.
for (const e of [...lower, ...upper, ...cardio, ...home]) {
  e.substitutions = e.substitutions.filter((s) => {
    if (!s.roles) return true;
    s.roles = s.roles.filter((r) => e.roles.includes(r));
    if (s.roles.length === 0) { console.log('dropped dead edge', e.id, '->', s.to); return false; }
    if (s.roles.length === e.roles.length) delete s.roles; // applies to every role of the source
    return true;
  });
  // keep key order identical to the schema output
  for (const s of e.substitutions) { const why = s.why; delete s.why; s.why = why; }
}
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(`${out}/gym.json`, JSON.stringify([...lower, ...upper, ...cardio], null, 2) + '\n');
fs.writeFileSync(`${out}/home-bands.json`, JSON.stringify(home, null, 2) + '\n');
console.log('gym', lower.length + upper.length + cardio.length, 'home', home.length);
