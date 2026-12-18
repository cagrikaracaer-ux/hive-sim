/* =====================================================================
   KARŞILAŞTIRMA TESTİ — sim/karsilastirma.js
   Aynı harita, aynı tohum, aynı trafik talebiyle farklı senaryoları
   ekransız (hızlı) koşturur ve ölçümleri yan yana koyar.
   İddia ("hive en verimli ve en güvenli") burada sınanır; sonuç ne
   çıkarsa o gösterilir.
   ===================================================================== */
(function (g) {
  'use strict';
  const HS = g.HS;

  HS.SENARYOLAR = [
    { kod: 'insan', ad: 'İnsan sürücüler (bugün)', ayar: { mod: 'insan' } },
    { kod: 'bagimsiz', ad: 'Bağımsız otonom (merkezsiz)', ayar: { mod: 'bagimsiz' } },
    { kod: 'karisik', ad: 'Karışık: %50 hive + %50 insan', ayar: { mod: 'hive', hiveOrani: 0.5, bagliOlmayanlar: 'insan', kavsakYonetimi: 'isik' } },
    { kod: 'hiveIsik', ad: 'Hive %100, ışıklı kavşak', ayar: { mod: 'hive', hiveOrani: 1, kavsakYonetimi: 'isik' } },
    { kod: 'hiveRez', ad: 'Hive %100, ışıksız (rezervasyon)', ayar: { mod: 'hive', hiveOrani: 1, kavsakYonetimi: 'rezervasyon' } },
  ];

  // Tablo satırları: [anahtar, etiket, birim, daha iyi: 'az'|'cok', ondalık]
  HS.KARSILASTIRMA_OLCULERI = [
    ['tamamSaat', 'Tamamlanan yolculuk', '/saat', 'cok', 0],
    ['ortHiz', 'Ağ ortalama hızı (tüm araçlar)', 'km/s', 'cok', 1],
    ['ortSure', 'Ort. yolculuk süresi (yalnız bitenler)', 'sn', 'az', 0],
    ['p95Sure', 'En kötü %5 yolculuk (bitenler)', 'sn', 'az', 0],
    ['gecikmeOrani', 'Gecikme oranı (bitenler)', '×', 'az', 2],
    ['durmaYolculuk', 'Durma / yolculuk', '', 'az', 2],
    ['kwhOto', 'Enerji, otomobil', 'kWh/100km', 'az', 1],
    ['kwhTir', 'Enerji, tır', 'kWh/100km', 'az', 0],
    ['carpisma', 'Çarpışma', 'adet', 'az', 0],
    ['carpisma1000km', 'Çarpışma / 1000 km', '', 'az', 1],
    ['yakinKacis100km', 'Yakın kaçış (TTC<1,5sn) / 100 km', '', 'az', 2],
    ['kavsakYakin100km', 'Kavşakta yakın geçiş (PET<1sn) / 100 km', '', 'az', 2],
    ['sertFren100km', 'Sert fren / 100 km', '', 'az', 1],
    ['kirmiziIhlal', 'Kırmızıda geçiş', 'adet', 'az', 0],
    ['takilan', 'Kilitlenen araç', 'adet', 'az', 0],
    ['agKbSn', 'Ağ trafiği', 'kB/sn', 'az', 0],
  ];

  class Karsilastirma {
    constructor(harita, temelAyar, senaryolar, sureSn, isinmaSn) {
      this.harita = harita;
      this.temel = JSON.parse(JSON.stringify(temelAyar));
      this.senaryolar = senaryolar || HS.SENARYOLAR;
      this.sure = sureSn; this.isinma = isinmaSn;
      this.i = 0; this.D = null; this.sonuclar = []; this.bitti = false;
    }
    _baslat() {
      const s = this.senaryolar[this.i];
      const ayar = Object.assign(JSON.parse(JSON.stringify(this.temel)), s.ayar);
      this.D = new HS.Dunya(this.harita, ayar);
      this.D.olcum.bas = this.isinma;
      this.basMs = Date.now();
    }
    // En çok `ms` milisaniye çalış; ilerlemeyi döndür
    adimla(ms) {
      if (this.bitti) return 1;
      const son = Date.now() + ms;
      if (!this.D) this._baslat();
      const hedef = this.isinma + this.sure;
      while (Date.now() < son) {
        for (let k = 0; k < 20 && this.D.t < hedef; k++) this.D.adim();
        if (this.D.t >= hedef) {
          const s = this.senaryolar[this.i];
          const o = this.D.olcum.ozet(this.D.t, this.D);
          o.kavsakYakin100km = o.km > 0 ? this.D.olcum.kavsakYakin / o.km * 100 : 0;
          o.merkez = Object.assign({}, this.D.merkez.ist);
          o.rez = Object.assign({}, this.D.merkez.ky.ist);
          o.sureMs = Date.now() - this.basMs;
          this.sonuclar.push({ kod: s.kod, ad: s.ad, ozet: o });
          this.i++; this.D = null;
          if (this.i >= this.senaryolar.length) { this.bitti = true; return 1; }
          this._baslat();
        }
      }
      return this.ilerleme();
    }
    ilerleme() {
      const n = this.senaryolar.length;
      const parca = this.D ? Math.min(1, this.D.t / (this.isinma + this.sure)) : 0;
      return (this.i + parca) / n;
    }
    // Tümünü bir kerede (Node testleri için)
    hepsi() { while (!this.bitti) this.adimla(1e9); return this.sonuclar; }
  }
  HS.Karsilastirma = Karsilastirma;

  // Sonuçlardan kısa, dürüst yorum
  HS.karsilastirmaYorumu = function (sonuclar) {
    const satir = [];
    const enIyi = (anahtar, yon) => {
      let en = null;
      for (const s of sonuclar) {
        const v = s.ozet[anahtar];
        if (en === null || (yon === 'az' ? v < en.ozet[anahtar] : v > en.ozet[anahtar])) en = s;
      }
      return en;
    };
    const ref = sonuclar.find(s => s.kod === 'insan') || sonuclar[0];
    const yuzde = (a, b) => (b ? ((a - b) / b) * 100 : 0);
    const hiz = enIyi('ortHiz', 'cok'), akis = enIyi('tamamSaat', 'cok'), enerji = enIyi('kwhOto', 'az'), durma = enIyi('durmaYolculuk', 'az');
    const guv = enIyi('carpisma1000km', 'az'), yk = enIyi('yakinKacis100km', 'az'), pet = enIyi('kavsakYakin100km', 'az');
    satir.push(`En yüksek akış: ${akis.ad} (${akis.ozet.tamamSaat.toFixed(0)} yolculuk/saat; ${ref.ad}: ${ref.ozet.tamamSaat.toFixed(0)}).`);
    satir.push(`Ağda en hızlı ilerleyen: ${hiz.ad} (${hiz.ozet.ortHiz.toFixed(1)} km/s). En az duran: ${durma.ad}. En az enerji (otomobil): ${enerji.ad}.`);
    satir.push(`En az çarpışma (1000 km başına): ${guv.ad}. En az yakın kaçış: ${yk.ad}. Kavşakta en az yakın geçiş: ${pet.ad}.`);
    const kazanan = [akis, hiz, durma, enerji, guv, yk, pet];
    const hiveKazandi = kazanan.filter(s => s.kod.startsWith('hive')).length;
    if (sonuclar.some(s => s.kod.startsWith('hive'))) satir.push(`Bu koşuda 7 başlık ölçütün ${hiveKazandi} tanesinde birinci bir hive senaryosu.`);
    satir.push('Yolculuk süresi yalnız biten yolculukları sayar: tıkanan senaryoda uzun yolculuklar bitmediği için süre iyi görünebilir. Akış ve ağ hızı bu yanılgıdan etkilenmez.');
    satir.push('Not: Tek koşu tek tohumdur. Sağlam sonuç için birkaç farklı tohumla tekrarlayın.');
    return satir;
  };
})(typeof window !== 'undefined' ? window : globalThis);
