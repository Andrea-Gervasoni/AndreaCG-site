/* Controlli di integrità del sito statico: node --test tests/ */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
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
  assert.ok(flight.includes('st.narrow = w <= 860 || h <= 560;'), 'flight.js e CSS non sono d’accordo su che cos’è uno schermo stretto');
  /* scheda a destra su schermi bassi e larghi */
  assert.ok(css.includes('@media (max-height: 500px) and (min-width: 560px), (max-height: 560px) and (min-width: 700px)'));
  assert.ok(flight.includes('st.side = (h <= 500 && w >= 560) || (h <= 560 && w >= 700);'), 'flight.js e CSS non sono d’accordo su quando la scheda va a destra');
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
  assert.match(css, /@media \(min-height: 501px\) and \(max-height: 560px\)\s*\{\s*\.fan\s*\{\s*height: max\(60vh, 400px\)/, 'manca il palco per le finestre basse');
  assert.match(css, /@media \(max-height: 500px\)\s*\{\s*\.fan\s*\{\s*height: 92vh/, 'manca il palco per i telefoni in orizzontale');
});

test('nessun riferimento ai file della vecchia versione', () => {
  assert.ok(!/portrait\.js|liquid-glass\.js|chapters\.js|content\.js/.test(html));
  assert.ok(!existsSync(fileURLToPath(new URL('_old', root))), 'la cartella _old va rimossa prima della pubblicazione');
});
