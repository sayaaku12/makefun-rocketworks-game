// Screenshot runner for ROCKETWORKS: serves game/ on a local port, opens each
// ?shot= URL in headless Chromium (Playwright, cached chromium-1148),
// captures 1280x720 JPEG q85, and optionally repeats for determinism.
// Usage: node shot.mjs [port] [repeat]   (repeat=2 takes every shot twice)
import { chromium } from '/home/hatch/node_modules/playwright/index.mjs';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const port = Number(process.argv[2] || 8123);
const repeat = Number(process.argv[3] || 1);

const SHOTS = [
  { name: '1-play.jpg', query: '?shot=play&seed=7' },
  { name: '2-title.jpg', query: '?shot=start&seed=7' },
  { name: '3-crash.jpg', query: '?shot=crash&seed=7' },
  { name: '4-landing.jpg', query: '?shot=end&seed=7' },
];

function hash(buf) { return createHash('sha256').update(buf).digest('hex'); }

const server = spawn(process.execPath, [join(here, 'serve.mjs'), '--port', String(port)], { stdio: 'pipe' });
await new Promise((res) => setTimeout(res, 700));

const browser = await chromium.launch();
const results = [];
try {
  for (let r = 0; r < repeat; r++) {
    for (const shot of SHOTS) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      await page.goto(`http://127.0.0.1:${port}/${shot.query}`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(1500);
      const outName = repeat > 1 && r > 0 ? shot.name.replace('.jpg', `-r${r}.jpg`) : shot.name;
      const outPath = join(here, 'screenshots', outName);
      await page.screenshot({ path: outPath, type: 'jpeg', quality: 85 });
      const buf = readFileSync(outPath);
      const g = await page.evaluate(() => {
        const g = window.__ROCKETWORKS;
        if (!g) return { error: 'no game handle' };
        const s = g.state;
        return { mode: s.mode, parts: s.parts.length, bodies: s.world.bodies.length, maxAlt: s.maxAlt, fuel: Math.round(s.fuel), frozen: s.frozen };
      });
      console.log(`${outName}: ${buf.length} bytes sha256=${hash(buf).slice(0, 16)} errors=${JSON.stringify(errors)} state=${JSON.stringify(g)}`);
      results.push({ name: outName, bytes: buf.length, sha: hash(buf) });
      await page.close();
    }
  }
} finally {
  await browser.close();
  server.kill();
}
writeFileSync(join(here, 'shot-results.json'), JSON.stringify(results, null, 2));
console.log('done');
