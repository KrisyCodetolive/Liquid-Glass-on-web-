/* Liquid Glass Lab — 02 · Tab bar (WebGL2)
 *
 * Pipeline (2 passes, tout en pixels écran) :
 *   Fond  : un <canvas> 2D dessine un décor volontairement simple (fond uni + quelques lignes,
 *           cercles et anneaux : seulement de quoi LIRE la distorsion) → texture qui défile.
 *   Passe A (→ framebuffer) : fond + barre de verre + bouton « + ».
 *           Le verre réfracte le fond le long de la normale de son bord (SDF) : flou léger,
 *           teinte, reflets orientés vers le curseur, aberration chromatique discrète.
 *           Le bouton « + » et son menu forment UNE forme (union lisse de deux SDF) :
 *           à l'ouverture une goutte se détache du bouton, s'étire par un col, puis devient le menu.
 *   Passe B (→ écran)       : la goutte de sélection déforme tout ce qui est dessous
 *           (fond, bord de la barre, icônes) : légère loupe + réfraction au bord.
 *   Les ressorts (goutte, menu, « + ») sont sous-amortis : ils s'étirent et rebondissent un peu.
 *
 * Réglages dans P, modifiables à chaud depuis la console : LG.dropStrength = 30
 * Thème : bouton « Thème » ou touche T.
 */
(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const P = window.LG = {
    barH: 76, barMaxW: 520, gap: 16, pad: 7,
    // matériau (px CSS) — volontairement discret
    barBevel: 20, barStrength: 13, barFrost: 1.3,
    btnBevel: 24, btnStrength: 12,
    dropStrength: 16, dropMag: .09,
    aberration: .03,
    // mouvement
    omega: reduced ? 14 : 10,    // goutte : plus haut = plus vif
    zeta:  reduced ? 1 : .86,    // proche de 1 : arrivée franche, rebond à peine perceptible
    stretch: 2400,               // vitesse (px/s) pour laquelle la goutte s'étire de ~40 %
    menuOmega: reduced ? 16 : 14, menuZeta: reduced ? 1 : .68,
    neck: 30,                    // largeur du col liquide à l'ouverture du menu (px)
    scrollSpeed: reduced ? 0 : 10,
  };

  const THEMES = {
    dark:  { bg: '#1b1c20', dots: 'rgba(255,255,255,.42)', ink: '#f2f2f5', muted: '#8a8c98',
             inkRGB: [.95, .95, .97], tint: [.9, .92, 1], shadow: [0, 0, 0, .45], barTint: .10, dropTint: .36 },
    light: { bg: '#eaebef', dots: 'rgba(20,20,26,.42)', ink: '#16161b', muted: '#6b6d79',
             inkRGB: [.09, .09, .11], tint: [1, 1, 1], shadow: [.55, .56, .72, .16], barTint: .18, dropTint: .62 },
  };
  let themeName = 'dark';
  try { themeName = localStorage.getItem('lg-theme') || 'dark'; } catch (_) {}
  let TH = THEMES[themeName];

  const TABS = ['Calendrier', 'Messages', 'Contacts', 'Fichiers'];
  const MENU = ['Nouvelle note', 'Photo', 'Fichier'];
  const MENU_MSG = ['Nouvelle note créée', 'Photo ajoutée', 'Fichier importé'];

  /* ---------- WebGL ---------- */
  const canvas = $('#gl');
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false });
  if (!gl) { document.documentElement.classList.add('nogl'); return; }

  const VS = `#version 300 es
void main(){ vec2 v=vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position=vec4(v*2.-1.,0.,1.); }`;

  const COMMON = `#version 300 es
precision highp float;
uniform vec2 uRes; uniform float uDpr; uniform vec2 uPtr;    // uPtr : position du curseur = source de lumière
uniform vec3 uTintCol; uniform vec4 uShadow; uniform vec3 uInk;
out vec4 o;
float sdBox(vec2 p, vec2 hw, float r){ r=min(r,min(hw.x,hw.y)); vec2 q=abs(p)-hw+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
vec2 screenP(){ return vec2(gl_FragCoord.x, uRes.y-gl_FragCoord.y); }
vec2 lightDir(vec2 p){ return normalize(uPtr-p); }
`;

  const FS_A = COMMON + `
uniform sampler2D uBg, uIcons, uMenu;
uniform float uScroll;
uniform vec4 uBar;      // cx, cy, demi-largeur, demi-hauteur
uniform vec3 uBtn;      // cx, cy, rayon
uniform vec4 uBlob;     // rectangle du menu en cours de formation (cx, cy, demi-l, demi-h)
uniform vec2 uBlobR;    // rayon des coins, largeur du col (union lisse)
uniform vec4 uP1;       // barBevel, barStrength, barFrost, barTint
uniform vec4 uP2;       // btnBevel, btnStrength, aberration, (inutilisé)
uniform vec3 uPlus;     // angle, échelle
uniform float uMenuA;   // opacité du contenu du menu
uniform vec4 uHov;      // ligne survolée (cx, cy, demi-l, demi-h)
uniform float uHovA;

vec3 bgAt(vec2 p){ return texture(uBg, vec2(p.x+uScroll, p.y)/uRes).rgb; }
vec3 bgBlur(vec2 p, float r){
  vec3 s=bgAt(p); if(r<.5) return s;
  for(int i=0;i<8;i++){ float fi=float(i); float a=fi*2.39996; float rr=r*sqrt((fi+.5)/8.); s+=bgAt(p+rr*vec2(cos(a),sin(a))); }
  return s/9.;
}
float sdBlob(vec2 p){
  float a=length(p-uBtn.xy)-uBtn.z;
  float b=sdBox(p-uBlob.xy,uBlob.zw,uBlobR.x);
  float k=uBlobR.y; if(k<.5) return min(a,b);
  float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25;   // union lisse = col liquide
}
float sd(int id, vec2 p){ return id==0 ? sdBox(p-uBar.xy,uBar.zw,uBar.w) : sdBlob(p); }
vec2 grad(int id, vec2 p){
  vec2 e=vec2(1.,0.);
  vec2 g=vec2(sd(id,p+e.xy)-sd(id,p-e.xy), sd(id,p+e.yx)-sd(id,p-e.yx));
  float l=length(g); return l>1e-4 ? g/l : vec2(0.);
}
float shadowOf(int id, vec2 p){ return 1.-smoothstep(-6.*uDpr, 26.*uDpr, sd(id,p-vec2(0.,10.*uDpr))); }

vec3 glass(int id, vec2 p, float d, float bevel, float strength, float frost, float tint){
  float depth=-d; vec2 n=grad(id,p);
  float t=clamp(depth/bevel,0.,1.);
  float s=pow(1.-t,2.4);
  vec2 off=n*s*strength;                       // on lit le fond AU-DELÀ du bord : image comprimée
  float ab=uP2.z;
  vec3 c;
  c.r=bgBlur(p+off*(1.-ab),frost).r;
  c.g=bgBlur(p+off,frost).g;
  c.b=bgBlur(p+off*(1.+ab),frost).b;
  c=mix(c,uTintCol,tint);
  float dl=dot(n,lightDir(p));
  float rim=pow(1.-t,4.);
  c+=uTintCol*(rim*max(dl,0.)*.5 + rim*max(-dl,0.)*.12);
  c=mix(c,uTintCol,(1.-smoothstep(0.,1.4*uDpr,depth))*(.18+.32*max(dl,0.)));   // fil de lumière du bord
  return c;
}

void main(){
  vec2 p=screenP();
  vec3 col=bgAt(p);
  float db=sd(0,p), dc=sd(1,p);
  if(db>0.) col=mix(col,col*uShadow.rgb,uShadow.a*shadowOf(0,p));
  if(dc>0.) col=mix(col,col*uShadow.rgb,uShadow.a*shadowOf(1,p));
  float aa=1.2;
  if(db<aa){
    vec3 g=glass(0,p,min(db,0.),uP1.x,uP1.y,uP1.z,uP1.w);
    vec4 ic=texture(uIcons,p/uRes);
    g=mix(g,ic.rgb,ic.a);
    col=mix(col,g,smoothstep(aa,-aa,db));
  }
  if(dc<aa){
    vec3 g=glass(1,p,min(dc,0.),uP2.x,uP2.y,uP1.z,uP1.w);
    float dh=sdBox(p-uHov.xy,uHov.zw,14.*uDpr);
    g=mix(g,uInk,.11*uHovA*smoothstep(1.,-1.,dh));                       // ligne survolée
    vec4 mc=texture(uMenu,p/uRes);
    g=mix(g,mc.rgb,mc.a*uMenuA*smoothstep(0.,-10.*uDpr,dc));             // contenu, seulement dans la forme
    col=mix(col,g,smoothstep(aa,-aa,dc));
  }
  // « + » dessiné en SDF : il pivote en « × » quand le menu s'ouvre
  vec2 q=p-uBtn.xy; float ca=cos(uPlus.x), sa=sin(uPlus.x);
  q=vec2(ca*q.x+sa*q.y, -sa*q.x+ca*q.y);
  float L2=10.5*uDpr*uPlus.y, T=1.7*uDpr*uPlus.y;
  float dp=min(sdBox(q,vec2(L2,T),T), sdBox(q,vec2(T,L2),T));
  col=mix(col,uInk,smoothstep(.8,-.8,dp));
  o=vec4(col,1.);
}`;

  const FS_B = COMMON + `
uniform sampler2D uScene;
uniform vec4 uDrop;     // cx, cy, demi-largeur, demi-hauteur
uniform vec4 uQ;        // strength, mag, tint, aberration

vec3 sceneAt(vec2 p){ return texture(uScene, vec2(p.x, uRes.y-p.y)/uRes).rgb; }
float sd(vec2 p){ return sdBox(p-uDrop.xy,uDrop.zw,uDrop.w); }
vec2 grad(vec2 p){
  vec2 e=vec2(1.,0.);
  vec2 g=vec2(sd(p+e.xy)-sd(p-e.xy), sd(p+e.yx)-sd(p-e.yx));
  float l=length(g); return l>1e-4 ? g/l : vec2(0.);
}
void main(){
  vec2 p=screenP();
  vec3 col=sceneAt(p);
  float d=sd(p);
  float sh=1.-smoothstep(-4.*uDpr, 20.*uDpr, sd(p-vec2(0.,8.*uDpr)));
  if(d>0.) col=mix(col,col*uShadow.rgb,uShadow.a*.8*sh);
  float aa=1.2;
  if(d<aa){
    float depth=max(-d,0.);
    float t=clamp(depth/uDrop.w,0.,1.);
    vec2 n=grad(p);
    vec2 q=p-uDrop.xy;
    vec2 base=uDrop.xy+q*(1.-uQ.y*smoothstep(0.,.9,t));   // loupe : le centre est légèrement agrandi
    float s=pow(1.-t,2.2);
    vec2 off=n*s*uQ.x;
    float ab=uQ.w;
    vec3 c;
    c.r=sceneAt(base+off*(1.-ab)).r;
    c.g=sceneAt(base+off).g;
    c.b=sceneAt(base+off*(1.+ab)).b;
    float top=clamp((p.y-(uDrop.y-uDrop.w))/(2.*uDrop.w),0.,1.);  // 0 haut → 1 bas
    c=mix(c,uTintCol,uQ.z*(1.-.4*top));
    float dl=dot(n,lightDir(p));
    float glow=pow(1.-t,3.5);
    c+=uTintCol*(glow*max(dl,0.)*.45 + glow*max(-dl,0.)*.12);
    c=mix(c,uTintCol,(1.-smoothstep(0.,1.5*uDpr,depth))*(.2+.35*max(dl,0.)));
    col=mix(col,c,smoothstep(aa,-aa,d));
  }
  o=vec4(col,1.);
}`;

  function compile(type, src) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  function program(fs) {
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, VS));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const locs = {};
    return { p, u: n => (locs[n] ??= gl.getUniformLocation(p, n)) };
  }
  const A = program(FS_A), B = program(FS_B);

  function tex(wrapS) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapS);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  const bgTex = tex(gl.REPEAT), iconTex = tex(gl.CLAMP_TO_EDGE), menuTex = tex(gl.CLAMP_TO_EDGE), sceneTex = tex(gl.CLAMP_TO_EDGE);
  const fbo = gl.createFramebuffer();
  const upload = (t, c) => { gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); };

  /* ---------- Décor : fond uni, rien d'autre ---------- */
  function drawBackground(W, H) {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = TH.bg; g.fillRect(0, 0, W, H);
    return c;
  }

  /* ---------- Icônes de la barre ---------- */
  function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
  const ICONS = [
    (g, c) => { // calendrier
      g.fillStyle = c; g.globalAlpha = .38; rr(g, -.95, -.45, 1.9, 1.45, .28); g.fill(); g.globalAlpha = 1;
      rr(g, -1, -.9, 2, .7, .28); g.fill();
      rr(g, -.55, -1.12, .22, .5, .1); g.fill(); rr(g, .33, -1.12, .22, .5, .1); g.fill();
      g.font = '800 .95px Inter,Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('17', 0, .42);
    },
    (g, c) => { // messages
      g.fillStyle = c; rr(g, -.05, -1, 1.1, 1.1, .32); g.fill();
      g.globalAlpha = .55; rr(g, -1.05, -.35, 1.45, 1.4, .34); g.fill(); g.globalAlpha = 1;
      g.fillStyle = TH.bg; rr(g, -.75, .0, .8, .17, .08); g.fill(); rr(g, -.75, .4, .55, .17, .08); g.fill();
    },
    (g, c) => { // contacts
      g.fillStyle = c; g.globalAlpha = .5;
      g.beginPath(); g.arc(-.45, -.45, .38, 0, 7); g.fill();
      g.beginPath(); g.arc(-.45, 1, .62, Math.PI, 0); g.fill(); g.globalAlpha = 1;
      g.beginPath(); g.arc(.42, -.12, .44, 0, 7); g.fill();
      g.beginPath(); g.arc(.42, 1.1, .72, Math.PI, 0); g.fill();
    },
    (g, c) => { // fichiers
      g.fillStyle = c; rr(g, -1, -.8, .95, .6, .2); g.fill();
      g.globalAlpha = .55; rr(g, -1.02, -.5, 2.04, 1.5, .26); g.fill(); g.globalAlpha = 1;
    },
  ];
  function drawIcons(W, H, u, L, active) {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    const S = 15 * u;
    TABS.forEach((_, i) => {
      g.save(); g.translate(L.tabX(i) * u, L.cy * u); g.scale(S, S); ICONS[i](g, i === active ? TH.ink : TH.muted); g.restore();
    });
    return c;
  }

  /* ---------- Contenu du menu « + » ---------- */
  const MENU_ICONS = [
    (g) => { rr(g, -.7, -.9, 1.4, 1.8, .26); g.fill(); g.fillStyle = TH.bg; rr(g, -.4, -.4, .8, .15, .07); g.fill(); rr(g, -.4, .05, .55, .15, .07); g.fill(); },
    (g) => { rr(g, -.95, -.75, 1.9, 1.5, .32); g.fill(); g.fillStyle = TH.bg; g.beginPath(); g.arc(-.35, -.2, .2, 0, 7); g.fill();
             g.beginPath(); g.moveTo(-.95, .5); g.lineTo(-.25, .0); g.lineTo(.25, .45); g.lineTo(.55, .2); g.lineTo(.95, .55); g.lineTo(.95, .75); g.lineTo(-.95, .75); g.fill(); },
    (g) => { rr(g, -.95, -.75, .9, .5, .16); g.fill(); g.globalAlpha = .6; rr(g, -.97, -.5, 1.94, 1.3, .24); g.fill(); g.globalAlpha = 1; },
  ];
  function drawMenu(W, H, u, L) {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    MENU.forEach((label, i) => {
      const y = L.rowY(i) * u, x = L.pLeft * u + 8 * u;
      g.save(); g.translate(x + 26 * u, y); g.scale(11 * u, 11 * u); g.fillStyle = TH.ink; MENU_ICONS[i](g); g.restore();
      g.fillStyle = TH.ink; g.font = `600 ${15 * u}px Inter,"SF Pro Text",Arial,sans-serif`; g.textBaseline = 'middle'; g.textAlign = 'left';
      g.fillText(label, x + 52 * u, y + .5 * u);
    });
    return c;
  }

  /* ---------- Mise en page (px CSS) ---------- */
  let dpr = 1, W = 0, H = 0, L = {};
  const tabsEl = $('#tabs'), extra = $('#extra'), menuEl = $('#menu'), captionEl = $('#caption');
  const PW = 214, PH = 148, ROW = 44;
  function layout() {
    const vw = innerWidth, vh = innerHeight, R = P.barH / 2;
    const barW = Math.min(P.barMaxW, vw - 32 - P.gap - P.barH);
    const total = barW + P.gap + P.barH, left = (vw - total) / 2;
    const tabW = (barW - 2 * P.pad) / TABS.length;
    const cy = Math.round(vh * .58), btnCx = left + barW + P.gap + R;
    const pLeft = Math.max(8, btnCx + R - PW), pBottom = cy - R - 14, pTop = pBottom - PH;
    L = { vw, vh, barW, left, cy, tabW, barCx: left + barW / 2, btnCx, R, pLeft, pTop, pcx: pLeft + PW / 2, pcy: pTop + PH / 2,
          tabX: i => left + P.pad + tabW * (i + .5), rowY: i => pTop + 8 + ROW / 2 + i * ROW };
    Object.assign(tabsEl.style, { left: left + 'px', top: cy - R + 'px', width: barW + 'px', height: P.barH + 'px', padding: P.pad + 'px' });
    Object.assign(extra.style, { left: left + barW + P.gap + 'px', top: cy - R + 'px', width: P.barH + 'px', height: P.barH + 'px' });
    Object.assign(menuEl.style, { left: pLeft + 'px', top: pTop + 'px', width: PW + 'px', height: PH + 'px', padding: '8px' });
    Object.assign(captionEl.style, { top: cy + R + 24 + 'px' });
  }

  function rebuildStatic() {
    upload(bgTex, drawBackground(W, H));
    upload(iconTex, drawIcons(W, H, dpr, L, active));
    upload(menuTex, drawMenu(W, H, dpr, L));
  }
  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = Math.round(innerWidth * dpr); H = Math.round(innerHeight * dpr);
    canvas.width = W; canvas.height = H;
    layout(); rebuildStatic();
    gl.bindTexture(gl.TEXTURE_2D, sceneTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sceneTex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    drop.target = L.tabX(active);
  }

  function setTheme(name) {
    themeName = name; TH = THEMES[name];
    document.documentElement.dataset.theme = name;
    try { localStorage.setItem('lg-theme', name); } catch (_) {}
    if (W) rebuildStatic();
  }
  $('#theme').addEventListener('click', () => setTheme(themeName === 'dark' ? 'light' : 'dark'));
  addEventListener('keydown', e => { if (e.key === 't' || e.key === 'T') setTheme(themeName === 'dark' ? 'light' : 'dark'); if (e.key === 'Escape') closeMenu(); });

  /* ---------- État & ressorts ---------- */
  let active = 0, menuOpen = false;
  const sp = (x = 0) => ({ x, v: 0, target: x });
  const drop = sp(), grow = sp(1), btn = sp(1), menu = sp(0), rot = sp(0), hovY = sp(0), hovA = sp(0);
  const ptr = { x: -9999, y: -9999, tx: 0, ty: 0, idle: true };
  let dragging = false, hoverRow = -1;
  function spring(s, w, z, dt) { s.v += (w * w * (s.target - s.x) - 2 * z * w * s.v) * dt; s.x += s.v * dt; }

  function say(text, hold) {
    captionEl.style.opacity = 0;
    setTimeout(() => { captionEl.textContent = text; captionEl.style.opacity = 1; }, 200);
    if (hold) { clearTimeout(say.t); say.t = setTimeout(() => say(TABS[active]), hold); }
  }
  function select(i) {
    if (i === active) return;
    active = i; drop.target = L.tabX(i);
    upload(iconTex, drawIcons(W, H, dpr, L, active));
    [...tabsEl.children].forEach((b, k) => b.setAttribute('aria-selected', String(k === i)));
    clearTimeout(say.t); say(TABS[i]);
  }
  [...tabsEl.children].forEach((b, i) => { b.setAttribute('aria-selected', String(i === 0)); b.addEventListener('click', () => select(i)); });
  captionEl.textContent = TABS[0];

  // glisser sur la barre : la goutte suit le doigt, puis se pose sur l'onglet le plus proche
  const nearest = x => Math.max(0, Math.min(TABS.length - 1, Math.round((x - L.left - P.pad) / L.tabW - .5)));
  const follow = e => { drop.target = Math.max(L.tabX(0), Math.min(L.tabX(TABS.length - 1), e.clientX)); };
  tabsEl.addEventListener('pointerdown', e => { dragging = true; grow.target = 1.14; tabsEl.setPointerCapture(e.pointerId); follow(e); });
  tabsEl.addEventListener('pointermove', e => { if (dragging) follow(e); });
  tabsEl.addEventListener('pointerup', e => {
    if (!dragging) return; dragging = false; grow.target = 1;
    const i = nearest(e.clientX); if (i === active) drop.target = L.tabX(active); else select(i);
  });
  tabsEl.addEventListener('pointercancel', () => { dragging = false; grow.target = 1; drop.target = L.tabX(active); });

  // bouton « + » → menu
  function openMenu() { menuOpen = true; menu.target = 1; rot.target = Math.PI / 4; menuEl.classList.add('open'); extra.setAttribute('aria-expanded', 'true'); }
  function closeMenu() { if (!menuOpen) return; menuOpen = false; menu.target = 0; rot.target = 0; hoverRow = -1; hovA.target = 0; extra.setAttribute('aria-expanded', 'false'); setTimeout(() => { if (!menuOpen) menuEl.classList.remove('open'); }, 450); }
  extra.addEventListener('pointerdown', () => { btn.target = .88; });
  addEventListener('pointerup', () => { btn.target = 1; });
  extra.addEventListener('click', () => menuOpen ? closeMenu() : openMenu());
  addEventListener('pointerdown', e => { if (menuOpen && !menuEl.contains(e.target) && e.target !== extra) closeMenu(); });
  [...menuEl.children].forEach((b, i) => {
    const on = () => { hoverRow = i; hovY.target = L.rowY(i); if (hovA.x < .05) hovY.x = hovY.target; hovA.target = 1; };
    b.addEventListener('pointerenter', on); b.addEventListener('focus', on);
    b.addEventListener('pointerleave', () => { if (hoverRow === i) { hoverRow = -1; hovA.target = 0; } });
    b.addEventListener('click', () => { closeMenu(); say(MENU_MSG[i], 1800); extra.focus({ preventScroll: true }); });
  });

  // lumière : le curseur éclaire les bords des surfaces (repos : coin haut-gauche)
  addEventListener('pointermove', e => { ptr.tx = e.clientX; ptr.ty = e.clientY; ptr.idle = false; }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { ptr.idle = true; });

  /* ---------- Rendu ---------- */
  let last = performance.now(), scroll = 0;
  function frame(now) {
    if (Math.round(innerWidth * Math.min(devicePixelRatio || 1, 2)) !== W || Math.round(innerHeight * Math.min(devicePixelRatio || 1, 2)) !== H) resize();
    const dt = Math.min((now - last) / 1000, .05); last = now;
    const n = Math.max(1, Math.ceil(dt / (1 / 240))), h = dt / n;
    for (let i = 0; i < n; i++) {
      spring(drop, P.omega, P.zeta, h); spring(grow, 16, .7, h); spring(btn, 18, .65, h);
      spring(menu, P.menuOmega, P.menuZeta, h); spring(rot, 15, .75, h); spring(hovY, 22, .9, h); spring(hovA, 18, 1, h);
    }
    const tx = ptr.idle ? L.vw * .15 : ptr.tx, ty = ptr.idle ? -L.vh * .3 : ptr.ty, k = Math.min(1, dt * 7);
    if (ptr.x === -9999) { ptr.x = tx; ptr.y = ty; }
    ptr.x += (tx - ptr.x) * k; ptr.y += (ty - ptr.y) * k;
    scroll += P.scrollSpeed * dt * dpr;
    draw();
    requestAnimationFrame(frame);
  }

  const lerp = (a, b, t) => a + (b - a) * t;
  function draw() {
    const u = dpr, R = L.R;
    const speed = Math.min(Math.abs(drop.v) / P.stretch, .45);
    const dropHW = L.tabW / 2 * (1 + speed * .9) * grow.x, dropHH = (P.barH / 2 - P.pad) * (1 - speed * .22) * grow.x;

    // forme du menu : la goutte monte d'abord, puis s'élargit (my avant mx) ; le col se rompt quand m ≈ 1
    const m = menu.x, my = m, mx = m * m * (3 - 2 * m);
    const bx = lerp(L.btnCx, L.pcx, mx), by = lerp(L.cy, L.pcy, my);
    const bhw = lerp(R, PW / 2, mx) * btn.x, bhh = lerp(R, PH / 2, my) * btn.x, br = lerp(R, 28, Math.min(Math.max(m, 0), 1)) * btn.x;
    const neck = P.neck * Math.min(Math.max(m * 10, 0), 1) * (1 - Math.min(Math.max((m - .88) / .14, 0), 1));

    const set3 = (pr, n, a) => gl.uniform3f(pr.u(n), a[0], a[1], a[2]);
    const common = pr => {
      gl.uniform2f(pr.u('uRes'), W, H); gl.uniform1f(pr.u('uDpr'), u);
      gl.uniform2f(pr.u('uPtr'), ptr.x * u, ptr.y * u);
      set3(pr, 'uTintCol', TH.tint); set3(pr, 'uInk', TH.inkRGB);
      gl.uniform4f(pr.u('uShadow'), ...TH.shadow);
    };
    gl.viewport(0, 0, W, H);

    // Passe A → texture de scène
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.useProgram(A.p); common(A);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, bgTex);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, iconTex);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, menuTex);
    gl.uniform1i(A.u('uBg'), 0); gl.uniform1i(A.u('uIcons'), 1); gl.uniform1i(A.u('uMenu'), 2);
    gl.uniform1f(A.u('uScroll'), scroll);
    gl.uniform4f(A.u('uBar'), L.barCx * u, L.cy * u, L.barW / 2 * u, R * u);
    gl.uniform3f(A.u('uBtn'), L.btnCx * u, L.cy * u, R * u * btn.x);
    gl.uniform4f(A.u('uBlob'), bx * u, by * u, bhw * u, bhh * u);
    gl.uniform2f(A.u('uBlobR'), br * u, neck * u);
    gl.uniform4f(A.u('uP1'), P.barBevel * u, P.barStrength * u, P.barFrost * u, TH.barTint);
    gl.uniform4f(A.u('uP2'), P.btnBevel * u, P.btnStrength * u, P.aberration, 0);
    gl.uniform3f(A.u('uPlus'), rot.x, btn.x, 0);
    gl.uniform1f(A.u('uMenuA'), Math.min(Math.max((m - .6) / .4, 0), 1));
    gl.uniform4f(A.u('uHov'), L.pcx * u, hovY.x * u, (PW / 2 - 8) * u, ROW / 2 * u);
    gl.uniform1f(A.u('uHovA'), Math.min(Math.max(hovA.x, 0), 1));
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Passe B → écran
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.useProgram(B.p); common(B);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sceneTex);
    gl.uniform1i(B.u('uScene'), 0);
    gl.uniform4f(B.u('uDrop'), drop.x * u, L.cy * u, dropHW * u, dropHH * u);
    gl.uniform4f(B.u('uQ'), P.dropStrength * u, P.dropMag, TH.dropTint, P.aberration);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  let rt = 0;
  addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(resize, 120); });
  document.documentElement.dataset.theme = themeName;
  resize();
  drop.x = drop.target; hovY.x = hovY.target = L.rowY(0);
  requestAnimationFrame(frame);
  // liens directs de test : #2 = onglet Contacts, #menu = menu ouvert (#menunow = sans animation), #light = thème clair
  if (/light/.test(location.hash)) setTheme('light');
  if (/^#[0-3]/.test(location.hash)) setTimeout(() => select(+location.hash[1]), 100);
  if (/menu/.test(location.hash)) setTimeout(() => { openMenu(); if (/now/.test(location.hash)) { menu.x = 1; rot.x = rot.target; } }, 200);
})();
