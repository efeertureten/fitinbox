# Görsel katalog

Oyundaki bütün görseller, isimleri ve nereden geldikleri. `node tools/export_assets.js` ile yeniden üretilir (önce `node tools/build.js --target app`).

Bu klasördeki dosyalar bir kopyadır: oyun `assets/items` dışında buradan okumaz. Bir görseli değiştirmek için “Kaynak” sütunundaki yeri değiştir.

Yazı tipleri: Bungee (başlıklar, sayılar) ve Fredoka (metin), vendor/fonts.

## Resimler (raster)

Oyuna resim dosyası olarak giren görseller.

| Görsel | İsim | Dosya | Nerede görünüyor | Kaynak |
| --- | --- | --- | --- | --- |
| <img src="art/home-art.webp" width="72"> | Ana sayfa resmi (karakterler ve bavul) | `art/home-art.webp` | Ana sayfa arka planı (1088×1456) | src/page.html #homeArt (base64 gömülü) |
| <img src="art/splash.png" width="72"> | Açılış ekranı (splash) | `art/splash.png` | iOS açılışı (2732×2732) | ios/App/App/Assets.xcassets/Splash.imageset (aynı resmin 3 kopyası) |
| <img src="art/app-icon.png" width="72"> | Uygulama ikonu | `art/app-icon.png` | iPhone ana ekranı, App Store (1024×1024) | ios/App/App/Assets.xcassets/AppIcon.appiconset |

## Eşya çizimleri (2D)

Nasıl Oynanır ekranında görünür. 3D eşyalar bu çizimlere bakılarak kodla modellendi. Değiştirmek için: 512 px şeffaf PNG’leri tools/make_icons.py ile işle (assets/items ve src/icons.js birlikte güncellenir).

| Görsel | İsim | Dosya | Nerede görünüyor | Kaynak |
| --- | --- | --- | --- | --- |
| <img src="items/perfume.webp" width="72"> | Parfüm | `items/perfume.webp` | Nasıl Oynanır ekranı | assets/items + src/icons.js (tools/make_icons.py) |
| <img src="items/passport.webp" width="72"> | Pasaport | `items/passport.webp` | Nasıl Oynanır ekranı | assets/items + src/icons.js (tools/make_icons.py) |
| <img src="items/console.webp" width="72"> | El konsolu | `items/console.webp` | Nasıl Oynanır ekranı | assets/items + src/icons.js (tools/make_icons.py) |
| <img src="items/kit.webp" width="72"> | İlk yardım çantası | `items/kit.webp` | Nasıl Oynanır ekranı | assets/items + src/icons.js (tools/make_icons.py) |
| <img src="items/organizer.webp" width="72"> | Organizer | `items/organizer.webp` | Nasıl Oynanır ekranı | assets/items + src/icons.js (tools/make_icons.py) |
| <img src="items/towel.webp" width="72"> | Plaj havlusu | `items/towel.webp` | Nasıl Oynanır ekranı | assets/items + src/icons.js (tools/make_icons.py) |
| <img src="items/jewelry.webp" width="72"> | Takı kutusu | `items/jewelry.webp` | Nasıl Oynanır ekranı | assets/items + src/icons.js (tools/make_icons.py) |
| <img src="items/lid.webp" width="72"> | Şeffaf kapak | `items/lid.webp` | Nasıl Oynanır ekranı | assets/items + src/icons.js (tools/make_icons.py) |
| <img src="items/divider.webp" width="72"> | Sabit bölme | `items/divider.webp` | Nasıl Oynanır ekranı | assets/items + src/icons.js (tools/make_icons.py) |

## 3D eşyalar ve sahne (kodla çizilir)

Bunlar resim değil, src/game.js’te Three.js ile çiziliyor; burada oyunun kendi sahnesinden çekilmiş görüntüleri var. Değiştirmek için ya o fonksiyonların kodu değişir ya da eşyalar resim/3D model dosyası kullanacak şekilde yeniden yazılır.

| Görsel | İsim | Dosya | Nerede görünüyor | Kaynak |
| --- | --- | --- | --- | --- |
| <img src="3d/perfume.png" width="72"> | Parfüm 1×1 | `3d/perfume.png` | Bavul ve bantlar | src/game.js buildPerfume |
| <img src="3d/joker.png" width="72"> | Joker parfüm 1×1 (Vakum verir) | `3d/joker.png` | Bavul ve bantlar | src/game.js buildPerfume(joker) |
| <img src="3d/passport.png" width="72"> | Pasaport 1×2 | `3d/passport.png` | Bavul ve bantlar | src/game.js buildPassport |
| <img src="3d/passport-arrow.png" width="72"> | Oklu pasaport (yalnızca ok yönünde kayar) | `3d/passport-arrow.png` | Bavul ve bantlar | src/game.js buildPassport + arrowGeo |
| <img src="3d/console.png" width="72"> | El konsolu 1×3 | `3d/console.png` | Bavul ve bantlar | src/game.js buildConsole |
| <img src="3d/kit.png" width="72"> | İlk yardım çantası 2×2 | `3d/kit.png` | Bavul ve bantlar | src/game.js buildKit |
| <img src="3d/organizer.png" width="72"> | Organizer 2×3 | `3d/organizer.png` | Bavul ve bantlar | src/game.js buildOrganizer |
| <img src="3d/towel.png" width="72"> | Plaj havlusu 1×3 | `3d/towel.png` | Bavul ve bantlar | src/game.js buildTowel |
| <img src="3d/towel-compressed.png" width="72"> | Büzüşmüş havlu 1×2 | `3d/towel-compressed.png` | Bavul ve bantlar | src/game.js buildTowel(compressed) |
| <img src="3d/jewelry.png" width="72"> | Takı kutusu 2×2 (açık) | `3d/jewelry.png` | Bavul ve bantlar | src/game.js buildJewelry |
| <img src="3d/jewelry-lid.png" width="72"> | Takı kutusu, şeffaf kapağı takılı | `3d/jewelry-lid.png` | Bavul ve bantlar | src/game.js buildJewelry(capped) + buildLidGroup |
| <img src="3d/divider.png" width="72"> | Sabit bölme 1×1 | `3d/divider.png` | Bavul ve bantlar | src/game.js buildDivider |
| <img src="3d/suitcase-conveyors.png" width="72"> | Boş bavul ve bantlar | `3d/suitcase-conveyors.png` | Oyun sahnesi | src/game.js buildSuitcase, buildConveyor |
| <img src="3d/board-level.png" width="72"> | Dolu sahne (86. bölüm başlangıcı) | `3d/board-level.png` | Oyun sahnesi | src/game.js |
| <img src="3d/suitcase-closed.png" width="72"> | Kapanmış bavul (kazanınca cam kapak ve fermuar) | `3d/suitcase-closed.png` | Kazanma animasyonu | src/game.js buildLid, buildZipper |

## İkonlar: Booster düğmeleri

| Görsel | İsim | Dosya | Nerede görünüyor | Kaynak |
| --- | --- | --- | --- | --- |
| <img src="ui/booster-undo.png" width="72"> | Geri Al | `ui/booster-undo.svg (+ .png)` | Alt şerit, market, satın alma kartı | src/page.html #bUndo (satır içi SVG) |
| <img src="ui/booster-vacuum.png" width="72"> | Vakum (süpürge) | `ui/booster-vacuum.svg (+ .png)` | Alt şerit, market, satın alma kartı | src/page.html #bVac (satır içi SVG) |
| <img src="ui/booster-freeze.png" width="72"> | Zaman Dondur (buzlu kronometre) | `ui/booster-freeze.svg (+ .png)` | Alt şerit, market, satın alma kartı | src/page.html #bFreeze (satır içi SVG, q7Ice gradyanları) |

## İkonlar: Oyun üst şeridi

| Görsel | İsim | Dosya | Nerede görünüyor | Kaynak |
| --- | --- | --- | --- | --- |
| <img src="ui/coin-glow.png" width="72"> | Jeton (parlak) | `ui/coin-glow.svg (+ .png)` | Oyun içi jeton kapsülü, ödüller, jeton paketleri | src/hud-icons.js Q7.coin(true) |
| <img src="ui/coin-plain.png" width="72"> | Jeton (sade) | `ui/coin-plain.svg (+ .png)` | Düğmelerdeki fiyatlar (+30 sn, satın al), market | src/hud-icons.js Q7.coin(false) |
| <img src="ui/hud-restart.png" width="72"> | Yeniden başlat | `ui/hud-restart.svg (+ .png)` | Sol üst mor düğme | src/page.html #btnRestart |
| <img src="ui/hud-pause.png" width="72"> | Duraklat | `ui/hud-pause.svg (+ .png)` | Sağ üst mor düğme | src/page.html #btnPause |
| <img src="ui/hud-clock.png" width="72"> | Saat (sayaç) | `ui/hud-clock.svg (+ .png)` | Süre kapsülü | src/page.html .clock-ico |
| <img src="ui/hud-frost.png" width="72"> | Kar tanesi (donmuş sayaç) | `ui/hud-frost.svg (+ .png)` | Zaman Dondur açıkken süre kapsülü | src/page.html .frost-ico |
| <img src="ui/tier-flame.png" width="72"> | Alev (ZOR rozeti) | `ui/tier-flame.svg (+ .png)` | ZOR bölüm rozeti | src/hud-icons.js Q7.flame |
| <img src="ui/tier-skull.png" width="72"> | Kurukafa (SÜPER ZOR rozeti) | `ui/tier-skull.svg (+ .png)` | SÜPER ZOR rozeti, rehber satırı | src/hud-icons.js Q7.skull |

## İkonlar: Rehber satırı ikonları

| Görsel | İsim | Dosya | Nerede görünüyor | Kaynak |
| --- | --- | --- | --- | --- |
| <img src="ui/guide-bulb.png" width="72"> | Ampul (ipucu) | `ui/guide-bulb.svg (+ .png)` | Rehber satırında bilgi mesajları | src/hud-icons.js Q7.bulb |
| <img src="ui/guide-check.png" width="72"> | Onay (başarı) | `ui/guide-check.svg (+ .png)` | Rehber satırında başarı mesajları | src/hud-icons.js Q7.check |
| <img src="ui/guide-alert.png" width="72"> | Uyarı | `ui/guide-alert.svg (+ .png)` | Rehber satırında uyarılar | src/hud-icons.js Q7.alert |
| <img src="ui/guide-alert-flame.png" width="72"> | Alevli uyarı (zor bölüm) | `ui/guide-alert-flame.svg (+ .png)` | Zor bölüm açılış mesajı | src/hud-icons.js Q7.alertFlame |
| <img src="ui/guide-hand.png" width="72"> | El (öğretici mesajı) | `ui/guide-hand.svg (+ .png)` | El ipucu mesajları | src/hud-icons.js Q7.hand |
| <img src="ui/tutorial-hand.png" width="72"> | Öğretici el (bavul üstünde) | `ui/tutorial-hand.svg (+ .png)` | El ipuçlarında hareket eden el | src/page.html .tut-hand-svg |

## İkonlar: Kartlar ve uyarılar

| Görsel | İsim | Dosya | Nerede görünüyor | Kaynak |
| --- | --- | --- | --- | --- |
| <img src="ui/timeup-alarm.png" width="72"> | Çalar saat (Süre Doldu) | `ui/timeup-alarm.svg (+ .png)` | Süre Doldu kartı | src/page.html #timeOv .tu-clock |
| <img src="ui/ad-play.png" width="72"> | Reklam izle | `ui/ad-play.svg (+ .png)` | Ödüllü reklam düğmeleri | src/game.js AD_ICO |
| <img src="ui/noads.png" width="72"> | Reklamsız oyna | `ui/noads.svg (+ .png)` | Markette Reklamsız oyna | src/game.js NOADS_ICO |
| <img src="ui/frost-flakes.png" width="72"> | Buz efekti kar taneleri | `ui/frost-flakes.svg (+ .png)` | Zaman Dondur açıkken ekran köşeleri | src/page.html #frostFx (CSS içinde data URI) |

## İkonlar: Ana sayfa

| Görsel | İsim | Dosya | Nerede görünüyor | Kaynak |
| --- | --- | --- | --- | --- |
| <img src="ui/home-star.png" width="72"> | Yıldız (toplam yıldız kapsülü) | `ui/home-star.svg (+ .png)` | Ana sayfa sol üst | src/page.html .star-pill |
| <img src="ui/home-coin.png" width="72"> | Jeton (ana sayfa) | `ui/home-coin.svg (+ .png)` | Ana sayfa jeton kapsülü | src/home-icons.js Q8.gcoin(true) |
| <img src="ui/home-plus.png" width="72"> | Jeton + düğmesi | `ui/home-plus.svg (+ .png)` | Ana sayfa jeton kapsülü | src/page.html #hCoinPlus |
| <img src="ui/home-settings.png" width="72"> | Ayarlar dişlisi | `ui/home-settings.svg (+ .png)` | Ana sayfa sağ üst | src/page.html #btnSettings |
| <img src="ui/home-chest.png" width="72"> | Yıldız sandığı | `ui/home-chest.svg (+ .png)` | Ana sayfa sandık kartı | src/home-icons.js Q8.chest |
| <img src="ui/tab-shop.png" width="72"> | Market sekmesi | `ui/tab-shop.svg (+ .png)` | Alt menü | src/page.html .tab[data-tab=shop] |
| <img src="ui/tab-home.png" width="72"> | Ana Sayfa sekmesi | `ui/tab-home.svg (+ .png)` | Alt menü | src/page.html .tab[data-tab=home] |
| <img src="ui/tab-map.png" width="72"> | Bölümler sekmesi | `ui/tab-map.svg (+ .png)` | Alt menü | src/page.html .tab[data-tab=map] |

## İkonlar: Sonuç, harita ve ayarlar

| Görsel | İsim | Dosya | Nerede görünüyor | Kaynak |
| --- | --- | --- | --- | --- |
| <img src="ui/result-star.png" width="72"> | Büyük yıldız | `ui/result-star.svg (+ .png)` | Sonuç ekranındaki üç yıldız | src/game.js bigStarSVG |
| <img src="ui/star-on.png" width="72"> | Küçük yıldız (dolu) | `ui/star-on.svg (+ .png)` | Sonuç hedefleri, harita | src/game.js starSVG(true) |
| <img src="ui/star-off.png" width="72"> | Küçük yıldız (boş) | `ui/star-off.svg (+ .png)` | Sonuç hedefleri, harita | src/game.js starSVG(false) |
| <img src="ui/result-hourglass.png" width="72"> | Kum saati (süre) | `ui/result-hourglass.svg (+ .png)` | Sonuç ekranı | src/page.html .res-time |
| <img src="ui/map-lock.png" width="72"> | Kilit | `ui/map-lock.svg (+ .png)` | Haritada kilitli bölümler | src/game.js LOCK_SVG |
| <img src="ui/set-sound-on.png" width="72"> | Ses açık | `ui/set-sound-on.svg (+ .png)` | Ayarlar | src/game.js SVG.soundOn |
| <img src="ui/set-sound-off.png" width="72"> | Ses kapalı | `ui/set-sound-off.svg (+ .png)` | Ayarlar | src/game.js SVG.soundOff |
| <img src="ui/set-haptics-on.png" width="72"> | Titreşim açık | `ui/set-haptics-on.svg (+ .png)` | Ayarlar | src/game.js SVG.hapticsOn |
| <img src="ui/set-haptics-off.png" width="72"> | Titreşim kapalı | `ui/set-haptics-off.svg (+ .png)` | Ayarlar | src/game.js SVG.hapticsOff |

## Ekranlar (bağlam için)

Düğmeler, kartlar, kapsüller ve mor arka plan dosya değil, src/page.html’deki CSS ile çiziliyor; nasıl göründükleri bu ekranlarda.

| Görsel | İsim | Dosya | Nerede görünüyor | Kaynak |
| --- | --- | --- | --- | --- |
| <img src="screens/home.jpg" width="120"> | Ana sayfa | `screens/home.jpg` | iPhone boyutunda ekran görüntüsü | src/page.html (CSS) + src/game.js |
| <img src="screens/play.jpg" width="120"> | Oyun ekranı (61. bölüm) | `screens/play.jpg` | iPhone boyutunda ekran görüntüsü | src/page.html (CSS) + src/game.js |
| <img src="screens/help.jpg" width="120"> | Nasıl Oynanır | `screens/help.jpg` | iPhone boyutunda ekran görüntüsü | src/page.html (CSS) + src/game.js |
| <img src="screens/shop.jpg" width="120"> | Market | `screens/shop.jpg` | iPhone boyutunda ekran görüntüsü | src/page.html (CSS) + src/game.js |
| <img src="screens/map.jpg" width="120"> | Bölümler haritası | `screens/map.jpg` | iPhone boyutunda ekran görüntüsü | src/page.html (CSS) + src/game.js |
| <img src="screens/timeup.jpg" width="120"> | Süre Doldu kartı | `screens/timeup.jpg` | iPhone boyutunda ekran görüntüsü | src/page.html (CSS) + src/game.js |
| <img src="screens/result.jpg" width="120"> | Sonuç ekranı | `screens/result.jpg` | iPhone boyutunda ekran görüntüsü | src/page.html (CSS) + src/game.js |
