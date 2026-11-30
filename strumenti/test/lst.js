const { chromium } = require('playwright'); const fs = require('fs');
const SEED = eval('(' + fs.readFileSync('strumenti/test/perf.js', 'utf8').match(/const SEED = (\(\) => \{[\s\S]*?\n\});/)[1] + ')');
(async () => { const b = await chromium.launch(); const errs = [];
  for (const [n, vp] of [['desk', { width: 1440, height: 950 }], ['tel', { width: 390, height: 844 }]]) {
  const p = await (await b.newContext({ viewport: vp, isMobile: vp.width < 800, hasTouch: vp.width < 800, deviceScaleFactor: 2 })).newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8766/'); await p.click('[data-prova]'); await p.setInputFiles('#file', ['prove/sc/sc.pdf', 'prove/pdf/conferma.pdf', 'prove/pdf/ddt.pdf']); await p.waitForFunction(() => !document.querySelector('.busy')); await p.evaluate(SEED);
  // prezzi di prova che cambiano nel tempo
  await p.evaluate(() => { const D = JSON.parse(localStorage.getItem('fo_docs')); const O = D.filter(d => d.tipo === 'ordine').sort((a, b) => a.data.localeCompare(b.data)); O.forEach((o, i) => o.righe.forEach(r => { if (!r.importo) return; const f = 1 + (i * .013) * (r.cod.endsWith('4') ? 1 : -.4); r.importo = +(r.importo * f).toFixed(2); r.prezzo = +(r.prezzo * (i > 4 ? 1.02 : 1)).toFixed(2); })); localStorage.setItem('fo_docs', JSON.stringify(D)); });
  await p.reload(); await p.waitForTimeout(1500);
  await p.click('.nav-tab[data-tab="lst"]'); await p.waitForTimeout(1500); await p.screenshot({ path: `prove/ls-${n}-1.png`, fullPage: n === 'desk' });
  await p.click('.lt tbody tr'); await p.waitForTimeout(1600);
  const pt = await p.$('.lch-svg .pt:last-of-type .hit'); if (pt && n === 'desk') { await pt.hover(); await p.waitForTimeout(300); }
  await p.screenshot({ path: `prove/ls-${n}-2.png`, fullPage: true });
  await p.fill('.lsog input', '1'); await p.click('.lsog .btn.primary'); await p.waitForTimeout(800);
  console.log(n, 'badge', await p.evaluate(() => document.querySelector('.nav-badge').hidden ? 0 : document.querySelector('.nav-badge').textContent), 'avvisi prodotto', await p.evaluate(() => document.querySelectorAll('.la').length), 'soglia', await p.evaluate(() => localStorage.getItem('fo_soglie')));
  await p.click('[data-lstback]'); await p.waitForTimeout(600); console.log('righe', await p.evaluate(() => document.querySelectorAll('.lt tbody tr').length)); }
  console.log('errori', errs); await b.close(); })();
