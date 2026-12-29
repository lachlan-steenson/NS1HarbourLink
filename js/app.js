(() => {
  const D = window.NS1, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.documentElement.classList.add('js');

  // photos: keep a clean colour field if a remote image cannot load
  $$('.photo img').forEach(i => { const miss = () => i.closest('.photo').classList.add('missing'); i.complete && !i.naturalWidth ? miss() : i.addEventListener('error', miss); });

  // menu
  const menu = $('.menu'), links = $('#links');
  const setMenu = o => { links.classList.toggle('open', o); menu.setAttribute('aria-expanded', o); };
  menu.onclick = () => setMenu(!links.classList.contains('open'));
  links.onclick = e => e.target.closest('a') && setMenu(false);
  addEventListener('keydown', e => e.key === 'Escape' && setMenu(false));

  // hero: the real route geometry, drawn
  const hero = $('#heroRoute'), all = [...D.out.line, ...D.in.line];
  const x0 = Math.min(...all.map(p => p[0])), y1 = Math.max(...all.map(p => p[1]));
  const P = p => [(p[0] - x0) * 92500, (y1 - p[1]) * 111000];
  const W = Math.max(...all.map(p => P(p)[0])), H = Math.max(...all.map(p => P(p)[1]));
  hero.setAttribute('viewBox', `-60 -80 ${W + 140} ${H + 170}`);
  const d = l => 'M' + l.map(p => P(p).map(v => v.toFixed(1)).join(' ')).join('L');
  const [ax, ay] = P(D.out.line[0]), [bx, by] = P(D.out.stops[3].ll);
  hero.innerHTML = `<path class="o" pathLength="1" d="${d(D.out.line)}"/><path class="i" pathLength="1" d="${d(D.in.line)}"/><circle cx="${ax}" cy="${ay}" r="14"/><circle cx="${bx}" cy="${by}" r="14"/><text style="font-size:40px" x="${ax + 30}" y="${ay}">Victoria Cross</text><text style="font-size:40px" text-anchor="end" x="${bx + 20}" y="${by + 70}">North Sydney Wharf</text>`;

  // route narrative
  const steps = $('#steps');
  for (const k of ['out', 'in']) D[k].stops.forEach((s, n) => {
    const el = document.createElement('article');
    el.className = `step ${k}`; el.dataset.k = k; el.dataset.n = n;
    el.innerHTML = `<small>${k === 'out' ? 'Outbound' : 'Return'}, stop ${n + 1} of 4</small><h3></h3><p></p><button type="button">Show on map</button>`;
    el.querySelector('h3').textContent = s.name;
    el.querySelector('p').textContent = s.text + (s.timed ? '' : ' Not yet in the preliminary timetable.');
    el.querySelector('button').onclick = () => { activate(el, true); };
    steps.append(el);
  });
  let cur;
  function activate(el, force) {
    if (el === cur && !force) return; cur = el;
    $$('.step').forEach(s => s.classList.toggle('on', s === el));
    window.NS1Map.step(el.dataset.k, +el.dataset.n);
  }

  // reveal + counters
  const count = el => {
    const to = +el.dataset.to, t0 = performance.now();
    if (reduce) return;
    const tick = t => { const f = Math.max(0, Math.min(1, (t - t0) / 1300)); el.textContent = Math.round(to * (1 - Math.pow(1 - f, 3))).toLocaleString('en-AU'); if (f < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  };
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    e.target.classList.add('in'); e.target.querySelectorAll('.count').forEach(count); io.unobserve(e.target);
  }), { threshold: .2 });
  $$('.reveal').forEach(el => io.observe(el));

  // scroll: progress, parallax, active route step and vehicle view
  let view, queued = false;
  function onScroll() {
    queued = false;
    const max = document.documentElement.scrollHeight - innerHeight;
    $('#progress').style.transform = `scaleX(${max ? scrollY / max : 0})`;
    if (!reduce && scrollY < innerHeight) $('.hero-photo').style.setProperty('--par', scrollY * .12 + 'px');
    const narrow = innerWidth <= 980, mark = innerHeight * (narrow ? .82 : .55);
    const hit = list => list.find(el => { const r = el.getBoundingClientRect(); return r.top <= mark && r.bottom > mark; });
    const s = hit($$('.step')); if (s) activate(s);
    const v = hit($$('.veh-steps article'));
    if (v && v !== view) { view = v; dispatchEvent(new CustomEvent('ns1view', { detail: v.dataset.view })); }
  }
  addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();

  // network schematic: simplified 45-degree lines, stops in their true directions (north is up)
  const line = (cls, on, d) => `<g class="e ${cls}" data-on="${on}"><path d="${d}"/></g>`;
  const node = (x, y, label, dx, dy, anchor = 'start', big = false) => `<g class="n${big ? ' key' : ''}"><circle cx="${x}" cy="${y}" r="${big ? 17 : 9}"/><text x="${x + dx}" y="${y + dy}" text-anchor="${anchor}">${label}</text></g>`;
  const text = (cls, x, y, label, anchor = 'start') => `<text class="${cls}" x="${x}" y="${y}" text-anchor="${anchor}">${label}</text>`;
  $('.net').innerHTML =
    line('metro', 'metro ferry', 'M180 70L300 190') +
    line('metro', 'metro ferry', 'M300 570V190') +
    line('bus', 'bus', 'M60 80L170 190H300') +
    line('bus', 'bus', 'M390 40L300 130V190') +
    line('f5', 'ferry walk', 'M500 560V540L590 450H720') +
    line('f5', 'ferry walk', 'M720 450L620 350') +
    line('f5', 'metro bus', 'M620 350V270L660 230') +
    line('f5', 'metro bus', 'M660 230H750L790 270') +
    line('f5', 'metro bus', 'M790 270V380L720 450') +
    line('f5', 'metro bus', 'M720 450V480L640 560H500') +
    line('ns1', 'metro bus ferry walk', 'M300 190H400L560 350H620') +
    node(180, 70, 'Crows Nest', 18, -8) +
    node(300, 190, 'Victoria Cross', 26, -14, 'start', true) + text('sub', 280, 230, 'North Sydney CBD', 'end') +
    node(620, 350, 'North Sydney Wharf', -28, 30, 'end', true) +
    node(660, 230, 'Neutral Bay', -4, -20, 'middle') +
    node(790, 270, 'Kurraba Point', 18, 0) +
    node(720, 450, 'Kirribilli', 20, 8) +
    node(500, 560, 'Circular Quay', -20, 7, 'end') +
    text('line-name', 14, 60, 'Pacific Hwy buses') +
    text('line-name', 404, 52, 'Miller St buses') +
    text('line-name m', 284, 420, 'M1 Metro', 'end') +
    text('line-name n', 476, 248, 'NS1 (proposed)') +
    text('line-name f', 808, 345, 'F5');

  const J = {
    metro: 'Step off the Metro at Victoria Cross, take NS1 to the wharf, then board the F5 towards Neutral Bay, Kurraba Point, Kirribilli and Circular Quay.',
    bus: 'Arrive on a Pacific Highway or Miller Street bus, change to NS1 at Victoria Cross, and continue to the wharf for the F5.',
    ferry: 'Arrive on the F5 from Circular Quay or Kirribilli, ride NS1 up to Victoria Cross and change to the Metro.',
    walk: 'Arrive by ferry and ride NS1 up from the waterfront to Victoria Cross, in the heart of the North Sydney CBD, so there is little left to walk.'
  };
  const journey = k => {
    $$('[data-j]').forEach(b => b.setAttribute('aria-pressed', b.dataset.j === k));
    $$('.net .e').forEach(e => {
      e.classList.toggle('on', e.dataset.on.split(' ').includes(k));
      e.classList.toggle('rev', (k === 'ferry' || k === 'walk') && (e.classList.contains('ns1') || e.classList.contains('metro')));
    });
    $('#journeyText').textContent = J[k];
  };
  $$('[data-j]').forEach(b => b.onclick = () => journey(b.dataset.j)); journey('metro');

  // timetable
  const mins = t => +t.slice(0, 2) * 60 + +t.slice(3);
  const day = $('#day');
  D.timetable.out.forEach(t => { const i = document.createElement('i'); i.style.left = (mins(t.VC_STAND_E) - 300) / 1200 * 100 + '%'; i.title = t.VC_STAND_E; day.append(i); });
  [6, 9, 12, 15, 18, 21, 24].forEach(h => { const s = document.createElement('span'); s.style.left = (h * 60 - 300) / 1200 * 100 + '%'; s.textContent = h === 24 ? '12am' : h === 12 ? '12pm' : h > 12 ? h - 12 + 'pm' : h + 'am'; day.append(s); });
  const table = k => {
    const cols = D[k].stops.filter(s => s.timed);
    $('#timetable').innerHTML = `<thead><tr>${cols.map(c => `<th scope="col">${c.short}</th>`).join('')}</tr></thead><tbody>${D.timetable[k].map(t => `<tr>${cols.map(c => `<td>${t[c.id]}</td>`).join('')}</tr>`).join('')}</tbody>`;
    $$('[data-tt]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tt === k));
  };
  $$('[data-tt]').forEach(b => b.onclick = () => table(b.dataset.tt)); table('out');

  // journey planner evidence
  const shots = [
    ['otp-ns1-ferry', 'Metro, NS1 (08:25 to 08:30), then the F5: depart 08:08, arrive 08:38. This was the second result. It shows NS1 connecting with both services, not that it is the fastest way to make this trip.'],
    ['otp-two-buses', 'The first result for the same search used routes 144 and 225: depart 08:05, arrive 08:31, seven minutes earlier than the NS1 option arrived.'],
    ['otp-263', 'The third result used route 263 with walking at both ends: depart 08:21, arrive 08:51.']
  ];
  const shot = n => {
    $$('[data-shot]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.shot === n));
    $('#shot').src = `assets/img/${shots[n][0]}.jpg`;
    $('#shot').alt = 'OpenTripPlanner screenshot. ' + shots[n][1];
    $('#shotText').textContent = shots[n][1] + ' Map © OpenStreetMap contributors.';
  };
  $$('[data-shot]').forEach(b => b.onclick = () => shot(+b.dataset.shot)); shot(0);
  const lb = $('#lightbox');
  $('#enlarge').onclick = () => { lb.querySelector('img').src = $('#shot').src; lb.showModal(); };
  lb.querySelector('button').onclick = () => lb.close();
})();
