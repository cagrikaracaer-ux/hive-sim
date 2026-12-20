/* =====================================================================
   ALGILAMA (KAMERA) — sim/algilama.js
   Bir aracın kameralarının o an gördüğünü üretir. Araç beyni haritaya
   değil, YALNIZCA bu "sahne"ye bakar.
   Sınırlar: menzil, görüş açısı (insanda kör nokta), binaların ve
   başka araçların arkası (gölge), tespit kaçırma, ölçüm gürültüsü.
   Tırların yüksek kabini otomobillerin üstünden görür.
   ===================================================================== */
(function (g) {
  'use strict';
  const HS = g.HS, M = HS.M;
  const aday = [];

  function bitiyorMu(L) {
    if (L._bitiyor !== undefined) return L._bitiyor;
    let b = false;
    if (L.tip === 'yol' && L.sol && L.cikislar.length) {
      b = L.cikislar.every(c => c.catismalar.some(k => k.tip === 'birlesme' && k.diger.giris === L.sol));
    }
    L._bitiyor = b;
    return b;
  }
  HS.seritBitiyorMu = bitiyorMu;

  // Yaklaşan aracın çatışma noktasına varış süresi: duruyorsa hızlanarak gelir (yeşil yanınca kalkar)
  function varisTahmini(d, v, tip, vmax) {
    if (d <= 0) return 0;
    const a = tip === 'tir' ? 0.6 : 1.8, vm = Math.max(Math.min(vmax || 14, 16), v);
    if (v >= vm) return d / Math.max(v, 0.5);
    const tH = (vm - v) / a, sH = (v + vm) / 2 * tH;
    if (sH >= d) return (-v + Math.sqrt(v * v + 2 * a * d)) / a;
    return tH + (d - sH) / vm;
  }
  HS.varisTahmini = varisTahmini;

  HS.algila = function (D, a) {
    const t = D.t, r = D.r, ag = D.ag;
    const P = a.algiProfil;
    const hv = D.hava;
    const menzil = P.menzil * (hv ? hv.menzil : 1);
    const insan = a.surucu === 'insan';
    const yuksek = !!a.spec.yuksekKabin;

    /* ---------- 1) Görünürlük: menzil, açı, binalar, araç gölgeleri ---------- */
    const gor = a._gorunen || (a._gorunen = new Map());
    const iz = a._iz || (a._iz = new Map());
    gor.clear();
    aday.length = 0;
    // kamera (ya da sürücünün gözü) aracın önündedir, gövde merkezinde değil: uzun tırda yan şeritteki
    // araç, önündeki aracı merkezden bakınca "örter" gibi görünürdü
    const onOfs = Math.max(0, a.uzunluk / 2 - 1.5);
    const kx = a.x + Math.cos(a.aci) * onOfs, ky = a.y + Math.sin(a.aci) * onOfs;
    D.izgara.sorgu(kx, ky, menzil + 10, aday);
    const liste = [];
    for (const n of aday) {
      if (n === a) continue;
      const dx = n.x - kx, dy = n.y - ky, d = Math.hypot(dx, dy);
      if (d > menzil + n.uzunluk / 2) continue;
      const yon = Math.atan2(dy, dx);
      const b = M.aciFark(a.aci, yon);
      const ab = Math.abs(b);
      if (insan) {
        const on = ab <= (P.gorusAcisi * Math.PI / 360);
        const ayna = ab >= Math.PI - (P.aynaAcisi * Math.PI / 360) && d <= P.arkaMenzil;
        const yakin = d < 4;                      // yanındaki aracı hisseder
        if (!on && !ayna && !yakin) continue;     // kör nokta
      } else if (ab > Math.PI / 2 && d > P.arkaMenzil * (hv ? hv.menzil : 1)) continue;
      liste.push({ n, d, b, yon });
    }
    liste.sort((p, q) => p.d - q.d);
    const golge = [];   // [merkez açı, yarı genişlik]
    let gizliSay = 0;
    for (const o of liste) {
      const n = o.n;
      if (!ag.gorusVar(kx, ky, n.x, n.y)) { gizliSay++; continue; }
      const rel = n.aci - o.yon;
      const yarim = 0.5 * (Math.abs(n.uzunluk * Math.sin(rel)) + Math.abs(n.genislik * Math.cos(rel)));
      const dlt = Math.atan2(yarim, Math.max(o.d, 0.5));
      let gizli = false;
      if (golge.length) {
        gizli = true;
        for (let k = -1; k <= 1; k++) {
          const aci = o.b + k * 0.7 * dlt;
          let ortulu = false;
          for (const gl of golge) if (Math.abs(M.aciFark(gl[0], aci)) <= gl[1]) { ortulu = true; break; }
          if (!ortulu) { gizli = false; break; }
        }
      }
      if (gizli) gizliSay++;
      else if (r() < P.tespitOlasiligi || n.sabit) {
        gor.set(n.id, { n, d: o.d, eD: r.normal(0, P.konumHata + P.konumHataOran * o.d), eV: r.normal(0, P.hizHata + 0.03 * n.hiz) });
        iz.set(n.id, t);
      }
      if (!n.sabit && n.kat === a.kat && !(yuksek && n.tip === 'otomobil')) golge.push([o.b, dlt * 0.9]);
    }
    // İz takibi: bu karede kaçırılan ama az önce görülen nesneler tahminle tutulur
    for (const [id, ts] of iz) {
      if (gor.has(id)) continue;
      if (t - ts > P.izSuresi) { iz.delete(id); continue; }
      const n = D.nesneler.get(id);
      if (!n) { iz.delete(id); continue; }
      const d = Math.hypot(n.x - kx, n.y - ky);
      gor.set(id, { n, d, eD: r.normal(0, 3 * (P.konumHata + P.konumHataOran * d)), eV: r.normal(0, 3 * P.hizHata), tahmin: true });
    }
    const gorunur = (n) => gor.get(n.id);
    const olc = (n, bosluk) => {
      const m = gor.get(n.id);
      return { mesafe: bosluk + (m ? m.eD : 0), hiz: Math.max(0, n.hiz + (m ? m.eV : 0)), tip: n.tip, kaza: !!n.kaza, sabit: !!n.sabit, fren: n.ivme < -1.0, id: n.id };
    };

    /* ---------- 2) Şerit ve levha ---------- */
    const L = a.serit;
    const kalan = L.uzunluk - a.s;
    const sahne = {
      t, hiz: a.hiz, ivme: a.ivme, aci: a.aci,
      gnss: { x: a.x + r.normal(0, D.ayar.gnssSapma), y: a.y + r.normal(0, D.ayar.gnssSapma) },
      serit: {
        baglantida: L.tip === 'baglanti', cepBaglantisi: L.tip === 'baglanti' && !!L.dugum.ek.cep, sira: L.tip === 'yol' ? L.sira : 0, adet: L.tip === 'yol' ? L.adet : 1,
        solVar: !!L.sol, sagVar: !!L.sag, bitis: kalan <= menzil ? kalan : null, degisimde: !!a.degisim,
        yolBasi: L.tip === 'yol' ? a.s : 0,   // şeridin başından beri gidilen (kavşaktan çıkış)
        bitiyor: L.tip === 'yol' && kalan <= menzil && bitiyorMu(L),
        kopruUstu: a.kat === 1,
      },
      levha: null, kavsak: null, onde: null, sol: null, sag: null, engeller: [], catisanlar: [],
      durBekleyenler: [], kaynasanlar: [], gorunenSay: gor.size, gizliSay, hava: hv,
    };
    if (L.tip === 'yol' && a._levhaKol !== L.kol && a.s < 200) {
      if (r() < P.levhaOkuma) {
        a._levhaKol = L.kol;
        sahne.levha = { hiz: L.hiz, tirHiz: L.tirHiz, tirYasak: L.tirYasak };
      }
    }

    /* ---------- 3) Kavşak ---------- */
    // Sola dönüş cebinin başı (cep düğümü) kavşak değildir, şerit eklenmesidir: araç cebin bitimindeki
    // asıl kavşağı görür (çıkışları iki cep şeridinin çıkışları). Hangi cep şeridine gireceği, beynin
    // asıl kavşakta seçtiği çıkıştan çıkar (dünya, cep ayrılmasında o şeride giden bağlantıyı kullanır).
    let KL = L, Kkalan = kalan, cepSeritleri = null;
    // cep ayrılmasının üstündeyken de (kısa bir bağlantı) asıl kavşak görünür: girilen cep şeridinin kavşağı
    if (L.tip === 'baglanti' && L.dugum.ek.cep && !L.cikis.son.ek.cep) { cepSeritleri = [L.cikis]; KL = null; Kkalan = kalan + L.cikis.uzunluk; }
    else if (L.tip === 'yol' && L.son.ek.cep && kalan <= menzil) {
      let seritler = [L], m = kalan;
      for (let i = 0; i < 4 && seritler.length && seritler[0].son.ek.cep && m <= menzil * 1.6; i++) {
        const c0 = seritler[0].cikislar[0]; if (!c0) { seritler = []; break; }
        m += c0.uzunluk + c0.cikis.uzunluk;
        const yeni = [];
        for (const l of seritler) for (const x of l.cikislar) if (!yeni.includes(x.cikis)) yeni.push(x.cikis);
        seritler = yeni;
      }
      if (seritler.length && !seritler[0].son.ek.cep && m <= menzil * 1.6) { cepSeritleri = seritler; KL = null; Kkalan = m; }
      else KL = null;   // asıl kavşak menzil dışında: henüz kavşak yok
    }
    if ((L.tip === 'yol' || cepSeritleri) && (KL || cepSeritleri) && Kkalan <= menzil * (cepSeritleri ? 1.6 : 1)) {
      const d = cepSeritleri ? cepSeritleri[0].son : L.son;
      if (d.tip === 'giris') sahne.kavsak = { tip: 'giris', mesafe: Kkalan, cikislar: [] };
      else {
        const ex = (c) => ({
          id: c.no, donus: c.donus, aci: c.cikis.cizgi.basAci(), hiz: c.cikis.hiz, tirHiz: c.cikis.tirHiz, cikisSira: c.cikis.sira,
          tirYasak: c.cikis.tirYasak, kapali: !!c.cikis.yol.kapali, R: c.R, uzunluk: c.uzunluk, oncelik: c.oncelik,
          ...cikisBoslugu(D, c, gorunur),
        });
        const cikisC = cepSeritleri ? cepSeritleri.flatMap(l => l.cikislar) : L.cikislar;
        // ışık: cepteyken seçtiği çıkışın cep şeridininki (sola dönüşün kendi fazı olabilir)
        // (seçim yoksa düz/sağ şeridininki: cep şeritlerinden sırası 0 olan)
        const isikL = cepSeritleri ? ((a.secilenAsil && cepSeritleri.includes(a.secilenAsil.giris)) ? a.secilenAsil.giris : (cepSeritleri.find(l => l.sira === 0) || cepSeritleri[0])) : L;
        const isikD = d.tip === 'isik' ? D.isikDurumu(isikL) : null;
        sahne.kavsak = {
          tip: d.tip, mesafe: Kkalan, gobek: !!d.ek.gobek, cepOtesi: !!cepSeritleri,   // göbekli kavşak levhası / halka görünüyor
          isik: isikD ? isikD.durum : null, isikKalan: isikD ? isikD.kalan : null,
          cikislar: cikisC.map(ex),
          // şerit okları: hangi şeritten hangi yöne gidilir (cebe kadar tek şerit: her yön ondan)
          seritYonleri: cepSeritleri ? (L.tip === 'yol' ? L.kol.seritler : [{ sira: 0 }]).map(l => ({ sira: l.sira, yonler: cikisC.map(c => ({ donus: c.donus, aci: c.cikis.cizgi.basAci() })) }))
            : L.kol.seritler.map(l => ({ sira: l.sira, yonler: l.cikislar.map(c => ({ donus: c.donus, aci: c.cikis.cizgi.basAci() })) })),
        };
      }
    }

    /* ---------- 4) Öndeki araç (şerit → seçilen bağlantı → çıkış şeridi) ---------- */
    const yol = [];
    yol.push({ l: L, bas: a.s, ofset: -a.s });
    let son = L, ofs = L.uzunluk - a.s;
    if (L.tip === 'yol' && a.secilen) { yol.push({ l: a.secilen, bas: -Infinity, ofset: ofs }); ofs += a.secilen.uzunluk; son = a.secilen; }
    if (son.tip === 'baglanti' && ofs < menzil) yol.push({ l: son.cikis, bas: -Infinity, ofset: ofs });
    let onde = null;
    const oneAday = (n, bos) => { if (!onde || bos < onde.mesafe) onde = olc(n, bos); };
    // a) kendi yolum: şerit → seçilen bağlantı → çıkış şeridi (ilk görülen araç)
    for (const p of yol) {
      const lst = D.listeler.get(p.l);
      let bulundu = false;
      if (lst) for (const n of lst) {
        if (n === a || n.s <= p.bas + 0.01) continue;
        const bos = p.ofset + n.s - n.uzunluk;
        if (bos > menzil) break;
        if (!gorunur(n)) continue;
        oneAday(n, bos); bulundu = true; break;
      }
      if (bulundu) break;
    }
    // a2) yolumun son parçası kısa bir şeritse (göbek halkası): ondan sonraki kavşağın girişinde duran araçlar
    if (!onde) {
      const sonP = yol[yol.length - 1];
      if (sonP.l.tip === 'yol' && sonP.l !== L && sonP.l.uzunluk < 45) {
        const ofs2 = sonP.ofset + sonP.l.uzunluk;
        for (const c of sonP.l.cikislar) {
          const cl = D.listeler.get(c);
          if (cl) for (const n of cl) if (n.s - n.uzunluk < 8 && n !== a && gorunur(n)) { const bos = ofs2 + n.s - n.uzunluk; if (bos < menzil) oneAday(n, bos); }
        }
      }
    }
    // b) aynı şeritten başka yöne dönen ama arkası henüz ayrılmamış araçlar (kavşak girişi ortak).
    //    Burnu kardeş bağlantıyı geçip çıkış şeridine varmış uzun aracın dorsesi de sayılır.
    if (L.tip === 'yol') for (const c of L.cikislar) {
      if (c === a.secilen) continue;
      const ayr = a.secilen && a.secilen.ayrilma ? (a.secilen.ayrilma.get(c) || 8) : 8;
      const cl = D.listeler.get(c);
      if (cl) for (const n of cl) if (n.s - n.uzunluk < ayr && gorunur(n)) {
        const bos = kalan + n.s - n.uzunluk;
        if (bos > -1) oneAday(n, bos);
      }
      const cx = D.listeler.get(c.cikis);
      if (cx) for (const n of cx) {
        if (n.s - n.uzunluk >= 0) break;
        if (n.onceki !== c || !gorunur(n)) continue;
        const arka = c.uzunluk + n.s - n.uzunluk;
        if (arka < ayr) { const bos = kalan + arka; if (bos > -1) oneAday(n, bos); }
      }
    }
    // Kavşak içi bağlantıdaysam kardeş bağlantıların başındaki araçlar
    if (L.tip === 'baglanti' && L.ayrilma) {
      for (const c of L.giris.cikislar) {
        if (c === L) continue;
        const ayr = L.ayrilma.get(c) || 8;
        if (a.s > ayr + a.uzunluk) continue;
        const cl = D.listeler.get(c);
        if (cl) for (const n of cl) if (n.s - n.uzunluk < ayr && n.s - n.uzunluk > a.s - 1 && gorunur(n)) {
          const bos = n.s - n.uzunluk - a.s;
          if (!onde || bos < onde.mesafe) onde = olc(n, bos);
        }
        const cx = D.listeler.get(c.cikis);
        if (cx) for (const n of cx) {
          if (n.s - n.uzunluk >= 0) break;
          if (n.onceki !== c || !gorunur(n)) continue;
          const arka = c.uzunluk + n.s - n.uzunluk;
          if (arka < ayr && arka > a.s - 1) { const bos = arka - a.s; if (!onde || bos < onde.mesafe) onde = olc(n, bos); }
        }
      }
    }
    // Birleşme: aynı çıkış şeridine giren başka bağlantıdaki araç benden öndeyse öndeki sayılır
    const birlesen = L.tip === 'baglanti' ? L : (a.secilen && kalan < 60 ? a.secilen : null);
    if (birlesen) {
      const benimKalan = L.tip === 'baglanti' ? L.uzunluk - a.s : kalan + birlesen.uzunluk;
      for (const k of birlesen.catismalar) {
        if (k.tip !== 'birlesme') continue;
        const cl = D.listeler.get(k.diger);
        if (cl) for (const n of cl) {
          const onunKalan = k.diger.uzunluk - n.s;
          if (onunKalan >= benimKalan || !gorunur(n)) continue;
          const bos = benimKalan - onunKalan - n.uzunluk;
          if (!onde || bos < onde.mesafe) onde = olc(n, bos);
        }
      }
    }
    sahne.onde = onde;

    /* ---------- 5) Yan şeritler ---------- */
    const yan = (T) => {
      if (!T) return null;
      const lst = D.listeler.get(T); if (!lst) return { on: null, arka: null };
      const sT = a.s * T.uzunluk / (L.uzunluk || 1);
      let on = null, arka = null;
      for (const n of lst) {
        if (n === a || !gorunur(n)) continue;
        if (n.s - n.uzunluk / 2 >= sT - a.uzunluk / 2) {
          const bos = n.s - n.uzunluk - sT;
          if (bos > menzil) break;
          if (!on || bos < on.mesafe) on = Object.assign(olc(n, bos), { sinyal: n.sinyal });
        } else {
          const bos = sT - a.uzunluk - n.s;
          if (bos < menzil && (!arka || bos < arka.mesafe)) arka = Object.assign(olc(n, bos), { ivme: n.ivme, sinyal: n.sinyal });
        }
      }
      return { on, arka };
    };
    if (L.tip === 'yol') {
      sahne.sol = L.sol ? yan(L.sol) : null;
      sahne.sag = L.sag ? yan(L.sag) : null;
      // Önüme girmek için sinyal veren yan şerit araçları (nezaket için)
      for (const [T, yonu] of [[L.sol, 'sag'], [L.sag, 'sol']]) {
        const y = T === L.sol ? sahne.sol : sahne.sag;
        if (y && y.on && y.on.sinyal === yonu && y.on.mesafe > -2 && y.on.mesafe < 45) sahne.kaynasanlar.push({ mesafe: y.on.mesafe, hiz: y.on.hiz });
      }
      /* ---------- 6) Engeller ve kazalar (aynı yöndeki şeritler) ---------- */
      for (const l of L.kol.seritler) {
        const lst = D.listeler.get(l); if (!lst) continue;
        const sL = a.s * l.uzunluk / (L.uzunluk || 1);
        for (const n of lst) {
          if (!(n.sabit || n.kaza) || n.s <= sL) continue;
          if (!gorunur(n)) continue;
          const bos = n.s - n.uzunluk - sL;
          if (bos < menzil) sahne.engeller.push({ sira: l.sira, mesafe: bos + gor.get(n.id).eD, tip: n.olayTip || (n.sabit ? 'engel' : 'kaza'), id: n.id });
        }
      }
    }

    /* ---------- 7) Kavşakta çatışan trafik ---------- */
    const asilC = a.secilenAsil && sahne.kavsak && sahne.kavsak.cepOtesi ? a.secilenAsil : null;
    const c = asilC ? asilC : L.tip === 'baglanti' ? L : (a.secilen && kalan < 150 ? a.secilen : null);
    if (c) {
      const benimKalan = asilC ? sahne.kavsak.mesafe : L.tip === 'baglanti' ? -a.s : kalan;  // bağlantı başına mesafe (içerideysem negatif)
      for (const k of c.catismalar) {
        const c2 = k.diger;
        const cl = D.listeler.get(c2);
        if (cl) for (const n of cl) {
          if (n.s - n.uzunluk > k.sDiger + 1 || !gorunur(n)) continue;
          // varış: duran/yavaş araç her an hızlanabilir (en erken varışı); çıkış: şimdiki hızıyla (en geç)
          const v = Math.max(n.hiz, 0.5), dist = k.sDiger - n.s;
          sahne.catisanlar.push({
            id: n.id, kutuda: true, varis: Math.max(0, Math.min(dist / v, varisTahmini(dist, n.hiz, n.tip, c2.hiz))), cikis: Math.max(0, (dist + n.uzunluk + 1) / v),
            oncelik: c2.oncelik, hiz: n.hiz, benimS: k.s, benimMesafe: benimKalan + k.s, tip: k.tip,
          });
        }
        // Çatışan bağlantıdan çıkmış ama arkası (dorse) hâlâ noktayı kapatan araçlar
        const cx = D.listeler.get(c2.cikis);
        if (cx) for (const n of cx) {
          if (n.s - n.uzunluk >= 0) break;
          if (n.onceki !== c2 || !gorunur(n)) continue;
          const arka = c2.uzunluk + n.s - n.uzunluk;
          if (arka > k.sDiger + 1) continue;
          sahne.catisanlar.push({ id: n.id, kutuda: true, varis: 0, cikis: (k.sDiger + 1 - arka) / Math.max(n.hiz, 0.5), oncelik: c2.oncelik, hiz: n.hiz, benimS: k.s, benimMesafe: benimKalan + k.s, tip: k.tip });
        }
        // Yaklaşan araçlar: çatışan hareketin giriş şeridi; o şerit bir sola dönüş cebiyse (kısa) cebin
        // gerisindeki yol parçası da (hızla gelen düz trafik cebe girmeden görünmezse kavşağa erken girilir)
        const Lg = c2.giris;
        const parcalar = [[Lg, 0]];
        if (Lg.bas && Lg.bas.ek && Lg.bas.ek.cep) for (const cc of Lg.girisler) { parcalar.push([cc, Lg.uzunluk]); parcalar.push([cc.giris, Lg.uzunluk + cc.uzunluk]); }
        const isik2 = Lg.son.tip === 'isik' ? D.isikDurumu(Lg).durum : null;
        for (const [P, ofs] of parcalar) {
          const gl = D.listeler.get(P); if (!gl) continue;
          let say = 0;
          for (let i = gl.length - 1; i >= 0 && say < 3; i--) {
            const n = gl[i];
            if (n.s > P.uzunluk + 0.5) continue;
            if (P.tip === 'baglanti' && n.serit !== P) continue;
            const dist = (P.uzunluk - n.s) + ofs + k.sDiger;
            if (dist > menzil) break;
            const m = gorunur(n); if (!m) continue;
            say++;
            const niyet = n.sinyal === 'sol' ? 'sol' : n.sinyal === 'sag' ? 'sag' : 'duz';
            if (niyet !== c2.donus && !(c2.donus === 'geri' && niyet === 'sol')) continue;
            const v = Math.max(0, n.hiz + m.eV);
            const durdu = P === Lg && v < 0.5 && (Lg.uzunluk - n.s) < 6;
            sahne.catisanlar.push({
              id: n.id, kutuda: false, varis: varisTahmini(dist + m.eD, v, n.tip, c2.hiz), cikis: varisTahmini(dist + m.eD + n.uzunluk + 1, v, n.tip, c2.hiz),
              oncelik: c2.oncelik, hiz: v, durdu, durmaZamani: n.durmaBaslangic, isik: isik2,
              benimS: k.s, benimMesafe: benimKalan + k.s, tip: k.tip, mesafe: dist + m.eD, cizgiye: (P.uzunluk - n.s) + ofs,
            });
          }
        }
      }
      // DUR kavşağı: diğer yaklaşımlarda çizgide bekleyenler
      const d = c.dugum;
      if (d.tip === 'dur' || (d.tip === 'isik' && D.isikArizali.has(d.id))) {
        for (const kol of d.gelen) {
          if (kol === L.kol || kol === (c.giris && c.giris.kol)) continue;
          for (const l of kol.seritler) {
            const lst = D.listeler.get(l); if (!lst || !lst.length) continue;
            const n = lst[lst.length - 1];
            if (n.s > l.uzunluk + 0.5 || l.uzunluk - n.s > 6 || n.hiz > 0.5 || !gorunur(n)) continue;
            sahne.durBekleyenler.push({ id: n.id, durmaZamani: (n.durmaBaslangic || t) + r.normal(0, 0.3), aci: M.aciFark(a.aci, l.cizgi.sonAci()) });
          }
        }
      }
    }
    // Hive araçları gördüklerini merkeze raporlar (işbirlikli algılama) — saniyede bir
    if (a.bagli && t - (a._sonNesne || -9) >= 1.0) {
      a._sonNesne = t;
      sahne.nesneler = [];
      for (const m of gor.values()) {
        const n = m.n;
        if (n.sabit || m.d > 110) continue;
        const k = m.d > 0 ? (m.d + m.eD) / m.d : 1;
        sahne.nesneler.push({ id: n.id, x: kx + (n.x - kx) * k, y: ky + (n.y - ky) * k, hiz: Math.max(0, n.hiz + m.eV), aci: n.aci, tip: n.tip, kaza: !!n.kaza, uzunluk: n.uzunluk });
      }
    }
    return sahne;
  };

  // Çıkış şeridinin başında ne kadar boş yer görünüyor ve oradaki araç ne hızda (kavşağı tıkamamak için)
  function cikisBoslugu(D, c, gorunur) {
    const lst = D.listeler.get(c.cikis);
    if (lst) for (const n of lst) {
      if (n.s - n.uzunluk > 80) break;
      if (gorunur(n)) return { bosluk: n.s - n.uzunluk, boslukHiz: n.hiz };
    }
    return { bosluk: 999, boslukHiz: 99 };
  }
})(typeof window !== 'undefined' ? window : globalThis);
