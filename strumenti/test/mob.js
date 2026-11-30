const { chromium } = require('playwright'); const fs = require('fs');
const SEED = eval('(' + fs.readFileSync('strumenti/test/perf.js', 'utf8').match(/const SEED = (\(\) => \{[\s\S]*?\n\});/)[1] + ')');
const VPS = [['tel360', 360, 740], ['tel390', 390, 844], ['tel430', 430, 932], ['tab768', 768, 1024], ['tab1024', 1024, 768], ['tab1180', 1180, 820]];
(async () => { const b = await chromium.launch(); const errs = [], issues = [];
  for (const [n, w, h] of VPS) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 1100, hasTouch: true, deviceScaleFactor: 2 }); const p = await ctx.newPage(); p.on('pageerror', e => errs.push(n + ': ' + e.message));
    await p.goto('http://localhost:8766/'); await p.click('[data-prova]'); await p.setInputFiles('#file', ['prove/sc/sc.pdf', 'prove/pdf/conferma.pdf', 'prove/pdf/ddt.pdf']); await p.waitForFunction(() => !document.querySelector('.busy'));
    await p.evaluate(SEED); await p.evaluate(() => { const D = JSON.parse(localStorage.getItem('fo_docs')); const dd = D.find(x => x.tipo === 'ddt'); dd.track = 'https://view.shippeo.com/road/orderPublic/X/overview'; localStorage.setItem('fo_docs', JSON.stringify(D)); });
    await p.reload(); await p.waitForTimeout(1500);
    const over = async tag => { await p.waitForTimeout(900); const r = await p.evaluate(() => { const W = document.documentElement.clientWidth, bad = []; if (document.documentElement.scrollWidth > W + 1) bad.push('pagina larga ' + document.documentElement.scrollWidth);
        document.querySelectorAll('body *').forEach(e => { const r = e.getBoundingClientRect(); if (!r.width || getComputedStyle(e).position === 'fixed') return; let a = e.parentElement, clip = false; while (a && a !== document.body) { const o = getComputedStyle(a); if (/(auto|scroll|hidden|clip)/.test(o.overflowX)) { clip = true; break; } a = a.parentElement; } if (!clip && (r.right > W + 2 || r.left < -2) && r.width < W * 3) bad.push((e.className && e.className.baseVal === undefined ? e.className : e.tagName).toString().slice(0, 30) + ' ' + Math.round(r.left) + '→' + Math.round(r.right)); });
        return [...new Set(bad)].slice(0, 5); }); if (r.length) issues.push(`${n} ${tag}: ${r.join(' | ')}`); };
    const shot = async tag => { if (n === 'tel390' || n === 'tab768') await p.screenshot({ path: `prove/m-${n}-${tag}.png` }); };
    await over('panoramica'); await shot('pan');
    await p.click('.nav-tab[data-tab="ord"]'); await over('ordini-piazzali'); await shot('ordp');
    await p.click('.pzc:not(:disabled)'); await over('ordini-elenco'); await shot('ordl');
    await p.click('.ol [data-open]'); await over('ordine'); await shot('ord');
    await p.click('.nav-tab[data-tab="ddt"]'); await p.click('.pzc:not(:disabled)'); await p.waitForTimeout(600); await p.click('.ol [data-open]'); await over('ddt'); await shot('ddt');
    await p.click('[data-mail]'); await over('mail'); await shot('mail'); await p.click('[data-mset]'); await over('mail-impostazioni'); await shot('mset'); await p.click('.mailset [data-x]');
    await p.click('.nav-tab[data-tab="lst"]'); await over('listino'); await shot('lst');
    await p.click('.lt tbody tr'); await over('prodotto'); await shot('prod');
    await p.click('#mode'); await over('collegamento'); await shot('setup'); await p.keyboard.press('Escape'); await p.evaluate(() => document.querySelectorAll('.dlg').forEach(d => d.remove()));
    await ctx.close();
  }
  console.log(issues.join('\n') || 'nessun elemento fuori dai bordi'); console.log('errori', errs); await b.close(); })();
