# Hive Trafik Simülasyonu

Ortak bir merkez bilgisayara bağlı ("hive mind") otonom araçların, bugünkü merkezsiz otonom araçlardan ve insan sürücülerden daha verimli ve daha güvenli olup olmadığını sınamak için kurulmuş bir simülasyon. Kurulum ve sunucu gerekmez. Dosyalar bir web sitesine yüklendiği anda çalışır.

## Denemek

- İnternette: **https://cagrikaracaer-ux.github.io/hive-sim/**
- Bilgisayarında: `index.html` dosyasına çift tıkla. İnternet bağlantısı gerekmez.
- Sayfa her açılışta yeni bir rastgele şehir kurar. Paneldeki **Şehir karakteri** sürgüsüyle şehrin mahalle arası mı otoyol ağırlıklı mı olacağını seçersin, 🎲 ile yenisini çekersin. Tohum sorulmaz.
- Beğendiğin şehri paylaşmak için adres çubuğundaki adresi kopyala: `.../hive-sim/?harita=777&karakter=70&tohum=42`. Elle çizilmiş harita için `?harita=dosya`.

- Sürükle: haritayı kaydır. Tekerlek ya da iki parmak: yakınlaştır.
- Bir araca dokun: kamerasının gördüklerini (yeşil çizgiler), algılama menzilini, merkezdeki rotasını (mavi) ve merkezin onu GPS'ten nereye oturttuğunu (pembe nokta) gösterir. Sağdaki panel aracın o anki kararını ve sebebini yazar.
- 1× / 3× / 10× / 30×: zamanı hızlandırır.
- **Karşılaştır**: senaryoları aynı trafikle ekransız koşturur, sonuçları tabloya döker, CSV indirir.

## Temel kural: kim neyi bilir

```
 GERÇEK DÜNYA (sim/dunya.js)            Araçların gerçek konumu, ışıklar, engeller, çarpışmalar
        │ kamera (sim/algilama.js)       Menzil, görüş açısı, bina ve araç arkası görünmez, ölçüm hatası
        ▼
 ARAÇ BEYNİ (araclar/arac.js)            HARİTAYI BİLMEZ. Yolu, şeritleri, levhayı, ışığı, diğer araçları görür
        │ ▲  telemetri 5 Hz / konum ve komut 5 Hz (sim/ag.js: gecikme, paket kaybı)
        ▼ │
 HIVE MERKEZ (merkez/merkez.js)          Haritayı bilir. Ama kapanan yolu, kazayı, engeli ancak
                                         bir araç görüp bildirince öğrenir
```

Araç kendi GPS'ini bilir (±2,5 m hatalı). Merkez bu gürültülü konumu haritaya oturtur (yol eşleştirme) ve araca "şu şeritte, kavşağa 140 m kaldı" bilgisini yollar. Araç ne zaman ne yapacağını böyle bilir. Kavşağı kamerasıyla görünce çıkışları kendisi seçer.

## Klasörler

| Dosya | Ne işe yarar | Dokunmalı mısın? |
|---|---|---|
| `harita/sehir.js` | Harita: düğümler, yollar, şerit sayıları, hız sınırları, ışıklar, binalar | Evet |
| `ayarlar.js` | Açılış ayarları: mod, trafik talebi, tır oranı, ağ gecikmesi, GPS hatası | Evet |
| `olaylar.js` | Açılışta uygulanacak olay planı (kaza, arıza, sis…) ve rastgele olay seçeneği | Evet |
| `sim/harita-uretici.js` | Tohumdan şehir üreten kod | Hayır |
| `sim/olaylar.js` | Olayların nasıl işlediği | İstersen |
| `araclar/otomobil.js` | Tesla benzeri otomobil: boyut, fren, kamera menzili, üç sürücü profili | Evet |
| `araclar/tir.js` | Tır: ayrı hız sınırı (85 km/s), yavaş ivme, havalı fren gecikmesi, yüksek kabin, konvoy | Evet |
| `araclar/arac.js` | Araç beyni: takip, şerit değiştirme, kavşak, ışık, DUR, rezervasyon takibi | İstersen |
| `merkez/merkez.js` | Hive merkez bilgisayarı: eşleştirme, canlı rota, görüş ötesi bilgi, tehlike yayını, yeşil dalga, konvoy | İstersen |
| `merkez/kavsak-yonetimi.js` | Işıksız kavşak: çatışma noktası bazlı geçiş izni | İstersen |
| `merkez/rota.js` | Yol bulma (Dijkstra) | Hayır |
| `sim/` | Fizik, kamera, haberleşme ağı, ölçüm, ekran | Hayır |
| `test/` | Ekransız testler (Node.js) | Sadece çalıştır |
| `SURUMLER.md` | Sürüm notları | Yeni sürümde bir satır ekle |

Her dosyanın başında Türkçe açıklama var. Bir dosyayı değiştirince sayfayı yenilemen yeterli. Yazım hatası yaparsan üstte kırmızı şerit hangi dosyanın hangi satırında sorun olduğunu söyler.

## Haritayı değiştirmek

`harita/sehir.js` iki listeden oluşur.

**Düğüm:** `['B2', 960, 560, 'isik', { faz: 33 }]`
- Konum metre cinsindendir. x sağa, y aşağı doğru artar.
- Tipler: `isik` (trafik ışığı), `dur` (dört yönlü DUR), `oncelik` (ana yol öncelikli; `ana: ['yol1','yol2']`), `gobek` (göbekli kavşak; `r: 28` halka yarıçapı), `giris` (araçların doğduğu ve gittiği kapı; `otomobil` ve `tir` ağırlıkları).
- Göbek için yalnızca merkez düğümünü yazman yeter: `['P2', 1760, 900, 'gobek', { r: 28, ad: 'Liman Göbeği' }]`. Ona bağlanan yollar halkaya kendiliğinden bağlanır.

**Yol:** `['c560_1', 'B1', 'B2', 1, 1, 50, { ad: 'İstiklal Caddesi' }]`
- Sırasıyla: id, başlangıç, bitiş, A→B şerit sayısı, B→A şerit sayısı, hız sınırı.
- Tek yönlü yol için B→A şerit sayısını 0 yap.
- **Çift yönlü yol her yönde tek şerittir** (bir gidiş, bir geliş). Fazlasını yazarsan 1 sayılır. Çok şerit yalnız tek yönlü yolda olur (otoyol kolu, rampa). Böylece şehirde iki şerit tek şeride sıkışmaz, kimse şerit değiştirmek için beklemez.
- **Sola dönüş cebi kendiliğinden açılır:** çift yönlü düz bir yol ışıklı, öncelikli ya da DUR kavşağına (en az 3 yol) varıyorsa, son 35 metresinde ikinci bir şerit açılır. Sola dönen bu şeride geçip bekler; düz gidenin önünü kesmez. Cep bir kavşak değildir: araçlar cebin bitimindeki asıl kavşağı görür, levhasına ve ışığına ona göre uyar. Kısa yolda cep yalnız önemli uçta açılır. İstemezsen yola `cepYok: true` yaz.
- Ek ayarlar: `ara: [[x,y],...]` kıvrım noktaları, `tirYasak: true`, `tirHiz: 40`, `kopru: [0.3, 0.7]` köprü olan kısım, `cepYok: true`.

Örnek: Lale Sokak'ı tırlara kapatmak için o satırın sonuna `tirYasak: true` ekle. Yeni bir kavşak için önce düğümü, sonra ona bağlanan yolları yaz.

Binalar `[x1, y1, x2, y2]` dikdörtgendir ve kameraların görüşünü keser. Kavşak köşesindeki bina, çapraz gelen aracın geç görülmesine yol açar. Hive'ın kavşaklarda fark yarattığı yer burasıdır.

## Rastgele şehir ve karakter sürgüsü

Panelin en üstünde **Şehir: Rastgele üretilen şehir** seçiliyken her açılışta, sürgüyü her bıraktığında ve 🎲'a her bastığında yeni bir şehir kurulur:

| Sürgü | Şehir |
|---|---|
| 🏘 Mahalle arası | Küçük adalar, dar sokaklar, 30–40 km/s, çok DUR levhası ve küçük göbekler, yarısına yakını tır yasak konut bölgesi, otoyol yok |
| Karışık | Bir ya da iki bulvar, mahalle, çoğunlukla bir otoyol kavşağı |
| Otoyol ağırlıklı 🛣 | Büyük adalar, 60–70 km/s bulvarlar, çoğunlukla ışık, iki ya da üç göbekli otoyol kavşağı, otoyoldan daha çok araç |

Her şehirde ayrıca liman kapıları, varsa kıvrımlı sahil yolu ve AVM otoparkı olur. Bütün kapılar arasında yol olduğu üretimde denetlenir. Aynı tohum ve aynı karakter her zaman aynı şehri verir; adres çubuğu ikisini de taşır.

İki tohum ayrıdır:
- **Harita tohumu** şehri belirler (adreste `harita=`).
- **Trafik tohumu** araçların ne zaman nereden çıkıp nereye gideceğini belirler (panelde, adreste `tohum=`).

Hive'ın üstünlüğü tek bir haritaya özgü mü, diye bakmak için aynı karşılaştırmayı birkaç şehirde koştur.

## Kavşak kuralları

- **Göbekli kavşak (KTK md. 57):** göbeğe gelen sürücü göbeğin içindekine yol verir. Girişte sıra önce gelenindir. Uzun bekleyen tır, karşıdaki rahatça yavaşlayabilecekse burnunu sokar (gerçekte de böyle olur).
- **Karşıdan gelen:** yolda karşı yön hiç beklenmez; her yönün kendi şeridi var. Kavşakta karşılıklı sola dönenler aynı anda döner (kavşak kutusu buna göre geniş, dönüş yolları çember yayı).
- **Işıklı kavşakta yeşilde kimse karşıdan geleni beklemez:** karşılıklı iki yolda da sola dönüş cebi varsa önce düz ve sağa gidenler, sonra sola dönenler kendi korumalı fazında yeşil yakar. Yalnız birinde cep varsa iki yön ayrı ayrı yeşil yakar. Yeşil yanınca çizgideki araç, kutudan hâlâ çıkmakta olan araç (yavaş tır) varsa onu bekler.
- **Işıksız öncelikli kavşakta** karşıdan düz gelene yalnız sola dönen yol verir (KTK); hive'da bu sırayı merkez verir.
- **Hive, ışıksız:** merkez her kavşakta aynı kuralla sıra verir. Önce kavşağın içindekiler, sonra göbekteki araçlar, sonra ilk izin isteyen. Geç kalıp iznini kaybeden araç sırasını kaybetmez. Kimseyle kesişmeyen hareketler (otoyolda ayrılma, göbekten çıkış) izin beklemez. Çıkış şeridinde yer yoksa izin ertelenir; böylece kimse kavşağın içinde kalıp tıkamaz.
- **Uzun araçlar:** dorsesi henüz kavşaktan çıkmamış tır, yanındaki ayrılan şeritteki araçlar tarafından da öndeki araç sayılır.

## Olaylar

Panelde **➕ Olay ekle** ya da alttaki **➕ Olay** düğmesi:

| Olay | Ne olur | Yer |
|---|---|---|
| 💥 Kaza | İki araçlık enkaz; 1, 2 ya da tüm şeritleri kapatır | Haritada dokun ya da rastgele |
| 🛻 Araç arızası | Bir şeritte duran araç | Şerit |
| 🚧 Yol çalışması | Bir şeridin 60 metresi kapanır | Şerit |
| ⛔ Yol kapatma | Yol iki yönde kapanır | Yol |
| 🚦 Işık arızası | Işıklar söner; araçlar kavşağı dört yönlü DUR gibi geçer | Işıklı kavşak |
| 📈 Trafik yoğunluğu | Seçilen kapıdan saatte ek araç (örn. liman vardiyası, sadece tır) ya da tüm şehirde talep katı | Kapı ya da tüm şehir |
| 🌧 Yağmur | Fren %30 zayıflar, kameralar %20 kısa görür | Tüm şehir |
| 🌫 Sis | Kameralar %60 kısa görür; otonom araçlar görebildiği mesafede durabileceği hıza iner | Tüm şehir |
| 📡 Ağ kesintisi | Merkezle bağlantı kopar (değer = paket kaybı %) | Tüm şehir |

"Ne zaman" ile hemen ya da birkaç dakika sonra başlatabilirsin. **🎲 Üret** önümüzdeki 30 dakikaya rastgele bir plan ekler. Olaylar plana yazılır. **Yeniden başlat** planı baştan oynatır. Karşılaştırma testi de aynı olayları her senaryoda aynı dakikada uygular. Böylece "kaza olunca hive mi daha iyi toparlıyor" sorusu adilce ölçülür.

Araçlar olayı haritadan bilmez. Kamerasıyla görür ya da hive merkezinden duyar. Merkez de olayı ancak bir araç görüp bildirince öğrenir: haritada mor halka merkezin bildiği tehlikeleri gösterir. Panelde merkezin öğrendiği tehlike, kapalı yol ve sönük ışık sayısı yazar.

Açılışta hep aynı olaylar olsun istiyorsan `olaylar.js` dosyasına yaz (örnekler dosyanın içinde).

## Ekrandan anlık müdahale

| Araç | Ne olur |
|---|---|
| ⚠ Engel | Tıkladığın şeride engel koyar. Engele tekrar dokununca kalkar. Araçlar ancak görünce fark eder. İlk gören hive aracı merkeze bildirir, merkez arkadakileri önceden uyarır |
| ⛔ Yol kapat/aç | Yolu iki yönde kapatır. Merkez bunu bilmez; bir araç kapalı girişi görüp bildirince herkesin rotasını değiştirir |
| 💥 Araca kaza | Dokunduğun aracı kazalı yapar (şeridi tıkar) |
| 📡 Ağı kes | Bütün paketleri düşürür. Hive araçları merkezsiz kalınca nasıl davranıyor, buradan görülür |

## Modlar ve karşılaştırma

| Senaryo | Ne |
|---|---|
| İnsan sürücüler | Tepki gecikmesi (~1 sn), dikkat dağınıklığı, kör nokta, bazen sinyal vermeme, limiti aşan sürücüler. Telefondaki navigasyonla gider |
| Bağımsız otonom | Bugünkü FSD gibi: 8 kamera, 360° görüş, ama merkez yok. Trafik bilgisi olmayan sıradan navigasyon kullanır |
| Karışık | Araçların bir kısmı hive'a bağlı, kalanı insan. Merkez bağlı olmayanları ancak hive araçlarının kameralarından görür |
| Hive, ışıklı | Merkeze bağlı. Canlı rota, görüş ötesi kuyruk ve kavşak bilgisi, tehlike yayını, yeşil dalga hız tavsiyesi, tır konvoyu |
| Hive, ışıksız | Yukarıdakine ek olarak trafik ışıkları kapanır. Araç kavşağa girmek için merkezden saat alır ve durmadan geçer |

Ölçülenler:
- **Verim:** tamamlanan yolculuk/saat, ortalama ve en kötü %5 yolculuk süresi, gecikme oranı (gerçek süre / serbest akış süresi), ortalama hız, durma sayısı, enerji (kWh/100 km, otomobil ve tır ayrı; frenle geri kazanım dahil).
- **Güvenlik:** çarpışma, yakın kaçış (çarpışmaya kalan süre TTC < 1,5 sn), kavşakta yakın geçiş (aynı noktadan iki aracın geçişi arasında 1 sn'den az: PET), sert fren, kırmızıda geçiş.
- **Ağ:** mesaj sayısı, gecikme, kayıp, bant genişliği. Merkezin yol eşleştirme doğruluğu.

Tek koşu tek tohumdur. Sağlam sonuç için birkaç farklı tohumla tekrarla. Sonuç ne çıkarsa tablo onu gösterir; hiçbir senaryo kazansın diye ayarlanmadı.

## Model ayrıntıları

- **Araç takibi:** ACC modeli (IDM + sabit ivme sezgisi). IDM'in, araya giren araçta aşırı fren yapma sorununu giderir.
- **Şerit değiştirme:** MOBIL benzeri. Kazanç, arkadakine verilen rahatsızlık ve nezaket katsayısı hesaba katılır. Tırlar 3+ şeritli yolda en sol şeride geçmez.
- **Kavşak:** her kavşak bağlantısının çatışma noktaları haritadan hesaplanır. Araçlar kameralarıyla gördükleri araçların sinyalinden niyetlerini tahmin eder. Hive araçları niyeti merkezden kesin bilir.
- **Işıksız kavşak:** merkez, her çatışma noktasında araçların bulunacağı zaman pencerelerini ayırır (0,8 sn pay, tırda 1,2 sn) ve çakışmayan en erken giriş saatini verir. Pencere başı aracın en hızlı, sonu en yavaş olası kalkışıyla hesaplanır. Sıra kuralı yukarıda (Kavşak kuralları). Hızını korursa erken varacak araç hemen rahat frenle gereken hıza iner ve o hızla gider, tam saatinde çizgide olur; çizgide bekleyen araç tam zamanında varacağı an kalkar. Tır otoyol birleşmesinde düz giderken yavaşlamaz; dönüşte kavşak içi hızı 9 m/s ile sınırlı.
- **Göbek:** `gobek` düğümü, bağlanan yollar arasında tek yönlü halka parçalarına açılır. Her bağlantı noktası ana yolu halka olan bir öncelik kavşağıdır.
- **Sola dönüş cebi:** yol ağı kurulurken yolun kavşağa yakın ucu ayrı bir parça olur (`~ka`/`~kb`), arada `cep` düğümü vardır. Algılama ve merkez bu düğümü atlar; araç asıl kavşaktaki çıkışını seçer, dünya onu cep ayrılmasında o çıkışa giden şeride geçirir. Yaklaşan trafiğe bakarken cebin gerisindeki yol parçası da görülür.
- **Fizik:** şerit üzerinde hareket, aktüatör gecikmesi, motor gücüyle sınırlı ivme. Çarpışma 2B gövdelerle (tır 3 parça) gerçekten kontrol edilir. Yani çarpışmalar kurguyla engellenmez; yanlış karar gerçekten kazaya döner.
- **Enerji:** yuvarlanma direnci + hava direnci + ivme. Frenle geri kazanım ve yardımcı yük dahil. Konvoyda arkadaki tır daha az hava direnci görür.

## Bilinen sınırlar

- Görüntü 2B ve sadedir; teknik ayrıntıya odaklanmak için bilerek böyle.
- Araçlar şerit merkezinde ilerler; direksiyon dinamiği yok. Şerit değiştirme yanal geçişle modellenir.
- Yaya, bisiklet, yokuş yok. Göbekler tek şeritlidir.
- Işık süreleri sabittir, talebe göre uzamaz. Korumalı sola dönüş fazı yeşilin yaklaşık üçte biri kadardır; yoğun kavşakta sola dönen bir iki döngü bekleyebilir.
- Merkez tek bir sunucu kabul edilir. Merkezin çökmesi "Ağı kes" ile denenebilir.

## Testler

Node.js ile, tarayıcı olmadan:

```
node test/t1_temel.js hive 300 rezervasyon     # 5 dakika koştur, özet bas
node test/t2_karsilastirma.js 10 42             # 5 senaryo, 10 dakika ölçüm, tohum 42
node test/t3_harita_olay.js 10 300              # 10 üretilmiş şehir (5 farklı karakter), rastgele olaylarla 5'er dakika
```
