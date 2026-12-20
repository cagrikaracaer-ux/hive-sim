# Sürümler

## 1.3.0 — 20 Aralık 2026
- Kural: çift yönlü yol her yönde tek şerittir (bir gidiş, bir geliş). Elle çizilmiş haritadaki 22 çift yönlü yol 1+1 oldu; üretici de böyle üretiyor. Fazlası yazılırsa 1 sayılır. Çok şerit yalnız otoyolda.
- İki şeritten tek şeride sıkışma kalmadı (göbek girişleri, bulvardan sokağa geçişler). Göbeğe girişte "soldaki sağdakini bekler" durumu da kalktı.
- **Sola dönüş cebi:** kavşağa varan çift yönlü yolun son 35 metresinde sola dönenler için ikinci şerit açılır. Sola dönen bekleyen, düz gideni tek şeritte tutmaz. Cep kavşak sayılmaz: araç, merkez ve rota cebin bitimindeki asıl kavşağı görür; araç seçtiği çıkışa göre doğru cep şeridine geçer.
- **Korumalı sola dönüş fazı:** ışıklı kavşakta önce düz ve sağa gidenler, sonra sola dönenler kendi fazında yanar. Cebi olmayan yaklaşım tek başına yanar. Yeşilde kimse karşıdan geleni beklemez.
- Karşılıklı sola dönenler birbirini beklemiyor: şehir kavşaklarının kutusu genişledi, dönüş yolları çember yayına göre çiziliyor (karşılıklı dönüş yolları arasında ~3 m).
- Hive ışıksız: izin saatinden erken varacak araç artık hemen rahat frenle gereken hıza iniyor (önceden geç frenleyip erken giriyordu). Tır otoyol birleşmesinde düz giderken 9 m/s'ye yavaşlatılmıyor; bu sınır yalnız dönüşte. Merkez, cebin başındaki ayrılmayı kavşak sanıp yanlış kavşak için "serbest geçiş" vermiyor; mesafesi tutmayan izin isteğine cevap vermiyor.
- Dorsesi önceki kavşağın kutusundaki tır, kutudan çıktıktan sonra da rahat durabilecekse sıradaki kavşak için fren yapmıyor, önce kutuyu boşaltıyor.
- Düzeltmeler (ışıklı ve öncelikli kavşak):
  - Yeşil yanınca çizgide duran araç, kutudan hâlâ çıkmakta olan araca (yavaş tır) yol vermiyordu: "durabilir miyim" sorusu çizgide yanlışlıkla "hayır" diyordu. Çıkış doluyken kutuya girmeme kuralı da çizgide bekleyende artık işliyor.
  - Kutuda duran ya da yavaşça kalkan araç "hep böyle yavaş gidecek" sanılıyordu; artık her an hızlanabileceği hesaba katılıyor.
  - Çizgide duramayacak kadar yakın araç, çatışma noktasından önce durabiliyorsa kutunun içinde orada duruyor (son çare).
  - DUR kavşağında aynı anda duranlarda sağdaki önce geçer (KTK: sağdan gelene yol ver); çizgisinden kalkmış araca yol verilir.
  - Hive aracı sarının ne kadar süreceğini biliyor: sarı bitmeden geçemeyecekse ve durabiliyorsa duruyor.
  - Olaylar (arıza, kaza, yol çalışması) bir aracın burnunun dibinde ya da tırın dorsesinin üstünde belirmiyor; yer yoksa birkaç saniye sonra yeniden deneniyor.
- Algılama: kamera aracın önünden bakıyor (önceden gövde merkezinden). Uzun tırda yan şeritteki araç, hemen öndeki aracı "örtüp" görünmez yapıyordu; bir arka arkaya çarpışma buydu.
- Uzaktan bakınca büyütülerek çizilen araçlar şerit aralığından geniş çizilmiyor.
- Karşılaştırma (elle çizilmiş harita, 10 dk, 2600 araç/saat, tohum 42 / 7):

  | Senaryo | Yolculuk/saat | Çarpışma / 1000 km | Kırmızıda geçiş | Durma / yolculuk |
  |---|---|---|---|---|
  | İnsan | 582 / 414 | 201 / 201 | 107 / 101 | 2,3 / 1,9 |
  | Bağımsız otonom | 924 / 852 | 0 / 1,7 | 1 / 0 | 2,9 / 2,5 |
  | Karışık (%50 hive) | 1062 / 750 | 51 / 74 | 45 / 59 | 2,9 / 2,8 |
  | Hive, ışıklı | 1278 / 1212 | 0 / 0 | 0 / 0 | 2,9 / 2,9 |
  | Hive, ışıksız | 1608 / 1626 | 0 / 0 | 0 / 0 | 0,5 / 0,5 |

  Şehir yolları 2+2'den 1+1'e indiği için bütün senaryolarda akış 1.2.0'dan düşük. Hive ışıksız yine açık ara en yüksek akışta ve çarpışmasız; hive ışıklı da artık çarpışmasız.

## 1.2.0 — 19 Aralık 2026
- Göbekli kavşak (`gobek` düğüm tipi). Girecek araç göbektekine yol verir (KTK md. 57), girişte sıra önce gelenin. Elle çizilmiş haritada iki otoyol kavşağı ve liman kavşağı göbek oldu.
- Rastgele şehir: sayfa her açılışta yeni şehir kurar, tohum sorulmaz. **Şehir karakteri** sürgüsü: mahalle arası ↔ otoyol ağırlıklı. Adres: `?harita=777&karakter=70`.
- Hive ışıksız kavşak sırası yenilendi: kalıcı ilk-gelen sırası, göbekteki önce, aynı şeritte sollama yok, kesişmeyen harekete beklemeden geçiş, kavşağın içinden sıradaki kavşağa erken izin, duran aracın kalkış anına göre izin saati, çıkış şeridi doluysa erteleme.
- Tırların aşırı beklemesi düzeldi: kavşak başına ortalama tır gecikmesi 20,8 sn'den yaklaşık 8 sn'ye indi (hive ışıksız, elle çizilmiş harita). Otoyolda ayrılma noktalarında duran tır kalmadı.
- Karşılaştırma (elle çizilmiş harita, 10 dk, 2600 araç/saat, tohum 42 / 7): hive ışıksız 1764 / 1770 yolculuk/saat ve 0 çarpışma; insan 708 / 600 yolculuk/saat.
- Algılama: dorsesi kavşakta kalan tır, ayrılan kardeş şeritten de görülür. Göbek girişinde birleşme kuralı: arkadaki rahatça takılabiliyorsa girilir.

## 1.1.0 — 19 Aralık 2026
- Harita tohumu: her sayı farklı, geçerli bir şehir üretir (ızgara, mahalle, liman, otoyol kavşakları, sahil yolu, AVM). Adres: `?harita=777`.
- Olaylar: kaza, araç arızası, yol çalışması, yol kapatma, ışık arızası, trafik yoğunluğu, yağmur, sis, ağ kesintisi. Hemen ya da planlı; rastgele plan üretme; `olaylar.js` dosyası.
- Karşılaştırma testi olay planını her senaryoda aynı anda uygular.
- Düzeltmeler: aynı şeritten dönen araçların öndeki araç olarak görülmesi, yeşilde kalkan aracın kavşağa varış tahmini, çarpışma kutusu payı.

## 1.0.0 — 18 Aralık 2026
- İlk sürüm: 2,4 × 1,3 km'lik şehir (otoyol, iki kavşak, ızgara merkez, DUR levhalı mahalle, liman, kıvrımlı sahil yolu, AVM).
- Haritayı bilmeyen, kamerayla gören otomobil ve tır (ayrı hız sınırı).
- Hive merkez bilgisayarı: yol eşleştirme, canlı rota ve yük dengeleme, görüş ötesi bilgi, tehlike yayını, yeşil dalga, tır konvoyu, ışıksız kavşak rezervasyonu.
- İnsan sürücü ve bağımsız otonom kontrol grupları; karşılaştırma testi ve CSV çıktısı.
- Ekrandan müdahale: engel, yol kapatma, kaza, ağ kesintisi.
