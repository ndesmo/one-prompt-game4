// Touch check at phone size with real touch events (CDP): start, walk, look, tap a note, close it.
// usage: node tests/touch.mjs   (needs the dev server, or BASE=<url>)
import { chromium } from 'playwright';
import fs from 'node:fs';
const BASE = process.env.BASE || 'http://localhost:5183/';
fs.mkdirSync('.playwright-mcp', { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const killer = setTimeout(async () => { console.log('FAIL: timeout'); await browser.close(); process.exit(2); }, 60000);
let failed = false;
const check = (c, m) => { if (!c) { failed = true; throw new Error('CHECK FAILED: ' + m); } console.log('ok:', m); };
try {
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { console.log('[pageerror]', e.message); failed = true; });
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
  const step = (n) => page.evaluate((n) => window.__game.stepN(n, true), n);
  await page.goto(BASE + '?s=1&pos=-6.3,8.6,90,0', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__game, null, { timeout: 20000 });
  await page.evaluate(() => { window.__game.manual = true; });
  check(await page.evaluate(() => document.body.classList.contains('touch') && document.getElementById('go').textContent.includes('Tap')), 'title shows touch wording');
  await page.screenshot({ path: '.playwright-mcp/touch-title.png' });
  await page.touchscreen.tap(422, 200);
  let s = await step(5); check(s.started, 'tap starts the game');
  // right thumb drags to look
  const y0 = s.yaw;
  await touch('touchStart', [[600, 200, 1]]); await touch('touchMove', [[640, 200, 1]]); await touch('touchMove', [[680, 200, 1]]); await touch('touchEnd', []);
  s = await step(3); check(Math.abs(s.yaw - y0) > 5, `dragging on the right turns the view (${(s.yaw - y0).toFixed(1)} deg)`);
  await touch('touchStart', [[600, 200, 1]]); await touch('touchMove', [[560, 200, 1]]); await touch('touchMove', [[520, 200, 1]]); await touch('touchEnd', []);
  s = await step(3);
  // left thumb walks forward (and both thumbs at once)
  const p0 = { x: s.x, z: s.z };
  await touch('touchStart', [[120, 300, 2]]); await touch('touchMove', [[120, 250, 2]]);
  s = await step(40);
  check(await page.evaluate(() => getComputedStyle(document.getElementById('stick')).display === 'block'), 'stick appears under the left thumb');
  await page.screenshot({ path: '.playwright-mcp/touch-walk.png' });
  await touch('touchEnd', []);
  s = await step(5); check(Math.hypot(s.x - p0.x, s.z - p0.z) > 1, `left thumb walks (${Math.hypot(s.x - p0.x, s.z - p0.z).toFixed(1)} m)`);
  // tap the note beside the door: find where it is on screen through the game's own projection
  const pt = await page.evaluate(() => { const g = window.__game, v = g.world.tnote.clone().project(g.camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; });
  await page.touchscreen.tap(pt[0], pt[1]);
  s = await step(5); check(s.open === 'note' && s.read.includes('tomas'), 'tapping the note opens it');
  await page.screenshot({ path: '.playwright-mcp/touch-note.png' });
  await page.waitForTimeout(350); await page.touchscreen.tap(422, 200);
  s = await step(5); check(s.open === null, 'tapping again puts it down');
  // notebook button
  await page.touchscreen.tap(...(await page.evaluate(() => { const r = document.getElementById('tbook').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })));
  s = await step(3); check(s.open === 'book', 'notebook button opens the notebook');
  await page.screenshot({ path: '.playwright-mcp/touch-book.png' });
  console.log('PASS');
} catch (e) { failed = true; console.log('FAIL:', e.message); }
finally { clearTimeout(killer); await browser.close(); process.exit(failed ? 1 : 0); }
