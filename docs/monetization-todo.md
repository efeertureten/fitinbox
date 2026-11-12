# Fit in Box: Reklam ve Gelir, Yapılacaklar

Son güncelleme: 12 Kasım 2026. Kod tarafı hazır ve test modunda çalışıyor. Bu dosya, mağazaya çıkmadan önce **senin** yapman ve karar vermen gerekenleri toplar.

> **Henüz doğrulanmayan:** Bu makinede Xcode kurulu olmadığı için iOS projesi AdMob ile hiç derlenmedi. JS katmanı, eklentinin gerçek Swift kaynağından üretilen köprüyle test edildi; Swift tarafı sahteydi ve hiçbir gerçek reklam istenmedi. İlk gerçek doğrulama Bölüm 4'teki cihaz listesidir.

## 1. Kodda ne var

| Parça | Yer |
| --- | --- |
| AdMob eklentisi | `@capacitor-community/admob` 8.3.0, sürüm sabit. Google Mobile Ads iOS SDK 13.11.0 ve UMP'yi kendisi getirir |
| Adaptör ve kurallar | `src/ads.js` (`window.Ads`). Web'de ve eklenti yokken her çağrı "reklam yok" döner |
| Oyundaki teklifler | `src/game.js`: `renderBuy`, `renderFail`, `watchAd`, `leaveResult` |
| Reklam ayarı | `src/ads.config.json` (depoda, test modu) ve `src/ads.config.local.json` (git'te yok, gerçek kimlikler) |
| iOS | `ios/App/App/Info.plist`, `ios/AdMob.xcconfig`, `ios/AdMob.local.xcconfig` (git'te yok) |

Reklamın göründüğü üç yer:

| Yer | `placement` | Koşul |
| --- | --- | --- |
| Booster satın alma kartı: "Reklam izle: +1 {booster}" | `booster_undo`, `booster_vac`, `booster_shake` | Booster hakkı bitmiş **ve** jeton yetmiyor |
| Out of Space kartı: "Reklam izle: son hamleyi geri al" | `fail_undo` | Geri alma hakkı kalmamış, bölüm denemesi başına bir kez |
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

## 4. Cihazda doğrulanacaklar

Xcode kurulu bir Mac'te, önce test modunda:

```bash
npm install
```

```bash
npm run ios
```

- [ ] Proje derleniyor. İlk derleme Google Mobile Ads paketlerini indirir
- [ ] Uygulama açılışta çökmüyor. Çöküyorsa `GADApplicationIdentifier` boş ya da hatalıdır
- [ ] İlk beş bölümde onay formu, takip izni ve reklam yok
- [ ] 5. bölümü bitirip ana ekrana dönünce takip izni soruluyor
- [ ] 7. bölümde jeton 0 iken booster hakkı bitince "Reklam izle" düğmesi var ve test reklamı açılıyor
- [ ] **Reklamı erken kapatınca booster gelmiyor, kart nedenini yazıyor**
- [ ] Reklamı sonuna kadar izleyince tam +1 booster geliyor
- [ ] Out of Space'te reklamla geri alma çalışıyor, aynı bölümde ikinci kez çıkmıyor
- [ ] Geçiş reklamı yalnızca sonuç ekranından sonra, 3–4 bölümde bir çıkıyor
- [ ] Reklam sırasında oyunun sesi kesiliyor, dönüşte geri geliyor
- [ ] Reklama tıklayıp App Store'a gidince ve geri dönünce oyun bozulmuyor
- [ ] Uçak modunda oyun açılıyor ve oynanıyor, reklam düğmeleri hiç görünmüyor
- [ ] Onay formu: `requestConsentInfo`'ya geçici olarak `debugGeography` vererek AEA'da gibi dene. Ayrıntı: https://developers.google.com/admob/ios/privacy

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
- **Reklamsız satın alım (Faz 3):** `Ads.setNoAds(true)` geçiş reklamını kapatır. Ödüllü reklam isteğe bağlı olduğu için açık kalır.

## 8. Olaylar

| Olay | Ne zaman | Özellikler |
| --- | --- | --- |
| `ad_offer` | Reklam düğmesi kartta göründüğünde, kart açılışı başına bir kez | `placement`, `level` |
| `ad_shown` | Reklam ekrana geldiğinde | `placement`, `format` (`rewarded` / `interstitial`), `level` |
| `ad_completed` | Reklam kapandığında | `placement`, `rewarded` (erken kapatıldıysa `false`), `format`, `level` |
| `ad_failed` | Reklam açılamadığında ya da yüklenemediğinde | `placement` (`preload`, `init` dahil), `reason`, `format`, `level` |
| `ad_daily_cap_hit` | Günlük sınır dolduğu için teklif gösterilemediğinde, günde bir kez | `level` |
| `booster_use` | Reklamla geri almada | `kind: undo`, `source: ad` |

Uygulama build'inde analitik yapılandırması yok: olaylar cihazda kalır (`PJA.events()`). Uygulamada analitik açılacaksa App Privacy yanıtları bir kez daha değişir.

Teklif başına tamamlama oranı için: `ad_completed` içinde `rewarded = true` olanlar / `ad_offer`.

## 9. Açık kararlar

- [ ] **Geçiş reklamı kalsın mı?** Şu an açık ve seyrek. Kapatmak için `interstitialId`'yi boş bırak
- [ ] **Günlük sınır 10 doğru mu?** Ekonomi raporuna bak: reklamla kazanılan booster jeton fiyatlarını etkiler
- [ ] **Çocuklara yönelik mi?** Uygulama Kids kategorisine konmamalı; konursa bu reklam kurulumu uygun olmaz. Çocuklara yönelik sayılacaksa `tagForChildDirectedTreatment` gerekir ve gelir düşer
- [ ] **Bölüm denemesi başına bir reklamla geri alma:** Bölüm yeniden başlatılınca hak yenileniyor. Daha sıkı olması isteniyorsa (bölüm numarası başına bir) söyle
- [ ] **KVKK için onay hedeflemesi** (Bölüm 3)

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
