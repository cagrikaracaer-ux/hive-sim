/* Karşılaştırma testi (ekransız). Tarayıcıdaki "Karşılaştır" düğmesinin aynısı.
   Kullanım: node test/t2_karsilastirma.js [ölçüm dakikası] [tohum] [talep] */
const { yukle } = require('./ortam.js');
const HS = yukle();
const dk = +(process.argv[2] || 10), tohum = +(process.argv[3] || 42);
const ayar = JSON.parse(JSON.stringify(AYARLAR));
ayar.tohum = tohum;
if (process.argv[4]) ayar.talep = +process.argv[4];
const K = new HS.Karsilastirma(HARITA, ayar, HS.SENARYOLAR, dk * 60, ayar.karsilastirma.isinmaSn);
const t0 = Date.now();
while (!K.bitti) { K.adimla(5000); process.stderr.write(`\r%${(K.ilerleme() * 100).toFixed(0)} `); }
process.stderr.write(`\n${((Date.now() - t0) / 1000).toFixed(0)} sn sürdü\n`);
const S = K.sonuclar;
const pad = (s, n) => String(s).padEnd(n);
console.log(pad('Ölçüt', 44) + S.map(s => pad(s.kod, 11)).join(''));
for (const [k, ad, birim, yon, ond] of HS.KARSILASTIRMA_OLCULERI) {
  const v = S.map(s => s.ozet[k]);
  const en = yon === 'az' ? Math.min(...v) : Math.max(...v);
  console.log(pad(ad + (birim ? ` (${birim})` : ''), 44) + v.map(x => pad((x === en ? '*' : '') + (isFinite(x) ? x.toFixed(ond) : '-'), 11)).join(''));
}
console.log('\n' + HS.karsilastirmaYorumu(S).join('\n'));
if (process.argv.includes('--json')) console.log(JSON.stringify(S.map(s => ({ kod: s.kod, ozet: s.ozet }))));
