/* ==========================================================================
   IAP — in-app purchases behind one door (window.IAP).
   There is exactly one store behind it today: a TEST store that takes no money and says so on its sheet
   (window.PJ_IAP.mode === 'test', app build only). Web build and mode 'off': nothing is offered, nothing throws.
   The StoreKit store is not written yet. It waits for the plugin choice and the App Store Connect products
   (docs/monetization-todo.md) and will replace testStore below, nothing else.
     IAP.available()      are purchases offered in this build?
     IAP.products()       → [{ key, kind: 'coins' | 'noads', coins, productId, price, owned }]
     IAP.buy(key)         → Promise<{ ok, key, reason? }>        never rejects
     IAP.restore()        → Promise<{ ok, restored: [key] }>     never rejects
     IAP.owns('noads')    the entitlement, kept in pj-iap (it survives "reset progress")
     IAP.deliver(fn)      hands every paid-for purchase that the game has not written yet to fn(purchase)
   A purchase is paid for first (pending in pj-iap) and delivered second (the game writes it together with its id),
   so closing the app between the two loses nothing and repeats nothing.
   ========================================================================== */
window.IAP = (function () {
  'use strict';
  const cfg = window.PJ_IAP || null;
  const store = window.Native.store, PJA = window.PJA;
  const IAP_KEY = 'pj-iap';
  /* amounts are a proposal until the products exist in App Store Connect (docs/ekonomi-raporu.md, option F) */
  const CATALOG = [
    { key: 'coins_s', kind: 'coins', coins: 300 },
    { key: 'coins_m', kind: 'coins', coins: 800 },
    { key: 'coins_l', kind: 'coins', coins: 2000 },
    { key: 'noads', kind: 'noads', coins: 0 }
  ];
  const byKey = Object.fromEntries(CATALOG.map(p => [p.key, p]));
  const productId = key => (cfg && cfg.productIds && cfg.productIds[key]) || key;

  /* pj-iap: { noads, pending: [{ id, key }] }. Read on first use: this script runs before Native.ready() restores the keys */
  let saved = null;
  function S() {
    if (saved) return saved;
    let s = null;
    try { s = JSON.parse(localStorage.getItem(IAP_KEY) || 'null'); } catch (e) { s = null; }
    if (!s || typeof s !== 'object') s = {};
    const pending = Array.isArray(s.pending) ? s.pending.filter(x => x && typeof x.id === 'string' && byKey[x.key]).map(x => ({ id: x.id, key: x.key })) : [];
    return (saved = { noads: s.noads === true, pending });
  }
  const write = () => store.set(IAP_KEY, JSON.stringify(S()));

  /* ---- the TEST store: a stand-in for the App Store sheet. It remembers non-consumables the way an Apple ID would ---- */
  const TEST_ACCOUNT = 'pj-iap-test-account';
  const testStore = {
    price: () => 'TEST',
    buy(p) {
      return sheet(p).then(yes => {
        if (!yes) return { ok: false, reason: 'cancelled' };
        if (p.kind === 'noads') store.set(TEST_ACCOUNT, 'noads');
        return { ok: true, id: 'test-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8) };
      });
    },
    restore() { let a = null; try { a = localStorage.getItem(TEST_ACCOUNT); } catch (e) { a = null; } return Promise.resolve(a === 'noads' ? ['noads'] : []); }
  };
  function sheet(p) {
    return new Promise(resolve => {
      const host = document.getElementById('app') || document.body, ov = document.createElement('div');
      ov.className = 'overlay top'; ov.id = 'iapTestOv';
      ov.innerHTML = '<div class="card" role="dialog" aria-labelledby="iapTestTitle"><h2 id="iapTestTitle">Test satın alma</h2>' +
        '<p><b>' + (p.kind === 'coins' ? p.coins + ' jeton' : 'Reklamsız oyna') + '</b></p>' +
        '<p>Bu bir deneme mağazası: gerçek ödeme alınmaz, App Store\'a bağlanılmaz.</p>' +
        '<button class="btn primary" type="button" data-a="yes">Onayla</button><button class="btn ghost" type="button" data-a="no">Vazgeç</button></div>';
      ov.addEventListener('click', e => {
        const b = e.target.closest('button');
        if (!b && e.target !== ov) return;
        ov.remove(); resolve(!!b && b.dataset.a === 'yes');
      });
      host.appendChild(ov);
    });
  }

  const shop = cfg && cfg.mode === 'test' ? testStore : null;
  const available = () => !!shop;
  const owns = key => key === 'noads' && S().noads;
  const products = () => (shop ? CATALOG.map(p => ({ key: p.key, kind: p.kind, coins: p.coins, productId: productId(p.key), price: shop.price(p), owned: owns(p.key) })) : []);

  let busy = false;
  function buy(key) {
    return new Promise(resolve => {
      const p = byKey[key], no = reason => resolve({ ok: false, key, reason });
      if (!shop || !p) return no('unavailable');
      if (busy) return no('busy');
      if (owns(key)) return no('owned');
      busy = true;
      shop.buy(p).then(r => {
        busy = false;
        if (!r.ok) return no(r.reason || 'failed');
        S().pending.push({ id: r.id, key }); write();        // paid: from here on it is owed to the player
        PJA.iapPurchase(productId(key), shop.price(p), key, cfg.mode);
        resolve({ ok: true, key });
      }, () => { busy = false; no('failed'); });
    });
  }
  function restore() {
    if (!shop) return Promise.resolve({ ok: false, restored: [] });
    return shop.restore().then(keys => {
      const fresh = keys.filter(k => byKey[k] && !owns(k));
      fresh.forEach(k => S().pending.push({ id: 'restore-' + k, key: k }));
      if (fresh.length) write();
      PJA.iapRestore(keys.length);
      return { ok: true, restored: keys };
    }, () => ({ ok: false, restored: [] }));
  }
  /* fn({ id, key, kind, coins }) returns true once the game has written the purchase; only then is it taken off the list */
  function deliver(fn) {
    const st = S(), left = [];
    let changed = false;
    for (const x of st.pending) {
      const p = byKey[x.key];
      let done = false;
      try { done = fn({ id: x.id, key: x.key, kind: p.kind, coins: p.coins }) === true; } catch (e) { done = false; }
      if (done && p.kind === 'noads') st.noads = true;
      if (done) changed = true; else left.push(x);
    }
    if (changed) { st.pending = left; write(); }
  }

  return { available, products, buy, restore, owns, deliver, mode: cfg ? cfg.mode : 'off' };
})();
