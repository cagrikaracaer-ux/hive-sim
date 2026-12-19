# Sürümler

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
