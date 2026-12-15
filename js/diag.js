/* ------------------------------------------------------------------
   Diagnosi delle prestazioni. Si carica solo con ?diag nell'indirizzo:
   chi visita il sito normalmente non scarica né esegue nulla di questo.
   Mostra i fotogrammi al secondo e permette di spegnere uno strato alla
   volta (nome a finestra, vetri, sfondo a linee, scene 3D); «Misura»
   scorre la pagina da cima a fondo una volta per ogni combinazione e
   scrive una tabella da copiare. La seconda riga del pannello descrive
   la finestra: sui telefoni dice se le altezze restano ferme quando le
   barre del browser entrano ed escono e se le sezioni stanno ancora dove
   lo scroll le ha misurate («sfasamento», che deve restare 0).
   ------------------------------------------------------------------ */
import { viewportInfo } from './viewport.js';

export function initDiag({ lenis, off }) {
  const root = document.documentElement;
  const css = document.createElement('style');
  css.textContent = `
    .diag { position: fixed; left: 8px; bottom: 8px; z-index: 9999; width: min(300px, calc(100vw - 16px)); padding: 10px 12px; border-radius: 12px; background: rgba(18, 20, 28, .94); color: #f3f1ea; font: 12px/1.45 ui-monospace, Menlo, Consolas, monospace; box-shadow: 0 10px 30px rgba(0, 0, 0, .35); }
    .diag b { font-size: 20px; } .diag label { display: flex; gap: 8px; align-items: center; padding: 3px 0; cursor: pointer; }
    .diag button { font: inherit; color: #161923; background: #ff6a2b; border: 0; border-radius: 8px; padding: 7px 10px; margin: 6px 6px 0 0; cursor: pointer; }
    .diag button[disabled] { opacity: .5; } .diag pre { margin: 8px 0 0; white-space: pre-wrap; font: inherit; max-height: 34vh; overflow: auto; user-select: text; -webkit-user-select: text; }
    html.diag-no-glass *, html.diag-no-glass *::before, html.diag-no-glass *::after { -webkit-backdrop-filter: none !important; backdrop-filter: none !important; }
    html.diag-no-glass.diag-keep-name .lockup-ink { -webkit-backdrop-filter: blur(3px) grayscale(1) invert(1) brightness(.78) contrast(40) contrast(.86) !important; backdrop-filter: blur(3px) grayscale(1) invert(1) brightness(.78) contrast(40) contrast(.86) !important; }
    html.diag-no-field .field { visibility: hidden; } html.diag-no-scenes main canvas, html.diag-no-scenes footer canvas { visibility: hidden; }`;
  document.head.appendChild(css);

  const LAYERS = [
    ['name', 'Nome a finestra'],
    ['glass', 'Vetri (pulsanti, schede)'],
    ['field', 'Sfondo a linee'],
    ['scenes', 'Scene 3D'],
  ];
  const on = { name: true, glass: true, field: true, scenes: true };
  function apply() {
    root.classList.toggle('lk-plain', !on.name);
    root.classList.toggle('diag-no-glass', !on.glass);
    root.classList.toggle('diag-keep-name', on.name);
    root.classList.toggle('diag-no-field', !on.field);
    root.classList.toggle('diag-no-scenes', !on.scenes);
    off.field = !on.field; off.scenes = !on.scenes;
    boxes.forEach((b) => { b.checked = on[b.name]; });
  }

  const el = document.createElement('div');
  el.className = 'diag'; el.setAttribute('data-lenis-prevent', '');
  el.innerHTML = `<div><b data-fps>–</b> fotogrammi/s · peggiore <span data-worst>–</span> ms</div>
    <div data-info></div>
    ${LAYERS.map(([k, label]) => `<label><input type="checkbox" name="${k}" checked> ${label}</label>`).join('')}
    <button type="button" data-run>Misura</button><button type="button" data-copy hidden>Copia</button><pre data-out></pre>`;
  document.body.appendChild(el);
  const boxes = [...el.querySelectorAll('input')];
  boxes.forEach((b) => b.addEventListener('change', () => { on[b.name] = b.checked; apply(); }));
  const fpsEl = el.querySelector('[data-fps]'), worstEl = el.querySelector('[data-worst]'), out = el.querySelector('[data-out]');
  /* finestra: misure vive, unità del CSS, altezze fissate da viewport.js e distanza massima fra l'inizio di una
     sezione legata allo scroll e il punto in cui ScrollTrigger crede che sia */
  const unit = (u) => { const d = document.createElement('div'); d.style.cssText = `position:fixed;top:0;left:0;width:0;height:100${u};visibility:hidden`; document.body.append(d); const h = d.getBoundingClientRect().height; d.remove(); return Math.round(h); };
  const drift = () => { let m = 0; for (const t of window.ScrollTrigger?.getAll?.() || []) { if (t.trigger && t.vars?.start === 'top top') m = Math.max(m, Math.abs(t.start - (t.trigger.getBoundingClientRect().top + scrollY))); } return Math.round(m); };
  let hMin = innerHeight, hMax = innerHeight;
  const info = () => {
    hMin = Math.min(hMin, innerHeight); hMax = Math.max(hMax, innerHeight);
    const v = viewportInfo();
    return `${innerWidth}×${innerHeight} (da ${hMin} a ${hMax}) · densità ${devicePixelRatio}\n100vh ${unit('vh')} · 100svh ${unit('svh')} · fissate ${v.touch ? `${Math.round(v.large)}/${Math.round(v.small)}, riquadri ${Math.round(v.pin)}${v.bleed ? '' : ' (taglio intero)'}` : 'no (computer)'} · cambi finestra ${v.resizes} · sfasamento ${drift()} px`;
  };
  const infoEl = el.querySelector('[data-info]'); infoEl.style.whiteSpace = 'pre-wrap';
  infoEl.textContent = info();
  setInterval(() => { infoEl.textContent = info(); }, 700);

  /* contatore continuo: media sull'ultimo secondo */
  let frames = [], prev = performance.now(), sample = null;
  (function tick(now) {
    requestAnimationFrame(tick);
    const d = now - prev; prev = now;
    frames.push(d); if (sample) sample.push(d);
    let sum = 0, i = frames.length; while (i > 0 && sum < 1000) sum += frames[--i];
    frames = frames.slice(i);
    if (frames.length > 2) { fpsEl.textContent = Math.round(frames.length / (sum / 1000)); worstEl.textContent = Math.round(Math.max(...frames)); }
  })(prev);

  /* una corsa: si scorre tutta la pagina a velocità costante e si contano i fotogrammi */
  const SECS = 9;
  function run(label) {
    return new Promise((resolve) => {
      const max = root.scrollHeight - innerHeight, t0 = performance.now();
      lenis.scrollTo(0, { immediate: true, force: true });
      setTimeout(() => {
        sample = []; const start = performance.now();
        (function step() {
          const k = Math.min(1, (performance.now() - start) / (SECS * 1000));
          lenis.scrollTo(max * k, { immediate: true, force: true });
          if (k < 1) return requestAnimationFrame(step);
          const s = sample.slice(1).sort((a, b) => a - b); sample = null;
          const tot = s.reduce((a, b) => a + b, 0);
          resolve({ label, fps: s.length / (tot / 1000), p95: s[Math.floor(s.length * 0.95)] || 0, slow: s.filter((x) => x > 34).length, secs: (performance.now() - t0) / 1000 });
        })();
      }, 500);
    });
  }
  const CASES = [
    ['tutto acceso', {}],
    ['senza nome a finestra', { name: false }],
    ['senza vetri', { glass: false }],
    ['senza sfondo a linee', { field: false }],
    ['senza scene 3D', { scenes: false }],
    ['tutto spento', { name: false, glass: false, field: false, scenes: false }],
  ];
  const runBtn = el.querySelector('[data-run]'), copyBtn = el.querySelector('[data-copy]');
  runBtn.addEventListener('click', async () => {
    runBtn.disabled = true; copyBtn.hidden = true;
    const keep = { ...on }, rows = [];
    const head = `${navigator.userAgent}\n${info()}\n`;
    for (const [label, change] of CASES) {
      Object.assign(on, { name: true, glass: true, field: true, scenes: true }, change); apply();
      out.textContent = `${head}${rows.join('\n')}\n… ${label}`;
      const r = await run(label);
      rows.push(`${r.label.padEnd(22)} ${r.fps.toFixed(0).padStart(3)} f/s · 95% sotto ${r.p95.toFixed(0)} ms · lenti ${r.slow}`);
    }
    Object.assign(on, keep); apply();
    out.textContent = head + rows.join('\n');
    runBtn.disabled = false; copyBtn.hidden = false;
    lenis.scrollTo(0, { immediate: true, force: true });
  });
  copyBtn.addEventListener('click', () => { navigator.clipboard?.writeText(out.textContent).then(() => { copyBtn.textContent = 'Copiato'; }, () => {}); });
  apply();
}
