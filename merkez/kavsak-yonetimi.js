/* =====================================================================
   KAVŞAK REZERVASYONU — merkez/kavsak-yonetimi.js
   Işıksız kavşak yönetimi (Dresner & Stone'un AIM fikrine dayanır).
   Araç kavşağa yaklaşınca merkezden "geçiş saati" ister. Merkez,
   aracın kavşak içindeki yolunun her çatışma noktasında ne zaman
   bulunacağını aracın gerçek ivmesiyle hesaplar (duran tır yavaş kalkar)
   ve çakışmayan en erken giriş saatini verir.

   SIRA KURALI (trafikteki genel kabulle aynı, KTK md. 57):
     1) Kavşağın içindeki araç önce geçer; göbekli kavşakta göbekteki
        (halkadaki) araç, girmek isteyenden önce gelir.
     2) Gerisi İLK GELEN ÖNCE: sıra, aracın bu kavşak için ilk izin
        istediği andır. Geç kalıp iznini kaybeden araç sırasını kaybetmez.
     3) Aynı şeritteki araçlar öndekinden sonra geçer (sollayamaz).
   Plan 0,3 saniyede bir yeniden yapılır; girişine 1,2 sn kalmış ya da
   kavşağa girmiş aracın izni artık değişmez. Bir araç aynı anda iki
   izin tutabilir: içinde bulunduğu kavşak ve sıradaki kavşak.
   ===================================================================== */
(function (g) {
  'use strict';
  const HS = g.HS;
  const KILIT_SN = 1.2;

  // s metreyi, v0 hızla girip a ivmeyle vmax'a çıkarak kaç saniyede gider
  function sure(s, v0, vmax, a) {
    if (s <= 0) return 0;
    if (v0 > vmax + 0.3) {
      // dönüş hızına inmesi gerek: hızını korur, çizgiye yaklaşınca rahat frenle (2 m/s²) yavaşlar
      const sb = (v0 * v0 - vmax * vmax) / 4;
      if (sb >= s) { const vs = Math.sqrt(Math.max(0, v0 * v0 - 4 * s)); return 2 * s / (v0 + vs); }
      return (s - sb) / v0 + (v0 - vmax) / 2;
    }
    if (v0 >= vmax) return s / Math.max(v0, 0.3);
    const tH = (vmax - v0) / a, sH = (v0 + vmax) / 2 * tH;
    if (sH >= s) return (-v0 + Math.sqrt(v0 * v0 + 2 * a * s)) / a;
    return tH + (s - sH) / vmax;
  }

  class KavsakYonetimi {
    constructor(ayar) {
      this.tampon = (ayar && ayar.tampon) || 0.8;   // her pencereye eklenen güvenlik payı (sn)
      this.pencereler = new Map();   // çatışma noktası id → [{a, b, id}]
      this.talepler = new Map();     // "araç@düğüm" → istek
      this.rez = new Map();          // "araç@düğüm" → rezervasyon
      this.ist = { talep: 0, verilen: 0, iptal: 0, toplamGecikme: 0, yenidenPlan: 0 };
      this.sonPlan = -1;
    }
    static anahtar(id, dugumId) { return id + '@' + dugumId; }

    _sinirlar(q) {
      const c = q.c;
      // planlanan kavşak içi hız: tır dönüşte en çok 9 m/s; düz giden (otoyol birleşmesi) yolun tır sınırıyla
      const vSinir = q.tir && c.tirHiz ? Math.min(c.hiz, c.tirHiz) : c.hiz;
      const vH = Math.max(3, Math.min(vSinir, q.vDonus, q.tir && c.donus !== 'duz' ? 9 : 40));
      const vMax = Math.max(vH, Math.min(c.hiz * 1.1, q.vDonus));              // araç bundan hızlı gidemez
      return {
        vH, vMax,
        aHizli: q.tir ? 0.8 : 2.4,     // pencere başı: en hızlı olası kalkış
        aYavas: q.tir ? 0.45 : 1.3,    // pencere sonu: en yavaş olası kalkış
        aOrta: q.tir ? 0.55 : 1.8,     // en erken varış tahmini
        tamp: this.tampon + (q.tir ? 0.4 : 0),
      };
    }
    // Giriş anı t0 için bu aracın çatışma noktalarındaki pencereleri
    _pencereHesapla(q, t0, t) {
      const { vH, vMax, aHizli, aYavas, tamp } = this._sinirlar(q);
      const vG = Math.min(vH, q.mesafe / Math.max(t0 - t, 0.05));
      const vBas = Math.min(vMax, Math.max(2.5, 2 * vG));   // duruştan kalkan araç çizgiyi ortalamanın iki katı hızla geçer
      const vSon = vG < 2.6 ? 0 : vG * 0.85;          // çizgide durup sıfırdan kalkabilir
      const pen = [];
      for (const k of q.c.catismalar) pen.push([k.id, t0 + sure(k.s, vBas, vMax, aHizli) - tamp, t0 + sure(k.s + q.uzunluk + 1, vSon, vH, aYavas) + tamp]);
      return { pen, vG: Math.max(vG, 0.5) };
    }
    _pencereSil(r) {
      for (const [kid, w] of r.pen) {
        const lst = this.pencereler.get(kid);
        if (lst) { const i = lst.indexOf(w); if (i >= 0) lst.splice(i, 1); if (!lst.length) this.pencereler.delete(kid); }
      }
      r.pen = [];
    }
    _yerlestir(q, t, seritSira) {
      const { vH, aOrta } = this._sinirlar(q);
      let tE = Math.max(t + sure(q.mesafe, q.hiz, vH, aOrta), q.enErken || 0);
      const onceki = seritSira.get(q.c.giris.no);
      if (onceki) tE = Math.max(tE, onceki.t + (onceki.uzunluk + 4) / Math.max(onceki.vG, 2.5) + 0.4);
      let t0 = tE, sonuc = null;
      for (let i = 0; i < 120; i++) {
        sonuc = this._pencereHesapla(q, t0, t);
        let kaydir = null;
        for (const [kid, a0, b0] of sonuc.pen) {
          const lst = this.pencereler.get(kid); if (!lst) continue;
          for (const w of lst) if (w.id !== q.key && a0 < w.b && b0 > w.a) { const fark = w.b - a0 + 0.02; if (kaydir === null || fark > kaydir) kaydir = fark; }
        }
        if (kaydir === null) break;
        t0 += Math.max(0.05, kaydir);
      }
      const pen = sonuc.pen.map(([kid, a0, b0]) => {
        const w = { a: a0, b: b0, id: q.key };
        if (!this.pencereler.has(kid)) this.pencereler.set(kid, []);
        this.pencereler.get(kid).push(w);
        return [kid, w];
      });
      seritSira.set(q.c.giris.no, { t: t0, uzunluk: q.uzunluk, vG: sonuc.vG });
      // çizgiye yakın bekleyen araç izin saatinden bu kadar önce kalkar: o andan sonra izni değişmesin
      const kalkis = q.hiz < 3 && q.mesafe < 40 ? sure(q.mesafe, q.hiz, vH, aOrta) + 0.3 : 0;
      return { key: q.key, id: q.id, baglanti: q.c, tGiris: t0, vGiris: sonuc.vG, pen, gecikme: Math.max(0, t0 - tE), girdi: false, kalkis, uzunluk: q.uzunluk };
    }

    // Araç izin ister (ya da isteğini tazeler). Yeni ise o kavşak hemen planlanır.
    talep(o) {
      this.ist.talep++;
      const key = KavsakYonetimi.anahtar(o.id, o.c.dugum.id);
      const eski = this.talepler.get(key);
      const q = Object.assign(eski || { key, id: o.id, ilk: o.t }, o);
      q.key = key; q.ilk = eski ? eski.ilk : o.t;
      q.halka = !!(o.c.giris.yol && o.c.giris.yol.ek && o.c.giris.yol.ek.halka);
      this.talepler.set(key, q);
      const r = this.rez.get(key);
      if (!r || r.baglanti !== q.c) this.planla(q.c.dugum, o.t);
      return { r: this.rez.get(key), q };
    }

    // Bir kavşağın kilitli olmayan izinlerini sıra kuralına göre baştan dağıt
    planla(dugum, t, durum) {
      const istek = [];
      for (const q of this.talepler.values()) if (q.c.dugum === dugum) {
        if (durum) {
          const d = durum(q);
          if (d && d.girdi) { const r = this.rez.get(q.key); if (r) r.girdi = true; }
          else if (d && d.mesafe !== undefined) { q.mesafe = d.mesafe; q.hiz = d.hiz; }
        }
        istek.push(q);
      }
      if (!istek.length) return [];
      const kilitli = (r) => r && (r.girdi || r.tGiris - t < Math.max(KILIT_SN, r.kalkis || 0));
      const seritSira = new Map();
      for (const q of istek) {
        const r = this.rez.get(q.key);
        if (!r) continue;
        if (kilitli(r) && r.baglanti === q.c) {
          const o = seritSira.get(q.c.giris.no);
          if (!o || o.t < r.tGiris) seritSira.set(q.c.giris.no, { t: r.tGiris, uzunluk: q.uzunluk, vG: r.vGiris });
        } else this._pencereSil(r);
      }
      // Aynı şeritte öndeki araç, arkasındakinin sırasını devralır (sollama yok)
      const seritler = new Map();
      for (const q of istek) { const n = q.c.giris.no; if (!seritler.has(n)) seritler.set(n, []); seritler.get(n).push(q); }
      for (const l of seritler.values()) {
        l.sort((a, b) => b.mesafe - a.mesafe);        // arkadan öne
        let en = Infinity;
        for (const q of l) { en = Math.min(en, q.ilk); q.sira = en; }
      }
      istek.sort((a, b) => (b.halka - a.halka) || (a.sira - b.sira) || (a.mesafe - b.mesafe));
      const degisen = [];
      for (const q of istek) {
        const r = this.rez.get(q.key);
        if (kilitli(r) && r.baglanti === q.c) continue;
        const yeni = this._yerlestir(q, t, seritSira);
        if (!r) { this.ist.verilen++; this.ist.toplamGecikme += yeni.gecikme; }
        else this.ist.yenidenPlan++;
        this.rez.set(q.key, yeni);
        if (!r || r.baglanti !== q.c || Math.abs(r.tGiris - yeni.tGiris) > 0.15) degisen.push(q.key);
      }
      return degisen;
    }

    // Periyodik: bütün kavşakları yeniden planla, değişen izinlerin anahtarlarını döndür
    planlaHepsi(t, durum) {
      if (t - this.sonPlan < 0.3 - 1e-6) return [];
      this.sonPlan = t;
      const dugumler = new Set();
      for (const q of this.talepler.values()) dugumler.add(q.c.dugum);
      const degisen = [];
      for (const d of dugumler) degisen.push(...this.planla(d, t, durum));
      return degisen;
    }

    // Kavşaktan çıkan ya da kaybolan aracın izni (dugumId yoksa hepsi)
    birak(id, dugumId) {
      for (const key of this._anahtarlar(id, dugumId)) {
        const r = this.rez.get(key);
        if (r) this._pencereSil(r);
        this.rez.delete(key); this.talepler.delete(key);
      }
    }
    // Araç geç kaldı: henüz girmediği izni düşer, isteği (ve sırası) kalır
    iptal(id) {
      for (const key of this._anahtarlar(id, null)) {
        const r = this.rez.get(key);
        if (r && !r.girdi) { this._pencereSil(r); this.rez.delete(key); this.ist.iptal++; }
      }
    }
    _anahtarlar(id, dugumId) {
      if (dugumId) return [KavsakYonetimi.anahtar(id, dugumId)];
      const on = id + '@', l = [];
      for (const key of this.talepler.keys()) if (key.startsWith(on)) l.push(key);
      for (const key of this.rez.keys()) if (key.startsWith(on) && !l.includes(key)) l.push(key);
      return l;
    }

    temizle(t) {
      for (const [kid, lst] of this.pencereler) {
        for (let i = lst.length - 1; i >= 0; i--) if (lst[i].b < t - 1) lst.splice(i, 1);
        if (!lst.length) this.pencereler.delete(kid);
      }
      for (const [key, q] of this.talepler) {
        const r = this.rez.get(key);
        if ((r && r.girdi) ? t - r.tGiris > 40 : t - q.t > 4) { if (r) this._pencereSil(r); this.rez.delete(key); this.talepler.delete(key); }
      }
      for (const [key, r] of this.rez) if (!this.talepler.has(key)) { this._pencereSil(r); this.rez.delete(key); }
    }
  }
  HS.KavsakYonetimi = KavsakYonetimi;
})(typeof window !== 'undefined' ? window : globalThis);
