/* ------------------------------------------------------------------
   Punto d'ingresso. Ordine: lingua → sfondo → avatar → scroll → resto.
   Un solo ciclo di rendering muove tutto il WebGL della pagina.
   ------------------------------------------------------------------ */
import { isTouch } from './viewport.js';
import { createField } from './field.js';
import { createAvatar } from './avatar.js';
import { createProjectObjects } from './objects.js';
import { detectLanguage, applyLanguage, initLanguageToggle, onLanguageChange, getLanguage } from './i18n.js';
import { initTitles } from './titles.js';
import { initMenu } from './menu.js';
import { initGlass } from './glass.js';
import { createFan } from './carousel.js';
import { initProjectDialog } from './dialog.js';
import { initScroll } from './scroll.js';
import { createSignature } from './brand.js';
import { createFlight } from './flight.js';
import { createEducation } from './education.js';
import { initButtons, animateLanguageSwap } from './buttons.js';
import { createSkills } from './skills.js';
import { createLanguages } from './languages.js';
import { createMedium } from './medium.js';
import { createVelocity } from './velocity.js';
import { createRacing } from './racing.js';

const { gsap, ScrollTrigger, Lenis } = window;
gsap.registerPlugin(ScrollTrigger);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
history.scrollRestoration = 'manual';
/* Solo telefoni e tablet: quando la barra del browser compare o sparisce la finestra cambia
   altezza, e ScrollTrigger ricalcolava ogni sezione pinnata a metà scroll (i "salti").
   Si ignora quel ridimensionamento; su PC non cambia nulla. Perché ignorarlo sia giusto, le altezze
   della pagina non devono dipendere dalla finestra: ci pensa js/viewport.js, che su touch fissa in pixel
   le unità d'altezza usate dal foglio di stile. */
if (isTouch) {
  ScrollTrigger.config({ ignoreMobileResize: true });
  /* Rete di sicurezza per la rotazione: con quel filtro ScrollTrigger può non rimisurare quando il telefono viene girato e
     poi rimesso com'era, e tutte le sezioni legate allo scroll restavano con le misure dell'altro verso. Se, a finestra
     ferma, la larghezza non è più quella dell'ultima misura, si rimisura. La sola altezza (barre del browser) non conta. */
  let measuredW = innerWidth, turnT = 0;
  ScrollTrigger.addEventListener('refresh', () => { measuredW = innerWidth; });
  addEventListener('resize', () => { clearTimeout(turnT); turnT = setTimeout(() => { if (innerWidth !== measuredW) ScrollTrigger.refresh(); }, 450); });
  /* Seconda rete di sicurezza: se, dopo l'ultima misura, la pagina cambia altezza per qualunque motivo (un carattere
     arrivato tardi, un browser che reimpagina per conto suo), le sezioni non stanno più dove ScrollTrigger le aveva
     misurate e le animazioni partirebbero prima o dopo il dovuto. Appena la pagina è ferma si rimisura; se si sta
     scorrendo ScrollTrigger aspetta da sé la fine del gesto. A pagina immutata non succede nulla. */
  let measuredH = 0, healT = 0;
  ScrollTrigger.addEventListener('refresh', () => { measuredH = document.documentElement.scrollHeight; });
  if ('ResizeObserver' in window) new ResizeObserver(() => {
    clearTimeout(healT);
    healT = setTimeout(() => { if (measuredH && document.documentElement.scrollHeight !== measuredH) ScrollTrigger.refresh(); }, 300);
  }).observe(document.body);
}

/* --- lingua (?lang=en forza la lingua, utile per i test) --- */
const params = new URLSearchParams(location.search);
window.__qaLogs = [];
addEventListener('error', (e) => window.__qaLogs.push(String(e.message)));
addEventListener('unhandledrejection', (e) => window.__qaLogs.push('rejection: ' + String(e.reason)));
applyLanguage(params.get('lang') === 'en' ? 'en' : params.get('lang') === 'it' ? 'it' : detectLanguage(), { silent: true });
initLanguageToggle();

/* --- scroll fluido --- */
const lenis = new Lenis({ lerp: 0.085, smoothWheel: !reduced, wheelMultiplier: 0.95, touchMultiplier: 1.3 });
lenis.on('scroll', ScrollTrigger.update);
gsap.ticker.add((time) => lenis.raf(time * 1000));
gsap.ticker.lagSmoothing(0);
/* Blocco dello scroll per menu e scheda progetto, SENZA spostare la pagina.
   Prima il body diventava position:fixed con top:-scrollY: window.scrollY e Lenis tornavano a 0,
   la pagina "misurava" un solo schermo e tutto ciò che dipende dallo scroll (topbar, sezioni
   pin/sticky, ScrollTrigger, observer) ricalcolava come in cima, poi di nuovo alla chiusura.
   Ora la pagina non si tocca: scrollY, scrollHeight e layout restano identici.
   - html.is-scroll-locked: overflow:hidden sul viewport (scrollbar-gutter:stable tiene il posto
     della barra) → blocca rotella, tastiera (Spazio, PagSu/Giù, frecce, Home/Fine) e trascinamento.
   - lenis.stop(): Lenis non muove più nulla e annulla (preventDefault) rotella/touch fuori dai
     contenitori [data-lenis-prevent] (menu-panel, pdialog-scroll), che scorrono nativamente.
   - guardia touchmove non passiva: iOS Safari (specie < 16) ignora overflow:hidden su html/body, e
     un gesto dentro un contenitore [data-lenis-prevent] che non scorre (o è a fine corsa) farebbe
     scorrere la pagina sotto. La guardia lascia passare solo i gesti che un contenitore scorrevole
     lì sotto può davvero eseguire in quella direzione. */
let lockCount = 0;
const SCROLLABLE = /(auto|scroll|overlay)/;
let touchY = 0, touchChain = [];
function scrollChain(node) {
  const chain = [];
  for (let el = node; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
    if (el.nodeType === 1 && SCROLLABLE.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 1) chain.push(el);
  }
  return chain;
}
function onLockTouchStart(e) {
  touchY = e.touches[0].clientY;
  touchChain = e.touches.length === 1 ? scrollChain(e.target) : [];
}
function onLockTouchMove(e) {
  if (e.touches.length > 1) return;                  /* pizzico (zoom): non si tocca */
  const y = e.touches[0].clientY, dy = y - touchY; touchY = y;
  if (!e.cancelable || dy === 0) return;
  /* dito in giù (dy>0) = il contenuto sale: serve scrollTop>0; dito in su: serve spazio sotto */
  const can = touchChain.some((el) => (dy > 0 ? el.scrollTop > 0 : el.scrollTop < el.scrollHeight - el.clientHeight - 1));
  if (!can) e.preventDefault();
}
function lockScroll() {
  if (lockCount++ > 0) return;
  document.documentElement.classList.add('is-scroll-locked');
  document.addEventListener('touchstart', onLockTouchStart, { passive: true });
  document.addEventListener('touchmove', onLockTouchMove, { passive: false });
  lenis.stop();
}
function unlockScroll() {
  if (lockCount === 0 || --lockCount > 0) return;
  document.documentElement.classList.remove('is-scroll-locked');
  document.removeEventListener('touchstart', onLockTouchStart);
  document.removeEventListener('touchmove', onLockTouchMove);
  touchChain = [];
  lenis.start();
}
function scrollToTarget(hash, { immediate = false } = {}) {
  if (!hash || hash === '#top') { lenis.scrollTo(0, { duration: 1.4, immediate }); return; }
  const el = document.getElementById(hash.slice(1)); if (!el) return;   /* per id: un frammento strano nell'indirizzo (#_=_) non è un selettore valido */
  const pinned = ['#experience', '#education', '#writing'].includes(hash);
  lenis.scrollTo(el, { offset: pinned ? 0 : -(matchMedia('(max-width: 860px), (max-height: 560px)').matches ? 78 : 12), duration: 1.5, immediate: immediate || reduced, force: immediate || reduced });
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]'); if (!a || a.hasAttribute('data-menu-link')) return;
  e.preventDefault();
  /* a menu aperto lo scroll è fermo: il nome in alto, che resta sopra il pannello, prima lo chiude */
  if (menu.isOpen?.()) { menu.go(a.getAttribute('href')); return; }
  menu.cancelNav?.();   /* una voce del menu appena scelta non deve portare altrove un attimo dopo */
  scrollToTarget(a.getAttribute('href'));
  const meta = a.getAttribute('href').length > 1 ? document.getElementById(a.getAttribute('href').slice(1)) : null;
  if (meta) { if (!meta.hasAttribute('tabindex')) meta.setAttribute('tabindex', '-1'); meta.focus({ preventScroll: true }); }
});

/* --- WebGL --- */
/* Se il browser non dà un contesto WebGL, la scena 3D di turno non parte ma il sito sì: resta tutto leggibile.
   (Prima un solo errore qui fermava l'avvio e la schermata iniziale non spariva più.) */
const prova = (crea) => { try { return crea(); } catch (e) { window.__qaLogs.push('3D non disponibile: ' + String((e && e.message) || e)); return null; } };
const field = prova(() => createField(document.getElementById('field')));
const heroCanvas = document.getElementById('avatar');
const avatar = prova(() => createAvatar(heroCanvas, { framing: 'hero' }));
const footerCanvas = document.getElementById('avatar-footer');
const footerAvatar = footerCanvas ? prova(() => createAvatar(footerCanvas, { framing: 'footer' })) : null;
const expSection = document.querySelector('[data-experience]');
const flight = expSection ? prova(() => createFlight({ canvas: expSection.querySelector('[data-flight-canvas]'), section: expSection, cards: [...expSection.querySelectorAll('.xcard')], progressBar: expSection.querySelector('[data-exp-progress]') })) : null;
const eduSection = document.querySelector('[data-education]');
const education = eduSection ? prova(() => createEducation({ canvas: eduSection.querySelector('[data-edu-canvas]') })) : null;
if (education) {
  const items = [...eduSection.querySelectorAll('.edu-item')], index = [...eduSection.querySelectorAll('[data-edu-index] li')];
  education.onStep((k) => {
    items.forEach((el, i) => el.classList.toggle('is-current', i === k));
    index.forEach((el, i) => { el.classList.toggle('is-current', i === k); el.classList.toggle('is-done', i < k); });
  });
}
const grid = document.querySelector('[data-projects-grid]');
const objects = grid ? prova(() => createProjectObjects({ canvas: grid.querySelector('[data-objects-canvas]'), grid, slots: grid.querySelectorAll('[data-object]') })) : null;

/* puntatore → avatar (solo quando la hero è in vista) */
let pointerOn = 0;
addEventListener('pointermove', (e) => {
  const W = document.documentElement.clientWidth || innerWidth, H = document.documentElement.clientHeight || innerHeight;
  const nx = (e.clientX / W) * 2 - 1, ny = (e.clientY / H) * 2 - 1;
  pointerOn = 1;
  avatar?.setPointer(nx, ny, 1);
  education?.setPointer(nx, ny);
  racing?.setPointer(nx);
  if (footerAvatar) { const r = footerCanvas.getBoundingClientRect(); footerAvatar.setPointer(((e.clientX - (r.left + r.width / 2)) / W) * 2.4, ((e.clientY - (r.top + r.height / 2)) / H) * 2.4, 1); }
}, { passive: true });
document.addEventListener('mouseleave', () => { avatar?.releasePointer(); footerAvatar?.releasePointer(); });
heroCanvas.addEventListener('click', () => avatar?.wave());
document.querySelector('[data-wave]')?.addEventListener('click', () => footerAvatar?.wave());
footerCanvas?.addEventListener('click', () => footerAvatar?.wave());

/* --- badge TKS: inclinazione col cursore, riflesso, giro al tocco --- */
const badge = document.querySelector('[data-badge]');
if (badge) {
  badge.addEventListener('pointermove', (e) => {
    const r = badge.getBoundingClientRect(), nx = (e.clientX - r.left) / r.width - 0.5, ny = (e.clientY - r.top) / r.height - 0.5;
    badge.style.setProperty('--ry', `${nx * 26}deg`); badge.style.setProperty('--rx', `${-ny * 22}deg`);
    badge.style.setProperty('--mx', `${(nx + 0.5) * 100}%`); badge.style.setProperty('--my', `${(ny + 0.5) * 100}%`);
  });
  badge.addEventListener('pointerleave', () => { badge.style.setProperty('--ry', '0deg'); badge.style.setProperty('--rx', '0deg'); });
}

/* --- moduli UI --- */
initGlass();
initButtons({ reduced });
const titles = initTitles();
const menu = initMenu({ onNavigate: scrollToTarget, lockScroll, unlockScroll });
const dialog = initProjectDialog({ objects, lockScroll, unlockScroll });
const fanEl = document.querySelector('[data-fan]');
const fan = fanEl ? createFan(fanEl, { lang: getLanguage(), gsap }) : null;
const signature = createSignature(document.querySelector('[data-signature]'), { gsap, speed: 2600 });
const scroll = initScroll({ field, gsap, ScrollTrigger, lenis, signature, flight, education });
const skills = createSkills({ ScrollTrigger, reduced });
const languages = createLanguages({ reduced, lang: getLanguage() });
const writingSection = document.querySelector('[data-writing]');
const medium = writingSection ? prova(() => createMedium({ section: writingSection, canvas: writingSection.querySelector('[data-writing-canvas]'), ScrollTrigger, reduced })) : null;
const tksSection = document.querySelector('[data-tks]');
if (tksSection) createVelocity({ section: tksSection });
const racingSection = document.querySelector('[data-racing]');
const racing = racingSection ? createRacing({ section: racingSection, canvas: racingSection.querySelector('[data-racing-canvas]'), reduced }) : null;

/* --- cambio lingua: aggiorna ciò che dipende dal testo --- */
onLanguageChange((lang) => {
  animateLanguageSwap();
  titles.refresh();
  fan?.relabel(lang);
  dialog.refresh();
  scroll.rebindStatement();
  menu.fit();
  skills?.refresh();
  languages?.refresh(lang);
  medium?.setLanguage(lang);
  racing?.refresh();
  /* i testi cambiano lunghezza: le scene che tengono in memoria le misure le rifanno */
  objects?.measure?.();
  flight?.measure?.();
});

/* --- visibilità: rendiamo solo ciò che si vede --- */
const visible = new Map();
const vio = new IntersectionObserver((entries) => entries.forEach((e) => visible.set(e.target, e.isIntersecting)), { rootMargin: '10% 0px' });
[document.querySelector('[data-hero]'), grid, racingSection, expSection, eduSection, writingSection, document.querySelector('[data-footer]')].forEach((el) => el && vio.observe(el));
const isVisible = (el) => visible.get(el) !== false;
const heroEl = document.querySelector('[data-hero]');
const footerEl = document.querySelector('[data-footer]');

/* Le animazioni CSS infinite (pallini che pulsano) si fermano nelle sezioni lontane dallo schermo: vedi .is-away nel CSS */
const awayIo = new IntersectionObserver((entries) => entries.forEach((e) => e.target.classList.toggle('is-away', !e.isIntersecting)), { rootMargin: '25% 0px' });
document.querySelectorAll('main > section, footer').forEach((el) => awayIo.observe(el));

/* --- ciclo unico --- */
/* interruttori della diagnosi (?diag): di norma sono tutti spenti e non costano nulla */
const off = { field: false, scenes: false };
let last = performance.now(), t = 0, due = 0;
const STEP = 1000 / 60;
function loop(now) {
  requestAnimationFrame(loop);
  /* Sugli schermi a 120 o 144 Hz (iPhone e iPad Pro, MacBook Pro, monitor veloci) il ciclo girerebbe due volte
     e più al secondo del necessario, e con lui tutte le scene 3D: qui si lavora al più 60 volte al secondo.
     Lo scroll e i testi non passano da qui (li muove il ticker di GSAP) e restano alla cadenza dello schermo.
     Si esce prima di aggiornare `last`: il tempo saltato si somma nel dt del giro dopo, niente rallenta. */
  if (now + 1 < due) return;
  due = Math.max(due + STEP, now - STEP * 0.5);
  /* mai negativo: se l'avvio è lento il primo fotogramma può avere un orario precedente a `last`,
     e un tempo negativo mandava in tilt le animazioni (la testa dell'avatar partiva ruotando a caso) */
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
  t += dt;
  /* a menu aperto la pagina sta sotto il pannello: le scene si fermano, il menu resta fluido */
  if (menu.isCovering?.()) return;
  if (!off.field) field?.frame(now);
  if (off.scenes) return;
  const heroOn = isVisible(heroEl);
  if (heroOn) scroll.marqueeFrame(dt, lenis.velocity || 0);
  /* da 0.86 in poi il quadro con l'avatar è già uscito dall'alto (vedi updateHero in scroll.js): non c'è nulla da disegnare */
  if (avatar && heroOn && scroll.heroProgress() < 0.87) { avatar.setOrbiterVisible(scroll.heroProgress() < 0.1); avatar.frame(now, dt); }
  /* la scheda di dettaglio può essere aperta ovunque: il suo oggetto si disegna per primo, poi la griglia se si vede */
  if (objects?.hasDialog()) objects.frameDialog(now, dt, t);
  if (objects && isVisible(grid)) objects.frameGrid(now, dt, t);
  /* a scheda aperta la pagina sta sotto un velo scuro e sfocato: le altre scene restano ferme sull'ultimo fotogramma.
     La griglia no: divide la tela con l'oggetto della scheda, che la ripulisce a ogni giro, e va ridisegnata */
  if (dialog.isOpen()) return;
  if (flight && isVisible(expSection)) flight.frame(now, dt);
  fan?.frame(now);
  if (education && isVisible(eduSection)) education.frame(now, dt);
  if (footerAvatar && isVisible(footerEl)) footerAvatar.frame(now, dt);
  if (medium && isVisible(writingSection)) medium.frame(now, dt);
  if (racing && isVisible(racingSection)) racing.frame(now, dt);
}
requestAnimationFrame(loop);

/* --- avvio --- */
const boot = document.querySelector('[data-boot]');
const bar = boot?.querySelector('.boot-bar i');
const bootSign = boot ? createSignature(boot.querySelector('[data-boot-sign]'), { gsap, speed: reduced ? 100000 : 2200, relief: true }) : null;
bar?.style.setProperty('--p', 0.15);
bootSign?.play();
const started = performance.now();
Promise.all([Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1800))]), new Promise((r) => setTimeout(r, 300))]).then(() => {
  bar?.style.setProperty('--p', 1);
  medium?.invalidate();   /* i font sono arrivati: lo schermo del portatile si ridisegna */
  const minimum = reduced ? 300 : (bootSign ? bootSign.duration * 1000 + 250 : 800);
  const wait = Math.max(0, minimum - (performance.now() - started));
  setTimeout(() => {
    boot?.classList.add('is-done');
    boot?.setAttribute('aria-hidden', 'true');
    /* finita la dissolvenza esce dal layout: un overlay fixed a tutto schermo
       è proprio ciò che Safari 26 usa per colorare le sue barre */
    setTimeout(() => { if (boot) boot.hidden = true; }, 700);
    ScrollTrigger.refresh();
    /* un link diretto a una sezione (…/#contact) ci arriva dopo l'apertura */
    if (location.hash.length > 1) scrollToTarget(location.hash, { immediate: true });
    if (!reduced) setTimeout(() => avatar?.wave(), 450);
    riscalda();
  }, wait);
});
/* --- riscaldamento: le scene 3D più in basso preparano shader e texture adesso, a pagina ferma, una per volta
       nei momenti liberi. Prima lo facevano al primo ingresso in vista, cioè durante lo scroll: lo scatto si vedeva lì. --- */
function riscalda() {
  const coda = [
    () => objects?.warm?.(),
    () => racing?.frame(performance.now(), 0),
    () => education?.frame(performance.now(), 0),
    () => medium?.frame(performance.now(), 0),
    () => flight?.frame(performance.now(), 0),
    () => footerAvatar?.frame(performance.now(), 0)
  ];
  const quandoLibero = window.requestIdleCallback ? (f) => requestIdleCallback(f, { timeout: 1500 }) : (f) => setTimeout(f, 350);
  const avanti = () => { const passo = coda.shift(); if (!passo) return; try { passo(); } catch (_) { /* una scena che non parte non ferma le altre */ } quandoLibero(avanti); };
  setTimeout(avanti, 1800);
}
/* le foto compaiono in dissolvenza quando sono pronte */
document.querySelectorAll('img').forEach((img) => {
  if (img.complete) return;
  img.classList.add('is-loading');
  const pronta = () => img.classList.remove('is-loading');
  img.addEventListener('load', pronta, { once: true }); img.addEventListener('error', pronta, { once: true });
});
addEventListener('load', () => ScrollTrigger.refresh());

window.AG = { field, avatar, footerAvatar, objects, flight, education, fan, lenis, scroll, menu, dialog, racing };
/* Diagnosi delle prestazioni: con ?diag in fondo all'indirizzo compare un pannello che misura i fotogrammi al
   secondo e permette di spegnere uno strato alla volta. ?nome=semplice accende solo il nome senza finestra. */
if (params.get('nome') === 'semplice') document.documentElement.classList.add('lk-plain');
if (params.has('diag')) import('./diag.js').then((m) => m.initDiag({ lenis, off })).catch(() => {});
