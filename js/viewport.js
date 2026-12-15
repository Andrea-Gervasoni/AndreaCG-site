/* ------------------------------------------------------------------
   Altezza di schermo stabile su telefoni e tablet.

   Sui telefoni la finestra cambia altezza di continuo: le barre del browser si nascondono quando si scorre in giù
   e ricompaiono appena si torna su, anche di un centimetro. Safari tiene ferme le unità vh e svh; molti altri
   programmi no: nel browser dentro le app (Instagram, LinkedIn, Facebook…) e in altri browser per iPhone vh e
   svh seguono la finestra. Lì ogni sezione alta «N schermi» si allungava sotto il dito (la pagina cresceva di
   oltre mille pixel), le animazioni legate allo scroll restavano agganciate alle posizioni misurate prima e
   partivano troppo presto, e a ogni cambio di direzione il browser reimpaginava tutto e riallocava le tele 3D.

   Qui, solo sui dispositivi touch:
   - le unità che il foglio di stile usa (--vh, --svh e --pvh, vedi css/style.css) vengono fissate in pixel una volta,
     e rimisurate solo quando la finestra cambia davvero (rotazione, larghezza, o un salto d'altezza oltre un quarto);
   - se la misura è caduta a barre nascoste (pagina aperta o telefono girato in quel momento) e poi le barre tornano,
     i riquadri fermi si accorciano una volta sola fino a stare nella finestra; le lunghezze delle sezioni no;
   - chi nel codice ha bisogno dell'altezza dello schermo la chiede a viewH() e pinH(), che non cambiano quando le
     barre entrano ed escono;
   - onResize() sostituisce addEventListener('resize'): chiama solo per i cambi veri.
   Su computer non cambia nulla: le unità restano vh e svh, le altezze si leggono dal vivo, onResize è il solito evento.
   ------------------------------------------------------------------ */
export const isTouch = matchMedia('(hover: none) and (pointer: coarse)').matches;

const root = document.documentElement;
const live = () => root.clientHeight || innerHeight;
const listeners = new Set();
/* w, base: finestra all'ultima misura · large, small: 100vh e 100svh in pixel · pin: altezza dei riquadri fermi ·
   tall: la finestra più alta vista finora */
const st = { w: 0, base: 0, large: 0, small: 0, pin: 0, tall: 0, measures: 0, resizes: 0 };
const hasSvh = !!window.CSS?.supports?.('height', '1svh');

/* misura una lunghezza CSS vera (100vh, 100svh), indipendente dalle variabili fissate qui */
function probe(unit) {
  const el = document.createElement('div');
  el.style.cssText = `position:fixed;top:0;left:0;width:0;height:100${unit};visibility:hidden;pointer-events:none`;
  (document.body || root).append(el);
  const h = el.getBoundingClientRect().height;
  el.remove();
  return h;
}

function measure() {
  const large = probe('vh') || innerHeight;
  const small = hasSvh ? probe('svh') || large : large;
  const changed = large !== st.large || small !== st.small || innerWidth !== st.w;
  st.w = innerWidth; st.base = innerHeight;
  st.large = large; st.small = Math.min(small, large); st.pin = st.small;
  st.tall = Math.max(st.large, innerHeight);
  st.measures++;
  root.style.setProperty('--vh', `${st.large / 100}px`);
  root.style.setProperty('--svh', `${st.small / 100}px`);
  root.style.setProperty('--pvh', `${st.pin / 100}px`);
  return changed;
}

/* Dove la finestra è più alta dei riquadri fermi (barre nascoste) sotto ogni riquadro resta una striscia. Ombre e
   figure che arrivano al fondo del riquadro lì risulterebbero tagliate a metà schermo: le si lascia uscire verso il
   basso (classe «vclip» su <html>, vedi css/style.css e l'apertura in js/scroll.js). Serve però che il browser sappia
   tagliare su un asse solo senza trasformare la sezione in un'area di scorrimento, altrimenti i riquadri fermi
   smetterebbero di stare fermi: lo si prova una volta, su un modellino invisibile, e in caso contrario resta tutto com'era. */
function clipWorks() {
  if (!window.CSS?.supports?.('overflow', 'clip') || !document.body) return false;
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:0;top:0;width:40px;height:100px;overflow:auto;visibility:hidden;pointer-events:none';
  box.innerHTML = '<div style="height:400px;overflow:clip"><div style="position:sticky;top:0;height:10px;overflow-x:clip;overflow-y:visible"></div></div>';
  document.body.append(box);
  const pin = box.firstChild.firstChild;
  box.scrollTop = 60;
  const ok = box.scrollTop === 60 && Math.abs(pin.getBoundingClientRect().top - box.getBoundingClientRect().top) < 1 && getComputedStyle(pin).overflowY === 'visible';
  box.remove();
  return ok;
}
/** Su touch: ombre e figure possono uscire sotto i riquadri fermi (vedi clipWorks). */
export const bleed = isTouch && clipWorks();
if (bleed) root.classList.add('vclip');

const emit = () => listeners.forEach((cb) => { try { cb(); } catch (_) { /* un ascoltatore rotto non ferma gli altri */ } });

if (isTouch) {
  measure();
  let again = 0, fit = 0;
  addEventListener('resize', () => {
    st.resizes++;
    clearTimeout(fit);
    /* cambio vero: un'altra larghezza (rotazione, finestra affiancata su tablet) o un salto d'altezza che nessuna
       barra del browser spiega (è la stessa soglia che usa ScrollTrigger con ignoreMobileResize) */
    if (innerWidth !== st.w || Math.abs(innerHeight - st.base) > st.base * 0.25) {
      measure(); emit();
      /* dopo una rotazione alcuni browser assestano le misure qualche istante più tardi: un secondo controllo */
      clearTimeout(again); again = setTimeout(() => { if (measure()) emit(); }, 350);
    } else if (innerHeight > st.tall + 1) {
      /* le barre si sono nascoste e la finestra è più alta di quanto si sapeva: lo sfondo a tutto schermo deve
         coprire anche quella striscia. Succede una volta sola; quando le barre tornano non si rimpicciolisce nulla */
      st.tall = innerHeight; emit();
    } else {
      /* Dove vh e svh seguono la finestra (i browser dentro le app) la misura può essere caduta a barre nascoste: quando
         le barre tornano i riquadri fermi sarebbero più alti della finestra e il loro fondo finirebbe sotto le barre.
         A finestra ferma si chiede al browser quanto vale adesso 100svh: se è meno dell'altezza dei riquadri, questi
         si accorciano fin lì e non risalgono più. Le sezioni restano lunghe uguali: la pagina non cambia altezza.
         In Safari, dove svh è fisso, la risposta è sempre la stessa e non succede nulla. */
      fit = setTimeout(() => {
        const now = probe(hasSvh ? 'svh' : 'vh');
        if (now > 0 && now < st.pin - 1 && innerWidth === st.w) { st.pin = now; root.style.setProperty('--pvh', `${st.pin / 100}px`); emit(); }
      }, 250);
    }
  }, { passive: true });
}

/** Altezza della finestra in questo momento (cambia quando le barre del browser entrano ed escono). */
export const liveH = live;
/** Altezza della finestra per i conti legati allo schermo intero: su touch la più alta vista (barre nascoste). */
export const viewH = () => (isTouch ? st.tall : live());
/** Altezza dei riquadri fermi (alti 100 --pvh): su touch è fissa, come loro. */
export const pinH = () => (isTouch ? st.pin : live());
/** Come addEventListener('resize', cb), ma su touch solo per i cambi veri di finestra. */
export function onResize(cb) {
  if (isTouch) listeners.add(cb); else addEventListener('resize', cb, { passive: true });
}
/** Per la pagina di diagnosi (?diag). */
export const viewportInfo = () => ({ touch: isTouch, bleed, ...st });
