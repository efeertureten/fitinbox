# Fit in Box: Zorluk Eğrisi Raporu

12 Kasım 2026. Bu bir inceleme raporudur.

> **Durum (13 Kasım 2026): Öneri A ve C onaylandı ve uygulandı.** B, D ve E bekliyor. Aşağıdaki bölümler raporun ilk halidir; uygulamanın sonucu hemen burada.

## Uygulama sonucu (13 Kasım 2026)

- **Öneri A:** `tools/bake.js`'e iki kabul kuralı eklendi (referans çözüm kuyruğun 3 katını geçmesin; ferah ve standart bölümlerde ilk kapak kuyruğun ilk %40'ında olmasın). Kuralı bozan bölüm yalnızca kendi varyantı içinde aramayı sürdürüyor, kuralı geçen her bölüm eski bake'ini koruyor.
- Bake **bölüm bölüm** çalıştırıldı (`node tools/bake.js 81 81` gibi). Her çalıştırmadan sonra `src/levels.baked.js`'te ve `levels.json`'da yalnızca hedef bölümün değiştiği denetlendi. Başka hiçbir bölüm değişmedi; artık kuralı bozan bölüm yok.
- **Öneri C:** "Yeni: Sabit bölme" yazısı 26'dan, ilk bölmenin gerçekten çıktığı 28'e taşındı. Bölümler değişmedi.
- `tests/run.js`'teki bake özeti (`LEVELS_BAKED_SHA256`) yeni bake'e sabitlendi.

Dikkatli oyuncunun kazanma oranı ve ortalama ilerleme, önce → sonra (`node tools/simulate.js`):

| Bölüm | Neden | Önce | Sonra |
| --- | --- | --- | --- |
| 55 ZOR | 81 adım (hedef 91) | %6 · ilerleme %78 | **44 adım (hedef 50)** · %12 · %85 |
| 64 Standart | kapak 4/13 | %4 · %28 | kapak 9/14 · %10 · **%64** |
| 73 Standart | kapak 4/14 | %2 · %29 | kapak 11/14 · **%30 · %82** |
| 81 Ferah | kapak 2/13 | %10 · %17 | kapak 8/13 · %14 · **%82** |
| 85 ZOR | 59 adım | %0 · %23 | **32 adım** · %0 · %60 |
| 89 Standart | 192 adım (hedef 213) | %1 · %56 | **47 adım (hedef 53)** · %12 · %82 |
| 95 ZOR | 50 adım | %0 · %53 | 37 adım · %0 · %48 |
| 96 Ferah | kapak 3/13 | %3 · %21 | kapak 13/14 · **%72 · %94** |
| 98 Standart | kapak 2/17 | %0 · %6 | kapak 7/15 · %3 · **%45** |
| 99 Standart | 67 adım | %2 · %66 | **29 adım** · **%49 · %84** |

Notlar:
- 73, 81 ve 89 için seçilen bölüm, Bölüm 5'teki deneme adayından farklı: bake, organizer içermeyen bir denemede (kural `organizer missing`) eskisi gibi sonraki varyanta geçiyor; deneme araması ise aynı varyantta sürüyordu.
- **81 hâlâ zor bir "ferah" bölüm:** kilit açıldı (ilerleme %17 → %82) ama dikkatli oyuncu yine yalnızca %14 kazanıyor. Öneri B'nin kapsamında; B uygulanırsa 81 de listeye girmeli.
- 95 ve 85 ZOR bölümler; saf oyuncunun kazanamaması beklenen durum, değişen yalnızca referans çözüm ve hamle hedefi.

## Yöntem ve sınırı

- **Oyuncu verisi yok.** PostHog'a erişimim yok: depodaki `phc_…` anahtarı yalnızca veri yazar. `docs/playtest-analitik.md` Bölüm 3.1'deki sorguyu çalıştırıp sonucu bu raporla karşılaştırman gerekiyor (Bölüm 7).
- Bunun yerine her bölümü oyunun yaptığı gibi ürettim ve **booster kullanmayan üç saf oyuncuya** 300'er kez oynattım (`tools/simulate.js`, salt okunur):
  - *rastgele:* girebildiği herhangi bir yere koyar
  - *derli toplu:* en çok duvara ya da eşyaya yaslanan yere koyar
  - *dikkatli:* derli toplu, ama sıradaki eşyaya giriş bırakmayan hamleden kaçınır
  - Sıradaki eşya giremiyorsa en fazla 25 rastgele kaydırma dener, sonra pes eder.
- **Bu sayılar bölümleri birbirine göre sıralamak içindir.** Gerçek oyuncu plan yapar ve Geri Al, Vakum ve Zaman Dondur'u vardır (bu rapor süre limitinden önce yazıldı); gerçek kazanma oranları çok daha yüksektir. Aşağıdaki "%" dikkatli oyuncunun kazanma oranıdır; "ilerleme" kuyruğun ortalama yüzde kaçının yerleştirilebildiğidir.

Yeniden üretmek için:

```bash
node tools/simulate.js 1 100
```

## 1. Kısa sonuç

1. **1–60 arası tasarlandığı gibi çalışıyor.** Testere dişi net: ferah bölümler %72–100, standartlar %18–75, ZOR ve SÜPER ZOR %0–6.
2. **61. bölümde bir uçurum var.** Ferah bölümlerin ortalaması %88'den %45'e, standartların %42'den %15'e düşüyor. 61'den sonra "nefes" bölümleri nefes aldırmıyor.
3. **Asıl neden kapağın kuyruktaki yeri.** 61–100 arasında ilerleme ile ilk kapağın sırası arasındaki korelasyon **0,89**. Kapak ilk üç eşyadan biriyse bölüm en başta kilitleniyor: 80, 81, 96, 98. Bunlardan 81 ve 96 "FERAH" etiketli.
4. **Aynı etiketli bölümler arasında büyük fark var.** Zorluğu tasarım sabitleri kadar tohum şansı belirliyor (ör. 16–35 arası standart bölümler %12 ile %97 arasında).
5. **Altı bölümde referans çözüm aşırı uzun** (89'da 192 adım). Üçüncü yıldızın hamle hedefi bu sayıdan türediği için o bölümlerde yıldız bedava.
6. **Sonsuz modda zorluk artışı yok;** ilk bölümünden itibaren düz ve yüksek.
7. **Düzeltmek için üretece ya da tasarım sabitlerine dokunmak gerekmiyor.** Deneme aramasında, yalnızca bake'in *hangi denemeyi seçtiği* değiştirilerek sorunlu bölümlerin hepsi için uygun aday bulundu (Bölüm 6).

## 2. Eğrinin şekli

Dikkatli oyuncunun kazanma oranı (%), bölüm sırasıyla. Sütun başlıkları onluk içindeki konumdur; tasarım: x1–x2 ve x6–x7 ferah, x3–x4 ve x8–x9 standart, x5 ZOR, x0 SÜPER ZOR.

| Bölümler | x1 | x2 | x3 | x4 | x5 | x6 | x7 | x8 | x9 | x0 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1–10 | 100 | 100 | 100 | 100 | 100 | 100 | 87 | 100 | 100 | 71 |
| 11–20 | 100 | 91 | 71 | 75 | **5** | 100 | 95 | 97 | 64 | **1** |
| 21–30 | 74 | 93 | 17 | 59 | **4** | 100 | 100 | 78 | 59 | **2** |
| 31–40 | 98 | 100 | 12 | 50 | **0** | 74 | 97 | 71 | 37 | **0** |
| 41–50 | 94 | 99 | 54 | 61 | **3** | 85 | 100 | 34 | 18 | **2** |
| 51–60 | 89 | 74 | 21 | 35 | **6** | 91 | 72 | 61 | 31 | **0** |
| 61–70 | 46 | 42 | 5 | 4 | **1** | 66 | 56 | 28 | 18 | **3** |
| 71–80 | 93 | 16 | 2 | 49 | **0** | 68 | 32 | 1 | 15 | **0** |
| 81–90 | 10 | 22 | 3 | 21 | **0** | 6 | 38 | 22 | 1 | **0** |
| 91–100 | 92 | 76 | 10 | 8 | **0** | 3 | 61 | 0 | 2 | **0** |

Etikete göre ortalama ve aralık:

| Bölümler | Ferah | Standart | ZOR | SÜPER ZOR |
| --- | --- | --- | --- | --- |
| 1–15 | 98 (87–100) | 72 (71–75) | 5 | |
| 16–35 | 95 (74–100) | 55 (12–97) | 2 | 2 |
| 36–60 | 88 (72–100) | 42 (18–71) | 5 | 1 |
| 61–85 | **45 (10–93)** | **15 (1–49)** | 0 | 2 |
| 86–100 | **46 (3–92)** | **7 (0–22)** | 0 | 0 |
| Sonsuz 101–140 | 20 (0–60) | 8 (0–34) | 2 | 0 |

## 3. Bulgular

### 3.1 61. bölümdeki uçurum
61'de aynı anda şunlar değişiyor: kutu 6×7'den 7×7'ye büyüyor, takı kutusu ve kapağı geliyor, içeride hazır eşya 2'den 3'e çıkıyor, Geri Al hakkı 5'ten 4'e iniyor; 64'te organizer ekleniyor. Yeni mekaniğin öğretildiği 61 ve 62 %46 ve %42; hemen ardından gelen 63 ve 64 %5 ve %4. Oyuncu yeni kuralı sindirmeden duvara çarpıyor.

Retention açısından en riskli aralık **61–65**. Playtest'te ilk bakılacak yer burası.

### 3.2 Erken gelen kapak bölümü en başta kilitliyor
Kapak ancak kutusu hiçbir yöne kayamaz hale gelince takılabiliyor ve kuyruk sıralı olduğu için kapak takılmadan arkadaki hiçbir eşya giremiyor.

| Bölüm | Etiket | İlk kapağın sırası | Kazanma | İlerleme |
| --- | --- | --- | ---: | ---: |
| 80 | SÜPER ZOR | 1 / 16 (ilk eşya; açılışta hiçbir eşya giremiyor) | 0 | 14 |
| 98 | Standart | 2 / 17 | 0 | 6 |
| 81 | **Ferah** | 2 / 13 | 10 | 17 |
| 96 | **Ferah** | 3 / 13 | 3 | 21 |
| 64 | Standart | 4 / 13 | 4 | 28 |
| 73 | Standart | 4 / 14 | 2 | 29 |

Kapağı ilk üç eşya içinde olan 4 bölümün ortalaması: kazanma %3, ilerleme %15. Diğer 36 bölüm: %25 ve %69.

Bir insan için bu "kutuyu sıkıştır" bulmacasıdır ve çözülür. Ama oyuncu daha hiçbir şey yerleştirmeden tıkanır; ekranda Out of Space de çıkmaz, çünkü kaydırılabilecek eşya vardır. "FERAH" rozetli bir bölümde bu, vaat edilenin tersi.

### 3.3 61'den sonra nefes bölümleri nefes aldırmıyor
Ferah etiketli olup dikkatli oyuncunun yarıdan az kazandığı bölümler: **61, 62, 72, 77, 81, 82, 86, 87, 96.** 81–90 onluğunda sıra şöyle: 10, 22, 3, 21, 0, 6, 38, 22, 1, 0. On bölüm boyunca rahatlama yok. Testere dişinin amacı (zor bölümden sonra başarı hissi) 61'den sonra karşılanmıyor.

### 3.4 Aynı etiket, çok farklı zorluk
- Standart etiketli **23** (%17) ve **33** (%12), kendi onluklarındaki diğer standartlardan (59, 78, 59 ve 50, 71, 37) belirgin biçimde zor.
- 61 sonrası standart olup ZOR gibi oynayanlar (%10 ve altı): **63, 64, 73, 78, 83, 89, 93, 94, 98, 99.**
- x3 konumu 9 onluğun 7'sinde x4'ten zor çıkıyor. Oysa `HEAT` dizisi tersini söylüyor (x3 = 0,38, x4 = 0,52). Sebep: `HEAT` yalnızca oklu eşya olasılığını etkiliyor; boşluk sayısı ve kapılar x3, x4, x8 ve x9'da aynı. Yani "ısı" değeri zorluğu pratikte ayarlamıyor, farkı tohum belirliyor.

### 3.5 İlk ZOR ve ilk SÜPER ZOR
14. bölüm %75, 15. bölüm %5; 19. bölüm %64, 20. bölüm %1. Tasarım gereği sert ve oyuncunun hakları tam. Yine de 15 ve 20, ilk oturumdaki en büyük iki sıçrama: playtest'te `level_fail` ve bırakma oranlarına bakılmalı. Reklamlar 6. bölümden itibaren açık olduğu için 15. bölüm aynı zamanda "reklamla geri alma"nın ilk gerçek sınavı olacak.

### 3.6 Aşırı uzun referans çözümler
Üçüncü yıldızın hedefi `ceil(referans çözüm adımı × 1,1) + 1`.

| Bölüm | Kuyruk | Referans adım | Hamle hedefi | Aynı aralıkta medyan adım |
| --- | ---: | ---: | ---: | ---: |
| 89 | 16 | **192** | 213 | 32 |
| 55 | 16 | **81** | 91 | 22 |
| 99 | 17 | **67** | 75 | 32 |
| 85 | 15 | **59** | 66 | 23 |
| 98 | 17 | **52** | 59 | 32 |
| 95 | 16 | **50** | 57 | 32 |

Bu bölümlerde tersine üretim gereksiz çok kaydırma yapmış. Bölüm bu yüzden daha zor değil, ama üçüncü yıldız anlamsızlaşıyor ve "Tersine üretildi … N adımlık çözüm" damgası tuhaf bir sayı gösteriyor.

### 3.7 Mekanik tanıtım noktaları: README ile kod uyuşmuyor
README'deki 100 bölümlük tablo, testere dişi eğrisinden önceki tasarımı anlatıyor. Oyunda geçerli olan `src/levels.js`'tir.

| README'nin dediği | Kodda olan |
| --- | --- |
| 1–15: doluluk %100 | 1–3: 6 boş kare (%76), 4–6: 5, 7–9: 7. İlk sıfır boşluk 20. bölüm |
| 16: ilk boşluk | Boşluk 1. bölümden beri var. 16 bir nefes bölümü (8 boşluk) |
| 18: ilk yardım çantası | 2×2 çanta 2. bölümden itibaren çıkabiliyor; 18 yalnızca bake'te garanti ediliyor |
| 24: 3 kapı | 3 kapı yalnızca ZOR bölümlerde: 35, 45, 55, 65, 75, 85, 95 |
| 26: sabit bölme | **26 ve 27'de bölme yok; ilk bölme 28'de.** Ama 26'nın giriş yazısı "Yeni: Sabit bölme yerinden oynamaz." diyor |
| 39: 2 havlu | İlk 2 havlu 40'ta |
| 51: kümeli boşluklar | Boşluk 3'ten fazlaysa hep kümeli; 1. bölümden beri |
| 71: 2 kutu | İlk 2 kutu 65'te |
| 80: kapak ve düşük doluluk sınavı | 80 sıfır boşluk (%100) ve kapağı kuyruğun ilk eşyası |
| 90, 95 ve 100: Zero Gap | Her x0 bölümü Zero Gap: 20, 30, …, 100. 95 ZOR (3 boşluk) |
| Haklar: Faz 4'te 4/1/2, Faz 5'te 3/1/1 | Faz 4: 4/2/2, Faz 5: 4/1/2 |

Doğru çıkan tanıtımlar: 1 (kapı), 2 (kaydırma), 4 (konsol), 13 (dar kapı), 21 (oklu pasaport), 31 (oklu konsol), 36 (havlu), 61 (takı kutusu), 64 (organizer). El ipuçları (1, 2, 4, 21, 36, 61) bunlarla uyumlu.

**26'daki yazı gerçek bir hata:** oyuncuya olmayan bir eşya tanıtılıyor. *(13 Kasım'da düzeltildi: yazı 28'de.)*

### 3.8 Sonsuz mod (101+)
- **Zorluk artışı yok.** `endlessLevel(n)` her bölümde aynı sabitleri kullanıyor: 2 havlu, 2 takı kutusu, 2 bölme, içeride 3 eşya, haklar 4/1/2. Yalnızca kutu boyutu dört değer arasında dönüyor ve etiket `n % 10`'a göre değişiyor.
- **İlk bölümünden itibaren en zor seviyede.** Sonsuz moddaki "ferah" bölümler (%20) 86–100'deki ferahlardan (%46) zor. Çünkü 1–100'de nefes bölümleri 1 havlu ve 1 kutu alırken sonsuz modda her bölüm 2'şer alıyor.
- **Şans çok belirleyici:** 121 ve 137 %59–60, 116 ve 134 %0.
- Sonsuz bölümler bake'ten geçmiyor: ne imza eşya kontrolü ne de bir ayıklama var. 126. bölümün referans çözümü 239 adım.
- Üretim hızı sorun değil: 101–140 bu Mac'te en çok 31 ms.

## 4. Retention açısından okuma

| Aralık | Durum | Risk |
| --- | --- | --- |
| 1–14 | Çok yumuşak, hemen hepsi geçiliyor | Düşük. Sıkılma riski var ama ilk oturum için uygun |
| 15, 20 | İlk sert sıçramalar | Orta. Bilerek konmuş; veriyle doğrulanmalı |
| 21–60 | Testere dişi sağlıklı | Düşük. 23 ve 33 beklenenden zor |
| **61–65** | Yeni mekanik + büyüyen kutu + azalan hak + iki çok zor standart | **Yüksek** |
| **66–100** | Nefes bölümleri çalışmıyor, standartlar ZOR gibi | **Yüksek.** Art arda zor bölüm, başarı hissi seyrek |
| 101+ | Düz ve zor, hedef yok (sandık da bitiyor, bkz. ekonomi raporu) | Orta. Buraya gelen oyuncu zaten bağlı |

## 5. Neye dokunmak gerekmiyor

Deneme aramaları (hiçbir dosyaya yazmadan) şunu gösterdi: üreteç, aynı `designLevel` sabitleriyle, sorunlu her bölüm için birkaç deneme içinde uygun bir bölüm üretebiliyor. Bugünkü bake her bölüm için **ilk geçerli denemeyi** alıyor; sorun bu seçimde, üreteçte ya da sabitlerde değil.

**Kural 1 ve 2 ile** (kapak ferah ve standart bölümlerde kuyruğun ilk %40'ında olmasın; referans çözüm kuyruğun 3 katından uzun olmasın):

| Bölüm | Bugün | Aday | Aday kaçıncı denemede |
| --- | --- | --- | ---: |
| 55 ZOR | 81 adım, hedef 91 | 44 adım, hedef 50 | 2 |
| 64 Standart | kapak 4/13, ilerleme %28 | kapak 9/14, ilerleme %64 | 2 |
| 73 Standart | kapak 4/14, ilerleme %29 | kapak 12/14, ilerleme %84 | 4 |
| 81 Ferah | kapak 2/13, kazanma %10 | kapak 9/12, kazanma **%75** | 6 |
| 85 ZOR | 59 adım, ilerleme %23 | 32 adım, ilerleme %60 | 3 |
| 89 Standart | 192 adım, hedef 213 | 30 adım, hedef 34 | 3 |
| 95 ZOR | 50 adım | 37 adım | 2 |
| 96 Ferah | kapak 3/13, kazanma %3 | kapak 13/14, kazanma **%72** | 2 |
| 98 Standart | kapak 2/17, ilerleme %6 | kapak 7/15, ilerleme %45 | 2 |
| 99 Standart | 67 adım, kazanma %2 | 29 adım, kazanma %49 | 4 |

**Kural 3 ile** (ferah bölümlerde dikkatli oyuncu en az %60 kazansın):

| Bölüm | Bugün | Aday | Kaçıncı denemede |
| --- | ---: | ---: | ---: |
| 61 | 46 | 92 | 2 |
| 62 | 42 | 67 | 4 |
| 72 | 16 | 82 | 5 |
| 77 | 32 | 75 | 3 |
| 82 | 22 | 97 | 6 |
| 86 | 6 | 73 | 2 |
| 87 | 38 | 72 | 2 |

Adaylar yalnızca bu raporda duruyor; depoya yazılmadı.

## 6. Öneriler (onayını bekliyor)

Hepsi `tools/bake.js`'teki kabul kurallarına ekleme ve belirli bölümlerin yeniden üretilmesi. **`src/engine.js`'e ve `designLevel` sabitlerine dokunmuyor.** Onay verirsen değişecek dosyalar: `tools/bake.js`, `src/levels.baked.js`, `tests/run.js` içindeki özet (`LEVELS_BAKED_SHA256`).

**Öneri A (en dar, en güvenli): 10 bölüm** · *13 Kasım'da uygulandı*
- Kural 1 ve 2'yi bake'e ekle.
- Yeniden üretilecek bölümler: **55, 64, 73, 81, 85, 89, 95, 96, 98, 99.**
- Planın "bake çalışırsa 73, 74, 79 ve 89 değişir" uyarısındaki 73 ve 89 bu listede; onlar bilerek değişecek. 74 ve 79'a dokunulmaz, çünkü bake aralık olarak değil **tek tek bölüm numarasıyla** çalıştırılacak (`node tools/bake.js 81 81` gibi) ve her çalıştırmadan sonra yalnızca hedef bölümün değiştiği doğrulanacak.

**Öneri B (A'ya ek): nefes bölümlerini gerçekten ferah yap, 7 bölüm**
- Kural 3'ü bake'e ekle (bunun için bake, `tools/simulate.js`'i kullanır).
- Yeniden üretilecek bölümler: **61, 62, 72, 77, 82, 86, 87.**
- 61 ve 62 yeni mekaniğin öğretildiği bölümler olduğu için bu, 3.1'deki uçurumu da yumuşatır.

**Öneri C (ayrı karar): 26. bölümün yazısı** · *13 Kasım'da uygulandı (yazı 28'e taşındı)*
- Ya `INTROS`'ta yazıyı 26'dan 28'e taşı (bölümler değişmez, bake gerekmez), ya da 26'ya bir bölme koy (26 yeniden üretilir). İlki daha güvenli. `INTROS` `src/levels.js`'te olduğu için yine onayın gerekli.

**Öneri D (sonra): 80 ve standart aykırılar**
- 80 (SÜPER ZOR, kapak ilk eşya) bir "boss" olarak kalabilir ya da kural 1 ZOR ve SÜPER ZOR'a da uygulanabilir. Önce playtest verisine bak.
- 23, 33, 63, 78, 83, 93, 94 için hedef aralıklı seçim (standartlar %30–65 gibi) mümkün ama bölüm kimliğini en çok değiştiren seçenek bu. Veri görmeden önermiyorum.

**Öneri E (sonra): sonsuz mod**
- `endlessLevel`'de ferah bölümlere 1 havlu ve 1 kutu ver (1–100'deki nefes bölümleri gibi). Sonsuz bölümler bake'ten geçmediği için yeniden üretim gerekmez, ama `src/levels.js` değişir.
- Bir zorluk artışı istenip istenmediği ayrı bir tasarım kararı.

Önerim: **A + C (yazıyı taşıma)** şimdi, **B** playtest 61–90 aralığını doğrularsa. Onayından önce bake çalıştırılmayacak.

## 7. Playtest verisiyle karşılaştırma

`docs/playtest-analitik.md` Bölüm 3.1'deki sorguyu çalıştır ve şunlara bak:

| Bakılacak | Simülasyonun öngörüsü | Doğrulanırsa |
| --- | --- | --- |
| 61–65'te `win_rate_pct` ve `quits` | 63–64'te keskin düşüş | Öneri A ve B |
| 81 ve 96'da `out_of_space` düşük ama `quits` ve `restarts` yüksek | Oyuncu tıkanıyor ama Out of Space çıkmıyor | Öneri A |
| 72, 77, 82, 86'da kazanma oranı | Diğer ferah bölümlerden belirgin düşük | Öneri B |
| 23 ve 33'te kazanma oranı | Komşu standartlardan düşük | Öneri D |
| 15 ve 20'de bırakma | İlk büyük sıçramalar | Hakları ya da reklam teklifini gözden geçir |
| 89, 55, 99'da `avg_stars` | 3'e yakın (hamle hedefi çok gevşek) | Öneri A |

Playtest oyuncuları 60'ı geçmediyse 61 sonrası için tek kanıt bu simülasyondur; o durumda önce Öneri A'yı uygulayıp yeni bir tur açmak daha sağlıklı olur.
