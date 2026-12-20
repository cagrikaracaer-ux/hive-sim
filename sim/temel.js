/* =====================================================================
   HIVE TRAFİK SİMÜLASYONU — temel.js
   Ortak matematik: tohumlu rastgele sayı, açı, çizgi (polyline) geometrisi.
   Dokunmana gerek yok.
   ===================================================================== */
(function (g) {
  'use strict';
  const HS = g.HS = g.HS || {};

  /* ---------- Tohumlu rastgele sayı (mulberry32): aynı tohum = aynı simülasyon ---------- */
  HS.Rastgele = function (tohum) {
    let a = (tohum >>> 0) || 1;
    const r = function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    r.aralik = (min, max) => min + (max - min) * r();
    r.normal = (ort, sapma) => {
      let u = 0; while (u === 0) u = r();
      return (ort || 0) + (sapma || 1) * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
    };
    r.ustel = (oran) => -Math.log(1 - r()) / oran;          // olaylar arası süre
    r.agirlikli = (dizi, agirlik) => {                        // ağırlığa göre seç
      let top = 0; for (const e of dizi) top += Math.max(0, agirlik(e));
      if (top <= 0) return null;
      let k = r() * top;
      for (const e of dizi) { k -= Math.max(0, agirlik(e)); if (k <= 0) return e; }
      return dizi[dizi.length - 1];
    };
    return r;
  };

  /* ---------- Küçük matematik ---------- */
  const M = HS.M = {
    sinirla: (v, a, b) => (v < a ? a : v > b ? b : v),
    aciFark: (a, b) => {                // b - a, (-π, π] aralığında
      let d = b - a;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d <= -Math.PI) d += 2 * Math.PI;
      return d;
    },
    mesafe: (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1),
    kmh: (ms) => ms * 3.6,
    ms: (kmh) => kmh / 3.6,
    derece: (r) => r * 180 / Math.PI,
  };

  /* Dönüş sınıfı: geliş açısı → çıkış açısı. y aşağı doğru olduğu için pozitif fark = sağa dönüş */
  HS.donusSinifi = function (gelisAci, cikisAci) {
    const d = M.aciFark(gelisAci, cikisAci);
    const ad = Math.abs(d);
    if (ad > 2.62) return 'geri';      // ~150°
    if (ad <= 0.61) return 'duz';      // ~35°
    return d > 0 ? 'sag' : 'sol';
  };

  /* ---------- Çizgi (polyline): şeritlerin, bağlantıların geometrisi ---------- */
  class Cizgi {
    constructor(noktalar) {
      // noktalar: [[x,y],...] — ardışık aynı noktalar atılır
      const x = [], y = [];
      for (const p of noktalar) {
        const n = x.length;
        if (n && Math.abs(x[n - 1] - p[0]) < 1e-6 && Math.abs(y[n - 1] - p[1]) < 1e-6) continue;
        x.push(p[0]); y.push(p[1]);
      }
      this.x = x; this.y = y;
      const s = [0];
      for (let i = 1; i < x.length; i++) s.push(s[i - 1] + Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1]));
      this.s = s;
      this.uzunluk = s[s.length - 1];
    }
    // s noktasındaki konum ve yön
    konum(s, cikti) {
      const o = cikti || {};
      const n = this.x.length;
      if (n === 1) { o.x = this.x[0]; o.y = this.y[0]; o.aci = 0; return o; }
      if (s <= 0) {
        o.aci = Math.atan2(this.y[1] - this.y[0], this.x[1] - this.x[0]);
        o.x = this.x[0] + Math.cos(o.aci) * s; o.y = this.y[0] + Math.sin(o.aci) * s; return o;
      }
      if (s >= this.uzunluk) {
        o.aci = Math.atan2(this.y[n - 1] - this.y[n - 2], this.x[n - 1] - this.x[n - 2]);
        const e = s - this.uzunluk;
        o.x = this.x[n - 1] + Math.cos(o.aci) * e; o.y = this.y[n - 1] + Math.sin(o.aci) * e; return o;
      }
      // ikili arama
      let lo = 0, hi = n - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (this.s[m] <= s) lo = m; else hi = m; }
      const t = (s - this.s[lo]) / ((this.s[hi] - this.s[lo]) || 1);
      o.x = this.x[lo] + (this.x[hi] - this.x[lo]) * t;
      o.y = this.y[lo] + (this.y[hi] - this.y[lo]) * t;
      o.aci = Math.atan2(this.y[hi] - this.y[lo], this.x[hi] - this.x[lo]);
      return o;
    }
    basAci() { return this.konum(0).aci; }
    sonAci() { return this.konum(this.uzunluk).aci; }
    // Bir noktanın çizgi üzerindeki en yakın izdüşümü: {s, d (işaretli: sağ +), x, y}
    izdusum(px, py) {
      let en = Infinity, sonuc = { s: 0, d: 0, x: this.x[0], y: this.y[0], mesafe: Infinity };
      for (let i = 0; i < this.x.length - 1; i++) {
        const ax = this.x[i], ay = this.y[i], bx = this.x[i + 1], by = this.y[i + 1];
        const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1e-9;
        let t = ((px - ax) * dx + (py - ay) * dy) / L2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const qx = ax + dx * t, qy = ay + dy * t;
        const m = Math.hypot(px - qx, py - qy);
        if (m < en) {
          en = m;
          const L = Math.sqrt(L2);
          // sağ normal (y aşağı): (-dy, dx)
          const isaret = ((px - qx) * (-dy) + (py - qy) * dx) >= 0 ? 1 : -1;
          sonuc = { s: this.s[i] + t * L, d: isaret * m, x: qx, y: qy, mesafe: m };
        }
      }
      return sonuc;
    }
    // Sağa doğru d metre kaydırılmış paralel çizgi (sol için negatif)
    kaydir(d) {
      const n = this.x.length, pts = [];
      for (let i = 0; i < n; i++) {
        let nx = 0, ny = 0;
        if (i > 0) { const dx = this.x[i] - this.x[i - 1], dy = this.y[i] - this.y[i - 1], L = Math.hypot(dx, dy) || 1; nx += -dy / L; ny += dx / L; }
        if (i < n - 1) { const dx = this.x[i + 1] - this.x[i], dy = this.y[i + 1] - this.y[i], L = Math.hypot(dx, dy) || 1; nx += -dy / L; ny += dx / L; }
        const L = Math.hypot(nx, ny) || 1; nx /= L; ny /= L;
        // köşelerde gönye düzeltmesi
        let k = 1;
        if (i > 0 && i < n - 1) {
          const dx = this.x[i + 1] - this.x[i], dy = this.y[i + 1] - this.y[i], Ls = Math.hypot(dx, dy) || 1;
          const c = (nx * (-dy / Ls) + ny * (dx / Ls));
          k = 1 / Math.max(0.5, c);
        }
        pts.push([this.x[i] + nx * d * k, this.y[i] + ny * d * k]);
      }
      return new Cizgi(pts);
    }
    // Başından bas, sonundan son metre kesilmiş parça
    kirp(bas, son) {
      const a = Math.max(0, bas), b = Math.max(a + 0.5, this.uzunluk - son);
      const pts = [], k = this.konum(a);
      pts.push([k.x, k.y]);
      for (let i = 0; i < this.x.length; i++) if (this.s[i] > a && this.s[i] < b) pts.push([this.x[i], this.y[i]]);
      const e = this.konum(b); pts.push([e.x, e.y]);
      return new Cizgi(pts);
    }
    // Kesişim(ler): diğer çizgiyle ilk kesişen nokta {s1, s2, x, y} ya da null
    kesisim(diger) {
      for (let i = 0; i < this.x.length - 1; i++) {
        const ax = this.x[i], ay = this.y[i], bx = this.x[i + 1], by = this.y[i + 1];
        for (let j = 0; j < diger.x.length - 1; j++) {
          const cx = diger.x[j], cy = diger.y[j], dx = diger.x[j + 1], dy = diger.y[j + 1];
          const r1x = bx - ax, r1y = by - ay, r2x = dx - cx, r2y = dy - cy;
          const den = r1x * r2y - r1y * r2x;
          if (Math.abs(den) < 1e-9) continue;
          const t = ((cx - ax) * r2y - (cy - ay) * r2x) / den;
          const u = ((cx - ax) * r1y - (cy - ay) * r1x) / den;
          if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
            return {
              s1: this.s[i] + t * (this.s[i + 1] - this.s[i]),
              s2: diger.s[j] + u * (diger.s[j + 1] - diger.s[j]),
              x: ax + r1x * t, y: ay + r1y * t,
            };
          }
        }
      }
      return null;
    }
    // İki çizginin örnek noktaları arasındaki en kısa mesafe
    enYakin(diger, adim) {
      const a = adim || 1.5;
      let en = { mesafe: Infinity, s1: 0, s2: 0 };
      const p = {};
      for (let s = 0; s <= this.uzunluk; s += a) {
        this.konum(s, p);
        const iz = diger.izdusum(p.x, p.y);
        if (iz.mesafe < en.mesafe) en = { mesafe: iz.mesafe, s1: s, s2: iz.s, x: p.x, y: p.y };
      }
      return en;
    }
  }
  HS.Cizgi = Cizgi;

  /* Kübik Bezier: (x0,y0,a0) → (x3,y3,a3), örneklenmiş çizgi */
  HS.bezier = function (x0, y0, a0, x3, y3, a3, adet) {
    const L = Math.hypot(x3 - x0, y3 - y0);
    const donus = Math.abs(M.aciFark(a0, a3));
    // Neredeyse düz bağlantılarda (rampa birleşmesi) başlangıç kolu kısa tutulur: yan şeride taşmaz.
    // Dönüşlerde kollar çember yayına göre: dönüş yolu kavşağın ortasına taşmaz, karşılıklı
    // sola dönenlerin yolları kesişmez.
    const yay = donus < 0.5 ? 0 : (2 / 3) * Math.tan(donus / 4) / Math.max(0.2, Math.sin(donus / 2));
    const k0 = L * (donus < 0.5 ? 0.18 : yay), k3 = L * (donus < 0.5 ? 0.42 : yay);
    const x1 = x0 + Math.cos(a0) * k0, y1 = y0 + Math.sin(a0) * k0;
    const x2 = x3 - Math.cos(a3) * k3, y2 = y3 - Math.sin(a3) * k3;
    const n = adet || 14, pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, u = 1 - t;
      pts.push([
        u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3,
        u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3,
      ]);
    }
    return new Cizgi(pts);
  };

  /* Yönlü dikdörtgen (araç gövdesi) çakışması — ayırıcı eksen teoremi */
  HS.kutuCakisir = function (a, b) {
    // a,b: {x, y, aci, yu (yarı uzunluk), yg (yarı genişlik)}
    const dx = b.x - a.x, dy = b.y - a.y;
    if (dx * dx + dy * dy > (a.yu + a.yg + b.yu + b.yg) ** 2) return false;
    const eksenler = [a.aci, a.aci + Math.PI / 2, b.aci, b.aci + Math.PI / 2];
    for (const e of eksenler) {
      const ux = Math.cos(e), uy = Math.sin(e);
      const ra = a.yu * Math.abs(Math.cos(a.aci - e)) + a.yg * Math.abs(Math.sin(a.aci - e));
      const rb = b.yu * Math.abs(Math.cos(b.aci - e)) + b.yg * Math.abs(Math.sin(b.aci - e));
      if (Math.abs(dx * ux + dy * uy) > ra + rb) return false;
    }
    return true;
  };

  /* Basit ızgara (uzaysal indeks) */
  class Izgara {
    constructor(hucre) { this.h = hucre; this.m = new Map(); }
    anahtar(i, j) { return i * 100003 + j; }
    temizle() { this.m.clear(); }
    ekle(x, y, nesne) {
      const k = this.anahtar(Math.floor(x / this.h), Math.floor(y / this.h));
      let l = this.m.get(k); if (!l) { l = []; this.m.set(k, l); } l.push(nesne);
    }
    ekleKutu(x1, y1, x2, y2, nesne) {
      for (let i = Math.floor(x1 / this.h); i <= Math.floor(x2 / this.h); i++)
        for (let j = Math.floor(y1 / this.h); j <= Math.floor(y2 / this.h); j++) {
          const k = this.anahtar(i, j);
          let l = this.m.get(k); if (!l) { l = []; this.m.set(k, l); } l.push(nesne);
        }
    }
    sorgu(x, y, r, cikti) {
      const o = cikti || [];
      const i1 = Math.floor((x - r) / this.h), i2 = Math.floor((x + r) / this.h);
      const j1 = Math.floor((y - r) / this.h), j2 = Math.floor((y + r) / this.h);
      for (let i = i1; i <= i2; i++) for (let j = j1; j <= j2; j++) {
        const l = this.m.get(this.anahtar(i, j)); if (l) for (const n of l) o.push(n);
      }
      return o;
    }
  }
  HS.Izgara = Izgara;

  /* Doğru parçası ile eksen hizalı dikdörtgen kesişiyor mu (bina görüş engeli için) */
  HS.parcaKutuKesisir = function (x1, y1, x2, y2, k) {
    // k: [minx, miny, maxx, maxy] — Liang-Barsky
    let t0 = 0, t1 = 1;
    const dx = x2 - x1, dy = y2 - y1;
    const p = [-dx, dx, -dy, dy], q = [x1 - k[0], k[2] - x1, y1 - k[1], k[3] - y1];
    for (let i = 0; i < 4; i++) {
      if (p[i] === 0) { if (q[i] < 0) return false; }
      else {
        const t = q[i] / p[i];
        if (p[i] < 0) { if (t > t1) return false; if (t > t0) t0 = t; }
        else { if (t < t0) return false; if (t < t1) t1 = t; }
      }
    }
    return true;
  };
})(typeof window !== 'undefined' ? window : globalThis);
