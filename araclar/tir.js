/* =====================================================================
   TIR — araclar/tir.js        (Bu dosyayı değiştirebilirsin)
   Elektrikli çekici + dorse (semi truck). Trafiğin azınlığı.
   Hız sınırı otomobilden farklıdır: yol levhası ne derse desin
   azamiHiz'i geçmez. Haritada bir yola 'tirHiz' yazılırsa o geçerlidir.
   Kabini yüksek olduğu için kameraları otomobillerin üstünden görür.
   ===================================================================== */
(function (g) {
  const HS = g.HS = g.HS || {};
  HS.AracTipleri = HS.AracTipleri || {};

  HS.AracTipleri.tir = {
    ad: 'Tır',
    uzunluk: 16.5,
    genislik: 2.55,
    kutle: 32000,            // yüklü
    azamiHiz: 85,            // km/s — TIR HIZ SINIRI (otoyolda bile bunu geçmez)
    azamiIvme: 0.9,
    tamGuc: 450,             // kW — yüksek hızda ivme hızla düşer
    acilFren: 5.0,
    aktuatorTau: 0.45,       // havalı fren gecikmesi
    yanalIvme: 1.4,          // devrilmemek için virajda yavaş
    seritDegistirmeSn: 5.0,
    yuksekKabin: true,       // otomobillerin üstünden görür

    enerji: {
      CdA: 6.2,
      Crr: 0.0055,
      verim: 0.88,
      geriKazanim: 0.55,
      yardimciW: 2500,
      konvoyKazanci: 0.12,   // konvoyda arkadaki tırın hava direnci düşüşü (%12)
    },

    algilayici: {
      otonom: {
        menzil: 200, gorusAcisi: 360, arkaMenzil: 120,
        konumHata: 0.15, konumHataOran: 0.006, hizHata: 0.2,
        tespitOlasiligi: 0.995, izSuresi: 0.6, levhaOkuma: 0.99,
      },
      insan: {
        menzil: 160, gorusAcisi: 200, arkaMenzil: 70, aynaAcisi: 60,
        konumHata: 0.6, konumHataOran: 0.03, hizHata: 1.0,
        tespitOlasiligi: 0.97, izSuresi: 1.5, levhaOkuma: 0.92,
      },
    },

    surus: {
      hive:     { T: 1.1, konvoyT: 0.7, s0: 3.0, a: 0.6, b: 1.5, aralikKabul: 3.0, nezaket: 0.6, tepki: 0.10 },
      bagimsiz: { T: 1.8, s0: 3.0, a: 0.6, b: 1.5, aralikKabul: 4.5, nezaket: 0.3, tepki: 0.15 },
      insan: {
        T: 2.0, Tsapma: 0.4, s0: 3.5, a: 0.55, b: 1.6, aralikKabul: 5.5, aralikSapma: 1.2,
        nezaket: 0.3, tepki: 1.1, tepkiSapma: 0.25,
        hizCarpani: 1.0, hizCarpaniSapma: 0.04,
        dikkatsizlikSaatte: 6, dikkatsizlikSn: 1.6,
        sinyalKullanimi: 0.9,
      },
    },
    renk: { hive: '#ffb347', bagimsiz: '#e0a050', insan: '#a08060' },
  };
})(typeof window !== 'undefined' ? window : globalThis);
