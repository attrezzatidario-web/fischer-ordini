/* Panoramica: intestazione, numeri chiave, mappa d'Italia con piazzali e spedizioni, grafici, attività.
   Uso: FPAN.html(H) → HTML; FPAN.after(root, anim) dopo il disegno (animazioni, mappa interattiva).
   H = funzioni e dati passati da app.js. */
(() => {
  'use strict';
  // regioni italiane (confini ISTAT via Openpolis, CC BY 4.0), già proiettate e semplificate
  const REG = __REGIONS__;
  const IT_P = { c: 0.743145, k: 35.5311, minx: 4.9079, miny: -47.0848, ox: 42.726, oy: 14 };
  const proj = ([lon, lat]) => [(lon * IT_P.c - IT_P.minx) * IT_P.k + IT_P.ox, (-lat - IT_P.miny) * IT_P.k + IT_P.oy];
  // magazzini e piazzali (stessi punti di Centro di Costo); il nome è quello del piazzale
  const GEO = {
    'torino': [7.776, 45.201, 'Volpiano (TO)', 'Piemonte'], 'gorgonzola': [9.405, 45.532, 'Gorgonzola (MI)', 'Lombardia'], 'piacenza': [9.69, 45.05, 'Piacenza', 'Emilia-Romagna'],
    'verona': [11.274, 45.396, 'San Bonifacio (VR)', 'Veneto'], 'venezia': [12.372, 45.578, "Quarto d'Altino (VE)", 'Veneto'], 'bologna': [11.272, 44.565, 'Calderara di Reno (BO)', 'Emilia-Romagna'],
    'ravenna': [12.143, 44.405, 'Fornace Zarattini (RA)', 'Emilia-Romagna'], 'rimini': [12.53, 43.948, 'Taverna di Monte Colombo (RN)', 'Emilia-Romagna'], 'pisa': [10.43, 43.687, 'Ospedaletto (PI)', 'Toscana'],
    'corropoli': [13.839, 42.827, 'Corropoli (TE)', 'Abruzzo'], 'pescara': [14.059, 42.518, "Città Sant'Angelo (PE)", 'Abruzzo'], 'san cesareo': [12.80, 41.82, 'San Cesareo (RM)', 'Lazio'],
    'ferentino': [13.25, 41.69, 'Ferentino (FR)', 'Lazio'], 'roma': [12.612, 41.857, 'Roma', 'Lazio']
  };
  const ORIGIN = [11.934, 45.388];   // Fischer, Padova
  const key = s => String(s || '').toLowerCase().replace(/^(magazzino|piazzale)\s+/, '').replace(/\s*\([a-z]{2}\)\s*$/, '').trim();

  const MESI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
  const ICO = {
    box: '<path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z"/><path d="M3 7.5 12 12l9-4.5M12 12v9"/>',
    truck: '<path d="M2 6h11v9H2zM13 9h4l3 3v3h-7"/><circle cx="6" cy="17" r="2"/><circle cx="16.5" cy="17" r="2"/>',
    split: '<path d="M4 12h16M12 4v16" opacity=".35"/><circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" stroke="none"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1"/><path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1"/>',
    doc: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
    ok: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
    euro: '<path d="M17 6.5A6.5 6.5 0 1 0 17 17.5"/><path d="M5 10.5h8M5 13.5h8"/>'
  };
  const ico = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICO[k]}</svg>`;

  function html(H) {
    const { esc, num, eur, dt, today } = H, O = H.orders(), D = H.ddts(), act = O.filter(H.open);
    const now = new Date(), hh = now.getHours(), saluto = hh < 13 ? 'Buongiorno' : hh < 18 ? 'Buon pomeriggio' : 'Buonasera';
    const dataLunga = now.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const viaggio = [...D.filter(d => H.tkIdx(d) < 4 && (!H.ordOf(d) || H.open(H.ordOf(d)))), ...act.filter(o => !H.ddtsOf(o).length && o.track && H.tkIdx(o) < 4)];
    const lt = act.filter(H.late), part = act.filter(o => H.shipSt(o) === 'parte'), dx = D.filter(d => !H.ordOf(d));
    const notrk = D.filter(d => !d.track && H.tkIdx(d) < 4 && (!H.ordOf(d) || H.open(H.ordOf(d))));
    const impAperto = act.reduce((s, o) => s + (o.imponibile || 0), 0);
    const pzArrivo = act.reduce((s, o) => s + H.shortOf(o, H.shipped(o)).reduce((a, x) => a + x.r, 0), 0);
    const cons = O.filter(o => o.stato === 'consegnato');
    // puntualità: consegnati entro la data prevista da Fischer
    const quando = o => ((o.mov || []).filter(m => m.st === 'consegnato').pop() || {}).d || '';
    const valut = cons.filter(o => quando(o) && H.nextDel(o)), inTempo = valut.filter(o => quando(o) <= H.nextDel(o)).length;
    const punt = valut.length ? Math.round(inTempo / valut.length * 100) : null;
    const todo = [];
    act.forEach(o => H.checksO(o).filter(c => c.t === 'warn').forEach(c => todo.push({ id: o.id, h: `Ordine ${o.num} · ${H.pzName(o)}`, c })));
    D.forEach(d => H.checksD(d).filter(c => c.t === 'warn').forEach(c => todo.push({ id: d.id, h: `DDT ${d.num} · ${H.pzOfD(d)}`, c })));
    if (window.FLST) FLST.alerts().forEach(p => todo.push({ prod: p.cod, h: `Prezzo · ${p.desc || p.cod}`, c: { h: p.lvl === 'bad' ? 'In ritardo' : 'Prezzo', d: p.A[0].t } }));

    const frase = [act.length ? `<b>${num(act.length)}</b> ${act.length === 1 ? 'ordine aperto' : 'ordini aperti'}` : 'nessun ordine aperto', viaggio.length ? `<b>${num(viaggio.length)}</b> ${viaggio.length === 1 ? 'spedizione' : 'spedizioni'} in viaggio` : '', lt.length ? `<b class="t-bad">${num(lt.length)}</b> in ritardo` : '', todo.length ? `<b class="t-warn">${num(todo.length)}</b> da controllare` : 'tutto in ordine'].filter(Boolean);
    const cents = v => { const t = eur(v).replace(/\s*€$/, ''), k = t.lastIndexOf(','); return k < 0 ? esc(t) : `${esc(t.slice(0, k))}<span class="cents">${esc(t.slice(k))}</span>`; };
    const words = t => t.split(' ').map((w, i) => `<span class="word" style="--i:${i}">${esc(w)}</span>`).join(' ');
    const glance = (ic, n, l, s) => `<div class="gl-i"><span class="gl-ic">${ico(ic)}</span><span><b>${n}</b><small>${l}</small></span>${s ? `<em>${s}</em>` : ''}</div>`;
    const hero = `<section class="hero">
      <div class="hero-copy"><p class="hero-eyebrow">${esc(dataLunga.charAt(0).toUpperCase() + dataLunga.slice(1))} · ecco la situazione degli ordini Fischer</p>
        <h1>${words(saluto + '!')}</h1>
        <div class="hero-actions"><button type="button" class="btn xl white" data-up>${'<svg viewBox="0 0 24 24"><path d="M12 16V4M7 9l5-5 5 5M5 20h14"/></svg>'}Carica PDF</button><button type="button" class="btn xl white" data-paste>${ico('link')}Incolla link</button><button type="button" class="btn xl ghost-w" data-compose title="Configuratore mail: scrivi a uno, alcuni o tutti i piazzali"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m4 7 8 6 8-6"/></svg>Scrivi ai piazzali</button>
          <span class="dz-hint"><svg viewBox="0 0 24 24"><path d="M12 15V3M7 8l5-5 5 5"/><path d="M4 14v4a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-4"/></svg>oppure trascina i PDF in un punto qualsiasi della pagina</span>
        </div></div>
      <div class="hero-mid">
        <button type="button" class="hm" data-go="ord:aperti"><span class="hm-i">${ico('box')}</span><b data-count="${act.length}">${num(act.length)}</b><small>${act.length === 1 ? 'ordine aperto' : 'ordini aperti'}</small></button>
        <button type="button" class="hm" data-go="ddt:viaggio"><span class="hm-i">${ico('truck')}</span><b data-count="${viaggio.length}">${num(viaggio.length)}</b><small>in viaggio</small></button>
        <button type="button" class="hm${lt.length ? ' bad' : ''}" data-go="ord:ritardo"><span class="hm-i">${ico('clock')}</span><b data-count="${lt.length}">${num(lt.length)}</b><small>in ritardo</small></button>
        <button type="button" class="hm${todo.length ? ' warn' : ''}" data-go="ord:"><span class="hm-i">${ico('doc')}</span><b data-count="${todo.length}">${num(todo.length)}</b><small>da controllare</small></button>
      </div>
      <div class="stack"><span class="stack-layer l3"></span><span class="stack-layer l2"></span><div class="stack-card">
        <div class="stack-top"><span class="dot"></span><span>Ordini aperti · ${now.getFullYear()}</span><b>FISCHER</b></div>
        <div class="stack-val" data-cents="${impAperto}">${cents(impAperto)}<span class="cur"> €</span></div>
        <div class="stack-pill">${ico('box')}${num(pzArrivo)} pezzi in arrivo</div>
        <p class="stack-sub">${num(act.length)} ${act.length === 1 ? 'ordine aperto' : 'ordini aperti'} · puntualità ${punt == null ? '—' : punt + '%'}</p></div></div></section>`;
    // grafici delle schede: colonne settimanali oppure segmenti «quanti su quanti»
    const wkLbl = k => { const d = new Date(now); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) - (7 - k) * 7); return k === 7 ? 'questa settimana' : `sett. del ${d.getDate()} ${['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'][d.getMonth()]}`; };
    const kBars = (vals, what) => { const m = Math.max(1, ...vals), t = vals.reduce((a, b) => a + b, 0); return `<span class="kp-viz kbars" aria-label="ultime 8 settimane">${vals.map((v, i) => `<i class="${i === vals.length - 1 ? 'now' : ''}${v ? '' : ' zero'}" style="--f:${v ? Math.max(.14, v / m).toFixed(2) : 0};--i:${i}" data-t="${wkLbl(i)} · ${v} ${v === 1 ? what[0] : what[1]}"></i>`).join('')}<em>${t ? `${num(t)} in 8 sett.` : 'nessuno in 8 sett.'}</em></span>`; };
    const segs = (n, tot, unit) => { const T = Math.max(tot, n), S = Math.min(T, 14) || 1, f = T ? Math.round(n / T * S) : 0; return `<span class="kp-viz segs" style="--n:${S}">${Array.from({ length: S }, (_, i) => `<i class="${i < f ? 'on' : ''}" style="--i:${i}"></i>`).join('')}<em>${T ? `${num(n)} su ${num(T)} ${unit}` : 'nessun dato'}</em></span>`; };
    const kpi = (cls, ic, l, n, s, go, viz) => `<button type="button" class="kp ${cls} rv" data-go="${go}"><span class="kp-i">${ico(ic)}</span><small>${l}</small><b data-count="${n}">${num(n)}</b><span class="kp-s">${s}</span>${viz}</button>`;
    const inCons = act.filter(o => o.stato === 'spedito');
    const dAct = D.filter(d => H.tkIdx(d) < 4 && (!H.ordOf(d) || H.open(H.ordOf(d))));
    const wkSeries = (list, field) => { const base = new Date(now); base.setHours(12, 0, 0, 0); base.setDate(base.getDate() - ((base.getDay() + 6) % 7)); const out = Array(8).fill(0); list.forEach(x => { if (!x[field]) return; const d = new Date(x[field] + 'T12:00:00'); const diff = Math.round((base - d) / 864e5); const w = 7 - Math.floor((diff + 6) / 7); if (w >= 0 && w < 8) out[w]++; }); return out; };
    const kpis = `<div class="kps">
      ${kpi('', 'box', 'Ordini aperti', act.length, `${num(O.length)} in totale`, 'ord:aperti', kBars(wkSeries(O, 'data'), ['ordine', 'ordini']))}
      ${kpi('blue', 'truck', 'In viaggio', viaggio.length, `${num(inCons.length)} ${inCons.length === 1 ? 'ordine' : 'ordini'} in consegna`, 'ddt:viaggio', kBars(wkSeries(D, 'data'), ['DDT', 'DDT']))}
      ${kpi(part.length ? 'warn' : 'good', 'split', 'Spediti in parte', part.length, part.length ? 'manca ancora merce' : 'nessuno', 'ord:parte', segs(part.length, act.length, 'aperti'))}
      ${kpi(lt.length ? 'bad' : 'good', 'clock', 'In ritardo', lt.length, lt.length ? 'oltre la data prevista' : 'tutti in tempo', 'ord:ritardo', segs(lt.length, act.length, 'aperti'))}
      ${kpi(dx.length ? 'warn' : 'good', 'doc', 'DDT senza conferma', dx.length, dx.length ? 'carica la conferma' : 'tutti collegati', 'ddt:senza', segs(dx.length, D.length, 'DDT'))}
      ${kpi(notrk.length ? 'warn' : 'good', 'link', 'Senza tracciamento', notrk.length, notrk.length ? 'incolla il link' : 'tutti con link', 'ddt:notrk', segs(notrk.length, dAct.length, 'DDT attivi'))}
    </div>`;

    // piazzali sulla mappa
    const P = new Map(), pz = n => { const k = key(n); if (!P.has(k)) P.set(k, { k, n: n || '—', a: 0, v: 0, lt: 0, pzA: 0, last: '', tot: 0, cons: 0 }); return P.get(k); };
    Object.values(H.PZ_LIST).forEach(pz);
    O.forEach(o => { const p = pz(H.pzName(o)); p.tot++; if (o.stato === 'consegnato') p.cons++; if (H.open(o)) { p.a++; p.pzA += H.shortOf(o, H.shipped(o)).reduce((s, x) => s + x.r, 0); if (H.late(o)) p.lt++; } });
    D.forEach(d => { const p = pz(H.pzOfD(d)); if (String(d.data) > p.last) p.last = d.data; });
    viaggio.forEach(x => { pz(x.tipo === 'ddt' ? H.pzOfD(x) : H.pzName(x)).v++; });
    const pins = [...P.values()].map(p => ({ ...p, g: GEO[p.k] })).filter(p => p.g);
    // ---------- mappa: sagoma dell'Italia, piazzali numerati, rotte da Padova ----------
    const f1 = n => n.toFixed(1), f2 = n => n.toFixed(2);
    const order = pins.filter(p => p.tot || p.last).sort((a, b) => b.a - a.a || b.pzA - a.pzA || a.n.localeCompare(b.n, 'it'));
    const nOf = new Map(order.map((p, i) => [p.n, i + 1]));
    const pts = pins.map(p => { const [x, y] = proj(p.g); return { p, x, y, no: nOf.get(p.n) || 0, st: p.lt ? 'bad' : p.v ? 'go' : p.a ? 'open' : p.tot ? 'ok' : 'idle' }; });
    const goPts = pts.filter(q => q.p.v), waitPts = pts.filter(q => !q.p.v && q.p.a);
    let mnx = 1e9, mxx = -1e9, mny = 1e9, mxy = -1e9;
    REG.forEach(r => { const a = r.d.match(/-?\d+(?:\.\d+)?/g) || []; for (let i = 0; i + 1 < a.length; i += 2) { const x = +a[i], y = +a[i + 1]; mnx = Math.min(mnx, x); mxx = Math.max(mxx, x); mny = Math.min(mny, y); mxy = Math.max(mxy, y); } });
    const PADM = 4, VX = mnx - PADM, VY = mny - PADM, VW = mxx - mnx + 2 * PADM, VH = mxy - mny + 2 * PADM, U = VW / 300;
    const [ox, oy] = proj(ORIGIN);
    const maxPz = Math.max(1, ...pts.map(q => q.p.pzA));
    const R = q => q.p.a || q.p.v ? (4.6 + 4 * Math.sqrt(q.p.pzA / maxPz)) * U : q.p.tot ? 3.2 * U : 2.4 * U;
    const curve = (x, y) => { const dx = x - ox, dy = y - oy, L = Math.hypot(dx, dy) || 1, k = Math.min(.32, .1 + L / VW * .35) * L, sg = dx < 0 ? -1 : 1; return `M${f1(ox)} ${f1(oy)}Q${f1(ox + dx / 2 + dy / L * k * sg)} ${f1(oy + dy / 2 - dx / L * k * sg)} ${f1(x)} ${f1(y)}`; };
    const land = REG.map(r => r.d).join('');
    const near = pts.slice().sort((a, b) => Math.hypot(a.x - ox, a.y - oy) - Math.hypot(b.x - ox, b.y - oy)), dIdx = new Map(near.map((q, i) => [q.p.n, i]));
    const del = q => (.45 + dIdx.get(q.p.n) * .09);
    const stTxt = q => q.p.lt ? 'in ritardo' : q.p.v ? 'in viaggio' : q.p.a ? 'in attesa' : q.p.tot ? 'consegnato' : 'nessun ordine';
    const mapSvg = `<svg class="it2-svg" viewBox="${f1(VX)} ${f1(VY)} ${f1(VW)} ${f1(VH)}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Mappa dei piazzali e delle spedizioni da Fischer Padova">
      <defs><filter id="it2sh" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx="0" dy="${f2(3 * U)}" stdDeviation="${f2(6 * U)}" flood-color="#25406f" flood-opacity=".14"/></filter>
        <linearGradient id="it2lg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#f7f9fc"/></linearGradient></defs>
      <g class="it2-shadow"><path d="${land}" style="transform:translateY(calc(${f2(2.8 * U)}px * var(--iz, 1)))"/><path d="${land}" style="transform:translateY(calc(${f2(1.2 * U)}px * var(--iz, 1)))"/></g><g class="it2-land"><path class="it2-edge" d="${land}" style="stroke-width:calc(${f2(1.25 * U)}px * var(--iz, 1))"/><path class="it2-fill" d="${land}"/></g>
      <g class="it2-regs">${REG.map(r => `<path d="${r.d}" style="stroke-width:calc(${f2(.32 * U)}px * var(--iz, 1))"/>`).join('')}</g></svg>
    <svg class="it2-svg it2-dyn" viewBox="${f1(VX)} ${f1(VY)} ${f1(VW)} ${f1(VH)}" preserveAspectRatio="xMidYMid meet" aria-hidden="false">
      <defs><radialGradient id="it2pg" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="#5b8ad8"/><stop offset="1" stop-color="#23479a"/></radialGradient>
        <radialGradient id="it2pgg" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="#b9c7e2"/><stop offset="1" stop-color="#8195bd"/></radialGradient>
        ${pts.filter(q => q.p.tot || q.p.a).map((q, i) => `<linearGradient id="it2ag${i}" gradientUnits="userSpaceOnUse" x1="${f1(ox)}" y1="${f1(oy)}" x2="${f1(q.x)}" y2="${f1(q.y)}"><stop offset="0" stop-color="${q.p.lt ? '#e0483c' : '#2f5aa8'}" stop-opacity=".9"/><stop offset=".55" stop-color="${q.p.lt ? '#e0483c' : '#3a62b0'}" stop-opacity=".55"/><stop offset="1" stop-color="${q.p.lt ? '#e0483c' : '#2f5aa8'}" stop-opacity=".85"/></linearGradient>`).join('')}</defs>
      <g class="it2-arcs">${pts.filter(q => q.p.tot || q.p.a).map((q, i) => `<path class="it2-arc ${q.st}" data-pz="${esc(q.p.n)}" d="${curve(q.x, q.y)}" pathLength="1" style="stroke:url(#it2ag${i});--d:${f2(del(q))}s;stroke-width:calc(${f2((q.p.a ? .9 + 2 * Math.sqrt(q.p.pzA / maxPz) : .6) * U)}px * var(--iz, 1))"/>`).join('')}</g>
      <g class="it2-flow">${goPts.map((q, i) => `<circle class="it2-fl${q.p.lt ? ' bad' : ''}" r="${f2(1.5 * U)}" style="r:calc(${f2(1.5 * U)}px * var(--iz, 1))"><animateMotion dur="${(2.4 + i * .3).toFixed(2)}s" begin="${(2 + i * .35).toFixed(2)}s" repeatCount="indefinite" path="${curve(q.x, q.y).replace(/^M/, 'M')}" keyPoints="0;1" keyTimes="0;1" calcMode="spline" keySplines=".45 0 .55 1"/></circle>`).join('')}</g>
      <g class="it2-pins">${pts.slice().sort((a, b) => R(a) - R(b)).map(q => { const r = R(q); return `<g class="it2-pin ${q.st}${q.no ? '' : ' none'}" data-mpz="${esc(q.p.n)}" style="transform:translate(${f1(q.x)}px,${f1(q.y)}px) scale(var(--iz, 1))" tabindex="0" role="button" aria-label="${q.no ? q.no + '. ' : ''}${esc(q.p.n)}: ${stTxt(q)}"><g class="it2-pin-in" style="--d:${f2(del(q) + .55)}s"><circle class="it2-halo" r="${f2(r + 2.2 * U)}"/><circle class="it2-sh" cy="${f2(.7 * U)}" r="${f2(r + .9 * U)}"/><circle class="it2-dot" r="${f2(r)}" style="stroke-width:${f2(1.2 * U)}"/>${q.p.lt ? `<circle class="it2-late" cx="${f2(r * .72)}" cy="${f2(-r * .72)}" r="${f2(2 * U)}" style="stroke-width:${f2(.8 * U)}"/>` : ''}${q.no && r > 3 * U ? `<text class="it2-no" dy=".35em" style="font-size:${f2(Math.max(3.6 * U, r * 1.05))}px">${q.no}</text>` : ''}</g></g>`; }).join('')}</g>
      <g class="it2-lbls">${(() => { const fsz = 6.2 * U, boxes = [], out = [];
        boxes.push({ x: ox - 40 * U, y: oy - 9 * U, w: 40 * U, h: 18 * U });
        pts.forEach(q => boxes.push({ x: q.x - R(q) - U, y: q.y - R(q) - U, w: 2 * R(q) + 2 * U, h: 2 * R(q) + 2 * U }));
        const ov = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
        pts.slice().sort((a, b) => (b.no ? 1 : 0) - (a.no ? 1 : 0) || R(b) - R(a)).forEach(q => {
          const w = q.p.n.length * fsz * .56 + 2 * U, h = fsz * 1.25, r = R(q) + 2.4 * U;
          const cand = [[q.x + r, q.y - h / 2, 'start'], [q.x - r - w, q.y - h / 2, 'end'], [q.x - w / 2, q.y - r - h, 'middle'], [q.x - w / 2, q.y + r, 'middle'], [q.x + r * .8, q.y - r - h * .6, 'start'], [q.x - r * .8 - w, q.y - r - h * .6, 'end'], [q.x + r * .8, q.y + r * .5, 'start'], [q.x - r * .8 - w, q.y + r * .5, 'end']];
          let best = null; cand.forEach(([x, y, a], i) => { const b = { x, y, w, h }, o2 = x < VX || x + w > VX + VW || y < VY || y + h > VY + VH ? 1e6 : 0, c = boxes.reduce((t, o) => t + ov(b, o), 0) * 10 + o2 + i * .5; if (!best || c < best.c) best = { c, b, a }; });
          if (best.c > 60 * U * U && !q.no) return; boxes.push(best.b);
          const tx = best.a === 'start' ? best.b.x + U : best.a === 'end' ? best.b.x + w - U : best.b.x + w / 2;
          out.push(`<g class="it2-lw" style="transform-origin:${f1(q.x)}px ${f1(q.y)}px"><text class="it2-lbl ${q.st}" data-mpz="${esc(q.p.n)}" x="${f1(tx)}" y="${f1(best.b.y + h * .78)}" text-anchor="${best.a}" style="font-size:${f2(fsz)}px;--d:${f2(del(q) + .8)}s">${esc(q.p.n)}</text></g>`); });
        return out.join(''); })()}</g>
      <g class="it2-hq" style="transform:translate(${f1(ox)}px,${f1(oy)}px) scale(var(--iz, 1))"><circle class="it2-hq-p" r="${f2(6 * U)}"/><circle class="it2-hq-p p2" r="${f2(6 * U)}"/><circle class="it2-hq-o" r="${f2(4.4 * U)}" style="stroke-width:${f2(2.2 * U)}"/><circle class="it2-hq-c" r="${f2(1.5 * U)}"/>
        <text class="it2-hq-t" x="${f2(-7.5 * U)}" y="${f2(1.2 * U)}" style="font-size:${f2(8.5 * U)}px">PADOVA</text><text class="it2-hq-s" x="${f2(-7.5 * U)}" y="${f2(8.6 * U)}" style="font-size:${f2(5.4 * U)}px">partenza</text></g>
    </svg>`;
    const scene = `<div class="it2"><div class="it2-tilt"><div class="it2-stage">${mapSvg}</div></div>
      <div class="it2-ctl"><div class="it2-seg" role="group" aria-label="Vista"><button type="button" class="on" data-it2m="2d">2D</button><button type="button" data-it2m="3d">3D</button></div>
      <div class="it2-zb"><button type="button" data-it2z="in" aria-label="Ingrandisci">+</button><button type="button" data-it2z="out" aria-label="Riduci">−</button><button type="button" data-it2z="fit" aria-label="Inquadra tutto"><svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button></div></div>
      <div class="it2-hint">Usa + e − per lo zoom · trascina per spostarti</div></div>`;
    const mapStats = '';
    void VY; void waitPts;
    const next = act.filter(o => H.dueOf(o) && H.shipSt(o) !== 'tutto').sort((a, b) => H.dueOf(a).localeCompare(H.dueOf(b)));
    const ranking = [...P.values()].filter(p => p.tot || p.last).sort((a, b) => b.a - a.a || b.pzA - a.pzA || a.n.localeCompare(b.n, 'it'));
    const maxA = Math.max(1, ...ranking.map(p => p.pzA));
    const mapCard = `<section class="card mapc rv"><div class="card-h"><h3>Italia · piazzali e spedizioni</h3><span class="muted small">aggiornata in tempo reale</span></div>
      <div class="mapw"><div class="mapbox it2box" style="--ar:${f2(VW / VH)}">${scene}${mapStats}<div class="mtip" hidden></div><small class="mattr">Confini: ISTAT · Openpolis (CC BY 4.0)</small></div>
      <div class="mside"><div class="mside-h"><b>Piazzali</b><span>${num(ranking.length)}</span></div><div class="mrank">${ranking.length ? ranking.map(p => `<button type="button" class="mr" data-pz="${esc(p.n)}"><span class="mr-h"><b>${nOf.get(p.n) ? `<i class="mr-n">${nOf.get(p.n)}</i>` : ''}${esc(p.n)}</b>${p.lt ? '<span class="chip late">ritardo</span>' : p.v ? '<span class="chip blue">in viaggio</span>' : p.a ? '<span class="chip soon">aperti</span>' : '<span class="chip ok">ok</span>'}</span><span class="mr-s">${num(p.a)} ${p.a === 1 ? 'ordine aperto' : 'ordini aperti'} · ${num(p.pzA)} pz in arrivo${p.last ? ' · ultimo DDT ' + esc(dt(p.last)) : ''}</span><i class="mr-bar"><i style="--w:${(p.pzA / maxA * 100).toFixed(1)}%"></i></i></button>`).join('') : '<div class="empty">I piazzali compaiono quando carichi conferme e DDT</div>'}</div>
      <div class="mside-h"><b>Prossimi arrivi</b><span>${num(next.length)}</span></div><div class="arr">${next.length ? next.slice(0, 5).map((o, i) => { const due = H.dueOf(o), d = new Date(due + 'T12:00:00'), gg = Math.round((d - new Date(today() + 'T12:00:00')) / 864e5); return `<button type="button" class="ar" data-open="${esc(o.id)}" style="--i:${i}"><span class="ar-d${gg < 0 ? ' late' : gg <= 2 ? ' soon' : ''}"><b>${d.getDate()}</b><small>${d.toLocaleDateString('it-IT', { month: 'short' })}</small></span><span class="ar-t"><b>${esc(H.pzName(o))}</b><small>Ordine ${esc(o.num)} · ${num(H.shortOf(o, H.shipped(o)).reduce((s, x) => s + x.r, 0))} pz${H.etaOf(o) ? ' · data corriere' : ''}</small></span><span class="ar-c">${gg < 0 ? `<span class="chip late">${-gg} gg di ritardo</span>` : gg === 0 ? '<span class="chip soon">oggi</span>' : gg === 1 ? '<span class="chip soon">domani</span>' : `<span class="chip">tra ${gg} gg</span>`}</span></button>`; }).join('') : '<div class="empty small">Nessun ordine in arrivo</div>'}</div></div></div></section>`;

    // grafici: ordini per stato, mese per mese, puntualità
    const stN = ['confermato', 'spedito', 'consegnato', 'annullato'].map(k => [k, O.filter(o => o.stato === k).length]);
    const stTot = Math.max(1, O.length), stLbl = { confermato: 'Confermati', spedito: 'In consegna', consegnato: 'Consegnati', annullato: 'Annullati' };
    const stack = `<div class="stk">${stN.filter(([, n]) => n).map(([k, n], i) => `<i class="s-${k}" style="--w:${(n / stTot * 100).toFixed(2)}%;--d:${i * .12}s" title="${stLbl[k]}: ${n}"></i>`).join('') || '<i class="s-vuoto" style="--w:100%"></i>'}</div>
      <div class="stl">${stN.map(([k, n]) => `<span><i class="s-${k}"></i>${stLbl[k]} <b>${num(n)}</b></span>`).join('')}</div>`;
    const months = []; for (let i = 5; i >= 0; i--) { const d = new Date(now.getFullYear(), now.getMonth() - i, 1); months.push({ k: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, l: MESI[d.getMonth()], v: 0, n: 0 }); }
    O.filter(o => o.stato !== 'annullato').forEach(o => { const m = months.find(x => x.k === String(o.data).slice(0, 7)); if (m) { m.v += o.imponibile || 0; m.n++; } });
    const mMax = Math.max(1, ...months.map(m => m.v));
    const bars = `<div class="bars">${months.map((m, i) => `<div class="bc${i === months.length - 1 ? ' cur' : ''}" title="${m.l}: ${num(m.n)} ordini · ${eur(m.v)}"><span class="bv">${m.v ? eur(m.v).replace(/,\d\d €$/, ' €') : ''}</span><i style="--h:${(m.v / mMax * 100).toFixed(1)}%;--d:${i * .07}s"></i><small>${m.l}</small></div>`).join('')}</div>`;
    const C = 2 * Math.PI * 30, pv = punt == null ? 0 : punt;
    const donut = `<div class="dn"><svg viewBox="0 0 80 80"><circle class="dn-bg" cx="40" cy="40" r="30"/><circle class="dn-v${pv < 70 ? ' bad' : pv < 90 ? ' warn' : ''}" cx="40" cy="40" r="30" style="--c:${C.toFixed(1)};--v:${(C * (1 - pv / 100)).toFixed(1)}"/></svg><div><b>${punt == null ? '—' : `<span data-count="${punt}">${punt}</span>%`}</b><small>${punt == null ? 'nessuna consegna ancora' : `${num(inTempo)} su ${num(valut.length)} in tempo`}</small></div></div>`;
    // settimane (lunedì) per le ultime 12 settimane
    const monday = d => { const x = new Date(d); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
    const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const wk0 = monday(now), weeks = [];
    for (let i = 11; i >= 0; i--) { const d = new Date(wk0); d.setDate(d.getDate() - i * 7); weeks.push({ k: iso(d), d, v: 0, n: 0, s: 0 }); }
    const wkOf = ds => { if (!ds) return null; const k = iso(monday(new Date(ds + 'T12:00:00'))); return weeks.find(w => w.k === k); };
    O.filter(o => o.stato !== 'annullato').forEach(o => { const w = wkOf(o.data); if (w) { w.v += o.imponibile || 0; w.n++; } });
    D.forEach(d => { const w = wkOf(d.data); if (w) w.s++; });
    const tot12 = weeks.reduce((a, w) => a + w.v, 0), n12 = weeks.reduce((a, w) => a + w.n, 0);
    const prevFrom = new Date(weeks[0].d); prevFrom.setDate(prevFrom.getDate() - 84);
    const prev12 = O.filter(o => o.stato !== 'annullato' && o.data && o.data >= iso(prevFrom) && o.data < weeks[0].k).reduce((a, o) => a + (o.imponibile || 0), 0);
    const delta = prev12 ? Math.round((tot12 - prev12) / prev12 * 100) : null;
    const narrow = typeof innerWidth === 'number' && innerWidth < 700, W = narrow ? 420 : 1000, Hh = narrow ? 230 : 200, PL = 44, PR = 10, PT = 14, PB = 26, vmax = (() => { const m = Math.max(1, ...weeks.map(w => w.v)); const e = Math.pow(10, Math.floor(Math.log10(m))); return Math.ceil(m / e / (m / e > 5 ? 2 : 1)) * e * (m / e > 5 ? 2 : 1); })();
    const px = i => PL + i * (W - PL - PR) / (weeks.length - 1), py = v => PT + (Hh - PT - PB) * (1 - v / vmax);
    const WP = weeks.map((w, i) => [px(i), py(w.v)]);
    const smooth = WP.reduce((acc, p, i, a) => { if (!i) return `M${p[0].toFixed(1)} ${p[1].toFixed(1)}`; const p0 = a[i - 2] || a[i - 1], p1 = a[i - 1], p3 = a[i + 1] || p; const c1 = [p1[0] + (p[0] - p0[0]) / 6, p1[1] + (p[1] - p0[1]) / 6], c2 = [p[0] - (p3[0] - p1[0]) / 6, p[1] - (p3[1] - p1[1]) / 6]; return acc + `C${c1[0].toFixed(1)} ${Math.min(Hh - PB, c1[1]).toFixed(1)} ${c2[0].toFixed(1)} ${Math.min(Hh - PB, c2[1]).toFixed(1)} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`; }, '');
    const kfmt = v => v >= 1000 ? num(v / 1000, v % 1000 ? 1 : 0) + 'k' : num(v);
    const trend = `<div class="ach-top"><div><b class="ach-v">${cents(tot12)} €</b><span class="ach-l">${num(n12)} ${n12 === 1 ? 'ordine' : 'ordini'} nelle ultime 12 settimane</span></div>${delta == null ? '' : `<span class="dlt ${delta >= 0 ? 'up' : 'dn'}">${delta >= 0 ? '↗' : '↘'} ${Math.abs(delta)}%<small>vs 12 sett. prima</small></span>`}</div>
      <div class="ach"><svg viewBox="0 0 ${W} ${Hh}" class="ach-svg" data-pts='${JSON.stringify(weeks.map((w, i) => [+px(i).toFixed(1), +py(w.v).toFixed(1), w.d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }), eur(w.v), w.n, w.s]))}'>
        <defs><clipPath id="achclip"><rect class="ach-clip" x="0" y="0" width="${W}" height="${Hh}"/></clipPath><linearGradient id="achg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#14917f" stop-opacity=".32"/><stop offset="1" stop-color="#14917f" stop-opacity="0"/></linearGradient></defs>
        ${[0, .25, .5, .75, 1].map(f => `<line class="ach-grid" x1="${PL}" x2="${W - PR}" y1="${py(vmax * f).toFixed(1)}" y2="${py(vmax * f).toFixed(1)}"/><text class="ach-y" x="${PL - 8}" y="${(py(vmax * f) + 3.5).toFixed(1)}" text-anchor="end">${kfmt(vmax * f)}</text>`).join('')}
        ${weeks.map((w, i) => i % (narrow ? 3 : 2) ? '' : `<text class="ach-x" x="${px(i).toFixed(1)}" y="${Hh - 6}" text-anchor="middle">${w.d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })}</text>`).join('')}
        ${weeks.map((w, i) => w.s ? `<rect class="ach-ddt" clip-path="url(#achclip)" x="${(px(i) - 3).toFixed(1)}" width="6" y="${(Hh - PB - Math.min(30, w.s * 8)).toFixed(1)}" height="${Math.min(30, w.s * 8)}" rx="2" style="--i:${i}"/>` : '').join('')}
        <path class="ach-area" clip-path="url(#achclip)" d="${smooth}L${px(weeks.length - 1).toFixed(1)} ${Hh - PB}L${PL} ${Hh - PB}Z"/>
        <path class="ach-line" d="${smooth}" pathLength="1"/>
        ${WP.map((p, i) => weeks[i].v ? `<circle class="ach-pt" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3.2" style="--t:${(p[0] / W).toFixed(3)}"/>` : '').join('')}
        <line class="ach-cur" x1="0" x2="0" y1="${PT}" y2="${Hh - PB}" hidden/><circle class="ach-dot" r="5" hidden/>
      </svg><div class="ach-tip" hidden></div></div>
      <div class="ach-leg"><span><i class="l"></i>Imponibile ordinato</span><span><i class="b"></i>DDT arrivati</span></div>`;
    const charts = `<div class="g3"><div class="g3a">
      <section class="card rv"><div class="card-h"><h3>Ordini per stato</h3><span class="muted small">${num(O.length)} in totale</span></div>${stack}</section>
      <section class="card rv"><div class="card-h"><h3>Puntualità</h3><span class="muted small">consegne entro la data Fischer</span></div>${donut}</section></div>
      <section class="card rv achc"><div class="card-h"><h3>Andamento ordini</h3><span class="muted small">settimana per settimana</span></div>${trend}</section></div>`;

    // spedizioni in viaggio, attività, da controllare
    const trav = viaggio.slice().sort((a, b) => String((a.trk && a.trk.eta) || '9').localeCompare(String((b.trk && b.trk.eta) || '9')));
    const travCard = `<section class="card rv"><div class="card-h"><h3>Spedizioni in viaggio</h3><button type="button" class="btn sm" data-go="ddt:viaggio">Tutte</button></div>${trav.length ? trav.slice(0, 12).map((x, i) => `<button type="button" class="trv${i >= 3 ? ' xtra' : ''}" data-open="${esc(x.id)}"><div class="trv-h"><b>${esc(x.tipo === 'ddt' ? 'DDT ' + x.num : 'Ordine ' + x.num)} · ${esc(x.tipo === 'ddt' ? H.pzOfD(x) : H.pzName(x))}</b><span>${x.trk && x.trk.auto && x.trk.auto.carr ? esc(x.trk.auto.carr) + ' · ' : ''}${x.trk && x.trk.eta ? 'prevista ' + esc(dt(x.trk.eta)) : ''}</span></div>${H.stepper(x)}</button>`).join('') + (trav.length > 3 ? `<button type="button" class="cmore" data-cmore><span>Mostra tutte (${num(Math.min(trav.length, 12))})</span><span>Mostra meno</span></button>` : '') : '<div class="empty">Nessuna spedizione in viaggio</div>'}</section>`;
    const feed = [];
    O.forEach(o => (o.mov || []).forEach((m, i) => feed.push({ id: o.id, d: m.d, i, n: m.n, st: m.st, w: `Ordine ${o.num} · ${H.pzName(o)}` })));
    feed.sort((a, b) => String(b.d).localeCompare(String(a.d)) || b.i - a.i);
    const fIco = f => /consegnat/i.test(f.n) ? 'ok' : /^Spedizione|in consegna|DDT/i.test(f.n) ? 'truck' : /link/i.test(f.n) ? 'link' : 'doc';
    const feedCard = `<section class="card rv"><div class="card-h"><h3>Attività recenti</h3><span class="muted small">tutti gli ordini</span></div><div class="feed">${feed.slice(0, 14).map((f, i) => `<button type="button" class="fd${i >= 6 ? ' xtra' : ''}" data-open="${esc(f.id)}"><span class="fd-i ${fIco(f)}">${ico(fIco(f))}</span><span><b>${esc(f.n)}</b><small>${esc(f.w)} · ${esc(dt(f.d))}</small></span></button>`).join('') || '<div class="empty">Ancora nessuna attività</div>'}</div>${feed.length > 6 ? `<button type="button" class="cmore" data-cmore><span>Mostra altre</span><span>Mostra meno</span></button>` : ''}</section>`;
    const todoCard = `<section class="card rv"><div class="card-h"><h3>Da controllare</h3><span class="muted small">${todo.length ? `${num(todo.length)} ${todo.length === 1 ? 'avviso' : 'avvisi'}` : 'tutto in ordine'}</span></div>${todo.slice(0, 40).map((t, i) => `<button type="button" class="todo${i >= 5 ? ' xtra' : ''}" ${t.prod ? `data-prod="${esc(t.prod)}"` : `data-open="${esc(t.id)}"`}><i class="${t.c.h === 'In ritardo' ? 'bad' : ''}"></i><div><b>${esc(t.h)}</b><span>${t.prod ? esc(t.c.d) : `${esc(t.c.h)}: ${esc(t.c.d)}`}</span></div></button>`).join('') || `<div class="allok">${ico('ok')}<b>Tutto in ordine</b><span>Numeri, quantità e collegamenti tornano</span></div>`}${todo.length > 5 ? `<button type="button" class="cmore" data-cmore><span>Mostra tutti (${num(Math.min(todo.length, 40))})</span><span>Mostra meno</span></button>` : ''}</section>`;

    return `<div class="pan">${hero}${kpis}${mapCard}${charts}<div class="g3b">${travCard}${feedCard}${todoCard}</div></div>`;
  }

  /* ---------- dopo il disegno: animazioni e mappa ---------- */
  function after(root, anim, fmt) {
    const pan = root.querySelector('.pan'); if (!pan) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ease = k => k === 1 ? 1 : 1 - Math.pow(2, -10 * k);   // decelerazione morbida (expo)
    const tween = (dur, fn) => { const t0 = performance.now(); const step = t => { const k = Math.min(1, (t - t0) / dur); fn(ease(k)); if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); };
    const count = el => { const to = Number(el.dataset.count) || 0, f = el.dataset.fmt === 'eur' ? fmt.eur : fmt.num; if (!to) return; el.textContent = f(0); tween(1300, e => { el.textContent = f(el.dataset.fmt === 'eur' ? to * e : Math.round(to * e)); }); };
    const countCents = el => { const to = Number(el.dataset.cents) || 0, cur = el.querySelector('.cur'), cu = cur ? cur.outerHTML : ''; if (!to) return; el.innerHTML = `<span class="int"></span><span class="cents"></span>${cu}`; const a = el.firstChild, c = a.nextSibling; tween(1500, e => { const t = fmt.eur(to * e).replace(/\s*€$/, ''), i = t.lastIndexOf(','); a.textContent = i < 0 ? t : t.slice(0, i); c.textContent = i < 0 ? '' : t.slice(i); }); };
    const lite = anim === 'lite';
    const reveal = sec => { if (sec.classList.contains('go')) return; sec.classList.add('go'); if (lite) return; [sec, ...sec.querySelectorAll('[data-count]')].filter(x => x.dataset && x.dataset.count != null).forEach(count); sec.querySelectorAll('[data-cents]').forEach(countCents); };
    if (anim && !reduce && 'IntersectionObserver' in window) {
      pan.classList.add('io'); if (lite) pan.classList.add('lite');
      const io = new IntersectionObserver(es => {
        es.filter(e => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top || a.boundingClientRect.left - b.boundingClientRect.left)
          .forEach((e, k) => { io.unobserve(e.target); setTimeout(() => reveal(e.target), Math.min(k, 8) * (lite ? 30 : 75)); });
      }, { threshold: .14, rootMargin: '0px 0px -5% 0px' });
      pan.querySelectorAll('.hero, .rv').forEach(x => io.observe(x));
      // sicurezza: ciò che è già sullo schermo compare comunque (scheda in sottofondo, scorrimenti bruschi)
      const sweep = () => { if (!document.contains(pan)) return; const H = innerHeight; pan.querySelectorAll('.hero:not(.go), .rv:not(.go)').forEach(x => { const r = x.getBoundingClientRect(); if (r.top < H && r.bottom > 0) { io.unobserve(x); reveal(x); } }); };
      setTimeout(sweep, 2500); document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(sweep, 400); });
      let sw = 0; addEventListener('scroll', () => { clearTimeout(sw); sw = setTimeout(sweep, 700); }, { passive: true });
    } else pan.classList.add('still');
    // schede: luce che segue il puntatore (solo spostamenti, nessun ridisegno) e didascalia delle colonne
    if (matchMedia('(hover: hover)').matches) {
      let raf = 0, last = null;
      pan.addEventListener('pointermove', e => {
        const c = e.target.closest('.kp, .hm'); if (!c) return; last = [c, e.clientX, e.clientY];
        if (!raf) raf = requestAnimationFrame(() => { raf = 0; const [el, x, y] = last, r = el.getBoundingClientRect(); el.style.setProperty('--mx', `${(x - r.left).toFixed(0)}px`); el.style.setProperty('--my', `${(y - r.top).toFixed(0)}px`); });
      }, { passive: true });
    }
    pan.querySelectorAll('.kp-viz.kbars').forEach(v => {
      const em = v.querySelector('em'), def = em.textContent;
      v.addEventListener('pointerover', e => { const i = e.target.closest('i[data-t]'); if (!i) return; v.querySelectorAll('i.hot').forEach(x => x.classList.remove('hot')); i.classList.add('hot'); em.textContent = i.dataset.t; });
      v.addEventListener('pointerleave', () => { v.querySelectorAll('i.hot').forEach(x => x.classList.remove('hot')); em.textContent = def; });
    });
    pan.querySelectorAll('[data-cmore]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); b.closest('.card').classList.toggle('all'); }));
    // animazioni continue solo quando si vedono (risparmia lavoro e scatti)
    const ovs = [...pan.querySelectorAll('.itmap.ov')];
    if (ovs.length) {
      let vis = false; const sync = () => { const on = vis && !document.hidden; pan.classList.toggle('m-still', !on); ovs.forEach(v => { try { on ? v.unpauseAnimations() : v.pauseAnimations(); } catch { } }); };
      if ('IntersectionObserver' in window) new IntersectionObserver(es => { vis = es[es.length - 1].isIntersecting; sync(); }, { rootMargin: '80px' }).observe(ovs[0]); else { vis = true; }
      if (!pan.__vis) { pan.__vis = 1; document.addEventListener('visibilitychange', () => { if (document.contains(pan)) sync(); }); }
      sync();
    }
    // suggerimento sulla mappa
    const box = pan.querySelector('.mapbox'), tip = box && box.querySelector('.mtip');
    if (!box) return;
    const ach = pan.querySelector('.ach');
    if (ach) {
      const sv = ach.querySelector('svg'), pts = JSON.parse(sv.dataset.pts), cur = sv.querySelector('.ach-cur'), dot = sv.querySelector('.ach-dot'), tp = ach.querySelector('.ach-tip');
      const move = e => {
        const vb = sv.viewBox.baseVal, b = sv.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * vb.width; let best = 0; pts.forEach((p, i) => { if (Math.abs(p[0] - x) < Math.abs(pts[best][0] - x)) best = i; });
        const p = pts[best]; cur.removeAttribute('hidden'); dot.removeAttribute('hidden'); cur.setAttribute('x1', p[0]); cur.setAttribute('x2', p[0]); dot.setAttribute('cx', p[0]); dot.setAttribute('cy', p[1]);
        tp.innerHTML = `<b>${fmt.esc(p[3])}</b><span>settimana del ${fmt.esc(p[2])}</span><small>${p[4]} ${p[4] === 1 ? 'ordine' : 'ordini'} · ${p[5]} DDT</small>`; tp.hidden = false;
        const lx = p[0] / vb.width * b.width, ly = p[1] / vb.height * b.height; tp.style.left = `${Math.min(b.width - tp.offsetWidth, Math.max(0, lx - tp.offsetWidth / 2))}px`; tp.style.top = `${Math.max(0, ly - tp.offsetHeight - 14)}px`;
      };
      ach.addEventListener('pointermove', move); ach.addEventListener('pointerdown', move);
      ach.addEventListener('pointerleave', () => { cur.setAttribute('hidden', ''); dot.setAttribute('hidden', ''); tp.hidden = true; });
    }
    // etichette che si toccano (schermi piccoli): resta visibile la più importante
    const fixLabels = () => { const L = [...box.querySelectorAll('.m3-lbl')]; L.forEach(l => l.classList.remove('cut'));
      const rank = l => l.classList.contains('hq') ? 0 : l.classList.contains('bad') ? 1 : l.classList.contains('go') ? 2 : l.classList.contains('open') ? 3 : 4;
      const kept = []; L.filter(l => l.offsetParent).sort((a, b) => rank(a) - rank(b)).forEach(l => { const r = l.getBoundingClientRect(); if (kept.some(k => r.left < k.right + 2 && r.right > k.left - 2 && r.top < k.bottom + 1 && r.bottom > k.top - 1)) l.classList.add('cut'); else kept.push(r); }); };
    if (box.querySelector('.m3')) { requestAnimationFrame(fixLabels); if (!box.__ro && 'ResizeObserver' in window) { let w = 0; box.__ro = new ResizeObserver(es => { const nw = Math.round(es[0].contentRect.width); if (nw !== w) { w = nw; fixLabels(); } }); box.__ro.observe(box); } }
    // mappa: zoom, spostamento, vista 2D/3D, evidenziazione delle rotte
    const it2 = box && box.querySelector('.it2');
    if (it2) {
      const svg = it2.querySelector('.it2-dyn'), landSvg = it2.querySelector('.it2-svg:not(.it2-dyn)');
      // zoom vettoriale: durante il movimento la sagoma scorre come livello grafico (fluido),
      // a movimento finito viene ridisegnata alla risoluzione giusta (nitida); punti e nomi restano sempre nitidi
      const vb0 = landSvg.viewBox.baseVal, B = { x: vb0.x, y: vb0.y, w: vb0.width, h: vb0.height };
      let A = { ...B }, C = { ...B }, anim = 0, commitT = 0;
      const setVB = (el, v) => el.setAttribute('viewBox', `${v.x.toFixed(2)} ${v.y.toFixed(2)} ${v.w.toFixed(2)} ${v.h.toFixed(2)}`);
      // la sagoma è disegnata con un margine (3× l'area visibile): trascinando o allontanando non compaiono bordi vuoti
      const setLand = v => setVB(landSvg, { x: v.x - v.w, y: v.y - v.h, w: v.w * 3, h: v.h * 3 });
      setLand(C);
      const clampV = v => { const w = Math.max(B.w / 8, Math.min(B.w, v.w)), h = w * B.h / B.w, mx = w * .35, my = h * .35; return { w, h, x: Math.max(B.x - mx, Math.min(B.x + B.w - w + mx, v.x)), y: Math.max(B.y - my, Math.min(B.y + B.h - h + my, v.y)) }; };
      const draw = () => {
        const iz = (A.w / B.w).toFixed(4); setVB(svg, A); svg.style.setProperty('--iz', iz);
        const W = it2.clientWidth, Hh = it2.clientHeight, sc = C.w / A.w, tx = (C.x - A.x - C.w) * W / A.w + W, ty = (C.y - A.y - C.h) * Hh / A.h + Hh;
        landSvg.style.transform = Math.abs(sc - 1) < 1e-4 && Math.abs(tx) < .05 && Math.abs(ty) < .05 ? '' : `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${sc.toFixed(5)})`;
        it2.classList.toggle('zoomed', A.w < B.w * .99);
      };
      // confini ad altissima definizione: si caricano solo quando si ingrandisce
      // due livelli di dettaglio: normale per la vista intera, altissimo (caricato solo se serve) quando si ingrandisce
      const geo = { base: { all: landSvg.querySelector('.it2-fill').getAttribute('d'), regs: [...landSvg.querySelector('.it2-regs').children].map(x => x.getAttribute('d')) }, hd: null }; let geoNow = 'base', hd = 0;
      const useGeo = k => { const G = geo[k]; if (!G || geoNow === k) return; geoNow = k; ['.it2-edge', '.it2-fill'].forEach(sel => landSvg.querySelector(sel).setAttribute('d', G.all)); landSvg.querySelectorAll('.it2-shadow path').forEach(x => x.setAttribute('d', G.all)); [...landSvg.querySelector('.it2-regs').children].forEach((x, i) => { if (G.regs[i]) x.setAttribute('d', G.regs[i]); }); };
      const loadHD = () => { if (hd) return; hd = 1; fetch('italia-hd.json?v=1').then(r => r.json()).then(R => { geo.hd = { all: R.map(r => r.d).join(''), regs: R.map(r => r.d) }; if (document.contains(landSvg) && C.w < B.w / 1.6) useGeo('hd'); }).catch(() => { hd = 0; }); };
      const commit = () => { clearTimeout(commitT); commitT = setTimeout(() => { if (anim) return; C = { ...A }; if (C.w < B.w / 1.6) { loadHD(); useGeo('hd'); } else useGeo('base'); setLand(C); landSvg.style.setProperty('--iz', (C.w / B.w).toFixed(4)); landSvg.style.transform = ''; it2.classList.remove('moving'); }, 90); };
      const go = (to, ms = 650) => {
        cancelAnimationFrame(anim); const from = { ...A }, T = clampV(to); let t0 = 0; it2.classList.add('moving');
        // allontanamento forte: la sagoma si prepara già sull'inquadratura finale (poi si vede nitida appena arriva)
        if (T.w > C.w * 2.2) { C = { ...T }; if (C.w >= B.w / 1.6) useGeo('base'); setLand(C); landSvg.style.setProperty('--iz', (C.w / B.w).toFixed(4)); }
        if (reduce) ms = 1;
        const step = now => { if (!t0) t0 = now; const t = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - t, 4);
          // interpolazione «logaritmica» della scala: lo zoom appare costante, senza accelerazioni strane
          const w = Math.exp(Math.log(from.w) + (Math.log(T.w) - Math.log(from.w)) * e), f = (from.w - w) / ((from.w - T.w) || 1);
          A = { w, h: w * B.h / B.w, x: from.x + (T.x - from.x) * (Math.abs(from.w - T.w) > 1e-6 ? f : e), y: from.y + (T.y - from.y) * (Math.abs(from.w - T.w) > 1e-6 ? f : e) };
          draw(); if (t < 1) anim = requestAnimationFrame(step); else { anim = 0; A = T; draw(); commit(); } };
        anim = requestAnimationFrame(step);
      };
      const toUser = (cx, cy) => { const r = it2.getBoundingClientRect(); return { ux: A.x + (cx - r.left) / r.width * A.w, uy: A.y + (cy - r.top) / r.height * A.h, fx: (cx - r.left) / r.width, fy: (cy - r.top) / r.height }; };
      const zoomAt = (factor, cx, cy, ms) => { const r = it2.getBoundingClientRect(); if (cx == null) { cx = r.left + r.width / 2; cy = r.top + r.height / 2; } const p = toUser(cx, cy), w = Math.max(B.w / 8, Math.min(B.w, A.w / factor)); go({ w, h: w * B.h / B.w, x: p.ux - p.fx * w, y: p.uy - p.fy * w * B.h / B.w }, ms); };
      it2.querySelectorAll('[data-it2z]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); const k = b.dataset.it2z; if (k === 'fit') go({ ...B }, 800); else zoomAt(k === 'in' ? 1.7 : 1 / 1.7); }));
      it2.querySelectorAll('[data-it2m]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); const d3 = b.dataset.it2m === '3d'; it2.classList.toggle('d3', d3); it2.querySelectorAll('[data-it2m]').forEach(x => x.classList.toggle('on', x === b)); }));
      let wheelAcc = 0, wheelT = 0;
      it2.addEventListener('wheel', e => { if (!(e.ctrlKey || e.metaKey)) return; e.preventDefault(); wheelAcc += e.deltaY; const cx = e.clientX, cy = e.clientY; cancelAnimationFrame(wheelT); wheelT = requestAnimationFrame(() => { const f = Math.exp(-wheelAcc * .0022); wheelAcc = 0; zoomAt(f, cx, cy, 220); }); }, { passive: false });
      it2.addEventListener('dblclick', e => { if (e.target.closest('.it2-ctl')) return; zoomAt(2, e.clientX, e.clientY); });
      // trascinamento e zoom con due dita
      const P = new Map(); let start = null, moved = false;
      const snap = () => { const v = [...P.values()]; const c = v.reduce((a, p) => ({ x: a.x + p.x / v.length, y: a.y + p.y / v.length }), { x: 0, y: 0 }); const d = v.length > 1 ? Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y) : 0; return { c, d, A: { ...A }, u: toUser(c.x, c.y) }; };
      it2.addEventListener('pointerdown', e => { if (e.button || e.target.closest('.it2-ctl')) return; if (e.pointerType === 'mouse' && !it2.classList.contains('zoomed')) return; P.set(e.pointerId, { x: e.clientX, y: e.clientY }); start = snap(); moved = false; });
      it2.addEventListener('pointermove', e => {
        if (!P.has(e.pointerId)) return; P.set(e.pointerId, { x: e.clientX, y: e.clientY }); const s2 = snap();
        if (!moved && Math.hypot(s2.c.x - start.c.x, s2.c.y - start.c.y) < 4 && !(P.size > 1 && Math.abs(s2.d - start.d) > 4)) return;
        if (P.size === 1 && !it2.classList.contains('zoomed')) return;
        if (!moved) { moved = true; try { it2.setPointerCapture(e.pointerId); } catch { } it2.classList.add('dragging', 'moving'); cancelAnimationFrame(anim); anim = 0; }
        const r = it2.getBoundingClientRect(), w = P.size > 1 && start.d ? Math.max(B.w / 8, Math.min(B.w, start.A.w * start.d / s2.d)) : start.A.w, h = w * B.h / B.w;
        A = clampV({ w, h, x: start.u.ux - (s2.c.x - r.left) / r.width * w, y: start.u.uy - (s2.c.y - r.top) / r.height * h });
        if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); });
      });
      let raf = 0;
      const up = e => { if (!P.delete(e.pointerId)) return; if (P.size) { start = snap(); return; } it2.classList.remove('dragging'); if (moved) commit(); };
      it2.addEventListener('pointerup', up); it2.addEventListener('pointercancel', up);
      it2.addEventListener('click', e => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
      new ResizeObserver(() => { if (!anim) { draw(); commit(); } }).observe(it2);
      // passando su un piazzale: la sua rotta in evidenza, le altre si attenuano
      const focus = n => { svg.classList.toggle('focus', !!n); svg.querySelectorAll('.it2-arc, .it2-pin, .it2-lbl').forEach(x => x.classList.toggle('on', !!n && (x.dataset.pz || x.dataset.mpz) === n)); };
      svg.addEventListener('pointerover', e => { const g = e.target.closest('.it2-pin'); focus(g ? g.dataset.mpz : ''); });
      svg.addEventListener('pointerleave', () => focus(''));
      pan.querySelectorAll('.mr').forEach(m => { m.addEventListener('pointerenter', () => focus(m.dataset.pz)); m.addEventListener('pointerleave', () => focus('')); });
      // animazioni continue solo quando la mappa si vede
      const sync = v => { it2.classList.toggle('still', !v); try { v ? svg.unpauseAnimations() : svg.pauseAnimations(); } catch { } };
      if ('IntersectionObserver' in window) new IntersectionObserver(es => sync(es[es.length - 1].isIntersecting && !document.hidden)).observe(it2);
    }
    // profondità: la scena si sposta appena seguendo il puntatore (solo spostamenti: fluido)
    const m3 = box.querySelector('.m3');
    if (m3 && matchMedia('(hover: hover)').matches && !reduce) {
      let raf = 0, px = 0, py = 0;
      box.addEventListener('pointermove', e => { const r = box.getBoundingClientRect(); px = (e.clientX - r.left) / r.width - .5; py = (e.clientY - r.top) / r.height - .5; if (!raf) raf = requestAnimationFrame(() => { raf = 0; m3.style.setProperty('--px', px.toFixed(3)); m3.style.setProperty('--py', py.toFixed(3)); }); }, { passive: true });
      box.addEventListener('pointerleave', () => { m3.style.setProperty('--px', 0); m3.style.setProperty('--py', 0); });
    }
    const show = g => {
      const n = g.dataset.mpz, rr = [...pan.querySelectorAll('.mr')].find(b => b.dataset.pz === n);
      tip.innerHTML = `<b>${fmt.esc(n)}</b><span>${rr ? fmt.esc(rr.querySelector('.mr-s').textContent) : 'nessun ordine'}</span><small>Clic per vedere gli ordini</small>`;
      const b = box.getBoundingClientRect(), p = g.getBoundingClientRect();
      tip.hidden = false; tip.style.left = `${Math.min(b.width - 200, Math.max(0, p.left - b.left + p.width / 2 - 100))}px`; tip.style.top = `${Math.max(0, p.top - b.top - tip.offsetHeight - 8)}px`;
      pan.querySelectorAll('.mr').forEach(x => x.classList.toggle('hl', x.dataset.pz === n)); box.querySelectorAll('[data-mpz]').forEach(x => x.classList.toggle('hl', x.dataset.mpz === n));
    };
    const hide = () => { tip.hidden = true; pan.querySelectorAll('.mr.hl, .hl[data-mpz]').forEach(x => x.classList.remove('hl')); };
    const regTip = el => {
      const n = el.dataset.reg, P = [...pan.querySelectorAll('[data-mpz]')].filter(g => (FPAN.GEO[g.dataset.mpz.toLowerCase()] || [])[3] === n);
      tip.innerHTML = `<b>${fmt.esc(n)}</b><span>${P.length ? P.map(g => fmt.esc(g.dataset.mpz)).join(' · ') : 'nessun piazzale'}</span>`;
      const b = box.getBoundingClientRect(), p = el.getBoundingClientRect();
      tip.hidden = false; tip.style.left = `${Math.min(b.width - 200, Math.max(0, p.left - b.left + p.width / 2 - 100))}px`; tip.style.top = `${Math.max(0, p.top - b.top + p.height / 2 - tip.offsetHeight - 6)}px`;
    };
    box.addEventListener('mouseover', e => { const g = e.target.closest('[data-mpz]'); if (g) return show(g); const r = e.target.closest('[data-reg]'); if (r) regTip(r); });
    box.addEventListener('mouseout', e => { if (!e.relatedTarget || !e.relatedTarget.closest || !e.relatedTarget.closest('[data-mpz],[data-reg]')) hide(); });
    box.addEventListener('focusin', e => { const g = e.target.closest('[data-mpz]'); if (g) show(g); });
    box.addEventListener('focusout', hide);
    pan.querySelectorAll('.mr').forEach(b => {
      b.addEventListener('mouseenter', () => { box.querySelectorAll('[data-mpz]').forEach(x => { if (x.dataset.mpz === b.dataset.pz) x.classList.add('hl'); }); });
      b.addEventListener('mouseleave', () => box.querySelectorAll('.hl[data-mpz]').forEach(x => x.classList.remove('hl')));
    });
  }

  window.FPAN = { html, after, GEO, proj };
})();
