# Fit in Box: Ekonomi Dengesi Raporu

12 Kasım 2026. Bu bir inceleme raporudur: **hiçbir fiyat, ödül ya da hak sayısı değiştirilmedi.**

> **Durum (13 Kasım 2026):** Önerim olan A + D onaylandı. **D uygulandı:** sandık artık tüm yıldızları (sonsuz bölümler dahil) sayıyor; 300 yıldızdan sonra da açılmaya devam ediyor. Ana ekrandaki yıldız sayısı da tüm yıldızları gösteriyor, haritadaki "X/300" yalnızca 100 bölümlük kampanyayı. **A:** fiyat, ödül ve hak sayısı değişmedi; B ve C playtest verisini bekliyor. Sayılar koddan (`src/game.js`, `src/levels.js`) hesaplandı; oyuncu verisi içermez. Öneriler senin kararını bekliyor.

## Kısa sonuç

1. **Enflasyon yok.** Jeton kaynağı bölüm başına sabit ve doğrusal, tekrar oynamak jeton basmıyor, sandık çiftlenemiyor. Sonsuz modda da böyle.
2. **Asıl dengesizlik başka yerde:** boosterların yaklaşık %90'ı bölümün bedava hakkından geliyor. Jeton, toplam booster arzının ancak onda biri. Bu yüzden market, reklam teklifi ve ileride jeton paketi için talep, zorluk 61. bölümde sıçrayana kadar düşük kalır.
3. **Reklam, jeton gelirinden güçlü.** Günde 10 ödüllü reklam 300–600 jetonluk booster eder; bu 12–24 bölümün ilk bitirme ödülüne denk.
4. **Sonsuz modda sandık döngüsü ölüyor:** 300 yıldızdan sonra sandık sayacı kalıcı olarak 0/15'te kalır.

## 1. Kaynaklar ve giderler

| Kaynak | Miktar | Kod |
| --- | --- | --- |
| Başlangıç | 50 jeton | `resetSave`, `loadSave` |
| İlk bitirme | 10 + yıldız başına 5 → 15 / 20 / 25 | `payLevel` |
| Tekrar | Yalnızca yeni kazanılan yıldız başına 5 | `payLevel` |
| Yıldız sandığı | Her 15 yıldızda 60 jeton + sırayla 1 booster; yalnızca 1–100. bölümlerin yıldızları sayılır | `payChest`, `totalStars` |
| Ödüllü reklam | Reklam başına 1 booster, günde en çok 10 | `src/ads.js` |
| Bölümün bedava hakkı | Faz 1–3: 5 Geri Al / 2 Vakum · Faz 4: 4 / 2 · Faz 5 ve sonsuz: 4 / 1 · Zaman Dondur her bölümde 1 | `designLevel` → `boosters`, Zaman Dondur: `BOOSTERS.freeze` |

Giderler: booster (Geri Al 30, Zaman Dondur 50, Vakum 60) ve süre dolunca +30 sn (60 jeton, `PRICES.time`). Zaman Dondur kaldırılan Silkele'nin yerini ve fiyatını aldı.

## 2. Sayılarla

**Jeton birikimi** (her bölüm ilk seferde bitirilirse):

| Ortalama yıldız | 20. bölüm | 60. bölüm | 100. bölüm | Sandık (100'e kadar) |
| --- | --- | --- | --- | --- |
| 1 | 410 | 1190 | 1910 | 6 |
| 2 | 570 | 1730 | 2830 | 13 |
| 3 | 790 | 2270 | 3750 | 20 |

**Bedava hakkın market değeri:**

| Bölümler | Bölüm başına hak | Market fiyatıyla | Aynı bölümün jeton ödülü |
| --- | --- | --- | --- |
| 1–60 | 5 / 2 / 2 | 370 jeton | 15–25 |
| 61–85 | 4 / 2 / 2 | 340 jeton | 15–25 |
| 86–100 ve sonsuz | 4 / 1 / 2 | 280 jeton | 15–25 |

100 bölümde bedava haklar 34.900 jetonluk booster eder. Aynı sürede en fazla 3.750 jeton ve sandıklardan 930 jetonluk booster kazanılır. Yani **oyuncunun eline geçen boosterın %9,5'i jetonla alınabilir kısım.**

**Satın alma gücü:** 3 yıldızlı bir ilk bitirme (25 jeton) 0,83 Geri Al, 0,50 Zaman Dondur ya da 0,42 Vakum alır. Tek bir Geri Al 1,2–2 bölümün, bir Vakum 2,4–4 bölümün ödülüdür.

## 3. Bulgular

### 3.1 Bedava haklar talebi bastırıyor (önemli)
Her bölüm 280–370 jetonluk hakla açılıyor ve haklar bölüm başında yenileniyor. Oyuncunun markete, reklama ya da jeton paketine ihtiyaç duyması için tek bir bölümde 5 Geri Al'ı bitirmesi gerekiyor. Simülasyona göre (bkz. `docs/zorluk-egrisi-raporu.md`) 1–60 arasındaki ferah ve standart bölümler boostersız da çoğunlukla geçiliyor; talep ancak ZOR ve SÜPER ZOR bölümlerde ve 61'den sonra doğar.

Sonuç: 6–60 arasında reklam gösterimi ve market kullanımı düşük olur. Bu, oyuncuyu yormamak açısından iyi; gelir açısından zayıf.

### 3.2 Reklam ile jeton aynı işi yapıyor ve reklam daha ucuz
Booster kartındaki reklam yalnızca jeton yetmediğinde çıkıyor, bu doğru. Ama günlük 10 reklam 300–600 jetonluk booster demek; ortalama bir oturumun (5–10 bölüm, 100–250 jeton) jeton gelirinden fazla. Jeton paketi satılacaksa reklam onun değerini düşürür.

### 3.3 Out of Space'teki reklamla geri alma, jetonla geri almayı gölgeliyor
Geri alma hakkı bitince iki seçenek yan yana duruyor: "Reklam izle" (bedava) ve "Geri al (30 jeton)". Jetonu olan oyuncu da reklamı seçer. Bu, reklam geliri için iyi, jeton gideri için kötü. Bölüm denemesi başına bir kez olması bunu sınırlıyor; yeterli olup olmadığına karar ver.

### 3.4 Sonsuz mod: enflasyon yok, ama iki pürüz var
- Gelir sonsuz modda da bölüm başına 15–25 jeton, tek seferlik. Çarpan, bileşik getiri ya da tekrar ödülü yok; fiyatlar sabit. **Enflasyon oluşmuyor.**
- Güçlü oyuncu harcamadan biriktirir (bölüm başına 25, sınırsız) ve jeton onun için anlamını yitirir. Zayıf oyuncu için ise sonsuz bölümler sürekli zor (simülasyonda düz bir zorluk) ve bir Geri Al bir bölümün ödülünden pahalı olduğu için bakiye sıfıra iner. İkisi de enflasyon değil; ama sonsuz modda jetonun gidecek yeni bir yeri yok.
- **Sandık döngüsü bitiyor:** `totalStars` yalnızca 1–100. bölümleri sayıyor. 300 yıldız (20 sandık) dolunca sandık 0/15'te kalır ve bir daha açılmaz. Sonsuz modda yıldızın jeton dışında bir karşılığı kalmıyor.

### 3.5 Üçüncü yıldızın eşiği bölümden bölüme tutarsız
Hamle hedefi `ceil(referans çözüm adımı × 1,1) + 1`. Referans çözüm bazı bölümlerde gereğinden çok uzun: 89. bölümde 192 adım (hedef 213 hamle), 55'te 81, 99'da 67. Bu bölümlerde üçüncü yıldız bedava; komşularında ise sıkı. Yıldız jeton ve sandık demek olduğu için bu ekonomiye de yansıyor.

### 3.6 Vakum ve Zaman Dondur'un gizli bedeli
İkinci yıldız "Vakum ve Zaman Dondur kullanma". Kullanan oyuncu 5 jeton ve sandığın 1/15'ini kaybediyor (toplamda yaklaşık 9–13 jeton değerinde). Bedava hakla birlikte düşünüldüğünde makul bir fren; değiştirmeyi önermiyorum.

### 3.7 Doküman sapması
README hak sayılarını "Faz 4'te 4/1/2, Faz 5'te 3/1/1" diye yazıyor. Kod Faz 4'te 4/2/2, Faz 5'te 4/1/2 veriyor. Hangisi doğruysa diğeri düzeltilmeli; Faz 5'te README'yi koda göre güncelleyeceğim, sen aksini söylemezsen.

### 3.8 Sağlam olanlar
- Tekrar oynamak yalnızca yeni yıldıza ödüyor: jeton çiftlenemez.
- Sandık yıldız sayısına bağlı ve her sandık bir kez açılır.
- Tüm jeton ve booster değişiklikleri artık tek bölümde ve tek işlem kilidinin arkasında (`ECONOMY`, `src/game.js`).

## 4. Seçenekler (karar senin)

Hiçbiri uygulanmadı. Yanlarında neye dokunacakları yazıyor.

| # | Seçenek | Etki | Dokunduğu yer |
| --- | --- | --- | --- |
| A | Hiçbir şeyi değiştirme, önce veriyi gör | Risk yok. Playtest'te `booster_use` (`source`), `booster_offer` ve `ad_offer` oranlarına bak | Yok |
| B | Bedava hakları kademeli azalt (ör. 20'den sonra Geri Al 5 → 3, Vakum 2 → 1) | Market ve reklam talebi artar; zor bölümlerde hayal kırıklığı riski | `src/levels.js` → `designLevel` içindeki `boosters`. **Üreteç bu alanı okumuyor: bölümler değişmez, bake gerekmez.** Yine de senin onayın şart |
| C | Günlük reklam sınırını 10'dan 5–6'ya indir | Jeton ve jeton paketi değer kazanır; reklam geliri tavanı düşer | `src/ads.js` → `DAILY_REWARDED` |
| D *(13 Kasım'da uygulandı)* | Sonsuz modda sandığı sürdür (tüm yıldızları say) | Sonsuz modda hedef kalır; gelir yıldız başına yaklaşık 4 jeton artar, yine doğrusal | `src/game.js` → `totalStars` |
| E | Üçüncü yıldız eşiğini düzelt | Yıldız adil olur | Zorluk raporundaki bake önerisiyle birlikte |
| F | Jeton paketlerini bu fiyatlara göre boyutla | Bkz. Faz 3: 1 paket ≈ 10 / 30 / 80 Geri Al gibi | `src/iap.js` ürün tablosu |

Önerim: **A + D**, sonra veriye göre B ya da C. B ve C gelir kaldıraçları; ikisini birden ve veri görmeden çekmek oyuncuyu sıkıştırır.

## 5. Bakılacak metrikler

Web playtest'inde (PostHog) ve analitik açılırsa uygulamada:

- Bölüm başına `booster_use`, `source` kırılımıyla: `free` hakların yüzde kaçı kullanılıyor? Bitiren oyuncu oranı kaç?
- `booster_offer` içinde `can_afford = false` oranı: oyuncu ne sıklıkta parasız kalıyor?
- `ad_offer` → `ad_completed (rewarded = true)` dönüşümü ve `ad_daily_cap_hit` sıklığı
- 60. ve 100. bölümde ortalama jeton bakiyesi (şu an olay olarak gönderilmiyor; `level_win` içine `coins_total` eklemek tek satır)
