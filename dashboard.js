/* Liquid Glass Lab — 03 · Tableau de bord
 *
 * 1) Réfraction : pour chaque surface [data-glass], une carte de déplacement dessinée sur <canvas>
 *    alimente un filtre SVG feDisplacementMap appliqué au backdrop (Chromium uniquement ; repli = flou).
 *    Ici le contenu réfracté est la VRAIE page (HTML vivant) — pas une scène WebGL.
 * 2) Pastilles « gouttes » (menu, sélecteurs) : elles GRANDISSENT sur place, puis BOUGENT (ressorts).
 * 3) Carte Wallet : une forme abstraite se déforme derrière le verre et suit le pointeur ;
 *    une goutte de verre suit aussi le pointeur et déforme le texte de la carte ; la carte s'incline.
 */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const NS = 'http://www.w3.org/2000/svg';
  const html = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a, b) => Math.min(Math.max(v, a), b);

  /* ---------- Icônes ---------- */
  // Les icônes Iconly « Bulk » ont une partie pleine et une partie décolorée (opacity .4).
  // La partie pleine reste nette ; l'autre devient douce : dégradé qui s'efface + léger flou.
  let iconId = 0;
  function soften(el) {
    const svg = el.querySelector('svg');
    const faded = svg ? svg.querySelectorAll('[opacity]') : [];
    if (!faded.length) return;
    const id = 'icf' + (++iconId);
    svg.insertAdjacentHTML('afterbegin', `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".62"/><stop offset="1" stop-color="currentColor" stop-opacity=".18"/></linearGradient></defs>`);
    faded.forEach(p => { p.removeAttribute('opacity'); p.setAttribute('fill', `url(#${id})`); p.style.filter = 'blur(.9px)'; });
  }
  $$('[data-icon]').forEach(el => { el.classList.add('ic'); el.innerHTML = window.ICONS[el.dataset.icon] || ''; soften(el); });

  /* ---------- 1. Réfraction ---------- */
  const canRefract = !!(navigator.userAgentData
    ? navigator.userAgentData.brands.some(b => /Chromium/.test(b.brand))
    : /Chrome\//.test(navigator.userAgent) && !/Firefox/.test(navigator.userAgent));

  const defs = $('#lg-defs');
  let fid = 0;
  const mk = (tag, attrs, parent) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    parent && parent.appendChild(e); return e;
  };

  // Carte de déplacement : 128 = neutre ; l'écart suit la normale du bord arrondi (profil convexe)
  function displacementMap(w, h, r, bezel) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d'), img = ctx.createImageData(w, h), d = img.data;
    const hx = w / 2 - r, hy = h / 2 - r;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const px = x + .5 - w / 2, py = y + .5 - h / 2;
      const qx = Math.abs(px) - hx, qy = Math.abs(py) - hy;
      const ox = Math.max(qx, 0), oy = Math.max(qy, 0), len = Math.hypot(ox, oy);
      const dist = -(len + Math.min(Math.max(qx, qy), 0) - r);
      let vx = 0, vy = 0;
      if (dist > 0 && dist < bezel) {
        let nx, ny;
        if (len > 0) { nx = ox / len * Math.sign(px); ny = oy / len * Math.sign(py); }
        else if (qx > qy) { nx = Math.sign(px); ny = 0; } else { nx = 0; ny = Math.sign(py); }
        const s = Math.pow(1 - dist / bezel, 2.4);
        vx = -nx * s; vy = -ny * s;
      }
      const i = (y * w + x) * 4;
      d[i] = 128 + vx * 127; d[i + 1] = 128 + vy * 127; d[i + 2] = 128; d[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return c.toDataURL();
  }

  // Réglages par type de surface (px). Volontairement discrets, sauf la goutte (lens).
  const KINDS = {
    panel: { bezel: 24, scale: 10, aberration: 0 },     // grandes cartes : 1 seule passe (coût)
    pill:  { bezel: 16, scale: 11, aberration: 0 },     // pastilles & boutons : pas de frange (elle assombrissait le verre posé dans une carte)
    lens:  { bezel: 46, scale: 30, aberration: .07 },
    knob:  { bezel: 24, scale: 20, aberration: 0 },     // bille de l'interrupteur de thème   // goutte qui suit le pointeur : déformation franche
  };

  function makeFilter(kind) {
    const K = KINDS[kind] || KINDS.panel;
    const id = 'lg-' + (++fid);
    const f = mk('filter', { id, filterUnits: 'userSpaceOnUse', x: 0, y: 0, 'color-interpolation-filters': 'sRGB' }, defs);
    const img = mk('feImage', { x: 0, y: 0, preserveAspectRatio: 'none', result: 'map' }, f);
    const disp = [];
    if (K.aberration) {
      [['R', '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0', 1 + K.aberration], ['G', '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0', 1], ['B', '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0', 1 - K.aberration]]
        .forEach(([n, m, k]) => {
          disp.push([mk('feDisplacementMap', { in: 'SourceGraphic', in2: 'map', xChannelSelector: 'R', yChannelSelector: 'G', result: 'd' + n }, f), k]);
          mk('feColorMatrix', { in: 'd' + n, type: 'matrix', values: m, result: 'c' + n }, f);
        });
      mk('feBlend', { in: 'cR', in2: 'cG', mode: 'screen', result: 'rg' }, f);
      mk('feBlend', { in: 'rg', in2: 'cB', mode: 'screen' }, f);
    } else {
      disp.push([mk('feDisplacementMap', { in: 'SourceGraphic', in2: 'map', xChannelSelector: 'R', yChannelSelector: 'G' }, f), 1]);
    }
    let key = '';
    return {
      url: `url(#${id})`,
      update(w, h, r) {
        w = Math.round(w); h = Math.round(h);
        if (!w || !h) return;
        r = Math.min(r, w / 2, h / 2);
        const k = `${w}x${h}x${Math.round(r)}`;
        if (k === key) return; key = k;
        f.setAttribute('width', w); f.setAttribute('height', h);
        img.setAttribute('width', w); img.setAttribute('height', h);
        img.setAttribute('href', displacementMap(w, h, r, Math.min(K.bezel, Math.min(w, h) / 2)));
        disp.forEach(([n, k2]) => n.setAttribute('scale', K.scale * k2));
      },
    };
  }

  const registry = new Map();
  const radiusOf = (el, w, h) => {
    const v = getComputedStyle(el).borderTopLeftRadius;
    return v.endsWith('%') ? parseFloat(v) / 100 * Math.min(w, h) : parseFloat(v) || 0;
  };
  const pending = new Set();
  let rafId = 0;
  function flush() { rafId = 0; pending.forEach(el => { const e = registry.get(el); if (e) e.filter.update(el.offsetWidth, el.offsetHeight, radiusOf(el, el.offsetWidth, el.offsetHeight)); }); pending.clear(); }
  const ro = new ResizeObserver(entries => { entries.forEach(e => pending.add(e.target)); if (!rafId) rafId = requestAnimationFrame(flush); });
  function registerGlass(el) {      // aussi appelée pour les widgets ajoutés plus tard par l'utilisateur
    if (registry.has(el)) return;
    const filter = makeFilter(el.dataset.glass);
    registry.set(el, { filter });
    if (canRefract) el.style.setProperty('--rf', filter.url);
    ro.observe(el);
  }
  $$('[data-glass]').forEach(registerGlass);

  /* ---------- 2. Pastille « goutte » : elle GRANDIT, puis elle BOUGE ----------
   * Un capsule dont chaque extrémité est un ressort (xlo/xhi, ylo/yhi). Au changement de cible :
   *   1. elle gonfle SUR PLACE (swell) pendant GROW_MS ;
   *   2. l'extrémité avant part, puis l'arrière la rejoint (léger étirement liquide) ;
   *   3. elle se dégonfle en arrivant et se pose avec un petit rebond.
   * Sa taille CSS ne change jamais (sinon la carte de réfraction serait recalculée à chaque image) :
   * on joue uniquement sur transform: translate + scale.
   */
  const ch = (x = 0, w = 18, z = .7) => ({ x, v: 0, t: x, w, z });
  const stepCh = (c, dt) => { c.v += (c.w * c.w * (c.t - c.x) - 2 * c.z * c.w * c.v) * dt; c.x += c.v * dt; };
  const settled = c => Math.abs(c.v) < .02 && Math.abs(c.t - c.x) < .02;
  const GROW_MS = 85;                  // ms de gonflement sur place AVANT de bouger
  const GROW_SCALE = 1.2;              // taille atteinte avant le départ
  const FOLLOW_LAG = 40;               // ms entre le départ de l'avant et celui de l'arrière
  const gliders = new Set();
  let gRaf = 0, gLast = 0;

  function glider(group, thumb, { hover = false, items }) {
    const g = { group, thumb, hover, items, base: { w: 0, h: 0 }, init: false, pend: [],
      xlo: ch(), xhi: ch(), ylo: ch(), yhi: ch(), press: ch(1, 38, .42), swell: ch(1, 28, .55), alpha: ch(hover ? 0 : 1, 36, 1) };
    g.chs = () => [g.xlo, g.xhi, g.ylo, g.yhi, g.press, g.swell, g.alpha];
    g.measure = () => {
      const list = items();
      g.base.w = Math.max(...list.map(e => e.offsetWidth)); g.base.h = Math.max(...list.map(e => e.offsetHeight));
      thumb.style.width = g.base.w + 'px'; thumb.style.height = g.base.h + 'px';
    };
    g.to = (el, instant) => {
      if (!el) return;
      g.measure();
      const T = { xlo: el.offsetLeft, xhi: el.offsetLeft + el.offsetWidth, ylo: el.offsetTop, yhi: el.offsetTop + el.offsetHeight };
      if (!g.init || instant || reduced) {
        ['xlo', 'xhi', 'ylo', 'yhi'].forEach(k => { g[k].x = g[k].t = T[k]; g[k].v = 0; });
        g.init = true; g.pend = []; render(g); return;
      }
      const now = performance.now(), grow = hover ? 0 : GROW_MS, lag = hover ? 0 : FOLLOW_LAG;
      g.pend = [];
      ['x', 'y'].forEach(a => {
        const lo = g[a + 'lo'], hi = g[a + 'hi'];
        const cNow = (lo.t + hi.t) / 2, cNew = (T[a + 'lo'] + T[a + 'hi']) / 2;
        if (Math.abs(cNew - cNow) < 1) { lo.t = T[a + 'lo']; hi.t = T[a + 'hi']; return; }
        const up = cNew > cNow, lead = up ? hi : lo, trail = up ? lo : hi;
        lead.w = 26; lead.z = .8; trail.w = 23; trail.z = .72;
        g.pend.push({ c: lead, t: T[a + (up ? 'hi' : 'lo')], at: now + grow });
        g.pend.push({ c: trail, t: T[a + (up ? 'lo' : 'hi')], at: now + grow + lag });
      });
      if (!hover) { g.swell.t = GROW_SCALE; g.pend.push({ c: g.swell, t: 1, at: now + grow + lag + 70 }); }
      wake(g);
    };
    g.fade = a => { g.alpha.t = a; wake(g); };
    g.push = p => { g.press.t = p; wake(g); };
    return g;
  }
  function wake(g) { gliders.add(g); if (!gRaf) { gLast = performance.now(); gRaf = requestAnimationFrame(tick); } }
  function render(g) {
    const w = Math.max(g.xhi.x - g.xlo.x, 6), h = Math.max(g.yhi.x - g.ylo.x, 6);
    const cx = (g.xlo.x + g.xhi.x) / 2, cy = (g.ylo.x + g.yhi.x) / 2, k = g.press.x * g.swell.x;
    g.thumb.style.transform = `translate(${cx - g.base.w / 2}px, ${cy - g.base.h / 2}px) scale(${w / g.base.w * k}, ${h / g.base.h * k})`;
    if (g.hover) g.thumb.style.opacity = clamp(g.alpha.x, 0, 1);
  }
  function tick(now) {
    const dt = Math.min(Math.max((now - gLast) / 1000, 0), .04); gLast = now;   // jamais négatif : un pas de temps négatif ferait diverger les ressorts
    const n = Math.max(1, Math.ceil(dt / (1 / 240))), h = dt / n;
    gliders.forEach(g => {
      g.pend = g.pend.filter(p => { if (p.at <= now) { p.c.t = p.t; return false; } return true; });
      for (let i = 0; i < n; i++) g.chs().forEach(c => stepCh(c, h));
      render(g);
      if (!g.pend.length && g.chs().every(settled)) gliders.delete(g);
    });
    gRaf = gliders.size ? requestAnimationFrame(tick) : 0;
  }

  function bindGroup(group, itemSel, thumbSel, hoverSel, onPick) {
    const items = () => $$(itemSel, group);
    const main = glider(group, $(thumbSel, group), { items });
    const hov = glider(group, $(hoverSel, group), { items, hover: true });
    const active = () => items().find(b => b.matches('.is-active,[aria-pressed="true"]'));
    items().forEach(b => {
      b.addEventListener('pointerdown', () => main.push(1.07));
      b.addEventListener('pointerenter', e => { if (e.pointerType === 'touch') return; const first = hov.alpha.t === 0; hov.to(b, first); hov.fade(b === active() ? 0 : 1); });
      b.addEventListener('click', () => { main.push(1); onPick && onPick(b); });
    });
    addEventListener('pointerup', () => main.push(1));
    group.addEventListener('pointerleave', () => hov.fade(0));
    return { main, hov, sync: instant => { main.to(active(), instant); hov.measure(); } };
  }

  /* ---------- Toast ---------- */
  const toastEl = $('#toast'); let tt = 0;
  function toast(msg) { toastEl.textContent = msg; toastEl.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => toastEl.classList.remove('on'), 2200); }
  $$('[data-msg]').forEach(b => b.addEventListener('click', () => toast(`${b.dataset.msg} : non inclus dans cette maquette`)));

  /* ---------- Mode de rendu · repères · thème ---------- */
  const mode = $('#mode');
  const modeG = bindGroup(mode, 'button', '.seg-thumb', '.seg-hover', b => setMode(b.dataset.m));
  function setMode(m) {
    html.classList.toggle('refract', m === 'svg' && canRefract);
    $$('button', mode).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.m === m)));
    modeG.sync();
  }
  if (!canRefract) { $('button[data-m="svg"]', mode).disabled = true; mode.title = 'Ce navigateur ne supporte pas backdrop-filter: url() : repli CSS'; }

  // Interrupteur de thème : une bille de verre glisse dans une rainure (elle grandit, puis bouge, comme les autres pastilles)
  const themeSw = $('#theme-btn');
  const themeG = bindGroup(themeSw, '.tsw-slot', '.tsw-knob', '.seg-hover', null);
  function setTheme(t) {
    html.dataset.theme = t;
    try { localStorage.setItem('lg-dash-theme', t); } catch (_) {}
    themeSw.setAttribute('aria-checked', String(t === 'light'));
    themeSw.setAttribute('aria-label', t === 'light' ? 'Thème clair (activer le sombre)' : 'Thème sombre (activer le clair)');
    $$('.tsw-slot', themeSw).forEach(s => s.classList.toggle('is-active', s.dataset.t === t));
    themeG.sync();
  }
  themeSw.addEventListener('pointerdown', () => themeG.main.push(1.1));
  themeSw.addEventListener('click', () => setTheme(html.dataset.theme === 'light' ? 'dark' : 'light'));

  /* ---------- Navigation latérale ---------- */
  const nav = $('#nav');
  const navG = bindGroup(nav, '.nav-i', '.nav-thumb', '.nav-hover', b => {
    $$('.nav-i', nav).forEach(o => { o.classList.toggle('is-active', o === b); o.toggleAttribute('aria-current', o === b); });
    navG.sync();
    const ic = $('.ic', b);
    if (ic && !reduced) ic.animate([{ transform: 'scale(1)' }, { transform: 'scale(.78,1.2)', offset: .25 }, { transform: 'scale(1.14,.9)', offset: .55 }, { transform: 'scale(1)' }], { duration: 420, easing: 'ease-out' });
    if (b.dataset.label !== 'Tableau de bord') toast(`${b.dataset.label} : vue non incluse dans cette maquette`);
  });

  /* ---------- Barre du haut ---------- */
  /* ---------- Application courante : choisie sur l'écran d'accueil (lock.html), reçue par l'adresse ?app=<id> ---------- */
  const APP = LGApps.current();
  LGApps.setCurrent(APP.id);
  document.title = `Liquid Glass Lab — ${APP.name} · Tableau de bord`;
  $('.who b').textContent = APP.name;
  $('#acct').setAttribute('aria-label', `Application ${APP.name} : retour à l'écran d'accueil`);
  $('#mcode').textContent = APP.code;
  $('#k-last').textContent = `···· ${APP.last4}`;
  $('#k-pend').innerHTML = `${APP.pending} <i>transaction${APP.pending > 1 ? 's' : ''}</i>`;
  $('#wallet').setAttribute('aria-label', `Carte Genius Pay de ${APP.name} : solde disponible 0 XOF, collecté 0 XOF, ${APP.pending} transaction${APP.pending > 1 ? 's' : ''} en attente. Entrée pour afficher le code marchand.`);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  $('#tx').innerHTML = APP.transactions.map(t => `<li><span class="t"><b>${esc(t.id)}</b><small>${esc(t.d)}</small></span><span class="amt"><b>${(t.amt).toLocaleString('fr-FR')} XOF</b><em class="st">${esc(t.st)}</em></span></li>`).join('');
  const NO_TX = 'Aucune transaction pour le moment.', NO_MATCH = 'Aucune transaction ne correspond.';
  const q = $('#q'), rows = $$('#tx li'), none = $('#none');
  none.textContent = APP.transactions.length ? NO_MATCH : NO_TX; none.hidden = APP.transactions.length > 0;
  $('.search kbd').textContent = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl K';
  q.addEventListener('input', () => {
    const v = q.value.trim().toLowerCase(); let shown = 0;
    rows.forEach(li => { const ok = !v || li.textContent.toLowerCase().includes(v); li.hidden = !ok; shown += ok; });
    none.textContent = APP.transactions.length ? NO_MATCH : NO_TX; none.hidden = shown > 0;
  });
  addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); q.focus(); q.select(); } });
  $('#bell').addEventListener('click', () => toast('Aucune nouvelle notification'));
  $('#acct').addEventListener('click', () => { location.href = 'lock.html'; });   // retour à l'écran d'accueil (choix de l'application)

  /* ---------- Période du graphique ---------- */
  const LABELS = {
    week: ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'],
    month: ['1', '5', '10', '15', '20', '25', '30'],
    year: ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc'],
  };
  const seg = $('#seg'), xl = $('#xl');
  const segG = bindGroup(seg, 'button', '.seg-thumb', '.seg-hover', b => setPeriod(b.dataset.p));

  /* --- plusieurs courbes affichées d'emblée ; des boutons (tags) les masquent ou les affichent d'un clic.
         Aucun point en permanence ; au survol, UN point par courbe visible suit le curseur et une petite carte donne les valeurs (démo) --- */
  const plot = $('#plot'), svg = $('#plot-svg'), pcard = $('#tip'), chips = $('#chips');
  const N = 40;                                           // échantillons invisibles : ils ne servent qu'à la finesse des courbes
  const DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
  const MONTHS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
  const PERIODS = {
    week: { seed: 1.3, label: p => DAYS[Math.round(p * 6)] },
    month: { seed: 2.1, label: p => `${Math.round(1 + p * 29)} novembre` },
    year: { seed: 3.4, label: p => MONTHS[Math.round(p * 11)] },
  };
  const fmt = n => Math.round(n).toLocaleString('fr-FR');
  const money = (v, scale) => fmt(Math.round(v * scale / 100) * 100) + ' XOF';
  const SERIES = [
    { id: 'vol', k: 1, area: true, label: 'Volume', seed: 0, show: v => money(v, 250000) },
    { id: 'pend', k: 2, label: 'En attente', seed: 1.7, show: v => money(v, 60000) },
    { id: 'tx', k: 3, label: 'Transactions', seed: 3.1, show: v => `${Math.round(v * 60)}` },
  ];
  const visible = { vol: true, pend: false, tx: false };       // par défaut : seul le volume est visible
  const mapObj = (o, f) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, f(v, k)]));
  let period = 'month', curData = null, anim = 0, hoverLoop = 0, focusedKb = false;

  function makeData(p) {                                  // courbes douces : quelques ondulations lentes, aucun bruit
    const T = 6.283, out = {};
    SERIES.forEach(s => {
      const sd = PERIODS[p].seed + s.seed;
      out[s.id] = Array.from({ length: N }, (_, i) => { const x = i / (N - 1);
        return clamp(.44 + .2 * Math.sin(T * (x * (.8 + .18 * s.k) + sd)) + .1 * Math.sin(T * (x * (2 + .25 * s.k) + sd * 1.7)) + (s.k === 1 ? .1 * x : 0), .12, .88); });
    });
    return out;
  }
  // valeur de la courbe lissée à un indice fractionnaire (même spline que le tracé) : le point reste exactement sur la courbe
  const cr = (v, f) => {
    const i = clamp(Math.floor(f), 0, v.length - 2), t = f - i;
    const p0 = v[Math.max(i - 1, 0)], p1 = v[i], p2 = v[i + 1], p3 = v[Math.min(i + 2, v.length - 1)];
    return .5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
  };

  const geo = { w: 0, h: 0, px: 14, top: 16, bot: 14 };
  svg.innerHTML = '<defs><linearGradient id="areaG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--s1)" stop-opacity=".3"/><stop offset="1" stop-color="var(--s1)" stop-opacity="0"/></linearGradient></defs>';
  const gridLines = [0, 1, 2].map(() => mk('line', { class: 'gridl' }, svg));
  const TICKS = 7;
  const vGrid = Array.from({ length: TICKS }, () => mk('line', { class: 'vgrid' }, svg));
  const axis = mk('line', { class: 'axis' }, svg);
  const layers = SERIES.map(s => {
    const g = mk('g', { class: `ser s${s.k}`, 'data-s': s.id }, svg);
    return { s, g, area: s.area ? mk('path', { fill: 'url(#areaG)', stroke: 'none' }, g) : null, line: mk('path', { class: 'line' }, g) };
  });
  const guide = mk('line', { class: 'guide' }, svg);
  layers.forEach(L => { L.hv = mk('circle', { class: `hv h${L.s.k}`, r: 5.4 }, svg); L.g.classList.toggle('off', !visible[L.s.id]); });

  // petite carte : construite une fois ; seules les valeurs changent (et les lignes des courbes masquées disparaissent)
  pcard.innerHTML = '<div class="pc-t"></div>' + SERIES.map(s => `<div class="pc-r" data-k="${s.id}"><i></i><b>${s.label}</b><span></span></div>`).join('') + '<div class="pc-f">Données de démonstration</div>';
  const pcT = $('.pc-t', pcard), pcRows = Object.fromEntries($$('.pc-r', pcard).map(r => [r.dataset.k, r]));

  const X = p => geo.px + (geo.w - 2 * geo.px) * p;
  const Y = v => geo.top + (geo.h - geo.top - geo.bot) * (1 - v);
  function bez(pts) {                                    // Catmull-Rom → Bézier : courbe continue, sans cassure
    let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      d += `C${(p1[0] + (p2[0] - p0[0]) / 6).toFixed(1)},${(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) / 6).toFixed(1)},${(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
    }
    return d;
  }
  function renderPlot() {
    if (!curData || !geo.w) return;
    const bottom = geo.h - geo.bot;
    gridLines.forEach((l, i) => { const y = geo.top + (bottom - geo.top) * (i + 1) / 4; l.setAttribute('x1', 0); l.setAttribute('x2', geo.w); l.setAttribute('y1', y); l.setAttribute('y2', y); });
    vGrid.forEach((l, i) => { const x = X(i / (TICKS - 1)); l.setAttribute('x1', x); l.setAttribute('x2', x); l.setAttribute('y1', geo.top); l.setAttribute('y2', bottom); });
    axis.setAttribute('x1', 0); axis.setAttribute('x2', geo.w); axis.setAttribute('y1', bottom); axis.setAttribute('y2', bottom);
    layers.forEach(L => {
      const pts = curData[L.s.id].map((v, i) => [X(i / (N - 1)), Y(v)]);
      L.line.setAttribute('d', bez(pts));
      if (L.area) L.area.setAttribute('d', `${bez(pts)}L${X(1).toFixed(1)},${bottom.toFixed(1)}L${X(0).toFixed(1)},${bottom.toFixed(1)}Z`);
    });
    drawHover();
  }

  // point suivi : position (0..1) et intensité pilotées par des ressorts pour un suivi fluide
  const hp = ch(.5, 30, .9), hs = ch(0, 20, 1);
  function drawHover() {
    if (!curData || !geo.w) return;
    const p = clamp(hp.x, 0, 1), x = X(p), f = p * (N - 1);
    const shown = SERIES.filter(s => visible[s.id]), vis = shown.length ? clamp(hs.x, 0, 1) : 0;
    guide.setAttribute('x1', x); guide.setAttribute('x2', x); guide.setAttribute('y1', 6); guide.setAttribute('y2', geo.h - geo.bot);
    guide.style.opacity = (.34 * vis).toFixed(3);
    layers.forEach(L => {
      const on = visible[L.s.id], v = cr(curData[L.s.id], f);
      L.hv.setAttribute('cx', x.toFixed(1)); L.hv.setAttribute('cy', Y(v).toFixed(1)); L.hv.style.opacity = (on ? vis : 0).toFixed(3);
      const row = pcRows[L.s.id]; row.hidden = !on; $('span', row).textContent = L.s.show(v);
    });
    pcT.textContent = PERIODS[period].label(p);
    const w = pcard.offsetWidth || 210, right = x + 18 + w <= geo.w;                // la carte se place du côté où il y a de la place
    pcard.style.left = clamp(right ? x + 18 : x - 18 - w, 0, Math.max(geo.w - w, 0)) + 'px';
    pcard.classList.toggle('on', vis > .05);
  }
  function hoverTick(now) {
    const dt = Math.min(Math.max((now - (hoverTick.t || now)) / 1000, 0), .04); hoverTick.t = now;
    const n = Math.max(1, Math.ceil(dt / (1 / 240))), h = dt / n;
    for (let i = 0; i < n; i++) { stepCh(hp, h); stepCh(hs, h); }
    drawHover();
    if (settled(hp) && settled(hs)) { hoverLoop = 0; hoverTick.t = 0; return; }
    hoverLoop = requestAnimationFrame(hoverTick);
  }
  function follow(p, show) {
    hp.t = clamp(p, 0, 1); if (show !== undefined) hs.t = show ? 1 : 0;
    if (reduced) { hp.x = hp.t; hs.x = hs.t; drawHover(); return; }
    if (!hoverLoop) hoverLoop = requestAnimationFrame(hoverTick);
  }
  const posAt = clientX => { const r = plot.getBoundingClientRect(); return (clientX - r.left - geo.px) / (r.width - 2 * geo.px); };
  plot.addEventListener('pointerenter', e => { if (hs.x < .05) hp.x = clamp(posAt(e.clientX), 0, 1); follow(posAt(e.clientX), true); });
  plot.addEventListener('pointermove', e => follow(posAt(e.clientX), true));
  plot.addEventListener('pointerleave', () => { if (!focusedKb) follow(hp.t, false); });
  plot.addEventListener('focus', () => { if (hs.x < .05) hp.x = hp.t = .5; focusedKb = true; follow(hp.t, true); });
  plot.addEventListener('blur', () => { focusedKb = false; follow(hp.t, false); });
  plot.addEventListener('keydown', e => {
    const step = 3 / (N - 1); let p = hp.t;
    if (e.key === 'ArrowRight') p += step; else if (e.key === 'ArrowLeft') p -= step; else if (e.key === 'Home') p = 0; else if (e.key === 'End') p = 1; else return;
    e.preventDefault(); follow(p, true);
    const pp = clamp(p, 0, 1), txt = SERIES.filter(s => visible[s.id]).map(s => `${s.label.toLowerCase()} ${s.show(cr(curData[s.id], pp * (N - 1)))}`).join(', ');
    plot.setAttribute('aria-label', `${PERIODS[period].label(pp)} : ${txt || 'aucune courbe affichée'}. Flèches gauche et droite pour parcourir.`);
  });
  new ResizeObserver(() => {
    geo.w = plot.clientWidth; geo.h = plot.clientHeight;
    svg.setAttribute('viewBox', `0 0 ${geo.w} ${geo.h}`);
    renderPlot();
  }).observe(plot);

  // boutons-tags : un clic masque / affiche la courbe correspondante
  chips.addEventListener('click', e => {
    const b = e.target.closest('.vchip'); if (!b) return;
    const on = b.getAttribute('aria-pressed') !== 'true';
    b.setAttribute('aria-pressed', String(on)); visible[b.dataset.c] = on;
    layers.find(L => L.s.id === b.dataset.c).g.classList.toggle('off', !on);
    if (!reduced) b.animate([{ transform: 'scale(1)' }, { transform: 'scale(.9)', offset: .35 }, { transform: 'scale(1)' }], { duration: 380, easing: 'cubic-bezier(.2,1.3,.4,1)' });
    drawHover();
  });

  // les courbes se transforment en douceur au changement de période (chacune avec un léger décalage) ; au premier affichage elles montent depuis une ligne plate
  const easeBack = k => { const c1 = 1.1, c3 = c1 + 1; return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); };
  function setCurves(instant) {
    const target = makeData(period), from = curData ? mapObj(curData, a => a.slice()) : mapObj(target, a => a.map(() => .03));
    cancelAnimationFrame(anim);
    if (instant || reduced) { curData = target; renderPlot(); return; }
    const t0 = performance.now(), D = 950;
    (function step(now) {
      const t = now - t0; let done = true;
      curData = mapObj(target, (arr, id) => {
        const k = clamp((t - SERIES.findIndex(s => s.id === id) * 100) / D, 0, 1); if (k < 1) done = false;
        const e = easeBack(k);
        return arr.map((v, i) => from[id][i] + (v - from[id][i]) * e);
      });
      renderPlot();
      if (!done) anim = requestAnimationFrame(step);
    })(t0);
  }
  function setPeriod(p, instant) {
    period = p;
    $$('button', seg).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.p === p)));
    segG.sync(instant);
    xl.innerHTML = LABELS[p].map(l => `<span>${l}</span>`).join('');
    setCurves(!!instant && !!curData);
    if (instant || reduced) return;
    $$('span', xl).forEach((el, i) => el.animate([{ transform: 'translateY(12px) scale(.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 500, delay: i * 30, easing: 'cubic-bezier(.2,1.4,.4,1)', fill: 'backwards' }));
  }

  /* ---------- 3. Carte Genius Pay : lumière liquide, goutte de verre, inclinaison ---------- */
  const wrap = $('#wwrap'), card = $('#wallet'), lens = $('#lens');
  let editing = false;
  const fx = { hover: false, px: 0, py: 0 };
  const tiltX = ch(0, 15, .65), tiltY = ch(0, 15, .65), cs = ch(1, 17, .6);
  const lx = ch(0, 24, .75), ly = ch(0, 24, .75), ls = ch(0, 22, .55), hov = ch(0, 11, 1);
  const flipA = ch(0, 9, .74), rip = ch(0, 10, .8);                 // angle de retournement (0 → 180°) ; onde de la goutte
  let flipped = false, lensHold = false, ripTimer = 0;
  const o1x = ch(30, 6, .85), o1y = ch(35, 6, .85), o2x = ch(72, 5, .85), o2y = ch(72, 5, .85);   // halos de lumière (en %)
  const LENS = 92;

  function pointerPos(e) { const r = wrap.getBoundingClientRect(); fx.px = e.clientX - r.left; fx.py = e.clientY - r.top; }
  if (!reduced) {
    wrap.addEventListener('pointerenter', e => {
      if (e.pointerType === 'touch' || editing) return;
      pointerPos(e); fx.hover = true;
      if (ls.x < .05) { lx.x = fx.px; ly.x = fx.py; }
    });
    wrap.addEventListener('pointermove', e => { if (e.pointerType !== 'touch' && !editing) pointerPos(e); });
    wrap.addEventListener('pointerleave', () => { fx.hover = false; });
  }
  let fxLast = performance.now(), fxVisible = true;
  new IntersectionObserver(es => { fxVisible = es[0].isIntersecting; }).observe(wrap);

  function fxFrame(now) {
    requestAnimationFrame(fxFrame);
    if (!fxVisible || document.hidden) { fxLast = now; return; }
    const dt = Math.min(Math.max((now - fxLast) / 1000, 0), .05); fxLast = now;
    const w = card.offsetWidth, h = card.offsetHeight, t = now / 1000;
    if (fx.hover) {
      const nx = fx.px / w, ny = fx.py / h;
      tiltY.t = (nx - .5) * 9; tiltX.t = -(ny - .5) * 7; cs.t = 1.018;
      lx.t = fx.px; ly.t = fx.py; ls.t = 1; hov.t = 1;
      o1x.t = nx * 100; o1y.t = ny * 100;                              // un halo suit le pointeur (avec retard)
      o2x.t = 100 - nx * 70; o2y.t = 100 - ny * 70;                    // l'autre s'éloigne : la lumière « coule » dans la carte
    } else {
      tiltY.t = 0; tiltX.t = 0; cs.t = 1; ls.t = lensHold ? 1 : 0; hov.t = 0;
      o1x.t = 30 + 14 * Math.sin(t * .4); o1y.t = 35 + 12 * Math.cos(t * .31);     // au repos : dérive lente
      o2x.t = 72 + 12 * Math.cos(t * .35); o2y.t = 72 + 10 * Math.sin(t * .45);
    }
    const n = Math.max(1, Math.ceil(dt / (1 / 240))), hh = dt / n;
    for (let i = 0; i < n; i++) [tiltX, tiltY, cs, lx, ly, ls, hov, o1x, o1y, o2x, o2y, flipA, rip].forEach(c => stepCh(c, hh));

    const st = card.style;
    const fl = flipA.x, lift = 1 + .07 * Math.sin(clamp(fl, 0, 180) * Math.PI / 180);          // la carte se soulève pendant le retournement
    st.transform = `perspective(1100px) rotateX(${tiltX.x.toFixed(2)}deg) rotateY(${(tiltY.x + fl).toFixed(2)}deg) scale(${(cs.x * lift).toFixed(4)})`;
    const back = fl > 90;                                                                        // passé 90° on montre la face arrière
    if (back !== card.classList.contains('is-back')) { card.classList.toggle('is-back', back); backEl.setAttribute('aria-hidden', String(!back)); }
    st.setProperty('--o1x', o1x.x.toFixed(1) + '%'); st.setProperty('--o1y', o1y.x.toFixed(1) + '%');
    st.setProperty('--o2x', o2x.x.toFixed(1) + '%'); st.setProperty('--o2y', o2y.x.toFixed(1) + '%');
    st.setProperty('--flow', (1 + .35 * hov.x).toFixed(2));
    st.setProperty('--sx', (fx.hover ? fx.px / w * 100 : 28 + 8 * Math.sin(t * .4)).toFixed(1) + '%');
    st.setProperty('--sy', (fx.hover ? fx.py / h * 100 : 0).toFixed(1) + '%');
    st.setProperty('--sheen', (.45 + .45 * hov.x).toFixed(2));
    const rp = clamp(rip.x, 0, 1.2);                                                             // la goutte s'élargit comme une onde, puis s'efface
    lens.style.transform = `translate(${(lx.x - LENS / 2).toFixed(1)}px, ${(ly.x - LENS / 2).toFixed(1)}px) scale(${(Math.max(ls.x, 0) * (1 + 3.8 * rp)).toFixed(3)})`;
    lens.style.opacity = clamp(ls.x * 1.3, 0, 1) * (1 - .8 * Math.min(rp, 1));
  }
  /* --- retourner la carte : clic = goutte + retournement ; code marchand au dos ; copier = retour automatique --- */
  const backEl = $('.c-back', card), mcode = $('#mcode'), copyBtn = $('#copy-code');
  const cardLabel = card.getAttribute('aria-label').replace(/ Entrée pour.*$/, '');
  function setFlipped(on, px, py) {
    flipped = on;
    card.setAttribute('aria-label', on ? `Carte Genius Pay, face arrière : code marchand ${mcode.textContent.trim()}. Entrée pour retourner la carte.` : cardLabel + ' Entrée pour afficher le code marchand.');
    if (reduced) { card.classList.toggle('is-back', on); backEl.setAttribute('aria-hidden', String(!on)); card.style.transform = on ? 'rotateY(180deg)' : ''; return; }
    lx.x = lx.t = px; ly.x = ly.t = py; ls.x = Math.max(ls.x, 1); lensHold = true;              // la goutte naît au point de clic
    rip.x = 0; rip.v = 0; rip.t = 1; clearTimeout(ripTimer);
    ripTimer = setTimeout(() => { rip.t = 0; lensHold = false; }, 380);
    flipA.t = on ? 180 : 0;
  }
  wrap.addEventListener('click', e => {
    if (editing || e.target.closest('.wx') || e.target.closest('#copy-code')) return;
    const r = wrap.getBoundingClientRect(); setFlipped(!flipped, e.clientX - r.left, e.clientY - r.top);
  });
  card.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target === card) { e.preventDefault(); setFlipped(!flipped, card.offsetWidth / 2, card.offsetHeight / 2); }
  });
  async function copyText(t) {
    try { await navigator.clipboard.writeText(t); return true; }
    catch (_) {
      const ta = document.createElement('textarea'); ta.value = t; ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand('copy'); } catch (__) {}
      ta.remove(); return ok;
    }
  }
  copyBtn.addEventListener('click', async () => {
    const ok = await copyText(mcode.textContent.trim());
    toast(ok ? 'Code marchand copié' : 'Copie impossible : sélectionne le code à la main');
    if (!ok) return;
    copyBtn.textContent = 'Copié ✓';
    setTimeout(() => { setFlipped(false, card.offsetWidth * .3, card.offsetHeight * .82); copyBtn.textContent = 'Copier le code'; }, 750);   // la carte revient à sa place
  });

  if (!reduced) { lx.x = lx.t = card.offsetWidth / 2; ly.x = ly.t = card.offsetHeight / 2; requestAnimationFrame(fxFrame); }

  /* ---------- 4. Personnalisation : l'utilisateur compose son tableau de bord ----------
   * Esprit « modifier l'écran d'accueil » d'iOS :
   *  - « Personnaliser » : les widgets frémissent, un « − » apparaît pour les retirer ;
   *  - on les attrape et on les glisse où on veut (2 colonnes) : les autres se décalent en douceur (FLIP) ;
   *  - « + Ajouter » ouvre un tiroir avec les widgets retirés et d'autres disponibles ;
   *  - tout est mémorisé (localStorage) ; « Réinitialiser » remet la disposition d'origine ;
   *  - au clavier : Tab pour choisir un widget, flèches pour le déplacer, Suppr pour le retirer.
   */
  const colA = $('#col-a'), colB = $('#col-b'), cols = [colA, colB];
  const LAYOUT_KEY = 'lg-dash-layout';
  const DEFAULT_LAYOUT = { a: ['wallet', 'actions'], b: ['volume', 'tx'] };
  const TEMPLATES = {
    success: { title: 'Taux de succès', hint: 'Part des transactions confirmées',
      html: '<article class="card glass" data-glass="panel"><small class="lab">Taux de succès</small><p class="mid">0<i>%</i></p><span class="sub">0 confirmée sur 10 transactions</span></article>' },
    basket: { title: 'Panier moyen', hint: 'Montant moyen par transaction',
      html: '<article class="card glass" data-glass="panel"><small class="lab">Panier moyen</small><p class="mid">0<i>XOF</i></p><span class="sub">calculé sur les transactions confirmées</span></article>' },
    methods: { title: 'Moyens de paiement', hint: 'Répartition par canal',
      html: '<article class="card glass" data-glass="panel"><small class="lab">Moyens de paiement</small><div class="methods"><div class="donut" role="img" aria-label="0 XOF"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="38"/></svg><b>0</b></div><span class="sub">Aucun canal ne domine pour l\'instant.</span></div></article>' },
  };
  const metas = {};                                     // id → { title, hint, el }
  $$('.widget').forEach(w => { metas[w.dataset.id] = { title: w.dataset.title, hint: w.dataset.hint, el: w }; });
  Object.entries(TEMPLATES).forEach(([id, t]) => { metas[id] = { title: t.title, hint: t.hint, el: null }; });

  const layoutOf = () => ({ a: [...colA.children].filter(e => e.classList.contains('widget')).map(e => e.dataset.id),
                            b: [...colB.children].filter(e => e.classList.contains('widget')).map(e => e.dataset.id) });
  const saveLayout = () => { try { localStorage.setItem(LAYOUT_KEY, JSON.stringify(layoutOf())); } catch (_) {} };
  const placed = () => new Set([...layoutOf().a, ...layoutOf().b]);

  // un widget = un élément racine .widget ; le « − » et le tremblement sont ajoutés ici
  function ensureWidget(id) {
    const m = metas[id]; if (!m) return null;
    if (!m.el) {
      const tmp = document.createElement('div'); tmp.innerHTML = TEMPLATES[id].html.trim();
      m.el = tmp.firstElementChild; m.el.classList.add('widget'); m.el.dataset.id = id; m.el.dataset.title = m.title;
      registerGlass(m.el);
    }
    const el = m.el;
    if (!el.querySelector(':scope > .wx')) {
      const x = document.createElement('button');
      x.type = 'button'; x.className = 'wx glass'; x.dataset.glass = 'pill'; x.textContent = '−';
      x.setAttribute('aria-label', `Retirer « ${m.title} »`);
      x.addEventListener('pointerdown', e => e.stopPropagation());
      x.addEventListener('click', () => removeWidget(el));
      el.appendChild(x); registerGlass(x);
    }
    el.style.setProperty('--jd', (-Math.random() * .26).toFixed(2) + 's');
    el.tabIndex = editing ? 0 : -1;
    return el;
  }

  function applyLayout(l) {
    const keep = new Set([...l.a, ...l.b].filter(id => metas[id]));
    Object.keys(metas).forEach(id => { const el = metas[id].el; if (el && !keep.has(id) && el.parentNode) el.remove(); });
    [[colA, l.a], [colB, l.b]].forEach(([col, ids]) => ids.filter(id => metas[id]).forEach(id => col.appendChild(ensureWidget(id))));
  }

  // FLIP : mémorise les positions, applique le changement, puis anime chaque widget de son ancienne position vers la nouvelle
  function flip(change) {
    const els = $$('.widget:not(.dragging), .ph');
    const before = new Map(els.map(e => [e, e.getBoundingClientRect()]));
    change();
    if (reduced) return;
    els.forEach(e => {
      if (!e.isConnected) return;
      const a = before.get(e), b = e.getBoundingClientRect(), dx = a.left - b.left, dy = a.top - b.top;
      if (Math.abs(dx) + Math.abs(dy) > 1) e.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,1.15,.3,1)' });
    });
  }

  function popIn(el) { if (!reduced) el.animate([{ opacity: 0, transform: 'scale(.88) translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.2,1.3,.3,1)' }); }

  // Termine une animation de façon fiable : à sa fin, ou après sa durée (onglet masqué, animations suspendues…)
  function whenDone(anim, ms, fn) {
    let ran = false;
    const go = () => { if (ran) return; ran = true; try { anim.cancel(); } catch (_) {} fn(); };
    anim.onfinish = go; setTimeout(go, ms + 80);
  }
  function removeWidget(el) {
    const done = () => { flip(() => el.remove()); saveLayout(); renderTray(); };
    if (reduced) return done();
    const a = el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.86)' }], { duration: 240, easing: 'ease-in', fill: 'forwards' });
    whenDone(a, 240, done);
  }
  function addWidget(id) {
    const el = ensureWidget(id); if (!el) return;
    const target = colA.offsetHeight <= colB.offsetHeight ? colA : colB;      // dans la colonne la moins haute
    flip(() => target.appendChild(el));
    popIn(el); saveLayout(); renderTray();
    el.scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
  }

  /* --- tiroir « Ajouter » --- */
  const trayEl = $('#tray'), barEl = $('#editbar');
  function renderTray() {
    const used = placed(), free = Object.keys(metas).filter(id => !used.has(id));
    trayEl.innerHTML = '<h3>Ajouter un widget</h3>' + (free.length ? '' : '<p class="empty">Tous les widgets sont déjà sur ton tableau de bord.</p>');
    free.forEach(id => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'tray-i';
      b.innerHTML = `<span class="t"><b>${metas[id].title}</b><small>${metas[id].hint}</small></span><span class="plus" aria-hidden="true">+</span>`;
      b.setAttribute('aria-label', `Ajouter « ${metas[id].title} »`);
      b.addEventListener('click', () => addWidget(id));
      trayEl.appendChild(b);
    });
  }
  const setTray = on => { trayEl.classList.toggle('on', on); trayEl.inert = !on; $('#add-w').setAttribute('aria-expanded', String(on)); if (on) renderTray(); };

  /* --- mode édition --- */
  const editBtn = $('#edit-btn');
  function setEdit(on) {
    editing = on; fx.hover = false;
    html.classList.toggle('editing', on);
    editBtn.setAttribute('aria-pressed', String(on));
    $('span', editBtn).textContent = on ? 'Terminer' : 'Personnaliser';
    barEl.classList.toggle('on', on); barEl.inert = !on;
    $$('.widget').forEach(w => { w.tabIndex = on ? 0 : -1; w.style.setProperty('--jd', (-Math.random() * .26).toFixed(2) + 's'); });
    if (!on) setTray(false);
    else toast('Glisse les cartes pour les déplacer · « − » pour en retirer');
  }
  editBtn.addEventListener('click', () => setEdit(!editing));
  $('#done-w').addEventListener('click', () => setEdit(false));
  $('#add-w').addEventListener('click', () => setTray(!trayEl.classList.contains('on')));
  $('#reset-w').addEventListener('click', () => { flip(() => applyLayout(DEFAULT_LAYOUT)); saveLayout(); renderTray(); toast('Disposition d\'origine rétablie'); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && editing) { if (trayEl.classList.contains('on')) setTray(false); else setEdit(false); } });

  /* --- glisser-déposer --- */
  let drag = null;
  addEventListener('pointerdown', e => {
    if (!editing || e.button > 0) return;
    const w = e.target.closest && e.target.closest('.widget');
    if (!w || e.target.closest('.wx')) return;
    const r = w.getBoundingClientRect();
    drag = { w, r, ox: e.clientX - r.left, oy: e.clientY - r.top, sx: e.clientX, sy: e.clientY, on: false, ph: null };
    e.preventDefault();
  });
  addEventListener('pointermove', e => {
    if (!drag) return;
    if (!drag.on) {
      if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 6) return;
      const { w, r } = drag;
      const ph = document.createElement('div'); ph.className = 'ph'; ph.style.height = r.height + 'px';
      w.before(ph); drag.ph = ph; drag.on = true;
      Object.assign(w.style, { position: 'fixed', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', zIndex: 60, margin: 0 });
      w.classList.add('dragging');
    }
    const { w, ph } = drag;
    w.style.left = e.clientX - drag.ox + 'px'; w.style.top = e.clientY - drag.oy + 'px';
    // colonne visée = la plus proche horizontalement ; position = avant le premier widget dont le milieu est sous le pointeur
    const col = cols.reduce((best, c) => { const r = c.getBoundingClientRect(), d = e.clientX < r.left ? r.left - e.clientX : e.clientX > r.right ? e.clientX - r.right : 0; return !best || d < best.d ? { c, d } : best; }, null).c;
    const before = [...col.children].filter(x => x !== w && x !== ph && x.classList.contains('widget')).find(x => { const r = x.getBoundingClientRect(); return e.clientY < r.top + r.height / 2; }) || null;
    const same = ph.parentNode === col && (before ? ph.nextElementSibling === before : !ph.nextElementSibling);
    if (!same) flip(() => col.insertBefore(ph, before));
  });
  const endDrag = () => {
    if (!drag) return; const d = drag; drag = null;
    if (!d.on) return;
    const { w, ph } = d, to = ph.getBoundingClientRect(), cur = w.getBoundingClientRect(), tf = getComputedStyle(w).transform;
    w.classList.remove('dragging');
    const finish = () => { w.style.cssText = ''; ph.replaceWith(w); saveLayout(); renderTray(); };
    if (reduced) return finish();
    const a = w.animate([{ left: cur.left + 'px', top: cur.top + 'px', transform: tf }, { left: to.left + 'px', top: to.top + 'px', transform: 'none' }], { duration: 360, easing: 'cubic-bezier(.2,1.2,.3,1)', fill: 'forwards' });
    whenDone(a, 360, finish);
  };
  addEventListener('pointerup', endDrag); addEventListener('pointercancel', endDrag);

  /* --- clavier : flèches = déplacer, Suppr = retirer --- */
  addEventListener('keydown', e => {
    if (!editing) return;
    const w = document.activeElement && document.activeElement.closest && document.activeElement.closest('.widget');
    if (!w || document.activeElement !== w) return;
    const col = w.parentNode, i = [...col.children].indexOf(w), other = col === colA ? colB : colA;
    let moved = true;
    if (e.key === 'ArrowUp' && w.previousElementSibling) flip(() => col.insertBefore(w, w.previousElementSibling));
    else if (e.key === 'ArrowDown' && w.nextElementSibling) flip(() => col.insertBefore(w, w.nextElementSibling.nextElementSibling));
    else if (e.key === 'ArrowLeft' && col === colB || e.key === 'ArrowRight' && col === colA) flip(() => other.insertBefore(w, other.children[Math.min(i, other.children.length)] || null));
    else if (e.key === 'Delete' || e.key === 'Backspace') { removeWidget(w); }
    else moved = false;
    if (moved) { e.preventDefault(); saveLayout(); w.focus(); }
  });

  // disposition enregistrée (ou d'origine)
  let saved = null; try { saved = JSON.parse(localStorage.getItem(LAYOUT_KEY) || 'null'); } catch (_) {}
  applyLayout(saved && saved.a && saved.b ? saved : DEFAULT_LAYOUT);
  renderTray();

  /* ---------- 5. Actions rapides : « + » pour voir et épingler d'autres actions ---------- */
  const QA = {
    withdraw: { label: 'Retirer', icon: 'Download', hint: 'Retirer vos fonds disponibles', primary: true },
    keys: { label: 'Clés API', icon: 'Password', hint: 'Voir et copier vos clés' },
    docs: { label: 'Docs', icon: 'Document', hint: "Guides et référence de l'API" },
    link: { label: 'Lien de paiement', icon: 'Send', hint: 'Encaisser avec un simple lien' },
    transfer: { label: 'Envoyer', icon: 'Swap', hint: 'Transférer vers un bénéficiaire' },
    refund: { label: 'Rembourser', icon: 'Buy', hint: 'Rembourser une transaction' },
    export: { label: 'Exporter', icon: 'Chart', hint: 'Télécharger les transactions (CSV)' },
    invite: { label: 'Inviter', icon: 'TwoUsers', hint: "Ajouter un membre à l'équipe" },
  };
  const QA_KEY = 'lg-dash-qa';
  let qaPinned = null; try { qaPinned = JSON.parse(localStorage.getItem(QA_KEY) || 'null'); } catch (_) {}
  qaPinned = Array.isArray(qaPinned) ? qaPinned.filter(id => QA[id]) : ['withdraw', 'keys', 'docs'];
  const saveQa = () => { try { localStorage.setItem(QA_KEY, JSON.stringify(qaPinned)); } catch (_) {} };
  const acts = $('#acts'), qaPop = $('#qa-pop');
  const mkIcon = name => { const i = document.createElement('i'); i.className = 'ic'; i.innerHTML = window.ICONS[name] || ''; soften(i); return i; };

  const qaBtns = {};                                          // chaque bouton est créé une seule fois (et enregistré pour le verre)
  function qaBtn(id) {
    if (qaBtns[id]) return qaBtns[id];
    const q = QA[id], b = document.createElement('button');
    b.type = 'button'; b.className = 'abtn glass' + (q.primary ? ' primary' : ''); b.dataset.glass = 'pill'; b.dataset.qa = id;
    b.appendChild(mkIcon(q.icon)); b.append(q.label);
    b.addEventListener('click', () => toast(`${q.label} : non inclus dans cette maquette`));
    registerGlass(b); return (qaBtns[id] = b);
  }
  const addBtn = document.createElement('button');
  addBtn.type = 'button'; addBtn.className = 'abtn add glass'; addBtn.dataset.glass = 'pill';
  addBtn.setAttribute('aria-label', "Voir ou ajouter d'autres actions rapides"); addBtn.setAttribute('aria-haspopup', 'dialog'); addBtn.setAttribute('aria-expanded', 'false');
  addBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  registerGlass(addBtn);

  function renderActs(popId) {
    acts.replaceChildren(...qaPinned.map(qaBtn), addBtn);
    if (popId) popIn(qaBtn(popId));
  }
  function renderQaPop(focusId) {
    qaPop.innerHTML = '<h3>Actions rapides</h3><p class="qa-sub">Épingle celles que tu utilises le plus.</p><div class="qa-grid"></div>';
    const grid = $('.qa-grid', qaPop);
    Object.keys(QA).forEach(id => {
      const q = QA[id], on = qaPinned.includes(id), b = document.createElement('button');
      b.type = 'button'; b.className = 'qa-i'; b.title = q.hint; b.dataset.id = id; b.setAttribute('aria-pressed', String(on));
      b.appendChild(mkIcon(q.icon));
      const t = document.createElement('b'); t.textContent = q.label; b.appendChild(t);
      const st = document.createElement('span'); st.className = 'st'; st.textContent = on ? '✓' : '+'; st.setAttribute('aria-hidden', 'true'); b.appendChild(st);
      b.addEventListener('click', () => toggleQa(id));
      grid.appendChild(b);
    });
    if (focusId) { const f = $(`.qa-i[data-id="${focusId}"]`, qaPop); f && f.focus(); }
  }
  function toggleQa(id) {
    const i = qaPinned.indexOf(id);
    if (i < 0) { qaPinned.push(id); saveQa(); renderActs(id); renderQaPop(id); return; }
    const b = qaBtn(id), finish = () => { qaPinned = qaPinned.filter(x => x !== id); saveQa(); renderActs(); renderQaPop(id); };
    if (reduced) return finish();
    const a = b.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.7)' }], { duration: 200, easing: 'ease-in', fill: 'forwards' });
    whenDone(a, 200, finish);
  }
  function placeQaPop() {
    const r = addBtn.getBoundingClientRect(), w = Math.min(innerWidth * .92, 400), h = qaPop.offsetHeight;
    const left = clamp(r.left - 18, 12, innerWidth - w - 12);   // alignée sur le « + »
    let top = r.bottom + 12; if (top + h > innerHeight - 12) top = Math.max(12, r.top - h - 12);
    qaPop.style.left = left + 'px'; qaPop.style.top = top + 'px';
    qaPop.style.setProperty('--ox', (r.left + r.width / 2 - left) + 'px'); qaPop.style.setProperty('--oy', (top > r.top ? 0 : h) + 'px');
  }
  const qaOpen = () => qaPop.classList.contains('on');
  function setQa(on) {
    if (on) { renderQaPop(); placeQaPop(); }
    qaPop.classList.toggle('on', on); qaPop.inert = !on; addBtn.setAttribute('aria-expanded', String(on));
  }
  addBtn.addEventListener('click', () => setQa(!qaOpen()));
  addEventListener('pointerdown', e => { if (qaOpen() && !qaPop.contains(e.target) && !addBtn.contains(e.target)) setQa(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && qaOpen()) { setQa(false); addBtn.focus(); } });
  addEventListener('resize', () => { if (qaOpen()) placeQaPop(); });
  renderActs();

  /* ---------- Entrée en scène + init ---------- */
  $$('.side, .top, .wwrap, .card').forEach((el, i) => el.style.setProperty('--i', i));
  html.classList.add('intro'); setTimeout(() => html.classList.remove('intro'), 1600);
  function syncAll(instant) { navG.sync(instant); segG.sync(instant); modeG.sync(instant); themeG.sync(instant); }
  let savedTheme = 'dark';
  try { savedTheme = localStorage.getItem('lg-dash-theme') || 'dark'; } catch (_) {}
  if (/light/.test(location.hash)) savedTheme = 'light';
  // Réglages du labo (Réfraction / CSS seul) : cachés par défaut. LAB_KEY = la touche qui les affiche ou les masque.
  // Mettre '*' pour que n'importe quelle touche (hors saisie dans un champ) les affiche / masque.
  // Police : on compare plusieurs candidates en direct (réglages du labo, touche L)
  const FALLBACK = 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
  const FONTS = [
    { name: 'Manrope', stack: '"Manrope",' + FALLBACK },
    { name: 'Instrument Sans', stack: '"Instrument Sans",' + FALLBACK },
    { name: 'Plus Jakarta Sans', stack: '"Plus Jakarta Sans",' + FALLBACK },
    { name: 'Geist', stack: '"Geist",' + FALLBACK },
    { name: 'Système (SF Pro sur Apple)', stack: '-apple-system,BlinkMacSystemFont,"SF Pro Display","SF Pro Text",' + FALLBACK },
  ];
  let fontIdx = 0;
  function setFont(i) {
    fontIdx = (i + FONTS.length) % FONTS.length;
    html.style.setProperty('--font', FONTS[fontIdx].stack);
    $('#fp-name').textContent = FONTS[fontIdx].name;
    try { localStorage.setItem('lg-dash-font', String(fontIdx)); } catch (_) {}
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => syncAll(true));
  }
  $('#fp-prev').addEventListener('click', () => setFont(fontIdx - 1));
  $('#fp-next').addEventListener('click', () => setFont(fontIdx + 1));
  const LAB_KEY = 'l';
  const lab = $('#lab');
  function setLab(on) { html.classList.toggle('lab-on', on); lab.inert = !on; lab.setAttribute('aria-hidden', String(!on)); if (on) modeG.sync(true); }
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (e.target.closest && e.target.closest('input, textarea, [contenteditable]')) return;
    if (editing && /^Arrow|Delete|Backspace|Escape|Tab/.test(e.key)) return;
    if (['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Tab', 'Escape', 'Enter', ' '].includes(e.key)) return;
    if (LAB_KEY === '*' || e.key.toLowerCase() === LAB_KEY) setLab(!html.classList.contains('lab-on'));
  });
  let savedFont = 0; try { savedFont = parseInt(localStorage.getItem('lg-dash-font') || '0', 10) || 0; } catch (_) {}
  const fh = location.hash.match(/font(\d)/); if (fh) savedFont = +fh[1];
  setTheme(savedTheme); setFont(savedFont); setMode(canRefract ? 'svg' : 'css'); setPeriod('month', true); syncAll(true);
  (document.fonts && document.fonts.ready || Promise.resolve()).then(() => syncAll(true));
  addEventListener('resize', () => syncAll(true));

  // liens de test : #nav3 (clique le 4e item) · #year · #hover (simule le survol de la carte) · #light · #grid
  const hm = location.hash.match(/nav(\d)/); if (hm) setTimeout(() => $$('.nav-i', nav)[+hm[1]].click(), 700);
  if (/edit/.test(location.hash)) setTimeout(() => setEdit(true), 500);
  if (/tray/.test(location.hash)) setTimeout(() => { setEdit(true); setTray(true); }, 500);
  if (/lab/.test(location.hash)) setTimeout(() => setLab(true), 400);
  if (/flip/.test(location.hash)) setTimeout(() => setFlipped(true, card.offsetWidth * .6, card.offsetHeight * .4), 600);
  if (/qa/.test(location.hash)) setTimeout(() => setQa(true), 700);
  if (/year/.test(location.hash)) setTimeout(() => $('button[data-p="year"]', seg).click(), 700);
  if (/hover/.test(location.hash)) setTimeout(() => { fx.hover = true; fx.px = card.offsetWidth * .6; fx.py = card.offsetHeight * .42; lx.x = fx.px; ly.x = fx.py; }, 600);
})();
