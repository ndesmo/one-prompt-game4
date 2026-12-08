// Frame-rate check: node tests/fps.mjs "query" ...  (real-time rendering for 3 s per view)
import { chromium } from 'playwright';
const BASE = process.env.BASE || 'http://localhost:5183/';
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
const killer = setTimeout(async () => { console.log('timeout'); await browser.close(); process.exit(2); }, 60000);
const page = await browser.newPage({ viewport: { width: +(process.env.W || 1920), height: +(process.env.H || 1080) } });
for (const q of process.argv.slice(2)) {
  await page.goto(BASE + '?' + q, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__game, null, { timeout: 20000 });
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1500);
  const r = await page.evaluate(() => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 > 3000) res({ fps: n / 3, info: window.__game.renderer.info.render }); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
  console.log(q, 'fps', r.fps.toFixed(0), 'calls', r.info.calls, 'tris', r.info.triangles);
}
clearTimeout(killer); await browser.close();
