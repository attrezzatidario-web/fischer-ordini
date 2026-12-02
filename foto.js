/* Foto dei prodotti dal catalogo ufficiale Fischer (media.fischer.group).
   foto.json (generato da strumenti/foto.py) collega il codice articolo alla foto, al nome e alla scheda su fischer.it.
   Le pagine mettono solo dei segnaposto (<span data-pf="codice">): questo file li riempie da solo
   quando compaiono, così le foto non rallentano il disegno della pagina.
   - data-pf   miniatura   · data-pfz  si apre in grande al clic
   - data-pfh  riquadro grande del prodotto (pagina del Listino) */
(() => {
  let DB = null, P = null;
  const seen = new Set();
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const key = c => String(c || '').replace(/\D/g, '').replace(/^0+/, '');
  function load() {
    if (!P) P = fetch('foto.json?v=1').then(r => r.ok ? r.json() : null).then(j => { DB = j; fill(); return j; }).catch(() => { P = null; return null; });
    return P;
  }
  function get(cod) {
    if (!DB) return null;
    const r = DB.c[key(cod)]; if (!r) return null;
    const path = DB.i[r[0]], f = DB.f[r[1]];
    const base = path[0] === '/' ? DB.img.replace(/Product%20Pictures\/$/, '') + path.slice(1) : DB.img + path;
    return { cod: key(cod), name: f[0], cat: f[1], sc: f[2], url: f[3] ? DB.web + f[3] : '', var: r[2] || '',
      src: px => `${base}?trim=5&func=fit&bg_colour=fff&org_if_sml=0&w=${px}&h=${px}` };
  }
  const img = (g, css, px, cls = '') => {
    const s1 = g.src(px), done = seen.has(s1);
    return `<img class="${cls}${done ? ' ld' : ''}" src="${s1}" srcset="${s1} 1x, ${g.src(Math.round(px * 1.6))} 2x" sizes="${css}px" alt="${esc(g.name + (g.var ? ' · ' + g.var : ''))}" decoding="async" ${done ? '' : 'loading="lazy"'} draggable="false">`;
  };
  const tag = (cod, zoom = true) => `<span class="pf${zoom ? ' z' : ''}" data-pf="${esc(cod)}"${zoom ? ' data-pfz' : ''} aria-hidden="true"></span>`;
  const hero = cod => `<div class="card pfh" data-pfh="${esc(cod)}"><div class="pfh-img"><span class="pfh-sk"></span></div><div class="pfh-tx"><span class="sk" style="width:40%"></span><span class="sk" style="width:70%"></span><span class="sk" style="width:55%"></span></div></div>`;
  const NONE = '<span class="pf-none" title="Foto non presente nel catalogo Fischer"><img src="logo-badge.png" alt=""></span>';

  function fill(root = document) {
    if (!DB) { load(); return; }
    root.querySelectorAll('[data-pf]:not(.on)').forEach(el => {
      el.classList.add('on'); const g = get(el.dataset.pf);
      if (!g) { el.classList.add('no'); el.removeAttribute('data-pfz'); el.innerHTML = NONE; return; }
      const sz = el.offsetWidth || 52;
      el.title = g.var || g.name; el.innerHTML = img(g, sz, Math.max(120, sz * 2));
    });
    root.querySelectorAll('[data-pfh]:not(.on)').forEach(el => {
      el.classList.add('on'); const g = get(el.dataset.pfh), cod = el.dataset.pfh;
      if (!g) { el.classList.add('no'); el.innerHTML = `<div class="pfh-img">${NONE}</div><div class="pfh-tx"><small class="eyebrow">Codice ${esc(cod)}</small><h2>Foto non disponibile</h2><p class="muted">Questo articolo non è nel catalogo pubblico di fischer.it.</p></div>`; return; }
      el.innerHTML = `<button type="button" class="pfh-img" data-pfz data-pf-cod="${esc(cod)}" aria-label="Ingrandisci la foto">${img(g, 340, 680)}<span class="pfh-zoom">⤢ Ingrandisci</span></button>
        <div class="pfh-tx"><small class="eyebrow">${esc(g.cat)}</small><h2>${esc(g.name)}</h2>${g.var ? `<p class="pfh-var">${esc(g.var)}</p>` : ''}${g.sc ? `<p class="muted">${esc(g.sc)}</p>` : ''}
        <div class="pfh-meta"><span class="chip">Codice ${esc(g.cod.padStart(8, '0'))}</span></div>
        ${g.url ? `<a class="btn" href="${esc(g.url)}" target="_blank" rel="noopener">Scheda su fischer.it <span aria-hidden="true">↗</span></a>` : ''}</div>`;
    });
  }
  // fine caricamento: dissolvenza morbida (una volta sola per foto)
  document.addEventListener('load', e => { const t = e.target; if (t.tagName === 'IMG' && (t.closest('.pf') || t.closest('.pfh-img') || t.closest('.pfx'))) { t.classList.add('ld'); seen.add(t.getAttribute('src')); } }, true);
  document.addEventListener('error', e => { const t = e.target; if (t.tagName === 'IMG' && t.closest('.pf')) { const s = t.closest('.pf'); s.classList.add('no'); s.innerHTML = NONE; } }, true);

  // ---------- foto a tutto schermo ----------
  function open(cod) {
    const g = get(cod); if (!g) return;
    const d = document.createElement('div'); d.className = 'pfx'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', g.name);
    const big = Math.min(2000, Math.round(Math.max(innerWidth, innerHeight) * Math.min(2, devicePixelRatio || 1)));
    d.innerHTML = `<div class="pfx-bg"></div><figure class="pfx-card"><div class="pfx-stage"><img src="${g.src(big)}" alt="${esc(g.name)}" draggable="false"></div>
      <figcaption><span><small>${esc(g.cat)}</small><b>${esc(g.name)}</b>${g.var ? `<em>${esc(g.var)}</em>` : ''}</span>
      <span class="pfx-act">${g.url ? `<a class="btn sm" href="${esc(g.url)}" target="_blank" rel="noopener">fischer.it ↗</a>` : ''}<button type="button" class="btn sm" data-x aria-label="Chiudi">✕</button></span></figcaption>
      <p class="pfx-hint">${matchMedia('(hover:hover)').matches ? 'Clicca sulla foto per ingrandire · Esc per chiudere' : 'Tocca la foto per ingrandire'}</p></figure>`;
    document.body.appendChild(d); document.documentElement.classList.add('pfx-on');
    const st = d.querySelector('.pfx-stage'), im = st.querySelector('img');
    if (im.complete) im.classList.add('ld');
    const from = document.activeElement; requestAnimationFrame(() => d.classList.add('in'));
    let zoomed = false, down = null;
    const at = e => { const r = st.getBoundingClientRect(); im.style.transformOrigin = `${((e.clientX - r.left) / r.width * 100).toFixed(1)}% ${((e.clientY - r.top) / r.height * 100).toFixed(1)}%`; };
    st.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; });
    st.addEventListener('pointerup', e => { if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) { down = null; return; } down = null; zoomed = !zoomed; at(e); st.classList.toggle('zm', zoomed); });
    st.addEventListener('pointermove', e => { if (zoomed && (e.pointerType === 'mouse' || down)) at(e); });
    const close = () => { if (d.classList.contains('out')) return; d.classList.add('out'); d.classList.remove('in'); document.removeEventListener('keydown', kd); document.documentElement.classList.remove('pfx-on'); setTimeout(() => d.remove(), 320); if (from && from.focus) from.focus({ preventScroll: true }); };
    const kd = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', kd);
    d.addEventListener('click', e => { if (e.target.closest('[data-x]') || e.target.classList.contains('pfx-bg') || e.target === d) close(); });
    d.querySelector('[data-x]').focus({ preventScroll: true });
  }
  document.addEventListener('click', e => {
    const z = e.target.closest('[data-pfz]'); if (!z) return;
    const cod = z.dataset.pf || z.dataset.pfCod; if (!get(cod)) return;
    e.preventDefault(); e.stopPropagation(); open(cod);
  }, true);

  // i segnaposto vengono riempiti appena la pagina li disegna
  const start = () => {
    const app = document.querySelector('#app'); if (!app) return;
    new MutationObserver(() => { if (app.querySelector('[data-pf]:not(.on),[data-pfh]:not(.on)')) fill(app); }).observe(app, { childList: true, subtree: true });
    fill(app);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  load();
  window.FFOTO = { load, get, tag, hero, open, fill };
})();
