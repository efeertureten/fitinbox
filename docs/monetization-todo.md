# Fit in Box: Reklam, Satın Alma ve Gelir, Yapılacaklar

Son güncelleme: 13 Kasım 2026. Reklam kodu hazır ve test modunda çalışıyor; satın alma yalnızca para almayan test mağazasıyla çalışıyor (Bölüm 12). Bu dosya, mağazaya çıkmadan önce **senin** yapman ve karar vermen gerekenleri toplar.

> **Doğrulama durumu (13 Kasım 2026):** Proje Xcode 26.2 ile ilk kez derlendi ve iPhone 17 Pro simülatöründe (iOS 26.2) gerçek Google Mobile Ads SDK'sı ve Google'ın demo reklamlarıyla denendi. Sonuçlar Bölüm 4'te. Gerçek cihazda ve gerçek reklam birimleriyle henüz denenmedi.
>
> Bu dosyanın ve 12 Kasım commit mesajlarının ilk halinde "bu makinede Xcode kurulu değil" yazıyordu; bu yanlıştı. Xcode kuruluydu, yalnızca `xcode-select` Command Line Tools'u gösteriyordu.

## 1. Kodda ne var

| Parça | Yer |
| --- | --- |
| AdMob eklentisi | `@capacitor-community/admob` 8.3.0, sürüm sabit. Google Mobile Ads iOS SDK 13.11.0 ve UMP'yi kendisi getirir |
| Adaptör ve kurallar | `src/ads.js` (`window.Ads`). Web'de ve eklenti yokken her çağrı "reklam yok" döner |
| Oyundaki teklifler | `src/game.js`: `renderBuy`, `renderFail`, `watchAd`, `leaveResult` |
| Reklam ayarı | `src/ads.config.json` (depoda, test modu) ve `src/ads.config.local.json` (git'te yok, gerçek kimlikler) |
| iOS | `ios/App/App/Info.plist`, `ios/AdMob.xcconfig`, `ios/AdMob.local.xcconfig` (git'te yok) |

Reklamın göründüğü dört yer:

| Yer | `placement` | Koşul |
| --- | --- | --- |
| Booster satın alma kartı: "Reklam izle: +1 {booster}" | `booster_undo`, `booster_vac`, `booster_freeze` | Booster hakkı bitmiş **ve** jeton yetmiyor |
| Out of Space kartı: "Reklam izle: son hamleyi geri al" | `fail_undo` | Geri alma hakkı kalmamış, bölüm denemesi başına bir kez |
| Süre Doldu kartı: "Reklam izle: +30 sn" | `time_extra` | Süre bitmiş, bölüm denemesi başına bir kez (jetonla +30 sn her zaman açık) |
| Geçiş reklamı | `level_end` | Sonuç ekranı geçildikten sonra, sonraki ekrandan önce |

## 2. Kimlikler: test ve gerçek

İki ayrı kimlik var ve ikisi de depoya **girmez**. Karıştırmak en sık yapılan hata: uygulama kimliğinde `~`, reklam birimi kimliğinde `/` bulunur. Build, yanlış türü reddeder.

| Kimlik | Biçim | Nereye yazılır |
| --- | --- | --- |
| Uygulama kimliği (App ID) | `ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY` | `ios/AdMob.local.xcconfig` |
| Ödüllü ve geçiş reklam birimleri | `ca-app-pub-XXXXXXXXXXXXXXXX/ZZZZZZZZZZ` | `src/ads.config.local.json` |

**`ios/AdMob.local.xcconfig`** (yeni dosya, tek satır):

```
ADMOB_APP_ID = ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY
```

**`src/ads.config.local.json`** (yeni dosya; yazdığın alanlar `src/ads.config.json`'ın üstüne biner):

```json
{
  "testing": false,
  "rewardedId": "ca-app-pub-XXXXXXXXXXXXXXXX/1111111111",
  "interstitialId": "ca-app-pub-XXXXXXXXXXXXXXXX/2222222222"
}
```

`interstitialId` boş bırakılırsa geçiş reklamı hiç gösterilmez; yalnızca ödüllü reklam kalır.

Ayar alanları:

| Alan | Anlamı |
| --- | --- |
| `testing: true` | Her istek Google'ın demo birimlerine gider. Kimlik gerekmez, tıklamak serbesttir |
| `testing: false` | Gerçek birimler. `rewardedId` yoksa build durur |
| `testDevices` | Gerçek birimlerle ama **test reklamı** almak istediğin cihazların kimlikleri. Kimlik, ilk reklam isteğinden sonra Xcode konsolunda `To get test ads on this device, set:` satırında yazar |
| `maxAdContentRating` | `General`: yalnızca genel izleyiciye uygun reklamlar. Uygulamanın yaş sınırıyla uyumlu olmalı |

Hangi modda build aldığını çıktıdan görürsün:

```
www/index.html 627.3 KB · reklam: TEST
www/index.html 627.3 KB · reklam: GERÇEK birimler
```

> **Kendi gerçek reklamına asla tıklama.** Google bunu geçersiz trafik sayar ve hesabı kapatabilir. Kendi telefonunda gerçek birimlerle denemek için telefonunu `testDevices`'a ekle.

Arşiv (Product → Archive) öncesi kontrol:
- [ ] `ios/AdMob.local.xcconfig` var ve içindeki kimlik senin
- [ ] `npm run build:app` çıktısı `reklam: GERÇEK birimler` diyor
- [ ] `git status` bu iki yerel dosyayı göstermiyor (`npm test` de bunu denetler)

## 3. AdMob konsolunda yapılacaklar

- [ ] AdMob hesabı ve ödeme bilgileri
- [ ] Uygulamayı ekle (iOS, `com.ergogames.fitinbox`); App ID'yi Bölüm 2'deki dosyaya yaz
- [ ] İki reklam birimi oluştur: **Rewarded** ve **Interstitial**
- [ ] Privacy & messaging → **European regulations** mesajını oluştur ve yayınla. Bu olmadan UMP formu hiç çıkmaz. Ayrıntı: https://support.google.com/admob/answer/10113207
- [ ] **KARAR, KVKK:** Mesajın hangi ülkelerde gösterileceğini seç. Varsayılan AEA, Birleşik Krallık ve İsviçre'dir; Türkiye bu listede değil. Türkiye'de de onay almak istiyorsan hedeflemeyi buna göre ayarla. Bu hukuki bir karar, kod değişikliği gerektirmez
- [ ] İsteğe bağlı: **IDFA explainer** mesajı. Yayınlarsan takip iznini UMP kendisi sorar; oyun, izin zaten yanıtlandıysa tekrar sormaz
- [ ] **app-ads.txt:** App Store kaydındaki geliştirici web sitesinin kökünde yayınlanmalı. Ayrıntı: https://support.google.com/admob/answer/9363762
- [ ] Blocking controls: uygun olmayan reklam kategorilerini kapat

## 4. Simülatörde doğrulananlar ve cihazda kalanlar

### Nasıl çalıştırılır

```bash
npm install
```

```bash
npm run ios
```

`xcode-select` Command Line Tools'u gösteriyorsa komut satırından derleme için ya sistemi bir kez ayarla (şifre ister):

```bash
sudo xcode-select -s /Applications/Xcode.app/Contents/Developer
```

ya da tek komutluk kullan:

```bash
DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer xcodebuild -project ios/App/App.xcodeproj -scheme App -destination 'platform=iOS Simulator,name=iPhone 17 Pro' build
```

### Simülatörde gerçek SDK ile doğrulandı (12–13 Kasım 2026)

- [x] Proje derleniyor: 0 hata. Paketler: Google Mobile Ads 13.11.0, UMP 3.1.0, Capacitor 8.6.0
- [x] `GADApplicationIdentifier` xcconfig'ten hem Debug hem Release'te doğru çözülüyor; 50 SKAdNetwork kimliği pakette
- [x] Uygulama açılışta çökmüyor, ana ekran doğru çiziliyor
- [x] Yeni oyuncuda (1. bölüm) AdMob'a hiç dokunulmuyor: onay formu, takip izni ve reklam yok
- [x] 6. bölümü geçmiş kayıtla ana ekranda önce Google'ın açıklama ekranı ("Our app wants to stay free for you"), ardından takip izni geliyor; izin verilince SDK başlıyor
- [x] Sıra doğru: `requestConsentInfo` → `trackingAuthorizationStatus` → dinleyiciler → `initialize` → iki reklamın ön yüklemesi. **İki test reklamı da yüklendi**
- [x] Booster hakkı bitip jeton yetmeyince "Reklam izle: +1 {booster}" düğmesi çıkıyor ve test reklamı açılıyor
- [x] **Reklam sonuna kadar izlenince tam +1 booster**, jeton değişmiyor, günlük sayaç bugünün tarihiyle artıyor (beş kez denendi)
- [x] Ödül reklam kapanana kadar yazılmıyor: "Ödül verildi" kartında bir saatten uzun açık bırakılan reklamda kayıt değişmedi, kapanınca tam bir kez yazıldı
- [x] Reklam kapandıktan sonra yenisi kendiliğinden yükleniyor
- [x] Uygulama kapatılıp açılınca ilerleme, jeton, yedekler ve reklam sayacı korunuyor
- [x] "Önce tahta, sonra stok": vakumlanacak büyük eşya kalmayınca Vakum teklif açmıyor; ilk hamleden önce ya da süre zaten donmuşken Zaman Dondur hak harcamıyor
- [x] **Temiz kurulumda** (13 Kasım) sıra yine doğru: açıklama ekranı → takip izni penceresi (bizim Türkçe metnimizle) → SDK → iki reklamın yüklenmesi. İzni UMP sorduğu için oyun ikinci kez sormuyor
- [x] **Geçiş reklamı** (13 Kasım): 6. bölüm dokunuşlarla oynanıp kazanıldı. Reklam bölüm boyunca ve kazanma anında açılmadı; sonuç ekranı geçilince açıldı, sayaç sıfırlandı (`since: 0`, `inters: 1`), kapanınca oyun ana ekrana döndü ve yeni geçiş reklamı kendiliğinden yüklendi

**Simülatörde bulunup düzeltilen:** Reklam açılınca oyun kendini duraklatıyordu ("Oyun Duraklatıldı" kartı ödül bildiriminin üstünü kapatıyordu), çünkü iOS tam ekran reklamı "sayfa gizlendi" diye bildiriyor. Artık kendi ödüllü reklamımız açıkken otomatik duraklatma yok; düzeltme simülatörde ve testte doğrulandı.

**Simülatörde üretilemeyen:** Google'ın demo ödüllü reklamında video bitene kadar **kapatma düğmesi yok**. Bu yüzden "reklam erken kapatılırsa ödül yok" dalı gerçek SDK ile denenemedi. Bu dal `npm test` içinde, eklentinin Swift kaynağındaki kuralları izleyen sahte katmanla deneniyor (`[A2]`, `[A8]`, `[A9]`). Gerçek doğrulaması aşağıdaki cihaz listesinde.

### Cihazda kalanlar

- [ ] **Erken kapatılabilen bir reklamda ödül gelmiyor, kart nedenini yazıyor.** Kendi telefonunu `testDevices`'a ekleyip gerçek birimlerle dene; gerçek reklamların çoğu birkaç saniye sonra kapatılabilir
- [ ] Out of Space'te reklamla geri alma çalışıyor, aynı bölümde ikinci kez çıkmıyor (simülatörde denenmedi: önce bölümün beş Geri Al hakkını bitirmek gerekiyor. Reklam ve ödül yolu booster kartıyla aynı `watchAd` / `showRewarded` kodu; o yol gerçek SDK ile doğrulandı, geri alma `npm test`'te deneniyor)
- [ ] Geçiş reklamının aralığı 3–4 bölümde bir (simülatörde bir kez gösterildi; aralık `npm test`'te deneniyor)
- [ ] Reklam sırasında oyunun sesi kesiliyor, dönüşte geri geliyor (simülatörde ses doğrulanamaz)
- [ ] Reklama tıklayıp App Store'a gidince ve geri dönünce oyun bozulmuyor
- [ ] Uçak modunda oyun açılıyor ve oynanıyor, reklam düğmeleri hiç görünmüyor
- [ ] Onay formu: `requestConsentInfo`'ya geçici olarak `debugGeography` vererek AEA'da gibi dene. Ayrıntı: https://developers.google.com/admob/ios/privacy
- [ ] Kendi AdMob kimliğinle açıklama ekranı ve onay formu: Google'ın örnek kimliğinde bir IDFA açıklama mesajı yayınlı olduğu için simülatörde o göründü. Senin kimliğinde ne çıkacağı AdMob'daki mesajlarına bağlı (Bölüm 3)

## 5. iOS tarafı

**Yapılanlar**
- `GADApplicationIdentifier` = `$(ADMOB_APP_ID)`. Depodaki değer Google'ın herkese açık örnek kimliği; gerçek olan yerel xcconfig'ten gelir
- `NSUserTrackingUsageDescription` (Türkçe). Adım 4'te (çoklu dil) İngilizcesi `InfoPlist.strings` ile eklenmeli
- `SKAdNetworkItems`: Google'ın kılavuzundaki 50 kimlik, 12 Kasım 2026 itibarıyla. Eklenti sürümü değişirse listeyi yeniden karşılaştır: https://developers.google.com/admob/ios/quick-start
- Sıra `src/ads.js`'te: onay (UMP) → takip izni (ATT) → SDK → ön yükleme. Onay reklam isteğine izin vermiyorsa SDK hiç başlamaz
- Ayarlar'da "Reklam gizlilik seçenekleri" satırı, UMP gerektirdiğinde görünür

**Kalanlar**
- [ ] `PrivacyInfo.xcprivacy` (planın Adım 5'i): artık "veri toplanmıyor, takip yok" yazılamaz. Google Mobile Ads SDK'sı kendi gizlilik manifestini getirir; uygulamanın manifesti ve App Privacy yanıtları Bölüm 6'daki listeyle tutarlı olmalı
- [ ] İnceleme notuna yaz: takip izni ve reklamlar 6. bölümden itibaren görünür. İncelemeci ilk beş bölümde izin penceresini göremezse soru sorabilir

## 6. App Store Connect

**Reklam beyanı.** App Store'da Google Play'deki gibi ayrı bir "Reklam içerir" kutusu yok. Reklam iki yerde beyan edilir:
- [ ] App Information → **Age Rating** anketindeki reklam sorusuna Evet. Anket 2025'te yenilendi ve 2026'da yeni sorular eklendi; güncel halini konsolda kontrol et
- [ ] **App Privacy** yanıtları (aşağıda)

**App Privacy.** Bugünkü plan "Data Not Collected" diyordu; AdMob ile bu yanlış olur. Google'ın kendi açıklamasına göre SDK şunları toplayabilir (SDK 13.12.0 için yazılmış, bizdeki 13.11.0):

| Veri | App Privacy'deki karşılığı |
| --- | --- |
| Cihaz kimliği (reklam kimliği dahil) | Identifiers → Device ID |
| Görülen reklamlar | Usage Data → Advertising Data |
| Uygulama içi etkileşimler (açılış, video izleme) | Usage Data → Product Interaction |
| Kaba konum (IP'den türetilmiş) | Location → Coarse Location |
| Çökme kayıtları | Diagnostics → Crash Data |
| Performans verisi | Diagnostics → Performance Data |

Amaçlar: Third-Party Advertising ve Analytics. Kimlik ve reklam verisi için "takip amacıyla kullanılıyor" işaretlenmeli. Formu doldururken kaynağı aç, çünkü Google bu sayfayı SDK ile birlikte günceller: https://developers.google.com/admob/ios/privacy/data-disclosure

- [ ] Gizlilik politikası (`docs/privacy.md`, planın Adım 5'i) reklamı, AdMob'u ve takip iznini anlatmalı

## 7. Kurallar ve nereden değişir

Hepsi `src/ads.js`'in başındaki sabitlerde:

| Kural | Sabit | Değer |
| --- | --- | --- |
| Reklamsız ilk bölümler | `MIN_LEVEL` | 6 (1–5'te hiçbir reklam, onay ya da izin penceresi yok) |
| Günlük ödüllü reklam | `DAILY_REWARDED` | 10 |
| Geçiş reklamı aralığı | `INTER_EVERY` | 3 ve 4 bitmiş bölüm, sırayla |
| Tam ekran reklamlar arası en az süre | `INTER_MIN_GAP_MS` | 2 dakika; uygulama açılışından sonra da geçerli |

- **Ödül kuralı:** Ödül yalnızca SDK'nın ödül olayı gelirse verilir. Reklam erken kapatılırsa ödül yok, günlük sayaç da artmaz.
- **Günlük sayaç:** `pj-ads` anahtarında (`day`, `rewarded`, `since`, `inters`). Cihaz saatine göre gece yarısı sıfırlanır. Sunucu olmadığı için saati değiştiren oyuncu sınırı aşabilir; kabul edilen bir açık.
- **Reklamsız oyna:** Satın alındığında `Ads.setNoAds(true)` geçiş reklamını kapatır. Ödüllü reklam isteğe bağlı olduğu için açık kalır (Bölüm 12).

## 8. Olaylar

| Olay | Ne zaman | Özellikler |
| --- | --- | --- |
| `ad_offer` | Reklam düğmesi kartta göründüğünde, kart açılışı başına bir kez | `placement`, `level` |
| `ad_shown` | Reklam ekrana geldiğinde | `placement`, `format` (`rewarded` / `interstitial`), `level` |
| `ad_completed` | Reklam kapandığında | `placement`, `rewarded` (erken kapatıldıysa `false`), `format`, `level` |
| `ad_failed` | Reklam açılamadığında ya da yüklenemediğinde | `placement` (`preload`, `init` dahil), `reason`, `format`, `level` |
| `ad_daily_cap_hit` | Günlük sınır dolduğu için teklif gösterilemediğinde, günde bir kez | `level` |
| `booster_use` | Reklamla geri almada | `kind: undo`, `source: ad` |
| `iap_offer` | Markette satın alma bölümü göründüğünde, market açılışı başına bir kez | `placement` |
| `iap_purchase` | Satın alma mağazada tamamlandığında | `productId`, `price` (mağazanın fiyat metni), `key`, `mode` |
| `iap_restore` | "Satın alımları geri yükle" bittiğinde | `restored` (bulunan ürün sayısı) |
| `save_integrity` | Açılışta kayıt okunamadığında ya da özeti tutmadığında | `state` (`mismatch` / `unreadable`), `policy` |

Uygulama build'inde analitik yapılandırması yok: olaylar cihazda kalır (`PJA.events()`). Uygulamada analitik açılacaksa App Privacy yanıtları bir kez daha değişir.

Teklif başına tamamlama oranı için: `ad_completed` içinde `rewarded = true` olanlar / `ad_offer`.

## 9. Açık kararlar

- [ ] **Geçiş reklamı kalsın mı?** Şu an açık ve seyrek. Kapatmak için `interstitialId`'yi boş bırak
- [ ] **Günlük sınır 10 doğru mu?** Ekonomi raporuna bak: reklamla kazanılan booster jeton fiyatlarını etkiler
- [ ] **Çocuklara yönelik mi?** Uygulama Kids kategorisine konmamalı; konursa bu reklam kurulumu uygun olmaz. Çocuklara yönelik sayılacaksa `tagForChildDirectedTreatment` gerekir ve gelir düşer
- [ ] **Bölüm denemesi başına bir reklamla geri alma:** Bölüm yeniden başlatılınca hak yenileniyor. Daha sıkı olması isteniyorsa (bölüm numarası başına bir) söyle
- [ ] **KVKK için onay hedeflemesi** (Bölüm 3)
- [ ] **Satın alma eklentisi, ürün kimlikleri, fiyatlar ve jeton miktarları** (Bölüm 12)
- [ ] **Kayıt özeti tutmazsa ne olsun?** Şu an `flag`: temizlenmiş kayıtla devam et ve `save_integrity` gönder. Seçenekler `src/game.js`'te `ON_MISMATCH`: `flag`, `ignore`, `reset`. `reset` önermiyorum: kayıt ile özeti iki ayrı yazım olduğu için arada kapanan uygulama da uyuşmazlık gibi görünür ve masum oyuncunun ilerlemesi silinir

## 10. GSAP lisansı

Planın notu burada duruyor, çünkü reklam ve uygulama içi satışla birlikte önemi arttı.

- Depodaki GSAP 3.12.5. Dosya başlığı şartlar için `https://gsap.com/standard-license` adresini gösteriyor; `package.json` lisansı "Standard 'no charge' license" olarak adlandırıyor.
- GSAP, 3.13 sürümüyle (Nisan 2025) ticari kullanım dahil tamamen ücretsiz oldu: https://gsap.com/blog/3-13/ ve https://webflow.com/updates/gsap-becomes-free
- **Doğrulanmayan:** Güncel şartların 3.12.5 gibi eski sürümleri de kapsayıp kapsamadığı. Eski "no charge" lisansı, son kullanıcıdan ücret alınan ürünler için ayrı lisans istiyordu.
- [ ] **KARAR:** Ya güncel lisans metnini okuyup 3.12.5 için de geçerli olduğunu doğrula, ya da GSAP'ı 3.13 veya sonrasına yükselt. Yükseltme `vendor/gsap.min.js`'i ve web'deki CDN adresini değiştirir, ardından tam bir oynanış testi gerekir. Uygulama içi satış açılmadan önce karara bağlanmalı.

## 11. Android / Google Play (sonraya bırakıldı)

- `AndroidManifest.xml`'e `com.google.android.gms.ads.APPLICATION_ID`
- Play Console: "Reklam içerir" → Evet, Data safety formu, reklam kimliği beyanı
- Gerçek parayla satış için Google Play Billing

## 12. Uygulama içi satın alma

### Bugün ne var
- `src/iap.js` (`window.IAP`) ve markette dört ürün: 300, 800 ve 2000 jeton (tüketilir) ile **Reklamsız oyna** (kalıcı). "Satın alımları geri yükle" düğmesi markette.
- Arkasında yalnızca **test mağazası** var: para almaz, App Store'a bağlanmaz ve kartında bunu yazar. Fiyat yerinde `TEST` görünür.
- **Gerçek StoreKit sürücüsü yazılmadı.** Aşağıdaki iki karar bekleniyor: eklenti ve ürünler. Karar gelince yalnızca `src/iap.js` içindeki `testStore` değişir; market, teslim mantığı ve testler aynı kalır.
- Web'de satın alma yok.

### Para güvenliği için kodda duranlar
- **Önce ödeme, sonra teslim.** Mağaza "ödendi" dediği anda satın alma `pj-iap` içinde bekleyenlere yazılır. Oyun jetonu, satın alma kimliğiyle **aynı kayda** yazar (`save.iapSeen`). Uygulama ikisinin arasında kapanırsa hiçbir şey kaybolmaz ve hiçbir şey iki kez verilmez; bekleyenler açılışta teslim edilir.
- Mağaza kartı açıkken işlem kilidi tutulur: ikinci alım, jeton harcaması ya da ödül işlenmez.
- **Build koruması:** test mağazası bedava verdiği için gerçek reklam birimleriyle aynı build'e giremez. `testing: false` iken build şu hatayla durur: `iap: the test store gives purchases away…`. Yayın build'i almak için ya gerçek sürücü bağlanmış olmalı ya da `src/iap.config.json`'da `"mode": "off"` yazmalı (satın alma tümüyle gizlenir).

### KARAR 1: eklenti

İkisi de Capacitor 8, iOS 15 ve Swift Package Manager ile uyumlu (npm paketleri incelendi, kurulmadı).

| | **A) `@capgo/native-purchases` 8.9.10** | **B) `@revenuecat/purchases-capacitor` 14.1.0** |
| --- | --- | --- |
| Nasıl çalışır | Doğrudan StoreKit 2. İşlem imzasını cihazda işletim sistemi doğrular | RevenueCat'in sunucusu makbuzu doğrular, hak sahipliğini tutar |
| Hesap ve anahtar | Gerekmez | RevenueCat hesabı ve SDK anahtarı gerekir (anahtar `src/iap.config.local.json` gibi yerel bir dosyaya) |
| İnternetsiz | Satın alınmış ürünler cihazda bilinir | Hak sahipliği önbellekten okunur |
| Ek veri akışı | Yok: App Privacy yanıtları bu yüzden değişmez | Satın alma geçmişi RevenueCat'e gider: App Privacy'ye "Purchases" eklenir |
| Ücret | Yok | Belirli bir aylık gelire kadar ücretsiz, sonrası gelirden pay. Güncel fiyatına bak |
| Artısı | En az parça, en az bağımlılık | Gelir paneli, iade takibi, ileride Android ile ortak makbuz doğrulama |
| Eksisi | Lisans MPL-2.0; paketin `Package.swift`'i kurulu Xcode SDK'sına bakarak kendini ayarlıyor (alışılmadık) | Üçüncü taraf servise bağımlılık |

`cordova-plugin-purchase` elendi: Cordova eklentisi, bizim SPM tabanlı projede riskli.

**Önerim A.** Oyunun kendi sunucusu yok ve jeton zaten cihazda duruyor; sunucu taraflı makbuz doğrulama burada kopyaya karşı gerçek bir koruma sağlamıyor (jetonu veren yine uygulama). B, gelir panelini ve iade takibini istiyorsan mantıklı. Adaptör tek dosya olduğu için sonradan geçiş de tek dosyalık iş.

### KARAR 2: ürünler

App Store Connect'te senin yapacakların:
- [ ] Agreements, Tax, and Banking → **Paid Apps** sözleşmesi, banka ve vergi bilgileri. Bunlar olmadan ürünler sandbox'ta bile gelmez
- [ ] Dört ürün oluştur. Kimlik önerisi (kimlikler sır değildir, ama oluşturduktan sonra **değiştirilemez**):

| Ürün | Tür | Önerilen kimlik | `iap.config.json` anahtarı |
| --- | --- | --- | --- |
| 300 jeton | Consumable | `com.ergogames.fitinbox.coins.s` | `coins_s` |
| 800 jeton | Consumable | `com.ergogames.fitinbox.coins.m` | `coins_m` |
| 2000 jeton | Consumable | `com.ergogames.fitinbox.coins.l` | `coins_l` |
| Reklamsız oyna | Non-Consumable | `com.ergogames.fitinbox.noads` | `noads` |

- [ ] **Fiyatlar ve jeton miktarları senin kararın.** Miktarlar (`src/iap.js` → `CATALOG`) bir öneri. Ölçü: 300 jeton 10 Geri Al, 2000 jeton 66 Geri Al eder; bir bölüm 15–25 jeton kazandırır (`docs/ekonomi-raporu.md`). Fiyat metni koda yazılmaz, mağazadan gelir
- [ ] Kimlikleri `src/iap.config.json` → `productIds` içine yaz
- [ ] Her ürün için inceleme ekran görüntüsü ve açıklama (TR/EN)

### Sürücü bağlanınca yapılacaklar (benim işim, kararlardan sonra)
- `testStore` yerine seçilen eklentiyi saran sürücü; `Info.plist` ya da proje ayarı gerekiyorsa o
- Tüketilen ürünlerde işlem, jeton yazıldıktan **sonra** kapatılır (`finish`); açılışta kapanmamış işlemler `IAP.deliver` üzerinden teslim edilir. Bunun iskeleti hazır
- Xcode'da yerel deneme için StoreKit yapılandırma dosyası, sonra TestFlight'ta sandbox hesabıyla deneme
- "Ask to Buy" ve yarıda kalan ödeme durumları için bekleme mesajı
- `iap.config.json`'da yeni bir mod (`store`) ve build korumasının buna göre güncellenmesi

### İnceleme için notlar
- "Satın alımları geri yükle" düğmesi kalıcı ürün olduğu için zorunlu; markette var
- Reklamsız oyna yalnızca geçiş reklamını kapatır. Ödüllü reklamlar isteğe bağlı kalır; açıklamada böyle yazılmalı
- "İlerlemeyi sıfırla" satın alınan jetonları da siler ve bunu söyler; Reklamsız oyna kalır
- Bölüm 10'daki GSAP lisans kararı, gerçek satış açılmadan önce verilmeli
