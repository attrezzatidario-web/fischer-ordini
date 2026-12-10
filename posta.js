/* Configuratore di mail: scegli il modello, i piazzali (uno, alcuni, tutti o per azienda), i supervisori in copia,
   scrivi il testo e scarica il file .eml che Outlook apre come bozza pronta.
   Rubrica (aziende dei piazzali e supervisori) e indirizzi NON stanno nel codice: sono nel Google Foglio
   (foglio «Impostazioni», riga «rubrica», e foglio «Mail piazzali»). In modalità prova restano in questo browser. */
(() => {
  'use strict';
  let H = null, K = null;
  const LSK = 'fo_rubrica';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
  const oggi = () => { const d = new Date(); return `${d.getDate()} ${MESI[d.getMonth()]} ${d.getFullYear()}`; };
  const plur = (n, a, b) => `${n} ${n === 1 ? a : b}`;

  // ---------- modelli ----------
  const MOD = [
    { id: 'vuota', ic: '✎', t: 'Mail vuota', s: 'Parti da zero', ogg: '', txt: '' },
    { id: 'gen', ic: '✉', t: 'Comunicazione', s: 'Avviso generale ai piazzali', ogg: 'COMUNICAZIONE AI PIAZZALI', txt: 'Gentili Responsabili,\n\n\n\nRestiamo a disposizione per qualsiasi chiarimento.\nCordiali saluti.' },
    { id: 'fabb', ic: '▦', t: 'Fabbisogno tasselli', s: 'Chiedi le quantità per il prossimo ordine', ogg: 'RICHIESTA FABBISOGNO TASSELLI FISCHER', txt: 'Gentili Responsabili,\n\nstiamo preparando il prossimo ordine di tasselli Fischer. Vi chiediamo di comunicarci **entro {scadenza}** le quantità necessarie per il Vostro piazzale, indicando per ogni articolo il codice e il numero di pezzi o confezioni.\n\nIn assenza di riscontro procederemo con le quantità abituali.\n\nGrazie per la collaborazione, cordiali saluti.' },
    { id: 'rit', ic: '◷', t: 'Ritardo consegna', s: 'Avvisa di un ritardo', ogg: 'AVVISO RITARDO CONSEGNA TASSELLI FISCHER', txt: 'Gentili Responsabili,\n\nVi informiamo che la consegna dei tasselli Fischer prevista nei prossimi giorni subirà un ritardo per cause non dipendenti dalla nostra volontà.\n\nVi aggiorneremo appena il corriere ci comunicherà la nuova data di consegna.\n\nCi scusiamo per il disagio, cordiali saluti.' },
    { id: 'ind', ic: '@', t: 'Aggiornamento indirizzi', s: 'Chiedi le mail operative aggiornate', ogg: 'RICHIESTA AGGIORNAMENTO INDIRIZZI E-MAIL OPERATIVI – PIAZZALI', txt: "Gentili Responsabili,\n\nal fine di rendere più rapide e puntuali le comunicazioni con i piazzali, stiamo aggiornando l'elenco degli indirizzi e-mail a cui inviare le informazioni sulle **spedizioni in partenza dal magazzino** (DDT, link di tracciamento, avvisi di arrivo della merce) e ogni altra comunicazione operativa.\n\nVi chiediamo cortesemente di rispondere a questa e-mail indicando, per il Vostro piazzale:\n- gli **indirizzi e-mail aggiornati e attivi**;\n- eventuali indirizzi da mettere **in copia**;\n- gli indirizzi da **rimuovere** perché non più in uso;\n- un **nominativo e un recapito telefonico** di riferimento per il ricevimento della merce.\n\nVi preghiamo di inviarci un riscontro **entro {scadenza}**.\n\nRingraziando per la collaborazione, porgiamo cordiali saluti." },
    { id: 'chiu', ic: '☼', t: 'Chiusura / festività', s: 'Avvisa di una chiusura', ogg: 'COMUNICAZIONE CHIUSURA PER FESTIVITÀ', txt: 'Gentili Responsabili,\n\nVi informiamo che in occasione delle prossime festività il magazzino resterà chiuso **dal … al …**.\n\nGli ordini ricevuti in questo periodo verranno lavorati alla riapertura. Vi invitiamo a programmare per tempo le Vostre richieste.\n\nCordiali saluti.' },
  ];

  // ---------- rubrica: aziende dei piazzali e supervisori ----------
  let RUB = null;
  async function loadRub(c) {
    let r = null;
    if (H.mode() === 'google' && c && c.rubrica) { try { r = JSON.parse(c.rubrica); } catch { } }
    if (!r) { try { r = JSON.parse(localStorage.getItem(LSK) || 'null'); } catch { } }
    RUB = { az: {}, sup: [], ...(r || {}) };
    return RUB;
  }
  async function saveRub(r) {
    const json = JSON.stringify(r);
    if (H.mode() === 'google') {
      try { await H.post('salvarubrica', { rubrica: json }); localStorage.removeItem(LSK); }
      catch (e) { localStorage.setItem(LSK, json); if (/azione sconosciuta/.test(e.message)) H.toast('Rubrica salvata solo su questo computer: aggiorna lo script Google (Code.gs) per condividerla', true); else throw e; }
    } else localStorage.setItem(LSK, json);
    RUB = r;
  }
  // azienda di un piazzale: quella scritta in rubrica, altrimenti dedotta dal dominio delle mail
  const domOf = L => { const m = {}; L.forEach(x => { const d = x.e.split('@')[1]; m[d] = (m[d] || 0) + 1; }); const top = Object.entries(m).sort((a, b) => b[1] - a[1])[0]; return top ? top[0] : ''; };
  const nomeDom = d => d ? d.replace(/^(mail|posta|pec)\./, '').split('.').slice(0, -1).join('.').replace(/[-_.]/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) : '';

  // ---------- grafica della mail ----------
  const FONT = "font-family:Calibri,'Segoe UI',Helvetica,Arial,sans-serif";
  const C = { ink: '#1d1a17', soft: '#5d6570', faint: '#8a9098', line: '#ebe6df', bg: '#f3f0eb', red: '#e2231a', teal: '#14917f' };
  function testoHtml(t, px) {
    const P = `margin:0 0 12px;${FONT};font-size:${px};line-height:1.55;color:${C.ink}`;
    const inl = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" style="color:' + C.teal + '">$1</a>');
    const out = []; let ul = [];
    const flush = () => { if (ul.length) { out.push(`<ul style="margin:0 0 12px;padding-left:22px">${ul.map(x => `<li style="${P};margin:0 0 6px">${inl(x)}</li>`).join('')}</ul>`); ul = []; } };
    String(t).split('\n').forEach(l => { const m = l.match(/^\s*[-•]\s+(.*)$/); if (m) { ul.push(m[1]); return; } flush(); out.push(l.trim() ? `<p style="${P}">${inl(l)}</p>` : `<p style="${P};margin:0;line-height:10px">&nbsp;</p>`); });
    flush(); return out.join('');
  }
  function html({ stile, ogg, txt, px, hasSig, hasLogo, titolo }) {
    const body = testoHtml(txt, px);
    const sig = hasSig ? '<img src="cid:firma@fischer-ordini" width="373" alt="Firma" style="display:block;width:373px;max-width:100%;height:auto;margin-top:18px">' : '';
    if (stile === 'semplice') {
      // mail bianca come in Outlook: niente intestazioni, solo il testo (o righe vuote per scrivere) e la firma in fondo
      const vuoto = !String(txt).trim(), P = `margin:0;${FONT};font-size:${px};line-height:1.4;color:${C.ink}`;
      const spazio = `<p style="${P}">&nbsp;</p>`.repeat(vuoto ? 4 : 1);
      return `<!DOCTYPE html><html lang="it"><head><meta charset="utf-8"><title>${esc(ogg)}</title></head><body style="margin:0;padding:12px 16px;background:#ffffff">${vuoto ? '' : body}${spazio}${sig.replace('margin-top:18px', 'margin-top:4px')}</body></html>`;
    }
    return `<!DOCTYPE html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(ogg)}</title>
<style>body{margin:0;padding:0}table{border-collapse:collapse}img{border:0;-ms-interpolation-mode:bicubic}@media (max-width:620px){.wrap{width:100%!important}.px{padding-left:20px!important;padding-right:20px!important}}</style></head>
<body style="margin:0;padding:0;background:${C.bg}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.bg}" style="background:${C.bg}"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" class="wrap" width="640" cellpadding="0" cellspacing="0" border="0" style="width:640px;max-width:640px">
  <tr><td bgcolor="#ffffff" style="background:#ffffff;border-radius:18px 18px 0 0;padding:22px 36px 20px;border-top:4px solid ${C.red};border-bottom:1px solid ${C.line}" class="px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
      <td valign="middle">${hasLogo ? '<img src="cid:logo@fischer-ordini" width="154" height="24" alt="fischer" style="display:block;width:154px;height:24px">' : `<span style="${FONT};font-size:24px;font-weight:bold;color:${C.red}">fischer</span>`}</td>
      <td valign="middle" align="right" style="${FONT};font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:${C.faint}">Comunicazione ai piazzali<br><span style="letter-spacing:0;text-transform:none;font-size:13px;color:${C.soft}">${esc(oggi())}</span></td></tr></table></td></tr>
  ${titolo ? `<tr><td bgcolor="#ffffff" style="background:#ffffff;padding:30px 36px 0" class="px"><h1 style="margin:0;${FONT};font-size:24px;line-height:30px;font-weight:bold;color:${C.ink}">${esc(titolo)}</h1><div style="width:44px;height:3px;background:${C.teal};margin-top:14px;font-size:0;line-height:0">&nbsp;</div></td></tr>` : ''}
  <tr><td bgcolor="#ffffff" style="background:#ffffff;padding:26px 36px 30px;border-radius:0 0 18px 18px" class="px">${body}${sig}</td></tr>
  <tr><td align="center" style="padding:18px 36px 0;${FONT};font-size:12px;line-height:18px;color:${C.faint}" class="px">Per qualsiasi necessità è sufficiente rispondere a questa e-mail.</td></tr>
</table></td></tr></table></body></html>`;
  }

  // ---------- il configuratore ----------
  async function open() {
    let c;
    try { H.busy('Apro la rubrica…'); c = await K.load(true); await loadRub(c); } catch (e) { H.busy(); return H.toast('Rubrica non letta: ' + e.message); } H.busy();
    const pzAll = [...new Set([...H.pzNames(), ...Object.keys(c.piazzali || {})])].filter(Boolean).sort((a, b) => a.localeCompare(b, 'it'));
    const S = { mod: 'vuota', pz: new Set(), sup: new Set(), supTouched: false, ogg: '', txt: '', titolo: false, stile: 'semplice', ccn: false, separate: false, scad: '', files: [], tab: 'scrivi' };
    const addr = p => K.parseList((c.piazzali || {})[p]);
    const azOf = p => (RUB.az[p] || '').trim() || nomeDom(domOf(addr(p))) || 'Senza azienda';
    const aziende = () => { const m = new Map(); pzAll.forEach(p => { const a = azOf(p); if (!m.has(a)) m.set(a, []); m.get(a).push(p); }); return [...m].sort((a, b) => a[0].localeCompare(b[0], 'it')); };
    const supFor = () => RUB.sup.filter(s => !s.pz || !s.pz.length || s.pz.some(p => S.pz.has(p)));

    const g = document.createElement('div'); g.className = 'pq-dlg';
    g.innerHTML = `<div class="pqc" role="dialog" aria-label="Configuratore mail">
      <header class="pqc-h"><span class="pqc-glow" aria-hidden="true"></span>
        <span class="pqc-ic" aria-hidden="true"><svg viewBox="0 0 32 32"><rect class="env" x="4" y="8" width="24" height="17" rx="3.5"/><path class="flap" d="m5 10 11 8 11-8"/></svg></span>
        <div class="pqc-tt"><small>Mail ai piazzali</small><h3>Configuratore mail</h3><p class="pqc-live" data-live>Scegli il modello e i destinatari</p></div>
        <nav class="pqc-tabs"><button type="button" data-tab="scrivi" class="on">Scrivi</button><button type="button" data-tab="rubrica">Rubrica e supervisori</button><i></i></nav>
        <button type="button" class="pqc-x" data-x aria-label="Chiudi">✕</button></header>
      <div class="pqc-b"></div></div>`;
    document.body.appendChild(g); document.documentElement.classList.add('pfx-on');
    requestAnimationFrame(() => g.classList.add('in'));
    let B = g.querySelector('.pqc-b');
    const close = () => { g.classList.remove('in'); g.classList.add('out'); document.documentElement.classList.remove('pfx-on'); document.removeEventListener('keydown', kd); setTimeout(() => g.remove(), 280); };
    const kd = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && S.tab === 'scrivi') { e.preventDefault(); const go = g.querySelector('.pqc-go'); if (go && !go.disabled) go.click(); return; } if (e.key === 'Escape') { if (g.classList.contains('sheet')) return g.classList.remove('sheet'); if (!g.querySelector('textarea:focus,input:focus')) close(); } };
    document.addEventListener('keydown', kd);
    const moveTab = () => { const on = g.querySelector('.pqc-tabs .on'), i = g.querySelector('.pqc-tabs i'); i.style.width = on.offsetWidth + 'px'; i.style.transform = `translateX(${on.offsetLeft}px)`; };

    // ---- scheda «Scrivi» ----
    function scrivi() {
      const AZ = aziende();
      B.innerHTML = `<div class="pqc-grid"><nav class="pqr" aria-label="Passaggi"><i class="pqr-fill"></i><button type="button" class="pqr-i" data-go-step="mod"><span class="pqr-d"><b>1</b><svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></span><span class="pqr-t">Modello<small data-rs="mod"></small></span></button><button type="button" class="pqr-i" data-go-step="pz"><span class="pqr-d"><b>2</b><svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></span><span class="pqr-t">Piazzali<small data-rs="pz"></small></span></button><button type="button" class="pqr-i" data-go-step="cc"><span class="pqr-d"><b>3</b><svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></span><span class="pqr-t">In copia<small data-rs="cc"></small></span></button><button type="button" class="pqr-i" data-go-step="txt"><span class="pqr-d"><b>4</b><svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></span><span class="pqr-t">Testo<small data-rs="txt"></small></span></button><button type="button" class="pqr-i" data-go-step="opt"><span class="pqr-d"><b>5</b><svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></span><span class="pqr-t">Opzioni<small data-rs="opt"></small></span></button></nav><div class="pqc-form">
        <section class="pqs" style="--i:0" data-step="mod"><h4><span class="pqs-ic"><svg viewBox="0 0 24 24"><path d="M4 5h16v14H4z M4 9h16"/></svg></span>Modello</h4><div class="pqm">${MOD.map(m => `<button type="button" class="pqm-i${S.mod === m.id ? ' on' : ''}" data-mod="${m.id}"><i>${m.ic}</i><b>${esc(m.t)}</b><small>${esc(m.s)}</small></button>`).join('')}</div></section>
        <section class="pqs" style="--i:1" data-step="pz"><h4><span class="pqs-ic"><svg viewBox="0 0 24 24"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z M12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z"/></svg></span>Piazzali<em class="pqs-n" data-npz></em></h4>
          <div class="pqq"><button type="button" class="pq-chip" data-all>Tutti</button><button type="button" class="pq-chip" data-none>Nessuno</button>${AZ.length > 1 ? `<span class="pqq-l">Per azienda</span>${AZ.map(([a, L]) => `<button type="button" class="pq-chip az" data-az="${esc(a)}">${esc(a)} <em>${L.length}</em></button>`).join('')}` : ''}</div>
          <div class="pqp">${pzAll.map(p => { const n = addr(p).length; return `<button type="button" class="pqp-i${S.pz.has(p) ? ' on' : ''}${n ? '' : ' vuoto'}" data-pz="${esc(p)}"><span class="pq-ck"></span><b>${esc(p)}</b><small>${n ? plur(n, 'indirizzo', 'indirizzi') : 'nessun indirizzo'} · ${esc(azOf(p))}</small></button>`; }).join('')}</div></section>
        <section class="pqs" style="--i:2" data-step="cc"><h4><span class="pqs-ic"><svg viewBox="0 0 24 24"><path d="M16 19v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 17.5V19 M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z M20 19v-1.5a3.5 3.5 0 0 0-2.5-3.4 M15.5 4.2a3.5 3.5 0 0 1 0 6.6"/></svg></span>Supervisori in copia<em class="pqs-n" data-nsup></em></h4>
          ${RUB.sup.length ? `<div class="pqsup">${RUB.sup.map((s, i) => `<label class="pqsup-i"><input type="checkbox" data-sup="${i}"${S.sup.has(i) ? ' checked' : ''}><span class="pq-ck"></span><span><b>${esc(s.n || s.e)}</b><small>${esc([s.r, s.e].filter(Boolean).join(' · '))}${s.pz && s.pz.length ? ' · ' + esc(s.pz.join(', ')) : ' · tutti i piazzali'}</small></span></label>`).join('')}</div><p class="pqs-hint">Si spuntano da soli i supervisori dei piazzali scelti; puoi cambiare a mano.</p>`
          : `<p class="pqs-hint">Nessun supervisore in rubrica. <button type="button" class="pq-lnk" data-tab="rubrica">Aggiungili</button>: potrai associarli ai piazzali e si metteranno in copia da soli.</p>`}
          <label class="fld"><small>Altri indirizzi in copia (facoltativo)</small><input type="text" data-extra placeholder="nome@esempio.it; altro@esempio.it" value="${esc(S.extra || '')}"></label></section>
        <section class="pqs" style="--i:3" data-step="txt"><h4><span class="pqs-ic"><svg viewBox="0 0 24 24"><path d="M4 6h16 M4 11h16 M4 16h10"/></svg></span>Testo</h4>
          <label class="fld"><small>Oggetto</small><input type="text" data-ogg value="${esc(S.ogg)}" placeholder="Oggetto della mail"></label>
          <label class="fld"><small>Testo · **parola** = grassetto · riga che inizia con «-» = elenco puntato · {piazzale} = nome del piazzale (con «una mail per piazzale»)</small><textarea data-txt rows="11" placeholder="Scrivi qui il testo della mail…">${esc(S.txt)}</textarea></label>
          ${/\{scadenza\}/.test(S.txt) ? `<label class="fld pq-sc"><small>Data per {scadenza}</small><input type="date" data-scad value="${esc(S.scad)}"></label>` : ''}
          <div class="pqf"><label class="pqf-z" data-drop><input type="file" multiple hidden data-file><span class="pqf-ic"><svg viewBox="0 0 24 24"><path d="M21 11.5 12.6 19.9a5.5 5.5 0 0 1-7.8-7.8l8.5-8.5a3.7 3.7 0 0 1 5.2 5.2l-8.5 8.5a1.8 1.8 0 0 1-2.6-2.6l7.8-7.8"/></svg></span><span class="pqf-t"><b>Allega file</b><small>Trascinali qui oppure clicca per sceglierli · massimo 18 MB</small></span></label><div class="pqf-l">${fileChips()}</div></div></section>
        <section class="pqs" style="--i:4" data-step="opt"><h4><span class="pqs-ic"><svg viewBox="0 0 24 24"><path d="M4 7h10 M18 7h2 M4 17h4 M12 17h8 M16 5v4 M10 15v4"/></svg></span>Opzioni</h4>
          <div class="pqo">
            <label class="pq-tg"><input type="checkbox" data-opt="grafica"${S.stile === 'grafica' ? ' checked' : ''}><span></span><b>Grafica professionale</b><small>intestazione con logo, impaginazione curata</small></label>
            <label class="pq-tg"><input type="checkbox" data-opt="titolo"${S.titolo ? ' checked' : ''}><span></span><b>Oggetto come titolo</b><small>l'oggetto in grande all'inizio della mail</small></label>
            <label class="pq-tg"><input type="checkbox" data-opt="ccn"${S.ccn ? ' checked' : ''}><span></span><b>Nascondi i destinatari (Ccn)</b><small>ogni piazzale non vede gli indirizzi degli altri</small></label>
            <label class="pq-tg"><input type="checkbox" data-opt="separate"${S.separate ? ' checked' : ''}><span></span><b>Una mail per ogni piazzale</b><small>un file per piazzale, con {piazzale} al posto del nome</small></label>
          </div></section>
      </div>
      <aside class="pqc-prev"><div class="pqc-sheet-h"><b>Anteprima</b><button type="button" class="pqc-x" data-sheet-x aria-label="Chiudi l'anteprima">✕</button></div><div class="pqc-sum"></div>
        <div class="pqc-tool"><span>Anteprima dal vivo</span><div class="pqc-dev" role="group" aria-label="Dispositivo"><button type="button" class="on" data-dev="pc" title="Computer"><svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg></button><button type="button" data-dev="tel" title="Telefono"><svg viewBox="0 0 24 24"><rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/></svg></button><i></i></div></div>
        <div class="pqc-fr"><iframe title="Anteprima della mail" sandbox="allow-popups allow-popups-to-escape-sandbox"></iframe></div>
        <button type="button" class="pqc-go" data-go><span class="pqc-go-i"><svg class="dl" viewBox="0 0 24 24"><path d="M12 4v12M7 11l5 5 5-5M5 20h14"/></svg><svg class="ok" viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg><span class="sp"></span></span><span class="pqc-go-t">Scarica la mail per Outlook</span><span class="pqc-go-k">Ctrl ↵</span></button></aside></div>
      <div class="pqbar"><div class="pqbar-s" data-bar>Nessun destinatario</div><button type="button" class="pqbar-p" data-sheet>Anteprima</button><button type="button" class="pqbar-g" data-go><svg viewBox="0 0 24 24"><path d="M12 4v12M7 11l5 5 5-5M5 20h14"/></svg>Scarica</button></div>`;
      wire(); refresh(true); spy();
    }
    const kb = n => n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1).replace('.', ',')} MB`;
    const ext = n => (String(n).split('.').pop() || '').slice(0, 4).toUpperCase();
    const tipo = n => /pdf/i.test(ext(n)) ? 'pdf' : /xls|csv/i.test(ext(n)) ? 'xls' : /doc|rtf|txt/i.test(ext(n)) ? 'doc' : /png|jpe?g|gif|webp|heic/i.test(ext(n)) ? 'img' : 'alt';
    function fileChips() { return S.files.map((f, i) => `<div class="pqf-f" style="--i:${i}"><span class="pqf-x ${tipo(f.name)}">${esc(ext(f.name) || 'FILE')}</span><span class="pqf-n"><b>${esc(f.name)}</b><small>${kb(f.size)}</small></span><button type="button" data-rmf="${i}" aria-label="Togli ${esc(f.name)}">✕</button></div>`).join(''); }
    // ---- riepilogo, anteprima e conteggi ----
    let tPrev = 0, sigImg = null;
    const recips = () => { const to = []; [...S.pz].forEach(p => addr(p).forEach(x => to.push({ ...x, pz: p }))); return to; };
    const ccList = () => { const L = []; [...S.sup].forEach(i => { const s = RUB.sup[i]; if (s && s.e) L.push({ n: s.n || '', e: s.e.toLowerCase() }); }); K.parseList(S.extra || '').forEach(x => L.push(x)); const seen = new Set(); return L.filter(x => !seen.has(x.e) && seen.add(x.e)); };
    const fillT = (t, p) => t.replace(/\{piazzale\}/g, p || 'piazzale').replace(/\{scadenza\}/g, S.scad ? (() => { const [y, m, d] = S.scad.split('-'); return `${+d} ${MESI[m - 1]} ${y}`; })() : '…');
    const tween = (el, v) => { if (!el) return; const from = +el.dataset.v || 0; el.dataset.v = v; if (from === v) { el.textContent = v; return; } const t0 = performance.now(), d = 420; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); const st = t => { const k = Math.min(1, (t - t0) / d), e = 1 - Math.pow(1 - k, 3); el.textContent = Math.round(from + (v - from) * e); if (k < 1) requestAnimationFrame(st); }; requestAnimationFrame(st); };
    // passaggio attivo mentre scorri il modulo
    function spy() {
      const secs = [...B.querySelectorAll('[data-step]')], rail = B.querySelector('.pqr'); if (!secs.length || !rail || !('IntersectionObserver' in window)) return;
      const io = new IntersectionObserver(() => {
        const top = B.getBoundingClientRect().top + 90; let cur = secs[0];
        secs.forEach(sec => { if (sec.getBoundingClientRect().top <= top) cur = sec; });
        if (B.scrollTop + B.clientHeight >= B.scrollHeight - 4) cur = secs[secs.length - 1];
        const i = secs.indexOf(cur);
        rail.querySelectorAll('.pqr-i').forEach((r, j) => r.classList.toggle('on', j === i));
        rail.style.setProperty('--p', i / (secs.length - 1));
      }, { root: B, threshold: [0, .25, .5, .75, 1], rootMargin: '-80px 0px -40% 0px' });
      secs.forEach(x => io.observe(x));
      B.addEventListener('scroll', () => io.takeRecords && io.takeRecords(), { passive: true });
    }
    function refresh(now) {
      const to = recips(), cc = ccList(), np = S.pz.size, noAddr = [...S.pz].filter(p => !addr(p).length);
      const set = (sel, v) => { const e = B.querySelector(sel); if (e) e.textContent = v; };
      set('[data-npz]', np ? `${plur(np, 'piazzale', 'piazzali')} · ${plur(to.length, 'indirizzo', 'indirizzi')}` : '');
      set('[data-nsup]', cc.length ? plur(cc.length, 'in copia', 'in copia') : '');
      // riepilogo con «avatar» dei piazzali e numeri che scorrono
      const sum = B.querySelector('.pqc-sum'), L = [...S.pz];
      if (sum) {
        if (!sum.firstChild) sum.innerHTML = `<div class="pqc-av" data-av></div><div class="pqc-k"><small data-to-l>A</small><b data-n-to>0</b><span>indirizzi</span></div><div class="pqc-k"><small>Cc</small><b data-n-cc>0</b><span>in copia</span></div><div class="pqc-k"><small>Allegati</small><b data-n-at>0</b><span>file</span></div><p class="pqc-w" data-warn hidden></p>`;
        const av = sum.querySelector('[data-av]'), ini = p => p.replace(/[^A-Za-zÀ-ú ]/g, '').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
        const keep = new Set(L.slice(0, 7)); [...av.children].forEach(el => { if (el.dataset.p && !keep.has(el.dataset.p)) { el.classList.add('out'); setTimeout(() => el.remove(), 260); } else if (!el.dataset.p) el.remove(); });
        L.slice(0, 7).forEach((p, i) => { if (!av.querySelector(`[data-p="${CSS.escape(p)}"]`)) { const e = document.createElement('span'); e.dataset.p = p; e.title = p; e.textContent = ini(p); e.style.setProperty('--h', (p.length * 47) % 360); av.appendChild(e); } });
        if (L.length > 7) { const e = document.createElement('span'); e.className = 'more'; e.textContent = '+' + (L.length - 7); av.appendChild(e); }
        if (!L.length) { const e = document.createElement('em'); e.textContent = 'Nessun piazzale scelto'; av.appendChild(e); }
        sum.querySelector('[data-to-l]').textContent = S.ccn && !S.separate ? 'A · Ccn' : S.separate && np > 1 ? `A · ${np} mail` : 'A';
        tween(sum.querySelector('[data-n-to]'), to.length); tween(sum.querySelector('[data-n-cc]'), cc.length); tween(sum.querySelector('[data-n-at]'), S.files.length);
        const w = sum.querySelector('[data-warn]'); w.hidden = !noAddr.length; if (noAddr.length) w.innerHTML = `Senza indirizzi: ${esc(noAddr.join(', '))}. <button type="button" class="pq-lnk" data-tab="rubrica">Aggiungili</button>`;
      }
      const vuoto = !to.length && !cc.length;
      B.querySelectorAll('[data-go]').forEach(go => { go.disabled = vuoto; const t = go.querySelector('.pqc-go-t'); if (t && !go.classList.contains('busy') && !go.classList.contains('done')) t.textContent = S.separate && np > 1 ? `Scarica ${np} mail per Outlook` : 'Scarica la mail per Outlook'; });
      // passaggi completati, frase in alto e barra del telefono
      const done = { mod: true, pz: np > 0, cc: cc.length > 0, txt: !!S.ogg.trim() && (S.mod === 'vuota' || !!S.txt.trim()), opt: S.ccn || S.separate || S.stile !== (S.mod === 'vuota' ? 'semplice' : 'grafica') };
      const note = { mod: (MOD.find(m => m.id === S.mod) || {}).t, pz: np ? plur(np, 'piazzale', 'piazzali') : 'da scegliere', cc: cc.length ? plur(cc.length, 'persona', 'persone') : 'facoltativo', txt: S.ogg.trim() ? 'oggetto scritto' : 'manca l\'oggetto', opt: [S.stile === 'grafica' ? 'grafica' : 'semplice', S.ccn && 'Ccn', S.separate && 'separate'].filter(Boolean).join(' · ') };
      Object.keys(done).forEach(k => { const r = B.querySelector(`[data-go-step="${k}"]`); if (r) r.classList.toggle('done', !!done[k]); set(`[data-rs="${k}"]`, note[k] || ''); });
      const live = g.querySelector('[data-live]'); if (live) live.textContent = np ? `${plur(np, 'piazzale', 'piazzali')} · ${plur(to.length, 'indirizzo', 'indirizzi')}${cc.length ? ` · ${cc.length} in copia` : ''}${S.files.length ? ` · ${plur(S.files.length, 'allegato', 'allegati')}` : ''}` : 'Scegli il modello e i destinatari';
      set('[data-bar]', np ? `${plur(np, 'piazzale', 'piazzali')} · ${to.length} ind.${cc.length ? ` · ${cc.length} cc` : ''}` : 'Nessun destinatario');
      clearTimeout(tPrev); tPrev = setTimeout(prev, now ? 0 : 220);
    }
    async function prev() {
      const fr = B.querySelector('iframe'); if (!fr) return;
      const p1 = S.separate && S.pz.size ? [...S.pz][0] : '';
      const h = html({ stile: S.stile, ogg: fillT(S.ogg, p1), txt: fillT(S.txt, p1), px: c.corpo && +c.corpo !== 20 ? `${+c.corpo}pt` : '16px', hasSig: !!c.firma, hasLogo: true, titolo: S.titolo ? fillT(S.ogg, p1) : '' });
      fr.closest('.pqc-fr').classList.toggle('bianca', S.stile === 'semplice'); fr.srcdoc = h.replace('cid:firma@fischer-ordini', c.firma || '').replace('cid:logo@fischer-ordini', 'logo-fischer.png').replace('</head>', '<base href="' + location.href.replace(/[^/]*$/, '') + `"><style>html{zoom:${Math.max(.5, Math.min(1, (fr.clientWidth || 600) / 690)).toFixed(2)}}</style></head>`);
    }
    function autoSup() { if (S.supTouched) return; S.sup = new Set(supFor().map(s => RUB.sup.indexOf(s))); B.querySelectorAll('[data-sup]').forEach(x => { x.checked = S.sup.has(+x.dataset.sup); }); }
    function wire() {
      const syncPz = () => { B.querySelectorAll('[data-pz]').forEach(b => b.classList.toggle('on', S.pz.has(b.dataset.pz))); B.querySelectorAll('[data-az]').forEach(b => { const L = aziende().find(a => a[0] === b.dataset.az)[1]; b.classList.toggle('on', L.every(p => S.pz.has(p))); }); autoSup(); refresh(); };
      B.addEventListener('click', async e => {
        let x;
        if ((x = e.target.closest('[data-mod]'))) {
          const m = MOD.find(y => y.id === x.dataset.mod), dirty = S.txt.trim() && S.txt !== (MOD.find(y => y.id === S.mod) || {}).txt;
          if (m.id === S.mod) return;
          if (dirty && !(await askOk('Il testo che hai scritto verrà sostituito dal modello. Continuare?', 'Sostituisci'))) return;
          S.mod = m.id; S.ogg = m.ogg; S.txt = m.txt;
          const vuota = m.id === 'vuota'; S.stile = vuota ? 'semplice' : 'grafica'; S.titolo = !vuota;
          B.querySelectorAll('[data-opt="grafica"]').forEach(i => { i.checked = !vuota; }); B.querySelectorAll('[data-opt="titolo"]').forEach(i => { i.checked = !vuota; });
          B.querySelectorAll('[data-mod]').forEach(b => b.classList.toggle('on', b === x));
          B.querySelector('[data-ogg]').value = S.ogg; const ta = B.querySelector('[data-txt]'); ta.value = S.txt; ta.classList.remove('flash'); void ta.offsetWidth; ta.classList.add('flash');
          scadField(); refresh(); return;
        }
        if ((x = e.target.closest('[data-go-step]'))) { const sec = B.querySelector(`[data-step="${x.dataset.goStep}"]`); if (sec) B.scrollTo({ top: sec.offsetTop - 16, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); return; }
        if ((x = e.target.closest('[data-dev]'))) { B.querySelectorAll('[data-dev]').forEach(b => b.classList.toggle('on', b === x)); B.querySelector('.pqc-fr').classList.toggle('tel', x.dataset.dev === 'tel'); B.querySelector('.pqc-dev').classList.toggle('r', x.dataset.dev === 'tel'); return; }
        if (e.target.closest('[data-sheet]')) { g.classList.add('sheet'); return; }
        if (e.target.closest('[data-sheet-x]')) { g.classList.remove('sheet'); return; }
        if ((x = e.target.closest('[data-pz]'))) { const p = x.dataset.pz; S.pz.has(p) ? S.pz.delete(p) : S.pz.add(p); return syncPz(); }
        if (e.target.closest('[data-all]')) { pzAll.forEach(p => S.pz.add(p)); return syncPz(); }
        if (e.target.closest('[data-none]')) { S.pz.clear(); return syncPz(); }
        if ((x = e.target.closest('[data-az]'))) { const L = aziende().find(a => a[0] === x.dataset.az)[1], all = L.every(p => S.pz.has(p)); L.forEach(p => all ? S.pz.delete(p) : S.pz.add(p)); return syncPz(); }
        if ((x = e.target.closest('[data-rmf]'))) { S.files.splice(+x.dataset.rmf, 1); return filesUI(); }
        if (e.target.closest('[data-go]')) return scarica();
      });
      const z = B.querySelector('[data-drop]');
      if (z) {
        ['dragenter', 'dragover'].forEach(t => z.addEventListener(t, e => { e.preventDefault(); z.classList.add('over'); }));
        ['dragleave', 'drop'].forEach(t => z.addEventListener(t, e => { e.preventDefault(); if (t === 'dragleave' && z.contains(e.relatedTarget)) return; z.classList.remove('over'); }));
        z.addEventListener('drop', e => { [...(e.dataTransfer && e.dataTransfer.files || [])].forEach(f => S.files.push(f)); filesUI(); });
      }
      B.addEventListener('change', e => {
        const t = e.target;
        if (t.matches('[data-sup]')) { S.supTouched = true; t.checked ? S.sup.add(+t.dataset.sup) : S.sup.delete(+t.dataset.sup); return refresh(); }
        if (t.matches('[data-opt]')) { const k = t.dataset.opt; if (k === 'grafica') S.stile = t.checked ? 'grafica' : 'semplice'; else S[k] = t.checked; return refresh(); }
        if (t.matches('[data-file]')) { [...t.files].forEach(f => S.files.push(f)); t.value = ''; return filesUI(); }
        if (t.matches('[data-scad]')) { S.scad = t.value; return refresh(); }
      });
      B.addEventListener('input', e => {
        const t = e.target;
        if (t.matches('[data-ogg]')) S.ogg = t.value; else if (t.matches('[data-txt]')) { S.txt = t.value; scadField(); } else if (t.matches('[data-extra]')) S.extra = t.value; else return;
        refresh();
      });
    }
    function scadField() {
      const has = /\{scadenza\}/.test(S.txt), el = B.querySelector('.pq-sc');
      if (has && !el) { const l = document.createElement('label'); l.className = 'fld pq-sc'; l.innerHTML = '<small>Data per {scadenza}</small><input type="date" data-scad>'; B.querySelector('[data-txt]').closest('.fld').after(l); if (!S.scad) { const d = new Date(Date.now() + 7 * 864e5); S.scad = d.toISOString().slice(0, 10); } l.querySelector('input').value = S.scad; }
      else if (!has && el) el.remove();
    }
    function filesUI() { const tot = S.files.reduce((a, f) => a + f.size, 0); if (tot > 18e6) { S.files.pop(); H.toast('Allegati troppo grandi (massimo 18 MB in tutto)', true); } B.querySelector('.pqf-l').innerHTML = fileChips(); refresh(); }
    async function scarica() {
      if (!S.ogg.trim() && !(await askOk('La mail non ha oggetto. Scaricarla lo stesso?'))) return;
      const gos = [...B.querySelectorAll('[data-go]')], label = t => gos.forEach(b => { const s = b.querySelector('.pqc-go-t'); if (s) s.textContent = t; });
      gos.forEach(b => { b.classList.remove('done'); b.classList.add('busy'); }); label('Preparo la mail…');
      let ok = false;
      try {
        const lg = S.stile === 'grafica' ? await K.logo() : null;
        const sig = c.firma ? (() => { const m = c.firma.match(/^data:(image\/[\w+]+);base64,(.+)$/); return m ? { m: m[1], b64: m[2], id: 'firma' } : null; })() : null;
        const att = await Promise.all(S.files.map(async f => ({ name: f.name, type: f.type || 'application/octet-stream', b64: K.toB64(new Uint8Array(await f.arrayBuffer())) })));
        const cc = ccList(), px = c.corpo && +c.corpo !== 20 ? `${+c.corpo}pt` : '16px';
        const make = (lista, name) => {
          const p1 = lista.length === 1 ? lista[0] : '';
          const to = []; const seen = new Set(); lista.forEach(p => addr(p).forEach(x => { if (!seen.has(x.e)) { seen.add(x.e); to.push(x); } }));
          const ogg = fillT(S.ogg, p1), body = html({ stile: S.stile, ogg, txt: fillT(S.txt, p1), px, hasSig: !!sig, hasLogo: !!lg, titolo: S.titolo && S.stile === 'grafica' ? ogg : '' });
          const hide = S.ccn && !S.separate;
          const text = K.eml({ to: hide ? [] : to, bcc: hide ? to : [], cc, subject: ogg, html: body, inline: [lg, sig].filter(Boolean), files: att });
          K.download(text, name);
        };
        const nome = s => String(s || 'mail').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, '_').slice(0, 70);
        if (S.separate && S.pz.size > 1) { const L = [...S.pz]; for (let i = 0; i < L.length; i++) { make([L[i]], `${nome(fillT(S.ogg, L[i]) || 'Mail')}_${nome(L[i])}.eml`); await new Promise(r => setTimeout(r, 450)); } H.toast(`${L.length} mail pronte: aprile con un doppio clic`); }
        else { make([...S.pz], `${nome(S.ogg || 'Mail ai piazzali')}.eml`); H.toast('Mail pronta: aprila con un doppio clic, si apre in Outlook come bozza'); }
        ok = true;
      } catch (e) { H.toast('Mail non preparata: ' + e.message, true); }
      gos.forEach(b => { b.classList.remove('busy'); if (ok) b.classList.add('done'); }); if (ok) { label('Mail pronta · è nei download'); g.querySelector('.pqc-ic').classList.add('fly'); }
      setTimeout(() => { gos.forEach(b => b.classList.remove('done')); g.querySelector('.pqc-ic').classList.remove('fly'); refresh(); }, ok ? 2600 : 0);
    }
    function askOk(msg, ok = 'Scarica') { return new Promise(res => { const d = document.createElement('div'); d.className = 'dlg'; d.style.zIndex = 1200; d.innerHTML = `<form><h3>${esc(msg)}</h3><div class="row"><button type="button" class="btn sm" data-n>Annulla</button><button class="btn primary">${esc(ok)}</button></div></form>`; document.body.appendChild(d); d.addEventListener('click', e => { if (e.target.closest('[data-n]') || e.target === d) { d.remove(); res(false); } }); d.querySelector('form').addEventListener('submit', e => { e.preventDefault(); d.remove(); res(true); }); }); }

    // ---- scheda «Rubrica e supervisori» ----
    function rubrica() {
      const sup = RUB.sup.map(s => ({ ...s, pz: [...(s.pz || [])] }));
      const supRow = (s, i) => `<div class="rb-s" data-i="${i}" style="--i:${i}">
        <div class="rb-s1"><label class="fld"><small>Nome</small><input type="text" data-k="n" value="${esc(s.n || '')}" placeholder="Nome e cognome"></label>
          <label class="fld"><small>E-mail</small><input type="email" data-k="e" value="${esc(s.e || '')}" placeholder="nome@esempio.it"></label>
          <label class="fld"><small>Ruolo</small><input type="text" data-k="r" value="${esc(s.r || '')}" placeholder="es. Area manager"></label>
          <button type="button" class="rb-del" data-del="${i}" aria-label="Elimina supervisore">✕</button></div>
        <div class="rb-pz"><small>In copia per</small><button type="button" class="pq-chip${!s.pz.length ? ' on' : ''}" data-sall="${i}">Tutti i piazzali</button>${pzAll.map(p => `<button type="button" class="pq-chip${s.pz.includes(p) ? ' on' : ''}" data-spz="${esc(p)}" data-si="${i}">${esc(p)}</button>`).join('')}</div></div>`;
      B.innerHTML = `<div class="rb">
        <section class="pqs" style="--i:0"><h4><span>★</span>Supervisori<em class="pqs-n" data-nrs>${plur(sup.length, 'persona', 'persone')}</em></h4>
          <p class="pqs-hint">Chi va messo in copia. Associa ogni supervisore ai suoi piazzali: quando scrivi a quei piazzali si mette in copia da solo.</p>
          <div class="rb-sl">${sup.map(supRow).join('')}</div><button type="button" class="btn sm" data-add>+ Aggiungi supervisore</button></section>
        <section class="pqs" style="--i:1"><h4><span>⌂</span>Piazzali, aziende e indirizzi</h4>
          <p class="pqs-hint">L'azienda serve per scegliere i piazzali «per azienda». Se la lasci vuota la deduco dal dominio delle mail. Indirizzi separati da punto e virgola o uno per riga.</p>
          <div class="rb-pl">${pzAll.map((p, i) => { const L = addr(p); return `<div class="rb-p" style="--i:${i}"><b>${esc(p)}</b>
            <label class="fld"><small>Azienda</small><input type="text" data-az="${esc(p)}" value="${esc(RUB.az[p] || '')}" placeholder="${esc(nomeDom(domOf(L)) || 'Azienda')}"></label>
            <label class="fld"><small>Indirizzi · ${plur(L.length, 'indirizzo', 'indirizzi')}</small><textarea data-pqmail="${esc(p)}" rows="${Math.min(5, Math.max(2, L.length))}">${esc(L.map(x => x.n ? `"${x.n}" <${x.e}>` : x.e).join('\n'))}</textarea></label></div>`; }).join('')}</div></section>
        <div class="rb-save"><button type="button" class="btn sm" data-tab="scrivi">Annulla</button><button type="button" class="btn primary" data-save>Salva rubrica</button></div></div>`;
      const rd = () => B.querySelectorAll('.rb-s').forEach((el, i) => { el.querySelectorAll('[data-k]').forEach(inp => { sup[i][inp.dataset.k] = inp.value.trim(); }); });
      const cnt = () => { const e = B.querySelector('[data-nrs]'); if (e) e.textContent = plur(sup.length, 'persona', 'persone'); };
      B.onclick = async e => {
        let x;
        if (e.target.closest('[data-add]')) { rd(); sup.push({ n: '', e: '', r: '', pz: [] }); B.querySelector('.rb-sl').insertAdjacentHTML('beforeend', supRow(sup[sup.length - 1], sup.length - 1)); B.querySelector('.rb-s:last-child input').focus(); cnt(); return; }
        if ((x = e.target.closest('[data-del]'))) { rd(); const i = +x.dataset.del; sup.splice(i, 1); B.querySelector('.rb-sl').innerHTML = sup.map(supRow).join(''); cnt(); return; }
        if ((x = e.target.closest('[data-sall]'))) { const s = sup[+x.dataset.sall]; s.pz = []; x.closest('.rb-pz').querySelectorAll('.pq-chip').forEach(b => b.classList.toggle('on', b === x)); return; }
        if ((x = e.target.closest('[data-spz]'))) { const s = sup[+x.dataset.si], p = x.dataset.spz; s.pz = s.pz.includes(p) ? s.pz.filter(y => y !== p) : [...s.pz, p]; x.classList.toggle('on', s.pz.includes(p)); x.closest('.rb-pz').querySelector('[data-sall]').classList.toggle('on', !s.pz.length); return; }
        if (e.target.closest('[data-save]')) {
          rd();
          const bad = sup.filter(s => s.e && !K.parseList(s.e).length);
          if (bad.length) return H.toast('Controlla l\'e-mail di: ' + bad.map(s => s.n || s.e).join(', '), true);
          const az = {}; B.querySelectorAll('[data-az]').forEach(i => { if (i.value.trim()) az[i.dataset.az] = i.value.trim(); });
          const piazzali = { ...(c.piazzali || {}) }; B.querySelectorAll('[data-pqmail]').forEach(t => { const L = K.parseList(t.value); if (L.length) piazzali[t.dataset.pqmail] = K.fmtList(L); else delete piazzali[t.dataset.pqmail]; });
          const nr = { ...RUB, az, sup: sup.filter(s => s.e).map(s => ({ n: s.n, e: K.parseList(s.e)[0].e, r: s.r, pz: s.pz })) };
          try {
            H.busy('Salvo la rubrica…');
            if (JSON.stringify(piazzali) !== JSON.stringify(c.piazzali || {})) { await K.save({ ...c, piazzali }); c = await K.load(); }
            await saveRub(nr); S.sup = new Set(); S.supTouched = false; H.toast('Rubrica salvata'); setTab('scrivi');
          } catch (er) { H.toast('Rubrica non salvata: ' + er.message, true); } finally { H.busy(); }
        }
      };
    }
    function setTab(t) {
      S.tab = t; B.onclick = null; g.querySelectorAll('.pqc-tabs [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === t)); moveTab();
      const nb = B.cloneNode(false); B.replaceWith(nb); B = nb; // via i vecchi ascoltatori
      nb.classList.add('sw');
      t === 'scrivi' ? scrivi() : rubrica();
    }
    g.addEventListener('click', e => {
      const t = e.target.closest('[data-tab]'); if (t) { e.preventDefault(); return setTab(t.dataset.tab); }
      if (e.target.closest('[data-x]') || e.target === g) close();
      e.stopPropagation(); // i clic qui dentro non arrivano al resto dell'app (che usa attributi con gli stessi nomi)
    });
    ['change', 'input', 'dragover', 'drop'].forEach(t => g.addEventListener(t, e => e.stopPropagation()));
    setTab('scrivi'); requestAnimationFrame(moveTab);
  }

  window.FPOSTA = { use: (h, k) => { H = h; K = k; }, open, _html: html };
})();
