/* =====================================================================
   OLAYLAR — sim/olaylar.js
   Kaza, arıza, yol çalışması, yol kapatma, ışık arızası, trafik
   yoğunluğu, yağmur, sis ve ağ kesintisi. Olaylar bir plana göre
   (simülasyon saatine bağlı) başlar ve biter. Aynı plan karşılaştırma
   testindeki her senaryoda aynı anda uygulanır.
   Araçlar olayı ancak kamerayla görünce ya da merkezden duyunca öğrenir.
   ===================================================================== */
(function (g) {
  'use strict';
  const HS = g.HS;

  HS.OLAY_TIPLERI = {
    kaza:     { ad: 'Kaza', ikon: '💥', yer: 'serit', sureDk: 5, aciklama: 'İki araçlık enkaz; seçtiğin şeritleri kapatır.' },
    ariza:    { ad: 'Araç arızası', ikon: '🛻', yer: 'serit', sureDk: 3, aciklama: 'Bir şeritte duran araç.' },
    calisma:  { ad: 'Yol çalışması', ikon: '🚧', yer: 'serit', sureDk: 10, aciklama: 'Bir şeridin 60 metresi kapanır.' },
    kapatma:  { ad: 'Yol kapatma', ikon: '⛔', yer: 'yol', sureDk: 8, aciklama: 'Yol iki yönde trafiğe kapanır.' },
    isik:     { ad: 'Işık arızası', ikon: '🚦', yer: 'kavsak', sureDk: 6, aciklama: 'Işıklar söner; kavşak dört yönlü DUR gibi işler.' },
    yogunluk: { ad: 'Trafik yoğunluğu', ikon: '📈', yer: 'kapi', sureDk: 5, deger: 900, aciklama: 'Seçtiğin kapıdan saatte ek araç girer. Kapı seçmezsen tüm şehrin talebi ikiye katlanır.' },
    yagmur:   { ad: 'Yağmur', ikon: '🌧', yer: null, sureDk: 10, aciklama: 'Yol kayar (fren %30 zayıf), kameralar %20 kısa görür.' },
    sis:      { ad: 'Sis', ikon: '🌫', yer: null, sureDk: 8, aciklama: 'Kameralar %60 kısa görür; görüş mesafesinde durabilecek hıza inilir.' },
    ag:       { ad: 'Ağ kesintisi', ikon: '📡', yer: null, sureDk: 2, deger: 100, aciklama: 'Merkezle bağlantı kopar (değer = paket kaybı %).' },
  };
  const HAVA = {
    yagmur: { tip: 'yagmur', menzil: 0.8, surtunme: 0.7, insanHiz: 0.88, otonomHiz: 0.93 },
    sis: { tip: 'sis', menzil: 0.4, surtunme: 0.95, insanHiz: 0.78, otonomHiz: 0.9 },
  };

  // Dosyadaki ya da ekrandaki girdi → iç biçim (saniye)
  HS.olayNormal = function (o, i) {
    const T = HS.OLAY_TIPLERI[o.tip];
    if (!T) return null;
    const bas = o.bas !== undefined ? o.bas : (o.dk || 0) * 60;
    const sure = o.sure !== undefined ? o.sure : (o.sureDk !== undefined ? o.sureDk : T.sureDk) * 60;
    return Object.assign({}, o, { id: o.id || ('o' + (i + 1)), bas, sure, deger: o.deger !== undefined ? o.deger : T.deger });
  };

  // Tohumla rastgele olay planı (aynı tohum + aynı harita = aynı olaylar)
  HS.rastgeleOlayPlani = function (ag, tohum, basSn, sureSn, siklik) {
    const r = HS.Rastgele(((tohum >>> 0) * 40503 + 911) >>> 0);
    const adet = Math.max(1, Math.round(sureSn / 600 * ({ az: 2, orta: 4, cok: 7 }[siklik] || 4)));
    const agirlik = { kaza: 3, ariza: 3, calisma: 1.4, kapatma: 0.7, isik: 1, yogunluk: 1, yagmur: 0.5, sis: 0.35, ag: 0.35 };
    const yollar = [...ag.yollar.values()].filter(y => y.a.tip !== 'giris' && y.b.tip !== 'giris');
    const isiklar = [...ag.dugumler.values()].filter(d => d.tip === 'isik');
    const kapilar = ag.cikisNoktalari;
    const plan = [];
    let havaVar = false;
    for (let k = 0; k < adet; k++) {
      let tip = r.agirlikli(Object.keys(agirlik), t => agirlik[t]);
      if ((tip === 'yagmur' || tip === 'sis') && havaVar) tip = 'kaza';
      if (tip === 'isik' && !isiklar.length) tip = 'ariza';
      const T = HS.OLAY_TIPLERI[tip];
      const o = { tip, bas: Math.round(basSn + 30 + r() * Math.max(30, sureSn - 90)), sure: Math.round(T.sureDk * 60 * (0.7 + r() * 0.6)) };
      if (T.yer === 'serit' || T.yer === 'yol') {
        const y = yollar[Math.floor(r() * yollar.length)];
        o.yol = y.id; o.yon = y.nAB && (!y.nBA || r() < 0.5) ? 'AB' : 'BA';
        const n = y.seritler[o.yon].length;
        o.serit = tip === 'kaza' ? (n > 1 && r() < 0.5 ? 'iki' : 'bir') : Math.floor(r() * n);
        o.konum = 0.3 + r() * 0.4;
      } else if (T.yer === 'kavsak') o.dugum = isiklar[Math.floor(r() * isiklar.length)].id;
      else if (T.yer === 'kapi') {
        if (r() < 0.6) { const kp = r.agirlikli(kapilar, d => d.ek.tir || 0.2); o.kapi = kp.id; o.tirli = (kp.ek.tir || 0) > 2; o.deger = 700 + Math.round(r() * 600); }
        else o.deger = 2;
      }
      if (tip === 'yagmur' || tip === 'sis') havaVar = true;
      plan.push(o);
    }
    plan.sort((a, b) => a.bas - b.bas);
    return plan.map((o, i) => HS.olayNormal(Object.assign(o, { id: 'r' + (i + 1), rastgele: true }), i));
  };

  class OlayYoneticisi {
    constructor(D, plan) {
      this.D = D;
      this.liste = [];
      for (const o of plan || []) this.ekle(o);
    }
    ekle(o0) {
      const o = HS.olayNormal(o0, this.liste.length);
      if (!o) return null;
      o.durum = 'bekliyor'; o.nesneler = [];
      this.liste.push(o);
      this.liste.sort((a, b) => a.bas - b.bas);
      return o;
    }
    sil(id) {
      const o = this.liste.find(x => x.id === id);
      if (!o) return;
      if (o.durum === 'aktif') this._bitir(o);
      this.liste.splice(this.liste.indexOf(o), 1);
    }
    adim(t) {
      for (const o of this.liste) {
        if (o.durum === 'bekliyor' && t >= o.bas) this._baslat(o);
        else if (o.durum === 'aktif' && t >= o.bas + o.sure) this._bitir(o);
      }
    }
    aktifler() { return this.liste.filter(o => o.durum === 'aktif'); }

    _yolBul(o) {
      const ag = this.D.ag;
      let yol = o.yol ? ag.yollar.get(o.yol) : null;
      let yon = o.yon;
      if (!yol && o.x !== undefined) { const b = ag.enYakinSerit(o.x, o.y, true, 40); if (b) { yol = b.serit.yol; yon = b.serit.yon; } }
      if (!yol) return null;
      if (!yon || !yol.seritler[yon].length) yon = yol.seritler.AB.length ? 'AB' : 'BA';
      return { yol, yon };
    }
    _yerAdi(o) {
      if (o.yol) { const y = this.D.ag.yollar.get(o.yol); return y ? y.ad : o.yol; }
      if (o.dugum) return o.dugum + ' kavşağı';
      if (o.kapi) { const d = this.D.ag.dugumler.get(o.kapi); return d ? d.ek.ad || d.id : o.kapi; }
      return 'tüm şehir';
    }

    _baslat(o) {
      const D = this.D, T = HS.OLAY_TIPLERI[o.tip];
      o.durum = 'aktif';
      let olur = true;
      if (T.yer === 'serit') {
        olur = this._engelKoy(o);
        // şerit şu an araçlarla dolu: birkaç saniye sonra yeniden dene (araç dibinde engel belirmesin)
        if (olur === 'bekle') { o.durum = 'bekliyor'; o.deneme = (o.deneme || 0) + 1; if (o.deneme <= 30) { o.bas = D.t + 2; return; } olur = false; }
      }
      else if (o.tip === 'kapatma') {
        const b = this._yolBul(o);
        if (b) { b.yol.kapaliSayac = (b.yol.kapaliSayac || 0) + 1; b.yol.kapali = true; o._yol = b.yol; o.x = b.yol.cizgi.konum(b.yol.cizgi.uzunluk / 2).x; o.y = b.yol.cizgi.konum(b.yol.cizgi.uzunluk / 2).y; } else olur = false;
      } else if (o.tip === 'isik') {
        const d = D.ag.dugumler.get(o.dugum);
        if (d && d.tip === 'isik') { D.isikArizali.set(d.id, (D.isikArizali.get(d.id) || 0) + 1); o.x = d.x; o.y = d.y; } else olur = false;
      } else if (o.tip === 'yogunluk') {
        if (o.kapi) {
          const d = D.ag.dugumler.get(o.kapi);
          if (d && d.giden.length) { o._ek = { olay: o, kapi: d, oran: (o.deger || 900) / 3600, tirli: !!o.tirli, sonraki: D.t }; D.ekDogum.push(o._ek); o.x = d.x; o.y = d.y; } else olur = false;
        } else { D.talepCarpani *= (o.deger || 2); o._carpan = o.deger || 2; }
      } else if (o.tip === 'yagmur' || o.tip === 'sis') { D.hava = Object.assign({}, HAVA[o.tip]); }
      else if (o.tip === 'ag') { D.ag2.ayar.kayipOrani = Math.min(1, (o.deger === undefined ? 100 : o.deger) / 100); }
      if (!olur) { o.durum = 'bitti'; D._gunluk(`${T.ikon} ${T.ad} uygulanamadı: yer bulunamadı (${o.yol || o.dugum || o.kapi || '-'})`); return; }
      D._gunluk(`${T.ikon} ${T.ad} başladı: ${this._yerAdi(o)} (${(o.sure / 60).toFixed(1)} dk)`);
      D.olayIst.baslayan++;
    }

    _engelKoy(o) {
      const D = this.D, b = this._yolBul(o);
      if (!b) return false;
      const seritler = b.yol.seritler[b.yon];
      let sec;
      if (o.serit === 'hepsi') sec = seritler.slice();
      else if (o.serit === 'iki') sec = seritler.length > 1 ? seritler.slice(0, 2) : seritler.slice();
      else if (o.serit === 'bir' || o.serit === undefined) sec = [seritler[0]];
      else sec = [seritler[Math.max(0, Math.min(seritler.length - 1, +o.serit))]];
      if (o.tip === 'kaza' && o.serit === undefined && seritler.length > 1) sec = seritler.slice(0, 2);
      const uz = o.tip === 'calisma' ? 60 : o.tip === 'kaza' ? 9 : 5;
      let kondu = 0;
      for (const L of sec) {
        let s = Math.max(uz + 5, Math.min(L.uzunluk - 8, (o.konum === undefined ? 0.5 : o.konum) * L.uzunluk));
        let dolu = true;
        // üstünde araç varsa ya da gelen araç duramayacak kadar yakınsa biraz ileri/geri kaydır
        // (olay aracın burnunun dibinde belirmesin: gerçek arıza/kaza da önündekine fren mesafesi bırakır)
        const yakin = (n, bosluk) => !n.sabit && bosluk > -1 && bosluk < n.hiz * n.hiz / 6 + n.hiz * 0.6 + 4;
        for (let k = 0; k < 10; k++) {
          const lst = D.listeler.get(L) || [];
          dolu = lst.some(n => !n.sabit && ((n.s > s - uz - 1 && n.s - n.uzunluk < s + 1) || (n.s <= s - uz - 1 && yakin(n, s - uz - n.s))));
          if (!dolu) for (const c of L.girisler) for (const n of (D.listeler.get(c) || [])) if (n.serit === c && yakin(n, (c.uzunluk - n.s) + s - uz)) dolu = true;
          // burnu şeritten çıkmış uzun aracın dorsesi hâlâ şeritteyse
          if (!dolu) for (const c of L.cikislar) for (const [l, ofs] of [[c, L.uzunluk], [c.cikis, L.uzunluk + c.uzunluk]]) for (const n of (D.listeler.get(l) || [])) {
            if (n.sabit || n.serit !== l) continue;
            const arka = ofs + n.s - n.uzunluk;
            if (arka < L.uzunluk && arka < s + 1 && ofs + n.s > s - uz - 1) dolu = true;
          }
          if (!dolu) break;
          s += (k % 2 ? -1 : 1) * 12 * (k + 1);
          s = Math.max(uz + 5, Math.min(L.uzunluk - 8, s));
        }
        if (dolu) continue;   // bu şeritte araçların dibinde olmayan yer yok
        kondu++;
        const id = 'O' + (++D.engelSayac);
        const e = { id, tip: 'engel', sabit: true, olayTip: o.tip, serit: L, s, hiz: 0, ivme: 0, uzunluk: uz, genislik: o.tip === 'calisma' ? 2.9 : 2.6, kat: 0, x: 0, y: 0, aci: 0 };
        const p = L.cizgi.konum(s - uz / 2); e.x = p.x; e.y = p.y; e.aci = p.aci;
        e.kat = L.kopru && s >= L.kopru[0] && s <= L.kopru[1] ? 1 : 0;
        D.engeller.set(id, e); D.nesneler.set(id, e);
        o.nesneler.push(id);
        o.x = e.x; o.y = e.y;
      }
      return kondu ? true : 'bekle';
    }

    _bitir(o) {
      const D = this.D, T = HS.OLAY_TIPLERI[o.tip];
      o.durum = 'bitti';
      for (const id of o.nesneler) D.engelKaldir(id);
      if (o._yol) { o._yol.kapaliSayac = Math.max(0, (o._yol.kapaliSayac || 1) - 1); if (!o._yol.kapaliSayac) o._yol.kapali = false; }
      if (o.tip === 'isik' && D.isikArizali.has(o.dugum)) { const n = D.isikArizali.get(o.dugum) - 1; if (n > 0) D.isikArizali.set(o.dugum, n); else D.isikArizali.delete(o.dugum); }
      if (o._ek) { const i = D.ekDogum.indexOf(o._ek); if (i >= 0) D.ekDogum.splice(i, 1); }
      if (o._carpan) D.talepCarpani /= o._carpan;
      if (o.tip === 'yagmur' || o.tip === 'sis') { if (!this.liste.some(x => x !== o && x.durum === 'aktif' && (x.tip === 'yagmur' || x.tip === 'sis'))) D.hava = null; }
      if (o.tip === 'ag' && !this.liste.some(x => x !== o && x.durum === 'aktif' && x.tip === 'ag')) D.ag2.ayar.kayipOrani = D.ayar.ag.kayipOrani;
      D._gunluk(`${T.ikon} ${T.ad} bitti: ${this._yerAdi(o)}`);
    }
  }
  HS.OlayYoneticisi = OlayYoneticisi;
})(typeof window !== 'undefined' ? window : globalThis);
