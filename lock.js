/* Liquid Glass Lab — 04 · Écran d'accueil (lock screen)
 * Réutilise tel quel le moteur de verre (réfraction SVG), les pastilles « gouttes » et l'interrupteur de thème du tableau de bord
 * (blocs identiques à dashboard.js). La partie propre à cet écran est à la fin. Données : apps.js, partagées avec le tableau de bord.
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

  /* ---------- Thème : même interrupteur et même réglage que le tableau de bord ---------- */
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

  // même police que celle choisie dans le tableau de bord
  const FALLBACK = 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
  const FONTS = ['"Manrope"', '"Instrument Sans"', '"Plus Jakarta Sans"', '"Geist"', '-apple-system,BlinkMacSystemFont,"SF Pro Display","SF Pro Text"'];
  let fi = 0; try { fi = parseInt(localStorage.getItem('lg-dash-font') || '0', 10) || 0; } catch (_) {}
  html.style.setProperty('--font', FONTS[((fi % FONTS.length) + FONTS.length) % FONTS.length] + ',' + FALLBACK);

  /* ---------- Applications : mêmes données que le tableau de bord (apps.js) ---------- */
  const list = $('#apps'), nf = n => n.toLocaleString('fr-FR');
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function renderApps(popId) {
    const apps = LGApps.load();
    list.innerHTML = apps.map(a => `<a class="lk-app" data-id="${esc(a.id)}" href="dashboard.html?app=${encodeURIComponent(a.id)}" aria-label="Ouvrir ${esc(a.name)} : ${a.tx} transaction${a.tx > 1 ? 's' : ''}, ${nf(a.xof)} XOF">` +
      `<span class="av" aria-hidden="true"><i data-icon="App"></i></span><b>${esc(a.name)}</b>` +
      `<span class="lk-stat"><b>${nf(a.tx)} <small>Tx</small></b><small>${nf(a.xof)} XOF</small></span><i class="chev" aria-hidden="true">›</i></a>`).join('');
    $$('[data-icon]', list).forEach(el => { el.classList.add('ic'); el.innerHTML = window.ICONS[el.dataset.icon] || ''; soften(el); });   // mêmes icônes que le reste de l'interface
    const tx = apps.reduce((s, a) => s + a.tx, 0), xof = apps.reduce((s, a) => s + a.xof, 0);
    $('#vol').firstChild.textContent = nf(xof);
    $('#ok').textContent = nf(tx);
    $('#txcount').textContent = `${nf(tx)} tx`;
    if (popId && !reduced) { const el = $(`.lk-app[data-id="${CSS.escape(popId)}"]`, list); el && el.animate([{ opacity: 0, transform: 'scale(.9) translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 560, easing: 'cubic-bezier(.2,1.3,.4,1)' }); }
  }
  // un clic sur une application ouvre son tableau de bord (l'adresse porte l'identifiant ; on le mémorise aussi)
  list.addEventListener('click', e => { const a = e.target.closest('.lk-app'); if (a) LGApps.setCurrent(a.dataset.id); });
  renderApps();

  /* ---------- Nouvelle application ---------- */
  const pop = $('#new-pop'), newBtn = $('#new-btn'), nameIn = $('#new-name');
  const popOpen = () => pop.classList.contains('on');
  function setPop(on) {
    if (on) {
      const r = newBtn.getBoundingClientRect(), w = Math.min(innerWidth * .92, 400);
      const left = clamp(r.right - w, 12, innerWidth - w - 12);
      pop.style.left = left + 'px'; pop.style.top = (r.bottom + 12) + 'px';
      pop.style.setProperty('--ox', (r.left + r.width / 2 - left) + 'px'); pop.style.setProperty('--oy', '0px');
    }
    pop.classList.toggle('on', on); pop.inert = !on; newBtn.setAttribute('aria-expanded', String(on));
    if (on) setTimeout(() => nameIn.focus(), 60); else nameIn.value = '';
  }
  newBtn.addEventListener('click', () => setPop(!popOpen()));
  $('#new-cancel').addEventListener('click', () => { setPop(false); newBtn.focus(); });
  addEventListener('pointerdown', e => { if (popOpen() && !pop.contains(e.target) && !newBtn.contains(e.target)) setPop(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && popOpen()) { setPop(false); newBtn.focus(); } });
  addEventListener('resize', () => { if (popOpen()) setPop(true); });
  pop.addEventListener('submit', e => {
    e.preventDefault();
    const name = nameIn.value.trim(); if (!name) { nameIn.focus(); return; }
    const app = LGApps.add(name);
    setPop(false); renderApps(app.id); toast(`« ${name} » créée`);
  });

  /* ---------- La capsule suit légèrement le pointeur (inclinaison douce) ---------- */
  const cap = $('.lk-cap'), hero = $('.lk-hero');
  if (!reduced) {
    hero.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch') return;
      const nx = e.clientX / innerWidth - .5, ny = e.clientY / innerHeight - .5;
      cap.style.transform = `perspective(1100px) rotateY(${(nx * 9).toFixed(2)}deg) rotateX(${(-ny * 7).toFixed(2)}deg)`;
    });
    hero.addEventListener('pointerleave', () => { cap.style.transform = ''; });
  }

  $('#acct').addEventListener('click', () => toast('Compte Koumé : non inclus dans cette maquette'));

  /* ---------- Entrée en scène + init ---------- */
  $$('.lk-head, .lk-panel, .lk-cap, .lk-keys, .lk-foot').forEach((el, i) => el.style.setProperty('--i', i));
  html.classList.add('intro'); setTimeout(() => html.classList.remove('intro'), 1700);
  let saved = 'dark'; try { saved = localStorage.getItem('lg-dash-theme') || 'dark'; } catch (_) {}
  if (/light/.test(location.hash)) saved = 'light';
  setTheme(saved);
  html.classList.toggle('refract', canRefract);
  (document.fonts && document.fonts.ready || Promise.resolve()).then(() => themeG.sync(true));
  addEventListener('resize', () => themeG.sync(true));
})();
