const { chromium } = require('playwright'); const fs = require('fs');
const SEED = eval('(' + fs.readFileSync('strumenti/test/perf.js', 'utf8').match(/const SEED = (\(\) => \{[\s\S]*?\n\});/)[1] + ')');
(async () => { const b = await chromium.launch(); for (const [name, vp, thr] of [['desktop', { width: 1600, height: 1000 }, 1], ['telefono x4', { width: 390, height: 844 }, 4]]) {
  const ctx = await b.newContext({ viewport: vp, hasTouch: vp.width < 800, isMobile: vp.width < 800 }); const p = await ctx.newPage();
  await p.goto('http://localhost:8766/'); await p.click('[data-prova]'); await p.setInputFiles('#file', ['prove/sc/sc.pdf', 'prove/pdf/conferma.pdf', 'prove/pdf/ddt.pdf']); await p.waitForFunction(() => !document.querySelector('.busy')); await p.evaluate(SEED); await p.reload(); await p.waitForTimeout(1500);
  const mb = await p.$('.mapbox'); await mb.scrollIntoViewIfNeeded(); await p.waitForTimeout(4000);
  const cdp = await ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: thr });
  const run = async fn => { await p.evaluate(() => { window.__f = []; let l = performance.now(); window.__on = true; const t = n => { __f.push(n - l); l = n; if (__on) requestAnimationFrame(t); }; requestAnimationFrame(t); }); await fn(); return p.evaluate(() => { __on = false; const f = __f.slice(1); return `${f.filter(x => x > 25).length} scatti su ${f.length} · peggiore ${Math.round(Math.max(...f))}ms`; }); };
  const zin = await run(async () => { for (let i = 0; i < 3; i++) { await p.click('[data-it2z="in"]'); await p.waitForTimeout(900); } });
  const bb = await mb.boundingBox();
  const drag = await run(async () => { await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); for (let i = 0; i < 30; i++) { await p.mouse.move(bb.x + bb.width / 2 - i * 5, bb.y + bb.height / 2 - i * 4); await p.waitForTimeout(16); } await p.mouse.up(); await p.waitForTimeout(600); });
  const zout = await run(async () => { await p.click('[data-it2z="fit"]'); await p.waitForTimeout(1300); });
  console.log(name.padEnd(12), '| zoom avanti:', zin, '| trascina:', drag, '| torna a vista intera:', zout); await ctx.close(); }
  await b.close(); })();
