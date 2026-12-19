/* Üretilen haritalar (farklı karakterlerde) ve olay planı testi.
   Kullanım: node test/t3_harita_olay.js [kaç harita] [saniye] */
const { yukle } = require('./ortam.js');
const HS = yukle();
const adet = +(process.argv[2] || 6), sure = +(process.argv[3] || 240);
let sorun = 0;
for (let tohum = 1; tohum <= adet; tohum++) {
  const karakter = ((tohum - 1) % 5) / 4;            // 0, 0.25, 0.5, 0.75, 1
  const h = HS.haritaUret(tohum * 101, AYARLAR.isik, karakter);
  const ayar = JSON.parse(JSON.stringify(AYARLAR));
  ayar.mod = ['hive', 'bagimsiz', 'insan'][tohum % 3];
  ayar.kavsakYonetimi = tohum % 2 ? 'rezervasyon' : 'isik';
  ayar.rastgeleOlay = { acik: true, siklik: 'cok', sureDk: sure / 60 };
  const t0 = Date.now();
  const D = new HS.Dunya(h, ayar);
  while (D.t < sure) {
    D.adim();
    for (const a of D.araclar.values()) if (!isFinite(a.s) || !isFinite(a.hiz) || !isFinite(a.x)) { console.log('NaN!', tohum, a.id); process.exit(1); }
  }
  const o = D.olcum.ozet(D.t, D);
  const olay = D.olaylar.liste;
  const basladi = olay.filter(x => x.durum !== 'bekliyor').length;
  console.log(`#${tohum * 101} ${h.ozet} | ${ayar.mod}/${ayar.kavsakYonetimi} | araç ${D.araclar.size} tamam ${o.tamam} çarpışma ${o.carpisma} takılan ${o.takilan} | olay ${basladi}/${olay.length} (${olay.map(x => x.tip).join(',')}) | ${((Date.now() - t0) / 1000).toFixed(1)} sn`);
  if (o.tamam === 0) { sorun++; console.log('  ! hiç yolculuk bitmedi'); }
  if (o.takilan > 2) { sorun++; console.log('  ! takılan araç çok'); }
}
console.log(sorun ? `${sorun} sorun` : 'tamam');
