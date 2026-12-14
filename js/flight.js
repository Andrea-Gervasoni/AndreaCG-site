/* ------------------------------------------------------------------
   Il percorso come volo.
   Un aeroplanino di carta segue una rotta 3D sopra la mappa: si inclina
   in virata, lascia una scia, rallenta a ogni tappa. La camera lo insegue;
   le schede delle esperienze sono ancorate ai segnaposti nello spazio e
   compaiono quando l'aereo arriva. Lo scroll guida tutto.

   Telefono in verticale (st.tall): la scena ha una regia sua. La camera sta
   più indietro e più bassa, e guarda lungo la rotta: si vedono l'orizzonte,
   la strada da fare e le prossime bandierine. Il titolo lascia il posto al
   volo appena si scorre, la scheda è una didascalia di carta in fondo, e
   l'aereo con la sua bandierina resta sempre sopra la didascalia.
   ------------------------------------------------------------------ */
import * as THREE from '../vendor/three.module.min.js';

const PAPER = 0xf4f1e8, PAPER_SHADE = 0xd9d4c6, ACCENT = 0xff6a2b, INK = 0x161923, MUTED = 0x9aa0ad;
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .85, metalness: 0, flatShading: true, ...o });
/* colori della bandierina: costanti, non si ricreano a ogni fotogramma */
const C_MUTED = new THREE.Color(MUTED), C_ACCENT = new THREE.Color(ACCENT);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/* Aeroplanino di carta: dardo classico, doppia faccia, con un adesivo arancione sull'ala. */
function buildPlane() {
  const g = new THREE.Group();
  const tri = (a, b, c, color, side = THREE.DoubleSide) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c], 3));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, std(color, { side })); g.add(m); return m;
  };
  const N = [0, 0, 0.62], T = [0, 0.03, -0.5], K = [0, -0.2, -0.46];
  const L = [-0.5, 0.06, -0.5], R = [0.5, 0.06, -0.5];
  const Li = [-0.08, 0.0, -0.5], Ri = [0.08, 0.0, -0.5];
  /* ali (con leggero diedro) e pannelli del corpo */
  tri(N, L, Li, PAPER); tri(N, Ri, R, PAPER);
  tri(N, Li, T, PAPER_SHADE); tri(N, T, Ri, PAPER_SHADE);
  tri(N, K, Li, PAPER_SHADE); tri(N, Ri, K, PAPER_SHADE);
  /* adesivo */
  tri([-0.36, 0.062, -0.48], [-0.2, 0.052, -0.48], [-0.26, 0.048, -0.3], ACCENT);
  g.rotation.order = 'YXZ';
  return g;
}

function shadowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const grd = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
  grd.addColorStop(0, 'rgba(22,25,35,.34)'); grd.addColorStop(1, 'rgba(22,25,35,0)');
  ctx.fillStyle = grd; ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/* regia del telefono in verticale: campo visivo, camera dietro e sopra l'aereo, quanto avanti guarda sulla rotta,
   e dove cade l'aereo nella fascia libera (0 = in cima, 1 = in fondo) */
const TALL = {
  fov: 46, elev: 0.33,          /* campo visivo verticale; angolo della camera sopra l'aereo (radianti, circa 19°) */
  ahead: 7,                     /* quanto avanti sulla rotta guarda (unità di rotta) */
  flagOut: 0.8,                 /* le bandierine stanno all'esterno della curva: l'aereo ci gira attorno e non le copre */
  shadow: 0.6,                  /* l'ombra a terra, più leggera: da dietro e da lontano sembrava una macchia */
  roll: 0.5,                    /* inclinazione massima in virata (0,9 altrove): da dietro, oltre, l'aereo si vede di taglio */
  leave: 0.24                   /* dopo l'ultima tappa l'aereo percorre solo questa parte della rotta: a fine volo è ancora in cielo */
};
const TAN_HALF = Math.tan(TALL.fov * Math.PI / 360);

export function createFlight({ canvas, section, cards, progressBar }) {
  /* linee guida dal segnaposto alla scheda (overlay SVG sopra il canvas) */
  const NS = 'http://www.w3.org/2000/svg';
  const leaders = document.createElementNS(NS, 'svg');
  leaders.setAttribute('class', 'exp-leaders'); leaders.setAttribute('aria-hidden', 'true');
  const leaderPaths = cards.map(() => { const p = document.createElementNS(NS, 'path'); p.setAttribute('fill', 'none'); leaders.append(p); return p; });
  const leaderDots = cards.map(() => { const c = document.createElementNS(NS, 'circle'); c.setAttribute('r', '4'); leaders.append(c); return c; });
  canvas.after(leaders);
  /* su telefono in verticale l'intestazione esce con lo scroll, e la legenda «scorri per volare» anche */
  const kicker = section.querySelector('.exp-head .kicker'), headTitle = section.querySelector('.exp-head .title'), headLead = section.querySelector('.exp-head .lead');
  const legend = section.querySelector('.exp-legend');
  cards.forEach((c) => c.querySelector('.xcard-n')?.setAttribute('data-of', String(cards.length).padStart(2, '0')));
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 120);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x6d675c, 0.85));
  const key = new THREE.DirectionalLight(0xffffff, 2.0); key.position.set(3, 6, 2); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffb28a, 0.6); rim.position.set(-4, 2, -3); scene.add(rim);

  /* --- rotta: tappe e punti di controllo (una S tra una tappa e l'altra) --- */
  const STOPS = [
    new THREE.Vector3(-3.6, 0, 0), new THREE.Vector3(2.6, 0, -6.5), new THREE.Vector3(-3.0, 0, -13), new THREE.Vector3(2.8, 0, -19.5), new THREE.Vector3(-2.4, 0, -26), new THREE.Vector3(3.0, 0, -32.5)
  ];
  const ctrl = [new THREE.Vector3(-8, 0, 7), new THREE.Vector3(-6.5, 0, 3.4)];
  STOPS.forEach((s, i) => {
    ctrl.push(s.clone());
    const next = STOPS[i + 1];
    if (next) ctrl.push(new THREE.Vector3((s.x + next.x) / 2 + (i % 2 ? -1.6 : 1.6), 0, (s.z + next.z) / 2 + 0.6));
  });
  /* uscita: due punti oltre l'ultima tappa, verso il lato opposto a quello in cui si trova (come prima: 3.9 e 7.4 in x, 5 e 10 in z) */
  const lastStop = STOPS[STOPS.length - 1], exitDir = lastStop.x < 0 ? 1 : -1;
  ctrl.push(new THREE.Vector3(lastStop.x + exitDir * 3.9, 0, lastStop.z - 5), new THREE.Vector3(lastStop.x + exitDir * 7.4, 0, lastStop.z - 10));
  const curve = new THREE.CatmullRomCurve3(ctrl, false, 'centripetal', 0.6);
  /* u è la frazione della lunghezza della rotta: aggiungere una tappa la allunga e cambia il significato di ogni soglia in u.
     Per questo le soglie sono scritte in unità di rotta (le stesse di quando le tappe erano cinque e la rotta lunga 58,66)
     e convertite in u con du(): la sosta, la finestra di visibilità della scheda e la quota non dipendono dal numero di tappe. */
  const LEN = curve.getLength();
  const du = (units) => units / LEN;
  const EXIT_AFTER = 4.3;        /* unità di rotta tra l'ultima tappa e l'inizio della salita in quota (prima: 0.86 - 0.787 = 0.073 di 58,66) */
  const altitude = (u) => {
    const s = u * LEN;           /* ondulazione in unità di rotta: stessa lunghezza d'onda con 5 o 6 tappe */
    return 1.15 + 0.35 * Math.sin(s * 0.3239) * Math.sin(s * 0.12445 + 1) + 0.25 * Math.sin(s * 0.05285) + 9 * Math.pow(smooth(stopU[stopU.length - 1] + du(EXIT_AFTER), 1, u), 1.6);   /* dopo l'ultima tappa prende quota ed esce di scena */
  };

  /* parametri (arc-length) delle tappe */
  const SAMPLES = 900;
  const samplePts = curve.getSpacedPoints(SAMPLES);
  const stopU = STOPS.map((s) => { let best = 0, bd = 1e9; samplePts.forEach((p, i) => { const d = p.distanceToSquared(s); if (d < bd) { bd = d; best = i; } }); return best / SAMPLES; });
  /* tabella p → u: l'aereo rallenta vicino alle tappe */
  const LUT = new Float32Array(SAMPLES + 1);
  { const w = (u) => 1 + 6.5 * stopU.reduce((acc, su) => acc + Math.exp(-Math.pow((u - su) / du(1.64), 2)), 0);
    let acc = 0; const cum = new Float32Array(SAMPLES + 1);
    for (let i = 0; i <= SAMPLES; i++) { acc += w(i / SAMPLES); cum[i] = acc; }
    for (let i = 0; i <= SAMPLES; i++) cum[i] /= acc;
    let j = 0; for (let i = 0; i <= SAMPLES; i++) { const p = i / SAMPLES; while (j < SAMPLES && cum[j + 1] < p) j++; const a = cum[j], b = cum[Math.min(SAMPLES, j + 1)]; const f = b > a ? (p - a) / (b - a) : 0; LUT[i] = (j + Math.min(1, Math.max(0, f))) / SAMPLES; } }
  const uOf = (p) => { const x = Math.min(1, Math.max(0, p)) * SAMPLES, i = Math.floor(x), f = x - i; return i >= SAMPLES ? 1 : LUT[i] * (1 - f) + LUT[i + 1] * f; };
  /* le sei tappe sulla barra di avanzamento: una tacca nel punto dello scroll in cui l'aereo ci arriva */
  const pStop = stopU.map((su) => { let i = 0; while (i < SAMPLES && LUT[i] < su) i++; return i / SAMPLES; });
  const ticks = [];
  if (progressBar?.parentElement?.parentElement) {
    const box = document.createElement('div'); box.className = 'exp-ticks';
    pStop.forEach((ps) => { const b = document.createElement('b'); b.style.left = `${(ps * 100).toFixed(2)}%`; box.append(b); ticks.push({ el: b, p: ps, on: false }); });
    progressBar.parentElement.after(box);
  }
  const posAt = (u, out) => { curve.getPointAt(Math.min(1, Math.max(0, u)), out); out.y += altitude(u); return out; };

  /* --- rotta disegnata: tratteggio spento + tratto pieno percorso --- */
  const routePts = []; for (let i = 0; i <= SAMPLES; i += 3) routePts.push(posAt(i / SAMPLES, new THREE.Vector3()).sub(new THREE.Vector3(0, 0.02, 0)));
  const routeGeo = new THREE.BufferGeometry().setFromPoints(routePts);
  const routeDim = new THREE.Line(routeGeo, new THREE.LineDashedMaterial({ color: MUTED, dashSize: 0.28, gapSize: 0.22, transparent: true, opacity: 0.55 }));
  routeDim.computeLineDistances(); scene.add(routeDim);
  const routeLit = new THREE.Line(routeGeo.clone(), new THREE.LineBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.9 }));
  routeLit.geometry.setDrawRange(0, 0); scene.add(routeLit);
  /* ombra della rotta a terra */
  const groundPts = routePts.map((p) => new THREE.Vector3(p.x, 0.005, p.z));
  const ground = new THREE.Line(new THREE.BufferGeometry().setFromPoints(groundPts), new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: 0.08 }));
  scene.add(ground);

  /* --- segnaposti: asta, bandierina, anello a terra --- */
  const markers = STOPS.map((s, i) => {
    const m = new THREE.Group(); m.position.copy(s); scene.add(m);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.0, 6), std(INK, { transparent: true })); pole.position.y = 0.5; m.add(pole);
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.Float32BufferAttribute([0, 1.0, 0, 0.5, 0.86, 0, 0, 0.72, 0, 0, 1.0, 0.02, 0.5, 0.86, 0.02, 0, 0.72, 0.02], 3));
    fg.setIndex([0, 2, 1, 3, 4, 5, 0, 1, 4, 0, 4, 3, 1, 2, 5, 1, 5, 4, 2, 0, 3, 2, 3, 5]); fg.computeVertexNormals();
    const flag = new THREE.Mesh(fg, std(MUTED, { side: THREE.DoubleSide, transparent: true })); m.add(flag);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.014, 6, 40), std(MUTED, { transparent: true })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.01; m.add(ring);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.4, 32), new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0 })); disc.rotation.x = -Math.PI / 2; disc.position.y = 0.006; m.add(disc);
    const num = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), std(ACCENT)); num.position.y = 1.06; num.visible = false; m.add(num);
    return { group: m, pole, flag, ring, disc, u: stopU[i], lit: 0, reveal: i === 0 ? 1 : 0, out: new THREE.Vector3() };
  });
  /* telefono in verticale: la bandierina sta di fianco alla rotta, all'esterno della curva, sulla perpendicolare alla direzione
     in cui guarda la camera quando l'aereo è sulla tappa. Così sullo schermo è accanto all'aereo, non sotto */
  markers.forEach((m, i) => {
    const a = posAt(m.u, new THREE.Vector3()), b = posAt(Math.min(1, m.u + du(TALL.ahead)), new THREE.Vector3());
    const cx = b.x - a.x, cz = b.z - a.z, len = Math.hypot(cx, cz) || 1;
    m.out.set(-cz / len, 0, cx / len).multiplyScalar(Math.sign(STOPS[i].x) * TALL.flagOut);
  });

  /* --- aereo, ombra, scia di particelle leggere --- */
  const plane = buildPlane(); scene.add(plane);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4), new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.01; scene.add(shadow);
  const TRAIL = 26, trailPos = new Float32Array(TRAIL * 3);
  const trail = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(trailPos, 3)), new THREE.LineBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.5 }));
  scene.add(trail);
  const trailHistory = [];

  const st = { p: 0, u: 0, w: 0, h: 0, narrow: false, side: false, tall: false, y0: 0, y1: 0, offY: null, headTy: 0, dist: 7, dist0: 7, top1: 80, horizon: 0, ppu: 100, headKey: '', legendKey: '', cam: new THREE.Vector3(), look: new THREE.Vector3(), init: false, roll: 0 };
  /* temporanei del frame, creati una volta (ognuno ha un solo uso alla volta) */
  const tmp = { pos: new THREE.Vector3(), ahead: new THREE.Vector3(), prev: new THREE.Vector3(), dir: new THREE.Vector3(), camT: new THREE.Vector3(), lookT: new THREE.Vector3(), proj: new THREE.Vector3(),
    a2: new THREE.Vector3(), far: new THREE.Vector3(), chord: new THREE.Vector3(), camPos: new THREE.Vector3(), camDir: new THREE.Vector3(), camB: new THREE.Vector3(), back: new THREE.Vector3(), side: new THREE.Vector3() };

  /* misure delle schede (offset e dimensioni): dipendono solo dal layout, non dal transform, quindi si leggono
     quando il layout cambia (misura della tela, lingua, font, schede che cambiano altezza) e non a ogni fotogramma */
  const cm = cards.map(() => ({ offsetLeft: 0, offsetTop: 0, offsetWidth: 0, offsetHeight: 0 }));
  let cardsDirty = true;
  function measure() {
    cards.forEach((c, i) => { const o = cm[i]; o.offsetLeft = c.offsetLeft; o.offsetTop = c.offsetTop; o.offsetWidth = c.offsetWidth; o.offsetHeight = c.offsetHeight; });
    cardsDirty = false;
    if (st.tall) {
      /* la fascia libera: sotto la barra in alto, sopra la didascalia più alta (così l'aereo non si sposta tra una tappa
         e l'altra e nessuna didascalia lo copre). All'inizio, con il titolo ancora al suo posto, la fascia parte sotto il titolo.
         getBoundingClientRect tiene conto dello spostamento già scritto sul titolo: lo si toglie (st.headTy) */
      const c = canvas.getBoundingClientRect(), bottomOf = (el) => (el && el.offsetHeight ? el.getBoundingClientRect().bottom - c.top + st.headTy : 0);
      const top1 = Math.max(bottomOf(kicker) - (kicker ? kicker.offsetHeight : 0), st.h * 0.08);
      const bot1 = Math.min(st.h - 60, ...cm.map((o) => (o.offsetHeight ? o.offsetTop : st.h))) - 14;
      const top0 = Math.max(top1, bottomOf(headLead), bottomOf(headTitle)) + 8;
      st.top1 = top1;
      /* l'aereo vola a circa 1,25 sopra il terreno: la base della sua bandierina (con l'anello) cade più in basso sullo schermo,
         e deve restare sopra la didascalia. Si parte dal fondo della fascia e si risale di quel tanto */
      const unit = 1.25 * Math.cos(TALL.elev) + 0.45 * Math.sin(TALL.elev);
      /* schermi bassi (telefono piccolo con le barre del browser): se tra la barra in alto e la didascalia più alta non c'è
         posto per aereo e bandierina, la camera arretra un poco (al massimo del 18%) invece di lasciar coprire l'anello */
      const ppu0 = st.h / (2 * TAN_HALF * st.dist0);
      st.ppu = Math.max(ppu0 / 1.18, Math.min(ppu0, (bot1 - 12 - (top1 + 44)) / unit));
      st.dist = st.h / (2 * TAN_HALF * st.ppu);
      const drop = unit * st.ppu;
      st.y1 = Math.max(top1 + 44, bot1 - 12 - drop);
      st.y0 = Math.max(st.y1, Math.min(st.h - 100, Math.max(top0 + (st.h - 56 - top0) * 0.6, top0 + st.horizon)));
      st.offY = null;
    }
  }
  /* stato scritto sulle schede, per non riscrivere ciò che è già a posto */
  const cs = cards.map(() => ({ vis: -1, hidden: false, leaderOff: false }));

  /* la misura della tela si rifà solo quando cambia (ResizeObserver) o su richiesta */
  let needResize = true;
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => { needResize = true; cardsDirty = true; });
    ro.observe(canvas); cards.forEach((c) => ro.observe(c));
  }
  document.fonts?.ready.then(() => { cardsDirty = true; });

  /* Le soglie sono quelle del CSS, e si chiedono al browser con le stesse parole (matchMedia): la larghezza della tela
     è più stretta della finestra quando c'è la barra di scorrimento, e tra 861 e 870 px i due non erano d'accordo
     (scheda fuori dal riquadro). Se cambiano senza che cambi la tela, la misura si rifà lo stesso */
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mqNarrow = matchMedia('(max-width: 860px), (max-height: 560px)');
  const mqSide = matchMedia('(max-height: 500px) and (min-width: 560px), (max-height: 560px) and (min-width: 700px)');
  [mqNarrow, mqSide].forEach((m) => m.addEventListener?.('change', () => { needResize = true; }));

  function resize() {
    if (typeof ResizeObserver !== 'undefined' && !needResize) return;
    needResize = false;
    const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight);
    const narrow = mqNarrow.matches, side = mqSide.matches;   /* side: schermo basso e largo, scheda a destra */
    if (w === st.w && h === st.h && narrow === st.narrow && side === st.side) return;
    cardsDirty = true;   /* cambia il layout (anche le soglie del CSS): offset e dimensioni delle schede da rileggere */
    st.w = w; st.h = h; st.narrow = narrow; st.side = side;
    /* scheda sotto la scena: telefono e tablet in verticale, o finestra stretta ma alta. Una finestra bassa e stretta
       (più larga che alta, sotto i 560 px) tiene la composizione di prima: lì la didascalia coprirebbe tutta la scena */
    const tall = narrow && !side && (h > 560 || h >= w);
    if (tall !== st.tall) {
      st.tall = tall; st.init = false;   /* cambio di regia: la camera riparte dalla posizione giusta, senza una planata */
      section.classList.toggle('is-tall', tall);
      camera.fov = tall ? TALL.fov : 38;
      markers.forEach((m, i) => { m.group.position.copy(STOPS[i]); if (tall) m.group.position.add(m.out); });
      if (!tall) {
        camera.clearViewOffset(); st.headTy = 0; st.headKey = ''; st.legendKey = '';
        [kicker, headTitle, headLead, legend].forEach((el) => { if (el) { el.style.transform = ''; el.style.opacity = ''; } });
      }
    }
    if (tall) {
      /* inquadratura per larghezza: l'aereo (largo 1) occupa circa il 29% dello schermo, tra 104 e 150 px.
         Il campo visivo di three.js è verticale, quindi la distanza si ricava dall'altezza */
      const planePx = Math.min(150, Math.max(104, w * 0.29));
      st.dist0 = st.dist = Math.min(10.5, Math.max(6.2, h / (2 * TAN_HALF * planePx)));
      /* quanto sta sopra l'aereo, in pixel, la linea dell'orizzonte: serve a tenere il paesaggio sotto il titolo */
      st.horizon = (h / 2) * Math.tan(TALL.elev) / TAN_HALF;
      st.ppu = h / (2 * TAN_HALF * st.dist);   /* pixel per unità di mondo alla distanza dell'aereo */
    }
    renderer.setSize(w, h, false);
    camera.aspect = w / h; st.offY = null; camera.updateProjectionMatrix();
  }

  function frame(now, dt) {
    resize();
    if (cardsDirty) measure();
    /* l'aereo insegue il progresso dello scroll con un filo di inerzia */
    let targetU = uOf(st.p);
    /* su telefono, dopo l'ultima tappa l'aereo si allontana più piano: la camera resta accanto alla bandierina e a fine volo
       lui è ancora lì, in alto, che se ne va */
    const lastU = stopU[stopU.length - 1];
    if (st.tall && targetU > lastU) targetU = lastU + (targetU - lastU) * TALL.leave;
    st.u += (targetU - st.u) * (1 - Math.exp(-dt * 6));
    const u = st.u;
    posAt(u, tmp.pos); posAt(Math.min(1, u + du(0.235)), tmp.ahead); posAt(Math.max(0, u - du(0.235)), tmp.prev);
    tmp.dir.subVectors(tmp.ahead, tmp.prev).normalize();
    /* orientamento: guarda avanti; rollio proporzionale alla curvatura (virata inclinata) */
    const yaw = Math.atan2(tmp.dir.x, tmp.dir.z);
    const pitch = -Math.asin(Math.max(-1, Math.min(1, tmp.dir.y)));
    const a2 = posAt(Math.min(1, u + du(0.70)), tmp.a2).sub(tmp.pos).normalize();
    const turn = tmp.dir.x * a2.z - tmp.dir.z * a2.x;              /* segno della curva */
    const targetRoll = -turn * 26 + Math.sin(now * 0.004) * 0.06;
    st.roll += (targetRoll - st.roll) * (1 - Math.exp(-dt * 4));
    plane.position.copy(tmp.pos); plane.position.y += Math.sin(now * 0.0025) * 0.05;
    /* su telefono si guarda da dietro: una virata molto inclinata mostra l'aereo di taglio, quindi lì si inclina meno */
    const maxRoll = st.tall ? TALL.roll : 0.9;
    plane.rotation.set(pitch, yaw, Math.max(-maxRoll, Math.min(maxRoll, st.roll)));
    shadow.position.set(tmp.pos.x, 0.01, tmp.pos.z);
    const sh = 1 - Math.min(0.6, (tmp.pos.y - 0.5) * 0.25); shadow.scale.setScalar(sh); shadow.material.opacity = (0.5 + 0.5 * sh) * (st.tall ? TALL.shadow : 1);

    /* camera: dietro e sopra, l'aereo leggermente a sinistra sul desktop; dopo l'ultima tappa si ferma e lo lascia andare */
    /* su telefono si ferma accanto all'ultima bandierina, che resta in scena con la sua didascalia mentre l'aereo si allontana */
    const holdU = stopU[stopU.length - 1] + du(st.tall ? 0.3 : 2.35);
    const cu = Math.min(u, holdU);
    const camPos = cu === u ? tmp.pos : posAt(cu, tmp.camPos);
    const camDir = cu === u ? tmp.dir : posAt(Math.min(1, cu + du(0.235)), tmp.camDir).sub(posAt(Math.max(0, cu - du(0.235)), tmp.camB)).normalize();
    const back = tmp.back.copy(camDir).multiplyScalar(-1);
    const side = tmp.side.set(-camDir.z, 0, camDir.x).normalize();
    const tall = st.tall;
    if (tall) {
      /* telefono in verticale: da dietro, guardando lungo la corda che porta più avanti sulla rotta (non la tangente):
         la strada da fare resta davanti, in alto sullo schermo, e l'aereo si vede virare */
      const far = posAt(Math.min(1, cu + du(TALL.ahead)), tmp.far);
      tmp.chord.set(far.x - camPos.x, 0, far.z - camPos.z);
      if (tmp.chord.lengthSq() > 1e-6) tmp.chord.normalize(); else tmp.chord.set(camDir.x, 0, camDir.z).normalize();
      tmp.camT.copy(camPos).addScaledVector(tmp.chord, -st.dist * Math.cos(TALL.elev)); tmp.camT.y += st.dist * Math.sin(TALL.elev);
      tmp.lookT.copy(camPos);
    } else {
      /* scheda a destra: l'aereo leggermente a sinistra */
      const lateral = 1.15, backD = 4.2, upD = 2.5, lookDown = -0.2;
      tmp.camT.copy(camPos).addScaledVector(back, backD).addScaledVector(side, lateral); tmp.camT.y += upD;
      tmp.lookT.copy(camPos).addScaledVector(camDir, 2.2).addScaledVector(side, lateral * 0.55); tmp.lookT.y += lookDown;
    }
    if (!st.init) { st.cam.copy(tmp.camT); st.look.copy(tmp.lookT); st.init = true; }
    const kc = 1 - Math.exp(-dt * 3.2);
    st.cam.lerp(tmp.camT, kc); st.look.lerp(tmp.lookT, kc);
    camera.position.copy(st.cam); camera.lookAt(st.look);
    if (tall) {
      /* il punto guardato (l'aereo) non cade al centro della tela ma nella fascia libera: più in basso finché c'è il titolo,
         poi sale insieme al titolo che esce. È solo uno spostamento della proiezione: la tela non cambia misura */
      const lift = smooth(0.004, 0.065, st.p);
      const offY = Math.round(st.h * 0.5 - (st.y0 + (st.y1 - st.y0) * lift));
      if (offY !== st.offY) { st.offY = offY; camera.setViewOffset(st.w, st.h, 0, offY, st.w, st.h); }
      /* l'intestazione (etichetta, titolo, riga sotto) sale di poco e sfuma: il cielo resta libero per la strada da fare,
         e le bandierine lontane non passano dietro a nessuna scritta. Tornando indietro ricompare allo stesso modo */
      /* con «riduci movimento» il CSS tiene fermi e pieni i titoli (opacity e transform con !important): qui il titolo non si
         sposta, e la dissolvenza si scrive con la stessa forza, altrimenti resterebbe in mezzo al cielo sopra aereo e bandierine */
      const ty = calm ? 0 : -Math.round(28 * smooth(0, 0.035, st.p)), op = Math.round((1 - smooth(0.004, 0.035, st.p)) * 100) / 100;
      const hk = ty + '|' + op;
      if (hk !== st.headKey) {
        st.headKey = hk; st.headTy = -ty;
        [kicker, headTitle, headLead].forEach((el) => { if (el) { el.style.transform = ty ? `translate3d(0, ${ty}px, 0)` : ''; if (op < 1) el.style.setProperty('opacity', String(op), calm ? 'important' : ''); else el.style.opacity = ''; } });
      }
      const lo = Math.round((1 - smooth(0.002, 0.014, st.p)) * 100) / 100, lk = String(lo);   /* la legenda se ne va prima che arrivi la didascalia */
      if (lk !== st.legendKey && legend) { st.legendKey = lk; legend.style.opacity = lo < 1 ? lk : ''; }
    }

    /* scia: storia delle ultime posizioni */
    /* la storia conserva copie: il vettore più vecchio, quando la scia è piena, si riusa per la posizione nuova */
    trailHistory.unshift((trailHistory.length >= TRAIL ? trailHistory.pop() : new THREE.Vector3()).copy(tmp.pos));
    for (let i = 0; i < TRAIL; i++) { const p = trailHistory[Math.min(i, trailHistory.length - 1)]; trailPos[i * 3] = p.x; trailPos[i * 3 + 1] = p.y - 0.02; trailPos[i * 3 + 2] = p.z; }
    trail.geometry.attributes.position.needsUpdate = true;
    routeLit.geometry.setDrawRange(0, Math.floor(u * routePts.length));

    /* segnaposti e schede (una scheda alla volta: quella della tappa più vicina) */
    let nearest = 0; markers.forEach((m, i) => { if (Math.abs(u - m.u) < Math.abs(u - markers[nearest].u)) nearest = i; });
    for (let i = 0; i < markers.length; i++) {
      const m = markers[i];
      /* su telefono l'ultima didascalia resta fino all'uscita dalla sezione, e con lei la sua bandierina accesa:
         l'aereo riparte, ma lo schermo non resta vuoto né spento */
      const hold = tall && i === markers.length - 1 && u > m.u;
      const near = hold ? 1 : 1 - smooth(du(1.17), du(4.4), Math.abs(u - m.u));       /* 1 quando l'aereo è sulla tappa */
      const visited = u > m.u - du(0.59) ? 1 : 0;
      m.lit += ((visited ? 0.55 : 0) + near * 0.45 - m.lit) * (1 - Math.exp(-dt * 6));
      /* la bandierina è un fantasma finché l'aereo non ha raggiunto la tappa precedente */
      const shouldReveal = i === 0 || u > markers[i - 1].u - du(0.29) ? 1 : 0;
      m.reveal += (shouldReveal - m.reveal) * (1 - Math.exp(-dt * 3));
      tmp.proj.copy(m.group.position); tmp.proj.y += 1.0; tmp.proj.project(camera);
      const mx = (tmp.proj.x * 0.5 + 0.5) * st.w, my = (-tmp.proj.y * 0.5 + 0.5) * st.h;
      /* su telefono le bandierine lontane salgono fin sotto la barra in alto: lì sfumano, invece di passare dietro al nome e ai pulsanti */
      const op = (0.16 + 0.84 * m.reveal) * (tall ? smooth(st.top1 - 34, st.top1 + 22, my) : 1);
      m.pole.material.opacity = op; m.flag.material.opacity = op; m.ring.material.opacity = op;
      m.flag.material.color.lerpColors(C_MUTED, C_ACCENT, m.lit);
      m.ring.material.color.copy(m.flag.material.color);
      m.disc.material.opacity = near * (0.18 + 0.1 * Math.sin(now * 0.004));
      m.ring.scale.setScalar(1 + near * 0.25 * (0.5 + 0.5 * Math.sin(now * 0.004)));
      m.flag.rotation.y = Math.sin(now * 0.003 + i) * 0.25 * (0.4 + near);
      /* scheda: slot fisso a destra (in basso su mobile); una linea guida la collega al segnaposto */
      const el = cards[i]; if (!el) continue;
      /* A metà strada tra due tappe la scheda «più vicina» cambia: con la sola dissolvenza qui sotto, lì una scheda spariva
         di colpo (dal 30% circa) e l'altra compariva di colpo. La dissolvenza resta quella, ma nell'ultimo tratto prima della
         metà si chiude fino a zero (gate): il cambio avviene a schede spente. Verso l'esterno (prima della prima tappa, dopo
         l'ultima) non c'è nessun cambio e non si tocca nulla */
      const dU = Math.abs(u - m.u), nb = markers[u > m.u ? i + 1 : i - 1];
      const gate = nb ? 1 - smooth(0.34, 0.5, dU / Math.abs(nb.u - m.u)) : 1;
      const vis = i === nearest ? (hold ? 1 : (1 - smooth(du(2.64), du(5.87), dU)) * gate) : 0;
      const onScreen = tmp.proj.z < 1 && mx > -50 && mx < st.w + 50 && my > -50 && my < st.h + 50;
      /* card: le misure già lette (stessi nomi di prima); el: l'elemento */
      const card = cm[i], k = cs[i];
      let ax = 0, ay = 0;
      /* scheda invisibile che lo era già: niente da riscrivere (e niente letture di layout) */
      if (!(vis === 0 && k.vis === 0)) {
        if (st.narrow) {
          /* la posizione la decide il CSS (in basso al centro; a destra sul telefono in orizzontale):
             la linea guida arriva al bordo alto della scheda, o al suo fianco */
          if (st.side) {
            el.style.transform = `translate(0, ${(1 - vis) * 24}px) scale(${0.96 + 0.04 * vis})`;
            ax = card.offsetLeft; ay = card.offsetTop + card.offsetHeight * 0.5;
          } else {
            el.style.transform = `translate(-50%, ${(1 - vis) * 30}px) scale(${0.96 + 0.04 * vis})`;
            ax = card.offsetLeft; ay = card.offsetTop;
          }
        } else {
          const cx = st.w - card.offsetWidth - Math.max(24, st.w * 0.045), cy0 = Math.max(st.h * 0.42, st.h * 0.5 - card.offsetHeight * 0.3);
          /* su finestre basse la scheda più alta uscirebbe dal fondo del riquadro (che ritaglia): resta dentro, e sopra la barra di avanzamento */
          const cy = Math.max(0, Math.min(cy0, st.h - card.offsetHeight - 34));
          el.style.transform = `translate(${cx}px, ${cy + (1 - vis) * 28}px) scale(${0.94 + 0.06 * vis})`;
          ax = cx; ay = cy + card.offsetHeight * 0.5;
        }
        el.style.opacity = String(vis);
        el.style.pointerEvents = vis > 0.5 ? 'auto' : 'none';
        /* quasi invisibile: si spegne la sfocatura dello sfondo, che costa anche a opacità zero (classe .is-off nel CSS).
           Non si usa visibility: le schede sono l'unico testo della sezione e devono restare leggibili dai lettori di schermo */
        const hide = vis < 0.003;
        if (hide !== k.hidden) { el.classList.toggle('is-off', hide); k.hidden = hide; }
        k.vis = vis;
      }
      const lp = leaderPaths[i], ld = leaderDots[i];
      if (vis > 0.01 && onScreen && !tall) {
        const midx = (mx + ax) / 2;
        lp.setAttribute('d', `M${mx.toFixed(1)} ${my.toFixed(1)} C${midx.toFixed(1)} ${my.toFixed(1)} ${midx.toFixed(1)} ${ay.toFixed(1)} ${ax.toFixed(1)} ${ay.toFixed(1)}`);
        lp.style.opacity = String(vis * 0.9); ld.style.opacity = String(vis);
        ld.setAttribute('cx', mx.toFixed(1)); ld.setAttribute('cy', my.toFixed(1));
        k.leaderOff = false;
      } else if (!k.leaderOff) { lp.style.opacity = '0'; ld.style.opacity = '0'; k.leaderOff = true; }
      el.classList.toggle('is-current', near > 0.5);
    }
    if (progressBar) progressBar.style.transform = `scaleX(${st.p})`;
    for (let i = 0; i < ticks.length; i++) { const k = ticks[i], on = st.p >= k.p - 0.004; if (on !== k.on) { k.on = on; k.el.classList.toggle('is-on', on); } }
    renderer.render(scene, camera);
  }

  return {
    frame,
    setProgress(p) { st.p = p; },
    get progress() { return st.p; },
    /* resize forza la rimisura della tela (come prima, quando leggeva a ogni chiamata) */
    resize() { needResize = true; resize(); },
    /* da chiamare quando cambiano testi o font delle schede (lingua): ne rilegge offset e dimensioni al prossimo frame */
    measure() { cardsDirty = true; }
  };
}
