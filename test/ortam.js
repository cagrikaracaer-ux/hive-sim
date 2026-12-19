/* Testler için: simülasyon dosyalarını tarayıcı olmadan (Node.js) yükler. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const kok = path.join(__dirname, '..');
const DOSYALAR = [
  'sim/temel.js', 'ayarlar.js', 'harita/sehir.js', 'olaylar.js', 'araclar/otomobil.js', 'araclar/tir.js',
  'sim/yol-agi.js', 'sim/harita-uretici.js', 'sim/olaylar.js', 'sim/ag.js', 'sim/algilama.js', 'araclar/arac.js',
  'merkez/rota.js', 'merkez/kavsak-yonetimi.js', 'merkez/merkez.js',
  'sim/olcum.js', 'sim/dunya.js', 'sim/karsilastirma.js',
];
function yukle() {
  for (const f of DOSYALAR) {
    const p = path.join(kok, f);
    if (!fs.existsSync(p)) continue;
    vm.runInThisContext(fs.readFileSync(p, 'utf8'), { filename: p });
  }
  return globalThis.HS;
}
module.exports = { yukle, DOSYALAR };
