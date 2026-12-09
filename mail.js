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
  // Impaginazione a tabelle con stili in linea: è l'unico modo per avere la stessa resa in Outlook (Windows, Mac, web),
  // Gmail e sul telefono. Il pulsante ha anche la versione VML per Outlook su Windows (angoli arrotondati veri).
  const fill = (t, v) => t.replace(/\{(\w+)\}/g, (m, k) => k in v ? v[k] : m);
  const FONT = "font-family:Calibri,'Segoe UI',Helvetica,Arial,sans-serif";
  const C = { ink: '#1d1a17', soft: '#5d6570', faint: '#8a9098', line: '#ebe6df', bg: '#f3f0eb', dark: '#1d1714', teal: '#14917f', red: '#e2231a', tealBg: '#e6f4f1' };
  const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
  const GG = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
  const longDate = iso => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); if (!m) return ''; const d = new Date(+m[1], m[2] - 1, +m[3]); return `${GG[d.getDay()]} ${+m[3]} ${MESI[m[2] - 1]}`; };
  const STEPS = ['Spedito', "All'hub", 'In viaggio', 'In consegna', 'Consegnato'];

  function bodyHtml(c, v, hasSig, hasLogo) {
    const px = c.corpo && +c.corpo !== 20 ? `${+c.corpo}pt` : '16px';
    const P = `margin:0 0 12px;${FONT};font-size:${px};line-height:1.55;color:${C.ink}`;
    // testo di Dario (modificabile in «Indirizzi e firma»): {dettagli} non serve più, i dati hanno il loro riquadro
    const msg = String(c.testo || DEF.testo).split('\n').filter(l => l.trim() !== '{dettagli}')
      .map(l => { const t = esc(l).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'); return l.trim() ? `<p style="${P}">${fill(t, v.html)}</p>` : `<p style="${P};margin:0;line-height:10px">&nbsp;</p>`; }).join('');
    const ix = v.step, st = ix >= 4 ? 'è stato consegnato' : ix >= 3 ? 'è in consegna oggi' : 'è in viaggio';
    const title = `Il Vostro ordine di tasselli ${st}`;
    const pre = `DDT n. ${v.plain.ddt} · ${v.plain.arrivo ? 'arrivo previsto ' + v.plain.arrivoLungo : 'spedizione partita dal magazzino Fischer'} · ${v.plain.corriere}`;
    // fasi della spedizione: pallini e barra
    // ogni fase: mezza linea a sinistra, pallino, mezza linea a destra (regge anche in Outlook, niente sovrapposizioni)
    const ln = (c, hide) => `<td width="50%" valign="middle" style="font-size:0;line-height:0">${hide ? '&nbsp;' : `<div style="height:3px;line-height:3px;font-size:0;background:${c};mso-line-height-rule:exactly">&nbsp;</div>`}</td>`;
    const dot = i => { const on = i <= ix, cur = i === ix, z = cur ? 24 : 18; return `<td align="center" valign="top" width="20%">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${ln(i <= ix ? C.teal : '#e3ddd5', i === 0)}
        <td width="24" height="24" align="center" valign="middle" style="padding:0;width:24px;height:24px"><div style="margin:0 auto;width:${z - 4}px;height:${z - 4}px;border-radius:50%;border:2px solid ${on ? C.teal : '#d6d0c8'};background:${on ? C.teal : '#ffffff'};${FONT};font-size:11px;line-height:${z - 4}px;text-align:center;color:#ffffff;font-weight:bold;mso-line-height-rule:exactly">${on && !cur ? '&#10003;' : '&nbsp;'}</div></td>
        ${ln(i < ix ? C.teal : '#e3ddd5', i === 4)}</tr></table>
        <div style="${FONT};font-size:12px;line-height:16px;margin-top:8px;color:${on ? C.ink : C.faint};font-weight:${cur ? 'bold' : 'normal'}">${STEPS[i]}</div></td>`; };
    const tracker = v.art && v.art.fasi ? `<img src="cid:fasi@fischer-ordini" width="568" alt="Stato: ${esc(STEPS[ix])}" style="display:block;width:568px;max-width:100%;height:auto;margin:0 auto">` : `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${[0, 1, 2, 3, 4].map(dot).join('')}</tr></table>`;
    // pulsante del tracciamento
    // pulsante a tabella: il link resta sempre cliccabile (anche in Outlook su Windows, dove le forme VML a volte lo perdono)
    const btnImg = v.art && v.art.btn ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:24px auto 2px"><tr><td align="center"><a href="${esc(v.track)}" target="_blank" style="text-decoration:none"><img src="cid:pulsante@fischer-ordini" width="${v.art.btn.w}" height="${v.art.btn.h}" alt="Segui la spedizione in tempo reale" style="display:block;width:${v.art.btn.w}px;max-width:100%;height:auto;border:0"></a></td></tr></table>` : '';
    const btn = v.track && btnImg ? btnImg + `<p style="margin:8px 0 0;text-align:center;${FONT};font-size:12px;color:${C.faint}">Stato e posizione aggiornati dal corriere</p>` : v.track ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:26px auto 4px"><tr>
        <td align="center" bgcolor="${C.teal}" style="background:${C.teal};border-radius:28px;mso-padding-alt:15px 32px">
        <a href="${esc(v.track)}" target="_blank" style="display:inline-block;background:${C.teal};color:#ffffff;${FONT};font-size:17px;font-weight:bold;line-height:22px;padding:15px 32px;border-radius:28px;text-decoration:none;mso-padding-alt:0">Segui la spedizione in tempo reale &#8594;</a>
      </td></tr></table>
      <p style="margin:8px 0 0;text-align:center;${FONT};font-size:12px;color:${C.faint}">Stato e posizione aggiornati dal corriere</p>`
      : `<p style="margin:24px 0 0;text-align:center;${FONT};font-size:14px;color:${C.soft}">Il link per seguire la spedizione sarà disponibile a breve.</p>`;
    // riquadro dei dati
    const cell = (k, x) => `<td width="50%" valign="top" style="padding:12px 16px;border-bottom:1px solid ${C.line}"><div style="${FONT};font-size:11px;letter-spacing:1px;text-transform:uppercase;color:${C.faint}">${esc(k)}</div><div style="${FONT};font-size:15px;font-weight:bold;color:${C.ink};margin-top:3px">${esc(x)}</div></td>`;
    const R = v.rows; let grid = '';
    for (let i = 0; i < R.length; i += 2) grid += `<tr>${cell(...R[i])}${R[i + 1] ? cell(...R[i + 1]) : '<td width="50%" style="border-bottom:1px solid ' + C.line + '">&nbsp;</td>'}</tr>`;
    // articoli spediti, con la foto ufficiale Fischer
    const items = v.items.map((x, i) => `<tr>
        <td width="68" valign="middle" style="padding:12px 0 12px 16px;${i ? `border-top:1px solid ${C.line}` : ''}">${x.cid ? `<img src="cid:${x.cid}@fischer-ordini" width="56" height="56" alt="" style="display:block;width:56px;height:56px;border:1px solid ${C.line};border-radius:10px;background:#ffffff">` : `<div style="width:56px;height:56px;border-radius:10px;background:${C.bg}"></div>`}</td>
        <td valign="middle" style="padding:12px 12px;${i ? `border-top:1px solid ${C.line}` : ''}"><div style="${FONT};font-size:15px;font-weight:bold;color:${C.ink}">${esc(x.name)}</div><div style="${FONT};font-size:12.5px;color:${C.faint};margin-top:2px">Cod. ${esc(x.cod)}${x.desc && x.desc !== x.name ? ' · ' + esc(x.desc) : ''}</div></td>
        <td align="right" valign="middle" style="padding:12px 16px 12px 0;white-space:nowrap;${i ? `border-top:1px solid ${C.line}` : ''}"><span style="${FONT};font-size:16px;font-weight:bold;color:${C.ink}">${esc(x.q)}</span> <span style="${FONT};font-size:12px;color:${C.faint}">${esc(x.um)}</span></td></tr>`).join('');
    const sec = (t, inner) => `<tr><td style="padding:26px 36px 0" class="px"><div style="${FONT};font-size:12px;letter-spacing:1.5px;text-transform:uppercase;font-weight:bold;color:${C.teal};margin:0 0 10px">${t}</div>${inner}</td></tr>`;
    const box = inner => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid ${C.line};border-radius:14px;border-collapse:separate;overflow:hidden">${inner}</table>`;
    return `<!DOCTYPE html><html lang="it" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting"><title>${esc(title)}</title>
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
<style>body{margin:0;padding:0}table{border-collapse:collapse}img{border:0;outline:none;text-decoration:none;-ms-interpolation-mode:bicubic}a{color:${C.teal}}@media (max-width:620px){.wrap{width:100%!important}.px{padding-left:20px!important;padding-right:20px!important}.h1{font-size:24px!important;line-height:30px!important}.eta{font-size:24px!important}}</style></head>
<body style="margin:0;padding:0;background:${C.bg}">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:${C.bg}">${esc(pre)}&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.bg}" style="background:${C.bg}"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" class="wrap" width="640" cellpadding="0" cellspacing="0" border="0" style="width:640px;max-width:640px">
  <tr><td bgcolor="#ffffff" style="background:#ffffff;border-radius:18px 18px 0 0;padding:22px 36px 20px;border-top:4px solid ${C.red}" class="px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
      <td valign="middle">${hasLogo ? `<img src="cid:logo@fischer-ordini" width="154" height="24" alt="fischer" style="display:block;width:154px;height:24px">` : `<span style="${FONT};font-size:24px;font-weight:bold;color:${C.red}">fischer</span>`}</td>
      <td valign="middle" align="right" style="${FONT};font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:${C.faint}">Avviso di spedizione<br><span style="letter-spacing:0;text-transform:none;font-size:13px;color:${C.soft}">${esc(v.plain.oggi)}</span></td></tr></table></td></tr>
  <tr><td bgcolor="${C.dark}" style="background:${C.dark};padding:34px 36px 32px" class="px">
    <div style="${FONT};font-size:12px;letter-spacing:1.5px;text-transform:uppercase;color:#7fd3c4;font-weight:bold">DDT n. ${esc(v.plain.ddt)}${v.plain.ordine ? ` &nbsp;·&nbsp; Ordine n. ${esc(v.plain.ordine)}` : ''}</div>
    <h1 class="h1" style="margin:10px 0 6px;${FONT};font-size:30px;line-height:36px;font-weight:bold;color:#ffffff">${esc(title)}</h1>
    <div style="${FONT};font-size:16px;color:#d9d2ca">Destinazione: <b style="color:#ffffff">piazzale di ${esc(v.plain.piazzale)}</b></div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:24px"><tr><td bgcolor="#2a221d" style="background:#2a221d;border-radius:14px;padding:18px 22px;border-left:4px solid ${C.teal}">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
        <td valign="middle"><div style="${FONT};font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:#a59c93">${ix >= 4 ? 'Consegnato' : 'Arrivo previsto'}</div>
          <div class="eta" style="${FONT};font-size:28px;line-height:34px;font-weight:bold;color:#ffffff;margin-top:4px">${esc(v.plain.arrivoLungo || 'in definizione')}</div></td>
        <td valign="middle" align="right" style="${FONT};font-size:14px;line-height:22px;color:#d9d2ca">${esc(v.plain.corriere)}${v.plain.colli ? `<br><b style="color:#ffffff">${esc(v.plain.colli)} ${+v.plain.colli === 1 ? 'collo' : 'colli'}</b>` : ''}</td></tr></table>
    </td></tr></table></td></tr>
  <tr><td bgcolor="#ffffff" style="background:#ffffff;padding:30px 36px 6px" class="px">${tracker}${btn}</td></tr>
  <tr><td bgcolor="#ffffff" style="background:#ffffff;padding:30px 36px 4px;border-top:1px solid ${C.line}" class="px">${msg}</td></tr>
  <tr><td bgcolor="#ffffff" style="background:#ffffff;padding:0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
    ${sec('Dati della spedizione', box(grid))}
    ${v.items.length ? sec(`Articoli spediti · ${v.items.length}`, box(items)) : ''}
    ${v.hasPdf ? `<tr><td style="padding:18px 36px 0" class="px"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="${C.tealBg}" style="background:${C.tealBg};border-radius:10px;padding:10px 16px;${FONT};font-size:14px;color:${C.ink}">&#128206;&nbsp; In allegato: <b>DDT n. ${esc(v.plain.ddt)}</b> (PDF) da conservare per gli archivi contabili</td></tr></table></td></tr>` : ''}
  </table></td></tr>
  <tr><td bgcolor="#ffffff" style="background:#ffffff;padding:30px 36px 30px;border-radius:0 0 18px 18px" class="px">${hasSig ? '<img src="cid:firma@fischer-ordini" width="373" alt="Firma" style="display:block;width:373px;max-width:100%;height:auto">' : ''}</td></tr>
  <tr><td align="center" style="padding:18px 36px 0;${FONT};font-size:12px;line-height:18px;color:${C.faint}" class="px">Comunicazione sulla spedizione dei tasselli Fischer al piazzale di ${esc(v.plain.piazzale)}.<br>Per qualsiasi necessità è sufficiente rispondere a questa e-mail.</td></tr>
</table></td></tr></table></body></html>`;
  }
  const b64u = s => btoa(unescape(encodeURIComponent(s)));
  const wrap = s => s.replace(/.{1,76}/g, '$&\r\n');
  const hdr = s => /^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64u(s)}?=`;
  const addr = L => L.map(x => x.n ? `${hdr('"' + x.n + '"')} <${x.e}>` : x.e).join(',\r\n ');
  function eml({ to, cc = [], bcc = [], subject, html, inline = [], pdf, pdfName, files = [] }) {
    const B1 = 'fo_mix_' + Math.random().toString(36).slice(2), B2 = 'fo_rel_' + Math.random().toString(36).slice(2);
    const p = [
      'X-Unsent: 1', ...(to.length ? [`To: ${addr(to)}`] : []), ...(cc.length ? [`Cc: ${addr(cc)}`] : []), ...(bcc.length ? [`Bcc: ${addr(bcc)}`] : []), `Subject: ${hdr(subject)}`,
      'MIME-Version: 1.0', `Content-Type: multipart/mixed; boundary="${B1}"`, '', `--${B1}`,
      `Content-Type: multipart/related; boundary="${B2}"; type="text/html"`, '', `--${B2}`,
      'Content-Type: text/html; charset="utf-8"', 'Content-Transfer-Encoding: base64', '', wrap(b64u(html)),
    ];
    inline.filter(Boolean).forEach(x => { const ext = x.m === 'image/png' ? 'png' : 'jpg'; p.push(`--${B2}`, `Content-Type: ${x.m}; name="${x.id}.${ext}"`, 'Content-Transfer-Encoding: base64', `Content-ID: <${x.id}@fischer-ordini>`, `Content-Disposition: inline; filename="${x.id}.${ext}"`, '', wrap(x.b64)); });
    p.push(`--${B2}--`);
    if (pdf) p.push(`--${B1}`, `Content-Type: application/pdf; name="${pdfName}"`, 'Content-Transfer-Encoding: base64', `Content-Disposition: attachment; filename="${pdfName}"`, '', wrap(pdf));
    files.forEach(f => { const fn = hdr(f.name).replace(/"/g, ''); p.push(`--${B1}`, `Content-Type: ${f.type}; name="${fn}"`, 'Content-Transfer-Encoding: base64', `Content-Disposition: attachment; filename="${fn}"`, '', wrap(f.b64)); });
    p.push(`--${B1}--`, '');
    return p.join('\r\n');
  }
  const download = (text, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'message/rfc822' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); };
  // logo Fischer incorporato nella mail (si vede anche quando Outlook blocca le immagini esterne)
  let LOGO = null;
  const logo = () => LOGO || (LOGO = fetch('logo-fischer.png').then(r => r.ok ? r.arrayBuffer() : null).then(b => b ? { m: 'image/png', b64: toB64(new Uint8Array(b)), id: 'logo' } : null).catch(() => null));

  // ---------- immagini incorporate nella mail ----------
  // Outlook su Windows ignora angoli arrotondati e cerchi, e blocca le immagini esterne:
  // fasi della spedizione, pulsante e foto degli articoli diventano immagini dentro la mail, identiche ovunque.
  const cnv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
  const png = c => ({ m: 'image/png', b64: c.toDataURL('image/png').split(',')[1] });
  const CF = '"Segoe UI", Calibri, "Helvetica Neue", Arial, sans-serif';
  function artFasi(ix) {
    const S = 2, W = 568 * S, Hh = 84 * S, [c, g] = cnv(W, Hh), cx = i => (i + .5) * W / 5, y = 26 * S;
    g.lineCap = 'round';
    g.strokeStyle = '#e6e0d8'; g.lineWidth = 4 * S; g.beginPath(); g.moveTo(cx(0), y); g.lineTo(cx(4), y); g.stroke();
    if (ix > 0) { const gr = g.createLinearGradient(cx(0), 0, cx(ix), 0); gr.addColorStop(0, '#1aa891'); gr.addColorStop(1, C.teal); g.strokeStyle = gr; g.beginPath(); g.moveTo(cx(0), y); g.lineTo(cx(ix), y); g.stroke(); }
    for (let i = 0; i < 5; i++) {
      const x = cx(i), on = i <= ix, cur = i === ix;
      if (cur) { g.fillStyle = 'rgba(20,145,127,.14)'; g.beginPath(); g.arc(x, y, 19 * S, 0, 7); g.fill(); g.fillStyle = 'rgba(20,145,127,.22)'; g.beginPath(); g.arc(x, y, 14 * S, 0, 7); g.fill(); }
      const r = (cur ? 10 : 9) * S;
      g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = on ? C.teal : '#ffffff'; g.fill();
      if (!on) { g.lineWidth = 2 * S; g.strokeStyle = '#d3ccc3'; g.stroke(); }
      if (on && !cur) { g.strokeStyle = '#fff'; g.lineWidth = 2.2 * S; g.lineJoin = 'round'; g.beginPath(); g.moveTo(x - 4 * S, y + .3 * S); g.lineTo(x - 1.2 * S, y + 3.2 * S); g.lineTo(x + 4.4 * S, y - 3 * S); g.stroke(); }
      if (cur) { g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 3.6 * S, 0, 7); g.fill(); }
      g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      g.font = `${cur ? 700 : 500} ${13 * S}px ${CF}`; g.fillStyle = cur ? C.ink : on ? '#3c3732' : '#9aa0a8';
      g.fillText(STEPS[i], x, 70 * S);
    }
    return { ...png(c), id: 'fasi' };
  }
  function artBtn(text) {
    const S = 2, [m, mg] = cnv(10, 10); mg.font = `700 ${17 * S}px ${CF}`;
    const tw = mg.measureText(text).width / S, w = Math.ceil(tw + 34 * 2 + 26), h = 56, pad = 8;
    const [c, g] = cnv((w + pad * 2) * S, (h + pad * 2) * S); g.scale(S, S);
    const rr = (x, y, ww, hh, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + ww, y, x + ww, y + hh, r); g.arcTo(x + ww, y + hh, x, y + hh, r); g.arcTo(x, y + hh, x, y, r); g.arcTo(x, y, x + ww, y, r); g.closePath(); };
    g.shadowColor = 'rgba(20,90,80,.28)'; g.shadowBlur = 14; g.shadowOffsetY = 5;
    const gr = g.createLinearGradient(0, pad, 0, pad + h); gr.addColorStop(0, '#18a38e'); gr.addColorStop(1, '#11806f');
    rr(pad, pad, w, h, h / 2); g.fillStyle = gr; g.fill(); g.shadowColor = 'transparent';
    g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 1; rr(pad + .5, pad + .5, w - 1, h - 1, h / 2 - .5); g.stroke();
    g.fillStyle = '#fff'; g.font = `700 17px ${CF}`; g.textBaseline = 'middle'; g.textAlign = 'left';
    const x0 = pad + 34; g.fillText(text, x0, pad + h / 2 + 1);
    const ax = x0 + tw + 12, ay = pad + h / 2; g.strokeStyle = '#fff'; g.lineWidth = 2.2; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(ax, ay); g.lineTo(ax + 14, ay); g.moveTo(ax + 8, ay - 6); g.lineTo(ax + 14, ay); g.lineTo(ax + 8, ay + 6); g.stroke();
    return { ...png(c), id: 'pulsante', w: w + pad * 2, h: h + pad * 2 };
  }
  const b64of = buf => toB64(new Uint8Array(buf));
  async function artFoto(items) {
    const out = [];
    await Promise.all(items.map(async (x, i) => {
      if (!x.img) return;
      try { const r = await fetch(x.img, { mode: 'cors' }); if (!r.ok) return; const b = await r.arrayBuffer(); if (!b.byteLength) return; x.cid = 'art' + i; out.push({ m: r.headers.get('content-type') || 'image/jpeg', b64: b64of(b), id: x.cid }); } catch { }
    }));
    return out;
  }
  const fmtN = (n, dec) => { const [i, f] = (+n || 0).toFixed(dec).split('.'); const g = i.replace(/\B(?=(\d{3})+(?!\d))/g, '.'); const ff = f ? f.replace(/0+$/, '') : ''; return ff ? g + ',' + ff : g; };
  function values(d) {
    const o = H.ordOf(d), pz = H.pzOfD(d), eta = H.etaOf(d);
    const step = Math.max(0, H.tkIdx ? H.tkIdx(d) : 0);
    const now = new Date(), oggi = `${now.getDate()} ${MESI[now.getMonth()]} ${now.getFullYear()}`;
    const plain = { ddt: d.num, data: H.dt(d.data), ordine: o ? o.num : (d.ord || ''), piazzale: pz, corriere: H.carrier(d.corriere), colli: d.colli || '', arrivo: eta ? H.dt(eta) : '', arrivoLungo: eta ? longDate(eta) : '', oggi };
    const rows = [['Piazzale', pz], ['Data del DDT', H.dt(d.data)], ['Ordine Fischer', o ? `n. ${o.num} del ${H.dt(o.data)}` : (d.ord ? `n. ${d.ord}` : '')], ['Corriere', H.carrier(d.corriere)], ['Colli', d.colli ? String(d.colli) : ''], ['Segnacolli', (d.colliN || []).join(', ')], ['Peso', d.peso ? `${fmtN(d.peso, 3)} kg` : '']].filter(r => r[1]);
    const items = (d.righe || []).map(x => { const g = window.FFOTO && FFOTO.get(x.cod); return { cod: x.cod, desc: x.desc || '', name: g ? (g.var || g.name) : (x.desc || x.cod), img: g ? g.src(224) : '', q: fmtN(x.q || 0, 0), um: String(x.um || 'pz').toLowerCase() }; });
    const link = d.track ? `<a href="${esc(d.track)}" target="_blank" style="color:${C.teal};font-weight:bold;text-decoration:underline">apri il tracciamento</a>` : '<i>il link sarà disponibile a breve</i>';
    return { plain, html: { ...Object.fromEntries(Object.entries(plain).map(([k, x]) => [k, esc(x)])), link, dettagli: '' }, rows, items, step, track: d.track || '', pz };
  }

  // ---------- finestra: prepara la mail ----------
  async function open(d) {
    let c; try { H.busy('Preparo la mail…'); c = await load(); } catch (e) { H.busy(); return H.toast('Mail non preparata: ' + e.message); } H.busy();
    const v = values(d), to = parseList(c.piazzali[v.pz]), cc = parseList(c.cc);
    const g = document.createElement('div'); g.className = 'dlg';
    const subject = fill(c.oggetto || DEF.oggetto, v.plain);
    g.innerHTML = `<form class="mailf"><h3>Mail al piazzale · ${esc(v.pz)}</h3>
      ${to.length ? '' : `<p class="warn">Per <b>${esc(v.pz)}</b> non ci sono indirizzi: aggiungili in «Indirizzi e firma».</p>`}
      ${H.cmpBad && H.cmpBad(d).length ? `<p class="warn bad"><b>Attenzione: il DDT non coincide con la conferma d'ordine</b> (${H.cmpBad(d).map(r => esc(r.cod + ' ' + r.st[1])).join(', ')}). Controlla prima di inviare.</p>` : ''}
      ${d.track ? '' : '<p class="warn">Questo DDT non ha ancora il link di tracciamento: nella mail scriverò che sarà disponibile a breve.</p>'}
      ${c.firma ? '' : '<p class="warn">Firma non ancora caricata: aggiungila in «Indirizzi e firma» (basta trascinare la tua mail di esempio).</p>'}
      <div class="mail-meta"><div><small>A</small><span>${to.length ? to.map(x => `<i title="${esc(x.e)}">${esc(x.n || x.e)}</i>`).join('') : '—'}</span></div>
      ${cc.length ? `<div><small>Cc</small><span>${cc.map(x => `<i title="${esc(x.e)}">${esc(x.n || x.e)}</i>`).join('')}</span></div>` : ''}
      <div><small>Oggetto</small><span><b>${esc(subject)}</b></span></div>
      <div><small>Allegato</small><span>${d.pdf || H.mode() !== 'google' ? `DDT ${esc(d.num)}.pdf` : '<em>PDF del DDT non salvato su Drive: la mail partirà senza allegato</em>'}</span></div></div>
      <div class="mail-prev"><iframe title="Anteprima della mail" sandbox="allow-popups allow-popups-to-escape-sandbox"></iframe></div>
      <div class="row"><button type="button" class="btn sm" data-mset>Indirizzi e firma</button><span class="sp"></span><button type="button" class="btn sm" data-x>Chiudi</button><button class="btn primary" ${to.length ? '' : 'disabled'}>Scarica la mail per Outlook</button></div>
      <p class="muted small" style="margin:10px 0 0">Si scarica un file .eml: aprilo con doppio clic e Outlook lo mostra come nuova mail pronta, con destinatari, firma e DDT allegato. Controlla e premi Invia.</p></form>`;
    document.body.appendChild(g);
    const sig = c.firma ? (() => { const m = c.firma.match(/^data:(image\/[\w+]+);base64,(.+)$/); return m ? { m: m[1], b64: m[2], id: 'firma' } : null; })() : null;
    if (window.FFOTO) await FFOTO.load();
    const v2 = values(d), lg = await logo(), hasPdf = !!d.pdf && H.mode() === 'google';
    let fasi = null, btn = null, foto = [];
    try { fasi = artFasi(v2.step); if (v2.track) btn = artBtn('Segui la spedizione in tempo reale'); } catch { }
    try { H.busy('Preparo le foto degli articoli…'); foto = await artFoto(v2.items); } finally { H.busy(); }
    const html = bodyHtml(c, { ...v2, hasPdf, art: { fasi, btn } }, !!sig, !!lg);
    const inline = [lg, sig, fasi, btn, ...foto].filter(Boolean);
    let prev = html.replace('cid:logo@fischer-ordini', 'logo-fischer.png');
    inline.forEach(x => { if (x.id !== 'logo') prev = prev.split(`cid:${x.id}@fischer-ordini`).join(`data:${x.m};base64,${x.b64}`); });
    const fr = g.querySelector('iframe'); fr.srcdoc = prev.replace('</head>', '<base href="' + location.href.replace(/[^/]*$/, '') + '"><style>html{zoom:.82}@media (max-width:520px){html{zoom:.5}}</style></head>');
    g.addEventListener('click', e => { if (e.target.closest('[data-x]') || e.target === g) g.remove(); if (e.target.closest('[data-mset]')) { g.remove(); settings(() => open(d)); } });
    g.querySelector('form').addEventListener('submit', async e => {
      e.preventDefault(); const btn = e.submitter || g.querySelector('.btn.primary'); btn.disabled = true;
      let pdf = '';
      if (d.pdf && H.mode() === 'google') { try { H.busy('Prendo il PDF del DDT da Drive…'); pdf = (await H.post('leggipdf', { url: d.pdf })).data || ''; } catch (er) { H.toast('PDF del DDT non recuperato (' + er.message + '): la mail parte senza allegato'); } finally { H.busy(); } }
      const text = eml({ to, cc, subject, html, inline, pdf, pdfName: `DDT ${String(d.num).replace(/[^\w.-]/g, '')}.pdf` });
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

  window.FMAIL = { use: h => { H = h; if (window.FPOSTA) FPOSTA.use(h, { load, save, parseList, fmtList, eml, download, logo, toB64 }); }, open, settings, _parse: parseList, _eml: eml, _msgImages: msgImages };
})();
