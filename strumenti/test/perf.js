const { chromium } = require('playwright');
const SEED = () => {
  const D = JSON.parse(localStorage.getItem('fo_docs')), base = D.find(d => d.tipo === 'ordine'), out = [...D];
  const mk = (num, pz, prov, stato, data, del, extra = {}) => { const o = JSON.parse(JSON.stringify(base)); Object.assign(o, { id: 'o' + num, num, pz, data, stato, dest: { ...o.dest, citta: pz, prov, mag: pz }, mov: [{ d: data, st: 'confermato', n: "Conferma d'ordine caricata" }], track: '', ...extra }); o.righe = o.righe.map(r => ({ ...r, consegna: del })); o.imponibile = 600 + (num % 9) * 260; return o; };
  const tr = eta => ({ track: 'https://view.shippeo.com/road/orderPublic/X/overview', trk: { eta, etaTipo: 'stimata', auto: { fonte: 'Shippeo', carr: 'BRT', ref: '1', agg: new Date().toISOString() }, ev: [{ id: 'a1', src: 'auto', st: 'caricato', d: '2026-11-24', luogo: 'Fischer Padova' }] } });
  [['Rimini','RN','consegnato','2026-10-12','2026-10-20'],['Pisa','PI','spedito','2026-11-20','2026-12-03'],['Venezia','VE','spedito','2026-11-06','2026-12-02'],['Bologna','BO','confermato','2026-11-25','2026-12-04'],['Pescara','PE','confermato','2026-10-26','2026-12-05'],['Gorgonzola','MI','spedito','2026-10-02','2026-12-03']].forEach((x, i) =>
    out.push(mk(221990001 + i, x[0], x[1], x[2], x[3], x[4], x[2] === 'spedito' ? tr(x[4]) : {})));
  localStorage.setItem('fo_docs', JSON.stringify(out));
};
(async () => {
  const label = process.argv[2] || 'misura';
  const b = await chromium.launch({ args: ['--enable-gpu-rasterization'] });
  const res = [];
  for (const [name, vp, thr] of [['desktop', { width: 1600, height: 900 }, 1], ['desktop lento x4', { width: 1600, height: 900 }, 4], ['telefono lento x4', { width: 390, height: 844 }, 4]]) {
    const ctx = await b.newContext({ viewport: vp, isMobile: vp.width < 800, hasTouch: vp.width < 800 });
    const p = await ctx.newPage();
    await p.goto('http://localhost:8766/'); await p.click('[data-prova]');
    await p.setInputFiles('#file', ['prove/sc/sc.pdf', 'prove/pdf/conferma.pdf', 'prove/pdf/ddt.pdf']); await p.waitForFunction(() => !document.querySelector('.busy'));
    await p.evaluate(SEED);
    const cdp = await ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: thr });
    await p.addInitScript(() => { window.__f = []; let l = performance.now(); const tick = t => { window.__f.push(t - l); l = t; requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
    await p.reload(); await p.waitForTimeout(3500);
    const take = async () => p.evaluate(() => { const f = window.__f.slice(2); window.__f = []; const j = f.filter(x => x > 25).length, w = Math.max(...f); return { frames: f.length, scatti: j, peggiore: Math.round(w), media: Math.round(f.reduce((a, b) => a + b, 0) / f.length * 10) / 10 }; });
    const load = await take();
    for (let i = 0; i < 30; i++) { await p.mouse.wheel(0, 90); await p.waitForTimeout(40); }
    await p.waitForTimeout(1500); const scroll = await take();
    await p.waitForTimeout(3000); const idle = await take();
    await p.evaluate(() => scrollTo(0, 0)); await p.click('.nav-tab[data-tab="ord"]'); await p.waitForTimeout(1200); await p.click('.nav-tab[data-tab="pan"]'); await p.waitForTimeout(2500); const nav = await take();
    res.push({ name, load, scroll, idle, nav }); await ctx.close();
  }
  console.log(`== ${label}`); res.forEach(r => console.log(r.name.padEnd(18), ['load', 'scroll', 'idle', 'nav'].map(k => `${k}: ${r[k].scatti} scatti / peggiore ${r[k].peggiore}ms / media ${r[k].media}ms`).join(' | ')));
  await b.close();
})();
