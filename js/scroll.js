/* ------------------------------------------------------------------
   Regia dello scroll.
   - Lenis rende lo scorrimento fluido, GSAP ScrollTrigger lo misura.
   - Hero: il quadro chiaro si chiude in una card, fuori compare lo strato
     scuro con le parole, la firma si scrive, poi tutto sale via.
   - Tema chiaro/scuro del sito, topbar, timeline orizzontale, parallasse.
   ------------------------------------------------------------------ */
import { splitWords } from './titles.js';
import { isTouch, bleed, viewH, pinH, liveH, onResize } from './viewport.js';

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const range = (p, a, b) => clamp01((p - a) / (b - a));
const smooth = (t) => t * t * (3 - 2 * t);
const easeInOut = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const VW = () => document.documentElement.clientWidth || innerWidth;

export function initScroll({ field, gsap, ScrollTrigger, lenis, signature, flight, education }) {
  const body = document.body;
  const topbar = document.querySelector('[data-topbar]');
  const state = { bodyDark: false, overDark: 0, heroP: 0, heroDark: false };

  /* si scrive solo quando cambia: è chiamata a ogni passo di scroll, e riscrivere un attributo, anche con lo
     stesso valore, fa ricontrollare lo stile della barra */
  let onDark = null;
  function applyTopbar() { const v = String(state.bodyDark || state.overDark > 0 || state.heroDark); if (v !== onDark) { onDark = v; topbar.dataset.onDark = v; } }
  /* theme-color colora la barra di Chrome su Android. Safari 26 lo ignora: lì la
     fascia dipende dagli elementi fixed/sticky ai bordi (vedi .topbar nel CSS). */
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  function setThemeColor(hex) { themeMeta?.setAttribute('content', hex); }
  function setTheme(dark) {
    state.bodyDark = dark;
    body.dataset.theme = dark ? 'dark' : 'light';
    field?.setTheme(dark);
    setThemeColor(dark ? '#161923' : '#f3f1ea');
    applyTopbar();
  }

  /* ---------- Hero ---------- */
  const hero = document.querySelector('[data-hero]');
  const panel = document.querySelector('[data-panel]');
  const stage = document.querySelector('[data-avatar-stage]');
  const ui = document.querySelector('[data-hero-ui]');
  const note = document.querySelector('[data-note]');
  const marquees = [...document.querySelectorAll('.marquee')];
  const sig = document.querySelector('[data-signature]');
  const sigState = { played: false };

  function cardSize(vw, vh) {
    if (vw < 860 || vh < 560) { const w = Math.min(vw * 0.8, 520); return [w, Math.min(w * 1.12, vh * 0.7)]; }
    const w = Math.min(vw * 0.44, 640); return [w, Math.min(w * 0.68, vh * 0.66)];
  }

  let topbarMid = 42, barBox = null, actBox = null;
  const actions = [...(topbar.querySelector('.topbar-actions')?.children ?? [])];
  const measureTopbar = () => {
    barBox = topbar.getBoundingClientRect(); topbarMid = barBox.top + barBox.height / 2;
    const a = actions.map((el) => el.getBoundingClientRect()).filter((b) => b.width > 0);
    actBox = a.length ? { left: Math.min(...a.map((b) => b.left)), right: Math.max(...a.map((b) => b.right)), top: Math.min(...a.map((b) => b.top)), bottom: Math.max(...a.map((b) => b.bottom)) } : null;
    if (actBox) { actBox.width = actBox.right - actBox.left; actBox.height = actBox.bottom - actBox.top; }
  };
  measureTopbar();
  onResize(measureTopbar);

  /* telefono, finestra più alta del riquadro fermo (barre del browser nascoste): di quanto figura, tessera e pulsante
     scendono per appoggiarsi al fondo della finestra. Insegue il valore vero in poco meno di mezzo secondo, così
     l'arrivo o l'uscita delle barre è uno scivolamento e non un salto */
  const drop = { v: 0, to: 0 };
  function updateHero(p) {
    state.heroP = p;
    /* l'altezza è quella del riquadro fermo (100svh), non della finestra: sui telefoni la finestra cambia quando le
       barre del browser entrano ed escono, il riquadro no, e il quadro che si stringe vive dentro il riquadro */
    const vw = VW(), vh = pinH();
    const close = easeInOut(range(p, 0.04, 0.52));
    const exit = smooth(range(p, 0.70, 0.86));   /* card e firma salgono; poi restano solo le parole a scorrere nel nero */
    const [cw, ch] = cardSize(vw, vh);
    const x = ((vw - cw) / 2) * close, y = ((vh - ch) / 2) * close;
    const r = 28 * close;
    const rise = -exit * vh * 1.05;
    const extra = Math.max(0, liveH() - vh);
    if (bleed && extra !== drop.to) { drop.to = extra; gsap.to(drop, { v: extra, duration: 0.45, ease: 'power2.out', overwrite: true, onUpdate: () => updateHero(state.heroP) }); }
    /* a quadro aperto tutto il quadro scende di «sink» e il suo ritaglio si allunga in alto di altrettanto: il bordo
       superiore resta dov'era, quello inferiore arriva al fondo della finestra. Stringendosi torna alle sue misure */
    const sink = drop.v * (1 - close);
    panel.style.clipPath = sink > 0 ? `inset(${y - sink}px ${x}px ${y}px ${x}px round ${r}px)` : `inset(${y}px ${x}px round ${r}px)`;
    /* I pulsanti devono avere i colori chiari dove sotto c'è il fondo scuro e quelli scuri dove c'è il quadro
       chiaro. Il quadro (card, qui sotto) si stringe e poi sale ed esce: sui telefoni, dove è largo quasi quanto
       lo schermo, il suo bordo li attraversa due volte. Il nome a sinistra non ha bisogno di nulla: è una
       finestra a forma di logo sulla pagina e cambia tono da solo, punto per punto (css/style.css). */
    const card = { left: x, right: vw - x, top: y + rise, bottom: vh - y + rise };
    /* i pulsanti: un colore solo, che cambia quando il quadro ne copre meno di metà */
    const cover = (b) => (b ? Math.max(0, Math.min(card.right, b.right) - Math.max(card.left, b.left)) * Math.max(0, Math.min(card.bottom, b.bottom) - Math.max(card.top, b.top)) / (b.width * b.height) : 0);
    state.heroDark = p < 1 && cover(actBox ?? barBox) < 0.5;
    panel.style.transform = `translate3d(0, ${rise + sink}px, 0)`;
    /* a quadro aperto il chiaro arriva fino in fondo alla finestra anche quando questa, adesso, è più alta del riquadro
       (barre del browser nascoste): senza, sotto l'apertura restava una fascia scura. Stringendosi, il quadro torna
       alle sue misure; a finestra alta quanto il riquadro l'aggiunta vale zero */
    field?.setRect(x, y + rise, vw - 2 * x, vh - 2 * y + extra * (1 - close), r, exit >= 1 ? 0 : 1);
    /* l'avatar si stringe restando centrato nella card */
    const s = 1 - 0.40 * close;
    stage.style.transform = `translate3d(0, ${close * vh * 0.045}px, 0) scale(${s})`;
    ui.style.opacity = String(1 - range(p, 0, 0.1));
    ui.style.pointerEvents = p > 0.05 ? 'none' : '';
    /* parole dietro */
    const nOp = range(p, 0.06, 0.28);
    note.style.opacity = String(nOp);
    note.style.visibility = nOp > 0 ? 'visible' : 'hidden';
    const ms = 1.06 - 0.06 * smooth(range(p, 0.06, 0.4));
    marquees.forEach((m) => { m.style.transform = `scale(${ms})`; });
    /* firma: quando il quadro è quasi chiuso la penna comincia a scrivere, a velocità reale */
    if (signature) {
      if (p > 0.26 && !sigState.played) { signature.replay(); sigState.played = true; }
      if (p < 0.16 && sigState.played) { signature.reset(false); sigState.played = false; }
      /* chi scorre veloce non deve perdersi la firma: lo scroll fa da pavimento alla penna */
      if (sigState.played && !signature.done) { const floor = range(p, 0.28, 0.6); if (floor > signature.progress) signature.timeline.progress(floor); }
    }
    sig.style.opacity = String(p > 0.2 ? 1 : 0);
    sig.style.transform = `translate(-50%, calc(-52% + ${rise}px)) scale(${0.92 + 0.08 * close})`;
    resolveTheme();
    applyTopbar();
  }

  /* Il tema dipende solo dalla posizione: scuro dalla fine della hero fino ai numeri di "Chi sono", poi chiaro. */
  const switchEl = document.querySelector('[data-theme-switch]');
  /* Le due soglie dipendono dall'impaginazione, non dallo scroll: si misurano quando l'impaginazione cambia
     (refresh, ridimensionamento, font, lingua) e, per sicurezza, al più due volte al secondo. Prima si leggevano
     a ogni passo di scroll, subito dopo aver scritto gli stili della hero: il browser doveva rifare i conti
     dell'intera pagina a metà fotogramma. */
  let heroEnd = 0, swY = 0, themeMeasured = -1e9;
  function measureTheme() {
    const y = lenis.scroll ?? scrollY, vh = viewH();
    heroEnd = hero.offsetTop + hero.offsetHeight - vh;
    swY = switchEl ? switchEl.getBoundingClientRect().top + y - vh * 0.72 : heroEnd;
    themeMeasured = performance.now();
  }
  const staleTheme = () => { themeMeasured = -1e9; };
  onResize(staleTheme);
  ScrollTrigger.addEventListener('refresh', staleTheme);
  document.fonts?.ready?.then(staleTheme);
  document.fonts?.addEventListener?.('loadingdone', staleTheme);   /* un carattere arrivato più tardi cambia le altezze */
  function resolveTheme() {
    if (performance.now() - themeMeasured > 500) measureTheme();
    const y = lenis.scroll ?? scrollY;
    const inHero = y < heroEnd - 2;                    /* dentro la hero il quadro gestisce chiaro/scuro */
    const dark = inHero ? false : y < swY;
    if (dark !== state.bodyDark) setTheme(dark);
    field?.setTheme(inHero ? state.heroP > 0.02 : dark);
  }
  /* scrub con un piccolo ritardo (invece di 1:1 con la rotella): chi scorre veloce
     non salta la firma, l'animazione la insegue e recupera in una frazione di secondo */
  ScrollTrigger.create({ trigger: hero, start: 'top top', end: 'bottom bottom', scrub: 0.45, onUpdate: (self) => updateHero(self.progress), onRefresh: (self) => updateHero(self.progress) });
  updateHero(0);
  /* su touch le misure dell'apertura cambiano anche senza scroll (le barre del browser entrano ed escono, un riquadro
     si accorcia): il quadro si ridisegna subito, al punto in cui è. Sono poche scritture di stile, nessuna misura.
     Su computer lo fa già ScrollTrigger */
  if (isTouch) { const again = () => updateHero(state.heroP); onResize(again); addEventListener('resize', again, { passive: true }); }
  lenis.on('scroll', resolveTheme);
  ScrollTrigger.addEventListener('refresh', resolveTheme);

  /* ---------- Chi sono: parole che si accendono ---------- */
  const statement = document.querySelector('[data-reveal-words]');
  let words = [], wordsOn = 0;
  function bindStatement() {
    words = splitWords(statement); wordsOn = 0;
  }
  bindStatement();
  ScrollTrigger.create({
    trigger: statement, start: 'top 82%', end: 'bottom 40%', scrub: true,
    /* si toccano solo le parole che cambiano stato, non tutte a ogni passo */
    onUpdate: (self) => {
      const n = Math.round(self.progress * words.length);
      if (n === wordsOn) return;
      for (let i = Math.min(n, wordsOn); i < Math.max(n, wordsOn); i++) words[i]?.classList.toggle('is-on', i < n);
      wordsOn = n;
    }
  });

  /* Pannelli pieni (Progetti, Maske Racing, Competenze, Lingue): quando la finestra è tutta dentro uno di loro
     dello sfondo a linee restano solo due strisce ai lati, e lo si ridisegna molto più di rado (js/field.js) */
  if (field?.setCovered) {
    const over = new Set();
    document.querySelectorAll('.projects, .section.racing, .section.skills, .section.languages').forEach((el) => {
      ScrollTrigger.create({ trigger: el, start: 'top top', end: 'bottom bottom', onToggle: (self) => { if (self.isActive) over.add(el); else over.delete(el); field.setCovered(over.size > 0); } });
    });
  }

  /* Blocchi scuri sotto la topbar */
  document.querySelectorAll('[data-dark-block], .footer-card').forEach((el) => {
    ScrollTrigger.create({
      /* la barra cambia colore quando il bordo del blocco scuro è a metà dei suoi pulsanti */
      trigger: el, start: () => `top ${Math.round(topbarMid)}px`, end: () => `bottom ${Math.round(topbarMid)}px`,
      onEnter: () => { state.overDark++; applyTopbar(); }, onLeave: () => { state.overDark--; applyTopbar(); },
      onEnterBack: () => { state.overDark++; applyTopbar(); }, onLeaveBack: () => { state.overDark--; applyTopbar(); }
    });
  });

  /* ---------- Esperienze: lo scroll guida il volo ---------- */
  const exp = document.querySelector('[data-experience]');
  if (exp && flight) {
    ScrollTrigger.create({ trigger: exp, start: 'top top', end: 'bottom bottom', scrub: 0.5, onUpdate: (self) => flight.setProgress(self.progress), onRefresh: (self) => flight.setProgress(self.progress) });
  }
  /* ---------- Formazione: la pila cresce con lo scroll, su ogni schermo (la scena è pinnata) ---------- */
  const edu = document.querySelector('[data-education]');
  if (edu && education) {
    ScrollTrigger.create({ trigger: edu, start: 'top top', end: 'bottom bottom', scrub: 0.6, onUpdate: (self) => education.setProgress(self.progress), onRefresh: (self) => education.setProgress(self.progress) });
  }

  /* ---------- Ingressi: gli elementi che entrano insieme arrivano a cascata ---------- */
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const io = new IntersectionObserver((entries) => {
    let k = 0;
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      const el = e.target;
      if (!reducedMotion && k) { el.style.transitionDelay = `${k * 75}ms`; setTimeout(() => { el.style.transitionDelay = ''; }, 1300 + k * 75); }
      k++;
      el.classList.add('is-in'); io.unobserve(el);
    });
  }, { threshold: 0.18 });
  document.querySelectorAll('[data-rise]').forEach((el) => io.observe(el));

  /* ---------- "In numeri": le cifre contano fino al loro valore ---------- */
  const counters = [...document.querySelectorAll('.facts dt')];
  const countIo = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (!e.isIntersecting) return;
    countIo.unobserve(e.target);
    if (reducedMotion) return;
    const el = e.target, text = el.textContent, m = /\d[\d.,]*/.exec(text);
    if (!m) return;
    const sep = /\d[.,]\d{3}\b/.test(m[0]) ? m[0].replace(/\d/g, '')[0] : '';
    const value = parseInt(m[0].replace(/[.,]/g, ''), 10);
    const fmt = (n) => sep ? String(n).replace(/\B(?=(\d{3})+(?!\d))/g, sep) : String(n);
    const t0 = performance.now(), dur = 1500;
    let written = text.replace(m[0], fmt(0));
    el.textContent = written;
    const step = (now) => {
      if (el.textContent !== written) return;          /* la lingua è cambiata nel frattempo: vince il testo nuovo */
      const p = Math.min(1, (now - t0) / dur), k = 1 - Math.pow(1 - p, 4);
      written = text.replace(m[0], fmt(Math.round(value * k)));
      el.textContent = p < 1 ? written : text;
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }), { threshold: 0.6 });
  counters.forEach((el) => countIo.observe(el));

  /* ---------- Marquee: velocità legata allo scroll ---------- */
  const tracks = marquees.map((m) => ({ el: m.querySelector('.marquee-track'), dir: +m.dataset.marquee || 1, x: 0, half: 0 }));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* la larghezza delle strisce cambia solo con finestra, font e lingua: si misura allora, non a ogni fotogramma */
  const staleMarquee = () => { for (const tr of tracks) tr.half = 0; };
  onResize(staleMarquee);
  document.fonts?.ready?.then(staleMarquee);
  document.fonts?.addEventListener?.('loadingdone', staleMarquee);
  function marqueeFrame(dt, velocity) {
    /* le parole si vedono solo nella hero, da quando compaiono (vedi updateHero): altrove non c'è nulla da muovere */
    if (reduced || note.style.visibility === 'hidden') return;
    for (const tr of tracks) {
      if (!tr.half) tr.half = tr.el.scrollWidth / 2;
      const half = tr.half;
      if (!half) continue;
      const speed = 40 + Math.min(600, Math.abs(velocity) * 22);
      tr.x += tr.dir * speed * dt;
      if (tr.x > 0) tr.x -= half; if (tr.x < -half) tr.x += half;
      tr.el.style.transform = `translate3d(${tr.x}px,0,0)`;
    }
  }

  return {
    setTheme,
    marqueeFrame,
    heroProgress: () => state.heroP,
    rebindStatement() { bindStatement(); staleMarquee(); ScrollTrigger.refresh(); },
    refresh: () => ScrollTrigger.refresh()
  };
}
