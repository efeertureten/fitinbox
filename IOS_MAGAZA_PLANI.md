# Fit in Box — Native Mobil Dönüşüm (iOS + Android) ve Mağaza Hazırlığı

> **Nasıl kullanılır:** Bu dosyayı depo köküne (`pack-jam-zero-gap/`) koy, terminalde depo klasöründe `claude` çalıştır ve şunu yaz:
>
> ```
> IOS_MAGAZA_PLANI.md dosyasını oku. Adım 0'dan başlayarak sırayla uygula. Her adımın başında o adımın "Prompt" bölümünü görevin olarak al, "Ek gereksinimler"i de yap. Adım sonunda kabul kriterlerini kontrol et, işaretle, terminalde benim çalıştırmam gereken komutları göster ve bana kısa bir özet ver. "KARAR" yazan yerlerde ve benim yapmam gereken adımlarda (Apple/Google hesabı, imzalama, mağaza konsolları) dur ve bana sor.
> ```
>
> İstersen adımları tek tek de verebilirsin: `IOS_MAGAZA_PLANI.md'deki Adım 2'yi uygula`.

---

## Güncel durum (önce burayı oku)

> Son güncelleme: 13 Kasım 2026. **Adım 0'dan başlama:** Adım 0, 1, 2, 3 ve 3b–3e'nin kodu yerel `main`'de (12–13 Kasım commit'leri henüz push edilmedi).

**Neredeyiz:** iOS projesi **ilk kez derlendi ve simülatörde çalıştı** (Xcode 26.2, iPhone 17 Pro, iOS 26.2): ana ekran, kalıcı kayıt ve gerçek Google Mobile Ads SDK'sıyla ödüllü reklam akışı doğrulandı. **Gerçek iPhone'da henüz çalışmadı.** `npm test` Mac'te geçiyor. Bu turda Adım 3 gerçek reklam SDK'sıyla tamamlandı ve dört yeni adım eklendi: gerçek reklam (3b), ekonomi mimarisi (3c), satın alma (3d, test mağazası) ve zorluk eğrisi incelemesi (3e, rapor). Hepsi test modunda; mağazaya çıkmadan önce yapılacaklar ve bekleyen kararlar `docs/monetization-todo.md`'de.

**Kalan en büyük belirsizlik:** gerçek cihaz (titreşim, ses, performans) ve gerçek reklam birimleri. Simülatörde doğrulananlar ve cihaza kalanlar `docs/monetization-todo.md` Bölüm 4'te.

**Bu Mac'e özgü not:** Xcode kurulu ama `xcode-select` Command Line Tools'u gösteriyor. Komut satırından derlemek için ya `sudo xcode-select -s /Applications/Xcode.app/Contents/Developer` (bir kez, şifre ister) ya da komutun başına `DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer`. 12 Kasım'da bu yüzden yanlışlıkla "Xcode kurulu değil" denmişti.

### Verilen kararlar (yeniden sorma)

| Konu | Karar |
| --- | --- |
| Uygulama adı | **Fit in Box** |
| Bundle ID | **`com.ergogames.fitinbox`** (planın önerisi yerine kullanıcının seçimi; mağazaya çıkınca değişmez) |
| iPad | İlk sürümde yok, yalnızca iPhone |
| Android | Sonraya bırakıldı: Adım 1b, Adım 2'deki geri tuşu ve Adım 6 yapılmadı |
| Reklam eklentisi | `@capacitor-community/admob` 8.3.0, sürüm sabit. Tüm çağrılar `src/ads.js`'te; değiştirmek tek dosyalık iş |
| Reklam kuralları | Bölüm 1–5'te reklam yok; günde 10 ödüllü reklam; reklamla geri alma bölüm denemesi başına bir kez; geçiş reklamı 3–4 bölümde bir, yalnızca sonuç ekranından sonra |
| Kimlikler | Hiçbir gerçek kimlik depoda değil: `src/ads.config.local.json` ve `ios/AdMob.local.xcconfig` (ikisi de git dışı) |

### Bekleyen kararlar (12 Kasım turundan)

| Konu | Durum | Nerede |
| --- | --- | --- |
| Kayıt özeti tutmazsa ne olsun | Şu an `flag` (devam et, bildir). Seçenekler: `flag`, `ignore`, `reset` | `src/game.js` → `ON_MISMATCH` |
| Ekonomi | A + D uygulandı (sandık sonsuz modda sürüyor); fiyat ve haklar aynı. B, C, F bekliyor | `docs/ekonomi-raporu.md` |
| Zorluk eğrisi | A ve C uygulandı (10 bölüm, 13 Kasım); B, D, E bekliyor | `docs/zorluk-egrisi-raporu.md` |
| Satın alma eklentisi, ürün kimlikleri, fiyatlar | Test mağazası çalışıyor, gerçek sürücü yazılmadı | `docs/monetization-todo.md` Bölüm 12 |
| AdMob kimlikleri, KVKK hedeflemesi, geçiş reklamı kalsın mı | Test kimlikleriyle çalışıyor | `docs/monetization-todo.md` Bölüm 2, 3, 9 |
| GSAP lisansı | 3.12.5'in ticari kullanım şartı doğrulanmadı; satış açılmadan önce karar | `docs/monetization-todo.md` Bölüm 10 |
| Push | 12 Kasım commit'leri yerelde | Kullanıcı onayı bekliyor |

Çalışma kuralları değişmedi: her adım ayrı commit, adım sonunda kullanıcı onayı, **push etmeden önce sor**. Depo herkese açık ve GitHub Pages açık; `main`'e push canlı web oyununu etkileyebilir.

### Mac'te ilk iş

Node 22+ ve Xcode 26+ gerekir (Capacitor 8). İlk Xcode build'i Capacitor paketini indirdiği için internet ister.

```bash
git clone https://github.com/efeertureten/pack-jam-zero-gap.git   # zaten klonluysa: git pull
cd pack-jam-zero-gap
npm install
npm run ios          # www/ üretir, ios/ projesine kopyalar, Xcode'u açar
npm run test:setup   # yalnızca ilk sefer: test tarayıcılarını indirir
npm test
```

### Açık kontroller

**Simülatörde (Adım 1 kabulü):**
- [x] Proje Xcode'da derleniyor ve açılıyor (13 Kasım, komut satırından `xcodebuild`; 0 hata)
- [ ] Wi-Fi kapalıyken uygulama kapatılıp açılınca oyun açılıyor
- [ ] Açılışta beyaz flaş yok
- [ ] Option + sürükleme ve çift dokunmayla yakınlaşma yok, kenardan esneme yok
- [ ] Fredoka normal kalınlıkta (Windows'taki WebKit'te ince çiziliyordu; harf genişlikleri Chrome ile aynıydı, büyük olasılıkla o motorun kısıtı)
- [ ] `İ ğ Ğ ş Ş` göze batmıyor ("Boşluk", "Titreşim", "İlerlemeyi sıfırla"): Fredoka'da bu harfler yok, yedek fontla çiziliyor
- [ ] Çentik ve Home çubuğu boşlukları doğru

**Gerçek iPhone'da (Adım 2 kabulü, simülatör titreşmez):**
- [ ] Farklı şiddetlerde titreşim hissediliyor; bavul kapanışında `SUCCESS`
- [ ] Havlu sıkıştırma ve süre dolması `WARNING` veriyor (dizi kullandıkları için plan gereği). Zaman Dondur `MEDIUM`, son 3 saniyenin tıkları `LIGHT`; kötü hissettirirse değiştir
- [ ] Titreşim ya da Ses kapalıyken titreşim yok
- [ ] Uygulama görev yöneticisinden kapatılıp açılınca ilerleme korunuyor
- [ ] Oynarken arka plana atınca ses kesiliyor, dönüşte duraklama ekranı geliyor

**Mac'te ilk kez:**
- [x] `npm test` geçiyor. 12 Kasım'da Mac'te çalıştı: önce 203, tur sonunda 603 kontrol, hepsi geçti; ses kontrolleri için ayar gerekmedi

**Reklam ve satın alma (Adım 3b ve 3d kabulü):**
- [x] Simülatörde gerçek SDK ile: derleme, açıklama ekranı ve takip izni, test reklamlarının yüklenmesi, tam izlemede tam +1 booster, günlük sayaç (`docs/monetization-todo.md` Bölüm 4)
- [x] Simülatörde geçiş reklamı (13 Kasım): yalnızca sonuç ekranından sonra açılıyor, kapanınca ana ekran
- [ ] Cihazda kalanlar: erken kapatınca ödül gelmemesi (Google'ın demo reklamı erken kapatılamıyor), Out of Space'te reklamla geri alma, ses
- [ ] Markette jeton paketleri ve Reklamsız oyna görünüyor; test kartı "gerçek ödeme alınmaz" diyor

### Yapılanlar

| Commit | İçerik |
| --- | --- |
| `50da731` | Adım 0: v11 ana ekran görseli `src/page.html`'e alındı, build v11 ile bayt bayt aynıydı |
| `889195e` | Adım 1: Capacitor iOS, `vendor/` (CDN kopyalarıyla bayt bayt aynı), `--target app`, `.gitattributes` |
| `10f68f9` | Adım 2: `src/native.js`, titreşim, Preferences, yaşam döngüsü, Titreşim ayarı |
| `b1741f7` | Adım 2 düzeltmesi: açılışta hazırlanmamış arayüz görünmesin |
| `c37e19f` | `tests/run.js` ve `npm test` |
| `29f6ee3` | Playtest analitiği (PostHog, yalnızca web): Adım 3'ün `trackEvent` yarısı |
| `b4337a3` | Adım 3b: AdMob eklentisi, `Info.plist` (uygulama kimliği, takip izni metni, 50 SKAdNetwork kimliği), xcconfig |
| `c315734` | Adım 3b: `src/ads.js`, reklam olayları, sahte AdMob katmanıyla testler |
| `0dfe15d` | Adım 3 ve 3b: oyunda ödüllü reklam teklifleri ve geçiş reklamı |
| `6cb4030` | `docs/monetization-todo.md` |
| `c88541d` | Adım 3c: booster kullanımı tek işlem, tek kilit |
| `7c2d082` | Adım 3c: `pj-save-checksum` ve tip temizliği |
| `350f629` | Adım 3e: ekonomi ve zorluk raporları, `tools/simulate.js` |
| `7c7de93` | Adım 3d: `src/iap.js`, markette satın alma (test mağazası) |

### Plandan sapmalar ve kod kararları

- **Eklenti erişimi:** Eklentilere `window.Capacitor.Plugins` üzerinden erişiliyor; iOS bunları sayfadan önce enjekte ediyor, sayfaya Capacitor JS'i yüklenmiyor. Tüm native çağrılar `src/native.js`'te.
- **Kayıt:** Yeni `pj-*` anahtarları `store.set()` / `store.remove()` ile yazılmalı, `localStorage`'a doğrudan yazılmamalı.
- **Açılış sırası:** `src/game.js`'in dış sarmalı `window.Native.ready(...)`. Web'de eşzamanlı çalışır, uygulamada önce kaydı geri yükler. Zaman aşımı bilerek yok: oyun erken başlarsa boş kayıt gerçeğinin üstüne yazar. Bedeli: native hiç yanıt vermezse oyun açılmaz.
- **`#app:not(.ready)`:** `start()` bitene kadar arayüz gizli. Bu olmadan açılışta doldurulmamış oyun arayüzü görünüyordu.
- **Kazanma titreşimi:** Tek çağıran yer değişti (`haptic(30)` → `hapticWin()`). Plan hem "çağıran yerler değişmesin" hem kazanmada `SUCCESS` istiyor; imza `ms` aldığı için başka yol yoktu.
- **40 ms kısıtlama:** Tek tek yerlere değil, tüm hafif vuruşlara (≤ 10 ms) uygulanıyor.
- **Web'de değişenler:** Ayarlarda Titreşim satırı var, Ses kapalıyken web'de de titreşim yok. `index.html` artık v11 ile aynı değil; bu beklenen bir durum.
- **Yakınlaşma:** `user-scalable=no` yalnızca `--target app` çıktısında; web'in viewport'una dokunulmadı.
- **Bantlar ve sürükle-bırak (21 Kasım 2026, `konveyor-surukle-birak` dalı):** Alttaki kuyruk şeridi ve kapıya dokunarak eşya sokma kalktı. Bavulun dışında kapı açıklıklarının arkasında krem-altın kasalı, mor şeritli bir bant var; mavi rozet kalan eşya sayısını gösterir. Bandın önündeki eşya bavula sürüklenir: sığdığı yerde kareler yeşil, sığmadığı yerde kırmızı. Her bant kuyruğun sırasını korur; `engine.js`, `levels.js` ve `levels.baked.js` değişmedi, bütün bölümler çözülebilir kalır. Aynı gün düzeltmeler: eşya artık her yere değil, yalnızca bandının önündeki kapıdan girip boş karelerden (köşe dönerek de) ulaşabildiği yere konuyor; eşyaların üstünden atlayamıyor. Tutulan ve kaydırılan eşyalar parmağı yumuşakça takip ediyor, hareket yönüne hafifçe eğiliyor. Bant kapı açıklığının arkasına taşındı, her eşya çözümün kullandığı kapının bandına dağıtılıyor. Bölümler eski kapı kuralından biraz kolay (yolda durabilme, birden çok bant önü); zorluk eğrisi bantlara göre yeniden ayarlanmadı (karar sende).
- **Ana ekran resmi (20 Kasım 2026):** v11'in bulutlu sahnesinin yerine senin Canva tasarımın geldi (yüzen ada, 1088×1456, WebP olarak `src/page.html`'e gömülü). Grup neredeyse kenardan kenara olduğu için uzun telefonlarda resim tüm ekranı kaplamıyor: grup genişliğe sığıyor, ada Oyna düğmesine oturuyor, üstte gece gökyüzü ve altta bulut rengi resmin kenarlarından uzuyor. iPad dikeyde resim ekranı kaplıyor, masaüstünde ortada duruyor.
- **Açılış ekranı (20 Kasım 2026):** Kırmızı `#A82116` zeminde ergo logosu (senin verdiğin görselden, 2732×2732). `@capacitor/splash-screen` logoyu oyun çizilene kadar tutar: en az 1,2 sn, en çok 3 sn (sayfa hiç hazır olmazsa kendisi kapanır), sonra 250 ms'de solarak oyuna geçer. Daha önce şablonun beyaz splash'ı düz `#130B43` yapılmıştı.
- **`.gitattributes`:** `eol=lf` zorunlu, yoksa Windows'ta CRLF bayt kontrollerini bozuyor.
- **Planda olmayan ekler:** `tests/run.js` (iOS'un gerçek `native-bridge.js`'i ile çalışır, yalnızca Swift katmanını taklit eder; bilerek eklenen 9 hatanın hepsini yakaladı). `src/levels.baked.js` değişirse test kalır. Xcode ve cihaz denemesinin yerine geçmez.
- **Adım 3, sahte reklam katmanı yazılmadı:** Plan önce 2–3 saniyelik sahte bir reklam, sonra ayrı bir adımda gerçek SDK istiyordu. İkisi tek turda yapıldı: `watchRewardedAd` yerine `Ads.showRewarded(placement)` var ve gerçek AdMob'u çağırıyor. Sahte katman yalnızca testte duruyor (eklentinin Swift kurallarını izleyen sahte native katman).
- **Ödül kararı söze değil olaya bağlı:** iOS'ta eklentinin `showRewardVideoAd()` sözü yalnızca ödül kazanılınca çözülüyor; reklam erken kapatılırsa hiç sonuçlanmıyor. `src/ads.js` ödülü yalnızca `onRewardedVideoAdReward` olayıyla verir, sonucu kapanış olayında bildirir.
- **`pj-*` anahtarlarını betik yüklenirken okuma:** `src/ads.js` ve `src/iap.js` durumlarını ilk kullanımda okur. Bu betikler `Native.ready()` kaydı Preferences'tan geri yüklemeden önce çalışıyor; yüklenirken okusalardı iOS `localStorage`'ı sildiğinde günlük reklam sınırı sıfırlanırdı. Testin yakaladığı bir hataydı; yeni modüllerde aynı kurala uy.
- **Olay adı:** Plan `ad_complete` diyordu, kod `ad_completed` kullanıyor (12 Kasım istek metnindeki ad). Ayrıca `ad_shown`, `ad_failed`, `ad_daily_cap_hit`, `iap_*`, `save_integrity`.
- **Reklamla geri alma sınırı:** Plan "fail başına bir kez" diyordu; "bölüm denemesi başına bir kez" yapıldı (bölüm yeniden başlayınca yenilenir).
- **SDK ne zaman başlıyor:** Reklam SDK'sı, onay formu ve takip izni açılışta değil, oyuncu 6. bölüme ulaştığında ve yalnızca ana ekranda başlar. İnceleme notuna yazılmalı.
- **Önce tahta, sonra stok:** Booster düğmesinde sıra değişti. Kullanılamayacak bir booster için (ör. vakumlanacak eşya yokken) artık satın alma teklif edilmiyor.
- **Reklam sırasında otomatik duraklatma yok:** iOS tam ekran reklamı "sayfa gizlendi" olarak bildiriyor; `autoPause` kendi ödüllü reklamımız açıkken (`txOpen` `ad:` ile başlarken) çalışmaz. Saat ve ses zaten `watchAd`'de tutuluyor. Simülatörde gerçek SDK ile bulundu.
- **Build artık iki koruma daha içeriyor:** reklam birimi kimliğinin biçimi (`/` içermeli) ve test mağazasının gerçek reklam birimleriyle aynı build'e girememesi.

### Sonraki adımlara notlar

- **Adım 3:** GSAP lisans notu `docs/monetization-todo.md` Bölüm 10'a yazıldı. Hâlâ doğrulanmadı ve satın alma eklendiği için artık bir karar: ya lisans metni okunacak ya da GSAP 3.13+ sürümüne geçilecek.
- **Adım 4:** Fredoka'daki eksik `İ ğ Ğ ş Ş` burada çözülebilir (simülatörde göze batıyorsa harfleri fonta eklemek, OFL izin veriyor). Türkçe arayüzde "Level 1" yazısı duruyor. `CFBundleDevelopmentRegion` şu an `en`. **Yeni çevrilecekler:** reklam ve satın alma metinleri (`renderBuy`, `renderFail`, `watchAd`, `IAP_NAME`, `renderShop`, `src/iap.js`'teki test kartı), Ayarlar'daki "Reklam gizlilik seçenekleri" ve `Info.plist`'teki `NSUserTrackingUsageDescription` (şu an yalnızca Türkçe; İngilizcesi `InfoPlist.strings` ile).
- **Adım 5:** AdMob yüzünden değişenler: `PrivacyInfo.xcprivacy` artık "veri toplanmıyor, takip yok" diyemez; App Privacy "Data Not Collected" olamaz (`docs/monetization-todo.md` Bölüm 5 ve 6). İnceleme notuna reklamların ve takip izninin 6. bölümden itibaren göründüğünü yaz.
- **Adım 5:** Şablondan kalanlar düzeltilecek: `Info.plist`'te yatay yönler, `TARGETED_DEVICE_FAMILY = "1,2"` (iPhone için `"1"`), `MARKETING_VERSION = 1.0` (`1.0.0` olacak), Capacitor ikonu, geçici splash. `UIRequiredDeviceCapabilities`'teki `armv7`'yi de gözden geçir. Zemin renkleri farklı: WebView `#130B43`, `html` `#1D1346`; cihazda sıçrama görünürse eşitle.

---

## Bağlam (Claude için)

- **Oyun:** Fit in Box. 3D bavul/kutu doldurma bulmacası, tek dosyalık HTML5 oyun (Three.js r128 + GSAP 3.12.5 + WebAudio ile sentezlenen ASMR sesleri).
- **Depo:** `efeertureten/pack-jam-zero-gap`, ana dal `main`. Depo adı eski proje adından kalma (Pack Jam: Zero Gap); oyun içinde görünen ad **Fit in Box**.
- **Build:** `index.html` elle düzenlenmez. `node tools/build.js` komutu `src/` klasöründen üretir:
  - `src/page.html`: head, CSS ve gövde. Gövde paylaşılan SVG sprite'larıyla başlar; build bu noktadan böler.
  - `src/engine.js`, `src/levels.js`, `src/levels.baked.js`, `src/icons.js`: ilk `<script>` bloğu (`window.PJ` motoru).
  - `src/hud-icons.js`, `src/home-icons.js`: HUD ve ana ekran ikonları (`window.Q7`, `window.Q8`).
  - `src/game.js`: oyun, arayüz, ses, kayıt.
  - `src/analytics.js` (`window.PJA`, `trackEvent`), `src/native.js` (`window.Native`), `src/ads.js` (`window.Ads`), `src/iap.js` (`window.IAP`): bu sırayla, `game.js`'ten önce.
- **İlgili fonksiyonlar (`src/game.js`):** `loadLevel`, `winSequence`, `openFail`, `renderFail`, `closeFail`, `offerBoost(k)`, `renderBuy`, `watchAd`, `doUndo`, `freezeTime`, `tryVacuum`, `timeUp`, `buyTime`, `leaveResult`, `haptic` (const), `toast`, `persist`, `sfx`. Booster anahtarları: `undo`, `vac`, `freeze`. Fail ekranı: `#failOv` (`#fAd`, `#fUndo`, `#fRestart`, `#fClose`). Süre doldu ekranı: `#timeOv` (`#tAd`, `#tBuy`, `#tRestart`). Satın alma ekranı: `#buyOv` (`#buyOk`, `#buyAd`). Market: `#shopList`, `#iapList`, `#iapRestore`.
- **Ekonomi (`src/game.js`, `ECONOMY` bölümü):** Jeton ve booster yalnızca burada değişir: `transact` (işlem kilidi), `canUse`, `stockOf`, `armBooster`, `useBooster`, `buyBoost`, `grantBoost`, `payChest`, `payLevel`, `grantPurchase`, `resetSave`. Eski `useBoost` yok. Yeni bir jeton ya da booster kaynağı eklenecekse buraya eklenir.
- **Kayıt anahtarları (localStorage + Preferences):** `pj-save-v1` (ana kayıt), `pj-save-checksum` (özeti), `pj-ads` (günlük reklam sayacı ve geçiş reklamı aralığı), `pj-iap` (Reklamsız oyna ve teslim bekleyen satın almalar), `pj-iap-test-account` (yalnızca test mağazası), `pj-level`, `pj-muted`, `pj-haptics`, `pj-seen-help`, `pj-tut-*`; web playtest'i için `pj-tester`, `pj-analytics-seen`, `pj-analytics-off`. Tam tablo README'de.
- **Dış bağımlılıklar:** CDN'den three.js r128 ve GSAP 3.12.5; Google Fonts'tan Bungee, Fredoka 500/600/700, DM Mono 500.
- **Native bağımlılıklar:** `@capacitor/app`, `@capacitor/haptics`, `@capacitor/preferences`, `@capacitor/splash-screen` 8.0.2 ve `@capacitor-community/admob` 8.3.0 (Google Mobile Ads iOS SDK 13.11.0 ve UMP'yi getirir; SPM). Satın alma eklentisi henüz yok (karar bekliyor).
- **Yapılandırma dosyaları:** `src/analytics.config.json` (yalnızca web), `src/ads.config.json` ve `src/iap.config.json` (yalnızca uygulama). Git dışı olanlar: `src/ads.config.local.json`, `ios/AdMob.local.xcconfig`.
- **Zaten uyumlu olanlar:** `viewport-fit=cover`, `env(safe-area-inset-*)`, pixel ratio ≤ 2, ilk dokunuşta WebAudio açılışı (`sfx.unlock`), `visibilitychange` ile otomatik duraklatma.

### Kesin kurallar
1. **Bulmaca motoruna, bölüm üretecine ve `src/levels.baked.js`'e dokunma.** `tools/bake.js`'i kullanıcı onayı olmadan çalıştırma. Onaylı bir yeniden üretimde bile aralık verme: bölümleri tek tek üret (`node tools/bake.js 81 81`) ve her seferinde yalnızca hedef bölümün değiştiğini denetle; tüm kitabı yeniden üretmek onaylanmamış bölümleri de değiştirir. Onaylı bake `tests/run.js`'teki `LEVELS_BAKED_SHA256` ile sabitlenir. `tools/simulate.js` salt okunurdur, serbestçe çalıştırılabilir.
2. Web sürümü çalışmaya devam etmeli. Native koda `window.Capacitor?.isNativePlatform()` kontrolüyle geçilmeli, web'de güvenli fallback olmalı.
3. Her değişiklikten sonra `node tools/build.js` çalıştır, oyunu tarayıcıda aç, konsolda hata olmadığını kontrol et.
4. Her adım ayrı commit. Push etmeden önce bana sor.
5. Gerçek API anahtarı, reklam birimi kimliği, uygulama kimliği ya da şifre koda yazılmaz. Yerleri: `src/ads.config.local.json` ve `ios/AdMob.local.xcconfig` (git dışı). `npm test` bunların git'e girmediğini denetler.
6. Jeton ve booster yalnızca `src/game.js`'teki `ECONOMY` bölümünde değişir. Fiyat, ödül ve hak sayıları `docs/ekonomi-raporu.md`'deki bir seçenek onaylanmadan değiştirilmez.

---

## Adım 0: v11'i depoya al

Depoda şu an v10 var. v11, v10'dan yalnızca ana ekran resmiyle ayrılıyor (yeni bulutlu sahne, 1476×2048).

- [x] `fit-in-box-v11.html`'i depo köküne kopyala (dosyayı ben vereceğim, iste).
- [x] v11'deki `<img id="homeArt" ... src="data:image/webp;base64,...">` verisini `src/page.html`'deki aynı `src`'nin yerine koy.
- [x] `node tools/build.js && cmp index.html fit-in-box-v11.html`: birebir aynı olmalı. Sonra `fit-in-box-v11.html`'i sil ve commit at.

---

## Adım 1: Capacitor entegrasyonu ve native altyapı

**Prompt:** Proje klasöründeyim. Bu projeyi iOS ve Android için native bir mobil uygulamaya dönüştürmek istiyorum. Lütfen projeye Capacitor entegre et.
1. Gerekli npm paketlerini yükle (`@capacitor/core`, `@capacitor/cli`, `@capacitor/ios`).
2. Capacitor'ı yapılandır (`capacitor.config.json`).
3. Web varlıklarını build alacak veya doğrudan `www` klasörüne yönlendirecek şekilde ayarla.
4. iOS platformunu ekle (`npx cap add ios`).
5. Bana bu adımları sırasıyla uygulat ve terminalde yapmam gereken komutları göster.

**Ek gereksinimler (eksikti):**
- [x] **1a. Çevrimdışı `www/` (Capacitor'dan önce):** Mağaza uygulaması internetsiz açılmalı.
  - three.js ve GSAP'i npm'den **aynı sürümlerle** al (`three@0.128.0`, `gsap@3.12.5`) ve `vendor/` klasörüne koy. Three.js sürümünü değiştirme.
  - Fontları woff2 olarak `vendor/fonts/` klasörüne indir (OFL lisans dosyalarıyla) ve yerel `@font-face` tanımları yaz. Bungee ve Fredoka'da Türkçe karakterleri (ı, ğ, ş, İ) kontrol et.
  - `node tools/build.js --target app` hedefini ekle: `www/index.html`'i yerel `vendor/` yollarıyla üretsin ve `vendor/`'u `www/` içine kopyalasın. **Parametresiz build bugünkü `index.html`'i bayt bayt aynı üretmeye devam etsin.**
  - `www/` klasörünü `.gitignore`'a ekle.
- [ ] **1b. Android de istendi (SONRAYA BIRAKILDI, kullanıcı kararı):** `@capacitor/android` kur, `npx cap add android` çalıştır. Android Studio ve JDK gerekir; kurulu değilse bana söyle.
- [x] `package.json` script'leri (`android` Android ile birlikte eklenecek):
  - `build:app` → `node tools/build.js --target app && npx cap sync`
  - `ios` → `npm run build:app && npx cap open ios`
  - `android` → `npm run build:app && npx cap open android`
- [x] `capacitor.config.json`:
  - `appId`: `com.ergogames.fitinbox` (kullanıcı kararı). Mağazaya çıktıktan sonra değiştirilemez.
  - `appName`: `Fit in Box` (kullanıcı kararı).
  - `webDir: "www"`, `backgroundColor: "#130B43"` (açılışta beyaz flaş olmasın).
  - `ios.contentInset: "never"`, `ios.scrollEnabled: false` (WKWebView'in esnemesini kapatır).
- [x] `ios/` (Android sonra) ve `android/` klasörleri **commit edilir** (Capacitor native projeleri kaynak koddur). Yalnızca build çıktıları ignore edilir: `ios/App/Pods`, `android/.gradle`, `android/app/build` vb.

**Benim çalıştıracağım komutlar (Claude listelesin):** `npm install`, `npm run build:app`, `npx cap open ios` (Xcode açılır), `npx cap open android`.

**Kabul:** Oyun iOS simülatöründe ve Android emülatöründe internet kapalıyken açılıyor; beyaz flaş, esneme ve yakınlaşma yok.

---

## Adım 2: Haptic feedback (titreşim)

**Prompt:** iOS cihazlarda `navigator.vibrate` çalışmadığı için ASMR hissini ve oyun içi dokunma geri bildirimlerini kaybetmeyelim. Lütfen projeye Capacitor Haptics eklentisini (`@capacitor/haptics`) kur. Mevcut kodundaki `haptic()` fonksiyonunu, Capacitor Haptics API'sini (hafif, orta, sert vuruşlar olacak şekilde) kullanacak ve web tarayıcısında çalışırken güvenli bir şekilde fallback (tarayıcı titreşimine) yapacak şekilde güncelle.

**Ek gereksinimler:**
- [x] `haptic(ms | ms[])` imzası korunsun, çağıran yerler değişmesin. Eşleme:
  - ≤ 10 ms → `impact({ style: 'LIGHT' })`
  - 11–20 ms → `MEDIUM`
  - > 20 ms → `HEAVY`
  - Dizi (ret/hata deseni, ör. `[8, 40, 8]`) → `notification({ type: 'WARNING' })`
  - Kazanma anı → `notification({ type: 'SUCCESS' })`
- [x] `pj-muted` açıkken ya da ayarlarda "Titreşim" kapalıyken titreşim yok. Ayarlara ayrı bir Titreşim anahtarı ekle (`pj-haptics`).
- [x] Çok sık tetiklenen yerlere (sürükleme sırasında her hücre geçişi) 40 ms'lik bir kısıtlama (throttle) koy; cihazda "vızıltı" hissi olmasın.
- [x] **(Eksikti) Kalıcı kayıt:** iOS depolama baskısında WKWebView `localStorage`'ını silebilir. `@capacitor/preferences` kur.
  - Açılışta `pj-*` anahtarlarını Preferences'tan `localStorage`'a geri yükle, sonra oyunu başlat.
  - Her `setItem('pj-…')` noktasını tek bir `store.set()` yardımcısına topla; bu yardımcı her ikisine de yazsın.
- [x] **(Eksikti) Uygulama yaşam döngüsü (Android geri tuşu Android ile birlikte, SONRAYA BIRAKILDI):** `@capacitor/app` ile `appStateChange` dinle. Arka plana geçince `openPause()` çağır ve WebAudio'yu `suspend()` et; geri gelince `resume()` et. Android'de geri tuşu (`backButton`) önce açık modali kapatsın, oyundaysa duraklatsın, ana ekrandaysa uygulamadan çıkış onayı sorsun.
- [x] **(Eksikti) Dokunma davranışı:** `src/page.html`'e `-webkit-touch-callout: none; user-select: none; -webkit-tap-highlight-color: transparent;` ekle. Native build'de `?level=` ve `hot` gibi debug parametrelerini kapat.

**Kabul:** Gerçek iPhone'da ve Android cihazda farklı şiddette titreşimler hissediliyor; web'de hata yok; uygulama kapatılıp açılınca ilerleme korunuyor; arka plana atınca ses kesiliyor.

---

## Adım 3: Analitik ve rewarded ad (ödüllü reklam) kancaları

**Prompt:** Oyunu monetize etmek ve oyuncu davranışlarını ölçmek için altyapı kuralım.
1. `loadLevel`, `winSequence`, `openFail` ve booster kullanım yerlerine basit bir analitik event tetikleyicisi (`trackEvent(eventName, data)`) ekle.
2. `offerBoost` ve `failOv` (Out of Space) ekranlarına oyuncunun jetonu bittiğinde "Reklam İzle Kazan" (Rewarded Video) akışını simüle eden bir buton ve `watchRewardedAd()` fonksiyonu entegre et.

**Ek gereksinimler:**
- [x] **Adaptör yapısı (farklı biçimde):** İki ayrı modül oldu: `src/analytics.js` (`trackEvent`, `window.PJA`) ve `src/ads.js` (`Ads.showRewarded`, `watchRewardedAd`'in yerine). Sahte reklam katmanı yazılmadı, doğrudan gerçek SDK bağlandı (Adım 3b). Plandaki ilk hali:
  - `trackEvent` → konsola yazar ve son 200 olayı bellekte tutar.
  - `watchRewardedAd` → 2–3 sn'lik sahte bir "reklam" katmanı gösterir, `Promise<{rewarded: boolean}>` döner.
  - Gerçek SDK sonradan bu iki fonksiyonun içine takılacak.
- [x] **Olay listesi** (booster kullanım yeri artık `useBooster`; `source` değerleri `free`, `owned`, `ad`; `ad_complete` yerine `ad_completed`; `tab_open` yerine `screen_view`):
  - `level_start {level, tier, grid, gaps}`
  - `level_win {level, timeSec, moves, stars, boostersUsed}`
  - `level_fail {level, reason, timeSec, moves}`
  - `booster_use {kind, level, source: 'free'|'coins'|'ad'}`
  - `booster_buy {kind, price}`
  - `ad_offer {placement}`, `ad_complete {placement, rewarded}`
  - `chest_open`, `tab_open {tab}`
- [x] **Ödül kuralları:**
  - `offerBoost(k)`: jeton yetmiyorsa "Reklam izle: +1 {booster}" butonu.
  - `#failOv`: "Reklam izle: son hamleyi geri al" butonu (bedava 1 Geri Al). Bölüm denemesi başına en fazla 1 kez; yalnızca geri alma hakkı kalmadığında.
  - Ödül yalnızca `rewarded: true` dönerse verilir.
  - Günlük üst sınır 10 (`pj-ads` anahtarında gün ve sayaç tutulur).
  - Bölüm 1–5'te reklam teklifi yok.
- [x] **(Eksikti) Gerçek SDK'ya geçiş ayrı bir adım:** Adım 3b olarak yapıldı; aşağıdakiler `docs/monetization-todo.md`'de. Plandaki ilk hali: Bu adımda gerçek reklam ya da analitik SDK'sı **eklenmeyecek**. Eklendiğinde (örn. AdMob için `@capacitor-community/admob`, Firebase Analytics) şunlar zorunlu hale gelir. Hepsini `docs/monetization-todo.md` dosyasına not et:
  - iOS: App Tracking Transparency izni (`NSUserTrackingUsageDescription`), Info.plist'te `SKAdNetworkItems`, SDK'ların privacy manifestleri.
  - AB/Türkiye için onay ekranı (Google UMP / GDPR, KVKK).
  - App Store "App Privacy" ve Google Play "Data safety" yanıtları değişir.
  - Mağaza kaydında "Contains Ads" / "Reklam içerir" işaretlenir.
  - Gerçek parayla jeton satışı yapılacaksa iOS'ta **StoreKit IAP**, Android'de **Google Play Billing** zorunlu.

**Kabul:** Olaylar konsolda doğru verilerle görünüyor; sahte reklam akışı ödülü doğru veriyor; günlük sınır ve bölüm 1–5 kuralı çalışıyor.

> **Durum:** Testte sağlandı (`npm test`, `[A1]`–`[A11]`): izlenmeden kapatılan reklam ödül vermiyor, günlük sınır ve 1–5 kuralı çalışıyor. Gerçek cihazda ve gerçek SDK ile henüz denenmedi.

---

## Adım 3b: Gerçek reklam SDK'sı (AdMob)

- [x] Eklenti: `@capacitor-community/admob` 8.3.0 (Capacitor 8, SPM, iOS 15). Diğer aday `@capgo/capacitor-admob` idi; `@admob-plus/capacitor` 2024'ten beri alpha.
- [x] `src/ads.js`: `initAds()`, `showRewarded(placement)`, `showInterstitial(placement)`, `adsAvailable()`; web'de ve eklenti yokken güvenli "reklam yok".
- [x] Sıra: onay (UMP) → takip izni (ATT) → SDK → ön yükleme. Ayarlar'da gizlilik seçenekleri satırı.
- [x] `Info.plist`: `GADApplicationIdentifier` (xcconfig'ten), `NSUserTrackingUsageDescription`, `SKAdNetworkItems` (50 kimlik).
- [x] Geçiş reklamı: 3–4 bölümde bir, yalnızca sonuç ekranından sonra, başka bir tam ekran reklamdan en az 2 dakika sonra.
- [x] `docs/monetization-todo.md`
- [x] **Xcode'da derleme ve simülatörde gerçek SDK ile deneme** (13 Kasım; `docs/monetization-todo.md` Bölüm 4)
- [x] Simülatörde bulunan hata düzeltildi: reklam açılınca oyun kendini duraklatıyordu
- [ ] **Gerçek cihazda deneme** (aynı bölümdeki "Cihazda kalanlar")
- [ ] **Gerçek kimlikler ve AdMob konsolu** (kullanıcı; Bölüm 2 ve 3)

**Kabul:** Cihazda test reklamı açılıyor; erken kapatınca ödül gelmiyor; ilk beş bölümde reklam, onay ve izin penceresi yok; uçak modunda oyun açılıyor.

---

## Adım 3c: Ekonomi mimarisi

- [x] Booster kullanımı üç adım, tek işlem: `canUse` → `stockOf` → `useBooster` (harca + uygula). Analitik işlem yazıldıktan sonra ve korumalı.
- [x] İşlem kilidi (`transact`): aynı anda tek işlem; reklam ve satın alma kartı açıkken kilit tutulur; jetonla alımda 350 ms çift dokunuş koruması.
- [x] `pj-save-checksum` ve tip temizliği (`tidySave`). Eski, özetsiz kayıtlar aynen kabul edilir.
- [ ] **KARAR:** Özet tutmazsa ne olsun (`ON_MISMATCH`; şu an `flag`).
- [x] Ekonomi dengesi raporu: `docs/ekonomi-raporu.md`. Hiçbir sayı değişmedi.
- [x] Rapordaki seçeneklerden A + D (13 Kasım): fiyat ve haklar aynı; sandık sonsuz bölümlerin yıldızlarını da sayıyor.
- [ ] **KARAR:** B, C, F (playtest verisi ve IAP ürünleriyle birlikte).

**Kabul:** `npm test`, `[E1]`–`[E5]`.

---

## Adım 3d: Satın alma

- [x] `src/iap.js` ve markette jeton paketleri, Reklamsız oyna, "Satın alımları geri yükle". Yalnızca para almayan test mağazasıyla.
- [x] Önce ödeme, sonra teslim; satın alma kimliği jetonla aynı kayda yazılır (`save.iapSeen`).
- [x] Build koruması: test mağazası gerçek reklam birimleriyle aynı build'e giremez.
- [ ] **KARAR:** Eklenti (`@capgo/native-purchases` ya da `@revenuecat/purchases-capacitor`), ürün kimlikleri, fiyatlar, jeton miktarları (`docs/monetization-todo.md` Bölüm 12).
- [ ] Gerçek StoreKit sürücüsü (kararlardan sonra).

**Kabul (şimdilik):** `npm test`, `[P1]`–`[P3]`. Gerçek kabul: TestFlight'ta sandbox hesabıyla satın alma, geri yükleme ve yarıda kesilen satın almanın teslimi.

---

## Adım 3e: Zorluk eğrisi incelemesi

- [x] Rapor: `docs/zorluk-egrisi-raporu.md`. `tools/simulate.js` ile ölçüldü; oyuncu verisi kullanılmadı.
- [ ] Playtest verisiyle karşılaştırma (kullanıcı; raporun Bölüm 7'si).
- [x] **Öneri A** (13 Kasım, onaylı): `tools/bake.js`'e iki kabul kuralı; 55, 64, 73, 81, 85, 89, 95, 96, 98, 99 tek tek yeniden üretildi, başka bölüm değişmedi; `LEVELS_BAKED_SHA256` güncellendi. Önce/sonra tablosu raporun başında.
- [x] **Öneri C** (13 Kasım): "Yeni: Sabit bölme" yazısı 26'dan 28'e.
- [ ] **KARAR:** Öneri B (7 nefes bölümü: 61, 62, 72, 77, 82, 86, 87; 81 de eklenmeli), D ve E. Playtest verisi gelince.

**Kabul:** Onaylanan bölümler dışında `src/levels.baked.js`'te değişiklik yok; `node tools/simulate.js` yeni bölümlerde beklenen aralığı gösteriyor.

---

## Adım 4: Çoklu dil (TR/EN)

**Prompt:** Oyunun pazarını genişletmek için Türkçe olan tüm arayüz metinlerini, butonları, toast mesajlarını, yardım ekranını ve seviye isimlerini İngilizce ve Türkçe destekleyen basit bir dil sözlüğü (`LANG` objesi) yapısına dönüştür. Cihazın diline (`navigator.language`) göre otomatik veya ayarlardan değiştirilebilir olsun.

**Ek gereksinimler:**
- [ ] `t(key, vars)` yardımcısı: `{n}` gibi yer tutucuları doldursun. Eksik anahtarda Türkçe'ye düşsün ve konsola uyarı yazsın.
- [ ] Statik HTML metinleri (`src/page.html`) için `data-i18n` ve `data-i18n-aria` öznitelikleri kullan. Dil değişince tek bir `applyLang()` hepsini güncellesin. `aria-label`'lar da çevrilsin.
- [ ] **Bölüm giriş metinleri `src/levels.js` içinde (`INTROS`).** Kural 1 gereği `levels.js`'i değiştirmek yerine çeviriyi oyun katmanında, bölüm numarasına göre yap (`LANG.en.intro[n]`).
- [ ] Booster adları, `BOOST_NAME`, Market açıklamaları, kuyruk sayfası, sonuç ve fail ekranları, ayarlar, el ipucu metinleri (`GUIDE`, `GUIDE_OK`), zorluk rozetleri (`ZOR` → `HARD`, `SÜPER ZOR` → `SUPER HARD`, `FERAH` → `EASY`) çevrilsin.
- [ ] Türkçe büyük harf dönüşümü için `toLocaleUpperCase('tr')` kullan; CSS `text-transform: uppercase` "i" harfini "I" yapar, TR'de "İ" olmalı. `<html lang>` aktif dile göre güncellensin.
- [ ] Dil sırası: `pj-lang` kayıtlı tercih → cihaz dili (`navigator.language` "tr" ile başlıyorsa TR) → EN. Ayarlarda TR/EN seçici.
- [ ] İngilizce metinler rozetlere ve butonlara sığıyor mu, telefon genişliğinde (375 px) ekran görüntüsüyle kontrol et.
- [ ] **(Eksikti) Native dil bildirimi:**
  - iOS `Info.plist`: `CFBundleLocalizations` = `[tr, en]`, `CFBundleDevelopmentRegion` = `tr`. Bu olmadan App Store dil listesinde yalnızca tek dil görünür.
  - Android: `res/values/strings.xml` (EN) ve `res/values-tr/strings.xml` (uygulama adı).

**Kabul:** Cihaz dili İngilizceyken oyun İngilizce açılıyor; ayarlardan değiştirince tüm ekranlar anında güncelleniyor; hiçbir yerde çevrilmemiş Türkçe metin kalmıyor.

---

## Adım 5: Xcode build ve App Store hazırlığı

**Prompt:** Capacitor iOS projemiz için Xcode üzerinden App Store'a çıkış hazırlığı yapıyoruz.
1. `Info.plist` dosyasına ekran yönlendirmesi (portrait/yatay kilidi), Status Bar ayarları ve uygulama adı (`Pack Jam: Zero Gap`) için yapılması gerekenleri listele.
2. İkon ve Splash Screen (Açılış ekranı) için Capacitor assets komutunun nasıl kullanılacağını açıkla.
3. Xcode'da projenin imzalanması (Signing & Capabilities) ve test için Simulator'e nasıl çalıştırılacağını adım adım anlat.

> **KARAR, uygulama adı:** Prompt'ta `Pack Jam: Zero Gap` yazıyor, ama oyunun içindeki başlık, ana ekran ve tüm yeni görseller **Fit in Box**. Mağaza adı ile oyun içi ad farklı olursa hem oyuncular için kafa karıştırıcı olur hem de inceleme sorun çıkarabilir. Claude başlamadan önce bana hangisi olacağını sorsun ve seçilen adı `capacitor.config.json`, `Info.plist` (`CFBundleDisplayName`, ana ekranda ≤ 12 karakter iyi görünür), Android `strings.xml` ve oyun içi başlıkta tutarlı yapsın. Mağazada aynı isimli uygulama var mı da kontrol edilmeli.

**Info.plist:**
- [ ] `UISupportedInterfaceOrientations`: yalnızca `UIInterfaceOrientationPortrait`.
- [ ] **KARAR, iPad desteği:** iPad'i desteklemeyeceksek Xcode → General → Supported Destinations'tan iPad'i kaldır. Destekleyeceksek `UISupportedInterfaceOrientations~ipad` (Portrait + PortraitUpsideDown) ve iPad ekran görüntüleri gerekir.
- [ ] `UIStatusBarHidden` = true, `UIViewControllerBasedStatusBarAppearance` = false. Bunun yerine `@capacitor/status-bar` ile çalışma anında da gizlenebilir.
- [ ] `UIRequiresFullScreen` = true (iPad'de bölünmüş ekranı kapatır, yön kilidinin çalışması için gerekir).
- [ ] `CFBundleDisplayName` = seçilen ad.
- [ ] **(Eksikti)** `ITSAppUsesNonExemptEncryption` = false (her yüklemede ihracat uyumluluğu sorusunu atlar).
- [ ] **(Eksikti)** `CFBundleLocalizations` (Adım 4).

**İkon ve açılış ekranı:**
- [ ] `npm i -D @capacitor/assets` kur.
- [ ] `assets/` klasörüne koy:
  - `icon-only.png`: 1024×1024, **saydamlık yok**, köşeler düz
  - Android uyarlanabilir ikon için `icon-foreground.png` ve `icon-background.png`
  - `splash.png` ve `splash-dark.png`: 2732×2732, arka plan `#130B43`
  - Görselleri ben vereceğim. Yoksa ana ekran sahnesinden geçici ikon taslağı üretip bana göster.
- [ ] `npx capacitor-assets generate --ios --android`, ardından `npx cap sync`.
- [x] Splash'tan oyuna geçişte renk sıçraması olmasın: logo ekranı oyun çizildikten sonra solarak kapanıyor, arada boş zemin görünmüyor.

**İmzalama ve simülatör (adım adım anlatılacak):**
- [ ] Apple Developer Program üyeliği (yıllık ücretli) aktif mi? Simülatör için gerekmez; gerçek cihaz testi (ücretsiz hesapla 7 günlük) ve App Store için gerekir.
- [ ] `npx cap open ios` → Xcode'da sol panelde App projesi → TARGETS: App → Signing & Capabilities:
  - "Automatically manage signing" açık
  - Team seç
  - Bundle Identifier = `appId`
- [ ] Üst bardan bir simülatör seç (örn. iPhone 16 Pro) → ▶ Run. Gerçek cihaz için iPhone'u kabloyla bağla, iPhone'da Geliştirici Modu'nu aç, cihazı seç ve ▶.
- [ ] General → Identity: Version `1.0.0`, Build `1`. Her yüklemede Build'i artır.

**(Eksikti) Gizlilik ve gönderim:**
- [ ] `PrivacyInfo.xcprivacy`: `@capacitor/preferences` UserDefaults kullandığı için `NSPrivacyAccessedAPICategoryUserDefaults`, sebep `CA92.1`. AdMob eklendiği için "veri toplama yok, takip yok" artık yazılamaz; toplanan veri ve takip beyanı `docs/monetization-todo.md` Bölüm 6'yla tutarlı olmalı.
- [ ] App Store Connect → App Privacy: AdMob eklendiği için artık "Data Not Collected" **değil**. Doldurulacak tablo `docs/monetization-todo.md` Bölüm 6'da.
- [ ] App Store Connect'te uygulama kaydı: ad, birincil dil, Bundle ID, SKU, kategori (Games → Puzzle), yaş derecelendirmesi anketi (muhtemelen 4+).
- [ ] Ekran görüntüleri: güncel zorunlu boyutları App Store Connect'te doğrula (genelde iPhone 6.9" ve/veya 6.5"; iPad destekleniyorsa 13"). TR ve EN ayrı ayrı.
- [ ] Metinler (TR/EN): alt başlık (≤ 30), anahtar kelimeler (≤ 100), açıklama, "Bu sürümde yenilikler". Taslakları `store/metadata/` altına yaz, bana onaylat.
- [ ] Destek URL'si ve Gizlilik Politikası URL'si zorunlu: `docs/support.md`, `docs/privacy.md` (GitHub Pages ile yayınlanabilir; yayınlamayı bana sor).
- [ ] Product → Archive → Distribute App → App Store Connect → Upload → TestFlight iç testi (gerçek iPhone'da tam oturum) → inceleme notu (İngilizce) → Gönder.
- [ ] **Guideline 4.2 (minimum işlevsellik):** Web sarmalayıcılar reddedilebilir. Çevrimdışı çalışma, native titreşim, kalıcı kayıt ve tarayıcı izi bırakmayan arayüz bu riski azaltır. İnceleme notunda kısaca belirt.

---

## Adım 6 (eksikti): Google Play hazırlığı

Prompt 1'de Android de istendiği için:

- [ ] Android Studio'da `npx cap open android` → emülatörde ve gerçek cihazda test. Geri tuşu davranışı Adım 2'deki gibi olmalı.
- [ ] `android/app/build.gradle`: `applicationId` = `appId`, `versionCode` `1`, `versionName` `1.0.0`. `targetSdkVersion`'ın Play'in güncel zorunlu seviyesinde olduğunu Play Console'da doğrula.
- [ ] Yönü yalnızca dikey yap: `AndroidManifest.xml` → `android:screenOrientation="portrait"`.
- [ ] İmzalama: upload keystore oluştur (`keytool`). **Keystore'u ve şifresini depoya koyma**, güvenli bir yerde yedekle; kaybedilirse güncelleme yayınlanamaz. Play App Signing'i aç.
- [ ] Release AAB: Android Studio → Build → Generate Signed Bundle → Android App Bundle.
- [ ] Play Console:
  - Uygulama kaydı, Data safety formu (şimdilik veri toplanmıyor)
  - İçerik derecelendirme anketi, hedef kitle
  - "Reklam içerir": şimdilik Hayır
  - Mağaza girişi TR/EN ve ekran görüntüleri
- [ ] Yeni kişisel geliştirici hesaplarında üretim öncesi kapalı test zorunluluğu var (belirli sayıda testçi, belirli süre). Güncel şartı Play Console'da doğrula ve takvimi buna göre planla.

---

## Son kontrol listesi (her iki mağaza)

- [ ] İnternet kapalıyken açılıyor ve oynanıyor
- [ ] Dikey kilitli; notch, Home çubuğu ve Android sistem çubukları doğru
- [ ] Beyaz flaş yok; esneme, yakınlaşma ve metin seçimi yok
- [ ] Titreşim native ve ayarlardan kapatılabiliyor; ses ilk dokunuşta açılıyor, arka planda kesiliyor
- [ ] Kayıt, uygulama kapatılıp açılınca korunuyor
- [ ] TR/EN tam; cihaz diline göre açılıyor
- [ ] Reklam: gerçek kimlikler yerel dosyalarda, build çıktısı `reklam: GERÇEK birimler` diyor; onay ve takip izni ekranları çıkıyor; App Privacy ve yaş anketi güncel
- [ ] Satın alma: ya gerçek sürücü bağlı ve sandbox'ta denendi, ya da `src/iap.config.json`'da `"mode": "off"`. Test mağazasıyla yayın build'i alınamaz (build durur)
- [ ] GSAP lisans kararı verildi
- [ ] Uygulama adı mağazada, ana ekranda ve oyun içinde aynı
- [ ] İkon ve açılış ekranı her iki platformda doğru
- [ ] `PrivacyInfo.xcprivacy`, `ITSAppUsesNonExemptEncryption`, Data safety tamam
- [ ] `src/levels.baked.js` değişmedi (`git diff --stat src/levels.baked.js` boş)
