# Sürümler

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
