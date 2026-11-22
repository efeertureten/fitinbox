#!/usr/bin/env node
/* Export every visual of the game into assets/, with a catalog: assets/KATALOG.md and assets/katalog.html.
   Needs a fresh app build (node tools/build.js --target app). Usage: node tools/export_assets.js [--inline <file.html>]
     assets/ui/       inline SVG icons as standalone .svg (their gradients included) + .png previews
     assets/3d/       the code-drawn Three.js items and scene, rendered on a transparent background
     assets/art/      raster art: home picture, splash, app icon
     assets/screens/  the screens as a player sees them, for context
     assets/items/    the item illustrations (already kept here by tools/make_icons.py)
   Nothing in the game reads assets/ui, 3d, art or screens: they are a copy to look at and replace from.
   Where each one really lives (the place to change it) is in the catalog's "Kaynak" column. */
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');
const { webkit } = require('playwright');

const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'www');
const OUT = path.join(ROOT, 'assets');
const GAME = fs.readFileSync(path.join(ROOT, 'src', 'game.js'), 'utf8');
const PAGE = fs.readFileSync(path.join(ROOT, 'src', 'page.html'), 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------- SVG markup that only exists inside src/game.js ---------- */
const constSvg = name => {
  const m = GAME.match(new RegExp(`const ${name} = '(<svg[^']*)'`));
  if (!m) throw new Error('not found in game.js: ' + name);
  return m[1];
};
const svgEntry = name => {
  const m = GAME.match(new RegExp(`\\b${name}: '(<svg[^']*)'`));
  if (!m) throw new Error('not found in game.js SVG: ' + name);
  return m[1];
};
const STAR_PATH = GAME.match(/const STAR_PATH = '([^']+)'/)[1];
const starTpl = GAME.match(/function starSVG\(filled, sz\) \{\s*return (`[^`]*`);/)[1];
const bigStarTpl = GAME.match(/function bigStarSVG\(\) \{\s*const id = [^;]+;\s*return (`[\s\S]*?`);\s*\}/)[1];
const starSVG = new Function('filled', 'sz', 'STAR_PATH', 'return ' + starTpl);
const bigStarSVG = new Function('id', 'STAR_PATH', 'return ' + bigStarTpl);
const frostUri = PAGE.match(/#frostFx::before, #frostFx::after \{[^}]*url\("data:image\/svg\+xml,([^"]+)"\)/)[1];

/* ---------- the catalog: every visual, where it shows, where it comes from ----------
   ui: from = a DOM selector (sel), a page expression (js) or markup (svg); color = what currentColor stands for */
const UI = [
  { group: 'Booster düğmeleri', items: [
    { id: 'booster-undo', name: 'Geri Al', use: 'Alt şerit, market, satın alma kartı', src: 'src/page.html #bUndo (satır içi SVG)', sel: '#bUndo .orb svg' },
    { id: 'booster-vacuum', name: 'Vakum (süpürge)', use: 'Alt şerit, market, satın alma kartı', src: 'src/page.html #bVac (satır içi SVG)', sel: '#bVac .orb svg' },
    { id: 'booster-freeze', name: 'Zaman Dondur (buzlu kronometre)', use: 'Alt şerit, market, satın alma kartı', src: 'src/page.html #bFreeze (satır içi SVG, q7Ice gradyanları)', sel: '#bFreeze .orb svg' }
  ] },
  { group: 'Oyun üst şeridi', items: [
    { id: 'coin-glow', name: 'Jeton (parlak)', use: 'Oyun içi jeton kapsülü, ödüller, jeton paketleri', src: 'src/hud-icons.js Q7.coin(true)', js: 'Q7.coin(true)' },
    { id: 'coin-plain', name: 'Jeton (sade)', use: 'Düğmelerdeki fiyatlar (+30 sn, satın al), market', src: 'src/hud-icons.js Q7.coin(false)', js: 'Q7.coin(false)' },
    { id: 'hud-restart', name: 'Yeniden başlat', use: 'Sol üst mor düğme', src: 'src/page.html #btnRestart', sel: '#btnRestart svg' },
    { id: 'hud-pause', name: 'Duraklat', use: 'Sağ üst mor düğme', src: 'src/page.html #btnPause', sel: '#btnPause svg' },
    { id: 'hud-clock', name: 'Saat (sayaç)', use: 'Süre kapsülü', src: 'src/page.html .clock-ico', sel: '#centerStatusPill .clock-ico' },
    { id: 'hud-frost', name: 'Kar tanesi (donmuş sayaç)', use: 'Zaman Dondur açıkken süre kapsülü', src: 'src/page.html .frost-ico', sel: '#centerStatusPill .frost-ico', color: '#CFF5FF' },
    { id: 'tier-flame', name: 'Alev (ZOR rozeti)', use: 'ZOR bölüm rozeti', src: 'src/hud-icons.js Q7.flame', js: 'Q7.flame' },
    { id: 'tier-skull', name: 'Kurukafa (SÜPER ZOR rozeti)', use: 'SÜPER ZOR rozeti, rehber satırı', src: 'src/hud-icons.js Q7.skull', js: 'Q7.skull' }
  ] },
  { group: 'Rehber satırı ikonları', items: [
    { id: 'guide-bulb', name: 'Ampul (ipucu)', use: 'Rehber satırında bilgi mesajları', src: 'src/hud-icons.js Q7.bulb', js: 'Q7.bulb' },
    { id: 'guide-check', name: 'Onay (başarı)', use: 'Rehber satırında başarı mesajları', src: 'src/hud-icons.js Q7.check', js: 'Q7.check' },
    { id: 'guide-alert', name: 'Uyarı', use: 'Rehber satırında uyarılar', src: 'src/hud-icons.js Q7.alert', js: 'Q7.alert' },
    { id: 'guide-alert-flame', name: 'Alevli uyarı (zor bölüm)', use: 'Zor bölüm açılış mesajı', src: 'src/hud-icons.js Q7.alertFlame', js: 'Q7.alertFlame' },
    { id: 'guide-hand', name: 'El (öğretici mesajı)', use: 'El ipucu mesajları', src: 'src/hud-icons.js Q7.hand', js: 'Q7.hand' },
    { id: 'tutorial-hand', name: 'Öğretici el (bavul üstünde)', use: 'El ipuçlarında hareket eden el', src: 'src/page.html .tut-hand-svg', sel: '.tut-hand-svg' }
  ] },
  { group: 'Kartlar ve uyarılar', items: [
    { id: 'timeup-alarm', name: 'Çalar saat (Süre Doldu)', use: 'Süre Doldu kartı', src: 'src/page.html #timeOv .tu-clock', sel: '#timeOv .tu-clock svg' },
    { id: 'ad-play', name: 'Reklam izle', use: 'Ödüllü reklam düğmeleri', src: 'src/game.js AD_ICO', svg: constSvg('AD_ICO') },
    { id: 'noads', name: 'Reklamsız oyna', use: 'Markette Reklamsız oyna', src: 'src/game.js NOADS_ICO', svg: constSvg('NOADS_ICO') },
    { id: 'frost-flakes', name: 'Buz efekti kar taneleri', use: 'Zaman Dondur açıkken ekran köşeleri', src: 'src/page.html #frostFx (CSS içinde data URI)', svg: decodeURIComponent(frostUri), color: '#9FDCFF' }
  ] },
  { group: 'Ana sayfa', items: [
    { id: 'home-star', name: 'Yıldız (toplam yıldız kapsülü)', use: 'Ana sayfa sol üst', src: 'src/page.html .star-pill', sel: '.star-pill .pill-ico svg' },
    { id: 'home-coin', name: 'Jeton (ana sayfa)', use: 'Ana sayfa jeton kapsülü', src: 'src/home-icons.js Q8.gcoin(true)', js: 'Q8.gcoin(true)' },
    { id: 'home-plus', name: 'Jeton + düğmesi', use: 'Ana sayfa jeton kapsülü', src: 'src/page.html #hCoinPlus', sel: '#hCoinPlus svg' },
    { id: 'home-settings', name: 'Ayarlar dişlisi', use: 'Ana sayfa sağ üst', src: 'src/page.html #btnSettings', sel: '#btnSettings svg' },
    { id: 'home-chest', name: 'Yıldız sandığı', use: 'Ana sayfa sandık kartı', src: 'src/home-icons.js Q8.chest', js: 'Q8.chest' },
    { id: 'tab-shop', name: 'Market sekmesi', use: 'Alt menü', src: 'src/page.html .tab[data-tab=shop]', sel: '.tab[data-tab=shop] svg' },
    { id: 'tab-home', name: 'Ana Sayfa sekmesi', use: 'Alt menü', src: 'src/page.html .tab[data-tab=home]', sel: '.tab[data-tab=home] svg' },
    { id: 'tab-map', name: 'Bölümler sekmesi', use: 'Alt menü', src: 'src/page.html .tab[data-tab=map]', sel: '.tab[data-tab=map] svg' }
  ] },
  { group: 'Sonuç, harita ve ayarlar', items: [
    { id: 'result-star', name: 'Büyük yıldız', use: 'Sonuç ekranındaki üç yıldız', src: 'src/game.js bigStarSVG', svg: bigStarSVG('xstar', STAR_PATH) },
    { id: 'star-on', name: 'Küçük yıldız (dolu)', use: 'Sonuç hedefleri, harita', src: 'src/game.js starSVG(true)', svg: starSVG(true, 40, STAR_PATH) },
    { id: 'star-off', name: 'Küçük yıldız (boş)', use: 'Sonuç hedefleri, harita', src: 'src/game.js starSVG(false)', svg: starSVG(false, 40, STAR_PATH) },
    { id: 'result-hourglass', name: 'Kum saati (süre)', use: 'Sonuç ekranı', src: 'src/page.html .res-time', sel: '.res-time svg' },
    { id: 'map-lock', name: 'Kilit', use: 'Haritada kilitli bölümler', src: 'src/game.js LOCK_SVG', svg: constSvg('LOCK_SVG'), color: '#8E86C9' },
    { id: 'set-sound-on', name: 'Ses açık', use: 'Ayarlar', src: 'src/game.js SVG.soundOn', svg: svgEntry('soundOn'), color: '#18213D' },
    { id: 'set-sound-off', name: 'Ses kapalı', use: 'Ayarlar', src: 'src/game.js SVG.soundOff', svg: svgEntry('soundOff'), color: '#18213D' },
    { id: 'set-haptics-on', name: 'Titreşim açık', use: 'Ayarlar', src: 'src/game.js SVG.hapticsOn', svg: svgEntry('hapticsOn'), color: '#18213D' },
    { id: 'set-haptics-off', name: 'Titreşim kapalı', use: 'Ayarlar', src: 'src/game.js SVG.hapticsOff', svg: svgEntry('hapticsOff'), color: '#18213D' }
  ] }
];

/* the code-drawn 3D items: one block of each kind, alone in the scene (src/game.js buildBlockGroup and friends) */
const B = (o) => Object.assign({ type: 'block', color: 3, axis: 'free', soft: false, softAxis: null, compressed: false, base: false, capped: false, sock: false, fixed: false }, o);
const THREE_D = [
  { id: 'perfume', name: 'Parfüm 1×1', src: 'src/game.js buildPerfume', block: B({ item: 'perfume', w: 1, h: 1 }) },
  { id: 'joker', name: 'Joker parfüm 1×1 (Vakum verir)', src: 'src/game.js buildPerfume(joker)', block: B({ item: 'perfume', w: 1, h: 1, sock: true }) },
  { id: 'passport', name: 'Pasaport 1×2', src: 'src/game.js buildPassport', block: B({ item: 'passport', w: 2, h: 1 }) },
  { id: 'passport-arrow', name: 'Oklu pasaport (yalnızca ok yönünde kayar)', src: 'src/game.js buildPassport + arrowGeo', block: B({ item: 'passport', w: 2, h: 1, axis: 'h' }) },
  { id: 'console', name: 'El konsolu 1×3', src: 'src/game.js buildConsole', block: B({ item: 'console', w: 3, h: 1 }) },
  { id: 'kit', name: 'İlk yardım çantası 2×2', src: 'src/game.js buildKit', block: B({ item: 'kit', w: 2, h: 2 }) },
  { id: 'organizer', name: 'Organizer 2×3', src: 'src/game.js buildOrganizer', block: B({ item: 'organizer', w: 3, h: 2 }) },
  { id: 'towel', name: 'Plaj havlusu 1×3', src: 'src/game.js buildTowel', block: B({ item: 'towel', w: 3, h: 1, soft: true, softAxis: 'x' }) },
  { id: 'towel-compressed', name: 'Büzüşmüş havlu 1×2', src: 'src/game.js buildTowel(compressed)', block: B({ item: 'towel', w: 2, h: 1, soft: true, softAxis: 'x', compressed: true }) },
  { id: 'jewelry', name: 'Takı kutusu 2×2 (açık)', src: 'src/game.js buildJewelry', block: B({ item: 'jewelry', w: 2, h: 2, base: true }) },
  { id: 'jewelry-lid', name: 'Takı kutusu, şeffaf kapağı takılı', src: 'src/game.js buildJewelry(capped) + buildLidGroup', block: B({ item: 'jewelry', w: 2, h: 2, base: true, capped: true }) },
  { id: 'divider', name: 'Sabit bölme 1×1', src: 'src/game.js buildDivider', block: B({ item: 'divider', w: 1, h: 1, fixed: true, color: -1 }) }
];

const SCREENS = [
  { id: 'home', name: 'Ana sayfa' },
  { id: 'play', name: 'Oyun ekranı (61. bölüm)' },
  { id: 'help', name: 'Nasıl Oynanır' },
  { id: 'shop', name: 'Market' },
  { id: 'map', name: 'Bölümler haritası' },
  { id: 'timeup', name: 'Süre Doldu kartı' },
  { id: 'result', name: 'Sonuç ekranı' }
];

/* ---------- in the page: an SVG with the gradients it borrows from the shared sprite sheets ---------- */
function standalonePage(spec) {
  const NS = 'http://www.w3.org/2000/svg';
  let el;
  if (spec.sel) {
    const orig = document.querySelector(spec.sel);
    el = orig.cloneNode(true);
    /* paint that comes from the page's CSS classes becomes attributes, so the file looks the same on its own */
    const on = [orig, ...orig.querySelectorAll('*')], cn = [el, ...el.querySelectorAll('*')];
    on.forEach((n, i) => {
      if (!i || !n.getAttribute('class')) return;
      const cs = getComputedStyle(n);
      for (const p of ['fill', 'stroke', 'stroke-width', 'stroke-linejoin', 'stroke-linecap', 'opacity']) { const v = cs.getPropertyValue(p); if (v) cn[i].setAttribute(p, v); }
      cn[i].removeAttribute('class');
    });
  } else {
    const box = document.createElement('div');
    box.innerHTML = spec.js ? eval(spec.js) : spec.svg;   // eslint-disable-line no-eval
    el = box.querySelector('svg');
  }
  const color = spec.color || (spec.sel ? getComputedStyle(document.querySelector(spec.sel)).color : '#18213D');
  const own = new Set(Array.from(el.querySelectorAll('[id]')).map(n => n.id));
  const defs = document.createElementNS(NS, 'defs');
  const refs = node => {
    const out = [];
    for (const n of [node, ...node.querySelectorAll('*')]) for (const a of Array.from(n.attributes || [])) {
      for (const m of a.value.matchAll(/url\(#([^)]+)\)/g)) out.push(m[1]);
      if ((a.name === 'href' || a.name === 'xlink:href') && a.value[0] === '#') out.push(a.value.slice(1));
    }
    return out;
  };
  const queue = refs(el);
  while (queue.length) {
    const id = queue.shift();
    if (own.has(id)) continue;
    const src = document.getElementById(id);
    if (!src) continue;
    const copy = src.cloneNode(true); own.add(id); defs.appendChild(copy); queue.push(...refs(copy));
  }
  if (defs.childNodes.length) el.insertBefore(defs, el.firstChild);
  ['class', 'aria-hidden', 'focusable', 'width', 'height', 'style'].forEach(a => el.removeAttribute(a));
  el.setAttribute('xmlns', NS);
  el.setAttribute('style', `color:${color};overflow:visible`);
  return el.outerHTML.replace(/ xmlns:xlink="[^"]*"/g, '');
}

/* ---------- in the page: one object of the scene, alone, on a transparent background ---------- */
function shotPage(o) {
  const THREE = window.THREE, R = __pj.renderer, scene = __pj.scene, root = __pj.root;
  const keep = o.keep;   // root children to draw
  const hidden = [];
  for (const c of root.children) if (!keep.includes(c) && c.visible) { c.visible = false; hidden.push(c); }
  for (const c of scene.children) if (c !== root && !c.isLight && c.type !== 'Object3D' && c.visible) { c.visible = false; hidden.push(c); }
  const box = new THREE.Box3();
  for (const k of keep) box.expandByObject(k);
  const c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
  const cam = new THREE.PerspectiveCamera(26, 1, 0.1, 400);
  const pitch = THREE.MathUtils.degToRad(o.pitch || 48), yaw = THREE.MathUtils.degToRad(o.yaw == null ? -24 : o.yaw);
  const dist = (sz.length() / 2) / Math.sin(THREE.MathUtils.degToRad(13)) * (o.zoom || 1);
  cam.position.set(c.x + dist * Math.cos(pitch) * Math.sin(yaw), c.y + dist * Math.sin(pitch), c.z + dist * Math.cos(pitch) * Math.cos(yaw));
  cam.lookAt(c); cam.updateMatrixWorld();
  const S = o.size * 2, rt = new THREE.WebGLRenderTarget(S, S);
  rt.texture.encoding = THREE.sRGBEncoding;
  const prev = R.getRenderTarget(), clear = R.getClearAlpha();
  R.setRenderTarget(rt); R.setClearColor(0x000000, 0); R.clear(); R.render(scene, cam);
  const buf = new Uint8Array(S * S * 4); R.readRenderTargetPixels(rt, 0, 0, S, S, buf);
  R.setRenderTarget(prev); R.setClearColor(0x000000, clear); rt.dispose();
  for (const h of hidden) h.visible = true;
  const big = document.createElement('canvas'); big.width = big.height = S;
  const bx = big.getContext('2d'), img = bx.createImageData(S, S);
  for (let y = 0; y < S; y++) img.data.set(buf.subarray((S - 1 - y) * S * 4, (S - y) * S * 4), y * S * 4);
  for (let i = 0; i < img.data.length; i += 4) {   // blending left the colour multiplied by alpha
    const a = img.data[i + 3];
    if (a > 0 && a < 255) for (let k = 0; k < 3; k++) img.data[i + k] = Math.min(255, Math.round(img.data[i + k] * 255 / a));
  }
  bx.putImageData(img, 0, 0);
  const out = document.createElement('canvas'); out.width = out.height = o.size;
  const ox = out.getContext('2d'); ox.imageSmoothingQuality = 'high'; ox.drawImage(big, 0, 0, o.size, o.size);
  return out.toDataURL('image/png').split(',')[1];
}

async function main() {
  if (!fs.existsSync(path.join(WWW, 'index.html'))) throw new Error('www/index.html yok: önce node tools/build.js --target app');
  for (const d of ['ui', '3d', 'art', 'screens']) { fs.rmSync(path.join(OUT, d), { recursive: true, force: true }); fs.mkdirSync(path.join(OUT, d), { recursive: true }); }
  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(req.url.split('?')[0]), f = path.join(WWW, p === '/' ? 'index.html' : p);
    fs.readFile(f, (err, data) => {
      if (err) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'Content-Type': f.endsWith('.html') ? 'text/html; charset=utf-8' : f.endsWith('.js') ? 'text/javascript' : f.endsWith('.woff2') ? 'font/woff2' : 'application/octet-stream' });
      res.end(data);
    });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await webkit.launch();
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  await ctx.addInitScript(() => {
    localStorage.setItem('pj-analytics-off', '1'); localStorage.setItem('pj-analytics-seen', '1'); localStorage.setItem('pj-seen-help', '1');
    window.__pjNoTimer = true;
  });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(base, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__pj && window.__pj.G && window.__pj.save && document.getElementById('app').classList.contains('ready'), null, { timeout: 60000 });
  await sleep(800);
  await page.evaluate(`window.__shot = ${shotPage.toString()};`);   // shotPageWrap calls it in the page

  /* ---- icons ---- */
  const prev = await browser.newPage({ deviceScaleFactor: 2 });
  const shots = {};
  for (const g of UI) for (const it of g.items) {
    const svg = await page.evaluate(standalonePage, { sel: it.sel, js: it.js, svg: it.svg, color: it.color });
    fs.writeFileSync(path.join(OUT, 'ui', it.id + '.svg'), svg + '\n');
    await prev.setContent(`<html><body style="margin:0;background:transparent"><div id="b" style="display:inline-block;padding:14px">${svg.replace('<svg ', '<svg width="128" height="128" ')}</div></body></html>`);
    await prev.locator('#b').screenshot({ path: path.join(OUT, 'ui', it.id + '.png'), omitBackground: true });
    shots[it.id] = true;
  }
  await prev.close();

  /* ---- 3D items, the empty suitcase with its belts, the full board, the closed suitcase ---- */
  await page.evaluate(() => { __pj.enterPlay(85); });
  await page.waitForFunction(() => __pj.G.screen === 'play' && __pj.G.busy === 0, null, { timeout: 30000 });
  await sleep(600);
  const board = await page.evaluate(shotPageWrap, { what: 'board' });
  fs.writeFileSync(path.join(OUT, '3d', 'board-level.png'), Buffer.from(board, 'base64'));
  const empty = await page.evaluate(shotPageWrap, { what: 'empty' });
  fs.writeFileSync(path.join(OUT, '3d', 'suitcase-conveyors.png'), Buffer.from(empty, 'base64'));
  for (const it of THREE_D) {
    const png = await page.evaluate(shotPageWrap, { what: 'block', block: it.block });
    fs.writeFileSync(path.join(OUT, '3d', it.id + '.png'), Buffer.from(png, 'base64'));
  }
  /* screens need a clean level again */
  await page.evaluate(() => { __pj.enterPlay(60); });
  await page.waitForFunction(() => __pj.G.screen === 'play' && __pj.G.busy === 0, null, { timeout: 30000 });
  await sleep(1800);
  await page.screenshot({ path: path.join(OUT, 'screens', 'play.jpg'), type: 'jpeg', quality: 82 });
  await page.evaluate(() => { document.getElementById('helpOv').hidden = false; });
  await sleep(500);
  await page.screenshot({ path: path.join(OUT, 'screens', 'help.jpg'), type: 'jpeg', quality: 82 });
  await page.evaluate(() => { document.getElementById('helpOv').hidden = true; });
  /* out of time on level 7 */
  await page.evaluate(() => { window.__pjNoTimer = false; __pj.enterPlay(6); });
  await page.waitForFunction(() => __pj.G.screen === 'play' && __pj.G.busy === 0, null, { timeout: 30000 });
  await page.evaluate(() => { __pj.autoplay(8, 3); });
  await page.waitForFunction(() => __pj.G.undo.length >= 3 && __pj.G.busy === 0, null, { timeout: 30000 });
  await page.evaluate(() => { __pj.clockSkip(__pj.clock().left + 200); });
  await sleep(1400);
  await page.screenshot({ path: path.join(OUT, 'screens', 'timeup.jpg'), type: 'jpeg', quality: 82 });
  await page.evaluate(() => { window.__pjNoTimer = true; __pj.enterPlay(6); });
  await page.waitForFunction(() => __pj.G.screen === 'play' && __pj.G.busy === 0, null, { timeout: 30000 });
  await page.evaluate(() => { __pj.autoplay(8); });
  await page.waitForFunction(() => __pj.G.screen === 'result', null, { timeout: 120000 });
  await sleep(3200);
  await page.screenshot({ path: path.join(OUT, 'screens', 'result.jpg'), type: 'jpeg', quality: 82 });
  const closed = await page.evaluate(shotPageWrap, { what: 'all' });
  fs.writeFileSync(path.join(OUT, '3d', 'suitcase-closed.png'), Buffer.from(closed, 'base64'));
  await page.evaluate(() => { __pj.showHome('home'); });
  await sleep(1200);
  await page.screenshot({ path: path.join(OUT, 'screens', 'home.jpg'), type: 'jpeg', quality: 82 });
  await page.evaluate(() => { __pj.showHome('shop'); });
  await sleep(700);
  await page.screenshot({ path: path.join(OUT, 'screens', 'shop.jpg'), type: 'jpeg', quality: 82 });
  await page.evaluate(() => { __pj.showHome('map'); });
  await sleep(700);
  await page.screenshot({ path: path.join(OUT, 'screens', 'map.jpg'), type: 'jpeg', quality: 82 });

  /* ---- raster art ---- */
  const homeArt = PAGE.match(/id="homeArt"[^>]*src="data:image\/webp;base64,([^"]+)"/)[1];
  fs.writeFileSync(path.join(OUT, 'art', 'home-art.webp'), Buffer.from(homeArt, 'base64'));
  const xc = path.join(ROOT, 'ios', 'App', 'App', 'Assets.xcassets');
  fs.copyFileSync(path.join(xc, 'Splash.imageset', 'splash-2732x2732.png'), path.join(OUT, 'art', 'splash.png'));
  fs.copyFileSync(path.join(xc, 'AppIcon.appiconset', 'AppIcon-512@2x.png'), path.join(OUT, 'art', 'app-icon.png'));
  const sizes = await page.evaluate(async files => {
    const out = {};
    for (const [k, url] of Object.entries(files)) { const im = new Image(); im.src = url; await im.decode(); out[k] = im.naturalWidth + '×' + im.naturalHeight; }
    return out;
  }, { home: 'data:image/webp;base64,' + homeArt });
  await browser.close(); server.close();
  if (errs.length) throw new Error('sayfa hatası: ' + errs.join(' | '));

  writeCatalog(sizes);
  console.log('assets/ güncellendi: ' + ['ui', '3d', 'art', 'screens'].map(d => `${d} ${fs.readdirSync(path.join(OUT, d)).length}`).join(', '));
}

/* page side of the 3D shots: picks what to keep visible, then calls shotPage */
function shotPageWrap(o) {
  const G = __pj.G, root = __pj.root;
  const isBlock = c => { let yes = false; c.traverse(n => { if (n.isMesh && n.userData.blockId != null) yes = true; }); return yes; };
  if (o.what === 'block') {
    const b = Object.assign({ id: 9001 }, o.block);
    b.x = Math.floor((G.st.W - b.w) / 2); b.y = Math.floor((G.st.H - b.h) / 2);
    G.st.blocks = [b];
    __pj.refresh();
    const g = root.children.find(c => { let hit = false; c.traverse(n => { if (n.isMesh && n.userData.blockId === 9001) hit = true; }); return hit; });
    return window.__shot({ keep: [g], size: 512 });
  }
  if (o.what === 'empty') return window.__shot({ keep: root.children.filter(c => c.visible && !isBlock(c)), size: 1024, pitch: 58, yaw: 0, zoom: 0.76 });
  return window.__shot({ keep: root.children.filter(c => c.visible), size: 1024, pitch: 58, yaw: 0, zoom: 0.76 });
}

function writeCatalog(sizes) {
  const rel = (dir, f) => `${dir}/${f}`;
  const items = ['perfume', 'passport', 'console', 'kit', 'organizer', 'towel', 'jewelry', 'lid', 'divider'];
  const ITEM_TR = { perfume: 'Parfüm', passport: 'Pasaport', console: 'El konsolu', kit: 'İlk yardım çantası', organizer: 'Organizer', towel: 'Plaj havlusu', jewelry: 'Takı kutusu', lid: 'Şeffaf kapak', divider: 'Sabit bölme' };
  const sections = [];
  sections.push({ title: 'Resimler (raster)', note: 'Oyuna resim dosyası olarak giren görseller.', rows: [
    { img: 'art/home-art.webp', name: 'Ana sayfa resmi (karakterler ve bavul)', file: 'art/home-art.webp', use: `Ana sayfa arka planı (${sizes.home})`, src: 'src/page.html #homeArt (base64 gömülü)' },
    { img: 'art/splash.png', name: 'Açılış ekranı (splash)', file: 'art/splash.png', use: 'iOS açılışı (2732×2732)', src: 'ios/App/App/Assets.xcassets/Splash.imageset (aynı resmin 3 kopyası)' },
    { img: 'art/app-icon.png', name: 'Uygulama ikonu', file: 'art/app-icon.png', use: 'iPhone ana ekranı, App Store (1024×1024)', src: 'ios/App/App/Assets.xcassets/AppIcon.appiconset' }
  ] });
  sections.push({ title: 'Eşya çizimleri (2D)', note: 'Nasıl Oynanır ekranında görünür. 3D eşyalar bu çizimlere bakılarak kodla modellendi. Değiştirmek için: 512 px şeffaf PNG’leri tools/make_icons.py ile işle (assets/items ve src/icons.js birlikte güncellenir).', rows:
    items.map(k => ({ img: rel('items', k + '.webp'), name: ITEM_TR[k], file: rel('items', k + '.webp'), use: 'Nasıl Oynanır ekranı', src: 'assets/items + src/icons.js (tools/make_icons.py)' })) });
  sections.push({ title: '3D eşyalar ve sahne (kodla çizilir)', note: 'Bunlar resim değil, src/game.js’te Three.js ile çiziliyor; burada oyunun kendi sahnesinden çekilmiş görüntüleri var. Değiştirmek için ya o fonksiyonların kodu değişir ya da eşyalar resim/3D model dosyası kullanacak şekilde yeniden yazılır.', rows: [
    ...THREE_D.map(t => ({ img: rel('3d', t.id + '.png'), name: t.name, file: rel('3d', t.id + '.png'), use: 'Bavul ve bantlar', src: t.src })),
    { img: '3d/suitcase-conveyors.png', name: 'Boş bavul ve bantlar', file: '3d/suitcase-conveyors.png', use: 'Oyun sahnesi', src: 'src/game.js buildSuitcase, buildConveyor' },
    { img: '3d/board-level.png', name: 'Dolu sahne (86. bölüm başlangıcı)', file: '3d/board-level.png', use: 'Oyun sahnesi', src: 'src/game.js' },
    { img: '3d/suitcase-closed.png', name: 'Kapanmış bavul (kazanınca cam kapak ve fermuar)', file: '3d/suitcase-closed.png', use: 'Kazanma animasyonu', src: 'src/game.js buildLid, buildZipper' }
  ] });
  for (const g of UI) sections.push({ title: 'İkonlar: ' + g.group, rows: g.items.map(it => ({ img: rel('ui', it.id + '.png'), name: it.name, file: `ui/${it.id}.svg (+ .png)`, use: it.use, src: it.src })) });
  sections.push({ title: 'Ekranlar (bağlam için)', note: 'Düğmeler, kartlar, kapsüller ve mor arka plan dosya değil, src/page.html’deki CSS ile çiziliyor; nasıl göründükleri bu ekranlarda.', rows:
    SCREENS.map(s => ({ img: rel('screens', s.id + '.jpg'), name: s.name, file: rel('screens', s.id + '.jpg'), use: 'iPhone boyutunda ekran görüntüsü', src: 'src/page.html (CSS) + src/game.js', screen: true })) });
  const fonts = 'Yazı tipleri: Bungee (başlıklar, sayılar) ve Fredoka (metin), vendor/fonts.';

  const md = ['# Görsel katalog', '', 'Oyundaki bütün görseller, isimleri ve nereden geldikleri. `node tools/export_assets.js` ile yeniden üretilir (önce `node tools/build.js --target app`).', '',
    'Bu klasördeki dosyalar bir kopyadır: oyun `assets/items` dışında buradan okumaz. Bir görseli değiştirmek için “Kaynak” sütunundaki yeri değiştir.', '', fonts, ''];
  for (const s of sections) {
    md.push(`## ${s.title}`, '');
    if (s.note) md.push(s.note, '');
    md.push('| Görsel | İsim | Dosya | Nerede görünüyor | Kaynak |', '| --- | --- | --- | --- | --- |');
    for (const r of s.rows) md.push(`| <img src="${r.img}" width="${r.screen ? 120 : 72}"> | ${r.name} | \`${r.file}\` | ${r.use} | ${r.src} |`);
    md.push('');
  }
  fs.writeFileSync(path.join(OUT, 'KATALOG.md'), md.join('\n'));

  /* the same catalog as one page. assets/katalog.html links the files next to it; --inline <file> also writes a copy
     with every picture inside it, to open where the folder is not at hand */
  const mime = f => f.endsWith('.png') ? 'image/png' : f.endsWith('.webp') ? 'image/webp' : f.endsWith('.jpg') ? 'image/jpeg' : 'image/svg+xml';
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const pageWith = srcOf => { const cards = sections.map(s => `<section><h2>${esc(s.title)}</h2>${s.note ? `<p class="note">${esc(s.note)}</p>` : ''}<div class="grid${s.rows[0].screen ? ' screens' : ''}">${s.rows.map(r =>
    `<figure><div class="pic${r.screen ? ' tall' : ''}"><img src="${srcOf(r.img)}" alt="" loading="lazy"></div><figcaption><b>${esc(r.name)}</b><code>${esc(r.file)}</code><span>${esc(r.use)}</span><small>${esc(r.src)}</small></figcaption></figure>`).join('')}</div></section>`).join('');
  return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Görsel Katalog</title>
<style>
:root { --bg: #F4F1FB; --card: #fff; --ink: #1E1B33; --ink2: #5B5775; --line: #E3DDF2; --check: #ECE8F6; }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { --bg: #15122A; --card: #211D3B; --ink: #F1EEFF; --ink2: #B3ADD6; --line: #35305A; --check: #2A2548; } }
:root[data-theme="dark"] { --bg: #15122A; --card: #211D3B; --ink: #F1EEFF; --ink2: #B3ADD6; --line: #35305A; --check: #2A2548; }
* { box-sizing: border-box; } body { margin: 0; background: var(--bg); color: var(--ink); font: 15px/1.45 system-ui, -apple-system, sans-serif; }
main { max-width: 1180px; margin: 0 auto; padding: 28px 16px 60px; } h1 { margin: 0 0 6px; font-size: 28px; } .lead { margin: 0 0 4px; color: var(--ink2); }
h2 { margin: 36px 0 6px; font-size: 19px; } .note { margin: 0 0 12px; color: var(--ink2); max-width: 80ch; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 12px; } .grid.screens { grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); }
figure { margin: 0; background: var(--card); border: 1px solid var(--line); border-radius: 14px; overflow: hidden; display: flex; flex-direction: column; }
.pic { aspect-ratio: 1; display: grid; place-items: center; padding: 12px;
  background: conic-gradient(var(--check) 25%, transparent 0 50%, var(--check) 0 75%, transparent 0) 0 0 / 18px 18px; }
.pic.tall { aspect-ratio: 393 / 852; padding: 0; } .pic img { max-width: 100%; max-height: 100%; object-fit: contain; } .pic.tall img { width: 100%; height: 100%; object-fit: cover; }
figcaption { padding: 10px 12px 12px; display: grid; gap: 3px; } figcaption b { font-size: 14.5px; }
code { font: 12px ui-monospace, monospace; color: var(--ink2); word-break: break-all; } figcaption span { font-size: 13px; } small { color: var(--ink2); font-size: 12px; word-break: break-word; }
</style></head><body><main><h1>Görsel Katalog</h1><p class="lead">Fit in Box’taki bütün görseller: isim, dosya, nerede göründüğü ve değiştirmek için kaynağı. Dosyaların hepsi <code>assets/</code> klasöründe.</p><p class="lead">${esc(fonts)}</p>${cards}</main></body></html>`; };
  fs.writeFileSync(path.join(OUT, 'katalog.html'), pageWith(f => f));
  const inl = process.argv.indexOf('--inline');
  if (inl > 0 && process.argv[inl + 1]) fs.writeFileSync(process.argv[inl + 1], pageWith(f => `data:${mime(f)};base64,${fs.readFileSync(path.join(OUT, f)).toString('base64')}`));
}

(async () => {
  try { await main(); } catch (e) { console.error(e); process.exit(1); }
})();
