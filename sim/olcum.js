/* =====================================================================
   ÖLÇÜM — sim/olcum.js
   "En verimli ve en güvenli" iddiasını sayılarla sınamak için ölçülenler:
   VERİM : tamamlanan yolculuk/saat, ortalama yolculuk süresi, gecikme
           oranı (gerçek süre / serbest akış süresi), ortalama hız, durma
           sayısı, enerji (kWh/100 km; otomobil ve tır ayrı)
   GÜVENLİK: çarpışma, yakın kaçış (TTC < 1,5 sn), kavşakta yakın geçiş
           (PET < 1 sn), sert fren, kırmızı ışık ihlali
   AĞ    : mesaj, kayıp, gecikme, bant genişliği
   ===================================================================== */
(function (g) {
  'use strict';
  const HS = g.HS;
  const RO = 1.2, GR = 9.81;

  class Olcum {
    constructor(baslangic) {
      this.bas = baslangic || 0;      // bu zamandan önceki olaylar sayılmaz (ısınma)
      this.yolculuk = []; this.tamam = 0; this.yanlisCikis = 0; this.takilan = 0; this.girisBekleyen = 0;
      this.carpisma = 0; this.carpismaHizlari = []; this.carpisanArac = 0;
      this.yakinKacis = 0; this.kavsakYakin = 0; this.sertFren = 0; this.kirmiziIhlal = 0;
      this.toplamMesafe = 0; this.toplamSure = 0;          // ağdaki tüm araçların km ve saat toplamı
      this.enerji = { otomobil: { J: 0, m: 0 }, tir: { J: 0, m: 0 } };
      this.seri = [];                                       // zaman serisi
      this.dogan = 0;
      this.petNokta = new Map();
    }
    aktif(t) { return t >= this.bas; }

    // Her fizik adımında araç başına
    adim(a, dt, t, lider) {
      const sp = a.spec, v = a.hiz;
      // Enerji (elektrikli: geri kazanımlı)
      const e = sp.enerji;
      let CdA = e.CdA;
      if (lider && a.tip === 'tir' && lider.tip === 'tir' && lider.bosluk < 25 && v > 10) CdA *= 1 - (e.konvoyKazanci || 0);
      const Pt = sp.kutle * a.ivme * v + sp.kutle * GR * e.Crr * v + 0.5 * RO * CdA * v * v * v;
      const Pb = (Pt > 0 ? Pt / e.verim : Pt * e.geriKazanim) + e.yardimciW;
      a.enerjiJ += Pb * dt;
      a.mesafe += v * dt;
      if (!this.aktif(t)) return;
      const E = this.enerji[a.tip];
      E.J += Pb * dt; E.m += v * dt;
      this.toplamMesafe += v * dt; this.toplamSure += dt;
      // Durma sayısı
      if (v > 3) a._hareketli = true;
      else if (v < 0.5 && a._hareketli) { a._hareketli = false; a.durmaSay++; }
      // Sert fren
      const esik = a.tip === 'tir' ? -3.0 : -4.0;
      if (a.ivme < esik && !a._sertFren) { a._sertFren = true; this.sertFren++; }
      else if (a.ivme > esik * 0.5) a._sertFren = false;
      // Yakın kaçış: gerçek öndeki araca çarpışma süresi
      if (lider && !lider.kaza && v > lider.hiz + 0.5 && v > 2) {
        const ttc = lider.bosluk / (v - lider.hiz);
        if (ttc < 1.5 && !a._ttc) { a._ttc = true; this.yakinKacis++; }
        else if (ttc > 3) a._ttc = false;
      } else if (a._ttc && (!lider || v <= lider.hiz)) a._ttc = false;
    }

    // Kavşak çatışma noktasından geçiş (PET)
    catismaGecis(nokta, aracId, baglantiNo, varis, t) {
      if (!this.aktif(t)) return;
      const k = this.petNokta.get(nokta.id);
      if (varis) {
        if (k && k.baglanti !== baglantiNo && k.id !== aracId) {
          const pet = k.cikis === null ? 0 : t - k.cikis;
          if (pet < 1.0) this.kavsakYakin++;
        }
        this.petNokta.set(nokta.id, { id: aracId, baglanti: baglantiNo, cikis: null });
      } else if (k && k.id === aracId) k.cikis = t;
    }

    carpismaKaydet(a, b, t) {
      if (!this.aktif(t)) return;
      this.carpisma++;
      this.carpisanArac += (a.sabit ? 0 : 1) + (b.sabit ? 0 : 1);
      const rv = Math.hypot(a.hiz * Math.cos(a.aci) - b.hiz * Math.cos(b.aci), a.hiz * Math.sin(a.aci) - b.hiz * Math.sin(b.aci));
      this.carpismaHizlari.push(rv * 3.6);
    }

    yolculukBitti(a, t, dogru) {
      if (!this.aktif(t) || a.dogumT < this.bas) return;
      this.tamam++;
      if (!dogru) this.yanlisCikis++;
      const sure = t - a.dogumT;
      this.yolculuk.push({ sure, serbest: a.serbestSure, mesafe: a.mesafe, durma: a.durmaSay, tip: a.tip, surucu: a.surucu, enerji: a.enerjiJ });
    }

    ozet(t, dunya) {
      const sure = Math.max(1, t - this.bas);
      const Y = this.yolculuk;
      const ort = (f) => (Y.length ? Y.reduce((s, y) => s + f(y), 0) / Y.length : 0);
      const sirali = Y.map(y => y.sure).sort((a, b) => a - b);
      const p95 = sirali.length ? sirali[Math.min(sirali.length - 1, Math.floor(sirali.length * 0.95))] : 0;
      const kwh = (E) => (E.m > 100 ? (E.J / 3.6e6) / (E.m / 1e5) : 0);
      const km = this.toplamMesafe / 1000;
      const ag = dunya ? dunya.ag2.ist : null;
      return {
        sureDk: sure / 60,
        tamamSaat: this.tamam / (sure / 3600),
        tamam: this.tamam,
        ortSure: ort(y => y.sure),
        p95Sure: p95,
        gecikmeOrani: ort(y => y.sure / Math.max(y.serbest, 1)),
        ortHiz: this.toplamSure > 0 ? (this.toplamMesafe / this.toplamSure) * 3.6 : 0,
        durmaYolculuk: ort(y => y.durma),
        kwhOto: kwh(this.enerji.otomobil),
        kwhTir: kwh(this.enerji.tir),
        carpisma: this.carpisma,
        carpisma1000km: km > 0 ? this.carpisma / km * 1000 : 0,
        yakinKacis: this.yakinKacis,
        yakinKacis100km: km > 0 ? this.yakinKacis / km * 100 : 0,
        kavsakYakin: this.kavsakYakin,
        sertFren: this.sertFren,
        sertFren100km: km > 0 ? this.sertFren / km * 100 : 0,
        kirmiziIhlal: this.kirmiziIhlal,
        takilan: this.takilan,
        yanlisCikis: this.yanlisCikis,
        km,
        agKayip: ag && ag.gonderilen ? ag.kaybolan / ag.gonderilen : 0,
        agGecikmeMs: ag && ag.teslim ? ag.toplamGecikme / ag.teslim * 1000 : 0,
        agKbSn: ag ? (ag.yukariBayt + ag.asagiBayt) / 1024 / Math.max(1, t) : 0,
      };
    }
  }
  HS.Olcum = Olcum;
})(typeof window !== 'undefined' ? window : globalThis);
