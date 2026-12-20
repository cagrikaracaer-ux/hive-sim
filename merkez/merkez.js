/* =====================================================================
   HIVE MERKEZ BİLGİSAYARI — merkez/merkez.js
   Bütün bağlı araçların ortak beyni. Araçlardan sürekli telemetri
   alır (GPS konumu, hız, şerit, niyet, gördükleri) ve onlara konum
   ve komut gönderir:
     • Yol eşleştirme: gürültülü GPS'i haritada şeride oturtur ve araca
       "kavşağa şu kadar kaldı" bilgisini yollar (araç haritayı bilmez)
     • Canlı rota: gözlenen hızlarla en hızlı yol + yük dengeleme
     • Görüş ötesi: virajın/menzilin arkasındaki kuyruğu ve kavşakta
       binaların arkasından gelen aracı haber verir
     • Tehlike yayını: bir aracın gördüğü kaza/engel/kapalı yol herkese
     • Kavşak rezervasyonu (ışıksız mod) ya da yeşil dalga hız tavsiyesi
     • Tır konvoyu: tırlara daha kısa takip mesafesi
   Aynı sınıf 'nav' modunda sıradan navigasyon servisi gibi çalışır:
   sadece sabit rota verir, trafik/tehlike bilgisi ve koordinasyon yok.
   ===================================================================== */
(function (g) {
  'use strict';
  const HS = g.HS, M = HS.M;

  class Merkez {
    constructor(o) {
      this.mod = o.mod;                       // 'hive' | 'nav'
      this.ad = o.mod === 'hive' ? 'merkez' : 'nav';
      this.ayar = o.ayar;
      this.ag = new HS.YolAgi(o.harita, o.ayar.isik);   // merkezin kendi harita kopyası
      this.rezervasyon = !!o.rezervasyon;
      this.isiklarAcik = o.isiklarAcik !== false;
      this.rota = new HS.RotaPlanlayici(this.ag);
      this.ky = new HS.KavsakYonetimi({ tampon: 0.8 });
      this.araclar = new Map();
      this.gozlenen = new Map();
      this.tehlikeler = new Map();
      this.kapaliYollar = new Map();          // yol id → öğrenme zamanı
      this.arizaliIsiklar = new Map();        // araçların bildirdiği sönmüş ışıklar
      this.kolHiz = new Map();
      this.atanan = new Map();                // kol → bu kolu rotasında taşıyan araç sayısı
      this.giden = [];
      this.sonKonum = -1; this.sonBakim = 0; this.sonRotaSirasi = 0;
      this.ist = { telemetri: 0, rotaHesap: 0, yenidenRota: 0, tehlikeBildirim: 0, kapaliOgrenilen: 0, eslesmeDogru: 0, eslesmeToplam: 0, islemMs: 0, konumMesaji: 0 };
      this.varisIzgara = this.ag.varisNoktalari;
    }

    _gonder(kime, mesaj, bayt) { this.giden.push({ kime, mesaj, bayt }); }
    disari() { const g0 = this.giden; this.giden = []; return g0; }

    /* ---------------- Telemetri ---------------- */
    al(m, t) {
      if (m.tip !== 'tel') return;
      this.ist.telemetri++;
      let k = this.araclar.get(m.id);
      if (!k) {
        k = { id: m.id, eslesme: null, rota: null, rotaT: -99, hedefDugum: this._hedefBul(m.hedef), tip: m.aracTip, uzunluk: m.uzunluk, sonRotaMesaji: -99 };
        this.araclar.set(m.id, k);
      }
      k.tel = m; k.sonT = t;
      const onceki = k.eslesme;
      k.eslesme = this._eslestir(m, onceki);
      if (onceki && k.eslesme && onceki.serit !== k.eslesme.serit && onceki.serit.tip === 'baglanti') this.ky.birak(m.id, onceki.serit.dugum.id);
      // Canlı hız gözlemi (hive)
      if (this.mod === 'hive' && k.eslesme && k.eslesme.serit.tip === 'yol') {
        const kol = k.eslesme.serit.kol;
        const eski = this.kolHiz.has(kol) ? this.kolHiz.get(kol) : kol.hiz;
        this.kolHiz.set(kol, eski * 0.92 + m.hiz * 0.08);
      }
      for (const o of m.olaylar || []) this._olay(k, o, t);
      if (this.mod === 'hive') {
        if (m.engeller) for (const e of m.engeller) this._tehlikeOgren(e, t, k);
        if (m.nesneler) for (const n of m.nesneler) this._gozlem(n, t);
        if (m.talep && this.rezervasyon) this._rezervasyon(k, m, t);
      }
      if (m.rotaIste) { k.rotaT = -99; }
    }

    _hedefBul(h) {
      let en = null, enM = Infinity;
      for (const d of this.ag.varisNoktalari) { const m = Math.hypot(d.x - h.x, d.y - h.y); if (m < enM) { enM = m; en = d; } }
      return en;
    }

    // Gürültülü GPS + yön + şerit numarası → haritadaki şerit ve konum
    _eslestir(m, onceki) {
      const adaylar = this.ag.izgara.sorgu(m.x, m.y, 14);
      let en = null, enMal = Infinity;
      const goruldu = new Set();
      const p = {};
      for (const L of adaylar) {
        if (goruldu.has(L)) continue; goruldu.add(L);
        const iz = L.cizgi.izdusum(m.x, m.y);
        if (iz.mesafe > 13) continue;
        L.cizgi.konum(iz.s, p);
        const af = Math.abs(M.aciFark(p.aci, m.aci));
        if (af > 0.9) continue;
        let mal = iz.mesafe * 0.6 + af * 6;
        if (L.tip === 'yol') {
          if (m.baglantida) mal += 6;
          if (L.sira !== m.sira) mal += 3.5 * Math.abs(L.sira - m.sira);
          if (L.adet !== m.adet) mal += 3;
        } else {
          if (!m.baglantida) mal += 6;
          if (m.niyet) mal += 4 * Math.abs(M.aciFark(L.cikis.cizgi.basAci(), m.niyet.aci));
        }
        if (onceki) {
          if (L === onceki.serit) mal -= 2.5;
          else if (onceki.serit.cikislar.includes(L) || L.sol === onceki.serit || L.sag === onceki.serit) mal -= 1.5;
        }
        if (mal < enMal) { enMal = mal; en = { serit: L, s: M.sinirla(iz.s, 0, L.uzunluk), t: m.t }; }
      }
      return en || onceki;
    }

    // L şeridinin sonundan başlayarak sola dönüş cebi düğümlerini (kavşak değil) atla: asıl kavşağın
    // giriş şeritleri ve ona olan mesafe. kalan: araçtan L'nin sonuna mesafe.
    _asilKavsak(L, kalan) {
      let seritler = [L];
      for (let i = 0; i < 4 && seritler[0].son.ek.cep && seritler[0].cikislar.length; i++) {
        const c0 = seritler[0].cikislar[0];
        kalan += c0.uzunluk + c0.cikis.uzunluk;
        const yeni = [];
        for (const l of seritler) for (const x of l.cikislar) if (!yeni.includes(x.cikis)) yeni.push(x.cikis);
        seritler = yeni;
      }
      return { seritler, mesafe: kalan, dugum: seritler[0].son };
    }
    // Asıl kavşağa giden şeritlerden (cep: iki şerit) aracın rotasına göre kullanacağı
    _isikSeridi(k, ak) {
      if (ak.seritler.length === 1 || !k.rota) return ak.seritler[0];
      const i = k.rota.kollar.indexOf(ak.seritler[0].kol), sonraki = i >= 0 ? k.rota.kollar[i + 1] : null;
      return (sonraki && ak.seritler.find(l => l.cikislar.some(c => c.cikis.kol === sonraki))) || ak.seritler[0];
    }
    _simdikiS(k, t) {
      const e = k.eslesme; if (!e) return 0;
      return Math.min(e.serit.uzunluk, e.s + k.tel.hiz * Math.max(0, t - k.tel.t));
    }

    _olay(k, o, t) {
      if (o.tip === 'sapma') { k.rotaT = -99; }
      else if (o.tip === 'rezIptal') { this.ky.iptal(k.id); }
      else if (o.tip === 'isikArizasi' && this.mod === 'hive' && k.eslesme && k.eslesme.serit.tip === 'yol') {
        const id = k.eslesme.serit.son.id;
        if (!this.arizaliIsiklar.has(id)) this.ist.isikArizasiOgrenilen = (this.ist.isikArizasiOgrenilen || 0) + 1;
        this.arizaliIsiklar.set(id, t);
      }
      else if (o.tip === 'kapali' && this.mod === 'hive' && k.eslesme && k.eslesme.serit.tip === 'yol') {
        let en = null, enF = 0.4;
        for (const c of k.eslesme.serit.cikislar) { const f = Math.abs(M.aciFark(c.cikis.cizgi.basAci(), o.aci)); if (f < enF) { enF = f; en = c; } }
        if (en && !this.kapaliYollar.has(en.cikis.yol.id)) {
          this.kapaliYollar.set(en.cikis.yol.id, t);
          this.ist.kapaliOgrenilen++;
          this._herkesiYenidenRotala();
        } else if (en) this.kapaliYollar.set(en.cikis.yol.id, t);
      }
    }

    _tehlikeOgren(e, t, k) {
      const b = this.ag.enYakinSerit(e.x, e.y, true, 10);
      if (!b) return;
      let serit = b.serit;
      // aynı kolda bildirilen şerit numarasını tercih et
      const es = serit.kol.seritler.find(s => s.sira === e.sira);
      if (es) serit = es;
      const anahtar = e.id;
      const yeni = !this.tehlikeler.has(anahtar);
      this.tehlikeler.set(anahtar, { serit, s: serit.cizgi.izdusum(e.x, e.y).s, tip: e.tip, t, x: e.x, y: e.y });
      if (yeni) { this.ist.tehlikeBildirim++; this._herkesiYenidenRotala(); }
    }

    _gozlem(n, t) {
      if (this.araclar.has(n.id) && t - this.araclar.get(n.id).sonT < 1.0) return;  // zaten bağlı
      const b = this.ag.enYakinSerit(n.x, n.y, false, 8);
      if (!b) return;
      this.gozlenen.set(n.id, { id: n.id, serit: b.serit, s: b.s, hiz: n.hiz, t, uzunluk: n.uzunluk, tip: n.tip, kaza: n.kaza });
    }

    _herkesiYenidenRotala() { for (const k of this.araclar.values()) k.rotaT = Math.min(k.rotaT, -50); }

    /* ---------------- Rota ---------------- */
    _kolMaliyet(kol, kendi) {
      if (this.mod === 'nav') return kol.uzunluk / kol.hiz;
      if (this.kapaliYollar.has(kol.yol.id)) return 1e6;
      let v = this.kolHiz.has(kol) ? this.kolHiz.get(kol) : kol.hiz;
      v = M.sinirla(v, 1.2, kol.hiz);
      let c = kol.uzunluk / v;
      // tehlikeler: tüm şeritler kapalıysa geçilmez, değilse ceza
      let kapali = 0;
      for (const h of this.tehlikeler.values()) if (h.serit.kol === kol) kapali++;
      if (kapali) c += kapali >= kol.seritler.length ? 1e5 : 25 * kapali;
      c += 0.35 * ((this.atanan.get(kol) || 0) - (kendi ? 1 : 0));   // yük dengeleme
      return c;
    }

    _rotaHesapla(k, t) {
      const e = k.eslesme; if (!e || !k.hedefDugum) return;
      const L = e.serit;
      const basKol = L.tip === 'yol' ? L.kol : L.cikis.kol;
      const tir = k.tip === 'tir';
      const izin = (kol) => !(tir && kol.yol.tirYasak) && !(this.mod === 'hive' && this.kapaliYollar.has(kol.yol.id) && kol !== basKol);
      const kendi = new Set(k.rota ? k.rota.kollar : []);
      const r = this.rota.bul(basKol, k.hedefDugum, (kol) => this._kolMaliyet(kol, kendi.has(kol)), izin);
      this.ist.rotaHesap++;
      if (k.rota) for (const kol of k.rota.kollar) this.atanan.set(kol, (this.atanan.get(kol) || 1) - 1);
      if (r) {
        if (k.rota && k.rota.kollar.join && r.kollar.map(x => x.id).join() !== k.rota.kollar.map(x => x.id).join()) this.ist.yenidenRota++;
        for (const kol of r.kollar) this.atanan.set(kol, (this.atanan.get(kol) || 0) + 1);
      }
      k.rota = r; k.rotaT = t;
    }

    _manevralar(k, t) {
      const e = k.eslesme; if (!e || !k.rota) return [];
      const L = e.serit;
      const kol0 = L.tip === 'yol' ? L.kol : L.cikis.kol;
      const i0 = k.rota.kollar.indexOf(kol0);
      if (i0 < 0) return null;   // rotadan çıkmış
      const s = this._simdikiS(k, t);
      let mesafe = L.tip === 'yol' ? L.uzunluk - s : (L.uzunluk - s) + L.cikis.uzunluk;
      const liste = [];
      for (let i = i0; i < k.rota.kollar.length - 1 && liste.length < 4; i++) {
        const a = k.rota.kollar[i], b = k.rota.kollar[i + 1];
        const gecis = a.sonrakiler.find(x => x.kol === b);
        if (!gecis) break;
        const seritler = a.seritler.filter(l => l.cikislar.some(c => c.cikis.kol === b)).map(l => l.sira);
        // sola dönüş cebinin başı (şerit eklenmesi) manevra değildir
        if (!(a.son && a.son.ek && a.son.ek.cep)) liste.push({ mesafe, donus: gecis.donus, aci: gecis.aci, seritler });
        const c = a.seritler[0].cikislar.find(c => c.cikis.kol === b);
        mesafe += (c ? c.uzunluk : 20) + b.uzunluk;
      }
      return liste;
    }

    /* ---------------- Rezervasyon ---------------- */
    _rezervasyon(k, m, t) {
      const e = k.eslesme; if (!e) return;
      // Kavşağın içindeki araç sıradaki kavşak için erkenden izin isteyebilir (göbekte kısa halka parçaları)
      const L = e.serit.tip === 'baglanti' ? e.serit.cikis : e.serit;
      const s = this._simdikiS(k, t);
      // sola dönüş cebinin başı kavşak değildir: izin, zincirin sonundaki asıl kavşak içindir (her iki cep şeridinin çıkışları)
      const ak = this._asilKavsak(L, e.serit.tip === 'baglanti' ? (e.serit.uzunluk - s) + L.uzunluk : L.uzunluk - s);
      if (ak.dugum.tip === 'giris') return;
      // Konum eşleştirmesi bir parça geride kalmışsa araç başka bir kavşağı soruyordur: yanlış kavşağın iznini
      // vermektense cevap verme (araç bir sonraki telemetride yeniden sorar)
      if (Math.abs(ak.mesafe - m.talep.mesafe) > 15) return;
      let c = null, enF = 0.35;
      const adaylar = ak.seritler.flatMap(x => x.cikislar);
      for (const x of adaylar) { const f = Math.abs(M.aciFark(x.cikis.cizgi.basAci(), m.talep.aci)); if (f < enF) { enF = f; c = x; } }
      if (!c) { this._gonder(k.id, { tip: 'rezYok', t, odo: m.talep.odo, mesafe: m.talep.mesafe }, 24); return; }
      // Kimseyle kesişmeyen hareket (otoyolda ayrılma, göbekten çıkış): sıraya gerek yok
      if (!c.catismalar.length) {
        this.ky.birak(k.id, c.dugum.id);
        this._gonder(k.id, { tip: 'rez', t, serbest: true, tGiris: t, vGiris: 0, aci: c.cikis.cizgi.basAci(), odo: m.talep.odo, mesafe: m.talep.mesafe }, 32);
        return;
      }
      const sp = HS.AracTipleri[k.tip];
      const vDonus = Math.sqrt(sp.yanalIvme * Math.min(c.R, 400));
      // Çıkış şeridinde benim boyum kadar yer kalmıyorsa izni ertele (kavşak içinde kalıp tıkamasın).
      // Aynı şeride girmek için izin almış ama henüz girmemiş araçların boyu da düşülür.
      let enErken = 0;
      const dol = this._doluluk && this._doluluk.get(c.cikis);
      let bos = c.cikis.uzunluk, arkaHiz = 99;
      if (dol && dol.length) { bos = dol[0].s - dol[0].uzunluk; arkaHiz = dol[0].hiz; }
      for (const r of this.ky.rez.values()) if (r.baglanti.cikis === c.cikis && r.id !== k.id && !r.girdi && r.tGiris < t + 12) bos -= r.uzunluk + 3;
      if (arkaHiz < 6 && bos < k.uzunluk + 6 + (arkaHiz < 4 ? (k.tip === 'tir' ? 12 : 4) : 0)) enErken = t + 2.5;
      const { r, q } = this.ky.talep({ id: k.id, c, mesafe: m.talep.mesafe, hiz: m.hiz, t, uzunluk: k.uzunluk, aMax: sp.azamiIvme, vDonus, tir: k.tip === 'tir', enErken, odo: m.talep.odo, vMesafe: m.talep.mesafe });
      if (r) this._rezGonder(r, q, t);
    }
    _rezGonder(r, q, t) {
      this._gonder(q.id, { tip: 'rez', t, tGiris: r.tGiris, vGiris: r.vGiris, aci: r.baglanti.cikis.cizgi.basAci(), odo: q.odo, mesafe: q.vMesafe, gobek: q.halka }, 40);
    }
    // Yeniden planlama için merkezin bu araç hakkında bildiği güncel durum
    // Mesafe, aracın kendi bildirdiği kilometre sayacından gelir (GPS eşleştirme hatası izin saatini kaydırmasın)
    _rezDurum(q, t) {
      const k = this.araclar.get(q.id);
      if (!k || !k.tel || t - k.sonT > 1.5) return null;
      if (k.eslesme && k.eslesme.serit === q.c) return { girdi: true };
      if (k.tel.odo === undefined || q.odo === undefined) return null;
      const kalan = (q.odo + q.vMesafe) - (k.tel.odo + k.tel.hiz * Math.max(0, t - k.tel.t));
      if (kalan < -0.5) return { girdi: true };
      return { mesafe: Math.max(0, kalan), hiz: k.tel.hiz };
    }

    /* ---------------- Her fizik adımında ---------------- */
    adim(t, dunya) {
      const bas = (typeof performance !== 'undefined' ? performance.now() : Date.now());
      // Rota bakımı: eskiyen rotalar sırayla yenilenir
      const yenile = this.mod === 'hive' ? this.ayar.rotaYenilemeSn : 1e9;
      let butce = 6;
      for (const k of this.araclar.values()) {
        if (!k.eslesme) continue;
        const sapti = k.rota && this._manevralar(k, t) === null;
        if (!k.rota || sapti || t - k.rotaT > yenile) {
          if (butce-- <= 0) break;
          this._rotaHesapla(k, t);
          k.sonRotaMesaji = -99;
        }
        if (t - k.sonRotaMesaji >= 1.0 && k.rota) {
          const mv = this._manevralar(k, t);
          if (mv) { this._gonder(k.id, { tip: 'rota', t, manevralar: mv }, 40 + mv.length * 22); k.sonRotaMesaji = t; }
        }
      }
      // Kavşak izinlerini sıra kuralına göre tazele; değişenleri araçlara bildir
      if (this.mod === 'hive' && this.rezervasyon) {
        const degisen = this.ky.planlaHepsi(t, (q) => this._rezDurum(q, t));
        for (const key of degisen) { const r = this.ky.rez.get(key), q = this.ky.talepler.get(key); if (r && q) this._rezGonder(r, q, t); }
      }
      // Hive: araçlara konum ve görüş ötesi bilgi
      if (this.mod === 'hive' && t - this.sonKonum >= 1 / this.ayar.merkezKonumHz - 1e-6) {
        this.sonKonum = t;
        this._dolulukKur(t);
        for (const k of this.araclar.values()) if (k.eslesme && t - k.sonT < 1.5) this._konumGonder(k, t);
      }
      if (t - this.sonBakim > 1) {
        this.sonBakim = t;
        this.ky.temizle(t);
        for (const [id, k] of this.araclar) if (t - k.sonT > 4) {
          if (k.rota) for (const kol of k.rota.kollar) this.atanan.set(kol, (this.atanan.get(kol) || 1) - 1);
          this.ky.birak(id); this.araclar.delete(id);
        }
        for (const [id, o] of this.gozlenen) if (t - o.t > 3) this.gozlenen.delete(id);
        let silindi = false;
        for (const [id, h] of this.tehlikeler) if (t - h.t > 20) { this.tehlikeler.delete(id); silindi = true; }
        for (const [id, tt] of this.kapaliYollar) if (t - tt > 150) { this.kapaliYollar.delete(id); silindi = true; }
        for (const [id, tt] of this.arizaliIsiklar) if (t - tt > 90) this.arizaliIsiklar.delete(id);
        if (silindi) this._herkesiYenidenRotala();
        for (const [kol, v] of this.kolHiz) this.kolHiz.set(kol, v * 0.97 + kol.hiz * 0.03);
        // eşleştirme doğruluğu (yalnızca ölçüm için gerçek dünyayla karşılaştırılır)
        if (dunya) for (const k of this.araclar.values()) {
          const a = dunya.araclar.get(k.id);
          if (!a || !k.eslesme) continue;
          this.ist.eslesmeToplam++;
          if (k.eslesme.serit.no === a.serit.no || (a.degisim && k.eslesme.serit.no === a.degisim.eski.no)) this.ist.eslesmeDogru++;
        }
      }
      this.ist.islemMs += (typeof performance !== 'undefined' ? performance.now() : Date.now()) - bas;
    }

    // Merkezin dünya görüşü: şerit başına araçlar (bağlı + başkalarının gördüğü)
    _dolulukKur(t) {
      const D = this._doluluk = new Map();
      const ekle = (serit, o) => { let l = D.get(serit); if (!l) { l = []; D.set(serit, l); } l.push(o); };
      for (const k of this.araclar.values()) {
        if (!k.eslesme || t - k.sonT > 1.5) continue;
        ekle(k.eslesme.serit, { id: k.id, s: this._simdikiS(k, t), hiz: k.tel.hiz, ivme: k.tel.ivme, uzunluk: k.uzunluk, bagli: true, tip: k.tip, niyet: k.tel.niyet, k });
      }
      for (const o of this.gozlenen.values()) {
        if (t - o.t > 1.5) continue;
        ekle(o.serit, { id: o.id, s: Math.min(o.serit.uzunluk, o.s + o.hiz * (t - o.t)), hiz: o.hiz, uzunluk: o.uzunluk, bagli: false, tip: o.tip });
      }
      for (const l of D.values()) l.sort((a, b) => a.s - b.s);
    }

    // L bir şerit ya da (cep) şerit listesi
    _niyetBaglanti(L, niyet) {
      const liste = Array.isArray(L) ? L : [L];
      if (!niyet || liste[0].tip !== 'yol') return null;
      let en = null, enF = 0.4;
      for (const l of liste) for (const c of l.cikislar) { const f = Math.abs(M.aciFark(c.cikis.cizgi.basAci(), niyet.aci)); if (f < enF) { enF = f; en = c; } }
      return en;
    }

    _konumGonder(k, t) {
      const D = this._doluluk;
      const L = k.eslesme.serit;
      const s = this._simdikiS(k, t);
      // kavşak içindeyse sıradaki kavşağa olan mesafe (erken izin isteyebilsin); sola dönüş cebinin
      // başı kavşak sayılmaz, mesafe cebin bitimindeki asıl kavşağa verilir
      const ak = this._asilKavsak(L.tip === 'yol' ? L : L.cikis, L.tip === 'yol' ? L.uzunluk - s : (L.uzunluk - s) + L.cikis.uzunluk);
      const kavsakMesafe = ak.mesafe, kavsakTip = ak.dugum.tip;
      const msj = { tip: 'konum', t, kavsakMesafe, kavsakTip, onde: null, konvoy: null, catisanlar: null, tehlikeler: null, tavsiyeHiz: null, isikTavsiye: false };
      let bayt = 60;
      // aracın niyet ettiği bağlantı; cebe kadar olan yol parçasındaysa cebin bitimindeki asıl kavşağınki
      const cepte = L.tip === 'yol' && L.son.ek.cep && ak.seritler[0] !== L;
      const c = L.tip !== 'yol' ? L : cepte ? this._niyetBaglanti(ak.seritler, k.tel.niyet) : this._niyetBaglanti(L, k.tel.niyet);
      // 1) Yol boyunca öndeki araç (400 m'ye kadar, görüş ötesi dahil): şerit → (cep ayrılması → cep şeridi) → bağlantı → çıkış
      const yol = [[L, s]];
      if (cepte) {
        const x = c ? L.cikislar.find(x => x.cikis === c.giris) : L.cikislar[0];
        if (x) { yol.push([x, -Infinity]); yol.push([x.cikis, -Infinity]); }
        if (c && x && x.cikis === c.giris) yol.push([c, -Infinity]);
      } else if (L.tip === 'yol' && c) yol.push([c, -Infinity]);
      const son = c && (!cepte || yol.some(p => p[0] === c)) ? c.cikis : null;
      if (son) yol.push([son, -Infinity]);
      let ofs = -s, bulundu = null;
      for (const [l, s0] of yol) {
        const lst = D.get(l);
        if (lst) for (const o of lst) {
          if (o.id === k.id || o.s <= s0 + 0.01) continue;
          const bos = ofs + o.s - o.uzunluk;
          if (bos > 400) break;
          bulundu = { mesafe: bos, hiz: o.hiz, ivme: o.bagli ? o.ivme : undefined, id: o.id, tir: o.tip === 'tir' && o.bagli };
          break;
        }
        if (bulundu) break;
        ofs += l.uzunluk;
        if (ofs > 400) break;
      }
      // rotadaki sonraki kollar (çıkış şeridinin devamı)
      if (!bulundu && son && k.rota && ofs < 400) {
        const i = k.rota.kollar.indexOf(son.kol);
        for (let j = i + 1; j > 0 && j < k.rota.kollar.length && ofs < 400; j++) {
          const kol = k.rota.kollar[j];
          ofs += 20;
          for (const l of kol.seritler) {
            const lst = D.get(l); if (!lst || !lst.length) continue;
            const o = lst[0];
            const bos = ofs + o.s - o.uzunluk;
            if (bos < 400 && (!bulundu || bos < bulundu.mesafe)) bulundu = { mesafe: bos, hiz: o.hiz, id: o.id };
          }
          if (bulundu) break;
          ofs += kol.uzunluk;
        }
      }
      if (bulundu) { msj.onde = bulundu; bayt += 16; if (k.tip === 'tir' && bulundu.tir && bulundu.mesafe < 45) msj.konvoy = { mesafe: bulundu.mesafe, lider: bulundu.id }; }
      // 2) Kavşakta çatışanlar (binaların arkası dahil, niyetleri biliniyor)
      if (c && (L.tip === 'baglanti' || (cepte ? ak.mesafe : L.uzunluk - s) < 170)) {
        const benimKalan = L.tip === 'yol' ? (cepte ? ak.mesafe : L.uzunluk - s) : -s;
        const liste = [];
        for (const kk of c.catismalar) {
          const c2 = kk.diger;
          const ic = D.get(c2);
          if (ic) for (const o of ic) {
            if (o.s - o.uzunluk > kk.sDiger + 1) continue;
            const v = Math.max(o.hiz, 0.5), dist = kk.sDiger - o.s;
            liste.push({ id: o.id, kutuda: true, varis: Math.max(0, Math.min(dist / v, HS.varisTahmini(dist, o.hiz, o.tip, c2.hiz))), cikis: Math.max(0, (dist + o.uzunluk + 1) / v), oncelik: c2.oncelik, hiz: o.hiz, benimMesafe: benimKalan + kk.s, tip: kk.tip });
          }
          // çatışan bağlantıdan çıkmış ama dorsesi hâlâ noktayı kapatan araç
          const cx = D.get(c2.cikis);
          if (cx) for (const o of cx) {
            if (o.s - o.uzunluk >= 0) break;
            const arka = c2.uzunluk + o.s - o.uzunluk;
            if (arka > kk.sDiger + 1) continue;
            liste.push({ id: o.id, kutuda: true, varis: 0, cikis: (kk.sDiger + 1 - arka) / Math.max(o.hiz, 0.5), oncelik: c2.oncelik, hiz: o.hiz, benimMesafe: benimKalan + kk.s, tip: kk.tip });
          }
          const isik2 = c2.giris.son.tip === 'isik' && this.isiklarAcik && !this.arizaliIsiklar.has(c2.giris.son.id) ? this.ag.isikDurumu(c2.giris.son, c2.giris.isikFazi, t).durum : null;
          const gl = D.get(c2.giris);
          if (gl) for (let i = gl.length - 1, say = 0; i >= 0 && say < 3; i--, say++) {
            const o = gl[i];
            if (!o.bagli) continue;
            const oc = this._niyetBaglanti(c2.giris, o.niyet);
            if (oc !== c2) continue;
            const dist = (c2.giris.uzunluk - o.s) + kk.sDiger;
            liste.push({ id: o.id, kutuda: false, varis: HS.varisTahmini(dist, o.hiz, o.tip, c2.hiz), cikis: HS.varisTahmini(dist + o.uzunluk + 1, o.hiz, o.tip, c2.hiz), oncelik: c2.oncelik, hiz: o.hiz, durdu: o.hiz < 0.5 && c2.giris.uzunluk - o.s < 6, isik: isik2, benimMesafe: benimKalan + kk.s, mesafe: dist, tip: kk.tip });
          }
          // çatışan şerit kısa bir sola dönüş cebiyse cebin gerisindeki araçlar da: hangi cep şeridine
          // gireceklerini rotalarından bilirim
          if (c2.giris.bas && c2.giris.bas.ek && c2.giris.bas.ek.cep) for (const cc of c2.giris.girisler) {
            const ul = D.get(cc.giris); if (!ul) continue;
            for (let i = ul.length - 1, say = 0; i >= 0 && say < 3; i--, say++) {
              const o = ul[i], ko = this.araclar.get(o.id);
              const dist = (cc.giris.uzunluk - o.s) + cc.uzunluk + c2.giris.uzunluk + kk.sDiger;
              if (dist > 250) break;
              if (!o.bagli || !ko || !ko.rota) continue;
              const j = ko.rota.kollar.indexOf(c2.giris.kol);
              if (j < 0 || ko.rota.kollar[j + 1] !== c2.cikis.kol) continue;
              liste.push({ id: o.id, kutuda: false, varis: HS.varisTahmini(dist, o.hiz, o.tip, c2.hiz), cikis: HS.varisTahmini(dist + o.uzunluk + 1, o.hiz, o.tip, c2.hiz), oncelik: c2.oncelik, hiz: o.hiz, durdu: false, isik: isik2, benimMesafe: benimKalan + kk.s, mesafe: dist, tip: kk.tip });
            }
          }
        }
        if (liste.length) { msj.catisanlar = liste; bayt += liste.length * 26; }
      }
      // 3) Tehlikeler (aynı yön, ileride)
      if (this.tehlikeler.size && L.tip === 'yol') {
        const th = [];
        for (const h of this.tehlikeler.values()) {
          if (h.serit.kol === L.kol && h.s > s) th.push({ sira: h.serit.sira, mesafe: h.s - s, tip: h.tip });
          else if (k.rota) {
            const i = k.rota.kollar.indexOf(L.kol), j = k.rota.kollar.indexOf(h.serit.kol);
            if (i >= 0 && j === i + 1) th.push({ sira: h.serit.sira, mesafe: (L.uzunluk - s) + 20 + h.s, tip: h.tip });
          }
        }
        if (th.length) { msj.tehlikeler = th; bayt += th.length * 14; }
      }
      // 4) Yeşil dalga hız tavsiyesi (ışıklar açıkken)
      // (sola dönüş cebi kavşak değildir: ışık cebin bitimindedir; aracın rotasına göre cebin hangi şeridi)
      const IL = L.tip === 'yol' ? this._isikSeridi(k, ak) : null;
      if (IL && IL.son.tip === 'isik' && this.isiklarAcik && !this.rezervasyon && !this.arizaliIsiklar.has(IL.son.id)) {
        const d = ak.mesafe, v = k.tel.hiz;
        if (d > 25 && d < 350) {
          const tv = d / Math.max(v, 1);
          const simdi = this.ag.isikDurumu(IL.son, IL.isikFazi, t);
          const varista = this.ag.isikDurumu(IL.son, IL.isikFazi, t + tv);
          if (varista.durum !== 'yesil') {
            const ty = simdi.durum === 'yesil' ? (simdi.kalan + IL.son.isik.sari + this.ag._yesileKalan(IL.son, IL.isikFazi, t + simdi.kalan + IL.son.isik.sari)) : this.ag._yesileKalan(IL.son, IL.isikFazi, t);
            const va = d / (ty + 2.0);   // yeşil başlangıcından 2 sn sonra: kutudaki son araçlar çıkmış olsun
            if (va > 0.35 * IL.hiz && va < v + 0.5) { msj.tavsiyeHiz = va; msj.isikTavsiye = true; bayt += 8; }
          }
        }
      }
      this.ist.konumMesaji++;
      this._gonder(k.id, msj, bayt);
    }
  }
  HS.Merkez = Merkez;
})(typeof window !== 'undefined' ? window : globalThis);
