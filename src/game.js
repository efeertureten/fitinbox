/* ==========================================================================
   PACK JAM — 3D stage, input, juice, boosters, win/fail flow.
   ========================================================================== */
window.Native.ready(function () {
  'use strict';
  const E = window.PJ;
  const Native = window.Native, store = Native.store;
  const $ = s => document.querySelector(s);
  const REDUCED = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ---------- look ---------- */
  const PALETTE = ['#FF4D5A', '#FF8A1F', '#FFC53D', '#5FCB43', '#14BFAE', '#2F7FF0', '#8B5CF6', '#FF5FA8'];
  const SOCK_STRIPES = ['#FF4D5A', '#2F7FF0', '#5FCB43', '#FF8A1F', '#8B5CF6', '#14BFAE'];
  const GAP = 0.08, WALL_T = 0.34, WALL_H = 0.42;
  const H_HARD = 0.56;
  const OUT = { left: [-1, 0], right: [1, 0], top: [0, -1], bottom: [0, 1] };
  const SIDE_NAME = { top: 'üst', right: 'sağ', bottom: 'alt', left: 'sol' };
  const sideTitle = side => SIDE_NAME[side][0].toLocaleUpperCase('tr') + SIDE_NAME[side].slice(1);
  /* conveyors outside the walls (root units): gap to the wall, belt surface height, height a dragged
     item floats at. Portrait phones run out of width first, so the left and right housings are shallower. */
  const CONV = { gap: 0.14, top: 0.06, hover: 0.62 };
  const convDims = side => (side === 'left' || side === 'right' ? { D: 1.18, bd: 0.8, over: 0.1 } : { D: 1.46, bd: 1.0, over: 0.18 });
  const BOOSTERS = { undo: 5, vac: 2, freeze: 1 };
  /* every level runs against a clock. It starts on the first move and the limit comes from the level itself:
     base + per item on the belts + per slide the solution needs on top of the drops, times the tier, plus a
     learning bonus on the first levels and on levels with a hand tip. Zaman Dondur stops it for TIME.freeze
     seconds; when it runs out the level is lost unless the player buys TIME.extra more seconds. */
  const TIME = { base: 15, perItem: 5, perSlide: 3, tier: { easy: 1, normal: 1.1, hard: 1.2, super: 1.3 }, learn: 30, tip: 15,
    warn: 10, freeze: 15, extra: 30 };

  const ITEM_NAME = { perfume: 'parfüm', passport: 'pasaport', console: 'konsol', towel: 'havlu', kit: 'ilk yardım', jewelry: 'takı kutusu', organizer: 'organizer', lid: 'şeffaf kapak', joker: 'joker', divider: 'sabit bölme' };
  const ITEM_H = { perfume: 0.5, joker: 0.5, passport: 0.34, console: 0.3, towel: 0.72, kit: 0.52, jewelry: 0.42, organizer: 0.6, divider: 0.435 };
  const ITEM_COLOR = { perfume: '#F0399E', joker: '#F2B93B', passport: '#2C3EAE', console: '#F39434', towel: '#F4A7C3', kit: '#F2695E', jewelry: '#A55BE6', lid: '#DDF3FF', organizer: '#4DBDB7', divider: '#3F4A5C' };
  const itemOf = b => b.sock || b.type === 'sock' ? 'joker' : b.type === 'cap' ? 'lid' : b.fixed ? 'divider' : b.soft ? 'towel' : b.base ? 'jewelry' : (b.item && ITEM_H[b.item] ? b.item : E.itemForShape(b.w, b.h));
  const heightOf = b => ITEM_H[itemOf(b)] || H_HARD;
  const colorOf = b => ITEM_COLOR[itemOf(b)] || '#FFFFFF';
  const lin = hex => new THREE.Color(hex).convertSRGBToLinear();

  /* ---------- state ---------- */
  /* belts: one conveyor per wall that has a gate in the level data, [{ side, items }] in E.SIDES order.
     Only the front item of a belt can be taken. */
  const G = {
    idx: 0, level: null, st: null, belts: [], undo: [], boost: Object.assign({}, BOOSTERS),
    moves: 0, boostersUsed: 0, powerUsed: 0, t0: null, screen: 'home', nextId: 5000, mode: 'idle', busy: 0, won: false, failOpen: false,
    adUndo: false,  // this level's one ad-paid undo has been used
    /* the clock, in ms of play (pauses left out): the limit, frozen time already spent, the running freeze, out of time */
    limitMs: 0, frozenMs: 0, freezeAt: null, timeUp: false, adTime: false, extraTime: 0
  };
  const beltOf = side => G.belts.find(b => b.side === side) || null;
  const beltItems = () => G.belts.reduce((all, b) => all.concat(b.items), []);
  window.__pj = { G, E, beltItems };

  /* ======================================================================
     AUDIO — synthesized ASMR (no samples to fetch)
     ====================================================================== */
  const sfx = (() => {
    let ctx = null, master = null, noiseBuf = null, muted = false;
    try { muted = localStorage.getItem('pj-muted') === '1'; } catch (e) { /* storage blocked */ }
    function unlock() {
      if (!ctx) {
        try {
          ctx = new (window.AudioContext || window.webkitAudioContext)();
          master = ctx.createGain(); master.gain.value = muted ? 0 : 0.55; master.connect(ctx.destination);
          noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
          const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        } catch (e) { ctx = null; }
      }
      if (ctx && ctx.state !== 'running') ctx.resume();   // iOS also reports 'interrupted'
    }
    function env(g, t, a, peak, dec) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); }
    function tone(f, dur, type, vol, fEnd, delay) {
      if (!ctx || muted) return;
      const t = ctx.currentTime + (delay || 0), o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (fEnd) o.frequency.exponentialRampToValueAtTime(fEnd, t + dur);
      env(g, t, 0.005, vol || 0.2, dur); o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.06);
    }
    function noise(dur, ftype, f0, f1, vol, q, delay) {
      if (!ctx || muted) return;
      const t = ctx.currentTime + (delay || 0), s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = noiseBuf; f.type = ftype; f.Q.value = q || 0.8; f.frequency.setValueAtTime(f0, t);
      if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
      env(g, t, 0.004, vol || 0.2, dur); s.connect(f); f.connect(g); g.connect(master);
      s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.06);
    }
    return {
      unlock,
      get muted() { return muted; },
      setMuted(v) { muted = v; if (master) master.gain.value = v ? 0 : 0.55; store.set('pj-muted', v ? '1' : '0'); },
      suspend() { if (ctx) ctx.suspend(); },
      resume() { if (ctx) ctx.resume(); },
      thock(k) { k = k || 1; tone(150 * k, 0.15, 'sine', 0.42, 58); noise(0.06, 'lowpass', 1500, 280, 0.26); },
      click() { tone(1800, 0.025, 'square', 0.045); noise(0.025, 'highpass', 3200, null, 0.1); },
      pick() { tone(520, 0.06, 'sine', 0.1, 760); },
      slide(d) { noise(0.1 + d * 0.035, 'bandpass', 500, 1500, 0.07, 0.7); },
      bump() { tone(105, 0.08, 'sine', 0.2, 70); },
      squish() { noise(0.3, 'bandpass', 1500, 240, 0.32, 2.2); tone(320, 0.24, 'sine', 0.12, 110); },
      whoosh() { noise(0.5, 'bandpass', 2400, 260, 0.3, 1.1); },
      pop() { tone(620, 0.08, 'triangle', 0.16, 980); },
      deny() { tone(230, 0.08, 'square', 0.05); tone(180, 0.12, 'square', 0.05, null, 0.09); },
      snap() { tone(1500, 0.035, 'square', 0.06); tone(880, 0.1, 'sine', 0.2, 1320, 0.02); },
      tick(hot) { tone(hot ? 1480 : 1040, 0.045, 'square', hot ? 0.06 : 0.04); noise(0.02, 'highpass', 4200, null, 0.05); },
      freeze() { [2093, 2637, 3136, 4186, 3520].forEach((f, i) => tone(f, 0.3, 'sine', 0.06, f * 0.98, i * 0.045)); noise(0.7, 'highpass', 6500, null, 0.07, 1); noise(0.45, 'bandpass', 900, 4200, 0.12, 1.2); },
      thaw() { noise(0.18, 'bandpass', 3200, 900, 0.14, 2); tone(1600, 0.14, 'triangle', 0.06, 760, 0.05); },
      timeUp() { for (let i = 0; i < 3; i++) tone(880, 0.09, 'square', 0.05, null, i * 0.13); tone(392, 0.22, 'triangle', 0.18, 360, 0.42); tone(294, 0.42, 'triangle', 0.18, 250, 0.62); },
      extra() { [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.16, 'triangle', 0.14, null, i * 0.06)); },
      zip(dur) { const n = 30; for (let i = 0; i < n; i++) noise(0.012, 'highpass', 2600, null, 0.2, 1, Math.pow(i / n, 0.85) * dur); },
      thump() { tone(88, 0.32, 'sine', 0.55, 42); noise(0.14, 'lowpass', 900, 140, 0.32); },
      win() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.28, 'triangle', 0.2, null, i * 0.11)); },
      fail() { tone(392, 0.18, 'triangle', 0.18, 370); tone(311, 0.3, 'triangle', 0.18, 280, 0.18); },
      undo() { tone(720, 0.07, 'sine', 0.13, 420); },
      star(i) { const f = 660 * Math.pow(1.26, i); tone(f, 0.22, 'triangle', 0.22); tone(f * 2, 0.16, 'sine', 0.08, null, 0.05); noise(0.12, 'highpass', 5000, null, 0.06); },
      coin() { for (let k = 0; k < 4; k++) { tone(1500 + k * 260, 0.06, 'square', 0.035, null, k * 0.07); tone(2600 + k * 200, 0.08, 'sine', 0.05, null, k * 0.07 + 0.02); } }
    };
  })();
  /* Ses or Titreşim off silences haptics; Native picks the strength per platform */
  let hapticsOn = true;
  try { hapticsOn = localStorage.getItem('pj-haptics') !== '0'; } catch (e) { /* storage blocked */ }
  const haptic = ms => { if (hapticsOn && !sfx.muted) Native.haptic(ms); };
  const hapticWin = () => { if (hapticsOn && !sfx.muted) Native.hapticWin(); };

  /* ======================================================================
     THREE SETUP
     ====================================================================== */
  const app = $('#app'), canvas = $('#gl');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.LinearToneMapping;
  renderer.toneMappingExposure = 0.9;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.5, 200);

  (function environment() {
    const s = new THREE.Scene();
    s.add(new THREE.Mesh(new THREE.BoxGeometry(24, 14, 24), new THREE.MeshBasicMaterial({ color: 0x3c4a5c, side: THREE.BackSide })));
    const panel = (w, h, pos, rot, k) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k * 1.02), side: THREE.DoubleSide }));
      m.position.set(pos[0], pos[1], pos[2]); m.rotation.set(rot[0], rot[1], rot[2]); s.add(m);
    };
    panel(12, 6, [0, 6.9, 0], [Math.PI / 2, 0, 0], 2.2);
    panel(8, 4, [-11.9, 3, -2], [0, Math.PI / 2, 0], 1.4);
    panel(8, 3, [11.9, 2, 3], [0, -Math.PI / 2, 0], 0.8);
    panel(10, 3, [0, 2.5, 11.9], [0, Math.PI, 0], 1.0);
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(s, 0.04).texture;
    pm.dispose();
  })();

  scene.add(new THREE.HemisphereLight(0xffffff, 0x8095ad, 0.45));
  const sun = new THREE.DirectionalLight(0xfff4e6, 1.35);
  sun.position.set(-4.5, 13, 6.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.025;
  scene.add(sun); scene.add(sun.target);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ opacity: 0.2 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.66; ground.receiveShadow = true;
  scene.add(ground);
  const root = new THREE.Group(); scene.add(root);
  window.__pj.renderer = renderer; window.__pj.scene = scene; window.__pj.sun = sun; window.__pj.camera = camera; window.__pj.root = root;
  window.__pj.screenOf = (gx, gy, y) => { const v = new THREE.Vector3(gx - G.st.W / 2, y || 0.3, gy - G.st.H / 2); root.localToWorld(v); v.project(camera); const r = canvas.getBoundingClientRect(); return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height }; };

  /* ---------- geometry helpers ---------- */
  const geoCache = new Map();
  function roundedBox(w, h, d, r, seg) {
    seg = seg || 3;
    const key = ['rb', w.toFixed(3), h.toFixed(3), d.toFixed(3), r.toFixed(3), seg].join('|');
    if (geoCache.has(key)) return geoCache.get(key);
    const s = seg * 2 + 1; r = Math.min(w / 2, h / 2, d / 2, r);
    const box = new THREE.BoxGeometry(1, 1, 1, s, s, s), g = box.toNonIndexed(); box.dispose();
    const pos = g.attributes.position.array, nor = g.attributes.normal.array;
    const half = new THREE.Vector3(w / 2 - r, h / 2 - r, d / 2 - r), hs = 0.5 / s, p = new THREE.Vector3(), n = new THREE.Vector3();
    for (let i = 0; i < pos.length; i += 3) {
      p.fromArray(pos, i); n.copy(p);
      n.x -= Math.sign(n.x) * hs; n.y -= Math.sign(n.y) * hs; n.z -= Math.sign(n.z) * hs; n.normalize();
      pos[i] = half.x * Math.sign(p.x) + n.x * r; pos[i + 1] = half.y * Math.sign(p.y) + n.y * r; pos[i + 2] = half.z * Math.sign(p.z) + n.z * r;
      nor[i] = n.x; nor[i + 1] = n.y; nor[i + 2] = n.z;
    }
    g.translate(0, h / 2, 0);
    /* re-project UVs from the final (rounded) positions so printed faces are not
       stretched; face order follows BoxGeometry: +x, -x, +y, -y, +z, -z */
    const uv = g.attributes.uv;
    for (const gr of g.groups) {
      for (let i = gr.start; i < gr.start + gr.count; i++) {
        const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
        let u, v;
        switch (gr.materialIndex) {
          case 0: u = (d / 2 - z) / d; v = y / h; break;
          case 1: u = (z + d / 2) / d; v = y / h; break;
          case 2: u = (x + w / 2) / w; v = (d / 2 - z) / d; break;
          case 3: u = (x + w / 2) / w; v = (z + d / 2) / d; break;
          case 4: u = (x + w / 2) / w; v = y / h; break;
          default: u = (w / 2 - x) / w; v = y / h;
        }
        uv.setXY(i, u, v);
      }
    }
    uv.needsUpdate = true;
    g.computeBoundingBox(); g.computeBoundingSphere();
    geoCache.set(key, g);
    return g;
  }
  function studGeo(r, h) {
    const key = 'stud|' + r + '|' + h;
    if (geoCache.has(key)) return geoCache.get(key);
    const pts = [[0, 0], [r, 0], [r, h - 0.024], [r - 0.01, h - 0.006], [r - 0.03, h], [0, h]].map(q => new THREE.Vector2(q[0], q[1]));
    const g = new THREE.LatheGeometry(pts, 22);
    geoCache.set(key, g);
    return g;
  }
  function arrowGeo(len) {
    const key = 'arrow|' + len.toFixed(2);
    if (geoCache.has(key)) return geoCache.get(key);
    const t = 0.12, hw = 0.34, hl = 0.22, L = len / 2, s = new THREE.Shape();
    s.moveTo(-L, 0); s.lineTo(-L + hl, hw / 2); s.lineTo(-L + hl, t / 2); s.lineTo(L - hl, t / 2); s.lineTo(L - hl, hw / 2);
    s.lineTo(L, 0); s.lineTo(L - hl, -hw / 2); s.lineTo(L - hl, -t / 2); s.lineTo(-L + hl, -t / 2); s.lineTo(-L + hl, -hw / 2); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.018, bevelSegments: 2, curveSegments: 1 });
    g.rotateX(-Math.PI / 2); g.translate(0, 0.02, 0);
    geoCache.set(key, g);
    return g;
  }
  const planeCache = new Map();
  function planeGeo(w, h) {
    const key = w.toFixed(3) + 'x' + h.toFixed(3);
    if (!planeCache.has(key)) planeCache.set(key, new THREE.PlaneGeometry(w, h));
    return planeCache.get(key);
  }

  /* ---------- canvas textures ---------- */
  function rrPath(c, x, y, w, h, r) { c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function canvasTex(w, h, draw) {
    const c = document.createElement('canvas'); c.width = Math.max(2, Math.round(w)); c.height = Math.max(2, Math.round(h));
    draw(c.getContext('2d'), c.width, c.height);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
    return t;
  }
  const texCache = new Map();
  const cachedTex = (key, w, h, draw) => { if (!texCache.has(key)) texCache.set(key, canvasTex(w, h, draw)); return texCache.get(key); };
  const PX = 128;

  /* ---------- travel items: printed surfaces ----------
     Every item is modelled in a landscape frame (long side L along x, short
     side S along z) and rotated when it lies vertically. Surface textures are
     drawn in real units (PXU px per grid cell) and already contain the item's
     colour, so the materials that carry them stay white. */
  const PXU = 160;
  function uTex(key, wu, hu, draw) {
    const W = Math.max(8, Math.round(wu * PXU)), H = Math.max(8, Math.round(hu * PXU));
    return cachedTex(key + '|' + W + 'x' + H, W, H, (c, w, h) => draw(c, w, h, PXU));
  }
  let grainSeed = 7;
  const rnd = () => { grainSeed = (grainSeed * 16807) % 2147483647; return grainSeed / 2147483647; };
  function grain(c, w, h, a, s) {
    const n = Math.round(w * h / (s * s) * 0.45);
    for (let i = 0; i < n; i++) { c.fillStyle = rnd() < 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`; c.fillRect(rnd() * w, rnd() * h, s, s); }
  }
  function dashed(c, u, color, lw, dash, gap) { c.setLineDash([dash * u, gap * u]); c.lineCap = 'round'; c.lineWidth = lw * u; c.strokeStyle = color; c.stroke(); c.setLineDash([]); }
  function vshade(c, w, h, top, bottom) { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, top); g.addColorStop(1, bottom); c.fillStyle = g; c.fillRect(0, 0, w, h); }
  function hline(c, x0, x1, y, lw, col) { c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y); c.lineWidth = lw; c.strokeStyle = col; c.stroke(); }
  function vline(c, x, y0, y1, lw, col) { c.beginPath(); c.moveTo(x, y0); c.lineTo(x, y1); c.lineWidth = lw; c.strokeStyle = col; c.stroke(); }
  function dome(c, w, h, hi, lo) {
    const g = c.createRadialGradient(w * 0.4, h * 0.36, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
    g.addColorStop(0, hi); g.addColorStop(1, lo); c.fillStyle = g; c.fillRect(0, 0, w, h);
  }

  /* Pasaport cüzdanı — blue leather, gold stitching, globe, boarding pass in a slot */
  function passportTop(L, S) {
    return uTex('passTop', L, S, (c, w, h, u) => {
      c.fillStyle = '#2C3EAE'; c.fillRect(0, 0, w, h);
      dome(c, w, h, 'rgba(130,150,255,0.18)', 'rgba(6,10,60,0.24)');
      grain(c, w, h, 0.05, 2);
      rr(c, 0.1 * u, 0.1 * u, w - 0.2 * u, h - 0.2 * u, 0.15 * u); dashed(c, u, '#EDBE4E', 0.024, 0.06, 0.045);
      const long = w > h * 1.4, gx = long ? w * 0.36 : w / 2, gy = h / 2, R = Math.min(w, h) * 0.25;
      c.strokeStyle = '#EAB847'; c.lineWidth = 0.03 * u; c.lineCap = 'round';
      c.beginPath(); c.arc(gx, gy, R, 0, Math.PI * 2); c.stroke();
      c.beginPath(); c.ellipse(gx, gy, R * 0.45, R, 0, 0, Math.PI * 2); c.stroke();
      c.beginPath(); c.moveTo(gx, gy - R); c.lineTo(gx, gy + R); c.stroke();
      for (const k of [-0.52, 0, 0.52]) {
        const hw = R * Math.sqrt(1 - k * k), bow = k * R * 0.14;
        c.beginPath(); c.moveTo(gx - hw, gy + k * R); c.quadraticCurveTo(gx, gy + k * R + bow, gx + hw, gy + k * R); c.stroke();
      }
      if (!long) return;
      const sx = w * 0.66, cw = 0.38 * u, ch = h * 0.5, cy = gy - ch / 2;
      c.fillStyle = 'rgba(0,0,30,0.35)'; rr(c, sx + 0.025 * u, cy + 0.03 * u, cw, ch, 0.04 * u); c.fill();
      c.fillStyle = '#FFFFFF'; rr(c, sx, cy, cw, ch, 0.04 * u); c.fill();
      c.fillStyle = '#2F9BEA'; c.fillRect(sx + cw - 0.09 * u, cy, 0.09 * u, ch);
      c.save(); c.translate(sx + cw - 0.045 * u, gy); c.fillStyle = '#FFFFFF';
      c.beginPath(); c.moveTo(0, -0.05 * u); c.lineTo(0.012 * u, -0.012 * u); c.lineTo(0.035 * u, 0); c.lineTo(0.012 * u, 0.012 * u); c.lineTo(0, 0.05 * u); c.lineTo(-0.012 * u, 0.012 * u); c.lineTo(-0.03 * u, 0.006 * u); c.lineTo(-0.03 * u, -0.006 * u); c.lineTo(-0.012 * u, -0.012 * u); c.closePath(); c.fill(); c.restore();
      c.fillStyle = '#1B2140';
      for (let y = cy + 0.06 * u; y < cy + ch * 0.62; y += 0.016 * u) c.fillRect(sx + 0.045 * u, y, 0.07 * u, rnd() < 0.4 ? 0.01 * u : 0.005 * u);
      c.fillStyle = 'rgba(40,50,80,0.55)';
      for (let k = 0; k < 4; k++) c.fillRect(sx + 0.15 * u + k * 0.035 * u, cy + 0.06 * u, 0.012 * u, ch * (0.35 + 0.12 * (k % 2)));
      c.fillStyle = '#2F9BEA'; c.fillRect(sx + 0.15 * u, cy + ch - 0.12 * u, 0.1 * u, 0.012 * u);
      c.strokeStyle = 'rgba(5,8,40,0.75)'; c.lineWidth = 0.035 * u; c.lineCap = 'round';
      c.beginPath(); c.moveTo(sx - 0.005 * u, cy - 0.06 * u); c.lineTo(sx - 0.005 * u, cy + ch + 0.06 * u); c.stroke();
    });
  }
  function passportSide(len, hgt) {
    return uTex('passSide', len, hgt, (c, w, h, u) => {
      vshade(c, w, h, '#2E40B0', '#1D2C86'); grain(c, w, h, 0.05, 2);
      c.beginPath(); c.moveTo(0.04 * u, h * 0.62); c.lineTo(w - 0.04 * u, h * 0.62); dashed(c, u, '#E9B84A', 0.022, 0.06, 0.045);
    });
  }

  /* El konsolu — orange shell, ridged grips; screen, d-pad and buttons are meshes */
  function consoleTop(L, S) {
    return uTex('consTop', L, S, (c, w, h, u) => {
      c.fillStyle = '#F39434'; c.fillRect(0, 0, w, h);
      dome(c, w, h, 'rgba(255,220,160,0.22)', 'rgba(150,60,0,0.16)');
      for (const end of [0, 1]) for (let i = 0; i < 5; i++) {
        const x = end ? w - (0.08 + i * 0.07) * u : (0.08 + i * 0.07) * u;
        vline(c, x, 0.06 * u, h - 0.06 * u, 0.024 * u, '#C9661E');
        vline(c, x + (end ? -1 : 1) * 0.016 * u, 0.06 * u, h - 0.06 * u, 0.012 * u, 'rgba(255,205,140,0.85)');
      }
      c.strokeStyle = 'rgba(190,90,20,0.55)'; c.lineWidth = 0.016 * u;
      const px = 0.48 * u;
      c.beginPath(); c.moveTo(px, 0.07 * u); c.bezierCurveTo(px + 0.16 * u, 0.07 * u, px + 0.1 * u, h * 0.3, px + 0.26 * u, h * 0.3);
      c.lineTo(w - px - 0.26 * u, h * 0.3); c.bezierCurveTo(w - px - 0.1 * u, h * 0.3, w - px - 0.16 * u, 0.07 * u, w - px, 0.07 * u); c.stroke();
      c.fillStyle = '#C9661E';
      rr(c, w * 0.5 - 0.62 * u, h - 0.17 * u, 0.09 * u, 0.035 * u, 0.017 * u); c.fill();
      rr(c, w * 0.5 + 0.53 * u, h - 0.17 * u, 0.09 * u, 0.035 * u, 0.017 * u); c.fill();
    });
  }
  function consoleSide(len, hgt, isEnd) {
    return uTex('consSide' + (isEnd ? 'E' : 'L'), len, hgt, (c, w, h, u) => {
      vshade(c, w, h, '#F6993A', '#D9741F');
      hline(c, 0, w, h * 0.5, 0.012 * u, 'rgba(160,70,10,0.6)');
      if (isEnd) { for (let i = 1; i <= 3; i++) hline(c, 0.08 * u, w - 0.08 * u, h * i / 4, 0.02 * u, 'rgba(170,80,15,0.55)'); return; }
      for (const end of [0, 1]) for (let i = 0; i < 5; i++) {
        const x = end ? w - (0.08 + i * 0.07) * u : (0.08 + i * 0.07) * u;
        vline(c, x, 0, h, 0.022 * u, '#C9661E');
      }
    });
  }

  /* İlk yardım çantası — coral case, white stitching, white disc with a red cross */
  function kitTop(L, S) {
    return uTex('kitTop', L, S, (c, w, h, u) => {
      c.fillStyle = '#F2695E'; c.fillRect(0, 0, w, h);
      dome(c, w, h, 'rgba(255,200,190,0.35)', 'rgba(150,20,20,0.18)');
      rr(c, 0.2 * u, 0.2 * u, w - 0.4 * u, h - 0.4 * u, 0.2 * u); dashed(c, u, 'rgba(255,255,255,0.95)', 0.022, 0.07, 0.055);
      const cx = w / 2, cy = h / 2, R = 0.37 * u;
      c.fillStyle = 'rgba(120,20,20,0.18)'; c.beginPath(); c.arc(cx + 0.015 * u, cy + 0.02 * u, R, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#FFFFFF'; c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.fill();
      const a = 0.26 * u, t = 0.09 * u;
      c.fillStyle = '#E2262E'; rr(c, cx - a, cy - t, a * 2, t * 2, 0.02 * u); c.fill(); rr(c, cx - t, cy - a, t * 2, a * 2, 0.02 * u); c.fill();
    });
  }
  function kitSide(len, hgt) {
    return uTex('kitSide', len, hgt, (c, w, h, u) => {
      vshade(c, w, h, '#F06A5F', '#C94C42');
      hline(c, 0, w, h * 0.43, 0.026 * u, 'rgba(120,25,20,0.55)');
      hline(c, 0, w, h * 0.43 + 0.022 * u, 0.012 * u, 'rgba(255,170,160,0.75)');
    });
  }

  /* Organizer — teal fabric, black zip trim with stitching, dark mesh window */
  function organizerTop(L, S) {
    return uTex('orgTop', L, S, (c, w, h, u) => {
      c.fillStyle = '#4DBDB7'; c.fillRect(0, 0, w, h); grain(c, w, h, 0.06, 2);
      c.fillStyle = '#1D2125'; rr(c, 0.07 * u, 0.07 * u, w - 0.14 * u, h - 0.14 * u, 0.32 * u); c.fill();
      rr(c, 0.15 * u, 0.15 * u, w - 0.3 * u, h - 0.3 * u, 0.26 * u); dashed(c, u, 'rgba(255,255,255,0.85)', 0.012, 0.035, 0.03);
      const ix = 0.24 * u;
      c.save(); rr(c, ix, ix, w - 2 * ix, h - 2 * ix, 0.2 * u); c.clip();
      c.fillStyle = '#2B3336'; c.fillRect(0, 0, w, h);
      const sp = 0.045 * u, rad = 0.012 * u;
      c.fillStyle = 'rgba(86,170,165,0.85)';
      for (let j = 0, y = ix; y < h - ix; y += sp * 0.866, j++) for (let x = ix + (j % 2) * sp / 2; x < w - ix; x += sp) { c.beginPath(); c.arc(x, y, rad, 0, Math.PI * 2); c.fill(); }
      const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, 'rgba(255,255,255,0.08)'); g.addColorStop(0.45, 'rgba(0,0,0,0.12)'); g.addColorStop(1, 'rgba(255,255,255,0.05)');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.restore();
      c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 0.02 * u; rr(c, ix, ix, w - 2 * ix, h - 2 * ix, 0.2 * u); c.stroke();
    });
  }
  function organizerSide(len, hgt) {
    return uTex('orgSide', len, hgt, (c, w, h, u) => {
      vshade(c, w, h, '#50C1BB', '#3A9E99'); grain(c, w, h, 0.07, 2);
      c.strokeStyle = 'rgba(0,40,40,0.06)'; c.lineWidth = 1;
      for (let x = 0; x < w; x += 4) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
      const band = 0.15 * u;
      c.fillStyle = '#1D2125'; c.fillRect(0, 0, w, band);
      c.fillStyle = '#3B4146'; for (let x = 0.02 * u; x < w; x += 0.024 * u) c.fillRect(x, band * 0.38, 0.012 * u, band * 0.24);
      c.beginPath(); c.moveTo(0, band + 0.03 * u); c.lineTo(w, band + 0.03 * u); dashed(c, u, 'rgba(255,255,255,0.8)', 0.012, 0.035, 0.03);
      c.beginPath(); c.moveTo(0, h - 0.07 * u); c.lineTo(w, h - 0.07 * u); dashed(c, u, 'rgba(255,255,255,0.55)', 0.01, 0.035, 0.03);
    });
  }

  /* Plaj havlusu — striped fleece roll, spiral ends */
  function towelSkin(len, compressed) {
    return uTex('towelSkin' + (compressed ? 'C' : ''), 1.6, len, (c, w, h, u) => {
      const bands = compressed ? 7 : 6, bw = h / bands;
      for (let i = 0; i < bands; i++) {
        c.fillStyle = i % 2 ? '#FDE7EF' : '#F290B6';
        c.fillRect(0, i * bw, w, bw + 1);
      }
      for (let i = 1; i < bands; i++) { const g = c.createLinearGradient(0, i * bw - 6, 0, i * bw + 6); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.22)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, i * bw - 6, w, 12); }
      if (compressed) { c.strokeStyle = 'rgba(160,60,100,0.18)'; c.lineWidth = 3; for (let i = 0; i < bands * 2; i++) { const y = (i + 0.5) * bw / 2; c.beginPath(); c.moveTo(0, y); for (let x = 0; x <= w; x += 20) c.lineTo(x, y + Math.sin(x * 0.05 + i) * 2); c.stroke(); } }
      grain(c, w, h, 0.06, 3);
    });
  }
  const towelEnd = () => cachedTex('towelEnd', 256, 256, (c, w, h) => {
    c.fillStyle = '#F290B6'; c.fillRect(0, 0, w, h);
    c.save(); c.translate(w / 2, h / 2);
    const turns = 3.2, maxR = w * 0.48;
    for (const [col, lw, off] of [['rgba(170,60,105,0.45)', 9, 3], ['#FCDDE8', 6, 0]]) {
      c.strokeStyle = col; c.lineWidth = lw; c.beginPath();
      for (let a = 0; a < turns * Math.PI * 2; a += 0.05) { const r = maxR * a / (turns * Math.PI * 2); const x = Math.cos(a) * r + off, y = Math.sin(a) * r + off; if (a) c.lineTo(x, y); else c.moveTo(x, y); }
      c.stroke();
    }
    c.restore(); grain(c, w, h, 0.07, 3);
  });

  /* Sabit bölme — slate lock plate with a hazard-striped frame */
  function dividerTop(L, S) {
    return uTex('divTop', L, S, (c, w, h, u) => {
      c.fillStyle = '#3F4A5C'; c.fillRect(0, 0, w, h);
      dome(c, w, h, 'rgba(255,255,255,0.08)', 'rgba(0,0,0,0.2)');
      const o = 0.07 * u, i = 0.25 * u;
      c.save(); c.beginPath(); rrPath(c, o, o, w - 2 * o, h - 2 * o, 0.1 * u); rrPath(c, i, i, w - 2 * i, h - 2 * i, 0.06 * u); c.clip('evenodd');
      c.fillStyle = '#FFD21F';
      for (let k = -h; k < w + h; k += 0.14 * u) { c.beginPath(); c.moveTo(k, 0); c.lineTo(k + 0.065 * u, 0); c.lineTo(k + 0.065 * u - h, h); c.lineTo(k - h, h); c.closePath(); c.fill(); }
      c.restore();
      const g = c.createLinearGradient(i, i, w - i, h - i); g.addColorStop(0, '#2B3443'); g.addColorStop(1, '#465266');
      c.fillStyle = g; rr(c, i, i, w - 2 * i, h - 2 * i, 0.06 * u); c.fill();
      c.fillStyle = '#38424F'; rr(c, i + 0.02 * u, i + 0.025 * u, w - 2 * i - 0.04 * u, h - 2 * i - 0.04 * u, 0.05 * u); c.fill();
    });
  }

  function sparkleTex() {
    return cachedTex('sparkle', PX, PX, (c, w, h) => {
      const star = (x, y, r) => { c.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, rr2 = i % 2 ? r * 0.35 : r; c.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2); } c.closePath(); c.fill(); };
      c.fillStyle = '#FFFFFF'; star(w * 0.2, h * 0.22, 14); star(w * 0.8, h * 0.78, 11); c.fillStyle = '#FFF2C2'; star(w * 0.8, h * 0.2, 8);
    });
  }
  /* one rib of the purple conveyor belt; the texture repeats along the belt and scrolls when it rolls */
  const ribBase = canvasTex(64, 64, (c, w, h) => {
    vshade(c, w, h, '#7B5CE6', '#5A3FC4');
    c.fillStyle = 'rgba(28, 12, 84, .55)'; c.fillRect(0, h * 0.74, w, h * 0.26);
    c.fillStyle = 'rgba(255, 255, 255, .22)'; c.fillRect(0, h * 0.06, w, h * 0.1);
  });
  /* drop preview cell: tinted green (fits) or red (blocked) through the material colour */
  const cellTex = canvasTex(96, 96, (c, w, h) => {
    rr(c, 7, 7, w - 14, h - 14, 16); c.fillStyle = 'rgba(255,255,255,0.55)'; c.fill();
    c.lineWidth = 7; c.strokeStyle = '#FFFFFF'; c.stroke();
  });
  const puffTex = canvasTex(64, 64, (c, w, h) => {
    const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.5, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  });
  function floorTex(W, H) {
    const S = 96;
    return canvasTex(W * S, H * S, (c, w, h) => {
      c.fillStyle = '#1B2441'; c.fillRect(0, 0, w, h);
      c.strokeStyle = 'rgba(255,255,255,0.035)'; c.lineWidth = 2;
      for (let i = -h; i < w; i += 13) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + h, h); c.stroke(); }
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const px = x * S + 6, py = y * S + 6, s = S - 12;
        rr(c, px, py, s, s, 16); c.fillStyle = '#25315A'; c.fill();
        const gr = c.createLinearGradient(0, py, 0, py + s); gr.addColorStop(0, 'rgba(0,0,0,0.32)'); gr.addColorStop(0.3, 'rgba(0,0,0,0)');
        c.fillStyle = gr; c.fill(); c.strokeStyle = 'rgba(150,180,240,0.16)'; c.lineWidth = 2; c.stroke();
      }
    });
  }

  /* ---------- materials ---------- */
  const matCache = new Map();
  function plastic(hex) {
    const k = 'p' + hex;
    if (!matCache.has(k)) matCache.set(k, new THREE.MeshPhysicalMaterial({ color: lin(hex), roughness: 0.34, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.18, envMapIntensity: 0.4 }));
    return matCache.get(k);
  }
  function decalMat(tex) {
    const k = 'd' + tex.uuid;
    if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    return matCache.get(k);
  }
  const M = {
    shell: new THREE.MeshPhysicalMaterial({ color: lin('#1F2C52'), roughness: 0.45, clearcoat: 0.35, envMapIntensity: 0.35 }),
    wall: new THREE.MeshPhysicalMaterial({ color: lin('#2B3D72'), roughness: 0.4, clearcoat: 0.5, envMapIntensity: 0.4 }),
    corner: new THREE.MeshStandardMaterial({ color: lin('#121729'), roughness: 0.5, envMapIntensity: 0.3 }),
    gold: new THREE.MeshStandardMaterial({ color: lin('#F2C14E'), metalness: 1, roughness: 0.26, envMapIntensity: 1.1 }),
    metal: new THREE.MeshStandardMaterial({ color: lin('#C9CED8'), metalness: 1, roughness: 0.3, envMapIntensity: 1.0 }),
    zip: new THREE.MeshStandardMaterial({ color: lin('#232838'), metalness: 0.6, roughness: 0.35 }),
    arrow: new THREE.MeshPhysicalMaterial({ color: lin('#FFFFFF'), roughness: 0.3, clearcoat: 0.8, envMapIntensity: 0.35 }),
    hit: new THREE.MeshBasicMaterial({ visible: false }),
    rubber: new THREE.MeshStandardMaterial({ color: lin('#232838'), roughness: 0.6 }),
    lidGlass: new THREE.MeshPhysicalMaterial({ color: lin('#D6F1FF'), roughness: 0.04, metalness: 0, clearcoat: 1, transparent: true, opacity: 0.4, depthWrite: false, envMapIntensity: 1.3 }),
    /* travel items (colours from the item art) */
    perfumeCore: new THREE.MeshPhysicalMaterial({ color: lin('#FF72C2'), roughness: 0.18, clearcoat: 0.6, envMapIntensity: 0.6, emissive: lin('#5A0B33'), emissiveIntensity: 0.3 }),
    perfumeGlass: new THREE.MeshPhysicalMaterial({ color: lin('#F0399E'), roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.03, transparent: true, opacity: 0.55, depthWrite: false, envMapIntensity: 1.4 }),
    jokerCore: new THREE.MeshPhysicalMaterial({ color: lin('#FFE39A'), roughness: 0.18, clearcoat: 0.6, envMapIntensity: 0.6, emissive: lin('#5A3A00'), emissiveIntensity: 0.3 }),
    jokerGlass: new THREE.MeshPhysicalMaterial({ color: lin('#F2B93B'), roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.03, transparent: true, opacity: 0.5, depthWrite: false, envMapIntensity: 1.4 }),
    capDark: new THREE.MeshPhysicalMaterial({ color: lin('#30353E'), roughness: 0.35, clearcoat: 0.4, envMapIntensity: 0.5 }),
    leather: new THREE.MeshPhysicalMaterial({ color: lin('#2C3EAE'), roughness: 0.62, clearcoat: 0.18, clearcoatRoughness: 0.5, envMapIntensity: 0.3 }),
    plasticOrange: new THREE.MeshPhysicalMaterial({ color: lin('#F39434'), roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.18, envMapIntensity: 0.45 }),
    bezel: new THREE.MeshStandardMaterial({ color: lin('#1D2440'), roughness: 0.5, envMapIntensity: 0.3 }),
    screen: new THREE.MeshPhysicalMaterial({ color: lin('#22388A'), roughness: 0.05, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.3 }),
    dpad: new THREE.MeshPhysicalMaterial({ color: lin('#2A2326'), roughness: 0.4, clearcoat: 0.3, envMapIntensity: 0.4 }),
    button: new THREE.MeshPhysicalMaterial({ color: lin('#F4F2EE'), roughness: 0.3, clearcoat: 0.5, envMapIntensity: 0.4 }),
    plasticCoral: new THREE.MeshPhysicalMaterial({ color: lin('#F2695E'), roughness: 0.26, clearcoat: 0.8, clearcoatRoughness: 0.12, envMapIntensity: 0.5 }),
    fabricTeal: new THREE.MeshStandardMaterial({ color: lin('#4DBDB7'), roughness: 0.9, envMapIntensity: 0.25 }),
    fleece: new THREE.MeshStandardMaterial({ color: lin('#F4A7C3'), roughness: 0.95, envMapIntensity: 0.2 }),
    belt: new THREE.MeshPhysicalMaterial({ color: lin('#6E4231'), roughness: 0.55, clearcoat: 0.2, envMapIntensity: 0.3 }),
    fringe: new THREE.MeshStandardMaterial({ color: lin('#F49DBE'), roughness: 0.95 }),
    plasticPurple: new THREE.MeshPhysicalMaterial({ color: lin('#A55BE6'), roughness: 0.28, clearcoat: 0.7, clearcoatRoughness: 0.15, envMapIntensity: 0.5 }),
    velvet: new THREE.MeshStandardMaterial({ color: lin('#6A2AA6'), roughness: 0.95, envMapIntensity: 0.15 }),
    velvetDark: new THREE.MeshStandardMaterial({ color: lin('#58208F'), roughness: 0.95, envMapIntensity: 0.15 }),
    gem: new THREE.MeshPhysicalMaterial({ color: lin('#2F7FF0'), roughness: 0.05, metalness: 0.2, clearcoat: 1, envMapIntensity: 1.5 }),
    pearl: new THREE.MeshPhysicalMaterial({ color: lin('#F8F3EA'), roughness: 0.22, clearcoat: 0.8, envMapIntensity: 1.0 }),
    earring: new THREE.MeshPhysicalMaterial({ color: lin('#FF7FB0'), roughness: 0.15, clearcoat: 1, envMapIntensity: 0.8 }),
    strap: new THREE.MeshStandardMaterial({ color: lin('#6B3A2C'), roughness: 0.6 }),
    watchFace: new THREE.MeshPhysicalMaterial({ color: lin('#FBFAF6'), roughness: 0.25, clearcoat: 0.6, envMapIntensity: 0.5 }),
    roseGold: new THREE.MeshStandardMaterial({ color: lin('#E0A784'), metalness: 1, roughness: 0.3, envMapIntensity: 1.1 }),
    slate: new THREE.MeshPhysicalMaterial({ color: lin('#3F4A5C'), roughness: 0.5, clearcoat: 0.25, envMapIntensity: 0.35 }),
    lockBody: new THREE.MeshPhysicalMaterial({ color: lin('#1F2531'), roughness: 0.4, clearcoat: 0.3, envMapIntensity: 0.4 }),
    hazard: new THREE.MeshStandardMaterial({ color: lin('#FFD21F'), roughness: 0.5, envMapIntensity: 0.3 })
  };

  /* ======================================================================
     WORLD BUILDERS
     ====================================================================== */
  let suit = null, floorMesh = null, halo = null;
  const meshes = new Map();

  const W = () => G.st.W, Hh = () => G.st.H;
  function localOf(gx, gy) { return { x: gx - G.st.W / 2, z: gy - G.st.H / 2 }; }
  function blockCenter(b, x, y) { const p = localOf((x == null ? b.x : x) + b.w / 2, (y == null ? b.y : y) + b.h / 2); return new THREE.Vector3(p.x, 0, p.z); }
  function sideCenter(side, a) {
    const w = G.st.W, h = G.st.H;
    if (side === 'left') return { x: -w / 2, z: a - h / 2 };
    if (side === 'right') return { x: w / 2, z: a - h / 2 };
    if (side === 'top') return { x: a - w / 2, z: -h / 2 };
    return { x: a - w / 2, z: h / 2 };
  }

  function buildSuitcase() {
    if (suit) root.remove(suit);
    clearConveyors();
    suit = new THREE.Group(); root.add(suit);
    const w = G.st.W, h = G.st.H, T = WALL_T;

    const shell = new THREE.Mesh(roundedBox(w + 2 * T + 0.16, 0.62, h + 2 * T + 0.16, 0.24, 3), M.shell);
    shell.position.y = -0.64; shell.castShadow = true; shell.receiveShadow = true; suit.add(shell);

    floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: floorTex(w, h), roughness: 0.92, envMapIntensity: 0.2 }));
    floorMesh.rotation.x = -Math.PI / 2; floorMesh.receiveShadow = true; suit.add(floorMesh);

    /* the walls are closed except where a conveyor feeds in: an opening for each gate on a side with a belt,
       framed by gold posts, so the player sees exactly which lanes a belt's items can come in through */
    for (const side of E.SIDES) {
      const ax = E.sideAxis(side), L = ax === 'x' ? h : w, out = OUT[side];
      const spans = beltOf(side) ? mouthsOf(side).map(g => [g.start, g.start + g.len]).sort((a, b) => a[0] - b[0]) : [];
      let cur = 0; const segs = [];
      for (const [a, b] of spans) { if (a > cur) segs.push([cur, a]); cur = Math.max(cur, b); }
      if (cur < L) segs.push([cur, L]);
      for (const [a, b] of segs) {
        const len = b - a, c = sideCenter(side, (a + b) / 2);
        const m = new THREE.Mesh(roundedBox(ax === 'x' ? T : len, WALL_H, ax === 'x' ? len : T, 0.08, 2), M.wall);
        m.position.set(c.x + out[0] * T / 2, 0, c.z + out[1] * T / 2); m.castShadow = true; m.receiveShadow = true; suit.add(m);
      }
      for (const [a, b] of spans) for (const [bnd, sgn] of [[a, -1], [b, 1]]) {
        if (bnd <= 0 || bnd >= L) continue;
        const pc = sideCenter(side, bnd + sgn * T * 0.45);
        const post = new THREE.Mesh(roundedBox(T * 0.9, WALL_H + 0.12, T * 0.9, 0.1, 2), M.gold);
        post.position.set(pc.x + out[0] * T / 2, 0, pc.z + out[1] * T / 2); post.castShadow = true; suit.add(post);
      }
    }
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const m = new THREE.Mesh(roundedBox(T + 0.14, WALL_H + 0.08, T + 0.14, 0.14, 2), M.corner);
      m.position.set(sx * (w / 2 + T / 2), 0, sz * (h / 2 + T / 2)); m.castShadow = true; suit.add(m);
    }
    for (const b of G.belts) buildConveyor(b.side);

    halo = new THREE.Mesh(planeGeo(1, 1), new THREE.MeshBasicMaterial({ color: lin('#FFE08A'), transparent: true, opacity: 0.5, depthWrite: false }));
    halo.rotation.x = -Math.PI / 2; halo.position.y = 0.01; halo.visible = false; suit.add(halo);

    const half = Math.max(w, h) / 2 + 4.5;
    const sc = sun.shadow.camera; sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half; sc.near = 1; sc.far = 40; sc.updateProjectionMatrix();
  }

  /* ======================================================================
     CONVEYORS — a cream and gold dispenser outside each wall. The housing is
     modelled for the bottom wall (belt along x, outward = +z) and turned to
     its side; the badge and the waiting item stay unturned, so numbers read
     upright and items keep the orientation they will have in the suitcase.
     ====================================================================== */
  const convViews = new Map(), convHits = [];
  const CONV_TURN = { bottom: 0, right: Math.PI / 2, top: Math.PI, left: -Math.PI / 2 };
  const convMat = {
    cream: new THREE.MeshPhysicalMaterial({ color: lin('#F6E4BF'), roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.16, envMapIntensity: 0.55 }),
    badge: new THREE.MeshPhysicalMaterial({ color: lin('#2F6BEA'), roughness: 0.25, clearcoat: 0.9, clearcoatRoughness: 0.1, envMapIntensity: 0.6 })
  };
  const DIM = { cream: lin('#8E8AA3'), badge: lin('#5A6286'), belt: lin('#6E6A86') };
  function clearConveyors() {
    for (const v of convViews.values()) if (v.front) { gsap.killTweensOf(v.front.group.position); gsap.killTweensOf(v.front.group.scale); root.remove(v.front.group); }
    convViews.clear(); convHits.length = 0;
  }
  /* world placement along one side: a point `out` units past the wall's outer face, `along` from the side's middle */
  function convPoint(side, out, along, y) {
    const o = OUT[side], half = (E.sideAxis(side) === 'x' ? G.st.W : G.st.H) / 2 + WALL_T + out;
    return new THREE.Vector3(o[0] * half + (o[0] ? 0 : along), y || 0, o[1] * half + (o[1] ? 0 : along));
  }
  function buildConveyor(side) {
    const L = E.sideAxis(side) === 'x' ? G.st.H : G.st.W, { D, bd, over } = convDims(side);
    /* the housing sits right behind its wall openings and is exactly as wide as the lanes they open */
    const mouths = mouthsOf(side), a0 = Math.min(...mouths.map(g => g.start)), a1 = Math.max(...mouths.map(g => g.start + g.len));
    const len = a1 - a0, along = (a0 + a1) / 2 - L / 2;
    const frame = new THREE.Group();
    frame.position.copy(convPoint(side, CONV.gap + D / 2, along)); frame.rotation.y = CONV_TURN[side];
    suit.add(frame);
    const cream = convMat.cream.clone(), badgeMat = convMat.badge.clone();
    addMesh(frame, roundedBox(len + 0.12, 0.14, D + 0.12, 0.12, 2), M.gold, 0, -0.66, 0);                        // gold foot
    addMesh(frame, roundedBox(len, 0.66, D, 0.16, 3), cream, 0, -0.6, 0);                                       // cream body
    const bz = -D / 2 + 0.1 + bd / 2, blen = len - 0.36;                                                       // belt centre (wall side)
    const tex = ribBase.clone(); tex.needsUpdate = true; tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, bd / 0.17);
    const beltMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, envMapIntensity: 0.25 });
    const belt = new THREE.Mesh(planeGeo(blen, bd), beltMat);
    belt.rotation.x = -Math.PI / 2; belt.position.set(0, CONV.top + 0.004, bz); belt.receiveShadow = true; frame.add(belt);
    /* the belt runs toward the wall: gold rollers at both ends of its run, gold rails along its sides */
    const roller = cached('roller|' + blen.toFixed(2), () => { const g = new THREE.CylinderGeometry(0.06, 0.06, blen + 0.04, 18); g.rotateZ(Math.PI / 2); return g; });
    for (const z of [bz - bd / 2 - 0.03, bz + bd / 2 + 0.03]) addMesh(frame, roller, M.gold, 0, CONV.top + 0.01, z);
    for (const x of [-1, 1]) addMesh(frame, roundedBox(0.09, 0.08, bd + 0.16, 0.035, 2), M.gold, x * (blen / 2 + 0.06), CONV.top - 0.005, bz);
    const hit = new THREE.Mesh(planeGeo(len + 0.5, D + 0.6), M.hit);
    hit.rotation.x = -Math.PI / 2; hit.position.set(0, 0.2, 0.1); hit.userData.side = side; frame.add(hit); convHits.push(hit);

    /* blue count badge on the outer edge: a pill lying along the wall */
    const vert = E.sideAxis(side) === 'x', thick = vert ? 0.42 : 0.48, bw = vert ? thick : 1.02, bh = vert ? 1.02 : thick;
    const badge = new THREE.Group(); badge.position.copy(convPoint(side, CONV.gap + D + over - thick / 2, along, CONV.top - 0.02)); suit.add(badge);
    addMesh(badge, roundedBox(bw, 0.13, bh, 0.22, 3), badgeMat);
    addMesh(badge, roundedBox(bw + 0.08, 0.06, bh + 0.08, 0.25, 2), cream, 0, -0.02, 0, false);
    const cv = document.createElement('canvas'); cv.width = Math.round(bw * 128); cv.height = Math.round(bh * 128);
    const ct = new THREE.CanvasTexture(cv); ct.encoding = THREE.sRGBEncoding; ct.anisotropy = 4;
    const label = new THREE.Mesh(planeGeo(bw, bh), new THREE.MeshBasicMaterial({ map: ct, transparent: true, depthWrite: false }));
    label.rotation.x = -Math.PI / 2; label.position.y = 0.135; label.renderOrder = 3; badge.add(label);

    /* a short run of belt crosses each opening, so items visibly ride from the conveyor into the suitcase */
    const beltMats = [beltMat], texes = [tex], sillOut = CONV.gap + 0.12, depth = WALL_T + sillOut;
    for (const g of mouths) {
      const sill = new THREE.Group();
      sill.position.copy(convPoint(side, (sillOut - WALL_T) / 2, g.start + g.len / 2 - L / 2)); sill.rotation.y = CONV_TURN[side];
      suit.add(sill);
      addMesh(sill, roundedBox(g.len - 0.04, 0.36, depth, 0.05, 2), cream, 0, -0.33, 0);
      const t = ribBase.clone(); t.needsUpdate = true; t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, depth / 0.17);
      const mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.55, envMapIntensity: 0.25 });
      const strip = new THREE.Mesh(planeGeo(g.len - 0.16, depth - 0.02), mat);
      strip.rotation.x = -Math.PI / 2; strip.position.y = 0.034; strip.receiveShadow = true; sill.add(strip);
      beltMats.push(mat); texes.push(t);
    }

    const slot = convPoint(side, CONV.gap + 0.1 + bd / 2, along, CONV.top + 0.01);
    convViews.set(side, { side, len, blen, D, bd, cream, badgeMat, beltMats, texes, cv, ct, slot, entry: convPoint(side, CONV.gap + 0.1 + bd + 0.3, along, CONV.top + 0.01),
      front: null, count: -1, phase: E.SIDES.indexOf(side) * 1.7 });
  }
  /* waiting items shrink to fit their belt: never larger than 0.62, so the count badge beside the belt stays in view */
  function beltScale(item, side) {
    const v = convViews.get(side), along = E.sideAxis(side) === 'y' ? item.w : item.h, across = E.sideAxis(side) === 'y' ? item.h : item.w;
    return Math.min(0.62, ((v ? v.blen : 3) - 0.3) / along, ((v ? v.bd : 0.8) + 0.04) / across);
  }
  function itemGroup(item) {
    if (item.type === 'cap') { const g = new THREE.Group(); g.add(buildLidGroup(item.w - GAP, item.h - GAP)); return g; }
    return buildBlockGroup(itemBlock(Object.assign({}, item, { sock: item.type === 'sock' })));
  }
  function drawBadge(v, n) {
    if (v.count === n) return;
    v.count = n;
    const c = v.cv.getContext('2d'), w = v.cv.width, h = v.cv.height, fs = Math.round(Math.min(w, h) * 0.66);
    c.clearRect(0, 0, w, h);
    c.font = `400 ${fs}px Bungee, "Fredoka", system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineJoin = 'round'; c.lineWidth = fs * 0.2; c.strokeStyle = 'rgba(14, 26, 84, .85)';
    c.strokeText(String(n), w / 2, h / 2 + fs * 0.04); c.fillStyle = n ? '#FFFFFF' : '#C9CCDA'; c.fillText(String(n), w / 2, h / 2 + fs * 0.04);
    v.ct.needsUpdate = true;
    const empty = n === 0;
    v.cream.color.copy(empty ? DIM.cream : convMat.cream.color);
    v.badgeMat.color.copy(empty ? DIM.badge : convMat.badge.color);
    for (const m of v.beltMats) m.color.set(empty ? DIM.belt : 0xffffff);
  }
  function redrawBadges() { for (const v of convViews.values()) { const n = v.count; v.count = -1; drawBadge(v, n); } }
  /* brings a conveyor's look in line with its belt. mode: 'instant' | 'advance' (belt rolls, next item comes
     in from the outer edge) | 'pop' (a new item appears at the front) | a root-local point the item flies back from */
  function syncConveyor(side, mode) {
    const v = convViews.get(side), belt = beltOf(side);
    if (!v || !belt) return;
    drawBadge(v, belt.items.length);
    const it = belt.items[0] || null;
    if (v.front && (!it || v.front.id !== it.id)) {
      const g = v.front.group; v.front = null;
      gsap.killTweensOf(g.position); gsap.killTweensOf(g.scale); root.remove(g);
    }
    if (mode === 'advance' && !REDUCED) for (const t of v.texes) gsap.to(t.offset, { y: t.offset.y - 1.0 / 0.17, duration: 0.42, ease: 'power2.out' });   // the belt rolls one step toward the wall
    if (!it || v.front) return;
    const g = itemGroup(it), s = beltScale(it, side);
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    root.add(g);
    const f = { id: it.id, group: g, busy: false };
    v.front = f;
    const settle = () => { f.busy = false; };
    if (mode && mode.isVector3 && !REDUCED) {
      f.busy = true; g.position.copy(mode); g.scale.setScalar(1);
      gsap.timeline({ onComplete: settle })
        .to(g.position, { y: CONV.hover, duration: 0.14, ease: 'power2.out' })
        .to(g.position, { x: v.slot.x, z: v.slot.z, duration: 0.32, ease: 'power2.inOut' })
        .to(g.scale, { x: s, y: s, z: s, duration: 0.32, ease: 'power2.inOut' }, '<')
        .to(g.position, { y: v.slot.y, duration: 0.12, ease: 'power2.in' });
    } else if (mode === 'advance' && !REDUCED) {
      f.busy = true; g.position.copy(v.entry); g.scale.setScalar(s * 0.3);
      gsap.to(g.position, { x: v.slot.x, z: v.slot.z, duration: 0.42, ease: 'power2.out' });
      gsap.to(g.scale, { x: s, y: s, z: s, duration: 0.42, ease: 'back.out(1.6)', onComplete: settle });
    } else if (mode === 'pop' && !REDUCED) {
      f.busy = true; g.position.copy(v.slot); g.scale.setScalar(0.01);
      gsap.to(g.scale, { x: s, y: s, z: s, duration: 0.4, ease: 'back.out(2.4)', onComplete: settle });
    } else { g.position.copy(v.slot); g.scale.setScalar(s); }
  }
  function syncConveyors(from) {
    for (const b of G.belts) {
      const it = b.items[0], p = it && from && from.get(it.id);
      syncConveyor(b.side, p || 'instant');
    }
  }
  /* deals the level's queue onto its belts: each item goes to the belt on the side whose gate the reference
     solution brings it in through (a lid rides with its jewelry box). Each belt keeps the queue's relative order,
     so the solution still plays: it takes items in queue order, each one is then at the front of its belt, and
     its straight path in from that side is the gate entry the generator checked. Every level stays solvable. */
  function dealBelts(lv) {
    const sideOf = new Map();
    for (const a of lv.solution) if (a.t === 'enter') sideOf.set(a.id, lv.gates[a.gi].side);
    const open = E.SIDES.filter(s => lv.gates.some(g => g.side === s));
    const by = new Map(open.map(s => [s, []]));
    for (const it of lv.queue) {
      let side = it.type === 'cap' ? sideOf.get(it.baseId) : sideOf.get(it.id);
      if (!by.has(side)) side = open.reduce((a, s) => (by.get(s).length < by.get(a).length ? s : a), open[0]);
      by.get(side).push(it);
    }
    return open.filter(s => by.get(s).length).map(side => ({ side, items: by.get(side) }));
  }
  /* the gates on a belt's side: the wall openings its items come in through */
  const mouthsOf = side => G.st.gates.filter(g => g.side === side);
  /* every spot a belt's item can get to: it comes in through one of the openings on the belt's side, then
     travels through free cells (around corners too) the way it could slide there; nothing jumps over another
     item. An arrowed item only travels along its arrow. Returns the spots and, for each, the way it came. */
  function reachMap(item, side) {
    const st = G.st, g = E.occ(st), prev = new Map(), spots = [], q = [];
    const key = (x, y) => y * st.W + x;
    const steps = [];
    if (E.canAxis(item, 'x')) steps.push([1, 0], [-1, 0]);
    if (E.canAxis(item, 'y')) steps.push([0, 1], [0, -1]);
    for (const gate of mouthsOf(side)) for (const o of E.entryOptions(st, item, gate, g)) {
      if (prev.has(key(o.x, o.y))) continue;
      prev.set(key(o.x, o.y), null); q.push({ x: o.x, y: o.y });
    }
    while (q.length) {
      const c = q.shift();
      spots.push(c);
      for (const [dx, dy] of steps) {
        const x = c.x + dx, y = c.y + dy, k = key(x, y);
        if (x < 0 || y < 0 || prev.has(k) || !E.rectFree(st, g, x, y, item.w, item.h)) continue;
        prev.set(k, c); q.push({ x, y });
      }
    }
    /* the cells it passes on the way in, doorway first */
    const pathTo = (x, y) => {
      const out = [];
      for (let c = { x, y }; c; c = prev.get(key(c.x, c.y))) out.unshift({ x: c.x, y: c.y });
      return out;
    };
    return { spots, pathTo };
  }
  const reachSpots = (item, side) => reachMap(item, side).spots;

  /* ---------- blocks (travel items) ---------- */
  function meshKey(b) { return [itemOf(b), b.w, b.h, +!!b.compressed, +!!b.capped, b.axis, b.softAxis].join('|'); }
  function addDecal(group, tex, w, d, y) {
    const m = new THREE.Mesh(planeGeo(w, d), decalMat(tex));
    m.rotation.x = -Math.PI / 2; m.position.y = y + 0.004; m.renderOrder = 2; group.add(m);
    return m;
  }
  function addMesh(group, geo, mat, x, y, z, shadow) {
    const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = shadow !== false; m.receiveShadow = true; group.add(m); return m;
  }
  function cached(key, make) { if (!geoCache.has(key)) geoCache.set(key, make()); return geoCache.get(key); }
  const cylGeo = (r, h, seg) => cached('cyl|' + r + '|' + h + '|' + (seg || 24), () => { const g = new THREE.CylinderGeometry(r, r, h, seg || 24); g.translate(0, h / 2, 0); return g; });
  const sphereGeo = (r, half) => cached('sph|' + r + '|' + !!half, () => new THREE.SphereGeometry(r, 18, half ? 8 : 14, 0, Math.PI * 2, 0, half ? Math.PI / 2 : Math.PI));
  function rrShape(w, h, r) {
    const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    return s;
  }
  /* rounded-rectangle ring extruded upward (frames, rims) — sits on y = 0 */
  function ringGeo(ow, od, or, iw, id, ir, depth, bev) {
    return cached(['ring', ow, od, or, iw, id, ir, depth, bev].map(v => typeof v === 'number' ? v.toFixed(3) : v).join('|'), () => {
      const s = rrShape(ow - 2 * bev, od - 2 * bev, Math.max(0.01, or - bev));
      s.holes.push(rrShape(iw + 2 * bev, id + 2 * bev, ir + bev));
      const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.005, depth - 2 * bev), bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev, bevelSegments: 3, curveSegments: 10 });
      g.rotateX(-Math.PI / 2); g.translate(0, bev, 0);
      return g;
    });
  }
  const crossGeo = (a, t, depth) => cached(['cross', a, t, depth].join('|'), () => {
    const s = new THREE.Shape();
    s.moveTo(-t, -a); s.lineTo(t, -a); s.lineTo(t, -t); s.lineTo(a, -t); s.lineTo(a, t); s.lineTo(t, t); s.lineTo(t, a);
    s.lineTo(-t, a); s.lineTo(-t, t); s.lineTo(-a, t); s.lineTo(-a, -t); s.lineTo(-t, -t); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2, curveSegments: 2 });
    g.rotateX(-Math.PI / 2); return g;
  });
  function rollGeo(r, len, open) {
    return cached(['roll', r, len, !!open].map(v => typeof v === 'number' ? v.toFixed(3) : v).join('|'), () => {
      const g = new THREE.CylinderGeometry(r, r, len, 40, 1, !!open); g.rotateZ(Math.PI / 2); return g;
    });
  }
  /* box materials by face: BoxGeometry groups are +x, -x, +y, -y, +z, -z */
  function withMap(base, tex) {
    const k = base.uuid + '|' + tex.uuid;
    if (!matCache.has(k)) { const m = base.clone(); m.map = tex; m.color.set('#ffffff'); matCache.set(k, m); }
    return matCache.get(k);
  }
  function faceMats(base, top, endSide, longSide) {
    const t = top ? withMap(base, top) : base, e = endSide ? withMap(base, endSide) : base, l = longSide ? withMap(base, longSide) : base;
    return [e, e, t, base, l, l];
  }

  function buildPerfume(L, S, joker) {
    const g = new THREE.Group(), bw = Math.min(L, S) * 0.86, bh = 0.5;
    addMesh(g, roundedBox(bw - 0.12, bh - 0.1, bw - 0.12, 0.08, 2), joker ? M.jokerCore : M.perfumeCore, 0, 0.04, 0);
    const shell = addMesh(g, roundedBox(bw, bh, bw, 0.13, 3), joker ? M.jokerGlass : M.perfumeGlass, 0, 0, 0, false);
    shell.renderOrder = 3;
    addMesh(g, cylGeo(0.12, 0.085), M.gold, 0, bh - 0.005, 0);
    addMesh(g, studGeo(0.096, 0.13), joker ? M.gold : M.capDark, 0, bh + 0.075, 0);
    if (joker) addDecal(g, sparkleTex(), bw - 0.1, bw - 0.1, bh).renderOrder = 4;
    return g;
  }
  function buildPassport(L, S) {
    const g = new THREE.Group(), h = 0.34;
    addMesh(g, roundedBox(L, h, S, 0.12, 3), faceMats(M.leather, passportTop(L, S), passportSide(S, h), passportSide(L, h)));
    return g;
  }
  function buildConsole(L, S) {
    const g = new THREE.Group(), h = 0.3;
    addMesh(g, roundedBox(L, h, S, 0.12, 3), faceMats(M.plasticOrange, consoleTop(L, S), consoleSide(S, h, true), consoleSide(L, h, false)));
    const long = L > S * 1.6, sw = long ? Math.min(0.96, L * 0.34) : L * 0.6, sh = S * 0.62;
    addMesh(g, roundedBox(sw + 0.06, 0.02, sh + 0.06, 0.04, 2), M.bezel, 0, h - 0.012, 0, false);
    addMesh(g, roundedBox(sw, 0.03, sh, 0.035, 2), M.screen, 0, h - 0.008, 0, false);
    if (!long) return g;
    const px = L / 2 - (L / 2 - sw / 2) * 0.52 - 0.02;
    addMesh(g, crossGeo(0.1, 0.034, 0.03), M.dpad, -px, h - 0.004, 0.02);
    addMesh(g, studGeo(0.052, 0.035), M.button, px - 0.07, h - 0.006, -0.1);
    addMesh(g, studGeo(0.052, 0.035), M.button, px + 0.07, h - 0.006, 0.06);
    return g;
  }
  function buildKit(L, S) {
    const g = new THREE.Group(), h = 0.52;
    addMesh(g, roundedBox(L, h, S, 0.15, 3), faceMats(M.plasticCoral, kitTop(L, S), kitSide(S, h), kitSide(L, h)));
    const handle = addMesh(g, cached('kitHandle', () => new THREE.TorusGeometry(0.16, 0.034, 10, 22, Math.PI)), M.rubber, -L * 0.22, h * 0.42, S / 2 - 0.035);
    handle.rotation.x = Math.PI / 2; handle.scale.set(1, 0.42, 1);
    return g;
  }
  function buildOrganizer(L, S) {
    const g = new THREE.Group(), h = 0.6;
    addMesh(g, roundedBox(L, h, S, 0.2, 3), faceMats(M.fabricTeal, organizerTop(L, S), organizerSide(S, h), organizerSide(L, h)));
    for (const dx of [0, 0.075]) {
      const tab = addMesh(g, roundedBox(0.05, 0.13, 0.018, 0.012, 2), M.metal, L * 0.2 + dx, h - 0.2, S / 2 + 0.002);
      tab.rotation.z = dx ? -0.12 : 0.1;
      addMesh(g, roundedBox(0.06, 0.03, 0.03, 0.01, 2), M.metal, L * 0.2 + dx, h - 0.08, S / 2 - 0.005, false);
    }
    return g;
  }
  function buildTowel(L, S, compressed) {
    const g = new THREE.Group(), R = S * 0.5 - 0.015, fr = 0.07, len = L - 2 * fr, ky = compressed ? 0.86 : 0.8;
    const roll = addMesh(g, rollGeo(R, len), [withMap(M.fleece, towelSkin(len, compressed)), withMap(M.fleece, towelEnd()), withMap(M.fleece, towelEnd())], 0, R * ky, 0);
    roll.scale.y = ky;
    const bx = len * 0.08, top = 2 * R * ky;
    const belt = addMesh(g, rollGeo(R * 1.035, 0.17, true), M.belt, bx, R * ky, 0); belt.scale.y = ky;
    addMesh(g, ringGeo(0.16, 0.2, 0.03, 0.1, 0.13, 0.015, 0.03, 0.008), M.gold, bx, top - 0.004, -0.02);
    addMesh(g, roundedBox(0.012, 0.012, 0.15, 0.005, 1), M.gold, bx, top + 0.018, -0.02, false);
    const tongue = addMesh(g, roundedBox(0.15, 0.014, 0.16, 0.006, 1), M.belt, bx, top - 0.012, 0.13);
    tongue.rotation.x = 0.32;
    for (const s of [-1, 1]) for (let k = 0; k < 5; k++) {
      const a = Math.PI * (0.26 + k * 0.12);
      const t = addMesh(g, roundedBox(0.06, 0.028, 0.024, 0.01, 1), M.fringe, s * (len / 2 + 0.03), R * ky + Math.sin(a) * R * ky * 0.92, Math.cos(a) * R * 0.92, false);
      t.rotation.z = s * (0.25 + (k % 3) * 0.12); t.rotation.y = (k % 2 ? 0.2 : -0.15);
    }
    return g;
  }
  const JEWEL_H = 0.42;
  function buildLidGroup(L, S) {
    const cap = new THREE.Group();
    addMesh(cap, ringGeo(L - 0.04, S - 0.04, 0.17, L - 0.2, S - 0.2, 0.09, 0.055, 0.014), M.gold);
    const pane = addMesh(cap, roundedBox(L - 0.16, 0.02, S - 0.16, 0.06, 1), M.lidGlass, 0, 0.015, 0, false); pane.renderOrder = 4;
    addMesh(cap, cylGeo(0.028, 0.06), M.gold, 0, 0.03, 0);
    addMesh(cap, studGeo(0.075, 0.035), M.gold, 0, 0.085, 0);
    return cap;
  }
  function buildJewelry(L, S, capped, id) {
    const g = new THREE.Group(), rim = 0.16, bev = 0.03, Hj = JEWEL_H, floorY = 0.15;
    const iw = L - 2 * rim, id_ = S - 2 * rim;
    addMesh(g, ringGeo(L, S, 0.16, iw, id_, 0.07, Hj, bev), M.plasticPurple);
    addMesh(g, roundedBox(iw + 0.04, floorY, id_ + 0.04, 0.03, 1), M.velvet, 0, 0, 0, false);
    addMesh(g, roundedBox(iw, 0.1, 0.035, 0.012, 1), M.velvetDark, 0, floorY, 0);
    addMesh(g, roundedBox(0.035, 0.1, id_, 0.012, 1), M.velvetDark, 0, floorY, 0);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) addMesh(g, sphereGeo(0.055, true), M.gold, sx * (L / 2 - rim / 2), Hj - 0.005, sz * (S / 2 - rim / 2));
    const q = iw / 4, f = floorY;
    // ring with a blue stone (far left)
    const ring = addMesh(g, cached('ringBand', () => new THREE.TorusGeometry(0.075, 0.019, 10, 26)), M.gold, -q, f + 0.09, -q);
    ring.rotation.set(-0.95, 0.5, 0);
    const gem = addMesh(g, cached('gem', () => new THREE.OctahedronGeometry(0.04)), M.gem, -q + 0.035, f + 0.16, -q - 0.06); gem.scale.y = 0.7;
    // pearl bracelet (far right)
    for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; addMesh(g, sphereGeo(0.026), M.pearl, q + Math.cos(a) * 0.13, f + 0.026, -q + Math.sin(a) * 0.13); }
    // drop earrings (near left)
    for (const ox of [-0.075, 0.075]) {
      const drop = addMesh(g, sphereGeo(0.042), M.earring, -q + ox, f + 0.03, q + 0.03); drop.scale.set(1, 0.55, 1.35);
      const hook = addMesh(g, cached('hook', () => new THREE.TorusGeometry(0.03, 0.007, 6, 14, Math.PI * 1.3)), M.gold, -q + ox, f + 0.03, q - 0.06, false);
      hook.rotation.x = -Math.PI / 2;
    }
    // watch (near right)
    const wg = new THREE.Group(); wg.position.set(q, f, q); wg.rotation.y = 0.45; g.add(wg);
    for (const s of [-1, 1]) addMesh(wg, roundedBox(0.075, 0.016, 0.12, 0.008, 1), M.strap, 0, 0, s * 0.12);
    addMesh(wg, cylGeo(0.088, 0.035, 28), M.watchFace, 0, 0.012, 0);
    const bez = addMesh(wg, cached('bezel', () => new THREE.TorusGeometry(0.088, 0.014, 8, 28)), M.roseGold, 0, 0.047, 0); bez.rotation.x = Math.PI / 2;
    addMesh(wg, roundedBox(0.008, 0.006, 0.055, 0.002, 1), M.capDark, 0, 0.048, -0.022, false);
    const minute = addMesh(wg, roundedBox(0.008, 0.006, 0.07, 0.002, 1), M.capDark, 0.02, 0.05, 0.01, false); minute.rotation.y = 1.1;
    if (capped) { const cap = buildLidGroup(L, S); cap.name = 'cap'; cap.position.y = Hj - 0.004; g.add(cap); }
    return g;
  }
  function buildDivider(L, S) {
    const g = new THREE.Group();
    addMesh(g, roundedBox(L, 0.2, S, 0.07, 2), M.slate);
    const uw = L - 0.05, ud = S - 0.05;
    addMesh(g, roundedBox(uw, 0.22, ud, 0.08, 2), faceMats(M.slate, dividerTop(uw, ud), null, null), 0, 0.215, 0);
    const top = 0.435;
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) addMesh(g, sphereGeo(0.038, true), M.metal, sx * (uw / 2 - 0.1), top - 0.004, sz * (ud / 2 - 0.1));
    addMesh(g, roundedBox(0.2, 0.045, 0.16, 0.03, 2), M.lockBody, 0, top - 0.004, 0.035);
    const shackle = addMesh(g, cached('shackle', () => new THREE.TorusGeometry(0.058, 0.018, 8, 18, Math.PI)), M.lockBody, 0, top + 0.02, -0.04);
    shackle.rotation.x = -Math.PI / 2;
    addMesh(g, cylGeo(0.022, 0.008, 16), M.hazard, 0, top + 0.04, 0.02, false);
    addMesh(g, roundedBox(0.016, 0.008, 0.04, 0.004, 1), M.hazard, 0, top + 0.04, 0.05, false);
    return g;
  }

  function buildBlockGroup(b) {
    const g = new THREE.Group(), kind = itemOf(b), top = heightOf(b);
    const vertical = b.h > b.w, L = (vertical ? b.h : b.w) - GAP, S = (vertical ? b.w : b.h) - GAP;
    let inner;
    if (kind === 'divider') inner = buildDivider(L, S);
    else if (kind === 'perfume' || kind === 'joker') inner = buildPerfume(L, S, kind === 'joker');
    else if (kind === 'towel') inner = buildTowel(L, S, !!b.compressed);
    else if (kind === 'passport') inner = buildPassport(L, S);
    else if (kind === 'console') inner = buildConsole(L, S);
    else if (kind === 'kit') inner = buildKit(L, S);
    else if (kind === 'organizer') inner = buildOrganizer(L, S);
    else if (kind === 'jewelry') inner = buildJewelry(L, S, !!b.capped, b.id);
    else { inner = new THREE.Group(); addMesh(inner, roundedBox(L, top, S, 0.1, 3), plastic(colorOf(b))); }
    if (vertical) inner.rotation.y = Math.PI / 2;
    g.add(inner);
    if (b.axis === 'h' || b.axis === 'v') {
      const long = (b.axis === 'h' ? b.w : b.h) - 0.42;
      const a = new THREE.Mesh(arrowGeo(Math.max(0.55, long)), M.arrow);
      a.position.y = top + 0.006; if (b.axis === 'v') a.rotation.y = Math.PI / 2; a.castShadow = true; a.renderOrder = 5; g.add(a);
    }
    g.traverse(o => { if (o.isMesh) o.userData.blockId = b.id; });
    return g;
  }
  function ensureMesh(b) {
    let m = meshes.get(b.id);
    const key = meshKey(b);
    if (m && m.key === key) return m;
    const prevPos = m ? m.group.position.clone() : null;
    if (m) { gsap.killTweensOf(m.group.position); gsap.killTweensOf(m.group.scale); root.remove(m.group); }
    const group = buildBlockGroup(b);
    if (prevPos) group.position.copy(prevPos); else group.position.copy(blockCenter(b));
    root.add(group);
    m = { group, key, side: b.enteredFrom, w: b.w, h: b.h, id: b.id };
    meshes.set(b.id, m);
    return m;
  }
  function removeMesh(id, animate) {
    const m = meshes.get(id); if (!m) return;
    meshes.delete(id);
    const g = m.group;
    gsap.killTweensOf(g.position); gsap.killTweensOf(g.scale);
    if (!animate || REDUCED) { root.remove(g); return; }
    const o = OUT[m.side];
    if (o) {
      gsap.to(g.position, { x: g.position.x + o[0] * (m.w + 1.8), z: g.position.z + o[1] * (m.h + 1.8), duration: 0.34, ease: 'power2.in' });
      gsap.to(g.scale, { x: 0.4, y: 0.4, z: 0.4, duration: 0.3, delay: 0.1, ease: 'power2.in', onComplete: () => root.remove(g) });
    } else {
      gsap.to(g.position, { y: 2.4, duration: 0.3, ease: 'power2.in' });
      gsap.to(g.scale, { x: 0.3, y: 0.3, z: 0.3, duration: 0.3, onComplete: () => root.remove(g) });
    }
  }
  function clearMeshes() { for (const m of meshes.values()) { gsap.killTweensOf(m.group.position); gsap.killTweensOf(m.group.scale); root.remove(m.group); } meshes.clear(); }

  function syncAll(animate) {
    const ids = new Set(G.st.blocks.map(b => b.id));
    for (const id of Array.from(meshes.keys())) if (!ids.has(id)) removeMesh(id, animate);
    for (const b of G.st.blocks) {
      const existed = meshes.has(b.id);
      const m = ensureMesh(b);
      const t = blockCenter(b);
      gsap.killTweensOf(m.group.position);
      if (animate && !REDUCED) {
        if (!existed) { m.group.scale.setScalar(0.3); gsap.to(m.group.scale, { x: 1, y: 1, z: 1, duration: 0.35, ease: 'back.out(2.5)' }); }
        gsap.to(m.group.position, { x: t.x, y: 0, z: t.z, duration: 0.28, ease: 'power2.out' });
      } else { m.group.position.copy(t); m.group.scale.set(1, 1, 1); }
    }
  }

  /* ---------- juice ---------- */
  const puffMat = new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false, opacity: 0.85 });
  function puff(x, z, n, spread, y) {
    if (REDUCED) return;
    for (let i = 0; i < n; i++) {
      const s = new THREE.Sprite(puffMat.clone());
      s.position.set(x + (Math.random() - 0.5) * spread, (y || 0.12) + Math.random() * 0.1, z + (Math.random() - 0.5) * spread);
      s.scale.setScalar(0.12); root.add(s);
      const dur = 0.45 + Math.random() * 0.25;
      gsap.to(s.scale, { x: 0.5 + Math.random() * 0.25, y: 0.5 + Math.random() * 0.25, duration: dur, ease: 'power2.out' });
      gsap.to(s.position, { y: s.position.y + 0.35, x: s.position.x + (Math.random() - 0.5) * 0.5, z: s.position.z + (Math.random() - 0.5) * 0.5, duration: dur });
      gsap.to(s.material, { opacity: 0, duration: dur, ease: 'power1.in', onComplete: () => { root.remove(s); s.material.dispose(); } });
    }
  }
  function squash(group, axis, k) {
    if (REDUCED) return;
    k = k || 1;
    gsap.killTweensOf(group.scale);
    const a = 1 - 0.13 * k, p = 1 + 0.08 * k;
    group.scale.set(axis === 'x' ? a : p, 1 - 0.06 * k, axis === 'y' ? a : p);
    gsap.to(group.scale, { x: 1, y: 1, z: 1, duration: 0.55, ease: 'elastic.out(1, 0.38)' });
  }
  function landFx(b, axis, dir) {
    const m = meshes.get(b.id); if (!m) return;
    squash(m.group, axis, 1);
    const c = blockCenter(b);
    if (axis === 'x') puff(c.x + dir * b.w / 2, c.z, 4, b.h * 0.8);
    else puff(c.x, c.z + dir * b.h / 2, 4, b.w * 0.8);
    sfx.thock(0.9 + Math.random() * 0.2); haptic(10);
  }
  function wiggle(id) {
    const m = meshes.get(id); if (!m || REDUCED) return;
    gsap.fromTo(m.group.rotation, { y: 0 }, { y: 0.09, duration: 0.06, yoyo: true, repeat: 5, ease: 'sine.inOut', onComplete: () => { m.group.rotation.y = 0; } });
  }

  /* ======================================================================
     HUD
     ====================================================================== */
  const el = {
    fillBar: $('#fillBar'), fillPct: $('#fillPct'), fillCells: $('#fillCells'),
    nUndo: $('#nUndo'), nVac: $('#nVac'), nFreeze: $('#nFreeze'), bUndo: $('#bUndo'), bVac: $('#bVac'), bFreeze: $('#bFreeze'),
    toast: $('#toast'), failOv: $('#failOv'), helpOv: $('#helpOv'), timeOv: $('#timeOv'), timer: $('#hudTimer'), clockPill: $('#centerStatusPill'), frost: $('#frostFx'),
    hudTop: $('#hudTop'), hudBottom: $('#hudBottom'), btnSound: $('#setSound'), btnHaptics: $('#setHaptics'), fillTarget: $('#fillTarget'), gapChip: $('#gapChip'),
    home: $('#home'), homeTop: $('#homeTop'), homeCta: $('#homeCta'), tabbar: $('#tabbar'), panelShop: $('#panelShop'), panelMap: $('#panelMap'),
    btnChest: $('#btnChest'), result: $('#result'), buyOv: $('#buyOv'), settingsOv: $('#settingsOv')
  };
  let toastTimer = 0;
  function toast(msg, ms, tone) {
    if (tone === 'warn') PJA.reject(msg);
    if (G.screen === 'play' && !el.hudTop.hidden && el.guideBanner) { flashGuide(msg, ms || 2400, tone || 'info'); return; }
    el.toast.textContent = msg; el.toast.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.toast.classList.remove('show'), ms || 2400);
  }
  const SVG = {
    h: '<svg viewBox="0 0 40 20"><path d="M3 10h34M10 3 3 10l7 7M30 3l7 7-7 7" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    v: '<svg viewBox="0 0 20 40"><path d="M10 3v34M3 10l7-7 7 7M3 30l7 7 7-7" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    spring: '<svg viewBox="0 0 44 20"><path d="M4 10l5-7 6 14 6-14 6 14 6-14 6 7" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    springV: '<svg viewBox="0 0 20 44"><path d="M10 4l-7 5 14 6-14 6 14 6-14 6 7 6" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    soundOn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>',
    soundOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M17 9l5 6M22 9l-5 6"/></svg>',
    hapticsOn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="4" width="8" height="16" rx="2" fill="currentColor"/><path d="M4 9v6M20 9v6"/></svg>',
    hapticsOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="4" width="8" height="16" rx="2" fill="currentColor"/><path d="M3 3l18 18"/></svg>'
  };
  function itemLabel(it, spoken) {
    const k = itemOf(it), name = ITEM_NAME[k] || (it.w + '×' + it.h);
    if (!spoken) return name;
    const lock = it.axis === 'h' ? ', sadece yatay kayar' : it.axis === 'v' ? ', sadece dikey kayar' : '';
    return name + ' ' + it.w + '×' + it.h + lock;
  }
  const iconOf = k => (window.PJ_ICONS || {})[k === 'joker' ? 'perfume' : k] || '';
  /* a lid waiting at the front of a belt, for this jewelry box (or for any box when b is omitted) */
  function frontCap(b) {
    for (const belt of G.belts) {
      const it = belt.items[0];
      if (it && it.type === 'cap' && (!b || it.baseId === b.id)) return { belt, item: it };
    }
    return null;
  }
  function updateHalo() {
    if (!halo) return;
    const fc = G.mode === 'idle' && frontCap(), b = fc && E.blockById(G.st, fc.item.baseId);
    if (b && !b.capped) {
      const c = blockCenter(b); halo.visible = true; halo.position.set(c.x, 0.01, c.z); halo.scale.set(b.w + 0.24, b.h + 0.24, 1);
      halo.material.color.set(E.isSnug(G.st, b) ? '#FFE08A' : '#FF8A5C').convertSRGBToLinear();
      return;
    }
    halo.visible = false;
  }
  function updateHUD() {
    const total = G.st.W * G.st.H, filled = E.filledCount(G.st), pct = Math.round(filled / total * 100);
    const target = G.level.targetCells, tPct = Math.round(target / total * 100), zero = target === total, boss = zero && G.level.cfg.phase > 1;
    el.fillBar.style.width = pct + '%'; el.fillBar.classList.toggle('full', filled >= target);
    el.fillTarget.style.left = tPct + '%'; el.fillTarget.hidden = zero;
    el.fillPct.textContent = pct + '%'; el.fillCells.textContent = zero ? filled + '/' + total : 'hedef %' + tPct;
    const budget = E.gapBudget(G.st, beltItems());   // every item still waiting on any belt
    el.gapChip.classList.toggle('zero', boss);
    el.gapChip.classList.toggle('tight', !zero && budget <= 1);
    el.gapChip.innerHTML = boss ? '<b>ZERO GAP</b>' : `Boşluk <b>${Math.max(0, budget)}</b>`;
    const hc = $('#hudCoins'); if (hc) hc.textContent = save.coins;
    for (const [k, badge, btn] of [['undo', el.nUndo, el.bUndo], ['vac', el.nVac, el.bVac], ['freeze', el.nFreeze, el.bFreeze]]) {
      const left = boostLeft(k);
      badge.textContent = left > 0 ? left : '+';
      badge.classList.toggle('buy', left <= 0);
      btn.setAttribute('aria-disabled', String(k === 'undo' ? (!G.undo.length) : false));
    }
    el.bVac.classList.toggle('armed', G.mode === 'vacuum');
    el.bFreeze.classList.toggle('iced', G.freezeAt != null);
    updateHalo();
    if (G.moves >= 3) { if (guide.mode === 'intro') fadeGuide(400); else if (guide.prev && guide.prev.mode === 'intro') guide.prev = null; }
  }
  function setSoundIcon() { el.btnSound.innerHTML = (sfx.muted ? SVG.soundOff : SVG.soundOn) + `<span>Ses: ${sfx.muted ? 'Kapalı' : 'Açık'}</span>`; }
  function setHapticsIcon() { el.btnHaptics.innerHTML = (hapticsOn ? SVG.hapticsOn : SVG.hapticsOff) + `<span>Titreşim: ${hapticsOn ? 'Açık' : 'Kapalı'}</span>`; }

  /* ======================================================================
     CAMERA FIT — frame the suitcase inside the space between the HUD bands
     ====================================================================== */
  const PITCH = THREE.MathUtils.degToRad(61);
  function fitCamera() {
    const w = app.clientWidth, h = app.clientHeight;
    if (!w || !h || !G.st) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const ar = app.getBoundingClientRect();
    const top = Math.max(0, el.hudTop.getBoundingClientRect().bottom - ar.top);
    const bot = Math.max(0, ar.bottom - el.hudBottom.getBoundingClientRect().top);
    app.style.setProperty('--bot', bot + 'px');
    const freeH = Math.max(140, h - top - bot);
    const shift = (top + freeH / 2) - h / 2;
    camera.setViewOffset(w, h, 0, -shift, w, h);
    const dir = new THREE.Vector3(0, Math.sin(PITCH), Math.cos(PITCH));
    const target = new THREE.Vector3(0, 0, 0.15);
    /* the frame holds the suitcase and the conveyors around it (badge included); kept symmetric so the
       suitcase stays centred when a level has no conveyor on one side */
    const reach = sides => { const s = sides.find(x => beltOf(x)); if (!s) return 0.78; const d = convDims(s); return CONV.gap + d.D + d.over + 0.06; };
    const hx = G.st.W / 2 + WALL_T + reach(['left', 'right']), hz = G.st.H / 2 + WALL_T + reach(['top', 'bottom']);
    const pts = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const y of [-0.6, 0.9]) pts.push(new THREE.Vector3(sx * hx, y, sz * hz));
    const padX = 8, padY = 6, v = new THREE.Vector3();
    let lo = 4, hi = 160;
    for (let i = 0; i < 30; i++) {
      const d = (lo + hi) / 2;
      camera.position.copy(target).addScaledVector(dir, d); camera.lookAt(target);
      camera.updateMatrixWorld(); camera.updateProjectionMatrix();
      let ok = true;
      for (const p of pts) {
        v.copy(p).project(camera);
        const px = (v.x + 1) / 2 * w, py = (1 - v.y) / 2 * h;
        if (px < padX || px > w - padX || py < top + padY || py > h - bot - padY) { ok = false; break; }
      }
      if (ok) hi = d; else lo = d;
    }
    camera.position.copy(target).addScaledVector(dir, hi); camera.lookAt(target);
    camera.updateMatrixWorld(); camera.updateProjectionMatrix();
  }

  /* ======================================================================
     PICKING
     ====================================================================== */
  const raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.32), tmpV = new THREE.Vector3();
  function setRay(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
  }
  function pointerGrid(e) {
    setRay(e);
    if (!raycaster.ray.intersectPlane(dragPlane, tmpV)) return null;
    root.worldToLocal(tmpV);
    return { gx: tmpV.x + G.st.W / 2, gy: tmpV.z + G.st.H / 2 };
  }
  function pickBlock(e) {
    setRay(e);
    const groups = Array.from(meshes.values()).map(m => m.group);
    const hits = raycaster.intersectObjects(groups, true);
    for (const h of hits) {
      let o = h.object;
      while (o && o.userData.blockId == null) o = o.parent;
      if (o) { const b = E.blockById(G.st, o.userData.blockId); if (b) return b; }
    }
    return null;
  }
  /* the conveyor under the pointer (its whole housing is the handle), or null */
  function pickConveyor(e) {
    setRay(e);
    const hits = raycaster.intersectObjects(convHits, false);
    return hits.length ? hits[0].object.userData.side : null;
  }
  /* grid point under a screen point, on a plane at height y (root units) */
  const liftPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  function gridAt(clientX, clientY, y) {
    setRay({ clientX, clientY });
    liftPlane.constant = -y;
    if (!raycaster.ray.intersectPlane(liftPlane, tmpV)) return null;
    root.worldToLocal(tmpV);
    return { gx: tmpV.x + G.st.W / 2, gy: tmpV.z + G.st.H / 2 };
  }

  /* ======================================================================
     ACTIONS
     ====================================================================== */
  const lock = () => { G.busy++; };
  const unlock = () => { G.busy = Math.max(0, G.busy - 1); };
  function snapshot() { return { blocks: E.cloneBlocks(G.st.blocks), belts: G.belts.map(b => b.items.slice()), nextId: G.nextId, moves: G.moves }; }
  function pushUndo() { if (!G.t0) G.t0 = performance.now(); G.undo.push(snapshot()); if (G.undo.length > 60) G.undo.shift(); }

  /* ---------- smooth following: a held item glides after the pointer instead of jumping with it ---------- */
  /* each frame it closes most of the gap to its target (about 40 ms to get there) and leans a little into its
     motion, like something carried; REDUCED motion keeps it glued to the target */
  const follows = new Map(), FOLLOW_K = 24;
  function followTo(group, x, y, z, lean) {
    let f = follows.get(group);
    if (!f) { f = { to: new THREE.Vector3(), lean: lean == null ? 1 : lean }; follows.set(group, f); }
    f.to.set(x, y, z);
    if (REDUCED) group.position.copy(f.to);
  }
  function unfollow(group) {
    if (!group || !follows.delete(group)) return;
    if (group.rotation.x || group.rotation.z) gsap.to(group.rotation, { x: 0, z: 0, duration: 0.22, ease: 'power2.out' });
  }
  function stepFollows(dt) {
    if (!follows.size || !dt) return;
    const k = 1 - Math.exp(-FOLLOW_K * dt), a = 1 - Math.exp(-12 * dt);
    for (const [g, f] of follows) {
      const px = g.position.x, pz = g.position.z;
      g.position.lerp(f.to, k);
      if (!f.lean || REDUCED) continue;
      const lim = 0.15 * f.lean, vx = (g.position.x - px) / dt, vz = (g.position.z - pz) / dt;
      g.rotation.z += (Math.max(-lim, Math.min(lim, vx * 0.022 * f.lean)) - g.rotation.z) * a;
      g.rotation.x += (Math.max(-lim, Math.min(lim, -vz * 0.022 * f.lean)) - g.rotation.x) * a;
    }
  }

  /* ---------- dropping a belt's front item into the suitcase ---------- */
  /* where an item whose centre floats over grid point (cx, cy) would land. reach is the item's reachable
     spots (reachSpots): the nearest one within about a cell is ok; otherwise the cells under it come back
     with ok: false and why = 'full' (something is there), 'path' (free, but no clear way in from the belt) or
     'closed' (the belt's openings are blocked). null when it is not over the suitcase.
     A lid only lands on its own jewelry box, and only once that box cannot slide any more. */
  function dropSpot(item, cx, cy, reach) {
    if (item.type === 'cap') {
      const b = E.blockById(G.st, item.baseId);
      if (b && cx > b.x - 0.7 && cx < b.x + b.w + 0.7 && cy > b.y - 0.7 && cy < b.y + b.h + 0.7)
        return { x: b.x, y: b.y, w: b.w, h: b.h, ok: !b.capped && E.isSnug(G.st, b), cap: b };
    }
    if (cx < -0.5 || cy < -0.5 || cx > G.st.W + 0.5 || cy > G.st.H + 0.5) return null;
    const w = item.w, h = item.h, rx = cx - w / 2, ry = cy - h / 2;
    if (item.type === 'cap') return { x: Math.round(rx), y: Math.round(ry), w, h, ok: false, away: true };
    let best = null, bd = 1.05;
    for (const p of reach) { const d = (p.x - rx) * (p.x - rx) + (p.y - ry) * (p.y - ry); if (d < bd) { bd = d; best = p; } }
    if (best) return { x: best.x, y: best.y, w, h, ok: true };
    const x = Math.max(0, Math.min(G.st.W - w, Math.round(rx))), y = Math.max(0, Math.min(G.st.H - h, Math.round(ry)));
    const why = !reach.length ? 'closed' : E.rectFree(G.st, E.occ(G.st), x, y, w, h) ? 'path' : 'full';
    return { x, y, w, h, ok: false, why };
  }
  /* while an item is held, the cells it can reach from its belt glow faintly: its lanes into the suitcase */
  const laneMarks = [], LANE = lin('#A8F5CF');
  function showLane(item, reach) {
    const cells = new Set();
    if (item && item.type !== 'cap') for (const p of reach) for (let y = p.y; y < p.y + item.h; y++) for (let x = p.x; x < p.x + item.w; x++) cells.add(y * G.st.W + x);
    let k = 0;
    for (const c of cells) {
      let m = laneMarks[k];
      if (!m) {
        m = new THREE.Mesh(planeGeo(0.94, 0.94), new THREE.MeshBasicMaterial({ map: cellTex, transparent: true, depthWrite: false, color: LANE, opacity: 0.4 }));
        m.rotation.x = -Math.PI / 2; m.renderOrder = 5; laneMarks.push(m);
      }
      if (m.parent !== root) root.add(m);
      const p = localOf(c % G.st.W + 0.5, Math.floor(c / G.st.W) + 0.5);
      m.position.set(p.x, 0.012, p.z); m.visible = true; k++;
    }
    for (; k < laneMarks.length; k++) laneMarks[k].visible = false;
  }
  /* green cells where the item would land, red ones where it does not fit */
  const marks = [], MARK_OK = lin('#3FE07A'), MARK_NO = lin('#FF4D5A');
  /* red cells draw over everything, the floating item included, so a blocked spot is never hidden */
  function showMarks(spot) {
    let k = 0;
    if (spot) for (let y = spot.y; y < spot.y + spot.h; y++) for (let x = spot.x; x < spot.x + spot.w; x++) {
      if (x < 0 || y < 0 || x >= G.st.W || y >= G.st.H) continue;
      let m = marks[k];
      if (!m) {
        m = new THREE.Mesh(planeGeo(0.94, 0.94), new THREE.MeshBasicMaterial({ map: cellTex, transparent: true, depthWrite: false }));
        m.rotation.x = -Math.PI / 2; m.renderOrder = 6; marks.push(m);
      }
      if (m.parent !== root) root.add(m);
      const p = localOf(x + 0.5, y + 0.5);
      m.position.set(p.x, spot.cap ? JEWEL_H + 0.02 : 0.016, p.z);
      m.material.color.copy(spot.ok ? MARK_OK : MARK_NO); m.material.opacity = spot.ok ? 0.9 : 0.62;
      m.material.depthTest = spot.ok; m.renderOrder = spot.ok ? 6 : 20;
      m.visible = true; k++;
    }
    for (; k < marks.length; k++) marks[k].visible = false;
  }
  const hideMarks = () => { showMarks(null); showLane(null, []); };

  /* lifts a belt's front item off its slot; it stays the belt's front until it is placed or springs back */
  function takeFront(side) {
    const v = convViews.get(side), f = v && v.front;
    if (!f || f.busy) return null;
    gsap.killTweensOf(f.group.position); gsap.killTweensOf(f.group.scale);
    f.busy = true;
    return f;
  }
  function springBack(side, f) {
    const v = convViews.get(side), belt = beltOf(side), item = belt && belt.items[0];
    if (!v || v.front !== f || !item) { root.remove(f.group); return; }
    const s = beltScale(item, side), g = f.group;
    if (REDUCED) { g.position.copy(v.slot); g.scale.setScalar(s); f.busy = false; return; }
    gsap.to(g.position, { x: v.slot.x, y: v.slot.y, z: v.slot.z, duration: 0.3, ease: 'back.out(1.4)' });
    gsap.to(g.scale, { x: s, y: s, z: s, duration: 0.3, ease: 'power2.out', onComplete: () => { f.busy = false; } });
  }
  /* puts the lifted front item (f) down on spot: the belt advances and the board settles */
  function placeFromBelt(side, spot, f) {
    const belt = beltOf(side), item = belt && belt.items[0], v = convViews.get(side);
    if (!item || !v || v.front !== f) return false;
    if (item.type === 'cap') return placeLid(side, spot.cap || E.blockById(G.st, item.baseId), f);
    pushUndo();
    belt.items.shift(); G.moves++;
    const b = E.makeBlock(item);
    b.x = spot.x; b.y = spot.y; b.enteredFrom = side;
    if (item.type === 'sock') b.sock = true;
    G.st.blocks.push(b);
    markTut('drop');
    v.front = null;
    const m = ensureMesh(b), end = blockCenter(b), from = f.group.position.clone();
    root.remove(f.group);
    syncConveyor(side, 'advance');
    updateHUD(); hideMarks();
    if (REDUCED) { m.group.position.copy(end); sfx.thock(); haptic(10); afterAction(); return true; }
    lock();
    m.group.position.copy(from);
    gsap.timeline({ onComplete: () => { unlock(); afterAction(); } })
      .to(m.group.position, { x: end.x, y: 0, z: end.z, duration: 0.14, ease: 'power2.in' })
      .add(() => { sfx.thock(0.95 + Math.random() * 0.15); haptic(10); puff(end.x, end.z, 5, Math.max(b.w, b.h) * 0.7); m.group.scale.set(1.12, 0.78, 1.12); })
      .to(m.group.scale, { x: 1, y: 1, z: 1, duration: 0.5, ease: 'elastic.out(1, 0.38)' });
    return true;
  }
  function placeLid(side, b, f) {
    const belt = beltOf(side), v = convViews.get(side);
    if (!b || b.capped || !E.isSnug(G.st, b)) return false;
    pushUndo();
    belt.items.shift(); b.capped = true; G.moves++; markTut('lid');
    v.front = null;
    const c = blockCenter(b), g = f.group;
    syncConveyor(side, 'advance');
    updateHUD(); hideMarks();
    const finish = () => {
      root.remove(g);
      const m = ensureMesh(b); m.group.position.copy(c);
      sfx.snap(); haptic(12); squash(m.group, 'y', 0.8); puff(c.x, c.z, 4, Math.max(b.w, b.h) * 0.7, 0.6);
    };
    if (REDUCED) { finish(); afterAction(); return true; }
    lock();
    gsap.killTweensOf(g.position); gsap.killTweensOf(g.scale);
    gsap.timeline({ onComplete: () => { finish(); unlock(); afterAction(); } })
      .to(g.position, { x: c.x, z: c.z, y: JEWEL_H + 0.3, duration: 0.24, ease: 'power2.out' })
      .to(g.scale, { x: 1, y: 1, z: 1, duration: 0.24 }, '<')
      .to(g.position, { y: JEWEL_H - 0.004, duration: 0.12, ease: 'power3.in' });
    return true;
  }
  /* drops a belt's front item without a drag (a tap on a ready jewelry box, the solution replay): an item rolls
     off its belt through the doorway and glides along its way in, turning at each corner; a lid is carried over
     its box. Then it is placed as if it had been dragged there. */
  function dropFromBelt(side, x, y) {
    const belt = beltOf(side), item = belt && belt.items[0];
    if (!item || G.busy || G.won) return false;
    let spot, path = null;
    if (item.type === 'cap') { const b = E.blockById(G.st, item.baseId); spot = b && { x: b.x, y: b.y, w: b.w, h: b.h, ok: !b.capped && E.isSnug(G.st, b), cap: b }; }
    else {
      const rm = reachMap(item, side), ok = rm.spots.some(p => p.x === x && p.y === y);
      spot = { x, y, w: item.w, h: item.h, ok };
      if (ok) path = rm.pathTo(x, y);
    }
    if (!spot || !spot.ok) return false;
    const f = takeFront(side); if (!f) return false;
    const c = blockCenter(item, spot.x, spot.y), g = f.group;
    if (REDUCED) { g.position.set(c.x, CONV.hover, c.z); g.scale.setScalar(1); placeFromBelt(side, spot, f); return true; }
    lock();
    const tl = gsap.timeline({ onComplete: () => { unlock(); placeFromBelt(side, spot, f); } });
    if (path) {
      /* only the corners matter: the item glides straight between them */
      const pts = path.filter((p, i) => i === 0 || i === path.length - 1 ||
        (p.x - path[i - 1].x) !== (path[i + 1].x - p.x) || (p.y - path[i - 1].y) !== (path[i + 1].y - p.y)).map(p => blockCenter(item, p.x, p.y));
      tl.to(g.position, { x: pts[0].x, y: 0.24, z: pts[0].z, duration: 0.26, ease: 'power2.inOut' })
        .to(g.scale, { x: 1, y: 1, z: 1, duration: 0.26, ease: 'power2.out' }, '<');
      for (let i = 1; i < pts.length; i++) {
        const dd = pts[i].distanceTo(pts[i - 1]);
        tl.to(g.position, { x: pts[i].x, z: pts[i].z, duration: Math.min(0.42, 0.08 + dd * 0.06), ease: pts.length > 2 ? 'sine.inOut' : 'power2.out' });
      }
    } else {
      tl.to(g.position, { x: c.x, y: CONV.hover, z: c.z, duration: 0.26, ease: 'power2.inOut' })
        .to(g.scale, { x: 1, y: 1, z: 1, duration: 0.26, ease: 'power2.inOut' }, '<');
    }
    return true;
  }
  /* the board is stuck when no belt's front item can get in and nothing inside can move */
  function frontPlaceable(it, side) {
    if (it.type === 'cap') { const b = E.blockById(G.st, it.baseId); return !!b && !b.capped && E.isSnug(G.st, b); }
    return reachSpots(it, side).length > 0;
  }
  function canAct() {
    if (G.belts.some(b => b.items.length && frontPlaceable(b.items[0], b.side))) return true;
    return G.st.blocks.some(b => E.blockCanMove(G.st, b));
  }
  function commitSlide(b, x, y, animate) {
    pushUndo(); b.x = x; b.y = y; G.moves++;
    const m = ensureMesh(b), t = blockCenter(b);
    if (animate && !REDUCED) gsap.to(m.group.position, { x: t.x, y: 0, z: t.z, duration: 0.2, ease: 'power2.out' });
    else m.group.position.copy(t);
  }
  function commitCompress(b, fromX, fromY, dir) {
    const probe = Object.assign({}, b, { x: fromX, y: fromY });
    const c = E.compressInfo(G.st, probe, dir, E.occ(G.st, b.id));
    if (!c) return false;
    pushUndo();
    Object.assign(b, c); b.compressed = true; G.moves++; markTut('towel');
    const m = ensureMesh(b), t = blockCenter(b), ax = b.softAxis;
    m.group.position.set(t.x, 0, t.z);
    if (!REDUCED) {
      if (ax === 'x') m.group.scale.set(1.45, 0.9, 1); else m.group.scale.set(1, 0.9, 1.45);
      gsap.to(m.group.scale, { x: 1, y: 1, z: 1, duration: 0.6, ease: 'elastic.out(1,0.33)' });
      const trail = -dir;
      if (ax === 'x') puff(t.x + trail * (b.w / 2 + 0.4), t.z, 6, 0.7); else puff(t.x, t.z + trail * (b.h / 2 + 0.4), 6, 0.7);
    }
    sfx.squish(); haptic([10, 30, 14]);
    toast('Sıkıştı! 1×3 → 1×2', 1800, 'win');
    return true;
  }

  /* every booster goes through useBooster (ECONOMY): board rule → stock → spend + its effect, in one pass */
  function tryVacuum(b) { useBooster('vac', b, s => vacuumBlock(b, s)); }
  function vacuumBlock(b, s) {
    pushUndo();
    G.mode = 'idle';
    const oldW = b.w, oldH = b.h, oldC = blockCenter(b);
    b.w = s.w; b.h = s.h;
    if (b.soft) b.compressed = true;
    const socks = [];
    for (let i = 0; i < s.freed; i++) socks.push({ type: 'sock', id: G.nextId++, color: (G.nextId + i) % SOCK_STRIPES.length, w: 1, h: 1 });
    /* the jokers wait at the front of the belt the item came from (the shortest belt for items that started inside) */
    const belt = beltOf(b.enteredFrom) || G.belts.reduce((a, c) => (c.items.length < a.items.length ? c : a), G.belts[0]);
    belt.items.unshift(...socks);
    G.moves++;
    const m = ensureMesh(b), t = blockCenter(b);
    sfx.whoosh(); haptic(20);
    if (!REDUCED) {
      m.group.position.copy(oldC);
      m.group.scale.set(oldW / b.w, 1.12, oldH / b.h);
      gsap.to(m.group.position, { x: t.x, z: t.z, duration: 0.4, ease: 'power2.inOut' });
      gsap.to(m.group.scale, { x: 1, y: 1, z: 1, duration: 0.7, ease: 'elastic.out(1,0.4)' });
      puff(oldC.x, oldC.z, 10, Math.max(oldW, oldH) * 0.8, 0.5);
    } else m.group.position.copy(t);
    toast(`Vakumlandı! +${s.freed} joker parfüm ${SIDE_NAME[belt.side]} bandın önünde.`, 2600, 'win');
    syncConveyor(belt.side, 'pop'); updateHUD(); afterAction();
  }

  /* ---------- the clock: counts down in ms of play. Pauses, open cards, ads and Zaman Dondur hold it ---------- */
  const FREEZE_MS = TIME.freeze * 1000;
  const timerOff = () => window.__pjNoTimer === true;   // the end-to-end tests switch the time-out off outside their clock checks
  const playMs = () => (G.t0 ? Math.max(0, (G.pauseAt != null ? G.pauseAt : performance.now()) - G.t0) : 0);
  const freezeLeft = () => (G.freezeAt == null ? 0 : Math.max(0, FREEZE_MS - (playMs() - G.freezeAt)));
  function timeLeft() {
    const e = playMs(), fz = G.freezeAt == null ? 0 : Math.min(FREEZE_MS, e - G.freezeAt);
    return G.limitMs - (e - G.frozenMs - fz);
  }
  /* the level's limit in ms. A slide right after its own item came in is folded into the drop (items turn corners),
     so only the other slides count on top of one drop per item */
  function timeLimit(lv) {
    let chain = null, slides = 0;
    for (const a of lv.solution) {
      if (a.t === 'enter') { chain = a.id; continue; }
      if (a.id !== chain) { slides++; chain = null; }
    }
    const n = lv.cfg.n, raw = (TIME.base + TIME.perItem * lv.queue.length + TIME.perSlide * slides) * (TIME.tier[lv.cfg.tier] || 1);
    return (Math.ceil(raw / 5) * 5 + (n <= 3 ? TIME.learn : TUT_AT[n] ? TIME.tip : 0)) * 1000;
  }
  const fmtClock = ms => { const sec = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); };
  const clockHeld = () => G.timeUp || !pauseOv.hidden || !el.helpOv.hidden || !el.failOv.hidden || !el.buyOv.hidden || !!(txOpen && txOpen.startsWith('ad:'));
  let shownSec = -1;
  /* once a frame in play: hold or run the clock, end a freeze, redraw the label once a second, run out */
  function stepClock() {
    if (clockHeld()) pauseClock(); else resumeClock();
    if (G.freezeAt != null) {
      const fl = freezeLeft();
      if (fl <= 0) thawTime(); else { el.clockPill.style.setProperty('--fz', (fl / FREEZE_MS).toFixed(3)); el.frost.classList.toggle('ending', fl < 3000); }
    }
    const left = timeLeft(), sec = Math.max(0, Math.ceil(left / 1000));
    if (sec !== shownSec) {
      el.timer.textContent = fmtClock(left);
      const hot = !timerOff() && !!G.t0 && G.freezeAt == null && !G.timeUp && sec <= TIME.warn;
      el.clockPill.classList.toggle('warn', hot);
      el.bFreeze.classList.toggle('nudge', hot && sec > 0);
      if (hot && sec > 0 && shownSec > sec && G.pauseAt == null) {
        el.clockPill.classList.remove('beat'); void el.clockPill.offsetWidth; el.clockPill.classList.add('beat');
        sfx.tick(sec <= 5); if (sec <= 3) haptic(4);
      }
      shownSec = sec;
    }
    /* an item still landing gets to finish: the last drop can still close the suitcase */
    if (G.t0 && !G.timeUp && left <= 0 && !G.busy && G.pauseAt == null && !timerOff()) timeUp();
  }
  function freezeTime() {
    G.freezeAt = playMs(); shownSec = -1;
    el.clockPill.classList.add('frozen'); el.clockPill.style.setProperty('--fz', '1');
    el.frost.classList.remove('ending'); el.frost.classList.add('on');
    sfx.freeze(); haptic(20);
    if (!REDUCED) gsap.fromTo(el.clockPill, { scale: 1.18 }, { scale: 1, duration: 0.5, ease: 'elastic.out(1,0.45)', clearProps: 'transform' });
    toast(`Zaman donduruldu: ${TIME.freeze} saniye!`, 2200, 'win');
    updateHUD();
  }
  function thawTime(quiet) {
    if (G.freezeAt == null) return;
    G.frozenMs += Math.min(FREEZE_MS, playMs() - G.freezeAt);
    G.freezeAt = null; shownSec = -1;
    el.clockPill.classList.remove('frozen'); el.frost.classList.remove('on', 'ending');
    if (!quiet) { sfx.thaw(); toast('Buz çözüldü: zaman yeniden akıyor!', 1800); }
    updateHUD();
  }
  function cancelBlockDrag() {
    if (!drag) return;
    const d = drag; drag = null;
    canvas.classList.remove('grabbing');
    try { canvas.releasePointerCapture(d.pid); } catch (err) { /* ignore */ }
    const b = E.blockById(G.st, d.id), m = b && meshes.get(b.id);
    if (!m) return;
    unfollow(m.group);
    const t = blockCenter(b);
    if (REDUCED) { m.group.position.copy(t); m.group.scale.set(1, 1, 1); return; }
    gsap.to(m.group.position, { x: t.x, y: 0, z: t.z, duration: 0.24, ease: 'power2.out' });
    gsap.to(m.group.scale, { x: 1, y: 1, z: 1, duration: 0.24, ease: 'power2.out' });
  }
  /* out of time: whatever is in the hand goes back, the board closes, the card offers more time */
  let timeNote = '';
  function timeUp() {
    G.timeUp = true; G.mode = 'idle';
    cancelBeltDrag(); cancelBlockDrag(); stopTut(false); closeFail(); hideMarks();
    el.buyOv.hidden = true;
    pauseClock();
    PJA.levelFail({ reason: 'time', extra_time: G.extraTime });
    timeNote = ''; adOffered.delete('time_extra');
    renderTimeUp();
    el.timeOv.hidden = false; el.clockPill.classList.add('out'); el.bFreeze.classList.remove('nudge');
    sfx.timeUp(); haptic([30, 60, 30]);
    toast('Süre doldu!', 4000);
    if (!REDUCED) gsap.fromTo(root.position, { x: 0 }, { x: 0.1, duration: 0.05, yoyo: true, repeat: 5, ease: 'sine.inOut', onComplete: () => { root.position.x = 0; } });
    updateHUD();
  }
  function renderTimeUp() {
    const left = beltItems().length, total = G.st.W * G.st.H, pct = Math.round(E.filledCount(G.st) / total * 100), can = save.coins >= PRICES.time;
    const near = left <= 3 || pct >= 80;
    $('#timeText').textContent = timeNote || (near ? 'Çok az kaldı! ' : '') + `Bavul %${pct} dolu, bantlarda ${left} eşya kaldı.` +
      (can ? ` ${TIME.extra} saniye daha al, kaldığın yerden devam et.` : ` Ek süre ${PRICES.time} jeton, sende ${save.coins} var.`);
    const b = $('#tBuy'); b.disabled = !can;
    b.innerHTML = `<span class="tb-main">+${TIME.extra} sn</span><span class="tb-price">${coinSVG(18)}${PRICES.time} jeton</span>`;
    adButton($('#tAd'), 'time_extra', !G.adTime && Ads.canOffer(G.idx + 1), `Reklam izle: +${TIME.extra} sn`);
  }
  /* paidBy 'ad': once a level a rewarded ad pays for it, otherwise coins */
  function buyTime(paidBy) {
    const done = transact('time', () => {
      if (!G.timeUp || G.won) return false;
      if (paidBy === 'ad') G.adTime = true;
      else if (save.coins < PRICES.time) { sfx.deny(); return false; } else { save.coins -= PRICES.time; persist(); }
      G.limitMs = (G.limitMs - timeLeft()) + TIME.extra * 1000;   // the time used so far, plus the extra seconds
      G.timeUp = false; G.extraTime++;
      tell(() => PJA.track('time_extra', { source: paidBy || 'coins', price: paidBy === 'ad' ? 0 : PRICES.time, level: G.idx + 1, n: G.extraTime }));
      return true;
    }, BUY_COOLDOWN_MS);
    if (!done) return false;
    el.timeOv.hidden = true; el.clockPill.classList.remove('out'); shownSec = -1;
    sfx.extra(); haptic(15);
    toast(`+${TIME.extra} saniye! Bavulu kapat.`, 2200, 'win');
    updateHUD(); scheduleTut(800);
    return true;
  }

  /* paidBy 'ad': a rewarded ad paid for this one, so no booster is spent */
  function doUndo(paidBy) { return useBooster('undo', null, restoreLast, paidBy); }
  /* an item that goes back onto a belt flies there from where it sat in the suitcase (a lid from its box) */
  function restoreLast() {
    cancelBeltDrag();
    const snap = G.undo.pop();
    const was = new Map();
    for (const [id, m] of meshes) was.set(id, m.group.position.clone());
    for (const b of G.st.blocks) if (b.base && b.capped && was.has(b.id)) { const p = was.get(b.id).clone(); p.y = JEWEL_H; was.set('cap-' + b.id, p); }
    G.st.blocks = E.cloneBlocks(snap.blocks); G.nextId = snap.nextId; G.moves = snap.moves;
    snap.belts.forEach((items, i) => { G.belts[i].items = items.slice(); });
    G.mode = 'idle';
    closeFail();
    const back = new Map();
    for (const belt of G.belts) {
      const it = belt.items[0];
      if (it && was.has(it.id) && !G.st.blocks.some(b => b.id === it.id)) back.set(it.id, was.get(it.id));
    }
    back.forEach((p, id) => removeMesh(id, false));
    syncAll(true); syncConveyors(back); updateHUD(); sfx.undo();
  }

  function afterAction() {
    updateHUD();
    if (G.won) return;
    const full = E.filledCount(G.st) === G.st.W * G.st.H;
    if (!beltItems().length) { winSequence(); return; }
    if (!tut.kind) scheduleTut(800);
    if (!canAct()) {
      setTimeout(() => { if (!G.won && !G.busy && !canAct()) openFail(full); }, 420);
    }
  }

  /* ======================================================================
     INPUT — blocks on the board
     ====================================================================== */
  let drag = null;
  const DRAG_LIFT = 0.09;
  function startBlockDrag(b, e, gp) {
    if (b.fixed) { wiggle(b.id); sfx.deny(); toast('Sabit bölme yerinden oynamaz.', 2000, 'warn'); return; }
    if (b.capped) { wiggle(b.id); sfx.deny(); toast('Kapağı takılan kutu kilitli.', 2000, 'warn'); return; }
    const m = meshes.get(b.id); if (!m) return;
    gsap.killTweensOf(m.group.position); gsap.killTweensOf(m.group.scale);
    m.group.position.copy(blockCenter(b)); m.group.scale.set(1, 1, 1);
    drag = { id: b.id, pid: e.pointerId, sx: gp.gx, sy: gp.gy, ox: b.x, oy: b.y, fx: b.x, fy: b.y, axis: null, done: false, atLimit: false, occ: E.occ(G.st, b.id), moved: false };
    const c = blockCenter(b); followTo(m.group, c.x, DRAG_LIFT, c.z, 0.45);   // lifts a touch, then glides after the finger
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    canvas.classList.add('grabbing');
    sfx.pick();
  }
  function moveBlockDrag(gp) {
    const d = drag, b = E.blockById(G.st, d.id);
    if (!b || d.done || !gp) return;
    const tx = d.ox + (gp.gx - d.sx), ty = d.oy + (gp.gy - d.sy);
    const canX = E.canAxis(b, 'x'), canY = E.canAxis(b, 'y');
    if (!d.axis) {
      const mx = Math.abs(tx - d.fx), my = Math.abs(ty - d.fy);
      if (Math.max(mx, my) < 0.14) return;
      let ax = mx >= my ? 'x' : 'y';
      if (ax === 'x' && !canX) ax = canY ? 'y' : null;
      if (ax === 'y' && !canY) ax = canX ? 'x' : null;
      if (!ax) return;
      d.axis = ax;
    }
    const other = d.axis === 'x' ? 'y' : 'x';
    const curA = d.axis === 'x' ? d.fx : d.fy, nearA = Math.round(curA);
    const perp = other === 'x' ? tx - d.fx : ty - d.fy, par = d.axis === 'x' ? tx - d.fx : ty - d.fy;
    if (E.canAxis(b, other) && Math.abs(curA - nearA) < 0.26 && Math.abs(perp) > 0.4 && Math.abs(perp) > Math.abs(par) * 0.85) {
      const probe = Object.assign({}, b, { x: d.axis === 'x' ? nearA : Math.round(d.fx), y: d.axis === 'y' ? nearA : Math.round(d.fy) });
      const r = E.slideRange(G.st, probe, other, d.occ), curO = other === 'x' ? probe.x : probe.y;
      if ((perp < 0 && r.min < curO) || (perp > 0 && r.max > curO)) {
        if (d.axis === 'x') d.fx = nearA; else d.fy = nearA;
        d.axis = other;
      }
    }
    const probe = Object.assign({}, b, { x: d.axis === 'x' ? Math.round(d.fx) : d.fx, y: d.axis === 'y' ? Math.round(d.fy) : d.fy });
    const r = E.slideRange(G.st, probe, d.axis, d.occ);
    const want = d.axis === 'x' ? tx : ty;
    const v = Math.min(r.max, Math.max(r.min, want)), over = want - v;
    if (d.axis === 'x') d.fx = v; else d.fy = v;
    if (Math.round(d.fx) !== d.ox || Math.round(d.fy) !== d.oy) d.moved = true;

    const atLimit = Math.abs(over) > 0.02 && (v === r.max || v === r.min);
    if (atLimit && !d.atLimit) { sfx.bump(); haptic(6); }
    d.atLimit = atLimit;

    if (b.soft && !b.compressed && b.softAxis === d.axis && Math.abs(over) > 0.62) {
      const dir = over > 0 ? 1 : -1;
      const mm = meshes.get(b.id);
      unfollow(mm && mm.group);
      if (commitCompress(b, Math.round(d.fx), Math.round(d.fy), dir)) { d.done = true; d.compressed = true; afterAction(); return; }
      if (mm) followTo(mm.group, mm.group.position.x, DRAG_LIFT, mm.group.position.z, 0.45);
    }
    const m = meshes.get(b.id), p = localOf(d.fx + b.w / 2, d.fy + b.h / 2);
    followTo(m.group, p.x, DRAG_LIFT, p.z, 0.45);
    if (!REDUCED) {
      const s = Math.min(Math.abs(over), 0.7), k = b.soft ? 0.36 : 0.09;
      const a = 1 - k * s, q = 1 + k * s * 0.55;
      m.group.scale.set(d.axis === 'x' ? a : q, 1 - k * s * 0.3, d.axis === 'y' ? a : q);
    }
  }
  function endBlockDrag() {
    const d = drag; drag = null;
    canvas.classList.remove('grabbing');
    const b = E.blockById(G.st, d.id), m = b && meshes.get(b.id);
    if (m) unfollow(m.group);
    if (!b || !m) return;
    if (d.done) return;
    const nx = Math.round(d.fx), ny = Math.round(d.fy);
    const changed = nx !== b.x || ny !== b.y;
    if (changed) { pushUndo(); b.x = nx; b.y = ny; G.moves++; sfx.click(); haptic(6); markTut('slide'); if (b.axis === 'h' || b.axis === 'v') markTut('axis'); }
    /* it glides the rest of the way into its cell and sets down with a soft give */
    const t = blockCenter(b);
    if (REDUCED) { m.group.position.copy(t); m.group.scale.set(1, 1, 1); }
    else {
      gsap.to(m.group.position, { x: t.x, z: t.z, duration: 0.26, ease: 'power3.out' });
      gsap.to(m.group.position, { y: 0, duration: 0.16, ease: 'power2.in' });
      if (changed) gsap.timeline().to(m.group.scale, { x: 1.04, y: 0.92, z: 1.04, duration: 0.1, ease: 'power2.out', delay: 0.12 })
        .to(m.group.scale, { x: 1, y: 1, z: 1, duration: 0.5, ease: 'elastic.out(1,0.4)' });
      else gsap.to(m.group.scale, { x: 1, y: 1, z: 1, duration: 0.45, ease: 'elastic.out(1,0.45)' });
    }
    if (changed) afterAction();
    else if (!d.axis && frontCap(b) && !b.capped) { wiggle(b.id); sfx.deny(); toast('Önce takı kutusunu kilitle: hiçbir yöne kaymasın.', 2800, 'warn'); }
  }

  /* ---------- dragging a belt's front item into the suitcase ---------- */
  /* on touch the item floats this far above the finger, so the hand never hides where it will land */
  const liftPx = e => (e.pointerType === 'mouse' ? 0 : 64);
  let bdrag = null;
  function startBeltDrag(side, e) {
    const belt = beltOf(side), v = convViews.get(side);
    if (!belt || !belt.items.length || !v || !v.front || v.front.busy) return false;
    bdrag = { side, item: belt.items[0], pid: e.pointerId, sx: e.clientX, sy: e.clientY, lift: liftPx(e), active: false, f: null, spot: null };
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    return true;
  }
  function moveBeltDrag(e) {
    const d = bdrag;
    if (!d.active) {
      if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 7) return;
      const f = takeFront(d.side);
      if (!f) { bdrag = null; return; }
      d.active = true; d.f = f;
      d.reach = d.item.type === 'cap' ? [] : reachSpots(d.item, d.side);   // the board stands still while an item is held
      showLane(d.item, d.reach);
      canvas.classList.add('grabbing');
      gsap.to(f.group.scale, { x: 1, y: 1, z: 1, duration: 0.2, ease: 'back.out(1.6)' });
      sfx.pick(); haptic(5);
    }
    const gp = gridAt(e.clientX, e.clientY - d.lift, CONV.hover + 0.2);
    if (!gp) return;
    const spot = dropSpot(d.item, gp.gx, gp.gy, d.reach), was = d.spot;
    /* over a spot it fits: the item clicks into place just above those cells and is its own preview;
       elsewhere it floats under the pointer */
    if (spot && spot.ok) { const c = blockCenter(spot, spot.x, spot.y); followTo(d.f.group, c.x, spot.cap ? JEWEL_H + 0.12 : 0.24, c.z); }
    else { const p = localOf(gp.gx, gp.gy); followTo(d.f.group, p.x, CONV.hover, p.z); }
    if (spot && spot.ok && (!was || !was.ok || was.x !== spot.x || was.y !== spot.y)) haptic(4);
    d.spot = spot;
    showMarks(spot);
  }
  function endBeltDrag(cancelled) {
    const d = bdrag; bdrag = null;
    canvas.classList.remove('grabbing');
    hideMarks();
    if (!d.active) { if (!cancelled) beltInfo(d.side); return; }
    unfollow(d.f.group);
    const spot = d.spot;
    if (!cancelled && spot && spot.ok && !G.busy && !G.won && placeFromBelt(d.side, spot, d.f)) return;
    springBack(d.side, d.f);
    if (cancelled || !spot) return;
    sfx.deny(); haptic([8, 40, 8]);
    if (d.item.type === 'cap') {
      if (spot.away) toast('Şeffaf kapak yalnızca kendi takı kutusuna oturur.', 2400, 'warn');
      else { wiggle(spot.cap.id); toast('Önce takı kutusunu kilitle: hiçbir yöne kaymasın.', 2800, 'warn'); }
    } else if (spot.why === 'closed') toast(`${sideTitle(d.side)} bandın önü kapalı: önce kapıdan içeri yol aç.`, 2600, 'warn');
    else if (spot.why === 'path') toast(`Oraya yol yok: eşya ${SIDE_NAME[d.side]} bandın kapısından girer, eşyaların üstünden atlayamaz.`, 2800, 'warn');
    else toast(`Buraya sığmıyor: ${itemLabel(d.item)} ${d.item.w}×${d.item.h} kare istiyor.`, 2400, 'warn');
  }
  function cancelBeltDrag() {
    if (!bdrag) return;
    const d = bdrag; bdrag = null;
    canvas.classList.remove('grabbing'); hideMarks();
    try { canvas.releasePointerCapture(d.pid); } catch (err) { /* ignore */ }
    if (d.active) { unfollow(d.f.group); springBack(d.side, d.f); }
  }
  /* a tap on a conveyor says what it holds */
  function beltInfo(side) {
    const belt = beltOf(side), it = belt && belt.items[0], v = convViews.get(side);
    if (!it) return;
    sfx.pop();
    if (v && v.front && !v.front.busy && !REDUCED) {
      const g = v.front.group;
      gsap.fromTo(g.rotation, { y: 0 }, { y: 0.12, duration: 0.06, yoyo: true, repeat: 3, ease: 'sine.inOut', onComplete: () => { g.rotation.y = 0; } });
    }
    const next = belt.items[1];
    toast(`${sideTitle(side)} bantta ${belt.items.length} eşya: önde ${itemLabel(it, true)}${next ? `, sonra ${itemLabel(next)}` : ''}. Tut ve kapıdan içeri sürükle.`, 3200);
  }

  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('pointerdown', e => {
    sfx.unlock();
    if (G.screen !== 'play') return;
    if (tut.kind) stopTut(true);
    if (G.won || G.busy || G.timeUp || drag || bdrag) return;
    const gp = pointerGrid(e), b = pickBlock(e);
    if (G.mode === 'vacuum') {
      if (b) tryVacuum(b); else { G.mode = 'idle'; updateHUD(); toast('Vakum iptal edildi.'); }
      return;
    }
    if (b) {
      const fc = frontCap(b);
      if (fc && !b.capped && E.isSnug(G.st, b)) { dropFromBelt(fc.belt.side); return; }   // tap a seated box: its lid comes over
      startBlockDrag(b, e, gp); return;
    }
    const side = pickConveyor(e);
    if (side) { if (!startBeltDrag(side, e) && !beltOf(side).items.length) toast('Bu bant boşaldı.', 1600); return; }
    if (gp && gp.gx >= 0 && gp.gy >= 0 && gp.gx < G.st.W && gp.gy < G.st.H && beltItems().length) toast('Bantlardaki eşyalardan birini tut ve bavula sürükle.', 2400);
  });
  canvas.addEventListener('pointermove', e => {
    if (drag && e.pointerId === drag.pid) { moveBlockDrag(pointerGrid(e)); return; }
    if (bdrag && e.pointerId === bdrag.pid) { moveBeltDrag(e); return; }
    if (G.screen === 'play' && e.pointerType === 'mouse' && !G.busy && !G.won) hoverPreview(e);
  });
  const endCanvas = e => {
    const cancel = e.type === 'pointercancel';
    if (bdrag && e.pointerId === bdrag.pid) { try { canvas.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ } endBeltDrag(cancel); return; }
    if (drag && e.pointerId === drag.pid) { try { canvas.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ } endBlockDrag(); } };
  canvas.addEventListener('pointerup', endCanvas);
  canvas.addEventListener('pointercancel', endCanvas);
  canvas.addEventListener('pointerleave', () => { if (!drag && !bdrag) canvas.classList.remove('can-grab', 'can-tap'); });

  /* mouse cursor: grab over anything that can be dragged, a pointing hand over a box whose lid is ready */
  function hoverPreview(e) {
    const b = pickBlock(e), lidReady = !!b && !!frontCap(b) && !b.capped && E.isSnug(G.st, b);
    canvas.classList.toggle('can-tap', (G.mode === 'vacuum' && !!b) || (G.mode === 'idle' && lidReady));
    const side = !b && G.mode === 'idle' ? pickConveyor(e) : null, belt = side && beltOf(side);
    canvas.classList.toggle('can-grab', G.mode === 'idle' && ((!!b && !b.fixed && !b.capped && !lidReady) || !!(belt && belt.items.length)));
  }


  /* ======================================================================
     HOLOGRAMS — translucent copies of items (ghost hand)
     ====================================================================== */
  const holoMats = new Map();
  function holoMat(m) {
    let h = holoMats.get(m.uuid);
    if (!h) {
      h = m.clone(); h.transparent = true; h.depthWrite = false;
      h.userData.base = (m.transparent ? m.opacity : 1) * 0.58;
      h.opacity = h.userData.base;
      if (h.emissive) { h.emissive = new THREE.Color(0xffffff); h.emissiveIntensity = 0.16; }
      holoMats.set(m.uuid, h);
    }
    return h;
  }
  function holoify(group) {
    group.traverse(o => {
      if (!o.isMesh) return;
      o.material = Array.isArray(o.material) ? o.material.map(holoMat) : holoMat(o.material);
      o.castShadow = false; o.receiveShadow = false; o.renderOrder = 7; o.userData.blockId = null;
    });
    return group;
  }
  function setHoloAlpha(k) { for (const h of holoMats.values()) h.opacity = h.userData.base * k; }
  function itemBlock(item, x, y) {
    return { id: -1, x: x || 0, y: y || 0, w: item.w, h: item.h, item: item.item, color: item.color, axis: item.axis || 'free',
      soft: !!item.soft, softAxis: item.softAxis || null, compressed: !!item.compressed, base: !!item.base, capped: false, fixed: !!item.fixed, sock: !!item.sock };
  }
  const holoOf = b => holoify(buildBlockGroup(b));
  const tv = new THREE.Vector3();
  function toScreen(p, ar, cr) {
    tv.copy(p); root.localToWorld(tv); tv.project(camera);
    return { x: cr.left - ar.left + (tv.x + 1) / 2 * cr.width, y: cr.top - ar.top + (1 - tv.y) / 2 * cr.height };
  }
  /* ======================================================================
     GHOST HAND — short looping demos the first time a mechanic opens
     ====================================================================== */
  /* 'drop' replaced the old 'gate' demo (new storage key), so players who learned the gates see the belts once */
  const TUT_AT = { 1: 'drop', 2: 'slide', 4: 'slide', 21: 'axis', 36: 'towel', 61: 'lid' };
  const tutMem = {};
  const tut = { kind: null, tl: null, holo: null, p: new THREE.Vector3(), press: 0, alpha: 0, fade: 0, trail: null, trailAlpha: 0, timer: 0, quietUntil: 0, hiddenId: null };
  function showReal(id, v) { const m = meshes.get(id); if (m) m.group.visible = v; tut.hiddenId = v ? null : id; }
  const tutEl = { root: $('#tut'), hand: $('#tutHand'), ripple: $('#tutRipple'), no: $('#tutNo'), path: $('#tutPath') };
  function tutDone(k) { if (tutMem[k]) return true; try { return localStorage.getItem('pj-tut-' + k) === '1'; } catch (e) { return false; } }
  /* ---- Guide banner: the text line that rides along with the ghost hand ---- */
  el.guideBanner = $('#guideBanner'); el.guideText = $('#guideText');
  const GUIDE = {
    drop: 'Eşyayı banttan tut, kapıdan içeri sürükle: yolu açık bir yere bırak!',
    slide: 'Kutudaki bir eşyayı tut ve boşluğa kaydır!',
    axis: '↔ ↕ Oklu eşya yalnızca ok yönünde kayar!',
    towel: 'Havluyu duvara doğru itmeye devam et: 1×3 → 1×2!',
    lid: 'Takı kutusu kıpırdamıyor: kapağı banttan üstüne sürükle!'
  };
  const GUIDE_OK = { drop: 'Harika! Her eşya kendi bandının kapısından girer.', slide: 'Süper! Eşyaları kaydırarak yer açabilirsin.', axis: 'Tamam! Ok yönü = kayma yönü.', towel: 'Büzüştü! Havlu artık 1×2.', lid: 'Kapak takıldı!' };
  const guide = { mode: null, kind: null, tone: '', timer: 0, prev: null };
  const GUIDE_TONES = ['ok', 'warn', 'info', 'win', 'hard', 'super'];
  function setGuide(text, mode, kind, tone) {
    const gb = el.guideBanner;
    clearTimeout(guide.timer);
    guide.mode = mode; guide.kind = kind || null; guide.tone = tone || (mode === 'ok' ? 'ok' : '');
    el.guideText.textContent = text;
    gb.hidden = false;
    gb.classList.remove('gone', 'pulse', ...GUIDE_TONES);
    if (guide.tone) gb.classList.add(guide.tone);
    const t = guide.tone;
    $('#guideIco').innerHTML = t === 'hard' ? Q7.alertFlame : t === 'super' ? Q7.skull : t === 'warn' ? Q7.alert
      : (t === 'win' || t === 'ok') ? Q7.check : mode === 'tut' ? Q7.hand : Q7.bulb;
    gb.classList.toggle('wide-ico', t === 'hard');
    void gb.offsetWidth; gb.classList.add('pulse');
  }
  /* short-lived message (former toast) in the same slot; the hint underneath comes back afterwards */
  function flashGuide(msg, ms, tone) {
    if (guide.mode !== 'flash') guide.prev = (guide.mode === 'intro' || guide.mode === 'tut') ? { text: el.guideText.textContent, mode: guide.mode, kind: guide.kind, tone: guide.tone } : null;
    setGuide(msg, 'flash', null, tone);
    guide.timer = setTimeout(() => {
      const p = guide.prev; guide.prev = null;
      if (p && (p.mode !== 'tut' || tut.kind === p.kind)) setGuide(p.text, p.mode, p.kind, p.tone);
      else { guide.mode = null; el.guideBanner.classList.add('gone'); }
    }, ms);
  }
  function fadeGuide(ms) {
    guide.prev = null;
    clearTimeout(guide.timer);
    guide.timer = setTimeout(() => { guide.mode = null; el.guideBanner.classList.add('gone'); }, ms || 0);
  }
  function markTut(k) {
    if (!tutMem[k]) PJA.tutorial(k);
    if (!tutMem[k] && ((guide.mode === 'tut' && guide.kind === k) || (guide.mode === 'flash' && guide.prev && guide.prev.kind === k))) { guide.prev = null; setGuide(GUIDE_OK[k], 'ok'); fadeGuide(2600); }
    tutMem[k] = true;
    store.set('pj-tut-' + k, '1');
    if (tut.kind === k) stopTut(false);
  }
  function resetTuts() {
    tut.quietUntil = 0;
    for (const k of Object.values(TUT_AT)) { delete tutMem[k]; store.remove('pj-tut-' + k); }
  }
  /* after the player interrupts a demo, give them a quiet spell before it returns */
  function scheduleTut(ms) { clearTimeout(tut.timer); tut.timer = setTimeout(tryTut, Math.max(ms, tut.quietUntil - performance.now())); }
  function tutBlocked() {
    return G.screen !== 'play' || G.won || G.busy > 0 || !!drag || !!bdrag || G.mode !== 'idle' || !el.helpOv.hidden || !el.buyOv.hidden || !el.settingsOv.hidden || !($('#pauseOv') && $('#pauseOv').hidden) ||
      !el.failOv.hidden || !el.timeOv.hidden;
  }
  function tryTut() {
    if (tut.kind) return;
    const kind = TUT_AT[G.idx + 1];
    if (!kind || tutDone(kind)) return;
    if (tutBlocked()) { scheduleTut(G.busy > 0 ? 250 : 700); return; }
    const plan = planTut(kind);
    if (plan) playTut(kind, plan);
  }
  function stopTut(interrupted) {
    clearTimeout(tut.timer);
    const was = tut.kind;
    if (tut.tl) { tut.tl.kill(); tut.tl = null; }
    if (tut.holo) { root.remove(tut.holo); tut.holo = null; }
    if (tut.hiddenId != null) showReal(tut.hiddenId, true);
    tut.kind = null; tut.trail = null; tut.alpha = 0; tut.trailAlpha = 0; tut.press = 0;
    tutEl.root.hidden = true; tutEl.no.classList.remove('on');
    setHoloAlpha(1);
    if (interrupted && was && !tutDone(was)) { tut.quietUntil = performance.now() + 6000; scheduleTut(6000); }
  }
  function slideTarget(b, axes) {
    const g = E.occ(G.st, b.id);
    let best = null;
    for (const ax of axes) {
      if (!E.canAxis(b, ax)) continue;
      const r = E.slideRange(G.st, b, ax, g), cur = ax === 'x' ? b.x : b.y;
      for (const t of [r.min, r.max]) { const d = Math.abs(t - cur); if (d && (!best || d > best.d)) best = { ax, t, d }; }
    }
    return best && { axis: best.ax, x: best.ax === 'x' ? best.t : b.x, y: best.ax === 'y' ? best.t : b.y, d: best.d };
  }
  /* the front item the reference solution brings in first, with its way in: the doorway cell it passes (via)
     and the spot at the end of that clear path, which is where the generator's solution lands it */
  function dropPlan() {
    const order = new Map();
    G.level.solution.forEach((a, i) => { if (a.t === 'enter' && !order.has(a.id)) order.set(a.id, i); });
    const rank = bl => (order.has(bl.items[0].id) ? order.get(bl.items[0].id) : 1e9);
    const belts = G.belts.filter(bl => bl.items[0] && bl.items[0].type !== 'cap').sort((p, q) => rank(p) - rank(q));
    const g = E.occ(G.st);
    for (const belt of belts) {
      const it = belt.items[0], opts = [];
      for (const gate of mouthsOf(belt.side)) for (const o of E.entryOptions(G.st, it, gate, g)) opts.push({ gate, o });
      if (!opts.length) continue;
      const sol = G.level.solution.find(a => a.t === 'enter' && a.id === it.id), sg = sol && G.st.gates[sol.gi];
      const pick = (sg && opts.find(p => p.gate.side === sg.side && p.gate.start === sg.start && p.o.offset === sol.offset)) || opts[0];
      return { type: 'drop', side: belt.side, item: it, x: pick.o.ex, y: pick.o.ey, via: { x: pick.o.x, y: pick.o.y } };
    }
    return null;
  }
  function planTut(kind) {
    const bl = G.st.blocks;
    if (kind === 'drop') return dropPlan();
    if (kind === 'slide') {
      const c = bl.filter(b => !b.fixed && !b.capped).map(b => ({ b, to: slideTarget(b, ['x', 'y']) })).filter(o => o.to);
      c.sort((a, o) => (itemOf(o.b) === 'console') - (itemOf(a.b) === 'console') || o.to.d - a.to.d);
      return c.length ? { type: 'slide', b: c[0].b, to: c[0].to } : null;
    }
    if (kind === 'axis') {
      for (const b of bl) {
        if ((b.axis !== 'h' && b.axis !== 'v') || b.capped) continue;
        const to = slideTarget(b, [b.axis === 'h' ? 'x' : 'y']);
        if (to) return { type: 'axis', b, to };
      }
      return null;   // shown once an arrowed item is in the suitcase
    }
    if (kind === 'towel') {
      for (const b of bl) {
        if (!b.soft || b.compressed) continue;
        const ax = b.softAxis, g = E.occ(G.st, b.id);
        for (const dir of [1, -1]) if (E.compressInfo(G.st, b, dir, g)) return { type: 'towel', b, dir, slide: null };
        const r = E.slideRange(G.st, b, ax, g), cur = ax === 'x' ? b.x : b.y;
        for (const dir of [1, -1]) {
          const t = dir > 0 ? r.max : r.min;
          if (t === cur) continue;
          const probe = Object.assign({}, b, ax === 'x' ? { x: t } : { y: t });
          if (E.compressInfo(G.st, probe, dir, g)) return { type: 'towel', b, dir, slide: { x: probe.x, y: probe.y } };
        }
      }
      return null;
    }
    if (kind === 'lid') {
      const fc = frontCap();
      const b = fc && E.blockById(G.st, fc.item.baseId);
      return b && !b.capped && E.isSnug(G.st, b) ? { type: 'lid', b, side: fc.belt.side } : null;
    }
    return null;
  }
  function topOf(b, x, y, extra) { const c = blockCenter(b, x, y); c.y = heightOf(b) + (extra == null ? 0.06 : extra); return c; }
  function tutRipple() { tutEl.ripple.classList.remove('go'); void tutEl.ripple.offsetWidth; tutEl.ripple.classList.add('go'); }
  function playTut(kind, plan) {
    stopTut(false);
    tut.kind = kind;
    tutEl.root.hidden = false;
    if (GUIDE[kind] && guide.mode !== 'flash') setGuide(GUIDE[kind], 'tut', kind);
    const tl = gsap.timeline({ repeat: -1, repeatDelay: 0.9 });
    tut.tl = tl;
    const P = tut.p;
    const moveHand = (pt, d, ease) => tl.to(P, { x: pt.x, y: pt.y, z: pt.z, duration: d, ease: ease || 'power2.inOut' });
    const press = () => { tl.to(tut, { press: 1, duration: 0.14, ease: 'power2.out' }); tl.call(tutRipple, null, '<'); };
    const release = () => tl.to(tut, { press: 0, duration: 0.16 });
    const trail = (a, b) => { tl.call(() => { tut.trail = [a, b]; }); tl.to(tut, { trailAlpha: 1, duration: 0.2 }); };
    const begin = (start, holo, holoPos) => {
      tl.set(P, { x: start.x, y: start.y, z: start.z }, 0);
      tl.set(tut, { alpha: 0, press: 0, fade: 0, trailAlpha: 0 }, 0);
      tl.call(() => { tut.trail = null; tutEl.no.classList.remove('on'); }, null, 0);
      if (holo) { tl.set(holo.position, { x: holoPos.x, y: holoPos.y, z: holoPos.z }, 0); tl.set(holo.scale, { x: 1, y: 1, z: 1 }, 0); tl.set(holo.rotation, { y: 0 }, 0); }
    };
    const away = p => new THREE.Vector3(p.x + 0.7, p.y + 1.1, p.z + 0.9);
    const end = () => { tl.to(tut, { alpha: 0, fade: 0, trailAlpha: 0, duration: 0.3 }, '+=0.5'); };

    /* the hand picks the item off its belt, lifts it, carries it over `to` and sets it down at height `land` */
    const carry = (side, item, holo, to, land, via) => {
      const v = convViews.get(side), s = beltScale(item, side), slot = v.slot.clone(), grip = slot.clone();
      grip.y += 0.3;
      const up = to.clone(); up.y = CONV.hover + 0.35;
      begin(away(grip), holo, slot);
      tl.set(holo.scale, { x: s, y: s, z: s }, 0);
      moveHand(grip, 0.6); tl.to(tut, { alpha: 1, duration: 0.3 }, '<');
      press(); tl.to(tut, { fade: 1.6, duration: 0.2 }, '<');
      tl.to(holo.position, { y: CONV.hover, duration: 0.16, ease: 'power2.out' });
      tl.to(holo.scale, { x: 1, y: 1, z: 1, duration: 0.16 }, '<');
      if (via) {   // in through the doorway first, then straight along the lane (the trail shows that lane)
        const upVia = via.clone(); upVia.y = up.y;
        const d0 = 0.45 + slot.distanceTo(via) * 0.08;
        moveHand(upVia, d0); tl.to(holo.position, { x: via.x, z: via.z, duration: d0, ease: 'power2.inOut' }, '<');
        if (via.distanceTo(to) > 0.01) trail(upVia, up);
      } else trail(grip, up);
      const from = via || slot, d = 0.4 + from.distanceTo(to) * 0.1;
      moveHand(up, d, via ? 'power1.inOut' : null); tl.to(holo.position, { x: to.x, z: to.z, duration: d, ease: via ? 'power1.inOut' : 'power2.inOut' }, '<');
      release();
      tl.to(tut, { trailAlpha: 0, duration: 0.2 }, '<');
      tl.to(holo.position, { y: land, duration: 0.16, ease: 'power3.in' }, '<');
    };

    if (plan.type === 'drop') {
      const holo = holoify(itemGroup(plan.item)); root.add(holo); tut.holo = holo;
      carry(plan.side, plan.item, holo, blockCenter(plan.item, plan.x, plan.y), 0.01, plan.via && blockCenter(plan.item, plan.via.x, plan.via.y));
      tl.to(holo.scale, { x: 1.08, y: 0.86, z: 1.08, duration: 0.08, yoyo: true, repeat: 1 });
      end();
    } else if (plan.type === 'slide' || plan.type === 'axis') {
      const { b, to } = plan;
      const holo = holoOf(Object.assign({}, b)); root.add(holo); tut.holo = holo;
      const c0 = blockCenter(b), c1 = blockCenter(b, to.x, to.y), p0 = topOf(b), p1 = topOf(b, to.x, to.y);
      begin(away(p0), holo, new THREE.Vector3(c0.x, 0.02, c0.z));
      moveHand(p0, 0.55); tl.to(tut, { alpha: 1, duration: 0.3 }, '<');
      press(); tl.to(tut, { fade: 1, duration: 0.2 }, '<');
      if (plan.type === 'axis') {
        const wrong = p0.clone(); if (to.axis === 'x') wrong.z += 0.6; else wrong.x += 0.6;
        moveHand(wrong, 0.32);
        tl.call(() => tutEl.no.classList.add('on'));
        tl.to(holo.rotation, { y: 0.09, duration: 0.06, yoyo: true, repeat: 3 }, '<');
        moveHand(p0, 0.3, 'power2.out');
        tl.call(() => tutEl.no.classList.remove('on'));
      }
      trail(p0, p1);
      const d = 0.4 + c0.distanceTo(c1) * 0.12;
      moveHand(p1, d); tl.to(holo.position, { x: c1.x, z: c1.z, duration: d, ease: 'power2.inOut' }, '<');
      release();
      end();
    } else if (plan.type === 'towel') {
      const { b, dir, slide } = plan, ax = b.softAxis, k = ax === 'x' ? 'x' : 'z';
      const s = slide || { x: b.x, y: b.y };
      const holo = holoOf(Object.assign({}, b)); root.add(holo); tut.holo = holo;
      const c0 = blockCenter(b), c1 = blockCenter(b, s.x, s.y), p0 = topOf(b), p1 = topOf(b, s.x, s.y);
      const push = p1.clone(); push[k] += dir * 0.65;
      const squeezed = c1.clone(); squeezed[k] += dir * 0.5;
      begin(away(p0), holo, new THREE.Vector3(c0.x, 0.02, c0.z));
      tl.call(() => showReal(b.id, true), null, 0);
      moveHand(p0, 0.55); tl.to(tut, { alpha: 1, duration: 0.3 }, '<');
      press(); tl.to(tut, { fade: 1.5, duration: 0.2 }, '<'); tl.call(() => showReal(b.id, false));
      trail(p0, push);
      if (slide) {
        const d = 0.35 + c0.distanceTo(c1) * 0.1;
        moveHand(p1, d); tl.to(holo.position, { x: c1.x, z: c1.z, duration: d, ease: 'power2.inOut' }, '<');
      }
      moveHand(push, 0.5, 'power2.in');
      tl.to(holo.position, { [k]: squeezed[k], duration: 0.5, ease: 'power2.in' }, '<');
      tl.to(holo.scale, { [k]: 2 / 3, duration: 0.5, ease: 'power2.in' }, '<');
      tl.call(() => puff(squeezed.x - (k === 'x' ? dir : 0) * 1.1, squeezed.z - (k === 'z' ? dir : 0) * 1.1, 4, 0.5));
      tl.to(holo.scale, { y: 0.86, duration: 0.1, yoyo: true, repeat: 1 });
      release();
      tl.to({}, { duration: 0.35 });
      tl.call(() => showReal(b.id, true));
      tl.to(tut, { alpha: 0, fade: 0, trailAlpha: 0, duration: 0.35 });
    } else if (plan.type === 'lid') {
      const { b, side } = plan, item = beltOf(side).items[0];
      const holo = holoify(itemGroup(item)); root.add(holo); tut.holo = holo;
      carry(side, item, holo, blockCenter(b), JEWEL_H - 0.004);
      tl.to({}, { duration: 0.4 });
      end();
    }
  }

  /* ======================================================================
     META — progress save, stars, coins, home screen, result screen
     ====================================================================== */
  const SAVE_KEY = 'pj-save-v1';
  const PRICES = { undo: 30, vac: 60, freeze: 50, time: 60 };   // time: TIME.extra more seconds once the clock ran out
  const BOOST_NAME = { undo: 'Geri Al', vac: 'Vakum', freeze: 'Zaman Dondur' };
  const CHEST_EVERY = 15, MAX_LEVEL = 100;
  const PHASES = [
    { n: 1, from: 1, to: 15, name: 'Temel Yerleşim' }, { n: 2, from: 16, to: 35, name: 'İlk Boşluklar' },
    { n: 3, from: 36, to: 60, name: 'Plaj Havlusu' }, { n: 4, from: 61, to: 85, name: 'Takı Kutusu ve Organizer' },
    { n: 5, from: 86, to: 100, name: 'Ultra Valiz' }
  ];
  const ZERO_GAP_LEVELS = new Set([20, 30, 40, 50, 60, 70, 80, 90, 100]);
  const HARD_MAP_LEVELS = new Set([15, 25, 35, 45, 55, 65, 75, 85, 95]);
  /* ---------- save integrity ----------
     pj-save-checksum is a plain hash of the fields that matter. It is not a lock (anyone can read this file): it only tells
     a damaged or hand-edited save from one the game wrote, so the game can carry on instead of choking on it.
     ON_MISMATCH: 'flag' keeps the tidied save and reports save_integrity · 'ignore' keeps it silently · 'reset' starts over.
     The save and its checksum are two separate writes, so a crash between them looks exactly like tampering:
     that is why the default does not take anything away from the player. */
  const SUM_KEY = 'pj-save-checksum', ON_MISMATCH = 'flag';
  const whole = (v, lo, hi) => { v = Math.floor(Number(v)); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo; };
  function tidySave(s) {
    const levels = (map, lo, hi) => {
      const out = {};
      if (map && typeof map === 'object') for (const k of Object.keys(map)) { const n = Number(k); if (Number.isInteger(n) && n >= 1 && n <= 100000) out[n] = whole(map[k], lo, hi); }
      return out;
    };
    const e = (s.extras && typeof s.extras === 'object') ? s.extras : {};
    return { stars: levels(s.stars, 1, 3), best: levels(s.best, 1, 1e9), coins: whole(s.coins, 0, 9999999),
      /* Zaman Dondur took Silkele's slot: spares bought as Silkele carry over one for one */
      extras: { undo: whole(e.undo, 0, 9999), vac: whole(e.vac, 0, 9999), freeze: whole(e.freeze != null ? e.freeze : e.shake, 0, 9999) },
      chests: whole(s.chests, 0, 100000), unlocked: whole(s.unlocked, 1, 100000),
      iapSeen: Array.isArray(s.iapSeen) ? s.iapSeen.filter(x => typeof x === 'string').slice(-50) : [] };   // purchases already written (see grantPurchase)
  }
  function saveSum(s) {
    const stars = Object.keys(s.stars).sort((a, b) => a - b).map(k => k + ':' + s.stars[k]).join(',');
    const text = ['v1', s.coins, s.extras.undo, s.extras.vac, s.extras.freeze, s.chests, s.unlocked, stars].join('|');   // same slot Silkele had, so old checksums still match
    let h = 0x811C9DC5;                                   // FNV-1a
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(16).padStart(8, '0');
  }
  const stored = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  /* integrity: new (no save yet) · ok · unsigned (written before checksums existed: accepted) · mismatch · unreadable */
  function loadSave() {
    const raw = stored(SAVE_KEY);
    let s = null, integrity = 'new';
    if (raw != null) {
      try { s = JSON.parse(raw); } catch (e) { s = null; }
      integrity = s && typeof s === 'object' && !Array.isArray(s) ? 'ok' : 'unreadable';
    }
    if (integrity === 'ok') {
      s = tidySave(s);
      const sum = stored(SUM_KEY);
      integrity = sum == null ? 'unsigned' : sum === saveSum(s) ? 'ok' : 'mismatch';
    }
    if (integrity === 'new' || integrity === 'unreadable' || (integrity === 'mismatch' && ON_MISMATCH === 'reset')) {
      const old = parseInt(stored('pj-level') || '0', 10) || 0;      // the last level played survives a lost save
      s = tidySave({ coins: 50, unlocked: old + 1 });
    }
    return { s, integrity };
  }
  const loaded = loadSave(), save = loaded.s;
  function persist() { store.set(SAVE_KEY, JSON.stringify(save)); store.set(SUM_KEY, saveSum(save)); }
  if (loaded.integrity !== 'new' && loaded.integrity !== 'ok') persist();   // from here on the stored save is tidy and signed
  if (loaded.integrity === 'unreadable' || (loaded.integrity === 'mismatch' && ON_MISMATCH !== 'ignore')) PJA.track('save_integrity', { state: loaded.integrity, policy: ON_MISMATCH });
  /* the map counts the 100-level campaign (out of 300); the chest and the home pill count every star, endless levels too,
     so chests keep coming after the campaign (docs/ekonomi-raporu.md, option D) */
  function campaignStars() { let t = 0; for (const k in save.stars) if (+k <= MAX_LEVEL) t += save.stars[k]; return t; }
  function allStars() { let t = 0; for (const k in save.stars) t += save.stars[k]; return t; }
  function chestState() { const t = allStars(), into = t - save.chests * CHEST_EVERY; return { into: Math.max(0, into), ready: into >= CHEST_EVERY }; }

  /* ======================================================================
     ECONOMY — coins and boosters change only in this section, one transaction at a time.
     Using a booster is three steps, and the third cannot be split:
       1. canUse(k, arg)     does the board allow it right now?           pure
       2. stockOf(k)         is there one to spend, and from where?       pure
       3. useBooster(k, …)   asks 1 and 2 again, then spends exactly one and applies the effect in one synchronous pass
     Analytics, sounds and ads hear about a transaction only after it is written; if they fail, it stays written.
     ====================================================================== */
  const BUY_COOLDOWN_MS = 350, CHEST_COINS = 60;
  let txOpen = null;                    // the transaction lock: what is in flight (a rewarded ad holds it until it closes)
  const txLast = {};
  function transact(name, fn, cooldownMs) {
    const now = performance.now();
    if (txOpen || (cooldownMs && now - (txLast[name] || -Infinity) < cooldownMs)) return false;
    txOpen = name;
    try { const done = fn(); if (done) txLast[name] = now; return done; } finally { txOpen = null; }
  }
  const tell = fn => { try { fn(); } catch (e) { console.warn('[economy] reporting failed', e); } };

  /* the level's own allowance is spent first, then the spares from the market, chests and ads */
  const boostLeft = k => G.boost[k] + (save.extras[k] || 0);
  const stockOf = k => (G.boost[k] > 0 ? 'free' : save.extras[k] > 0 ? 'owned' : null);
  const vacuumable = b => !b.fixed && !b.sock && !b.base && !b.capped && b.w * b.h > 1;
  /* 1. board rules. arg is the block to vacuum; without it: "can this booster be armed at all?" */
  const BOARD_RULE = {
    undo: () => (G.undo.length ? { ok: true } : { ok: false, why: 'Geri alınacak hamle yok.', ms: 2000 }),
    vac(b) {
      if (!b) return G.st.blocks.some(vacuumable) ? { ok: true } : { ok: false, why: 'İçeride vakumlanacak eşya yok.' };
      if (b.fixed || b.sock || b.base || b.capped) return { ok: false, why: b.base ? 'Takı kutusu vakumlanamaz.' : 'Vakum bu eşyada çalışmaz.', wiggle: b.id };
      const plan = E.shrinkInfo(b);
      return plan ? { ok: true, plan } : { ok: false, why: 'Bu eşya zaten en küçük boyutta.' };
    },
    freeze() {
      if (!G.t0) return { ok: false, why: 'Süre ilk hamlende başlar: şimdi dondurmaya gerek yok.', ms: 2400 };
      return G.freezeAt == null ? { ok: true } : { ok: false, why: 'Zaman zaten donmuş.', ms: 1800 };
    }
  };
  function canUse(k, arg) {
    /* the board is moving or closed: nothing to say. Freezing touches no item, so it works while one is still landing */
    if (G.screen !== 'play' || G.won || G.timeUp || (G.busy && k !== 'freeze')) return { ok: false };
    return BOARD_RULE[k](arg);
  }
  function refuse(can) {
    if (can.why) { toast(can.why, can.ms || 2200, 'warn'); sfx.deny(); }
    if (can.wiggle != null) wiggle(can.wiggle);
  }
  /* steps 1 and 2 for a booster that needs a target first (vacuum: a block); nothing is spent yet */
  function armBooster(k) {
    const can = canUse(k);
    if (!can.ok) { refuse(can); return false; }
    if (!stockOf(k)) { offerBoost(k); return false; }
    return true;
  }
  /* 3. paidBy 'ad': a rewarded ad paid for this use, so the stock is left alone */
  function useBooster(k, arg, apply, paidBy) {
    return transact('use:' + k, () => {
      const can = canUse(k, arg);
      if (!can.ok) { refuse(can); return false; }
      const from = paidBy || stockOf(k);
      if (!from) { offerBoost(k); return false; }
      if (from === 'free') G.boost[k]--; else if (from === 'owned') { save.extras[k]--; persist(); }
      G.boostersUsed++; if (k !== 'undo') G.powerUsed++;
      apply(can.plan);
      tell(() => PJA.booster(k, from));
      return true;
    });
  }
  function buyBoost(k) {
    return transact('buy:' + k, () => {
      const price = PRICES[k];
      if (save.coins < price) { sfx.deny(); return false; }
      save.coins -= price; save.extras[k]++; persist();
      tell(() => PJA.buy(k, price, G.screen)); sfx.coin();
      return true;
    }, BUY_COOLDOWN_MS);   // an accidental double tap is one purchase
  }
  /* a spare booster that was not bought: a rewarded ad */
  function grantBoost(k) { return transact('grant:' + k, () => { save.extras[k]++; persist(); return true; }); }
  function payChest(k) { return transact('chest', () => { save.chests++; save.coins += CHEST_COINS; save.extras[k]++; persist(); return true; }); }
  /* a finished level pays once for the first clear, afterwards only for new stars */
  function payLevel(n, stars, moves) {
    const prev = save.stars[n] || 0, first = !(n in save.stars);
    const coins = first ? 10 + 5 * stars : 5 * Math.max(0, stars - prev);
    save.stars[n] = Math.max(prev, stars);
    save.best[n] = Math.min(save.best[n] || 1e9, moves);
    save.coins += coins;
    save.unlocked = Math.max(save.unlocked, n + 1);
    persist();
    return { coins, prev, first };
  }
  function resetSave() { Object.assign(save, { stars: {}, best: {}, coins: 50, extras: { undo: 0, vac: 0, freeze: 0 }, chests: 0, unlocked: 1 }); persist(); }
  /* a purchase from src/iap.js. Its id goes into the same save as its coins, so one purchase can never pay twice,
     however often the store hands it over again. Answers true once it is written. */
  function grantPurchase(p) {
    if (save.iapSeen.includes(p.id)) return true;
    return transact('purchase', () => {
      if (p.kind === 'coins') save.coins += p.coins;
      save.iapSeen.push(p.id); if (save.iapSeen.length > 50) save.iapSeen.shift();
      persist();
      return true;
    });
  }
  function deliverPurchases() { IAP.deliver(grantPurchase); Ads.setNoAds(IAP.owns('noads')); }

  let buyKind = null, buyNote = '';
  function offerBoost(k) {
    buyKind = k; buyNote = ''; adOffered.delete('booster_' + k);
    PJA.offer(k, save.coins >= PRICES[k]);
    renderBuy();
    el.buyOv.hidden = false; sfx.pop();
  }
  function renderBuy() {
    const k = buyKind, price = PRICES[k], can = save.coins >= price, ad = !can && Ads.canOffer(G.idx + 1);
    $('#buyTitle').textContent = `${BOOST_NAME[k]} hakkın bitti`;
    $('#buyText').textContent = buyNote || (can ? `${price} jetonla 1 ${BOOST_NAME[k]} al. Jetonun: ${save.coins}.`
      : `Yeterli jetonun yok: ${price} gerekiyor, sende ${save.coins} var. ` + (ad ? `Kısa bir reklam izleyerek 1 ${BOOST_NAME[k]} kazanabilirsin.` : 'Bölüm bitirerek jeton kazanırsın.'));
    $('#buyIcon').innerHTML = boosterOrb(k);
    const b = $('#buyOk'); b.disabled = !can; b.innerHTML = `${coinSVG(20)} ${price} jetonla al`;
    adButton($('#buyAd'), 'booster_' + k, ad, `Reklam izle: +1 ${BOOST_NAME[k]}`);
  }

  /* ---------- rewarded ads: a button is drawn only while Ads.canOffer() allows it, the reward is given only on rewarded:true ---------- */
  const AD_ICO = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="4.5" width="19" height="15" rx="4" fill="#fff" stroke="#18213D" stroke-width="2"/><path d="M10 8.6v6.8l5.6-3.4z" fill="#7B55F0" stroke="#18213D" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  const adOffered = new Set();   // placements already reported as ad_offer for the overlay that is open
  function adButton(btn, placement, show, label) {
    btn.hidden = !show;
    if (!show) return;
    btn.innerHTML = `${AD_ICO}<span>${label}</span>`;
    if (!adOffered.has(placement)) { adOffered.add(placement); Ads.offer(placement); }
  }
  function refreshAdOffers() { if (!el.buyOv.hidden && buyKind) renderBuy(); if (!el.failOv.hidden) renderFail(); if (!el.timeOv.hidden) renderTimeUp(); }
  Ads.onChange(refreshAdOffers);
  function watchAd(placement, onReward, onNoReward) {
    if (txOpen) return;
    txOpen = 'ad:' + placement;        // held until the ad closes: nothing can be bought, spent or granted under it
    pauseClock(); sfx.suspend();
    Ads.showRewarded(placement).then(r => {
      txOpen = null; sfx.resume();
      if (pauseOv.hidden && el.helpOv.hidden) resumeClock();
      if (r.rewarded) onReward();      // same tick as the release: the reward is the next transaction
      else onNoReward(r.reason === 'dismissed' ? 'Reklam bitmeden kapandı, bu yüzden ödül verilmedi.' : 'Reklam şu an açılamadı. Biraz sonra yeniden dene.');
    });
  }

  /* ---------- icons ---------- */
  function coinSVG(sz, glow) {
    return Q7.coin(!!glow).replace('<svg ', `<svg width="${sz}" height="${sz}" `).replace('class="q7-coin"', 'class="coin-ico q7-coin"');
  }
  const STAR_PATH = 'M50 6 63.5 34.5 94 38.5 71.5 59.5 77.5 90 50 75 22.5 90 28.5 59.5 6 38.5 36.5 34.5Z';
  function starSVG(filled, sz) {
    return `<svg width="${sz}" height="${sz}" viewBox="0 0 100 100" aria-hidden="true"><path d="${STAR_PATH}" fill="${filled ? '#FFB81C' : '#C9D1E0'}" stroke="${filled ? '#E88A00' : '#AEB8CB'}" stroke-width="7" stroke-linejoin="round"/></svg>`;
  }
  let starUid = 0;
  function bigStarSVG() {
    const id = 'sg' + (starUid++);
    return `<svg viewBox="-8 -8 116 116" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE15C"/><stop offset=".55" stop-color="#FFB319"/><stop offset="1" stop-color="#FF8A00"/></linearGradient></defs>
      <path class="slot" d="${STAR_PATH}" fill="#222B52" stroke="#323D6E" stroke-width="12" stroke-linejoin="round"/>
      <g class="gold"><path d="${STAR_PATH}" fill="#C3C0F2" stroke="#C3C0F2" stroke-width="16" stroke-linejoin="round" transform="translate(0 5)"/><path d="${STAR_PATH}" fill="url(#${id})" stroke="#D9D6FF" stroke-width="9" stroke-linejoin="round"/><path d="M50 18 59 37.5 80 40.5 64.5 55" fill="none" stroke="#FFF3B0" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" opacity=".85"/></g></svg>`;
  }
  const CHEST_SVG = `<svg viewBox="0 0 80 70" aria-hidden="true"><path d="M8 30h64v30a6 6 0 0 1-6 6H14a6 6 0 0 1-6-6z" fill="#8B4A22"/><path d="M8 30a32 18 0 0 1 64 0z" fill="#B0602C"/><g class="lid"><path d="M8 30a32 18 0 0 1 64 0z" fill="#B0602C"/><path d="M14 27a26 13 0 0 1 52 0" fill="none" stroke="#D98A4A" stroke-width="3"/></g><rect x="8" y="28" width="64" height="6" fill="#F2B53A"/><rect x="18" y="14" width="6" height="52" fill="#F2B53A"/><rect x="56" y="14" width="6" height="52" fill="#F2B53A"/><rect x="31" y="30" width="18" height="18" rx="4" fill="#FFD84A" stroke="#B87A12" stroke-width="2.5"/><path d="M40 34.5l1.9 3.8 4.2.6-3 2.9.7 4.2-3.8-2-3.8 2 .7-4.2-3-2.9 4.2-.6z" fill="#B87A12"/></svg>`;
  function boosterOrb(k) {
    const src = document.querySelector({ undo: '#bUndo', vac: '#bVac', freeze: '#bFreeze' }[k]);
    return src ? src.querySelector('.orb').outerHTML.replace('class="orb"', `class="orb" style="--b:${src.style.getPropertyValue('--b')};--bd:${src.style.getPropertyValue('--bd')}"`) : '';
  }
  function animateCount(node, from, to, ms) {
    if (REDUCED || from === to) { node.textContent = to; return; }
    const o = { v: from };
    gsap.to(o, { v: to, duration: (ms || 700) / 1000, ease: 'power2.out', onUpdate: () => { node.textContent = Math.round(o.v); } });
  }
  const fmtTime = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  function levelName(n) { try { return (n <= MAX_LEVEL ? E.designLevel(n, 0) : E.endlessLevel(n, 0)).name; } catch (e) { return 'Bölüm ' + n; } }
  function levelCode(n) { try { return (n <= MAX_LEVEL ? E.designLevel(n, 0) : E.endlessLevel(n, 0)).code; } catch (e) { return ''; } }
  function levelGrid(n) { try { const c = n <= MAX_LEVEL ? E.designLevel(n, 0) : E.endlessLevel(n, 0); return c.W + '×' + c.H; } catch (e) { return ''; } }

  /* ======================================================================
     3D HERO — the next trip's suitcase on a baggage turntable (home)
     ====================================================================== */
  let hero = null, heroTagFor = 0;
  function heroTagTex(n) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 384;
    const x = c.getContext('2d');
    x.fillStyle = '#F1D7A2'; rr(x, 8, 8, 240, 368, 34); x.fill();
    x.strokeStyle = '#C79A4E'; x.lineWidth = 6; rr(x, 8, 8, 240, 368, 34); x.stroke();
    x.fillStyle = '#B6DDE4'; x.beginPath(); x.arc(128, 52, 18, 0, Math.PI * 2); x.fill();
    x.strokeStyle = '#FFF3D6'; x.lineWidth = 6; x.stroke();
    x.setLineDash([12, 9]); x.strokeStyle = 'rgba(74,52,18,.35)'; x.lineWidth = 4; x.beginPath(); x.moveTo(28, 92); x.lineTo(228, 92); x.stroke(); x.setLineDash([]);
    x.fillStyle = '#4A3412'; x.textAlign = 'center';
    x.font = '500 26px "DM Mono", ui-monospace, monospace'; x.fillText('BÖLÜM', 128, 138);
    const num = String(n), fs = num.length > 2 ? 96 : 128;
    x.font = `400 ${fs}px "Bungee", "Arial Black", sans-serif`; x.fillText(num, 128, 138 + fs * 0.95);
    x.font = '500 24px "DM Mono", ui-monospace, monospace'; x.fillText(levelCode(n), 128, 330);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
    return t;
  }
  function stickerTex(kind) {
    return cachedTex('sticker|' + kind, 192, 192, (x, w, h) => {
      x.save(); x.translate(w / 2, h / 2);
      if (kind === 'ist') {
        x.fillStyle = '#FFFFFF'; x.beginPath(); x.arc(0, 0, 90, 0, Math.PI * 2); x.fill();
        x.fillStyle = '#E5484D'; x.beginPath(); x.arc(0, 0, 80, 0, Math.PI * 2); x.fill();
        x.fillStyle = '#FFFFFF'; x.font = '400 54px "Bungee", "Arial Black", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('IST', 0, 4);
      } else if (kind === 'plane') {
        x.fillStyle = '#FFFFFF'; rr(x, -88, -64, 176, 128, 26); x.fill();
        x.fillStyle = '#2F7FF0'; rr(x, -80, -56, 160, 112, 20); x.fill();
        x.fillStyle = '#FFFFFF'; x.rotate(-0.5);
        x.beginPath(); x.moveTo(-60, 0); x.lineTo(60, -8); x.lineTo(70, 0); x.lineTo(60, 8); x.closePath(); x.fill();
        x.beginPath(); x.moveTo(0, -4); x.lineTo(-20, -46); x.lineTo(-6, -46); x.lineTo(26, -4); x.closePath(); x.fill();
        x.beginPath(); x.moveTo(0, 4); x.lineTo(-20, 46); x.lineTo(-6, 46); x.lineTo(26, 4); x.closePath(); x.fill();
        x.beginPath(); x.moveTo(-48, -2); x.lineTo(-62, -24); x.lineTo(-52, -24); x.lineTo(-38, -2); x.closePath(); x.fill();
      } else {
        x.rotate(-0.12);
        x.fillStyle = '#FFFFFF'; rr(x, -92, -40, 184, 80, 14); x.fill();
        x.fillStyle = '#18213D'; rr(x, -84, -32, 168, 64, 10); x.fill();
        x.fillStyle = '#FFD84A'; x.font = '400 34px "Bungee", "Arial Black", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('0 GAP', 0, 3);
      }
      x.restore();
    });
  }
  function buildHero() {
    const g = new THREE.Group(); g.position.y = -0.66; g.visible = false; scene.add(g);
    const base = new THREE.MeshPhysicalMaterial({ color: lin('#24345F'), roughness: 0.45, clearcoat: 0.4, envMapIntensity: 0.4 });
    const top = new THREE.MeshPhysicalMaterial({ color: lin('#30457A'), roughness: 0.5, clearcoat: 0.3, envMapIntensity: 0.35 });
    const ringM = new THREE.MeshStandardMaterial({ color: lin('#FFC53D'), roughness: 0.4, emissive: lin('#FFB020'), emissiveIntensity: 0.3 });
    addMesh(g, cylGeo(1.95, 0.24, 56), base);
    addMesh(g, cylGeo(1.72, 0.05, 56), top, 0, 0.24, 0);
    const ring = addMesh(g, new THREE.TorusGeometry(1.84, 0.05, 10, 72), ringM, 0, 0.27, 0, false); ring.rotation.x = -Math.PI / 2;
    for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; addMesh(g, roundedBox(0.3, 0.03, 0.13, 0.02, 1), top, Math.cos(a) * 1.45, 0.29, Math.sin(a) * 1.45, false).rotation.y = -a; }
    const s = new THREE.Group(); s.position.y = 0.62; g.add(s);
    const shell = new THREE.MeshPhysicalMaterial({ color: lin('#FF6A3D'), roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.15, envMapIntensity: 0.5 });
    const rib = new THREE.MeshPhysicalMaterial({ color: lin('#FF8659'), roughness: 0.3, clearcoat: 0.7, envMapIntensity: 0.5 });
    const navy = new THREE.MeshPhysicalMaterial({ color: lin('#1D2440'), roughness: 0.45, clearcoat: 0.3, envMapIntensity: 0.35 });
    const W = 2.3, Hb = 2.9, D = 1.1;
    addMesh(s, roundedBox(W, Hb, D, 0.3, 3), shell);
    addMesh(s, roundedBox(W + 0.04, Hb + 0.04, 0.07, 0.3, 3), navy, 0, -0.02, 0);
    for (const rx of [-0.66, 0, 0.66]) { addMesh(s, roundedBox(0.34, 2.25, 0.05, 0.05, 2), rib, rx, 0.32, D / 2 - 0.01); addMesh(s, roundedBox(0.34, 2.25, 0.05, 0.05, 2), rib, rx, 0.32, -D / 2 - 0.04); }
    for (const [cx, cz] of [[-0.82, 0.34], [0.82, 0.34], [-0.82, -0.34], [0.82, -0.34]]) {
      addMesh(s, roundedBox(0.26, 0.12, 0.26, 0.05, 1), navy, cx, -0.1, cz);
      const wh = addMesh(s, cylGeo(0.12, 0.1, 18), M.rubber, cx, -0.2, cz); wh.rotation.z = Math.PI / 2; wh.position.x = cx - 0.05;
    }
    for (const hx of [-0.42, 0.42]) addMesh(s, cylGeo(0.04, 0.95, 12), M.metal, hx, Hb - 0.02, -0.18);
    addMesh(s, roundedBox(1.08, 0.16, 0.2, 0.07, 2), navy, 0, Hb + 0.9, -0.18);
    const carry = addMesh(s, new THREE.TorusGeometry(0.3, 0.06, 10, 22, Math.PI), navy, 0, Hb - 0.02, 0.18); carry.scale.set(1, 0.55, 1);
    const tag = new THREE.Group(); tag.position.set(0.5, Hb - 0.02, D / 2 + 0.07); s.add(tag);
    addMesh(tag, roundedBox(0.06, 0.32, 0.03, 0.015, 1), navy, 0, -0.3, 0);
    const tagMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 });
    const plate = addMesh(tag, roundedBox(0.64, 0.96, 0.035, 0.06, 2), [M.slate, M.slate, M.slate, M.slate, tagMat, M.slate], 0, -1.24, 0);
    plate.rotation.z = 0.08;
    const stickers = [['ist', -0.62, 1.95, 0.62], ['plane', 0.52, 0.78, 0.6], ['gap', -0.25, 0.55, 0.66]];
    for (const [k, sx, sy, sz] of stickers) {
      const m = new THREE.Mesh(planeGeo(sz, sz), new THREE.MeshStandardMaterial({ map: stickerTex(k), transparent: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 }));
      m.position.set(sx, sy, D / 2 + 0.045); m.rotation.z = (k === 'plane' ? 0.12 : k === 'gap' ? -0.06 : 0); s.add(m);
    }
    hero = { g, s, tag, tagMat, ringM, box: new THREE.Box3() };
    hero.box.setFromObject(g).expandByScalar(0.15);
  }
  function setHeroLevel(n) {
    if (!hero) buildHero();
    if (heroTagFor === n) return;
    if (hero.tagMat.map) hero.tagMat.map.dispose();
    hero.tagMat.map = heroTagTex(n); hero.tagMat.needsUpdate = true; heroTagFor = n;
  }
  /* Scene art (Canva, 1088×1456): the suitcase, the four friends and the island rim sit in x 75–1080, y 95–1150.
     The group runs almost edge to edge, so covering a tall phone would cut the outer friends off: there the group
     fits the width and a blurred copy of the art fills above and below (.fitw). */
  const ART = { w: 1088, h: 1456, x0: 75, x1: 1080, y0: 95, y1: 1150 };
  function placeHomeArt(w, h, top, bot) {
    const img = $('#homeArt'); if (!img) return;
    const bg = $('#homeArtBg'); if (bg && !bg.style.backgroundImage) bg.style.backgroundImage = `url("${img.src}")`;
    const art = img.parentNode, cxA = (ART.x0 + ART.x1) / 2, cyA = (ART.y0 + ART.y1) / 2, gw = ART.x1 - ART.x0;
    const portrait = w / h < 0.8, sCover = Math.max(w / ART.w, h / ART.h);
    const cover = portrait && gw * sCover <= w + 12;   // ekran 3:4'e yakın: resim her yeri kaplar, kimse kesilmez
    const fitw = portrait && !cover;                   // uzun telefon: grup genişliğe sığar, üst ve alt bulanık kopya
    art.classList.toggle('cover', cover); art.classList.toggle('fitw', fitw);
    let s, x, y;
    if (fitw) {
      /* the island rim sits on the play button; the hat may rise beside the chest card, up to the pill bar */
      const barB = Math.max(0, $('.home-bar').getBoundingClientRect().bottom - app.getBoundingClientRect().top);
      const rimY = h - bot - 6, room = rimY - (barB + 8);
      s = Math.max(w / ART.w, Math.min((w - 12) / gw, room / (ART.y1 - ART.y0)));   // never narrower than the screen
      x = w / 2 - cxA * s; y = rimY - ART.y1 * s;
      art.style.setProperty('--art-top', Math.round(y) + 'px'); art.style.setProperty('--art-bot', Math.round(y + ART.h * s) + 'px');
    } else if (cover) {
      s = Math.max(w / ART.w, h / ART.h);
      const freeTop = top, freeH = Math.max(160, h - top - bot);
      x = Math.min(0, Math.max(w - ART.w * s, w / 2 - cxA * s));          // grubu ortala, kenar açığı bırakma
      y = Math.min(0, Math.max(h - ART.h * s, freeTop + freeH / 2 - cyA * s));
    } else {
      /* geniş ekran: grup üst barın altından Oyna butonuna kadar olan alana sığar (sandık kartının arkasına taşabilir) */
      const barB = Math.max(0, $('.home-bar').getBoundingClientRect().bottom - app.getBoundingClientRect().top);
      const areaTop = barB + 8, areaH = Math.max(160, h - areaTop - bot);
      s = Math.min((w - 16) / (ART.x1 - ART.x0), areaH / (ART.y1 - ART.y0));
      x = w / 2 - cxA * s; y = areaTop + areaH / 2 - cyA * s;
    }
    img.style.width = ART.w * s + 'px'; img.style.height = ART.h * s + 'px';
    img.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }
  function fitHomeCamera() {
    const w = app.clientWidth, h = app.clientHeight;
    if (!w || !h || !hero) return;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    const ar = app.getBoundingClientRect();
    const top = Math.max(0, el.homeTop.getBoundingClientRect().bottom - ar.top);
    const ctaTop = el.homeCta.hidden ? el.tabbar.getBoundingClientRect().top : el.homeCta.getBoundingClientRect().top;
    const bot = Math.max(0, ar.bottom - ctaTop);
    const freeH = Math.max(160, h - top - bot);
    placeHomeArt(w, h, top, bot);
    camera.setViewOffset(w, h, 0, -((top + freeH / 2) - h / 2), w, h);
    const target = hero.box.getCenter(new THREE.Vector3()), dir = new THREE.Vector3(0, Math.sin(0.2), Math.cos(0.2));
    const pts = [], b = hero.box, v = new THREE.Vector3();
    for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) pts.push(new THREE.Vector3(x, y, z));
    let lo = 4, hi = 120;
    for (let i = 0; i < 28; i++) {
      const d = (lo + hi) / 2;
      camera.position.copy(target).addScaledVector(dir, d); camera.lookAt(target); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
      let ok = true;
      for (const p of pts) { v.copy(p).project(camera); const px = (v.x + 1) / 2 * w, py = (1 - v.y) / 2 * h; if (px < 24 || px > w - 24 || py < top + 6 || py > h - bot - 6) { ok = false; break; } }
      if (ok) hi = d; else lo = d;
    }
    camera.position.copy(target).addScaledVector(dir, hi); camera.lookAt(target); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
    const sc = sun.shadow.camera; sc.left = -5; sc.right = 5; sc.top = 5; sc.bottom = -5; sc.updateProjectionMatrix();
  }
  function fitView() { if (G.screen === 'play') fitCamera(); else fitHomeCamera(); }

  /* ======================================================================
     SCREENS
     ====================================================================== */
  function nextLevel() { return save.unlocked; }
  function showHome(tab, opts) {
    opts = opts || {};
    G.screen = 'home';
    stopTut(false); cancelBeltDrag(); closeFail();
    el.helpOv.hidden = true; el.timeOv.hidden = true; el.result.hidden = true; el.frost.classList.remove('on', 'ending');
    gsap.killTweensOf(root.position); root.visible = false;
    el.hudTop.hidden = true; el.hudBottom.hidden = true; el.home.hidden = false;
    setHeroLevel(nextLevel()); hero.g.visible = false;   /* ana ekran artık 2D sahne resmi kullanıyor (#homeArt) */
    setTab(tab || 'home');
    updateHome(opts.fromCoins);
    fitHomeCamera();
    /* the ad SDK, its consent form and the tracking prompt wait until ads can actually appear, and only ever open on the home screen */
    if (save.unlocked >= Ads.MIN_LEVEL) setTimeout(() => { if (G.screen === 'home') Ads.initAds(); }, 800);
  }
  function enterPlay(i) {
    G.screen = 'play';
    el.home.hidden = true; el.result.hidden = true; el.settingsOv.hidden = true;
    el.hudTop.hidden = false; el.hudBottom.hidden = false;
    if (hero) hero.g.visible = false;
    root.visible = true;
    loadLevel(i);
    fitCamera();
    /* Visual onboarding via 3D Ghost Hand + guideBanner instead of blocking text modal */
  }
  const tierFor = n => n <= 100 ? E.tierOf(n) : (n % 10 === 0 ? 'super' : n % 10 === 5 ? 'hard' : 'normal');
  function updateHome(fromCoins) {
    const n = nextLevel(), t = allStars(), ch = chestState();
    $('#hStars').textContent = t;
    if (fromCoins != null) animateCount($('#hCoins'), fromCoins, save.coins, 900); else $('#hCoins').textContent = save.coins;
    $('#playNum').textContent = n;
    const tier = tierFor(n), pt = $('#playTier'), btn = $('#btnPlay');
    btn.classList.toggle('tier-super', tier === 'super'); btn.classList.toggle('tier-hard', tier === 'hard');
    $('#playIco').textContent = tier === 'super' ? '💀' : tier === 'hard' ? '🔥' : '';
    pt.hidden = !(tier === 'super' || tier === 'hard');
    pt.className = 'pb-tier ' + tier; pt.textContent = tier === 'super' ? '💀 SÜPER ZOR' : tier === 'hard' ? '🔥 ZOR' : '';
    btn.setAttribute('aria-label', `Bölüm ${n}` + (tier === 'super' ? ', süper zor, sıfır boşluk' : tier === 'hard' ? ', zor bölüm' : '') + ', oyna');
    $('#playTrip').textContent = `${levelName(n)} · ${levelCode(n)} · ${levelGrid(n)}`;
    $('#chestFill').style.width = Math.min(100, ch.into / CHEST_EVERY * 100) + '%';
    $('#chestTxt').textContent = ch.ready ? 'AÇ!' : `${ch.into}/${CHEST_EVERY}`;
    el.btnChest.classList.toggle('ready', ch.ready);
    el.btnChest.setAttribute('aria-label', ch.ready ? 'Yıldız sandığı hazır: aç' : `Yıldız sandığı: ${ch.into}/${CHEST_EVERY} yıldız`);
  }
  let homeTab = 'home';
  function setTab(tab) {
    homeTab = tab;
    document.querySelectorAll('.tab').forEach(b => { const on = b.dataset.tab === tab; b.classList.toggle('on', on); b.setAttribute('aria-current', on ? 'page' : 'false'); });
    el.panelShop.hidden = tab !== 'shop'; el.panelMap.hidden = tab !== 'map';
    el.homeCta.hidden = tab !== 'home';
    if (tab !== 'shop') iapOffered = false;
    if (tab === 'shop') renderShop();
    if (tab === 'map') renderMap();
    if (G.screen === 'home') fitHomeCamera();
  }
  function renderShop() {
    $('#shopCoins').innerHTML = `${coinSVG(22)} <b>${save.coins}</b>`;
    const desc = { undo: 'Son hamleyi geri alır.', vac: 'Bir eşyayı bir boy küçültür, boşluğa joker parfüm verir.', freeze: `Süreyi ${TIME.freeze} saniye durdurur.` };
    $('#shopList').innerHTML = ['undo', 'vac', 'freeze'].map(k => `<li class="shop-item">${boosterOrb(k)}<div class="si-txt"><b>${BOOST_NAME[k]}</b><span>${desc[k]}</span><small>Yedek: ${save.extras[k]}</small></div><button class="buy-btn" type="button" data-buy="${k}"${save.coins < PRICES[k] ? ' disabled' : ''}>${coinSVG(20)}<span>${PRICES[k]}</span></button></li>`).join('');
    /* real-money items: only where src/iap.js has a store (never on the web); the price text comes from that store */
    const items = IAP.products();
    $('#iapBox').hidden = !items.length;
    if (!items.length) return;
    $('#iapList').innerHTML = items.map(p => `<li class="shop-item"><span class="orb iap${p.kind === 'noads' ? ' noads' : ''}">${p.kind === 'noads' ? NOADS_ICO : coinSVG(36, true)}</span><div class="si-txt"><b>${IAP_NAME[p.key]}</b><span>${p.kind === 'coins' ? `${p.coins} jeton` : 'Bölüm aralarındaki reklamları kapatır. Ödüllü reklamlar isteğe bağlı kalır.'}</span></div><button class="buy-btn cash" type="button" data-iap="${p.key}"${p.owned ? ' disabled' : ''}><span>${p.owned ? 'Alındı' : p.price}</span></button></li>`).join('');
    if (!iapOffered) { iapOffered = true; tell(() => PJA.iapOffer('shop')); }
  }
  let iapOffered = false;
  const IAP_NAME = { coins_s: 'Bir avuç jeton', coins_m: 'Jeton kesesi', coins_l: 'Jeton sandığı', noads: 'Reklamsız oyna' };
  const NOADS_ICO = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="4.5" width="19" height="15" rx="4" fill="#fff" stroke="#18213D" stroke-width="2"/><path d="M10 8.6v6.8l5.6-3.4z" fill="#7B55F0" stroke="#18213D" stroke-width="1.6" stroke-linejoin="round"/><path d="M4 21 20 3" stroke="#18213D" stroke-width="4.6" stroke-linecap="round"/><path d="M4 21 20 3" stroke="#FF4D5A" stroke-width="2.4" stroke-linecap="round"/></svg>';
  function renderMap() {
    const t = campaignStars(), cur = nextLevel();
    $('#mapStars').innerHTML = `${starSVG(true, 18)} <b>${t}</b>/300`;
    let html = '';
    for (const ph of PHASES) {
      let got = 0; for (let n = ph.from; n <= ph.to; n++) got += save.stars[n] || 0;
      html += `<section class="map-sec"><h3><span>Faz ${ph.n} · ${ph.name}</span><span>${got}/${(ph.to - ph.from + 1) * 3}</span></h3><div class="map-grid">`;
      for (let n = ph.from; n <= ph.to; n++) {
        const locked = n > cur, st = save.stars[n] || 0, isCur = n === cur;
        const stars = locked ? `<span class="lock">${LOCK_SVG}</span>` : `<span class="st">${starSVG(st > 0, 12)}${starSVG(st > 1, 12)}${starSVG(st > 2, 12)}</span>`;
        html += `<button type="button" class="lv${ZERO_GAP_LEVELS.has(n) ? ' zg' : HARD_MAP_LEVELS.has(n) ? ' hard' : ''}${isCur ? ' cur' : ''}${locked ? ' locked' : ''}" data-lv="${n}"${locked ? ' aria-disabled="true"' : ''} aria-label="Bölüm ${n}${locked ? ', kilitli' : `, ${st} yıldız`}"><span class="lv-n">${n}</span>${stars}</button>`;
      }
      html += '</div></section>';
    }
    if (cur > MAX_LEVEL) html += `<section class="map-sec"><h3><span>Sonsuz Sefer</span><span>${cur - MAX_LEVEL - 1} bavul</span></h3><div class="map-grid"><button type="button" class="lv cur endless" data-lv="${cur}"><span class="lv-n">${cur}</span><span class="st">∞</span></button></div></section>`;
    $('#mapList').innerHTML = html;
    const c = $('#mapList .lv.cur');
    if (c) requestAnimationFrame(() => { el.panelMap.scrollTop = Math.max(0, c.offsetTop - el.panelMap.clientHeight / 2); });
  }
  const LOCK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="9" rx="2.5" fill="currentColor"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
  function openChest() {
    const ch = chestState();
    if (!ch.ready) { toast(`Sandık ${CHEST_EVERY} yıldızda açılır. ${CHEST_EVERY - ch.into} yıldız kaldı.`); sfx.deny(); return; }
    const before = save.coins, k = ['undo', 'vac', 'freeze'][save.chests % 3];
    if (!payChest(k)) return;
    tell(() => PJA.chest({ chest_no: save.chests, kind: k, stars: allStars() }));
    sfx.win(); haptic(30);
    if (!REDUCED) gsap.fromTo(el.btnChest, { scale: 1 }, { scale: 1.25, duration: 0.15, yoyo: true, repeat: 1, ease: 'power2.out' });
    toast(`Yıldız sandığı açıldı: +${CHEST_COINS} jeton ve +1 ${BOOST_NAME[k]}.`, 3200);
    updateHome(before);
  }

  /* ======================================================================
     RESULT — stars, time, goals, coins after the suitcase closes
     ====================================================================== */
  let resTl = null, resReady = false;
  function showResult() {
    G.screen = 'result';
    const n = G.idx + 1, par = G.level.solution.length, target = Math.ceil(par * 1.1) + 1;
    const goals = [
      { ok: true, text: 'Bavulu kapat', val: '' },
      { ok: G.powerUsed === 0, text: 'Vakum ve Zaman Dondur kullanma', val: G.powerUsed ? `${G.powerUsed} kez` : '' },
      { ok: G.moves <= target, text: `En fazla ${target} hamle`, val: `${G.moves} hamle` }
    ];
    const stars = goals.filter(g => g.ok).length;
    const coinsBefore = save.coins;
    const { coins, prev, first } = payLevel(n, stars, G.moves);
    store.set('pj-level', String(save.unlocked - 1));
    const secs = playMs() / 1000;
    PJA.levelWin({ stars, coins, first_clear: first, par_moves: target, clock_sec: Math.round(secs),
      time_limit: Math.round(G.limitMs / 1000), time_left: Math.max(0, Math.round(timeLeft() / 1000)), extra_time: G.extraTime });
    Ads.levelDone(n);
    const total = G.st.W * G.st.H, pct = Math.round(E.filledCount(G.st) / total * 100), zero = G.level.gapCount === 0;
    $('#resTitle').textContent = stars === 3 ? 'Muhteşem!' : stars === 2 ? 'Harika!' : 'Paketlendi!';
    $('#resFill').textContent = zero ? 'ZERO GAP · %100 DOLU' : `%${pct} DOLU · HEDEF %${Math.round(G.level.targetCells / total * 100)}`;
    $('#resTime').textContent = fmtTime(secs);
    $('#resGoals').innerHTML = goals.map(g => `<li class="${g.ok ? 'ok' : ''}"><span class="gi">${starSVG(g.ok, 20)}</span><span>${g.text}</span><span class="gv">${g.ok ? '✓' : ''}${g.val ? ' ' + g.val : ''}</span></li>`).join('');
    $('#resCoins').textContent = '+0';
    $('#resNote').textContent = coins ? (first ? 'İlk kez paketledin.' : `Yeni rekor: +${stars - prev} yıldız.`) : (prev >= 3 ? 'Bu bavulda zaten 3 yıldızın var.' : `En iyin ${prev} yıldız. Jeton için rekorunu geç.`);
    const starEls = Array.from(document.querySelectorAll('#resStars .rstar'));
    starEls.forEach((s, i) => { s.classList.toggle('won', i < stars); });
    el.result.hidden = false; resReady = false;
    el.hudTop.hidden = true; el.hudBottom.hidden = true;
    if (resTl) resTl.kill();
    const tl = gsap.timeline({ onComplete: () => { resReady = true; } });
    resTl = tl;
    const golds = starEls.map(s => s.querySelector('.gold'));
    gsap.set(golds, { opacity: 0, scale: 2.3, rotation: -35, transformOrigin: '50% 50%' });
    gsap.set(['#resTitle', '#resFill', '.res-time', '#resGoals li', '.res-coins', '#resNote', '.res-tap', '#btnResReplay'], { opacity: 0, y: 14 });
    tl.fromTo('#resTitle', { opacity: 0, scale: 0.4, y: 0 }, { opacity: 1, scale: 1, duration: 0.45, ease: 'back.out(2.2)' }, 0.1)
      .to('#resFill', { opacity: 1, y: 0, duration: 0.3 }, 0.35);
    for (let i = 0; i < stars; i++) {
      tl.to(golds[i], { opacity: 1, scale: 1, rotation: 0, duration: 0.42, ease: 'back.out(2.4)', onStart: () => { sfx.star(i); haptic(12); } }, 0.6 + i * 0.32)
        .call(() => starBurst(starEls[i]), null, 0.85 + i * 0.32);
    }
    const after = 0.7 + stars * 0.32;
    tl.to('.res-time', { opacity: 1, y: 0, duration: 0.3 }, after)
      .to('#resGoals li', { opacity: 1, y: 0, duration: 0.28, stagger: 0.08 }, after + 0.1)
      .to('.res-coins', { opacity: 1, y: 0, duration: 0.3 }, after + 0.4)
      .call(() => { if (coins) { const o = { v: 0 }; gsap.to(o, { v: coins, duration: 0.65, onUpdate: () => { $('#resCoins').textContent = '+' + Math.round(o.v); } }); sfx.coin(); } }, null, after + 0.5)
      .to('#resNote', { opacity: 1, y: 0, duration: 0.3 }, after + 0.7)
      .to(['.res-tap', '#btnResReplay'], { opacity: 1, y: 0, duration: 0.3 }, after + 0.9);
    if (REDUCED) tl.progress(1);
    el.result.dataset.coinsBefore = coinsBefore;
  }
  function starBurst(node) {
    if (REDUCED || !node) return;
    for (let k = 0; k < 10; k++) {
      const s = document.createElement('span'); s.className = 'spark'; node.appendChild(s);
      const a = k / 10 * Math.PI * 2, d = 60 + Math.random() * 30;
      gsap.fromTo(s, { x: 0, y: 0, scale: 1, opacity: 1 }, { x: Math.cos(a) * d, y: Math.sin(a) * d, scale: 0.2, opacity: 0, duration: 0.6, ease: 'power2.out', onComplete: () => s.remove() });
    }
  }
  let leaving = false;
  function leaveResult(replay) {
    if (!resReady && resTl) { resTl.progress(1); return; }
    if (leaving) return;
    const go = () => {
      leaving = false;
      const before = +el.result.dataset.coinsBefore || save.coins;
      el.result.hidden = true;
      if (replay) enterPlay(G.idx); else showHome('home', { fromCoins: before });
    };
    /* the only interstitial slot: the result has been read and tapped away, the next screen has not started */
    if (!Ads.interstitialDue(G.idx + 1)) { go(); return; }
    leaving = true; sfx.suspend();
    Ads.showInterstitial('level_end').then(() => { sfx.resume(); go(); });
  }

  /* ======================================================================
     BOOSTER + MENU BUTTONS
     ====================================================================== */
  el.bUndo.addEventListener('click', () => { sfx.unlock(); stopTut(true); doUndo(); });
  el.bVac.addEventListener('click', () => {
    sfx.unlock();
    if (G.busy || G.won) return;
    stopTut(true); cancelBeltDrag();
    if (G.mode === 'vacuum') { G.mode = 'idle'; updateHUD(); toast('Vakum iptal edildi.'); return; }
    if (!armBooster('vac')) return;
    G.mode = 'vacuum'; closeFail(); updateHUD();
    toast('Vakum hazır: küçültmek istediğin eşyaya dokun.', 2600); sfx.pop();
  });
  el.bFreeze.addEventListener('click', () => {
    sfx.unlock(); stopTut(true);
    if (G.mode === 'vacuum') { G.mode = 'idle'; updateHUD(); }
    useBooster('freeze', null, freezeTime);
  });
  $('#tBuy').addEventListener('click', () => { sfx.unlock(); buyTime(); });
  $('#tAd').addEventListener('click', () => {
    if (G.adTime) return;
    watchAd('time_extra', () => { buyTime('ad'); }, note => { timeNote = note; renderTimeUp(); });
  });
  $('#tRestart').addEventListener('click', () => { sfx.unlock(); el.timeOv.hidden = true; loadLevel(G.idx); });
  $('#btnRestart').addEventListener('click', () => { sfx.unlock(); if (G.won && G.busy) return; loadLevel(G.idx); toast('Bölüm yeniden başladı.', 1600); });
  el.btnSound.addEventListener('click', () => { sfx.unlock(); sfx.setMuted(!sfx.muted); setSoundIcon(); });
  el.btnHaptics.addEventListener('click', () => { sfx.unlock(); hapticsOn = !hapticsOn; store.set('pj-haptics', hapticsOn ? '1' : '0'); setHapticsIcon(); haptic(15); });
  /* ---- Pause: freezes the clock, blocks the board, opens #pauseOv ---- */
  const pauseOv = $('#pauseOv');
  function pauseClock() { if (G.pauseAt == null) G.pauseAt = performance.now(); }
  function resumeClock() {
    if (G.pauseAt == null) return;
    if (G.t0) G.t0 += performance.now() - G.pauseAt;
    G.pauseAt = null;
  }
  function openPause() {
    if (G.screen !== 'play' || G.won || !pauseOv.hidden) return;
    stopTut(false); cancelBeltDrag();
    pauseClock();
    pauseOv.hidden = false; sfx.pop();
    $('#btnResume').focus({ preventScroll: true });
  }
  function closePause() { pauseOv.hidden = true; resumeClock(); scheduleTut(500); }
  $('#btnPause').addEventListener('click', () => { sfx.unlock(); openPause(); });
  $('#btnResume').addEventListener('click', () => { sfx.unlock(); sfx.click(); closePause(); });
  $('#btnPauseRestart').addEventListener('click', () => { sfx.unlock(); pauseOv.hidden = true; G.pauseAt = null; if (G.won && G.busy) return; loadLevel(G.idx); toast('Bölüm yeniden başladı.', 1600); });
  $('#btnHome').addEventListener('click', () => { sfx.unlock(); pauseOv.hidden = true; G.pauseAt = null; if (G.won && G.busy) return; showHome('home'); });
  pauseOv.addEventListener('click', e => { if (e.target === pauseOv) closePause(); });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || G.screen !== 'play') return;
    if (!pauseOv.hidden) closePause(); else if (el.helpOv.hidden && el.buyOv.hidden && el.failOv.hidden && el.timeOv.hidden) openPause();
  });
  /* a rewarded ad covers the page, and iOS reports that as the page being hidden. It is not the player leaving:
     watchAd already holds the clock and the sound, and a pause card would sit on top of the reward when the ad closes */
  const autoPause = () => { if (G.screen === 'play' && !G.won && G.t0 && !(txOpen && txOpen.startsWith('ad:'))) openPause(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) autoPause(); });
  Native.onAppState(active => { if (active) sfx.resume(); else { autoPause(); sfx.suspend(); } });
  if ($('#hudCoinBtn')) $('#hudCoinBtn').addEventListener('click', () => { sfx.unlock(); toast(`Jetonun: ${save.coins} · Bölüm bitirerek jeton kazanabilirsin.`); });
  $('#btnPlay').addEventListener('click', () => { sfx.unlock(); sfx.pop(); enterPlay(nextLevel() - 1); });
  el.btnChest.addEventListener('click', () => { sfx.unlock(); openChest(); });
  el.tabbar.addEventListener('click', e => { const b = e.target.closest('.tab'); if (!b) return; sfx.unlock(); sfx.click(); setTab(b.dataset.tab); });
  $('#mapList').addEventListener('click', e => {
    const b = e.target.closest('.lv'); if (!b) return; sfx.unlock();
    const n = +b.dataset.lv;
    if (n > nextLevel()) { sfx.deny(); toast(`Bölüm ${n} kilitli. Önce Bölüm ${nextLevel()}'i bitir.`); return; }
    sfx.pop(); enterPlay(n - 1);
  });
  $('#shopList').addEventListener('click', e => {
    const b = e.target.closest('[data-buy]'); if (!b) return; sfx.unlock();
    const k = b.dataset.buy, before = save.coins;
    if (buyBoost(k)) { toast(`+1 ${BOOST_NAME[k]} yedeğe eklendi.`); renderShop(); animateCount($('#hCoins'), before, save.coins, 500); }
  });
  $('#iapList').addEventListener('click', e => {
    const b = e.target.closest('[data-iap]'); if (!b || b.disabled || txOpen) return; sfx.unlock();
    const key = b.dataset.iap, before = save.coins;
    txOpen = 'iap:' + key;             // held while the store's sheet is up: nothing else can be bought, spent or granted
    IAP.buy(key).then(r => {
      txOpen = null;
      deliverPurchases();              // same tick as the release: the delivery is the next transaction
      if (r.ok) { sfx.coin(); toast(key === 'noads' ? 'Reklamsız oyun açıldı. Teşekkürler!' : `+${save.coins - before} jeton eklendi. Teşekkürler!`, 3000); animateCount($('#hCoins'), before, save.coins, 700); }
      else if (r.reason !== 'cancelled') toast('Satın alma tamamlanamadı.', 3000);
      renderShop();
    });
  });
  $('#iapRestore').addEventListener('click', () => {
    if (txOpen) return; sfx.unlock();
    txOpen = 'iap:restore';
    IAP.restore().then(r => {
      txOpen = null;
      deliverPurchases();
      toast(r.restored.length ? 'Satın alımların geri yüklendi.' : 'Geri yüklenecek satın alım bulunamadı.', 3000);
      renderShop();
    });
  });
  $('#btnSettings').addEventListener('click', () => { sfx.unlock(); setSoundIcon(); setHapticsIcon(); $('#setReset').dataset.armed = ''; $('#setReset').textContent = 'İlerlemeyi sıfırla'; $('#setPrivacy').hidden = !Ads.privacyOptionsRequired(); el.settingsOv.hidden = false; });
  $('#setPrivacy').addEventListener('click', () => { el.settingsOv.hidden = true; Ads.showPrivacyOptions(); });
  $('#setClose').addEventListener('click', () => { el.settingsOv.hidden = true; });
  el.settingsOv.addEventListener('click', e => { if (e.target === el.settingsOv) el.settingsOv.hidden = true; });
  $('#setTips').addEventListener('click', () => { resetTuts(); toast('El ipuçları 1, 2, 4, 21, 36 ve 61. bölümlerde yeniden görünecek.', 3000); });
  $('#setReset').addEventListener('click', e => {
    const b = e.currentTarget;
    if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = IAP.available() ? 'Emin misin? Tekrar dokun: yıldızlar ve satın aldıkların dahil tüm jetonlar silinir' : 'Emin misin? Tekrar dokun: yıldızlar ve jetonlar silinir'; return; }
    resetSave(); resetTuts();
    store.set('pj-level', '0');
    el.settingsOv.hidden = true; heroTagFor = 0; showHome('home'); toast('İlerleme sıfırlandı.');
  });
  $('#buyOk').addEventListener('click', () => {
    if (!buyKind) return;
    if (buyBoost(buyKind)) { el.buyOv.hidden = true; updateHUD(); refreshAdOffers(); toast(`+1 ${BOOST_NAME[buyKind]} alındı. Kullanmak için tekrar dokun.`); }
  });
  $('#buyAd').addEventListener('click', () => {
    const k = buyKind; if (!k) return;
    watchAd('booster_' + k, () => {
      grantBoost(k);
      el.buyOv.hidden = true; updateHUD(); refreshAdOffers(); sfx.coin();
      toast(`+1 ${BOOST_NAME[k]} kazandın. Kullanmak için tekrar dokun.`);
    }, note => { buyNote = note; renderBuy(); });
  });
  $('#fAd').addEventListener('click', () => {
    if (G.adUndo) return;
    watchAd('fail_undo', () => { if (doUndo('ad')) G.adUndo = true; }, note => { failNote = note; renderFail(); });
  });
  $('#buyNo').addEventListener('click', () => { el.buyOv.hidden = true; });
  el.buyOv.addEventListener('click', e => { if (e.target === el.buyOv) el.buyOv.hidden = true; });
  el.result.addEventListener('click', e => { if (e.target.closest('#btnResReplay')) { if (resReady) leaveResult(true); else leaveResult(false); return; } leaveResult(false); });
  $('#btnHelp').addEventListener('click', () => { pauseOv.hidden = true; pauseClock(); stopTut(true); cancelBeltDrag(); el.helpOv.hidden = false; $('#btnStart').focus({ preventScroll: true }); });
  $('#btnStart').addEventListener('click', () => { sfx.unlock(); el.helpOv.hidden = true; store.set('pj-seen-help', '1'); if (G.screen === 'play') { resumeClock(); scheduleTut(500); } });
  $('#btnTips').addEventListener('click', () => {
    resetTuts(); el.helpOv.hidden = true; scheduleTut(500);
    toast(TUT_AT[G.idx + 1] ? 'El ipuçları yeniden açıldı.' : 'El ipuçları yeniden açıldı: 1, 2, 4, 21, 36 ve 61. bölümlerde görünür.', 3200);
  });
  $('#stamp').addEventListener('click', () => {
    const lv = G.level, n = lv.queue.filter(q => q.type === 'block').length;
    const gaps = lv.gapCount ? `${lv.gapCount} kare planlı boşluk bırakılarak` : 'tek boşluk bırakmadan';
    toast(`Tersine üretildi: ${lv.W}×${lv.H} bavul ${gaps} döşendi, ${n} eşya kapılardan çıkarıldı, ${lv.solution.length} adımlık çözüm kurallarla yeniden oynanıp doğrulandı.`, 5600);
  });
  $('#fUndo').addEventListener('click', () => { doUndo(); });
  $('#fRestart').addEventListener('click', () => { closeFail(); loadLevel(G.idx); });
  $('#fClose').addEventListener('click', () => { closeFail(); toast('Vakum ya da Geri Al ile yer açmayı dene.'); });
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape') { el.buyOv.hidden = true; el.settingsOv.hidden = true; cancelBeltDrag(); if (G.mode === 'vacuum') { G.mode = 'idle'; updateHUD(); } }
    if (G.screen === 'play' && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); doUndo(); }
  });

  let failBase = '', failNote = '';
  function openFail(full) {
    if (G.failOpen || G.timeUp) return;
    G.failOpen = true;
    const fronts = G.belts.map(bl => bl.items[0]).filter(Boolean), lidsOnly = fronts.length > 0 && fronts.every(it => it.type === 'cap');
    PJA.levelFail({ reason: full ? 'full' : lidsOnly ? 'lid_stuck' : 'no_entry' });
    let txt = 'Bantların önündeki eşyaların hiçbiri kapısından içeri giremiyor ve içeride kıpırdayabilen eşya kalmadı.';
    if (full) txt = 'Bavul doldu ama bantlarda eşya kaldı. Havluları sıkıştırmak ya da Vakum kullanmak yer açar.';
    else if (lidsOnly) txt = 'Bantlarda kapak sırada ama takı kutusu yerine oturmuyor ve hiçbir eşya kıpırdayamıyor.';
    else if (G.level.gapCount > 0) txt = 'Yer var ama yolu kapalı ya da dağınık: bantların önündeki eşyaların hiçbiri içeri giremiyor ve içeride kıpırdayabilen eşya kalmadı.';
    failBase = txt; failNote = ''; adOffered.delete('fail_undo');
    renderFail();
    el.failOv.hidden = false; sfx.fail(); haptic([30, 60, 30]);
  }
  function renderFail() {
    const left = boostLeft('undo'), can = G.undo.length > 0;
    $('#failText').textContent = failNote || failBase;
    $('#fUndo').textContent = left > 0 && can ? `Son hamleyi geri al (${left})` : can ? `Geri al (${PRICES.undo} jeton)` : 'Geri alınacak hamle yok';
    $('#fUndo').disabled = !can;
    /* the free "continue": only when no undo is left, and once per level */
    adButton($('#fAd'), 'fail_undo', can && left <= 0 && !G.adUndo && Ads.canOffer(G.idx + 1), 'Reklam izle: son hamleyi geri al');
  }
  function closeFail() { el.failOv.hidden = true; G.failOpen = false; }

  /* ======================================================================
     WIN SEQUENCE — lid swings shut, zipper runs, contents press, confetti
     ====================================================================== */
  function buildLid() {
    const w = G.st.W, h = G.st.H, T = WALL_T, OW = w + 2 * T + 0.16, OH = h + 2 * T + 0.16, skirt = 0.62;
    const mat = new THREE.MeshPhysicalMaterial({ color: lin('#7FB8FF'), roughness: 0.12, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.1, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.2 });
    const rim = new THREE.MeshPhysicalMaterial({ color: lin('#2A3A66'), roughness: 0.4, clearcoat: 0.4, transparent: true, opacity: 0 });
    const pivot = new THREE.Group(); pivot.position.set(0, WALL_H, -OH / 2); suit.add(pivot);
    const lid = new THREE.Group(); pivot.add(lid);
    const plate = new THREE.Mesh(roundedBox(OW, 0.12, OH, 0.22, 3), mat); plate.position.set(0, skirt, OH / 2); plate.renderOrder = 5; lid.add(plate);
    const sk = 0.12;
    for (const [sw, sd, x, z] of [[OW, sk, 0, sk / 2], [OW, sk, 0, OH - sk / 2], [sk, OH, -OW / 2 + sk / 2, OH / 2], [sk, OH, OW / 2 - sk / 2, OH / 2]]) {
      const s = new THREE.Mesh(roundedBox(sw, skirt, sd, 0.05, 2), rim); s.position.set(x, 0, z); lid.add(s);
    }
    for (const k of [-1, 0, 1]) {
      const rib = new THREE.Mesh(roundedBox(0.16, 0.05, OH - 0.8, 0.025, 2), rim); rib.position.set(k * OW * 0.26, skirt + 0.12, OH / 2); lid.add(rib);
    }
    const handle = new THREE.Mesh(roundedBox(1.4, 0.12, 0.26, 0.06, 2), rim); handle.position.set(0, skirt + 0.12, OH - 0.45); lid.add(handle);
    return { pivot, mats: [mat, rim], OW, OH };
  }
  function buildZipper(OW, OH) {
    const y = WALL_H + 0.01, x = OW / 2 + 0.03, z = OH / 2 + 0.03, r = 0.3;
    const V = (a, b) => new THREE.Vector3(a, y, b);
    const path = new THREE.CurvePath();
    path.add(new THREE.LineCurve3(V(-x + r, -z), V(x - r, -z)));
    path.add(new THREE.QuadraticBezierCurve3(V(x - r, -z), V(x, -z), V(x, -z + r)));
    path.add(new THREE.LineCurve3(V(x, -z + r), V(x, z - r)));
    path.add(new THREE.QuadraticBezierCurve3(V(x, z - r), V(x, z), V(x - r, z)));
    path.add(new THREE.LineCurve3(V(x - r, z), V(-x + r, z)));
    path.add(new THREE.QuadraticBezierCurve3(V(-x + r, z), V(-x, z), V(-x, z - r)));
    path.add(new THREE.LineCurve3(V(-x, z - r), V(-x, -z + r)));
    path.add(new THREE.QuadraticBezierCurve3(V(-x, -z + r), V(-x, -z), V(-x + r, -z)));
    const SEG = 320, RAD = 6;
    const tube = new THREE.Mesh(new THREE.TubeGeometry(path, SEG, 0.045, RAD, false), M.zip);
    tube.geometry.setDrawRange(0, 0); suit.add(tube);
    const pull = new THREE.Group();
    const tab = new THREE.Mesh(roundedBox(0.2, 0.07, 0.34, 0.03, 2), M.metal); tab.castShadow = true; pull.add(tab);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.025, 8, 18), M.metal); ring.rotation.x = Math.PI / 2; ring.position.set(0, 0.06, 0.2); pull.add(ring);
    pull.visible = false; suit.add(pull);
    return { tube, pull, path, SEG, RAD };
  }
  function winSequence() {
    if (G.won) return;
    const close = !timerOff() && !!G.t0 && timeLeft() <= TIME.warn * 1000;   // closed in the last seconds
    G.won = true; G.mode = 'idle'; cancelBeltDrag(); closeFail(); stopTut(false);
    thawTime(true); pauseClock();                                            // the clock stops where the suitcase closed
    el.clockPill.classList.remove('warn', 'beat'); el.bFreeze.classList.remove('nudge');
    updateHUD();
    lock();
    const lid = buildLid(), zip = buildZipper(lid.OW, lid.OH);
    lid.pivot.rotation.x = -1.95;
    const groups = Array.from(meshes.values()).map(m => m.group);
    const tl = gsap.timeline({ onComplete: () => { unlock(); setTimeout(showResult, REDUCED ? 0 : 900); } });
    tl.add(() => { sfx.win(); toast((close ? 'KIL PAYI! ' : '') + (G.level.gapCount === 0 ? 'PERFECT PACK!' : 'PACKED!') + ' Kutu kapanıyor…', 1600, 'win'); }, 0.1)
      .to(lid.mats, { opacity: (i) => i === 0 ? 0.5 : 0.95, duration: 0.3 }, 0.2)
      .to(lid.pivot.rotation, { x: 0, duration: REDUCED ? 0.01 : 0.62, ease: 'power2.in' }, 0.3)
      .add(() => {
        sfx.thump(); hapticWin();
        groups.forEach(g => { gsap.killTweensOf(g.scale); g.scale.set(1, 1, 1); });
        if (!REDUCED) {
          gsap.to(groups.map(g => g.scale), { y: 0.86, duration: 0.1, ease: 'power2.out', yoyo: true, repeat: 1 });
          gsap.fromTo(root.scale, { y: 0.94, x: 1.03, z: 1.03 }, { y: 1, x: 1, z: 1, duration: 0.6, ease: 'elastic.out(1,0.4)' });
          puff(0, -lid.OH / 2, 8, lid.OW * 0.8, 0.5);
        }
      })
      .add(() => { zip.pull.visible = true; sfx.zip(0.95); })
      .to({ t: 0 }, {
        t: 1, duration: REDUCED ? 0.01 : 0.95, ease: 'power1.inOut',
        onUpdate: function () {
          const t = Math.min(0.9999, this.targets()[0].t);
          zip.tube.geometry.setDrawRange(0, Math.floor(t * zip.SEG) * zip.RAD * 6);
          const p = zip.path.getPointAt(t), tg = zip.path.getTangentAt(t);
          zip.pull.position.set(p.x, p.y + 0.05, p.z); zip.pull.rotation.y = Math.atan2(tg.x, tg.z);
        }
      })
      .add(() => { zip.tube.geometry.setDrawRange(0, Infinity); haptic(15); })
      .to(groups.map(g => g.scale), { y: 0.93, duration: 0.25, ease: 'power2.out' })
      .add(() => { confetti(); }, '-=0.1');
  }


  /* ---------- confetti (2D canvas) ---------- */
  const fx = $('#fx'), fctx = fx.getContext('2d');
  let confRaf = 0;
  function confetti() {
    if (REDUCED) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2), w = app.clientWidth, h = app.clientHeight;
    fx.width = w * dpr; fx.height = h * dpr; fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cols = PALETTE.concat(['#FFFFFF', '#FFE08A']), parts = [];
    for (let i = 0; i < 190; i++) {
      const left = i % 2 === 0, ang = (left ? -1 : -2.14) + (Math.random() - 0.5) * 0.7, sp = 9 + Math.random() * 9;
      parts.push({ x: left ? -10 : w + 10, y: h * 0.62, vx: Math.cos(ang) * sp * (left ? 1 : 1), vy: Math.sin(ang) * sp, r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.4,
        w: 6 + Math.random() * 7, h: 4 + Math.random() * 5, c: cols[i % cols.length], wob: Math.random() * 6 });
    }
    const t0 = performance.now();
    cancelAnimationFrame(confRaf);
    (function frame(now) {
      const t = (now - t0) / 1000;
      fctx.clearRect(0, 0, w, h);
      for (const p of parts) {
        p.vy += 0.32; p.vx *= 0.985; p.vy *= 0.985; p.x += p.vx; p.y += p.vy; p.r += p.vr; p.wob += 0.15;
        fctx.save(); fctx.translate(p.x, p.y); fctx.rotate(p.r); fctx.scale(1, Math.abs(Math.cos(p.wob)) * 0.8 + 0.2);
        fctx.fillStyle = p.c; fctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); fctx.restore();
      }
      if (t < 4.2) confRaf = requestAnimationFrame(frame); else fctx.clearRect(0, 0, w, h);
    })(t0);
  }

  /* ======================================================================
     LEVEL LIFECYCLE
     ====================================================================== */
  let introTimer = 0, spikeTimer = 0;
  /* level intros that talked about gates; the level book keeps its own text, these lines describe the belts.
     3 and 5 had none: they introduce the clock and Zaman Dondur */
  const INTRO_NOW = {
    1: 'Eşyalar bandın kapısından girer: tut ve yolu açık bir yere sürükle!',
    3: 'Saate dikkat: süre ilk hamlende başlar, bitmeden bavulu kapat!',
    5: 'Süre azalınca Zaman Dondur ile saati 15 saniye durdur.',
    4: 'Yeni: El konsolu 1×3. Uzun bir boşluk bul ya da kaydırarak aç.',
    13: 'Bantların önündeki eşyalara bak: büyüklere yer bırak.',
    25: 'Oklu eşyalar bavulda yalnızca ok yönünde kayar: doğru yere bırak.',
    35: 'Az boşluk: her bandın önündeki eşyayı tartarak seç.',
    64: 'Yeni: Organizer 2×3. Ona geniş bir boşluk sakla.'
  };
  const introOf = cfg => (cfg.n <= MAX_LEVEL && INTRO_NOW[cfg.n]) || cfg.intro;
  function loadLevel(i) {
    stopTut(false); cancelBeltDrag(); drag = null; follows.clear();
    gsap.globalTimeline.clear();
    cancelAnimationFrame(confRaf); fctx.clearRect(0, 0, fx.width, fx.height);
    const lv = E.buildLevel(i);
    if (!lv) { toast('Bu bavul üretilemedi, sıradakine geçiliyor.'); if (i < 200) loadLevel(i + 1); return; }
    G.idx = i; G.level = lv;
    G.st = { W: lv.W, H: lv.H, gates: lv.gates, blocks: E.cloneBlocks(lv.initial) };
    /* the level book still lists a Silkele allowance (src/levels.js is not edited): Zaman Dondur has its own */
    const lb = lv.cfg.boosters || {};
    G.belts = dealBelts(lv); G.undo = []; G.boost = { undo: lb.undo != null ? lb.undo : BOOSTERS.undo, vac: lb.vac != null ? lb.vac : BOOSTERS.vac, freeze: BOOSTERS.freeze };
    PJA.levelStart({ level: i + 1, tier: lv.cfg.tier, grid: lv.W + 'x' + lv.H, gaps: lv.gapCount, queue: lv.queue.length });
    G.moves = 0; G.boostersUsed = 0; G.powerUsed = 0; G.t0 = null; G.nextId = 5000; G.mode = 'idle'; G.busy = 0; G.won = false; G.adUndo = false;
    closeFail(); el.buyOv.hidden = true; el.timeOv.hidden = true; hideMarks();
    G.limitMs = timeLimit(lv); G.frozenMs = 0; G.freezeAt = null; G.timeUp = false; G.adTime = false; G.extraTime = 0; shownSec = -1;
    el.clockPill.classList.remove('frozen', 'warn', 'beat', 'out'); el.frost.classList.remove('on', 'ending'); el.bFreeze.classList.remove('nudge');
    root.rotation.set(0, 0, 0); root.position.set(0, 0, 0); root.scale.set(1, 1, 1);
    clearMeshes();
    buildSuitcase();
    syncAll(false); syncConveyors();
    $('#lvlNum').textContent = String(i + 1);
    el.timer.textContent = fmtClock(G.limitMs);
    pauseOv.hidden = true;
    $('#lvlName').textContent = lv.cfg.name;
    $('#lvlCode').textContent = lv.cfg.code;
    $('#lvlSize').textContent = lv.W + '×' + lv.H;
    const tier = lv.cfg.tier || 'normal';
    const pill = $('#lvlPill'), badge = $('#tierBadge');
    if (pill && badge) {
      pill.className = 'lean-pill level-pill ' + tier;
      if (tier === 'super') { badge.hidden = false; badge.className = 'tier-badge super'; badge.innerHTML = Q7.skull + '<span>SÜPER ZOR</span>'; }
      else if (tier === 'hard') { badge.hidden = false; badge.className = 'tier-badge hard'; badge.innerHTML = Q7.flame + '<span>ZOR</span>'; }
      else if (tier === 'easy') { badge.hidden = false; badge.className = 'tier-badge easy'; badge.innerHTML = '<span>FERAH</span>'; }
      else { badge.hidden = true; }
    }
    G.pauseAt = null;
    guide.mode = null; guide.prev = null; clearTimeout(guide.timer); clearTimeout(toastTimer); el.toast.classList.remove('show');
    /* the message line always keeps its slot in play, so the board never jumps when a hint appears */
    if (introOf(lv.cfg)) setGuide(introOf(lv.cfg), 'intro', null, (lv.cfg.tier === 'super' || lv.cfg.tier === 'hard') ? lv.cfg.tier : '');
    else { el.guideText.textContent = ''; el.guideBanner.hidden = false; el.guideBanner.classList.add('gone'); }
    const sb = $('#spikeBanner'), sc = $('#spikeCard'), st = $('#spikeTitle'), ss = $('#spikeSub');
    if (sb && (tier === 'hard' || tier === 'super')) {
      sc.className = 'spike-card ' + tier;
      ss.textContent = tier === 'super' ? `BÖLÜM ${i + 1} · SIFIR BOŞLUK` : `BÖLÜM ${i + 1} · AZ BOŞLUK`;
      st.textContent = tier === 'super' ? '💀 SÜPER ZOR' : '🔥 ZOR BÖLÜM';
      sb.hidden = false;
      sb.classList.remove('out');
      clearTimeout(spikeTimer); spikeTimer = setTimeout(() => { sb.classList.add('out'); spikeTimer = setTimeout(() => { sb.hidden = true; }, 320); }, 1250);
    } else if (sb) {
      sb.hidden = true;
    }
    updateHUD(); fitCamera();
    clearTimeout(introTimer);
    if (!REDUCED) {
      lock();
      let k = 0;
      const tl = gsap.timeline({ onComplete: unlock });
      for (const m of meshes.values()) {
        const y0 = m.group.position.y;
        m.group.position.y = 3.4;
        tl.to(m.group.position, { y: y0, duration: 0.42, ease: 'bounce.out' }, 0.1 + k * 0.08);
        k++;
      }
      suit.scale.set(0.92, 0.92, 0.92);
      tl.to(suit.scale, { x: 1, y: 1, z: 1, duration: 0.5, ease: 'back.out(2)' }, 0);
      if (!k) tl.to({}, { duration: 0.1 });
    }
    store.set('pj-level', String(i));
    scheduleTut(REDUCED ? 150 : 350);
  }

  /* ======================================================================
     RENDER LOOP
     ====================================================================== */
  let last = performance.now();
  function tick(now) {
    requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000), t = now / 1000; last = now;
    PJA.frame();
    if (G.screen === 'play' && !G.won) stepClock();
    /* the item waiting at each belt's front bobs gently: it is the one you can take (frozen time holds it still) */
    if (!REDUCED && G.freezeAt == null) for (const v of convViews.values()) {
      const f = v.front;
      if (f && !f.busy) f.group.position.y = v.slot.y + 0.035 * (0.5 + 0.5 * Math.sin(t * 3.2 + v.phase));
    }
    stepFollows(dt);
    if (halo && halo.visible) halo.material.opacity = 0.4 + 0.28 * Math.sin(t * 5);
    if (hero && hero.g.visible && !REDUCED) { hero.s.rotation.y = Math.sin(t * 0.55) * 0.34; hero.tag.rotation.z = Math.sin(t * 1.7) * 0.07; hero.ringM.emissiveIntensity = 0.25 + 0.15 * Math.sin(t * 2.4); }
    if (tut.kind) {
      const ar = app.getBoundingClientRect(), cr = canvas.getBoundingClientRect(), s = toScreen(tut.p, ar, cr);
      tutEl.hand.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) scale(${(1 - 0.14 * tut.press).toFixed(3)})`;
      tutEl.hand.style.opacity = tut.alpha.toFixed(3);
      if (tut.trail && tut.trailAlpha > 0.01) {
        const a = toScreen(tut.trail[0], ar, cr), b = toScreen(tut.trail[1], ar, cr), len = Math.hypot(b.x - a.x, b.y - a.y) || 1, k = Math.max(0, (len - 16) / len);
        tutEl.path.setAttribute('d', `M${a.x.toFixed(1)} ${a.y.toFixed(1)}L${(a.x + (b.x - a.x) * k).toFixed(1)} ${(a.y + (b.y - a.y) * k).toFixed(1)}`);
        tutEl.path.style.opacity = tut.trailAlpha.toFixed(3);
      } else tutEl.path.style.opacity = '0';
      setHoloAlpha(tut.fade);
    }
    renderer.render(scene, camera);
  }

  /* ---------- test hook: plays the generator's reference solution ---------- */
  window.__pj.pointerGrid = (x, y) => pointerGrid({ clientX: x, clientY: y });
  window.__pj.refresh = () => { syncAll(false); syncConveyors(); afterAction(); };
  window.__pj.save = () => save; window.__pj.showHome = (t) => showHome(t); window.__pj.enterPlay = i => enterPlay(i);
  window.__pj.tut = tut; window.__pj.tryTut = tryTut; window.__pj.planTut = planTut; window.__pj.resetTuts = resetTuts; window.__pj.screenOfPoint = p => toScreen(p, app.getBoundingClientRect(), canvas.getBoundingClientRect());
  window.__pj.openFail = full => openFail(full);
  /* the clock: limit and time left in ms, the freeze, out of time; clockSkip moves play time on by ms */
  window.__pj.clock = () => ({ limit: G.limitMs, left: timeLeft(), frozen: G.freezeAt != null, freezeLeft: freezeLeft(), up: G.timeUp,
    held: clockHeld(), running: !!G.t0 && G.pauseAt == null, extra: G.extraTime, label: el.timer.textContent });
  window.__pj.clockSkip = ms => { if (G.t0) G.t0 -= ms; };
  window.__pj.timeLimit = i => timeLimit(E.buildLevel(i)) / 1000;
  /* where a belt's waiting item is on screen (client px), for tests that drag it like a player */
  window.__pj.slotScreen = side => {
    const v = convViews.get(side); if (!v) return null;
    const p = v.slot.clone(); root.localToWorld(p); p.project(camera);
    const r = canvas.getBoundingClientRect();
    return { x: r.left + (p.x + 1) / 2 * r.width, y: r.top + (1 - p.y) / 2 * r.height };
  };
  window.__pj.conveyors = () => G.belts.map(b => { const v = convViews.get(b.side); return { side: b.side, count: b.items.length, front: b.items[0] ? b.items[0].id : null, shown: v && v.front ? v.front.id : null, badge: v ? v.count : null }; });
  window.__pj.reachSpots = (item, side) => reachSpots(item, side);
  window.__pj.reachPath = (item, side, x, y) => reachMap(item, side).pathTo(x, y);
  window.__pj.dealBelts = lv => dealBelts(lv);
  window.__pj.marks = () => marks.filter(m => m.visible && m.parent).map(m => ({ red: m.material.color.equals(MARK_NO) }))
    .concat(laneMarks.filter(m => m.visible && m.parent).map(() => ({ lane: true })));
  window.__pj.autoplay = function (speed, maxSteps) {
    speed = speed || 1;
    const sol = G.level.solution.slice(0, maxSteps || undefined);
    loadLevel(G.idx);
    let i = 0;
    const step = () => {
      if (G.busy) { setTimeout(step, 40); return; }
      if (i >= sol.length) return;
      const a = sol[i++];
      /* an 'enter' drops the item from whichever belt holds it, on the cell where the gate entry would have landed it */
      if (a.t === 'enter') {
        const belt = G.belts.find(bl => bl.items[0] && bl.items[0].id === a.id), item = belt.items[0];
        const opt = E.entryOptions(G.st, item, G.st.gates[a.gi]).find(o => o.offset === a.offset);
        dropFromBelt(belt.side, opt.ex, opt.ey);
      }
      else if (a.t === 'slide') { const b = E.blockById(G.st, a.id); commitSlide(b, a.to.x, a.to.y, true); afterAction(); }
      else if (a.t === 'compress') { const b = E.blockById(G.st, a.id); commitCompress(b, b.x, b.y, a.dir); afterAction(); }
      else if (a.t === 'cap') dropFromBelt(G.belts.find(bl => bl.items[0] && bl.items[0].type === 'cap' && bl.items[0].baseId === a.baseId).side);
      setTimeout(step, 260 / speed);
    };
    setTimeout(step, 1200);
  };

  /* ---------- boot ---------- */
  function start(data) {
    PJA.setStats(() => ({ moves: G.moves, boostersUsed: G.boostersUsed, powerUsed: G.powerUsed, queueLeft: G.st ? beltItems().length : null,
      fillPct: G.st ? Math.round(E.filledCount(G.st) / (G.st.W * G.st.H) * 100) : null }));
    setSoundIcon(); setHapticsIcon();
    deliverPurchases();                // anything paid for but not written before the app last closed, and the no-ads entitlement
    $('#helpItems').innerHTML = ['perfume', 'passport', 'console', 'towel', 'kit', 'organizer', 'jewelry', 'lid', 'divider']
      .map(k => `<img src="${iconOf(k)}" alt="" title="${ITEM_NAME[k]}">`).join('');
    $('#hCoinIco').innerHTML = Q8.gcoin(true);
    $('#hCoinPlus').addEventListener('click', () => { sfx.unlock(); sfx.click(); setTab('shop'); });
    if ($('#hudCoinIco')) $('#hudCoinIco').innerHTML = coinSVG(46, true);
    $('#chestIco').innerHTML = Q8.chest;
    document.querySelectorAll('#resStars .rstar').forEach(n => { n.innerHTML = bigStarSVG(); });
    $('#resPile').innerHTML = [[8, 40, 52], [44, 44, 56], [80, 40, 52], [26, 18, 54], [62, 18, 54], [44, 0, 58]].map(([x, y, z]) => `<span style="position:absolute;left:${x}px;top:${y}px">${coinSVG(z)}</span>`).join('');
    buildHero();
    const q = !Native.isNative && /[?&#]level=(\d+)/.exec(location.search + location.hash);   // debug: web only
    if (q) enterPlay(Math.max(1, parseInt(q[1], 10)) - 1);
    else if (data && data.screen === 'play' && typeof data.idx === 'number') enterPlay(data.idx);
    else showHome('home');
    const ro = new ResizeObserver(() => fitView()); ro.observe(app); ro.observe(el.hudBottom); ro.observe(el.hudTop); ro.observe(el.home);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { heroTagFor = 0; setHeroLevel(nextLevel()); redrawBadges(); fitView(); });
    requestAnimationFrame(tick);
    app.classList.add('ready');
    Native.hideSplash();
  }
  const hot = !Native.isNative && window.claude && window.claude.hot;
  if (hot && hot.snapshot) { try { hot.snapshot(() => ({ idx: G.idx, screen: G.screen })); } catch (e) { /* ignore */ } }
  if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {});
});
