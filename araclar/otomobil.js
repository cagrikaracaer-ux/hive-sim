/* =====================================================================
   OTOMOBİL — araclar/otomobil.js        (Bu dosyayı değiştirebilirsin)
   Tesla benzeri, yalnızca kamerayla yol gören elektrikli otomobil.
   Haritayı bilmez. Yolu, şeritleri, levhaları, ışıkları ve diğer
   araçları algılayıcı menzili içinde görür.

   Üç sürücü profili var:
     hive     : merkeze bağlı otonom araç
     bagimsiz : merkeze bağlı olmayan otonom araç (bugünkü FSD gibi)
     insan    : insan sürücü (karşılaştırma için kontrol grubu)
   ===================================================================== */
(function (g) {
  const HS = g.HS = g.HS || {};
  HS.AracTipleri = HS.AracTipleri || {};

  HS.AracTipleri.otomobil = {
    ad: 'Otomobil',
    uzunluk: 4.7,            // m
    genislik: 1.9,           // m
    kutle: 1900,             // kg
    azamiHiz: 150,           // km/s — aracın kendi sınırı; yasal sınırı levhadan okur
    azamiIvme: 3.0,          // m/s²
    tamGuc: 250,             // kW (yüksek hızda ivmeyi sınırlar)
    acilFren: 8.0,           // m/s² (ABS ile en sert fren)
    aktuatorTau: 0.15,       // sn — elektrik motoru/fren tepki gecikmesi
    yanalIvme: 2.6,          // m/s² — virajda konforlu yanal ivme
    seritDegistirmeSn: 3.0,

    enerji: {                // kWh/100 km hesabı için
      CdA: 0.52,             // hava direnci katsayısı × ön alan (m²)
      Crr: 0.010,            // yuvarlanma direnci
      verim: 0.90,           // akü → teker verimi
      geriKazanim: 0.65,     // frenlemede geri kazanılan enerji oranı
      yardimciW: 450,        // klima, bilgisayar vb. (W)
    },

    /* ALGILAYICI (kamera) */
    algilayici: {
      otonom: {
        menzil: 160,         // m
        gorusAcisi: 360,     // derece (8 kamera çevresel görüş)
        arkaMenzil: 100,     // m
        konumHata: 0.15,     // m + mesafenin %0.6'sı
        konumHataOran: 0.006,
        hizHata: 0.2,        // m/s
        tespitOlasiligi: 0.995,
        izSuresi: 0.6,       // sn — kaybolan nesneyi tahminle tutma süresi
        levhaOkuma: 0.99,
      },
      insan: {
        menzil: 130,
        gorusAcisi: 190,     // ön görüş
        arkaMenzil: 60,      // aynalar
        aynaAcisi: 50,       // arka ayna toplam açısı; arada kör nokta kalır
        konumHata: 0.6,
        konumHataOran: 0.03,
        hizHata: 1.0,
        tespitOlasiligi: 0.97,
        izSuresi: 1.5,
        levhaOkuma: 0.9,
      },
    },

    /* SÜRÜŞ DAVRANIŞI (IDM araç takip modeli + şerit değiştirme)
       T: istenen zaman aralığı (sn), s0: durunca bırakılan boşluk (m),
       a: rahat ivme, b: rahat fren, aralikKabul: kavşakta kabul edilen boşluk (sn),
       nezaket: şerit değiştirene yol verme isteği (0-1), tepki: karar gecikmesi (sn) */
    surus: {
      hive:     { T: 0.9, konvoyT: 0.6, s0: 2.0, a: 2.0, b: 2.5, aralikKabul: 2.2, nezaket: 0.6, tepki: 0.10 },
      bagimsiz: { T: 1.2, s0: 2.0, a: 2.0, b: 2.5, aralikKabul: 3.0, nezaket: 0.3, tepki: 0.15 },
      insan: {
        T: 1.4, Tsapma: 0.3, s0: 2.5, a: 1.8, b: 2.6, aralikKabul: 4.0, aralikSapma: 1.0,
        nezaket: 0.2, tepki: 1.0, tepkiSapma: 0.25,
        hizCarpani: 1.05, hizCarpaniSapma: 0.07,   // bazıları limiti aşar
        dikkatsizlikSaatte: 8, dikkatsizlikSn: 1.6, // telefona bakma vb.
        sinyalKullanimi: 0.85,                       // sinyal verme olasılığı
      },
    },
    renk: { hive: '#4aa3ff', bagimsiz: '#6ad48a', insan: '#c9c9c9' },
  };
})(typeof window !== 'undefined' ? window : globalThis);
