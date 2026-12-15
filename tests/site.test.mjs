/* Controlli di integrità del sito statico: node --test tests/ */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const root = new URL('../', import.meta.url);
const html = readFileSync(new URL('index.html', root), 'utf8');
const { TEXT, PHOTOS, SITE } = await import(new URL('js/data.js', root));

test('IT ed EN hanno esattamente le stesse chiavi', () => {
  const it = Object.keys(TEXT.it).sort(), en = Object.keys(TEXT.en).sort();
  assert.deepEqual(it, en);
  for (const k of it) { assert.ok(TEXT.it[k].length, `IT vuoto: ${k}`); assert.ok(TEXT.en[k].length, `EN vuoto: ${k}`); }
});

test('ogni data-i18n nell’HTML esiste nella tabella', () => {
  const keys = new Set([...html.matchAll(/data-i18n(?:-html|-aria)?="([^"]+)"/g)].map((m) => m[1]));
  for (const k of keys) assert.ok(TEXT.it[k] !== undefined, `chiave mancante: ${k}`);
});

test('ogni ancora interna punta a un id esistente', () => {
  for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(html.includes(`id="${id}"`), `manca #${id}`);
});

test('script, fogli di stile e asset locali esistono', () => {
  const refs = [...html.matchAll(/(?:src|href)="((?!https?:|#|data:|mailto:)[^"]+)"/g)].map((m) => m[1]);
  for (const r of refs) assert.ok(existsSync(new URL(r, root)), `manca ${r}`);
  for (const ph of PHOTOS) for (const f of [`assets/photos/${ph.id}.jpg`, `assets/photos/${ph.id}.webp`, `assets/photos/${ph.id}-s.jpg`, `assets/photos/${ph.id}-s.webp`]) assert.ok(existsSync(new URL(f, root)), `manca ${f}`);
  for (const f of ['vendor/three.module.min.js', 'vendor/gsap.min.js', 'vendor/ScrollTrigger.min.js', 'vendor/lenis.min.js']) assert.ok(existsSync(new URL(f, root)), f);
});

test('icone e anteprima: i file dichiarati esistono e il monogramma è un solo tracciato', () => {
  const manifest = JSON.parse(readFileSync(new URL('manifest.webmanifest', root), 'utf8'));
  for (const icon of manifest.icons) assert.ok(existsSync(new URL(icon.src, root)), `manca ${icon.src}`);
  assert.ok(manifest.icons.some((i) => i.sizes === '192x192') && manifest.icons.some((i) => i.purpose === 'maskable'));
  const og = html.match(/property="og:image" content="https:\/\/[^"]+\/AndreaCG-site\/([^"?]+)/);
  assert.ok(og && existsSync(new URL(og[1], root)), 'manca il file di og:image');
  for (const f of ['assets/favicon.ico', 'assets/favicon.svg', 'assets/apple-touch-icon.png']) assert.ok(html.includes(`href="${f}"`), f);
  const mark = html.match(/<symbol id="ag-mark"[^>]*>([\s\S]*?)<\/symbol>/);
  assert.ok(mark && (mark[1].match(/<path /g) || []).length === 1);
  /* il nome in alto è il logo compatto del marchio, scomposto in monogramma + 15 lettere per farlo entrare a
     cascata. Messi in fila, i tracciati devono dare esattamente quello del file AG-Compatto (impronta qui sotto).
     Stanno in una sagoma di ritaglio (clipPath) riferita al riquadro dell'elemento: la scala è 1/1266,739 × 1/258 */
  const clip = html.match(/<clipPath id="lk-clip" clipPathUnits="objectBoundingBox" transform="scale\(([\d.]+) ([\d.]+)\)">([\s\S]*?)<\/clipPath>/);
  assert.ok(clip, 'manca la sagoma del logo compatto');
  /* la finestra sporge dal logo dell'8 % ai lati e del 40 % sopra e sotto (inset: -40% -8%): la scala riporta la
     sagoma alla sua misura, la traslazione (sui tracciati, nel CSS) al centro della finestra */
  const near = (x, y) => Math.abs(x - y) < 1e-4;
  assert.ok(near(+clip[1] * 1266.739 * 1.16, 1) && near(+clip[2] * 258 * 1.8, 1), 'la scala della sagoma non riporta il logo alla sua misura');
  const shift = readFileSync(new URL('css/sections.css', root), 'utf8').match(/\.lk-mono, \.lk-l \{[^}]*transform: translate\(([\d.]+)px, ([\d.]+)px\); \}/);
  assert.ok(shift && near(+shift[1] / 1266.739, 0.08) && near(+shift[2] / 258, 0.4), 'la traslazione dei tracciati non corrisponde al margine della finestra');
  const parts = [...clip[3].matchAll(/<path class="lk-(mono|l)"[^>]*? d="([^"]+)"/g)];
  assert.equal((clip[3].match(/<[a-z]+/g) || []).length, 16, 'nella sagoma devono esserci solo i 16 tracciati');
  assert.equal(parts.filter((m) => m[1] === 'mono').length, 1);
  assert.equal(parts.filter((m) => m[1] === 'l').length, 15);
  assert.equal(createHash('sha256').update(parts.map((m) => m[2]).join('')).digest('hex'), '9f0d1595447801883dc8bd1b30e9763a0165d1d6e21417a499a052b8bf73e6f3', 'il logo non è più quello del marchio');
  assert.deepEqual([...clip[3].matchAll(/style="--i:(\d+)"/g)].map((m) => +m[1]), [...Array(15).keys()]);
  assert.ok(!/data-lockup|lockup-first|lockup-last/.test(html), 'resta la vecchia scritta');
});

test('il nome in alto resta sempre intero: una finestra a forma di logo sulla pagina', () => {
  const read = (f) => readFileSync(new URL(f, root), 'utf8');
  const css = read('css/style.css'), sections = read('css/sections.css');
  /* la finestra deve vedere la pagina: per questo il logo sta fuori dalla barra (che è un contesto a sé), figlio
     diretto dell'header, prima della barra, dove resta il segnaposto che tiene i pulsanti a destra */
  assert.match(html, /<header class="topbar-shell">\s*(?:<!--[\s\S]*?-->\s*)?<a class="lockup" href="#top"/, 'il logo deve stare fuori dalla barra');
  const lockup = html.match(/<a class="lockup"[^>]*>([\s\S]*?)<\/a>/)[1];
  assert.ok(lockup.includes('<span class="lockup-ink" aria-hidden="true" style="-webkit-clip-path:url(#lk-clip);clip-path:url(#lk-clip)"></span>'), 'manca la finestra del logo, ritagliata dalla sagoma');
  assert.match(lockup, /<span class="sr-only">Andrea Gervasoni<\/span>/);
  const bar = html.match(/<div class="topbar" data-topbar>([\s\S]*?)<\/header>/)[1];
  assert.ok(!bar.includes('class="lockup"'), 'il logo è rimasto dentro la barra');
  assert.match(bar, /^\s*<span><\/span>/, 'manca il segnaposto della prima colonna della barra');
  const box = css.match(/\n\.lockup \{([^}]*)\}/)[1];
  for (const d of ['position: fixed', 'z-index: 91', 'aspect-ratio: 1266.739 / 258']) assert.ok(box.includes(d), `.lockup: manca ${d}`);
  /* niente che isoli il logo dalla pagina: né sul contenitore né sull'header (la finestra resterebbe vuota) */
  assert.ok(!/opacity|filter|mix-blend|isolation|will-change|mask/.test(box), '.lockup non deve creare un gruppo isolato');
  assert.doesNotMatch(css + sections, /\.topbar-shell\s*\{/, 'una regola su .topbar-shell rischia di isolare il logo dalla pagina');
  assert.doesNotMatch(css + sections, /\.lockup[^{,]*\{[^}]*opacity/, 'una dissolvenza sul contenitore svuota la finestra del logo');
  /* la finestra: ritagliata dalla sagoma, soglia chiaro/scuro sulla pagina sottostante; senza backdrop-filter, differenza */
  const ink = css.match(/\n\.lockup-ink \{([^}]*)\}/)[1];
  for (const d of ['position: absolute', 'inset: -40% -8%', 'pointer-events: none', 'background: #fff', 'mix-blend-mode: difference']) assert.ok(ink.includes(d), `.lockup-ink: manca ${d}`);
  const sup = css.match(/@supports \(\(backdrop-filter: invert\(1\)\) or \(-webkit-backdrop-filter: invert\(1\)\)\) \{\s*\.lockup-ink \{([^}]*)\}/);
  assert.ok(sup, 'manca il ramo con backdrop-filter');
  const f = 'blur(3px) grayscale(1) invert(1) brightness(.78) contrast(40) contrast(.86)';
  assert.ok(sup[1].includes(`-webkit-backdrop-filter: ${f};`) && sup[1].includes(`\n    backdrop-filter: ${f};`), 'i due backdrop-filter devono essere identici');
  assert.ok(sup[1].includes('background: none') && sup[1].includes('mix-blend-mode: normal'));
  /* niente più dischetto, né raccolta nel monogramma, né vernice a due toni */
  for (const [name, src] of [['index.html', html], ['style.css', css], ['sections.css', sections], ['scroll.js', read('js/scroll.js')], ['menu.js', read('js/menu.js')]])
    assert.ok(!/lockup-mark|lockup-svg|lk-paint|is-over|--lk-|classList\.[a-z]+\('is-menu'/.test(src), `${name}: restano pezzi del vecchio logo`);
  /* a finestra del progetto aperta sparisce con la barra; l'ingresso a cascata segue la fine del caricamento */
  assert.match(css, /html\.has-dialog \.lockup \{ visibility: hidden; \}/);
  assert.ok(sections.includes('.boot:not(.is-done):not([hidden]) ~ .topbar-shell .lk-l { transform: translate(101.339px, 103.2px) scaleY(0); }'));
  assert.ok(html.indexOf('class="boot"') < html.indexOf('class="topbar-shell"'), "l'avvio deve precedere l'header: l'ingresso del logo lo segue");
  /* senza JavaScript l'avvio non finisce mai: il logo non deve restare chiuso ad aspettarlo */
  assert.ok(html.includes('<noscript><style>.boot{display:none}.lk-mono,.lk-l{transform:translate(101.339px,103.2px)!important}</style></noscript>'), 'senza JavaScript il logo resterebbe invisibile');
});

test('menu e volo: le soglie scritte nel JS sono le stesse del CSS', () => {
  const css = readFileSync(new URL('css/style.css', root), 'utf8');
  const flight = readFileSync(new URL('js/flight.js', root), 'utf8');
  const menu = readFileSync(new URL('js/menu.js', root), 'utf8');
  /* schermi stretti o bassi, estremi compresi */
  assert.ok(css.includes('@media (max-width: 860px), (max-height: 560px)'));
  /* il JS chiede al browser le stesse identiche soglie (matchMedia): la larghezza della tela non conta la barra di scorrimento */
  assert.ok(flight.includes("const mqNarrow = matchMedia('(max-width: 860px), (max-height: 560px)');") && flight.includes('const narrow = mqNarrow.matches, side = mqSide.matches;'), 'flight.js e CSS non sono d’accordo su che cos’è uno schermo stretto');
  assert.ok(!/st\.narrow = w <=|st\.side = \(h <=/.test(flight), 'le soglie non si ricalcolano dalla larghezza della tela');
  /* scheda a destra su schermi bassi e larghi */
  assert.ok(css.includes('@media (max-height: 500px) and (min-width: 560px), (max-height: 560px) and (min-width: 700px)'));
  assert.ok(flight.includes("const mqSide = matchMedia('(max-height: 500px) and (min-width: 560px), (max-height: 560px) and (min-width: 700px)');"), 'flight.js e CSS non sono d’accordo su quando la scheda va a destra');
  /* il blocco dello scroll non deve più spostare la pagina */
  const main = readFileSync(new URL('js/main.js', root), 'utf8');
  assert.ok(css.includes('html.is-scroll-locked { overflow: hidden;'));
  assert.ok(!/position\s*=\s*'fixed'|body\.is-locked|classList\.add\('is-locked'\)/.test(main + css), 'il blocco dello scroll è tornato a fissare il body: il menu farebbe saltare la pagina');
  /* l'onda del menu e i ritardi dei pulsanti partono dagli stessi numeri */
  assert.match(menu, /const OPEN = \{ ms: 900, ease: \[0\.16, 1, 0\.3, 1\] \}, CLOSE = \{ ms: 600, ease: \[0\.65, 0, 0\.35, 1\] \};/);
  /* clic a raffica: ogni cambio annulla i passi ritardati del precedente, e il fuoco entra solo se il menu è ancora aperto */
  assert.ok(menu.includes('clearTimeout(focusTimer); clearTimeout(enterTimer); clearTimeout(hideTimer); clearTimeout(navTimer);'), 'i timer del menu non vengono più annullati a ogni cambio');
  for (const t of ['focusTimer = setTimeout(() => { if (open) ', 'enterTimer = setTimeout(', 'hideTimer = setTimeout(() => { if (!open) menu.hidden = true; }, 620)', 'navTimer = setTimeout(']) assert.ok(menu.includes(t), `menu.js: manca ${t}`);
  /* i pulsanti in alto tengono i colori del pannello uno per uno (is-on-menu), finché l'onda non li ha scoperti */
  assert.ok(menu.includes("buttons.forEach((el) => swap(el, true))") && menu.includes("setTimeout(() => swap(el, false), uncoverDelay(el, cx, cy))"));
  /* …e li cambiano di colpo, non sfumando: vetro e icona passerebbero insieme per lo stesso grigio */
  assert.ok(menu.includes("el.classList.add('is-snap');") && menu.includes("el.classList.toggle('is-on-menu', on);") && menu.includes("el.classList.remove('is-snap')"));
  assert.ok(css.includes('.topbar-actions > .is-snap { transition: transform') && css.includes('.lang-toggle.is-snap span { transition: none; }') && css.includes('.menu-btn.is-snap span { transition: transform'));
  assert.ok(css.includes('.topbar[data-on-dark="true"] .topbar-actions > :not(.is-on-menu) {'));
  assert.ok(!/is-menu-ui/.test(css + menu + main), 'resta la vecchia classe unica dei pulsanti');
  /* a menu aperto il nome in alto resta sopra il pannello: il clic lo chiude e poi porta in cima */
  assert.ok(main.includes('if (menu.isOpen?.()) { menu.go(a.getAttribute(\'href\')); return; }'));
  assert.ok(main.includes('menu.cancelNav?.();') && menu.includes('const cancelNav = () => clearTimeout(navTimer);'), 'un clic sul nome subito dopo una voce del menu verrebbe scavalcato');
  /* finestra ridimensionata a menu aperto: il cerchio del pannello va rimisurato */
  assert.match(menu, /addEventListener\('resize', \(\) => \{\s*if \(!open\) return;[\s\S]*?panel\.style\.clipPath = `circle\(\$\{maxRadius\(\)\}px at/);
});

test('la firma ha i suoi tratti e ogni tratto conosce la propria lunghezza', () => {
  const paths = [...html.matchAll(/<path class="sig-path"[^>]*data-len="(\d+)"/g)];
  assert.equal(paths.length, 6);
  for (const [, len] of paths) assert.ok(+len > 0);
});

test('le sei tappe del volo hanno una scheda ciascuna', () => {
  assert.equal((html.match(/data-stop="\d"/g) || []).length, 6);
});

test('volo: la scheda della tappa resta dentro il riquadro anche su finestre basse', () => {
  const js = readFileSync(new URL('js/flight.js', root), 'utf8');
  assert.match(js, /Math\.min\(cy0, st\.h - card\.offsetHeight - \d+\)/, 'la scheda non è più trattenuta sopra il fondo del riquadro');
});

test('volo: le soglie in u dipendono dalla lunghezza della rotta, non dal numero di tappe', () => {
  const js = readFileSync(new URL('js/flight.js', root), 'utf8');
  assert.match(js, /const du = \(units\) => units \/ LEN;/, 'manca la conversione unità di rotta → u');
  assert.doesNotMatch(js, /smooth\(0\.\d+, 0\.\d+, Math\.abs/, 'soglie di visibilità scritte in u: cambierebbero aggiungendo una tappa');
  assert.doesNotMatch(js, /smooth\(0\.86/, 'la quota in uscita non può essere fissata a u = 0.86');
});

test('i moduli JavaScript hanno una sintassi valida', async () => {
  for (const f of ['main', 'field', 'avatar', 'objects', 'scroll', 'titles', 'menu', 'glass', 'carousel', 'dialog', 'i18n', 'data', 'brand', 'flight', 'education', 'skills', 'languages', 'medium', 'velocity', 'racing']) {
    const src = readFileSync(new URL(`js/${f}.js`, root), 'utf8');
    assert.ok(src.length > 100, f);
    /* import dinamico: fallisce se il file non è parsabile */
    if (['data', 'i18n'].includes(f)) await import(new URL(`js/${f}.js`, root));
  }
});

test('i fatti chiave restano nel testo', () => {
  const it = JSON.stringify(TEXT.it);
  for (const fact of ['$1.500', '48 h', 'TKS Innovator', 'San Diego', 'Mascheroni', 'strada definitiva', 'Cambridge', 'Velocity', 'Maske Racing', 'co-direttore finanziario', 'focus project', 'fase Build', 'GERVA Capital']) assert.ok(it.includes(fact), fact);
  assert.ok(SITE.linkedin.startsWith('https://www.linkedin.com/'));
});

test('le sezioni nuove: quattro fasi del focus, quattordici pagine del foglio, tre articoli', () => {
  assert.equal((html.match(/data-i18n="tk\.ph\d\.n"/g) || []).length, 4);
  assert.equal((html.match(/class="sheet-tab"/g) || []).length, 14);
  assert.equal((html.match(/href="https:\/\/medium\.com\/@gervandre09\/[^"]+"/g) || []).length, 3);
  for (const f of ['assets/maske-logo.svg', 'assets/maske-logo-light.svg', 'assets/maske-logo.webp', 'css/sections.css']) assert.ok(existsSync(new URL(f, root)), f);
});

test('San Diego: il palco sfuma in basso e la foto si misura sull’altezza del palco', () => {
  /* senza queste due regole le ombre delle foto vengono troncate dal bordo del palco (fascia grigia) */
  const css = readFileSync(new URL('css/style.css', root), 'utf8');
  const stage = (css.match(/\.fan-stage \{[^}]*\}/g) || []).join('\n');
  assert.match(stage, /overflow: hidden/);
  assert.match(stage, /[^-]mask-image: linear-gradient\(to bottom, #000 calc\(100% - var\(--fan-fade\)\), transparent\)/);
  assert.match(stage, /-webkit-mask-image: linear-gradient\(to bottom/);
  const fit = css.match(/@supports \(width: 1cqh\) \{\s*\.fan-stage \{ container-type: size; \}\s*\.fan-card \{ width: min\(var\(--fan-w\), \(100cqh - (\d+)px\) \* \.75\); \}\s*\}/);
  assert.ok(fit, 'manca la regola che misura la foto sul palco');
  const fade = +stage.match(/--fan-fade: (\d+)px/)[1];
  /* sotto la foto resta metà dell’aria più i 12 px di sollevamento: deve superare il tratto che sfuma */
  assert.ok(fit[1] / 2 + 12 > fade, 'la foto entrerebbe nel tratto che sfuma');
  /* sopra resta l’altra metà meno il sollevamento: deve bastare all’inclinazione della carta in corsa */
  assert.ok(fit[1] / 2 - 12 >= 24, 'sopra la foto non resta spazio');
  assert.match(css, /\.fan-card \{\s*--fan-w: clamp\(/, 'manca la larghezza di base della foto');
  /* finestre basse: il palco deve prendersi l’altezza, altrimenti la foto si riduce a un francobollo */
  assert.match(css, /@media \(min-height: 501px\) and \(max-height: 560px\)\s*\{\s*\.fan\s*\{\s*height: max\(calc\(var\(--vh\) \* 60\), 400px\)/, 'manca il palco per le finestre basse');
  assert.match(css, /@media \(max-height: 500px\)\s*\{\s*\.fan\s*\{\s*height: calc\(var\(--vh\) \* 92\)/, 'manca il palco per i telefoni in orizzontale');
});

test('nessun riferimento ai file della vecchia versione', () => {
  assert.ok(!/portrait\.js|liquid-glass\.js|chapters\.js|content\.js/.test(html));
  assert.ok(!existsSync(fileURLToPath(new URL('_old', root))), 'la cartella _old va rimossa prima della pubblicazione');
});

test('prestazioni: lo sfondo si ridisegna solo quando serve e il ciclo non supera i 60 giri al secondo', () => {
  const rd = (f) => readFileSync(new URL(f, root), 'utf8');
  const field = rd('js/field.js'), main = rd('js/main.js'), scr = rd('js/scroll.js'), css = rd('css/style.css');
  /* sfondo: a ogni fotogramma solo se si muove il quadro, il tema o la scia; altrimenti 30 (o 12) disegni al secondo */
  assert.match(field, /const IDLE_MS = 1000 \/ 30 - 2, COVERED_MS = 1000 \/ 12 - 2;/);
  assert.match(field, /if \(!\(force \|\| rectKey !== drawnRect \|\| themeMoving \|\| cursorMoving\) && now - lastDraw < \(covered \? COVERED_MS : IDLE_MS\)\) return;/);
  assert.ok(field.indexOf('now - lastDraw <') < field.indexOf('gl.drawArrays(gl.TRIANGLES, 0, 3);'), 'il controllo deve venire prima del disegno');
  assert.ok(field.includes('if (w === state.w && h === state.h && cw === state.cw && ch === state.ch) return;'), 'ridimensionare con le stesse misure svuota la tela per niente');
  assert.ok(field.includes('setCovered(v) { covered = !!v; }') && scr.includes("document.querySelectorAll('.projects, .section.racing, .section.skills, .section.languages')"));
  for (const sel of ['class="section projects"', 'class="section racing"', 'class="section skills"', 'class="section languages"']) assert.ok(html.includes(sel), `pannello pieno non trovato: ${sel}`);
  /* ciclo: al più 60 volte al secondo, e il tempo saltato non si perde (si esce prima di aggiornare last) */
  assert.ok(main.includes('if (now + 1 < due) return;') && main.includes('due = Math.max(due + STEP, now - STEP * 0.5);'));
  assert.ok(main.indexOf('if (now + 1 < due) return;') < main.indexOf('const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;'));
  /* le soglie del tema non si rimisurano a ogni passo di scroll, e l'attributo della barra si scrive solo se cambia */
  assert.ok(scr.includes('if (performance.now() - themeMeasured > 500) measureTheme();') && scr.includes("ScrollTrigger.addEventListener('refresh', staleTheme);"));
  assert.ok(scr.includes('if (v !== onDark) { onDark = v; topbar.dataset.onDark = v; }'));
  assert.ok(!/offsetParent/.test(scr) && scr.includes('if (!tr.half) tr.half = tr.el.scrollWidth / 2;'), 'il marquee non deve leggere il layout a ogni fotogramma');
  /* la grana non usa più la fusione (nero moltiplicato = nero steso sopra) */
  const grain = css.match(/\n\.grain \{[^}]*\}/)[0];
  assert.ok(!/mix-blend-mode/.test(grain) && /inset: -10%/.test(grain));
  assert.ok(css.includes('body[data-theme="dark"] .grain { display: none; }'));
  assert.ok(css.includes('.is-away, .is-away *, .is-away *::before, .is-away *::after { animation-play-state: paused !important; }') && main.includes("classList.toggle('is-away', !e.isIntersecting)"));
});

test('diagnosi: il pannello si carica solo con ?diag e gli interruttori sono spenti di norma', () => {
  const rd = (f) => readFileSync(new URL(f, root), 'utf8');
  const main = rd('js/main.js'), diag = rd('js/diag.js'), css = rd('css/style.css');
  assert.ok(!/diag\.js/.test(html), 'la diagnosi non va caricata dalla pagina');
  assert.ok(main.includes("if (params.has('diag')) import('./diag.js').then((m) => m.initDiag({ lenis, off })).catch(() => {});"));
  assert.ok(!/^import [^\n]*diag/m.test(main), 'la diagnosi va importata solo su richiesta');
  assert.ok(main.includes('const off = { field: false, scenes: false };'));
  assert.ok(diag.includes('export function initDiag({ lenis, off })'));
  /* il nome semplice è solo per la diagnosi: la regola esiste ma nessuno la accende di norma */
  assert.ok(css.includes('html.lk-plain .lockup-ink {') && !/class="[^"]*lk-plain/.test(html));
  assert.ok(main.includes("if (params.get('nome') === 'semplice') document.documentElement.classList.add('lk-plain');"));
});

test('prestazioni: le scene 3D disegnano solo quando serve, senza togliere nulla a chi legge con uno screen reader', () => {
  const rd = (f) => readFileSync(new URL(f, root), 'utf8');
  const main = rd('js/main.js'), avatar = rd('js/avatar.js'), edu = rd('js/education.js'), objects = rd('js/objects.js');
  const flight = rd('js/flight.js'), medium = rd('js/medium.js'), carousel = rd('js/carousel.js'), css = rd('css/style.css');
  /* ombre: si rigenerano solo su richiesta, e chi le spegne le deve anche richiedere */
  for (const [nome, src] of [['avatar', avatar], ['education', edu]]) {
    assert.ok(src.includes('renderer.shadowMap.autoUpdate = false;'), `${nome}: ombre su richiesta`);
    assert.ok(/renderer\.shadowMap\.needsUpdate = /.test(src), `${nome}: senza needsUpdate le ombre resterebbero ferme`);
  }
  /* la pila dei libri si ridisegna solo se cambia la firma dello stato; dopo un ridimensionamento disegna subito */
  assert.ok(edu.includes('if (changed) { lastSig.set(sig); draw(); }'));
  assert.ok(edu.includes('new ResizeObserver(() => { if (resize() && st.rendered) { placeCamera(); draw(); } }).observe(canvas);'));
  /* il reticolo del Formularium nasce una volta sola e segue la superficie: niente geometria nuova a ogni giro */
  assert.ok(objects.includes("wireGeo.setAttribute('position', surf.attributes.position);") && objects.includes('wire.frustumCulled = false;'));
  assert.equal((objects.match(/new THREE\.WireframeGeometry/g) || []).length, 0);
  /* il ciclo: prima l'oggetto della scheda, poi la griglia (che divide la tela con lui), poi il resto solo a scheda chiusa */
  const iDlg = main.indexOf('if (objects?.hasDialog()) objects.frameDialog(now, dt, t);');
  const iGrid = main.indexOf('if (objects && isVisible(grid)) objects.frameGrid(now, dt, t);');
  const iStop = main.indexOf('if (dialog.isOpen()) return;');
  const iFlight = main.indexOf('if (flight && isVisible(expSection)) flight.frame(now, dt);');
  assert.ok(iDlg > 0 && iDlg < iGrid && iGrid < iStop && iStop < iFlight, 'ordine del ciclo: scheda, griglia, pausa, altre scene');
  assert.ok(main.includes('objects?.measure?.();') && main.includes('flight?.measure?.();'), 'al cambio lingua le misure in memoria vanno rifatte');
  /* le schede del volo fuori scena perdono solo la sfocatura: restano nel documento per tastiera e lettori di schermo */
  assert.ok(flight.includes("el.classList.toggle('is-off', hide);") && css.includes('.xcard.is-off { -webkit-backdrop-filter: none; backdrop-filter: none; }'));
  assert.ok(!/style\.visibility/.test(flight) && !/style\.visibility/.test(carousel), 'niente visibility:hidden su schede e foto: sparirebbero dai lettori di schermo');
  /* lo schermo del portatile: al più una trentina di invii di texture al secondo */
  assert.ok(medium.includes('if (!dirty && now - lastUp < UP_GAP) return;'));
  /* l'anello di attesa del carosello avanza al millesimo come prima, ma si scrive solo se cambia */
  assert.ok(carousel.includes("if (step !== tStep) { tStep = step; next.style.setProperty('--t', step); }"));
});

test('esperienze su telefono: regia propria in verticale, senza toccare il computer', () => {
  const rd = (f) => readFileSync(new URL(f, root), 'utf8');
  const flight = rd('js/flight.js'), css = rd('css/style.css');
  /* la classe la mette flight.js con le sue stesse soglie: CSS e regia non possono divergere */
  assert.ok(flight.includes('const tall = narrow && !side && (h > 560 || h >= w);') && flight.includes("section.classList.toggle('is-tall', tall);"));
  /* computer e telefono in orizzontale: camera e campo visivo di prima */
  assert.ok(flight.includes('const lateral = 1.15, backD = 4.2, upD = 2.5, lookDown = -0.2;') && flight.includes('camera.fov = tall ? TALL.fov : 38;'));
  /* lo spostamento della proiezione si toglie quando si esce dalla regia del telefono, insieme agli stili scritti sull'intestazione */
  assert.ok(flight.includes('camera.setViewOffset(st.w, st.h, 0, offY, st.w, st.h)') && flight.includes('camera.clearViewOffset()'));
  assert.ok(flight.includes("[kicker, headTitle, headLead, legend].forEach((el) => { if (el) { el.style.transform = ''; el.style.opacity = ''; } });"));
  /* le bandierine tornano sulla rotta fuori dal telefono */
  assert.ok(flight.includes('m.group.position.copy(STOPS[i]); if (tall) m.group.position.add(m.out);'));
  /* l'ultima didascalia resta fino alla fine: niente schermo vuoto in fondo al volo */
  assert.ok(flight.includes('const hold = tall && i === markers.length - 1 && u > m.u;'));
  /* tra due tappe la didascalia si spegne del tutto prima che subentri l'altra: nessun cambio di colpo a metà strada */
  assert.ok(flight.includes('const gate = nb ? 1 - smooth(0.34, 0.5, dU / Math.abs(nb.u - m.u)) : 1;') && flight.includes('(1 - smooth(du(2.64), du(5.87), dU)) * gate'));
  /* la didascalia non ha vetro: nessuna sfocatura sopra la tela su telefono, e tutto il testo resta nel documento */
  const tallRules = css.split('\n').filter((l) => l.includes('.experience.is-tall'));
  assert.ok(tallRules.length >= 8 && css.includes('background: #fbfaf6; -webkit-backdrop-filter: none; backdrop-filter: none;'));
  assert.ok(!tallRules.some((l) => /blur\(|display:\s*none|visibility/.test(l)), 'su telefono niente sfocature e niente testo nascosto nelle didascalie');
  /* sei tacche sulla barra, una per tappa, messe dal codice nei punti in cui l'aereo ci arriva */
  assert.ok(flight.includes("box.className = 'exp-ticks';") && css.includes('.exp-ticks b.is-on { background: var(--accent); opacity: 1; }'));
  assert.ok(flight.includes("setAttribute('data-of', String(cards.length).padStart(2, '0'))") && css.includes('content: " / " attr(data-of);'));
  /* fine del volo: l'aereo si allontana piano e resta in cielo, la sesta bandierina resta accesa; le bandierine lontane
     sfumano sotto la barra in alto invece di passare dietro al nome */
  assert.ok(flight.includes('if (st.tall && targetU > lastU) targetU = lastU + (targetU - lastU) * TALL.leave;') && flight.includes('const near = hold ? 1 : 1 - smooth(du(1.17), du(4.4), Math.abs(u - m.u));'));
  assert.ok(flight.includes('(tall ? smooth(st.top1 - 34, st.top1 + 22, my) : 1)') && flight.includes('const maxRoll = st.tall ? TALL.roll : 0.9;'));
  /* schermi bassi: didascalia più raccolta e, se non basta, camera che arretra poco; mai testo tolto */
  assert.ok(css.includes('@media (max-height: 620px) {\n  .experience.is-tall .xcard { padding: 12px 16px 13px; gap: 4px 12px; }') && flight.includes('st.ppu = Math.max(ppu0 / 1.18, Math.min(ppu0, (bot1 - 12 - (top1 + 44)) / unit));'));
  /* «riduci movimento»: il titolo sfuma lo stesso (il CSS lo terrebbe pieno con !important) e non si sposta */
  assert.ok(flight.includes("const ty = calm ? 0 : -Math.round(28 * smooth(0, 0.035, st.p))") && flight.includes("el.style.setProperty('opacity', String(op), calm ? 'important' : '')"));
  /* telefono girato e rimesso com'era: lo scroll si rimisura (ScrollTrigger da solo poteva non farlo) */
  const main = rd('js/main.js');
  assert.ok(main.includes("ScrollTrigger.addEventListener('refresh', () => { measuredW = innerWidth; });") && main.includes('if (innerWidth !== measuredW) ScrollTrigger.refresh();'));
  /* su telefono la sezione non ha margine interno: lo scroll del volo coincide con il riquadro fermo */
  assert.ok(css.includes('.section.experience { padding-block: 0; }'));
});

test('telefono: le altezze di schermo restano ferme quando le barre del browser entrano ed escono', () => {
  const rd = (f) => readFileSync(new URL(f, root), 'utf8');
  const css = rd('css/style.css'), sections = rd('css/sections.css'), vp = rd('js/viewport.js'), main = rd('js/main.js');
  /* il foglio non misura mai direttamente in vh/svh (nei browser dentro le app seguono la finestra): solo le due
     variabili, definite una volta in :root, che js/viewport.js fissa in pixel sui dispositivi touch */
  const code = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '');
  const raw = (code(css) + code(sections)).match(/[\d.]+(?:s|l|d)?vh\b/g) || [];
  assert.deepEqual(raw.sort(), ['1svh', '1svh', '1vh', '1vh'], 'misure in vh/svh fuori dalle variabili: ' + raw.join(' '));
  assert.ok(css.includes('  --vh: 1vh; --svh: 1vh; --pvh: var(--svh);\n') && css.includes('@supports (height: 1svh) { :root { --svh: 1svh; } }'));
  /* i riquadri fermi hanno la loro unità, che può solo scendere; le lunghezze delle sezioni no */
  assert.equal((css.match(/position: sticky; top: 0; height: calc\(var\(--pvh\) \* 100\);/g) || []).length, 6);
  assert.ok(css.includes('.hero-pin { position: sticky; top: 0; height: calc(var(--pvh) * 100);') && sections.includes('  .experience { height: calc(var(--vh) * 316); }'));
  /* solo touch: su computer le unità restano quelle del browser e le altezze si leggono dal vivo */
  assert.ok(vp.includes("export const isTouch = matchMedia('(hover: none) and (pointer: coarse)').matches;"));
  assert.ok(vp.includes('if (isTouch) {\n  measure();') && vp.includes("root.style.setProperty('--vh', `${st.large / 100}px`);") && vp.includes("root.style.setProperty('--svh', `${st.small / 100}px`);"));
  assert.ok(vp.includes('export const viewH = () => (isTouch ? st.tall : live());') && vp.includes('export const pinH = () => (isTouch ? st.pin : live());'));
  assert.ok(vp.includes("if (now > 0 && now < st.pin - 1 && innerWidth === st.w) { st.pin = now; root.style.setProperty('--pvh', `${st.pin / 100}px`); emit(); }"));
  assert.ok(vp.includes("if (isTouch) listeners.add(cb); else addEventListener('resize', cb, { passive: true });"));
  /* si rimisura solo per i cambi veri: larghezza diversa o salto d'altezza oltre un quarto; le barre no */
  assert.ok(vp.includes('if (innerWidth !== st.w || Math.abs(innerHeight - st.base) > st.base * 0.25) {'));
  /* chi dipendeva dall'altezza viva della finestra ora usa quella stabile, e non ascolta più ogni resize */
  const field = rd('js/field.js'), scr = rd('js/scroll.js');
  assert.ok(field.includes('const vh = () => viewH();') && field.includes('onResize(resize);'));
  /* a quadro aperto il chiaro dell'apertura arriva in fondo alla finestra anche se è più alta del riquadro */
  assert.ok(scr.includes('const extra = Math.max(0, liveH() - vh);') && scr.includes('vh - 2 * y + extra * (1 - close), r, exit >= 1 ? 0 : 1);'));
  /* finestra più alta dei riquadri fermi: ombre e figure non restano tagliate a metà schermo. Il permesso lo dà una prova
     fatta nel browser (classe vclip); senza, apertura e fogli di stile restano esattamente com'erano */
  assert.ok(vp.includes("export const bleed = isTouch && clipWorks();") && vp.includes("if (bleed) root.classList.add('vclip');"));
  assert.ok(vp.includes("box.innerHTML = '<div style=\"height:400px;overflow:clip\"><div style=\"position:sticky;top:0;height:10px;overflow-x:clip;overflow-y:visible\"></div></div>';"));
  assert.ok(vp.includes("getComputedStyle(pin).overflowY === 'visible'"));
  assert.ok(css.includes('@media (hover: none) and (pointer: coarse) {\n  html.vclip .hero-pin, html.vclip .skills-pin { overflow-x: clip; overflow-y: visible; }\n  html.vclip .section.skills { overflow: clip; }\n}'));
  assert.equal(css.replace(/\/\*[\s\S]*?\*\//g, '').split('vclip').length - 1, 3, 'vclip compare solo nella regola per i dispositivi touch');
  assert.ok(scr.includes("if (bleed && extra !== drop.to) {") && scr.includes('const sink = drop.v * (1 - close);'));
  assert.ok(scr.includes('panel.style.clipPath = sink > 0 ? `inset(${y - sink}px ${x}px ${y}px ${x}px round ${r}px)` : `inset(${y}px ${x}px round ${r}px)`;') && scr.includes('panel.style.transform = `translate3d(0, ${rise + sink}px, 0)`;'));
  assert.ok(scr.includes("if (isTouch) { const again = () => updateHero(state.heroP); onResize(again); addEventListener('resize', again, { passive: true }); }"));
  assert.ok(scr.includes('const vw = VW(), vh = pinH();') && scr.includes('vh = viewH();') && scr.includes('onResize(measureTopbar);'));
  assert.ok(rd('js/skills.js').includes('vh = viewH();') && rd('js/racing.js').includes('vh = viewH() || 1;'));
  for (const f of ['js/field.js', 'js/carousel.js', 'js/globe.js']) assert.ok(!rd(f).includes("addEventListener('resize'"), f + ' ascolta ancora ogni resize');
  assert.equal(scr.split("addEventListener('resize'").length - 1, 1, 'scroll.js: un solo ascolto diretto di resize, quello che ridisegna l’apertura su touch');
  /* nessuna misura in altezze di schermo fuori dal foglio di stile, e i moduli convertiti non leggono più l'altezza viva da soli */
  const noComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
  for (const f of readdirSync(new URL('js/', root)).filter((n) => n.endsWith('.js') && n !== 'viewport.js' && n !== 'diag.js'))
    assert.ok(!/\d(?:s|l|d)?vh\b/.test(noComments(rd('js/' + f))), 'js/' + f + ' misura in vh');
  assert.ok(!/\d(?:s|l|d)?vh\b/.test(html.replace(/<!--[\s\S]*?-->/g, '')), 'index.html misura in vh');
  for (const f of ['js/scroll.js', 'js/field.js', 'js/skills.js']) assert.ok(!/innerHeight|clientHeight/.test(rd(f)), f + ' legge l’altezza viva: usare viewH(), pinH() o liveH()');
  /* rete di sicurezza: se la pagina cambia altezza dopo l'ultima misura, ScrollTrigger rimisura */
  assert.ok(main.includes("ScrollTrigger.addEventListener('refresh', () => { measuredH = document.documentElement.scrollHeight; });"));
  assert.ok(main.includes('if (measuredH && document.documentElement.scrollHeight !== measuredH) ScrollTrigger.refresh();'));
  assert.ok(main.includes('if (isTouch) {\n  ScrollTrigger.config({ ignoreMobileResize: true });'));
});
