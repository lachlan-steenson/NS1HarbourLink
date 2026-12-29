/* Scroll-driven scenes: the whole ferry network zooming into F5, then page motion. */
(() => {
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = v => Math.max(0, Math.min(1, v));
  const seg = (p, a, b) => clamp((p - a) / (b - a));
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const fmt = n => Math.round(n).toLocaleString('en-AU');

  /* ---------- ferry network ---------- */
  const F5 = new Set(['Circular Quay', 'Kirribilli', 'North Sydney', 'Neutral Bay', 'Kurraba Point']);
  const WIDE = { 'Circular Quay': [0, 1, 'middle'], Manly: [-1, 0, 'end'], 'North Sydney': [-1, -.6, 'end'] };
  const NEAR = { Kirribilli: [1, .3, 'start'], 'North Sydney': [-1, 0, 'end'], 'Neutral Bay': [-.6, -1, 'end'], 'Kurraba Point': [1, -.3, 'start'] };
  const NS = 'http://www.w3.org/2000/svg';
  const make = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent && parent.append(e); return e; };
  const scene = $('#problem'), stage = $('.fstage'), svg = $('#fmap'), C = window.NS1Coast;
  const nodes = window.NS1Ferry.map(([name, taps, lon, lat]) => ({ name, taps, lon, lat }));
  const by = Object.fromEntries(nodes.map(n => [n.name, n]));
  const tip = document.createElement('div'); tip.className = 'ftip'; tip.hidden = true; stage.append(tip);
  let W, H, overview, near, project;

  const hide = () => { tip.hidden = true; };
  function show(n) {
    if (+svg.style.opacity < .5 && svg.style.opacity !== '') return;
    tip.textContent = ''; const b = document.createElement('b'); b.textContent = `${n.name} Wharf`;
    tip.append(b, `${fmt(n.taps)} taps, Jan–Nov 2026`); tip.hidden = false;
    const c = n.c.getBoundingClientRect(), s = stage.getBoundingClientRect(), half = tip.offsetWidth / 2;
    tip.style.left = Math.max(half + 4, Math.min(s.width - half - 4, c.left + c.width / 2 - s.left)) + 'px';
    const above = c.top - s.top - tip.offsetHeight - 8;
    tip.style.top = (above > 0 ? above : c.bottom - s.top + 8) + 'px';
  }
  document.addEventListener('pointerdown', e => e.target.closest && !e.target.closest('.fn') && hide());

  function layout() {
    W = svg.clientWidth || 1000; H = svg.clientHeight || 560;
    const narrow = W < 620;
    // the long, sparse Parramatta River is squeezed east-west; this never moves a line across the shore
    project = (lon, lat) => [(lon < 151.17 ? (lon - 151.17) * .5 : lon - 151.17) * 92500, -lat * 111000 * (narrow ? 1.7 : 1.15)];
    nodes.forEach(n => [n.x, n.y] = project(n.lon, n.lat));
    const frame = (list, pad) => {
      const xs = list.map(n => n.x), ys = list.map(n => n.y);
      const ax = Math.min(...xs), bx = Math.max(...xs), ay = Math.min(...ys), bY = Math.max(...ys);
      return { cx: (ax + bx) / 2, cy: (ay + bY) / 2, w: Math.max((bx - ax) * pad, (bY - ay) * pad * W / H) };
    };
    overview = frame(nodes, narrow ? 1.12 : 1.1);
    near = frame(['Kirribilli', 'North Sydney', 'Neutral Bay', 'Kurraba Point'].map(n => by[n]), narrow ? 2.5 : 2.4);
    draw();
  }

  function draw() {
    svg.textContent = ''; hide();
    const path = (list, close) => 'M' + list.map(p => project(p[0], -p[1]).map(v => v.toFixed(0)).join(' ')).join('L') + (close ? 'Z' : '');
    // round off the hand-drawn corners (two passes of corner cutting)
    const soften = ring => ring.flatMap((p, i) => { const q = ring[(i + 1) % ring.length]; return [.2, .8].map(t => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); });
    make('path', { d: path(soften(soften(C.water)), true), class: 'sea', 'vector-effect': 'non-scaling-stroke' }, svg);
    C.islands.forEach(i => make('path', { d: path(soften(soften(i)), true), class: 'isle', 'vector-effect': 'non-scaling-stroke' }, svg));
    const at = k => { const n = by[k.replace(/_/g, ' ')]; return n ? [n.lon, -n.lat] : C.via[k]; };
    const hops = (route, seen) => {
      const k = route.split(' '); let d = '';
      for (let i = 1; i < k.length; i++) {
        const id = [k[i - 1], k[i]].sort().join();
        if (seen.has(id)) continue; seen.add(id); d += path([at(k[i - 1]), at(k[i])]);
      }
      return d;
    };
    const used = new Set(), five = hops(C.f5, used);
    make('path', { d: C.routes.map(r => hops(r, used)).join(''), class: 'fl', 'vector-effect': 'non-scaling-stroke' }, svg);
    make('path', { d: five, class: 'fl f5l', 'vector-effect': 'non-scaling-stroke' }, svg);
    const dots = make('g', {}, svg);
    [...nodes].sort((a, b) => b.taps - a.taps).forEach(n => {
      n.g = make('g', { class: `fn${F5.has(n.name) ? ' on5' : ''}${n.name === 'North Sydney' ? ' ns' : ''}`, tabindex: 0, role: 'img', 'aria-label': `${n.name} Wharf: ${fmt(n.taps)} taps` }, dots);
      if (n.name === 'North Sydney') n.halo = make('circle', { class: 'halo', 'vector-effect': 'non-scaling-stroke' }, n.g);
      n.c = make('circle', { cx: n.x, cy: n.y, class: 'dot', 'vector-effect': 'non-scaling-stroke' }, n.g);
      n.hit = make('circle', { cx: n.x, cy: n.y, class: 'hit' }, n.g);
      for (const ev of ['pointerenter', 'focus', 'click']) n.g.addEventListener(ev, () => show(n));
      for (const ev of ['pointerleave', 'blur']) n.g.addEventListener(ev, e => e.pointerType !== 'touch' && hide());
    });
    const labels = make('g', {}, svg);
    nodes.forEach(n => {
      n.t = null;
      if (!WIDE[n.name] && !NEAR[n.name]) return;
      n.t = make('text', {}, labels);
      n.l1 = make('tspan', {}, n.t); n.l1.textContent = n.name;
      n.l2 = make('tspan', { class: 'v' }, n.t); n.l2.textContent = `${fmt(n.taps)} taps`;
    });
  }

  const chart = $('.fbars'), bars = $$('.fbars .bar'), nums = $$('.fbars [data-n]'), cap = $('#fcap');
  const CAPS = [
    `Every circle is a Sydney Ferries stop, sized by its taps. Hover or tap one for the number.`,
    `North Sydney Wharf, ringed in red, is one of the smallest on the network.`,
    `Now closer: the F5, which calls at North Sydney, Neutral Bay, Kurraba Point and Kirribilli.`,
    `Beside its F5 neighbours, the gap is clear.`
  ];
  let lastCap = -1;
  function paint(p, intro) {
    const z = ease(seg(p, .34, .6)), w = overview.w * Math.pow(near.w / overview.w, z);
    const mix = overview.w === near.w ? z : (overview.w - w) / (overview.w - near.w);
    const cx = overview.cx + (near.cx - overview.cx) * mix, cy = overview.cy + (near.cy - overview.cy) * mix;
    svg.setAttribute('viewBox', `${cx - w / 2} ${cy - w * H / W / 2} ${w} ${w * H / W}`);
    const zoom = overview.w / w, unit = w / W, grow = clamp(intro * .75 + seg(p, 0, .16) * .5);
    const hub = by['Circular Quay'], rmax = W < 620 ? 24 : 32;
    nodes.forEach(n => {
      const d = Math.min(1, Math.hypot(n.x - hub.x, n.y - hub.y) / 12000);
      const k = ease(clamp(grow * 1.7 - d * .7)), px = Math.max(2.5, rmax * Math.sqrt(n.taps / hub.taps)) * Math.sqrt(zoom) * k, r = px * unit;
      n.c.setAttribute('r', r); n.hit.setAttribute('r', Math.max(px, 9) * unit);
      if (n.halo) { n.halo.setAttribute('cx', n.x); n.halo.setAttribute('cy', n.y); n.halo.setAttribute('r', r + 8 * unit * k); }
      n.g.style.opacity = F5.has(n.name) ? 1 : 1 - z * .6;
      if (!n.t) return;
      const pos = (z > .5 ? NEAR : WIDE)[n.name];
      n.t.style.opacity = pos ? (z > .5 ? seg(z, .65, .95) : (1 - seg(z, .05, .35)) * seg(grow, .7, 1)) : 0;
      if (!pos) return;
      const size = (W < 620 ? 12 : 15) * unit, m = Math.hypot(pos[0], pos[1]), gap = r + 9 * unit;
      const tx = n.x + pos[0] / m * gap;
      const ty = n.y + pos[1] / m * gap + (pos[1] > .9 ? size : pos[1] < -.9 ? -size * 1.2 : 0);
      n.t.style.fontSize = size + 'px'; n.t.setAttribute('text-anchor', pos[2]);
      for (const [el, dy] of [[n.l1, 0], [n.l2, size * 1.15]]) { el.setAttribute('x', tx); el.setAttribute('y', ty + dy); }
    });
    svg.querySelectorAll('.fl').forEach(l => l.style.opacity = (l.classList.contains('f5l') ? .75 + z * .25 : .65 - z * .4) * grow);
    svg.classList.toggle('near', z > .5);
    const c = seg(p, .66, .76), g = ease(seg(p, .7, .88));
    svg.style.opacity = 1 - c; svg.style.transform = `scale(${1 + c * .03})`;
    chart.style.opacity = c; chart.style.visibility = c ? 'visible' : 'hidden'; chart.style.transform = `translateY(${(1 - c) * 14}px)`;
    bars.forEach(b => b.style.setProperty('--g', g));
    nums.forEach(n => n.textContent = fmt(n.dataset.n * g));
    const ci = p < .2 ? 0 : p < .36 ? 1 : p < .66 ? 2 : 3;
    if (ci !== lastCap) { lastCap = ci; cap.textContent = CAPS[ci]; cap.classList.remove('swap'); void cap.offsetWidth; cap.classList.add('swap'); }
  }

  if (!reduce) scene.classList.add('pin');

  /* ---------- page motion ---------- */
  // headings arrive word by word
  $$('h2').forEach(h => {
    if (reduce) return;
    let i = 0;
    [...h.childNodes].forEach(node => {
      if (node.nodeType !== 3) return;
      const f = document.createDocumentFragment();
      node.textContent.split(/(\s+)/).forEach(word => {
        if (!word.trim()) { f.append(word); return; }
        const o = document.createElement('span'), s = document.createElement('span');
        o.className = 'w'; s.textContent = word; s.style.setProperty('--i', i++); o.append(s); f.append(o);
      });
      node.replaceWith(f);
    });
    h.classList.add('words');
  });
  const stagger = sel => $$(sel).forEach((el, i) => { el.classList.add('pop'); el.style.setProperty('--i', [...el.parentNode.children].indexOf(el)); });
  if (!reduce) { stagger('.stats > div'); stagger('.scope li'); stagger('.next li'); stagger('.net .n'); $$('.day i').forEach((el, i) => el.style.setProperty('--i', i)); }
  const seen = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    e.target.classList.add('seen'); seen.unobserve(e.target);
    e.target.querySelectorAll('.stats b').forEach(b => {
      const m = b.textContent.match(/^(\d+)(.*)$/); if (!m || reduce) return;
      const t0 = performance.now(), tick = t => { const f = clamp((t - t0) / 1400); b.textContent = Math.round(m[1] * (1 - Math.pow(1 - f, 3))) + m[2]; f < 1 && requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    });
  }), { threshold: .15 });
  $$('.words, .stats, .scope, .next, .net, .day').forEach(el => seen.observe(el));

  const hill = $('#hill'), bus = $('#hillBus'), trail = $('#hillTrail'), len = hill.getTotalLength();
  trail.style.strokeDasharray = len;
  const scrubs = $$('.climb, .pair figure, .qs details, .shot, .foot-photo, .huge, .marquee');
  const hero = $('.hero');
  // banners: size each line so all of it fits, leaving just enough room to drift; wrap on small screens
  const fitBanners = () => $$('.marquee').forEach(m => {
    const lines = [...m.querySelectorAll('p')], room = m.clientWidth * .9;
    m.classList.remove('wrapped'); lines.forEach(p => p.style.fontSize = '100px');
    const size = Math.min(72, ...lines.map(p => 100 * room / p.firstElementChild.offsetWidth));
    m.classList.toggle('wrapped', size < 26); lines.forEach(p => p.style.fontSize = size + 'px');
  });
  fitBanners(); addEventListener('resize', fitBanners); document.fonts.ready.then(fitBanners);
  let queued = false;
  function frame() {
    queued = false;
    const vh = innerHeight, r = scene.getBoundingClientRect();
    if (!reduce) {
      if (r.bottom > 0 && r.top < vh) paint(clamp(-r.top / Math.max(1, r.height - vh)), clamp((vh - r.top) / vh));
      const hp = clamp(scrollY / hero.offsetHeight); hero.style.setProperty('--p', hp);
    }
    scrubs.forEach(el => {
      const b = el.getBoundingClientRect(); if (b.bottom < -200 || b.top > vh + 200) return;
      // 0 as it enters, 1 once it is comfortably on screen
      const p = reduce ? .5 : el.classList.contains('marquee') ? clamp((vh - b.top) / (vh + b.height)) : clamp((vh - b.top) / (vh * .65));
      el.style.setProperty('--p', p.toFixed(4));
      if (el.classList.contains('climb')) {
        const q = reduce ? 1 : clamp((vh * .85 - b.top) / (vh * .6)), pt = hill.getPointAtLength(q * len);
        bus.setAttribute('transform', `translate(${pt.x} ${pt.y})`); trail.style.strokeDashoffset = len * (1 - q);
      }
    });
  }
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(frame); } };
  const still = () => { paint(.2, 1); chart.removeAttribute('style'); bars.forEach(b => b.style.removeProperty('--g')); nums.forEach(n => n.textContent = fmt(n.dataset.n)); svg.style.transform = ''; };
  const relayout = () => { layout(); lastCap = -1; reduce ? still() : (paint(0, 0), frame()); };
  addEventListener('scroll', () => { hide(); queue(); }, { passive: true });
  let size = '';
  new ResizeObserver(() => { const s = `${svg.clientWidth}x${svg.clientHeight}`; if (s !== size) { size = s; relayout(); } }).observe(svg);
  relayout();
})();
