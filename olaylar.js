/* =====================================================================
   OLAY PLANI — olaylar.js        (Bu dosyayı değiştirebilirsin)
   ---------------------------------------------------------------------
   Simülasyon başlarken uygulanacak olaylar. Ekrandan ("➕ Olay")
   eklediklerin de aynı plana yazılır. Plan karşılaştırma testindeki
   her senaryoda aynı dakikada uygulanır, böylece adil kıyas olur.

   SATIR BİÇİMİ
     { tip, dk, sureDk, ...yer bilgisi }
     dk     : kaçıncı simülasyon dakikasında başlar (ilk 2 dk ısınmadır)
     sureDk : kaç dakika sürer

   TİPLER VE YER BİLGİSİ
     'kaza'     yol: 'yolId', yon: 'AB'|'BA', serit: 'bir'|'iki'|'hepsi'|0,1.., konum: 0-1
     'ariza'    yol, yon, serit (numara), konum
     'calisma'  yol, yon, serit (numara), konum    → 60 m şerit kapanır
     'kapatma'  yol                                → iki yön kapanır
     'isik'     dugum: 'dugumId' (ışıklı kavşak)   → ışıklar söner
     'yogunluk' kapi: 'girisDugumId', deger: saatte ek araç, tirli: true/false
                (kapi yazmazsan tüm şehrin talebi deger kadar katlanır, örn. 2)
     'yagmur', 'sis'                               → tüm şehir
     'ag'       deger: paket kaybı % (100 = tam kesinti)

   Yol ve düğüm id'leri harita/sehir.js içindedir. Tohumla üretilen
   haritalarda id'ler farklıdır; yerine x, y yazarsan en yakın yol seçilir:
     { tip: 'kaza', dk: 4, sureDk: 5, x: 1085, y: 560, serit: 'hepsi' }
   ===================================================================== */
var OLAYLAR = {
  // Tohumla rastgele olaylar da eklensin mi? siklik: 'az' | 'orta' | 'cok'
  rastgele: { acik: false, siklik: 'orta', sureDk: 30 },

  plan: [
    // Örnekler (başındaki // işaretini silersen çalışır):
    // { tip: 'kaza', dk: 4, sureDk: 6, yol: 'c560_2a', yon: 'AB', serit: 'hepsi', konum: 0.5 },
    // { tip: 'yogunluk', dk: 5, sureDk: 5, kapi: 'G1', deger: 1200, tirli: true },   // liman vardiya çıkışı
    // { tip: 'isik', dk: 6, sureDk: 6, dugum: 'B3' },
    // { tip: 'sis', dk: 8, sureDk: 6 },
  ],
};
