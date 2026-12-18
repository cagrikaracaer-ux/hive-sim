/* =====================================================================
   HABERLEŞME AĞI — sim/ag.js
   Araçlar ile merkez bilgisayar arasındaki kablosuz bağlantı (5G/V2X).
   Her mesaj gecikmeyle teslim edilir; bir kısmı kaybolur.
   Merkez ve araçlar birbirine SADECE bu ağ üzerinden ulaşır.
   ===================================================================== */
(function (g) {
  'use strict';
  const HS = g.HS;

  class Ag {
    constructor(ayar, rastgele) {
      this.ayar = ayar;
      this.r = rastgele;
      this.yigin = [];           // teslim zamanına göre küçükten büyüğe yığın
      this.ist = {
        gonderilen: 0, kaybolan: 0, teslim: 0, toplamGecikme: 0,
        yukariBayt: 0, asagiBayt: 0, enBuyukGecikme: 0,
      };
    }

    // kime: 'merkez' ya da araç id. bayt: yaklaşık mesaj boyutu
    gonder(t, kime, mesaj, bayt) {
      this.ist.gonderilen++;
      if (kime === 'merkez') this.ist.yukariBayt += bayt || 100;
      else this.ist.asagiBayt += bayt || 100;
      if (this.r() < this.ayar.kayipOrani) { this.ist.kaybolan++; return false; }
      const gecikme = Math.max(0.004, this.r.normal(this.ayar.gecikmeMs, this.ayar.sapmaMs) / 1000);
      this._ekle({ teslim: t + gecikme, gonderim: t, kime, mesaj });
      return true;
    }

    // t anına kadar gelmiş mesajları alıcılara dağıt
    dagit(t, alici) {
      const y = this.yigin;
      while (y.length && y[0].teslim <= t) {
        const p = this._cikar();
        const gecikme = p.teslim - p.gonderim;
        this.ist.teslim++;
        this.ist.toplamGecikme += gecikme;
        if (gecikme > this.ist.enBuyukGecikme) this.ist.enBuyukGecikme = gecikme;
        alici(p.kime, p.mesaj, p.gonderim);
      }
    }

    _ekle(p) {
      const y = this.yigin; y.push(p);
      let i = y.length - 1;
      while (i > 0) {
        const u = (i - 1) >> 1;
        if (y[u].teslim <= y[i].teslim) break;
        [y[u], y[i]] = [y[i], y[u]]; i = u;
      }
    }
    _cikar() {
      const y = this.yigin, ust = y[0], son = y.pop();
      if (y.length) {
        y[0] = son; let i = 0;
        for (;;) {
          const a = 2 * i + 1, b = a + 1; let k = i;
          if (a < y.length && y[a].teslim < y[k].teslim) k = a;
          if (b < y.length && y[b].teslim < y[k].teslim) k = b;
          if (k === i) break;
          [y[k], y[i]] = [y[i], y[k]]; i = k;
        }
      }
      return ust;
    }
  }
  HS.Ag = Ag;
})(typeof window !== 'undefined' ? window : globalThis);
