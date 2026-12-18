/* =====================================================================
   YOL AĞI — sim/yol-agi.js
   Harita dosyasından şeritleri, kavşak bağlantılarını, çakışma
   noktalarını ve ışık fazlarını üretir. Fizik motoru (gerçek dünya)
   ve merkez bilgisayar bunu kendi kopyalarıyla kullanır. ARAÇLAR
   BUNA ERİŞEMEZ; onlara yalnızca algılama sonucu gider.
   ===================================================================== */
(function (g) {
  'use strict';
  const HS = g.HS;
  const M = HS.M;

  class YolAgi {
    constructor(harita, isikAyar) {
      this.harita = harita;
      this.W = harita.seritGenisligi || 3.5;
      this.isikAyar = isikAyar || { yesil: 26, sari: 3, tumKirmizi: 2 };
      this.dugumler = new Map();
      this.yollar = new Map();
      this.kollar = new Map();     // yön bazlı yol: "yolId:AB"
      this.seritler = [];          // tüm şeritler + kavşak bağlantıları
      this.catismaSayisi = 0;
      this._dugumleriOku();
      this._yollariOku();
      this._seritleriKur();
      this._kirp();
      this._baglantilariKur();
      this._catismalariBul();
      this._ayrilmalariBul();
      this._isiklariKur();
      this._indeksle();
    }

    _hata(m) { throw new Error('Harita hatası: ' + m); }

    _dugumleriOku() {
      for (const d of this.harita.dugumler) {
        const [id, x, y, tip, ek] = d;
        if (this.dugumler.has(id)) this._hata(`'${id}' düğümü iki kez tanımlanmış`);
        if (!['isik', 'dur', 'oncelik', 'giris'].includes(tip)) this._hata(`'${id}' düğümünün tipi geçersiz: ${tip}`);
        this.dugumler.set(id, { id, x, y, tip, ek: ek || {}, yollar: [], gelen: [], giden: [], baglantilar: [], r: 0 });
      }
    }

    _yollariOku() {
      for (const y of this.harita.yollar) {
        const [id, aId, bId, nAB, nBA, hiz, ek0] = y;
        const ek = ek0 || {};
        const a = this.dugumler.get(aId), b = this.dugumler.get(bId);
        if (!a || !b) this._hata(`'${id}' yolunun düğümü bulunamadı (${aId} → ${bId})`);
        if (this.yollar.has(id)) this._hata(`'${id}' yolu iki kez tanımlanmış`);
        let pts = [[a.x, a.y], ...(ek.ara || []), [b.x, b.y]];
        // Kıvrımlı yolları yumuşat (Chaikin): keskin köşede uzun araç gövdesi karşı şeride taşmasın
        if (ek.ara && ek.ara.length) for (let k = 0; k < 3; k++) {
          const yeni = [pts[0]];
          for (let i = 0; i < pts.length - 1; i++) {
            const p0 = pts[i], p1 = pts[i + 1];
            if (i > 0) yeni.push([p0[0] * 0.75 + p1[0] * 0.25, p0[1] * 0.75 + p1[1] * 0.25]);
            if (i < pts.length - 2) yeni.push([p0[0] * 0.25 + p1[0] * 0.75, p0[1] * 0.25 + p1[1] * 0.75]);
          }
          yeni.push(pts[pts.length - 1]);
          pts = yeni;
        }
        const yol = {
          id, a, b, nAB, nBA, hiz, ek, ad: ek.ad || id,
          cizgi: new HS.Cizgi(pts), tirYasak: !!ek.tirYasak, tirHiz: ek.tirHiz || null,
          seritler: { AB: [], BA: [] }, kapali: false,
        };
        this.yollar.set(id, yol);
        a.yollar.push(yol); b.yollar.push(yol);
      }
    }

    _seritleriKur() {
      const W = this.W;
      for (const yol of this.yollar.values()) {
        const ciftYon = yol.nAB > 0 && yol.nBA > 0;
        for (const yon of ['AB', 'BA']) {
          const n = yon === 'AB' ? yol.nAB : yol.nBA;
          if (!n) continue;
          const taban = yon === 'AB' ? yol.cizgi : new HS.Cizgi(yol.cizgi.x.map((x, i) => [x, yol.cizgi.y[i]]).reverse());
          const kol = {
            id: yol.id + ':' + yon, yol, yon, seritler: [],
            bas: yon === 'AB' ? yol.a : yol.b, son: yon === 'AB' ? yol.b : yol.a,
            hiz: yol.hiz / 3.6, sonrakiler: [], uzunluk: 0,
          };
          for (let i = 0; i < n; i++) {
            const kay = (yol.ek.kaydir || 0) * (yon === 'AB' ? 1 : -1);
            const ofset = (ciftYon ? (n - i - 0.5) * W : ((n - 1) / 2 - i) * W) + kay;
            const s = {
              no: this.seritler.length, tip: 'yol', yol, kol, yon, sira: i, adet: n,
              ham: taban.kaydir(ofset), cizgi: null, uzunluk: 0,
              bas: kol.bas, son: kol.son, hiz: yol.hiz / 3.6, tirHiz: yol.tirHiz ? yol.tirHiz / 3.6 : null,
              tirYasak: yol.tirYasak, sol: null, sag: null, cikislar: [], girisler: [],
              kopru: null, kirpBas: 0, kirpSon: 0,
            };
            this.seritler.push(s); kol.seritler.push(s); yol.seritler[yon].push(s);
          }
          for (let i = 0; i < n; i++) {
            kol.seritler[i].sag = i > 0 ? kol.seritler[i - 1] : null;
            kol.seritler[i].sol = i < n - 1 ? kol.seritler[i + 1] : null;
          }
          this.kollar.set(kol.id, kol);
          kol.son.gelen.push(kol); kol.bas.giden.push(kol);
        }
      }
    }

    // Kavşak kutusu: şerit uçları başka yolların şeritlerinden en az 3 m uzak olana dek kırpılır
    _kirp() {
      for (const d of this.dugumler.values()) {
        if (d.tip === 'giris') { d.r = 0; continue; }
        let gen = 0;
        for (const y of d.yollar) gen = Math.max(gen, (y.nAB + y.nBA) * this.W / 2);
        d.r = Math.max(6, gen + 2.5);
      }
      const p = {};
      const uzaklik = (serit, x, y, d) => {
        let en = Infinity;
        for (const yol of d.yollar) {
          if (yol === serit.yol) continue;
          for (const yon of ['AB', 'BA']) for (const o of yol.seritler[yon]) {
            const iz = o.ham.izdusum(x, y);
            if (iz.mesafe < en) en = iz.mesafe;
          }
        }
        return en;
      };
      for (const s of this.seritler) {
        for (const uc of ['bas', 'son']) {
          const d = s[uc];
          if (d.tip === 'giris') continue;
          let r = d.r;
          while (r < 70) {
            s.ham.konum(uc === 'bas' ? r : s.ham.uzunluk - r, p);
            if (uzaklik(s, p.x, p.y, d) >= 4.2) break;
            r += 0.5;
          }
          if (uc === 'bas') s.kirpBas = r; else s.kirpSon = r;
        }
        if (s.kirpBas + s.kirpSon > s.ham.uzunluk - 4) this._hata(`'${s.yol.id}' yolu kavşaklar için çok kısa`);
        s.cizgi = s.ham.kirp(s.kirpBas, s.kirpSon);
        s.uzunluk = s.cizgi.uzunluk;
        const kp = s.yol.ek.kopru;
        if (kp) {
          const L = s.ham.uzunluk;
          // köprü oranı yolun AB yönüne göredir
          let a = kp[0] * L, b = kp[1] * L;
          if (s.yon === 'BA') { const t = a; a = L - b; b = L - t; }
          s.kopru = [a - s.kirpBas, b - s.kirpBas];
        }
      }
      for (const kol of this.kollar.values()) kol.uzunluk = kol.seritler[0].uzunluk;
    }

    _baglantilariKur() {
      const p = {};
      for (const d of this.dugumler.values()) {
        if (d.tip === 'giris') continue;
        const cikmaz = d.yollar.length === 1;
        // Her giriş kolu için çıkış kollarını sınıflandır
        const plan = [];
        for (const gk of d.gelen) {
          const gAci = gk.seritler[0].cizgi.sonAci();
          const adaylar = [];
          for (const ck of d.giden) {
            if (ck.yol === gk.yol && !cikmaz) continue;
            const cAci = ck.seritler[0].cizgi.basAci();
            let donus = HS.donusSinifi(gAci, cAci);
            if (donus === 'geri' && !cikmaz) continue;
            adaylar.push({ ck, donus, fark: M.aciFark(gAci, cAci) });
          }
          // çatal kuralı: birden çok "düz" varsa en düz olan düz kalır
          const duzler = adaylar.filter(a => a.donus === 'duz');
          if (duzler.length > 1) {
            duzler.sort((a, b) => Math.abs(a.fark) - Math.abs(b.fark));
            const ref = duzler[0].fark;
            for (let i = 1; i < duzler.length; i++) duzler[i].donus = duzler[i].fark > ref ? 'sag' : 'sol';
          }
          for (const a of adaylar) plan.push({ gk, ...a });
          for (const a of adaylar) gk.sonrakiler.push({ kol: a.ck, donus: a.donus, aci: a.ck.seritler[0].cizgi.basAci() });
        }
        // Düz akış besleyicileri (aynı çıkışa düz giden birden çok kol) → sağdan sola şerit dağıt
        const besleyiciler = new Map();
        for (const pl of plan) if (pl.donus === 'duz') {
          if (!besleyiciler.has(pl.ck)) besleyiciler.set(pl.ck, []);
          besleyiciler.get(pl.ck).push(pl.gk);
        }
        const duzTaban = new Map();
        for (const [ck, liste] of besleyiciler) {
          const o = ck.seritler[0].cizgi.konum(0);
          const nx = -Math.sin(o.aci), ny = Math.cos(o.aci);
          const yan = (gk) => {
            let sx = 0, sy = 0;
            for (const s of gk.seritler) { s.cizgi.konum(s.uzunluk, p); sx += p.x; sy += p.y; }
            sx /= gk.seritler.length; sy /= gk.seritler.length;
            return (sx - d.x) * nx + (sy - d.y) * ny;
          };
          liste.sort((a, b) => yan(b) - yan(a));
          let taban = 0;
          for (const gk of liste) { duzTaban.set(gk.id + '>' + ck.id, { taban, coklu: liste.length > 1 }); taban += gk.seritler.length; }
        }
        for (const pl of plan) {
          const n = pl.gk.seritler.length, m = pl.ck.seritler.length;
          const eslesme = [];
          if (pl.donus === 'sag') eslesme.push([0, 0]);
          else if (pl.donus === 'sol' || pl.donus === 'geri') eslesme.push([n - 1, m - 1]);
          else {
            const bilgi = duzTaban.get(pl.gk.id + '>' + pl.ck.id);
            for (let i = 0; i < n; i++) {
              let j;
              if (bilgi.coklu) j = Math.min(bilgi.taban + i, m - 1);
              else if (n <= m) j = i;
              else j = Math.max(0, i - (n - m));
              eslesme.push([i, j]);
            }
          }
          for (const [i, j] of eslesme) this._baglantiEkle(d, pl.gk.seritler[i], pl.ck.seritler[j], pl.donus);
        }
      }
    }

    _baglantiEkle(d, gs, cs, donus) {
      const a = gs.cizgi.konum(gs.uzunluk), b = cs.cizgi.konum(0);
      const cizgi = HS.bezier(a.x, a.y, a.aci, b.x, b.y, b.aci, 16);
      const fark = Math.abs(M.aciFark(a.aci, b.aci));
      const kiris = Math.hypot(b.x - a.x, b.y - a.y);
      const R = fark < 0.15 ? Infinity : Math.max(4, kiris / (2 * Math.sin(fark / 2)));
      const c = {
        no: this.seritler.length, tip: 'baglanti', dugum: d, giris: gs, cikis: cs, donus,
        cizgi, uzunluk: cizgi.uzunluk, R, yol: null, kol: null, kolCikis: cs.kol,
        hiz: Math.min(gs.hiz, cs.hiz), tirHiz: cs.tirHiz, tirYasak: cs.tirYasak,
        catismalar: [], sol: null, sag: null, cikislar: [cs], girisler: [gs], kopru: null,
        bas: d, son: d, oncelik: 2,
      };
      this.seritler.push(c);
      gs.cikislar.push(c); cs.girisler.push(c); d.baglantilar.push(c);
    }

    _catismalariBul() {
      for (const d of this.dugumler.values()) {
        const B = d.baglantilar;
        // öncelik seviyesi: 3 ana/düz, 2 sağ/eşit, 1 yol veren
        const ana = d.ek.ana || null;
        for (const c of B) {
          if (d.tip === 'isik') c.oncelik = c.donus === 'duz' ? 3 : c.donus === 'sag' ? 3 : 1;
          else if (d.tip === 'oncelik' && ana) {
            const anaGiris = ana.includes(c.giris.yol.id);
            c.oncelik = anaGiris ? (c.donus === 'sol' ? 2 : 3) : 1;
          } else c.oncelik = 2;
        }
        for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
          const c1 = B[i], c2 = B[j];
          if (c1.giris === c2.giris) continue;
          let k = null;
          if (c1.cikis === c2.cikis) k = { s1: c1.uzunluk, s2: c2.uzunluk, tip: 'birlesme', x: c1.cizgi.x[c1.cizgi.x.length - 1], y: c1.cizgi.y[c1.cizgi.y.length - 1] };
          else {
            const kk = c1.cizgi.kesisim(c2.cizgi);
            if (kk) k = { s1: kk.s1, s2: kk.s2, tip: 'kesisim', x: kk.x, y: kk.y };
            else {
              const e = c1.cizgi.enYakin(c2.cizgi, 1.0);
              if (e.mesafe < 2.6) k = { s1: e.s1, s2: e.s2, tip: 'yakin', x: e.x, y: e.y };
            }
          }
          if (!k) continue;
          const id = this.catismaSayisi++;
          c1.catismalar.push({ id, diger: c2, s: k.s1, sDiger: k.s2, tip: k.tip, x: k.x, y: k.y });
          c2.catismalar.push({ id, diger: c1, s: k.s2, sDiger: k.s1, tip: k.tip, x: k.x, y: k.y });
        }
      }
    }

    // Aynı şeritten çıkan kardeş bağlantılar başta üst üste biner: kaç metre sonra ayrıldıklarını bul
    _ayrilmalariBul() {
      const p = {};
      for (const L of this.seritler) {
        if (L.tip !== 'yol' || L.cikislar.length < 2) continue;
        for (const c of L.cikislar) {
          c.ayrilma = new Map();
          for (const c2 of L.cikislar) {
            if (c2 === c) continue;
            let son = 0;
            for (let s = 0; s <= c2.uzunluk; s += 1) {
              c2.cizgi.konum(s, p);
              if (c.cizgi.izdusum(p.x, p.y).mesafe < 3.0) son = s;
            }
            // çıkış şeridinde de devam ediyorsa (çok sığ ayrılma) kavşak sonuna kadar say
            c.ayrilma.set(c2, son + 1);
          }
        }
      }
    }

    _isiklariKur() {
      for (const d of this.dugumler.values()) {
        if (d.tip !== 'isik') continue;
        const yaklasimlar = d.gelen.slice();
        let fazlar = [];
        if (d.ek.fazlar) {
          fazlar = d.ek.fazlar.map(liste => yaklasimlar.filter(k => liste.includes(k.yol.id)));
        } else {
          const kalan = new Set(yaklasimlar);
          for (const k of yaklasimlar) {
            if (!kalan.has(k)) continue;
            kalan.delete(k);
            const a = k.seritler[0].cizgi.sonAci();
            let es = null, en = 0.61;
            for (const o of kalan) {
              const f = Math.abs(M.aciFark(a + Math.PI, o.seritler[0].cizgi.sonAci()));
              if (f < en && this._fazUyumlu(k, o)) { en = f; es = o; }
            }
            if (es) kalan.delete(es);
            fazlar.push(es ? [k, es] : [k]);
          }
        }
        const yesilVar = d.ek.yesil || this.isikAyar.yesil;
        const yesil = fazlar.map(() => yesilVar);
        const sari = this.isikAyar.sari, tk = this.isikAyar.tumKirmizi;
        let dongu = 0; for (const y of yesil) dongu += y + sari + tk;
        d.isik = { fazlar, yesil, sari, tumKirmizi: tk, dongu, kayma: d.ek.faz || 0 };
        fazlar.forEach((liste, fi) => { for (const k of liste) for (const s of k.seritler) s.isikFazi = fi; });
      }
    }

    // İki yaklaşım aynı fazda yeşil yanabilir mi: sola dönüş dışındaki hareketleri kesişmemeli
    _fazUyumlu(k1, k2) {
      for (const s1 of k1.seritler) for (const c1 of s1.cikislar) {
        if (c1.donus === 'sol' || c1.donus === 'geri') continue;
        for (const kk of c1.catismalar) {
          const c2 = kk.diger;
          if (c2.giris.kol !== k2 || c2.donus === 'sol' || c2.donus === 'geri') continue;
          return false;
        }
      }
      return true;
    }

    // Işık durumu (saf zaman fonksiyonu): 'yesil' | 'sari' | 'kirmizi'. kalan = bu durumun bitişine sn
    isikDurumu(d, faz, t) {
      const I = d.isik;
      let x = ((t + I.kayma) % I.dongu + I.dongu) % I.dongu;
      for (let i = 0; i < I.fazlar.length; i++) {
        const g0 = I.yesil[i];
        if (x < g0) return i === faz ? { durum: 'yesil', kalan: g0 - x } : { durum: 'kirmizi', kalan: this._yesileKalan(d, faz, t) };
        x -= g0;
        if (x < I.sari) return i === faz ? { durum: 'sari', kalan: I.sari - x } : { durum: 'kirmizi', kalan: this._yesileKalan(d, faz, t) };
        x -= I.sari;
        if (x < I.tumKirmizi) return { durum: 'kirmizi', kalan: this._yesileKalan(d, faz, t) };
        x -= I.tumKirmizi;
      }
      return { durum: 'kirmizi', kalan: 0 };
    }
    // Bu fazın bir sonraki yeşilinin başlamasına kalan süre
    _yesileKalan(d, faz, t) {
      const I = d.isik;
      let bas = 0;
      for (let i = 0; i < faz; i++) bas += I.yesil[i] + I.sari + I.tumKirmizi;
      const x = ((t + I.kayma) % I.dongu + I.dongu) % I.dongu;
      let k = bas - x; if (k < 0) k += I.dongu;
      return k;
    }

    _indeksle() {
      this.izgara = new HS.Izgara(40);
      for (const s of this.seritler) {
        const c = s.cizgi;
        for (let i = 0; i < c.x.length - 1; i++) {
          this.izgara.ekleKutu(Math.min(c.x[i], c.x[i + 1]) - 4, Math.min(c.y[i], c.y[i + 1]) - 4,
            Math.max(c.x[i], c.x[i + 1]) + 4, Math.max(c.y[i], c.y[i + 1]) + 4, s);
        }
      }
      this.cikisNoktalari = [];  // araç doğan girişler
      this.varisNoktalari = [];  // gidilecek girişler
      for (const d of this.dugumler.values()) {
        if (d.tip !== 'giris') continue;
        if (d.giden.length) this.cikisNoktalari.push(d);
        if (d.gelen.length) this.varisNoktalari.push(d);
      }
      this.binalar = this.harita.binalar || [];
      this.binaIzgara = new HS.Izgara(60);
      this.binalar.forEach((b, i) => this.binaIzgara.ekleKutu(b[0], b[1], b[2], b[3], b));
    }

    // Bir noktaya en yakın şerit (fare tıklaması, eşleştirme için)
    enYakinSerit(x, y, sadeceYol, yariCap) {
      const adaylar = this.izgara.sorgu(x, y, yariCap || 12);
      let en = null, enM = Infinity;
      const goruldu = new Set();
      for (const s of adaylar) {
        if (goruldu.has(s)) continue; goruldu.add(s);
        if (sadeceYol && s.tip !== 'yol') continue;
        const iz = s.cizgi.izdusum(x, y);
        if (iz.mesafe < enM) { enM = iz.mesafe; en = { serit: s, s: iz.s, mesafe: iz.mesafe }; }
      }
      return en;
    }

    // Görüş hattı binalara takılıyor mu
    gorusVar(x1, y1, x2, y2) {
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, r = Math.hypot(x2 - x1, y2 - y1) / 2 + 1;
      const adaylar = this.binaIzgara.sorgu(mx, my, r);
      for (const b of adaylar) if (HS.parcaKutuKesisir(x1, y1, x2, y2, b)) return false;
      return true;
    }
  }
  HS.YolAgi = YolAgi;
})(typeof window !== 'undefined' ? window : globalThis);
