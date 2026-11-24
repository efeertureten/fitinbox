# Pack Jam: Zero Gap

Color Block Jam / Unblock Me görsel diliyle, oynanışı tersine çevrilmiş 3D mobil bulmaca. Seyahat eşyaları bavulun dört yanındaki bantlarda bekliyor; bandın önündeki eşyayı tutup bavula sürükleyip bırakıyorsun. Bütün bantlar boşalınca bavul kapanır. Bazı bavullarda boşluk hakkın var, **Zero Gap** bavullarında hiç yok.

Oynamak için `index.html` dosyasını tarayıcıda açman yeterli (Three.js r128, GSAP 3.12.5 ve fontlar CDN'den yüklenir). Ana sayfayı atlayıp belirli bir bölümü açmak için: `index.html?level=45`.

## Eşyalar

| | Eşya | Kod | Boyut | Kural |
| --- | --- | --- | --- | --- |
| <img src="assets/items/perfume.webp" width="56"> | Parfüm şişesi | `perfume` | 1×1 | Normal blok. Vakum'un ürettiği joker parfüm (altın renkli) de bir bandın önüne gelir ve boş bir kareye bırakılır. |
| <img src="assets/items/passport.webp" width="56"> | Pasaport cüzdanı | `passport` | 2×1 / 1×2 | Oklu olanlar bavulda sadece ok yönünde kayar. |
| <img src="assets/items/console.webp" width="56"> | El oyun konsolu | `console` | 3×1 / 1×3 | Uzun blok. Oklu olabilir. |
| <img src="assets/items/kit.webp" width="56"> | İlk yardım çantası | `kit` | 2×2 | Standart büyük kare. |
| <img src="assets/items/organizer.webp" width="56"> | Kıyafet organizeri | `organizer` | 3×2 / 2×3 | Büyük hacimli eşya. Oklu olabilir. |
| <img src="assets/items/towel.webp" width="56"> | Kemerli plaj havlusu | `towel` | 1×3 → 1×2 | Duvara ya da sert bir eşyaya itmeye devam edince büzüşür. Havlu havluyu sıkıştırmaz. |
| <img src="assets/items/jewelry.webp" width="56"> <img src="assets/items/lid.webp" width="56"> | Takı kutusu ve şeffaf kapağı | `jewelry`, `lid` | 2×2 | Kutu hiçbir yöne kayamayacak şekilde oturunca bantta bekleyen kapağı kutunun üstüne sürüklenir, kutu kilitlenir. |
| <img src="assets/items/divider.webp" width="56"> | Sabit bölme | `divider` | 1×1 | Hareket etmeyen engel. |

Bavuldaki ve bantlardaki eşyalar bu tasarımlara göre Three.js'te modellenir; yardım ekranında tasarımların kendisi (arka planı silinmiş haliyle) gösterilir.

**Görsel katalog:** Oyundaki bütün görseller (ikonlar, eşya çizimleri, kodla çizilen 3D eşyalar, ana sayfa resmi, splash, uygulama ikonu ve ekranlar) isimleri, nerede göründükleri ve değiştirilecekleri yerle birlikte [`assets/KATALOG.md`](assets/KATALOG.md) ve `assets/katalog.html`'de. Dosyalar `assets/ui`, `assets/3d`, `assets/art` ve `assets/screens` altında; bunlar bakmak ve yerine yenisini hazırlamak için birer kopyadır, oyun onları okumaz. `node tools/build.js --target app && node tools/export_assets.js` hepsini yeniden üretir.

**3D modeller (GLB, oyuncak-parlak set):** Her eşyanın Blender'da modellenmiş hali `assets/3d/<isim>.glb` olarak duruyor, önizlemeleri `assets/3d/preview/` altında. Oyun bunları henüz okumuyor; sahnedeki eşyalar hâlâ `src/game.js`'te kodla çiziliyor. Hepsi aynı kurallarla üretildi (`tools/blender/toy_kit.py`):

- **Ölçü:** 1 birim = 1 ızgara karesi; pivot taban merkezinde (Z=0); eşya X-Y'de karelerinin %92'sini dolduruyor. Uzun kenar X'te, ön yüz oyun kamerasına (+Z) bakıyor.
- **Biçim:** 90 derece keskin kenar yok. Ana gövdelerde 3-4 segmentli Bevel, küçük detaylarda 1-2 segment kullanılıyor; yumuşak gölgelendirme ve 35 derece Smooth by Angle uygulanıyor.
- **Malzeme:** Doku yok, düz renk var. Plastikte pürüzlülük 0.22-0.30 ve clearcoat 0.4; metalde metallic 0.90 ve pürüzlülük 0.18.
- **Bütçe:** Eşya başına 600-1.500 üçgen.
- **Oyundaki renkler:** Renkler oyunun kendi ışığında ayarlandı; Blender önizlemeleri oyundan aydınlık olduğu için biraz açık görünür. Oyun bu dosyaları yüklerken malzemelere [`assets/3d/ingame.json`](assets/3d/ingame.json)'daki ayarları uygulamalı. Ortam yansıması plastikte 0.45, metalde 1.1, camda 1.3 olmalı (glTF bu değeri taşımıyor). three.js r128'de gerçek cam olmadığı için saydam parçalar `opacity = 1 − 0.65 × transmission` ile yarı saydam çizilmeli. Bu ayarlar olmadan renkler soluk görünür.

| Eşya | Izgara | Üçgen |
| --- | --- | --- |
| perfume | 1×1 | 1.412 |
| joker | 1×1 | 1.292 |
| passport | 1×2 | 1.264 |
| console | 1×3 | 1.244 |
| kit | 2×2 | 1.412 |
| organizer | 2×3 | 1.456 |
| towel | 1×3 | 1.476 |
| towel-compressed | 1×2 | 1.396 |
| jewelry | 2×2 | 1.476 |
| lid | 2×2 | 784 |
| divider | 1×1 | 1.300 |

Hepsini Blender 5.3 ile yeniden üretmek için (ölçü, pivot ve üçgen kontrolü dahil; kurala uymayan eşya yazılmaz):

```
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python tools/blender/export_all.py
```

**Tuğla seti (alternatif):** Aynı 11 eşyanın pofuduk, jöle gibi parlak tuğla hali `assets/3d/brick/` altında, önizlemeleri `assets/3d/brick/preview/` klasöründe. Kimlik yok, eşyalar renkten tanınıyor:

| Eşya | Renk | Üçgen |
| --- | --- | --- |
| perfume | pembe | 1.414 |
| joker | altın (cilalı metal) | 1.414 |
| passport | mavi | 1.846 |
| console | sarı | 2.482 |
| kit | kırmızı | 2.534 |
| organizer | yeşil | 3.514 |
| towel, towel-compressed | mor | 2.482 / 1.846 |
| jewelry | turuncu, içi oyuk | 1.668 |
| lid | şeffaf plaka | 2.534 |
| divider | siyah | 1.414 |

- **Gövde:** Üstü hafif kubbeli, yanları ortada şişen bir yastık. Yanların ortası tam %92 çizgisinde, üst ve alt kenarlar 0.018, köşeler 0.02 içeride. Dört dik köşe 0.20 yarıçapla yuvarlanıyor (üstten bakınca yuvarlak köşeli dikdörtgen). Üst ve alt kenarlarda gövde yüksekliğinin %24'ü kadar pah var. İkisi de 5 segmentli, profil 0.5, clamp overlap açık. Kubbe 0.045 yükseliyor.
- **Çıkıntılar:** Her kareye 2×2 düşüyor. Dibi gövdeye yumuşak bir kavisle bağlanıyor ve 0.055 gömülü (yuvarlak kenarda havada kalmasın diye), tepesi çeyrek elips biçiminde kubbeli. Her kıvrım 35°'nin altında kaldığı için gölgede halka izi oluşmuyor.
- **Malzeme:** Bu set için oyuncak setinin malzeme kuralı yerine şu değerler geçerli:
  - roughness 0.15
  - coat 0.9, coat roughness 0.06, coat IOR 1.5
  - subsurface 0.3, scale 0.1, Random Walk, yarıçap eşyanın kendi renginden
  - specular IOR level 0.6, IOR 1.45

  Transmission kullanılmadı: three.js r128 bunu saydamlık olarak çizerdi. Subsurface glTF'e geçmiyor; oyunda parlaklığı clear coat taşıyor.
- **Üçgen bütçesi:** Tek karelik eşyalarda 600-1.500. Her ek kare 500 ekliyor (o karenin 4 çıkıntısı), yani 6 karelik organizer için üst sınır 4.000.

Oyun içi malzeme ayarları oyuncak setiyle aynı (`assets/3d/ingame.json`). Tuğlalar yaklaşık 0.64 yüksekliğinde, bu yüzden oyun kayma oklarını model tepesinin üstüne çizmeli. Kapak, takı kutusunun 0.5 yüksekliğindeki kenarına oturuyor. Canlı Blender'da `import bricks; bricks.showcase()` hepsini koyu bir tahtaya dizer. Yeniden üretmek için:

```
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python tools/blender/bricks.py
```

Tek eşya için `--only kit,lid`, önizlemesiz hızlı çalıştırmak için `--no-render` eklenir (iki betikte de). Aynı betikler Blender MCP eklentisi açıkken (`claude mcp add blender uvx blender-mcp`) canlı Blender penceresinde de çalışır: `import kit; kit.build()`.

### Kontroller

- **Bantlar:** Bavulun dışında, eşya getiren her kenarda (üst, sağ, alt, sol) krem-altın kasalı bir bant var. Bant duvardaki kapı açıklığının tam arkasında durur ve o açıklık kadar geniştir; açıklığın iki yanında altın direkler, içinden bavula uzanan kısa bir mor şerit var. Bandın üstündeki mavi rozet o bantta kaç eşya kaldığını gösterir; sadece öndeki eşya alınabilir. Boşalan bant soluklaşır.
- **Sürükle ve bırak:** Bandın önündeki eşyayı tut ve bavulun üstüne sürükle. Dokunmatik ekranda eşya parmağın biraz üstünde durur. Eşya bandının önündeki **kapıdan girer** ve boş karelerden geçerek (köşe dönerek de) yolu açık her yere gidebilir; eşyaların üstünden atlayamaz, etrafı kapalı bir yere konamaz. Oklu eşya yalnızca ok yönünde ilerler. Eşyayı tutarken gidebileceği kareler hafifçe parlar. Tutulan eşya parmağı yumuşakça takip eder ve hareket yönüne hafifçe eğilir; bavulun içinde kaydırılan eşyalar da öyle. Gidebildiği yerde eşya karelerin üstüne oturur ve kareler yeşil yanar; gidemediği yerde kareler kırmızı yanar ve sebebi yazılır (sığmıyor, yol yok ya da bandın önü kapalı). Bırakınca eşya yerine oturur ve bant sıradakini öne getirir. Gidemediği yere ya da bavul dışına bırakılan eşya bandına geri döner.
- **Banda dokunmak** o bantta kaç eşya kaldığını, öndeki ve arkasındaki eşyayı yazar.
- **Kapak kısayolu:** Kapağı bantta bekleyen takı kutusu oturduysa kutuya dokunmak kapağı getirip takar.
- **El ipuçları:** 1, 2, 4, 21, 36 ve 61. bölümlerde yeni bir mekanik açılınca bavulun üstünde yarı saydam bir el kısa bir gösterim yapar: eşyayı banttan bavula sürükleme (1), eşya kaydırma (2 ve 4), oklu eşyanın yalnızca ok yönünde kayması (21), havlunun duvara itilip büzüşmesi (36) ve şeffaf kapağın takı kutusuna oturması (61). Oyuncu herhangi bir yere dokununca el kaybolur ve 6 saniye hareketsizlikten sonra geri gelir. Gösterilen hamle bir kez yapılınca bir daha çıkmaz. Yardım ekranındaki "El ipuçlarını yeniden göster" düğmesi hepsini sıfırlar.

### Süre limiti

- Her bölümün bir süresi var. Sayaç üst şeritte geri sayar ve **ilk hamlede başlar**: bölüm açılınca tahtaya bakmak süreden yemez. Duraklatma, yardım, satın alma ve Out of Space kartları ile reklamlar açıkken sayaç durur.
- Süre bölümün kendisinden hesaplanır (`src/game.js`: `TIME` ve `timeLimit`): 15 sn, artı bantlardaki her eşya için 5 sn, artı çözümün bırakmalar dışında gerektirdiği her kaydırma için 3 sn. Toplam zorlukla çarpılır (ferah ×1, standart ×1,1, zor ×1,2, süper zor ×1,3) ve 5 saniyeye yuvarlanır. İlk üç bölüme 30 sn, el ipucu olan bölümlere 15 sn eklenir.
- 100 bölümde süreler 50–185 sn arasındadır (ortalama 99 sn). Fazlara göre: 1–15. bölümler 50–95 sn, 16–35. bölümler 60–120 sn, 36–60. bölümler 70–160 sn, 61–85. bölümler 80–160 sn, 86–100. bölümler 90–185 sn. Bu ilk tahmindir; gerçek oyuncu süresiyle (`level_win.time_left`, `level_fail` reason `time`) ayarlanmalı.
- Son 10 saniyede sayaç kırmızıya döner ve her saniye tıklar; son 3 saniyede hafif titreşir. Zaman Dondur düğmesi yerinden oynamadan halka atarak dikkat çeker.
- Son eşya yerine inerken süre biterse eşya inmeyi bitirir ve bavul kapanırsa bölüm kazanılır. Son 10 saniyede kapanan bavul "KIL PAYI!" der.
- Süre bitince elde tutulan eşya geri döner, tahta ve booster'lar kilitlenir, **Time's Up! / Süre Doldu** kartı açılır. Kartta bavulun doluluğu ve bantlarda kalan eşya sayısı yazar. Seçenekler: **+30 sn** (60 jeton), bölüm başına bir kez **Reklam izle: +30 sn** (yalnızca uygulamada) ve baştan başlatma. Ek süre kaldığın yerden devam ettirir.

### Ana sayfa, yıldızlar ve jetonlar

- Oyun **ana sayfada** açılır: sıradaki bavul 3D olarak döner platformda durur, etiketinde bölüm numarası yazar. **Bölüm N** düğmesi sıradaki bölümü başlatır. Oyun içindeki ev düğmesi ana sayfaya döner.
- Alt menü: **Market** (jetonla yedek booster; uygulamada ayrıca jeton paketleri ve Reklamsız oyna), **Ana Sayfa**, **Bölümler** (100 bölümün faz faz haritası, kazanılan yıldızlar, açık bölümler tekrar oynanabilir).
- Bavul kapanınca **yıldız ekranı** gelir. Her hedef bir yıldız: bavulu kapat, Vakum ve Zaman Dondur kullanma, en fazla `ceil(çözüm adımı × 1,1) + 1` hamle. Ekranda süre, doluluk ve kazanılan jeton görünür. Ekrana dokunmak ana sayfaya döner.
- Jeton: bir bölümü ilk bitirişte 10 + yıldız başına 5. Tekrar oynayınca sadece yeni kazanılan yıldız başına 5.
- **Yıldız sandığı:** her 15 yıldızda açılır, 60 jeton ve sırayla bir yedek booster verir. Sonsuz bölümlerin yıldızları da sayılır; haritadaki "X/300" yalnızca 100 bölümlük kampanyayı gösterir.
- Booster bitince düğmesinde **+** görünür. Dokununca jetonla alma penceresi açılır (Geri Al 30, Zaman Dondur 50, Vakum 60). Bölümün kendi hakları bitince yedekler kullanılır.
- İlerleme tarayıcının `localStorage`'ında tutulur (`pj-save-v1`); uygulamada iOS bu depoyu silebileceği için Preferences'a da yazılır ve açılışta geri yüklenir. Ayarlar'dan ses, titreşim, el ipuçları ve ilerlemeyi sıfırlama yönetilir. Bütün anahtarlar aşağıda, [Kayıt anahtarları](#kayıt-anahtarları) bölümünde.

### Booster'lar

| Booster | Etki |
| --- | --- |
| Geri Al | Son hamleyi geri alır. |
| Vakum | Seçilen eşyayı bir boy küçültür; açılan her kare için kuyruğun başına bir joker parfüm ekler. |
| Zaman Dondur | Süreyi 15 saniye durdurur. Sayaç buz mavisine döner ve kalan donma süresi içinde bir şerit olarak azalır. Ekranın kenarları buzlanır, bantlardaki eşyalar sallanmayı bırakır. İlk hamleden önce ve süre zaten donmuşken hak harcanmaz. |

Bölüm başına bedava hak (Geri Al / Vakum / Zaman Dondur): 1–60. bölümlerde 5/2/1, 61–85'te 4/2/1, 86–100'de ve sonsuz bölümlerde 4/1/1. Haklar her bölümde yenilenir; bitince marketten alınan, sandıktan ya da reklamdan gelen yedekler kullanılır. Zaman Dondur, kaldırılan Silkele'nin yerini aldı. Eski kayıtlardaki Silkele yedekleri birebir Zaman Dondur yedeği olur ve kaydın imzası geçerli kalır. Bölüm kitabındaki (`src/levels.js`) Silkele hakkı kullanılmaz; Zaman Dondur'un bedava hakkı `src/game.js`'teki `BOOSTERS.freeze`'dir.

Bir booster kullanımı tek işlemdir (`src/game.js`, `ECONOMY` bölümü): önce tahta izin veriyor mu, sonra hak var mı diye bakılır, ikisi de tamamsa tam bir hak düşer ve etki aynı geçişte uygulanır. Aynı anda tek işlem yürür; reklam ya da satın alma kartı açıkken başka bir alım, harcama ya da ödül işlenmez.

## Esnek doluluk ve boşluk hakkı

Bantlardaki eşyaların toplam alanı sabittir, bu yüzden hedef doluluğun altında kalan kareler oyuncunun harcayabileceği bir **boşluk hakkıdır**. Arayüzdeki sayaç `boş kare − bütün bantlarda kalan eşyaların alanı` ile hesaplanır. Büzüştürülmeyen her havlu hakkından bir kare yer. Boşluklar dağınık kalırsa büyük eşyalar sığmaz; bantların önündeki hiçbir eşya sığmaz ve içeride kıpırdayan eşya kalmazsa "Out of Space!" ekranı gelir.

## 100 bölümlük eğri

Her onluk testere dişi ilerler: **x1–x2 ve x6–x7 ferah**, x3–x4 ve x8–x9 standart, **x5 ZOR**, **x0 SÜPER ZOR (Zero Gap)**. İlk dokuz bölümün hepsi ferahtır.

| Bölüm | Kutu | Boşluk hakkı (kare) | Yeni |
| --- | --- | --- | --- |
| 1–6 | 5×5 | 1–3: 6 · 4–6: 5 | 1: bantlar; 2: kaydırma; 4: el konsolu |
| 7–10 | 6×6 | 7–9: 7 · 10: 4 | 7: kutu büyür |
| 11–35 | 6×6 | ferah 8 · standart 5 · ZOR 2 · SÜPER ZOR 0 | 15: ilk ZOR; 20: ilk Zero Gap; 21: oklu pasaport; 28: ilk sabit bölme; 31: oklu konsol; 35: üç bantlı ZOR |
| 36–60 | 6×7 | ferah 10 · standart 7 · ZOR 3 · SÜPER ZOR 0 | 36: plaj havlusu; 40: iki havlu |
| 61–85 | 7×7 | ferah 12 · standart 9 · ZOR 3 · SÜPER ZOR 0 | 61: takı kutusu ve kapak; 64: organizer; 65: iki kutu |
| 86–100 | 7×8 (90: 7×7) | ferah 14 · standart 10 · ZOR 3 · SÜPER ZOR 0 | Hepsi bir arada; 100: 20 eşyalık kuyruk |

100. bölümden sonra sonsuz bölümler gelir: aynı testere dişi, sabit zorluk (iki havlu, iki kutu, iki bölme), önceden üretilmez. Bölüm başına değerler `levels.json` dosyasında; her bölümün ne kadar affedici olduğunu `node tools/simulate.js` ölçer (bkz. `docs/zorluk-egrisi-raporu.md`). **Not:** `simulate.js` ve o rapor eski kapı kuralıyla ölçer (tek sıra kuyruk, eşya kapıdan girip duvara ya da bir eşyaya kadar kayar). Bantlarda eşya yine kapıdan girer ama köşe dönerek yolu açık her yere gidebilir, yolun istediği yerinde durabilir ve birden çok bandın önü aynı anda seçilebilir; bu yüzden bölümler eskisinden kolaydır. Eğri bantlara göre henüz yeniden ayarlanmadı.

## Çözülebilirlik garantisi

Her bölüm tersine üretilir ve doğrulanır:

1. İmza eşyalar (takı kutuları, organizerler, havlular) yerleştirilir.
2. Planlı boşluklar seçilir: %88 doluluğun üstünde dağınık, altında kümeli. Hiçbir takı kutusunun bir kenarı tamamen boş kalmaz.
3. Kalan alan seyahat eşyalarıyla eksiksiz döşenir.
4. Eşyalar oyunun kendi kurallarıyla kapılardan dışarı çıkarılır.
5. Çıkarma sırasının tersi oyuncunun kuyruğu olur; şeffaf kapaklar, kutunun kalıcı olarak oturduğu ana yerleştirilir.
6. Referans çözüm, gerçek kuyrukla oyun motorundan baştan sona yeniden oynatılır. Geçemeyen bölüm gösterilmez.
7. Oyunda her eşya, referans çözümün onu soktuğu kapının kenarındaki banda konur (kapak, kutusunun bandına). Her bant kuyruğun sırasını korur; çözüm eşyaları kuyruk sırasıyla aldığı için ihtiyaç duyduğu eşya her adımda kendi bandının önündedir ve onun kapıdan düz yolu, üreticinin doğruladığı kapı girişinin ta kendisidir (köşe dönebilmek yalnızca yeni yerler ekler). Bu yüzden referans çözüm bantlardan da oynanır, bölüm çözülebilir kalır; test bunu 100 bölümün hepsinde denetler. Hiç eşya almayan kenarda bant yoktur, o duvar kapalıdır.

## Geliştirme

```
src/engine.js         kurallar ve tersine üretici
src/levels.js         100 bölümlük eğri: designLevel(n)
src/levels.baked.js   üretilmiş {variant, attempt} tablosu (tools/bake.js yazar)
src/game.js           Three.js sahnesi, kontroller, arayüz, ekonomi (jeton ve booster işlemleri), kayıt
src/native.js         Capacitor eklentileri (titreşim, kalıcı kayıt, yaşam döngüsü); web'de güvenli yedek
src/analytics.js      oynayış ölçümü (window.PJA); yapılandırma yalnızca web build'ine girer
src/ads.js            AdMob ödüllü ve geçiş reklamı, onay (UMP), takip izni (ATT), reklam kuralları; web'de kapalı
src/iap.js            satın alma kapısı; bugün arkasında para almayan test mağazası var; web'de kapalı
src/*.config.json     analitik, reklam ve satın alma ayarları (reklam ve satın alma yalnızca uygulama build'ine girer)
src/page.html         HTML ve CSS
src/icons.js          eşya ikonları, yardım ekranı için (tools/make_icons.py yazar)
assets/items/         eşya tasarımlarının arka planı silinmiş halleri (512 px WebP)
tools/bake.js         100 bölümü arar, doğrular, levels.baked.js ve levels.json yazar
tools/simulate.js     her bölümü booster kullanmayan saf oyunculara oynatır; salt okunur, hiçbir şey yazmaz
tools/cutout.py       eşya render'larını turkuaz stüdyo arka planından keser
tools/make_icons.py   kesimleri assets/items ve src/icons.js olarak kaydeder
tools/build.js        hepsini tek dosya index.html olarak birleştirir (--target app: çevrimdışı www/)
tools/blender/        3D eşya setleri: toy_kit.py (stil kuralları), eşya başına bir betik ve export_all.py (oyuncak seti), bricks.py (tuğla seti)
assets/3d/*.glb       Blender'da üretilen eşya modelleri (tuğla seti assets/3d/brick/), önizlemeleri preview/ altında
vendor/               uygulama için yerel kopyalar: three.js r128, GSAP 3.12.5, fontlar (OFL lisanslarıyla)
ios/                  Capacitor Xcode projesi (AdMob dahil; uygulama kimliği ios/AdMob.xcconfig üzerinden)
tests/run.js          uçtan uca test: uygulama paketi ve web build'i, WebKit ve Chromium'da
docs/                 playtest ölçüm rehberi, reklam ve satın alma yapılacakları, ekonomi ve zorluk raporları
```

### Reklam ve satın alma (yalnızca uygulama)

Web sürümünde reklam ve satın alma yoktur: `src/ads.js` ve `src/iap.js` orada her çağrıya "yok" der, hiçbir düğme görünmez.

- **Reklam:** `@capacitor-community/admob` 8.3.0. Ödüllü reklam, booster hakkı bitip jeton da yetmeyince ve Out of Space'te geri alma hakkı kalmayınca teklif edilir; ödül yalnızca reklam sonuna kadar izlenirse verilir. Geçiş reklamı yalnızca sonuç ekranından sonra, 3–4 bölümde bir çıkar. İlk beş bölümde reklam, onay formu ve takip izni yoktur; günde en çok 10 ödüllü reklam.
- **Satın alma:** markette jeton paketleri ve Reklamsız oyna. Şu an yalnızca para almayan test mağazasıyla çalışır; gerçek StoreKit sürücüsü eklenti ve ürün kararını bekliyor.
- **Kimlikler depoda değil.** Depodaki ayarlar test modundadır. Gerçek reklam birimleri `src/ads.config.local.json`'a, AdMob uygulama kimliği `ios/AdMob.local.xcconfig`'e yazılır; ikisi de git'e girmez. Test mağazası gerçek reklam birimleriyle aynı build'e giremez (build durur).

Adım adım yapılacaklar ve bekleyen kararlar: [`docs/monetization-todo.md`](docs/monetization-todo.md).

### Kayıt anahtarları

Hepsi `localStorage`'da; uygulamada `store.set()` ile Preferences'a da yazılır ve açılışta geri yüklenir.

| Anahtar | İçerik |
| --- | --- |
| `pj-save-v1` | Ana kayıt: yıldızlar, en iyi hamleler, jeton, yedek boosterlar, sandık, açık bölüm, yazılmış satın alma kimlikleri (`iapSeen`) |
| `pj-save-checksum` | Ana kaydın özeti. Kopya koruması değildir: bozuk ya da elle değiştirilmiş kaydı fark etmek içindir (`ON_MISMATCH`, `src/game.js`) |
| `pj-ads` | Günün ödüllü reklam sayısı ve geçiş reklamı aralığı (`day`, `rewarded`, `since`, `inters`) |
| `pj-iap` | Reklamsız oyna hakkı ve ödenip henüz kayda yazılmamış satın almalar. "İlerlemeyi sıfırla" bunu silmez |
| `pj-iap-test-account` | Yalnızca test mağazası: bir mağaza hesabının kalıcı ürünlerini taklit eder |
| `pj-level` | Son oynanan bölüm; ana kayıt okunamazsa ilerlemeyi kurtarır |
| `pj-muted`, `pj-haptics` | Ses ve titreşim ayarı |
| `pj-seen-help`, `pj-tut-*` | Yardım ekranı ve el ipuçlarının görülme durumu |
| `pj-tester`, `pj-analytics-seen`, `pj-analytics-off` | Web playtest'i: test eden adı, bilgilendirme ve ölçümü kapatma |

### iOS uygulaması

Uygulama web sürümüyle aynı sayfadır; yalnızca CDN adresleri yerel `vendor/` yollarıyla değişir, böylece internetsiz açılır. Parametresiz `node tools/build.js` web için `index.html`'i aynen üretmeye devam eder.

```
npm install
npm run build:app     # www/ üretir ve ios/ projesine kopyalar
npm run ios           # üstüne Xcode'u açar (yalnızca macOS)
```

`vendor/three.min.js` ve `vendor/gsap.min.js` aynı sürümlü npm paketlerinden, fontlar Google Fonts'tan (yalnızca latin ve latin-ext) alındı. Sürümü değiştirme: oyun bu sürümlerle test edildi.

### Test

```
npm run test:setup    # ilk seferde: WebKit ve Chromium'u indirir
npm test              # iki build'i üretir, iki motorda uçtan uca dener (birkaç dakika)
```

Test, iOS'un gerçek JS köprüsünü (`native-bridge.js`) kullanır, yalnızca altındaki Swift katmanını taklit eder (AdMob dahil: hiçbir reklam istenmez, hiçbir satın alma yapılmaz). Reklam ödül kuralı, günlük sınır, booster işlem kilidi, kayıt özeti ve satın almanın tam bir kez teslim edilmesi de burada denenir. Xcode derlemesinin, gerçek eklentilerin ve cihaz denemesinin yerine geçmez. Ekran görüntüleri `tests/output/` altına yazılır. `src/levels.baked.js` değişirse test kalır: bölümleri bilerek yeniden ürettiysen `tests/run.js`'teki özeti güncelle.

Yeni bir eşya görseli geldiğinde (dosya adları `perfume`, `passport`, `console`, `kit`, `organizer`, `towel`, `jewelry`, `divider`; `.jpg`; takı kutusu görseli kapağı da içerir):

```
python3 tools/cutout.py <tasarim_klasoru> <kesim_klasoru>
python3 tools/make_icons.py <kesim_klasoru>
node tools/build.js
```

`src/levels.js` dosyasında bir değeri değiştirdikten sonra:

```
node tools/bake.js 81 81  # yalnızca değiştirmek istediğin bölüm, birer birer
node tools/build.js
```

Tüm kitabı ya da bir aralığı yeniden üretmek, dokunmak istemediğin bölümleri de değiştirebilir. Bake iki kabul kuralı uygular: referans çözüm kuyruğun 3 katından uzun olmaz, ferah ve standart bölümlerde ilk şeffaf kapak kuyruğun ilk %40'ında gelmez. Onaylı bake `tests/run.js`'te özetiyle sabitlenir; bölümleri bilerek yeniden ürettiysen oradaki `LEVELS_BAKED_SHA256`'yı güncelle.

Önceden üretim sayesinde her bölüm oyunda 10 ms'nin altında açılır.
