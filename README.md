# Andrea Gervasoni — portfolio

link: https://andrea-gervasoni.github.io/AndreaCG-site/

Sito statico bilingue (IT/EN), senza build step né framework: HTML, CSS e moduli JavaScript nativi.
Ispirato alla regia del sito di Lando Norris, riletto in chiave accademica: apertura con un
Andrea 3D low-poly che segue il cursore, quadro che si chiude e firma che si scrive, libreria dei
progetti con oggetti 3D, il percorso come volo di un aeroplanino di carta, carosello a ventaglio
delle foto di San Diego, la formazione come pila di libri che cresce con lo scroll, footer con
l'avatar che saluta.

## Struttura

```
index.html          contenuto e struttura (testo italiano di default, chiavi data-i18n)
css/style.css       design system, sezioni, vetro liquido, effetti dei titoli, responsive
css/sections.css    sezioni TKS · Velocity e Maske Racing, ritocchi trasversali (si carica dopo style.css)
js/main.js          punto d'ingresso: lingua, Lenis, ciclo di rendering unico, avvio
js/data.js          tutti i testi IT/EN, link, foto (unica fonte di verità dei contenuti)
js/i18n.js          cambio lingua (memorizzato), ?lang=it|en forza la lingua
js/viewport.js      altezza di schermo stabile su telefoni e tablet (fissa in pixel le unità --vh/--svh/--pvh del CSS)
js/field.js         sfondo: linee di livello + regione colorata che segue il cursore (WebGL)
js/avatar.js        Andrea 3D procedurale (Three.js): testa scolpita, capelli a nastri, saluto
js/brand.js         firma che si scrive (il nome in alto è il logo del marchio, in index.html)
js/scroll.js        regia dello scroll: chiusura della hero, tema chiaro/scuro, topbar, parallasse
js/flight.js        sezione Esperienze: aeroplanino di carta, rotta, tappe che si accendono, schede (regia a parte su telefono in verticale)
js/diag.js          pannello di misura, caricato solo con ?diag (fotogrammi al secondo, interruttori, tabella da copiare)
js/carousel.js      sezione San Diego: carosello a ventaglio (drag, frecce, tastiera, autoplay)
js/education.js     sezione Formazione: pila di libri veri (dorso curvo, quaderno TKS con logo, certificato Cambridge)
js/objects.js       oggetti 3D dei progetti (griglia con scissor + scheda di dettaglio)
js/titles.js        ingressi dei titoli: particelle, tabellone, timbro, onda, gesso, orbita, morph
js/menu.js          menu a schermo intero
js/glass.js         vetro liquido: riflesso che segue il cursore, rifrazione SVG dove supportata
js/dialog.js        scheda di dettaglio di un progetto
js/medium.js        sezione Scritti: portatile 3D con Medium sullo schermo
js/velocity.js      sezione TKS · Velocity: i cento puntini dell'ammissione e il grafico (illustrativo) del focus project
js/racing.js        sezione Maske Racing: monoposto low-poly che gira con lo scroll, linguette del foglio Finance
vendor/             three.module.min.js (r170), gsap + ScrollTrigger (3.12.5), lenis (1.1.18)
assets/             foto ottimizzate (jpg + webp, due misure), firma SVG, favicon, ritratto, logo TKS (marchio di The Knowledge Society, usato per indicare la partecipazione al programma)
tests/              controlli di integrità (node --test) e screenshot deterministici (shot.mjs)
```

## Anteprima

Servire in HTTP (i moduli ES e WebGL non funzionano da `file://`):

```sh
node tests/serve.mjs 4180        # oppure: python3 -m http.server 4180 --bind 127.0.0.1
```

Poi aprire `http://127.0.0.1:4180/`. Il file `.claude/launch.json` avvia lo stesso server.

## Verifica

```sh
node --test tests/site.test.mjs       # integrità: chiavi IT/EN, ancore, asset, sintassi
node tests/shot.mjs --url http://127.0.0.1:4180/ --w 1440 --h 900 --at 0,700,1400 --out /tmp/shots --gpu true
```

`shot.mjs` usa il Chrome locale via DevTools Protocol: porta la pagina a posizioni di scroll
precise e salva PNG. Opzioni: `--mobile true --w 390 --h 844 --dpr 2`, `--lang en`,
`--reduced true` (prefers-reduced-motion), `--pre "<js>"` per interagire prima dello scatto.

## Prestazioni

Regola: si disegna solo quando serve, e l'aspetto non cambia.

- Un solo ciclo (`js/main.js`): le scene girano a 60 al secondo anche sugli schermi a 120/144 Hz; lo scroll resta alla frequenza dello schermo.
- Lo sfondo (`js/field.js`) si ridisegna a ogni giro solo quando qualcosa lo cambia (cursore, tema, quadro della hero); altrimenti 30 volte al secondo, 12 quando un pannello opaco lo copre tutto.
- Avatar, libri e oggetti dei progetti ridisegnano quando il loro stato cambia; le ombre si ricalcolano solo allora (`shadowMap.autoUpdate = false`).
- Le misure di layout (schede, strisce, slot degli oggetti) si leggono quando il layout cambia (`ResizeObserver`, font, lingua), non a ogni fotogramma; gli stili si scrivono solo se il valore è cambiato.
- Fuori schermo le animazioni CSS infinite sono in pausa (classe `is-away`); la grana non usa più fusioni.
- Chi cambia i testi delle schede da codice deve chiamare `objects.measure()` e `flight.measure()` (il cambio lingua lo fa già).

Per misurare su un dispositivo vero: aprire il sito con `?diag` in fondo all'indirizzo. In basso compare un pannello con i fotogrammi
al secondo e quattro interruttori (nome in alto, vetro, sfondo, scene 3D); «Misura» scorre tutta la pagina in sei configurazioni
e «Copia» mette la tabella negli appunti. `?nome=semplice` mostra il nome in alto senza la finestra che inverte lo sfondo: serve a
capire quanto pesa da sola su quel dispositivo.

## Altezze di schermo (telefoni e tablet)

Sui telefoni la finestra cambia altezza di continuo: le barre del browser si nascondono scorrendo in giù e tornano appena si risale.
Safari tiene ferme `vh` e `svh`; il browser dentro le app (Instagram, LinkedIn, Facebook…) e altri browser per iPhone no: lì quelle unità
seguono la finestra. Le sezioni alte «N schermi» si allungavano sotto il dito (oltre mille pixel in tutto), le animazioni legate allo
scroll restavano agganciate alle posizioni di prima e risultavano «già avanti» all'arrivo, e a ogni cambio di direzione il browser
reimpaginava tutto e riallocava le tele 3D (gli scatti con i piccoli movimenti su e giù).

- **Nel CSS non si scrive mai `vh` o `svh` direttamente**: si usa `calc(var(--vh) * N)` e `calc(var(--svh) * N)`; i riquadri fermi
  (`.hero-pin`, `.exp-pin`, `.edu-pin`, `.skills-pin`, `.writing-pin`) sono alti `calc(var(--pvh) * 100)`. Le variabili sono definite
  in `:root` (`css/style.css`) e su computer valgono `1vh` e `1svh`: nessuna differenza. Il test lo controlla.
- Sui dispositivi touch `js/viewport.js` le fissa in pixel all'avvio e le rimisura solo quando la finestra cambia davvero: larghezza
  diversa (rotazione, finestre affiancate) o altezza cambiata di oltre un quarto. Le barre del browser non contano.
- Se la misura è caduta a barre nascoste (pagina aperta o telefono girato in quel momento) e poi le barre tornano, i riquadri fermi
  sarebbero più alti della finestra: `--pvh` scende una volta fino al `100svh` di quel momento e non risale. Le lunghezze delle
  sezioni (`--vh`, `--svh`) non si toccano, quindi la pagina non cambia altezza e lo scroll resta agganciato.
- Chi nel codice ha bisogno dell'altezza dello schermo non legge `innerHeight`: chiede `viewH()` (la finestra più alta, a barre
  nascoste: sfondo a tutto schermo, soglie del tema, auto di Maske Racing, carte in volo) o `pinH()` (l'altezza dei riquadri fermi,
  `100 --pvh`: il quadro dell'apertura, che a quadro aperto allunga il chiaro fino in fondo alla finestra). Al posto di `addEventListener('resize', …)` si usa `onResize(…)`, che su touch chiama solo per
  i cambi veri. Su computer tutte e tre sono identiche a prima (altezza viva, evento normale).
- Quando le barre sono nascoste la finestra è più alta dei riquadri fermi e sotto resta una striscia di sezione. Ombre e figure che
  toccano il fondo del riquadro lì sarebbero tagliate a metà schermo, quindi su touch `.hero-pin` e `.skills-pin` tagliano solo ai
  lati (`overflow-x: clip`) e lasciano uscire verso il basso; `.section.skills` taglia al proprio bordo. Nell'apertura figura, tessera e
  pulsante scendono fino al fondo della finestra (`sink` in `updateHero`, `js/scroll.js`). Tutto questo vale solo con la classe `vclip`
  su `<html>`, che `js/viewport.js` mette dopo aver provato su un modellino che il browser sa farlo senza rompere i riquadri fermi.
  **Un riquadro fermo nuovo con ombre o figure che arrivano al bordo inferiore va aggiunto a quella regola** (in fondo a `css/style.css`).
- Due reti di sicurezza in `js/main.js`, solo su touch: se cambia la larghezza, o se la pagina cambia altezza dopo l'ultima misura,
  ScrollTrigger rimisura appena lo scroll è fermo.
- Limiti noti: su un tablet con finestre libere, ridimensionare la sola altezza di meno di un quarto non viene distinto dalle barre
  del browser (le misure si aggiornano al primo cambio di larghezza, alla rotazione o ricaricando); le regole `@media (max-height: …)`
  leggono l'altezza viva, e su un telefono piccolo che attraversa 560 o 620 px una sezione può cambiare di qualche decina di pixel:
  la rete di sicurezza rimisura subito dopo.
- Controllo sul dispositivo: con `?diag` la seconda riga del pannello mostra finestra, `100vh`, `100svh`, altezze fissate, altezza dei riquadri («taglio intero» se il browser non supera la prova di `vclip`) e
  «sfasamento», cioè la distanza fra l'inizio di una sezione animata e il punto in cui lo scroll la crede: deve restare 0 px.

## Esperienze su telefono

In verticale (telefono e tablet: stato `tall` in `js/flight.js`, classe `.is-tall` sulla sezione) il volo ha una regia sua; computer e
telefono in orizzontale restano com'erano. Le soglie tra le composizioni sono quelle del CSS e `flight.js` le chiede al browser con le
stesse parole (`matchMedia`): se cambi un `@media` del volo in `css/style.css`, cambia la stessa stringa in `flight.js` (il test lo controlla).

- Camera: dietro l'aereo, più lontana e più bassa, e guarda lungo la rotta sette unità più avanti: la prossima bandierina è davanti, in
  alto. La distanza si calcola dallo schermo (l'aereo occupa circa il 29 % della larghezza). Le costanti sono in `TALL`.
- Le bandierine stanno di fianco alla rotta, all'esterno della curva: l'aereo ci gira attorno e non le copre.
- L'intestazione sfuma appena si scorre e torna tornando indietro; l'aereo con la sua bandierina cade sempre sopra la didascalia più alta
  (`measure()` calcola la fascia libera; lo spostamento è nella proiezione, `camera.setViewOffset`, la tela non cambia misura).
- La scheda è una didascalia di carta in fondo, senza vetro (nessuna sfocatura sopra la tela); numero «04 / 06» e data sulla stessa riga.
- L'ultima didascalia resta fino alla fine, con la sesta bandierina accesa; l'aereo riparte piano (`TALL.leave`) e a fine volo è ancora
  in cielo. Le bandierine lontane sfumano quando arrivano sotto la barra in alto, e l'aereo in virata si inclina meno (`TALL.roll`).
- Sulla barra di avanzamento ci sono sei tacche, una per tappa (anche su computer).
- Schermi bassi (telefono piccolo, o con le barre del browser aperte: sotto i 620 px di altezza): la didascalia si fa più raccolta, con lo
  stesso testo, e se ancora non c'è posto la camera arretra fino al 18 %, così l'anello della bandierina resta sopra la didascalia.
- Tra due tappe la didascalia finisce di spegnersi esattamente a metà strada, dove subentra la successiva (`gate` in `flight.js`):
  vale per tutte le composizioni e toglie il cambio di colpo che c'era lì. Il resto della dissolvenza è quello di prima.

## Aggiornare i contenuti

Tutti i testi stanno in `js/data.js` (IT ed EN hanno le stesse chiavi; il test lo verifica).
Le foto di San Diego sono in `assets/photos/` e l'elenco con le didascalie in `PHOTOS`.
Per aggiungere un'esperienza: una scheda `.xcard` in più nell'HTML (in ordine di tempo, con `data-stop`
e numero progressivi), una tappa in più in `STOPS` dentro `js/flight.js` (a zig-zag, 6,5 più in là in z),
le relative chiavi `eN.*` in `data.js` e 34–36vh in più all'altezza di `.experience` in `css/sections.css`. Le soglie
del volo sono scritte in unità di rotta, quindi soste e schede non cambiano ritmo quando le tappe aumentano. Per un nuovo titolo di studio: una
voce `.edu-item` in più, un volume in più in `js/education.js`, le chiavi `edN.*`.

## Note

- Palette: carta `#f3f1ea` (Avorio), inchiostro `#161923` (Antracite), accento `#ff6a2b` (Arancione). Sono questi i valori di riferimento: quelli del pacchetto del marchio (`#F7F4EC`, `#181922`, `#FF6B29`) sono stime prese dalle schermate del sito e restano solo dentro le icone. Font: Mona Sans + Instrument Serif (Google Fonts).
- Marchio: il logo in alto a sinistra è il logo compatto del pacchetto (monogramma + nome su due righe), scritto in `index.html` come 16 tracciati (monogramma + 15 lettere) che, in fila, sono il tracciato originale di `AG-Compatto`: un test ne controlla l'impronta. Resta sempre intero e visibile su tutta la pagina, senza fondo né cerchio. Per essere leggibile su qualunque cosa gli passi sotto non ha un colore suo: i tracciati sono una sagoma di ritaglio (`<clipPath id="lk-clip">`) e il logo è una «finestra» di quella forma (`.lockup-ink`: il ritaglio `clip-path: url(#lk-clip)` è scritto sull'elemento, il resto in `css/style.css`; la finestra sporge dal logo dell'8 % ai lati e del 40 % sopra e sotto, perché la sfocatura ai bordi del riquadro sfumerebbe le lettere, e la stessa misura è scritta nella scala della sagoma, in `index.html`, e nella traslazione dei suoi tracciati, in `css/sections.css`) che mostra la pagina sottostante passata per `backdrop-filter: blur(3px) grayscale(1) invert(1) brightness(.78) contrast(40) contrast(.86)`: una media locale (così le trame fini non lo spezzano in puntini), solo la luminosità, invertita, con una soglia netta (fondo più chiaro del 36 % → logo scuro, altrimenti chiaro: la soglia sta sotto tutti gli arancioni del sito e sopra il blu Maske) e gli estremi ammorbiditi nei toni dell'inchiostro e della carta. Risultato: scuro su carta e arancio, chiaro sui blocchi scuri, a due toni quando un bordo lo attraversa (il quadro della hero, l'onda del menu, una scheda, una foto). Per questo sta fuori da `.topbar`, come figlio diretto di `header.topbar-shell`, con una posizione fissa sua: la finestra vede solo ciò che sta nel suo stesso contesto. Non mettere mai `opacity`, `filter`, `mask`, `mix-blend-mode`, `isolation` o `will-change` su `.lockup` o su `.topbar-shell`: isolerebbero la finestra dalla pagina e il logo sparirebbe (un test lo controlla). Dove `backdrop-filter` non esiste il logo è bianco e fuso per differenza (`mix-blend-mode: difference`), che dà lo stesso risultato su carta e inchiostro. Le lettere sono separate solo per l'ingresso: finito il caricamento si alzano dalla riga una dopo l'altra (`css/sections.css`, blocco «Il nome in alto»). Larghezze: 232 px su computer, 150–168 px su telefono e tablet (150 è il minimo della guida); sotto i 360 px di schermo resta il solo monogramma. Il `<symbol id="ag-mark">` in fondo a `index.html` è il monogramma da solo: lo legge `js/medium.js` per il dorso del portatile 3D della sezione Scritti. La firma a mano resta il gesto personale (avvio, hero, menu, diario, footer).
- Icone (`assets/`): `favicon.svg`, `favicon.ico` (16/32/48), `apple-touch-icon.png` (180), `icon-192.png`, `icon-512.png` (anche maskable), `og.jpg` (1200×630). Percorsi sempre relativi: il sito vive sotto `/AndreaCG-site/`. Se cambia `og.jpg`, alzare `?v=` in `og:image`.
- Maske Racing: identità 26-27 (Carbon `#0A0A0A`, White, Blue `#0D48FF`, diagonale 37,5°). Il logo completo non scende mai sotto 120 px.
- `prefers-reduced-motion`: niente marquee, titoli senza animazione, scroll senza smoothing; il 3D resta (è guidato dall'utente).
- Nessuna dipendenza esterna a runtime oltre ai font; le librerie sono in `vendor/`.
