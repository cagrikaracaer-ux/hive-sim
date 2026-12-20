/* =====================================================================
   ARAÇ BEYNİ — araclar/arac.js
   Bir aracın sürüş yazılımı. Haritayı BİLMEZ. Girdileri:
     1) Kendi kameralarının sahnesi (sim/algilama.js üretir)
     2) Ağdan gelen mesajlar (merkez ya da navigasyon servisi)
   Çıktıları: gaz/fren (ivme), şerit değiştirme, kavşakta çıkış seçimi,
   sinyal ve merkeze giden telemetri.
   Sürüş modeli: IDM (araç takibi) + MOBIL benzeri şerit değiştirme +
   kavşakta boşluk kabulü / DUR sırası / ışık / rezervasyon takibi.
   ===================================================================== */
(function (g) {
  'use strict';
  const HS = g.HS, M = HS.M;

  class AracBeyni {
    constructor(o) {
      const r = this.r = o.rastgele;
      this.id = o.id; this.tip = o.tip; this.spec = o.spec; this.surucu = o.surucu;
      this.bagli = o.bagli;                 // hive merkezine bağlı mı
      this.hedef = o.hedef;                 // varış adresi {x, y, ad}
      this.ayar = o.ayar;
      this.rezervasyonModu = !!o.rezervasyonModu;
      const S = o.spec.surus[o.surucu];
      const sap = (ort, s) => (s ? r.normal(ort, s) : ort);
      this.menzil = o.spec.algilayici[o.surucu === 'insan' ? 'insan' : 'otonom'].menzil;
      this.p = {
        T: Math.max(0.6, sap(S.T, S.Tsapma)), konvoyT: S.konvoyT || S.T,
        s0: S.s0, a: S.a, b: S.b, nezaket: S.nezaket,
        aralikKabul: Math.max(1.2, sap(S.aralikKabul, S.aralikSapma)),
        tepki: Math.max(0.05, sap(S.tepki, S.tepkiSapma)),
        hizCarpani: S.hizCarpani ? M.sinirla(sap(S.hizCarpani, S.hizCarpaniSapma), 0.85, 1.25) : 1,
        sinyal: S.sinyalKullanimi === undefined ? 1 : S.sinyalKullanimi,
        dikkatOran: (S.dikkatsizlikSaatte || 0) / 3600, dikkatSn: S.dikkatsizlikSn || 0,
      };
      this.p.b0 = this.p.b; this.p.a0 = this.p.a;
      this.insan = this.surucu === 'insan';
      this.uzunluk = o.spec.uzunluk;
      this.hizLimiti = 50 / 3.6;            // levha okunana dek şehir içi varsayımı
      this.odometre = 0; this.sonT = -1;
      this.manevralar = [];                 // [{kalanOdo, donus, aci, seritler}]
      this.hk = null;                       // merkezden son konum mesajı
      this.rez = null;                      // kavşak rezervasyonu
      this.secim = null;                    // seçilen çıkış (sahneden)
      this.hedefSira = null;
      this.sinyal = null; this.sinyalT = 0; this.sinyalKullan = r() < this.p.sinyal;
      this.sonSeritKarar = -5;
      this.durduBurada = false; this.durmaZamani = 0;
      this.tampon = []; this.sonIvme = 0;
      this.dikkatsizBitis = -1;
      this.sonrakiDikkat = this.p.dikkatOran > 0 ? r.ustel(this.p.dikkatOran) : Infinity;
      this.sonTelemetri = -10; this.sonNesneRaporu = -10;
      this.olaylar = []; this.bildirilen = new Set();
      this.rotaDisi = false; this.navIstendi = false;
      this.durum = 'Yola çıktı';
      this.talep = null; this.sonTalep = -9;
      this.sonGorulenKavsakMesafe = null;
    }

    /* ---------- Gelen mesajlar ---------- */
    al(m) {
      if (m.tip === 'rota') {
        this.manevralar = m.manevralar.map(x => ({ ...x, kalanOdo: this.odometre + x.mesafe }));
        this.rotaDisi = false; this.navIstendi = false;
      } else if (m.tip === 'konum') {
        this.hk = m; this.hk.alOdo = this.odometre;
      } else if (m.tip === 'rez') {
        // kavsakOdo: izin istendiği andaki kilometre sayacı + çizgiye mesafe → hangi kavşağın izni olduğu
        this.rez = { tGiris: m.tGiris, vGiris: m.vGiris, aci: m.aci, serbest: !!m.serbest, gobek: !!m.gobek, kavsakOdo: (m.odo !== undefined ? m.odo : this.odometre) + m.mesafe };
      } else if (m.tip === 'rezYok') {
        this.rez = null;
      }
    }
    // Elimdeki izin bu kavşak (çizgiye d metre) ve bu çıkış için mi?
    _rezBunun(d, aci) {
      const r = this.rez;
      return !!r && Math.abs(r.kavsakOdo - (this.odometre + d)) < 12 && (aci == null || Math.abs(M.aciFark(r.aci, aci)) <= 0.35);
    }

    _manevra(kavsakMesafe) {
      // görünen kavşağa denk gelen manevra (göbekte kavşaklar sık: en yakın eşleşeni al)
      while (this.manevralar.length > 1 && this.manevralar[0].kalanOdo - this.odometre < -25) this.manevralar.shift();
      if (!this.manevralar.length) return null;
      if (kavsakMesafe == null) {
        for (const m of this.manevralar) if (m.kalanOdo - this.odometre > -5) return m;
        return null;
      }
      let en = null, enF = 45;
      for (const m of this.manevralar) { const f = Math.abs(m.kalanOdo - this.odometre - kavsakMesafe); if (f < enF) { enF = f; en = m; } }
      return en;
    }

    /* ---------- IDM ---------- */
    _idm(v, vL, bosluk, v0, T) {
      const p = this.p;
      const dv = v - vL;
      const sStar = p.s0 + Math.max(0, v * (T || p.T) + v * dv / (2 * Math.sqrt(p.a * p.b)));
      const etk = this._serbest(v, v0);
      return etk - p.a * Math.pow(sStar / Math.max(bosluk, 0.1), 2);
    }
    _serbest(v, v0) {
      // istenen hızın üstündeyken (limit düştü, dönüş, tavsiye) yumuşak yavaşla; IDM terimi burada patlar
      if (v > v0) return -Math.min(this.p.b * 0.7, 0.5 + (v - v0) * 0.6);
      return this.p.a * (1 - Math.pow(v / Math.max(v0, 0.1), 4));
    }
    // Araç takibi: ACC modeli (IDM + sabit ivme sezgisi, Kesting & Treiber).
    // IDM'nin araya giren araçta ya da uzaktaki duran nesnede aşırı frenlemesini önler.
    _takip(v, vL, bosluk, v0, T, aL) {
      const sn = Math.max(bosluk, 0.1);
      const aI = this._idm(v, vL, sn, v0, T);
      const at = Math.min(aL || 0, this.p.a);
      let aC;
      if (at < 0 && vL * (v - vL) <= -2 * sn * at) aC = (v * v * at) / (vL * vL - 2 * sn * at);
      else aC = at - (v > vL ? (v - vL) * (v - vL) : 0) / (2 * sn);
      let a = aI >= aC ? aI : 0.01 * aI + 0.99 * (aC + this.p.b * Math.tanh((aI - aC) / this.p.b));
      if (v > vL && sn > this.p.s0 + 1 + v * 0.3) {
        const kin = -((v - vL) * (v - vL)) / (2 * Math.max(sn - this.p.s0 - v * 0.2, 0.5)) + Math.min(aL || 0, 0);
        a = Math.max(a, kin * 1.2);
      }
      return a;
    }
    // Çizgide durma: gereken yavaşlama rahat frenin yarısını aşınca sabit yavaşlamayla dur; yakında süzül
    _dur(v, d) {
      if (d <= 0.2) return v > 0.2 ? -Math.max(this.p.b, v * v / 0.4) : -this.p.b;
      const gerek = (v * v) / (2 * (d - 0.2));
      if (gerek >= this.p.b * 0.45) return -gerek;
      if (d < 15) { const vt = Math.sqrt(2 * 0.4 * this.p.b * (d - 0.2)); return Math.min(this.p.a * 0.6, (vt - v) * 1.2); }
      return Infinity;
    }
    // Duran/yavaş araç çizgiye en erken ne zaman varır, kalkınca hangi hıza çıkar
    _kalkis(d, v, r) {
      const aK = Math.max(0.3, Math.min(this.p.a, this._azamiIvme(v)) * 0.9);
      const vK = Math.max(Math.max(r.vGiris, 2.5), Math.sqrt(2 * aK * Math.max(d, 0)));
      return { sure: this._sure(d, v, vK, aK), vK };
    }
    // Dorsesi hâlâ önceki kavşağın kutusunda mı ve kutudan çıktıktan sonra rahat frenle durabilir mi?
    _kutudan(S, v, d) {
      const kalanKutu = this.uzunluk + 3 - S.serit.yolBasi;
      return kalanKutu > 0 && d - kalanKutu > v * v / (2 * this.p.b) + 6;
    }
    // Rezervasyon takibi: tGiris anında çizgide, vGiris hızıyla olacak "sanal araç"ı izle.
    // Bekleyen araç, kalkıp tam zamanında varacağı an kalkar (izin saati kaymasın, geç kalmasın).
    _rezTakip(v, d, r, t) {
      const D = r.tGiris - t;
      const vg = Math.max(r.vGiris, 2.5);
      // Erken mi? Hızımı korursam izin saatinden önce çizgide olurum: ŞİMDİ rahat frenle vc'ye inip
      // vc ile giderim, tam saatinde varırım:  (v-vc)/b + (d - (v²-vc²)/2b)/vc = D
      //   →  vc = v - bD + √(b²D² - 2b(vD - d)).  Kök yoksa rahat frenle bile erken: çizgide durup bekler.
      if (D > 0.2 && d > 1 && v * D > d + 1) {
        const b = this.p.b, disk = b * b * D * D - 2 * b * (v * D - d);
        const vc = disk >= 0 ? v - b * D + Math.sqrt(disk) : 0;
        if (vc >= 1.5) return M.sinirla((vc - v) * 1.5, -b * 1.6, this._azamiIvme(v));
        const ai = this._dur(v, d - 0.8);
        return ai === Infinity ? Math.min(0, (Math.sqrt(2 * 0.45 * b * Math.max(d - 1, 0)) - v) * 1.2) : ai;
      }
      const dRef = vg * Math.max(D, 0);          // sanal aracın çizgiye uzaklığı
      const hata = d - dRef;                      // + : geride kaldım, hızlan
      let vHedef = vg + 0.6 * hata;
      const k = this._kalkis(d, v, r);
      if (D <= k.sure + 0.15) vHedef = Math.max(vHedef, k.vK);
      vHedef = M.sinirla(vHedef, 0, Math.max(vg, this.hizLimiti * this.p.hizCarpani));
      return M.sinirla((vHedef - v) * 1.2, -this.p.b * 1.6, this._azamiIvme(v));
    }
    // d metreyi, en çok vmax hıza a ivmeyle çıkarak kaç saniyede gider
    _sure(d, v, vmax, a) {
      if (d <= 0) return 0;
      if (v >= vmax) return d / Math.max(v, 0.5);
      const tH = (vmax - v) / a, sH = (v + vmax) / 2 * tH;
      if (sH >= d) return (-v + Math.sqrt(v * v + 2 * a * d)) / a;
      return tH + (d - sH) / vmax;
    }
    _azamiIvme(v) {
      const sp = this.spec;
      return Math.min(sp.azamiIvme, (sp.tamGuc * 1000) / (sp.kutle * Math.max(v, 1)));
    }

    _istenenHiz(S) {
      let v0 = Math.min(this.hizLimiti * this.p.hizCarpani, this.spec.azamiHiz / 3.6);
      if (S.serit.baglantida && this.secim) {
        const vd = Math.sqrt(this.spec.yanalIvme * Math.min(this.secim.R, 400));
        v0 = Math.min(v0, vd);
      }
      if (this.hk && this.hk.tavsiyeHiz && this.bagli) v0 = Math.min(v0, Math.max(this.hk.tavsiyeHiz, 3));
      if (S.hava) {
        v0 *= this.insan ? S.hava.insanHiz : S.hava.otonomHiz;
        if (!this.insan) {
          // görebildiği mesafede durabileceği hız (hive araçları merkezden görüş ötesini de alır)
          const R = this.menzil * S.hava.menzil * (this.bagli ? 1.6 : 1);
          v0 = Math.min(v0, Math.sqrt(2 * this.p.b * Math.max(5, R - 8)));
        }
      }
      return Math.max(v0, 1);
    }

    /* ---------- Ana karar (10 Hz) ---------- */
    karar(S, t) {
      const dt = this.sonT >= 0 ? t - this.sonT : 0;
      this.sonT = t;
      this.odometre += S.hiz * dt;
      // İnsan: dikkat dağınıklığı — sahne işlenmez, son komut sürer
      if (this.insan) {
        if (t >= this.sonrakiDikkat) {
          this.dikkatsizBitis = t + this.p.dikkatSn;
          this.sonrakiDikkat = t + this.p.dikkatSn + this.r.ustel(this.p.dikkatOran);
        }
        if (t < this.dikkatsizBitis) { this.durum = 'Dikkati dağıldı'; return { ivme: this._gecikme(t, this.sonIvme), serit: null, cikis: this.secim ? this.secim.id : null, sinyal: this.sinyal }; }
      }
      // Hava: kaygan yolda fren ve ivme zayıflar
      const hv = S.hava;
      this.p.b = this.p.b0 * (hv ? hv.surtunme : 1);
      this.p.a = this.p.a0 * (hv && hv.tip === 'yagmur' ? 0.85 : 1);
      if (S.levha) {
        let h = S.levha.hiz;
        if (this.tip === 'tir' && S.levha.tirHiz) h = Math.min(h, S.levha.tirHiz);
        this.hizLimiti = h;
      }
      if (!S.serit.baglantida && this._oncekiBaglantida) {
        // cep ayrılması kavşak değildir: seçim, sarıda geçme kararı ve izin cebin bitimindeki kavşağa kadar sürer
        if (!this._cepBaglantisi) {
          this._isikBildirildi = false; this.saridaGecti = false; this.durduBurada = false; this.secim = null; this.hedefSira = null; this.sinyalKullan = this.r() < this.p.sinyal; this.beklemeBas = null;
        }
        if (this.rez && this.rez.kavsakOdo < this.odometre + 2) this.rez = null;   // sıradaki kavşağın izni kalır
      }
      this._oncekiBaglantida = S.serit.baglantida; this._cepBaglantisi = !!S.serit.cepBaglantisi;
      this._yolBasi = S.serit.yolBasi;

      const v = S.hiz;
      const v0 = this._istenenHiz(S);
      let a = this._serbest(v, v0), neden = 'Seyir';
      const birak = (deger, n) => { if (deger < a) { a = deger; neden = n; } };

      // Öndeki araç (kamera)
      if (S.onde) {
        let T = this.p.T;
        if (this.bagli && this.hk && this.hk.konvoy && Math.abs(this.hk.konvoy.mesafe - S.onde.mesafe) < 8) T = this.p.konvoyT;
        let vL = S.onde.hiz;
        // V2X: merkez liderin ivmesini bildirdiyse öngör
        if (this.bagli && this.hk && this.hk.onde && this.hk.onde.ivme !== undefined && Math.abs(this.hk.onde.mesafe - S.onde.mesafe) < 10) vL = Math.max(0, vL + Math.min(0, this.hk.onde.ivme) * 0.6);
        const aL = this.bagli && this.hk && this.hk.onde && this.hk.onde.ivme !== undefined && Math.abs(this.hk.onde.mesafe - S.onde.mesafe) < 10 ? this.hk.onde.ivme : (S.onde.fren ? -2 : 0);
        birak(this._takip(v, vL, S.onde.mesafe, v0, T, aL), S.onde.kaza ? 'Önde kaza' : S.onde.sabit ? 'Önde engel' : (T < this.p.T ? 'Konvoyda' : 'Öndeki aracı izliyor'));
      }
      // Hive: kameranın göremediği öndeki araç (viraj, menzil ötesi kuyruk)
      if (this.bagli && this.hk && this.hk.onde) {
        const yas = t - this.hk.t;
        const m = this.hk.onde.mesafe - (this.odometre - this.hk.alOdo) + this.hk.onde.hiz * yas;
        // kavşağın içindeyken (dorsesi dahil) uzaktaki kuyruk için yavaşlamaz: önce kavşağı boşaltır
        if (yas < 1.0 && m > this.menzil * 0.7 && !S.serit.baglantida && S.serit.yolBasi > this.uzunluk + 3 && (!S.onde || m > S.onde.mesafe + 15)) birak(this._takip(v, this.hk.onde.hiz, m, v0, this.p.T, this.hk.onde.ivme), 'Merkez: ileride kuyruk');
      }
      // Nezaket: önüme girmek isteyene yer aç
      if (!S.serit.baglantida) for (const k of S.kaynasanlar) {
        if (this.r() < this.p.nezaket * 0.5 + (this.bagli ? 0.3 : 0)) birak(Math.max(this._idm(v, k.hiz, k.mesafe, v0), -1.5), 'Yol açıyor');
      }

      // Kavşak
      const kv = this._kavsak(S, t, v, v0);
      if (kv.ivme !== undefined) birak(kv.ivme, kv.neden);

      // Şerit değiştirme
      let serit = null;
      const sd = this._seritKarari(S, t, v, v0, a);
      if (sd) { if (sd.serit) serit = sd.serit; if (sd.ivme !== undefined) birak(sd.ivme, sd.neden); if (sd.neden && !sd.ivme) neden = sd.neden; }

      // Acil fren
      if (S.onde && v > S.onde.hiz) {
        const ttc = S.onde.mesafe / (v - S.onde.hiz);
        if (ttc < 1.2 || S.onde.mesafe < 0.8) { a = -this.spec.acilFren; neden = 'ACİL FREN'; }
      }
      a = M.sinirla(a, -this.spec.acilFren, this._azamiIvme(v));
      this.sonIvme = a;
      this.durum = neden;
      return { ivme: this.insan ? this._gecikme(t, a) : a, serit, cikis: this.secim ? this.secim.id : null, sinyal: this.sinyal };
    }

    _gecikme(t, a) {
      this.tampon.push({ t: t + this.p.tepki, a });
      while (this.tampon.length > 1 && this.tampon[1].t <= t) this.tampon.shift();
      if (this.tampon[0].t <= t) this._uygulanan = this.tampon[0].a;
      return this._uygulanan !== undefined ? this._uygulanan : 0;
    }

    /* ---------- Kavşak davranışı ---------- */
    _kavsak(S, t, v, v0) {
      const K = S.kavsak;
      const sonuc = {};
      if (S.serit.baglantida && !(S.serit.cepBaglantisi && K)) {
        this.sinyal = this.secim && this.secim.donus !== 'duz' && this.sinyalKullan ? this.secim.donus : null;
        // Kutunun içinde: yolumu kesmek üzere olan araç varsa dur (son savunma)
        // Kutunun içinde durmak başka yolları tıkar: ancak çatışma noktasından ÖNCE durabiliyorsam dur
        for (const k of S.catisanlar) {
          if (k.tip === 'birlesme' || k.benimMesafe <= 1.5) continue;
          const aa = Math.max(0.4, Math.min(this._azamiIvme(v), this.p.a)), vg = Math.max(v, 6);
          const t1 = this._sure(k.benimMesafe, v, vg, aa), t1c = this._sure(k.benimMesafe + this.uzunluk + 1, v, vg, aa);
          if (!(t1 < k.cikis + 0.3 && t1c > k.varis - 0.3)) continue;
          if (!(k.kutuda && k.varis < 0.3)) continue;      // nokta şu an doluysa
          const d = k.benimMesafe - 1.5;
          if (v * v / (2 * this.spec.acilFren * 0.8) < d) {
            const ai = this._dur(v, d);
            if (ai < (sonuc.ivme === undefined ? Infinity : sonuc.ivme)) { sonuc.ivme = ai; sonuc.neden = 'Kavşak içinde yol veriyor'; }
          }
        }
        // Cep ayrılmasının üstünde: asıl kavşağa hazırlık sürer
        // (rezervasyonda: cep ayrılmasının üstünde de izin saatini izle)
        if (S.serit.cepBaglantisi && this.rezervasyonModu && this.rez && !this.rez.serbest) {
          const dK = this.rez.kavsakOdo - this.odometre, D = this.rez.tGiris - t;
          if (dK > 3 && D > 0.3) { const ai = this._rezTakip(v, dK, this.rez, t); if (ai < (sonuc.ivme === undefined ? Infinity : sonuc.ivme)) { sonuc.ivme = ai; sonuc.neden = `İzinli geçiş: ${D.toFixed(1)} sn sonra`; } }
        }
        // Rezervasyon: kavşağın içindeyken sıradaki kavşak için izni şimdiden iste (göbekte halka parçaları kısa)
        if (this.rezervasyonModu && this.hk && this.hk.kavsakMesafe != null && this.hk.kavsakTip !== 'giris' && t - this.hk.t < 1.0) {
          const dK = this.hk.kavsakMesafe - (this.odometre - this.hk.alOdo);
          const m = this._manevra(dK);
          if (m && dK > 2 && dK < 420) this.talep = { mesafe: dK, aci: m.aci, odo: this.odometre };
        }
        return sonuc;
      }
      // Rezervasyon modunda: kavşak henüz görünmese de merkezin verdiği mesafeyle erkenden izin iste
      // (sola dönüş cebinin başı kavşak değildir: hem kamera hem merkez mesafeyi cebin bitimindeki asıl kavşağa verir)
      if (this.rezervasyonModu && (!K || K.tip !== 'giris')) {
        let dK = K ? K.mesafe : null, aci = null;
        if (!K && this.hk && this.hk.kavsakMesafe != null && this.hk.kavsakTip !== 'giris' && t - this.hk.t < 2.5) dK = this.hk.kavsakMesafe - (this.odometre - this.hk.alOdo);
        const m = this._manevra(dK);
        aci = this.secim ? this.secim.aci : (m ? m.aci : null);
        if (dK !== null && dK < 420 && aci !== null) this.talep = { mesafe: dK, aci, odo: this.odometre };
        if (!K && dK !== null && dK > 5 && this._rezBunun(dK, null) && !this.rez.serbest) {
          const D = this.rez.tGiris - t;
          // dorsesi önceki kavşaktaysa ve kutudan çıktıktan sonra da rahat durabilecekse yavaşlamayı ertele (kavşağı tıkamasın)
          const kutudan = this._kutudan(S, v, dK);
          if (D > 0.3 && !kutudan) { const ai = this._rezTakip(v, dK, this.rez, t); if (ai < 0) { sonuc.ivme = ai; sonuc.neden = `İzinli geçiş: ${D.toFixed(1)} sn sonra`; } }
        }
      }
      if (!K) { this.secim = null; return sonuc; }
      if (K.tip === 'giris') { this.secim = null; this.sinyal = null; sonuc.neden = 'Çıkışa gidiyor'; return sonuc; }
      this.sonGorulenKavsakMesafe = K.mesafe;
      // Sönmüş ışık: kavşak dört yönlü DUR gibi işler; hive aracı merkeze bildirir
      const tip = K.tip === 'isik' && K.isik === 'arizali' ? 'dur' : K.tip;
      if (tip !== K.tip && !this._isikBildirildi) { this._isikBildirildi = true; this._olay('isikArizasi', { mesafe: K.mesafe }); }

      this._cikisSec(S, t);
      const sec = this.secim;
      if (sec) {
        this.sinyal = (sec.donus === 'sag' || sec.donus === 'sol') && K.mesafe < 110 && this.sinyalKullan ? sec.donus : (sec.donus === 'geri' ? 'sol' : null);
      }
      let ivme = Infinity, neden = null;
      if (sec) {
        const vd = Math.min(sec.hiz * this.p.hizCarpani, Math.sqrt(this.spec.yanalIvme * Math.min(sec.R, 400)));
        if (v > vd) { const ai = (vd * vd - v * v) / (2 * Math.max(K.mesafe - 1, 1)); if (ai < -this.p.b * 0.3 && ai < ivme) { ivme = ai; neden = 'Dönüş için yavaşlıyor'; } }
      }
      let durIstendi = false;
      const durAt = (n) => { durIstendi = true; const ai = this._dur(v, K.mesafe - 0.8); if (ai < ivme) { ivme = ai; neden = n; } else if (ai === Infinity && !neden) neden = n; };
      // (çizgide duran/emekleyen araç her zaman durabilir: K.mesafe çizgide ~0,2 m olduğu için ayrıca bakılır)
      const durabilir = v < 1.5 || v * v / (2 * this.p.b) < K.mesafe - 1;
      const acilDurabilir = v < 1.5 || v * v / (2 * this.spec.acilFren * 0.6) < K.mesafe - 0.5;
      // Çizgide duramıyorsa son çare: çatışma noktasından önce durabiliyorsa kutunun içinde orada dur
      const noktadaDur = (c) => {
        const k = this._catismaK; if (!k || !(k.benimMesafe > 2.5)) return;
        const dC = k.benimMesafe - 2;
        if (v * v / (2 * this.spec.acilFren * 0.85) < dC) { const ai = this._dur(v, dC); if (ai < ivme) { ivme = ai; neden = c; } }
      };

      if (!sec) {
        if (this.hedefSira === null) durAt('Yol arıyor'); else neden = 'Dönüş şeridine geçmeye çalışıyor';
        if (tip === 'isik' && ((K.isik === 'kirmizi' && (acilDurabilir || v < 3)) || (K.isik === 'sari' && durabilir))) durAt('Kırmızı ışık');
        if (tip === 'dur' && !this.durduBurada) durAt('DUR levhası');
      }
      else if (this.rezervasyonModu) {
        this.talep = { mesafe: K.mesafe, aci: sec.aci, odo: this.odometre };
        const r = this.rez;
        if (!this._rezBunun(K.mesafe, sec.aci)) durAt(K.gobek ? 'Göbek: merkezden sıra bekliyor' : 'Merkezden geçiş izni bekliyor');
        else if (r.serbest) {
          // kimseyle kesişmeyen hareket: kendi kamerasıyla geçer
          const c = this._catisma(S, v, sec, true);
          if (c) durAt(c); else if (!neden) neden = K.gobek ? 'Göbekten çıkıyor' : 'Serbest geçiş';
        } else {
          const D = r.tGiris - t;
          // izin saati geçtiyse (çıkış dolu diye beklemiş olabilir) girmez: sırası korunarak yeni saat ister
          const gecKalir = D < -0.6 && (K.mesafe > 1.5 || v < 2);
          if (gecKalir && acilDurabilir) { this.rez = null; this._olay('rezIptal', { mesafe: K.mesafe }); durAt('Geç kaldı, sırası korunarak yeni saat istiyor'); }
          else {
            let ai = this._rezTakip(v, K.mesafe, r, t);
            if (this._kutudan(S, v, K.mesafe)) ai = Math.max(ai, 0);   // önce önceki kavşağı boşalt
            if (ai < ivme) { ivme = ai; neden = D > 0.2 ? (K.gobek && !r.gobek ? `Göbektekilere yol veriyor: ${D.toFixed(1)} sn sonra girecek` : `İzinli geçiş: ${D.toFixed(1)} sn sonra`) : (K.gobek && r.gobek ? 'Göbekte, geçiş hakkı onda' : 'İzinle geçiyor'); }
            if (K.mesafe < 3 && v < 2 && D > this._kalkis(K.mesafe, v, r).sure + 0.15) durAt(K.gobek ? 'Göbeğe girmek için sırasını bekliyor' : 'İzin saatini bekliyor');
          }
          const c = this._catisma(S, v, sec, true);
          if (c) durAt(c);
        }
      } else if (tip === 'isik') {
        if (K.isik === 'kirmizi') { if ((acilDurabilir && !this.saridaGecti) || v < 3) durAt('Kırmızı ışık'); else if (this.saridaGecti) neden = 'Sarıda geçiyor'; }
        else if (K.isik === 'sari') {
          // hive aracı sarının ne kadar süreceğini merkezden bilir: sarı bitmeden çizgiyi geçemeyecekse ve
          // biraz sert frenle de olsa durabiliyorsa durur (ikilem bölgesi)
          const yetisir = this.bagli && K.isikKalan != null && K.mesafe / Math.max(v, 1) < K.isikKalan - 0.3;
          const durur = durabilir || (this.bagli && !yetisir && v * v / (2 * this.spec.acilFren * 0.5) < K.mesafe - 1);
          if (durur && !this.saridaGecti) durAt('Sarı ışık: duruyor'); else this.saridaGecti = true;
        }
        else this.saridaGecti = false;
        if (K.isik !== 'kirmizi' && (K.isik !== 'sari' || !durabilir)) {
          const c = this._catisma(S, v, sec, false);
          if (c) { if (acilDurabilir) durAt(c); else noktadaDur(c); }
          if (this.bagli && this.hk && this.hk.isikTavsiye) neden = neden || 'Yeşil dalga hızında';
        }
      } else if (tip === 'dur') {
        const durdu = v < (this.insan && this.r() < 0.2 ? 1.5 : 0.3) && K.mesafe < 4;
        if (!this.durduBurada && durdu) { this.durduBurada = true; this.durmaZamani = t; }
        if (!this.durduBurada) durAt('DUR levhası');
        else {
          const bekleme = t - this.durmaZamani;
          // önce duran önce geçer; neredeyse aynı anda durduysak sağdaki önce geçer (KTK: sağdan gelene yol ver)
          const once = S.durBekleyenler.some(b => b.durmaZamani < this.durmaZamani - 1.0 || (Math.abs(b.durmaZamani - this.durmaZamani) <= 1.0 && b.aci < -Math.PI / 4 && b.aci > -3 * Math.PI / 4));
          if (once && bekleme < 7) durAt(tip !== K.tip ? 'Işık arızalı: sırasını bekliyor' : 'DUR: sırasını bekliyor');
          else { const c = this._catisma(S, v, sec, false, true); if (c) durAt(c); }
        }
      } else {
        // çizgide ne zamandır bekliyor (sabır: tır daha erken burnunu sokar)
        if (v < 0.5 && K.mesafe < 8) { if (this.beklemeBas == null) this.beklemeBas = t; } else if (v > 2) this.beklemeBas = null;
        const bekleme = this.beklemeBas == null ? 0 : t - this.beklemeBas;
        const sabirsiz = sec.oncelik <= 1 && bekleme > (this.tip === 'tir' ? 8 : 15) * (this.insan ? 1.3 : 1);
        let c = this._catisma(S, v, sec, false, false, sabirsiz);
        if (c && K.gobek && sec.oncelik <= 1) c = c === 'Kavşaktaki araca yol veriyor' ? c : 'Göbektekine yol veriyor';
        if (c && acilDurabilir) durAt(c);
        else if (c) noktadaDur(c);
        else if (sec.oncelik === 1 && K.mesafe < 40 && !this.bagli) {
          // tali yoldan ana yola: görüş kısıtlı, yaklaşırken yavaşla
          const vy = 4 + K.mesafe * 0.25;
          if (v > vy) { const ai = (vy * vy - v * v) / (2 * Math.max(K.mesafe, 1)); if (ai < ivme) { ivme = ai; neden = 'Tali yoldan çıkıyor'; } }
        }
      }
      // Kavşağı tıkama: çıkışta yer yoksa girme
      // Kavşağı tıkama: çıkışta boyum kadar yer yoksa (öndeki yavaşsa tıra fazladan pay) girme
      if (sec && sec.bosluk < this.uzunluk + 3 + (sec.boslukHiz < 4 ? (this.tip === 'tir' ? 12 : 4) : 0) && durabilir) durAt('Çıkış dolu, kavşağı tıkamıyor');
      if (ivme < Infinity) sonuc.ivme = ivme;
      if (neden) sonuc.neden = neden;
      return sonuc;
    }

    // Çatışan trafik: yol vermem gerekiyor mu? Gerekiyorsa sebebi döner.
    // sabirsiz: çizgide uzun beklemiş araç (çoğunlukla tır), önce varacağı ve karşıdakinin
    // rahatça yavaşlayabileceği boşluğu kabul eder (gerçekte de tır burnunu sokar, ötekiler yavaşlar).
    _catisma(S, v, sec, rezervasyon, durKavsagi, sabirsiz) {
      const r = this._catisma0(S, v, sec, rezervasyon, durKavsagi, sabirsiz);
      if (!r) this._catismaK = null;
      return r;
    }
    _catisma0(S, v, sec, rezervasyon, durKavsagi, sabirsiz) {
      const liste = S.catisanlar.slice();
      if (this.bagli && this.hk && this.hk.catisanlar && t_taze(this.hk, S.t)) {
        const var_ = new Set(liste.map(k => k.id));
        for (const k of this.hk.catisanlar) if (!var_.has(k.id)) liste.push(Object.assign({ merkezden: true }, k));
      }
      const amax = this._azamiIvme(v);
      for (const k of liste) {
        if (rezervasyon && !k.kutuda) continue;           // rezervasyonda merkez ayırır; yine de kutudakine bak
        if (!k.kutuda && k.isik === 'kirmizi' && (k.durdu || k.hiz < 1)) continue;
        if (durKavsagi && !k.kutuda && k.durdu) continue;
        // DUR kavşağı: kendi çizgisinde durmuş ve kalkmış (yavaşça çizgiden çıkan) araç sırasını almıştır
        if (durKavsagi && !k.kutuda && k.cizgiye !== undefined && k.cizgiye < 6 && k.hiz > 0.3 && this._sure(Math.max(0, k.benimMesafe), v, 6, 1.5) < k.cikis + 1.5) { this._catismaK = k; return 'DUR: önce kalkana yol veriyor'; }
        const d1 = Math.max(0, k.benimMesafe);
        const vg = Math.max(v, Math.min(sec.hiz, Math.sqrt(this.spec.yanalIvme * Math.min(sec.R, 400))));
        const aa = Math.max(Math.min(amax, this.p.a), 0.4);
        const t1 = this._sure(d1, v, vg, aa);
        const t1c = this._sure(d1 + this.uzunluk + 2, v, vg, aa);
        const marj = rezervasyon ? 0.25 : this.p.aralikKabul / 2;
        if (!(t1 < k.cikis + marj && t1c > k.varis - marj)) continue;
        this._catismaK = k;
        if (k.kutuda) return 'Kavşaktaki araca yol veriyor';
        // Birleşme (göbeğe giriş, rampa): karşıdaki arkama rahatça takılabiliyorsa önce girerim;
        // kesişmedeki gibi tamamen geçip gitmemi beklemesi gerekmez.
        if (!rezervasyon && k.tip === 'birlesme' && k.hiz > 1 && t1 < k.varis) {
          const vBen = Math.max(2, Math.min(vg, v + aa * t1));
          const arkada = k.hiz * (k.varis - t1);
          const gerek = this.uzunluk + 2 + k.hiz * (this.insan ? 1.0 : 0.7) + Math.max(0, k.hiz * k.hiz - vBen * vBen) / (2 * 2.0);
          if (arkada > gerek) continue;
        }
        if (sabirsiz && k.mesafe !== undefined && t1 + 0.5 < k.varis) {
          const durMesafe = k.hiz * k.hiz / (2 * 2.0) + k.hiz * 1.2 + 6;
          if (k.mesafe > durMesafe) continue;
        }
        if (k.oncelik > sec.oncelik) return k.merkezden ? 'Merkez: görünmeyen araca yol veriyor' : 'Yol veriyor';
        if (k.oncelik === sec.oncelik && k.varis < t1) return 'Önce gelene yol veriyor';
        if (k.varis < 1.3 && k.hiz > 5) return 'Savunmacı: yol veriyor';
      }
      return null;
    }

    _cikisSec(S, t) {
      const K = S.kavsak;
      const uygun = K.cikislar.filter(e => !e.kapali && !(this.tip === 'tir' && e.tirYasak));
      for (const e of K.cikislar) if (e.kapali && !this.bildirilen.has('k' + e.id)) { this.bildirilen.add('k' + e.id); this._olay('kapali', { aci: e.aci, mesafe: K.mesafe }); }
      const m = this._manevra(K.mesafe);
      // Mevcut seçim hâlâ geçerli mi
      if (this.secim) {
        const e = uygun.find(x => x.id === this.secim.id);
        if (e) {
          const uyuyor = !m || Math.abs(M.aciFark(e.aci, m.aci)) < 0.35;
          const gec = K.mesafe < 20 + S.hiz * S.hiz / (2 * this.p.b);   // son anda yön değiştirmek tehlikeli
          if (uyuyor || this.rotaDisi || gec) {
            if (!uyuyor && gec && !this.rotaDisi) { this.rotaDisi = true; this._olay('sapma', {}); }
            this.secim = e; return;
          }
        }
      }
      this.secim = null;
      const v = S.hiz;
      const yapilabilir = (e) => {
        const vd = Math.min(e.hiz, Math.sqrt(this.spec.yanalIvme * Math.min(e.R, 400)));
        return v <= vd || (v * v - vd * vd) / (2 * Math.max(K.mesafe - 1, 1)) <= this.p.b * 1.6;
      };
      if (m) {
        let en = null, enF = 0.35;
        for (const e of uygun) { const f = Math.abs(M.aciFark(e.aci, m.aci)); if (f < enF) { enF = f; en = e; } }
        // aynı yola birden çok şeritle çıkılabiliyorsa sonraki manevranın istediği şeridi seç
        const sonraki = this.manevralar[this.manevralar.indexOf(m) + 1];
        if (en && sonraki && sonraki.seritler && sonraki.seritler.length && !sonraki.seritler.includes(en.cikisSira)) {
          const alt = uygun.find(e => e !== en && Math.abs(M.aciFark(e.aci, en.aci)) < 0.12 && sonraki.seritler.includes(e.cikisSira) && yapilabilir(e));
          if (alt) en = alt;
        }
        if (en && yapilabilir(en)) { this.secim = en; this.hedefSira = null; return; }
        if (en) { this.hedefSira = null; if (!this.rotaDisi) { this.rotaDisi = true; this._olay('sapma', {}); } }
        else {
        // Talimattaki çıkış başka şeritten
        const siralar = K.seritYonleri.filter(l => l.yonler.some(y => Math.abs(M.aciFark(y.aci, m.aci)) < 0.35)).map(l => l.sira);
        const kapaliMi = K.cikislar.some(e => e.kapali && Math.abs(M.aciFark(e.aci, m.aci)) < 0.35);
        if (siralar.length && !kapaliMi) {
          const sira = S.serit.sira;
          this.hedefSira = siralar.reduce((b, x) => (Math.abs(x - sira) < Math.abs(b - sira) ? x : b), siralar[0]);
          if (K.mesafe > 25 + S.hiz * S.hiz / (2 * this.p.b)) return;   // henüz vakit var: şerit değiştir
        }
        // Kaçırdı ya da kapalı: elindekinden seç, yeniden rota iste
        this.hedefSira = null;
        if (!this.rotaDisi) { this.rotaDisi = true; this._olay('sapma', {}); }
        }
      }
      // Talimat yok: varış adresine doğru en uygun yön (pusula gibi)
      const hy = Math.atan2(this.hedef.y - S.gnss.y, this.hedef.x - S.gnss.x);
      let en = null, enF = Infinity;
      for (const e of uygun) {
        let f = Math.abs(M.aciFark(e.aci, hy));
        if (e.donus === 'geri') f += 2;
        if (!yapilabilir(e)) f += 10;
        if (f < enF) { enF = f; en = e; }
      }
      this.secim = en;
    }

    /* ---------- Şerit değiştirme ---------- */
    _seritKarari(S, t, v, v0, aSimdi) {
      if (S.serit.baglantida || S.serit.degisimde || this._yolBasi < this.uzunluk + 4) return null;
      const K = S.kavsak;
      let istek = null, zorunlu = false, sebep = '';
      const sira = S.serit.sira, adet = S.serit.adet;
      // 1) Manevra için şerit (talimattaki şerit rehberi ya da kavşakta görülen oklar)
      const m = this._manevra(null);
      const mKalan = m ? m.kalanOdo - this.odometre : Infinity;
      if (this.hedefSira !== null && this.hedefSira !== sira) { istek = this.hedefSira > sira ? 'sol' : 'sag'; zorunlu = true; sebep = 'Dönüş şeridine geçiyor'; }
      else if (m && m.seritler && m.seritler.length && !m.seritler.includes(sira)) {
        const enYakin = m.seritler.reduce((b, x) => (Math.abs(x - sira) < Math.abs(b - sira) ? x : b), m.seritler[0]);
        const fark = Math.abs(enYakin - sira);
        if (mKalan < Math.max(120, 70 * fark + v * 9)) { istek = enYakin > sira ? 'sol' : 'sag'; zorunlu = true; sebep = 'Rota için şerit değiştiriyor'; }
      }
      // 2) Şerit bitiyor
      if (!istek && S.serit.bitiyor && S.serit.solVar) { istek = 'sol'; zorunlu = true; sebep = 'Şerit bitiyor, birleşiyor'; }
      // 3) Önde engel / kaza (kamera ya da merkez uyarısı)
      if (!istek) {
        let engel = S.engeller.find(e => e.sira === sira && e.mesafe < 140);
        if (!engel && this.bagli && this.hk && this.hk.tehlikeler) engel = this.hk.tehlikeler.find(e => e.sira === sira && e.mesafe < 450);
        if (engel) {
          const bos = (s) => !S.engeller.some(e => e.sira === s && e.mesafe < engel.mesafe + 30);
          if (S.serit.solVar && bos(sira + 1)) istek = 'sol'; else if (S.serit.sagVar && bos(sira - 1)) istek = 'sag';
          if (istek) { zorunlu = true; sebep = engel.tip === 'kaza' ? 'Kazadan kaçınıyor' : 'Engelden kaçınıyor'; }
        }
      }
      // 4) İsteğe bağlı (MOBIL): daha hızlı şerit / sağ şerit kuralı
      if (!istek && t - this.sonSeritKarar > 2.0 && (!K || K.mesafe > 70) && mKalan > 250) {
        const kazanc = (y) => {
          if (!y) return -Infinity;
          const aYeni = y.on ? this._idm(v, y.on.hiz, y.on.mesafe, v0) : this._serbest(v, v0);
          let ceza = 0;
          if (y.arka) { const af = this._idm(y.arka.hiz, v, y.arka.mesafe, y.arka.hiz + 5); if (af < 0) ceza = -af * this.p.nezaket; }
          return aYeni - Math.min(aSimdi, this._serbest(v, v0)) - ceza;
        };
        const tirSolYasak = this.tip === 'tir' && adet >= 3 && sira + 1 >= adet - 1;
        const kSol = S.serit.solVar && !tirSolYasak ? kazanc(S.sol) - 0.25 : -Infinity;
        const kSag = S.serit.sagVar ? kazanc(S.sag) + (this.tip === 'tir' ? 0.4 : 0.15) - 0.25 : -Infinity;
        if (kSol > 0.1 && kSol >= kSag) { istek = 'sol'; sebep = 'Sollamak için şerit değiştiriyor'; }
        else if (kSag > 0.1) { istek = 'sag'; sebep = 'Sağ şeride dönüyor'; }
        if (!istek) this.sonSeritKarar = t;
      }
      if (istek && K && K.tip !== 'giris' && K.mesafe < v * this.spec.seritDegistirmeSn + 15) {
        // kavşağa yetişmez: vazgeç, rotayı yeniden iste
        if (zorunlu && !S.serit.bitiyor && sebep.startsWith('Rota') || sebep.startsWith('Dönüş')) { this.hedefSira = null; if (!this.rotaDisi) { this.rotaDisi = true; this._olay('sapma', {}); } }
        if (!S.serit.bitiyor) istek = null;
      }
      if (!istek) { if (this.sinyal && this._seritSinyali) { this.sinyal = null; this._seritSinyali = false; } return null; }

      // Güvenlik kontrolü
      const y = istek === 'sol' ? S.sol : S.sag;
      if (!y) return null;
      const bGuv = (zorunlu ? 3.0 : 1.5) * (this.tip === 'tir' ? 0.7 : 1);
      let guvenli = true;
      if (y.on && (y.on.mesafe < this.p.s0 || this._idm(v, y.on.hiz, y.on.mesafe, v0) < -bGuv)) guvenli = false;
      if (y.arka && (y.arka.mesafe < 1.5 || this._idm(y.arka.hiz, v, y.arka.mesafe, y.arka.hiz + 5) < -bGuv)) guvenli = false;
      // sinyal ver (insan bazen vermez)
      if (this.sinyalKullan || !this.insan) { this.sinyal = istek; this._seritSinyali = true; }
      if (!this._sinyalBas || this._sinyalYon !== istek) { this._sinyalBas = t; this._sinyalYon = istek; }
      const bekle = this.insan ? 0.3 : 0.8;
      if (guvenli && t - this._sinyalBas >= bekle) {
        this.sonSeritKarar = t; this._sinyalBas = null;
        return { serit: istek, neden: sebep };
      }
      if (!guvenli && zorunlu) {
        // boşluk yarat: arkadaki yakınsa hafif hızlan, değilse yavaşla
        if (y.arka && y.arka.mesafe < 6 && (!y.on || y.on.mesafe > 15)) return { neden: sebep + ' (boşluk arıyor)' };
        return { ivme: Math.max(-1.2, -0.6), neden: sebep + ' (boşluk bekliyor)' };
      }
      return { neden: sebep };
    }

    _olay(tip, veri) { this.olaylar.push({ tip, ...veri }); }

    /* ---------- Giden telemetri (merkeze ya da navigasyona) ---------- */
    mesajlar(t, S) {
      const cikti = [];
      const per = this.bagli ? 1 / this.ayar.telemetriHz : 1.0;
      if (t - this.sonTelemetri < per - 1e-6 && !(this.rotaDisi && !this.navIstendi)) return cikti;
      this.sonTelemetri = t;
      const K = S && S.kavsak;
      const m = {
        tip: 'tel', id: this.id, t, x: S.gnss.x, y: S.gnss.y, hiz: S.hiz, ivme: this.sonIvme, aci: S.aci, odo: this.odometre,
        sira: S.serit.sira, adet: S.serit.adet, baglantida: S.serit.baglantida, aracTip: this.tip,
        uzunluk: this.uzunluk, hedef: this.hedef, kavsakMesafe: K && K.tip !== 'giris' ? K.mesafe : null,
        niyet: this.secim ? { aci: this.secim.aci, donus: this.secim.donus } : null,
        // izin isteği: elimde bu kavşağın izni yoksa her telemetride, varsa saniyede bir tazele
        talep: this.rezervasyonModu && this.talep && (!this._rezBunun(this.talep.mesafe, null) || t - this.sonTalep > 1.0) ? this.talep : null,
        rezVar: !!this.rez, rotaIste: this.rotaDisi && !this.navIstendi, olaylar: this.olaylar.splice(0),
      };
      if (m.rotaIste) this.navIstendi = true;
      if (m.talep) this.sonTalep = t;
      this.talep = null;
      let bayt = 96 + m.olaylar.length * 24;
      if (this.bagli && t - this.sonNesneRaporu >= 1.0 && S.nesneler) {
        this.sonNesneRaporu = t;
        m.nesneler = S.nesneler;
        bayt += S.nesneler.length * 28;
      }
      if (this.bagli && S.engeller.length) {
        m.engeller = S.engeller.map(e => ({ ...e, x: S.gnss.x + Math.cos(S.aci) * e.mesafe, y: S.gnss.y + Math.sin(S.aci) * e.mesafe }));
        bayt += m.engeller.length * 28;
      }
      cikti.push({ kime: this.bagli ? 'merkez' : 'nav', mesaj: m, bayt });
      return cikti;
    }
  }

  function t_taze(hk, t) { return t - hk.t < 0.8; }

  HS.AracBeyni = AracBeyni;
})(typeof window !== 'undefined' ? window : globalThis);
