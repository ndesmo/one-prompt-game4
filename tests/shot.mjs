// Take screenshots of any game state in seconds.
// usage: node tests/shot.mjs name "s=2&pos=0,20,0" [ticks] [more "name|query|ticks" ...]
// Needs the dev server (npm run dev) or set BASE to another URL.
import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://localhost:5183/';
const W = Number(process.env.W || 1280), H = Number(process.env.H || 720);
const args = process.argv.slice(2);
const jobs = [];
if (args[0] && args[0].includes('|')) for (const a of args) { const [name, q, ticks] = a.split('|'); jobs.push({ name, q, ticks: Number(ticks || 30) }); }
else jobs.push({ name: args[0] || 'shot', q: args[1] || '', ticks: Number(args[2] || 30) });

fs.mkdirSync('.playwright-mcp', { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] });
const timer = setTimeout(async () => { console.log('TIMEOUT'); await browser.close(); process.exit(2); }, 90000);
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, hasTouch: !!process.env.TOUCH, isMobile: !!process.env.TOUCH });
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('[page]', m.text().slice(0, 300)); });
  page.on('pageerror', (e) => console.log('[pageerror]', e.message.slice(0, 400)));
  for (const j of jobs) {
    const t0 = Date.now();
    await page.goto(BASE + '?' + j.q + (j.q.includes('s=') || j.q.includes('pos=') ? '' : ''), { waitUntil: 'load' });
    await page.waitForFunction(() => window.__game, null, { timeout: 15000 });
    const info = await page.evaluate((n) => { const g = window.__game; g.manual = true; document.getElementById('fade').style.display = 'none'; return g.stepN(n); }, j.ticks);
    await page.waitForTimeout(150);
    await page.evaluate(() => window.__game.stepN(1));
    await page.screenshot({ path: `.playwright-mcp/${j.name}.png` });
    console.log(j.name, `${Date.now() - t0}ms`, `pos ${info.x.toFixed(1)},${info.z.toFixed(1)} tod ${info.tod.toFixed(1)} prompt ${info.prompt}`);
  }
} catch (e) { console.log('ERROR', e.message); process.exitCode = 1; }
finally { clearTimeout(timer); await browser.close(); }
