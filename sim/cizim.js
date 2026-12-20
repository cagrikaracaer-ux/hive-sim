/* =====================================================================
   ÇİZİM — sim/cizim.js
   Kuşbakışı basit görüntü. Görsellik bilerek sade tutuldu; amaç
   sistemin ne yaptığını okunur kılmak.
   ===================================================================== */
(function (g) {
  'use strict';
  const HS = g.HS;

  const RENK = {
    zemin: '#121418', bina: '#1d2127', binaKenar: '#262b33', yol: '#3a3f48', bag: '#343941',
    kopru: '#4a5260', kapali: '#7a2a2a', cizgi: '#5b616c', yazi: '#8a93a3',
    yesil: '#33d17a', sari: '#f6c343', kirmizi: '#ff4d4d', kapaliIsik: '#555',
    kaza: '#ff3b3b', engel: '#ff9f1a', secili: '#ffffff', menzil: 'rgba(120,200,255,0.10)',
    gorus: 'rgba(110,230,140,0.55)', rota: 'rgba(80,200,255,0.55)', merkez: '#b388ff', tehlike: '#b388ff',
  };

  class Cizer {
    constructor(tuval) {
      this.tuval = tuval;
      this.c = tuval.getContext('2d');
      this.olcek = 0.5; this.ox = 0; this.oy = 0;
      this.secili = null;
      this.baglantiGoster = false;
    }
    sigdir(harita) {
      const w = this.tuval.width, h = this.tuval.height;
      const pad = 30 * (window.devicePixelRatio || 1);
      this.olcek = Math.min((w - pad * 2) / harita.genislik, (h - pad * 2) / harita.yukseklik);
      this.ox = (w - harita.genislik * this.olcek) / 2;
      this.oy = (h - harita.yukseklik * this.olcek) / 2;
    }
    ekranaDunya(px, py) { return { x: (px - this.ox) / this.olcek, y: (py - this.oy) / this.olcek }; }
    yakinlas(px, py, k) {
      const d = this.ekranaDunya(px, py);
      this.olcek = Math.min(12, Math.max(0.08, this.olcek * k));
      this.ox = px - d.x * this.olcek; this.oy = py - d.y * this.olcek;
    }
    kaydir(dx, dy) { this.ox += dx; this.oy += dy; }

    _cizgi(cz) {
      const c = this.c;
      c.beginPath(); c.moveTo(cz.x[0], cz.y[0]);
      for (let i = 1; i < cz.x.length; i++) c.lineTo(cz.x[i], cz.y[i]);
    }

    ciz(D) {
      const c = this.c, k = this.olcek;
      const W = this.tuval.width, H = this.tuval.height;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.fillStyle = RENK.zemin; c.fillRect(0, 0, W, H);
      c.setTransform(k, 0, 0, k, this.ox, this.oy);
      const ag = D.ag;
      // Binalar
      c.fillStyle = RENK.bina; c.strokeStyle = RENK.binaKenar; c.lineWidth = 1 / k;
      for (const b of ag.binalar) { c.fillRect(b[0], b[1], b[2] - b[0], b[3] - b[1]); c.strokeRect(b[0], b[1], b[2] - b[0], b[3] - b[1]); }
      // Şeritler ve bağlantılar
      c.lineCap = 'butt'; c.lineJoin = 'round';
      for (const s of ag.seritler) {
        c.strokeStyle = s.tip === 'baglanti' ? RENK.bag : (s.yol.kapali ? RENK.kapali : (s.kopru ? RENK.yol : RENK.yol));
        c.lineWidth = 3.6;
        this._cizgi(s.cizgi); c.stroke();
      }
      // Köprü kısımları açık renkle
      c.strokeStyle = RENK.kopru; c.lineWidth = 3.8;
      for (const s of ag.seritler) if (s.kopru) {
        const p = {}; c.beginPath();
        for (let x = Math.max(0, s.kopru[0]); x <= Math.min(s.uzunluk, s.kopru[1]); x += 4) { s.cizgi.konum(x, p); if (x === Math.max(0, s.kopru[0])) c.moveTo(p.x, p.y); else c.lineTo(p.x, p.y); }
        c.stroke();
      }
      // Göbeklerin orta adası
      for (const gb of ag.gobekler) {
        const ic = gb.r - (gb.serit * ag.W) / 2 - 0.8;
        c.fillStyle = '#1e3326'; c.strokeStyle = '#4c6b55'; c.lineWidth = Math.max(0.6, 1.2 / k);
        c.beginPath(); c.arc(gb.x, gb.y, Math.max(3, ic), 0, 7); c.fill(); c.stroke();
        if (gb.ad && k > 0.7) { c.fillStyle = '#7fa48a'; c.font = `${Math.max(3, 9 / k)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(gb.ad, gb.x, gb.y); c.textBaseline = 'alphabetic'; }
      }
      // Şerit ayırıcıları (yakınken)
      if (k > 1.2) {
        c.strokeStyle = RENK.cizgi; c.lineWidth = 0.15; c.setLineDash([3, 4]);
        for (const s of ag.seritler) if (s.tip === 'yol' && s.sol) { if (!s._ayirici) s._ayirici = s.cizgi.kaydir(-1.75); this._cizgi(s._ayirici); c.stroke(); }
        c.setLineDash([]);
      }
      // Kapalı yol işareti
      for (const y of ag.yollar.values()) if (y.kapali) {
        const m = y.cizgi.konum(y.cizgi.uzunluk / 2);
        c.strokeStyle = RENK.kaza; c.lineWidth = 2;
        c.beginPath(); c.moveTo(m.x - 8, m.y - 8); c.lineTo(m.x + 8, m.y + 8); c.moveTo(m.x + 8, m.y - 8); c.lineTo(m.x - 8, m.y + 8); c.stroke();
      }
      // Işıklar
      const p = {};
      for (const s of ag.seritler) {
        if (s.tip !== 'yol' || s.son.tip !== 'isik') continue;
        const d = D.isikDurumu(s).durum;
        s.cizgi.konum(s.uzunluk, p);
        const yanip = Math.floor(Date.now() / 450) % 2 === 0;
        c.fillStyle = d === 'yesil' ? RENK.yesil : d === 'sari' ? RENK.sari : d === 'kirmizi' ? RENK.kirmizi : d === 'arizali' ? (yanip ? RENK.sari : '#4a3d10') : RENK.kapaliIsik;
        c.beginPath(); c.arc(p.x, p.y, Math.max(1.1, 2.2 / k), 0, 7); c.fill();
      }
      // DUR levhaları
      if (k > 0.6) for (const s of ag.seritler) {
        if (s.tip !== 'yol' || s.son.tip !== 'dur') continue;
        s.cizgi.konum(s.uzunluk, p);
        c.fillStyle = '#d33'; c.fillRect(p.x - 1, p.y - 1, 2, 2);
      }
      // Etiketler
      c.fillStyle = RENK.yazi; c.font = `bold ${Math.max(12, 13 / k)}px sans-serif`; c.textAlign = 'center';
      for (const e of D.harita.etiketler || []) c.fillText(e.ad, e.x, e.y);
      // Merkezin bildiği tehlikeler (mor halka) — gerçekle karşılaştır
      c.strokeStyle = RENK.tehlike; c.lineWidth = 1.2;
      for (const h of D.merkez.tehlikeler.values()) { c.beginPath(); c.arc(h.x, h.y, 9, 0, 7); c.stroke(); }
      // Hive merkez
      const hm = D.harita.merkez;
      if (hm) {
        c.fillStyle = RENK.merkez; c.beginPath(); c.arc(hm.x, hm.y, 9, 0, 7); c.fill();
        c.fillStyle = '#fff'; c.font = `bold ${Math.max(10, 11 / k)}px sans-serif`; c.fillText(hm.ad, hm.x, hm.y - 14);
      }
      // Seçili aracın algısı ve rotası
      const sec = this.secili && (D.nesneler.get(this.secili.id) ? this.secili : null);
      if (sec) this._seciliCiz(D, sec);
      // Merkez bağlantı çizgileri
      if (this.baglantiGoster && hm) {
        c.strokeStyle = 'rgba(179,136,255,0.12)'; c.lineWidth = 0.6 / k;
        c.beginPath();
        for (const a of D.araclar.values()) if (a.bagli) { c.moveTo(hm.x, hm.y); c.lineTo(a.x, a.y); }
        c.stroke();
      }
      // Engeller (elle konanlar ve olayların enkaz/arıza/çalışma alanları)
      for (const e of D.engeller.values()) this._engel(e, k);
      // Araçlar
      for (const a of D.araclar.values()) this._arac(a, k);
      // Aktif olayların işaretleri
      c.textAlign = 'center'; c.textBaseline = 'middle';
      for (const o of D.olaylar.aktifler()) {
        if (o.x === undefined) continue;
        const T = HS.OLAY_TIPLERI[o.tip];
        c.font = `${16 / k}px sans-serif`;
        c.fillText(T.ikon, o.x, o.y - 14 / k);
        const kalan = Math.max(0, o.bas + o.sure - D.t);
        c.font = `bold ${11 / k}px sans-serif`; c.fillStyle = '#ffd27a';
        c.fillText(`${Math.floor(kalan / 60)}:${String(Math.floor(kalan % 60)).padStart(2, '0')}`, o.x, o.y - 28 / k);
        c.fillStyle = RENK.yazi;
      }
      c.textBaseline = 'alphabetic';
      // Hava: ekranın üstüne renk tülü ve yazı
      if (D.hava) {
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.fillStyle = D.hava.tip === 'sis' ? 'rgba(205,210,220,0.20)' : 'rgba(70,110,170,0.14)';
        c.fillRect(0, 0, this.tuval.width, this.tuval.height);
        const dpr = window.devicePixelRatio || 1;
        c.font = `bold ${14 * dpr}px sans-serif`; c.fillStyle = '#e8eef7'; c.textAlign = 'right';
        c.fillText(D.hava.tip === 'sis' ? '🌫 Sis: kameralar %60 kısa görüyor' : '🌧 Yağmur: yol kaygan', this.tuval.width - 14 * dpr, 24 * dpr);
      }
    }

    _engel(e, k) {
      const c = this.c;
      if (!e.olayTip) {
        c.fillStyle = RENK.engel;
        c.beginPath(); c.moveTo(e.x, e.y - 2.5); c.lineTo(e.x + 2.2, e.y + 1.8); c.lineTo(e.x - 2.2, e.y + 1.8); c.closePath(); c.fill();
        return;
      }
      c.save(); c.translate(e.x, e.y); c.rotate(e.aci);
      const L = e.uzunluk, W = e.genislik;
      const buyut = k < 1.2 ? Math.min(4, 1.5 / k) : 1;
      if (e.olayTip === 'calisma') {
        if (buyut > 1) c.scale(1, Math.min(buyut * 0.7, 3.0 / W));
        c.fillStyle = '#ff9f1a'; c.fillRect(-L / 2, -W / 2, L, W);
        c.fillStyle = '#ffffff'; for (let x = -L / 2; x < L / 2; x += 6) c.fillRect(x, -W / 2, 2, W);
      } else {
        if (buyut > 1) c.scale(buyut, Math.min(buyut * 0.8, 3.0 / W));
        if (e.olayTip === 'kaza') {
          c.fillStyle = RENK.kaza;
          c.fillRect(-L / 2, -W / 2, L * 0.46, W);
          c.save(); c.translate(L * 0.12, 0); c.rotate(0.55); c.fillRect(0, -W / 2, L * 0.46, W); c.restore();
          c.strokeStyle = '#fff'; c.lineWidth = 0.4;
          c.beginPath(); c.moveTo(-L / 2, -W / 2); c.lineTo(-L / 2 + L * 0.46, W / 2); c.moveTo(-L / 2 + L * 0.46, -W / 2); c.lineTo(-L / 2, W / 2); c.stroke();
        } else {
          c.fillStyle = '#c98a3a'; c.fillRect(-L / 2, -W / 2, L, W);
          if (Math.floor(Date.now() / 400) % 2) { c.fillStyle = '#ffcc00'; c.fillRect(L / 2 - 0.7, -W / 2, 0.7, 0.7); c.fillRect(L / 2 - 0.7, W / 2 - 0.7, 0.7, 0.7); c.fillRect(-L / 2, -W / 2, 0.7, 0.7); c.fillRect(-L / 2, W / 2 - 0.7, 0.7, 0.7); }
        }
      }
      c.restore();
    }

    _arac(a, k) {
      const c = this.c;
      c.save();
      c.translate(a.x, a.y); c.rotate(a.aci);
      // uzaktan bakınca araçlar kaybolmasın: küçük ölçekte büyüterek çiz
      // genişlik şerit aralığını (3,5 m) aşmasın: yan yana / karşılıklı araçlar üst üste binmiş görünmesin
      const buyut = k < 1.2 ? Math.min(4, 1.5 / k) : 1;
      if (buyut > 1) c.scale(buyut, Math.min(buyut * 0.8, 3.0 / a.genislik));
      const L = a.uzunluk, Wd = a.genislik;
      const sp = a.spec;
      c.fillStyle = a.kaza ? RENK.kaza : (sp.renk[a.surucu] || '#ccc');
      if (a.kat === 1) { c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = 4; }
      if (a.tip === 'tir') {
        c.fillRect(L / 2 - 5.6, -Wd / 2, 5.6, Wd);            // çekici
        c.globalAlpha = 0.85; c.fillRect(-L / 2, -Wd / 2, L - 6.2, Wd); c.globalAlpha = 1;
      } else c.fillRect(-L / 2, -Wd / 2, L, Wd);
      c.shadowBlur = 0;
      if (a.kaza) {
        c.strokeStyle = '#fff'; c.lineWidth = 0.5;
        c.beginPath(); c.moveTo(-L / 2, -Wd / 2); c.lineTo(L / 2, Wd / 2); c.moveTo(L / 2, -Wd / 2); c.lineTo(-L / 2, Wd / 2); c.stroke();
      } else if (k > 0.9) {
        if (a.ivme < -1) { c.fillStyle = '#ff2020'; c.fillRect(-L / 2 - 0.3, -Wd / 2, 0.5, Wd); }
        if (a.sinyal) { c.fillStyle = '#ffb000'; c.fillRect(L / 2 - 0.8, a.sinyal === 'sol' ? -Wd / 2 - 0.4 : Wd / 2 - 0.2, 0.8, 0.6); }
        if (a.beyin && a.beyin.rez) { c.fillStyle = '#00e5ff'; c.beginPath(); c.arc(0, 0, 0.6, 0, 7); c.fill(); }
      }
      if (this.secili && this.secili.id === a.id) { c.strokeStyle = RENK.secili; c.lineWidth = 0.6; c.strokeRect(-L / 2 - 1, -Wd / 2 - 1, L + 2, Wd + 2); }
      c.restore();
    }

    _seciliCiz(D, a) {
      const c = this.c;
      // algılama menzili
      c.fillStyle = RENK.menzil;
      c.beginPath(); c.arc(a.x, a.y, a.algiProfil.menzil, 0, 7); c.fill();
      // görülen nesneler
      if (a._gorunen) {
        c.strokeStyle = RENK.gorus; c.lineWidth = 0.4;
        c.beginPath();
        for (const m of a._gorunen.values()) { c.moveTo(a.x, a.y); c.lineTo(m.n.x, m.n.y); }
        c.stroke();
      }
      // merkezdeki rotası
      const k = D.merkez.araclar.get(a.id) || D.nav.araclar.get(a.id);
      if (k && k.rota) {
        c.strokeStyle = RENK.rota; c.lineWidth = 2.2;
        for (const kol of k.rota.kollar) { this._cizgi(kol.seritler[0].cizgi); c.stroke(); }
      }
      // merkezin bu araç için yol eşleştirmesi (GPS gürültüsüne rağmen)
      if (k && k.tel) {
        c.fillStyle = '#ff66cc';
        c.beginPath(); c.arc(k.tel.x, k.tel.y, 1.2, 0, 7); c.fill();
      }
    }
  }
  HS.Cizer = Cizer;
})(typeof window !== 'undefined' ? window : globalThis);
