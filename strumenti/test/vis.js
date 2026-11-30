const { chromium } = require('playwright'); const fs = require('fs');
const SEED = eval('(' + fs.readFileSync('strumenti/test/perf.js', 'utf8').match(/const SEED = (\(\) => \{[\s\S]*?\n\});/)[1] + ')');
(async () => {
  const b = await chromium.launch();
  for (const [n, vp] of [['desk', { width: 1600, height: 900 }], ['tel', { width: 390, height: 844 }]]) {
    const ctx = await b.newContext({ viewport: vp, isMobile: vp.width < 800, hasTouch: vp.width < 800 }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto('http://localhost:8766/'); await p.click('[data-prova]');
    await p.setInputFiles('#file', ['prove/sc/sc.pdf', 'prove/pdf/conferma.pdf', 'prove/pdf/ddt.pdf']); await p.waitForFunction(() => !document.querySelector('.busy'));
    await p.evaluate(SEED); await p.reload(); await p.waitForTimeout(3500);
    await p.screenshot({ path: `prove/v-${n}-top.png` });
    const m = await p.$('.mapbox'); await m.scrollIntoViewIfNeeded(); await p.waitForTimeout(3500); await m.screenshot({ path: `prove/v-${n}-map.png` });
    const al = await p.evaluate(() => { const [a, o] = [document.querySelector('.it2-svg'), document.querySelector('.it2')]; const r1 = a.getBoundingClientRect(), r2 = o.getBoundingClientRect(); return [r1.width, r2.width, r1.top, r2.top].map(Math.round); });
    const pin = await p.$('.it2-pin.go, .it2-pin.bad'); if (vp.width > 800) { await pin.hover(); await p.waitForTimeout(300); } const tip = await p.evaluate(() => !document.querySelector('.mtip').hidden);
    await pin.click(); await p.waitForTimeout(800); const pz = await p.evaluate(() => document.querySelector('.nav-tab.on, .nav-tab[aria-current]')?.dataset.tab);
    console.log(n, 'allineamento', al, 'tooltip', tip, 'dopo clic', pz, 'errori', errs); await ctx.close();
  }
  await b.close();
})();
