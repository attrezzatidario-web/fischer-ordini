/* Mappa reale (strade e città) per la Panoramica.
   MapLibre GL + mappe OpenFreeMap (gratuite, senza chiave, uso commerciale consentito, dati © OpenStreetMap).
   Se la libreria o le mappe non si caricano resta la mappa disegnata (riserva). */
(() => {
  'use strict';
  const ML_V = '4.7.1';
  const ML_JS = `https://cdn.jsdelivr.net/npm/maplibre-gl@${ML_V}/dist/maplibre-gl.js`;
  const ML_CSS = `https://cdn.jsdelivr.net/npm/maplibre-gl@${ML_V}/dist/maplibre-gl.css`;
  const STYLE = 'https://tiles.openfreemap.org/styles/liberty';
  const PHASE = ['Caricato in Fischer', "All'hub del corriere", 'Partito verso il piazzale', 'In consegna', 'Consegnato'];
  const FRAC = [.12, .34, .56, .8, 1];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let mlP = null, live = null;

  const loadML = () => mlP || (mlP = new Promise((res, rej) => {
    if (window.maplibregl) return res(window.maplibregl);
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = ML_CSS; document.head.append(l);
    const s = document.createElement('script'); s.src = ML_JS; s.async = true;
    s.onload = () => window.maplibregl ? res(window.maplibregl) : rej(new Error('maplibre'));
    s.onerror = () => { mlP = null; rej(new Error('maplibre')); };
    document.head.append(s);
  }));
  const webgl = () => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } };

  // arco leggermente curvo fra due punti (come una rotta), in coordinate geografiche
  const arc = (a, b, n = 48) => {
    const [x1, y1] = a, [x2, y2] = b, dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, bend = Math.min(.9, L * .16);
    const nx = -dy / L, ny = dx / L, sg = dx >= 0 ? 1 : -1, out = [];
    for (let i = 0; i <= n; i++) { const t = i / n, k = Math.sin(Math.PI * t) * bend * sg; out.push([x1 + dx * t + nx * k, y1 + dy * t + ny * k]); }
    return out;
  };
  const along = (line, f) => { const i = Math.min(line.length - 2, Math.floor(f * (line.length - 1))), t = f * (line.length - 1) - i; return [line[i][0] + (line[i + 1][0] - line[i][0]) * t, line[i][1] + (line[i + 1][1] - line[i][1]) * t]; };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TRUCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6.5h10.5v9H3zM13.5 9.5h4l3 3.2v2.8h-7z" fill="currentColor"/><circle cx="7" cy="16.8" r="1.9" fill="#fff" stroke="currentColor" stroke-width="1.6"/><circle cx="17" cy="16.8" r="1.9" fill="#fff" stroke="currentColor" stroke-width="1.6"/></svg>';

  function mount(el, G, intro) {
    if (!el || !G || !webgl()) return;
    const scene = el.closest('.m3'), box = el.closest('.mapbox');
    if (live) { try { live.remove(); } catch { } live = null; }
    loadML().then(ml => {
      if (!document.contains(el)) return;
      const small = () => el.clientWidth < 560;
      const pad = () => small() ? { top: 64, bottom: 40, left: 26, right: 26 } : { top: 76, bottom: 74, left: 60, right: 60 };
      const all = [G.o, ...G.pins.filter(p => p.st !== 'idle').map(p => p.ll)];
      const B = all.reduce((b, x) => b.extend(x), new ml.LngLatBounds(all[0], all[0]));
      const map = new ml.Map({
        container: el, style: STYLE, center: [12.4, 43.4], zoom: small() ? 4.3 : 4.9, pitch: 0, bearing: 0,
        attributionControl: { compact: true }, cooperativeGestures: true, maxPitch: 65, fadeDuration: 150, dragRotate: true,
        locale: {
          'CooperativeGesturesHandler.WindowsHelpText': 'Tieni premuto Ctrl e usa la rotella per ingrandire',
          'CooperativeGesturesHandler.MacHelpText': 'Tieni premuto ⌘ e usa la rotella per ingrandire',
          'CooperativeGesturesHandler.MobileHelpText': 'Usa due dita per muovere la mappa',
          'NavigationControl.ZoomIn': 'Ingrandisci', 'NavigationControl.ZoomOut': 'Riduci', 'NavigationControl.ResetBearing': 'Riporta a nord',
        },
      });
      live = map;
      if ('ResizeObserver' in window) new ResizeObserver(() => { try { map.resize(); } catch { } }).observe(el);
      map.addControl(new ml.NavigationControl({ visualizePitch: true }), 'top-right');
      const target = () => { const c = map.cameraForBounds(B, { padding: pad(), bearing: -12 }); return c ? { center: c.center, zoom: Math.min(9, c.zoom - .35), bearing: -12, pitch: 48 } : null; };
      let failed = false; const giveUp = () => { if (failed || el.classList.contains('on')) return; failed = true; try { map.remove(); } catch { } if (live === map) live = null; };
      const tmo = setTimeout(giveUp, 12000);
      map.on('error', e => { if (!map.loaded() && /style|Failed to fetch|NetworkError/i.test(String(e && e.error && e.error.message))) giveUp(); });

      map.on('load', () => {
        clearTimeout(tmo); if (failed) return;
        // mappa pulita: niente punti d'interesse, nomi in italiano
        map.getStyle().layers.forEach(l => {
          if (/^poi/.test(l.id)) map.setLayoutProperty(l.id, 'visibility', 'none');
          else if (l.type === 'symbol' && l.layout && /name/.test(JSON.stringify(l.layout['text-field'] || ''))) map.setLayoutProperty(l.id, 'text-field', ['coalesce', ['get', 'name:it'], ['get', 'name:latin'], ['get', 'name']]);
        });
        // rotte delle spedizioni in viaggio
        const routes = G.pins.filter(p => p.v).map(p => ({ p, line: arc(G.o, p.ll) }));
        map.addSource('rotte', { type: 'geojson', lineMetrics: true, data: { type: 'FeatureCollection', features: routes.map(r => ({ type: 'Feature', properties: { bad: r.p.lt ? 1 : 0 }, geometry: { type: 'LineString', coordinates: r.line } })) } });
        const col = ['case', ['==', ['get', 'bad'], 1], '#e0483c', '#14917f'];
        map.addLayer({ id: 'rotte-alone', type: 'line', source: 'rotte', paint: { 'line-color': col, 'line-width': 12, 'line-opacity': .14, 'line-blur': 6 }, layout: { 'line-cap': 'round' } });
        map.addLayer({ id: 'rotte-bordo', type: 'line', source: 'rotte', paint: { 'line-color': '#fff', 'line-width': 6.5, 'line-opacity': .95 }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
        map.addLayer({ id: 'rotte', type: 'line', source: 'rotte', paint: { 'line-color': col, 'line-width': 3.2, 'line-opacity': .9 }, layout: { 'line-cap': 'round', 'line-join': 'round' } });

        // segnaposti
        const mk = (html, cls, ll, name) => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; if (name) d.dataset.mpz = name; return new ml.Marker({ element: d, anchor: 'center' }).setLngLat(ll).addTo(map); };
        mk('<i class="gm-ring"></i><i class="gm-ring r2"></i><i class="gm-hq-d"></i><span class="gm-lbl"><i></i>Fischer Padova</span>', 'gm-pin hq', G.o);
        G.pins.forEach((p, k) => {
          const m = mk(`${p.v || p.lt ? '<i class="gm-ring"></i>' : ''}<i class="gm-dot"></i><span class="gm-lbl"><i></i>${esc(p.n)}${p.a ? `<b>${p.a}</b>` : ''}</span>`, `gm-pin ${p.st}`, p.ll, p.n);
          m.getElement().style.setProperty('--k', k);
        });
        // camion: dove si trova ogni spedizione lungo la sua rotta (in base all'ultima fase del tracciamento)
        const trucks = (G.tr || []).map(t => { const r = routes.find(x => x.p.n === t.n); if (!r) return null; const f = FRAC[Math.max(0, Math.min(3, t.i))]; const m = mk(`<span class="gm-tk">${TRUCK}</span><span class="gm-tag"><b>${esc(t.t)}</b>${esc(PHASE[t.i] || '')}${t.eta ? ` · arrivo ${esc(t.eta)}` : ''}</span>`, `gm-truck${r.p.lt ? ' bad' : ''}`, along(r.line, f)); return { m, line: r.line, f }; }).filter(Boolean);
        // luce che scorre lungo le rotte
        const flows = routes.map((r, i) => ({ m: mk('<i></i>', `gm-flow${r.p.lt ? ' bad' : ''}`, r.line[0]), line: r.line, t0: i * 900 }));

        // etichette che si toccano: resta la più importante (riappaiono ingrandendo)
        const rank = e => e.classList.contains('hq') ? 0 : e.classList.contains('bad') ? 1 : e.classList.contains('go') ? 2 : e.classList.contains('open') ? 3 : e.classList.contains('ok') ? 4 : 5;
        let fx = 0; const fix = () => { fx = 0; const L = [...el.querySelectorAll('.gm-pin')].sort((a, b) => rank(a) - rank(b)), kept = [];
          el.querySelectorAll('.gm-truck').forEach(t => kept.push(t.querySelector('.gm-tk').getBoundingClientRect()));
          L.forEach(p => { const l = p.querySelector('.gm-lbl'); l.classList.remove('cut'); const r = l.getBoundingClientRect(); if (kept.some(k => r.left < k.right + 3 && r.right > k.left - 3 && r.top < k.bottom + 2 && r.bottom > k.top - 2)) l.classList.add('cut'); else kept.push(r); }); };
        map.on('move', () => { if (!fx) fx = requestAnimationFrame(fix); });

        // animazione delle luci: solo quando la mappa si vede
        let vis = true, raf = 0; const T0 = performance.now();
        const tick = now => { raf = 0; if (!vis || document.hidden || !document.contains(el)) return; flows.forEach(f => { const ph = ((now - T0 - f.t0) / 3200) % 1; if (ph < 0) return; const e = ph < .5 ? 2 * ph * ph : 1 - Math.pow(-2 * ph + 2, 2) / 2; f.m.setLngLat(along(f.line, e)); f.m.getElement().style.opacity = Math.sin(Math.PI * ph).toFixed(2); }); raf = requestAnimationFrame(tick); };
        const run = () => { if (!raf && flows.length && !reduce) raf = requestAnimationFrame(tick); };
        if ('IntersectionObserver' in window) new IntersectionObserver(es => { vis = es[es.length - 1].isIntersecting; if (vis) run(); }).observe(el);
        document.addEventListener('visibilitychange', () => { if (!document.hidden) run(); });

        // comparsa: dissolvenza sulla mappa disegnata, poi volo verso i piazzali
        el.classList.add('on'); scene && scene.classList.add('live'); box && box.classList.add('live');
        const cam = target();
        map.once('moveend', () => { fix(); el.classList.add('ready'); run(); });
        if (!cam) el.classList.add('ready');
        const fly = () => { if (!cam) return; if (intro && !reduce) map.flyTo({ ...cam, duration: 2800, curve: 1.3, essential: true }); else map.jumpTo(cam); };
        if (intro && 'IntersectionObserver' in window) { const io = new IntersectionObserver(es => { if (es.some(x => x.isIntersecting)) { io.disconnect(); setTimeout(fly, 250); } }, { threshold: .35 }); io.observe(el); } else fly();
        fix(); run(); void trucks;
        // bottone «inquadra tutto»
        const fit = box && box.querySelector('.gm-fit'); if (fit) fit.onclick = () => { const c = target(); if (c) map.flyTo({ ...c, duration: 1400, essential: true }); };
      });
    }).catch(() => { });
  }
  window.FGMAP = { mount };
})();
