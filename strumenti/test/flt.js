const { chromium } = require('playwright'); const fs = require('fs');
const SEED = eval('(' + fs.readFileSync('strumenti/test/perf.js', 'utf8').match(/const SEED = (\(\) => \{[\s\S]*?\n\});/)[1] + ')');
(async () => { const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 1400, height: 900 } })).newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8766/'); await p.click('[data-prova]'); await p.setInputFiles('#file', ['prove/sc/sc.pdf', 'prove/pdf/conferma.pdf', 'prove/pdf/ddt.pdf']); await p.waitForFunction(() => !document.querySelector('.busy')); await p.evaluate(SEED); await p.reload(); await p.waitForTimeout(2500);
  const rows = () => p.evaluate(() => document.querySelectorAll('.ol > .or').length);
  await p.click('.mr'); await p.waitForTimeout(700); console.log('dopo clic su piazzale: righe', await rows(), 'barra:', await p.evaluate(() => document.querySelector('.fbar')?.innerText));
  await p.click('.nav-tab[data-tab="ddt"]'); await p.waitForTimeout(700); const d = await rows(); await p.click('.nav-tab[data-tab="ord"]'); await p.waitForTimeout(700);
  console.log('dopo pulsanti in alto: DDT', d, 'ordini', await rows(), 'errori', errs); await b.close(); })();
