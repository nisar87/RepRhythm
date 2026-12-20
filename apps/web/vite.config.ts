/// <reference types="vitest/config" />
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { defineConfig, type Plugin, type ResolvedConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Writes dist/sw.js from sw.template.js after the build: the precache list is
 * every emitted file (hashed /assets/*, index.html, manifest, icons) and the
 * cache name carries a hash of their contents, so each deploy installs a new
 * worker, refreshes the shell and prunes the previous cache.
 */
function swPlugin(): Plugin {
  let config: ResolvedConfig;
  return {
    name: 'rr-service-worker',
    apply: 'build',
    configResolved(c) {
      config = c;
    },
    closeBundle() {
      const outDir = resolve(config.root, config.build.outDir);
      const files: string[] = [];
      const walk = (dir: string) => {
        for (const name of readdirSync(dir).sort()) {
          const p = join(dir, name);
          if (statSync(p).isDirectory()) walk(p);
          else files.push('/' + relative(outDir, p).split(sep).join('/'));
        }
      };
      walk(outDir);
      const precache = files.filter((f) => f !== '/sw.js' && !f.endsWith('.map'));
      const hash = createHash('sha256');
      for (const f of precache) hash.update(f).update('\0').update(readFileSync(join(outDir, f))).update('\0');
      const template = readFileSync(resolve(config.root, 'sw.template.js'), 'utf8');
      hash.update(template);
      const build = hash.digest('hex').slice(0, 12);
      const sw = template.replace("'__RR_BUILD_ID__'", JSON.stringify(build)).replace('__RR_PRECACHE__', JSON.stringify(precache));
      if (sw.includes('__RR_')) throw new Error('sw.template.js placeholders were not replaced');
      writeFileSync(join(outDir, 'sw.js'), sw);
      config.logger.info(`sw.js: build ${build}, ${precache.length} files precached`);
    },
  };
}

export default defineConfig({
  plugins: [react(), swPlugin()],
  server: { proxy: { '/v1': 'http://localhost:8787' } },
  build: { target: 'es2022', sourcemap: false },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
  },
});
