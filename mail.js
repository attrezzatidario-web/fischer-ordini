/* Mail ai piazzali: prepara un file .eml che Outlook apre come bozza pronta da inviare
   (destinatari del piazzale, testo, link di tracciamento, firma e PDF del DDT allegato).
   Indirizzi, testo e firma NON stanno nel codice: sono nel Google Foglio (fogli «Mail piazzali» e «Impostazioni»)
   e la firma su Drive. In modalità prova restano solo in questo browser. */
(() => {
  'use strict';
  let H = null, CFG = null, loading = null;
  const LSK = 'fo_mailcfg';
  const DEF = {
    oggetto: 'INVIO ORDINE FISCHER – DDT {ddt} – {piazzale}',
    testo: [
      'Gentile,',
      'in allegato troverete la **DDT n. {ddt}** del {data}, relativa al Vostro ordine dei Tasselli del mese corrente.',
      "Vi preghiamo di prenderne visione e conservarla per i Vostri archivi contabili in attesa dell'arrivo della merce.",
      'Di seguito è possibile tenere traccia della spedizione: {link}',
      '{dettagli}',
      'RingraziandoVi per la fiducia accordataci, porgiamo',
      '',
      'Cordiali saluti.',
    ].join('\n'),
    cc: '', piazzali: {}, firma: '', corpo: 20,
  };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- indirizzi: «Nome» <a@b>; c@d … → [{n, e}] ----------
  const parseList = s => {
    const out = [], seen = new Set();
    String(s || '').replace(/\r/g, '').split(/[;,\n]+/).forEach(p => {
      const m = p.match(/([A-Z0-9._%+'-]+@[A-Z0-9.-]+\.[A-Z]{2,})/i); if (!m) return;
      const e = m[1].toLowerCase(); if (seen.has(e)) return; seen.add(e);
      const n = p.replace(m[0], '').replace(/[<>"']/g, '').trim();
      out.push({ n, e });
    });
    return out;
  };
  const fmtList = L => L.map(x => x.n ? `"${x.n}" <${x.e}>` : x.e).join('; ');

  // ---------- impostazioni ----------
  async function load(force) {
    if (CFG && !force) return CFG;
    if (loading && !force) return loading;
    loading = (async () => {
      let c = {};
      if (H.mode() === 'google') { try { c = (await H.post('config')).cfg || {}; } catch (e) { loading = null; throw new Error(/azione sconosciuta/.test(e.message) ? 'aggiorna lo script Google (Code.gs) all\'ultima versione' : e.message); } }
      else { try { c = JSON.parse(localStorage.getItem(LSK) || '{}'); } catch { } }
      CFG = { ...DEF, ...Object.fromEntries(Object.entries(c).filter(([, v]) => v !== '' && v != null)), piazzali: c.piazzali || {} };
      return CFG;
    })();
    return loading;
  }
  async function save(c) {
    if (H.mode() === 'google') await H.post('salvaconfig', { cfg: c });
    else localStorage.setItem(LSK, JSON.stringify(c));
    CFG = { ...DEF, ...c }; loading = null;
  }

  // ---------- lettura della firma da una mail di esempio di Outlook (.msg) ----------
  function msgImages(buf) {
    const d = new DataView(buf), u8 = new Uint8Array(buf);
    const ss = 1 << d.getUint16(30, true), mss = 1 << d.getUint16(32, true);
    const nfat = d.getUint32(44, true), dir0 = d.getUint32(48, true), cutoff = d.getUint32(56, true), mf0 = d.getUint32(60, true);
    let df = d.getUint32(68, true), ndf = d.getUint32(72, true);
    const difat = []; for (let i = 0; i < 109; i++) difat.push(d.getUint32(76 + i * 4, true));
    const off = i => (i + 1) * ss, END = 0xFFFFFFFA;
    while (df < END && ndf--) { for (let i = 0; i < ss / 4 - 1; i++) difat.push(d.getUint32(off(df) + i * 4, true)); df = d.getUint32(off(df) + ss - 4, true); }
    const fat = []; difat.slice(0, nfat).forEach(s => { for (let i = 0; i < ss / 4; i++) fat.push(d.getUint32(off(s) + i * 4, true)); });
    const chain = s => { const o = []; let g = 0; while (s < END && g++ < 1e6) { o.push(s); s = fat[s]; } return o; };
    const read = s => { const c = chain(s), o = new Uint8Array(c.length * ss); c.forEach((x, i) => o.set(u8.subarray(off(x), off(x) + ss), i * ss)); return o; };
    const dir = read(dir0), dv = new DataView(dir.buffer), ents = [];
    for (let i = 0; i < dir.length / 128; i++) { const b = i * 128, nl = dv.getUint16(b + 64, true); let n = ''; for (let k = 0; k < nl / 2 - 1; k++) n += String.fromCharCode(dv.getUint16(b + k * 2, true)); ents.push({ n, t: dir[b + 66], l: dv.getUint32(b + 68, true), r: dv.getUint32(b + 72, true), c: dv.getUint32(b + 76, true), st: dv.getUint32(b + 116, true), sz: dv.getUint32(b + 120, true) }); }
    const root = ents[0], mini = root.st < END ? read(root.st) : new Uint8Array(0);
    const mfat = []; chain(mf0).forEach(s => { for (let i = 0; i < ss / 4; i++) mfat.push(d.getUint32(off(s) + i * 4, true)); });
    const data = e => { if (e.sz < cutoff) { const o = []; let s = e.st, g = 0; while (s < END && g++ < 1e6) { o.push(mini.subarray(s * mss, (s + 1) * mss)); s = mfat[s]; } const r = new Uint8Array(o.length * mss); o.forEach((x, i) => r.set(x, i * mss)); return r.subarray(0, e.sz); } return read(e.st).subarray(0, e.sz); };
    const P = {}; const walk = (i, pre) => { if (i >= END || i >= ents.length) return; const e = ents[i]; walk(e.l, pre); const p = pre + '/' + e.n; P[p] = e; if (e.t === 1 || e.t === 5) walk(e.c, p); walk(e.r, pre); };
    walk(root.c, '');
    const imgs = [];
    Object.keys(P).filter(p => /^\/__attach_version1\.0_#[0-9A-F]+$/i.test(p)).forEach(a => {
      const bin = P[a + '/__substg1.0_37010102'], mime = P[a + '/__substg1.0_370E001F'];
      if (!bin) return; const b = data(bin); let m = mime ? new TextDecoder('utf-16le').decode(data(mime)) : '';
      if (!m) m = b[0] === 0x89 ? 'image/png' : b[0] === 0xFF ? 'image/jpeg' : '';
      if (/^image\//.test(m)) imgs.push({ m, b });
    });
    return imgs;
  }
  const toB64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };

  // ---------- costruzione della mail ----------
  const fill = (t, v) => t.replace(/\{(\w+)\}/g, (m, k) => k in v ? v[k] : m);
  function bodyHtml(c, v, hasSig) {
    const fs = `font-family:Calibri,Arial,sans-serif;font-size:${+c.corpo || 20}pt;color:#000`;
    const lines = String(c.testo || DEF.testo).split('\n');
    const html = lines.map(l => {
      if (l.trim() === '{dettagli}') return v.dettagli;
      const t = esc(l).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
      return `<p style="margin:0 0 10px;${fs}">${fill(t, v.html) || '&nbsp;'}</p>`;
    }).join('');
    return `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body style="${fs}">${html}${hasSig ? '<p style="margin:18px 0 0"><img src="cid:firma@fischer-ordini" width="373" alt="Firma"></p>' : ''}</body></html>`;
  }
  const b64u = s => btoa(unescape(encodeURIComponent(s)));
  const wrap = s => s.replace(/.{1,76}/g, '$&\r\n');
  const hdr = s => /^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64u(s)}?=`;
  const addr = L => L.map(x => x.n ? `${hdr('"' + x.n + '"')} <${x.e}>` : x.e).join(',\r\n ');
  function eml({ to, cc, subject, html, sig, pdf, pdfName }) {
    const B1 = 'fo_mix_' + Math.random().toString(36).slice(2), B2 = 'fo_rel_' + Math.random().toString(36).slice(2);
    const p = [
      'X-Unsent: 1', `To: ${addr(to)}`, ...(cc.length ? [`Cc: ${addr(cc)}`] : []), `Subject: ${hdr(subject)}`,
      'MIME-Version: 1.0', `Content-Type: multipart/mixed; boundary="${B1}"`, '', `--${B1}`,
      `Content-Type: multipart/related; boundary="${B2}"; type="text/html"`, '', `--${B2}`,
      'Content-Type: text/html; charset="utf-8"', 'Content-Transfer-Encoding: base64', '', wrap(b64u(html)),
    ];
    if (sig) p.push(`--${B2}`, `Content-Type: ${sig.m}; name="firma.${sig.m === 'image/png' ? 'png' : 'jpg'}"`, 'Content-Transfer-Encoding: base64', 'Content-ID: <firma@fischer-ordini>', `Content-Disposition: inline; filename="firma.${sig.m === 'image/png' ? 'png' : 'jpg'}"`, '', wrap(sig.b64));
    p.push(`--${B2}--`);
    if (pdf) p.push(`--${B1}`, `Content-Type: application/pdf; name="${pdfName}"`, 'Content-Transfer-Encoding: base64', `Content-Disposition: attachment; filename="${pdfName}"`, '', wrap(pdf));
    p.push(`--${B1}--`, '');
    return p.join('\r\n');
  }
  const download = (text, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'message/rfc822' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); };

  function values(d) {
    const o = H.ordOf(d), pz = H.pzOfD(d), eta = H.etaOf(d), ph = H.tkLabel ? H.tkLabel(d) : '';
    const rows = [['Piazzale', pz], ['Ordine Fischer', o ? `n. ${o.num} del ${H.dt(o.data)}` : (d.ord ? `n. ${d.ord}` : '')], ['DDT', `n. ${d.num} del ${H.dt(d.data)}`], ['Corriere', H.carrier(d.corriere)], ['Colli', d.colli ? String(d.colli) : ''], ['Consegna prevista', eta ? H.dt(eta) : ''], ['Stato spedizione', d.track ? ph : '']].filter(r => r[1]);
    const dett = `<table cellpadding="0" cellspacing="0" style="margin:6px 0 16px;border-collapse:collapse;font-family:Calibri,Arial,sans-serif;font-size:13pt">${rows.map(([k, x]) => `<tr><td style="padding:4px 18px 4px 10px;color:#555;border-left:3px solid #14917f">${esc(k)}</td><td style="padding:4px 10px;font-weight:bold">${esc(x)}</td></tr>`).join('')}</table>`;
    const link = d.track ? `<a href="${esc(d.track)}">${esc(d.track)}</a>` : '<i>il link sarà disponibile a breve</i>';
    const plain = { ddt: d.num, data: H.dt(d.data), ordine: o ? o.num : (d.ord || ''), piazzale: pz, corriere: H.carrier(d.corriere), colli: d.colli || '', arrivo: eta ? H.dt(eta) : '' };
    return { plain, html: { ...Object.fromEntries(Object.entries(plain).map(([k, x]) => [k, esc(x)])), link, dettagli: '' }, dettagli: dett, pz };
  }

  // ---------- finestra: prepara la mail ----------
  async function open(d) {
    let c; try { H.busy('Preparo la mail…'); c = await load(); } catch (e) { H.busy(); return H.toast('Mail non preparata: ' + e.message); } H.busy();
    const v = values(d), to = parseList(c.piazzali[v.pz]), cc = parseList(c.cc);
    const g = document.createElement('div'); g.className = 'dlg';
    const subject = fill(c.oggetto || DEF.oggetto, v.plain);
    g.innerHTML = `<form class="mailf"><h3>Mail al piazzale · ${esc(v.pz)}</h3>
      ${to.length ? '' : `<p class="warn">Per <b>${esc(v.pz)}</b> non ci sono indirizzi: aggiungili in «Indirizzi e firma».</p>`}
      ${d.track ? '' : '<p class="warn">Questo DDT non ha ancora il link di tracciamento: nella mail scriverò che sarà disponibile a breve.</p>'}
      ${c.firma ? '' : '<p class="warn">Firma non ancora caricata: aggiungila in «Indirizzi e firma» (basta trascinare la tua mail di esempio).</p>'}
      <div class="mail-meta"><div><small>A</small><span>${to.length ? to.map(x => `<i title="${esc(x.e)}">${esc(x.n || x.e)}</i>`).join('') : '—'}</span></div>
      ${cc.length ? `<div><small>Cc</small><span>${cc.map(x => `<i title="${esc(x.e)}">${esc(x.n || x.e)}</i>`).join('')}</span></div>` : ''}
      <div><small>Oggetto</small><span><b>${esc(subject)}</b></span></div>
      <div><small>Allegato</small><span>${d.pdf || H.mode() !== 'google' ? `DDT ${esc(d.num)}.pdf` : '<em>PDF del DDT non salvato su Drive: la mail partirà senza allegato</em>'}</span></div></div>
      <div class="mail-prev"><iframe title="Anteprima della mail" sandbox></iframe></div>
      <div class="row"><button type="button" class="btn sm" data-mset>Indirizzi e firma</button><span class="sp"></span><button type="button" class="btn sm" data-x>Chiudi</button><button class="btn primary" ${to.length ? '' : 'disabled'}>Scarica la mail per Outlook</button></div>
      <p class="muted small" style="margin:10px 0 0">Si scarica un file .eml: aprilo con doppio clic e Outlook lo mostra come nuova mail pronta, con destinatari, firma e DDT allegato. Controlla e premi Invia.</p></form>`;
    document.body.appendChild(g);
    const sig = c.firma ? (() => { const m = c.firma.match(/^data:(image\/[\w+]+);base64,(.+)$/); return m ? { m: m[1], b64: m[2] } : null; })() : null;
    const html = bodyHtml(c, { ...v, html: { ...v.html } , dettagli: v.dettagli }, !!sig);
    const fixDet = h => h.replace('{dettagli}', v.dettagli);
    const fr = g.querySelector('iframe'); fr.srcdoc = fixDet(html).replace('cid:firma@fischer-ordini', c.firma || '').replace('</head>', '<style>@media (max-width:520px){body{zoom:.55}} img{max-width:100%;height:auto}</style></head>');
    g.addEventListener('click', e => { if (e.target.closest('[data-x]') || e.target === g) g.remove(); if (e.target.closest('[data-mset]')) { g.remove(); settings(() => open(d)); } });
    g.querySelector('form').addEventListener('submit', async e => {
      e.preventDefault(); const btn = e.submitter || g.querySelector('.btn.primary'); btn.disabled = true;
      let pdf = '';
      if (d.pdf && H.mode() === 'google') { try { H.busy('Prendo il PDF del DDT da Drive…'); pdf = (await H.post('leggipdf', { url: d.pdf })).data || ''; } catch (er) { H.toast('PDF del DDT non recuperato (' + er.message + '): la mail parte senza allegato'); } finally { H.busy(); } }
      const text = eml({ to, cc, subject, html: fixDet(html), sig, pdf, pdfName: `DDT ${String(d.num).replace(/[^\w.-]/g, '')}.pdf` });
      download(text, `Mail DDT ${String(d.num).replace(/[^\w.-]/g, '')} - ${v.pz.replace(/[^\w .'-]/g, '')}.eml`);
      H.mailed(d); g.remove(); H.toast('Mail pronta: aprila dai download, Outlook la apre come bozza da inviare');
    });
  }

  // ---------- finestra: indirizzi e firma ----------
  async function settings(after) {
    let c; try { H.busy('Leggo indirizzi e firma…'); c = await load(true); } catch (e) { H.busy(); return H.toast('Impostazioni non lette: ' + e.message); } H.busy();
    const names = H.pzNames();
    const g = document.createElement('div'); g.className = 'dlg';
    g.innerHTML = `<form class="mailset"><h3>Mail ai piazzali · indirizzi e firma</h3>
      <p>Indirizzi separati da punto e virgola o uno per riga. Si salvano nel Google Foglio (foglio «Mail piazzali»), così li vedono anche i colleghi.</p>
      <div class="ms-list">${names.map(n => { const L = parseList(c.piazzali[n]); return `<label class="fld"><small>${esc(n)} <em>${L.length ? L.length + ' indirizzi' : 'nessun indirizzo'}</em></small><textarea name="pz" data-n="${esc(n)}" rows="${Math.min(6, Math.max(2, L.length))}">${esc(L.map(x => x.n ? `"${x.n}" <${x.e}>` : x.e).join('\n'))}</textarea></label>`; }).join('')}</div>
      <label class="fld"><small>Sempre in copia (Cc), per tutti i piazzali</small><textarea name="cc" rows="2" placeholder="facoltativo">${esc(parseList(c.cc).map(x => x.n ? `"${x.n}" <${x.e}>` : x.e).join('\n'))}</textarea></label>
      <div class="ms-sig"><div class="ms-sig-i">${c.firma ? `<img src="${esc(c.firma)}" alt="Firma">` : '<span>Nessuna firma</span>'}</div>
        <div><b>Firma</b><p class="muted small">Trascina qui la tua mail di esempio di Outlook (.msg) o l'immagine della firma (PNG o JPG). Qui puoi trascinare anche il file degli indirizzi (.json) per riempire i piazzali.</p><label class="btn sm">Scegli file<input type="file" accept=".msg,.json,image/png,image/jpeg" multiple hidden></label></div></div>
      <details class="adv"><summary>Oggetto e testo della mail</summary>
        <label class="fld"><small>Oggetto</small><input type="text" name="ogg" value="${esc(c.oggetto)}"></label>
        <label class="fld"><small>Testo · {ddt} {data} {ordine} {piazzale} {link} {corriere} {colli} {arrivo}, {dettagli} su una riga = riquadro con i dati, **parola** = grassetto</small><textarea name="txt" rows="9">${esc(c.testo)}</textarea></label>
        <label class="fld"><small>Dimensione del testo (pt)</small><input type="number" name="corpo" min="9" max="28" value="${esc(c.corpo || 20)}"></label></details>
      <div class="row"><button type="button" class="btn sm" data-x>Annulla</button><button class="btn primary">Salva</button></div></form>`;
    document.body.appendChild(g);
    let firma = c.firma || '';
    const sigBox = g.querySelector('.ms-sig'), show = () => { g.querySelector('.ms-sig-i').innerHTML = firma ? `<img src="${esc(firma)}" alt="Firma">` : '<span>Nessuna firma</span>'; };
    const takeFile = async f => {
      if (!f) return; const buf = await f.arrayBuffer();
      if (/\.msg$/i.test(f.name)) { let im = []; try { im = msgImages(buf); } catch { } if (!im.length) return H.toast('Nella mail non ho trovato l\'immagine della firma'); const big = im.sort((a, b) => b.b.length - a.b.length)[0]; firma = `data:${big.m};base64,${toB64(big.b)}`; }
      else if (/\.json$/i.test(f.name)) { let j; try { j = JSON.parse(new TextDecoder().decode(buf)); } catch { return H.toast('File non valido'); }
        const P = j.piazzali || {}; let n = 0, k = 0; g.querySelectorAll('textarea[name=pz]').forEach(t => { const L = parseList(P[t.dataset.n]); if (L.length) { const all = parseList(t.value + '\n' + fmtList(L)); t.value = all.map(x => x.n ? `"${x.n}" <${x.e}>` : x.e).join('\n'); t.rows = Math.min(6, Math.max(2, all.length)); t.previousElementSibling.querySelector('em').textContent = all.length + ' indirizzi'; n++; k += L.length; } });
        if (j.cc) g.querySelector('[name=cc]').value = parseList(g.querySelector('[name=cc]').value + '\n' + j.cc).map(x => x.n ? `"${x.n}" <${x.e}>` : x.e).join('\n');
        return H.toast(`Importati ${k} indirizzi per ${n} piazzali: controlla e premi Salva`); }
      else if (/^image\/(png|jpeg)$/.test(f.type)) firma = `data:${f.type};base64,${toB64(new Uint8Array(buf))}`;
      else return H.toast('Formato non valido: usa .msg, PNG o JPG');
      if (firma.length > 400000) { firma = c.firma || ''; return H.toast('Immagine troppo grande (massimo 300 kB)'); }
      show(); H.toast('Firma caricata: premi Salva');
    };
    g.querySelector('input[type=file]').addEventListener('change', async e => { for (const f of e.target.files) await takeFile(f); });
    sigBox.addEventListener('dragover', e => { e.preventDefault(); e.stopPropagation(); sigBox.classList.add('over'); });
    sigBox.addEventListener('dragleave', () => sigBox.classList.remove('over'));
    g.addEventListener('dragover', e => { e.preventDefault(); e.stopPropagation(); });
    g.addEventListener('drop', async e => { e.preventDefault(); e.stopPropagation(); sigBox.classList.remove('over'); for (const f of e.dataTransfer.files) await takeFile(f); });
    g.addEventListener('click', e => { if (e.target.closest('[data-x]') || e.target === g) g.remove(); });
    g.querySelector('form').addEventListener('submit', async e => {
      e.preventDefault(); const f = e.target;
      const piazzali = {}; f.querySelectorAll('textarea[name=pz]').forEach(t => { const L = parseList(t.value); if (L.length) piazzali[t.dataset.n] = fmtList(L); });
      const nc = { piazzali, cc: fmtList(parseList(f.cc.value)), oggetto: f.ogg.value.trim() || DEF.oggetto, testo: f.txt.value.trim() || DEF.testo, corpo: Math.max(9, Math.min(28, +f.corpo.value || 20)), firma };
      try { H.busy('Salvo indirizzi e firma…'); await save(nc); g.remove(); H.toast('Indirizzi e firma salvati'); if (after) after(); }
      catch (er) { H.toast('Non salvato: ' + er.message); } finally { H.busy(); }
    });
  }

  window.FMAIL = { use: h => { H = h; }, open, settings, _parse: parseList, _eml: eml, _msgImages: msgImages };
})();
