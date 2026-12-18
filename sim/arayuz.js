/* =====================================================================
   ARAYÜZ — sim/arayuz.js
   Ekran, düğmeler, haritaya müdahale, canlı ölçüm ve karşılaştırma.
   ===================================================================== */
(function () {
  'use strict';
  const HS = window.HS;
  const $ = (id) => document.getElementById(id);
  const hataGoster = window.hataGoster || ((m) => alert(m));

  if (typeof HARITA === 'undefined') { hataGoster('harita/sehir.js okunamadı (HARITA bulunamadı).'); return; }
  if (typeof AYARLAR === 'undefined') { hataGoster('ayarlar.js okunamadı (AYARLAR bulunamadı).'); return; }

  const ayar = JSON.parse(JSON.stringify(AYARLAR));
  let D = null, cizer = null, calisiyor = true, hizCarpani = 1, arac = 'incele', karsi = null;
  const tuval = $('tuval');

  function kur() {
    try { D = new HS.Dunya(HARITA, ayar); }
    catch (e) { hataGoster(e.message); console.error(e); return false; }
    if (!cizer) { cizer = new HS.Cizer(tuval); boyutla(); cizer.sigdir(HARITA); }
    cizer.secili = null;
    $('aracBilgi').innerHTML = 'Haritada bir araca dokun.';
    formuDoldur();
    return true;
  }

  function boyutla() {
    const r = tuval.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    tuval.width = Math.max(100, r.width * dpr); tuval.height = Math.max(100, r.height * dpr);
  }
  window.addEventListener('resize', () => { if (!cizer) return; boyutla(); });

  /* ---------------- Döngü ---------------- */
  let birikim = 0, sonZaman = performance.now(), sonPanel = 0;
  function dongu(simdi) {
    const dt = Math.min(0.1, (simdi - sonZaman) / 1000); sonZaman = simdi;
    if (D && calisiyor && !karsi) {
      birikim += dt * hizCarpani;
      const adim = D.ayar.fizikAdimi;
      const bas = performance.now();
      while (birikim >= adim) {
        D.adim(); birikim -= adim;
        if (performance.now() - bas > 40) { birikim = 0; break; }   // yavaş cihazda donmasın
      }
    }
    if (D && cizer) cizer.ciz(D);
    if (D && simdi - sonPanel > 400) { sonPanel = simdi; paneliGuncelle(); }
    requestAnimationFrame(dongu);
  }

  /* ---------------- Panel ---------------- */
  const f1 = (x) => (isFinite(x) ? x.toFixed(1) : '-'), f0 = (x) => (isFinite(x) ? x.toFixed(0) : '-');
  function tablo(el, satirlar) {
    el.innerHTML = satirlar.map(([a, b, c]) => `<tr${c ? ` class="${c}"` : ''}><td>${a}</td><td>${b}</td></tr>`).join('');
  }
  function paneliGuncelle() {
    const t = D.t;
    $('saat').textContent = `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
    const o = D.olcum.ozet(t, D);
    let hive = 0, bag = 0, ins = 0, tir = 0, kaza = 0;
    for (const a of D.araclar.values()) {
      if (a.kaza) kaza++;
      if (a.tip === 'tir') tir++;
      if (a.surucu === 'hive') hive++; else if (a.surucu === 'insan') ins++; else bag++;
    }
    tablo($('olcum'), [
      ['Yoldaki araç', `${D.araclar.size} (tır ${tir})`],
      ['Hive / otonom / insan', `${hive} / ${bag} / ${ins}`],
      ['Tamamlanan yolculuk', `${o.tamam} (${f0(o.tamamSaat)}/saat)`],
      ['Ort. yolculuk süresi', `${f0(o.ortSure)} sn`],
      ['Gecikme oranı', `${o.gecikmeOrani ? o.gecikmeOrani.toFixed(2) : '-'}×`],
      ['Ortalama hız', `${f1(o.ortHiz)} km/s`],
      ['Durma / yolculuk', o.durmaYolculuk.toFixed(2)],
      ['Enerji oto / tır', `${f1(o.kwhOto)} / ${f0(o.kwhTir)} kWh/100km`],
      ['Çarpışma', `${o.carpisma}${kaza ? ` (yolda ${kaza} kazalı)` : ''}`, o.carpisma ? 'kotu' : ''],
      ['Yakın kaçış (TTC<1,5)', o.yakinKacis],
      ['Kavşakta yakın geçiş (PET<1)', o.kavsakYakin],
      ['Sert fren', o.sertFren],
      ['Kırmızıda geçiş', o.kirmiziIhlal, o.kirmiziIhlal ? 'kotu' : ''],
      ['Kilitlenen', o.takilan],
      ['Girişte bekleyen', D.bekleyen.length],
    ]);
    const mi = D.merkez.ist, ag = D.ag2.ist, ky = D.merkez.ky.ist;
    const ts = Math.max(1, t);
    tablo($('merkezTablo'), [
      ['Mod', D.ayar.mod === 'hive' ? (D.rezervasyonModu ? 'Hive, ışıksız rezervasyon' : `Hive %${f0(D.ayar.hiveOrani * 100)}, ışıklı`) : (D.ayar.mod === 'insan' ? 'Merkez yok (insan)' : 'Merkez yok (bağımsız)')],
      ['Bağlı araç', D.merkez.araclar.size],
      ['Telemetri (araç→merkez)', `${f0(mi.telemetri / ts)}/sn`],
      ['Konum mesajı (merkez→araç)', `${f0(mi.konumMesaji / ts)}/sn`],
      ['Yol eşleştirme doğruluğu', mi.eslesmeToplam ? `%${(mi.eslesmeDogru / mi.eslesmeToplam * 100).toFixed(1)}` : '-'],
      ['Rota hesabı / değişen', `${mi.rotaHesap} / ${mi.yenidenRota}`],
      ['Kavşak izni (verilen/iptal)', D.rezervasyonModu ? `${ky.verilen} / ${ky.iptal}` : '-'],
      ['Öğrenilen tehlike / kapalı yol', `${D.merkez.tehlikeler.size} / ${D.merkez.kapaliYollar.size}`],
      ['Ağ gecikmesi / kayıp', `${ag.teslim ? f0(ag.toplamGecikme / ag.teslim * 1000) : '-'} ms / %${ag.gonderilen ? (ag.kaybolan / ag.gonderilen * 100).toFixed(1) : 0}`],
      ['Bant genişliği', `${f0((ag.yukariBayt + ag.asagiBayt) / 1024 / ts)} kB/sn`],
      ['Merkez işlem yükü', `${f1(mi.islemMs / ts)} ms/sn`],
    ]);
    aracPaneli();
    $('gunluk').innerHTML = D.gunluk.slice(-14).reverse().map(g => `<div><span>${f0(g.t)} sn</span> ${g.metin}</div>`).join('') || '<div class="soluk">Henüz olay yok.</div>';
  }

  function aracPaneli() {
    const a = cizer.secili;
    if (!a) return;
    if (!D.araclar.has(a.id)) { $('aracBilgi').innerHTML = `#${a.id} haritadan çıktı.`; cizer.secili = null; return; }
    const b = a.beyin, S = a.sonSahne || {};
    const L = a.serit;
    const yer = L.tip === 'yol' ? `${L.yol.ad} · ${L.sira + 1}/${L.adet}. şerit${a.degisim ? ' (şerit değiştiriyor)' : ''}` : `${L.dugum.id} kavşağı içinde (${L.donus})`;
    const K = S.kavsak;
    const kv = K ? (K.tip === 'giris' ? `Çıkış kapısı ${f0(K.mesafe)} m` : `${({ isik: 'Işıklı', dur: 'DUR', oncelik: 'Öncelikli' })[K.tip]} kavşak ${f0(K.mesafe)} m${K.isik ? ' · ' + K.isik : ''}`) : '—';
    const mk = D.merkez.araclar.get(a.id) || D.nav.araclar.get(a.id);
    const esles = mk && mk.eslesme ? (mk.eslesme.serit.no === a.serit.no ? 'doğru' : 'farklı şerit') : '—';
    const rez = b.rez ? `${f1(b.rez.tGiris - D.t)} sn sonra, ${f0(b.rez.vGiris * 3.6)} km/s` : '—';
    const man = b.manevralar.slice(0, 3).map(m => `${({ sag: 'sağ', sol: 'sol', duz: 'düz', geri: 'geri' })[m.donus]} ${f0(m.kalanOdo - b.odometre)} m`).join(' → ') || '—';
    const rows = [
      ['Araç', `#${a.id} ${a.tip === 'tir' ? 'Tır' : 'Otomobil'} · ${({ hive: 'Hive (bağlı)', bagimsiz: 'Bağımsız otonom', insan: 'İnsan sürücü' })[a.surucu]}`],
      ['Durum', a.kaza ? '<b class="kotu">KAZA</b>' : b.durum],
      ['Hız / okunan limit', `${f0(a.hiz * 3.6)} / ${f0(b.hizLimiti * 3.6)} km/s${a.tip === 'tir' ? ` (tır sınırı ${a.spec.azamiHiz})` : ''}`],
      ['Konum', yer],
      ['Kamerada kavşak', kv],
      ['Seçilen çıkış', b.secim ? `${({ sag: 'sağ', sol: 'sol', duz: 'düz', geri: 'geri' })[b.secim.donus]}` : '—'],
      ['Rota talimatı', man],
      ['Kavşak izni', rez],
      ['Görülen / gizli nesne', `${S.gorunenSay || 0} / ${S.gizliSay || 0}`],
      ['Merkezin eşleştirmesi', a.bagli ? esles : (mk ? esles + ' (navigasyon)' : '—')],
      ['Varış', b.hedef.ad],
      ['Yol / enerji', `${(a.mesafe / 1000).toFixed(2)} km / ${(a.enerjiJ / 3.6e6).toFixed(2)} kWh`],
    ];
    $('aracBilgi').innerHTML = '<table>' + rows.map(([x, y]) => `<tr><td>${x}</td><td>${y}</td></tr>`).join('') + '</table>';
  }

  /* ---------------- Ayar formu ---------------- */
  function formuDoldur() {
    $('fMod').value = ayar.mod;
    $('fOran').value = Math.round(ayar.hiveOrani * 100); $('fOranD').textContent = `%${Math.round(ayar.hiveOrani * 100)}`;
    $('fDiger').value = ayar.bagliOlmayanlar;
    $('fKavsak').value = ayar.kavsakYonetimi;
    $('fTalep').value = ayar.talep; $('fTalepD').textContent = ayar.talep;
    $('fTir').value = Math.round(ayar.tirOrani * 100); $('fTirD').textContent = `%${Math.round(ayar.tirOrani * 100)}`;
    $('fGecikme').value = ayar.ag.gecikmeMs; $('fGecikmeD').textContent = `${ayar.ag.gecikmeMs} ms`;
    $('fKayip').value = Math.round(ayar.ag.kayipOrani * 100); $('fKayipD').textContent = `%${Math.round(ayar.ag.kayipOrani * 100)}`;
    $('fTohum').value = ayar.tohum;
    hiveAlanlari();
  }
  function hiveAlanlari() {
    const h = $('fMod').value === 'hive';
    document.querySelectorAll('.sadeceHive').forEach(e => { e.style.display = h ? '' : 'none'; });
    const uyari = h && $('fKavsak').value === 'rezervasyon' && +$('fOran').value < 100;
    $('fUyari').textContent = uyari ? 'Işıksız rezervasyon yalnızca %100 hive iken çalışır; bu ayarla ışıklar açık kalır.' : '';
  }
  for (const [id, gost, fmt] of [['fOran', 'fOranD', v => `%${v}`], ['fTalep', 'fTalepD', v => v], ['fTir', 'fTirD', v => `%${v}`], ['fGecikme', 'fGecikmeD', v => `${v} ms`], ['fKayip', 'fKayipD', v => `%${v}`]]) {
    $(id).addEventListener('input', () => { $(gost).textContent = fmt($(id).value); hiveAlanlari(); });
  }
  $('fMod').addEventListener('change', hiveAlanlari);
  $('fKavsak').addEventListener('change', hiveAlanlari);
  $('uygula').addEventListener('click', () => {
    ayar.mod = $('fMod').value; ayar.hiveOrani = +$('fOran').value / 100; ayar.bagliOlmayanlar = $('fDiger').value;
    ayar.kavsakYonetimi = $('fKavsak').value; ayar.talep = +$('fTalep').value; ayar.tirOrani = +$('fTir').value / 100;
    ayar.ag.gecikmeMs = +$('fGecikme').value; ayar.ag.kayipOrani = +$('fKayip').value / 100; ayar.tohum = +$('fTohum').value || 1;
    kur();
  });

  /* ---------------- Üst düğmeler ---------------- */
  $('oynat').addEventListener('click', () => { calisiyor = !calisiyor; $('oynat').textContent = calisiyor ? '⏸' : '▶'; });
  document.querySelectorAll('[data-hiz]').forEach(b => b.addEventListener('click', () => {
    hizCarpani = +b.dataset.hiz;
    document.querySelectorAll('[data-hiz]').forEach(x => x.classList.toggle('secili', x === b));
  }));
  $('sifirla').addEventListener('click', () => kur());
  $('panelBtn').addEventListener('click', () => document.body.classList.toggle('panelAcik'));
  $('sigdir').addEventListener('click', () => cizer.sigdir(HARITA));

  /* ---------------- Araç çubuğu (müdahale) ---------------- */
  document.querySelectorAll('[data-arac]').forEach(b => b.addEventListener('click', () => {
    arac = b.dataset.arac;
    document.querySelectorAll('[data-arac]').forEach(x => x.classList.toggle('secili', x === b));
  }));
  $('agKes').addEventListener('click', () => {
    const acik = $('agKes').classList.toggle('secili');
    D.agKesintisi(acik);
  });
  $('baglantilar').addEventListener('click', () => { cizer.baglantiGoster = $('baglantilar').classList.toggle('secili'); });

  function dokun(px, py) {
    const p = cizer.ekranaDunya(px, py);
    if (arac === 'incele') {
      const a = D.aracBul(p.x, p.y, 14 / Math.max(cizer.olcek, 0.3));
      cizer.secili = a || null;
      if (a) { aracPaneli(); document.body.classList.add('panelAcik'); }
      else $('aracBilgi').innerHTML = 'Haritada bir araca dokun.';
    } else if (arac === 'engel') {
      const e = D.engelKoy(p.x, p.y);
      if (!e) {
        // engelin üstüne dokunulduysa kaldır
        for (const x of D.engeller.values()) if (Math.hypot(x.x - p.x, x.y - p.y) < 6) { D.engelKaldir(x.id); break; }
      }
    } else if (arac === 'kapat') D.yolKapatAc(p.x, p.y);
    else if (arac === 'kaza') D.kazaYap(p.x, p.y);
    paneliGuncelle();
  }

  /* ---------------- Kaydır / yakınlaştır (fare + dokunmatik) ---------------- */
  const imlecler = new Map();
  let surukle = null, pinch = null;
  const dpr = () => window.devicePixelRatio || 1;
  tuval.addEventListener('pointerdown', (e) => {
    tuval.setPointerCapture(e.pointerId);
    imlecler.set(e.pointerId, { x: e.offsetX * dpr(), y: e.offsetY * dpr() });
    if (imlecler.size === 1) surukle = { x: e.offsetX * dpr(), y: e.offsetY * dpr(), bx: e.offsetX * dpr(), by: e.offsetY * dpr(), oynadi: false };
    else if (imlecler.size === 2) { const [a, b] = [...imlecler.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) }; surukle = null; }
  });
  tuval.addEventListener('pointermove', (e) => {
    if (!imlecler.has(e.pointerId)) return;
    const x = e.offsetX * dpr(), y = e.offsetY * dpr();
    imlecler.set(e.pointerId, { x, y });
    if (pinch && imlecler.size === 2) {
      const [a, b] = [...imlecler.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      cizer.yakinlas((a.x + b.x) / 2, (a.y + b.y) / 2, d / pinch.d); pinch.d = d;
    } else if (surukle) {
      cizer.kaydir(x - surukle.x, y - surukle.y); surukle.x = x; surukle.y = y;
      if (Math.hypot(x - surukle.bx, y - surukle.by) > 6) surukle.oynadi = true;
    }
  });
  const birak = (e) => {
    if (surukle && !surukle.oynadi && imlecler.size === 1) dokun(e.offsetX * dpr(), e.offsetY * dpr());
    imlecler.delete(e.pointerId);
    if (imlecler.size < 2) pinch = null;
    if (!imlecler.size) surukle = null;
  };
  tuval.addEventListener('pointerup', birak);
  tuval.addEventListener('pointercancel', (e) => { imlecler.delete(e.pointerId); surukle = null; pinch = null; });
  tuval.addEventListener('wheel', (e) => { e.preventDefault(); cizer.yakinlas(e.offsetX * dpr(), e.offsetY * dpr(), e.deltaY < 0 ? 1.15 : 1 / 1.15); }, { passive: false });

  /* ---------------- Karşılaştırma ---------------- */
  $('karsilastirBtn').addEventListener('click', () => { $('karsilastirma').hidden = false; });
  $('kKapat').addEventListener('click', () => { karsi = null; $('karsilastirma').hidden = true; });
  $('kBaslat').addEventListener('click', () => {
    const sure = +$('kSure').value * 60;
    const temel = JSON.parse(JSON.stringify(ayar));
    temel.tohum = +$('kTohum').value || temel.tohum;
    const secilen = HS.SENARYOLAR.filter(s => $('ks_' + s.kod).checked);
    if (!secilen.length) return;
    karsi = new HS.Karsilastirma(HARITA, temel, secilen, sure, ayar.karsilastirma.isinmaSn);
    $('kSonuc').innerHTML = ''; $('kYorum').innerHTML = ''; $('kBaslat').disabled = true;
    const adim = () => {
      if (!karsi) { $('kBaslat').disabled = false; return; }
      const i = karsi.adimla(45);
      $('kCubuk').style.width = (i * 100).toFixed(1) + '%';
      const aktif = karsi.senaryolar[Math.min(karsi.i, karsi.senaryolar.length - 1)];
      $('kDurum').textContent = karsi.bitti ? 'Bitti.' : `${aktif.ad} koşuluyor… %${(i * 100).toFixed(0)}`;
      if (karsi.sonuclar.length) sonucTablosu(karsi.sonuclar);
      if (karsi.bitti) { $('kBaslat').disabled = false; $('kYorum').innerHTML = HS.karsilastirmaYorumu(karsi.sonuclar).map(s => `<li>${s}</li>`).join(''); window._sonKarsilastirma = karsi.sonuclar; return; }
      setTimeout(adim, 0);
    };
    adim();
  });
  function sonucTablosu(S) {
    const O = HS.KARSILASTIRMA_OLCULERI;
    let h = '<table class="karsi"><tr><th>Ölçüt</th>' + S.map(s => `<th>${s.ad}</th>`).join('') + '</tr>';
    for (const [k, ad, birim, yon, ond] of O) {
      const degerler = S.map(s => s.ozet[k]);
      const en = yon === 'az' ? Math.min(...degerler) : Math.max(...degerler);
      h += `<tr><td>${ad}${birim ? ` <span class="soluk">${birim}</span>` : ''}</td>` + degerler.map(v => `<td class="${S.length > 1 && v === en ? 'eniyi' : ''}">${isFinite(v) ? v.toFixed(ond) : '-'}</td>`).join('') + '</tr>';
    }
    $('kSonuc').innerHTML = h + '</table>';
  }
  $('kIndir').addEventListener('click', () => {
    const S = window._sonKarsilastirma; if (!S) return;
    const O = HS.KARSILASTIRMA_OLCULERI;
    const satirlar = [['olcut', ...S.map(s => s.ad)], ...O.map(([k, ad]) => [ad, ...S.map(s => s.ozet[k])])];
    const csv = satirlar.map(r => r.map(x => `"${String(x).replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' }));
    a.download = 'hive-karsilastirma.csv'; a.click();
  });
  $('kKopyala').addEventListener('click', async () => {
    const S = window._sonKarsilastirma; if (!S) return;
    const O = HS.KARSILASTIRMA_OLCULERI;
    const metin = [['Ölçüt', ...S.map(s => s.ad)].join('\t'), ...O.map(([k, ad, b, y, ond]) => [ad, ...S.map(s => (isFinite(s.ozet[k]) ? s.ozet[k].toFixed(ond) : '-'))].join('\t'))].join('\n')
      + '\n\n' + HS.karsilastirmaYorumu(S).join('\n');
    try { await navigator.clipboard.writeText(metin); $('kDurum').textContent = 'Tablo panoya kopyalandı.'; }
    catch (e) { $('kDurum').textContent = 'Kopyalanamadı; tabloyu seçip elle kopyalayabilirsin.'; }
  });
  HS.SENARYOLAR.forEach(s => {
    const l = document.createElement('label');
    l.innerHTML = `<input type="checkbox" id="ks_${s.kod}" checked> ${s.ad}`;
    $('kSenaryolar').appendChild(l);
  });

  if (kur()) requestAnimationFrame(dongu);
})();
