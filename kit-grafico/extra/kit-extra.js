/* KIT GRAFICO · funzioni per i componenti di extra.css (senza dipendenze, da caricare dopo kit.js).
   window.KITX = { smooth, spark, sparkDefs, tween, lightbox, dropzone, btnState, avatars, stepper, slider } */
(() => {
  'use strict';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // curva morbida monotona (Fritsch–Carlson): passa per i punti senza creare picchi finti
  function smooth(P) {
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
  }
  // gradienti condivisi dai mini-grafici: metterli UNA volta nella pagina (o nel riquadro che contiene i grafici)
  const sparkDefs = () => `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${[['up', '#e0483c'], ['dn', '#1f9d6b'], ['eq', '#5f7391']].map(([k, c]) => `<linearGradient id="lsg-${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}" stop-opacity=".26"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient>`).join('')}</defs></svg>`;
  // mini-grafico: scala minima ±4% (piccole variazioni restano piccole), colore per andamento (up = sale = rosso se è un costo)
  function spark(v, { w = 132, h = 34, fmt = x => x.toFixed(2), invert = false } = {}) {
    if (v.length < 2) return `<svg class="lsp one" viewBox="0 0 ${w} ${h}" aria-hidden="true"><line class="base" x1="6" x2="${w - 8}" y1="${h / 2}" y2="${h / 2}"/><circle class="halo" cx="${w - 8}" cy="${h / 2}" r="6"/><circle class="end" cx="${w - 8}" cy="${h / 2}" r="3.2"/><text x="6" y="${h / 2 - 6}">primo valore</text></svg>`;
    const mn = Math.min(...v), mx = Math.max(...v), avg = v.reduce((a, b) => a + b, 0) / v.length, rg = Math.max(mx - mn, Math.abs(avg) * .08 || 1), mid = (mx + mn) / 2;
    const top = 5, bot = h - 5, Y = y => bot - ((y - (mid - rg / 2)) / rg) * (bot - top);
    const P = v.map((y, i) => [6 + i / (v.length - 1) * (w - 14), Y(y)]), d = smooth(P), e = P[P.length - 1];
    let tr = (v[v.length - 1] - v[0]) / (Math.abs(v[0]) || 1) * 100; if (invert) tr = -tr;
    const cls = tr >= .5 ? 'up' : tr <= -.5 ? 'dn' : 'eq', tip = `${fmt(v[0])} → ${fmt(v[v.length - 1])} · min ${fmt(mn)} · max ${fmt(mx)}`;
    return `<svg class="lsp ${cls}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(tip)}"><title>${esc(tip)}</title>
      <line class="base" x1="6" x2="${w - 8}" y1="${P[0][1].toFixed(1)}" y2="${P[0][1].toFixed(1)}"/>
      <path class="ar" d="${d}L${e[0].toFixed(1)} ${h}L${P[0][0].toFixed(1)} ${h}Z" fill="url(#lsg-${cls})"/>
      <path class="ln" d="${d}" pathLength="1"/>
      <circle class="halo" cx="${e[0].toFixed(1)}" cy="${e[1].toFixed(1)}" r="6"/><circle class="end" cx="${e[0].toFixed(1)}" cy="${e[1].toFixed(1)}" r="3.2"/></svg>`;
  }
  // numero che scorre fino al nuovo valore + piccolo «salto»
  function tween(el, v, fmt = x => Math.round(x)) {
    if (!el) return; const from = +el.dataset.v || 0; el.dataset.v = v;
    if (from === v) { el.textContent = fmt(v); return; }
    const t0 = performance.now(), d = 420; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
    const st = t => { const k = Math.min(1, (t - t0) / d), e = 1 - Math.pow(1 - k, 3); el.textContent = fmt(from + (v - from) * e); if (k < 1) requestAnimationFrame(st); };
    requestAnimationFrame(st);
  }
  // foto a tutto schermo con ingrandimento al clic (classi .pfx)
  function lightbox(src, { title = '', cat = '', sub = '', link = '' } = {}) {
    const d = document.createElement('div'); d.className = 'pfx'; d.setAttribute('role', 'dialog');
    d.innerHTML = `<div class="pfx-bg"></div><figure class="pfx-card"><div class="pfx-stage"><img src="${esc(src)}" alt="${esc(title)}" draggable="false"></div>
      <figcaption><span><small>${esc(cat)}</small><b>${esc(title)}</b>${sub ? `<em>${esc(sub)}</em>` : ''}</span><span class="pfx-act">${link ? `<a class="btn sm" href="${esc(link)}" target="_blank" rel="noopener">Apri ↗</a>` : ''}<button type="button" class="btn sm" data-x aria-label="Chiudi">✕</button></span></figcaption>
      <p class="pfx-hint">${matchMedia('(hover:hover)').matches ? 'Clicca sulla foto per ingrandire · Esc per chiudere' : 'Tocca la foto per ingrandire'}</p></figure>`;
    document.body.appendChild(d); document.documentElement.classList.add('pfx-on');
    const st = d.querySelector('.pfx-stage'), im = st.querySelector('img'); im.onload = () => im.classList.add('ld'); if (im.complete) im.classList.add('ld');
    requestAnimationFrame(() => d.classList.add('in'));
    let z = false, down = null; const at = e => { const r = st.getBoundingClientRect(); im.style.transformOrigin = `${((e.clientX - r.left) / r.width * 100).toFixed(1)}% ${((e.clientY - r.top) / r.height * 100).toFixed(1)}%`; };
    st.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; });
    st.addEventListener('pointerup', e => { if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) { down = null; return; } down = null; z = !z; at(e); st.classList.toggle('zm', z); });
    st.addEventListener('pointermove', e => { if (z && (e.pointerType === 'mouse' || down)) at(e); });
    const close = () => { d.classList.add('out'); d.classList.remove('in'); document.documentElement.classList.remove('pfx-on'); document.removeEventListener('keydown', kd); setTimeout(() => d.remove(), 320); };
    const kd = e => { if (e.key === 'Escape') close(); }; document.addEventListener('keydown', kd);
    d.addEventListener('click', e => { if (e.target.closest('[data-x]') || e.target.classList.contains('pfx-bg') || e.target === d) close(); });
  }
  // zona «trascina o clicca» (classi .pqf-z): onFiles(File[])
  function dropzone(zone, onFiles) {
    const inp = zone.querySelector('input[type=file]');
    ['dragenter', 'dragover'].forEach(t => zone.addEventListener(t, e => { e.preventDefault(); zone.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(t => zone.addEventListener(t, e => { e.preventDefault(); if (t === 'dragleave' && zone.contains(e.relatedTarget)) return; zone.classList.remove('over'); }));
    zone.addEventListener('drop', e => onFiles([...(e.dataTransfer && e.dataTransfer.files || [])]));
    if (inp) inp.addEventListener('change', () => { onFiles([...inp.files]); inp.value = ''; });
  }
  // pulsante principale con stati (classe .pqc-go): '' | 'busy' | 'done'
  function btnState(btn, state, label) {
    btn.classList.toggle('busy', state === 'busy'); btn.classList.toggle('done', state === 'done');
    const t = btn.querySelector('.pqc-go-t'); if (t && label) t.textContent = label;
  }
  // cerchietti con le iniziali (classe .pqc-av): compaiono e scompaiono con animazione
  function avatars(box, names, max = 7) {
    const ini = p => p.replace(/[^A-Za-zÀ-ú ]/g, '').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
    const keep = new Set(names.slice(0, max));
    [...box.children].forEach(el => { if (el.dataset.p && !keep.has(el.dataset.p)) { el.classList.add('out'); setTimeout(() => el.remove(), 260); } else if (!el.dataset.p) el.remove(); });
    names.slice(0, max).forEach(p => { if (!box.querySelector(`[data-p="${CSS.escape(p)}"]`)) { const e = document.createElement('span'); e.dataset.p = p; e.title = p; e.textContent = ini(p); e.style.setProperty('--h', (p.length * 47) % 360); box.appendChild(e); } });
    if (names.length > max) { const e = document.createElement('span'); e.className = 'more'; e.textContent = '+' + (names.length - max); box.appendChild(e); }
    if (!names.length) { const e = document.createElement('em'); e.textContent = 'Nessuno'; box.appendChild(e); }
  }
  // passaggi (classe .pqr): evidenzia quello della sezione visibile e riempie la linea; root = contenitore che scorre
  function stepper(rail, sections, root = null) {
    const go = () => {
      const top = (root ? root.getBoundingClientRect().top : 0) + 90; let cur = 0;
      sections.forEach((s, i) => { if (s.getBoundingClientRect().top <= top) cur = i; });
      const sc = root || document.scrollingElement; if (sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 4) cur = sections.length - 1;
      rail.querySelectorAll('.pqr-i').forEach((r, j) => r.classList.toggle('on', j === cur));
      rail.style.setProperty('--p', cur / Math.max(1, sections.length - 1));
    };
    (root || window).addEventListener('scroll', go, { passive: true }); go();
    rail.querySelectorAll('.pqr-i').forEach((r, i) => r.addEventListener('click', () => sections[i] && sections[i].scrollIntoView({ behavior: 'smooth', block: 'start' })));
    return go;
  }
  // selettore a schede con bolla che scorre (come le schede «Scrivi / Rubrica» e computer/telefono)
  function slider(nav) {
    const i = nav.querySelector('i'), move = () => { const on = nav.querySelector('.on'); if (!on || !i) return; i.style.width = on.offsetWidth + 'px'; i.style.transform = `translateX(${on.offsetLeft}px)`; };
    nav.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; nav.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); move(); });
    requestAnimationFrame(move); return move;
  }
  window.KITX = { smooth, spark, sparkDefs, tween, lightbox, dropzone, btnState, avatars, stepper, slider };
})();
