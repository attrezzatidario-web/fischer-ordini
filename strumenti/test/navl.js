const { chromium } = require('playwright'); const fs = require('fs');
const SEED = eval('(' + fs.readFileSync('strumenti/test/perf.js', 'utf8').match(/const SEED = (\(\) => \{[\s\S]*?\n\});/)[1] + ')');
(async () => { const b = await chromium.launch(); const errs = [];
  for (const [n, vp] of [['desk', { width: 1400, height: 900 }], ['tel', { width: 390, height: 844 }]]) {
  const p = await (await b.newContext({ viewport: vp, isMobile: vp.width < 800, hasTouch: vp.width < 800 })).newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8766/'); await p.click('[data-prova]'); await p.setInputFiles('#file', ['prove/sc/sc.pdf', 'prove/pdf/conferma.pdf', 'prove/pdf/ddt.pdf']); await p.waitForFunction(() => !document.querySelector('.busy')); await p.evaluate(SEED); await p.reload(); await p.waitForTimeout(1500);
  await p.click('.nav-tab[data-tab="ddt"]'); await p.waitForTimeout(800); await p.screenshot({ path: `prove/nl-${n}-1.png` });
  await p.click('.pzc:not(:disabled):not(.all)'); await p.waitForTimeout(800); await p.screenshot({ path: `prove/nl-${n}-2.png` });
  await p.click('.ol [data-open]'); await p.waitForTimeout(800); await p.screenshot({ path: `prove/nl-${n}-3.png` });
  const cr = await p.evaluate(() => document.querySelector('.crumbs')?.innerText.replace(/\n/g, ' '));
  await p.click('.crumbs button[data-fpz]'); await p.waitForTimeout(600); const lst = await p.evaluate(() => document.querySelectorAll('.ol .or').length);
  await p.click('.crumbs button[data-pzback]'); await p.waitForTimeout(600); const pk = await p.evaluate(() => document.querySelectorAll('.pzc').length);
  await p.click('.nav-tab[data-tab="ord"]'); await p.waitForTimeout(600); await p.click('.pzc.all'); await p.waitForTimeout(600); const all = await p.evaluate(() => document.querySelectorAll('.ol .or').length);
  await p.click('.ol [data-open]'); await p.waitForTimeout(600); const ddtRows = await p.evaluate(() => document.querySelectorAll('.ol .or.d').length + ' ddt compatti, pannelli tracciamento: ' + document.querySelectorAll('.tkw').length);
  console.log(n, '| percorso:', cr, '| elenco piazzale:', lst, '| piazzali:', pk, '| tutti gli ordini:', all, '| dettaglio ordine:', ddtRows); }
  console.log('errori', errs); await b.close(); })();
