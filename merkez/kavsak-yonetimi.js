/* =====================================================================
   KAVŞAK REZERVASYONU — merkez/kavsak-yonetimi.js
   Işıksız kavşak yönetimi (Dresner & Stone'un AIM fikrine dayanır).
   Araç kavşağa yaklaşınca merkezden "geçiş saati" ister. Merkez,
   aracın kavşak içindeki yolunun her çatışma noktasında ne zaman
   bulunacağını hesaplar; başka araçların ayrılmış pencereleriyle
   çakışmayan en erken giriş saatini verir. Araç hızını buna göre
   ayarlar ve durmadan geçer.
   ===================================================================== */
(function (g) {
  'use strict';
  const HS = g.HS;

  class KavsakYonetimi {
    constructor(ayar) {
      this.tampon = (ayar && ayar.tampon) || 0.8;   // her pencereye eklenen güvenlik payı (sn)
      this.pencereler = new Map();   // çatışma noktası id → [{a, b, id}]
      this.rez = new Map();          // araç id → rezervasyon
      this.seritSon = new Map();     // yaklaşım şeridi no → {t, id, uzunluk}
      this.ist = { talep: 0, verilen: 0, iptal: 0, toplamGecikme: 0 };
    }

    // En erken varış süresi: istenen hıza kadar hızlanarak
    _varis(mesafe, v, vHedef, a) {
      if (mesafe <= 0) return 0;
      if (v >= vHedef) return mesafe / Math.max(v, 0.5);
      const tH = (vHedef - v) / a, sH = (v + vHedef) / 2 * tH;
      if (sH >= mesafe) return (-v + Math.sqrt(v * v + 2 * a * mesafe)) / a;
      return tH + (mesafe - sH) / vHedef;
    }

    ver(id, c, mesafe, v, t, uzunluk, aMax, vDonus, tir, enErken) {
      this.ist.talep++;
      const eski = this.rez.get(id);
      if (eski && eski.baglanti === c && eski.tGiris > t - 0.5 && !(enErken && eski.tGiris < enErken)) return eski;
      if (eski) this.birak(id);
      const vHedef = Math.max(3, Math.min(c.hiz, vDonus, tir ? 9 : 30));
      const tamp = this.tampon + (tir ? 0.4 : 0);
      let tE = Math.max(t + this._varis(mesafe, v, vHedef, Math.max(0.4, aMax * 0.7)), enErken || 0);
      const ss = this.seritSon.get(c.giris.no);
      if (ss && ss.id !== id && ss.t > t - 5) tE = Math.max(tE, ss.t + (ss.uzunluk + 4) / Math.max(ss.vG || 3, 3) + 0.5);
      let t0 = tE, vG = vHedef;
      for (let i = 0; i < 80; i++) {
        vG = Math.max(2.5, Math.min(vHedef, mesafe / Math.max(t0 - t, 0.1)));
        let kaydir = null;
        for (const k of c.catismalar) {
          const lst = this.pencereler.get(k.id); if (!lst) continue;
          const a = t0 + k.s / vG - tamp, b = t0 + (k.s + uzunluk + 1) / vG + tamp;
          for (const w of lst) {
            if (w.id === id || !(a < w.b && b > w.a)) continue;
            const yeni = w.b + tamp - k.s / vG + 0.02;
            if (kaydir === null || yeni > kaydir) kaydir = yeni;
          }
        }
        if (kaydir === null) break;
        t0 = Math.max(t0 + 0.05, kaydir);
      }
      const pen = [];
      for (const k of c.catismalar) {
        const w = { a: t0 + k.s / vG - tamp, b: t0 + (k.s + uzunluk + 1) / vG + tamp, id };
        if (!this.pencereler.has(k.id)) this.pencereler.set(k.id, []);
        this.pencereler.get(k.id).push(w);
        pen.push([k.id, w]);
      }
      const r = { baglanti: c, tGiris: t0, vGiris: vG, pen, verilis: t };
      this.rez.set(id, r);
      this.seritSon.set(c.giris.no, { t: t0, id, uzunluk, vG });
      this.ist.verilen++;
      this.ist.toplamGecikme += Math.max(0, t0 - tE);
      return r;
    }

    birak(id, iptal) {
      const r = this.rez.get(id);
      if (!r) return;
      for (const [kid, w] of r.pen) {
        const lst = this.pencereler.get(kid);
        if (lst) { const i = lst.indexOf(w); if (i >= 0) lst.splice(i, 1); }
      }
      this.rez.delete(id);
      if (iptal) this.ist.iptal++;
    }

    temizle(t) {
      for (const [kid, lst] of this.pencereler) {
        for (let i = lst.length - 1; i >= 0; i--) if (lst[i].b < t - 1) lst.splice(i, 1);
        if (!lst.length) this.pencereler.delete(kid);
      }
      for (const [id, r] of this.rez) if (r.tGiris < t - 40) this.rez.delete(id);
    }
  }
  HS.KavsakYonetimi = KavsakYonetimi;
})(typeof window !== 'undefined' ? window : globalThis);
