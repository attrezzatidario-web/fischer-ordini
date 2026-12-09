/* Fischer · ordini e consegne ai piazzali.
   Si caricano conferme d'ordine e DDT in PDF (anche zip): vengono letti, controllati e collegati tra loro
   tramite il numero d'ordine; su ogni DDT (o sull'ordine) si incolla il link di tracciamento.
   Dati: Google Foglio tramite Apps Script (fogli «Ordini» e «DDT», PDF su Drive) oppure, in prova, solo in questo browser. */
(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const LS = { get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } } };

  /* ---------- formati ---------- */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n, d = 0) => Number(n || 0).toLocaleString('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: 'always' });
  const eur = n => num(n, 2) + ' €';
  const dt = s => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const plur = (n, a, b) => `${num(n)} ${n === 1 ? a : b}`;
  const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
  const same = (a, b) => Math.abs(a - b) <= 0.02;
  const title = s => { s = String(s || '').trim(); return s && s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s'(-])([a-zà-ù])/g, (m, a, b) => a + b.toUpperCase()) : s; };
  const carrier = s => title(String(s || '').split(',')[0].replace(/\s+S\.?\s?R\.?\s?L\.?$/i, '').trim());
  const okUrl = s => /^https?:\/\/[^\s"'<>]+$/i.test(String(s || '').trim());
  const clone = o => JSON.parse(JSON.stringify(o));

  /* ---------- archivio: Google Foglio (Apps Script) o prova nel browser ---------- */
  // indirizzo dell'app web dello script Google (non è segreto: senza il codice di accesso non apre nulla)
  const SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbyXc-j_cRU_6sTQn-u1KV8SIGySOqK1wBXJ2waKlVLn5QnO946yS5Vb1WRh6J8nBl4OEA/exec';
  let cfg = LS.get('fo_cfg', {});   // { url, key } oppure { prova: true }
  // link di invito: …/#accesso=CODICE → si collega da solo; il codice viene tolto subito dalla barra degli indirizzi
  (() => { const m = /[#&]accesso=([^&]+)/.exec(location.hash); if (!m) return; cfg = { url: SCRIPT_URL, key: decodeURIComponent(m[1]) }; LS.set('fo_cfg', cfg); try { history.replaceState(null, '', location.pathname + location.search); } catch { } })();
  if (cfg.key && !cfg.url) cfg.url = SCRIPT_URL;
  const inviteLink = () => `${location.origin}${location.pathname}#accesso=${encodeURIComponent(cfg.key || '')}`;
  const mode = () => cfg.url && cfg.key ? 'google' : cfg.prova ? 'prova' : '';
  async function post(action, extra) {
    const r = await fetch(cfg.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, key: cfg.key, ...extra }), credentials: 'omit', referrerPolicy: 'no-referrer' });
    let j; try { j = await r.json(); } catch { throw new Error('risposta non valida dallo script Google'); }
    if (!j.ok) throw new Error(j.error || 'errore dello script Google');
    return j;
  }
  const Store = {
    async load() {
      if (mode() === 'google') {
        // il Google Foglio a volte risponde lento o con un errore momentaneo: riprova prima di arrendersi
        let err; for (const wait of [0, 1200, 3500, 8000]) { if (wait) await new Promise(r => setTimeout(r, wait)); try { const j = await post('list'); if (!Array.isArray(j.docs)) throw new Error('elenco non valido'); return j.docs; } catch (e) { err = e; } }
        throw err;
      }
      if (mode() === 'prova') return LS.get('fo_docs', []);
      return [];
    },
    async save(docs) {
      if (mode() === 'google') { const r = await post('save', { docs: docs.map(d => ({ id: d.id, tipo: d.tipo, cols: cols(d), dati: JSON.stringify(d) })) }); const t = Date.now(); docs.forEach(d => { const m = TOUCH.get(d.id); if (m) m.ok = t; }); return r; }
      const all = new Map(LS.get('fo_docs', []).map(d => [d.id, d])); docs.forEach(d => all.set(d.id, d)); LS.set('fo_docs', [...all.values()]);
    },
    async del(id) {
      if (mode() === 'google') { const r = await post('delete', { id }); const m = TOUCH.get(id); if (m) m.ok = Date.now(); return r; }
      LS.set('fo_docs', LS.get('fo_docs', []).filter(d => d.id !== id));
    },
    async track(url) {
      if (mode() !== 'google') throw new Error('la lettura automatica funziona con il Google Foglio collegato');
      return (await post('track', { url })).info;
    },
    async refresh() { if (mode() === 'google') await post('aggiorna'); },
    async pdf(name, u8) {
      if (mode() !== 'google') return '';
      let s = ''; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode.apply(null, u8.subarray(i, i + 32768));
      return (await post('pdf', { name, data: btoa(s) })).url || '';
    }
  };
  // colonne leggibili nel Google Foglio (l'ultima colonna «dati» contiene tutto)
  function cols(d) {
    if (d.tipo === 'ordine') {
      const L = ddtsOf(d), sh = shipped(d);
      return { 'Ordine': d.num, 'Data': d.data, 'Piazzale': pzName(d), 'Destinatario': d.dest.rs, 'Città': [d.dest.citta, d.dest.prov].filter(Boolean).join(' '), 'Stato': stLabel(d), 'Articoli': d.righe.map(x => `${x.cod} ${x.desc} × ${x.q}`).join(' | '), 'Pezzi ordinati': d.righe.reduce((s, x) => s + x.q, 0), 'Pezzi spediti': [...sh.values()].reduce((s, q) => s + q, 0), 'Consegna prevista': nextDel(d), 'Imponibile': d.imponibile, 'Totale': d.totale, 'DDT': L.map(x => x.num).join(', '), 'Tracciamento': trkOf(d), 'Stato spedizione': [d, ...L].map(tkLabel).filter(Boolean).pop() || '', 'Consegna prevista corriere': etaOf(d), 'PDF': d.pdf || '' };
    }
    return { 'DDT': d.num, 'Data': d.data, 'Ordine': d.ord || '', 'Piazzale': pzOfD(d), 'Destinatario': d.dest.rs, 'Corriere': carrier(d.corriere), 'Colli': d.colli || '', 'Segnacollo': (d.colliN || []).join(', '), 'Articoli': d.righe.map(x => `${x.cod} ${x.desc} × ${x.q}`).join(' | '), 'Pezzi': d.righe.reduce((s, x) => s + x.q, 0), 'Tracciamento': d.track || '', 'Stato spedizione': tkLabel(d), 'Ultimo aggiornamento': tkLast(d) ? `${tkLast(d).d} ${tkLast(d).luogo || ''}`.trim() : '', 'Consegna prevista corriere': (d.trk && d.trk.eta) || '', 'PDF': d.pdf || '', 'Mail al piazzale': d.mail || '' };
  }

  /* ---------- dati in memoria e collegamenti ---------- */
  let DOCS = new Map();
  // modifiche fatte qui non ancora confermate dal Google Foglio: non vanno perse quando arriva un elenco letto prima
  const TOUCH = new Map(); const mark = id => TOUCH.set(id, { t: Date.now(), ok: 0 });
  const CACHE = 'fo_cache';
  function applyList(list, t0) {
    const M = new Map(list.filter(d => d && d.id && Array.isArray(d.righe)).map(d => [d.id, d]));
    TOUCH.forEach((m, id) => { if (m.ok && m.ok < t0 - 2000) { TOUCH.delete(id); return; } if (DOCS.has(id)) M.set(id, DOCS.get(id)); else M.delete(id); });
    DOCS = M; V.loadedAt = Date.now();
    if (mode() === 'google') try { localStorage.setItem(CACHE, JSON.stringify({ k: cfg.key.slice(-6), t: Date.now(), docs: [...M.values()] })); } catch { }
  }
  async function reload(quiet) {
    const t0 = Date.now(); const list = await Store.load(); applyList(list, t0); const w = (V.introAt || 0) + 2600 - Date.now(); if (w > 0) setTimeout(() => render(), w); else render();
  }
  const orders = () => [...DOCS.values()].filter(d => d.tipo === 'ordine').sort((a, b) => String(b.data).localeCompare(String(a.data)) || String(b.num).localeCompare(String(a.num)));
  const ddts = () => [...DOCS.values()].filter(d => d.tipo === 'ddt').sort((a, b) => String(b.data).localeCompare(String(a.data)) || String(b.num).localeCompare(String(a.num)));
  const ordOf = d => d && d.ord ? DOCS.get('o' + d.ord) || null : null;
  const ddtsOf = o => ddts().filter(d => d.ord && d.ord === o.num);
  const pf = c => window.FFOTO ? FFOTO.tag(c) : '';
  const shipped = o => { const s = new Map(); ddtsOf(o).forEach(d => d.righe.forEach(x => s.set(x.cod, (s.get(x.cod) || 0) + x.q))); return s; };
  const shortOf = (o, sh) => o.righe.map(x => ({ cod: x.cod, desc: x.desc, um: x.um, r: x.q - (sh.get(x.cod) || 0) })).filter(x => x.r > 0);
  const shipSt = o => !ddtsOf(o).length ? '' : shortOf(o, shipped(o)).length ? 'parte' : 'tutto';
  const nextDel = o => (o.righe || []).map(x => x.consegna).filter(Boolean).sort()[0] || '';
  // piazzale: prima la provincia (VR → Verona), poi il nome del magazzino stampato da Fischer («Orchidea Verona»)
  const canonPz = x => (x && x.dest && PZ_LIST[String(x.dest.prov || '').toUpperCase()]) || (x && x.pz) || '';
  const pzName = o => o.pzMan || canonPz(o) || '—';
  const pzOfD = d => { const o = ordOf(d); return o ? pzName(o) : d.pzMan || canonPz(d) || '—'; };
  const trkOf = o => ddtsOf(o).map(d => d.track).filter(Boolean)[0] || o.track || '';
  const open = o => o.stato !== 'consegnato' && o.stato !== 'annullato';
  const etaOf = o => [o, ...ddtsOf(o)].map(x => x.trk && x.trk.eta).filter(Boolean).sort().pop() || '';
  const dueOf = o => etaOf(o) || nextDel(o);
  const late = o => open(o) && shipSt(o) !== 'tutto' && !!dueOf(o) && dueOf(o) < today();
  const ST = { confermato: 'Confermato', spedito: 'In consegna', consegnato: 'Consegnato', annullato: 'Annullato' };
  const stLabel = o => late(o) ? 'In ritardo' : ST[o.stato] || ST.confermato;
  const stChip = o => `<span class="chip ${late(o) ? 'late' : o.stato === 'consegnato' ? 'ok' : o.stato === 'spedito' ? 'blue' : o.stato === 'annullato' ? '' : 'soon'}">${esc(stLabel(o))}</span>`;
  const shipChip = o => { const s = shipSt(o); return s === 'tutto' ? '<span class="chip ok">Spedito tutto</span>' : s === 'parte' ? '<span class="chip soon">Spedito in parte</span>' : ''; };

  /* ---------- controlli ---------- */
  function checksO(o) {
    const A = [], R = o.righe || [];
    const bad = R.filter(x => x.per && !same(r2(x.q * x.prezzo / x.per * (1 - (x.sconto || 0) / 100)), x.importo));
    if (bad.length) A.push({ t: 'warn', h: 'Importo di riga diverso dal calcolo', d: `${bad.map(x => x.cod).join(', ')}: quantità × prezzo non corrisponde all'importo.` });
    const sr = r2(R.reduce((s, x) => s + x.importo, 0));
    if (o.importoRighe != null && !same(sr, o.importoRighe)) A.push({ t: 'warn', h: 'La somma delle righe non torna', d: `Righe ${eur(sr)} contro importo totale ${eur(o.importoRighe)}.` });
    const imp = r2((o.importoRighe || 0) - (o.scontoImp || 0) + (o.spese || 0));
    if (o.imponibile != null && !same(imp, o.imponibile)) A.push({ t: 'warn', h: 'Imponibile diverso dal calcolo', d: `Righe − sconto + spese = ${eur(imp)}, sul documento ${eur(o.imponibile)}.` });
    if (o.ivaPct != null && o.iva != null && !same(r2(o.imponibile * o.ivaPct / 100), o.iva)) A.push({ t: 'warn', h: 'IVA diversa dal calcolo', d: `${o.ivaPct}% di ${eur(o.imponibile)} = ${eur(r2(o.imponibile * o.ivaPct / 100))}, sul documento ${eur(o.iva)}.` });
    if (o.totale != null && o.iva != null && !same(r2(o.imponibile + o.iva), o.totale)) A.push({ t: 'warn', h: 'Totale diverso dal calcolo', d: `Imponibile + IVA = ${eur(r2(o.imponibile + o.iva))}, sul documento ${eur(o.totale)}.` });
    const sh = shipped(o), over = R.filter(x => (sh.get(x.cod) || 0) > x.q);
    // (quantità in più e articoli non ordinati: vedi «Consegnato diverso dall'ordinato» più sotto)
    if (late(o)) A.push({ t: 'warn', h: 'In ritardo', d: `Consegna prevista il ${dt(dueOf(o))}${etaOf(o) ? ' (dal corriere)' : ''}${ddtsOf(o).length ? ', spedito solo in parte' : tkIdx(o) >= 0 ? ', ancora in viaggio' : ', nessun DDT ancora'}.` });
    else if (open(o) && etaOf(o) && nextDel(o) && etaOf(o) > nextDel(o)) A.push({ t: 'info', h: 'Consegna posticipata', d: `Fischer prevedeva il ${dt(nextDel(o))}, il corriere ora indica il ${dt(etaOf(o))}.` });
    const sl = shortOf(o, sh); if (ddtsOf(o).length && sl.length && open(o)) A.push({ t: 'info', h: 'Consegna parziale', d: `Ancora da spedire: ${sl.map(x => `${x.cod} ${num(x.r)} ${x.um}`).join(' · ')}.` });
    if (open(o) && ddtsOf(o).length && !trkOf(o)) A.push({ t: 'info', h: 'Link di tracciamento da inserire', d: 'Incolla il link del corriere nella sezione Spedizioni.' });
    if (o.spese > 0) A.push({ t: 'info', h: 'Spese di spedizione', d: `${eur(o.spese)} addebitati (ordine sotto la soglia di porto franco).` });
    if (/anticip/i.test(o.pagamento || '') && o.stato === 'confermato' && !ddtsOf(o).length) A.push({ t: 'info', h: 'Pagamento anticipato', d: 'Da pagare prima della spedizione.' });
    { const om = new Map(), sm = new Map(); (o.righe || []).forEach(r => om.set(ck(r.cod), (om.get(ck(r.cod)) || 0) + (+r.q || 0)));
      ddtsOf(o).forEach(x => (x.righe || []).forEach(r => { const k = ck(r.cod), e = sm.get(k) || { cod: r.cod, q: 0 }; e.q += +r.q || 0; sm.set(k, e); }));
      const extra = [...sm].filter(([k, v]) => v.q > (om.get(k) || 0));
      if (extra.length) A.push({ t: 'warn', h: 'Consegnato diverso dall\'ordinato', d: extra.map(([k, v]) => `${v.cod}: consegnati ${num(v.q)}${om.has(k) ? ' su ' + num(om.get(k)) + ' ordinati' : ' ma non ordinato'}`).join(' · ') + '.' }); }
    return A;
  }
  // confronto articolo per articolo: DDT ↔ conferma d'ordine (tenendo conto dei DDT precedenti dello stesso ordine)
  const ck = c => String(c || '').replace(/\D/g, '').replace(/^0+/, '') || String(c || '');
  function cmpD(d) {
    const o = ordOf(d); if (!o) return null;
    const before = ddtsOf(o).filter(x => x.id !== d.id && ((x.data || '') < (d.data || '') || ((x.data || '') === (d.data || '') && String(x.num) < String(d.num))));
    const sum = (L, M) => { L.forEach(r => { const k = ck(r.cod), e = M.get(k) || { cod: r.cod, desc: r.desc, q: 0, um: r.um }; e.q += +r.q || 0; M.set(k, e); }); return M; };
    const ord = sum(o.righe || [], new Map()), inD = sum(d.righe || [], new Map()), prev = new Map();
    before.forEach(x => sum(x.righe || [], prev));
    return [...new Set([...ord.keys(), ...inD.keys()])].map(k => {
      const a = ord.get(k), b = inD.get(k), p = prev.has(k) ? prev.get(k).q : 0, oq = a ? a.q : 0, q = b ? b.q : 0, rest = oq - p - q, x = b || a;
      let st;
      if (!a) st = ['bad', 'Non ordinato', `${x.cod} ${x.desc}: ${num(q)} ${x.um} nel DDT ma non nella conferma d'ordine`];
      else if (!b) st = oq - p > 0 ? ['wait', `Da spedire ${num(oq - p)}`] : ['ok', 'Già spedito'];
      else if (a.um && b.um && String(a.um).toUpperCase() !== String(b.um).toUpperCase()) st = ['bad', 'Unità diversa', `${x.cod}: ordinato in ${a.um}, consegnato in ${b.um}`];
      else if (rest < 0) st = ['bad', `${num(-rest)} in più`, `${x.cod} ${x.desc}: consegnati ${num(q)} ${x.um}${p ? ` (più ${num(p)} già spediti)` : ''} su ${num(oq)} ordinati`];
      else if (rest > 0) st = ['wait', `Ne mancano ${num(rest)}`];
      else st = ['ok', 'Coincide'];
      return { cod: x.cod, desc: (a || b).desc, um: (a || b).um, oq, p, q, rest, st, inD: !!b };
    }).sort((m, n) => (n.inD - m.inD) || String(m.cod).localeCompare(String(n.cod)));
  }
  const cmpBad = d => (cmpD(d) || []).filter(r => r.st[0] === 'bad');
  function checksD(d) {
    const A = [], o = ordOf(d);
    if (!d.ord) A.push({ t: 'warn', h: 'Numero d\'ordine non indicato', d: 'Il DDT non riporta il numero d\'ordine Fischer: non si può collegare.' });
    else if (!o) A.push({ t: 'warn', h: 'Conferma d\'ordine non caricata', d: `Il DDT si riferisce all'ordine ${d.ord}${d.ordData ? ' del ' + dt(d.ordData) : ''}: carica quella conferma e si collegano da soli.` });
    else {
      const bad = cmpBad(d);
      if (bad.length) A.push({ t: 'warn', h: 'Il DDT non coincide con la conferma d\'ordine', d: bad.map(r => r.st[2]).join(' · ') + '.' });
      if (String(canonPz(d)).toUpperCase() !== String(canonPz(o)).toUpperCase() && canonPz(d) && canonPz(o)) A.push({ t: 'warn', h: 'Destinazione diversa dall\'ordine', d: `Il DDT va a «${d.pz}», la conferma d'ordine a «${o.pz}».` });
    }
    if (d.colli && d.colliN && d.colliN.length && d.colliN.length !== d.colli) A.push({ t: 'warn', h: 'Segnacolli e colli non coincidono', d: `${plur(d.colli, 'collo dichiarato', 'colli dichiarati')}, ${plur(d.colliN.length, 'segnacollo', 'segnacolli')} sul documento.` });
    if (d.trk && d.trk.auto && d.trk.auto.ref && d.consegna && d.trk.auto.ref !== d.consegna) A.push({ t: 'warn', h: 'Il link è di un\'altra consegna', d: `Il link di tracciamento riguarda la consegna Fischer ${d.trk.auto.ref}, questo DDT è la consegna ${d.consegna}.` });
    if (tkProb(d)) A.push({ t: 'warn', h: 'Problema sulla spedizione', d: `${dt(tkProb(d).d)}${tkProb(d).luogo ? ' · ' + tkProb(d).luogo : ''}${tkProb(d).n ? ' · ' + tkProb(d).n : ''}` });
    if (!d.track && tkIdx(d) < 4) A.push({ t: 'info', h: 'Link di tracciamento da inserire', d: 'Incolla il link del corriere (es. Shippeo) nel campo Tracciamento.' });
    return A;
  }

  /* ---------- stato della pagina ---------- */
  const V = { tab: 'pan', open: '', q: '', fst: '', fpz: '', lim: 50, anim: true };

  /* ---------- viste ---------- */
  const ckHtml = (C, ok) => C.length ? C.map(c => `<div class="ck ${c.t}"><i>${c.t === 'warn' ? '!' : 'i'}</i><div><b>${esc(c.h)}</b><span>${esc(c.d)}</span></div></div>`).join('') : `<div class="empty">${ok}</div>`;

  /* ---------- tracciamento: corriere, fasi, aggiornamenti ---------- */
  const TS = [['caricato', 'Caricato', 'Partito dal magazzino Fischer'], ['hub', 'All\'hub', 'Arrivato all\'hub di consegna'], ['partito', 'Partito dall\'hub', 'In viaggio verso il piazzale'], ['consegna', 'In consegna', 'Sul mezzo per la consegna'], ['consegnato', 'Consegnato', 'Merce arrivata al piazzale']];
  const TSK = TS.map(t => t[0]);
  const CARR = [[/shippeo/i, 'Shippeo'], [/brt\.it|bartolini/i, 'BRT'], [/fedex/i, 'FedEx'], [/gls/i, 'GLS'], [/dhl/i, 'DHL'], [/tnt/i, 'TNT'], [/ups\.com/i, 'UPS'], [/sda\.it|poste/i, 'Poste / SDA'], [/fercam/i, 'Fercam'], [/dachser/i, 'Dachser']];
  const platOf = u => { const m = CARR.find(([re]) => re.test(u || '')); if (m) return m[1]; try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
  const tkEv = x => ((x.trk && x.trk.ev) || []).slice().sort((a, b) => String(a.d).localeCompare(String(b.d)));
  const tkLast = x => { const E = tkEv(x).filter(e => e.st !== 'nota'); return E[E.length - 1] || null; };
  const tkProb = x => { const E = tkEv(x); const l = E[E.length - 1]; return l && l.st === 'problema' ? l : null; };
  // fase raggiunta: dagli aggiornamenti; un DDT vuol dire almeno «caricato»
  const tkIdx = x => { let i = x.tipo === 'ddt' ? 0 : -1; tkEv(x).forEach(e => { const k = TSK.indexOf(e.st); if (k > i) i = k; }); return i; };
  const tkLabel = x => { const p = tkProb(x); if (p) return 'Problema'; const i = tkIdx(x); return i < 0 ? (x.track ? 'Link inserito' : '') : TS[i][1]; };
  const stepDate = (x, k) => { const e = tkEv(x).filter(e => e.st === TSK[k]).pop(); return e ? e.d : k === 0 && x.tipo === 'ddt' ? x.data : ''; };
  function stepper(x, mini) {
    const i = tkIdx(x), pb = tkProb(x);
    if (mini) return `<span class="tkm${pb ? ' bad' : ''}" title="${esc(tkLabel(x))}">${TS.map((t, k) => `<i class="${k <= i ? 'on' : ''}"></i>`).join('')}</span>`;
    return `<ol class="steps${pb ? ' bad' : ''}">${TS.map((t, k) => { const d = stepDate(x, k); return `<li class="${k < i ? 'done' : k === i ? 'cur' : ''}"><i>${k < i || (k === i && k === 4) ? '✓' : k + 1}</i><b>${t[1]}</b><small>${d ? dt(d) : k === 4 && x.trk && x.trk.eta ? 'prevista ' + dt(x.trk.eta) : '&nbsp;'}</small></li>`; }).join('')}</ol>`;
  }
  function trkPanel(k, x, opts = {}) {
    const i = tkIdx(x), last = tkLast(x), pb = tkProb(x), eta = x.trk && x.trk.eta, au = x.trk && x.trk.auto, plat = platOf(x.track), carr = (au && au.carr) || (x.tipo === 'ddt' ? carrier(x.corriere) : '');
    const agg = au && au.agg ? new Date(au.agg) : null, aggTxt = agg ? `${dt(agg.toISOString().slice(0, 10)) === dt(today()) ? 'oggi' : agg.toLocaleDateString('it-IT')} alle ${agg.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}` : '';
    const E = tkEv(x).slice().reverse();
    const head = `<div class="tkh"><div class="tkc"><div class="tkb">${plat ? `<span class="carr">${esc(plat)}</span>` : ''}${carr && carr !== plat ? `<span class="carr alt">${esc(carr)}</span>` : ''}${x.tipo === 'ddt' ? `<span class="muted small">DDT ${esc(x.num)}${x.consegna ? ' · consegna Fischer ' + esc(x.consegna) : ''}</span>` : au && au.ref ? `<span class="muted small">consegna Fischer ${esc(au.ref)}</span>` : ''}${au ? '<span class="auto">● aggiornato in automatico</span>' : ''}</div>
        <b class="tks${pb ? ' bad' : i === 4 ? ' ok' : ''}">${pb ? 'Problema segnalato' : i < 0 ? (x.track ? 'In attesa del primo aggiornamento' : 'Nessun tracciamento') : esc(TS[i][2])}</b>
        <small class="muted">${last ? `Ultimo movimento ${esc(dt(last.d))}${last.h ? ' ore ' + esc(last.h) : ''}${last.luogo ? ' · ' + esc(last.luogo) : ''}` : x.track ? 'Nessun movimento ancora registrato dal corriere' : 'Incolla il link del corriere: stato e fasi si aggiornano da soli'}${aggTxt ? ` · controllato ${esc(aggTxt)}` : ''}</small></div>
      <div class="tkr">${eta && i < 4 ? `<div class="eta"><small>Consegna ${x.trk.etaTipo === 'stimata' ? 'stimata' : 'prevista'}${eta < today() ? ' · superata' : ''}</small><b class="${eta < today() ? 'late' : ''}">${esc(dt(eta))}</b></div>` : ''}${au && !opts.compact ? `<button type="button" class="btn" data-tkref="${k}:${esc(x.id)}">Aggiorna ora</button>` : ''}${x.track ? `<a class="btn primary" href="${esc(x.track)}" target="_blank" rel="noopener noreferrer">Apri tracciamento ↗</a>` : ''}</div></div>`;
    if (opts.compact) return `<div class="tkp compact">${head}${stepper(x)}</div>`;
    const id = `${k}:${esc(x.id)}`;
    return `<div class="tkp">${head}${stepper(x)}
      ${pb ? `<div class="ck warn" style="margin-top:12px"><i>!</i><div><b>Problema segnalato il ${esc(dt(pb.d))}</b><span>${esc([pb.luogo, pb.n].filter(Boolean).join(' · ') || 'nessun dettaglio')}</span></div></div>` : ''}
      <label class="fld lk"><small>Link di tracciamento</small><input type="url" data-trk="${id}" value="${esc(x.track || '')}" placeholder="Incolla qui il link del corriere (es. Shippeo): il resto si aggiorna da solo" autocomplete="off"></label>
      ${E.length ? `<div class="tkev">${E.map(e => `<div class="${e.st === 'problema' ? 'bad' : ''}"><i></i><span><b>${esc(e.st === 'nota' ? 'Nota' : e.st === 'problema' ? 'Problema / giacenza' : (TS.find(t => t[0] === e.st) || ['', e.st])[1])}${e.luogo ? ' · ' + esc(e.luogo) : ''}</b><small>${esc(dt(e.d))}${e.h ? ' · ore ' + esc(e.h) : ''}${e.n ? ' · ' + esc(e.n) : ''} · ${e.src === 'auto' ? esc((au && au.fonte) || 'corriere') : 'inserito a mano'}</small></span>${e.src === 'auto' ? '' : `<button type="button" class="x" data-tkdel="${id}:${esc(e.id)}" title="Togli questo aggiornamento">×</button>`}</div>`).join('')}</div>` : ''}
      <details class="tkman"><summary>Aggiungi un aggiornamento a mano (corrieri senza lettura automatica, note, giacenze)</summary>
      <div class="tku" data-tku="${id}">
        <label class="fld"><small>Stato</small><select name="st">${TS.map((t, n) => `<option value="${t[0]}"${n === Math.min(4, Math.max(0, i + 1)) ? ' selected' : ''}>${t[1]}</option>`).join('')}<option value="problema">Problema / giacenza</option><option value="nota">Solo nota</option></select></label>
        <label class="fld"><small>Data</small><input type="date" name="d" value="${today()}"></label>
        <label class="fld"><small>Dove / dettaglio</small><input type="text" name="luogo" placeholder="es. Hub Teramo" autocomplete="off"></label>
        <label class="fld"><small>Consegna prevista</small><input type="date" name="eta" value="${esc(eta || '')}"></label>
        <button type="button" class="btn primary" data-tkadd="${id}">Registra aggiornamento</button>
      </div></details>
    </div>`;
  }
  const trkField = (k, x) => `<div class="trk">${x.track ? `<a class="btn sm primary" href="${esc(x.track)}" target="_blank" rel="noopener noreferrer">Segui la spedizione ↗</a>` : '<small class="muted">Link di tracciamento non inserito</small>'}<input type="url" data-trk="${k}:${esc(x.id)}" value="${esc(x.track || '')}" placeholder="Incolla qui il link di tracciamento (es. Shippeo)" autocomplete="off" aria-label="Link di tracciamento"></div>`;
  const hayO = o => `${o.num} ${pzName(o)} ${o.dest.rs} ${o.dest.citta} ${o.righe.map(x => x.cod + ' ' + x.desc).join(' ')} ${ddtsOf(o).map(d => d.num + ' ' + (d.colliN || []).join(' ')).join(' ')}`.toLowerCase();
  const hayD = d => `${d.num} ${d.ord} ${pzOfD(d)} ${d.dest.rs} ${carrier(d.corriere)} ${(d.colliN || []).join(' ')} ${d.righe.map(x => x.cod + ' ' + x.desc).join(' ')}`.toLowerCase();
  const match = (s, q) => q.toLowerCase().split(/\s+/).filter(Boolean).every(w => s.includes(w));

  function rowO(o) {
    const L = ddtsOf(o), w = checksO(o).some(c => c.t === 'warn' && c.h !== 'In ritardo');
    return `<button type="button" class="or" data-open="${esc(o.id)}"><span><b>${esc(o.num)}</b><small>${esc(dt(o.data))}</small></span><span><b>${esc(pzName(o))}</b><small>${[plur(o.righe.length, 'articolo', 'articoli'), num(o.righe.reduce((s, x) => s + x.q, 0)) + ' pz', L.length ? 'DDT ' + L.map(d => d.num).join(', ') : '', open(o) && dueOf(o) && shipSt(o) !== 'tutto' ? 'consegna prevista ' + dt(dueOf(o)) : ''].filter(Boolean).map(esc).join(' · ')}</small></span><span class="cs">${stChip(o)}${shipChip(o)}${trkOf(o) ? '<span class="chip blue">Tracciamento</span>' : ''}${w ? '<span class="chip late">Controlla</span>' : ''}</span><span class="am">${eur(o.imponibile)}</span></button>`;
  }
  function rowD(d) {
    const o = ordOf(d);
    return `<button type="button" class="or d" data-open="${esc(d.id)}"><span><b>DDT ${esc(d.num)}</b><small>${esc(dt(d.data))}</small></span><span><b>${esc(pzOfD(d))}</b><small>${['ordine ' + (d.ord || '—'), d.colli ? plur(d.colli, 'collo', 'colli') : '', carrier(d.corriere), num(d.righe.reduce((s, x) => s + x.q, 0)) + ' pz'].filter(Boolean).map(esc).join(' · ')}</small></span><span class="cs">${o ? (cmpBad(d).length ? '<span class="chip late">⚠ Non coincide con l\'ordine</span>' : '') : '<span class="chip late">Conferma non caricata</span>'}${tkProb(d) ? '<span class="chip late">Problema</span>' : tkIdx(d) === 4 ? '<span class="chip ok">Consegnato</span>' : d.track ? `<span class="chip blue">${esc(tkLabel(d))}</span>` : '<span class="chip">Senza tracciamento</span>'}${stepper(d, true)}</span></button>`;
  }

  function overview() {
    const O = orders(), D = ddts();
    if (!O.length && !D.length) return `<div class="card"><div class="empty" style="padding:50px 10px"><b style="font-size:16px;color:var(--ink)">Nessun documento ancora</b><br>Carica le conferme d'ordine e i DDT di Fischer in PDF, oppure trascinali in questa pagina (anche più file insieme, o uno zip).<br>Vengono letti, controllati e collegati tra loro in automatico.<br><br><button type="button" class="btn primary" data-up>+ Carica PDF</button></div></div>`;
    return FPAN.html({ orders, ddts, open, late, shipSt, shortOf, shipped, pzName, pzOfD, tkIdx, ordOf, ddtsOf, nextDel, dueOf, etaOf, checksO, checksD, stepper, PZ_LIST, esc, num, eur, dt, today });
  }
  // barra del filtro attivo: si vede sempre quando l'elenco non è completo
  const fbar = (n, tot, what) => { const f = [V.fpz && V.fpz !== '*' && `piazzale <b>${esc(V.fpz)}</b>`, V.q && `ricerca «<b>${esc(V.q)}</b>»`].filter(Boolean); if (!f.length || n === tot) return ''; return `<div class="fbar"><span>Stai vedendo <b>${num(n)}</b> ${n === 1 && what === 'ordini' ? 'ordine' : what} su ${num(tot)} · ${f.join(' · ')}</span><button type="button" class="btn sm" data-clearf>Mostra tutti</button></div>`; };
  function pzChips(names) {
    return names.length > 1 ? `<div class="chips">${[['', 'Tutti i piazzali'], ...names.sort((a, b) => a.localeCompare(b, 'it')).map(n => [n, n])].map(([k, l]) => `<button type="button" class="chip-f${V.fpz === k ? ' on' : ''}" data-fpz="${esc(k)}">${esc(l)}</button>`).join('')}</div>` : '';
  }
  // scelta del piazzale (primo livello di «Ordini» e «DDT»)
  function pzPicker(kind) {
    const O = orders(), D = ddts(), names = [...new Set([...Object.values(PZ_LIST), ...O.map(pzName), ...D.map(pzOfD)])].filter(n => n && n !== '—');
    const info = names.map(n => {
      const o = O.filter(x => pzName(x) === n), d = D.filter(x => pzOfD(x) === n), op = o.filter(open), lt = o.filter(late), vi = d.filter(x => tkIdx(x) < 4 && x.track);
      const last = (kind === 'ord' ? o : d).map(x => x.data).sort().pop() || '';
      return { n, o, d, op, lt, vi, last, tot: kind === 'ord' ? o.length : d.length };
    }).sort((a, b) => (b.tot > 0) - (a.tot > 0) || b.lt.length - a.lt.length || b.op.length - a.op.length || a.n.localeCompare(b.n, 'it'));
    const T = kind === 'ord' ? O.length : D.length;
    const card = (x, i) => { const st = !x.tot ? 'none' : kind === 'ord' ? (x.lt.length ? 'bad' : x.op.some(o => o.stato === 'spedito') ? 'go' : x.op.length ? 'open' : 'ok') : (x.d.some(z => tkProb(z)) ? 'bad' : x.vi.length ? 'go' : x.d.some(z => !z.track) ? 'open' : 'ok');
      const big = kind === 'ord' ? x.o.length : x.d.length, lab = kind === 'ord' ? (big === 1 ? 'ordine' : 'ordini') : 'DDT', nt = x.d.filter(z => !z.track).length;
      const sub = kind === 'ord' ? [x.op.length ? plur(x.op.length, 'aperto', 'aperti') : '', x.lt.length ? `${num(x.lt.length)} in ritardo` : ''] : [x.vi.length ? `${num(x.vi.length)} in viaggio` : '', nt ? `${num(nt)} senza tracciamento` : ''];
      return `<button type="button" class="pzc ${st}" data-fpz="${esc(x.n)}" style="--i:${i}" ${x.tot ? '' : 'disabled'}><span class="pzc-h"><i></i><b>${esc(x.n)}</b></span><span class="pzc-n"><b>${num(big)}</b> ${lab}</span><span class="pzc-s">${sub.filter(Boolean).map(esc).join(' · ') || (x.tot ? 'tutto in ordine' : 'nessun documento')}</span>${x.last ? `<span class="pzc-d">ultimo del ${esc(dt(x.last))}</span>` : ''}<span class="pzc-go" aria-hidden="true">›</span></button>`; };
    return `<div class="card"><div class="card-h"><h3>${kind === 'ord' ? 'Ordini' : 'DDT'} · scegli il piazzale</h3><span class="muted small">${kind === 'ord' ? plur(T, 'ordine', 'ordini') : plur(T, 'DDT', 'DDT')} in totale</span></div>
      <div class="pzg">${info.map(card).join('')}<button type="button" class="pzc all" data-fpz="*" style="--i:${info.length}"><span class="pzc-h"><i></i><b>Tutti i piazzali</b></span><span class="pzc-n"><b>${num(T)}</b> ${kind === 'ord' ? 'ordini' : 'DDT'}</span><span class="pzc-s">elenco completo</span><span class="pzc-go" aria-hidden="true">›</span></button></div></div>`;
  }
  const crumbs = parts => `<nav class="crumbs" aria-label="Percorso">${parts.map((p, i) => i < parts.length - 1 ? `<button type="button" ${p[1]}>${esc(p[0])}</button><i>›</i>` : `<b>${esc(p[0])}</b>`).join('')}</nav>`;
  function ordersView() {
    if (!V.fpz && !V.q && !V.fst) return pzPicker('ord');
    const O = orders();
    const is = (o, k) => k === 'aperti' ? open(o) : k === 'confermato' ? o.stato === 'confermato' : k === 'spedito' ? o.stato === 'spedito' : k === 'parte' ? open(o) && shipSt(o) === 'parte' : k === 'ritardo' ? late(o) : k === 'consegnato' ? o.stato === 'consegnato' : k === 'annullato' ? o.stato === 'annullato' : true;
    const R = O.filter(o => (!V.q || match(hayO(o), V.q)) && (!V.fpz || V.fpz === '*' || pzName(o) === V.fpz) && (!V.fst || is(o, V.fst)));
    const F = [['', 'Tutti'], ['aperti', 'Aperti'], ['confermato', 'Confermati'], ['spedito', 'In consegna'], ['parte', 'Spediti in parte'], ['ritardo', 'In ritardo'], ['consegnato', 'Consegnati'], ['annullato', 'Annullati']];
    return `${crumbs([['Ordini', 'data-pzback'], [V.fpz && V.fpz !== '*' ? V.fpz : 'Tutti i piazzali', '']])}<div class="card"><div class="card-h"><h3>${V.fpz && V.fpz !== '*' ? 'Ordini · ' + esc(V.fpz) : 'Tutti gli ordini'}</h3><span class="muted small">${plur(R.length, 'ordine', 'ordini')}</span></div>
      <div class="chips">${F.map(([k, l]) => { const n = O.filter(o => (!V.fpz || V.fpz === '*' || pzName(o) === V.fpz) && is(o, k)).length; return !k || n ? `<button type="button" class="chip-f${V.fst === k ? ' on' : ''}" data-fst="${k}">${l}<em>${num(n)}</em></button>` : ''; }).join('')}</div>
      ${V.q ? fbar(R.length, O.length, 'ordini') : ''}<div class="ol">${R.slice(0, V.lim).map(rowO).join('') || `<div class="empty">${O.length ? 'Nessun ordine con questi filtri' : 'Nessuna conferma d\'ordine caricata'}</div>`}</div>
      ${R.length > V.lim ? '<div style="text-align:center;margin-top:12px"><button type="button" class="btn sm" data-more>Mostra altri</button></div>' : ''}</div>`;
  }
  function ddtView() {
    if (!V.fpz && !V.q && !V.fst) return pzPicker('ddt');
    const D = ddts();
    const is = (d, k) => k === 'viaggio' ? tkIdx(d) < 4 : k === 'arrivati' ? tkIdx(d) === 4 : k === 'problema' ? !!tkProb(d) : k === 'senza' ? !ordOf(d) : k === 'notrk' ? !d.track : k === 'trk' ? !!d.track : true;
    const R = D.filter(d => (!V.q || match(hayD(d), V.q)) && (!V.fpz || V.fpz === '*' || pzOfD(d) === V.fpz) && (!V.fst || is(d, V.fst)));
    const F = [['', 'Tutti'], ['viaggio', 'In viaggio'], ['arrivati', 'Consegnati'], ['problema', 'Con problemi'], ['senza', 'Senza conferma'], ['notrk', 'Senza tracciamento'], ['trk', 'Con tracciamento']];
    return `${crumbs([['DDT', 'data-pzback'], [V.fpz && V.fpz !== '*' ? V.fpz : 'Tutti i piazzali', '']])}<div class="card"><div class="card-h"><h3>${V.fpz && V.fpz !== '*' ? 'DDT · ' + esc(V.fpz) : 'Tutti i DDT'}</h3><span class="muted small">${plur(R.length, 'DDT', 'DDT')}</span></div>
      <div class="chips">${F.map(([k, l]) => { const n = D.filter(d => (!V.fpz || V.fpz === '*' || pzOfD(d) === V.fpz) && is(d, k)).length; return !k || n ? `<button type="button" class="chip-f${V.fst === k ? ' on' : ''}" data-fst="${k}">${l}<em>${num(n)}</em></button>` : ''; }).join('')}</div>
      ${V.q ? fbar(R.length, D.length, 'DDT') : ''}<div class="ol">${R.slice(0, V.lim).map(rowD).join('') || `<div class="empty">${D.length ? 'Nessun DDT con questi filtri' : 'Nessun DDT caricato'}</div>`}</div>
      ${R.length > V.lim ? '<div style="text-align:center;margin-top:12px"><button type="button" class="btn sm" data-more>Mostra altri</button></div>' : ''}</div>`;
  }

  function orderDetail(o) {
    const L = ddtsOf(o), sh = shipped(o), st = shipSt(o), C = checksO(o);
    const names = [...new Set([...orders().map(pzName), ...Object.values(PZ_LIST)])].filter(n => n && n !== '—').sort((a, b) => a.localeCompare(b, 'it'));
    const kv = [['Destinatario', o.dest.rs], ['Indirizzo', [o.dest.via, [o.dest.cap, o.dest.citta, o.dest.prov].filter(Boolean).join(' ')].filter(Boolean).join(' · ')], ['Pagamento', o.pagamento], ['Corriere previsto', carrier(o.corriere)], ['Porto / resa', o.porto], ['Peso', o.peso ? num(o.peso, 3) + ' kg' : ''], ['Consegna prevista', dt(nextDel(o))], ['Magazzino Fischer', o.magForn], ['N. cliente', o.cliente]].filter(([, v]) => v);
    return `${crumbs([['Ordini', 'data-pzback'], [pzName(o), `data-fpz="${esc(pzName(o))}"`], ['Ordine ' + o.num, '']])}<div class="back"><button type="button" class="btn sm" data-back>‹ Indietro</button>${stChip(o)}${shipChip(o)}<span class="sp"></span>${o.pdf ? `<a class="btn sm" href="${esc(o.pdf)}" target="_blank" rel="noopener noreferrer">Apri PDF</a>` : ''}<button type="button" class="btn sm danger" data-del="${esc(o.id)}">Elimina</button></div>
      <div class="card"><div class="card-h"><h3>Ordine ${esc(o.num)} · ${esc(pzName(o))}</h3><span class="muted small">conferma del ${esc(dt(o.data))}</span></div>
        <div class="kv">${kv.map(([k, v]) => `<div><small>${k}</small><b>${esc(v)}</b></div>`).join('')}</div>
        <div class="acts"><label class="fld"><small>Piazzale</small><select data-pzsel="${esc(o.id)}">${names.map(n => `<option${pzName(o) === n ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
          <div class="fld"><small>Stato</small><div class="seg">${Object.keys(ST).map(k => `<button type="button" data-st="${k}" class="${o.stato === k ? 'on' : ''}">${ST[k]}</button>`).join('')}</div></div></div></div>
      <div class="card"><div class="card-h"><h3>Spedizioni</h3><span class="muted small">${L.length ? `${plur(L.length, 'DDT', 'DDT')} · ${st === 'tutto' ? 'spedito tutto' : 'spedito in parte'}` : 'nessun DDT caricato'}</span></div>
        ${L.length ? `<div class="ol">${L.map(rowD).join('')}</div><p class="muted small" style="margin:8px 2px 14px">Apri un DDT per vedere tracciamento e dettagli e per preparare la mail al piazzale.</p>` : `<div class="muted small" style="margin:0 0 10px">Nessun DDT ancora: quando arriva caricalo con «+ Carica PDF» e si collega da solo tramite il numero d'ordine ${esc(o.num)}. Se hai già il link del corriere, incollalo qui.</div>${trkPanel('o', o)}`}
        <div class="mx-wrap"><table class="mx"><thead><tr><th class="l">Codice</th><th class="l">Descrizione</th><th>Confermato</th><th>Spedito</th><th>Da spedire</th></tr></thead><tbody>${o.righe.map(x => { const q = sh.get(x.cod) || 0, r = x.q - q; return `<tr><td class="l">${esc(x.cod)}</td><td class="l"><span class="pdc">${pf(x.cod)}<span>${esc(x.desc)}</span></span></td><td>${num(x.q)} ${esc(x.um)}</td><td><b>${num(q)}</b></td><td>${r > 0 ? `<span class="chip soon">${num(r)}</span>` : r < 0 ? `<span class="chip late">+${num(-r)}</span>` : '<span class="chip ok">0</span>'}</td></tr>`; }).join('')}</tbody></table></div></div>
      <div class="card"><div class="card-h"><h3>Articoli e prezzi</h3><span class="muted small">IVA esclusa</span></div><div class="mx-wrap"><table class="mx"><thead><tr><th class="l">Codice</th><th class="l">Descrizione</th><th>Quantità</th><th>Prezzo</th><th>Sconto</th><th>Importo</th><th>Consegna prevista</th></tr></thead><tbody>
        ${o.righe.map(x => `<tr><td class="l">${esc(x.cod)}</td><td class="l"><span class="pdc">${pf(x.cod)}<span>${esc(x.desc)}${x.ean ? `<small>EAN ${esc(x.ean)}</small>` : ''}</span></span></td><td>${num(x.q)} ${esc(x.um)}</td><td>${eur(x.prezzo)}<small>per ${num(x.per || 1)} ${esc(x.umPrezzo || x.um)}</small></td><td>${x.scontoTxt ? esc(x.scontoTxt) : x.sconto ? num(x.sconto, 2) + '%' : '—'}</td><td><b>${eur(x.importo)}</b></td><td>${x.consegna ? esc(dt(x.consegna)) : '—'}</td></tr>`).join('')}</tbody></table></div>
        <div class="tot"><div><span>Importo righe</span><b>${eur(o.importoRighe)}</b></div>${o.scontoImp ? `<div><span>Sconto di testata ${num(o.scontoPct, 2)}%</span><b>− ${eur(o.scontoImp)}</b></div>` : ''}${o.spese ? `<div><span>Spese di spedizione</span><b>${eur(o.spese)}</b></div>` : ''}<div><span>Imponibile</span><b>${eur(o.imponibile)}</b></div><div><span>IVA ${num(o.ivaPct)}%</span><b>${eur(o.iva)}</b></div><div class="tt"><span>Totale ordine</span><b>${eur(o.totale)}</b></div></div></div>
      <div class="grid2"><div><div class="card"><div class="card-h"><h3>Controlli</h3><span class="muted small">${C.some(c => c.t === 'warn') ? 'da verificare' : 'i numeri tornano'}</span></div>${ckHtml(C, 'Quantità, prezzi, sconto, IVA e totale sono coerenti')}</div></div>
      <div><div class="card"><div class="card-h"><h3>Storico</h3><span class="muted small">movimentazioni dell'ordine</span></div>
        <div class="mv">${(o.mov || []).slice().reverse().map(v => `<div><i></i><span><b>${esc(v.n)}</b><small>${esc(dt(v.d))}${v.st ? ' · ' + esc(ST[v.st] || '') : ''}</small></span></div>`).join('') || '<div class="empty">Nessuna movimentazione</div>'}</div>
        <div class="note"><input type="text" id="note" placeholder="Aggiungi una nota (es. merce arrivata, collo danneggiato…)" autocomplete="off"><button type="button" class="btn sm" data-note="${esc(o.id)}">Aggiungi</button></div></div></div></div>`;
  }

  // riquadro rosso in alto quando il DDT non coincide con la conferma d'ordine
  function cmpAlert(d) {
    const bad = cmpBad(d); if (!bad.length) return '';
    return `<div class="cmp-alert" role="alert"><div class="cmp-ic">!</div><div><b>Il DDT non coincide con la conferma d'ordine ${esc(ordOf(d).num)}</b>
      <ul>${bad.map(r => `<li><span class="pdc">${pf(r.cod)}<span><b>${esc(r.st[1])}</b> ${esc(r.desc)} <em class="cmp-cod">${esc(r.cod)}</em><small>ordinati ${num(r.oq)}${r.p ? ` · già spediti ${num(r.p)}` : ''} · in questo DDT ${num(r.q)} ${esc(r.um || '')}</small></span></span></li>`).join('')}</ul>
      <p>Controlla con Fischer prima di inoltrare il DDT al piazzale.</p></div></div>`;
  }
  // confronto articolo per articolo
  function cmpCard(d) {
    const R = cmpD(d), o = ordOf(d), nb = R.filter(r => r.st[0] === 'bad').length;
    const chip = r => `<span class="chip ${({ bad: 'late', wait: 'soon', ok: 'ok' })[r.st[0]]}">${r.st[0] === 'ok' ? '✓ ' : r.st[0] === 'bad' ? '⚠ ' : ''}${esc(r.st[1])}</span>`;
    return `<div class="card cmp ${nb ? 'has-bad' : ''}"><div class="card-h"><h3>Articoli · confronto con l'ordine ${esc(o.num)}</h3><span class="muted small">${nb ? `<b class="cmp-n">${plur(nb, 'differenza', 'differenze')}</b>` : '✓ coincide con la conferma d\'ordine'}</span></div>
      <div class="mx-wrap"><table class="mx cmp-t"><thead><tr><th class="l">Articolo</th><th>Ordinato</th><th>Già spedito</th><th>In questo DDT</th><th class="c">Esito</th></tr></thead><tbody>
      ${R.map((r, i) => `<tr class="cmp-${r.st[0]}${r.inD ? '' : ' cmp-out'}" style="--n:${i}"><td class="l" data-label="Articolo"><span class="pdc">${pf(r.cod)}<span><b>${esc(r.desc)}</b><small>${esc(r.cod)}</small></span></span></td>
        <td data-label="Ordinato">${r.oq ? num(r.oq) : '—'}</td><td data-label="Già spedito">${r.p ? num(r.p) : '—'}</td><td data-label="In questo DDT"><b>${r.inD ? num(r.q) + ' ' + esc(String(r.um || '').toLowerCase()) : '—'}</b></td><td class="c" data-label="Esito">${chip(r)}</td></tr>`).join('')}</tbody></table></div></div>`;
  }
  function ddtDetail(d) {
    const o = ordOf(d), C = checksD(d), oq = new Map(o ? o.righe.map(x => [x.cod, x.q]) : []);
    const kv = [['Destinatario', d.dest.rs], ['Indirizzo', [d.dest.via, [d.dest.cap, d.dest.citta, d.dest.prov].filter(Boolean).join(' ')].filter(Boolean).join(' · ')], ['Corriere', carrier(d.corriere)], ['Colli', d.colli ? String(d.colli) : ''], ['Peso', d.peso ? num(d.peso, 3) + ' kg' : ''], ['N. consegna Fischer', d.consegna], ['Porto / resa', d.porto], ['Causale', d.causale], ['Magazzino Fischer', d.magForn], ['N. cliente', d.cliente]].filter(([, v]) => v);
    return `${crumbs([['DDT', 'data-pzback'], [pzOfD(d), `data-fpz="${esc(pzOfD(d))}"`], ['DDT ' + d.num, '']])}<div class="back"><button type="button" class="btn sm" data-back>‹ Indietro</button>${o ? '' : '<span class="chip late">Conferma non caricata</span>'}<span class="chip ${d.track ? 'blue' : ''}">${d.track ? 'Con tracciamento' : 'Senza tracciamento'}</span><span class="sp"></span>${d.mail ? `<span class="chip ok" title="Ultima mail preparata">Mail il ${esc(dt(d.mail))}</span>` : ''}<button type="button" class="btn sm primary" data-mail="${esc(d.id)}">✉ Mail al piazzale</button>${d.pdf ? `<a class="btn sm" href="${esc(d.pdf)}" target="_blank" rel="noopener noreferrer">Apri PDF</a>` : ''}<button type="button" class="btn sm danger" data-del="${esc(d.id)}">Elimina</button></div>
      ${cmpAlert(d)}
      <div class="card"><div class="card-h"><h3>DDT ${esc(d.num)} · ${esc(pzOfD(d))}</h3><span class="muted small">del ${esc(dt(d.data))}</span></div>
        <div class="kv">${kv.map(([k, v]) => `<div><small>${k}</small><b>${esc(v)}</b></div>`).join('')}</div>
        <div class="acts"><div class="fld"><small>Conferma d'ordine</small>${o ? `<button type="button" class="chip-f" data-open="${esc(o.id)}">Ordine ${esc(o.num)} del ${esc(dt(o.data))} ›</button>` : `<b>${d.ord ? 'ordine ' + esc(d.ord) + ' non ancora caricato' : 'non indicata'}</b>`}</div>
</div>
        ${d.colliN && d.colliN.length ? `<div class="fld" style="margin-top:6px"><small>Segnacollo</small><b>${d.colliN.map(esc).join(' · ')}</b></div>` : ''}
        ${d.istr ? `<p class="muted small" style="margin:12px 0 0">${esc(d.istr)}</p>` : ''}</div>
      <div class="card"><div class="card-h"><h3>Spedizione</h3><span class="muted small">${esc(tkLabel(d) || 'senza tracciamento')}</span></div>${trkPanel('d', d)}</div>
      ${o ? cmpCard(d) : `<div class="card"><div class="card-h"><h3>Articoli consegnati</h3><span class="muted small">${plur(d.righe.length, 'riga', 'righe')}</span></div><div class="mx-wrap"><table class="mx"><thead><tr><th class="l">Codice</th><th class="l">Descrizione</th><th>Quantità</th></tr></thead><tbody>${d.righe.map(x => `<tr><td class="l">${esc(x.cod)}</td><td class="l"><span class="pdc">${pf(x.cod)}<span>${esc(x.desc)}${x.ean ? `<small>EAN ${esc(x.ean)}</small>` : ''}</span></span></td><td><b>${num(x.q)} ${esc(x.um)}</b></td></tr>`).join('')}</tbody></table></div></div>`}
      <div class="card"><div class="card-h"><h3>Controlli</h3><span class="muted small">${C.some(c => c.t === 'warn') ? 'da verificare' : 'tutto torna'}</span></div>${ckHtml(C, 'Articoli e destinazione coincidono con la conferma d\'ordine')}</div>`;
  }
  const PZ_LIST = { RM: 'San Cesareo', TO: 'Torino', VE: 'Venezia', VR: 'Verona', MI: 'Gorgonzola', RA: 'Ravenna', RN: 'Rimini', BO: 'Bologna', PI: 'Pisa', TE: 'Corropoli', PE: 'Pescara' };

  /* ---------- tracciamento automatico ---------- */
  // unisce la lettura del corriere con gli aggiornamenti a mano e aggiorna l'ordine; restituisce i documenti da salvare
  function applyInfo(x, info, url) {
    const n = clone(x); n.track = url;
    const old = (n.trk && n.trk.ev) || [], prev = new Set(old.filter(e => e.src === 'auto').map(e => e.id));
    n.trk = { ...(n.trk || {}), ev: [...old.filter(e => e.src !== 'auto'), ...info.ev] };
    if (info.eta) { n.trk.eta = info.eta; n.trk.etaTipo = info.etaTipo; }
    n.trk.auto = { fonte: info.fonte, ref: info.ref, carr: info.carr, dest: info.dest, stato: info.stato, agg: info.agg };
    const nuovi = info.ev.filter(e => !prev.has(e.id)), out = [n];
    const o0 = n.tipo === 'ordine' ? n : ordOf(n), o = o0 && o0 !== n ? clone(o0) : o0;
    if (o) {
      o.mov = [...(o.mov || []), ...nuovi.map(e => ({ d: e.d, st: '', n: `Spedizione: ${(TS.find(t => t[0] === e.st) || ['', e.st === 'problema' ? 'Problema / giacenza' : e.st])[1]}${e.luogo ? ' · ' + e.luogo : ''}${n.tipo === 'ddt' ? ' (DDT ' + n.num + ')' : ''} · da ${info.fonte}` }))];
      const f = tkIdx(n);
      if (f >= 0 && f < 4 && o.stato === 'confermato') { o.stato = 'spedito'; o.mov.push({ d: today(), st: 'spedito', n: 'Merce in consegna' }); }
      if (f === 4 && open(o)) {
        const all = n.tipo === 'ddt' ? ddtsOf(o).map(z => z.id === n.id ? n : z) : [];
        if (n === o || (shipSt(o) === 'tutto' && all.every(z => tkIdx(z) === 4))) { o.stato = 'consegnato'; o.mov.push({ d: today(), st: 'consegnato', n: 'Merce consegnata al piazzale' }); }
      }
      if (o !== n) out.push(o);
    }
    return out;
  }
  const cityKey = s => String(s || '').toLowerCase().replace(/\s*\([a-z]{2}\)\s*$/, '').trim();
  // a chi appartiene il link: DDT con lo stesso numero di consegna Fischer, altrimenti ordine aperto dello stesso piazzale
  function ownerOf(info, pref) {
    const D = ddts().find(d => info.ref && d.consegna === info.ref); if (D) return D;
    const c = cityKey(info.dest && info.dest.citta), same = x => c && [x.pz, x.pzMan, x.dest && x.dest.citta, x.dest && x.dest.mag].some(v => cityKey(v) === c);
    if (pref && (pref.tipo === 'ordine' || !pref.consegna || pref.consegna === info.ref) && (!c || same(pref) || pref.tipo === 'ordine')) return pref;
    const O = orders().filter(o => open(o) && same(o));
    return O.find(o => !trkOf(o)) || O[0] || (pref && pref.tipo === 'ordine' ? pref : null);
  }
  async function pasteLink(url, pref) {
    if (!okUrl(url)) return toast('Il link deve iniziare con https://');
    let info = null;
    try { busy('Leggo la spedizione dal corriere…'); info = await Store.track(url); }
    catch (e) { busy(); if (pref) { const n = clone(pref); n.track = url; await save([n], 'Link salvato. Lettura automatica non riuscita: ' + e.message); } else toast('Lettura non riuscita: ' + e.message); return; }
    finally { busy(); }
    const ow = ownerOf(info, pref);
    if (!ow) return toast(`Il link è della consegna ${info.ref || '—'} per ${info.dest.citta || info.dest.nome || '—'}: nessun DDT od ordine aperto corrispondente. Carica prima la conferma d'ordine o il DDT.`);
    const out = applyInfo(DOCS.get(ow.id), info, url);
    // il link non resta su un altro documento
    [...DOCS.values()].filter(x => x.id !== ow.id && x.track === url && !out.some(y => y.id === x.id)).forEach(x => { const y = clone(x); y.track = ''; delete y.trk; out.push(y); });
    if (pref && pref.id !== ow.id && pref.track === url && !out.some(y => y.id === pref.id)) { const y = clone(pref); y.track = ''; delete y.trk; out.push(y); }
    V.open = ow.id;
    await save(out, `${ow.tipo === 'ddt' ? 'DDT ' + ow.num : 'Ordine ' + ow.num} · ${ow.tipo === 'ddt' ? pzOfD(ow) : pzName(ow)}: ${tkLabel(out[0])}${pref && pref.id !== ow.id ? ' (il link era di questa spedizione: collegato qui)' : ''}`);
  }
  async function refreshAll(force) {
    if (mode() !== 'google') return;
    try { await Store.refresh(); await reload(true); }
    catch (e) { if (force) toast('Aggiornamento non riuscito: ' + e.message); }
  }

  /* ---------- disegno ---------- */
  // titolo grande della pagina, parola per parola (come l'intestazione della panoramica)
  const words = t => esc(t).split(' ').map((w, i) => `<span class="word" style="--i:${i}">${w}</span>`).join(' ');
  function pageHead(doc) {
    if (doc) {
      const o = doc.tipo === 'ordine';
      return `<section class="phead"><p class="eyebrow">${o ? `Conferma d'ordine del ${esc(dt(doc.data))}` : `Documento di trasporto del ${esc(dt(doc.data))}`}</p><h1>${words(`${o ? 'Ordine' : 'DDT'} ${doc.num}`)}</h1><p class="psub">${esc(o ? pzName(doc) : pzOfD(doc))}${o ? ' · ' + esc(stLabel(doc)) : ordOf(doc) ? ' · ordine ' + esc(doc.ord) : ''}</p></section>`;
    }
    if (V.tab === 'lst' && window.FLST) return FLST.head(V.prod);
    if (V.tab === 'ord') { const O = orders(), a = O.filter(open).length; return `<section class="phead"><p class="eyebrow">Conferme d'ordine Fischer</p><h1>${words('Ordini')}</h1><p class="psub">${num(O.length)} in totale · ${num(a)} ${a === 1 ? 'aperto' : 'aperti'}</p></section>`; }
    if (V.tab === 'ddt') { const D = ddts(), v = D.filter(d => tkIdx(d) < 4).length; return `<section class="phead"><p class="eyebrow">Documenti di trasporto</p><h1>${words('DDT e spedizioni')}</h1><p class="psub">${num(D.length)} DDT · ${num(v)} in viaggio</p></section>`; }
    return '';
  }
  function navSync(anim) {
    const nb = document.querySelector('.nav-badge'); if (nb && window.FLST) { const n = FLST.alerts().length; nb.hidden = !n; nb.textContent = n; }
    const doc = V.open && DOCS.get(V.open), cur = doc ? (doc.tipo === 'ordine' ? 'ord' : 'ddt') : V.tab;
    document.querySelectorAll('.nav-tab').forEach(b => b.classList.toggle('on', b.dataset.tab === cur));
    const b = document.querySelector('.nav-tab.on'), bub = document.querySelector('.nav-bubble');
    if (b && bub) { if (!anim) bub.style.transition = 'none'; bub.style.width = b.offsetWidth + 'px'; bub.style.height = b.offsetHeight + 'px'; bub.style.transform = `translate(${b.offsetLeft}px, ${b.offsetTop}px)`; if (!anim) { bub.offsetWidth; bub.style.transition = ''; } bub.classList.add('in'); }
  }
  function render() {
    const m = mode(), mb = $('#mode');
    mb.className = 'mode tool' + (m === 'google' ? ' on' : m === 'prova' ? ' prova' : ''); mb.querySelector('span').textContent = m === 'google' ? 'Google Foglio' : m === 'prova' ? 'Prova' : 'Non collegato';
    mb.title = m === 'google' ? 'Collegato al Google Foglio' : m === 'prova' ? 'Prova: i dati restano solo in questo browser' : 'Collega il Google Foglio';
    if (V.open && !DOCS.has(V.open)) V.open = '';
    const doc = V.open && DOCS.get(V.open);
    const body = doc ? (doc.tipo === 'ordine' ? orderDetail(doc) : ddtDetail(doc)) : V.tab === 'ord' ? ordersView() : V.tab === 'ddt' ? ddtView() : V.tab === 'lst' && window.FLST ? (V.prod ? FLST.detail(V) : FLST.view(V)) : overview();
    const q = $('#q'); if (q && document.activeElement !== q && q.value !== V.q) q.value = V.q;
    const app = $('#app'), key = (doc ? 'doc:' + doc.id : V.tab === 'lst' ? 'lst|' + (V.prod || '') : V.tab + '|' + (V.tab === 'pan' ? '' : V.fpz || (V.fst || V.q ? '*' : '')));
    const changed = app.dataset.k !== key;
    const html = `${pageHead(doc)}${body}`;
    // stessi dati, stessa pagina (es. aggiornamento in sottofondo): nessun ridisegno, nessuno scatto
    if (!changed && app.__h === html) return;
    const paint = () => {
      const prev = app.dataset.k; if (changed && prev) (V.scr || (V.scr = {}))[prev] = scrollY;
      app.classList.toggle('settled', !changed); app.dataset.k = key; app.__h = html;
      app.innerHTML = html;
      // tornando indietro si ritrova il punto dell'elenco dove si era; andando avanti si parte dall'alto
      if (changed && prev) window.scrollTo(0, document.documentElement.dataset.vt === 'back' && V.scr ? (V.scr[key] || 0) : 0);
      app.querySelectorAll('.ol > .or').forEach((r, i) => r.style.setProperty('--n', i));
    };
    if (changed && app.dataset.k && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const rank = k => /^doc:/.test(k) ? 30 : /^pan/.test(k) ? 0 : (/^ord/.test(k) ? 1 : /^ddt/.test(k) ? 2 : 3) + (/\|.+/.test(k) ? 10 : 0);
      document.documentElement.dataset.vt = rank(key) >= rank(app.dataset.k) ? 'fwd' : 'back';
      // ingresso della nuova pagina con un'animazione propria (le «view transition» del browser su alcuni PC fanno un lampo nero)
      paint(); after(); app.classList.remove('pg-in', 'pg-back'); void app.offsetWidth; app.classList.add('pg-in'); if (document.documentElement.dataset.vt === 'back') app.classList.add('pg-back');
      clearTimeout(app.__pg); app.__pg = setTimeout(() => app.classList.remove('pg-in', 'pg-back'), 600); return;
    }
    paint();
    after();
  }
  function after() {
    const app = $('#app'), doc = V.open && DOCS.get(V.open);
    navSync(true);
    app.querySelectorAll('table.mx').forEach(t => { const H = [...t.querySelectorAll('thead th')].map(th => th.textContent.trim()); t.querySelectorAll('tbody tr').forEach(tr => [...tr.children].forEach((td, i) => { if (H[i]) td.dataset.label = H[i]; })); });
    if (!doc && V.tab === 'lst' && window.FLST) FLST.after(app, V);
    if (!doc && V.tab === 'pan') { if (V.anim) V.introAt = Date.now(); FPAN.after(app, V.anim, { eur, num, esc }); V.anim = false; V.seen = true; }
  }
  addEventListener('resize', () => navSync(false));

  /* ---------- avvisi ---------- */
  let tT;
  function toast(m) {
    const o = $('.toast'); if (o) o.remove();
    const t = document.createElement('div'); t.className = 'toast' + (/^(Sei senza linea|Google Foglio lento|Il Google Foglio non|Non |Problemi|Lettura non|Accesso non|Dati non|Aggiornamento non|Il link deve|Si possono|Collega prima|L'indirizzo)/.test(m) ? ' err' : ''); t.textContent = m; document.body.appendChild(t);
    clearTimeout(tT); tT = setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 320); }, 4200);
  }
  function busy(m) {
    let b = $('.busy'); if (!m) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('div'); b.className = 'busy'; b.innerHTML = '<div><i class="ring"></i><span></span><i class="bar"><i></i></i></div>'; document.body.appendChild(b); }
    const pr = /(\d+) di (\d+)/.exec(m), bar = b.querySelector('.bar');
    b.querySelector('span').textContent = m; bar.classList.toggle('ind', !pr); if (pr) bar.style.setProperty('--p', `${Math.round(+pr[1] / +pr[2] * 100)}%`);
  }

  /* ---------- salvataggio ---------- */
  async function save(docs, msg, later) {
    docs.forEach(d => { DOCS.set(d.id, d); mark(d.id); }); if (later) setTimeout(() => { const a = document.activeElement; if (!a || !a.closest('[data-tku]')) render(); }, 400); else render();
    try { await Store.save(docs); if (msg) toast(msg); }
    catch (e) { toast('Non salvato sul Google Foglio: ' + e.message); }
  }

  /* ---------- caricamento PDF ---------- */
  // impronta del contenuto: serve a dire se un doppione è identico o diverso da quello già salvato
  const finger = d => JSON.stringify([d.num, d.data, (d.righe || []).map(x => [x.cod, x.q, x.importo || 0]), d.totale || 0, d.colli || 0, d.ord || '']);
  // chiede cosa fare dei documenti già caricati
  function askDup(list) {
    return new Promise(res => {
      const d = document.createElement('div'); d.className = 'dlg';
      const diff = list.filter(x => !x.same).length;
      d.innerHTML = `<form class="dup"><h3>${list.length === 1 ? 'Documento già caricato' : `${list.length} documenti già caricati`}</h3>
        <p>${list.length === 1 ? 'Questo documento è già presente nel gestionale.' : 'Questi documenti sono già presenti nel gestionale.'} ${diff ? 'Quelli segnati «diverso» non coincidono con la versione salvata: se Fischer ti ha mandato una versione corretta, aggiornali.' : 'Sono identici a quelli salvati: puoi saltarli.'}</p>
        <div class="dup-l">${list.map(x => `<div class="dup-r"><span class="dup-i ${x.tipo}">${x.tipo === 'ddt' ? 'DDT' : 'ORD'}</span><span><b>${x.tipo === 'ddt' ? 'DDT' : 'Ordine'} ${esc(x.num)}</b><small>${esc(x.pz || '')}${x.creato ? ' · caricato il ' + esc(dt(x.creato.slice(0, 10))) : ''}${x.batch ? ' · presente 2 volte in questo caricamento' : ''}</small></span>${x.batch && !x.ex ? '<span class="chip">ripetuto</span>' : x.same ? '<span class="chip ok">identico</span>' : '<span class="chip soon">diverso</span>'}</div>`).join('')}</div>
        <div class="row"><button type="button" class="btn sm" data-skip>Salta i doppioni</button><button type="button" class="btn primary" data-upd>Aggiorna con i nuovi</button></div></form>`;
      document.body.appendChild(d);
      d.addEventListener('click', e => { if (e.target.closest('[data-skip]')) { d.remove(); res(false); } else if (e.target.closest('[data-upd]')) { d.remove(); res(true); } });
    });
  }
  async function load(files) {
    if (!mode()) return setup();
    const bad = [], up = []; let nO = 0, nD = 0, nUpd = 0, nSkip = 0, warn = 0, last = '';
    try {
      busy('Preparo i file…');
      const docs = [];
      for (const f of files) { if (/\.zip$/i.test(f.name) || f.type === 'application/zip') { try { docs.push(...await FP.unzip(f)); } catch (e) { bad.push(`${f.name}: ${e.message}`); } } else docs.push(f); }
      // 1) lettura di tutti i file
      const read = []; let i = 0;
      for (const f of docs) {
        i++; busy(`Leggo ${i} di ${docs.length}…`);
        try { const u8 = new Uint8Array(await f.arrayBuffer()), r = await FP.read(u8.slice()); read.push({ f, u8, tipo: r.tipo, doc: r.doc }); }
        catch (e) { bad.push(`${f.name}: ${e.message}`); }
      }
      // 2) doppioni: già nel gestionale, o lo stesso documento due volte in questo caricamento
      const seen = new Map(), todo = [], dups = [];
      read.forEach(r => {
        const id = r.doc.id, ex = DOCS.get(id), prev = seen.get(id);
        if (prev) { const x = dups.find(y => y.id === id); if (x) x.batch = true; else dups.push({ id, num: r.doc.num, tipo: r.tipo, pz: r.doc.pz, ex: !!ex, creato: ex && ex.creato, same: true, batch: true }); nSkip++; return; }
        seen.set(id, r);
        if (ex) { dups.push({ id, num: r.doc.num, tipo: r.tipo, pz: ex.tipo === 'ordine' ? pzName(ex) : pzOfD(ex), ex: true, creato: ex.creato, same: finger(ex) === finger(r.doc), r }); return; }
        todo.push(r);
      });
      const exDups = dups.filter(x => x.ex);
      if (exDups.length) { busy(); const upd = await askDup(dups); if (upd) exDups.forEach(x => todo.push(x.r || seen.get(x.id))); else nSkip += exDups.length; }
      // 3) salvataggio
      i = 0;
      for (const { f, u8, tipo, doc } of todo) {
        i++;
        try {
          const ex = DOCS.get(doc.id);
          const d = { ...doc, tipo, nomeFile: f.name, track: ex ? ex.track || '' : '', pdf: ex ? ex.pdf || '' : '', creato: ex ? ex.creato : new Date().toISOString() };
          if (ex && ex.trk) d.trk = ex.trk;
          if (tipo === 'ordine') { d.stato = ex ? ex.stato : 'confermato'; d.mov = ex ? (ex.mov || []) : [{ d: today(), st: 'confermato', n: 'Conferma d\'ordine caricata' }]; if (ex && ex.pzMan) d.pzMan = ex.pzMan; if (ex) d.mov = [...d.mov, { d: today(), st: '', n: 'Conferma ricaricata e aggiornata' }]; }
          if (!d.pdf && mode() === 'google') { busy(`Salvo il PDF ${i} di ${todo.length} su Drive…`); try { d.pdf = await Store.pdf(`Fischer ${tipo === 'ddt' ? 'DDT' : 'ordine'} ${d.num} ${d.data}.pdf`, u8); } catch (e) { bad.push(`${f.name}: PDF non archiviato (${e.message})`); } }
          DOCS.set(d.id, d); mark(d.id); up.push(d); last = d.id; ex ? nUpd++ : tipo === 'ddt' ? nD++ : nO++;
          // collegamenti: DDT nuovo → ordine «In consegna»; conferma nuova con DDT già caricati → «In consegna»
          if (tipo === 'ddt' && !d.track && d.consegna) { const h = [...DOCS.values()].find(x => x.id !== d.id && x.trk && x.trk.auto && x.trk.auto.ref === d.consegna); if (h) { d.track = h.track; d.trk = clone(h.trk); if (h.tipo === 'ordine') { h.track = ''; delete h.trk; if (!up.includes(h)) up.push(h); } } }
          if (tipo === 'ddt' && !ex) { const o = ordOf(d); if (o) { const sp = o.stato === 'confermato'; if (sp) o.stato = 'spedito'; o.mov = [...(o.mov || []), { d: today(), st: sp ? 'spedito' : '', n: `DDT ${d.num} del ${dt(d.data)} caricato${d.colli ? ' · ' + plur(d.colli, 'collo', 'colli') : ''}${d.corriere ? ' · ' + carrier(d.corriere) : ''}` }]; if (!up.includes(o)) up.push(o); } }
          if (tipo === 'ordine' && !ex) { const L = ddtsOf(d); if (L.length) { d.stato = 'spedito'; d.mov.push({ d: today(), st: 'spedito', n: `Collegata ${L.length === 1 ? 'al DDT' : 'ai DDT'} ${L.map(x => x.num).join(', ')} già caricat${L.length === 1 ? 'o' : 'i'}` }); } }
          if ((tipo === 'ddt' ? checksD(d) : checksO(d)).some(c => c.t === 'warn' && c.h !== 'In ritardo')) warn++;
        } catch (e) { bad.push(`${f.name}: ${e.message}`); }
      }
      if (up.length) { busy('Salvo…'); await Store.save([...new Set(up)]); }
    } catch (e) { bad.push(e.message); }
    finally { busy(); }
    if (nO + nD + nUpd === 1 && last) V.open = last;
    render();
    const parts = [nO ? plur(nO, 'conferma caricata', 'conferme caricate') : '', nD ? plur(nD, 'DDT caricato', 'DDT caricati') : '', nUpd ? plur(nUpd, 'documento aggiornato', 'documenti aggiornati') : '', nSkip ? plur(nSkip, 'doppione saltato', 'doppioni saltati') : ''].filter(Boolean).join(' · ');
    toast(parts ? `${parts}${warn ? ` · ${warn} da controllare` : ''}${bad.length ? ` · ${bad.length} non letti` : ''}` : `Non letto: ${bad[0] || 'file non valido'}`);
    if (bad.length && parts) setTimeout(() => toast('Problemi: ' + bad.slice(0, 3).join(' | ')), 4300);
  }


  function pasteDlg() {
    if (mode() !== 'google') return toast('Collega prima il Google Foglio: la lettura automatica passa dallo script');
    const d = document.createElement('div'); d.className = 'dlg';
    d.innerHTML = `<form><h3>Incolla il link di tracciamento</h3><p>Leggo la spedizione dal corriere e la collego da sola al DDT giusto (stesso numero di consegna Fischer) o all'ordine aperto dello stesso piazzale.</p>
      <input type="url" name="u" placeholder="https://view.shippeo.com/…" required autocomplete="off"><div class="row"><button type="button" class="btn sm" data-x>Annulla</button><button class="btn primary">Collega</button></div></form>`;
    document.body.appendChild(d); const f = d.querySelector('form'); f.u.focus();
    d.addEventListener('click', e => { if (e.target.closest('[data-x]') || e.target === d) d.remove(); });
    f.addEventListener('submit', e => { e.preventDefault(); const u = f.u.value.trim(); d.remove(); pasteLink(u, null); });
  }
  /* ---------- collegamento al Google Foglio ---------- */
  function setup() {
    const d = document.createElement('div'), on = mode() === 'google'; d.className = 'dlg';
    d.innerHTML = on ? `<form><h3>Collegato al Google Foglio</h3>
      <p>Per far entrare un collega senza fargli inserire niente, mandagli il <b>link di invito</b>: contiene già il codice di accesso. Chi ha questo link può vedere e modificare ordini e DDT, quindi mandalo solo alle persone giuste.</p>
      <div class="invite"><input type="text" readonly value="${esc(inviteLink())}" aria-label="Link di invito"><button type="button" class="btn primary" data-copy>Copia link di invito</button></div>
      <div class="row"><button type="button" class="btn sm" data-mset2>Mail ai piazzali: indirizzi e firma</button></div><div class="row"><button type="button" class="btn sm danger" data-out>Scollega questo browser</button><button type="button" class="btn sm" data-x>Chiudi</button></div></form>`
      : `<form><h3>Accesso</h3>
      <p>Se un collega ti ha mandato il link di invito, aprilo e entri subito. Altrimenti inserisci il codice di accesso.</p>
      <label class="fld"><small>Codice di accesso</small><input type="password" name="key" value="${esc(cfg.key || '')}" required autocomplete="off"></label>
      <details class="adv"><summary>Indirizzo dello script (avanzate)</summary><label class="fld"><small>https://script.google.com/macros/s/…/exec</small><input type="url" name="url" value="${esc(cfg.url || SCRIPT_URL)}"></label></details>
      <div class="row"><button type="button" class="btn sm" data-prova>Usa in prova (senza Google)</button>${mode() ? '<button type="button" class="btn sm" data-x>Annulla</button>' : ''}<button class="btn primary">Entra</button></div></form>`;
    document.body.appendChild(d);
    const f = d.querySelector('form');
    d.addEventListener('click', async e => {
      if (e.target.closest('[data-x]')) d.remove();
      if (e.target.closest('[data-mset2]')) { d.remove(); if (window.FMAIL) FMAIL.settings(); }
      if (e.target.closest('[data-prova]')) { cfg = { prova: true }; LS.set('fo_cfg', cfg); d.remove(); boot(); }
      if (e.target.closest('[data-out]') && confirm('Scollegare questo browser? I dati restano nel Google Foglio.')) { cfg = {}; LS.set('fo_cfg', cfg); try { localStorage.removeItem(CACHE); } catch { } DOCS = new Map(); d.remove(); boot(); }
      if (e.target.closest('[data-copy]')) { const i = d.querySelector('.invite input'); try { await navigator.clipboard.writeText(i.value); toast('Link di invito copiato: incollalo in un messaggio al collega'); } catch { i.select(); document.execCommand('copy'); toast('Link di invito copiato'); } }
    });
    if (!on) f.addEventListener('submit', async e => {
      e.preventDefault(); const url = (f.url.value || SCRIPT_URL).trim(), key = f.key.value.trim();
      if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) return toast('L\'indirizzo deve essere quello dell\'app web: https://script.google.com/macros/s/…/exec');
      const old = cfg; cfg = { url, key };
      try { busy('Controllo il collegamento…'); await post('ping'); LS.set('fo_cfg', cfg); d.remove(); boot(); }
      catch (err) { cfg = old; toast('Accesso non riuscito: ' + err.message); }
      finally { busy(); }
    });
  }
  const skeleton = () => `<div class="skel"><div class="skel-hero"><div class="col"><i class="sk dark" style="height:16px;width:60%"></i><i class="sk dark" style="height:54px;width:80%"></i><i class="sk dark" style="height:50px;width:70%;border-radius:999px"></i></div><div class="col"><i class="sk dark" style="height:150px"></i></div><div class="col"><i class="sk dark" style="height:190px;border-radius:22px"></i></div></div>
    <div class="skel-kps">${'<i class="sk" style="height:130px"></i>'.repeat(6)}</div><i class="sk" style="height:480px"></i></div>`;
  async function boot() {
    if (!mode()) { render(); return setup(); }
    // apertura immediata con l'ultima copia salvata in questo browser, poi i dati aggiornati dal Google Foglio
    let cached = null; if (mode() === 'google') try { const c = JSON.parse(localStorage.getItem(CACHE) || 'null'); if (c && c.k === cfg.key.slice(-6) && Array.isArray(c.docs)) cached = c; } catch { }
    if (cached) { applyList(cached.docs, 0); V.loadedAt = 0; render(); } else $('#app').innerHTML = skeleton();
    try { await reload(); }
    catch (e) {
      if (!cached && !DOCS.size) render();
      toast(!navigator.onLine ? (cached ? 'Sei senza linea: mostro gli ultimi dati salvati. Si aggiornano da soli quando torna la linea' : 'Sei senza linea: i dati si caricano appena torna') : `${cached ? 'Google Foglio lento: mostro i dati salvati in questo browser. ' : 'Dati non caricati. '}Riprovo da solo fra poco…`, true);
      addEventListener('online', () => reload().then(() => toast('Linea tornata: dati aggiornati'), () => { }), { once: true });
      setTimeout(() => reload().then(() => toast('Dati aggiornati dal Google Foglio'), () => toast('Il Google Foglio non risponde: ricarica la pagina più tardi', true)), 15000);
      return;
    }
    refreshAll(false);
  }
  // tornando sulla pagina dopo un po': rilegge il Google Foglio (altri possono aver caricato documenti)
  document.addEventListener('visibilitychange', () => { if (!document.hidden && mode() === 'google' && V.loadedAt && Date.now() - V.loadedAt > 3 * 60000) reload(true).catch(() => { }); });

  /* ---------- eventi ---------- */
  document.addEventListener('click', e => {
    const b = s => e.target.closest(s); let x;
    if (b('#up') || b('[data-up]')) return $('#file').click();
    if (b('#mode')) return setup();
    if ((x = b('[data-tab]'))) { V.anim = x.dataset.tab === 'pan' && (V.tab !== 'pan' || !!V.open) && (V.seen ? 'lite' : true); V.tab = x.dataset.tab; V.open = ''; V.fst = ''; V.fpz = ''; V.prod = ''; if (V.q) { V.q = ''; const q = $('#q'); if (q) q.value = ''; } V.lim = 50; return render(); }
    if ((x = b('[data-go]'))) { const [t, f] = x.dataset.go.split(':'); V.tab = t; V.fst = f; V.fpz = '*'; V.open = ''; V.q = ''; return render(); }
    if ((x = b('[data-mpz]'))) { V.tab = 'ord'; V.fpz = x.dataset.mpz; V.fst = ''; V.open = ''; return render(); }
    if ((x = b('[data-pz]'))) { V.tab = 'ord'; V.fpz = x.dataset.pz; V.fst = 'aperti'; V.open = ''; return render(); }
    if ((x = b('[data-open]'))) { V.open = x.dataset.open; window.scrollTo(0, 0); return render(); }
    if (b('[data-compose]')) { if (window.FPOSTA) FPOSTA.open(); return; }
    if ((x = b('[data-mail]'))) { const d = DOCS.get(x.dataset.mail); if (d && window.FMAIL) FMAIL.open(d); return; }
    if (b('[data-mset]') && !b('.dlg')) { if (window.FMAIL) FMAIL.settings(); return; }
    if (b('[data-back]')) { V.anim = V.tab === 'pan' && 'lite'; V.open = ''; return render(); }
    if ((x = b('[data-fst]'))) { V.fst = x.dataset.fst; V.lim = 50; return render(); }
    if ((x = b('[data-fpz]'))) { V.fpz = x.dataset.fpz; V.fst = ''; V.open = ''; V.lim = 50; return render(); }
    if ((x = b('[data-prod]'))) { V.prod = x.dataset.prod; V.tab = 'lst'; V.open = ''; return render(); }
    if (b('[data-lstback]')) { V.prod = ''; document.documentElement.dataset.vt = 'back'; return render(); }
    if ((x = b('[data-lsort]'))) { const k = x.dataset.lsort; V.ldir = V.lsort === k ? -(V.ldir || -1) : (k === 'desc' || k === 'cod' ? 1 : -1); V.lsort = k; return render(); }
    if (b('[data-lalall]')) { V.lalAll = 1; return render(); }
    if (b('[data-pzback]')) { V.fpz = ''; V.fst = ''; V.open = ''; V.q = ''; const q = $('#q'); if (q) q.value = ''; V.lim = 50; document.documentElement.dataset.vt = 'back'; return render(); }
    if (b('[data-clearf]')) { V.fst = ''; V.fpz = ''; V.q = ''; const q = $('#q'); if (q) q.value = ''; V.lim = 50; return render(); }
    if (b('[data-more]')) { V.lim += 100; return render(); }
    if ((x = b('[data-st]'))) {
      const o = DOCS.get(V.open); if (!o || o.stato === x.dataset.st) return; const n = clone(o), st = x.dataset.st;
      n.stato = st; n.mov = [...(n.mov || []), { d: today(), st, n: st === 'consegnato' ? 'Merce consegnata al piazzale' : st === 'spedito' ? 'Merce in consegna' : st === 'annullato' ? 'Ordine annullato' : 'Riportato a confermato' }];
      return save([n], 'Stato aggiornato');
    }
    if ((x = b('[data-note]'))) { const i = $('#note'), v = i && i.value.trim(), o = DOCS.get(x.dataset.note); if (!o || !v) return; const n = clone(o); n.mov = [...(n.mov || []), { d: today(), st: '', n: v }]; return save([n], 'Nota aggiunta'); }
    if ((x = b('[data-tkadd]'))) {
      const box = x.closest('[data-tku]'), [k, id] = x.dataset.tkadd.split(':'), doc = DOCS.get(id); if (!doc || !box) return;
      const st = box.querySelector('[name=st]').value, d = box.querySelector('[name=d]').value || today(), luogo = box.querySelector('[name=luogo]').value.trim(), eta = box.querySelector('[name=eta]').value, lk = (box.closest('.tkp').querySelector('[data-trk]') || { value: '' }).value.trim();
      if (lk && !okUrl(lk)) return toast('Il link deve iniziare con https://');
      if (st === 'nota' && !luogo) return toast('Scrivi la nota nel campo «Dove / dettaglio»');
      const n = clone(doc); n.track = lk || n.track || ''; n.trk = n.trk || { ev: [] }; n.trk.ev = n.trk.ev || []; n.trk.eta = eta;
      n.trk.ev.push({ id: Date.now().toString(36), d, st, luogo: st === 'nota' ? '' : luogo, n: st === 'nota' ? luogo : '' });
      const lbl = st === 'nota' ? 'Nota spedizione: ' + luogo : st === 'problema' ? 'Problema sulla spedizione' + (luogo ? ' · ' + luogo : '') : 'Spedizione: ' + (TS.find(t => t[0] === st) || ['', st])[1] + (luogo ? ' · ' + luogo : '');
      const out = [n], o = k === 'd' ? (ordOf(n) ? clone(ordOf(n)) : null) : n;
      if (o) {
        o.mov = [...(o.mov || []), { d, st: '', n: lbl + (k === 'd' ? ' (DDT ' + n.num + ')' : '') }];
        // consegnato: se tutta la merce è spedita e tutti i DDT sono arrivati, l'ordine passa a «Consegnato»
        const all = k === 'd' ? ddtsOf(o).map(z => z.id === n.id ? n : z) : [];
        if (TSK.indexOf(st) >= 0 && st !== 'consegnato' && o.stato === 'confermato') { o.stato = 'spedito'; o.mov.push({ d, st: 'spedito', n: 'Merce in consegna' }); }
        if (st === 'consegnato' && open(o) && (k === 'o' || (shipSt(o) === 'tutto' && all.every(z => tkIdx(z) === 4)))) { o.stato = 'consegnato'; o.mov.push({ d, st: 'consegnato', n: 'Merce consegnata al piazzale' }); }
        if (o !== n) out.push(o);
      }
      return save(out, 'Aggiornamento registrato');
    }
    if ((x = b('[data-tkref]'))) { const id = x.dataset.tkref.split(':')[1], d = DOCS.get(id); if (d && d.track) pasteLink(d.track, d); return; }
    if (b('#paste') || b('[data-paste]')) return pasteDlg();
    if ((x = b('[data-tkdel]'))) {
      const [k, id, ev] = x.dataset.tkdel.split(':'), doc = DOCS.get(id); if (!doc || !confirm('Togliere questo aggiornamento della spedizione?')) return;
      const n = clone(doc); n.trk.ev = (n.trk.ev || []).filter(e => e.id !== ev); return save([n], 'Aggiornamento tolto');
    }
    if ((x = b('[data-del]'))) {
      const d = DOCS.get(x.dataset.del); if (!d || !confirm(`Eliminare ${d.tipo === 'ddt' ? 'il DDT' : 'la conferma d\'ordine'} ${d.num}? Il PDF resta su Drive.`)) return;
      DOCS.delete(d.id); mark(d.id); V.open = ''; render(); Store.del(d.id).then(() => toast('Eliminato'), err => toast('Non eliminato dal Google Foglio: ' + err.message));
    }
  });
  document.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'file') { const fs = [...t.files]; t.value = ''; if (fs.length) load(fs); return; }
    if (t.dataset.pzsel) { const o = DOCS.get(t.dataset.pzsel); if (!o) return; const n = clone(o); n.pzMan = t.value === o.pz ? '' : t.value; n.mov = [...(n.mov || []), { d: today(), st: '', n: `Piazzale impostato: ${t.value}` }]; return save([n], 'Piazzale aggiornato'); }
    if (t.dataset.trk) {
      const [k, id] = t.dataset.trk.split(':'), v = t.value.trim(), x = DOCS.get(id);
      if (v && !okUrl(v)) return toast('Il link deve iniziare con https://');
      if (!x || (x.track || '') === v) return;
      if (v && mode() === 'google') return pasteLink(v, x);
      const n = clone(x); n.track = v; const out = [n], o = k === 'd' ? ordOf(n) : n, msg = `${v ? 'Link di tracciamento inserito' : 'Link di tracciamento tolto'}${k === 'd' ? ' · DDT ' + n.num : ''}`;
      if (o === n) n.mov = [...(n.mov || []), { d: today(), st: '', n: msg }];
      else if (o) { const m = clone(o); m.mov = [...(m.mov || []), { d: today(), st: '', n: msg }]; out.push(m); }
      return save(out, v ? 'Link di tracciamento salvato' : 'Link di tracciamento tolto', !!t.closest('[data-tku]'));
    }
  });
  let qT;
  document.addEventListener('input', e => { if (e.target.id !== 'q') return; V.q = e.target.value; if (V.tab === 'pan' && V.q) V.tab = 'ord'; V.open = ''; V.lim = 50; clearTimeout(qT); qT = setTimeout(render, 120); });
  // trascina e rilascia i PDF: un riquadro a tutto schermo mostra dove rilasciarli
  const dz = document.createElement('div'); dz.className = 'dropzone'; dz.setAttribute('aria-hidden', 'true');
  dz.innerHTML = `<div class="dz-in"><div class="dz-ic"><svg viewBox="0 0 24 24"><path d="M12 15V3M7 8l5-5 5 5"/><path d="M4 14v4a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-4"/></svg></div><b>Rilascia qui i PDF</b><span class="dz-n">Conferme d'ordine e DDT Fischer, anche più file insieme o uno zip</span></div>`;
  document.body.appendChild(dz);
  let dc = 0;
  const hasFiles = e => !document.querySelector('.dlg') && [...(e.dataTransfer && e.dataTransfer.types || [])].includes('Files');
  const dzOff = () => { dc = 0; document.body.classList.remove('dragging'); };
  document.addEventListener('dragenter', e => {
    if (!hasFiles(e)) return; dc++; document.body.classList.add('dragging');
    const n = e.dataTransfer.items ? [...e.dataTransfer.items].filter(x => x.kind === 'file').length : 0;
    dz.querySelector('.dz-n').textContent = n > 1 ? `${n} file pronti da caricare` : n === 1 ? '1 file pronto da caricare' : "Conferme d'ordine e DDT Fischer, anche più file insieme o uno zip";
  });
  document.addEventListener('dragleave', e => { if (!hasFiles(e)) return; if (--dc <= 0) dzOff(); });
  document.addEventListener('dragover', e => { if (!hasFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
  document.addEventListener('drop', e => { if (!hasFiles(e)) return; e.preventDefault(); dzOff(); const fs = [...(e.dataTransfer.files || [])].filter(f => /\.(pdf|zip)$/i.test(f.name) || /pdf|zip/.test(f.type)); if (fs.length) load(fs); else toast('Si possono caricare solo PDF o zip'); });
  addEventListener('blur', dzOff); document.addEventListener('keydown', e => { if (e.key === 'Escape') dzOff(); });

  window.FO = { docs: () => DOCS, checksO, checksD, reload, save };
  if (window.FLST) FLST.use({ orders, pzName, dt, esc, num, eur, words, post, mode, toast, busy, rerender: () => render() });
  if (window.FMAIL) FMAIL.use({ post, mode, toast, busy, ordOf, pzOfD, etaOf, tkLabel, tkIdx, carrier, dt, cmpBad,
    pzNames: () => [...new Set([...Object.values(PZ_LIST), ...orders().map(pzName), ...ddts().map(pzOfD)])].filter(n => n && n !== '—').sort((a, b) => a.localeCompare(b, 'it')),
    mailed: d => { d.mail = today(); save([d]).catch(() => { }); } });
  // apertura da scorciatoia dell'app (?tab=ord|ddt|lst)
  { const t = new URLSearchParams(location.search).get('tab'); if (/^(ord|ddt|lst)$/.test(t || '')) V.tab = t; if (/[?&](tab|app)=/.test(location.search)) history.replaceState(null, '', location.pathname + location.hash); }
  boot();
  // ---------- niente zoom della pagina sul telefono (resta solo sulla mappa) ----------
  const onMap = e => e.target && e.target.closest && e.target.closest('.it2');
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(t => document.addEventListener(t, e => { if (!onMap(e)) e.preventDefault(); }, { passive: false }));
  document.addEventListener('touchmove', e => { if (e.touches.length > 1 && !onMap(e)) e.preventDefault(); }, { passive: false });
  let lastTap = 0; document.addEventListener('touchend', e => { const n = Date.now(); if (n - lastTap < 320 && !onMap(e) && !e.target.closest('input, textarea, select')) e.preventDefault(); lastTap = n; }, { passive: false });
  // ---------- app installabile ----------
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { }));
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  document.documentElement.classList.toggle('pwa', standalone());
  let bip = null; const inst = $('#inst');
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const showInst = () => { if (inst) inst.hidden = standalone() || !(bip || ios); };
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); bip = e; showInst(); });
  addEventListener('appinstalled', () => { bip = null; showInst(); toast('App installata: la trovi tra le tue app con il logo fischer'); });
  showInst();
  if (inst) inst.addEventListener('click', async () => {
    if (bip) { bip.prompt(); const r = await bip.userChoice.catch(() => ({})); if (r && r.outcome === 'accepted') bip = null; showInst(); return; }
    const d = document.createElement('div'); d.className = 'dlg';
    d.innerHTML = `<form class="instf"><img src="icone/icona-192.png" alt="" width="72" height="72"><h3>Installa l'app Fischer</h3><ol><li>Tocca <b>Condividi</b> <svg viewBox="0 0 24 24" class="ios-sh"><path d="M12 15V3M8 7l4-4 4 4M6 11H5v10h14V11h-1"/></svg> nella barra di Safari</li><li>Scorri e scegli <b>Aggiungi alla schermata Home</b></li><li>Tocca <b>Aggiungi</b>: l'icona fischer comparirà tra le tue app</li></ol><div class="row"><button type="button" class="btn primary" data-x>Ho capito</button></div></form>`;
    document.body.appendChild(d); d.addEventListener('click', e => { if (e.target.closest('[data-x]') || e.target === d) d.remove(); });
  });
  // versione nuova pubblicata? (il browser può tenere la pagina in cache fino a 10 minuti): ricarica da sola
  const myVer = (([...document.scripts].map(x => x.src).find(x => /app\.js\?v=/.test(x)) || '').match(/v=(\d+)/) || [])[1];
  let lastCheck = 0;
  const checkVer = async () => {
    if (!myVer || Date.now() - lastCheck < 60000) return; lastCheck = Date.now();
    try {
      const h = await fetch(`index.html?nc=${Date.now()}`, { cache: 'no-store' }).then(r => r.ok ? r.text() : '');
      const v = (h.match(/app\.js\?v=(\d+)/) || [])[1];
      if (v && v !== myVer && sessionStorage.getItem('fo_rel') !== v) {
        sessionStorage.setItem('fo_rel', v);
        if (document.querySelector('.dlg, .busy')) { toast('È disponibile una versione nuova del sito: ricarica la pagina'); return; }
        location.replace(location.pathname + '?v=' + v + location.hash);
      }
    } catch { }
  };
  setTimeout(checkVer, 1500);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkVer(); });
  setInterval(checkVer, 15 * 60000);
  if (/[?&]v=\d+/.test(location.search)) history.replaceState(null, '', location.pathname + location.hash);
})();
