/* 3D vehicle viewer (Three.js). Loads assets/models/minibus.glb when the site is
   served over http(s); otherwise builds an illustrative placeholder minibus. */
(async () => {
  const $ = s => document.querySelector(s);
  const host = $('#viewer'), status = $('#vehStatus'), spinBtn = $('#spin');
  const controlsButtons = ['#zoomIn', '#zoomOut', '#vehReset', '#spin'].map($);
  const fail = msg => { status.textContent = msg; controlsButtons.forEach(b => b.disabled = true); };
  controlsButtons.forEach(b => b.disabled = true);

  let THREE, GLTFLoader, renderer;
  try {
    [THREE, { GLTFLoader }] = await Promise.all([import('three'), import('three/addons/loaders/GLTFLoader.js')]);
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch (e) {
    return fail('The 3D viewer could not start. It needs a connection to load and a browser with WebGL. The vehicle considerations are described alongside.');
  }
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  host.prepend(renderer.domElement);

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, .1, 100);
  scene.add(new THREE.HemisphereLight(0xfff6e8, 0x3a2c28, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 2.4);
  key.position.set(5, 8, 4); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7 });
  const rim = new THREE.DirectionalLight(0xffd99a, 1.2); rim.position.set(-6, 3, -5);
  scene.add(key, rim);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(9, 64), new THREE.ShadowMaterial({ opacity: .35 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

  // Livery painted by height in the shader, so any body geometry is preserved.
  function livery(mat, minY, height) {
    mat.map = null; mat.color.set(0xffffff);
    mat.onBeforeCompile = sh => {
      sh.uniforms.uMin = { value: minY }; sh.uniforms.uH = { value: height };
      sh.vertexShader = 'varying float vY;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvY = (modelMatrix * vec4(position,1.0)).y;');
      const c = h => { const k = new THREE.Color(h); return `vec3(${k.r.toFixed(4)},${k.g.toFixed(4)},${k.b.toFixed(4)})`; };
      sh.fragmentShader = 'varying float vY;\nuniform float uMin;\nuniform float uH;\n' + sh.fragmentShader.replace('#include <color_fragment>',
        `#include <color_fragment>\nfloat t=(vY-uMin)/uH;\ndiffuseColor.rgb *= t<0.33 ? ${c('#87271b')} : t<0.39 ? ${c('#dca127')} : t>0.95 ? ${c('#211b19')} : ${c('#f2eee5')};`);
    };
    mat.customProgramCacheKey = () => 'ns1' + minY + height;
    mat.needsUpdate = true;
  }

  function placeholder() {
    const g = new THREE.Group(), shell = [];
    const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .45, metalness: .15, ...o });
    const paint = M(0xffffff), dark = M(0x211b19), glass = M(0x2d4650, { transparent: true, opacity: .42, roughness: .08, metalness: .5 });
    const add = (geo, mat, x, y, z, opt = {}) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = !mat.transparent; m.receiveShadow = true; if (opt.rz) m.rotation.z = opt.rz; if (opt.rx) m.rotation.x = opt.rx; g.add(m); if (opt.shell) shell.push(m); return m; };
    const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    // Metres. x = length (front is +x), y = up. Right-hand drive: +z is the
    // vehicle's right (driver), -z is its left (kerb side, passenger door).
    add(B(6.5, .14, 2.2), dark, 0, .62, 0);
    const panel = (x0, x1, z) => add(B(x1 - x0, .7, .08), paint, (x0 + x1) / 2, 1.0, z);
    const pane = (x0, x1, z) => add(B(x1 - x0, 1.1, .02), glass, (x0 + x1) / 2, 1.9, z, { shell: true });
    panel(-3.25, 3.25, 1.1); pane(-3.17, 3.17, 1.11);
    panel(-3.25, .45, -1.1); panel(1.55, 3.25, -1.1); pane(-3.17, .45, -1.11); pane(1.55, 3.17, -1.11);
    for (const x of [-3.21, -1.9, -.6, .7, 2.0, 3.21]) add(B(.09, 1.14, .08), paint, x, 1.91, 1.1, { shell: true });
    for (const x of [-3.21, -1.9, -.6, .45, 1.55, 3.21]) add(B(.09, 1.14, .08), paint, x, 1.91, -1.1, { shell: true });
    for (const x of [-3.28, 3.28]) { add(B(.1, .8, 2.28), paint, x, 1.05, 0); add(B(.02, 1.1, 2.1), glass, x, 1.9, 0, { shell: true }); }
    add(B(6.66, .2, 2.28), paint, 0, 2.58, 0, { shell: true });
    add(B(5.4, .14, 1.8), dark, -.3, 2.73, 0, { shell: true });
    // left-hand sliding door, two leaves
    for (const x of [.73, 1.27]) { add(B(.52, 1.9, .03), glass, x, 1.62, -1.14); for (const dx of [-.27, .27]) add(B(.03, 1.94, .05), dark, x + dx, 1.62, -1.15); }
    for (const x of [-2.15, 2.15]) for (const z of [-1.07, 1.07]) {
      add(new THREE.CylinderGeometry(.43, .43, .28, 40), M(0x141110, { roughness: .9 }), x, .43, z, { rx: Math.PI / 2 });
      add(new THREE.CylinderGeometry(.23, .23, .3, 24), M(0xbdb8ae, { metalness: .8, roughness: .3 }), x, .43, z, { rx: Math.PI / 2 });
    }
    // 15 passenger seats: rear bench of five, two rows of four, one row of two
    const seat = M(0x1676bc, { roughness: .8 });
    const chair = (x, z, mat = seat) => { add(B(.42, .12, .38), mat, x, 1.06, z); add(B(.11, .66, .38), mat, x - .21, 1.42, z); add(B(.09, .34, .09), dark, x, .84, z); };
    for (const z of [-.84, -.42, 0, .42, .84]) chair(-2.8, z);
    for (const x of [-1.85, -.95]) for (const z of [-.82, -.4, .4, .82]) chair(x, z);
    for (const z of [.4, .82]) chair(-.05, z);
    // driver on the right
    chair(2.25, .6, dark);
    add(new THREE.TorusGeometry(.2, .03, 12, 32), dark, 2.72, 1.42, .6).rotation.y = Math.PI / 2;
    add(B(.3, .32, 2.0), dark, 3.02, 1.2, 0);
    for (const z of [-.8, .8]) { add(B(.04, .15, .34), M(0xfff3cf, { emissive: 0xffe9a8 }), 3.34, 1.0, z); add(B(.04, .24, .2), M(0x9c1c12, { emissive: 0x5a0e08 }), -3.34, 1.1, z); }
    for (const z of [-1.3, 1.3]) add(B(.1, .34, .15), dark, 3.0, 1.85, z);
    add(B(.04, .2, 1.3), M(0x111111, { emissive: 0xdca127, emissiveIntensity: .5 }), 3.34, 2.36, 0, { shell: true });
    livery(paint, .55, 2.15);
    return { g, shell, spots: [
      ['Passenger door', 'Left-hand (kerb side) door. Door type and step height on a real vehicle need assessment.', [1.0, 1.8, -1.3]],
      ['Driver area', 'Right-hand drive position at the front.', [2.3, 2.0, .6]],
      ['Passenger seating', 'The concept shows 15 seats. Real capacity depends on the vehicle and needs assessment.', [-1.85, 1.9, -.6]]
    ] };
  }

  function dress(model) {
    const box = new THREE.Box3().setFromObject(model), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    const scale = 6.5 / Math.max(size.x, size.z);
    const g = new THREE.Group(); g.add(model);
    model.position.sub(new THREE.Vector3(c.x, box.min.y, c.z)); g.scale.setScalar(scale);
    if (size.z > size.x) g.rotation.y = Math.PI / 2;
    const meshes = []; model.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; meshes.push(o); } });
    const mats = [...new Set(meshes.flatMap(m => [].concat(m.material)))].filter(m => m.color && !m.transparent);
    let body = mats.filter(m => /body|paint|shell|exterior/i.test(m.name) && !/glass|window|wheel|tyre|tire|light/i.test(m.name));
    if (!body.length) { // largest opaque material by triangle count
      const n = m => meshes.filter(o => o.material === m).reduce((a, o) => a + (o.geometry.index?.count ?? o.geometry.attributes.position.count), 0);
      body = mats.sort((a, b) => n(b) - n(a)).slice(0, 1);
    }
    body.forEach(m => livery(m, 0, size.y * scale));
    return { g, shell: [], spots: [] }; // features of an unknown model are not labelled
  }

  const home = { az: 2.35, el: .2, dist: 14.5 };
  const views = { front: home, side: { az: Math.PI, el: .08, dist: 14 }, rear: { az: -2.3, el: .2, dist: 14 }, inside: { az: 2.8, el: .75, dist: 11.5 } };
  const want = { ...home }, now = { ...home, az: home.az + .6 };
  let model, idleAt = 0, spinning = !reduce, visible = true, inside = false, spots = [];

  function use(m, note) {
    if (model) scene.remove(model.g);
    model = m; scene.add(m.g);
    const layer = $('#hotspots'); layer.innerHTML = '';
    spots = m.spots.map(([name, text, p], i) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'hot'; b.textContent = i + 1;
      b.setAttribute('aria-label', name); b.setAttribute('aria-expanded', 'false');
      const s = document.createElement('span'); s.innerHTML = `<strong>${name}</strong><br>${text}`; b.append(s);
      b.onclick = () => { const o = b.getAttribute('aria-expanded') === 'true'; layer.querySelectorAll('button').forEach(x => x.setAttribute('aria-expanded', 'false')); b.setAttribute('aria-expanded', !o); idleAt = performance.now(); };
      layer.append(b); return { el: b, p: new THREE.Vector3(...p) };
    });
    if (note) $('#modelNote').textContent = note;
    status.textContent = '';
    cutaway(inside);
  }
  function cutaway(on) {
    inside = on;
    model?.shell.forEach(m => m.visible = !on);
  }

  const loader = new GLTFLoader();
  const supplied = 'Supplied 3D model with an NSTA-inspired livery. Illustrative only: not a selected vehicle, and its dimensions are not operational requirements.';
  use(placeholder());
  if (location.protocol.startsWith('http')) {
    status.textContent = 'Checking for the vehicle model…';
    loader.load('assets/models/minibus.glb', g => use(dress(g.scene), supplied), undefined, () => status.textContent = '');
  }
  if (location.protocol === 'file:' || ['localhost', '127.0.0.1'].includes(location.hostname)) $('.file').hidden = false;
  $('#glb').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    status.textContent = 'Loading model…';
    try { const g = await loader.parseAsync(await f.arrayBuffer(), ''); use(dress(g.scene), supplied); }
    catch { status.textContent = 'That file could not be read as a self-contained .glb model.'; }
  };

  const touch = () => idleAt = performance.now();
  const zoom = f => { want.dist = Math.max(8, Math.min(26, want.dist * f)); touch(); };
  controlsButtons.forEach(b => b.disabled = false);
  $('#zoomIn').onclick = () => zoom(.85);
  $('#zoomOut').onclick = () => zoom(1.18);
  $('#vehReset').onclick = () => { Object.assign(want, home); now.az = Math.atan2(Math.sin(now.az), Math.cos(now.az)); cutaway(false); touch(); };
  spinBtn.setAttribute('aria-pressed', spinning);
  spinBtn.onclick = () => { spinning = !spinning; spinBtn.setAttribute('aria-pressed', spinning); idleAt = 0; };

  // drag to rotate, pinch or ctrl+wheel to zoom; vertical swipes still scroll the page
  const pts = new Map(); let pinch = 0;
  host.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; pts.set(e.pointerId, e); host.setPointerCapture(e.pointerId); touch(); });
  host.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId); if (!p) return; pts.set(e.pointerId, e); touch();
    if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (pinch) zoom(pinch / d); pinch = d; return; }
    want.az -= (e.clientX - p.clientX) * .01;
    want.el = Math.max(.02, Math.min(1.25, want.el + (e.clientY - p.clientY) * .006));
  });
  const up = e => { pts.delete(e.pointerId); pinch = 0; };
  host.addEventListener('pointerup', up); host.addEventListener('pointercancel', up);
  host.addEventListener('wheel', e => { if (!e.ctrlKey) return; e.preventDefault(); zoom(e.deltaY > 0 ? 1.08 : .92); }, { passive: false });
  host.addEventListener('keydown', e => {
    const k = { ArrowLeft: () => want.az += .2, ArrowRight: () => want.az -= .2, ArrowUp: () => want.el = Math.min(1.25, want.el + .1), ArrowDown: () => want.el = Math.max(.02, want.el - .1), '+': () => zoom(.88), '=': () => zoom(.88), '-': () => zoom(1.14) }[e.key];
    if (k) { e.preventDefault(); k(); touch(); }
  });
  addEventListener('ns1view', e => {
    const v = views[e.detail]; if (!v) return;
    const turns = Math.round((now.az - v.az) / (Math.PI * 2));
    Object.assign(want, v, { az: v.az + turns * Math.PI * 2 });
    cutaway(e.detail === 'inside'); idleAt = performance.now();
  });

  const resize = () => { const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); };
  new ResizeObserver(resize).observe(host); resize();
  new IntersectionObserver(es => visible = es[0].isIntersecting).observe(host);

  const v = new THREE.Vector3(); let last = performance.now();
  renderer.setAnimationLoop(t => {
    const dt = Math.min(.05, (t - last) / 1000); last = t;
    if (!visible) return;
    if (spinning && !pts.size && t - idleAt > 4000) want.az += dt * .16;
    const k = reduce ? 1 : 1 - Math.pow(.004, dt);
    for (const p of ['az', 'el', 'dist']) now[p] += (want[p] - now[p]) * k;
    const d = now.dist * Math.max(1, 1.25 / camera.aspect); // keep the whole vehicle in frame on phones
    camera.position.set(Math.sin(now.az) * Math.cos(now.el) * d, 1.5 + Math.sin(now.el) * d, Math.cos(now.az) * Math.cos(now.el) * d);
    camera.lookAt(0, 1.5, 0);
    renderer.render(scene, camera);
    const toCam = camera.position.clone().normalize();
    spots.forEach(s => {
      v.copy(s.p).project(camera);
      s.el.style.left = (v.x + 1) / 2 * host.clientWidth + 'px';
      s.el.style.top = (1 - v.y) / 2 * host.clientHeight + 'px';
      s.el.hidden = !inside && s.p.clone().setY(0).normalize().dot(toCam) < -.1;
    });
  });
})();
