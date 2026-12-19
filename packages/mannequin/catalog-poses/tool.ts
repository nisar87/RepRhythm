/**
 * Catalog pose tool. One file per exercise in this folder: `<exerciseId>.ts`
 * with `export default` a PoseSet (see the authoring guide in
 * packages/contracts/src/pose.ts).
 *
 *   npx tsx catalog-poses/tool.ts render <id> [<id>…]   validate + PNGs (pair, phone thumb)
 *   npx tsx catalog-poses/tool.ts check                 validate every file
 *   npx tsx catalog-poses/tool.ts sheet [prefix]        contact sheet PNG of all poses
 *   npx tsx catalog-poses/tool.ts apply                 write media.pose into the starter catalog JSON
 *
 * PNGs go to $POSE_OUT (default: ./catalog-poses/out, git-ignored).
 * `apply` only touches `media.pose` of matching records and keeps the files'
 * formatting, so reviewed data and ordering are preserved.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { PoseSet } from '@reprhythm/contracts';
import { PoseSet as PoseSetSchema } from '@reprhythm/contracts';
import { formatIssues, renderPair, renderPose, tileTheme, validatePoseSet } from '../src/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..', '..');
const CATALOG = ['gym.json', 'home-bands.json'].map((f) => join(root, 'content', 'catalog', 'starter', f));
const OUT = process.env.POSE_OUT ?? join(here, 'out');
const LILAC = '#EDE6F6';

const ids = () => readdirSync(here).filter((f) => f.endsWith('.ts') && f !== 'tool.ts').map((f) => f.slice(0, -3)).sort();

async function load(id: string): Promise<PoseSet> {
  const mod = (await import(pathToFileURL(join(here, `${id}.ts`)).href)) as { default?: PoseSet };
  if (!mod.default) throw new Error(`${id}.ts has no default export`);
  return mod.default;
}

function catalogNames(): Map<string, string> {
  const m = new Map<string, string>();
  for (const f of CATALOG) for (const r of JSON.parse(readFileSync(f, 'utf8')) as { id: string; name: string }[]) m.set(r.id, r.name);
  return m;
}

async function check(list: string[]): Promise<{ id: string; set: PoseSet; ok: boolean }[]> {
  const names = catalogNames();
  const out: { id: string; set: PoseSet; ok: boolean }[] = [];
  for (const id of list) {
    let set: PoseSet;
    try {
      set = await load(id);
    } catch (e) {
      console.log(`✗ ${id}: ${(e as Error).message}`);
      continue;
    }
    const v = validatePoseSet(set);
    const known = names.has(id);
    console.log(`${v.ok && known ? '✓' : '✗'} ${id}${known ? '' : ' (no catalog record with this id)'}${v.issues.length ? '\n' + formatIssues(v.issues) : ''}`);
    out.push({ id, set, ok: v.ok && known });
  }
  return out;
}

async function shoot(files: { name: string; html: string; width: number }[]) {
  const require = createRequire(import.meta.url);
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  for (const f of files) {
    await page.setContent(`<html><body style="margin:0;background:#fff;font:12px system-ui"><div id="w" style="width:${f.width}px;display:inline-block">${f.html}</div></body></html>`);
    await page.locator('#w').screenshot({ path: join(OUT, `${f.name}.png`) });
  }
  await browser.close();
}

const fit = (svg: string) => svg.replace('<svg ', '<svg style="width:100%;height:auto;display:block" ');
const tile = (svg: string, w: number) => `<div style="background:${LILAC};border-radius:14px;padding:6px;width:${w}px;box-sizing:border-box">${fit(svg)}</div>`;

const [cmd, ...args] = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });

if (cmd === 'render') {
  const res = await check(args.length ? args : ids());
  const theme = tileTheme(LILAC);
  const files = res.flatMap(({ id, set }) => {
    try {
      return [
        { name: `${id}.pair`, html: tile(renderPair(set, { theme, layout: 'auto', title: id }), 360), width: 360 },
        { name: `${id}.thumb`, html: tile(renderPose(set, 'finish', { theme, title: id }), 96), width: 96 },
      ];
    } catch (e) {
      console.log(`✗ ${id}: render failed: ${(e as Error).message}`);
      return [];
    }
  });
  await shoot(files);
  console.log(`PNGs in ${OUT}`);
} else if (cmd === 'check') {
  const res = await check(ids());
  const bad = res.filter((r) => !r.ok).length;
  console.log(`${res.length - bad}/${res.length} valid`);
  if (bad) process.exit(1);
} else if (cmd === 'sheet') {
  const list = ids().filter((i) => !args[0] || i.startsWith(args[0]));
  const names = catalogNames();
  const theme = tileTheme(LILAC);
  const cells: string[] = [];
  for (const id of list) {
    const set = await load(id);
    cells.push(`<div style="display:inline-block;vertical-align:top;margin:4px;width:250px">${tile(renderPair(set, { theme, layout: 'row', title: id }), 250)}<div>${names.get(id) ?? id}</div></div>`);
  }
  await shoot([{ name: `sheet${args[0] ? '-' + args[0] : ''}`, html: cells.join(''), width: 1040 }]);
  console.log(`${list.length} poses → ${join(OUT, 'sheet.png')}`);
} else if (cmd === 'apply') {
  const res = await check(ids());
  if (res.some((r) => !r.ok)) {
    console.log('Fix the invalid poses first.');
    process.exit(1);
  }
  const poses = new Map(res.map((r) => [r.id, PoseSetSchema.parse(r.set)]));
  let n = 0;
  for (const f of CATALOG) {
    if (!existsSync(f)) continue;
    const records = JSON.parse(readFileSync(f, 'utf8')) as { id: string; media: { pose?: unknown } }[];
    for (const r of records) {
      const p = poses.get(r.id);
      if (p && JSON.stringify(r.media.pose) !== JSON.stringify(p)) {
        r.media.pose = p;
        n++;
      }
    }
    writeFileSync(f, JSON.stringify(records, null, 2) + '\n');
  }
  console.log(`updated ${n} records`);
} else {
  console.log('usage: tool.ts render <id…> | check | sheet [prefix] | apply');
}
