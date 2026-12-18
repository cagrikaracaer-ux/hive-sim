/* Temel test: dünyayı başlatır, belirtilen modda birkaç dakika çalıştırır,
   çökme / NaN / mantıksızlık arar ve özet basar.
   Kullanım: node test/t1_temel.js [mod] [saniye] [kavsak] */
const { yukle } = require('./ortam.js');
const HS = yukle();
const mod = process.argv[2] || 'hive';
const sure = +(process.argv[3] || 300);
const ayar = JSON.parse(JSON.stringify(AYARLAR));
ayar.mod = mod;
if (process.argv[4]) ayar.kavsakYonetimi = process.argv[4];
if (process.argv[5]) ayar.hiveOrani = +process.argv[5];
const D = new HS.Dunya(HARITA, ayar);
const t0 = Date.now();
let sonRapor = 0;
while (D.t < sure) {
  D.adim();
  for (const a of D.araclar.values()) {
    if (!isFinite(a.s) || !isFinite(a.hiz) || !isFinite(a.x)) { console.log('NaN!', a.id, a.serit.no, a.s, a.hiz); process.exit(1); }
  }
  if (D.t - sonRapor >= 60) {
    sonRapor = D.t;
    const o = D.olcum.ozet(D.t, D);
    let dur = 0; for (const a of D.araclar.values()) if (a.hiz < 0.5) dur++;
    console.log(`t=${D.t.toFixed(0)} araç=${D.araclar.size} duran=${dur} bekleyen=${D.bekleyen.length} tamam=${o.tamam} çarpışma=${o.carpisma} yakın=${o.yakinKacis} kavşakYakın=${o.kavsakYakin} takılan=${o.takilan} hız=${o.ortHiz.toFixed(1)} gecikme=${o.gecikmeOrani.toFixed(2)} ms/adım=${((Date.now()-t0)/(D.t/0.05)).toFixed(2)}`);
  }
}
const o = D.olcum.ozet(D.t, D);
console.log(JSON.stringify(o, (k, v) => typeof v === 'number' ? +v.toFixed(3) : v));
console.log('merkez', JSON.stringify(D.merkez.ist), 'rez', JSON.stringify(D.merkez.ky.ist));
console.log('günlük son:', D.gunluk.slice(-12).map(g => g.t.toFixed(0) + ' ' + g.metin).join('\n'));
// durum dağılımı
const durum = {}; for (const a of D.araclar.values()) durum[a.beyin.durum] = (durum[a.beyin.durum] || 0) + 1;
console.log('durumlar', JSON.stringify(durum));
