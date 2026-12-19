/**
 * Render every sample to SVG (pair, start, finish, dark pair) and PNG screenshots.
 *   npx tsx samples/render-samples.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderPair, renderPose, validatePoseSet, formatIssues } from '../src/index.js';
import { SAMPLES } from './index.js';

const out = join(dirname(fileURLToPath(import.meta.url)), 'out');
mkdirSync(out, { recursive: true });

const files: { name: string; svg: string; width: number; dark?: boolean }[] = [];
for (const [name, set] of Object.entries(SAMPLES)) {
  const v = validatePoseSet(set);
  console.log(`${name}: ${v.ok ? 'valid' : 'INVALID'}${v.issues.length ? '\n' + formatIssues(v.issues) : ''}`);
  const pair = renderPair(set);
  const pairDark = renderPair(set, { theme: 'dark' });
  writeFileSync(join(out, `${name}.pair.svg`), pair);
  writeFileSync(join(out, `${name}.pair-dark.svg`), pairDark);
  for (const frame of ['start', 'finish'] as const) {
    writeFileSync(join(out, `${name}.${frame}.svg`), renderPose(set, frame));
  }
  files.push({ name: `${name}.pair`, svg: pair, width: 340 });
  files.push({ name: `${name}.pair-dark`, svg: pairDark, width: 340, dark: true });
  files.push({ name: `${name}.start-160`, svg: renderPose(set, 'start'), width: 160 });
  const auto = renderPair(set, { layout: 'auto' });
  if (auto !== pair) {
    writeFileSync(join(out, `${name}.pair-column.svg`), auto);
    files.push({ name: `${name}.pair-column`, svg: auto, width: 220 });
  }
}

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 2 });
for (const f of files) {
  const bg = f.dark ? '#0f172a' : '#ffffff';
  await page.setContent(
    `<html><body style="margin:0;background:${bg}"><div id="w" style="width:${f.width}px;display:inline-block">${f.svg.replace('<svg ', '<svg style="width:100%;height:auto;display:block" ')}</div></body></html>`,
  );
  await page.locator('#w').screenshot({ path: join(out, `${f.name}.png`) });
}
await browser.close();
console.log(`wrote ${files.length} PNGs to ${out}`);
