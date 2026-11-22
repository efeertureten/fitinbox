#!/usr/bin/env node
/* End-to-end test of the app bundle (www/) and the web build (index.html), in WebKit and Chromium.
   Runs iOS's real JS layer: Capacitor's native-bridge.js plus the plugin stubs JSExport.swift generates,
   with method lists read from the installed Swift sources. Only the Swift layer below is faked, following
   the rules in those sources. It cannot stand in for an Xcode build, the real plugins or a device.
   Usage: npm test, or node tests/run.js [webkit|chromium]   (screenshots: tests/output/) */
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const { webkit, chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'www');
const CAP = path.join(ROOT, 'node_modules', '@capacitor');
const CAP_CORE = path.join(CAP, 'ios', 'Capacitor', 'Capacitor');
const OUTPUT = path.join(__dirname, 'output');
const LEVELS_BAKED_SHA256 = 'dcc4824c2ab1def0586ea60c2281dad6f30174001271676f6986c80e2112cc91';   // the approved bake (13 Nov 2026: 55, 64, 73, 81, 85, 89, 95, 96, 98, 99 rebaked); change only with a rebake the user approved
const CDN_PROBE = 'https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.txt': 'text/plain' };
const PHONES = { se: { width: 375, height: 667 }, i15: { width: 393, height: 852 }, max: { width: 440, height: 956 } };
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const SAVED = { stars: { 1: 3, 2: 2 }, best: { 1: 9 }, coins: 777, extras: { undo: 1, vac: 0, freeze: 0 }, chests: 0, unlocked: 7 };

const sleep = ms => new Promise(r => setTimeout(r, ms));
const note = s => console.log('     ' + s);
const section = s => console.log('\n' + s);
const tally = { passed: 0, failed: 0 };
const check = (name, ok, extra) => {
  ok ? tally.passed++ : tally.failed++;
  console.log(`${ok ? '  ok ' : 'HATA '} ${name}${!ok && extra !== undefined ? '  => ' + JSON.stringify(extra).slice(0, 400) : ''}`);
};

/* ---------- iOS's JS layer ---------- */
/* same output as JSExport.exportJS */
function pluginStub(file) {
  const src = fs.readFileSync(file, 'utf8');
  const name = (src.match(/jsName\s*=\s*"([^"]+)"/) || [])[1];
  if (!name) throw new Error('no jsName in ' + file);
  const methods = [...src.matchAll(/CAPPluginMethod\(name:\s*"([^"]+)",\s*returnType:\s*(CAPPluginReturn\w+)\)/g)];
  const lines = [`(function(w) {
var a = (w.Capacitor = w.Capacitor || {});
var p = (a.Plugins = a.Plugins || {});
var t = (p['${name}'] = {});
t.addListener = function(eventName, callback) { return w.Capacitor.addListener('${name}', eventName, callback); }
t.removeAllListeners = function() { return w.Capacitor.nativePromise('${name}', 'removeAllListeners'); }`];
  for (const [, m, rt] of methods) {
    if (rt === 'CAPPluginReturnPromise') lines.push(`t['${m}'] = function(_options) { return w.Capacitor.nativePromise('${name}', '${m}', _options); }`);
    else if (rt === 'CAPPluginReturnCallback') lines.push(`t['${m}'] = function(_options, _callback) { return w.Capacitor.nativeCallback('${name}', '${m}', _options, _callback); }`);
    else lines.push(`t['${m}'] = function(_options) { return w.Capacitor.nativeCallback('${name}', '${m}', _options); }`);
  }
  lines.push('})(window);');
  return lines.join('\n');
}
const STUBS = [
  ...['CapacitorHttp', 'Console', 'WebView', 'CapacitorCookies', 'SystemBars'].map(n => path.join(CAP_CORE, 'Plugins', n + '.swift')),
  path.join(CAP, 'app', 'ios', 'Sources', 'AppPlugin', 'AppPlugin.swift'),
  path.join(CAP, 'haptics', 'ios', 'Sources', 'HapticsPlugin', 'HapticsPlugin.swift'),
  path.join(CAP, 'preferences', 'ios', 'Sources', 'PreferencesPlugin', 'PreferencesPlugin.swift'),
  path.join(ROOT, 'node_modules', '@capacitor-community', 'admob', 'ios', 'Sources', 'AdMobPlugin', 'AdMobPlugin.swift'),
  path.join(CAP, 'splash-screen', 'ios', 'Sources', 'SplashScreenPlugin', 'SplashScreenPlugin.swift'),
].map(pluginStub).join('\n');
const BRIDGE = fs.readFileSync(path.join(CAP_CORE, 'assets', 'native-bridge.js'), 'utf8');

/* the Swift layer: HapticsPlugin, PreferencesPlugin, AppPlugin and AdMobPlugin, rule for rule */
function fakeSwift(seed, opts) {
  return `(() => {
  const N = window.__native = { calls: [], prefs: new Map(${JSON.stringify(Object.entries(seed))}), listeners: [], splash: [], jsErrors: [], consoleErrors: [], nonString: [], gameRanBeforeKeys: null };
  const LATENCY = ${opts.latency == null ? 15 : opts.latency}, FAIL_KEYS = ${!!opts.failKeys};
  const reply = (m, data, ok, error) => window.Capacitor.fromNative({ callbackId: m.callbackId, pluginId: m.pluginId, methodName: m.methodName, success: ok !== false, data: data || {}, error, save: false });
  /* AdMobPlugin (AdRewardExecutor, AdInterstitialExecutor, ConsentExecutor): a rewarded show() answers only when the reward
     is earned, an interstitial show() answers as it is presented, everything else arrives as events. No ad is ever fetched. */
  const A = N.ads = Object.assign({
    consent: { status: 'NOT_REQUIRED', isConsentFormAvailable: false, canRequestAds: true, privacyOptionsRequirementStatus: 'NOT_REQUIRED' },
    afterForm: { status: 'OBTAINED', canRequestAds: true, privacyOptionsRequirementStatus: 'REQUIRED' },
    consentFails: false, att: 'notDetermined', attAnswer: 'authorized', fill: { rewarded: true, interstitial: true }, present: true
  }, ${JSON.stringify(opts.ads || {})}, { log: [], req: {}, prepared: {}, showing: null, init: null });
  const EV = {
    rewarded: { loaded: 'onRewardedVideoAdLoaded', failed: 'onRewardedVideoAdFailedToLoad', showed: 'onRewardedVideoAdShowed', dismissed: 'onRewardedVideoAdDismissed' },
    interstitial: { loaded: 'interstitialAdLoaded', failed: 'interstitialAdFailedToLoad', showed: 'interstitialAdShowed', dismissed: 'interstitialAdDismissed' }
  };
  const adPrepare = (m, o, kind, demoUnit) => {
    const unit = o.isTesting ? demoUnit : (typeof o.adId === 'string' ? o.adId : demoUnit);   // getAdId()
    A.log.push('prepare:' + kind); A.req[kind] = o;
    if (!A.fill[kind]) { N.fire(EV[kind].failed, { code: 1, message: 'No fill' }); return reply(m, null, false, { message: 'No fill', code: '1' }); }
    A.prepared[kind] = unit; N.fire(EV[kind].loaded, { adUnitId: unit }); return reply(m, { adUnitId: unit });
  };
  const adShow = (m, kind) => {
    A.log.push('show:' + kind);
    if (!A.prepared[kind]) return reply(m, null, false, { message: 'No ad prepared' });
    if (A.showing) return reply(m, null, false, { message: 'An ad is already showing' });
    if (!A.present) return;                          // getRootVC() is nil: the Swift code answers nothing at all
    A.showing = { kind, call: m };
    if (kind === 'interstitial') reply(m, {});
    N.fire(EV[kind].showed, {});
  };
  /* the player's side of an ad on screen: 'earn' watches to the end, 'skip' closes early, 'late' is an earn whose reward trails the close */
  A.close = how => {
    const s = A.showing; if (!s) return false;
    const reward = () => { N.fire('onRewardedVideoAdReward', { type: 'coins', amount: 1 }); reply(s.call, { type: 'coins', amount: 1 }); };
    if (s.kind === 'rewarded' && how === 'earn') reward();
    delete A.prepared[s.kind]; A.showing = null;
    N.fire(EV[s.kind].dismissed, {});
    if (s.kind === 'rewarded' && how === 'late') setTimeout(reward, 200);
    return true;
  };
  N.within = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r({ timedOut: true }), ms || 15000))]);
  const handle = m => {
    const o = m.options || {};
    switch (m.pluginId + '.' + m.methodName) {
      case 'Haptics.impact': N.calls.push({ t: performance.now(), k: 'impact:' + (o.style === 'MEDIUM' ? 'MEDIUM' : o.style === 'LIGHT' ? 'LIGHT' : 'HEAVY') }); return reply(m);
      case 'Haptics.notification': N.calls.push({ t: performance.now(), k: 'notification:' + (o.type === 'WARNING' ? 'WARNING' : o.type === 'ERROR' ? 'ERROR' : 'SUCCESS') }); return reply(m);
      case 'Preferences.keys':
        N.gameRanBeforeKeys = !!window.__pj;
        if (FAIL_KEYS) return reply(m, null, false, { message: 'fake failure' });
        return reply(m, { keys: [...N.prefs.keys()] });
      case 'Preferences.get':
        if (typeof o.key !== 'string') return reply(m, null, false, { message: 'Must provide a key' });
        return reply(m, { value: N.prefs.has(o.key) ? N.prefs.get(o.key) : null });
      case 'Preferences.set':
        if (typeof o.key !== 'string') return reply(m, null, false, { message: 'Must provide a key' });
        if (typeof o.value !== 'string') N.nonString.push(o.key);   // Swift's getString("value", "") turns these into ""
        N.prefs.set(o.key, typeof o.value === 'string' ? o.value : '');
        return reply(m);
      case 'Preferences.remove': N.prefs.delete(o.key); return reply(m);
      case 'App.addListener': case 'AdMob.addListener': N.listeners.push({ pluginId: m.pluginId, eventName: o.eventName, callbackId: m.callbackId }); return;
      case 'SplashScreen.hide': N.splash.push({ t: performance.now(), started: !!window.__pj, fade: o.fadeOutDuration }); return reply(m);
      case 'Console.log': if (o.level === 'error') N.consoleErrors.push(o.message); return;
      case 'AdMob.requestConsentInfo':
        A.log.push('requestConsentInfo');
        return A.consentFails ? reply(m, null, false, { message: 'Request consent info failed' }) : reply(m, A.consent);
      case 'AdMob.showConsentForm':
        A.log.push('showConsentForm');
        if (!A.consent.isConsentFormAvailable) return reply(m, null, false, { message: 'Consent Form not available' });
        A.consent = Object.assign({}, A.consent, A.afterForm);
        return reply(m, { status: A.consent.status, canRequestAds: A.consent.canRequestAds, privacyOptionsRequirementStatus: A.consent.privacyOptionsRequirementStatus });
      case 'AdMob.showPrivacyOptionsForm': A.log.push('showPrivacyOptionsForm'); return reply(m);
      case 'AdMob.trackingAuthorizationStatus': A.log.push('trackingAuthorizationStatus'); return reply(m, { status: A.att });
      case 'AdMob.requestTrackingAuthorization': A.log.push('requestTrackingAuthorization'); A.att = A.attAnswer; return reply(m);
      case 'AdMob.initialize': A.log.push('initialize'); A.init = o; return reply(m);
      case 'AdMob.prepareRewardVideoAd': return adPrepare(m, o, 'rewarded', 'ca-app-pub-3940256099942544/1712485313');
      case 'AdMob.prepareInterstitial': return adPrepare(m, o, 'interstitial', 'ca-app-pub-3940256099942544/1033173712');
      case 'AdMob.showRewardVideoAd': return adShow(m, 'rewarded');
      case 'AdMob.showInterstitial': return adShow(m, 'interstitial');
      default: return reply(m);
    }
  };
  N.fire = (eventName, data) => N.listeners.filter(l => l.eventName === eventName).forEach(l =>
    window.Capacitor.fromNative({ callbackId: l.callbackId, pluginId: l.pluginId, methodName: 'addListener', success: true, data: Object.assign({}, data), save: true }));
  const bridge = { postMessage(raw) {
    const m = JSON.parse(JSON.stringify(raw));   // WKScriptMessage delivers a structured copy
    if (m.type === 'js.error') { N.jsErrors.push(m.error); return; }
    setTimeout(() => handle(m), m.pluginId === 'Preferences' ? LATENCY : 0);
  } };
  try { Object.defineProperty(window, 'webkit', { value: { messageHandlers: { bridge } }, configurable: true, writable: true }); } catch (e) { window.webkit = { messageHandlers: { bridge } }; }
  window.prompt = s => { try { if (/isEnabled/.test(JSON.parse(s).type)) return 'false'; } catch (e) {} return ''; };   // WKUIDelegate answers these
  N.webVibrations = 0;
  navigator.vibrate = () => { N.webVibrations++; return true; };
  const AC = window.AudioContext || window.webkitAudioContext;
  if (AC) { window.AudioContext = function () { const c = new AC(); N.actx = c; return c; }; window.AudioContext.prototype = AC.prototype; }
})();`;
}
/* same order as CapacitorBridge: globals, bridge, then each plugin */
const initScript = (seed, opts, base) => [
  opts.timer ? '' : 'window.__pjNoTimer = true;',   // the level clock never runs out outside the [T1] checks
  fakeSwift(seed, opts),
  `window.Capacitor = { DEBUG: true, isLoggingEnabled: true, Plugins: {} }; window.WEBVIEW_SERVER_URL = '${base}';`,
  BRIDGE,
  STUBS,
].join('\n;\n');

async function serve(dir) {
  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(req.url.split('?')[0]);
    if (p === '/favicon.ico') { res.writeHead(204); res.end(); return; }
    const f = path.join(dir, p === '/' ? 'index.html' : p);
    fs.readFile(f, (err, data) => {
      if (err) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
      res.end(data);
    });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return { server, base: `http://127.0.0.1:${server.address().port}/` };
}

/* ---------- checks that need no browser ---------- */
function checkBuild() {
  section('[Kurallar ve build]');
  const baked = crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, 'src', 'levels.baked.js'))).digest('hex');
  check('src/levels.baked.js değişmedi', baked === LEVELS_BAKED_SHA256, baked);
  const web = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), app = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  check('web build CDN kullanıyor', web.includes('cdnjs.cloudflare.com') && web.includes('fonts.googleapis.com'));
  const remote = app.match(/https?:\/\/(?!www\.w3\.org)[^"'\s)]+/);
  check('uygulama build\'inde dış adres yok', !remote, remote && remote[0]);
  check('uygulama viewport\'unda yakınlaşma kapalı, web\'de dokunulmadı', /user-scalable=no/.test(app) && !/user-scalable=no/.test(web));
  const bad = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'build.js'), '--target', 'xyz']);
  check('bilinmeyen build hedefi reddediliyor', bad.status !== 0, bad.status);
  check('reklam yapılandırması yalnızca uygulama build\'inde', !web.includes('window.PJ_ADS =') && app.includes('window.PJ_ADS ='));
  const tracked = spawnSync('git', ['ls-files', 'src/ads.config.local.json', 'ios/AdMob.local.xcconfig'], { cwd: ROOT, encoding: 'utf8' });
  check('gerçek reklam kimliklerinin dosyaları git\'te değil', tracked.status === 0 && tracked.stdout.trim() === '', tracked.stdout);
  const defaults = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'ads.config.json'), 'utf8'));
  check('depodaki reklam ayarı test modunda ve kimliksiz', defaults.testing === true && !defaults.rewardedId && !defaults.interstitialId, defaults);
  check('satın alma yapılandırması yalnızca uygulama build\'inde', !web.includes('window.PJ_IAP =') && app.includes('window.PJ_IAP ='));
  /* the test store gives purchases away: a build with real ad units (a release build) must refuse to carry it */
  const localAds = path.join(ROOT, 'src', 'ads.config.local.json');
  if (fs.existsSync(localAds)) note('src/ads.config.local.json var: "test mağazası + gerçek reklam" build kontrolü ATLANDI (dosyana dokunulmadı)');
  else {
    let res;
    try {
      fs.writeFileSync(localAds, JSON.stringify({ testing: false, rewardedId: 'ca-app-pub-0000000000000000/1111111111', interstitialId: 'ca-app-pub-0000000000000000/2222222222' }));
      res = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'build.js'), '--target', 'app'], { encoding: 'utf8' });
    } finally { fs.rmSync(localAds, { force: true }); }
    check('test mağazası gerçek reklam birimleriyle aynı build\'e giremiyor', res.status !== 0 && /iap: the test store/.test(res.stderr), { status: res.status, err: res.stderr.slice(0, 200) });
    const again = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'build.js'), '--target', 'app'], { encoding: 'utf8' });
    check('geçici dosya silindi, test build\'i yeniden alındı', again.status === 0 && !fs.existsSync(localAds) && /satın alma: TEST/.test(again.stdout), again.stdout);
  }
}
/* what the app build was given: the default test config, or the developer's own src/ads.config.local.json */
const ADS_CFG = () => JSON.parse((fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').match(/window\.PJ_ADS = (\{.*?\}); window\.PJ_IAP = /) || [])[1] || 'null');
const TODAY = (() => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; })();

/* ---------- one engine, end to end ---------- */
async function runEngine(engine) {
  const out = path.join(OUTPUT, engine);
  fs.mkdirSync(out, { recursive: true });
  const { server, base } = await serve(WWW);
  const browser = engine === 'webkit'
    ? await webkit.launch()
    : await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  console.log(`\n========== ${engine} ${browser.version()} ==========`);

  const externals = [];
  const newContext = async (viewport = PHONES.i15) => {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, hasTouch: true, isMobile: true, userAgent: UA });
    await ctx.route('**/*', r => {
      const u = r.request().url();
      if (u.startsWith(base) || u.startsWith('data:') || u.startsWith('blob:')) return r.continue();
      externals.push(u); return r.abort('internetdisconnected');
    });
    return ctx;
  };
  const trackErrors = page => {
    page.errs = [];
    page.on('pageerror', e => page.errs.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') page.errs.push('console.error: ' + m.text()); });
  };
  const launch = async (ctx, { seed = {}, opts = {}, wait = true, query = '', before } = {}) => {
    const page = await ctx.newPage();
    trackErrors(page);
    if (before) await page.addInitScript(before);
    await page.addInitScript({ content: initScript(seed, opts, base) });
    if (wait) {
      await page.goto(base + query, { waitUntil: 'load', timeout: 90000 });
      await page.waitForFunction(() => window.__pj && window.__pj.G && window.__pj.save, null, { timeout: 60000 });
      await sleep(600);
    }
    return page;
  };
  const clean = async (page, label) => {
    const n = await page.evaluate(() => ({ js: window.__native.jsErrors, con: window.__native.consoleErrors, nonString: window.__native.nonString }));
    const all = [...page.errs, ...n.js.map(e => 'js.error: ' + e.message), ...n.con.map(e => 'Console: ' + e)];
    check(`${label || 'bu oturumda'} JS hatası yok`, all.length === 0, all);
    check('Preferences\'a metin olmayan değer gitmiyor', n.nonString.length === 0, n.nonString);
  };
  const callsOf = page => page.evaluate(() => window.__native.calls.map(c => c.k));
  const clearCalls = page => page.evaluate(() => { window.__native.calls.length = 0; });
  const lightGap = page => page.evaluate(() => {
    const t = window.__native.calls.filter(c => c.k === 'impact:LIGHT').map(c => c.t); let m = Infinity;
    for (let i = 1; i < t.length; i++) m = Math.min(m, t[i] - t[i - 1]);
    return m;
  });
  const playReady = page => page.waitForFunction(() => __pj.G.screen === 'play' && __pj.G.busy === 0, null, { timeout: 30000 });
  const autoWin = async (page, idx) => {
    await page.evaluate(i => { __pj.enterPlay(i); }, idx);
    await sleep(500);
    await page.evaluate(() => { __pj.autoplay(8); });
    await page.waitForFunction(() => __pj.G.screen === 'result', null, { timeout: 180000 });
    await sleep(2200);
  };
  const fits = (page, selectors) => page.evaluate(ids => {
    const d = document.documentElement, W = innerWidth, H = innerHeight;
    const off = ids.filter(sel => {
      const n = document.querySelector(sel); if (!n) return true;
      const r = n.getBoundingClientRect();
      return r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1 || r.width === 0;
    });
    return { over: d.scrollHeight > H + 1 || d.scrollWidth > W + 1, off };
  }, selectors);

  let ctx, p, s;
  const finish = async () => { await browser.close(); server.close(); };

  /* the game cannot run without WebGL, so everything below would be noise */
  ctx = await newContext(); p = await ctx.newPage();
  await p.goto(base + 'vendor/fonts/OFL-Bungee.txt');
  const gl = await p.evaluate(() => { const g = document.createElement('canvas').getContext('webgl'); return g ? g.getParameter(g.VERSION) : null; });
  check(`WebGL var (${gl})`, !!gl);
  await ctx.close();
  if (!gl) { await finish(); return; }

  section('[1] Gerçek köprü: platform ve eklentiler');
  ctx = await newContext();
  p = await launch(ctx, { seed: { 'pj-seen-help': '1' } });
  s = await p.evaluate(() => ({
    isNative: Capacitor.isNativePlatform(), plat: Capacitor.getPlatform(), our: Native.isNative,
    plugins: ['Haptics', 'Preferences', 'App'].every(n => !!Capacitor.Plugins[n]),
    styles: [...document.querySelectorAll('link[rel=stylesheet]')].map(l => l.getAttribute('href')),
    scripts: [...document.scripts].map(x => x.getAttribute('src')).filter(Boolean),
  }));
  check('isNativePlatform true, platform ios', s.isNative === true && s.plat === 'ios', s);
  check('oyun native olduğunu görüyor', s.our === true, s);
  check('Haptics, Preferences ve App enjekte', s.plugins, s);
  await p.waitForFunction(() => window.__native.splash.length > 0, null, { timeout: 8000 }).catch(() => {});
  await sleep(400);
  const sp = await p.evaluate(() => ({ splash: window.__native.splash, has: !!Capacitor.Plugins.SplashScreen }));
  check('ergo açılış ekranı bir kez, oyun hazır olunca ve en erken 1,2 sn sonra kapanıyor',
    sp.has && sp.splash.length === 1 && sp.splash[0].started && sp.splash[0].t >= 1150 && sp.splash[0].fade === 250, sp);
  check('script ve font yolları yerel', s.scripts.every(x => x.startsWith('vendor/')) && s.styles.every(x => x.startsWith('vendor/')), s);
  await clean(p); await ctx.close();

  section('[2] Açılış aralığı: kayıt geri yüklenirken ekranda ne var');
  ctx = await newContext();
  p = await launch(ctx, { seed: { 'pj-save-v1': JSON.stringify(SAVED) }, opts: { latency: 1500 }, wait: false });
  await p.goto(base, { waitUntil: 'commit' });
  await p.waitForFunction(() => document.getElementById('app') && document.readyState !== 'loading', null, { timeout: 60000 });
  await sleep(700);
  s = await p.evaluate(() => {
    const vis = sel => { const n = document.querySelector(sel); if (!n) return false; const r = n.getBoundingClientRect(), c = getComputedStyle(n); return !n.hidden && c.display !== 'none' && c.visibility !== 'hidden' && r.width > 0 && r.height > 0; };
    return { started: !!window.__pj, app: getComputedStyle(document.getElementById('app')).visibility, bg: getComputedStyle(document.documentElement).backgroundColor,
      visible: ['#home', '#hudTop', '#hudBottom', '#gl', '#btnPlay', '#settingsOv', '#pauseOv', '#helpOv', '#failOv', '#buyOv', '#result', '#guideBanner', '#tut'].filter(vis) };
  });
  check('oyun geri yüklemeden önce başlamadı', s.started === false, s);
  check('aralıkta hazırlanmamış arayüz görünmüyor', s.app === 'hidden' && s.visible.length === 0, s);
  check('aralıkta zemin oyunun rengi', s.bg === 'rgb(29, 19, 70)', s.bg);
  await p.screenshot({ path: path.join(out, 'acilis-araligi.png') });
  await p.waitForFunction(() => window.__pj && window.__pj.save, null, { timeout: 60000 });
  await sleep(300);
  s = await p.evaluate(() => ({ coins: __pj.save().coins, ran: window.__native.gameRanBeforeKeys, app: getComputedStyle(document.getElementById('app')).visibility, home: !document.getElementById('home').hidden }));
  check('oyun kayıtla başladı (777 jeton)', s.coins === 777 && s.ran === false, s);
  check('başlayınca ana ekran görünür oldu', s.app === 'visible' && s.home, s);
  s = await p.evaluate(() => window.__native.splash);
  check('kayıt gelmeden açılış ekranı kapanmadı, sonra bir kez kapandı', s.length === 1 && s[0].started, s);
  await clean(p); await ctx.close();

  section('[3] Debug girişleri uygulamada kapalı');
  ctx = await newContext();
  p = await launch(ctx, { query: '?level=45', before: () => { window.claude = { hot: { ready(cb) { window.__hotUsed = true; cb({}); } } }; } });
  s = await p.evaluate(() => ({ screen: __pj.G.screen, hot: !!window.__hotUsed }));
  check('?level= yok sayılıyor', s.screen === 'home', s);
  check('window.claude.hot yok sayılıyor', s.hot === false, s);
  await clean(p); await ctx.close();

  section('[4] Titreşim gücü ve 40 ms kısıtlama');
  ctx = await newContext();
  p = await launch(ctx);
  s = await p.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const C = window.__native.calls, rows = {};
    const take = async f => { C.length = 0; await wait(60); f(); await wait(30); return C.map(c => c.k).join(','); };
    for (const v of [5, 10, 11, 20, 21, 30]) rows[v] = await take(() => Native.haptic(v));
    rows.list = await take(() => Native.haptic([8, 40, 8]));
    rows.win = await take(() => Native.hapticWin());
    rows.lightBurst = (await take(() => { for (let i = 0; i < 10; i++) Native.haptic(6); })).split(',').length;
    await wait(60); Native.haptic(6); await wait(30); rows.lightAfterGap = C.length;
    rows.mediumBurst = (await take(() => { for (let i = 0; i < 5; i++) Native.haptic(15); })).split(',').length;
    return rows;
  });
  check('≤ 10 ms LIGHT', s[5] === 'impact:LIGHT' && s[10] === 'impact:LIGHT', s);
  check('11–20 ms MEDIUM', s[11] === 'impact:MEDIUM' && s[20] === 'impact:MEDIUM', s);
  check('> 20 ms HEAVY', s[21] === 'impact:HEAVY' && s[30] === 'impact:HEAVY', s);
  check('dizi WARNING', s.list === 'notification:WARNING', s);
  check('kazanma SUCCESS', s.win === 'notification:SUCCESS', s);
  check('hafif vuruş kısıtlı: 10 çağrıdan 1\'i gidiyor, aradan sonra yenisi', s.lightBurst === 1 && s.lightAfterGap === 2, s);
  check('orta vuruş kısıtlanmıyor', s.mediumBurst === 5, s);
  s = await p.evaluate(() => window.__native.webVibrations);
  check('uygulamada navigator.vibrate kullanılmıyor', s === 0, s);
  await clean(p); await ctx.close();

  section('[5] İlk kurulum ve gerçek dokunuşla oynama');
  ctx = await newContext();
  p = await launch(ctx);
  s = await p.evaluate(() => ({ coins: __pj.save().coins, screen: __pj.G.screen }));
  check('boş kayıtla ana ekran, 50 jeton', s.screen === 'home' && s.coins === 50, s);
  await p.tap('#btnPlay');
  await playReady(p); await sleep(300);
  s = await p.evaluate(() => ({ ctx: window.__native.actx ? window.__native.actx.state : null, ac: typeof window.AudioContext }));
  const HAS_AUDIO = s.ac !== 'undefined';
  if (HAS_AUDIO) check('ilk dokunuşla WebAudio açıldı', s.ctx === 'running', s);
  else note('bu motorda AudioContext yok: ses kontrolleri atlanıyor');
  await p.screenshot({ path: path.join(out, 'bolum1.png') });

  const drag = await p.evaluate(() => {
    const st = __pj.G.st, occ = new Set();
    st.blocks.forEach(b => { for (let x = b.x; x < b.x + b.w; x++) for (let y = b.y; y < b.y + b.h; y++) occ.add(x + ',' + y); });
    for (const b of st.blocks) {
      if (b.fixed) continue;
      const self = new Set(); for (let x = b.x; x < b.x + b.w; x++) for (let y = b.y; y < b.y + b.h; y++) self.add(x + ',' + y);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if ((b.axis === 'h' && dy) || (b.axis === 'v' && dx)) continue;
        let n = 0;
        for (let k = 1; k <= 3; k++) {
          let ok = true;
          for (let x = b.x; x < b.x + b.w; x++) for (let y = b.y; y < b.y + b.h; y++) {
            const X = x + dx * k, Y = y + dy * k;
            if (X < 0 || Y < 0 || X >= st.W || Y >= st.H || (occ.has(X + ',' + Y) && !self.has(X + ',' + Y))) ok = false;
          }
          if (!ok) break; n = k;
        }
        if (n) return { from: __pj.screenOf(b.x + b.w / 2, b.y + b.h / 2, 0.3), to: __pj.screenOf(b.x + b.w / 2 + dx * n, b.y + b.h / 2 + dy * n, 0.3), n };
      }
    }
    return null;
  });
  check('sürüklenecek blok bulundu', !!drag, drag);
  if (drag) {
    const before = await p.evaluate(() => ({ moves: __pj.G.moves, calls: window.__native.calls.length }));
    await p.mouse.move(drag.from.x, drag.from.y); await p.mouse.down();
    for (let i = 1; i <= 24; i++) { await p.mouse.move(drag.from.x + (drag.to.x - drag.from.x) * i / 24, drag.from.y + (drag.to.y - drag.from.y) * i / 24); await sleep(8); }
    await p.mouse.up(); await sleep(500);
    s = await p.evaluate(() => ({ moves: __pj.G.moves, calls: window.__native.calls.map(c => c.k) }));
    check(`sürükleme hamle yaptı (${drag.n} kare)`, s.moves > before.moves, s);
    check('sürüklemede hafif vuruş geldi', s.calls.slice(before.calls).includes('impact:LIGHT'), s.calls);
    const gap = await lightGap(p);
    check('hafif vuruşlar arası ≥ 40 ms', gap === Infinity || gap >= 39, gap);
  }

  section('[5b] Bantlar: bavulun dışındaki konveyörler, sürükle ve bırak');
  await playReady(p);
  s = await p.evaluate(() => {
    const G = __pj.G, lv = G.level, sideOf = new Map();
    for (const a of lv.solution) if (a.t === 'enter') sideOf.set(a.id, lv.gates[a.gi].side);
    const order = new Map(lv.queue.map((q, i) => [q.id, i])), all = __pj.beltItems();
    return { belts: G.belts.map(b => b.side), total: all.length, queue: lv.queue.length, conv: __pj.conveyors(),
      gated: G.belts.every(b => lv.gates.some(g => g.side === b.side)),
      bySolution: G.belts.every(b => b.items.every(it => it.type === 'cap' || sideOf.get(it.id) === b.side)),
      inOrder: G.belts.every(b => b.items.every((it, i) => i === 0 || order.get(b.items[i - 1].id) < order.get(it.id))),
      dock: !!document.querySelector('#belt, #btnQueue, .dock-bar, #queueOv'),
      gap: document.getElementById('gapChip').textContent, budget: Math.max(0, __pj.E.gapBudget(G.st, all)) };
  });
  check('her bant bir kapının arkasında, her eşya çözümde girdiği kapının bandında', s.gated && s.bySolution && s.belts.length >= 2, s);
  check('kuyruğun tamamı bantlara dağıtıldı, her bant kuyruğun sırasını koruyor', s.total === s.queue && s.inOrder, s);
  check('her bandın rozeti kalan eşya sayısını, önünde de sıradaki eşyayı gösteriyor', s.conv.every(c => c.badge === c.count && c.shown === c.front), s.conv);
  check('alttaki kuyruk şeridi ve kuyruk listesi kalktı', !s.dock, s);
  check('Boşluk sayacı bütün bantlardaki eşyaları sayıyor', s.gap.includes(String(s.budget)), s);
  const mouseDrag = async (from, to, steps) => {
    await p.mouse.move(from.x, from.y); await p.mouse.down();
    for (let i = 1; i <= steps; i++) { await p.mouse.move(from.x + (to.x - from.x) * i / steps, from.y + (to.y - from.y) * i / steps); await sleep(10); }
  };
  /* level 8 starts with a free corner no belt item can get to: a console and a passport wall it in */
  const prevIdx = await p.evaluate(() => __pj.G.idx);
  await p.evaluate(() => { __pj.enterPlay(7); }); await playReady(p); await sleep(600);
  const bk = await p.evaluate(() => {
    const G = __pj.G, E = __pj.E, g = E.occ(G.st);
    for (const b of G.belts) {
      const it = b.items[0]; if (!it || it.type === 'cap') continue;
      const reach = __pj.reachSpots(it, b.side);
      for (let y = 0; y + it.h <= G.st.H; y++) for (let x = 0; x + it.w <= G.st.W; x++)
        if (E.rectFree(G.st, g, x, y, it.w, it.h) && !reach.some(q => Math.abs(q.x - x) + Math.abs(q.y - y) <= 1))
          return { side: b.side, id: it.id, x, y, moves: G.moves, from: __pj.slotScreen(b.side), to: __pj.screenOf(x + it.w / 2, y + it.h / 2, 0.82) };
    }
    return null;
  });
  check('8. bölümde bir bandın eşyasının yolu kapalı olduğu için gidemeyeceği boş yer var', !!bk, bk);
  if (bk) {
    await mouseDrag(bk.from, bk.to, 20); await sleep(160);
    s = await p.evaluate(() => ({ red: __pj.marks().filter(m => m.red).length, lane: __pj.marks().filter(m => m.lane).length }));
    await p.mouse.up(); await sleep(700);
    const after = await p.evaluate(a => ({ moves: __pj.G.moves, front: __pj.G.belts.find(x => x.side === a.side).items[0].id, toast: document.getElementById('guideText').textContent }), bk);
    check('yolu kapalı boş yer kırmızı, kapıdan gidilebilen kareler parlıyor', s.red > 0 && s.lane > 0, s);
    check('yolu kapalı yere bırakılan eşya bandına döndü, hamle sayılmadı', after.moves === bk.moves && after.front === bk.id && /yol yok/i.test(after.toast), after);
  }
  await p.evaluate(i => { __pj.enterPlay(i); }, prevIdx); await playReady(p); await sleep(400);
  const bd = await p.evaluate(() => {
    const G = __pj.G, E = __pj.E, g = E.occ(G.st);
    for (const b of G.belts) {
      const it = b.items[0]; if (!it || it.type === 'cap') continue;
      const reach = __pj.reachSpots(it, b.side); if (!reach.length) continue;
      const { x, y } = reach[reach.length - 1];
      const lanesOk = reach.every(p => E.rectFree(G.st, g, p.x, p.y, it.w, it.h));
      return { side: b.side, id: it.id, count: b.items.length, next: b.items[1] ? b.items[1].id : null, x, y, moves: G.moves, lanesOk,
        from: __pj.slotScreen(b.side), to: __pj.screenOf(x + it.w / 2, y + it.h / 2, 0.82) };
    }
    return null;
  });
  check('bir bandın önündeki eşyanın kapısından girebileceği yer var', !!bd && bd.lanesOk, bd);
  s = await p.evaluate(() => {
    const G = __pj.G, E = __pj.E, g = E.occ(G.st), bad = [];
    let n = 0;
    for (const b of G.belts) {
      const it = b.items[0]; if (!it || it.type === 'cap') continue;
      const doors = new Set();
      for (const gate of G.st.gates.filter(x => x.side === b.side)) for (const o of E.entryOptions(G.st, it, gate, g)) doors.add(o.x + ',' + o.y);
      for (const sp of __pj.reachSpots(it, b.side)) {
        const path = __pj.reachPath(it, b.side, sp.x, sp.y); n++;
        const okPath = path.length > 0 && doors.has(path[0].x + ',' + path[0].y) && path.every((q, i) => E.rectFree(G.st, g, q.x, q.y, it.w, it.h) &&
          (i === 0 || Math.abs(q.x - path[i - 1].x) + Math.abs(q.y - path[i - 1].y) === 1) &&
          (i === 0 || (q.x === path[i - 1].x ? E.canAxis(it, 'y') : E.canAxis(it, 'x'))));
        if (!okPath) bad.push({ side: b.side, sp, path });
      }
    }
    return { n, bad: bad.slice(0, 3) };
  });
  check('her ulaşılabilen yerin yolu kapıdan başlıyor, boş karelerden adım adım geçiyor', s.n > 0 && !s.bad.length, s);
  if (bd) {
    await mouseDrag(bd.from, bd.to, 20);
    s = await p.evaluate(() => ({ grabbing: document.getElementById('gl').classList.contains('grabbing') }));
    check('sürüklerken eşya bandından kalktı', s.grabbing, s);
    await p.mouse.up(); await playReady(p); await sleep(500);
    s = await p.evaluate(a => {
      const G = __pj.G, b = __pj.E.blockById(G.st, a.id), belt = G.belts.find(x => x.side === a.side), c = __pj.conveyors().find(x => x.side === a.side);
      return { at: b && [b.x, b.y], count: belt.items.length, front: belt.items[0] ? belt.items[0].id : null, badge: c.badge, shown: c.shown, moves: G.moves };
    }, bd);
    check('bırakınca eşya gösterilen karelere oturdu', !!s.at && s.at[0] === bd.x && s.at[1] === bd.y && s.moves === bd.moves + 1, { bd, s });
    check('bant bir eşya ilerledi, rozet azaldı', s.count === bd.count - 1 && s.badge === s.count && s.front === bd.next && s.shown === bd.next, { bd, s });
    /* released over nothing: the item springs back onto its belt, no move is made */
    const back = await p.evaluate(a => ({ from: __pj.slotScreen(a.side), moves: __pj.G.moves, front: __pj.G.belts.find(x => x.side === a.side).items[0] }), bd);
    if (back.front) {
      await mouseDrag(back.from, { x: 24, y: 250 }, 14); await p.mouse.up(); await sleep(600);   // the empty corner above the suitcase
      s = await p.evaluate(a => ({ moves: __pj.G.moves, front: __pj.G.belts.find(x => x.side === a.side).items[0].id, conv: __pj.conveyors().find(x => x.side === a.side) }), bd);
      check('boşluğa bırakılan eşya bandına geri döndü, hamle sayılmadı', s.moves === back.moves && s.front === back.front.id && s.conv.shown === s.front, { back, s });
    }
    await p.tap('#bUndo'); await sleep(900);
    s = await p.evaluate(a => {
      const G = __pj.G, belt = G.belts.find(x => x.side === a.side), c = __pj.conveyors().find(x => x.side === a.side);
      return { on: !!__pj.E.blockById(G.st, a.id), count: belt.items.length, front: belt.items[0].id, shown: c.shown, badge: c.badge };
    }, bd);
    check('Geri Al eşyayı kendi bandının önüne geri koydu', !s.on && s.count === bd.count && s.front === bd.id && s.shown === bd.id && s.badge === bd.count, { bd, s });
  }
  s = await p.evaluate(() => { __pj.resetTuts(); const plan = __pj.planTut('drop'); return { plan: plan && { type: plan.type, side: plan.side }, help: document.getElementById('helpOv').textContent }; });
  check('1. bölümün el ipucu banttan sürüklemeyi gösteriyor', !!s.plan && s.plan.type === 'drop' && !!s.plan.side, s.plan);
  check('Nasıl Oynanır bantları ve kapıdan girip yolu açık yere gitme kuralını anlatıyor', /bant/i.test(s.help) && /kapıdan girer/i.test(s.help) && /atlayamaz/i.test(s.help), s.help.slice(0, 200));
  check('Nasıl Oynanır süreyi ve Zaman Dondur\'u anlatıyor', /süresi/.test(s.help) && /ilk hamlende başlar/.test(s.help) && /Zaman Dondur/.test(s.help) && !/Silkele/.test(s.help), s.help.slice(0, 200));
  /* every level of the book: dealt onto belts, the reference solution always finds the item it needs at the front of
     the belt behind the gate it uses (the engine already proves that gate entry is a clear straight path) */
  s = await p.evaluate(() => {
    const bad = [];
    for (let i = 0; i < 100; i++) {
      const lv = __pj.E.buildLevel(i), belts = __pj.dealBelts(lv), at = side => belts.find(b => b.side === side);
      for (const a of lv.solution) {
        if (a.t === 'enter') { const b = at(lv.gates[a.gi].side); if (!b || !b.items[0] || b.items[0].id !== a.id) { bad.push(i + 1); break; } b.items.shift(); }
        else if (a.t === 'cap') { const b = belts.find(x => x.items[0] && x.items[0].type === 'cap' && x.items[0].baseId === a.baseId); if (!b) { bad.push(i + 1); break; } b.items.shift(); }
      }
      if (!bad.includes(i + 1) && belts.some(b => b.items.length)) bad.push(i + 1);
    }
    return bad;
  });
  check('100 bölümün hepsinde çözüm, her eşyayı kendi bandının önünde buluyor', !s.length, s);

  section('[6] Arka plan ve geri dönüş');
  await p.evaluate(() => window.__native.fire('appStateChange', { isActive: false }));
  await sleep(250);
  s = await p.evaluate(() => ({ pause: !document.getElementById('pauseOv').hidden, frozen: __pj.G.pauseAt != null, st: window.__native.actx && window.__native.actx.state }));
  check('duraklama ekranı açıldı, saat durdu', s.pause && s.frozen, s);
  if (HAS_AUDIO) check('WebAudio suspended', s.st === 'suspended', s);
  await p.screenshot({ path: path.join(out, 'duraklama.png') });
  await p.evaluate(() => window.__native.fire('appStateChange', { isActive: true }));
  await sleep(300);
  s = await p.evaluate(() => ({ pause: !document.getElementById('pauseOv').hidden, st: window.__native.actx && window.__native.actx.state }));
  check('dönüşte duraklama ekranı bekliyor', s.pause, s);
  if (HAS_AUDIO) check('dönüşte WebAudio running', s.st === 'running', s);
  await p.tap('#btnResume'); await sleep(300);
  s = await p.evaluate(() => ({ pause: !document.getElementById('pauseOv').hidden, frozen: __pj.G.pauseAt != null }));
  check('Devam Et ile oyun sürdü', !s.pause && !s.frozen, s);
  for (let i = 0; i < 12; i++) await p.evaluate(a => window.__native.fire('appStateChange', { isActive: a }), i % 2 === 1);
  await sleep(300);
  await clean(p, 'hızlı geçişler dahil'); await ctx.close();
  ctx = await newContext();
  p = await launch(ctx, { seed: { 'pj-seen-help': '1' } });
  await p.evaluate(() => window.__native.fire('appStateChange', { isActive: false }));
  await sleep(100);
  s = await p.evaluate(() => ({ pause: !document.getElementById('pauseOv').hidden, screen: __pj.G.screen }));
  check('ana ekranda duraklama ekranı açılmıyor', !s.pause && s.screen === 'home', s);
  await clean(p); await ctx.close();

  section('[7] Tam oturum, kapatıp açma, depolama silinmesi');
  ctx = await newContext();
  p = await launch(ctx);
  await autoWin(p, 0);
  let calls = await callsOf(p);
  const counts = {}; calls.forEach(k => { counts[k] = (counts[k] || 0) + 1; });
  note('çağrılar: ' + JSON.stringify(counts));
  check('kazanmada tam 1 SUCCESS', counts['notification:SUCCESS'] === 1, counts);
  const gapAll = await lightGap(p);
  check('tüm oturumda hafif vuruşlar arası ≥ 40 ms', gapAll === Infinity || gapAll >= 39, gapAll);
  const first = await p.evaluate(() => ({ prefs: Object.fromEntries(window.__native.prefs), save: localStorage.getItem('pj-save-v1'), level: localStorage.getItem('pj-level'), game: __pj.save() }));
  check('kayıt iki depoda aynı', first.save === first.prefs['pj-save-v1'] && first.level === first.prefs['pj-level'], first.prefs);
  check('1. bölüm bitti, jeton arttı', first.game.unlocked === 2 && first.game.coins > 50, first.game);
  await clean(p); await p.close();
  p = await launch(ctx, { seed: first.prefs });
  s = await p.evaluate(() => __pj.save());
  check('kapat-aç: ilerleme aynı', s.unlocked === first.game.unlocked && s.coins === first.game.coins, s);
  await clean(p); await ctx.close();
  ctx = await newContext();   // brand-new storage: as if iOS evicted localStorage
  p = await launch(ctx, { seed: first.prefs });
  s = await p.evaluate(() => ({ game: __pj.save(), ls: localStorage.getItem('pj-save-v1') }));
  check('iOS localStorage\'ı silse de ilerleme geri geldi', s.game.unlocked === first.game.unlocked && s.game.coins === first.game.coins && !!s.ls, s);
  await clean(p);

  section('[8] Ayarlar: gerçek dokunuş, kalıcılık, sıfırlama');
  await p.tap('#btnSettings'); await sleep(250);
  await p.screenshot({ path: path.join(out, 'ayarlar.png') });
  await clearCalls(p);
  await p.tap('#setHaptics'); await sleep(120);
  s = await p.evaluate(() => ({ pref: window.__native.prefs.get('pj-haptics'), ls: localStorage.getItem('pj-haptics'), row: document.getElementById('setHaptics').textContent.trim(), calls: window.__native.calls.length }));
  check('Titreşim kapandı, iki depoya yazıldı, titremedi', s.pref === '0' && s.ls === '0' && s.row === 'Titreşim: Kapalı' && s.calls === 0, s);
  await p.tap('#setClose'); await sleep(150);
  await p.evaluate(() => { __pj.enterPlay(0); }); await sleep(400);
  await p.evaluate(() => { __pj.autoplay(8); });
  await p.waitForFunction(() => __pj.G.moves >= 2, null, { timeout: 90000 }); await sleep(300);
  calls = await callsOf(p);
  check('Titreşim kapalıyken oyunda çağrı yok', calls.length === 0, calls);
  const prefsOff = await p.evaluate(() => Object.fromEntries(window.__native.prefs));
  await ctx.close();
  ctx = await newContext();
  p = await launch(ctx, { seed: prefsOff });
  s = await p.evaluate(() => document.getElementById('setHaptics').textContent.trim());
  check('kapat-aç: Titreşim hâlâ kapalı', s === 'Titreşim: Kapalı', s);
  await p.tap('#btnSettings'); await sleep(200);
  await p.tap('#setHaptics'); await sleep(120);
  calls = await callsOf(p);
  check('tekrar açınca örnek titreşim', calls.length === 1, calls);
  await p.tap('#setSound'); await sleep(120);
  check('Ses kapandı, kaydedildi', (await p.evaluate(() => window.__native.prefs.get('pj-muted'))) === '1');
  await clearCalls(p);
  await p.tap('#setHaptics'); await p.tap('#setHaptics'); await sleep(120);
  calls = await callsOf(p);
  check('Ses kapalıyken Titreşim açık olsa da çağrı yok', calls.length === 0, calls);
  await p.tap('#setSound'); await sleep(100);
  await p.tap('#setReset'); await sleep(60); await p.tap('#setReset'); await sleep(300);
  const prefsReset = await p.evaluate(() => Object.fromEntries(window.__native.prefs));
  check('sıfırlama Preferences\'a yansıdı', JSON.parse(prefsReset['pj-save-v1']).coins === 50 && prefsReset['pj-level'] === '0', prefsReset);
  check('ipucu anahtarları Preferences\'tan silindi', !Object.keys(prefsReset).some(k => k.startsWith('pj-tut-')), Object.keys(prefsReset));
  await clean(p); await ctx.close();
  ctx = await newContext();
  p = await launch(ctx, { seed: prefsReset });
  s = await p.evaluate(() => ({ game: __pj.save(), tut: Object.keys(localStorage).filter(k => k.startsWith('pj-tut-')) }));
  check('sıfırlama sonrası kapat-aç: eski kayıt geri gelmiyor', s.game.coins === 50 && s.game.unlocked === 1 && s.tut.length === 0, s);
  await clean(p); await ctx.close();

  section('[9] Preferences hata verirse');
  ctx = await newContext();
  p = await launch(ctx, { opts: { failKeys: true } });
  s = await p.evaluate(() => ({ screen: __pj.G.screen, coins: __pj.save().coins }));
  check('oyun yine açılıyor', s.screen === 'home' && s.coins === 50, s);
  await ctx.close();

  section('[10] Zaman Dondur ve havlu');
  ctx = await newContext();
  p = await launch(ctx, { seed: { 'pj-seen-help': '1' } });
  await p.evaluate(() => { __pj.enterPlay(0); });
  await playReady(p); await sleep(300);
  await p.evaluate(() => { __pj.autoplay(8, 1); });
  await p.waitForFunction(() => __pj.G.undo.length >= 1 && __pj.G.busy === 0, null, { timeout: 30000 });
  await clearCalls(p);
  await p.tap('#bFreeze'); await sleep(350);
  calls = await callsOf(p);
  s = await p.evaluate(() => ({ frozen: __pj.clock().frozen, left: __pj.G.boost.freeze, shake: !!document.getElementById('bShake') || !!document.getElementById('shakePick') }));
  check('Zaman Dondur: MEDIUM titreşim, süre durdu, Silkele düğmesi yok', calls.includes('impact:MEDIUM') && s.frozen && s.left === 0 && !s.shake, { calls, s });
  await clean(p); await ctx.close();
  ctx = await newContext();
  p = await launch(ctx, { seed: { 'pj-seen-help': '1' } });
  await autoWin(p, 35);
  calls = await callsOf(p);
  note(`36. bölüm: ${calls.length} çağrı, WARNING=${calls.filter(k => k === 'notification:WARNING').length}`);
  check('36. bölüm (havlu) bitti, tam 1 SUCCESS', calls.filter(k => k === 'notification:SUCCESS').length === 1, calls);
  await clean(p); await ctx.close();
  /* jewelry boxes: their lids wait on the belts too and are dropped onto the seated box */
  ctx = await newContext();
  p = await launch(ctx, { seed: { 'pj-seen-help': '1' } });
  await p.evaluate(() => { __pj.enterPlay(60); });
  await playReady(p);
  s = await p.evaluate(() => ({ lids: __pj.beltItems().filter(it => it.type === 'cap').length }));
  check('61. bölümde şeffaf kapak bantlarda bekliyor', s.lids >= 1, s);
  await p.evaluate(() => { __pj.autoplay(8); });
  await p.waitForFunction(() => __pj.G.screen === 'result', null, { timeout: 180000 });
  s = await p.evaluate(() => ({ left: __pj.beltItems().length, capped: __pj.G.st.blocks.filter(b => b.base).every(b => b.capped) }));
  check('61. bölüm bantlardan oynanarak bitti: bantlar boş, takı kutuları kapaklı', s.left === 0 && s.capped, s);
  await clean(p); await ctx.close();

  section('[11] Ekran boyları: taşma ve esneme');
  for (const [name, vp] of Object.entries(PHONES)) {
    ctx = await newContext(vp);
    p = await launch(ctx, { seed: { 'pj-seen-help': '1', 'pj-save-v1': JSON.stringify(SAVED) } });
    s = await fits(p, ['#btnSettings', '#btnPlay']);
    check(`${vp.width}×${vp.height} ana ekran sığıyor`, !s.over && s.off.length === 0, s);
    await p.screenshot({ path: path.join(out, `ana-${name}.png`) });
    await p.evaluate(() => { __pj.enterPlay(6); }); await sleep(900);
    s = await fits(p, ['#btnPause', '#bUndo', '#bVac', '#bFreeze', '#centerStatusPill']);
    check(`${vp.width}×${vp.height} bölüm ekranı sığıyor`, !s.over && s.off.length === 0, s);
    s = await p.evaluate(() => {
      const top = document.getElementById('hudTop').getBoundingClientRect().bottom, bot = document.getElementById('hudBottom').getBoundingClientRect().top;
      const G = __pj.G, W = innerWidth, pts = [];
      for (const b of G.belts) {   // the far corners of every conveyor housing, badge included
        const o = { left: [-1, 0], right: [1, 0], top: [0, -1], bottom: [0, 1] }[b.side], far = 0.34 + 0.14 + (o[0] ? 1.28 : 1.64);
        const cx = G.st.W / 2 + (o[0] ? o[0] * (G.st.W / 2 + far) : 0), cy = G.st.H / 2 + (o[1] ? o[1] * (G.st.H / 2 + far) : 0);
        for (const k of [-1.7, 1.7]) pts.push(__pj.screenOf(cx + (o[0] ? 0 : k), cy + (o[1] ? 0 : k), 0.1));
      }
      return { top, bot, W, out: pts.filter(q => q.x < 0 || q.x > W || q.y < top || q.y > bot).map(q => [Math.round(q.x), Math.round(q.y)]) };
    });
    check(`${vp.width}×${vp.height} bantlar ekranda, üst ve alt şeritlerle çakışmıyor`, s.out.length === 0, s);
    await p.screenshot({ path: path.join(out, `bolum-${name}.png`) });
    await p.evaluate(() => { window.scrollTo(0, 400); document.documentElement.scrollTop = 400; document.body.scrollTop = 400; }); await sleep(60);
    s = await p.evaluate(() => ({ y: scrollY, h: document.documentElement.scrollTop, b: document.body.scrollTop }));
    check(`${vp.width}×${vp.height} sayfa kaydırılamıyor`, s.y === 0 && s.h === 0 && s.b === 0, s);
    await clean(p, `${vp.width}×${vp.height}`); await ctx.close();
  }

  /* ---------- ads: src/ads.js against the fake AdMobPlugin ---------- */
  const SKEW = () => { const real = Date.now.bind(Date); window.__skew = 0; Date.now = () => real() + window.__skew; };
  const adsReady = async page => {
    const phase = await page.evaluate(() => Ads.initAds());
    await sleep(120);
    return phase;
  };
  /* show a rewarded ad, look at the game while it is up, then end it the way a player would */
  const watchAd = (page, how, placement) => page.evaluate(async ([how, placement]) => {
    const res = Ads.showRewarded(placement);
    await new Promise(r => setTimeout(r, 60));
    const during = { showing: Ads.state().showing, avail: Ads.adsAvailable() };
    window.__native.ads.close(how);
    return { res: await window.__native.within(res), during };
  }, [how, placement]);
  const adEvents = page => page.evaluate(() => PJA.events().filter(e => e.name.startsWith('ad_')).map(e =>
    e.name + ':' + (e.props.placement || '') + (e.name === 'ad_completed' ? ':' + e.props.rewarded : e.name === 'ad_failed' ? ':' + e.props.reason : '')));
  const adsStored = page => page.evaluate(() => {
    const read = v => { try { return JSON.parse(v || 'null'); } catch (e) { return null; } };
    return { ls: read(localStorage.getItem('pj-ads')), pref: read(window.__native.prefs.get('pj-ads')) };
  });
  const adsCfg = ADS_CFG();

  section('[A1] Reklam adaptörü: açılış sırası');
  ctx = await newContext();
  p = await launch(ctx, { seed: { 'pj-seen-help': '1' }, before: SKEW });
  s = await p.evaluate(() => ({ log: window.__native.ads.log.slice(), st: Ads.state(), avail: Ads.adsAvailable(), offer: Ads.canOffer(20), plugin: !!Capacitor.Plugins.AdMob }));
  check('AdMob eklentisi enjekte', s.plugin, s);
  check('yeni oyuncuda SDK\'ya hiç dokunulmadı, teklif yok', s.log.length === 0 && s.st.phase === 'idle' && !s.avail && !s.offer, s);
  let phase = await adsReady(p);
  s = await p.evaluate(() => ({ log: window.__native.ads.log.slice(), init: window.__native.ads.init, req: window.__native.ads.req, st: Ads.state() }));
  check('sıra: onay, takip izni, SDK, ön yükleme', s.log.join(',') === 'requestConsentInfo,trackingAuthorizationStatus,requestTrackingAuthorization,initialize,prepare:rewarded,prepare:interstitial', s.log);
  check('hazır: ödüllü ve geçiş reklamı yüklü', phase === 'ready' && s.st.rewarded && s.st.interstitial && s.st.showing === null, s.st);
  check('reklam isteği build ayarıyla aynı (test / gerçek birim)', s.req.rewarded.isTesting === adsCfg.testing && (adsCfg.testing || s.req.rewarded.adId === adsCfg.rewardedId), s.req);
  check('reklam içerik sınırı SDK\'ya iletildi', (s.init.maxAdContentRating || null) === (adsCfg.maxAdContentRating || null), s.init);
  s = await p.evaluate(async () => { const a = await Ads.initAds(); return { a, n: window.__native.ads.log.filter(x => x === 'initialize').length }; });
  check('initAds tekrar çağrılınca SDK yeniden başlamıyor', s.a === 'ready' && s.n === 1, s);

  section('[A2] Ödül yalnızca SDK\'nın ödül olayıyla');
  s = await watchAd(p, 'skip', 'test_skip');
  check('izlenmeden kapatılan reklam ödül vermiyor', s.res.rewarded === false && s.res.reason === 'dismissed', s);
  check('reklam ekrandayken ikinci reklam sunulamıyor', s.during.showing === 'rewarded' && s.during.avail === false, s.during);
  s = await adsStored(p);
  check('izlenmeyen reklam günlük sayaca yazılmadı', !s.ls || s.ls.rewarded === 0, s);
  await sleep(150);
  s = await watchAd(p, 'earn', 'test_earn');
  check('sonuna kadar izlenen reklam ödül veriyor', s.res.rewarded === true && s.res.reason === undefined, s);
  await p.waitForFunction(() => window.__native.prefs.has('pj-ads'), null, { timeout: 5000 }).catch(() => {});   // Preferences answers late on a busy machine
  s = await adsStored(p);
  check('günlük sayaç 1, iki depoda aynı', !!s.ls && !!s.pref && s.ls.rewarded === 1 && s.pref.rewarded === 1 && s.ls.day === TODAY && s.pref.day === TODAY, s);
  await sleep(150);
  s = await watchAd(p, 'late', 'test_late');
  check('kapanıştan hemen sonra gelen ödül olayı sayılıyor', s.res.rewarded === true, s);
  s = await p.evaluate(async () => {
    window.__native.fire('onRewardedVideoAdReward', { type: 'coins', amount: 1 });
    window.__native.fire('onRewardedVideoAdDismissed', {});
    await new Promise(r => setTimeout(r, 800));
    return { n: JSON.parse(localStorage.getItem('pj-ads')).rewarded, showing: Ads.state().showing };
  });
  check('ekranda reklam yokken gelen ödül olayı yok sayılıyor', s.n === 2 && s.showing === null, s);
  s = await p.evaluate(async () => {
    const a = Ads.showRewarded('test_a');
    await new Promise(r => setTimeout(r, 40));
    const b = await window.__native.within(Ads.showRewarded('test_b'));
    window.__native.ads.close('earn');
    return { a: await window.__native.within(a), b, shows: window.__native.ads.log.filter(x => x === 'show:rewarded').length };
  });
  check('art arda iki çağrı tek reklam ve tek ödül', s.a.rewarded === true && s.b.rewarded === false && s.b.reason === 'busy' && s.shows === 4, s);
  s = await adEvents(p);
  check('olaylar: ad_shown, ad_completed, ad_failed', ['ad_shown:test_skip', 'ad_completed:test_skip:false', 'ad_completed:test_earn:true', 'ad_completed:test_late:true', 'ad_failed:test_b:busy'].every(x => s.includes(x)), s);
  await sleep(150);
  s = await p.evaluate(() => ({ l5: Ads.canOffer(5), l6: Ads.canOffer(6), nan: Ads.canOffer(undefined), left: Ads.capLeft() }));
  check('bölüm 1–5\'te teklif yok, 6\'dan itibaren var', s.l5 === false && s.l6 === true && s.nan === false && s.left === 7, s);

  section('[A3] Geçiş reklamı aralığı');
  s = await p.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms)), out = {};
    Ads.levelDone(3); Ads.levelDone(7); Ads.levelDone(8);
    window.__skew = 200000;
    out.early = Ads.state().since === 2 && !Ads.interstitialDue(9);     // level 3 does not count, two is not enough
    Ads.levelDone(9);
    out.lowLevel = Ads.interstitialDue(5);
    window.__skew = 0;
    out.tooSoon = Ads.interstitialDue(9);                                // a rewarded ad closed moments ago
    window.__skew = 200000;
    out.due = Ads.interstitialDue(9);
    const r = Ads.showInterstitial('level_end');
    await wait(60);
    out.during = Ads.state().showing;
    window.__native.ads.close();
    out.res = await window.__native.within(r);
    await wait(150);
    out.after = Ads.state();
    window.__skew = 600000;
    Ads.levelDone(10); Ads.levelDone(11); Ads.levelDone(12);
    out.three = Ads.interstitialDue(13);                                 // the gap alternates 3, 4
    Ads.levelDone(13);
    out.four = Ads.interstitialDue(14);
    Ads.setNoAds(true);
    out.noAds = Ads.interstitialDue(14) || Ads.adsAvailable('interstitial');
    out.rewardedStill = Ads.canOffer(14);
    Ads.setNoAds(false);
    return out;
  });
  check('3 bölümden önce, 1–5\'te ve başka reklamın hemen ardından yok', s.early && s.lowLevel === false && s.tooSoon === false, s);
  check('3 bölüm sonra gösterildi, sayaç sıfırlandı', s.due === true && s.during === 'interstitial' && s.res.shown === true && s.after.since === 0 && s.after.inters === 1, s);
  check('sıradaki aralık 4 bölüm', s.three === false && s.four === true, s);
  check('reklamsız: geçiş reklamı kapalı, ödüllü açık', s.noAds === false && s.rewardedStill === true, s);
  await clean(p, 'reklam oturumunda'); await ctx.close();

  section('[A4] Günlük sınır ve bozuk kayıt');
  ctx = await newContext();
  p = await launch(ctx, { seed: { 'pj-ads': JSON.stringify({ day: TODAY, rewarded: 10, since: 1, inters: 0 }) } });
  await adsReady(p);
  s = await p.evaluate(async () => {
    const offer = Ads.canOffer(20) || Ads.canOffer(21), res = await window.__native.within(Ads.showRewarded('test_cap'));
    return { offer, left: Ads.capLeft(), res, caps: PJA.events().filter(e => e.name === 'ad_daily_cap_hit').length, shows: window.__native.ads.log.filter(x => x.startsWith('show')).length };
  });
  check('günlük sınır yalnızca Preferences\'tan geri gelen kayıtla da işliyor: teklif de gösterim de yok', s.offer === false && s.left === 0 && s.res.rewarded === false && s.res.reason === 'daily_cap' && s.shows === 0, s);
  check('ad_daily_cap_hit günde bir kez', s.caps === 1, s);
  await clean(p); await ctx.close();
  ctx = await newContext();
  p = await launch(ctx, { seed: { 'pj-ads': JSON.stringify({ day: '2020-01-01', rewarded: 10, since: 2, inters: 1 }) } });
  s = await p.evaluate(() => ({ left: Ads.capLeft(), st: Ads.state() }));
  check('yeni günde sayaç sıfır, geçiş sayacı duruyor', s.left === 10 && s.st.since === 2 && s.st.inters === 1, s);
  await clean(p); await ctx.close();
  for (const [name, raw] of [['yarım JSON', '{"day":"2026'], ['yanlış tipler', '{"day":5,"rewarded":-3,"since":"x","inters":null}'], ['dizi', '[1,2]']]) {
    ctx = await newContext();
    p = await launch(ctx, { seed: { 'pj-ads': raw } });
    await adsReady(p);
    s = await p.evaluate(() => ({ left: Ads.capLeft(), st: Ads.state(), screen: __pj.G.screen }));
    check(`bozuk pj-ads (${name}): oyun açılıyor, sayaçlar sıfırdan`, s.screen === 'home' && s.left === 10 && s.st.since === 0 && s.st.inters === 0 && s.st.phase === 'ready', s);
    await clean(p); await ctx.close();
  }

  section('[A5] Onay (UMP) ve takip izni (ATT)');
  ctx = await newContext();
  p = await launch(ctx, { opts: { ads: { consent: { status: 'REQUIRED', isConsentFormAvailable: true, canRequestAds: false, privacyOptionsRequirementStatus: 'UNKNOWN' } } } });
  phase = await adsReady(p);
  s = await p.evaluate(() => ({ log: window.__native.ads.log.slice(), privacy: Ads.privacyOptionsRequired() }));
  check('onay gerekiyorsa form SDK\'dan önce', phase === 'ready' && s.log.indexOf('showConsentForm') === 1 && s.log.indexOf('showConsentForm') < s.log.indexOf('initialize'), s.log);
  check('gizlilik seçenekleri girişi gerekli sayılıyor', s.privacy === true, s);
  await clean(p); await ctx.close();
  ctx = await newContext();
  p = await launch(ctx, { opts: { ads: { consent: { status: 'REQUIRED', isConsentFormAvailable: true, canRequestAds: false, privacyOptionsRequirementStatus: 'UNKNOWN' }, afterForm: { status: 'OBTAINED', canRequestAds: false, privacyOptionsRequirementStatus: 'REQUIRED' } } } });
  phase = await adsReady(p);
  s = await p.evaluate(async () => ({ log: window.__native.ads.log.slice(), offer: Ads.canOffer(20), res: await window.__native.within(Ads.showRewarded('test_blocked')), again: await Ads.initAds(), n: window.__native.ads.log.length }));
  check('reklam isteğine izin yoksa SDK başlamıyor, izin de sorulmuyor', phase === 'blocked' && !s.log.includes('initialize') && !s.log.includes('requestTrackingAuthorization') && s.offer === false && s.res.rewarded === false, s);
  check('aynı oturumda onay yeniden sorulmuyor', s.again === 'blocked' && s.n === s.log.length, s);
  s = await p.evaluate(async () => {
    Object.assign(window.__native.ads.consent, { isConsentFormAvailable: false, canRequestAds: true });   // the player changes their mind in the form
    const ok = await Ads.showPrivacyOptions();
    await new Promise(r => setTimeout(r, 200));
    return { ok, st: Ads.state(), log: window.__native.ads.log.slice() };
  });
  check('gizlilik seçeneklerinden izin verilince reklamlar açılıyor', s.ok === true && s.st.phase === 'ready' && s.st.rewarded && s.log.includes('showPrivacyOptionsForm'), s);
  await clean(p); await ctx.close();
  ctx = await newContext();
  p = await launch(ctx, { opts: { ads: { att: 'denied' } } });
  phase = await adsReady(p);
  s = await p.evaluate(() => window.__native.ads.log.slice());
  check('takip izni daha önce yanıtlandıysa tekrar sorulmuyor, reklam yine çalışıyor', phase === 'ready' && !s.includes('requestTrackingAuthorization') && s.includes('initialize'), s);
  await clean(p); await ctx.close();

  section('[A6] SDK hata verirse oyun etkilenmiyor');
  ctx = await newContext();
  p = await launch(ctx, { opts: { ads: { consentFails: true } } });
  phase = await adsReady(p);
  s = await p.evaluate(async () => ({ log: window.__native.ads.log.slice(), offer: Ads.canOffer(20), res: await window.__native.within(Ads.showRewarded('test_off')), inter: await window.__native.within(Ads.showInterstitial('test_off')), screen: __pj.G.screen, ev: PJA.events().filter(e => e.name === 'ad_failed').map(e => e.props.placement) }));
  check('onay sorgusu başarısız: SDK başlamıyor, çağrılar sessizce "reklam yok" dönüyor', phase === 'idle' && !s.log.includes('initialize') && s.offer === false && s.res.rewarded === false && s.inter.shown === false && s.screen === 'home' && s.ev.includes('init'), s);
  check('sayfada yakalanmamış hata yok', p.errs.filter(e => e.startsWith('pageerror')).length === 0, p.errs);
  await ctx.close();
  ctx = await newContext();
  p = await launch(ctx, { opts: { ads: { fill: { rewarded: false, interstitial: true } } } });
  phase = await adsReady(p);
  s = await p.evaluate(async () => ({ st: Ads.state(), offer: Ads.canOffer(20), res: await window.__native.within(Ads.showRewarded('test_nofill')), shows: window.__native.ads.log.filter(x => x.startsWith('show')).length }));
  check('reklam dolmadıysa teklif yok, gösterim denenmiyor', phase === 'ready' && s.st.rewarded === false && s.st.interstitial === true && s.offer === false && s.res.reason === 'unavailable' && s.shows === 0, s);
  check('sayfada yakalanmamış hata yok', p.errs.filter(e => e.startsWith('pageerror')).length === 0, p.errs);
  await ctx.close();
  ctx = await newContext();
  p = await launch(ctx, { opts: { ads: { present: false } } });
  await adsReady(p);
  s = await p.evaluate(async () => { const t = performance.now(), res = await window.__native.within(Ads.showRewarded('test_stuck')); return { res, ms: Math.round(performance.now() - t), showing: Ads.state().showing }; });
  check('SDK hiç yanıt vermezse ekran geri veriliyor, ödül yok', s.res.rewarded === false && s.res.reason === 'no_show' && s.showing === null && s.ms > 7000 && s.ms < 12000, s);
  await clean(p); await ctx.close();

  /* ---------- ads in the game: real taps on the offers ---------- */
  const BROKE = { stars: {}, best: {}, coins: 0, extras: { undo: 0, vac: 0, freeze: 0 }, chests: 0, unlocked: 12 };
  const seedFor = (save, extra) => Object.assign({ 'pj-seen-help': '1', 'pj-save-v1': JSON.stringify(save) }, extra || {});
  const shown = (page, sels) => page.evaluate(list => Object.fromEntries(list.map(sel => {
    const n = document.querySelector(sel); return [sel, !!n && !n.hidden && n.getBoundingClientRect().width > 0];
  })), sels);
  const rewardedShows = page => page.evaluate(() => window.__native.ads.log.filter(x => x === 'show:rewarded').length);
  /* tap an ad button, then end the ad the way a player would */
  const tapAd = async (page, sel, how) => {
    await page.tap(sel); await sleep(150);
    const showing = await page.evaluate(() => Ads.state().showing);
    await page.evaluate(h => window.__native.ads.close(h), how);
    await sleep(how === 'skip' ? 950 : 300);   // a closed ad waits out the reward grace period
    return showing;
  };
  const outOf = (page, kind) => page.evaluate(k => { __pj.G.boost[k] = 0; }, kind);
  const fewMoves = async page => {
    await page.evaluate(() => { __pj.autoplay(8, 2); });
    await page.waitForFunction(() => __pj.G.undo.length >= 2 && __pj.G.busy === 0, null, { timeout: 60000 });
    await sleep(200);
  };

  section('[A7] Oyunda: SDK ne zaman başlıyor');
  ctx = await newContext();
  p = await launch(ctx, { seed: seedFor(Object.assign({}, BROKE, { unlocked: 5 })) });
  await sleep(1200);
  s = await p.evaluate(() => window.__native.ads.log.slice());
  check('5. bölümdeki oyuncuda SDK, onay ve izin ekranı yok', s.length === 0, s);
  await clean(p); await ctx.close();
  ctx = await newContext();
  p = await launch(ctx, { seed: seedFor(BROKE), before: SKEW });
  await sleep(1200);
  s = await p.evaluate(() => ({ log: window.__native.ads.log.slice(), st: Ads.state(), screen: __pj.G.screen }));
  check('6. bölüme ulaşan oyuncuda SDK ana ekranda kendiliğinden başlıyor', s.screen === 'home' && s.log.includes('initialize') && s.st.phase === 'ready' && s.st.rewarded, s);
  await p.tap('#btnSettings'); await sleep(200);
  s = await shown(p, ['#setPrivacy', '#setTips']);
  check('onay gerekmiyorsa Ayarlar\'da gizlilik satırı yok', s['#setPrivacy'] === false && s['#setTips'] === true, s);
  await p.tap('#setClose'); await sleep(150);

  section('[A8] Oyunda: booster için reklam');
  await p.evaluate(() => { __pj.enterPlay(2); });
  await playReady(p); await sleep(300);
  await outOf(p, 'vac');
  await p.tap('#bVac'); await sleep(250);
  s = Object.assign(await shown(p, ['#buyOv', '#buyAd']), { text: await p.textContent('#buyText') });
  check('3. bölümde jeton yetmese de reklam teklifi yok', s['#buyOv'] === true && s['#buyAd'] === false && /Bölüm bitirerek/.test(s.text), s);
  await p.tap('#buyNo'); await sleep(150);
  await p.evaluate(() => { __pj.enterPlay(6); });
  await playReady(p); await sleep(300);
  await fewMoves(p);                       // the clock is running from here on, as in a real game
  await outOf(p, 'vac');
  await p.tap('#bVac'); await sleep(250);
  s = Object.assign(await shown(p, ['#buyOv', '#buyAd']), { ad: await p.textContent('#buyAd'), text: await p.textContent('#buyText'), ok: await p.isDisabled('#buyOk') });
  check('7. bölümde jeton yetmeyince "Reklam izle: +1 Vakum"', s['#buyAd'] === true && s.ad.trim() === 'Reklam izle: +1 Vakum' && /reklam izleyerek 1 Vakum/.test(s.text) && s.ok === true, s);
  await p.screenshot({ path: path.join(out, 'reklam-booster.png') });
  let showing = await tapAd(p, '#buyAd', 'skip');
  s = Object.assign(await shown(p, ['#buyOv']), await p.evaluate(() => ({ vac: __pj.save().extras.vac, left: __pj.G.boost.vac, coins: __pj.save().coins, text: document.getElementById('buyText').textContent })));
  check('reklam izlenmeden kapatılınca booster verilmedi, nedeni yazıyor', showing === 'rewarded' && s.vac === 0 && s.left === 0 && s.coins === 0 && s['#buyOv'] === true && /ödül verilmedi/.test(s.text), s);
  await p.waitForFunction(() => !document.getElementById('buyAd').hidden, null, { timeout: 5000 });
  let before = await rewardedShows(p);
  await p.evaluate(() => { const b = document.getElementById('buyAd'); b.click(); b.click(); b.click(); });
  await sleep(150);
  check('düğmeye art arda basınca tek reklam açılıyor', (await rewardedShows(p)) === before + 1, await rewardedShows(p));
  /* what iOS does while a full-screen ad covers the web view (seen on the simulator with the real SDK): the page reports hidden */
  await p.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.hidden;
    window.__native.fire('appStateChange', { isActive: false }); window.__native.fire('appStateChange', { isActive: true });
  });
  await sleep(150);
  check('reklam sayfayı kapatınca oyun kendini duraklatmıyor', (await shown(p, ['#pauseOv']))['#pauseOv'] === false);
  await p.evaluate(() => window.__native.ads.close('earn')); await sleep(300);
  s = Object.assign(await shown(p, ['#pauseOv', '#buyOv']), await p.evaluate(() => ({ frozen: __pj.G.pauseAt != null, note: document.getElementById('guideText').textContent })));
  check('reklam kapanınca ödül bildirimi görünüyor, saat yürüyor, duraklatma kartı yok', s['#pauseOv'] === false && s['#buyOv'] === false && s.frozen === false && /kazandın/.test(s.note), s);
  s = Object.assign(await shown(p, ['#buyOv']), await p.evaluate(() => ({ vac: __pj.save().extras.vac, badge: document.getElementById('nVac').textContent, coins: __pj.save().coins,
    stored: JSON.parse(window.__native.prefs.get('pj-save-v1')).extras.vac, day: JSON.parse(localStorage.getItem('pj-ads')).rewarded })));
  check('reklam sonuna kadar izlenince tam +1 Vakum, jeton harcanmadı', s.vac === 1 && s.stored === 1 && s.badge === '1' && s.coins === 0 && s['#buyOv'] === false && s.day === 1, s);
  s = await adEvents(p);
  check('olaylar: ad_offer, ad_shown, ad_completed (false sonra true)', ['ad_offer:booster_vac', 'ad_shown:booster_vac', 'ad_completed:booster_vac:false', 'ad_completed:booster_vac:true'].every(x => s.includes(x)) && s.filter(x => x === 'ad_offer:booster_vac').length === 1, s);
  await p.evaluate(() => { __pj.save().coins = 500; });
  await outOf(p, 'freeze');
  await p.tap('#bFreeze'); await sleep(250);
  s = Object.assign(await shown(p, ['#buyOv', '#buyAd']), { ok: await p.isDisabled('#buyOk') });
  check('jeton yetiyorsa reklam teklifi yok, jetonla alım açık', s['#buyOv'] === true && s['#buyAd'] === false && s.ok === false, s);
  await p.tap('#buyNo'); await sleep(150);
  await p.evaluate(() => { __pj.save().coins = 0; });

  section('[A9] Oyunda: Out of Space ekranında reklamla geri alma');
  await fewMoves(p);
  await p.evaluate(() => { __pj.openFail(false); }); await sleep(300);
  s = await shown(p, ['#failOv', '#fAd']);
  check('geri alma hakkı varken reklam teklifi yok', s['#failOv'] === true && s['#fAd'] === false, s);
  await p.tap('#fClose'); await sleep(200);
  await outOf(p, 'undo');
  await p.evaluate(() => { __pj.openFail(false); }); await sleep(300);
  s = Object.assign(await shown(p, ['#fAd']), { ad: await p.textContent('#fAd'), undo: await p.textContent('#fUndo') });
  check('hak bitince "Reklam izle: son hamleyi geri al"', s['#fAd'] === true && s.ad.trim() === 'Reklam izle: son hamleyi geri al' && /30 jeton/.test(s.undo), s);
  await p.screenshot({ path: path.join(out, 'reklam-fail.png') });
  before = await p.evaluate(() => ({ undo: __pj.G.undo.length, moves: __pj.G.moves }));
  showing = await tapAd(p, '#fAd', 'skip');
  s = Object.assign(await shown(p, ['#failOv']), await p.evaluate(() => ({ undo: __pj.G.undo.length, moves: __pj.G.moves, used: __pj.G.adUndo, text: document.getElementById('failText').textContent })));
  check('reklam izlenmeden kapatılınca hamle geri alınmadı', showing === 'rewarded' && s.undo === before.undo && s.moves === before.moves && s.used === false && s['#failOv'] === true && /ödül verilmedi/.test(s.text), s);
  await p.waitForFunction(() => !document.getElementById('fAd').hidden, null, { timeout: 5000 });
  await tapAd(p, '#fAd', 'earn');
  s = Object.assign(await shown(p, ['#failOv']), await p.evaluate(() => ({ undo: __pj.G.undo.length, moves: __pj.G.moves, used: __pj.G.adUndo, extras: __pj.save().extras.undo, left: __pj.G.boost.undo,
    ev: PJA.events().filter(e => e.name === 'booster_use').map(e => e.props.kind + ':' + e.props.source) })));
  check('reklam izlenince son hamle geri alındı, booster harcanmadı', s.undo === before.undo - 1 && s.moves < before.moves && s.used === true && s.extras === 0 && s.left === 0 && s['#failOv'] === false && s.ev.includes('undo:ad'), s);
  await p.evaluate(() => { __pj.openFail(false); }); await sleep(300);
  s = await shown(p, ['#failOv', '#fAd']);
  check('aynı bölümde ikinci reklamla geri alma yok', s['#failOv'] === true && s['#fAd'] === false, s);
  await p.tap('#fRestart'); await sleep(400);
  s = await p.evaluate(() => ({ used: __pj.G.adUndo, moves: __pj.G.moves }));
  check('bölüm yeniden başlayınca hak yenileniyor', s.used === false && s.moves === 0, s);
  await clean(p, 'oyun içi reklam oturumunda'); await ctx.close();

  section('[A10] Oyunda: geçiş reklamı yalnızca sonuç ekranından sonra');
  ctx = await newContext();
  p = await launch(ctx, { seed: seedFor(BROKE, { 'pj-ads': JSON.stringify({ day: TODAY, rewarded: 0, since: 2, inters: 0 }) }), before: SKEW });
  await sleep(1200);
  await p.evaluate(() => { window.__skew = 300000; });   // well past the start-up quiet period
  await autoWin(p, 6);
  s = await p.evaluate(() => ({ log: window.__native.ads.log.filter(x => x.startsWith('show')), since: Ads.state().since, screen: __pj.G.screen }));
  check('bölüm boyunca ve kazanma anında reklam açılmadı', s.log.length === 0 && s.since === 3 && s.screen === 'result', s);
  await p.tap('#resTitle'); await sleep(250);
  if (!(await p.evaluate(() => Ads.state().showing))) { await p.tap('#resTitle'); await sleep(250); }   // the first tap may only finish the result animation
  s = await p.evaluate(() => ({ showing: Ads.state().showing, screen: __pj.G.screen, result: !document.getElementById('result').hidden }));
  check('sonuç ekranı geçilince geçiş reklamı açıldı, oyun bekliyor', s.showing === 'interstitial' && s.screen === 'result' && s.result === true, s);
  await p.evaluate(() => { document.getElementById('resTitle').click(); }); await sleep(100);
  check('reklam açıkken dokunmak ikinci reklam açmıyor', (await p.evaluate(() => window.__native.ads.log.filter(x => x === 'show:interstitial').length)) === 1);
  await p.evaluate(() => window.__native.ads.close()); await sleep(400);
  s = await p.evaluate(() => ({ screen: __pj.G.screen, since: Ads.state().since, ev: PJA.events().filter(e => e.name.startsWith('ad_')).map(e => e.name + ':' + e.props.placement + ':' + e.props.format) }));
  check('reklam kapanınca ana ekran, sayaç sıfır', s.screen === 'home' && s.since === 0 && s.ev.includes('ad_shown:level_end:interstitial') && s.ev.includes('ad_completed:level_end:interstitial'), s);
  await p.evaluate(() => { window.__skew = 900000; });
  await autoWin(p, 7);
  await p.tap('#resTitle'); await sleep(300);
  if ((await p.evaluate(() => __pj.G.screen)) === 'result') { await p.tap('#resTitle'); await sleep(300); }
  s = await p.evaluate(() => ({ screen: __pj.G.screen, n: window.__native.ads.log.filter(x => x === 'show:interstitial').length, since: Ads.state().since }));
  check('hemen sonraki bölümde geçiş reklamı yok (art arda değil)', s.screen === 'home' && s.n === 1 && s.since === 1, s);
  await clean(p, 'geçiş reklamı oturumunda'); await ctx.close();

  section('[A11] Oyunda: gizlilik seçenekleri ve küçük ekran');
  ctx = await newContext();
  p = await launch(ctx, { seed: seedFor(BROKE), opts: { ads: { consent: { status: 'REQUIRED', isConsentFormAvailable: true, canRequestAds: false, privacyOptionsRequirementStatus: 'UNKNOWN' } } } });
  await sleep(1200);
  await p.tap('#btnSettings'); await sleep(200);
  s = await shown(p, ['#setPrivacy']);
  check('onay alınan oyuncuya Ayarlar\'da "Reklam gizlilik seçenekleri"', s['#setPrivacy'] === true, s);
  await p.screenshot({ path: path.join(out, 'ayarlar-gizlilik.png') });
  await p.tap('#setPrivacy'); await sleep(200);
  s = Object.assign(await shown(p, ['#settingsOv']), { log: await p.evaluate(() => window.__native.ads.log.slice()) });
  check('satır UMP gizlilik formunu açıyor', s.log.includes('showPrivacyOptionsForm') && s['#settingsOv'] === false, s);
  await clean(p); await ctx.close();
  ctx = await newContext(PHONES.se);
  p = await launch(ctx, { seed: seedFor(BROKE) });
  await sleep(1200);
  await p.evaluate(() => { __pj.enterPlay(6); });
  await playReady(p); await sleep(300);
  await outOf(p, 'vac');
  await p.tap('#bVac'); await sleep(300);
  s = await fits(p, ['#buyOk', '#buyAd', '#buyNo']);
  check('375×667 reklamlı satın alma kartı sığıyor', !s.over && s.off.length === 0, s);
  await p.screenshot({ path: path.join(out, 'reklam-booster-se.png') });
  await p.tap('#buyNo'); await sleep(150);
  await fewMoves(p);
  await outOf(p, 'undo');
  await p.evaluate(() => { __pj.openFail(false); }); await sleep(300);
  s = await fits(p, ['#fAd', '#fUndo', '#fRestart', '#fClose']);
  check('375×667 reklamlı Out of Space kartı sığıyor', !s.over && s.off.length === 0, s);
  await p.screenshot({ path: path.join(out, 'reklam-fail-se.png') });
  await clean(p, '375×667 reklam ekranlarında'); await ctx.close();

  /* ---------- economy: one transaction at a time ---------- */
  const BANK = { stars: {}, best: {}, coins: 200, extras: { undo: 1, vac: 1, freeze: 1 }, chests: 0, unlocked: 12 };
  const eco = page => page.evaluate(() => ({ coins: __pj.save().coins, extras: Object.assign({}, __pj.save().extras), boost: Object.assign({}, __pj.G.boost),
    undo: __pj.G.undo.length, moves: __pj.G.moves, used: __pj.G.boostersUsed, mode: __pj.G.mode, busy: __pj.G.busy }));
  const uses = page => page.evaluate(() => PJA.events().filter(e => e.name === 'booster_use').map(e => e.props.kind + ':' + e.props.source));
  const storedExtras = page => page.evaluate(() => JSON.parse(window.__native.prefs.get('pj-save-v1') || '{"extras":{}}').extras);

  section('[T1] Süre limiti, Zaman Dondur ve süre dolunca');
  /* the checksum the game wrote while Zaman Dondur's slot still held Silkele's spares */
  const oldSum = sv => {
    const stars = Object.keys(sv.stars).sort((x, y) => x - y).map(k => k + ':' + sv.stars[k]).join(',');
    const text = ['v1', sv.coins, sv.extras.undo, sv.extras.vac, sv.extras.shake, sv.chests, sv.unlocked, stars].join('|');
    let h = 0x811C9DC5;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(16).padStart(8, '0');
  };
  const OLD = { stars: { 1: 3 }, best: {}, coins: 100, extras: { undo: 0, vac: 0, shake: 2 }, chests: 0, unlocked: 12 };
  const clock = page => page.evaluate(() => __pj.clock());
  const pillHas = (page, k) => page.evaluate(c => document.getElementById('centerStatusPill').classList.contains(c), k);
  ctx = await newContext();
  p = await launch(ctx, { seed: seedFor(OLD, { 'pj-save-checksum': oldSum(OLD) }), opts: { timer: true } });
  s = await p.evaluate(() => ({ extras: __pj.save().extras, ev: PJA.events().filter(e => e.name === 'save_integrity').length }));
  check('eski kayıttaki 2 Silkele yedeği 2 Zaman Dondur oldu, imza hâlâ geçerli', s.extras.freeze === 2 && !('shake' in s.extras) && s.ev === 0, s);
  s = await p.evaluate(() => { const out = []; for (let i = 0; i < 100; i++) out.push(__pj.timeLimit(i)); return out; });
  check('100 bölümün hepsinin süresi var: 45–240 sn, 5\'in katı, ilk bölümler cömert', s.every(v => v >= 45 && v <= 240 && v % 5 === 0) && s[0] >= 60, s);
  await sleep(900);                         // the ad SDK starts on the home screen for a level-12 player
  await p.evaluate(() => { __pj.enterPlay(6); });
  await playReady(p); await sleep(300);
  let c0 = await clock(p);
  const lim = await p.evaluate(() => __pj.timeLimit(6));
  check('7. bölüm sayacı tam süreyle başlıyor, ilk hamleye kadar durmuş', c0.limit === lim * 1000 && c0.left === c0.limit && !c0.running && c0.label === `${Math.floor(lim / 60)}:${String(lim % 60).padStart(2, '0')}`, { c0, lim });
  await sleep(1100);
  check('hamle yokken süre akmıyor', (await clock(p)).left === c0.limit);
  await p.tap('#bFreeze'); await sleep(250);
  s = Object.assign(await clock(p), await p.evaluate(() => ({ boost: __pj.G.boost.freeze, extras: __pj.save().extras.freeze, note: document.getElementById('guideText').textContent, buy: !document.getElementById('buyOv').hidden })));
  check('ilk hamleden önce Zaman Dondur harcanmıyor, nedeni yazıyor', !s.frozen && s.boost === 1 && s.extras === 2 && !s.buy && /ilk hamlende/.test(s.note), s);
  await fewMoves(p);
  c0 = await clock(p);
  check('ilk hamleyle süre akıyor', c0.running && c0.left < c0.limit, c0);
  await p.tap('#btnPause'); await sleep(200);
  c0 = await clock(p); await sleep(1100);
  let c1 = await clock(p);
  check('duraklatınca süre duruyor', !c1.running && Math.abs(c1.left - c0.left) < 30, { c0, c1 });
  await p.tap('#btnResume'); await sleep(200);
  check('devam edince süre yine akıyor', (await clock(p)).running);
  /* the last seconds */
  await p.evaluate(ms => __pj.clockSkip(ms), (await clock(p)).left - 8600); await sleep(700);
  s = { warn: await pillHas(p, 'warn'), nudge: await p.evaluate(() => document.getElementById('bFreeze').classList.contains('nudge')), c: await clock(p) };
  check('son 10 saniye: sayaç kırmızı, Zaman Dondur dikkat çekiyor', s.warn && s.nudge && /^0:0\d$/.test(s.c.label), s);
  await p.tap('#bFreeze'); await sleep(300);
  c0 = await clock(p); await sleep(1200); c1 = await clock(p);
  s = Object.assign({}, c1, await p.evaluate(() => ({ boost: __pj.G.boost.freeze, extras: __pj.save().extras.freeze, frost: document.getElementById('frostFx').classList.contains('on'),
    iced: document.getElementById('bFreeze').classList.contains('iced'), ev: PJA.events().filter(e => e.name === 'booster_use').map(e => e.props.kind + ':' + e.props.source) })),
    { pill: await pillHas(p, 'frozen'), warn: await pillHas(p, 'warn') });
  check('Zaman Dondur: bölüm hakkından 1 gitti, süre durdu, buz efekti açık', s.frozen && c1.left === c0.left && s.boost === 0 && s.extras === 2 && s.frost && s.iced && s.pill && !s.warn && s.ev.includes('freeze:free'), s);
  await p.tap('#bFreeze'); await sleep(250);
  s = await p.evaluate(() => ({ boost: __pj.G.boost.freeze, extras: __pj.save().extras.freeze, buy: !document.getElementById('buyOv').hidden, note: document.getElementById('guideText').textContent }));
  check('donmuşken ikinci kez basmak harcamıyor', s.boost === 0 && s.extras === 2 && !s.buy && /zaten donmuş/.test(s.note), s);
  await p.evaluate(() => __pj.clockSkip(15000)); await sleep(300);
  s = Object.assign(await clock(p), { pill: await pillHas(p, 'frozen'), frost: await p.evaluate(() => document.getElementById('frostFx').classList.contains('on')) });
  check('15 saniye sonra buz çözülüyor, süre kaldığı yerden akıyor', !s.frozen && !s.pill && !s.frost && s.left > 0 && s.left < c1.left, { s, c1 });
  /* out of time */
  await p.evaluate(ms => __pj.clockSkip(ms), (await clock(p)).left + 200); await sleep(500);
  s = Object.assign(await clock(p), await shown(p, ['#timeOv', '#tBuy', '#tRestart', '#tAd']), await p.evaluate(() => ({
    fails: PJA.events().filter(e => e.name === 'level_fail').map(e => e.props.reason), text: document.getElementById('timeText').textContent })));
  check('süre bitince "Süre Doldu" kartı, level_fail reason=time', s.up && !s.running && s['#timeOv'] && s['#tBuy'] && s['#tRestart'] && s.fails.includes('time') && /eşya kaldı/.test(s.text), s);
  check('ilk süre bitişinde reklamla +30 sn teklif ediliyor', s['#tAd'] === true, s);
  await p.screenshot({ path: path.join(out, 'sure-doldu.png') });
  const t1a = await p.evaluate(() => {
    const G = __pj.G, belt = G.belts.find(x => x.items.length);
    return { moves: G.moves, q: __pj.beltItems().length, undo: G.undo.length, from: __pj.slotScreen(belt.side) };
  });
  await p.mouse.move(t1a.from.x, t1a.from.y); await p.mouse.down(); await p.mouse.move(t1a.from.x, t1a.from.y - 90, { steps: 6 }); await p.mouse.up();
  await p.evaluate(() => { document.getElementById('bUndo').click(); __pj.openFail(false); });
  await sleep(250);
  s = Object.assign(await p.evaluate(() => ({ moves: __pj.G.moves, q: __pj.beltItems().length, undo: __pj.G.undo.length })), await shown(p, ['#failOv']));
  check('süre bitince tahta ve booster\'lar kilitli, Out of Space üstüne açılmıyor', s.moves === t1a.moves && s.q === t1a.q && s.undo === t1a.undo && !s['#failOv'], { t1a, s });
  showing = await tapAd(p, '#tAd', 'skip');
  s = Object.assign(await clock(p), await shown(p, ['#timeOv']), { text: await p.textContent('#timeText') });
  check('reklam yarıda kapanınca süre eklenmiyor, nedeni yazıyor', showing === 'rewarded' && s.up && s['#timeOv'] && /ödül verilmedi/.test(s.text), s);
  await p.waitForFunction(() => !document.getElementById('tAd').hidden, null, { timeout: 5000 });
  await tapAd(p, '#tAd', 'earn'); await sleep(200);
  s = Object.assign(await clock(p), await shown(p, ['#timeOv']), await p.evaluate(() => ({ coins: __pj.save().coins, ad: __pj.G.adTime })));
  check('reklam izlenince +30 sn, jeton harcanmadı, oyun sürüyor', !s.up && !s['#timeOv'] && s.running && s.left > 28000 && s.left <= 30000 && s.coins === 100 && s.ad && s.extra === 1, s);
  await p.evaluate(ms => __pj.clockSkip(ms), (await clock(p)).left + 200); await sleep(500);
  s = Object.assign(await shown(p, ['#timeOv', '#tAd']), { buy: await p.isDisabled('#tBuy'), label: await p.textContent('#tBuy') });
  check('ikinci kez: reklam yok, 60 jetonla +30 sn açık', s['#timeOv'] && !s['#tAd'] && !s.buy && /60 jeton/.test(s.label), s);
  await p.evaluate(() => { const b = document.getElementById('tBuy'); b.click(); b.click(); });
  await sleep(300);
  s = Object.assign(await clock(p), await shown(p, ['#timeOv']), await p.evaluate(() => ({ coins: __pj.save().coins, stored: JSON.parse(window.__native.prefs.get('pj-save-v1')).coins,
    ev: PJA.events().filter(e => e.name === 'time_extra').map(e => e.props.source) })));
  check('jetonla +30 sn: çift dokunuş tek alım, tam 60 jeton, kaydedildi', !s.up && !s['#timeOv'] && s.left > 28000 && s.coins === 40 && s.stored === 40 && s.extra === 2 && s.ev.join() === 'ad,coins', s);
  await p.evaluate(ms => __pj.clockSkip(ms), (await clock(p)).left + 200); await sleep(500);
  s = { buy: await p.isDisabled('#tBuy'), text: await p.textContent('#timeText') };
  check('jeton yetmeyince ek süre kapalı, ne kadar gerektiği yazıyor', s.buy && /60 jeton, sende 40/.test(s.text), s);
  await p.tap('#tRestart'); await sleep(500);
  s = Object.assign(await clock(p), await shown(p, ['#timeOv']), await p.evaluate(() => ({ moves: __pj.G.moves, boost: __pj.G.boost.freeze, ad: __pj.G.adTime })));
  check('baştan başlayınca süre, Zaman Dondur hakkı ve reklam hakkı yenileniyor', !s.up && !s['#timeOv'] && s.left === lim * 1000 && !s.running && s.extra === 0 && s.moves === 0 && s.boost === 1 && !s.ad, s);
  /* the clock stops when the suitcase closes, and the result reports the time left */
  await p.evaluate(() => { __pj.autoplay(8); });
  await p.waitForFunction(() => __pj.G.screen === 'result', null, { timeout: 180000 });
  s = await p.evaluate(() => { const w = PJA.events().filter(e => e.name === 'level_win').pop(); return w && w.props; });
  check('kazanınca level_win süreyi bildiriyor (limit, kalan, ek süre)', !!s && s.time_limit === lim && s.time_left > 0 && s.time_left <= lim && s.extra_time === 0, s);
  await clean(p, 'süre oturumunda'); await ctx.close();

  section('[E1] Ekonomi: booster kullanımı üç adım (tahta, stok, harca + uygula)');
  ctx = await newContext();
  p = await launch(ctx, { seed: seedFor(BANK) });
  await p.evaluate(() => { __pj.enterPlay(6); });
  await fewMoves(p);
  let a = await eco(p);
  await p.tap('#bUndo'); await sleep(250);
  let b2 = await eco(p);
  check('Geri Al: önce bölüm hakkından tam 1 düşüyor, hamle geri geliyor', b2.boost.undo === a.boost.undo - 1 && b2.extras.undo === 1 && b2.undo === a.undo - 1 && b2.used === a.used + 1, { a, b2 });
  await outOf(p, 'undo');
  await p.tap('#bUndo'); await sleep(250);
  a = await eco(p);
  check('bölüm hakkı bitince yedekten tam 1 düşüyor ve kaydediliyor', a.extras.undo === 0 && a.undo === b2.undo - 1 && (await storedExtras(p)).undo === 0, { a, stored: await storedExtras(p) });
  s = await uses(p);
  check('olay kaynağı doğru: önce free, sonra owned', s.join(',') === 'undo:free,undo:owned', s);
  await p.tap('#bUndo', { force: true }); await sleep(250);   // aria-disabled with no move to undo, but still tappable
  s = Object.assign(await shown(p, ['#buyOv']), { toast: await p.textContent('#guideText') });
  check('geri alınacak hamle yokken satın alma teklif edilmiyor (önce tahta, sonra stok)', s['#buyOv'] === false && /Geri alınacak hamle yok/.test(s.toast), s);
  await fewMoves(p);
  await outOf(p, 'undo');
  a = await eco(p);
  await p.tap('#bUndo'); await sleep(250);
  b2 = Object.assign(await eco(p), await shown(p, ['#buyOv']));
  check('stok yokken etki uygulanmıyor, satın alma kartı açılıyor', b2['#buyOv'] === true && b2.undo === a.undo && b2.moves === a.moves && b2.used === a.used && b2.coins === 200, { a, b2 });
  await p.tap('#buyOk'); await sleep(250);
  b2 = Object.assign(await eco(p), await shown(p, ['#buyOv']));
  check('jetonla alım: tam 30 jeton, tam +1 yedek, hamle henüz geri alınmadı', b2.coins === 170 && b2.extras.undo === 1 && b2.undo === a.undo && b2['#buyOv'] === false, b2);
  await p.evaluate(() => { window.__realBooster = PJA.booster; PJA.booster = () => { throw new Error('analytics down'); }; });
  await p.tap('#bUndo'); await sleep(250);
  a = await eco(p);
  await p.evaluate(() => { PJA.booster = window.__realBooster; });
  check('analitik hata verse de stok ve etki birlikte: 1 yedek gitti, 1 hamle geri alındı', a.extras.undo === 0 && a.undo === b2.undo - 1 && p.errs.filter(e => e.startsWith('pageerror')).length === 0, { a, errs: p.errs });

  section('[E2] Ekonomi: çift harcama yok');
  await p.tap('#btnRestart'); await sleep(300);
  await playReady(p); await sleep(200);
  await fewMoves(p);                       // Zaman Dondur needs a running clock
  a = await eco(p);
  await p.evaluate(() => { const btn = document.getElementById('bFreeze'); btn.click(); btn.click(); btn.click(); });
  await sleep(100);
  b2 = Object.assign(await eco(p), await p.evaluate(() => ({ frozen: __pj.clock().frozen, buy: !document.getElementById('buyOv').hidden })), { ev: await uses(p) });
  check('Zaman Dondur\'a üç kez basınca tek kullanım', b2.boost.freeze === a.boost.freeze - 1 && b2.extras.freeze === a.extras.freeze && b2.used === a.used + 1 && b2.frozen && !b2.buy && b2.ev.filter(x => x.startsWith('freeze:')).length === 1, { a, b2 });
  const target = await p.evaluate(() => {
    const blk = __pj.G.st.blocks.find(x => !x.fixed && !x.sock && !x.base && !x.capped && x.w * x.h > 1 && __pj.E.shrinkInfo(x));
    return blk ? { id: blk.id, cells: blk.w * blk.h, at: __pj.screenOf(blk.x + blk.w / 2, blk.y + blk.h / 2, 0.3) } : null;
  });
  check('vakumlanacak eşya bulundu', !!target, target);
  if (target) {
    a = await eco(p);
    await p.tap('#bVac'); await sleep(250);
    check('Vakum hazır moda geçti, henüz bir şey harcanmadı', (await eco(p)).mode === 'vacuum' && (await eco(p)).boost.vac === a.boost.vac);
    await p.mouse.click(target.at.x, target.at.y); await sleep(350);
    b2 = Object.assign(await eco(p), await p.evaluate(id => { const blk = __pj.E.blockById(__pj.G.st, id); return { cells: blk.w * blk.h, socks: __pj.beltItems().filter(q => q.type === 'sock').length }; }, target.id));
    check('Vakum: eşyaya dokununca tam 1 hak gitti, eşya küçüldü, joker geldi', b2.boost.vac === a.boost.vac - 1 && b2.cells < target.cells && b2.socks >= 1 && b2.moves === a.moves + 1 && b2.mode === 'idle', { a, b2 });
    await p.mouse.click(target.at.x, target.at.y); await sleep(300);
    check('aynı eşyaya tekrar dokunmak ikinci kez harcamıyor', (await eco(p)).boost.vac === b2.boost.vac && (await eco(p)).extras.vac === b2.extras.vac);
  }
  await clean(p, 'booster oturumunda'); await ctx.close();

  section('[E3] Ekonomi: market, sandık, bölüm ödülü');
  ctx = await newContext();
  p = await launch(ctx, { seed: seedFor(Object.assign({}, BANK, { coins: 500, stars: { 1: 3, 2: 3, 3: 3, 4: 3, 5: 3 } })) });
  await p.tap('.tab[data-tab=shop]'); await sleep(250);
  await p.evaluate(() => { const tap = k => document.querySelector(`#shopList [data-buy=${k}]`).click(); tap('undo'); tap('undo'); });
  a = await p.evaluate(() => ({ coins: __pj.save().coins, extras: Object.assign({}, __pj.save().extras) }));
  check('markette aynı ürüne çift dokunuş tek alım', a.coins === 470 && a.extras.undo === 2, a);
  await sleep(450);
  await p.evaluate(() => { const tap = k => document.querySelector(`#shopList [data-buy=${k}]`).click(); tap('undo'); tap('vac'); });
  a = await p.evaluate(() => ({ coins: __pj.save().coins, extras: Object.assign({}, __pj.save().extras), shop: document.getElementById('shopCoins').textContent.trim() }));
  check('aradan sonra yeniden alınabiliyor, farklı ürün hemen alınabiliyor', a.coins === 470 - 30 - 60 && a.extras.undo === 3 && a.extras.vac === 2 && a.shop === '380', a);
  await p.waitForFunction(() => JSON.parse(window.__native.prefs.get('pj-save-v1') || '{"extras":{}}').extras.vac === 2, null, { timeout: 5000 }).catch(() => {});
  s = await storedExtras(p);
  check('alımlar kaydedildi', s.undo === 3 && s.vac === 2, s);
  await p.tap('.tab[data-tab=home]'); await sleep(250);
  await p.tap('#btnChest'); await sleep(300);
  a = await p.evaluate(() => ({ coins: __pj.save().coins, extras: Object.assign({}, __pj.save().extras), chests: __pj.save().chests }));
  check('15 yıldız sandığı: +60 jeton ve +1 booster, bir kez', a.coins === 440 && a.extras.undo === 4 && a.chests === 1, a);
  await p.tap('#btnChest'); await sleep(300);
  check('hazır olmayan sandık bir şey vermiyor', (await p.evaluate(() => __pj.save().coins)) === 440 && (await p.evaluate(() => __pj.save().chests)) === 1);
  await autoWin(p, 6);
  a = await p.evaluate(() => ({ coins: __pj.save().coins, stars: __pj.save().stars[7] }));
  check('ilk bitirme ödülü: 10 + 5 × yıldız', a.coins === 440 + 10 + 5 * a.stars && a.stars >= 1, a);
  await p.tap('#resTitle'); await sleep(300);
  if ((await p.evaluate(() => __pj.G.screen)) === 'result') { await p.tap('#resTitle'); await sleep(300); }
  await autoWin(p, 6);
  b2 = await p.evaluate(() => ({ coins: __pj.save().coins, stars: __pj.save().stars[7] }));
  check('aynı yıldızla tekrar bitirmek jeton vermiyor', b2.coins === a.coins && b2.stars === a.stars, { a, b2 });
  await clean(p, 'market oturumunda'); await ctx.close();

  section('[E3b] Ekonomi: sandık sonsuz bölümlerde de açılıyor');
  const campaign = {}; for (let n = 1; n <= 100; n++) campaign[n] = 3;
  ctx = await newContext();
  p = await launch(ctx, { seed: seedFor({ stars: Object.assign({}, campaign, { 101: 3, 102: 3, 103: 3, 104: 3, 105: 3 }), best: {}, coins: 0, extras: { undo: 0, vac: 0, freeze: 0 }, chests: 20, unlocked: 106 }) });
  s = await p.evaluate(() => ({ pill: document.getElementById('hStars').textContent, chest: document.getElementById('chestTxt').textContent, ready: document.getElementById('btnChest').classList.contains('ready') }));
  check('300 yıldızdan sonra sonsuz bölüm yıldızları sandığa sayılıyor', s.pill === '315' && s.chest === 'AÇ!' && s.ready, s);
  await p.tap('#btnChest'); await sleep(300);
  s = await p.evaluate(() => ({ coins: __pj.save().coins, chests: __pj.save().chests, chest: document.getElementById('chestTxt').textContent }));
  check('21. sandık açıldı: +60 jeton, sayaç sıfırdan', s.coins === 60 && s.chests === 21 && s.chest === '0/15', s);
  await p.tap('.tab[data-tab=map]'); await sleep(300);
  check('haritada kampanya yıldızı 300/300 kalıyor', /300\s*\/300/.test(await p.textContent('#mapStars')), await p.textContent('#mapStars'));
  await clean(p, 'sonsuz sandık oturumunda'); await ctx.close();

  section('[E4] Ekonomi: reklam açıkken başka işlem yok');
  ctx = await newContext();
  p = await launch(ctx, { seed: seedFor(BROKE) });
  await sleep(1200);
  await p.evaluate(() => { __pj.enterPlay(6); });
  await playReady(p); await sleep(300);
  await fewMoves(p);
  await outOf(p, 'freeze');
  await p.tap('#bFreeze'); await sleep(250);
  await p.tap('#buyAd'); await sleep(150);
  s = await p.evaluate(() => {
    __pj.save().coins = 500;                                   // even if the coins appeared mid-ad
    const ok = document.getElementById('buyOk'); ok.disabled = false; ok.click(); ok.click();
    return { showing: Ads.state().showing, coins: __pj.save().coins, freeze: __pj.save().extras.freeze };
  });
  check('reklam sürerken jetonla alım işlenmiyor', s.showing === 'rewarded' && s.coins === 500 && s.freeze === 0, s);
  await p.evaluate(() => window.__native.ads.close('earn')); await sleep(300);
  s = await p.evaluate(() => ({ coins: __pj.save().coins, freeze: __pj.save().extras.freeze }));
  check('reklam bitince yalnızca reklam ödülü: tam +1, jeton aynı', s.coins === 500 && s.freeze === 1, s);
  await p.tap('#bFreeze'); await sleep(250);
  s = Object.assign(await shown(p, ['#buyOv']), await p.evaluate(() => ({ frozen: __pj.clock().frozen, freeze: __pj.save().extras.freeze })));
  check('kilit bırakıldı: kazanılan booster kullanılabiliyor', s['#buyOv'] === false && s.frozen && s.freeze === 0, s);
  await clean(p, 'kilit oturumunda'); await ctx.close();

  section('[E5] Kayıt bütünlüğü: pj-save-checksum');
  const integrity = page => page.evaluate(() => PJA.events().filter(e => e.name === 'save_integrity').map(e => e.props.state));
  const allPrefs = page => page.evaluate(() => Object.fromEntries(window.__native.prefs));
  ctx = await newContext();
  p = await launch(ctx, { seed: seedFor(SAVED) });   // written before checksums existed
  await sleep(100);
  s = await p.evaluate(() => ({ game: __pj.save(), pref: window.__native.prefs.get('pj-save-checksum'), ls: localStorage.getItem('pj-save-checksum') }));
  check('checksum\'sız eski kayıt aynen kabul edildi', s.game.coins === 777 && s.game.unlocked === 7 && s.game.extras.undo === 1 && s.game.stars[1] === 3 && s.game.best[1] === 9 && (await integrity(p)).length === 0, s);
  check('ve iki depoda imzalandı', /^[0-9a-f]{8}$/.test(s.pref || '') && s.pref === s.ls, s);
  const signed = await allPrefs(p);
  await clean(p); await ctx.close();
  ctx = await newContext();
  p = await launch(ctx, { seed: signed });
  s = { game: await p.evaluate(() => __pj.save()), ev: await integrity(p) };
  check('imzalı kayıt sorunsuz açılıyor', s.game.coins === 777 && s.ev.length === 0, s);
  await clean(p); await ctx.close();
  const edited = Object.assign({}, signed, { 'pj-save-v1': JSON.stringify(Object.assign(JSON.parse(signed['pj-save-v1']), { coins: 999999 })) });
  ctx = await newContext();
  p = await launch(ctx, { seed: edited });
  await sleep(100);
  s = { game: await p.evaluate(() => __pj.save()), ev: await integrity(p), screen: await p.evaluate(() => __pj.G.screen) };
  check('elle değiştirilmiş kayıt: oyun açılıyor, save_integrity "mismatch" bildiriliyor', s.screen === 'home' && s.ev.join() === 'mismatch', s);
  check('varsayılan politika (flag): oyuncudan bir şey alınmıyor', s.game.coins === 999999 && s.game.unlocked === 7, s.game);
  const resigned = await allPrefs(p);
  await clean(p); await ctx.close();
  ctx = await newContext();
  p = await launch(ctx, { seed: resigned });
  check('bir kez bildirildi: sonraki açılışta tekrar bildirilmiyor', (await integrity(p)).length === 0 && (await p.evaluate(() => __pj.save().coins)) === 999999);
  await clean(p); await ctx.close();
  ctx = await newContext();
  p = await launch(ctx, { seed: { 'pj-save-v1': '{"coins":12,"extr', 'pj-save-checksum': 'deadbeef', 'pj-level': '8' } });
  await sleep(100);
  s = { game: await p.evaluate(() => __pj.save()), ev: await integrity(p), screen: await p.evaluate(() => __pj.G.screen), stored: await allPrefs(p) };
  check('okunamayan kayıt: oyun yeni kayıtla açılıyor, son oynanan bölüm korunuyor', s.screen === 'home' && s.game.coins === 50 && s.game.unlocked === 9 && s.ev.join() === 'unreadable', s);
  check('bozuk kayıt temiz ve imzalı olanla değiştirildi', JSON.parse(s.stored['pj-save-v1']).coins === 50 && s.stored['pj-save-checksum'] !== 'deadbeef', s.stored);
  await clean(p); await ctx.close();
  ctx = await newContext();
  p = await launch(ctx, { seed: seedFor({ coins: 'abc', extras: { undo: -5, vac: 1e99, freeze: null }, stars: { 1: 99, x: 3, 7: '2', '-4': 3 }, best: 'yok', chests: -1, unlocked: 'zz' }) });
  await p.evaluate(() => { __pj.enterPlay(0); });
  await playReady(p); await sleep(300);
  s = await p.evaluate(() => ({ game: __pj.save(), hud: ['nUndo', 'nVac', 'nFreeze', 'hudCoins', 'hudTimer'].map(id => (document.getElementById(id) || {}).textContent).join(' ') }));
  check('anlamsız tipler temizlendi', s.game.coins === 0 && s.game.extras.undo === 0 && s.game.extras.vac === 9999 && s.game.extras.freeze === 0 && JSON.stringify(s.game.stars) === '{"1":3,"7":2}' && JSON.stringify(s.game.best) === '{}' && s.game.chests === 0 && s.game.unlocked === 1, s.game);
  check('arayüzde NaN ya da undefined yok', !/NaN|undefined|null/.test(s.hud), s.hud);
  await clean(p, 'bozuk kayıtla oynarken'); await ctx.close();

  /* ---------- purchases: src/iap.js with its TEST store ---------- */
  const WALLET = { stars: {}, best: {}, coins: 100, extras: { undo: 0, vac: 0, freeze: 0 }, chests: 0, unlocked: 12 };
  const purse = page => page.evaluate(() => {
    const read = v => { try { return JSON.parse(v || 'null'); } catch (e) { return null; } };
    return { coins: __pj.save().coins, seen: __pj.save().iapSeen.slice(), noads: IAP.owns('noads'), adsOff: Ads.state().noAds,
      iap: read(window.__native.prefs.get('pj-iap')), stored: (read(window.__native.prefs.get('pj-save-v1')) || {}).coins, sheets: document.querySelectorAll('#iapTestOv').length };
  });
  const iapEvents = page => page.evaluate(() => PJA.events().filter(e => e.name.startsWith('iap_')).map(e => e.name + ':' + (e.props.key || e.props.placement || e.props.restored)));
  const openShop = async page => { await page.tap('.tab[data-tab=shop]'); await sleep(250); };

  section('[P1] Satın alma: markette test mağazası');
  ctx = await newContext();
  p = await launch(ctx, { seed: seedFor(WALLET) });
  await sleep(1200);
  await openShop(p);
  s = await p.evaluate(() => ({ box: !document.getElementById('iapBox').hidden, mode: IAP.mode, items: [...document.querySelectorAll('#iapList [data-iap]')].map(b => b.dataset.iap + '=' + b.textContent.trim() + (b.disabled ? '!' : '')),
    names: [...document.querySelectorAll('#iapList .si-txt b')].map(b => b.textContent), restore: !!document.getElementById('iapRestore') }));
  check('jeton paketleri ve Reklamsız oyna markette, fiyat mağazadan (TEST)', s.box && s.mode === 'test' && s.items.join() === 'coins_s=TEST,coins_m=TEST,coins_l=TEST,noads=TEST' && s.names.includes('Reklamsız oyna') && s.restore, s);
  await p.screenshot({ path: path.join(out, 'market-satin-alma.png') });
  await p.evaluate(() => { document.getElementById('panelShop').scrollTop = 9999; }); await sleep(150);
  await p.screenshot({ path: path.join(out, 'market-satin-alma-alt.png') });
  await p.tap('#iapList [data-iap=coins_s]'); await sleep(250);
  s = Object.assign(await purse(p), { text: await p.textContent('#iapTestOv') });
  check('test satın alma kartı: gerçek ödeme alınmadığını söylüyor', s.sheets === 1 && /gerçek ödeme alınmaz/.test(s.text) && /300 jeton/.test(s.text), s);
  await p.screenshot({ path: path.join(out, 'market-test-karti.png') });
  await p.tap('#iapTestOv [data-a=no]'); await sleep(250);
  s = Object.assign(await purse(p), { ev: await iapEvents(p) });
  check('vazgeçince hiçbir şey değişmiyor', s.coins === 100 && s.sheets === 0 && s.seen.length === 0 && !s.ev.some(x => x.startsWith('iap_purchase')), s);
  await p.tap('#iapList [data-iap=coins_m]'); await sleep(250);
  s = await p.evaluate(() => {
    document.querySelector('#iapList [data-iap=coins_l]').click();           // a second purchase under the open sheet
    document.querySelector('#shopList [data-buy=undo]').click();             // and a coin purchase
    return { sheets: document.querySelectorAll('#iapTestOv').length, coins: __pj.save().coins, undo: __pj.save().extras.undo };
  });
  check('satın alma kartı açıkken ikinci alım ya da jeton harcaması işlenmiyor', s.sheets === 1 && s.coins === 100 && s.undo === 0, s);
  await p.tap('#iapTestOv [data-a=yes]'); await sleep(350);
  s = Object.assign(await purse(p), { ev: await iapEvents(p), shop: await p.evaluate(() => document.getElementById('shopCoins').textContent.trim()) });
  check('onaylayınca tam 800 jeton, iki depoda', s.coins === 900 && s.stored === 900 && s.shop === '900' && s.seen.length === 1, s);
  check('teslim edildi: bekleyen satın alma kalmadı', !!s.iap && s.iap.pending.length === 0, s.iap);
  check('olaylar: iap_offer bir kez, iap_purchase', s.ev.filter(x => x === 'iap_offer:shop').length === 1 && s.ev.includes('iap_purchase:coins_m'), s.ev);
  await p.tap('#shopList [data-buy=undo]'); await sleep(200);
  check('kilit bırakıldı: alınan jeton harcanabiliyor', (await p.evaluate(() => __pj.save().coins)) === 870 && (await p.evaluate(() => __pj.save().extras.undo)) === 1);

  section('[P2] Satın alma: Reklamsız oyna, sıfırlama ve geri yükleme');
  await p.tap('#iapList [data-iap=noads]'); await sleep(250);
  await p.tap('#iapTestOv [data-a=yes]'); await sleep(350);
  s = Object.assign(await purse(p), await p.evaluate(() => ({ btn: document.querySelector('#iapList [data-iap=noads]').textContent.trim() + (document.querySelector('#iapList [data-iap=noads]').disabled ? '!' : ''),
    inter: Ads.adsAvailable('interstitial'), rewarded: Ads.canOffer(20) })));
  check('Reklamsız oyna: geçiş reklamı kapandı, ödüllü reklam açık kaldı', s.noads === true && s.adsOff === true && s.inter === false && s.rewarded === true, s);
  check('düğme "Alındı" ve kapalı, jeton değişmedi', s.btn === 'Alındı!' && s.coins === 870, s);
  s = await p.evaluate(() => window.__native.within(IAP.buy('noads'), 3000));
  check('sahip olunan ürün ikinci kez satın alınamıyor', s.ok === false && s.reason === 'owned', s);
  await p.tap('.tab[data-tab=home]'); await sleep(200);
  await p.tap('#btnSettings'); await sleep(200);
  await p.tap('#setReset'); await sleep(80);
  check('sıfırlama uyarısı satın alınan jetonları da söylüyor', /satın aldıkların dahil/.test(await p.textContent('#setReset')));
  await p.tap('#setReset'); await sleep(350);
  s = await purse(p);
  check('ilerleme sıfırlanınca jeton 50, Reklamsız oyna duruyor', s.coins === 50 && s.noads === true && s.adsOff === true, s);
  const account = await p.evaluate(() => window.__native.prefs.get('pj-iap-test-account'));
  await clean(p, 'satın alma oturumunda'); await ctx.close();
  ctx = await newContext();   // a new phone with the same store account: nothing but the account's record
  p = await launch(ctx, { seed: seedFor(WALLET, { 'pj-iap-test-account': account }) });
  await sleep(1200);
  s = await purse(p);
  check('yeni kurulumda Reklamsız oyna kendiliğinden gelmiyor', s.noads === false && s.adsOff === false, s);
  await openShop(p);
  await p.tap('#iapRestore'); await sleep(350);
  s = Object.assign(await purse(p), { ev: await iapEvents(p), toast: await p.textContent('#toast'), btn: await p.evaluate(() => document.querySelector('#iapList [data-iap=noads]').disabled) });
  check('"Satın alımları geri yükle" Reklamsız oyna\'yı geri getiriyor', s.noads === true && s.adsOff === true && s.btn === true && /geri yüklendi/.test(s.toast) && s.ev.includes('iap_restore:1'), s);
  check('geri yükleme jeton vermiyor', s.coins === 100, s);
  await p.tap('#iapRestore'); await sleep(350);
  check('ikinci geri yükleme bir şey değiştirmiyor', (await purse(p)).coins === 100 && (await purse(p)).iap.pending.length === 0);
  await clean(p, 'geri yükleme oturumunda'); await ctx.close();

  section('[P3] Satın alma: ödenen şey tam bir kez teslim ediliyor');
  ctx = await newContext();   // paid, then the app closed before the coins were written
  p = await launch(ctx, { seed: seedFor(WALLET, { 'pj-iap': JSON.stringify({ noads: false, pending: [{ id: 'test-kapandi', key: 'coins_l' }] }) }) });
  await sleep(200);
  s = await purse(p);
  check('ödenip teslim edilmeden kapanan satın alma açılışta teslim ediliyor', s.coins === 2100 && s.stored === 2100 && s.seen.includes('test-kapandi') && s.iap.pending.length === 0, s);
  const after = await allPrefs(p);
  await clean(p); await ctx.close();
  ctx = await newContext();
  p = await launch(ctx, { seed: after });
  check('sonraki açılışta tekrar verilmiyor', (await purse(p)).coins === 2100);
  await clean(p); await ctx.close();
  ctx = await newContext();   // the coins were written, then the app closed before the purchase left the pending list
  p = await launch(ctx, { seed: Object.assign({}, after, { 'pj-iap': JSON.stringify({ noads: false, pending: [{ id: 'test-kapandi', key: 'coins_l' }] }) }) });
  await sleep(200);
  s = await purse(p);
  check('yazılmış ama listeden silinmemiş satın alma ikinci kez ödemiyor', s.coins === 2100 && s.iap.pending.length === 0, s);
  await clean(p); await ctx.close();
  ctx = await newContext();   // paid at the store, but the game could not write it
  p = await launch(ctx, { seed: seedFor(WALLET) });
  s = await p.evaluate(async () => {
    const buying = IAP.buy('coins_s');                               // straight to the store: the game's own handler is not involved
    await new Promise(r => setTimeout(r, 50));
    document.querySelector('#iapTestOv [data-a=yes]').click();
    const res = await window.__native.within(buying, 3000);
    IAP.deliver(() => false);
    IAP.deliver(() => { throw new Error('game could not write'); });
    await new Promise(r => setTimeout(r, 80));
    return { res, coins: __pj.save().coins, pending: JSON.parse(window.__native.prefs.get('pj-iap')).pending.length };
  });
  check('oyun yazamadıysa satın alma bekleyenlerde kalıyor, kaybolmuyor', s.res.ok === true && s.coins === 100 && s.pending === 1, s);
  const owed = await allPrefs(p);
  await clean(p); await ctx.close();
  ctx = await newContext();
  p = await launch(ctx, { seed: owed });
  await sleep(200);
  s = await purse(p);
  check('ve sonraki açılışta teslim ediliyor', s.coins === 400 && s.iap.pending.length === 0, s);
  await clean(p); await ctx.close();
  for (const [name, raw] of [['yarım JSON', '{"noads":tr'], ['bilinmeyen ürün ve yanlış tipler', '{"noads":"evet","pending":[{"id":"x","key":"coins_xxl"},{"id":5,"key":"coins_s"},null,"a"]}']]) {
    ctx = await newContext();
    p = await launch(ctx, { seed: seedFor(WALLET, { 'pj-iap': raw }) });
    await sleep(200);
    s = Object.assign(await purse(p), { screen: await p.evaluate(() => __pj.G.screen) });
    check(`bozuk pj-iap (${name}): oyun açılıyor, bedava bir şey verilmiyor`, s.screen === 'home' && s.coins === 100 && s.noads === false, s);
    await clean(p); await ctx.close();
  }
  ctx = await newContext(PHONES.se);
  p = await launch(ctx, { seed: seedFor(WALLET) });
  await openShop(p);
  s = await fits(p, ['#shopCoins']);
  check('375×667 market sayfayı taşırmıyor, paketler panel içinde kayıyor', !s.over && s.off.length === 0 && (await p.evaluate(() => { const el = document.getElementById('panelShop'); return el.scrollHeight > el.clientHeight; })), s);
  await p.tap('#iapList [data-iap=coins_l]'); await sleep(250);
  s = await fits(p, ['#iapTestOv [data-a=yes]', '#iapTestOv [data-a=no]']);
  check('375×667 test satın alma kartı sığıyor', !s.over && s.off.length === 0, s);
  await p.tap('#iapTestOv [data-a=no]'); await sleep(200);
  await clean(p, '375×667 markette'); await ctx.close();

  section('[12] İnternet');
  check('uygulama hiçbir dış adrese istek yapmadı', externals.length === 0, externals.slice(0, 5));

  section('[13] Saf web: index.html, Capacitor yok, CDN açık');
  const online = await fetch(CDN_PROBE, { method: 'HEAD', signal: AbortSignal.timeout(8000) }).then(r => r.ok).catch(() => false);
  if (!online) note('CDN\'e ulaşılamadı: web bölümü ATLANDI, sonuç bu bölümü kapsamıyor');
  else {
    const web = await serve(ROOT);
    const webCtx = await browser.newContext({ viewport: PHONES.i15, deviceScaleFactor: 2, hasTouch: true, isMobile: true, userAgent: UA });
    const openWeb = async query => {
      const page = await webCtx.newPage();
      trackErrors(page);
      await page.addInitScript(() => { window.__vib = []; navigator.vibrate = v => { window.__vib.push(v); return true; }; });
      await page.goto(web.base + query, { waitUntil: 'load', timeout: 90000 });
      await page.waitForFunction(() => window.__pj && window.__pj.save && document.getElementById('app').classList.contains('ready'), null, { timeout: 60000 });
      await sleep(500);
      return page;
    };
    p = await openWeb('');
    s = await p.evaluate(() => ({ native: Native.isNative, cap: typeof window.Capacitor, screen: __pj.G.screen, vis: getComputedStyle(document.getElementById('app')).visibility, three: THREE.REVISION, gsap: gsap.version }));
    check('Capacitor yok, ana ekran görünür', s.native === false && s.cap === 'undefined' && s.screen === 'home' && s.vis === 'visible', s);
    check('CDN sürümleri aynı', s.three === '128' && s.gsap === '3.12.5', s);
    await p.screenshot({ path: path.join(out, 'web-ana.png') });
    s = await p.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      await wait(60); Native.haptic(8); await wait(60); Native.haptic(30); Native.haptic([8, 40, 8]); Native.hapticWin();
      return JSON.stringify(window.__vib);
    });
    check('navigator.vibrate ms ve diziyi aynen alıyor', s === '[8,30,[8,40,8],30]', s);
    await p.tap('#btnSettings'); await sleep(200);
    await p.tap('#setHaptics'); await sleep(100);
    check('Titreşim ayarı kaydediliyor', (await p.evaluate(() => localStorage.getItem('pj-haptics'))) === '0');
    check('ana ekranda konsol temiz', p.errs.length === 0, p.errs);
    await p.close();
    p = await openWeb('?level=45');
    s = await p.evaluate(() => ({ screen: __pj.G.screen, idx: __pj.G.idx, row: document.getElementById('setHaptics').textContent.trim() }));
    check('?level=45 çalışıyor, ayar korundu', s.screen === 'play' && s.idx === 44 && s.row === 'Titreşim: Kapalı', s);
    check('bölümde konsol temiz', p.errs.length === 0, p.errs);
    await p.close();
    p = await openWeb('?noanalytics');   // nothing from these calls should reach the playtest dashboard
    s = await p.evaluate(async () => ({
      st: Ads.state(), cfg: typeof window.PJ_ADS, offer: Ads.canOffer(50), due: Ads.interstitialDue(50), init: await Ads.initAds(),
      rew: await Ads.showRewarded('web'), inter: await Ads.showInterstitial('web'), privacy: await Ads.showPrivacyOptions()
    }));
    await p.evaluate(() => { Ads.levelDone(50); });
    check('web: reklam katmanı kapalı, her çağrı sessizce "reklam yok" diyor', s.st.phase === 'off' && s.cfg === 'undefined' && s.offer === false && s.due === false && s.init === 'off' && s.rew.rewarded === false && s.inter.shown === false && s.privacy === false, s);
    if (await p.$('.pja-note [data-a=ok]')) await p.tap('.pja-note [data-a=ok]');   // the playtest notice sits over the booster row
    await p.evaluate(() => { document.querySelector('.tab[data-tab=shop]').click(); });
    await sleep(200);
    await p.evaluate(() => { document.querySelector('#shopList [data-buy=undo]').click(); });
    s = await p.evaluate(() => ({ save: JSON.parse(localStorage.getItem('pj-save-v1')), sum: localStorage.getItem('pj-save-checksum') }));
    check('web: alımda kayıt ve checksum birlikte yazılıyor', s.save.coins === 20 && s.save.extras.undo === 1 && /^[0-9a-f]{8}$/.test(s.sum || ''), s);
    await p.evaluate(() => { __pj.enterPlay(44); });
    await p.waitForFunction(() => __pj.G.screen === 'play' && __pj.G.busy === 0, null, { timeout: 30000 });
    await sleep(1800);                                                                // level 45 opens with its "ZOR BÖLÜM" card
    await p.evaluate(() => { __pj.save().coins = 0; __pj.G.boost.vac = 0; __pj.G.boost.undo = 0; });
    await p.tap('#bVac'); await sleep(250);
    s = Object.assign(await shown(p, ['#buyOv', '#buyAd']), { text: await p.textContent('#buyText') });
    check('web: jeton yetmeyince satın alma kartında reklam düğmesi yok', s['#buyOv'] === true && s['#buyAd'] === false && /Bölüm bitirerek/.test(s.text), s);
    await p.tap('#buyNo'); await sleep(150);
    await p.evaluate(() => { __pj.openFail(false); }); await sleep(300);
    s = await shown(p, ['#failOv', '#fAd', '#fRestart']);
    check('web: Out of Space kartında reklam düğmesi yok', s['#failOv'] === true && s['#fAd'] === false && s['#fRestart'] === true, s);
    check('web: pj-ads yazılmıyor', (await p.evaluate(() => localStorage.getItem('pj-ads'))) === null);
    s = await p.evaluate(async () => ({ cfg: typeof window.PJ_IAP, mode: IAP.mode, available: IAP.available(), products: IAP.products().length, buy: await Promise.race([IAP.buy('coins_l'), new Promise(r => setTimeout(() => r({ timedOut: true }), 3000))]), restore: await Promise.race([IAP.restore(), new Promise(r => setTimeout(() => r({ timedOut: true }), 3000))]),
      box: document.getElementById('iapBox').hidden, coins: __pj.save().coins, key: localStorage.getItem('pj-iap') }));
    check('web: satın alma yok, her çağrı sessizce "yok" diyor', s.cfg === 'undefined' && s.mode === 'off' && s.available === false && s.products === 0 && s.buy.ok === false && s.restore.ok === false && s.box === true && s.key === null, s);
    check('web: reklam çağrılarında konsol temiz', p.errs.length === 0, p.errs);
    await p.close(); await webCtx.close(); web.server.close();
  }

  await finish();
}

(async () => {
  const only = process.argv[2];
  if (only && only !== 'webkit' && only !== 'chromium') throw new Error(`unknown engine: ${only}`);
  checkBuild();
  for (const engine of only ? [only] : ['webkit', 'chromium']) await runEngine(engine);
  console.log(`\nSONUÇ: ${tally.passed} geçti, ${tally.failed} kaldı`);
  process.exit(tally.failed ? 1 : 0);
})().catch(e => { console.error('TEST DURDU:', e); process.exit(2); });
