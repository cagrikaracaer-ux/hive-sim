/* =====================================================================
   AYARLAR — ayarlar.js        (Bu dosyayı değiştirebilirsin)
   Simülasyonun açılıştaki ayarları. Çoğunu ekrandaki panelden de
   değiştirebilirsin; buradaki değerler varsayılandır.
   ===================================================================== */
var AYARLAR = {
  tohum: 42,                 // Aynı tohum = birebir aynı trafik (karşılaştırma için şart)

  /* ÇALIŞMA MODU
     'hive'     : araçlar merkeze bağlı, merkez onlara konum/komut gönderir
     'bagimsiz' : bugünkü otonom araçlar gibi; sadece kendi kameraları + sıradan navigasyon
     'insan'    : insan sürücü (tepki gecikmesi, dikkat dağınıklığı, kör noktalar) */
  mod: 'hive',
  hiveOrani: 1.0,            // hive modunda merkeze bağlı araç oranı (0-1). Gerisi aşağıdaki tipte
  bagliOlmayanlar: 'insan',  // 'insan' ya da 'bagimsiz'
  kavsakYonetimi: 'rezervasyon', // 'isik' ya da 'rezervasyon' (ışıksız kavşak; sadece %100 hive'da çalışır)

  /* TRAFİK TALEBİ */
  talep: 2600,               // saatte haritaya giren araç
  tirOrani: 0.12,            // tır payı (azınlık)

  /* ZAMAN */
  fizikAdimi: 0.05,          // saniye (20 Hz fizik)
  algilamaHz: 10,            // araç kameralarının işlem hızı
  telemetriHz: 5,            // araç → merkez veri gönderim sıklığı
  merkezKonumHz: 5,          // merkez → araç konum/komut sıklığı
  rotaYenilemeSn: 3,         // merkez rotaları kaç saniyede bir gözden geçirir

  /* HABERLEŞME (araç ↔ merkez) */
  ag: {
    gecikmeMs: 35,           // tek yön ortalama gecikme
    sapmaMs: 12,             // gecikme dalgalanması
    kayipOrani: 0.01,        // kaybolan paket oranı
  },

  /* KONUMLAMA */
  gnssSapma: 2.5,            // araçların kendi GPS hatası (metre). Merkez yol eşleştirmesiyle düzeltir.

  /* IŞIKLAR (haritada düğüme özel değer yoksa) */
  isik: { yesil: 26, sari: 3, tumKirmizi: 2 },

  /* OLAYLAR */
  kazaTemizlemeSn: 150,      // kaza yapan araçlar bu kadar sonra çekilir
  takilmaSn: 300,            // bu kadar hareketsiz kalan araç sistemden düşer (kilitlenme sayılır)

  /* KARŞILAŞTIRMA TESTİ */
  karsilastirma: { sureSn: 900, isinmaSn: 120 },
};
