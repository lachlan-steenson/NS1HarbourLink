/* Route map. MapLibre + OpenFreeMap streets; if either is unavailable, the same
   geometry is drawn as a plain SVG so every control still works. */
(() => {
  const D = window.NS1, $ = s => document.querySelector(s);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const COL = { out: '#b23a2a', in: '#1676bc' };
  const STYLE = 'https://tiles.openfreemap.org/styles/liberty';
  const status = $('#mapStatus'), box = $('#map');
  let dir = 'both', prog = { out: 1, in: 1 }, engine, raf, active = null;

  const metres = (a, b) => Math.hypot((a[0] - b[0]) * 92500, (a[1] - b[1]) * 111000);
  const measure = line => line.reduce((acc, p, i) => (acc.push(i ? acc[i - 1] + metres(line[i - 1], p) : 0), acc), []);
  const R = {};
  for (const k of ['out', 'in']) {
    const line = D[k].line, m = measure(line), total = m[m.length - 1];
    // fraction of route length at the vertex nearest each stop
    const at = D[k].stops.map((s, n) => {
      if (n === 0) return 0; if (n === D[k].stops.length - 1) return 1;
      let best = 0; line.forEach((p, i) => { if (metres(p, s.ll) < metres(line[best], s.ll)) best = i; });
      return m[best] / total;
    });
    R[k] = { line, m, total, at, stops: D[k].stops };
  }
  const slice = (k, t) => {
    const { line, m, total } = R[k], want = t * total, out = [line[0]];
    for (let i = 1; i < line.length; i++) {
      if (m[i] <= want) { out.push(line[i]); continue; }
      const f = (want - m[i - 1]) / (m[i] - m[i - 1] || 1);
      out.push([line[i - 1][0] + (line[i][0] - line[i - 1][0]) * f, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * f]);
      break;
    }
    return out.length > 1 ? out : [line[0], line[0]];
  };
  const markers = [];
  const addStops = place => {
    for (const k of ['out', 'in']) R[k].stops.forEach((s, n) => {
      if (k === 'in' && n === 0) return; // the wharf is shared
      const b = document.createElement('button');
      b.type = 'button';
      const both = s.short === 'North Sydney Wharf';
      b.className = `stop ${both ? 'both' : k}${s.timed ? '' : ' open'}`;
      b.title = s.name; b.setAttribute('aria-label', s.name);
      b.onclick = e => { e.stopPropagation(); select(s, b); };
      markers.push({ el: b, s, k: both ? 'both' : k });
      place(b, s.ll);
    });
  };
  function select(s, el) {
    markers.forEach(m => m.el.classList.toggle('on', m.el === el));
    $('#stopCard h4').textContent = s.name;
    $('#stopCard p').textContent = s.text + (s.timed ? '' : ' Not yet in the preliminary timetable.');
    $('#stopCard').hidden = false;
  }
  $('#stopCard button').onclick = () => { $('#stopCard').hidden = true; markers.forEach(m => m.el.classList.remove('on')); };

  /* ---------- SVG fallback ---------- */
  function svgEngine(reason) {
    box.innerHTML = '';
    const NS = 'http://www.w3.org/2000/svg';
    const all = [...R.out.line, ...R.in.line];
    const x0 = Math.min(...all.map(p => p[0])), y1 = Math.max(...all.map(p => p[1]));
    const P = p => [(p[0] - x0) * 92500, (y1 - p[1]) * 111000];
    const svg = document.createElementNS(NS, 'svg'); box.append(svg);
    const paths = {};
    for (const k of ['out', 'in']) {
      const p = document.createElementNS(NS, 'path');
      Object.entries({ fill: 'none', stroke: COL[k], 'stroke-width': k === 'out' ? 8 : 4, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'vector-effect': 'non-scaling-stroke' }).forEach(([a, v]) => p.setAttribute(a, v));
      svg.append(p); paths[k] = p;
    }
    const layer = document.createElement('div'); layer.style.cssText = 'position:absolute;inset:0;overflow:hidden'; box.append(layer);
    const pins = [];
    addStops((el, ll) => {
      const label = document.createElement('span');
      const s = markers[markers.length - 1].s;
      label.textContent = s.short;
      label.style.cssText = 'position:absolute;font-size:.75rem;font-weight:700;white-space:nowrap;pointer-events:none';
      el.style.position = 'absolute'; layer.append(el, label); pins.push({ el, label, ll, ret: markers[markers.length - 1].k === 'in' });
    });
    let view = null, anim;
    const apply = v => {
      view = v; svg.setAttribute('viewBox', v.join(' '));
      const W = box.clientWidth, H = box.clientHeight, s = Math.min(W / v[2], H / v[3]);
      const ox = (W - v[2] * s) / 2, oy = (H - v[3] * s) / 2;
      pins.forEach(p => {
        const [x, y] = P(p.ll), px = ox + (x - v[0]) * s, py = oy + (y - v[1]) * s;
        p.el.style.left = px - 11 + 'px'; p.el.style.top = py - 11 + 'px';
        p.label.style.left = Math.min(px + 14, W - 120) + 'px'; p.label.style.top = py + (p.ret ? -26 : 6) + 'px';
      });
    };
    const go = v => {
      cancelAnimationFrame(anim);
      if (reduce || !view) return apply(v);
      const from = view.slice(), t0 = performance.now();
      const tick = t => { const f = Math.min(1, (t - t0) / 1300), e = 1 - Math.pow(1 - f, 3); apply(from.map((a, i) => a + (v[i] - a) * e)); if (f < 1) anim = requestAnimationFrame(tick); };
      anim = requestAnimationFrame(tick);
    };
    const boxFor = (pts, min = 260) => {
      const q = pts.map(P), xs = q.map(p => p[0]), ys = q.map(p => p[1]);
      const w = Math.max(Math.max(...xs) - Math.min(...xs), min), h = Math.max(Math.max(...ys) - Math.min(...ys), min);
      const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
      return [cx - w * .65, cy - h * .65, w * 1.3, h * 1.3];
    };
    new ResizeObserver(() => view && apply(view)).observe(box);
    status.textContent = `Street map unavailable (${reason}). Showing the route geometry only.`;
    return {
      draw() { for (const k of ['out', 'in']) { paths[k].setAttribute('d', 'M' + slice(k, prog[k]).map(p => P(p).join(' ')).join('L')); paths[k].style.display = dir === 'both' || dir === k ? '' : 'none'; } markers.forEach((m, i) => { const v = dir === 'both' || m.k === 'both' || m.k === dir; pins[i].el.hidden = !v; pins[i].label.style.display = v ? '' : 'none'; }); },
      fit(pts) { go(boxFor(pts)); },
      focus(ll) { go(boxFor([ll], 380)); }
    };
  }

  /* ---------- MapLibre ---------- */
  function glEngine() {
    return new Promise((resolve, reject) => {
      if (!window.maplibregl) return reject('map library did not load');
      let map, done = false;
      const fail = why => { if (done) return; done = true; clearTimeout(timer); map && map.remove(); reject(why); };
      const timer = setTimeout(() => fail('the map provider did not respond'), 12000);
      try { map = new maplibregl.Map({ container: box, style: STYLE, center: [151.2127, -33.8415], zoom: 14.4, cooperativeGestures: true, attributionControl: { compact: false } }); }
      catch (e) { return fail('this browser cannot display it'); }
      map.on('error', () => { if (!done && !map.isStyleLoaded()) fail('it could not be reached'); });
      map.once('load', () => {
        done = true; clearTimeout(timer);
        const data = k => ({ type: 'Feature', geometry: { type: 'LineString', coordinates: slice(k, prog[k]) } });
        // offset keeps the two directions readable where they share a street
        for (const k of ['out', 'in']) {
          map.addSource(k, { type: 'geojson', data: data(k) });
          map.addLayer({ id: k + '-case', type: 'line', source: k, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fff', 'line-width': 8, 'line-offset': -3 } });
          map.addLayer({ id: k, type: 'line', source: k, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': COL[k], 'line-width': 5, 'line-offset': -3 } });
        }
        addStops((el, ll) => new maplibregl.Marker({ element: el }).setLngLat(ll).addTo(map));
        map.addControl(new maplibregl.NavigationControl(), 'top-right');
        status.textContent = '';
        const pad = () => Math.min(70, box.clientWidth / 8);
        resolve({
          draw() {
            for (const k of ['out', 'in']) {
              map.getSource(k).setData(data(k));
              for (const id of [k, k + '-case']) map.setLayoutProperty(id, 'visibility', dir === 'both' || dir === k ? 'visible' : 'none');
            }
            markers.forEach(m => m.el.style.display = dir === 'both' || m.k === 'both' || m.k === dir ? '' : 'none');
          },
          fit(pts) { const b = pts.reduce((b, p) => b.extend(p), new maplibregl.LngLatBounds(pts[0], pts[0])); map.fitBounds(b, { padding: pad(), duration: reduce ? 0 : 1600 }); },
          focus(ll) { map[reduce ? 'jumpTo' : 'easeTo']({ center: ll, zoom: 16.3, duration: 1600 }); }
        });
      });
    });
  }

  const pressed = () => document.querySelectorAll('[data-dir]').forEach(b => b.setAttribute('aria-pressed', b.dataset.dir === dir));
  const linesFor = d => d === 'both' ? [...R.out.line, ...R.in.line] : R[d].line;
  const show = d => { cancelAnimationFrame(raf); dir = d; prog = { out: 1, in: 1 }; pressed(); if (engine) { engine.draw(); engine.fit(linesFor(d)); } };
  function trace() {
    cancelAnimationFrame(raf); if (!engine) return;
    const seq = dir === 'both' ? ['out', 'in'] : [dir];
    engine.fit(linesFor(dir));
    if (reduce) { prog = { out: 1, in: 1 }; return engine.draw(); }
    seq.forEach(k => prog[k] = 0);
    let i = 0, t0;
    const tick = t => {
      t0 ??= t; prog[seq[i]] = Math.min(1, (t - t0) / 2600); engine.draw();
      if (prog[seq[i]] === 1) { i++; t0 = null; }
      if (i < seq.length) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }
  function step(k, n) {
    active = [k, n]; cancelAnimationFrame(raf);
    dir = k; pressed(); if (!engine) return;
    const from = prog[k], to = R[k].at[n], t0 = performance.now();
    engine.focus(R[k].stops[n].ll);
    const tick = t => { const f = reduce ? 1 : Math.max(0, Math.min(1, (t - t0) / 1400)); prog[k] = from + (to - from) * f; engine.draw(); if (f < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
  }

  document.querySelectorAll('[data-dir]').forEach(b => b.onclick = () => show(b.dataset.dir));
  $('#trace').onclick = trace;
  $('#overview').onclick = () => { $('#stopCard').hidden = true; markers.forEach(m => m.el.classList.remove('on')); show('both'); };

  window.NS1Map = { step, show, routes: R };
  const ready = e => { engine = e; engine.draw(); engine.fit(linesFor(dir)); if (active) step(...active); };
  glEngine().then(ready, why => ready(svgEngine(why)));
})();
