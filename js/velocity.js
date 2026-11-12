/* ------------------------------------------------------------------
   TKS · Velocity: i cento puntini dell'ammissione (uno acceso e un
   pezzetto del secondo, cioè "poco più dell'1%"). Tutto il resto della
   sezione è HTML e CSS: le barre dei risultati e le fasi si animano
   quando la scheda entra nello schermo, senza JavaScript.
   ------------------------------------------------------------------ */
export function createVelocity({ section }) {
  const dots = section.querySelector('[data-tk-dots]');
  if (!dots || dots.children.length) return;
  const LIT = 36, PART = 37, frag = document.createDocumentFragment();
  for (let i = 0; i < 100; i++) {
    const el = document.createElement('i');
    /* l'accensione parte dal puntino acceso e si allarga a onda */
    const dist = Math.abs((i % 10) - (LIT % 10)) + Math.abs(Math.floor(i / 10) - Math.floor(LIT / 10));
    el.style.setProperty('--d', String(dist * 5));
    if (i === LIT) el.className = 'is-lit'; else if (i === PART) el.className = 'is-part';
    frag.appendChild(el);
  }
  dots.appendChild(frag);
}
