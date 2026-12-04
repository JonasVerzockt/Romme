# Remi – Oyun kuralları

> Dil: Türkçe (taslak, çeviri kontrol edilmedi) · Almanca asıl metin: [regeln.md](regeln.md) · English: [rules.en.md](rules.en.md)
> Durum: taslak v0.6 – proje sahibinin belirlediği ev kuralları. “Resmî” kurallar değildir. Şüphe durumunda Almanca sürüm geçerlidir.

## 1. Malzeme ve oyuncular

- 2 ile 8 arası oyuncu, **önerilen 2 ile 6**.
- 55 kartlık 2 remi destesi = **110 kart**: 2 × 52 kart (sinek, maça, kupa, karo; 2–10, vale, kız, papaz, as) + **6 joker**.
- **7 oyuncudan itibaren uyarı:** destede yalnızca az sayıda kart kalır.

| Oyuncu | dağıtılan (n × 12 + 1) | destede kalan |
|---|---|---|
| 6 | 73 | 37 |
| 7 | 85 | 25 |
| 8 | 97 | 13 |

- **Renk sırası:** sinek ♣ > maça ♠ > kupa ♥ > karo ♦.
  Eli sıralamak ve bir grubu (aynı değer) açmak için kullanılır; böylece bir jokerin hangi kartın yerini tuttuğu anlaşılır.

## 2. Dağıtma ve oyun sırası

- İlk dağıtıcıyı oyuncular serbestçe seçer (ör. en yaşlı ya da en genç); uygulama bunu sorar. **Çok oyunculu modda** dağıtıcı rastgele belirlenir.
- Dağıtıcı her elde **saat yönünde** değişir.
- Her oyuncu **12 kart** alır. **Dağıtıcının solundaki** oyuncu **13 kart** alır, oyuna başlar ve ilk olarak bir kart atar. **Bu ilk kart atma, onun ilk hamlesi sayılır.**
- Oyun **saat yönünde** oynanır.
- Kalan kartlar kapalı **deste**yi, atılan kartlar ise açık **atılan kartlar** yığınını oluşturur.

## 3. 8 el (el görevleri)

| El | Görev | Anlamı |
|---|---|---|
| 1 | 3'lü seri | en az 3 kartlık bir seri |
| 2 | 3'lü grup | 3 kartlık bir grup |
| 3 | 3/3 | en az 3 kartlık bir seri **ve** 3 kartlık bir grup |
| 4 | 4'lü seri | en az 4 kartlık bir seri |
| 5 | 4'lü grup | 4 kartlık bir grup |
| 6 | 4/4 | en az 4 kartlık bir seri **ve** 4 kartlık bir grup |
| 7 | 7'li seri | en az 7 kartlık bir seri |
| 8 | Elden bitirme | kart çektikten sonra 13 kart: 12 kartı herhangi geçerli perlerle tek seferde aç ve 13. kartı at |

İstenenden uzun perlere izin verilir (seçenek 9.5 bunu kısıtlayabilir).
El listesi seçenek 9.13 ile serbestçe düzenlenebilir.

## 4. Bir hamle

1. **Kart çekmek:** destenin en üstteki kartı **ya da** atılan kartların en üstteki kartı.
   - Atılan kartlardan alınan kartın hemen kullanılması gerekmez (seçenek 9.7).
   - Bu kart **aynı hamlede yeniden atılamaz**.
2. **Açmak / işlemek** (isteğe bağlı, bkz. bölüm 5).
3. **Kart atmak:** her hamle tam olarak bir kart atılarak biter – **bitirirken de**.
   Sonuç: elinde her zaman atmak için bir kart tutmalısın.

Deste biterse atılan kartlar **en üstteki kart hariç** karıştırılır ve yeni deste olarak kullanılır; en üstteki kart açık kalır.

**Kazananı olmayan el:** deste **altıncı kez bittiğinde**, kimse bitirmeden el sona erer. Tüm oyuncular elde kalan kartlarını sayar (bölüm 8).

### 4.1 Hamle süresi doldu
Süre (seçenek 9.3) dolarsa uygulama hamleyi otomatik olarak tamamlar:
1. Oyuncu henüz kart çekmediyse: **desteden** kart çekilir.
2. Elden **rastgele** bir kart atılır. Her kart mümkündür, ama ağırlıklıdır:

| Kart | Ağırlık |
|---|---|
| hiçbir pere uymayan tek kart | 4 |
| olası bir pere ait kart | 2 |
| joker | 1 |

## 5. Açmak ("el açmak") ve işlemek

- **İlk turda** (her oyuncunun bir eldeki ilk hamlesi) **kimse el açamaz** (seçenek 9.12 ile kapatılabilir).
- **El görevi tek seferde açılmalıdır**.
- El açtıktan sonra – **aynı hamlede de** ve sonraki hamlelerde – **başka perler açabilir** ve **diğer oyuncuların perlerine işleyebilirsin**, jokerle de.
- **Jokeri değiştirmek**, el açtığın hamlede bile mümkündür.
- **Elden bitirme:** 1–7. ellerde ikinci turdan itibaren tek hamlede hem el açıp hem bitirebilirsin (bkz. seçenek 9.2).
- Geçerli şekilde açılmış ya da işlenmiş kartlar **geri alınamaz**.

## 6. Perler

### 6.1 Seri
- **Aynı renkten** kartlar, kesintisiz sırayla.
- As **küçük** (A-2-3), **büyük** (Q-K-A) ve **dönerek** (K-A-2) kullanılabilir.
- Uzunluk **sınırsızdır**. Bir seri 13 kartı aşabilir ve tekrar edebilir (ör. … K-A-2 … K-A); 2 desteyle bu mümkündür. Seçenek 9.6 bunu sınırlar.

### 6.2 Grup ("aynı değer")
- **Aynı değerde** kartlar, **her renkten en fazla bir tane**.
- 4'lü bir grup bu nedenle dört rengin hepsini içerir.
- ♣ ♠ ♥ ♦ renk sırasıyla açılır; joker, yerini tuttuğu rengin konumunda durur.

### 6.3 Jokerler
- Joker herhangi bir kartın yerini tutabilir. Hangisi olduğuna açarken sen karar verirsin; serinin ucundaki joker tam olarak o uçtaki kartın yerini tutar (ör. joker-5-6-7'de 4).
- **Jokerler hiçbir zaman doğrudan yan yana olamaz** – ne serilerde ne gruplarda. Bir perin başında ya da sonunda olabilirler.
- 3'lü grup: **en fazla 1 joker**. 4'lü grup: **en fazla 2 joker**. 3'lü bir grup işlenerek 4 karta çıkarsa 4'lü sınırı geçerlidir (en fazla 2 joker, yan yana değil).
- Serilerde (7. el dahil) sayı yalnızca yan yana olmama kuralıyla sınırlıdır.
- **Jokeri değiştirmek:** yalnızca **el açmış** olan oyuncu (aynı hamlede de) ve yalnızca **jokerin tam olarak yerini tuttuğu kartla** – kendi perlerinde ve diğer oyuncuların perlerinde. Alınan jokerin hemen açılması gerekmez (seçenek 9.4).
- Jokerler **atılabilir** ve atılan kartlardan **alınabilir** (seçenek 9.8).

## 7. Kontrol ve itiraz

- **Varsayılan:** uygulama geçersiz açmalara izin verir. Bir hamle ancak bir oyuncu **"İtiraz et"**e bastığında kontrol edilir.
- İtiraz, **sıradaki oyuncu kart çekene kadar** mümkündür. Ondan sonra hamle geçersiz olsa bile geçerli kalır.
- **Geçersiz hamleye itiraz edildi:** hamle **cezasız geri alınır**. Oyuncu **çektiği kartı elinde tutar** ve hamlesini yeniden oynar.
- **Geçerli hamleye itiraz edildi (haksız itiraz):** oyun kaydına yazılır, varsayılan olarak bir sonucu yoktur (seçenek 9.10).
- **Seçenek 9.9:** otomatik kontrol – geçersiz açmalar bu durumda mümkün değildir.

## 8. Puanlama

- Bir oyuncu bitirdiği anda el sona erer.
- **Bitiren oyuncu: 0 puan.**
- Diğer herkes elinde kalan kartların toplamını **artı puan** olarak alır:

| Kart | Puan |
|---|---|
| 2–10 | üzerindeki değer |
| vale, kız, papaz | 10 |
| as | 11 |
| joker | 50 |

- 8 elden sonra **en az puanı** olan oyuncu kazanır.
- **Beraberlik:** eşit puan = eşit sıra.

### 8.1 Bir oyuncu oyundan ayrılırsa

**Uygulamada oynarken (yerel ve çok oyunculu):**
- Ayrılmak, haksız oyun sayılır.
- Oyunun sonunda oyuncu, **oyunda kalan en kötü oyuncunun toplam puanından 500 puan fazla** alır ve böylece sonuncu olur.
- Ayrılma, oyuncunun hesabına kaydedilir. **Son 3 ayda 6'dan fazla terk edilen çevrimiçi oyun** → görünür işaret (adın yanında ⚠), başka bir sonucu yoktur. Yalnızca çevrimiçi oyun sayılır, çünkü orada ayrılmayı sunucu kendisi görür (ayrılma, 5 dakika uzak kalma, 3 kaçırılan hamle); yerel oyunlar kaydedilir ama işaret için sayılmaz.
- Diğer oyuncular devam eder. **Yalnızca bir oyuncu** kalırsa oyun hemen biter.
- Misafir oyuncular: sunucuda hiçbir şey saklanmaz.

**Gerçek bir oyunun puanlarını tutarken (puan tutucu):**
- **"Oyuncu ayrıldı"** düğmesi.
- Ceza puanı yok, kayıt yok, işaret yok.
- Oyuncu oyunu bıraktığı için **son sıralamada yer almaz**.

## 9. İsteğe bağlı kurallar

Her seçenek ayrı ayrı açılıp kapatılabilir.

| No. | Seçenek | Varsayılan |
|---|---|---|
| 9.1 | **Hırsız remi:** açılmış perler – diğer oyuncularınkiler de – yeniden düzenlenebilir; seriler bölünebilir ya da kendi perlerin için tek tek kartlar alınabilir. Her per bundan sonra da en az 3 bağlantılı karta sahip olmalıdır. Joker taşınamaz (kartını korur), yalnızca değiştirilebilir. Ayrıntılar aşağıda. | kapalı |
| 9.2 | **Elden bitirme bonusu:** 1–7. ellerde bir oyuncu her şeyi tek seferde açıp bitirirse **diğer tüm oyuncuların elde kalan kartları iki kat sayılır**. 8. elde geçerli değildir. | kapalı |
| 9.3 | **Hamle süresi:** hamle başına süre sınırı, ayarlanabilir (varsayılan **60 saniye**). Yerelde isteğe bağlı, çok oyunculu modda zorunlu. Süre dolunca bkz. 4.1. | yerel kapalı / çevrimiçi açık |
| 9.4 | Değiştirilen joker aynı hamlede açılmalıdır. | kapalı |
| 9.5 | El açarken perler tam olarak istenen uzunlukta olmalıdır. | kapalı |
| 9.6 | **Sınırlı seri uzunluğu:** en fazla 13 kart, bir seride hiçbir kart iki kez olamaz. | kapalı |
| 9.7 | Atılan kartlardan alınan kart aynı hamlede kullanılmalıdır. | kapalı |
| 9.8 | Jokerler atılamaz / atılan kartlardan alınamaz. | kapalı |
| 9.9 | "İtiraz et" yerine her hamlenin otomatik kontrolü. | kapalı |
| 9.10 | Haksız itiraz için ceza puanı (varsayılan 5, ayarlanabilir), o elin puanına eklenir. | kapalı |
| 9.11 | **8. el için özel kurallar**, her biri ayrı açılıp kapatılabilir: **(a)** 8. elde çift puan; **(b)** 8. elde atılan kartlardan kart çekmek yok; **(c)** 8. elde ilk turda el açmaya izin var. | hepsi kapalı |
| 9.12 | **İlk turda el açmaya izin ver.** | kapalı (= yasak geçerli) |
| 9.13 | **Serbestçe düzenlenebilir el listesi:** ellerin görevlerini, sayısını ve sırasını kendin belirle (özel varyantlar). | kapalı (= 8 standart el) |
| 9.14 | **Alıştırma modu:** yeni başlayanlar için açık kartlar ve ipuçları. İstatistiklere sayılmaz. Ayrıntılar aşağıda. | kapalı |

### 9.1 Ayrıntılı hırsız remi

- Yalnızca **el açmış** olan oyuncu (aynı hamlede de) yeniden düzenleyebilir.
- **El görevi**, el açarken **kendi elinden** açılmalıdır; masadaki kartlar bunun için sayılmaz.
- Masadan alınan kartlar **aynı hamlede masaya geri** konmalıdır – yeni ya da mevcut perlere. Ele almak yasaktır.
- Hamlenin sonunda **masadaki her per geçerli** olmalıdır. Bir perin tüm kartları başka perlere yerleşirse per **tamamen dağıtılabilir**.
- Örnekler: bir seriyi bölmek (3-4-5-6-7-8 → 3-4-5 ve 6-7-8), 3 bağlantılı kart kaldığı sürece bir serinin uç kartlarını almak, 4'lü bir gruptan bir kart almak.
- **Joker taşınmaz**: masadan alınamaz, başka bir pere kaydırılamaz ve **kartını korur**. Sonrasında aynı kartın yerini tuttuğu sürece çevresindeki kartlar yeniden düzenlenebilir (ör. 5♥ 6♥ ★ 8♥ 9♥ 10♥, ★ = 7♥ → 5♥ 6♥ ★ ve 8♥ 9♥ 10♥). Masadan yalnızca değiştirilerek ayrılır (6.3).
- Yeni oluşturulan perler onları kuran oyuncuya aittir; değiştirilenler sahibini korur.
- Bu şekilde **bitiren** oyuncu eli her zamanki gibi kazanır – atmak için bir kart kaldığı sürece.

### 9.14 Ayrıntılı alıştırma modu

- **Açık kartlar:** tüm eller herkese görünür; cihazın kapalı şekilde başkasına verilmesi gerekmez.
- **İpuçları:** eldeki perler işaretlenir; uygulama el açıp açamayacağını ya da neyin eksik olduğunu gösterir; yanlış hamleler hemen açıklanır (9.9'daki gibi otomatik kontrol); kart atma önerisi; işlerken masadaki uygun perler işaretlenir.
- Oyun normal şekilde puanlanır ama **istatistiklere ve sıralamaya sayılmaz** ve listede "alıştırma" olarak işaretlenir.
