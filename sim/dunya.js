/* =====================================================================
   DÜNYA (FİZİK MOTORU) — sim/dunya.js
   Gerçek dünyanın kendisi: araçların gerçek konumu, hareketi, ışıklar,
   engeller, çarpışmalar. Araç beyinleri ve merkez bilgisayar bu
   nesnelere doğrudan erişmez; araçlar kamerayla (algilama.js), merkez
   ağ üzerinden (ag.js) bilgi alır.
   ===================================================================== */
(function (g) {
  'use strict';
  const HS = g.HS, M = HS.M;

  class Dunya {
    constructor(harita, ayar) {
      this.ayar = JSON.parse(JSON.stringify(ayar));
      this.harita = harita;
      this.r = HS.Rastgele(this.ayar.tohum);
      this.ag = new HS.YolAgi(harita, this.ayar.isik);
      this.ag2 = new HS.Ag(Object.assign({}, this.ayar.ag), HS.Rastgele(this.ayar.tohum * 7 + 3));
      this.t = 0;
      const A = this.ayar;
      this.rezervasyonModu = A.mod === 'hive' && A.kavsakYonetimi === 'rezervasyon' && A.hiveOrani >= 0.999;
      this.merkez = new HS.Merkez({ mod: 'hive', ayar: A, harita, rezervasyon: this.rezervasyonModu, isiklarAcik: !this.rezervasyonModu });
      this.nav = new HS.Merkez({ mod: 'nav', ayar: A, harita, isiklarAcik: !this.rezervasyonModu });
      this.araclar = new Map();      // id → araç
      this.nesneler = new Map();     // id → araç ya da engel
      this.engeller = new Map();
      this.listeler = new Map();     // şerit → [nesne] (s'ye göre)
      this.izgara = new HS.Izgara(50);
      this.olcum = new HS.Olcum(0);
      this.statik = new HS.RotaPlanlayici(this.ag);
      this.sayac = 0; this.engelSayac = 0;
      this.bekleyen = [];            // giriş kapısında yer bekleyen araçlar
      this.gunluk = [];              // olay günlüğü (ekran için)
      this.sonSeri = 0;
      this.sonrakiDogum = this.r.ustel(A.talep / 3600);
      // Olaylar: kaza, arıza, yol çalışması, ışık arızası, yoğunluk, hava, ağ kesintisi
      this.isikArizali = new Map(); this.hava = null; this.talepCarpani = 1; this.ekDogum = []; this.olayIst = { baslayan: 0 };
      const plan = (A.olaylar || []).slice();
      if (A.rastgeleOlay && A.rastgeleOlay.acik) plan.push(...HS.rastgeleOlayPlani(this.ag, A.tohum * 31 + (harita.tohum || 0), 60, (A.rastgeleOlay.sureDk || 30) * 60, A.rastgeleOlay.siklik));
      this.olaylar = new HS.OlayYoneticisi(this, plan);
      this._kutuA = [{}, {}, {}]; this._kutuB = [{}, {}, {}];
    }

    isikDurumu(L) {
      if (this.rezervasyonModu) return { durum: 'kapali', kalan: 0 };
      if (this.isikArizali.has(L.son.id)) return { durum: 'arizali', kalan: 0 };
      return this.ag.isikDurumu(L.son, L.isikFazi, this.t);
    }

    _gunluk(metin) { this.gunluk.push({ t: this.t, metin }); if (this.gunluk.length > 60) this.gunluk.shift(); }

    /* ---------------- Araç doğumu ---------------- */
    _dogur(zorlaKaynak, zorlaTir) {
      const A = this.ayar, r = this.r;
      let tip = zorlaTir ? 'tir' : (r() < A.tirOrani ? 'tir' : 'otomobil');
      if (zorlaKaynak && !(zorlaKaynak.ek[tip] > 0)) tip = tip === 'tir' ? 'otomobil' : 'tir';
      const spec = HS.AracTipleri[tip];
      const kaynak = zorlaKaynak || r.agirlikli(this.ag.cikisNoktalari, d => (d.ek[tip] || 0) * (d.giden.some(k => !k.yol.kapali) ? 1 : 0));
      if (!kaynak) return;
      for (let deneme = 0; deneme < 6; deneme++) {
        const hedef = r.agirlikli(this.ag.varisNoktalari, d => (d !== kaynak && d.ek.ad !== kaynak.ek.ad && Math.hypot(d.x - kaynak.x, d.y - kaynak.y) > 400) ? (d.ek[tip] || 0) : 0);
        if (!hedef) return;
        const kol = kaynak.giden[Math.floor(r() * kaynak.giden.length)];
        const vmax = spec.azamiHiz / 3.6;
        const rota = this.statik.bul(kol, hedef, k => k.uzunluk / Math.min(k.hiz, vmax), k => !(tip === 'tir' && k.yol.tirYasak) && !k.yol.kapali);
        if (!rota) continue;
        this.bekleyen.push({ tip, kaynak, hedef, kol, serbest: rota.maliyet, t: this.t });
        return;
      }
    }

    _yerlestir(b) {
      const r = this.r, spec = HS.AracTipleri[b.tip];
      const seritler = b.kol.seritler.slice().sort(() => r() - 0.5);
      for (const L of seritler) {
        const lst = this.listeler.get(L);
        const ilk = lst && lst.length ? lst[0] : null;
        if (ilk && ilk.s - ilk.uzunluk < spec.uzunluk + 8) continue;
        const A = this.ayar;
        const bagli = A.mod === 'hive' && r() < A.hiveOrani;
        const surucu = A.mod === 'hive' ? (bagli ? 'hive' : A.bagliOlmayanlar) : A.mod;
        const id = ++this.sayac;
        let v = Math.min(L.hiz, spec.azamiHiz / 3.6) * 0.8;
        if (ilk) v = Math.min(v, ilk.hiz, Math.max(0, (ilk.s - ilk.uzunluk - spec.uzunluk) / 2));
        const a = {
          id, tip: b.tip, spec, surucu, bagli, serit: L, s: spec.uzunluk + 0.2, hiz: v, ivme: 0, hedefIvme: 0,
          uzunluk: spec.uzunluk, genislik: spec.genislik, x: 0, y: 0, aci: 0, kat: 0,
          degisim: null, secilen: null, sinyal: null, onceki: null, kaza: false, sabit: false,
          durmaBaslangic: null, algiProfil: spec.algilayici[surucu === 'insan' ? 'insan' : 'otonom'],
          kararT: this.t + r() / this.ayar.algilamaHz, dogumT: this.t, hedefDugum: b.hedef, serbestSure: b.serbest,
          mesafe: 0, enerjiJ: 0, durmaSay: 0, yavasT: 0, sonSahne: null,
        };
        a.beyin = new HS.AracBeyni({
          id, tip: b.tip, spec, surucu, bagli, hedef: { x: b.hedef.x, y: b.hedef.y, ad: b.hedef.ek.ad },
          rastgele: HS.Rastgele(Math.floor(r() * 2 ** 31)), ayar: this.ayar, rezervasyonModu: this.rezervasyonModu && bagli,
        });
        this.araclar.set(id, a); this.nesneler.set(id, a);
        this._poz(a);
        this._listeyeEkle(a, L);
        return true;
      }
      return false;
    }

    _cikar(a, sebep) {
      this.araclar.delete(a.id); this.nesneler.delete(a.id);
      if (sebep === 'varis') this.olcum.yolculukBitti(a, this.t, a.serit.son === a.hedefDugum);
      else if (sebep === 'takildi' && this.olcum.aktif(this.t)) { this.olcum.takilan++; this._gunluk(`#${a.id} kilitlendi, sistemden çıkarıldı`); }
    }

    _listeyeEkle(n, L) {
      let l = this.listeler.get(L);
      if (!l) { l = []; this.listeler.set(L, l); }
      // sıralı ekle
      let i = l.length; while (i > 0 && l[i - 1].s > n.s) i--;
      l.splice(i, 0, n);
    }

    /* ---------------- Şerit değiştirme (beyin ister, dünya uygular) ---------------- */
    _seritDegistir(a, yon) {
      const L = a.serit;
      if (L.tip !== 'yol' || a.degisim) return;
      const T = yon === 'sol' ? L.sol : L.sag;
      if (!T || L.uzunluk - a.s < Math.max(6, a.hiz * 1.5) || a.s < a.uzunluk + 3) return;
      a.degisim = { eski: L, ilerleme: 0, sure: a.spec.seritDegistirmeSn, yon };
      a.s = a.s * T.uzunluk / L.uzunluk;
      a.serit = T; a.secilen = null; a.secilenAsil = null;
    }

    /* ---------------- Konum ve gövde ---------------- */
    _yolNoktasi(a, s, cikti) {
      if (s >= 0 || !a.onceki) return a.serit.cizgi.konum(s, cikti);
      return a.onceki.cizgi.konum(a.onceki.uzunluk + s, cikti);
    }
    _poz(a) {
      const sc = a.s - a.uzunluk / 2;
      const p = this._yolNoktasi(a, sc, {});
      if (a.degisim) {
        const e = a.degisim.eski;
        const q = e.cizgi.konum(sc * e.uzunluk / a.serit.uzunluk);
        const u = a.degisim.ilerleme, w = u * u * (3 - 2 * u);
        p.x = q.x + (p.x - q.x) * w; p.y = q.y + (p.y - q.y) * w;
        p.aci = p.aci + (a.degisim.yon === 'sol' ? -1 : 1) * 0.09 * Math.sin(Math.PI * u);
      }
      a.x = p.x; a.y = p.y; a.aci = p.aci;
      const L = a.serit;
      a.kat = L.kopru && sc >= L.kopru[0] && sc <= L.kopru[1] ? 1 : 0;
    }
    // Çarpışma kutuları: otomobil 1, tır 3 (çekici + iki parça dorse, virajı izler)
    _kutular(n, dizi) {
      if (n.sabit || n.tip !== 'tir' || n.degisim) {
        Object.assign(dizi[0], { x: n.x, y: n.y, aci: n.aci, yu: n.uzunluk / 2 - 0.1, yg: n.genislik / 2 - 0.15 });
        return 1;
      }
      const p = {};
      const yg = n.genislik / 2 - 0.15;
      this._yolNoktasi(n, n.s - 3, p); Object.assign(dizi[0], { x: p.x, y: p.y, aci: p.aci, yu: 2.9, yg });
      this._yolNoktasi(n, n.s - 8.6, p); Object.assign(dizi[1], { x: p.x, y: p.y, aci: p.aci, yu: 2.6, yg });
      this._yolNoktasi(n, n.s - 13.9, p); Object.assign(dizi[2], { x: p.x, y: p.y, aci: p.aci, yu: 2.55, yg });
      return 3;
    }

    /* ---------------- Ana adım ---------------- */
    adim() {
      const A = this.ayar, dt = A.fizikAdimi;
      this.t += dt;
      const t = this.t;
      // 0) Olay planı
      this.olaylar.adim(t);
      // 1) Doğumlar (olay yoğunluğu dahil)
      while (t >= this.sonrakiDogum) { this._dogur(); this.sonrakiDogum += this.r.ustel(A.talep * this.talepCarpani / 3600); }
      for (const e of this.ekDogum) while (t >= e.sonraki) { this._dogur(e.kapi, e.tirli); e.sonraki += this.r.ustel(e.oran); }
      for (let i = 0; i < this.bekleyen.length; i++) if (this._yerlestir(this.bekleyen[i])) { this.bekleyen.splice(i, 1); i--; }
      if (this.bekleyen.length > 60) this.bekleyen.splice(0, this.bekleyen.length - 60);
      this.olcum.girisBekleyen = this.bekleyen.length;

      // 2) Ağ: zamanı gelen mesajlar
      this.ag2.dagit(t, (kime, mesaj) => {
        if (kime === 'merkez') this.merkez.al(mesaj, t);
        else if (kime === 'nav') this.nav.al(mesaj, t);
        else { const a = this.araclar.get(kime); if (a && !a.kaza) a.beyin.al(mesaj); }
      });
      // 3) Merkez ve navigasyon
      this.merkez.adim(t, this); this.nav.adim(t, this);
      for (const m of this.merkez.disari()) this.ag2.gonder(t, m.kime, m.mesaj, m.bayt);
      for (const m of this.nav.disari()) this.ag2.gonder(t, m.kime, m.mesaj, m.bayt);

      // 4) Algılama + karar (her araç kendi ritminde, 10 Hz)
      const per = 1 / A.algilamaHz;
      for (const a of this.araclar.values()) {
        if (a.kaza || t < a.kararT) continue;
        a.kararT += per;
        const S = HS.algila(this, a);
        a.sonSahne = S;
        const k = a.beyin.karar(S, t);
        a.hedefIvme = k.ivme;
        a.sinyal = k.sinyal;
        if (a.serit.tip === 'yol') {
          let c = k.cikis !== null ? a.serit.cikislar.find(x => x.no === k.cikis) : null, asil = null;
          // Sola dönüş cebi: beyin cebin bitimindeki asıl kavşağın çıkışını seçer; cep ayrılmasında o çıkışa
          // giden cep şeridine geçen bağlantı kullanılır
          if (!c && k.cikis !== null && a.serit.son.ek.cep) {
            const bul = (l, derin) => {
              for (const x of l.cikislar) {
                if (x.cikis.cikislar.some(y => y.no === k.cikis)) return [x, x.cikis.cikislar.find(y => y.no === k.cikis)];
                if (derin > 0 && x.cikis.son.ek.cep) { const r = bul(x.cikis, derin - 1); if (r) return [x, r[1]]; }
              }
              return null;
            };
            const r = bul(a.serit, 2);
            if (r) { c = r[0]; asil = r[1]; }
          }
          a.secilen = c || null; a.secilenAsil = asil;
        }
        if (k.serit) this._seritDegistir(a, k.serit);
        for (const m of a.beyin.mesajlar(t, S)) this.ag2.gonder(t, m.kime, m.mesaj, m.bayt);
      }

      // 5) Fizik
      for (const a of this.araclar.values()) {
        if (a.kaza) continue;
        const sp = a.spec;
        a.ivme += (a.hedefIvme - a.ivme) * Math.min(1, dt / sp.aktuatorTau);
        a.ivme = M.sinirla(a.ivme, -sp.acilFren * (this.hava ? this.hava.surtunme : 1), a.beyin._azamiIvme(a.hiz));
        let v = a.hiz + a.ivme * dt;
        if (v <= 0) { v = 0; if (a.ivme < 0) a.ivme = 0; }
        const ds = (a.hiz + v) / 2 * dt;
        a.hiz = v;
        const sOnce = a.s;
        a.s += ds;
        if (a.degisim) { a.degisim.ilerleme += dt / a.degisim.sure; if (a.degisim.ilerleme >= 1) a.degisim = null; }
        // bağlantı içindeki çatışma noktalarından geçiş (PET ölçümü)
        if (a.serit.tip === 'baglanti') for (const k of a.serit.catismalar) {
          if (k.tip === 'birlesme') continue;
          if (sOnce < k.s && a.s >= k.s) this.olcum.catismaGecis(k, a.id, a.serit.no, true, t);
          if (sOnce - a.uzunluk < k.s && a.s - a.uzunluk >= k.s) this.olcum.catismaGecis(k, a.id, a.serit.no, false, t);
        }
        while (a.s > a.serit.uzunluk) {
          const L = a.serit;
          if (L.tip === 'yol') {
            if (L.son.tip === 'giris') { this._cikar(a, 'varis'); break; }
            let c = a.secilen && a.secilen.giris === L ? a.secilen : null;
            if (!c) c = L.cikislar.find(x => x.donus === 'duz' && !x.cikis.yol.kapali) || L.cikislar[0];
            if (!c) { a.s = L.uzunluk; a.hiz = 0; break; }
            if (L.son.tip === 'isik' && !this.rezervasyonModu && this.olcum.aktif(t)) {
              if (this.ag.isikDurumu(L.son, L.isikFazi, t).durum === 'kirmizi') this.olcum.kirmiziIhlal++;
            }
            a.s -= L.uzunluk; a.onceki = L; a.serit = c; a.degisim = null; a.durmaBaslangic = null;
          } else {
            a.s -= L.uzunluk; a.onceki = L; a.serit = L.cikis; a.secilen = null; a.secilenAsil = null;
          }
        }
      }

      // 6) Listeler, konumlar, ızgara
      this.listeler.clear(); this.izgara.temizle();
      for (const n of this.nesneler.values()) {
        if (!n.sabit) this._poz(n);
        this._listeyeEkle(n, n.serit);
        if (n.degisim) this._listeyeEkle(n, n.degisim.eski);
        this.izgara.ekle(n.x, n.y, n);
      }

      // 7) Çarpışmalar
      const yakin = [];
      for (const a of this.nesneler.values()) {
        if (a.sabit || a.kaza) continue;
        yakin.length = 0;
        this.izgara.sorgu(a.x, a.y, 22, yakin);
        const na = this._kutular(a, this._kutuA);
        for (const b of yakin) {
          if (b === a || b.kat !== a.kat) continue;
          if (!b.sabit && !b.kaza && b.id < a.id) continue;   // hareketli çiftleri bir kez kontrol et
          const nb = this._kutular(b, this._kutuB);
          let carpti = false;
          for (let i = 0; i < na && !carpti; i++) for (let j = 0; j < nb && !carpti; j++) if (HS.kutuCakisir(this._kutuA[i], this._kutuB[j])) carpti = true;
          if (carpti) { this._carpisma(a, b); break; }
        }
      }

      // 8) Ölçüm, takılma, kaza temizliği
      for (const a of this.araclar.values()) {
        if (a.kaza) {
          if (t - a.kazaT > A.kazaTemizlemeSn) { this._cikar(a, 'cekildi'); this._gunluk(`#${a.id} kaza yerinden çekildi`); }
          continue;
        }
        this.olcum.adim(a, dt, t, this._lider(a));
        if (a.serit.tip === 'yol' && a.serit.uzunluk - a.s < 6 && a.hiz < 0.3) { if (a.durmaBaslangic === null) a.durmaBaslangic = t; }
        else if (a.hiz > 1) a.durmaBaslangic = null;
        a.yavasT = a.hiz < 0.1 ? a.yavasT + dt : 0;
        if (a.yavasT > A.takilmaSn) this._cikar(a, 'takildi');
      }
      if (t - this.sonSeri >= 10) {
        this.sonSeri = t;
        let hizTop = 0, n = 0;
        for (const a of this.araclar.values()) if (!a.kaza) { hizTop += a.hiz; n++; }
        this.olcum.seri.push({ t, arac: n, hiz: n ? hizTop / n * 3.6 : 0, tamam: this.olcum.tamam, carpisma: this.olcum.carpisma });
        if (this.olcum.seri.length > 720) this.olcum.seri.shift();
      }
    }

    _lider(a) {
      const l = this.listeler.get(a.serit);
      if (!l) return null;
      const i = l.indexOf(a);
      for (let j = i + 1; j < l.length; j++) {
        const b = l[j];
        if (b === a) continue;
        return { bosluk: b.s - b.uzunluk - a.s, hiz: b.hiz, tip: b.tip, kaza: b.kaza || b.sabit };
      }
      const c = a.serit.tip === 'yol' ? a.secilen : a.serit.cikis;
      if (c) {
        const l2 = this.listeler.get(c);
        if (l2 && l2.length) { const b = l2[0]; return { bosluk: a.serit.uzunluk - a.s + b.s - b.uzunluk, hiz: b.hiz, tip: b.tip, kaza: b.kaza || b.sabit }; }
      }
      return null;
    }

    _carpisma(a, b) {
      this.olcum.carpismaKaydet(a, b, this.t);
      const ad = (n) => (n.sabit ? 'engel' : `#${n.id} ${n.tip === 'tir' ? 'tır' : 'oto'} (${n.surucu})`);
      this._gunluk(`ÇARPIŞMA: ${ad(a)} ↔ ${ad(b)} — ${(a.serit.yol || a.serit.dugum).ad || a.serit.dugum.id}`);
      for (const n of [a, b]) {
        if (n.sabit || n.kaza) continue;
        n.kaza = true; n.kazaT = this.t; n.hiz = 0; n.ivme = 0; n.hedefIvme = 0; n.sinyal = null;
      }
    }

    /* ---------------- Müdahale (ekrandan) ---------------- */
    engelKoy(x, y) {
      const b = this.ag.enYakinSerit(x, y, true, 9);
      if (!b) return null;
      const id = 'E' + (++this.engelSayac);
      const L = b.serit;
      const e = { id, tip: 'engel', sabit: true, serit: L, s: M.sinirla(b.s + 1.5, 3, L.uzunluk - 1), hiz: 0, ivme: 0, uzunluk: 3, genislik: 3.0, kat: 0, x: 0, y: 0, aci: 0 };
      const p = L.cizgi.konum(e.s - 1.5); e.x = p.x; e.y = p.y; e.aci = p.aci;
      e.kat = L.kopru && e.s >= L.kopru[0] && e.s <= L.kopru[1] ? 1 : 0;
      this.engeller.set(id, e); this.nesneler.set(id, e);
      this._gunluk(`Engel kondu: ${L.yol.ad}, ${L.sira + 1}. şerit`);
      return e;
    }
    engelKaldir(id) { this.engeller.delete(id); this.nesneler.delete(id); }
    yolKapatAc(x, y) {
      const b = this.ag.enYakinSerit(x, y, true, 12);
      if (!b) return null;
      const yol = b.serit.yol;
      yol.kapali = !yol.kapali;
      this._gunluk(`${yol.ad} (${yol.id}) ${yol.kapali ? 'KAPATILDI' : 'açıldı'}`);
      return yol;
    }
    aracBul(x, y, yariCap) {
      let en = null, enM = yariCap || 12;
      for (const a of this.araclar.values()) { const m = Math.hypot(a.x - x, a.y - y); if (m < enM) { enM = m; en = a; } }
      return en;
    }
    kazaYap(x, y) {
      const a = this.aracBul(x, y, 15);
      if (!a || a.kaza) return null;
      a.kaza = true; a.kazaT = this.t; a.hiz = 0; a.ivme = 0;
      this._gunluk(`#${a.id} arıza yaptı / kaza (elle)`);
      return a;
    }
    // Merkez ile bağlantı koparsa (ağ kesintisi denemesi)
    agKesintisi(acik) { this.ag2.ayar.kayipOrani = acik ? 1 : this.ayar.ag.kayipOrani; this._gunluk(acik ? 'AĞ KESİNTİSİ başladı' : 'Ağ geri geldi'); }
  }
  HS.Dunya = Dunya;
})(typeof window !== 'undefined' ? window : globalThis);
