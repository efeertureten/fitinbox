#!/usr/bin/env node
/* Assemble the single-file game: src/page.html + CDN libs + engine/levels/game → index.html
   --target app: same page with local vendor/ paths instead of CDNs → www/ (offline, for Capacitor) */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const targetFlag = process.argv.indexOf('--target');
const target = targetFlag < 0 ? 'web' : process.argv[targetFlag + 1];
if (target !== 'web' && target !== 'app') throw new Error(`unknown --target: ${target}`);

/* web playtest analytics: config only goes into the web build (the app build stays offline, see APP_SWAPS) */
const ANALYTICS_CFG = `<script>window.PJ_ANALYTICS = ${JSON.stringify(JSON.parse(read('src/analytics.config.json')))};</script>\n`;
/* ads: only the app build gets a config, so on the web src/ads.js stays a no-op.
   src/ads.config.json is the committed default (Google's test ads). The real ad unit ids go into
   src/ads.config.local.json, which is kept out of git and merged over the default here. */
function adsConfig() {
  const cfg = JSON.parse(read('src/ads.config.json'));
  const local = path.join(ROOT, 'src', 'ads.config.local.json');
  if (fs.existsSync(local)) Object.assign(cfg, JSON.parse(fs.readFileSync(local, 'utf8')));
  const UNIT = /^ca-app-pub-\d{16}\/\d{10}$/;   // an ad unit id has "/", the app id (Info.plist) has "~"
  for (const k of ['rewardedId', 'interstitialId']) if (cfg[k] && !UNIT.test(cfg[k])) throw new Error(`ads: ${k} is not an ad unit id: ${cfg[k]}`);
  if (!cfg.testing && !cfg.rewardedId) throw new Error('ads: testing is off but rewardedId is missing (src/ads.config.local.json)');
  return cfg;
}
/* purchases: like ads, only the app build is told about them. 'test' is a store that takes no money, so it must never
   reach a build that carries real ad units: that is what a release build looks like. 'off' hides purchases altogether. */
function iapConfig(ads) {
  const cfg = JSON.parse(read('src/iap.config.json'));
  if (cfg.mode !== 'off' && cfg.mode !== 'test') throw new Error(`iap: unknown mode: ${cfg.mode}`);
  if (cfg.mode === 'test' && !ads.testing) throw new Error('iap: the test store gives purchases away, it cannot ship next to real ad units. Set "mode": "off" in src/iap.config.json');
  return cfg;
}
const page = read('src/page.html').replace('<meta name="claude:viewport-fit-sides" content="cover">\n', '');
const cut = page.search(/<svg width="0" height="0"|<div id="app">/);   // body starts at the shared SVG sprites (if any), else at #app
const head = page.slice(0, cut).trim(), body = page.slice(cut).trim();
const render = appCfg => `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#1E1448">
<style>:root{padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}[hidden]{display:none!important}</style>
${head}
</head>
<body>
${body}
<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js"></script>
<script>
${read('src/engine.js')}
${read('src/levels.js')}
${read('src/levels.baked.js')}
${read('src/icons.js')}
</script>
<script>
${read('src/hud-icons.js')}
</script>
<script>
${read('src/home-icons.js')}
</script>
${ANALYTICS_CFG}<script>
${read('src/analytics.js')}
</script>
<script>
${read('src/native.js')}
</script>
${appCfg}<script>
${read('src/ads.js')}
</script>
<script>
${read('src/iap.js')}
</script>
<script>
${read('src/game.js')}
</script>
</body>
</html>
`;
const html = render('');

const APP_SWAPS = [
  // the store build sends nothing anywhere until monetisation/privacy is decided (IOS_MAGAZA_PLANI.md, Adım 3)
  [ANALYTICS_CFG, ''],
  // WKWebView honours these limits, so pinch and double-tap zoom stay off in the app
  ['<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
   '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">'],
  ['<link rel="preconnect" href="https://fonts.googleapis.com">\n', ''],
  ['<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n', ''],
  ['<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bungee&family=DM+Mono:wght@500&family=Fredoka:wght@500;600;700&display=swap">',
   '<link rel="stylesheet" href="vendor/fonts/fonts.css">'],
  ['https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js', 'vendor/three.min.js'],
  ['https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js', 'vendor/gsap.min.js'],
];

if (target === 'app') {
  const ads = adsConfig(), iap = iapConfig(ads);
  const app = APP_SWAPS.reduce((out, [from, to]) => {
    if (!out.includes(from)) throw new Error(`--target app: not found in page: ${from}`);
    return out.replace(from, () => to);
  }, render(`<script>window.PJ_ADS = ${JSON.stringify(ads)}; window.PJ_IAP = ${JSON.stringify(iap)};</script>\n`));
  const remote = app.match(/https?:\/\/(?!www\.w3\.org)[^"'\s)]+/);   // the store build must open with no network
  if (remote) throw new Error(`--target app: remote URL left in page: ${remote[0]}`);
  const www = path.join(ROOT, 'www');
  fs.rmSync(www, { recursive: true, force: true });
  fs.cpSync(path.join(ROOT, 'vendor'), path.join(www, 'vendor'), { recursive: true });
  fs.writeFileSync(path.join(www, 'index.html'), app);
  console.log('www/index.html', (app.length / 1024).toFixed(1) + ' KB', ads.testing ? '· reklam: TEST' : '· reklam: GERÇEK birimler', iap.mode === 'test' ? '· satın alma: TEST (para alınmaz)' : '· satın alma: kapalı');
} else {
  fs.writeFileSync(path.join(ROOT, 'index.html'), html);
  console.log('index.html', (html.length / 1024).toFixed(1) + ' KB');
}
