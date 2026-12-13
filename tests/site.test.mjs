/* Controlli di integrità del sito statico: node --test tests/ */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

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
  assert.ok(html.includes('<use href="#ag-mark"/>'));
  /* il nome in alto è il logo compatto del marchio: un solo tracciato, niente testo composto con i font del sito */
  const lockup = html.match(/<symbol id="ag-lockup" viewBox="0 0 1266\.739 258">([\s\S]*?)<\/symbol>/);
  assert.ok(lockup, 'manca il simbolo del logo compatto');
  assert.equal((lockup[1].match(/<path /g) || []).length, 1);
  assert.ok(!/fill=/.test(lockup[1]), 'il logo deve prendere il colore dal tema');
  assert.ok(html.includes('<svg class="lockup-svg" viewBox="0 0 1266.739 258" aria-hidden="true"><use href="#ag-lockup"/></svg>'));
  assert.ok(!/data-lockup|lockup-first|lockup-last/.test(html), 'resta la vecchia scritta');
});

test('la firma ha i suoi tratti e ogni tratto conosce la propria lunghezza', () => {
  const paths = [...html.matchAll(/<path class="sig-path"[^>]*data-len="(\d+)"/g)];
  assert.equal(paths.length, 6);
  for (const [, len] of paths) assert.ok(+len > 0);
});

test('le cinque tappe del volo hanno una scheda ciascuna', () => {
  assert.equal((html.match(/data-stop="\d"/g) || []).length, 5);
});

test('volo: la scheda della tappa resta dentro il riquadro anche su finestre basse', () => {
  const js = readFileSync(new URL('js/flight.js', root), 'utf8');
  assert.match(js, /Math\.min\(cy0, st\.h - card\.offsetHeight - \d+\)/, 'la scheda non è più trattenuta sopra il fondo del riquadro');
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
