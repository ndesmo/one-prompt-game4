// Automated playthrough: reaches the ending using only real keyboard events sent to the page.
// The only hooks used are stepping the fixed-timestep simulation and reading state back.
// usage: node tests/playthrough.mjs   (needs the dev server, or BASE=<url>)
import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://localhost:5183/';
const SHOTS = !!process.env.SHOTS;
const DEG = Math.PI / 180;
fs.mkdirSync('.playwright-mcp', { recursive: true });

const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] });
const killer = setTimeout(async () => { console.log('FAIL: timeout'); await browser.close(); process.exit(2); }, 240000);
let page, failed = false;
const log = (...a) => console.log(`[${((Date.now() - T0) / 1000).toFixed(1)}s]`, ...a);
const T0 = Date.now();

const step = (n, draw = false) => page.evaluate(([n, d]) => window.__game.stepN(n, d), [n, draw]);
const info = () => page.evaluate(() => window.__game.info());
const down = (k) => page.keyboard.down(k), up = (k) => page.keyboard.up(k);
const tap = async (k, hold = 2) => { await down(k); await step(hold); await up(k); await step(2); };
const norm = (a) => { a = ((a + 180) % 360 + 360) % 360 - 180; return a; };
const shot = async (name) => { if (SHOTS) { await step(1, true); await page.screenshot({ path: `.playwright-mcp/play-${name}.png` }); } };
function check(cond, msg) { if (!cond) { failed = true; throw new Error('CHECK FAILED: ' + msg); } log('ok:', msg); }

async function turnTo(yawT, pitchT = null) {
  let held = {};
  const set = async (k, on) => { if (!!held[k] === on) return; held[k] = on; if (on) await down(k); else await up(k); };
  for (let i = 0; i < 400; i++) {
    const s = await info();
    const dy = norm(yawT - s.yaw), dp = pitchT === null ? 0 : pitchT - s.pitch;
    const ya = Math.abs(dy) > 0.9, pa = Math.abs(dp) > 0.7;
    if (!ya && !pa) break;
    await set('ArrowLeft', ya && dy > 0); await set('ArrowRight', ya && dy < 0);
    await set('ArrowUp', pa && dp > 0); await set('ArrowDown', pa && dp < 0);
    const big = Math.max(ya ? Math.abs(dy) / 1.82 : 0, pa ? Math.abs(dp) / 1.25 : 0);
    await step(Math.max(1, Math.min(20, Math.floor(big * 0.8))));
  }
  for (const k of Object.keys(held)) if (held[k]) await up(k);
  await step(1);
}
const yawTo = (s, x, z) => Math.atan2(-(x - s.x), -(z - s.z)) / DEG;

async function walkTo(x, z, { run = true, tol = 0.35 } = {}) {
  let s = await info();
  await turnTo(yawTo(s, x, z), 0);
  await down('KeyW'); if (run) await down('ShiftLeft');
  let last = 1e9, stuck = 0;
  for (let i = 0; i < 900; i++) {
    s = await info();
    const d = Math.hypot(x - s.x, z - s.z);
    if (d < tol) break;
    if (d > last - 0.01) { if (++stuck > 25) { await up('KeyW'); await up('ShiftLeft'); throw new Error(`stuck walking to ${x},${z} at ${s.x.toFixed(2)},${s.z.toFixed(2)}`); } } else stuck = 0;
    last = d;
    const dy = norm(yawTo(s, x, z) - s.yaw);
    if (Math.abs(dy) > 2) { await down(dy > 0 ? 'ArrowLeft' : 'ArrowRight'); await step(Math.max(1, Math.min(6, Math.floor(Math.abs(dy) / 1.82)))); await up('ArrowLeft'); await up('ArrowRight'); }
    else await step(d > 4 ? 8 : d > 1.2 ? 3 : 1);
    if (run && d < 2.5) { await up('ShiftLeft'); run = false; }
  }
  await up('KeyW'); await up('ShiftLeft'); await step(12);
}
async function path(pts, opt) { for (const [x, z] of pts) await walkTo(x, z, opt); }

// Aim the crosshair at a world point and check the prompt.
async function aim(x, y, z, expect) {
  for (let pass = 0; pass < 3; pass++) {
    const s = await info();
    const d = Math.hypot(x - s.x, z - s.z);
    await turnTo(yawTo(s, x, z), Math.atan2(y - s.y, d) / DEG);
  }
  const s = await info();
  if (expect) check(s.prompt && s.prompt.toLowerCase().includes(expect.toLowerCase()), `looking at "${expect}" (prompt: ${s.prompt})`);
  return s;
}
async function use(x, y, z, expect) { await aim(x, y, z, expect); await tap('KeyE'); }
async function readNote(x, y, z, expect, id) {
  await use(x, y, z, expect);
  let s = await info(); check(s.open === 'note' && s.read.includes(id), `note "${id}" is open`);
  await tap('KeyE'); s = await info(); check(s.open === null, 'note closed');
}
async function dialTo(getter, target, tol, wrap = 0) {
  for (let i = 0; i < 3000; i++) {
    const s = await info(); let d = target - getter(s);
    if (wrap) d = ((d + wrap / 2) % wrap + wrap) % wrap - wrap / 2;
    if (Math.abs(d) <= tol) break;
    const k = d > 0 ? 'KeyD' : 'KeyA';
    await down(k); await step(Math.abs(d) > tol * 12 ? 6 : 1); await up(k); if (Math.abs(d) <= tol * 12) await step(1);
  }
  await step(2);
}

try {
  page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.on('pageerror', (e) => { console.log('[pageerror]', e.message); failed = true; });
  page.on('console', (m) => { if (m.type() === 'error') console.log('[console.error]', m.text().slice(0, 200)); });
  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__game, null, { timeout: 20000 });
  await page.evaluate(() => { window.__game.manual = true; });
  await page.keyboard.press('Enter');
  let s = await step(5);
  check(s.started, 'game started from the title with the keyboard');
  const FY = 0.28;

  // arrival
  await path([[0, 60], [0, 30], [-9.6, 9.0]]);
  s = await info(); check(s.S.arrived, 'arrived at the compound');
  await shot('1-yard');
  await readNote(-11.137, FY + 1.42, 8.0, 'note', 'tomas');
  await use(-11.25, FY + 1.1, 9.0, 'open');
  await step(40);
  await path([[-12.4, 9.0], [-13.0, 4.7]], { run: false });
  await readNote(-13.5, FY + 0.84, 3.25, 'log', 'logbook');
  await readNote(-14.3, FY + 1.55, 1.6, 'whiteboard', 'whiteboard');
  await shot('2-quarters');

  // generator
  await path([[-12.4, 9.0], [-10.3, 9.0], [10.2, 9.0], [13.0, 9.0]]);
  const gx = 14.0;
  await use(gx - 0.07, FY + 1.36, 9.5, 'start'); // too early: nothing
  s = await step(150); check(!s.S.gen.running, 'generator does not start without the relay');
  await use(gx - 0.06, FY + 1.36, 8.0, 'relay');
  await use(gx - 0.07, FY + 1.36, 8.5, 'isolator');
  await use(gx - 0.09, FY + 1.02, 10.3, 'fuel');
  await aim(gx - 0.07, FY + 1.38, 9.0, 'glow');
  await down('KeyE'); s = await step(215); await up('KeyE'); await step(2);
  check(s.S.gen.glowReady > 0, 'glow plugs heated by holding the button');
  await use(gx - 0.07, FY + 1.36, 9.5, 'start');
  s = await step(320);
  check(s.S.gen.running && s.S.power, 'generator running, power on');
  await shot('3-power');

  // control room door
  await path([[10.2, 9.0], [3.3, -9.0]]);
  await use(3.85, FY + 1.3, -10.66, 'keypad');
  s = await info(); check(s.open === 'keypad', 'keypad open');
  for (const d of '1111') await page.keyboard.press('Digit' + d);
  s = await step(5); check(!s.S.doorOpen, 'wrong code refused');
  await page.waitForTimeout(800);
  for (const d of '1952') await page.keyboard.press('Digit' + d);
  await page.waitForTimeout(500);
  s = await step(80); check(s.S.doorOpen && s.open === null, 'door code accepted');
  await path([[3.0, -9.6], [3.0, -12.6], [-3.2, -15.3]], { run: false });
  const pz = -17.25 + 0.07 + 0.16;
  await readNote(-3.6, FY + 0.77, -16.73, 'ilse', 'ilse');
  await shot('4-control');

  // dish 4
  await path([[3.0, -12.6], [3.0, -9.4], [6.3, -9.0], [6.3, -31.8], [0, -31.8], [0, -81.5]]);
  await shot('5-dish4');
  let mk = (await info()).marks;
  await path([[-0.9, -82.9]], { run: false });
  await use(mk.gaz.x, mk.gaz.y, mk.gaz.z, 'azimuth'); s = await info(); check(s.open === 'note', 'azimuth circle examined'); await tap('KeyE');
  await path([[0.9, -82.9]], { run: false });
  await use(mk.gel.x, mk.gel.y, mk.gel.z, 'elevation'); s = await info(); check(s.open === 'note', 'elevation circle examined'); await tap('KeyE');

  // point the array
  await path([[0, -81.5], [0, -31.8], [6.3, -31.8], [6.3, -9.0], [3.0, -9.4], [3.0, -12.6], [-2.3, -15.3]]);
  await use(-2.55, FY + 0.87, pz + 0.05, 'azimuth'); s = await info(); check(s.dial, 'holding the azimuth wheel');
  await dialTo((i) => i.S.az, 315, 0.4, 360); await tap('KeyE');
  await use(-2.05, FY + 0.87, pz + 0.05, 'elevation');
  await dialTo((i) => i.S.el, 35, 0.4); await tap('KeyE');
  await use(-1.5, FY + 0.87, pz + 0.04, 'slew');
  for (let i = 0; i < 40; i++) { s = await step(120); if (!s.S.slewing) break; }
  check(s.S.aligned && !s.S.dish6, 'array on source, dish 6 still locked out');
  await shot('6-aligned');

  // dish 6
  await path([[3.0, -12.6], [3.0, -9.4], [7.6, -9.0], [47.3, -66.0], [49.3, -66.4]]);
  const d6 = [85 * Math.sin(36 * DEG), -85 * Math.cos(36 * DEG)], dl = Math.hypot(...d6), ux = -d6[0] / dl, uz = -d6[1] / dl;
  await readNote(mk.camp.x, mk.camp.y, mk.camp.z, 'note', 'camp');
  await use(mk.lever.x, mk.lever.y, mk.lever.z, 'lever');
  s = await step(30); check(s.S.dish6, 'dish 6 unlocked');
  await shot('7-dish6');

  // tune
  await path([[47.3, -66.0], [7.6, -9.0], [3.0, -9.4], [3.0, -12.6], [0.25, -15.3]]);
  for (let i = 0; i < 30; i++) { s = await step(120); if (s.dishes.every((d) => Math.abs(d[0] - 315) < 0.5 && Math.abs(d[1] - 35) < 0.5)) break; }
  check(s.dishes.every((d) => Math.abs(d[0] - 315) < 0.5 && Math.abs(d[1] - 35) < 0.5), 'all seven dishes point the same way');
  await use(0.0, FY + 0.87, pz + 0.05, 'frequency');
  await dialTo((i) => i.S.freq, 1420.4, 0.1); await tap('KeyE');
  await use(0.5, FY + 0.87, pz + 0.05, 'polariser');
  await dialTo((i) => i.S.pol, 68, 2, 180); await tap('KeyE');
  s = await step(5); check(s.ready, 'receiver locked, PASS lamp lit');
  await shot('8-ready');
  await use(1.2, FY + 0.87, pz + 0.04, 'listen');
  s = await step(10); check(s.S.listening, 'listening');
  for (let i = 0; i < 40; i++) { s = await step(120); if (s.S.canLeave) break; }
  check(s.S.canLeave, 'the pass played through');
  await path([[3.0, -12.6]], { run: false });
  s = await info(); await turnTo(yawTo(s, 3.0, -8.0), 0);
  await down('KeyW'); await step(150); await up('KeyW');
  s = await step(700, true); check(s.S.ended, 'ending reached');
  await page.waitForTimeout(400);
  const endVisible = await page.evaluate(() => getComputedStyle(document.getElementById('end')).display !== 'none');
  check(endVisible, 'end card shown');
  await shot('9-end');
  log(`PASS: ending reached at sim time ${(s.t / 60).toFixed(0)} s (${s.t} ticks)`);
} catch (e) {
  failed = true; console.log('FAIL:', e.message);
  try { await page.evaluate(() => window.__game.stepN(1, true)); await page.screenshot({ path: '.playwright-mcp/play-fail.png' }); const s = await info(); console.log('state:', JSON.stringify({ x: s.x, z: s.z, yaw: s.yaw, pitch: s.pitch, prompt: s.prompt, open: s.open, dial: s.dial })); } catch (_) {}
} finally {
  clearTimeout(killer);
  await browser.close();
  process.exit(failed ? 1 : 0);
}
