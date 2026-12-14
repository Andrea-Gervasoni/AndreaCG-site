/* Menu a schermo intero: apertura a cerchio dal pulsante, focus gestito, Esc per chiudere. */
export function initMenu({ onNavigate, lockScroll, unlockScroll }) {
  const menu = document.querySelector('[data-menu]');
  const button = document.querySelector('[data-menu-toggle]');
  const panel = menu?.querySelector('.menu-panel');
  if (!menu || !button || !panel) return { close() {} };
  let open = false, lastFocus = null, covering = false, centre = null;
  /* i passi ritardati di apertura e chiusura: ogni nuovo cambio annulla quelli del precedente, così con clic
     a raffica nessun timer vecchio sposta il fuoco o nasconde il pannello a metà dell'onda */
  let focusTimer = 0, enterTimer = 0, hideTimer = 0, navTimer = 0;

  /* Il menu si apre come un'onda circolare che parte dal pulsante. Il nome in alto a sinistra non ha bisogno
     di nulla: è una finestra a forma di logo sulla pagina (css/style.css), quindi cambia tono da solo, punto per
     punto, mentre l'onda gli passa sotto. I pulsanti invece hanno un colore loro e vanno accompagnati. */
  const topbar = button.closest('.topbar');
  const OPEN = { ms: 900, ease: [0.16, 1, 0.3, 1] }, CLOSE = { ms: 600, ease: [0.65, 0, 0.35, 1] };
  const bez = (a, b, s) => 3 * (1 - s) * (1 - s) * s * a + 3 * (1 - s) * s * s * b + s * s * s;
  /* frazione di tempo in cui la curva [x1, y1, x2, y2] raggiunge l'avanzamento y */
  function timeAt([x1, y1, x2, y2], y) {
    for (let k = 0; k <= 400; k++) { const s = k / 400; if (bez(y1, y2, s) >= y) return bez(x1, x2, s); }
    return 1;
  }
  const maxRadius = () => Math.hypot(document.documentElement.clientWidth, document.documentElement.clientHeight) * 1.1;
  /* I pulsanti stanno all'origine dell'onda: in apertura sono coperti subito, in chiusura per ultimi, e non
     insieme: il selettore della lingua, più lontano dal centro, viene scoperto prima del pulsante del menu.
     Ciascuno tiene i colori del pannello (classe is-on-menu) finché il cerchio, rientrando, non lo ha scoperto
     per metà; solo allora torna ai colori della sezione che ha sotto. */
  const buttons = [...(topbar?.querySelector('.topbar-actions')?.children ?? [])];
  function uncoverDelay(el, cx, cy) {
    const b = el.getBoundingClientRect();
    const far = Math.hypot(Math.max(cx - b.left, b.right - cx), Math.max(cy - b.top, b.bottom - cy));
    const near = Math.hypot(Math.max(b.left - cx, 0, cx - b.right), Math.max(b.top - cy, 0, cy - b.bottom));
    /* a metà strada fra il punto più lontano e il più vicino: è l'istante in cui il pulsante ha dietro
       metà pannello e metà pagina, e il cambio di colori si nota meno */
    return CLOSE.ms * timeAt(CLOSE.ease, Math.max(0, 1 - (far + near) / 2 / maxRadius()));
  }
  let uiTimers = [];
  function setTopbar(opening, cx, cy) {
    uiTimers.forEach(clearTimeout); uiTimers = [];
    if (opening) buttons.forEach((el) => swap(el, true));
    else uiTimers = buttons.map((el) => setTimeout(() => swap(el, false), uncoverDelay(el, cx, cy)));
  }
  /* Quando l'onda copre o scopre un pulsante, ciò che ha dietro cambia di colpo (pannello chiaro ↔ sezione scura):
     anche i suoi colori devono cambiare di colpo. Sfumando, vetro e icona passerebbero insieme per lo stesso
     grigio e per un paio di decimi il pulsante non si leggerebbe. is-snap spegne le sole transizioni di colore
     per due fotogrammi. */
  function swap(el, on) {
    if (el.classList.contains('is-on-menu') === on) return;
    el.classList.add('is-snap');
    el.classList.toggle('is-on-menu', on);
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('is-snap')));
  }

  /* Tutte le voci alla stessa dimensione: quella che fa stare in una riga la voce più
     lunga (COMPETENZE, FORMAZIONE…). Voci di taglie diverse sembravano un errore.
     Si toglie dallo spazio il piccolo spostamento dell'hover, per non tagliarle mentre
     si accendono d'arancio. */
  const list = menu.querySelector('.menu-list');
  const links = [...menu.querySelectorAll('.menu-list a')];
  const names = links.map((a) => a.querySelector('.menu-name'));
  const HOVER_SHIFT = 14;
  function fitMenu() {
    if (menu.hidden) return;
    list.style.removeProperty('--menu-fs');
    const base = parseFloat(getComputedStyle(links[0]).fontSize);
    let ratio = 1;
    names.forEach((n) => { const avail = n.clientWidth - HOVER_SHIFT; if (avail > 0 && n.scrollWidth > avail) ratio = Math.min(ratio, avail / n.scrollWidth); });
    let fs = ratio < 1 ? base * ratio * 0.98 : base;
    if (ratio < 1) list.style.setProperty('--menu-fs', `${fs}px`);
    /* …e in altezza: su schermi bassi le voci si rimpiccioliscono finché il pannello non ci sta tutto
       (i link in fondo restavano sotto il bordo, raggiungibili solo scorrendo) */
    const panel = menu.querySelector('.menu-panel');
    const minimo = Math.max(20, base * 0.72);   /* non oltre: sotto questa misura le voci non guadagnano più spazio */
    for (let giro = 0; panel && giro < 5 && panel.scrollHeight > panel.clientHeight + 1 && fs > minimo; giro++) {
      fs = Math.max(minimo, fs * Math.max(0.8, panel.clientHeight / panel.scrollHeight) * 0.98);
      list.style.setProperty('--menu-fs', `${fs}px`);
    }
  }
  window.addEventListener('resize', fitMenu);
  /* a menu aperto il cerchio del pannello è misurato sulla finestra di quando si è aperto: se la finestra cambia
     (il tablet ruota, la si allarga) va rimisurato, o il pannello resta ritagliato e scopre la pagina */
  window.addEventListener('resize', () => {
    if (!open) return;
    const r = button.getBoundingClientRect();
    centre = [r.left + r.width / 2, r.top + r.height / 2];
    panel.style.transition = 'none';
    panel.style.clipPath = `circle(${maxRadius()}px at ${centre[0]}px ${centre[1]}px)`;
  });

  /* la voce della sezione in cui ti trovi è già accesa quando apri il menu */
  function markCurrent() {
    const mid = innerHeight * 0.4;
    let current = null;
    links.forEach((a) => { const el = document.querySelector(a.getAttribute('href')); if (el && el.getBoundingClientRect().top <= mid) current = a; });
    links.forEach((a) => { if (a === current) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current'); });
  }

  function setOpen(next) {
    if (next === open) return;
    open = next;
    button.setAttribute('aria-expanded', String(open));
    clearTimeout(focusTimer); clearTimeout(enterTimer); clearTimeout(hideTimer); clearTimeout(navTimer);
    if (open) {
      lastFocus = document.activeElement;
      menu.hidden = false;
      const r = button.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      centre = [cx, cy];   /* il pulsante è magnetico e si sposta col cursore: l'onda rientra nel punto da cui è uscita */
      panel.style.clipPath = `circle(0px at ${cx}px ${cy}px)`;
      requestAnimationFrame(() => {
        if (!open) return;
        panel.style.transition = `clip-path ${OPEN.ms}ms cubic-bezier(${OPEN.ease})`;
        panel.style.clipPath = `circle(${maxRadius()}px at ${cx}px ${cy}px)`;
        setTopbar(true, cx, cy);
        menu.classList.add('is-open', 'is-entering');
        enterTimer = setTimeout(() => menu.classList.remove('is-entering'), 1100);
        /* da qui le scene 3D sotto si fermano (main.js): l'onda le copre in tre decimi di secondo, e il pannello
           sfocato a tutto schermo ha bisogno di tutta la scheda grafica per aprirsi senza scatti */
        covering = true;
      });
      lockScroll?.();
      markCurrent();
      fitMenu();
      focusTimer = setTimeout(() => { if (open) menu.querySelector('a')?.focus({ preventScroll: true }); }, 350);
    } else {
      covering = false;
      const r = button.getBoundingClientRect();
      const [cx, cy] = centre ?? [r.left + r.width / 2, r.top + r.height / 2];
      panel.style.transition = `clip-path ${CLOSE.ms}ms cubic-bezier(${CLOSE.ease})`;
      panel.style.clipPath = `circle(0px at ${cx}px ${cy}px)`;
      setTopbar(false, cx, cy);
      menu.classList.remove('is-open', 'is-entering');
      hideTimer = setTimeout(() => { if (!open) menu.hidden = true; }, 620);
      unlockScroll?.();
      lastFocus?.focus?.({ preventScroll: true });
    }
  }

  button.addEventListener('click', () => setOpen(!open));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) setOpen(false); });
  menu.querySelectorAll('[data-menu-link]').forEach((a) => {
    a.addEventListener('click', (e) => {
      e.preventDefault();
      const target = a.getAttribute('href');
      setOpen(false);
      navTimer = setTimeout(() => onNavigate?.(target), 250);
    });
  });
  /* trappola del focus minima */
  menu.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const focusables = [...menu.querySelectorAll('a, button')];
    const first = focusables[0], last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); button.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); button.focus(); }
  });
  /* chiude e poi porta a destinazione: lo usa anche il nome in alto, che resta sopra il pannello */
  const go = (target) => { setOpen(false); clearTimeout(navTimer); navTimer = setTimeout(() => onNavigate?.(target), 250); };
  /* una voce del menu porta a destinazione dopo un quarto di secondo: se nel frattempo si chiede di andare
     altrove (un clic sul nome in alto), quella partenza in attesa va annullata */
  const cancelNav = () => clearTimeout(navTimer);
  return { close: () => setOpen(false), go, cancelNav, isOpen: () => open, isCovering: () => covering, fit: fitMenu };
}
