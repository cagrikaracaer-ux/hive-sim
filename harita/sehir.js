/* =====================================================================
   HARİTA — sehir.js        (Bu dosyayı değiştirebilirsin)
   ---------------------------------------------------------------------
   Araçlar bu dosyayı GÖRMEZ. Yolu kameralarıyla görerek ilerlerler.
   Haritayı yalnızca fizik motoru (gerçek dünya) ve Hive merkez
   bilgisayarı bilir. Merkez de sonradan yapılan değişiklikleri
   (kapanan yol, kaza, engel) ancak araçlar görüp bildirince öğrenir.

   BİRİMLER: metre. x sağa, y AŞAĞI doğru artar. Hız km/s.
   Kaydedip sayfayı yenilemen yeterli. Hata yaparsan üstte kırmızı
   şerit hangi satırda sorun olduğunu söyler.

   DÜĞÜM TİPLERİ
     'isik'    : trafik ışıklı kavşak. ek: { yesil: saniye, faz: kaydırma sn,
                 fazlar: [['yolId','yolId'], ['yolId']] }  (fazlar verilmezse
                 karşılıklı yollar otomatik eşleşir)
     'dur'     : dört yönlü DUR levhası (önce gelen önce geçer)
     'oncelik' : ana yol öncelikli kavşak / birleşme. ek: { ana: ['yolId','yolId'] }
     'gobek'   : göbekli (dönel) kavşak. ek: { r: halka yarıçapı m, ad: 'Liman Göbeği' }
                 Düğüm göbeğin merkezidir; bağlanan yollar halkaya kendiliğinden
                 bağlanır. Halka saat yönünün tersine döner. Girecek araç
                 göbektekine yol verir (KTK md. 57). Yolların ilk kıvrım noktası
                 halkadan en az 8 m dışarıda olmalı.
     'giris'   : harita kenarı ya da otopark. Araçlar buradan doğar ve buraya
                 gider. ek: { ad, otomobil: ağırlık, tir: ağırlık }

   YOL SÜTUNLARI
     id, başlangıç düğümü, bitiş düğümü, A→B şerit, B→A şerit, hız (km/s), ek
     ek: { ad, ara: [[x,y],...] (kıvrım noktaları), tirYasak: true,
           tirHiz: km/s, kopru: [0.3, 0.65] (yolun köprü olan kısmı, 0-1),
           kaydir: m (şeritleri sağa kaydır; hızlanma şeridi hizası için) }
     Tek yönlü yol için B→A şerit = 0.
     Çift yönlü yol her yönde TEK şerittir (bir gidiş, bir geliş): iki şerit
     tek şeride sıkışmasın. Fazlası yazılırsa 1 sayılır. Çok şerit yalnız
     tek yönlü yolda olur (otoyol kolu, rampa).
   ===================================================================== */
var HARITA = {
  ad: 'Hive Şehir v1',
  genislik: 2400,
  yukseklik: 1300,
  seritGenisligi: 3.5,
  merkez: { x: 1085, y: 455, ad: 'HIVE MERKEZ' },   // merkez bilgisayarın ekrandaki yeri

  dugumler: [
    // id        x     y     tip        ek
    // --- Otoyol doğuya giden kol (y=180) ---
    ['HE0',      0,  180, 'giris',   { ad: 'Otoyol Batı', otomobil: 4, tir: 3 }],
    ['HE_d1',  560,  180, 'oncelik', { ana: ['o_e1', 'o_e2'] }],
    ['HE_m1',  860,  180, 'oncelik', { ana: ['o_e2', 'o_e3'] }],   // rampa katılır → hızlanma şeridi
    ['HE_m1b',1110,  180, 'oncelik', {}],                          // hızlanma şeridi biter (fermuar)
    ['HE_d2', 1610,  180, 'oncelik', { ana: ['o_e3b', 'o_e4'] }],
    ['HE_m2', 1910,  180, 'oncelik', { ana: ['o_e4', 'o_e5'] }],
    ['HE_m2b',2160,  180, 'oncelik', {}],
    ['HE9',   2400,  180, 'giris',   { ad: 'Otoyol Doğu', otomobil: 4, tir: 3 }],
    // --- Otoyol batıya giden kol (y=150) ---
    ['HW9',   2400,  150, 'giris',   { ad: 'Otoyol Doğu', otomobil: 4, tir: 3 }],
    ['HW_d2', 1910,  150, 'oncelik', { ana: ['o_w1', 'o_w2'] }],
    ['HW_m2', 1610,  150, 'oncelik', { ana: ['o_w2', 'o_w3'] }],
    ['HW_m2b',1360,  150, 'oncelik', {}],
    ['HW_d1',  860,  150, 'oncelik', { ana: ['o_w3b', 'o_w4'] }],
    ['HW_m1',  560,  150, 'oncelik', { ana: ['o_w4', 'o_w5'] }],
    ['HW_m1b', 310,  150, 'oncelik', {}],
    ['HW0',      0,  150, 'giris',   { ad: 'Otoyol Batı', otomobil: 4, tir: 3 }],
    // --- Otoyol kavşakları ---
    ['I1',     710,  243, 'gobek',   { r: 28, ad: 'Batı Kavşağı' }],
    ['I2',    1760,  243, 'gobek',   { r: 28, ad: 'Liman Kavşağı' }],
    // --- Şehir merkezi ızgarası ---
    ['A1',     710,  340, 'isik',    { faz: 0 }],
    ['A2',     960,  340, 'isik',    { faz: 17 }],
    ['A3',    1210,  340, 'isik',    { faz: 34 }],
    ['A4',    1460,  340, 'oncelik', { ana: ['c340_3', 'c340_4'] }],
    ['D1',    1760,  340, 'isik',    { faz: 10 }],
    ['B1',     710,  560, 'isik',    { faz: 16 }],
    ['B2',     960,  560, 'isik',    { faz: 33 }],
    ['M0',    1085,  560, 'oncelik', { ana: ['c560_2a', 'c560_2b'] }],
    ['B3',    1210,  560, 'isik',    { faz: 50 }],
    ['B4',    1460,  560, 'isik',    { faz: 7 }],
    ['P1',    1760,  560, 'isik',    { faz: 25, yesil: 30 }],
    ['C1',     710,  780, 'isik',    { faz: 32 }],
    ['C2',     960,  780, 'dur',     {}],
    ['C3',    1210,  780, 'isik',    { faz: 6 }],
    ['C4',    1460,  780, 'dur',     {}],
    ['AVM',   1085,  665, 'giris',   { ad: 'AVM Otoparkı', otomobil: 6, tir: 0 }],
    // --- Batı mahallesi (DUR levhalı, tır yasak) ---
    ['W1',       0,  340, 'giris',   { ad: 'Mahalle Kuzey', otomobil: 2, tir: 0 }],
    ['W3',       0,  560, 'giris',   { ad: 'Mahalle Orta', otomobil: 2, tir: 0 }],
    ['W2',       0,  780, 'giris',   { ad: 'Mahalle Güney', otomobil: 2, tir: 0 }],
    ['R1',     250,  340, 'dur',     {}],
    ['R2',     450,  340, 'dur',     {}],
    ['R3',     250,  560, 'dur',     {}],
    ['R4',     450,  560, 'dur',     {}],
    ['R5',     250,  780, 'dur',     {}],
    ['R6',     450,  780, 'dur',     {}],
    // --- Liman bölgesi ---
    ['P2',    1760,  900, 'gobek',   { r: 28, ad: 'Liman Göbeği' }],
    ['G1',    2400,  560, 'giris',   { ad: 'Liman Kapısı 1', otomobil: 1, tir: 7 }],
    ['G2',    2400,  900, 'giris',   { ad: 'Liman Kapısı 2', otomobil: 0.5, tir: 7 }],
    // --- Sahil yolu ---
    ['S0',       0, 1080, 'giris',   { ad: 'Sahil Batı', otomobil: 2, tir: 0.5 }],
    ['S1',     710, 1060, 'oncelik', { ana: ['s1', 's2'] }],
    ['S2',    1210, 1090, 'oncelik', { ana: ['s2', 's3'] }],
    ['S3',    1460, 1070, 'oncelik', { ana: ['s3', 's4'] }],
    ['U1',    1210, 1300, 'giris',   { ad: 'Güney Çıkışı', otomobil: 2, tir: 1.5 }],
  ],

  yollar: [
    // id        baş      bitiş   A→B B→A km/s  ek
    // --- Otoyol (3+3 şerit, ayrı kollar) ---
    // Rampa katıldıktan sonra 250 m boyunca 4 şerit (sağda hızlanma şeridi), sonra 3'e düşer.
    ['o_e1',  'HE0',    'HE_d1',  3, 0, 120, { ad: 'Otoyol D-100' }],
    ['o_e2',  'HE_d1',  'HE_m1',  3, 0, 120, { ad: 'Otoyol D-100' }],
    ['o_e3',  'HE_m1',  'HE_m1b', 4, 0, 120, { ad: 'Otoyol D-100 (hızlanma şeridi)', kaydir: 1.75 }],
    ['o_e3b', 'HE_m1b', 'HE_d2',  3, 0, 120, { ad: 'Otoyol D-100' }],
    ['o_e4',  'HE_d2',  'HE_m2',  3, 0, 120, { ad: 'Otoyol D-100' }],
    ['o_e5',  'HE_m2',  'HE_m2b', 4, 0, 120, { ad: 'Otoyol D-100 (hızlanma şeridi)', kaydir: 1.75 }],
    ['o_e5b', 'HE_m2b', 'HE9',    3, 0, 120, { ad: 'Otoyol D-100' }],
    ['o_w1',  'HW9',    'HW_d2',  3, 0, 120, { ad: 'Otoyol D-100' }],
    ['o_w2',  'HW_d2',  'HW_m2',  3, 0, 120, { ad: 'Otoyol D-100' }],
    ['o_w3',  'HW_m2',  'HW_m2b', 4, 0, 120, { ad: 'Otoyol D-100 (hızlanma şeridi)', kaydir: 1.75 }],
    ['o_w3b', 'HW_m2b', 'HW_d1',  3, 0, 120, { ad: 'Otoyol D-100' }],
    ['o_w4',  'HW_d1',  'HW_m1',  3, 0, 120, { ad: 'Otoyol D-100' }],
    ['o_w5',  'HW_m1',  'HW_m1b', 4, 0, 120, { ad: 'Otoyol D-100 (hızlanma şeridi)', kaydir: 1.75 }],
    ['o_w5b', 'HW_m1b', 'HW0',    3, 0, 120, { ad: 'Otoyol D-100' }],
    // --- Rampalar (tek şerit, 60). Batı yönü rampaları otoyolun üstünden köprüyle geçer ---
    ['r1', 'HE_d1', 'I1',    1, 0, 60, { ad: 'Batı çıkış rampası', ara: [[600, 192], [640, 222], [662, 250]] }],
    ['r2', 'I1',    'HE_m1', 1, 0, 60, { ad: 'Batı giriş rampası', ara: [[758, 250], [780, 222], [820, 192]] }],
    ['r3', 'HW_d1', 'I1',    1, 0, 60, { ad: 'Batı köprülü rampa', ara: [[825, 128], [775, 120], [750, 140], [742, 190], [733, 214]], kopru: [0.54, 0.86] }],
    ['r4', 'I1',    'HW_m1', 1, 0, 60, { ad: 'Batı köprülü rampa', ara: [[687, 214], [678, 190], [670, 140], [645, 120], [612, 130]], kopru: [0.14, 0.46] }],
    ['r5', 'HE_d2', 'I2',    1, 0, 60, { ad: 'Liman çıkış rampası', ara: [[1650, 192], [1690, 222], [1712, 250]] }],
    ['r6', 'I2',    'HE_m2', 1, 0, 60, { ad: 'Liman giriş rampası', ara: [[1808, 250], [1830, 222], [1870, 192]] }],
    ['r7', 'HW_d2', 'I2',    1, 0, 60, { ad: 'Liman köprülü rampa', ara: [[1875, 128], [1825, 120], [1800, 140], [1792, 190], [1783, 214]], kopru: [0.54, 0.86] }],
    ['r8', 'I2',    'HW_m2', 1, 0, 60, { ad: 'Liman köprülü rampa', ara: [[1737, 214], [1728, 190], [1720, 140], [1695, 120], [1662, 130]], kopru: [0.14, 0.46] }],
    ['b_i1', 'I1', 'A1', 1, 1, 50, { ad: 'Bulvar bağlantısı' }],
    ['b_i2', 'I2', 'D1', 1, 1, 50, { ad: 'Liman bağlantısı' }],
    // --- Dikey caddeler ---
    ['a710_1', 'A1', 'B1', 1, 1, 50, { ad: 'Atatürk Bulvarı' }],
    ['a710_2', 'B1', 'C1', 1, 1, 50, { ad: 'Atatürk Bulvarı' }],
    ['a710_3', 'C1', 'S1', 1, 1, 50, { ad: 'Atatürk Bulvarı' }],
    ['a960_1', 'A2', 'B2', 1, 1, 50, { ad: 'Lale Sokak' }],
    ['a960_2', 'B2', 'C2', 1, 1, 50, { ad: 'Lale Sokak' }],
    ['a1210_1', 'A3', 'B3', 1, 1, 50, { ad: 'İnönü Caddesi' }],
    ['a1210_2', 'B3', 'C3', 1, 1, 50, { ad: 'İnönü Caddesi' }],
    ['a1210_3', 'C3', 'S2', 1, 1, 50, { ad: 'İnönü Caddesi' }],
    ['a1210_4', 'S2', 'U1', 1, 1, 70, { ad: 'Güney Yolu' }],
    ['a1460_1', 'A4', 'B4', 1, 1, 50, { ad: 'Fener Sokak' }],
    ['a1460_2', 'B4', 'C4', 1, 1, 50, { ad: 'Fener Sokak' }],
    ['a1460_3', 'C4', 'S3', 1, 1, 50, { ad: 'Fener Sokak' }],
    ['l_d1p1', 'D1', 'P1', 1, 1, 50, { ad: 'Liman Yolu' }],
    ['l_p1p2', 'P1', 'P2', 1, 1, 50, { ad: 'Liman Yolu' }],
    // --- Yatay caddeler ---
    ['c340_r1', 'W1', 'R1', 1, 1, 30, { ad: 'Çınar Sokak', tirYasak: true }],
    ['c340_r2', 'R1', 'R2', 1, 1, 30, { ad: 'Çınar Sokak', tirYasak: true }],
    ['c340_r3', 'R2', 'A1', 1, 1, 30, { ad: 'Çınar Sokak', tirYasak: true }],
    ['c340_1', 'A1', 'A2', 1, 1, 50, { ad: 'Cumhuriyet Caddesi' }],
    ['c340_2', 'A2', 'A3', 1, 1, 50, { ad: 'Cumhuriyet Caddesi' }],
    ['c340_3', 'A3', 'A4', 1, 1, 50, { ad: 'Cumhuriyet Caddesi' }],
    ['c340_4', 'A4', 'D1', 1, 1, 50, { ad: 'Cumhuriyet Caddesi' }],
    ['c560_r1', 'W3', 'R3', 1, 1, 30, { ad: 'Akasya Sokak', tirYasak: true }],
    ['c560_r2', 'R3', 'R4', 1, 1, 30, { ad: 'Akasya Sokak', tirYasak: true }],
    ['c560_r3', 'R4', 'B1', 1, 1, 30, { ad: 'Akasya Sokak', tirYasak: true }],
    ['c560_1',  'B1', 'B2', 1, 1, 50, { ad: 'İstiklal Caddesi' }],
    ['c560_2a', 'B2', 'M0', 1, 1, 50, { ad: 'İstiklal Caddesi' }],
    ['c560_2b', 'M0', 'B3', 1, 1, 50, { ad: 'İstiklal Caddesi' }],
    ['c560_3',  'B3', 'B4', 1, 1, 50, { ad: 'İstiklal Caddesi' }],
    ['c560_4',  'B4', 'P1', 1, 1, 50, { ad: 'İstiklal Caddesi' }],
    ['l_p1g1',  'P1', 'G1', 1, 1, 50, { ad: 'Liman Kapısı Yolu' }],
    ['c780_r1', 'W2', 'R5', 1, 1, 30, { ad: 'Ihlamur Sokak', tirYasak: true }],
    ['c780_r2', 'R5', 'R6', 1, 1, 30, { ad: 'Ihlamur Sokak', tirYasak: true }],
    ['c780_r3', 'R6', 'C1', 1, 1, 30, { ad: 'Ihlamur Sokak', tirYasak: true }],
    ['c780_1', 'C1', 'C2', 1, 1, 50, { ad: 'Okul Caddesi' }],
    ['c780_2', 'C2', 'C3', 1, 1, 30, { ad: 'Okul Caddesi (okul bölgesi)' }],
    ['c780_3', 'C3', 'C4', 1, 1, 50, { ad: 'Okul Caddesi' }],
    // --- Mahalle içi dikey sokaklar ---
    ['v250_1', 'R1', 'R3', 1, 1, 30, { ad: 'Gül Sokak', tirYasak: true }],
    ['v250_2', 'R3', 'R5', 1, 1, 30, { ad: 'Gül Sokak', tirYasak: true }],
    ['v450_1', 'R2', 'R4', 1, 1, 30, { ad: 'Menekşe Sokak', tirYasak: true }],
    ['v450_2', 'R4', 'R6', 1, 1, 30, { ad: 'Menekşe Sokak', tirYasak: true }],
    // --- AVM ve liman ---
    ['avm',    'M0', 'AVM', 1, 1, 30, { ad: 'AVM girişi', tirYasak: true }],
    ['l_p2g2', 'P2', 'G2',  1, 1, 50, { ad: 'Liman Kapısı Yolu' }],
    // --- Sahil yolu (kıvrımlı, 70) ---
    ['s1', 'S0', 'S1', 1, 1, 70, { ad: 'Sahil Yolu', ara: [[150, 1120], [330, 1110], [520, 1040]] }],
    ['s2', 'S1', 'S2', 1, 1, 70, { ad: 'Sahil Yolu', ara: [[850, 1100], [1030, 1110]] }],
    ['s3', 'S2', 'S3', 1, 1, 70, { ad: 'Sahil Yolu', ara: [[1330, 1050]] }],
    ['s4', 'S3', 'P2', 1, 1, 70, { ad: 'Sahil Yolu', ara: [[1560, 1080], [1680, 980]] }],
  ],

  /* Binalar: [x1, y1, x2, y2] dikdörtgen. Kameraların görüşünü keser
     (kavşak köşelerinde çapraz trafik geç görülür). */
  binalar: [
    [725, 355, 945, 545], [975, 355, 1195, 545], [1225, 355, 1445, 545], [1475, 355, 1745, 545],
    [725, 575, 945, 765], [975, 575, 1070, 765], [1100, 575, 1195, 765], [1225, 575, 1445, 765], [1475, 575, 1745, 765],
    [725, 795, 945, 1035], [975, 795, 1195, 1045], [1225, 795, 1445, 1030],
    [15, 355, 235, 545], [265, 355, 435, 545], [465, 355, 695, 545],
    [15, 575, 235, 765], [265, 575, 435, 765], [465, 575, 695, 765],
    [15, 795, 235, 1040], [265, 795, 435, 1030], [465, 795, 695, 1010],
    [1800, 575, 2385, 885], [1775, 355, 2385, 545],
  ],

  /* Ekranda bölge adları (sadece görsel) */
  etiketler: [
    { ad: 'OTOYOL D-100', x: 1240, y: 120 },
    { ad: 'MERKEZ', x: 1085, y: 700 },
    { ad: 'MAHALLE', x: 350, y: 660 },
    { ad: 'LİMAN', x: 2080, y: 720 },
    { ad: 'SAHİL', x: 520, y: 1160 },
  ],
};
