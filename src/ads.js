/* ==========================================================================
   ADS — AdMob rewarded + interstitial behind one door, with a safe no-op on the web.
   Same rule as native.js: the plugin is reached through window.Capacitor.Plugins, no JS package is loaded.
   Web build, missing plugin or missing config (window.PJ_ADS, app build only): every call answers "no ad", nothing throws.
     Ads.initAds()                    consent (UMP) → tracking prompt (ATT) → SDK start → preload; safe to call again
     Ads.adsAvailable(kind)           is a 'rewarded' (default) or 'interstitial' ad loaded right now?
     Ads.showRewarded(placement)      → Promise<{ rewarded, reason? }>   never rejects
     Ads.showInterstitial(placement)  → Promise<{ shown, reason? }>      never rejects
   Policy lives here too, so no screen can show an ad the rules forbid:
     Ads.canOffer(level) · Ads.offer(placement) · Ads.levelDone(level) · Ads.interstitialDue(level) · Ads.capLeft()
   ========================================================================== */
window.Ads = (function () {
  'use strict';
  const cap = window.Capacitor;
  const isNative = !!(cap && cap.isNativePlatform && cap.isNativePlatform());
  const AdMob = (isNative && cap.Plugins && cap.Plugins.AdMob) || null;
  const cfg = window.PJ_ADS || null;
  const store = window.Native.store, PJA = window.PJA;

  /* ---- policy ---- */
  const MIN_LEVEL = 6;                 // levels 1–5 never see an ad of any kind
  const DAILY_REWARDED = 10;           // rewarded ads a player can earn from per calendar day
  const INTER_EVERY = [3, 4];          // finished levels between two interstitials, alternating
  const INTER_MIN_GAP_MS = 120000;     // and never this close to another full-screen ad, or to app start
  const REWARD_GRACE_MS = 600;         // a reward event that trails the close by a moment still counts
  const SHOW_WATCHDOG_MS = 8000;       // the SDK neither showed nor refused: give the screen back
  const AD_TTL_MS = 55 * 60000;        // Google expires a loaded ad after an hour
  const RETRY_INIT_MS = 30000;
  const ADS_KEY = 'pj-ads';

  /* ---- pj-ads: the day's rewarded count and the interstitial pacing ---- */
  const today = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };
  const count = v => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  function readState() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(ADS_KEY) || 'null'); } catch (e) { s = null; }
    if (!s || typeof s !== 'object') s = {};
    return { day: typeof s.day === 'string' ? s.day : '', rewarded: count(s.rewarded), since: count(s.since), inters: count(s.inters) };
  }
  /* read on first use, not at load: this script runs before Native.ready() has put the saved keys back into localStorage */
  let saved = null;
  const S = () => saved || (saved = readState());
  const saveState = () => store.set(ADS_KEY, JSON.stringify(S()));
  function roll() { const st = S(), d = today(); if (st.day !== d) { st.day = d; st.rewarded = 0; } return st; }
  function capLeft() { return Math.max(0, DAILY_REWARDED - roll().rewarded); }
  let capDay = '';
  function capHit() { const d = today(); if (capDay !== d) { capDay = d; PJA.adCapHit(); } }

  /* ---- SDK state ---- */
  let phase = AdMob && cfg ? 'idle' : 'off';   // off → idle → starting → ready | blocked (consent does not allow ads)
  const slot = { rewarded: { loaded: false, loading: false, at: 0, fails: 0, timer: 0 }, interstitial: { loaded: false, loading: false, at: 0, fails: 0, timer: 0 } };
  let live = null;                 // the ad on screen: { kind, placement, shown, earned, closed, done }
  let noAds = false;               // "remove ads" purchase: interstitials off; rewarded stays, it is opt-in
  let privacyOptions = false;      // UMP wants a way back to the consent choices (shown in Settings)
  let lastFull = Date.now();
  let startP = null, lastTry = -Infinity, wired = false;
  const listeners = [];
  const changed = () => listeners.forEach(fn => { try { fn(); } catch (e) { /* a broken listener must not break ads */ } });
  const why = e => String((e && (e.message || e.errorMessage)) || e || 'unknown').slice(0, 80);
  const call = (name, opts) => { try { return Promise.resolve(AdMob[name](opts)); } catch (e) { return Promise.reject(e); } };
  const unit = kind => !!(cfg && (cfg.testing || cfg[kind + 'Id']));
  const fresh = s => s.loaded && Date.now() - s.at < AD_TTL_MS;

  function load(kind) {
    const s = slot[kind];
    if (phase !== 'ready' || s.loading || fresh(s) || !unit(kind) || (kind === 'interstitial' && noAds)) return;
    s.loading = true; s.loaded = false; clearTimeout(s.timer);
    call(kind === 'rewarded' ? 'prepareRewardVideoAd' : 'prepareInterstitial', { adId: cfg[kind + 'Id'] || undefined, isTesting: !!cfg.testing }).then(() => {
      s.loading = false; s.loaded = true; s.at = Date.now(); s.fails = 0; changed();
    }, e => {
      s.loading = false; s.fails++;
      if (s.fails === 1) PJA.adFailed('preload', why(e), kind);
      s.timer = setTimeout(() => load(kind), Math.min(120000, 15000 * Math.pow(2, s.fails - 1)));
      changed();
    });
  }
  function adsAvailable(kind) {
    kind = kind || 'rewarded';
    const s = slot[kind];
    if (phase !== 'ready' || live || !s || (kind === 'interstitial' && noAds)) return false;
    if (s.loaded && !fresh(s)) load(kind);
    return fresh(s);
  }

  /* ---- one ad at a time; its result comes from the SDK's events, not from the show() promise ---- */
  const is = kind => live && live.kind === kind;
  function finish(reason) {
    const a = live; if (!a) return;
    live = null; clearTimeout(a.watch); clearTimeout(a.grace);
    lastFull = Date.now(); slot[a.kind].loaded = false;
    if (a.kind === 'rewarded') {
      if (a.earned) { roll().rewarded++; saveState(); }
      if (reason && !a.earned) PJA.adFailed(a.placement, reason, a.kind); else PJA.adCompleted(a.placement, a.earned, a.kind);
      a.done({ rewarded: a.earned, reason: a.earned ? undefined : reason || 'dismissed' });
    } else {
      if (reason) PJA.adFailed(a.placement, reason, a.kind); else PJA.adCompleted(a.placement, false, a.kind);
      a.done({ shown: a.shown, reason });
    }
    load(a.kind); changed();
  }
  function present(kind, placement, done) {
    const a = live = { kind, placement, shown: false, earned: false, closed: false, done, watch: 0, grace: 0 };
    a.watch = setTimeout(() => { if (live === a && !a.shown) finish('no_show'); }, SHOW_WATCHDOG_MS);
    changed();
    call(kind === 'rewarded' ? 'showRewardVideoAd' : 'showInterstitial').catch(e => { if (live === a) finish(why(e)); });
  }
  function wire() {
    if (wired) return; wired = true;
    const on = (name, fn) => { try { const h = AdMob.addListener(name, fn); if (h && h.catch) h.catch(() => {}); } catch (e) { /* plugin unavailable */ } };
    const shown = kind => () => {
      if (!is(kind) || live.shown) return;
      live.shown = true; clearTimeout(live.watch); PJA.adShown(live.placement, kind);
      if (kind === 'interstitial') { S().since = 0; S().inters++; saveState(); }
    };
    on('onRewardedVideoAdShowed', shown('rewarded'));
    on('onRewardedVideoAdReward', () => { if (!is('rewarded')) return; live.earned = true; if (live.closed) finish(); });
    on('onRewardedVideoAdDismissed', () => {
      if (!is('rewarded')) return;
      if (live.earned) { finish(); return; }
      live.closed = true; live.grace = setTimeout(() => finish(), REWARD_GRACE_MS);
    });
    on('onRewardedVideoAdFailedToShow', e => { if (is('rewarded')) finish('failed_to_show: ' + why(e)); });
    on('interstitialAdShowed', shown('interstitial'));
    on('interstitialAdDismissed', () => { if (is('interstitial')) finish(); });
    on('interstitialAdFailedToShow', e => { if (is('interstitial')) finish('failed_to_show: ' + why(e)); });
  }

  function showRewarded(placement) {
    return new Promise(resolve => {
      const no = reason => { PJA.adFailed(placement, reason, 'rewarded'); resolve({ rewarded: false, reason }); };
      if (live) return no('busy');
      if (!adsAvailable('rewarded')) return no('unavailable');
      if (capLeft() <= 0) { capHit(); return no('daily_cap'); }
      present('rewarded', placement, resolve);
    });
  }
  function showInterstitial(placement) {
    return new Promise(resolve => {
      if (live || !adsAvailable('interstitial')) { resolve({ shown: false, reason: live ? 'busy' : 'unavailable' }); return; }
      present('interstitial', placement, resolve);
    });
  }

  /* ---- start-up: consent first, then the tracking prompt, then the SDK ---- */
  function consent() {
    const opts = cfg.testDevices && cfg.testDevices.length ? { testDeviceIdentifiers: cfg.testDevices } : undefined;
    return call('requestConsentInfo', opts).then(info => {
      if (info && info.isConsentFormAvailable && info.status === 'REQUIRED') return call('showConsentForm').then(after => Object.assign({}, info, after));
      return info;
    }).then(info => {
      privacyOptions = !!info && info.privacyOptionsRequirementStatus === 'REQUIRED';
      return !!(info && info.canRequestAds);
    });
  }
  function tracking() {
    return call('trackingAuthorizationStatus')
      .then(r => (r && r.status === 'notDetermined' ? call('requestTrackingAuthorization') : null))
      .catch(() => null);                        // the prompt is optional: ads still run without it
  }
  function start() {
    wire();
    const opts = {};
    if (cfg.testDevices && cfg.testDevices.length) { opts.initializeForTesting = true; opts.testingDevices = cfg.testDevices; }
    if (cfg.maxAdContentRating) opts.maxAdContentRating = cfg.maxAdContentRating;
    return call('initialize', opts).then(() => { phase = 'ready'; load('rewarded'); load('interstitial'); });
  }
  function initAds() {
    if (phase === 'off' || phase === 'ready' || phase === 'blocked') return Promise.resolve(phase);   // blocked: asked again at next launch, or from Settings
    if (startP) return startP;
    if (Date.now() - lastTry < RETRY_INIT_MS) return Promise.resolve(phase);
    lastTry = Date.now(); phase = 'starting';
    startP = consent()
      .then(ok => { if (!ok) { phase = 'blocked'; return null; } return tracking().then(start); })
      .catch(e => { phase = 'idle'; PJA.adFailed('init', why(e), 'sdk'); })
      .then(() => { startP = null; changed(); return phase; });
    return startP;
  }
  function showPrivacyOptions() {
    if (phase === 'off') return Promise.resolve(false);
    return call('showPrivacyOptionsForm').then(() => { if (phase === 'blocked') { phase = 'idle'; lastTry = -Infinity; initAds(); } return true; }, () => false);
  }

  /* ---- policy the screens ask before they draw an ad button or leave a level ---- */
  function canOffer(level) {
    if (!(level >= MIN_LEVEL) || !adsAvailable('rewarded')) return false;
    if (capLeft() <= 0) { capHit(); return false; }
    return true;
  }
  function levelDone(level) { if (level >= MIN_LEVEL && phase !== 'off') { S().since++; saveState(); } }
  function interstitialDue(level) {
    return level >= MIN_LEVEL && adsAvailable('interstitial') && S().since >= INTER_EVERY[S().inters % INTER_EVERY.length] && Date.now() - lastFull >= INTER_MIN_GAP_MS;
  }
  function setNoAds(v) { noAds = !!v; if (!noAds) load('interstitial'); changed(); }

  return {
    MIN_LEVEL, DAILY_REWARDED,
    initAds, adsAvailable, showRewarded, showInterstitial,
    canOffer, offer: placement => PJA.adOffer(placement), levelDone, interstitialDue, capLeft, setNoAds,
    privacyOptionsRequired: () => privacyOptions, showPrivacyOptions,
    onChange: fn => { listeners.push(fn); },
    state: () => ({ phase, rewarded: fresh(slot.rewarded), interstitial: fresh(slot.interstitial), showing: live ? live.kind : null, capLeft: capLeft(), since: S().since, inters: S().inters, noAds })
  };
})();
