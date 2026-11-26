/* Liquid Glass Lab — 01 · Stack
 *
 * 1) Moteur de réfraction : pour chaque surface, on dessine sur un <canvas> une carte de
 *    déplacement (le long de la normale du bord arrondi), on la donne à feDisplacementMap,
 *    et on applique le filtre au backdrop via `backdrop-filter: url(#id)`.
 *    → 3 déplacements légèrement différents (R, V, B) = aberration chromatique.
 * 2) Lumière : angle du liseré + reflet spéculaire pilotés par le curseur.
 * 3) Composant : bouton + → pop-up (FLIP depuis le bouton) → pile d'items.
 */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const NS = 'http://www.w3.org/2000/svg';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SPRING = 'linear(0, 0.009, 0.035 2.1%, 0.141 4.4%, 0.723 12.9%, 0.938 16.7%, 1.017 19.4%, 1.077 22%, 1.121 24.7%, 1.149 27.5%, 1.159 30.5%, 1.143 34.4%, 1.113 38.3%, 1.054 44%, 1.013 50%, 0.995 56%, 0.99 63%, 1.001 80%, 1)';

  /* ---------- 1. Moteur de réfraction ---------- */

  // backdrop-filter: url(#svg) n'est réellement supporté que par Chromium.
  // Safari/Firefox ignorent la déclaration → repli CSS (flou + saturation).
  const canRefract = !!(navigator.userAgentData
    ? navigator.userAgentData.brands.some(b => /Chromium/.test(b.brand))
    : /Chrome\//.test(navigator.userAgent) && !/Firefox/.test(navigator.userAgent));

  const defs = $('#lg-defs');
  let fid = 0;

  /** Carte de déplacement d'un rectangle arrondi. 128 = neutre, écart = déplacement. */
  function displacementMap(w, h, r, bezel) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(w, h);
    const d = img.data;
    const hx = w / 2 - r, hy = h / 2 - r;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const px = x + .5 - w / 2, py = y + .5 - h / 2;
        const qx = Math.abs(px) - hx, qy = Math.abs(py) - hy;
        const ox = Math.max(qx, 0), oy = Math.max(qy, 0);
        const len = Math.hypot(ox, oy);
        const dist = -(len + Math.min(Math.max(qx, qy), 0) - r); // >0 à l'intérieur
        let vx = 0, vy = 0;
        if (dist > 0 && dist < bezel) {
          // normale sortante du bord
          let nx, ny;
          if (len > 0) { nx = ox / len * Math.sign(px); ny = oy / len * Math.sign(py); }
          else if (qx > qy) { nx = Math.sign(px); ny = 0; }
          else { nx = 0; ny = Math.sign(py); }
          const t = dist / bezel;                    // 0 au bord → 1 au centre du biseau
          const s = Math.pow(1 - t, 2.4);            // profil convexe : fort au bord, nul vers l'intérieur
          vx = -nx * s; vy = -ny * s;                // on échantillonne vers l'intérieur
        }
        const i = (y * w + x) * 4;
        d[i] = 128 + vx * 127; d[i + 1] = 128 + vy * 127; d[i + 2] = 128; d[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return c.toDataURL();
  }

  function mk(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  /** Crée un filtre réutilisable. update(w,h,r) régénère la carte pour une nouvelle taille. */
  function makeFilter({ scale = 24, bezel = 22, aberration = .06 }) {
    const id = 'lg-' + (++fid);
    const f = mk('filter', { id, filterUnits: 'userSpaceOnUse', x: 0, y: 0, 'color-interpolation-filters': 'sRGB' }, defs);
    const img = mk('feImage', { x: 0, y: 0, preserveAspectRatio: 'none', result: 'map' }, f);
    const chans = [['R', 1 + aberration, '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0'],
                   ['G', 1,              '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0'],
                   ['B', 1 - aberration, '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0']];
    const disp = [];
    chans.forEach(([n, k, m]) => {
      disp.push(mk('feDisplacementMap', { in: 'SourceGraphic', in2: 'map', xChannelSelector: 'R', yChannelSelector: 'G', result: 'd' + n }, f));
      mk('feColorMatrix', { in: 'd' + n, type: 'matrix', values: m, result: 'c' + n }, f);
    });
    mk('feBlend', { in: 'cR', in2: 'cG', mode: 'screen', result: 'rg' }, f);
    mk('feBlend', { in: 'rg', in2: 'cB', mode: 'screen' }, f);

    let key = '';
    return {
      url: `url(#${id})`,
      update(w, h, r) {
        w = Math.round(w); h = Math.round(h);
        if (!w || !h) return;
        const k = `${w}x${h}x${r}`;
        if (k === key) return;
        key = k;
        f.setAttribute('width', w); f.setAttribute('height', h);
        img.setAttribute('width', w); img.setAttribute('height', h);
        const url = displacementMap(w, h, Math.min(r, w / 2, h / 2), bezel);
        img.setAttribute('href', url);
        disp.forEach((n, i) => n.setAttribute('scale', scale * chans[i][1]));
      }
    };
  }

  // Un filtre par type de surface. Les items de la liste partagent le leur (même taille).
  const FILTERS = {
    fab:   { opts: { scale: 26, bezel: 24, aberration: .08 }, r: 34 },
    modal: { opts: { scale: 34, bezel: 30, aberration: .06 }, r: 32 },
    panel: { opts: { scale: 16, bezel: 14, aberration: .05 }, r: 22 },
    seg:   { opts: { scale: 14, bezel: 14, aberration: .05 }, r: 999 },
    item:  { opts: { scale: 22, bezel: 20, aberration: .06 }, r: 24 },
  };
  Object.values(FILTERS).forEach(f => f.filter = makeFilter(f.opts));

  // Suit la taille d'un élément et régénère sa carte
  const ro = new ResizeObserver(entries => {
    for (const e of entries) {
      const kind = e.target.dataset.glass;
      const F = FILTERS[kind];
      if (!F || kind === 'item') continue;
      F.filter.update(e.target.offsetWidth, e.target.offsetHeight, F.r);
    }
  });
  document.querySelectorAll('[data-glass]').forEach(el => {
    const F = FILTERS[el.dataset.glass];
    if (canRefract && F) el.style.setProperty('--rf', F.filter.url);
    ro.observe(el);
  });

  /* ---------- Mode de rendu (comparaison) ---------- */
  const segEl = $('.seg'), segBtns = [...segEl.querySelectorAll('button')];
  function setMode(mode) {
    const on = mode === 'svg' && canRefract;
    document.documentElement.classList.toggle('refract', on);
    segBtns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
    const active = segBtns.find(b => b.dataset.mode === mode);
    segEl.style.setProperty('--tx', active.offsetLeft - 4 + 'px');
    segEl.style.setProperty('--tw', active.offsetWidth + 'px');
    segEl.title = on ? 'Réfraction SVG (feDisplacementMap) + aberration chromatique'
      : canRefract ? 'CSS seul : flou + saturation' : 'Repli CSS : ce navigateur ne supporte pas backdrop-filter: url()';
  }
  segBtns.forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));
  if (!canRefract) segBtns[0].disabled = true;
  setMode(canRefract ? 'svg' : 'css');
  document.fonts && document.fonts.ready.then(() => setMode(canRefract ? 'svg' : 'css'));

  /* ---------- 2. Lumière dynamique ---------- */
  let raf = 0, px = innerWidth / 2, py = 0;
  addEventListener('pointermove', e => {
    px = e.clientX; py = e.clientY;
    if (!raf) raf = requestAnimationFrame(() => {
      raf = 0;
      document.querySelectorAll('.glass').forEach(el => {
        const r = el.getBoundingClientRect();
        if (r.bottom < 0 || r.top > innerHeight || r.width === 0) return;
        el.style.setProperty('--mx', px - r.left + 'px');
        el.style.setProperty('--my', py - r.top + 'px');
        const a = Math.atan2(py - (r.top + r.height / 2), px - (r.left + r.width / 2)) * 180 / Math.PI;
        el.style.setProperty('--a', a + 90 + 'deg');
      });
    });
  }, { passive: true });

  /* ---------- 3. Composant : + → pop-up → pile ---------- */
  const TINTS = [['Bleu', '#8fb4ff'], ['Rose', '#ff9ad5'], ['Menthe', '#7dffc4'], ['Ambre', '#ffd98a'], ['Gris', '#d4d7de']];
  const fab = $('#fab'), modal = $('#modal'), scrim = $('#scrim'), input = $('#m-input');
  const tintsEl = $('#tints');
  let tint = TINTS[0][1], items = [], isOpen = false;

  // Teintes
  TINTS.forEach(([name, c], i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'tint'; b.style.setProperty('--c', c);
    b.setAttribute('role', 'radio'); b.setAttribute('aria-label', name);
    b.setAttribute('aria-checked', String(i === 0));
    b.addEventListener('click', () => {
      tint = c;
      tintsEl.querySelectorAll('.tint').forEach(t => t.setAttribute('aria-checked', String(t === b)));
    });
    tintsEl.appendChild(b);
  });

  // Ouverture / fermeture : le pop-up naît du bouton (FLIP)
  function delta() {
    const f = fab.getBoundingClientRect(), m = modal.getBoundingClientRect();
    return `translate(${f.left + f.width / 2 - (m.left + m.width / 2)}px, ${f.top + f.height / 2 - (m.top + m.height / 2)}px) scale(.16)`;
  }
  function open() {
    if (isOpen) return; isOpen = true;
    modal.classList.add('open'); modal.removeAttribute('inert'); modal.setAttribute('aria-hidden', 'false');
    modal.style.marginTop = -modal.offsetHeight / 2 + 'px';
    FILTERS.modal.filter.update(modal.offsetWidth, modal.offsetHeight, 32);
    scrim.classList.add('on'); fab.classList.add('hide');
    const from = delta();
    modal.animate([{ transform: from, opacity: 0 }, { opacity: 1, offset: .25 }, { transform: 'none', opacity: 1 }],
      { duration: reduced ? 1 : 750, easing: SPRING, fill: 'backwards' });
    setTimeout(() => input.focus({ preventScroll: true }), reduced ? 0 : 250);
  }
  function close(focusFab = true) {
    if (!isOpen) return; isOpen = false;
    scrim.classList.remove('on'); modal.setAttribute('inert', ''); modal.setAttribute('aria-hidden', 'true');
    const a = modal.animate([{ transform: 'none', opacity: 1 }, { opacity: 0, offset: .8 }, { transform: delta(), opacity: 0 }],
      { duration: reduced ? 1 : 380, easing: 'cubic-bezier(.5,0,.8,.4)', fill: 'forwards' });
    a.onfinish = () => { modal.classList.remove('open'); a.cancel(); fab.classList.remove('hide'); if (focusFab) fab.focus({ preventScroll: true }); };
  }
  fab.addEventListener('click', open);
  scrim.addEventListener('click', () => close());
  $('#m-cancel').addEventListener('click', () => close());
  addEventListener('keydown', e => { if (e.key === 'Escape') close(); });

  // Pile : les éléments alternent haut / bas autour du bouton
  const listTop = $('#list-top'), listBottom = $('#list-bottom');
  const when = t => {
    const s = (Date.now() - t) / 1000;
    return s < 10 ? "à l'instant" : s < 60 ? 'il y a ' + Math.floor(s) + ' s' : s < 3600 ? 'il y a ' + Math.floor(s / 60) + ' min' : new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  };
  const ITEM_H = 64;
  function sizeItemFilter() { FILTERS.item.filter.update(listTop.clientWidth, ITEM_H, 24); }
  new ResizeObserver(sizeItemFilter).observe(listTop);

  function build(it) {
    const li = document.createElement('li'); li.className = 'slot'; li.dataset.id = it.id;
    const inner = document.createElement('div'); inner.className = 'slot-in';
    const card = document.createElement('article'); card.className = 'glass item'; card.dataset.glass = 'item';
    card.style.setProperty('--tint', it.tint);
    if (canRefract) card.style.setProperty('--rf', FILTERS.item.filter.url);
    card.innerHTML = '<span class="dot"></span><div class="body"><p class="text"></p><time></time></div><button class="del" type="button" aria-label="Supprimer">×</button>';
    card.querySelector('.text').textContent = it.text;
    card.querySelector('time').textContent = when(it.t);
    card.querySelector('.del').addEventListener('click', () => remove(it.id, li));
    inner.appendChild(card); li.appendChild(inner);
    return li;
  }
  // haut : le nouveau s'ajoute en bas de la colonne (contre le bouton) ; bas : il s'ajoute en haut (contre le bouton)
  function place(it, li) { it.side === 'top' ? listTop.appendChild(li) : listBottom.prepend(li); }
  function persist() { try { localStorage.setItem('lg-stack-v2', JSON.stringify(items)); } catch (_) {} }
  function add(text, color, animate = true) {
    const side = items.length % 2 === 0 ? 'top' : 'bottom';
    const it = { id: Date.now() + Math.random(), text, tint: color, t: Date.now(), side };
    items.push(it);
    const li = build(it);
    place(it, li);
    if (animate) requestAnimationFrame(() => requestAnimationFrame(() => li.classList.add('in')));
    else li.classList.add('in');
    persist();
  }
  function remove(id, li) {
    items = items.filter(i => i.id !== id);
    li.classList.add('out'); li.classList.remove('in');
    setTimeout(() => li.remove(), reduced ? 0 : 650);
    persist();
  }

  modal.addEventListener('submit', e => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) { input.focus(); return; }
    close();
    setTimeout(() => { add(text, tint); }, reduced ? 0 : 260);
    input.value = '';
  });

  // Chargement
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem('lg-stack-v2') || 'null'); } catch (_) {}
  if (saved && saved.length) {
    items = saved;
    items.forEach(it => { const li = build(it); place(it, li); li.classList.add('in'); });
  } else {
    [['Tester la réfraction', '#8fb4ff'], ['Comparer avec le mode CSS seul', '#7dffc4'], ['Ajouter mon premier élément', '#ffd98a']]
      .forEach(([t, c]) => add(t, c, false));
  }
  sizeItemFilter();
  if (location.hash === '#open') setTimeout(open, 300); // lien direct vers le pop-up
  setInterval(() => items.forEach(it => { const t = document.querySelector(`[data-id="${it.id}"] time`); if (t) t.textContent = when(it.t); }), 30000);
})();
