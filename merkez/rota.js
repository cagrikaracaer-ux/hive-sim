/* =====================================================================
   ROTA PLANLAYICI — merkez/rota.js
   Merkez bilgisayarın (ve sıradan navigasyon servisinin) yol bulma
   motoru. Yön bazlı yol ağı (kol) üzerinde Dijkstra.
   Hive: canlı seyahat süreleri, kavşak bekleme, bilinen tehlikeler.
   Navigasyon: sadece serbest akış süresi (trafik bilgisi yok).
   ===================================================================== */
(function (g) {
  'use strict';
  const HS = g.HS;
  const CEZA = { duz: 2, sag: 5, sol: 9, geri: 40 };

  class RotaPlanlayici {
    constructor(ag) { this.ag = ag; }

    // basKol → hedef düğüm. maliyet(kol) sn; izin(kol) false ise girilmez
    bul(basKol, hedefDugum, maliyet, izin, kavsakBekleme) {
      const dist = new Map(), onceki = new Map();
      const yigin = [[0, basKol]];
      dist.set(basKol, 0);
      while (yigin.length) {
        // küçük yığın: en küçüğü al
        let ei = 0; for (let i = 1; i < yigin.length; i++) if (yigin[i][0] < yigin[ei][0]) ei = i;
        const [d, kol] = yigin[ei]; yigin[ei] = yigin[yigin.length - 1]; yigin.pop();
        if (d > dist.get(kol)) continue;
        if (kol.son === hedefDugum) return this._yol(onceki, kol, d);
        for (const s of kol.sonrakiler) {
          const k2 = s.kol;
          if (izin && !izin(k2)) continue;
          const nd = d + maliyet(k2) + CEZA[s.donus] + (kavsakBekleme ? kavsakBekleme(kol, k2) : 0);
          if (nd < (dist.has(k2) ? dist.get(k2) : Infinity)) { dist.set(k2, nd); onceki.set(k2, kol); yigin.push([nd, k2]); }
        }
      }
      return null;
    }
    _yol(onceki, son, d) {
      const yol = [son];
      let k = son;
      while (onceki.has(k)) { k = onceki.get(k); yol.push(k); }
      yol.reverse();
      return { kollar: yol, maliyet: d };
    }
  }
  HS.RotaPlanlayici = RotaPlanlayici;
})(typeof window !== 'undefined' ? window : globalThis);
