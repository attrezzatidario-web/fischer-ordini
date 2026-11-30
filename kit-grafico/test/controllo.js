/* Controllo automatico di un sito con il kit: per ogni schermo (telefono → tablet → computer) apre l'indirizzo,
   segnala elementi che escono dai bordi, errori JavaScript e misura i fotogrammi persi durante lo scorrimento.
   Uso: node controllo.js http://localhost:8766/demo.html   (serve playwright: npm i playwright) */
const { chromium } = require('playwright');
const URL = process.argv[2] || 'http://localhost:8766/demo.html';
const VPS = [[360, 740], [390, 844], [430, 932], [768, 1024], [1024, 768], [1440, 900]];
(async () => { const b = await chromium.launch(); let bad = 0;
  for (const [w, h] of VPS) {
    const p = await (await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 1100, hasTouch: w < 1100 })).newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(() => { window.__f = []; let l = performance.now(); const t = n => { __f.push(n - l); l = n; requestAnimationFrame(t); }; requestAnimationFrame(t); });
    await p.goto(URL); await p.waitForTimeout(2500);
    const out = await p.evaluate(() => { const W = document.documentElement.clientWidth, r = []; if (document.documentElement.scrollWidth > W + 1) r.push('pagina larga ' + document.documentElement.scrollWidth + 'px');
      document.querySelectorAll('body *').forEach(e => { const q = e.getBoundingClientRect(); if (!q.width || getComputedStyle(e).position === 'fixed') return; let a = e.parentElement; while (a && a !== document.body) { if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(a).overflowX)) return; a = a.parentElement; }
        if (q.right > W + 2 || q.left < -2) r.push((typeof e.className === 'string' && e.className || e.tagName) + ' ' + Math.round(q.left) + '→' + Math.round(q.right)); }); return [...new Set(r)].slice(0, 6); });
    await p.evaluate(() => window.__f = []); for (let i = 0; i < 25; i++) { await p.mouse.wheel(0, 100); await p.waitForTimeout(40); } await p.waitForTimeout(500);
    const fr = await p.evaluate(() => { const f = __f.slice(1); return `${f.filter(x => x > 25).length} fotogrammi persi su ${f.length}`; });
    if (out.length || errs.length) bad++;
    console.log(`${w}×${h}`.padEnd(10), out.length ? 'FUORI BORDO: ' + out.join(' | ') : 'bordi ok', '·', fr, errs.length ? '· ERRORI: ' + errs.join(' | ') : '');
    await p.screenshot({ path: `controllo-${w}.png` }); await p.context().close();
  }
  console.log(bad ? `\n${bad} schermi con problemi` : '\nTutto a posto su tutti gli schermi'); await b.close(); })();
