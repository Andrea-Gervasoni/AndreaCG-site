/* ------------------------------------------------------------------
   Maske Racing.
   - una monoposto low-poly nella livrea della squadra (bianco, carbonio,
     un solo blu): entra in scena e gira su se stessa seguendo lo
     scroll, le ruote girano con la velocità dello scroll. Tutto è
     costruito a mano con poche centinaia di triangoli: nessun modello
     da scaricare.
   - il foglio Finance: quattordici linguette che si sfogliano da sole
     (o al tocco) e raccontano a cosa serve ogni pagina.
   ------------------------------------------------------------------ */
import * as THREE from '../vendor/three.module.min.js';
import { viewH } from './viewport.js';

const BLUE = 0x0d48ff, WHITE = 0xf3f3f1, CARBON = 0x141416;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const easeOut = (t) => 1 - Math.pow(1 - clamp01(t), 3);
const lerp = (a, b, t) => a + (b - a) * t;

/* Scocca per sezioni: ogni sezione è un esagono (fondo piatto, spalle, tetto più stretto).
   Tra una sezione e la successiva si tirano le facce: è così che il muso si assottiglia. */
function loft(sections) {
  const ring = ({ x, w, y0, y1, t = 0.55, sh = 0.62, zc = 0 }) => {
    const ys = y0 + (y1 - y0) * sh;
    return [[x, y0, zc - w], [x, y0, zc + w], [x, ys, zc + w], [x, y1, zc + w * t], [x, y1, zc - w * t], [x, ys, zc - w]];
  };
  const rings = sections.map(ring), pos = [];
  const tri = (a, b, c) => pos.push(...a, ...b, ...c);
  for (let i = 0; i < rings.length - 1; i++) {
    const A = rings[i], B = rings[i + 1];
    for (let k = 0; k < 6; k++) { const n = (k + 1) % 6; tri(A[k], A[n], B[n]); tri(A[k], B[n], B[k]); }
  }
  for (const R of [rings[0], rings[rings.length - 1]]) for (let k = 1; k < 5; k++) tri(R[0], R[k], R[k + 1]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

function buildCar(logoTexture) {
  const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.62, metalness: 0.08, flatShading: true, side: THREE.DoubleSide, ...o });
  const white = mat(WHITE), carbon = mat(CARBON, { roughness: 0.45, metalness: 0.35 }), blue = mat(BLUE, { roughness: 0.5 });
  const tyre = mat(0x0c0c0d, { roughness: 0.95, metalness: 0 }), rim = mat(0x2c2c30, { roughness: 0.4, metalness: 0.6 });
  const car = new THREE.Group();
  const add = (geo, m, x = 0, y = 0, z = 0, rz = 0) => { const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z); mesh.rotation.z = rz; car.add(mesh); return mesh; };
  const box = (sx, sy, sz) => new THREE.BoxGeometry(sx, sy, sz);
  const rod = (a, b, r = 0.022, m = carbon) => {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), len = va.distanceTo(vb);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 5), m);
    mesh.position.copy(va).lerp(vb, 0.5); mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.sub(va).normalize());
    car.add(mesh); return mesh;
  };

  /* punta del muso blu, poi scocca bianca fino al retrotreno */
  add(loft([{ x: 2.86, w: 0.05, y0: 0.2, y1: 0.26 }, { x: 2.42, w: 0.105, y0: 0.19, y1: 0.335 }]), blue);
  add(loft([
    { x: 2.42, w: 0.105, y0: 0.19, y1: 0.335 }, { x: 1.6, w: 0.23, y0: 0.16, y1: 0.5 }, { x: 0.9, w: 0.34, y0: 0.13, y1: 0.6 },
    { x: 0.1, w: 0.4, y0: 0.12, y1: 0.64 }, { x: -0.28, w: 0.3, y0: 0.12, y1: 1.0, t: 0.42 }, { x: -1.2, w: 0.26, y0: 0.12, y1: 0.8, t: 0.34 },
    { x: -2.1, w: 0.16, y0: 0.14, y1: 0.52, t: 0.4 }, { x: -2.62, w: 0.1, y0: 0.2, y1: 0.4 }
  ]), white);
  /* abitacolo, casco, specchietti, presa d'aria */
  add(box(0.74, 0.1, 0.46), carbon, 0.42, 0.63, 0);
  add(new THREE.IcosahedronGeometry(0.15, 1), blue, 0.28, 0.72, 0);
  add(box(0.1, 0.05, 0.31), mat(0x111114, { roughness: 0.2, metalness: 0.5 }), 0.4, 0.73, 0);
  for (const s of [-1, 1]) { add(box(0.05, 0.07, 0.14), carbon, 0.72, 0.66, s * 0.5); rod([0.72, 0.62, s * 0.34], [0.72, 0.66, s * 0.46], 0.012); }
  add(box(0.06, 0.2, 0.3), carbon, -0.1, 0.86, 0);
  add(box(0.22, 0.05, 0.07), blue, -0.3, 1.03, 0);
  /* halo */
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.032, 6, 14, Math.PI), carbon);
  halo.rotation.set(Math.PI / 2, 0, -Math.PI / 2); halo.position.set(0.3, 0.8, 0); car.add(halo);
  rod([0.6, 0.8, 0], [0.84, 0.6, 0], 0.03);
  /* pance e fondo */
  for (const s of [-1, 1]) {
    add(loft([{ x: 0.78, w: 0.2, y0: 0.14, y1: 0.52, zc: s * 0.62 }, { x: 0.2, w: 0.26, y0: 0.12, y1: 0.56, zc: s * 0.64 }, { x: -0.8, w: 0.22, y0: 0.12, y1: 0.46, zc: s * 0.56 }, { x: -1.72, w: 0.1, y0: 0.12, y1: 0.3, zc: s * 0.34 }]), carbon);
    add(box(0.04, 0.3, 0.36), blue, 0.8, 0.33, s * 0.62);
  }
  add(box(3.7, 0.05, 1.5), carbon, -0.4, 0.09, 0);
  add(box(0.5, 0.05, 1.1), carbon, -2.42, 0.16, 0, -0.3);
  /* ala anteriore */
  add(box(0.46, 0.035, 1.86), carbon, 2.6, 0.12, 0);
  add(box(0.26, 0.03, 1.84), white, 2.44, 0.19, 0, 0.22);
  add(box(0.2, 0.03, 1.84), white, 2.3, 0.265, 0, 0.42);
  for (const s of [-1, 1]) { add(box(0.56, 0.25, 0.035), blue, 2.5, 0.215, s * 0.935); add(box(0.24, 0.1, 0.03), carbon, 2.5, 0.2, s * 0.09); }
  /* ala posteriore: paratie bianche con il logo */
  add(box(0.44, 0.04, 1.1), carbon, -2.52, 0.99, 0, -0.14);
  add(box(0.26, 0.035, 1.1), blue, -2.7, 1.1, 0, -0.38);
  add(box(0.3, 0.03, 0.9), carbon, -2.5, 0.5, 0, -0.1);
  add(box(0.3, 0.56, 0.05), carbon, -2.36, 0.72, 0);
  for (const s of [-1, 1]) {
    add(box(0.66, 0.6, 0.035), white, -2.56, 0.87, s * 0.565);
    if (logoTexture) {
      const logo = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.56 * 1010 / 2401), new THREE.MeshBasicMaterial({ map: logoTexture, transparent: true, toneMapped: false }));
      logo.position.set(-2.56, 0.89, s * 0.585); if (s < 0) logo.rotation.y = Math.PI; car.add(logo);
    }
  }
  /* ruote e sospensioni */
  const wheels = [];
  const wheel = (x, z, r, w) => {
    const g = new THREE.Group(), side = Math.sign(z);
    const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 18), tyre); t.rotation.x = Math.PI / 2; g.add(t);
    const rm = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.6, r * 0.6, w + 0.02, 10), rim); rm.rotation.x = Math.PI / 2; g.add(rm);
    const band = new THREE.Mesh(new THREE.TorusGeometry(r * 0.82, 0.014, 5, 22), blue); band.position.z = side * (w / 2 + 0.002); g.add(band);
    const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 6), blue); nut.rotation.x = Math.PI / 2; nut.position.z = side * (w / 2 + 0.02); g.add(nut);
    for (let k = 0; k < 5; k++) { const sp = new THREE.Mesh(box(r * 0.56, 0.035, 0.02), white); sp.rotation.z = (k / 5) * Math.PI * 2; sp.position.set(Math.cos(sp.rotation.z) * r * 0.3, Math.sin(sp.rotation.z) * r * 0.3, side * (w / 2 + 0.012)); g.add(sp); }
    g.position.set(x, r, z); car.add(g); wheels.push(g);
    const inner = z - side * (w / 2);
    rod([x + 0.3, 0.3, side * 0.24], [x, r - 0.08, inner]); rod([x - 0.3, 0.3, side * 0.24], [x, r - 0.08, inner]);
    rod([x + 0.24, 0.46, side * 0.2], [x, r + 0.1, inner]); rod([x - 0.24, 0.46, side * 0.2], [x, r + 0.1, inner]);
  };
  wheel(1.66, 0.82, 0.36, 0.34); wheel(1.66, -0.82, 0.36, 0.34); wheel(-1.86, 0.8, 0.38, 0.44); wheel(-1.86, -0.8, 0.38, 0.44);
  return { car, wheels };
}

function glowTexture(inner, outer) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const ctx = c.getContext('2d'), g = ctx.createRadialGradient(128, 64, 4, 128, 64, 128);
  g.addColorStop(0, inner); g.addColorStop(1, outer);
  ctx.setTransform(1, 0, 0, 0.5, 0, 32); ctx.fillStyle = g; ctx.fillRect(0, -64, 256, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createRacing({ section, canvas, reduced = false }) {
  const stage = section.querySelector('[data-racing-stage]') || canvas.parentElement;
  const coarse = matchMedia('(hover: none) and (pointer: coarse)').matches;
  let renderer = null;
  try { renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' }); } catch (e) { renderer = null; }

  const st = { w: 0, h: 0, p: 0, lastP: null, yaw: -1.2, spin: 0, speed: 0, px: 0, time: 0, drift: 0 };
  let rig, car, wheels = [], streaks = [], camera, scene;

  if (renderer) {
    /* ottimizzazione solo per i telefoni: meno pixel da riempire */
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, coarse ? 1.5 : 1.75));   /* come le altre scene: su schermi retina un quarto di pixel in meno da disegnare, senza differenze a occhio */
    renderer.setClearColor(0x000000, 0);
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(24, 1, 0.1, 80);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x18181c, 1.15));
    const key = new THREE.DirectionalLight(0xffffff, 2.3); key.position.set(4, 7, 6); scene.add(key);
    const back = new THREE.DirectionalLight(0xffffff, 0.9); back.position.set(-6, 3, -5); scene.add(back);
    const glow = new THREE.PointLight(BLUE, 26, 11); glow.position.set(-2.6, 1.1, -2.4); scene.add(glow);

    const logoTex = new THREE.TextureLoader().load('assets/maske-logo.webp'); logoTex.colorSpace = THREE.SRGBColorSpace; logoTex.anisotropy = 4;
    rig = new THREE.Group(); scene.add(rig);
    ({ car, wheels } = buildCar(logoTex)); rig.add(car);
    /* il pavimento: un alone chiaro sotto la macchina e una scia blu dietro */
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(11, 5.4), new THREE.MeshBasicMaterial({ map: glowTexture('rgba(255,255,255,.2)', 'rgba(255,255,255,0)'), transparent: true, depthWrite: false }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = 0.004; rig.add(floor);
    const trail = new THREE.Mesh(new THREE.PlaneGeometry(7, 2.2), new THREE.MeshBasicMaterial({ map: glowTexture('rgba(13,72,255,.5)', 'rgba(13,72,255,0)'), transparent: true, depthWrite: false }));
    trail.rotation.x = -Math.PI / 2; trail.position.set(-4.4, 0.006, 0); rig.add(trail);
    /* linee di velocità sull'asfalto */
    const streakMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, depthWrite: false });
    for (let i = 0; i < 14; i++) {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(0.7 + (i % 4) * 0.5, 0.018), streakMat);
      s.rotation.x = -Math.PI / 2; s.position.set(-7 + ((i * 3.7) % 14), 0.008, (i % 2 ? 1 : -1) * (1.25 + ((i * 0.37) % 1) * 1.4));
      rig.add(s); streaks.push(s);
    }
  }

  /* le misure si rileggono solo quando la tela cambia dimensione, non a ogni fotogramma */
  let sizeDirty = true;
  if (renderer) {
    if (typeof ResizeObserver === 'function') new ResizeObserver(() => { sizeDirty = true; }).observe(canvas);
    else addEventListener('resize', () => { sizeDirty = true; });
  }
  function resize() {
    sizeDirty = false;
    const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight);
    if (w === st.w && h === st.h) return;
    st.w = w; st.h = h;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    /* la distanza si regola per far stare l'auto in larghezza, anche su schermi stretti */
    const fit = 7.0 / (2 * Math.tan(THREE.MathUtils.degToRad(12)) * camera.aspect);
    const d = Math.min(26, Math.max(9.4, fit));
    camera.position.set(0, 1.15 + d * 0.085, d); camera.lookAt(0, 0.52, 0);
    camera.updateProjectionMatrix();
  }

  /* ---------- il foglio Finance ---------- */
  const sheet = section.querySelector('[data-sheet]');
  const tabs = sheet ? [...sheet.querySelectorAll('.sheet-tab')] : [];
  const view = sheet?.querySelector('.sheet-view'), nameEl = sheet?.querySelector('[data-sheet-name]'), descEl = sheet?.querySelector('[data-sheet-desc]');
  const countEl = sheet?.querySelector('[data-sheet-n]'), rows = sheet ? [...sheet.querySelectorAll('[data-sheet-rows] i')] : [];
  const sh = { i: -1, clock: 0, hold: 0 };
  function showTab(i, { animate = true } = {}) {
    if (!tabs.length) return;
    sh.i = (i + tabs.length) % tabs.length;
    const tab = tabs[sh.i];
    tabs.forEach((t, k) => { t.classList.toggle('is-on', k === sh.i); t.setAttribute('aria-pressed', k === sh.i ? 'true' : 'false'); });
    nameEl.textContent = tab.querySelector('b').textContent;
    descEl.textContent = tab.querySelector('span').textContent;
    countEl.textContent = `${String(sh.i + 1).padStart(2, '0')} / ${String(tabs.length).padStart(2, '0')}`;
    rows.forEach((r, k) => r.style.setProperty('--w', `${28 + ((sh.i * 37 + k * 53) % 62)}%`));
    if (animate && !reduced && view) { view.classList.remove('is-swap'); void view.offsetWidth; view.classList.add('is-swap'); }
  }
  tabs.forEach((t, k) => t.addEventListener('click', () => { sh.hold = 9; sh.clock = 0; showTab(k); }));
  showTab(0, { animate: false });

  function frame(now, dt) {
    st.time += dt;
    /* linguette: avanti da sole, ma si fermano se qualcuno le sta usando */
    if (tabs.length && !reduced) {
      if (sh.hold > 0) sh.hold -= dt;
      else { sh.clock += dt; if (sh.clock > 2.6) { sh.clock = 0; const r = sheet.getBoundingClientRect(); if (r.top < innerHeight && r.bottom > 0) showTab(sh.i + 1); } }
    }
    if (!renderer) return;
    if (sizeDirty) resize();
    const r = stage.getBoundingClientRect(), vh = viewH() || 1;
    if (r.bottom < -40 || r.top > vh + 40) return;
    /* 0 quando la scena spunta dal basso, 1 quando esce dall'alto */
    const p = clamp01((vh - r.top) / (vh + r.height));
    if (st.lastP === null) st.lastP = p;
    const dp = p - st.lastP; st.lastP = p; st.p = p;
    st.speed = lerp(st.speed, Math.min(60, Math.abs(dp) / Math.max(dt, 0.001) * 26), 0.12);
    const enter = reduced ? 1 : easeOut((p - 0.08) / 0.3);
    const targetYaw = (reduced ? -0.62 : lerp(-1.3, 0.62, p)) + st.px * 0.22;
    st.yaw = lerp(st.yaw, targetYaw, reduced ? 1 : 0.09);
    rig.rotation.y = st.yaw + (reduced ? 0 : Math.sin(st.time * 0.5) * 0.025);
    car.position.x = -(1 - enter) * 9;
    car.position.y = reduced ? 0 : Math.abs(Math.sin(st.time * 9)) * 0.004 * Math.min(1, st.speed / 6);
    const roll = (reduced ? 0 : 1.1 + st.speed) * dt;
    st.spin -= roll * 2.6;
    wheels.forEach((w) => { w.rotation.z = st.spin; });
    st.drift += roll * 1.5;
    streaks.forEach((s, i) => { s.position.x = 7 - ((st.drift * (0.7 + (i % 3) * 0.3) + i * 3.7) % 14); s.visible = !reduced; });
    renderer.render(scene, camera);
  }

  return {
    frame,
    setPointer(nx) { st.px = Math.max(-1, Math.min(1, nx)); },
    refresh() { showTab(Math.max(0, sh.i), { animate: false }); }
  };
}
