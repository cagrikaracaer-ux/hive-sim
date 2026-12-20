/* =====================================================================
   HARİTA ÜRETİCİ — sim/harita-uretici.js
   Bir sayıdan (harita tohumu) ve bir karakter değerinden her seferinde
   farklı ama geçerli bir şehir üretir: eğik ızgara, ana caddeler, DUR'lu
   mahalle, göbekli kavşaklar, liman, otoyol ve rampaları, kıvrımlı sahil
   yolu, AVM otoparkı, binalar. Aynı tohum + aynı karakter her zaman aynı
   şehri verir. Çıktı, harita/sehir.js ile aynı biçimdedir.

   KARAKTER (0–1): 0 = mahalle arası (küçük adalar, dar sokaklar, DUR ve
   küçük göbekler, otoyol yok), 1 = otoyol ağırlıklı (büyük adalar, hızlı
   bulvarlar, ışıklar, 2–3 otoyol kavşağı). Çift yönlü yollar her yönde
   tek şeritlidir; çok şerit yalnız otoyolda.
   ===================================================================== */
(function (g) {
  'use strict';
  const HS = g.HS;

  const KOLON_ADI = ['Atatürk', 'İnönü', 'Gazi', 'Barbaros', 'Mimar Sinan', 'Piri Reis', 'Fevzi Çakmak', 'Kâzım Karabekir'];
  const SATIR_ADI = ['Cumhuriyet', 'İstiklal', 'Hürriyet', 'Bağdat', 'Halaskargazi', 'Ankara', 'Millet'];
  const SOKAK_ADI = ['Lale', 'Gül', 'Menekşe', 'Akasya', 'Çınar', 'Ihlamur', 'Papatya', 'Zambak', 'Defne', 'Erguvan',
    'Manolya', 'Söğüt', 'Kavak', 'Meşe', 'Nergis', 'Sümbül', 'Kardelen', 'Begonya', 'Fesleğen', 'Zeytin', 'Ardıç', 'Karanfil'];
  const MEYDAN_ADI = ['Saat Kulesi', 'Zafer Meydanı', 'Çınaraltı', 'Çeşme Meydanı', 'Hürriyet Meydanı', 'Fener Meydanı', 'Pazar Yeri', 'Kordon', 'Sebil', 'Kale Kapısı'];
  const KAVSAK_ADI = [['Batı Kavşağı', 'Doğu Kavşağı'], ['Batı Kavşağı', 'Merkez Kavşağı', 'Doğu Kavşağı']];
  const ara = (a, b, k) => a + (b - a) * k;

  function uret(tohum, deneme, k) {
    const r = HS.Rastgele(((tohum >>> 0) * 2654435761 + deneme * 7919 + Math.round(k * 100) * 104729 + 12345) >>> 0);
    const C = 6 + (r() < 0.5 ? 1 : 0) + (k < 0.3 ? 1 : 0) - (k > 0.35 && k < 0.65 && r() < 0.4 ? 1 : 0);
    const R = 3 + (r() < ara(0.85, 0.35, k) ? 1 : 0) + (k < 0.3 && r() < 0.4 ? 1 : 0);
    const dx = ara(185, 285, k) + (r() - 0.5) * 40, dy = ara(165, 240, k) + (r() - 0.5) * 30;
    const otoyol = r() < Math.min(1, Math.max(0, (k - 0.2) * 2.4)), sahil = r() < 0.65, avmVar = r() < 0.85;
    const X0 = 240, Y0 = otoyol ? 335 : 170;
    const W = Math.round(X0 + (C - 1) * dx + 400);
    const yAlt = Y0 + (R - 1) * dy;
    const H = Math.round(yAlt + (sahil ? 330 : 190));
    const D = [], Y = [], B = [], E = [];
    const yuv = (v) => Math.round(v * 10) / 10;
    const dug = (id, x, y, tip, ek) => { D.push([id, yuv(x), yuv(y), tip, ek || {}]); return { id, x, y }; };
    const yol = (id, a, b, nAB, nBA, hiz, ek) => { Y.push([id, a, b, nAB, nBA, hiz, ek || {}]); };
    let sokakSira = Math.floor(r() * SOKAK_ADI.length);
    const sokak = () => SOKAK_ADI[(sokakSira++) % SOKAK_ADI.length] + ' Sokak';

    // --- Izgara düğümleri
    const G = [];
    for (let i = 0; i < C; i++) {
      G[i] = [];
      for (let j = 0; j < R; j++) {
        const jx = (r() - 0.5) * 36, jy = j === 0 && otoyol ? r() * 14 : (r() - 0.5) * 32;
        G[i][j] = { id: `K${i}_${j}`, x: X0 + i * dx + jx, y: Y0 + j * dy + jy };
      }
    }
    // soldaki kolonlar konut bölgesi: mahalle arası şehirde yarısına yakın
    const mahalle = Math.max(0, Math.min(C - 2, Math.round((1 - k) * C * 0.55 + (r() - 0.5))));
    const anaKolon = new Set(), anaSatir = new Set();
    const kolonAday = []; for (let i = Math.max(1, mahalle); i <= C - 2; i++) kolonAday.push(i);
    if (!kolonAday.length) kolonAday.push(C - 2);
    const kolonSay = Math.min(kolonAday.length, 1 + (r() < k ? 1 : 0) + (k > 0.8 && C >= 6 ? 1 : 0));
    while (anaKolon.size < kolonSay) anaKolon.add(kolonAday[Math.floor(r() * kolonAday.length)]);
    while (anaSatir.size < 1 + (R >= 4 && r() < 0.3 + 0.5 * k ? 1 : 0)) anaSatir.add(Math.floor(r() * R));
    const hizAna = k > 0.6 ? (r() < 0.5 ? 70 : 60) : (r() < 0.3 ? 60 : 50);

    // --- Kenarlar (yatay h, dikey v)
    const kenar = [];
    for (let j = 0; j < R; j++) for (let i = 0; i < C - 1; i++) kenar.push({ id: `h${i}_${j}`, a: G[i][j], b: G[i + 1][j], ana: anaSatir.has(j), yatay: true, i, j, mahalle: i + 1 < mahalle && !anaSatir.has(j) });
    for (let i = 0; i < C; i++) for (let j = 0; j < R - 1; j++) kenar.push({ id: `v${i}_${j}`, a: G[i][j], b: G[i][j + 1], ana: anaKolon.has(i), yatay: false, i, j, mahalle: i < mahalle && !anaKolon.has(i) });
    // Bazı sokakları kaldır (bağlantı ve en az 2 bağlantı kuralı korunur). Otoyol ağırlıklı şehirde adalar büyür.
    const aktif = new Set(kenar);
    const derece = (n) => { let x = 0; for (const e of aktif) if (e.a === n || e.b === n) x++; return x; };
    const bagli = () => {
      const gor = new Set([G[0][0]]), yigin = [G[0][0]];
      while (yigin.length) { const n = yigin.pop(); for (const e of aktif) { const m = e.a === n ? e.b : e.b === n ? e.a : null; if (m && !gor.has(m)) { gor.add(m); yigin.push(m); } } }
      return gor.size === C * R;
    };
    const silmeOlas = ara(0.07, 0.26, k);
    for (const e of kenar.slice().sort(() => r() - 0.5)) {
      if (e.ana || r() > silmeOlas) continue;
      aktif.delete(e);
      if (derece(e.a) < 2 || derece(e.b) < 2 || !bagli()) aktif.add(e);
    }
    const kolonAdi = {}, satirAdi = {};
    [...anaKolon].forEach((i, n) => { kolonAdi[i] = KOLON_ADI[(Math.floor(r() * 99) + n) % KOLON_ADI.length] + ' Bulvarı'; });
    [...anaSatir].forEach((j, n) => { satirAdi[j] = SATIR_ADI[(Math.floor(r() * 99) + n) % SATIR_ADI.length] + ' Caddesi'; });
    const yerelAd = {};
    let okulVar = false;
    const kenarYaz = (e, id, a, b) => {
      // çift yönlü yol her yönde tek şerit; bulvarı hızı ve ışıkları ayırır
      let ad, hiz = e.ana ? hizAna : (k < 0.35 ? (r() < 0.5 ? 30 : 40) : (r() < 0.25 ? 40 : 50));
      const ek = {};
      if (e.ana) { ad = e.yatay ? satirAdi[e.j] : kolonAdi[e.i]; ek.bulvar = true; }
      else {
        const anahtar = (e.yatay ? 'h' : 'v') + (e.yatay ? e.j : e.i);
        ad = yerelAd[anahtar] || (yerelAd[anahtar] = sokak());
      }
      if (e.mahalle) { hiz = 30; ek.tirYasak = true; }
      else if (!e.ana && !okulVar && r() < 0.12) { hiz = 30; okulVar = true; ad += ' (okul bölgesi)'; }
      ek.ad = ad;
      yol(id, a.id, b.id, 1, 1, hiz, ek);
    };

    // --- AVM: bir yerel yatay kenarın ortasına sapak
    let avmKenar = null;
    if (avmVar) {
      const adaylar = [...aktif].filter(e => e.yatay && !e.ana && !e.mahalle && e.j < R - 1);
      if (adaylar.length) avmKenar = adaylar[Math.floor(r() * adaylar.length)];
    }
    let avm = null;
    for (const e of aktif) {
      if (e === avmKenar) {
        const mx = (e.a.x + e.b.x) / 2, my = (e.a.y + e.b.y) / 2;
        kenarYaz(e, e.id + 'a', e.a, { id: 'M0' }); kenarYaz(e, e.id + 'b', { id: 'M0' }, e.b);
        dug('AVM', mx, my + 85, 'giris', { ad: 'AVM Otoparkı', otomobil: 6, tir: 0 });
        yol('avm', 'M0', 'AVM', 1, 1, 30, { ad: 'AVM girişi', tirYasak: true });
        avm = { x: mx, y: my, i: e.i, j: e.j, ana: [e.id + 'a', e.id + 'b'] };
      } else kenarYaz(e, e.id, e.a, e.b);
    }

    // --- Kenar kapıları
    const bati = [], dogu = [];
    for (let j = 0; j < R; j++) if (r() < 0.7) bati.push(j);
    if (!bati.length) bati.push(Math.floor(r() * R));
    for (let j = 0; j < R; j++) if (anaSatir.has(j) || r() < 0.45) dogu.push(j);
    for (const j of bati) {
      const n = G[0][j], ana = anaSatir.has(j);
      dug(`BK${j}`, 0, n.y, 'giris', { ad: mahalle ? `Mahalle ${j + 1}` : `Batı ${j + 1}`, otomobil: Math.round((2 + 2 * (1 - k)) * 10) / 10, tir: mahalle && !ana ? 0 : 1 });
      yol(`pb${j}`, `BK${j}`, n.id, 1, 1, mahalle && !ana ? 30 : 50, { ad: ana ? satirAdi[j] : (mahalle ? sokak() : 'Batı Yolu'), tirYasak: !!(mahalle && !ana), bulvar: ana });
    }
    let kapi = 0;
    for (const j of dogu) {
      const n = G[C - 1][j];
      dug(`LK${j}`, W, n.y, 'giris', { ad: `Liman Kapısı ${++kapi}`, otomobil: 0.8, tir: 7 });
      yol(`pl${j}`, n.id, `LK${j}`, 1, 1, 50, { ad: 'Liman Yolu' });
    }
    if (!otoyol) for (let i = 0; i < C; i++) if (anaKolon.has(i) || r() < 0.3) {
      const n = G[i][0];
      dug(`KK${i}`, n.x, 0, 'giris', { ad: `Kuzey ${i + 1}`, otomobil: 3, tir: i < mahalle ? 0 : 1.5 });
      yol(`pn${i}`, `KK${i}`, n.id, 1, 1, 50, { ad: kolonAdi[i] || 'Kuzey Yolu', tirYasak: i < mahalle, bulvar: anaKolon.has(i) });
    }

    // --- Otoyol (iki ayrı kol) ve göbekli otoyol kavşakları (rampalar göbeğe bağlanır)
    const kavsaklar = [];
    const gobekler = [];   // {x, y, r}
    if (otoyol) {
      const enCok = k > 0.75 ? 3 : (k > 0.45 ? 2 : 1);
      const adaylar = [];
      for (let i = 0; i < C; i++) { const x = G[i][0].x; if (x >= 455 && x <= W - 455) adaylar.push(i); }
      adaylar.sort((a, b) => (anaKolon.has(b) ? 1 : 0) - (anaKolon.has(a) ? 1 : 0) || r() - 0.5);
      for (const i of adaylar) {
        const x = Math.round(G[i][0].x);
        if (kavsaklar.every(kv => Math.abs(kv.x - x) >= 650) && kavsaklar.length < enCok) kavsaklar.push({ i, x });
      }
      kavsaklar.sort((a, b) => a.x - b.x);
      const EB = [['HE0', 0]], WB = [['HW9', W]];
      kavsaklar.forEach((kv, n) => { EB.push([`HEd${n}`, kv.x - 150], [`HEm${n}`, kv.x + 150], [`HEb${n}`, kv.x + 400]); });
      EB.push(['HE9', W]);
      kavsaklar.slice().reverse().forEach((kv) => { const n = kavsaklar.indexOf(kv); WB.push([`HWd${n}`, kv.x + 150], [`HWm${n}`, kv.x - 150], [`HWb${n}`, kv.x - 400]); });
      WB.push(['HW0', 0]);
      const agirlik = { otomobil: Math.round((3 + 3 * k) * 10) / 10, tir: Math.round((2 + 2 * k) * 10) / 10 };
      const kol = (liste, y, onek) => {
        for (let n = 0; n < liste.length - 1; n++) {
          const a = liste[n][0], b = liste[n + 1][0];
          const hizlanma = /m\d$/.test(a);
          yol(`${onek}${n}`, a, b, hizlanma ? 4 : 3, 0, 120, hizlanma ? { ad: 'Otoyol D-100 (hızlanma şeridi)', kaydir: 1.75 } : { ad: 'Otoyol D-100' });
        }
        liste.forEach(([id, x], n) => {
          if (n === 0 || n === liste.length - 1) dug(id, x, y, 'giris', Object.assign({ ad: x === 0 ? 'Otoyol Batı' : 'Otoyol Doğu' }, agirlik));
          else dug(id, x, y, 'oncelik', /b\d$/.test(id) ? {} : { ana: [`${onek}${n - 1}`, `${onek}${n}`] });
        });
      };
      kol(EB, 180, 'oe'); kol(WB, 150, 'ow');
      kavsaklar.forEach((kv, n) => {
        const x = kv.x, I = `I${n}`;
        const ad = kavsaklar.length === 1 ? 'Otoyol Kavşağı' : KAVSAK_ADI[kavsaklar.length - 2][n];
        dug(I, x, 243, 'gobek', { r: 28, ad });
        gobekler.push({ x, y: 243, r: 28 });
        yol(`ra${n}`, `HEd${n}`, I, 1, 0, 60, { ad: 'Çıkış rampası', ara: [[x - 110, 192], [x - 70, 222], [x - 48, 250]] });
        yol(`rb${n}`, I, `HEm${n}`, 1, 0, 60, { ad: 'Giriş rampası', ara: [[x + 48, 250], [x + 70, 222], [x + 110, 192]] });
        yol(`rc${n}`, `HWd${n}`, I, 1, 0, 60, { ad: 'Köprülü rampa', ara: [[x + 115, 128], [x + 65, 120], [x + 40, 140], [x + 32, 190], [x + 23, 214]], kopru: [0.54, 0.86] });
        yol(`rd${n}`, I, `HWm${n}`, 1, 0, 60, { ad: 'Köprülü rampa', ara: [[x - 23, 214], [x - 32, 190], [x - 40, 140], [x - 65, 120], [x - 98, 130]], kopru: [0.14, 0.46] });
        yol(`bi${n}`, I, G[kv.i][0].id, 1, 1, 50, { ad: 'Otoyol bağlantısı', bulvar: true });
      });
      E.push({ ad: 'OTOYOL D-100', x: W / 2, y: 118 });
    }

    // --- Sahil yolu
    let yC = yAlt + 215;
    const sahilKolon = [];
    if (sahil) {
      for (let i = 0; i < C; i++) if (r() < 0.55 || anaKolon.has(i)) sahilKolon.push(i);
      while (sahilKolon.length < 2) { const i = Math.floor(r() * C); if (!sahilKolon.includes(i)) sahilKolon.push(i); }
      sahilKolon.sort((a, b) => a - b);
      const S = [['SB', 0, yC + 25 * (r() - 0.5)]];
      for (const i of sahilKolon) S.push([`S${i}`, G[i][R - 1].x + (r() - 0.5) * 16, yC + (r() - 0.5) * 36]);
      S.push(['SD', W, yC + 30 * (r() - 0.5)]);
      for (let n = 0; n < S.length - 1; n++) {
        const [a, ax, ay] = S[n], [b, bx, by] = S[n + 1];
        const ar = [];
        for (const t of [0.33, 0.66]) ar.push([yuv(ax + (bx - ax) * t), yuv(ay + (by - ay) * t + (r() - 0.5) * 60)]);
        yol(`s${n}`, a, b, 1, 1, 70, { ad: 'Sahil Yolu', ara: ar });
      }
      S.forEach(([id, x, y], n) => {
        if (n === 0) dug(id, x, y, 'giris', { ad: 'Sahil Batı', otomobil: 2, tir: 0.5 });
        else if (n === S.length - 1) dug(id, x, y, 'giris', { ad: 'Sahil Doğu', otomobil: 2, tir: 1.5 });
        else dug(id, x, y, 'oncelik', { ana: [`s${n - 1}`, `s${n}`] });
      });
      for (const i of sahilKolon) yol(`vs${i}`, G[i][R - 1].id, `S${i}`, 1, 1, 50, { ad: kolonAdi[i] || sokak(), tirYasak: i < mahalle && !anaKolon.has(i), bulvar: anaKolon.has(i) });
      E.push({ ad: 'SAHİL', x: W * 0.3, y: yC + 75 });
    } else {
      for (let i = 0; i < C; i++) if (anaKolon.has(i) || r() < 0.3) {
        const n = G[i][R - 1];
        dug(`GK${i}`, n.x, H, 'giris', { ad: `Güney ${i + 1}`, otomobil: 2.5, tir: i < mahalle ? 0 : 1.5 });
        yol(`pg${i}`, n.id, `GK${i}`, 1, 1, 50, { ad: kolonAdi[i] || 'Güney Yolu', tirYasak: i < mahalle, bulvar: anaKolon.has(i) });
      }
    }

    // --- Izgara kavşak tipleri ve şehir içi göbekler
    const bagliYollar = new Map();
    for (const y of Y) for (const id of [y[1], y[2]]) { if (!bagliYollar.has(id)) bagliYollar.set(id, []); bagliYollar.get(id).push(y); }
    const gobekIzin = deneme < 9;
    const kavsakKolon = new Set(kavsaklar.map(kv => kv.i));
    const gobekOlas = ara(0.2, 0.12, k);
    const enCokGobek = 1 + Math.round(C * R / 7);
    let meydan = Math.floor(r() * MEYDAN_ADI.length), sehirGobek = 0;
    const gobekKoyulabilir = (n, ys) => {
      if (!gobekIzin || ys.length < 3 || sehirGobek >= enCokGobek) return 0;
      if (n.j === 0 && kavsakKolon.has(n.i)) return 0;            // otoyol göbeğine çok yakın
      const genis = ys.some(y => y[6] && y[6].bulvar);
      const R0 = genis ? 22 : 18;
      // yollar arası açı ve komşu göbeğe uzaklık
      const acilar = ys.map(y => { const o = y[1] === n.id ? y[2] : y[1]; const p = D.find(d => d[0] === o) || null; const q = p ? [p[1], p[2]] : komsuKonum(o); return Math.atan2(q[1] - n.y, q[0] - n.x); }).sort((a, b) => a - b);
      for (let t = 0; t < acilar.length; t++) { const f = ((acilar[(t + 1) % acilar.length] - acilar[t]) + 2 * Math.PI) % (2 * Math.PI); if (f * R0 < 24 || f < 0.9) return 0; }
      if (gobekler.some(gb => Math.hypot(gb.x - n.x, gb.y - n.y) < gb.r + R0 + 90)) return 0;
      return R0;
    };
    const izgaraKonum = new Map();
    for (let i = 0; i < C; i++) for (let j = 0; j < R; j++) izgaraKonum.set(G[i][j].id, [G[i][j].x, G[i][j].y]);
    const komsuKonum = (id) => izgaraKonum.get(id) || (id === 'M0' && avm ? [avm.x, avm.y] : [0, 0]);
    const gobekYaz = (n, ys, R0) => {
      dug(n.id, n.x, n.y, 'gobek', { r: R0, ad: MEYDAN_ADI[(meydan++) % MEYDAN_ADI.length] });
      gobekler.push({ x: n.x, y: n.y, r: R0 }); sehirGobek++;
    };
    for (let i = 0; i < C; i++) for (let j = 0; j < R; j++) {
      const n = Object.assign({ i, j }, G[i][j]), ys = bagliYollar.get(n.id) || [];
      const anaYol = ys.filter(y => y[6] && y[6].bulvar);
      if (r() < gobekOlas) { const R0 = gobekKoyulabilir(n, ys); if (R0) { gobekYaz(n, ys, R0); continue; } }
      let tip, ek = {};
      if (ys.length <= 2) { tip = 'oncelik'; ek.ana = ys.map(y => y[0]); }
      else if (anaYol.length >= 2 && anaYol.length < ys.length) {
        if (r() < 0.6 + 0.3 * k || anaYol.length >= 3) { tip = 'isik'; ek.faz = Math.floor(r() * 60); ek.yesil = 20 + Math.floor(r() * 10); }
        else { tip = 'oncelik'; ek.ana = anaYol.slice(0, 2).map(y => y[0]); }
      } else if (anaYol.length >= 2) { tip = 'isik'; ek.faz = Math.floor(r() * 60); ek.yesil = 22 + Math.floor(r() * 10); }
      else if (anaYol.length === 1) { tip = r() < 0.3 + 0.4 * k ? 'isik' : 'dur'; if (tip === 'isik') { ek.faz = Math.floor(r() * 60); ek.yesil = 20 + Math.floor(r() * 8); } }
      else if (i < mahalle) tip = 'dur';
      else if (r() < 0.55) tip = 'dur';
      else {
        // karşılıklı iki yolu ana yol yap
        const yatay = ys.filter(y => y[0].startsWith('h') || y[0].startsWith('pb') || y[0].startsWith('pl'));
        if (yatay.length === 2) { tip = 'oncelik'; ek.ana = yatay.map(y => y[0]); } else tip = 'dur';
      }
      dug(n.id, n.x, n.y, tip, ek);
    }
    // AVM sapağı: yeterince yer varsa küçük göbek
    if (avm) {
      const ys = bagliYollar.get('M0') || [];
      const n = { id: 'M0', x: avm.x, y: avm.y, i: -1, j: -1 };
      if (r() < 0.35 && gobekKoyulabilir(n, ys)) gobekYaz(n, ys, 18);
      else dug('M0', avm.x, avm.y, 'oncelik', { ana: avm.ana });
    }

    // --- Binalar
    const sb = 17;
    for (let i = 0; i < C - 1; i++) for (let j = 0; j < R - 1; j++) {
      const x1 = Math.max(G[i][j].x, G[i][j + 1].x) + sb, x2 = Math.min(G[i + 1][j].x, G[i + 1][j + 1].x) - sb;
      const y1 = Math.max(G[i][j].y, G[i + 1][j].y) + sb, y2 = Math.min(G[i][j + 1].y, G[i + 1][j + 1].y) - sb;
      if (x2 - x1 < 40 || y2 - y1 < 40) continue;
      let parca = [[x1, y1, x2, y2]];
      if (avm && avm.i === i && avm.j === j) parca = [[x1, y1, avm.x - 22, y2], [avm.x + 22, y1, x2, y2]];
      for (const [a, b, c, d] of parca) {
        if (c - a < 25) continue;
        if (i < mahalle) {   // konut: küçük evler
          const nx = 2, ny = 2, gx = (c - a - 10) / nx, gy = (d - b - 10) / ny;
          for (let p = 0; p < nx; p++) for (let q = 0; q < ny; q++) B.push([yuv(a + p * (gx + 10)), yuv(b + q * (gy + 10)), yuv(a + p * (gx + 10) + gx), yuv(b + q * (gy + 10) + gy)]);
        } else if (r() < 0.3) {
          const m = (a + c) / 2;
          B.push([yuv(a), yuv(b), yuv(m - 6), yuv(d)], [yuv(m + 6), yuv(b), yuv(c), yuv(d)]);
        } else B.push([yuv(a), yuv(b), yuv(c), yuv(d)]);
      }
    }
    // sahile bakan sıra
    if (sahil) for (let i = 0; i < C - 1; i++) {
      const x1 = G[i][R - 1].x + sb, x2 = G[i + 1][R - 1].x - sb;
      const y1 = Math.max(G[i][R - 1].y, G[i + 1][R - 1].y) + sb, y2 = yC - 75;
      if (x2 - x1 > 40 && y2 - y1 > 30) B.push([yuv(x1), yuv(y1), yuv(x2), yuv(y2)]);
    }
    // liman depoları
    const xLim = Math.max(...G[C - 1].map(n => n.x)) + 35;
    for (let j = 0; j < R - 1; j++) {
      const y1 = G[C - 1][j].y + 18, y2 = G[C - 1][j + 1].y - 18;
      if (y2 - y1 > 40) B.push([yuv(xLim), yuv(y1), W - 25, yuv(y2)]);
    }
    // göbeklerin çevresinde bina olmasın (köşeleri kırp, sığmayanı kaldır)
    const B2 = [];
    for (const b of B) {
      let [x1, y1, x2, y2] = b, tamam = true;
      for (const gb of gobekler) {
        const rr = gb.r + 9;
        const px = Math.max(x1, Math.min(gb.x, x2)), py = Math.max(y1, Math.min(gb.y, y2));
        if (Math.hypot(px - gb.x, py - gb.y) >= rr) continue;
        // en az alan kaybettiren kenarı it
        const se = [];
        if (gb.x <= x1) se.push(['x1', gb.x + Math.sqrt(Math.max(0, rr * rr - Math.max(0, Math.max(y1 - gb.y, gb.y - y2)) ** 2))]);
        if (gb.x >= x2) se.push(['x2', gb.x - Math.sqrt(Math.max(0, rr * rr - Math.max(0, Math.max(y1 - gb.y, gb.y - y2)) ** 2))]);
        if (gb.y <= y1) se.push(['y1', gb.y + Math.sqrt(Math.max(0, rr * rr - Math.max(0, Math.max(x1 - gb.x, gb.x - x2)) ** 2))]);
        if (gb.y >= y2) se.push(['y2', gb.y - Math.sqrt(Math.max(0, rr * rr - Math.max(0, Math.max(x1 - gb.x, gb.x - x2)) ** 2))]);
        let en = null, kayip = Infinity;
        for (const [ken, v] of se) {
          const k2 = ken === 'x1' ? (v - x1) * (y2 - y1) : ken === 'x2' ? (x2 - v) * (y2 - y1) : ken === 'y1' ? (v - y1) * (x2 - x1) : (y2 - v) * (x2 - x1);
          if (k2 < kayip) { kayip = k2; en = [ken, v]; }
        }
        if (!en) { tamam = false; break; }
        if (en[0] === 'x1') x1 = en[1]; else if (en[0] === 'x2') x2 = en[1]; else if (en[0] === 'y1') y1 = en[1]; else y2 = en[1];
      }
      if (tamam && x2 - x1 > 12 && y2 - y1 > 12) B2.push([yuv(x1), yuv(y1), yuv(x2), yuv(y2)]);
    }
    E.push({ ad: 'LİMAN', x: (xLim + W) / 2, y: Y0 + dy * 0.5 });
    if (mahalle) E.push({ ad: 'MAHALLE', x: X0 + (mahalle - 1) * dx / 2, y: Y0 + dy * (R - 1) / 2 + 5 });
    const mi = Math.floor((C - 1) / 2) + (mahalle && C > 4 ? 1 : 0), mj = Math.floor((R - 2) / 2);
    const merkez = { x: Math.round((G[Math.min(mi, C - 2)][mj].x + G[Math.min(mi, C - 2) + 1][mj].x) / 2), y: Math.round(G[0][mj].y + dy * 0.45), ad: 'HIVE MERKEZ' };
    E.push({ ad: 'MERKEZ', x: merkez.x, y: merkez.y + dy * 0.35 });

    const karakterAd = k < 0.2 ? 'mahalle arası' : k < 0.45 ? 'mahalle ağırlıklı' : k < 0.6 ? 'karışık' : k < 0.85 ? 'otoyol ağırlıklı' : 'otoyol şehri';
    const ozet = `${karakterAd} · ${C}×${R} ızgara · ${otoyol ? `otoyol, ${kavsaklar.length} kavşak` : 'otoyolsuz'} · ${gobekler.length} göbek · ${sahil ? 'sahil yolu' : 'sahilsiz'}${mahalle ? ` · ${mahalle} kolon mahalle` : ''}${avm ? ' · AVM' : ''}`;
    return { ad: `Üretilen şehir #${tohum}`, ozet, tohum, karakter: k, genislik: W, yukseklik: H, seritGenisligi: 3.5, merkez, dugumler: D, yollar: Y, binalar: B2, etiketler: E };
  }

  // Bütün giriş kapılarından bütün varış kapılarına yol var mı (otomobil ve tır için)
  function baglantiliMi(ag) {
    for (const tir of [false, true]) {
      const ag2 = tir ? 'tir' : 'otomobil';
      const varis = ag.varisNoktalari.filter(d => (d.ek[ag2] || 0) > 0);
      for (const kaynak of ag.cikisNoktalari.filter(d => (d.ek[ag2] || 0) > 0)) {
        const gor = new Set(), yigin = [...kaynak.giden];
        yigin.forEach(x => gor.add(x));
        const ulasilan = new Set();
        while (yigin.length) {
          const x = yigin.pop();
          ulasilan.add(x.son);
          for (const s of x.sonrakiler) if (!gor.has(s.kol) && !(tir && s.kol.yol.tirYasak)) { gor.add(s.kol); yigin.push(s.kol); }
        }
        for (const v of varis) if (v !== kaynak && v.ek.ad !== kaynak.ek.ad && !ulasilan.has(v)) return false;
      }
    }
    return true;
  }

  // karakter: 0 (mahalle arası) … 1 (otoyol ağırlıklı); verilmezse 0,5
  HS.haritaUret = function (tohum, isikAyar, karakter) {
    const k = Math.max(0, Math.min(1, karakter === undefined || karakter === null || isNaN(karakter) ? 0.5 : +karakter));
    for (let deneme = 0; deneme < 15; deneme++) {
      const h = uret(tohum, deneme, k);
      try {
        const ag = new HS.YolAgi(h, isikAyar);
        if (baglantiliMi(ag)) return h;
      } catch (e) { /* bu deneme geçersiz, bir sonrakini dene */ }
    }
    throw new Error(`${tohum} tohumuyla geçerli bir harita üretilemedi; 🎲 ile başka bir şehir dene.`);
  };
})(typeof window !== 'undefined' ? window : globalThis);
