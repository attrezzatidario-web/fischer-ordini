/* Listino: tutti i prodotti acquistati (dalle conferme d'ordine caricate), prezzo netto, andamento e avvisi.
   I prezzi NON stanno nel codice: vengono calcolati al momento dai documenti nel Google Foglio. */
(() => {
  'use strict';
  let H = null, SOGLIE = null, loadingS = null;
  const LSK = 'fo_soglie';
  const pf = (c, z) => window.FFOTO ? FFOTO.tag(c, z) : '';

  // ---------- dati ----------
  function purchases() {
    const out = [];
    H.orders().filter(o => o.stato !== 'annullato').forEach(o => (o.righe || []).forEach(r => {
      if (!r.cod || !(r.q > 0)) return;
      const per = +r.per || 1, sc = +r.sconto || 0, test = +o.scontoPct || 0;
      const unit = (r.importo ? r.importo / r.q : (+r.prezzo || 0) / per * (1 - sc / 100)) * (1 - test / 100);
      if (!(unit > 0)) return;
      out.push({ cod: String(r.cod), desc: r.desc || '', d: o.data || '', num: o.num, oid: o.id, pz: H.pzName(o), q: r.q, um: r.um || 'PZ', per, gross: +r.prezzo || 0, sc, scTxt: r.scontoTxt || (sc ? `${H.num(sc, 2)}%` : ''), test, unit, spend: unit * r.q, umP: r.umPrezzo || r.um || 'PZ' });
    }));
    return out.sort((a, b) => (a.d || '').localeCompare(b.d || '') || String(a.num).localeCompare(String(b.num)));
  }
  const pct = (a, b) => b ? (a - b) / b * 100 : 0;
  function products() {
    const P = new Map();
    purchases().forEach(x => { const p = P.get(x.cod) || { cod: x.cod, desc: x.desc, L: [] }; p.L.push(x); if (x.desc) p.desc = x.desc; P.set(x.cod, p); });
    const S = soglie();
    return [...P.values()].map(p => {
      const L = p.L, last = L[L.length - 1], prev = L.length > 1 ? L[L.length - 2] : null, per = last.per;
      const price = u => u * per, prices = L.map(x => x.unit);
      const avgPrev = L.length > 1 ? prices.slice(0, -1).reduce((a, b) => a + b, 0) / (L.length - 1) : 0;
      const st = { ...p, last, prev, per, umP: last.umP, now: price(last.unit), before: prev ? price(prev.unit) : 0, ch: prev ? pct(last.unit, prev.unit) : 0,
        min: price(Math.min(...prices)), max: price(Math.max(...prices)), avg: price(prices.reduce((a, b) => a + b, 0) / prices.length),
        q: L.reduce((a, x) => a + x.q, 0), spend: L.reduce((a, x) => a + x.spend, 0), n: new Set(L.map(x => x.oid)).size, pz: [...new Set(L.map(x => x.pz))], soglia: +S[p.cod] || 0 };
      const A = [];
      if (st.soglia && st.now > st.soglia) A.push({ l: 'bad', t: `Prezzo sopra la tua soglia di ${H.eur(st.soglia)}: ora ${H.eur(st.now)}` });
      if (prev && st.ch >= .5) A.push({ l: st.ch >= 3 ? 'bad' : 'warn', t: `Prezzo aumentato del ${H.num(st.ch, 1)}% (da ${H.eur(st.before)} a ${H.eur(st.now)})` });
      if (prev && st.ch <= -.5) A.push({ l: 'good', t: `Prezzo sceso del ${H.num(-st.ch, 1)}% (da ${H.eur(st.before)} a ${H.eur(st.now)})` });
      if (prev && last.sc + .01 < prev.sc) A.push({ l: 'warn', t: `Sconto ridotto: da ${prev.scTxt || H.num(prev.sc, 2) + '%'} a ${last.scTxt || H.num(last.sc, 2) + '%'}` });
      if (prev && prev.gross && last.gross && Math.abs(pct(last.gross / last.per, prev.gross / prev.per)) >= .5) A.push({ l: 'info', t: `Listino Fischer cambiato: da ${H.eur(prev.gross / prev.per * per)} a ${H.eur(last.gross / last.per * per)} lordi` });
      if (L.length > 2 && avgPrev && pct(last.unit, avgPrev) >= 3 && !(prev && st.ch >= .5)) A.push({ l: 'warn', t: `Ultimo prezzo ${H.num(pct(last.unit, avgPrev), 1)}% sopra la media degli acquisti precedenti` });
      if (L.length === 1 && last.d && (Date.now() - new Date(last.d + 'T12:00:00')) / 864e5 < 45) A.push({ l: 'info', t: 'Prodotto nuovo: primo acquisto' });
      st.A = A; st.lvl = A.some(a => a.l === 'bad') ? 'bad' : A.some(a => a.l === 'warn') ? 'warn' : A.some(a => a.l === 'good') ? 'good' : A.length ? 'info' : '';
      return st;
    });
  }

  // ---------- soglie per prodotto (avvisami se il prezzo supera…) ----------
  function soglie() { return SOGLIE || {}; }
  async function loadSoglie() {
    if (SOGLIE) return SOGLIE; if (loadingS) return loadingS;
    loadingS = (async () => {
      let s = {};
      try { s = JSON.parse(localStorage.getItem(LSK) || '{}'); } catch { }
      if (H.mode() === 'google') { try { const c = (await H.post('config')).cfg || {}; if (c.soglie) s = JSON.parse(c.soglie); } catch { } }
      SOGLIE = s; return s;
    })();
    return loadingS;
  }
  async function saveSoglia(cod, v) {
    const s = { ...soglie() }; if (v > 0) s[cod] = v; else delete s[cod];
    try { localStorage.setItem(LSK, JSON.stringify(s)); } catch { }
    if (H.mode() === 'google') { try { await H.post('salvasoglie', { soglie: JSON.stringify(s) }); } catch (e) { SOGLIE = s; throw e; } }
    SOGLIE = s;
  }

  // ---------- grafica ----------
  const esc = s => H.esc(s);
  // curva morbida che non «sfora» mai (monotona: niente picchi finti tra un punto e l'altro)
  const smooth = P => {
    const f = q => q[0].toFixed(1) + ' ' + q[1].toFixed(1);
    if (P.length < 3) return P.map((q, i) => (i ? 'L' : 'M') + f(q)).join('');
    const n = P.length, d = [], m = [];
    for (let i = 0; i < n - 1; i++) d.push((P[i + 1][1] - P[i][1]) / ((P[i + 1][0] - P[i][0]) || 1));
    m[0] = d[0]; m[n - 1] = d[n - 2];
    for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
    for (let i = 0; i < n - 1; i++) { if (!d[i]) { m[i] = m[i + 1] = 0; continue; } const a = m[i] / d[i], b = m[i + 1] / d[i], t = a * a + b * b; if (t > 9) { const k = 3 / Math.sqrt(t); m[i] = k * a * d[i]; m[i + 1] = k * b * d[i]; } }
    let s = 'M' + f(P[0]);
    for (let i = 0; i < n - 1; i++) { const dx = (P[i + 1][0] - P[i][0]) / 3; s += `C${f([P[i][0] + dx, P[i][1] + m[i] * dx])} ${f([P[i + 1][0] - dx, P[i + 1][1] - m[i + 1] * dx])} ${f(P[i + 1])}`; }
    return s;
  };
  // mini-grafico del listino: scala con un minimo del ±4% (un centesimo di differenza non diventa una montagna),
  // colore secondo l'andamento complessivo, linea che si disegna, area che sale, punto finale con un'onda
  const spark = (L, per, w = 132, h = 34) => {
    const v = L.map(x => x.unit * per);
    if (v.length < 2) return `<svg class="lsp one" viewBox="0 0 ${w} ${h}" aria-hidden="true"><line class="base" x1="6" x2="${w - 8}" y1="${h / 2}" y2="${h / 2}"/><circle class="halo" cx="${w - 8}" cy="${h / 2}" r="6"/><circle class="end" cx="${w - 8}" cy="${h / 2}" r="3.2"/><text x="6" y="${h / 2 - 6}">primo acquisto</text></svg>`;
    const mn = Math.min(...v), mx = Math.max(...v), avg = v.reduce((a, b) => a + b, 0) / v.length, rg = Math.max(mx - mn, avg * .08), mid = (mx + mn) / 2;
    const top = 5, bot = h - 5, Y = y => bot - ((y - (mid - rg / 2)) / rg) * (bot - top);
    const P = v.map((y, i) => [6 + i / (v.length - 1) * (w - 14), Y(y)]), d = smooth(P), e = P[P.length - 1];
    const tr = (v[v.length - 1] - v[0]) / v[0] * 100, cls = tr >= .5 ? 'up' : tr <= -.5 ? 'dn' : 'eq';
    const tip = `${H.eur(v[0])} → ${H.eur(v[v.length - 1])} · min ${H.eur(mn)} · max ${H.eur(mx)} · ${v.length} acquisti`;
    return `<svg class="lsp ${cls}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(tip)}"><title>${esc(tip)}</title>
      <line class="base" x1="6" x2="${w - 8}" y1="${P[0][1].toFixed(1)}" y2="${P[0][1].toFixed(1)}"/>
      <path class="ar" d="${d}L${e[0].toFixed(1)} ${h}L${P[0][0].toFixed(1)} ${h}Z" fill="url(#lsg-${cls})"/>
      <path class="ln" d="${d}" pathLength="1"/>
      <circle class="halo" cx="${e[0].toFixed(1)}" cy="${e[1].toFixed(1)}" r="6"/><circle class="end" cx="${e[0].toFixed(1)}" cy="${e[1].toFixed(1)}" r="3.2"/></svg>`;
  };
  const sparkDefs = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${[['up', '#e0483c'], ['dn', '#1f9d6b'], ['eq', '#5f7391']].map(([k, c]) => `<linearGradient id="lsg-${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}" stop-opacity=".26"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient>`).join('')}</defs></svg>`;
  const chip = p => !p.prev ? '<span class="lch">—</span>' : Math.abs(p.ch) < .05 ? '<span class="lch eq">= invariato</span>' : `<span class="lch ${p.ch > 0 ? 'up' : 'dn'}">${p.ch > 0 ? '▲' : '▼'} ${H.num(Math.abs(p.ch), 1)}%</span>`;
  const unitLbl = p => `€ / ${p.per > 1 ? H.num(p.per) + ' ' : ''}${esc(String(p.umP || 'pz').toLowerCase())}`;

  function head(prod) {
    if (prod) { const p = products().find(x => x.cod === prod); return `<section class="phead"><p class="eyebrow">Listino · codice ${esc(prod)}</p><h1>${H.words(p ? p.desc || prod : prod)}</h1><p class="psub">${p ? `${H.num(p.n)} ${p.n === 1 ? 'acquisto' : 'acquisti'} · ultimo il ${esc(H.dt(p.last.d))}` : ''}</p></section>`; }
    const P = products(), a = P.filter(p => p.lvl === 'bad' || p.lvl === 'warn').length;
    return `<section class="phead"><p class="eyebrow">Prezzi pagati a Fischer</p><h1>${H.words('Listino prodotti')}</h1><p class="psub">${H.num(P.length)} ${P.length === 1 ? 'prodotto' : 'prodotti'} acquistati · ${a ? `${H.num(a)} da controllare` : 'nessun avviso importante'}</p></section>`;
  }

  function view(V) {
    loadSoglie().then(s => { if (s !== null && V.tab === 'lst' && !V.__lstS) { V.__lstS = 1; H.rerender(); } });
    const all = products();
    if (!all.length) return `<div class="card"><div class="empty" style="padding:44px 10px"><b style="font-size:16px;color:var(--ink)">Nessun prodotto ancora</b><br>Il listino si crea da solo dalle conferme d'ordine caricate.</div></div>`;
    const q = (V.q || '').toLowerCase().trim();
    const P = all.filter(p => !q || (p.cod + ' ' + p.desc).toLowerCase().includes(q));
    const k = V.lsort || 'spend', dir = V.ldir || -1;
    const val = { cod: p => p.cod, desc: p => p.desc, now: p => p.now, ch: p => p.prev ? p.ch : -1e9, q: p => p.q, spend: p => p.spend, d: p => p.last.d, a: p => ({ bad: 4, warn: 3, good: 1, info: 2, '': 0 })[p.lvl] };
    P.sort((a, b) => { const x = val[k](a), y = val[k](b); return (typeof x === 'string' ? x.localeCompare(y, 'it') : x - y) * dir; });
    const A = all.flatMap(p => p.A.map(a => ({ ...a, p }))).sort((a, b) => ({ bad: 0, warn: 1, info: 2, good: 3 })[a.l] - ({ bad: 0, warn: 1, info: 2, good: 3 })[b.l]);
    const spend = all.reduce((s, p) => s + p.spend, 0), up = all.filter(p => p.prev && p.ch >= .5).length, dn = all.filter(p => p.prev && p.ch <= -.5).length;
    const th = (key, l, cls = '') => `<th class="${cls}"><button type="button" data-lsort="${key}" class="${k === key ? 'on ' + (dir > 0 ? 'asc' : 'desc') : ''}">${l}</button></th>`;
    return `<div class="lkp">
        <div class="lk"><small>Prodotti acquistati</small><b>${H.num(all.length)}</b><span>${H.num(new Set(all.flatMap(p => p.L.map(x => x.oid))).size)} conferme d'ordine</span></div>
        <div class="lk"><small>Spesa totale</small><b>${H.eur(spend)}</b><span>al netto degli sconti, IVA esclusa</span></div>
        <div class="lk ${up ? 'bad' : ''}"><small>Prezzi aumentati</small><b>${H.num(up)}</b><span>rispetto all'acquisto precedente</span></div>
        <div class="lk ${dn ? 'good' : ''}"><small>Prezzi scesi</small><b>${H.num(dn)}</b><span>rispetto all'acquisto precedente</span></div></div>
      ${A.length ? `<div class="card"><div class="card-h"><h3>Avvisi sui prezzi</h3><span class="muted small">${H.num(A.length)}</span></div><div class="lal">${A.slice(0, V.lalAll ? 999 : 6).map(a => `<button type="button" class="la ${a.l}" data-prod="${esc(a.p.cod)}"><i></i>${pf(a.p.cod, false)}<span><b>${esc(a.p.desc || a.p.cod)}</b><small>${esc(a.t)}</small></span><em>${esc(a.p.cod)}</em></button>`).join('')}</div>${A.length > 6 && !V.lalAll ? '<div style="text-align:center;margin-top:10px"><button type="button" class="btn sm" data-lalall>Mostra tutti gli avvisi</button></div>' : ''}</div>` : ''}
      <div class="card"><div class="card-h"><h3>Listino</h3><span class="muted small">prezzo netto pagato · ${q ? `${H.num(P.length)} su ${H.num(all.length)}` : 'clicca un prodotto per i dettagli'}</span></div>
        <div class="lt-wrap">${sparkDefs}<table class="lt"><thead><tr>${th('desc', 'Prodotto', 'l')}${th('now', 'Ultimo prezzo')}${th('ch', 'Variazione')}<th class="c">Andamento</th>${th('d', 'Ultimo acquisto')}${th('q', 'Pezzi acquistati')}${th('spend', 'Spesa')}${th('a', 'Avvisi', 'c')}</tr></thead>
        <tbody>${P.map((p, i) => `<tr data-prod="${esc(p.cod)}" style="--n:${Math.min(i, 20)}" tabindex="0"><td class="l" data-label="Prodotto"><span class="pdc">${pf(p.cod, false)}<span><b>${esc(p.desc || p.cod)}</b><small>${esc(p.cod)} · ${p.L.length === 1 ? '1 acquisto' : H.num(p.L.length) + ' acquisti'}</small></span></span></td>
          <td data-label="Ultimo prezzo"><b class="lp">${H.eur(p.now)}</b><small>${unitLbl(p)}</small></td><td data-label="Variazione">${chip(p)}</td><td class="c" data-label="Andamento">${spark(p.L, p.per)}</td>
          <td data-label="Ultimo acquisto">${esc(H.dt(p.last.d))}<small>${esc(p.last.pz)}</small></td><td data-label="Pezzi acquistati">${H.num(p.q)}</td><td data-label="Spesa"><b>${H.eur(p.spend)}</b></td>
          <td class="c" data-label="Avvisi">${p.lvl ? `<span class="ldot ${p.lvl}" title="${esc(p.A.map(a => a.t).join(' · '))}">${p.A.length}</span>` : (p.soglia ? '<span class="lbell" title="Avviso impostato">🔔</span>' : '')}</td></tr>`).join('') || `<tr><td colspan="8" class="empty">Nessun prodotto trovato</td></tr>`}</tbody></table></div></div>`;
  }

  function detail(V) {
    loadSoglie().then(() => { if (!V.__lstS) { V.__lstS = 1; H.rerender(); } });
    const p = products().find(x => x.cod === V.prod);
    if (!p) return `<div class="card"><div class="empty">Prodotto non trovato</div></div>`;
    const L = p.L, per = p.per, W = Math.round(Math.max(340, Math.min(1400, (document.querySelector('#app') || document.body).clientWidth - 80))), Hh = W < 600 ? 220 : 280, pad = { l: 70, r: 22, t: 26, b: 34 };
    const v = L.map(x => x.unit * per), lo = Math.min(...v, p.soglia || Infinity), hi = Math.max(...v, p.soglia || 0), rg = (hi - lo) || hi * .04 || 1, y0 = lo - rg * .25, y1 = hi + rg * .25;
    const tms = L.map(x => +new Date((x.d || '1970-01-01') + 'T12:00:00')), t0 = Math.min(...tms), t1 = Math.max(...tms), span = t1 - t0;
    const X = i => L.length === 1 ? (pad.l + W - pad.r) / 2 : pad.l + (span ? (tms[i] - t0) / span : i / (L.length - 1)) * (W - pad.l - pad.r);
    const Y = y => pad.t + (1 - (y - y0) / (y1 - y0)) * (Hh - pad.t - pad.b);
    const pts = v.map((y, i) => [X(i), Y(y)]), dPath = smooth(pts);
    const ticks = [0, 1, 2, 3].map(i => y0 + (y1 - y0) * i / 3);
    const chart = `<svg class="lch-svg" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Andamento del prezzo netto">
      <defs><linearGradient id="lcg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#14917f" stop-opacity=".22"/><stop offset="1" stop-color="#14917f" stop-opacity="0"/></linearGradient></defs>
      ${ticks.map(t => `<g class="gy"><line x1="${pad.l}" x2="${W - pad.r}" y1="${Y(t).toFixed(1)}" y2="${Y(t).toFixed(1)}"/><text x="${pad.l - 10}" y="${Y(t).toFixed(1)}">${esc(H.eur(t))}</text></g>`).join('')}
      ${p.soglia ? `<g class="sog"><line x1="${pad.l}" x2="${W - pad.r}" y1="${Y(p.soglia).toFixed(1)}" y2="${Y(p.soglia).toFixed(1)}"/><text x="${W - pad.r}" y="${(Y(p.soglia) - 6).toFixed(1)}">soglia ${esc(H.eur(p.soglia))}</text></g>` : ''}
      ${L.length > 1 ? `<path class="ar" d="${dPath}L${pts[pts.length - 1][0].toFixed(1)} ${Hh - pad.b}L${pts[0][0].toFixed(1)} ${Hh - pad.b}Z"/><path class="ln" d="${dPath}" pathLength="1"/>` : ''}
      ${pts.map((q, i) => `<g class="pt" style="--i:${i}" data-i="${i}"><circle class="hit" cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="14"/><circle class="dot" cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="5"/></g>`).join('')}
      ${L.map((x, i) => i === 0 || i === L.length - 1 || L.length <= 6 ? `<text class="gx" x="${X(i).toFixed(1)}" y="${Hh - 10}">${esc(H.dt(x.d))}</text>` : '').join('')}
    </svg>`;
    const stat = (l, val, sub = '', cls = '') => `<div class="lk ${cls}"><small>${l}</small><b>${val}</b><span>${sub}</span></div>`;
    const tipData = esc(JSON.stringify(L.map(x => [H.dt(x.d), x.num, x.pz, H.eur(x.unit * per), H.num(x.q)])));
    return `<nav class="crumbs" aria-label="Percorso"><button type="button" data-lstback>Listino</button><i>›</i><b>${esc(p.desc || p.cod)}</b></nav>
      ${window.FFOTO ? FFOTO.hero(p.cod) : ''}
      <div class="lkp">${stat('Ultimo prezzo netto', H.eur(p.now), unitLbl(p), p.soglia && p.now > p.soglia ? 'bad' : '')}${stat('Rispetto al precedente', p.prev ? `${p.ch > 0 ? '+' : ''}${H.num(p.ch, 1)}%` : '—', p.prev ? `prima ${H.eur(p.before)}` : 'primo acquisto', p.prev ? (p.ch >= .5 ? 'bad' : p.ch <= -.5 ? 'good' : '') : '')}${stat('Media · min · max', H.eur(p.avg), `${H.eur(p.min)} · ${H.eur(p.max)}`)}${stat('Totale acquistato', H.num(p.q) + ' ' + esc(String(p.last.um).toLowerCase()), `${H.eur(p.spend)} in ${H.num(p.n)} ${p.n === 1 ? 'ordine' : 'ordini'}`)}</div>
      ${p.A.length ? `<div class="card"><div class="card-h"><h3>Avvisi</h3><span class="muted small">${H.num(p.A.length)}</span></div><div class="lal">${p.A.map(a => `<div class="la ${a.l}"><i></i><span><b>${esc(a.t)}</b></span></div>`).join('')}</div></div>` : ''}
      <div class="card"><div class="card-h"><h3>Andamento del prezzo netto</h3><span class="muted small">${unitLbl(p)} · sconti compresi, IVA esclusa</span></div>
        <div class="lchart" data-tips="${tipData}">${chart}<div class="ltip" hidden></div></div></div>
      <div class="card"><div class="card-h"><h3>Avvisami se il prezzo sale</h3><span class="muted small">${p.soglia ? 'avviso attivo' : 'nessun avviso impostato'}</span></div>
        <form class="lsog" data-sog="${esc(p.cod)}"><label class="fld"><small>Prezzo netto massimo (${unitLbl(p)})</small><input type="number" name="v" step="0.01" min="0" inputmode="decimal" value="${p.soglia ? p.soglia.toFixed(2) : ''}" placeholder="es. ${(p.now * 1.02).toFixed(2)}"></label>
        <button class="btn primary">${p.soglia ? 'Aggiorna avviso' : 'Imposta avviso'}</button>${p.soglia ? '<button type="button" class="btn sm" data-sogdel>Rimuovi</button>' : ''}<p class="muted small">Quando una nuova conferma d'ordine ha un prezzo più alto, il prodotto compare tra gli avvisi del listino e della Panoramica.</p></form></div>
      <div class="card"><div class="card-h"><h3>Acquisti</h3><span class="muted small">${H.num(L.length)}</span></div>
        <div class="lt-wrap"><table class="lt lt-acq"><thead><tr><th class="l">Data</th><th class="l">Ordine</th><th class="l">Piazzale</th><th>Quantità</th><th>Listino lordo</th><th>Sconto</th><th>Netto</th><th>Importo</th></tr></thead>
        <tbody>${L.slice().reverse().map((x, i) => `<tr data-open="${esc(x.oid)}" style="--n:${i}" tabindex="0"><td class="l" data-label="Data">${esc(H.dt(x.d))}</td><td class="l" data-label="Ordine"><b>${esc(x.num)}</b></td><td class="l" data-label="Piazzale">${esc(x.pz)}</td><td data-label="Quantità">${H.num(x.q)} ${esc(String(x.um).toLowerCase())}</td><td data-label="Listino lordo">${H.eur(x.gross / x.per * per)}</td><td data-label="Sconto">${x.scTxt ? esc(x.scTxt) : x.test ? '' : '—'}${x.test ? `<small>${x.scTxt ? '+ ' : ''}${H.num(x.test, 2)}% sul totale ordine</small>` : ''}</td><td data-label="Netto"><b>${H.eur(x.unit * per)}</b></td><td data-label="Importo">${H.eur(x.spend)}</td></tr>`).join('')}</tbody></table></div></div>`;
  }

  function after(app, V) {
    const c = app.querySelector('.lchart'); if (c) {
      const tips = JSON.parse(c.dataset.tips || '[]'), tip = c.querySelector('.ltip'), svg = c.querySelector('svg');
      const show = g => { const i = +g.dataset.i, t = tips[i]; if (!t) return; const r = g.querySelector('.dot').getBoundingClientRect(), b = c.getBoundingClientRect();
        tip.innerHTML = `<b>${esc(t[3])}</b><span>${esc(t[0])} · ordine ${esc(t[1])}</span><span>${esc(t[2])} · ${esc(t[4])} pz</span>`; tip.hidden = false;
        tip.style.transform = `translate3d(${Math.max(8, Math.min(b.width - 190, r.left - b.left - 90)).toFixed(0)}px, ${(r.top - b.top - 92).toFixed(0)}px, 0)`; svg.querySelectorAll('.pt.on').forEach(x => x.classList.remove('on')); g.classList.add('on'); };
      svg.addEventListener('pointerover', e => { const g = e.target.closest('.pt'); if (g) show(g); });
      svg.addEventListener('pointerleave', () => { tip.hidden = true; svg.querySelectorAll('.pt.on').forEach(x => x.classList.remove('on')); });
      svg.addEventListener('click', e => { const g = e.target.closest('.pt'); if (g) show(g); });
    }
    const f = app.querySelector('.lsog'); if (f) {
      f.addEventListener('submit', async e => { e.preventDefault(); const v = +String(f.v.value).replace(',', '.'); if (!(v > 0)) return H.toast('Scrivi un prezzo valido'); try { H.busy('Salvo l\'avviso…'); await saveSoglia(f.dataset.sog, v); H.toast('Avviso salvato'); } catch (er) { H.toast('Avviso salvato solo in questo browser: ' + er.message); } finally { H.busy(); H.rerender(); } });
      const del = f.querySelector('[data-sogdel]'); if (del) del.addEventListener('click', async () => { try { H.busy('Rimuovo l\'avviso…'); await saveSoglia(f.dataset.sog, 0); H.toast('Avviso rimosso'); } catch (er) { H.toast('Rimosso solo in questo browser: ' + er.message); } finally { H.busy(); H.rerender(); } });
    }
  }

  // avvisi per la Panoramica
  const alerts = () => { try { return products().filter(p => p.lvl === 'bad' || p.lvl === 'warn'); } catch { return []; } };
  window.FLST = { use: h => { H = h; }, head, view, detail, after, alerts, products };
})();
