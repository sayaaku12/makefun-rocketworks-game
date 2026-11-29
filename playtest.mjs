// Interactive play-test: drive the real game with mouse + keyboard and
// report what actually happens (no shot staging).
import { chromium } from '/home/hatch/node_modules/playwright/index.mjs';
import { spawn } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const server = spawn(process.execPath, [join(here, 'serve.mjs'), '--port', '8128'], { stdio: 'pipe' });
await new Promise((r) => setTimeout(r, 700));
const browser = await chromium.launch();
const out = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('http://127.0.0.1:8128/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(600);
  const st = () => page.evaluate(() => {
    const g = window.__ROCKETWORKS; const s = g.state;
    return { mode: s.mode, parts: s.parts.filter((b) => !b.dead).length, bodies: s.world.bodies.length,
      constraints: s.world.constraints.length, fuel: Math.round(s.fuel), maxAlt: s.maxAlt,
      landedPad: s.landedPad, stage: s.stage, chute: s.chuteDeployed,
      alt: Math.round(-(s.rocketTopY || 0) / 10), vy: Math.round((s.rocketVel?.y || 0) / 10) };
  });
  out.push(['initial', await st()]);
  // Click title -> build mode.
  await page.mouse.click(640, 360);
  await page.waitForTimeout(300);
  out.push(['after title click', await st()]);
  // Place an extra tank: key 2, click just above the capsule.
  await page.keyboard.press('2');
  await page.mouse.click(640, 300);
  await page.waitForTimeout(300);
  out.push(['after placing tank', await st()]);
  // Erase it again: key e, click same spot.
  await page.keyboard.press('e');
  await page.mouse.click(640, 300);
  await page.waitForTimeout(300);
  out.push(['after erase', await st()]);
  await page.keyboard.press('2'); // back to build tool
  // Launch with Space, hold W.
  await page.keyboard.press(' ');
  await page.waitForTimeout(200);
  await page.keyboard.down('w');
  await page.waitForTimeout(4000);
  out.push(['4s full throttle', await st()]);
  // Stage separation.
  await page.keyboard.press('x');
  await page.waitForTimeout(200);
  out.push(['after stage', await st()]);
  await page.waitForTimeout(4000);
  await page.keyboard.up('w');
  out.push(['burnout + coast', await st()]);
  // Wait until falling below 350 m, then deploy the chute.
  let chuteAt = null;
  for (let i = 0; i < 60; i++) {
    const s = await st();
    if (s.vy > 0 && s.alt < 350 && s.alt > 60) { await page.keyboard.press('p'); chuteAt = s; break; }
    await page.waitForTimeout(500);
  }
  out.push(['chute deployed at', chuteAt]);
  // Wait for landing or crash (up to 40 s).
  let final = null;
  for (let i = 0; i < 80; i++) {
    const s = await st();
    if (s.mode === 'landed' || s.mode === 'crashed') { final = s; break; }
    await page.waitForTimeout(500);
  }
  out.push(['final', final]);
  // Reset works?
  await page.keyboard.press('r');
  await page.waitForTimeout(300);
  out.push(['after reset', await st()]);
  out.push(['page errors', errors]);
  console.log(JSON.stringify(out, null, 1));
} finally {
  await browser.close();
  server.kill();
}
