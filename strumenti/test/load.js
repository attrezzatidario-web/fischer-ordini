const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } }); const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  // prendo documenti veri dalla modalità prova
  await p.goto('http://localhost:8766/'); await p.click('[data-prova]');
  await p.setInputFiles('#file', ['prove/sc/sc.pdf', 'prove/pdf/conferma.pdf', 'prove/pdf/ddt.pdf']); await p.waitForFunction(() => !document.querySelector('.busy'));
  let sheet = await p.evaluate(() => JSON.parse(localStorage.getItem('fo_docs')));
  console.log('documenti nel foglio simulato', sheet.length);
  let fail = 0, slow = 0, calls = [];
  await p.route(/script\.google\.com/, async r => {
    const q = JSON.parse(r.request().postData()); calls.push(q.action);
    if (q.action === 'list') { if (fail > 0) { fail--; return r.fulfill({ status: 200, contentType: 'text/html', body: '<html>Errore momentaneo</html>' }); } const snap = JSON.stringify({ ok: true, docs: sheet }); if (slow) await new Promise(x => setTimeout(x, slow)); return r.fulfill({ status: 200, contentType: 'application/json', body: snap }); }
    if (q.action === 'save') { q.docs.forEach(d => { const x = JSON.parse(d.dati); sheet = sheet.filter(y => y.id !== x.id).concat([x]); }); return r.fulfill({ body: '{"ok":true}', contentType: 'application/json' }); }
    if (q.action === 'aggiorna') { await new Promise(x => setTimeout(x, 300)); return r.fulfill({ body: '{"ok":true,"n":0}', contentType: 'application/json' }); }
    r.fulfill({ body: '{"ok":true}', contentType: 'application/json' });
  });
  await p.evaluate(() => { localStorage.setItem('fo_cfg', JSON.stringify({ url: 'https://script.google.com/macros/s/X/exec', key: 'codice-prova-123' })); localStorage.removeItem('fo_docs'); });
  const count = () => p.evaluate(() => window.FO ? FO.docs().size : -1).catch(() => -2);
  // 1) due errori di fila poi risposta: deve caricare tutto da solo
  fail = 2; await p.reload(); await p.waitForTimeout(6500); console.log('1) dopo 2 errori momentanei:', await count(), 'chiamate', calls.join(','));
  // 2) apertura con copia salvata + foglio lentissimo: subito i dati
  calls = []; slow = 4000; await p.reload(); await p.waitForTimeout(900); console.log('2) apertura con foglio lento, dopo 0,9 s:', await count());
  // 3) salvataggio durante un elenco lento: il nuovo documento non deve sparire
  await p.waitForTimeout(5000); slow = 3000;
  const before = await count();
  await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await p.evaluate(() => { const d = [...FO.docs().values()][0]; window.__nd = { ...JSON.parse(JSON.stringify(d)), id: 'nuovo1', num: '999' }; });
  // forzo un elenco lento e intanto salvo un documento nuovo
  const n3 = await p.evaluate(async () => { const r = FO.reload(true); await new Promise(x => setTimeout(x, 300)); await FO.save([window.__nd]); await r; return FO.docs().has('nuovo1') + ' / ' + FO.docs().size; });
  console.log('3) documento salvato mentre arrivava un elenco vecchio, presente / totale:', n3, '(prima', before + ')');
  console.log('errori pagina', errs);
  await b.close();
})();
