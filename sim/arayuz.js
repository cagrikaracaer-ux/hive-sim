/* =====================================================================
   ARAYÜZ — sim/arayuz.js
   Ekran, düğmeler, harita seçimi (rastgele şehir + karakter ya da dosya), olay planı,
   haritaya müdahale, canlı ölçüm ve karşılaştırma.
   ===================================================================== */
(function () {
  'use strict';
  const HS = window.HS;
  const $ = (id) => document.getElementById(id);
  const hataGoster = window.hataGoster || ((m) => console.error(m));
  const kacis = (x) => String(x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  if (typeof HARITA === 'undefined') { hataGoster('harita/sehir.js okunamadı (HARITA bulunamadı).'); return; }
  if (typeof AYARLAR === 'undefined') { hataGoster('ayarlar.js okunamadı (AYARLAR bulunamadı).'); return; }

  const ayar = JSON.parse(JSON.stringify(AYARLAR));
  const rastgeleTohum = () => 1 + Math.floor(Math.random() * 99999);
  // Açılışta her seferinde yeni bir rastgele şehir (adres çubuğunda tohum yoksa)
  ayar.haritaKaynak = 'uret';
  ayar.haritaTohumu = rastgeleTohum();
  ayar.karakter = 50;              // 0 mahalle arası … 100 otoyol ağırlıklı
  try { const k = localStorage.getItem('hiveKarakter'); if (k !== null && !isNaN(+k)) ayar.karakter = Math.max(0, Math.min(100, +k)); } catch (e) { /* depolama kapalı olabilir */ }
  const DOSYA_OLAY = typeof OLAYLAR !== 'undefined' ? OLAYLAR : { plan: [], rastgele: { acik: false } };
  ayar.olaylar = (DOSYA_OLAY.plan || []).map((o, i) => HS.olayNormal(o, i)).filter(Boolean);
  ayar.rastgeleOlay = Object.assign({ acik: false, siklik: 'orta', sureDk: 30 }, DOSYA_OLAY.rastgele || {});
  // Adres çubuğundan: ?harita=1234&karakter=70&tohum=7  (harita=dosya → elle çizilmiş harita)
  try {
    const q = new URLSearchParams(location.search);
    const h = q.get('harita');
    if (h === 'dosya') ayar.haritaKaynak = 'dosya';
    else if (h) { ayar.haritaKaynak = 'uret'; ayar.haritaTohumu = Math.max(1, parseInt(h, 10) || 1); }
    if (q.get('karakter') !== null) ayar.karakter = Math.max(0, Math.min(100, parseInt(q.get('karakter'), 10) || 0));
    if (q.get('tohum')) ayar.tohum = Math.max(1, parseInt(q.get('tohum'), 10) || 1);
  } catch (e) { /* çerçeve içinde adres okunamayabilir */ }

  let D = null, cizer = null, calisiyor = true, hizCarpani = 1, arac = 'incele', karsi = null;
  let harita = HARITA, haritaAnahtar = null, secim = null, olaySayac = 0;
  const tuval = $('tuval');

  const haritaKimligi = () => ayar.haritaKaynak === 'uret' ? `u${ayar.haritaTohumu}:${ayar.karakter}` : 'dosya';
  function haritaHazirla() {
    const anahtar = haritaKimligi();
    if (anahtar === haritaAnahtar) return true;
    try { harita = ayar.haritaKaynak === 'uret' ? HS.haritaUret(ayar.haritaTohumu, ayar.isik, ayar.karakter / 100) : HARITA; }
    catch (e) { hataGoster(e.message); return false; }
    haritaAnahtar = anahtar;
    if (cizer) cizer.sigdir(harita);
    return true;
  }

  function kur() {
    if (!haritaHazirla()) return false;
    try { D = new HS.Dunya(harita, ayar); }
    catch (e) { hataGoster(e.message); console.error(e); return false; }
    if (!cizer) { cizer = new HS.Cizer(tuval); boyutla(); cizer.sigdir(harita); }
    cizer.secili = null;
    $('aracBilgi').innerHTML = 'Haritada bir araca dokun.';
    $('haritaOzet').textContent = ayar.haritaKaynak === 'uret' ? `Şehir #${ayar.haritaTohumu}: ${harita.ozet}` : `${harita.ad} · harita/sehir.js`;
    formuDoldur();
    try {
      const q = new URLSearchParams(location.search);
      if (ayar.haritaKaynak === 'uret') { q.set('harita', ayar.haritaTohumu); q.set('karakter', ayar.karakter); }
      else { q.set('harita', 'dosya'); q.delete('karakter'); }
      q.set('tohum', ayar.tohum);
      history.replaceState(null, '', location.pathname + '?' + q.toString());
    } catch (e) { /* adres değiştirilemiyorsa önemli değil */ }
    return true;
  }

  function boyutla() {
    const r = tuval.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    tuval.width = Math.max(100, r.width * dpr); tuval.height = Math.max(100, r.height * dpr);
  }
  window.addEventListener('resize', () => { if (cizer) boyutla(); });

  /* ---------------- Döngü ---------------- */
  let birikim = 0, sonZaman = performance.now(), sonPanel = 0;
  function dongu(simdi) {
    const dt = Math.min(0.1, (simdi - sonZaman) / 1000); sonZaman = simdi;
    if (D && calisiyor && !karsi) {
      birikim += dt * hizCarpani;
      const adim = D.ayar.fizikAdimi, bas = performance.now();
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
  const saat = (t) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  function tablo(el, satirlar) { el.innerHTML = satirlar.map(([a, b, c]) => `<tr${c ? ` class="${c}"` : ''}><td>${a}</td><td>${b}</td></tr>`).join(''); }

  function paneliGuncelle() {
    const t = D.t;
    $('saat').textContent = saat(t);
    const o = D.olcum.ozet(t, D);
    let hive = 0, bag = 0, ins = 0, tir = 0, kaza = 0;
    for (const a of D.araclar.values()) {
      if (a.kaza) kaza++;
      if (a.tip === 'tir') tir++;
      if (a.surucu === 'hive') hive++; else if (a.surucu === 'insan') ins++; else bag++;
    }
    const aktif = D.olaylar.aktifler();
    tablo($('olcum'), [
      ['Yoldaki araç', `${D.araclar.size} (tır ${tir})`],
      ['Hive / otonom / insan', `${hive} / ${bag} / ${ins}`],
      ['Aktif olay', aktif.length ? aktif.map(x => HS.OLAY_TIPLERI[x.tip].ikon).join(' ') : '—'],
      ['Tamamlanan yolculuk', `${o.tamam} (${f0(o.tamamSaat)}/saat)`],
      ['Ağ ortalama hızı', `${f1(o.ortHiz)} km/s`],
      ['Ort. yolculuk süresi', `${f0(o.ortSure)} sn`],
      ['Durma / yolculuk', o.durmaYolculuk.toFixed(2)],
      ['Enerji oto / tır', `${f1(o.kwhOto)} / ${f0(o.kwhTir)} kWh/100km`],
      ['Çarpışma', `${o.carpisma}${kaza ? ` (yolda ${kaza} kazalı)` : ''}`, o.carpisma ? 'kotu' : ''],
      ['Yakın kaçış (TTC<1,5)', o.yakinKacis],
      ['Kavşakta yakın geçiş (PET<1)', o.kavsakYakin],
      ['Sert fren', o.sertFren],
      ['Kırmızıda geçiş', o.kirmiziIhlal, o.kirmiziIhlal ? 'kotu' : ''],
      ['Kilitlenen / girişte bekleyen', `${o.takilan} / ${D.bekleyen.length}`],
    ]);
    const mi = D.merkez.ist, ag = D.ag2.ist, ky = D.merkez.ky.ist, ts = Math.max(1, t);
    tablo($('merkezTablo'), [
      ['Mod', D.ayar.mod === 'hive' ? (D.rezervasyonModu ? 'Hive, ışıksız rezervasyon' : `Hive %${f0(D.ayar.hiveOrani * 100)}, ışıklı`) : (D.ayar.mod === 'insan' ? 'Merkez yok (insan)' : 'Merkez yok (bağımsız)')],
      ['Bağlı araç', D.merkez.araclar.size],
      ['Telemetri (araç→merkez)', `${f0(mi.telemetri / ts)}/sn`],
      ['Konum mesajı (merkez→araç)', `${f0(mi.konumMesaji / ts)}/sn`],
      ['Yol eşleştirme doğruluğu', mi.eslesmeToplam ? `%${(mi.eslesmeDogru / mi.eslesmeToplam * 100).toFixed(1)}` : '-'],
      ['Rota hesabı / değişen', `${mi.rotaHesap} / ${mi.yenidenRota}`],
      ['Kavşak izni (verilen/iptal)', D.rezervasyonModu ? `${ky.verilen} / ${ky.iptal}` : '-'],
      ['Bildirilen tehlike / kapalı yol / sönük ışık', `${D.merkez.tehlikeler.size} / ${D.merkez.kapaliYollar.size} / ${D.merkez.arizaliIsiklar.size}`],
      ['Ağ gecikmesi / kayıp', `${ag.teslim ? f0(ag.toplamGecikme / ag.teslim * 1000) : '-'} ms / %${ag.gonderilen ? (ag.kaybolan / ag.gonderilen * 100).toFixed(1) : 0}`],
      ['Bant genişliği', `${f0((ag.yukariBayt + ag.asagiBayt) / 1024 / ts)} kB/sn`],
      ['Merkez işlem yükü', `${f1(mi.islemMs / ts)} ms/sn`],
    ]);
    aracPaneli();
    olayListesi();
    $('gunluk').innerHTML = D.gunluk.slice(-14).reverse().map(g => `<div><span>${saat(g.t)}</span> ${kacis(g.metin)}</div>`).join('') || '<div class="soluk">Henüz kayıt yok.</div>';
  }

  function aracPaneli() {
    const a = cizer.secili;
    if (!a) return;
    if (!D.araclar.has(a.id)) { $('aracBilgi').innerHTML = `#${a.id} haritadan çıktı.`; cizer.secili = null; return; }
    const b = a.beyin, S = a.sonSahne || {}, L = a.serit;
    const DN = { sag: 'sağ', sol: 'sol', duz: 'düz', geri: 'geri' };
    const yer = L.tip === 'yol' ? `${kacis(L.yol.ad)} · ${L.sira + 1}/${L.adet}. şerit${a.degisim ? ' (şerit değiştiriyor)' : ''}` : `${kacis(L.dugum.id)} kavşağı içinde (${DN[L.donus]})`;
    const K = S.kavsak;
    const kv = K ? (K.tip === 'giris' ? `Çıkış kapısı ${f0(K.mesafe)} m` : `${({ isik: 'Işıklı', dur: 'DUR', oncelik: 'Öncelikli' })[K.tip]} kavşak ${f0(K.mesafe)} m${K.isik ? ' · ' + K.isik : ''}`) : '—';
    const mk = D.merkez.araclar.get(a.id) || D.nav.araclar.get(a.id);
    const esles = mk && mk.eslesme ? (mk.eslesme.serit.no === a.serit.no ? 'doğru' : 'farklı şerit') : '—';
    const rows = [
      ['Araç', `#${a.id} ${a.tip === 'tir' ? 'Tır' : 'Otomobil'} · ${({ hive: 'Hive (bağlı)', bagimsiz: 'Bağımsız otonom', insan: 'İnsan sürücü' })[a.surucu]}`],
      ['Durum', a.kaza ? '<b class="kotu">KAZA</b>' : kacis(b.durum)],
      ['Hız / okunan limit', `${f0(a.hiz * 3.6)} / ${f0(b.hizLimiti * 3.6)} km/s${a.tip === 'tir' ? ` (tır sınırı ${a.spec.azamiHiz})` : ''}`],
      ['Konum', yer],
      ['Kamerada kavşak', kv],
      ['Seçilen çıkış', b.secim ? DN[b.secim.donus] : '—'],
      ['Rota talimatı', b.manevralar.slice(0, 3).map(m => `${DN[m.donus]} ${f0(m.kalanOdo - b.odometre)} m`).join(' → ') || '—'],
      ['Kavşak izni', b.rez ? `${f1(b.rez.tGiris - D.t)} sn sonra, ${f0(b.rez.vGiris * 3.6)} km/s` : '—'],
      ['Görülen / gizli nesne', `${S.gorunenSay || 0} / ${S.gizliSay || 0}${S.hava ? ` · ${S.hava.tip === 'sis' ? 'sis' : 'yağmur'}` : ''}`],
      ['Merkezin eşleştirmesi', a.bagli ? esles : (mk ? esles + ' (navigasyon)' : '—')],
      ['Varış', kacis(b.hedef.ad)],
      ['Yol / enerji', `${(a.mesafe / 1000).toFixed(2)} km / ${(a.enerjiJ / 3.6e6).toFixed(2)} kWh`],
    ];
    $('aracBilgi').innerHTML = '<table>' + rows.map(([x, y]) => `<tr><td>${x}</td><td>${y}</td></tr>`).join('') + '</table>';
  }

  /* ---------------- Olay planı ---------------- */
  function olayYeri(o) {
    if (o.yol) { const y = D.ag.yollar.get(o.yol); return (y ? y.ad : o.yol) + (o.serit !== undefined && HS.OLAY_TIPLERI[o.tip].yer === 'serit' ? ` · ${({ bir: '1 şerit', iki: '2 şerit', hepsi: 'tüm şeritler' })[o.serit] || (+o.serit + 1) + '. şerit'}` : ''); }
    if (o.dugum) return o.dugum + ' kavşağı';
    if (o.kapi) { const d = D.ag.dugumler.get(o.kapi); return (d ? d.ek.ad || d.id : o.kapi) + ` · +${o.deger}/saat${o.tirli ? ' tır' : ''}`; }
    if (o.tip === 'yogunluk') return `tüm şehir ×${o.deger}`;
    if (o.tip === 'ag') return `paket kaybı %${o.deger}`;
    if (o.x !== undefined) return `x ${f0(o.x)}, y ${f0(o.y)}`;
    return 'tüm şehir';
  }
  function olayListesi() {
    const L = D.olaylar.liste;
    if (!L.length) { $('olayListe').innerHTML = '<div class="soluk" style="font-size:12px">Plan boş. ➕ ile ekle ya da rastgele üret.</div>'; $('olayListe').dataset.imza = ''; return; }
    const imza = L.map(o => o.id + o.durum).join() + '|' + Math.floor(D.t);
    if ($('olayListe').dataset.imza === imza) return;
    $('olayListe').dataset.imza = imza;
    $('olayListe').innerHTML = L.map(o => {
      const T = HS.OLAY_TIPLERI[o.tip];
      const kalan = o.durum === 'aktif' ? ` · ${saat(Math.max(0, o.bas + o.sure - D.t))} kaldı` : o.durum === 'bekliyor' ? ` · ${saat(Math.max(0, o.bas - D.t))} sonra` : ' · bitti';
      return `<div class="olay ${o.durum}"><span>${T.ikon}</span><span class="ad">${kacis(T.ad)} — ${kacis(olayYeri(o))}<br><span class="zaman">${saat(o.bas)}–${saat(o.bas + o.sure)}${kalan}</span></span><button type="button" data-sil="${kacis(o.id)}" title="Sil">✕</button></div>`;
    }).join('');
  }
  $('olayListe').addEventListener('click', (e) => {
    const id = e.target && e.target.dataset ? e.target.dataset.sil : null;
    if (!id) return;
    D.olaylar.sil(id);
    ayar.olaylar = ayar.olaylar.filter(o => o.id !== id);
    $('olayListe').dataset.imza = ''; olayListesi();
  });
  $('planTemizle').addEventListener('click', () => {
    for (const o of D.olaylar.liste.slice()) D.olaylar.sil(o.id);
    ayar.olaylar = []; ayar.rastgeleOlay.acik = false;
    $('olayListe').dataset.imza = ''; olayListesi();
  });
  $('rastUret').addEventListener('click', () => {
    const plan = HS.rastgeleOlayPlani(D.ag, ayar.tohum * 7 + Math.floor(D.t) + (++olaySayac), D.t, 30 * 60, $('fRastSiklik').value);
    for (const o of plan) { o.id = 'r' + Date.now().toString(36) + (olaySayac++); ayar.olaylar.push(o); D.olaylar.ekle(o); }
    $('olayListe').dataset.imza = ''; olayListesi();
    document.body.classList.add('panelAcik');
  });

  // --- Olay ekleme penceresi
  const oTip = $('oTip');
  for (const [k, T] of Object.entries(HS.OLAY_TIPLERI)) { const op = document.createElement('option'); op.value = k; op.textContent = `${T.ikon} ${T.ad}`; oTip.appendChild(op); }
  let oYer = null;
  function olayFormu() {
    const T = HS.OLAY_TIPLERI[oTip.value];
    $('oAciklama').textContent = T.aciklama;
    $('oSure').value = T.sureDk;
    $('oYerSatir').style.display = T.yer ? '' : 'none';
    $('oSeritSatir').style.display = oTip.value === 'kaza' ? '' : 'none';
    $('oDegerSatir').style.display = oTip.value === 'yogunluk' || oTip.value === 'ag' ? '' : 'none';
    $('oTirSatir').style.display = oTip.value === 'yogunluk' ? '' : 'none';
    oYer = null; yerYaz();
  }
  function yerYaz() {
    const tip = oTip.value;
    if (tip === 'yogunluk') {
      $('oDegerAd').textContent = oYer ? 'Ek araç / saat' : 'Talep katsayısı (×)';
      if (!$('oDeger').dataset.elle) $('oDeger').value = oYer ? 900 : 2;
    } else if (tip === 'ag') { $('oDegerAd').textContent = 'Paket kaybı (%)'; if (!$('oDeger').dataset.elle) $('oDeger').value = 100; }
    $('oYer').textContent = oYer ? oYer.ad : (tip === 'yogunluk' ? 'Tüm şehir (kapı seçmezsen)' : 'Seçilmedi');
    $('oUyari').textContent = '';
  }
  oTip.addEventListener('change', () => { $('oDeger').dataset.elle = ''; olayFormu(); });
  $('oDeger').addEventListener('input', () => { $('oDeger').dataset.elle = '1'; });
  const olayAc = () => { $('olayKutu').hidden = false; };
  $('olayEkleBtn').addEventListener('click', () => { olayFormu(); olayAc(); });
  $('olayHizli').addEventListener('click', () => { olayFormu(); olayAc(); });
  $('oIptal').addEventListener('click', () => { $('olayKutu').hidden = true; });
  $('oYerSec').addEventListener('click', () => {
    secim = { tip: HS.OLAY_TIPLERI[oTip.value].yer };
    $('olayKutu').hidden = true; $('secimIpucu').hidden = false;
    document.body.classList.remove('panelAcik');
  });
  $('secimIptal').addEventListener('click', () => { secim = null; $('secimIpucu').hidden = true; olayAc(); });
  $('oYerRast').addEventListener('click', () => {
    const r = Math.random, tip = HS.OLAY_TIPLERI[oTip.value].yer;
    if (tip === 'serit' || tip === 'yol') {
      const yollar = [...D.ag.yollar.values()].filter(y => y.a.tip !== 'giris' && y.b.tip !== 'giris');
      const y = yollar[Math.floor(r() * yollar.length)];
      const yon = y.seritler.AB.length ? 'AB' : 'BA';
      oYer = { yol: y.id, yon, serit: 0, konum: 0.3 + r() * 0.4, ad: `${y.ad} (rastgele)` };
    } else if (tip === 'kavsak') {
      const ds = [...D.ag.dugumler.values()].filter(d => d.tip === 'isik');
      if (ds.length) { const d = ds[Math.floor(r() * ds.length)]; oYer = { dugum: d.id, ad: `${d.id} kavşağı (rastgele)` }; }
    } else if (tip === 'kapi') {
      const ds = D.ag.cikisNoktalari; const d = ds[Math.floor(r() * ds.length)];
      oYer = { kapi: d.id, ad: `${d.ek.ad || d.id} (rastgele)` };
    }
    yerYaz();
  });
  function yerSecildi(p) {
    const tip = secim.tip;
    secim = null; $('secimIpucu').hidden = true;
    const yar = 18 / Math.max(cizer.olcek, 0.25);
    let uyari = '';
    if (tip === 'serit' || tip === 'yol') {
      const b = D.ag.enYakinSerit(p.x, p.y, true, yar);
      if (b) oYer = { yol: b.serit.yol.id, yon: b.serit.yon, serit: b.serit.sira, konum: b.s / b.serit.uzunluk, ad: `${b.serit.yol.ad} · ${b.serit.sira + 1}. şerit` };
      else { oYer = null; uyari = 'Oraya yakın yol bulunamadı, tekrar dene.'; }
    } else if (tip === 'kavsak') {
      let en = null, enM = Math.max(45, yar * 2);
      for (const d of D.ag.dugumler.values()) if (d.tip === 'isik') { const m = Math.hypot(d.x - p.x, d.y - p.y); if (m < enM) { enM = m; en = d; } }
      if (en) oYer = { dugum: en.id, ad: `${en.id} kavşağı` }; else { oYer = null; uyari = 'Yakında ışıklı kavşak yok.'; }
    } else if (tip === 'kapi') {
      let en = null, enM = Math.max(90, yar * 3);
      for (const d of D.ag.cikisNoktalari) { const m = Math.hypot(d.x - p.x, d.y - p.y); if (m < enM) { enM = m; en = d; } }
      oYer = en ? { kapi: en.id, ad: en.ek.ad || en.id } : null;
    }
    yerYaz(); $('oUyari').textContent = uyari;
    olayAc();
  }
  $('oEkle').addEventListener('click', () => {
    const tip = oTip.value, T = HS.OLAY_TIPLERI[tip];
    if ((T.yer === 'serit' || T.yer === 'yol' || T.yer === 'kavsak') && !oYer) { $('oUyari').textContent = 'Önce yer seç (haritada ya da rastgele).'; return; }
    const o = { id: 'k' + Date.now().toString(36) + (++olaySayac), tip, bas: Math.round(D.t + (+$('oZaman').value) * 60), sure: Math.max(15, (+$('oSure').value || T.sureDk) * 60) };
    if (oYer) { for (const k of ['yol', 'yon', 'konum', 'dugum', 'kapi']) if (oYer[k] !== undefined) o[k] = oYer[k]; }
    if (T.yer === 'serit') o.serit = tip === 'kaza' ? $('oSerit').value : (oYer ? oYer.serit : 0);
    if (tip === 'yogunluk') { o.deger = +$('oDeger').value || (o.kapi ? 900 : 2); o.tirli = $('oTir').checked; }
    if (tip === 'ag') o.deger = Math.min(100, Math.max(1, +$('oDeger').value || 100));
    const n = HS.olayNormal(o, 0);
    ayar.olaylar.push(n);
    D.olaylar.ekle(n);
    $('olayKutu').hidden = true;
    $('olayListe').dataset.imza = ''; olayListesi();
  });

  /* ---------------- Ayar formu ---------------- */
  function formuDoldur() {
    $('fHarita').value = ayar.haritaKaynak; $('fKarakter').value = ayar.karakter; karakterYaz();
    $('fMod').value = ayar.mod;
    $('fOran').value = Math.round(ayar.hiveOrani * 100); $('fOranD').textContent = `%${Math.round(ayar.hiveOrani * 100)}`;
    $('fDiger').value = ayar.bagliOlmayanlar;
    $('fKavsak').value = ayar.kavsakYonetimi;
    $('fTalep').value = ayar.talep; $('fTalepD').textContent = ayar.talep;
    $('fTir').value = Math.round(ayar.tirOrani * 100); $('fTirD').textContent = `%${Math.round(ayar.tirOrani * 100)}`;
    $('fGecikme').value = ayar.ag.gecikmeMs; $('fGecikmeD').textContent = `${ayar.ag.gecikmeMs} ms`;
    $('fKayip').value = Math.round(ayar.ag.kayipOrani * 100); $('fKayipD').textContent = `%${Math.round(ayar.ag.kayipOrani * 100)}`;
    $('fTohum').value = ayar.tohum;
    alanlar();
  }
  function alanlar() {
    const h = $('fMod').value === 'hive';
    document.querySelectorAll('.sadeceHive').forEach(e => { e.style.display = h ? '' : 'none'; });
    document.querySelectorAll('.sadeceUret').forEach(e => { e.style.display = $('fHarita').value === 'uret' ? '' : 'none'; });
    const uyari = h && $('fKavsak').value === 'rezervasyon' && +$('fOran').value < 100;
    $('fUyari').textContent = uyari ? 'Işıksız rezervasyon yalnızca %100 hive iken çalışır; bu ayarla ışıklar açık kalır.' : '';
  }
  for (const [id, gost, fmt] of [['fOran', 'fOranD', v => `%${v}`], ['fTalep', 'fTalepD', v => v], ['fTir', 'fTirD', v => `%${v}`], ['fGecikme', 'fGecikmeD', v => `${v} ms`], ['fKayip', 'fKayipD', v => `%${v}`]]) {
    $(id).addEventListener('input', () => { $(gost).textContent = fmt($(id).value); alanlar(); });
  }
  for (const id of ['fMod', 'fKavsak']) $(id).addEventListener('change', alanlar);
  // Şehir: seçim, karakter sürgüsü ve zar anında uygulanır (tohum sorulmaz)
  function karakterYaz() {
    const v = +$('fKarakter').value;
    $('fKarakterD').textContent = v < 20 ? 'mahalle arası' : v < 45 ? 'mahalle ağırlıklı' : v < 60 ? 'karışık' : v < 85 ? 'otoyol ağırlıklı' : 'otoyol şehri';
  }
  $('fKarakter').addEventListener('input', karakterYaz);
  $('fKarakter').addEventListener('change', () => {
    try { localStorage.setItem('hiveKarakter', $('fKarakter').value); } catch (e) { /* önemli değil */ }
    $('fHarita').value = 'uret'; alanlar(); uygula();
  });
  $('fHarita').addEventListener('change', () => { alanlar(); uygula(); });
  $('zar').addEventListener('click', () => { const eski = haritaKimligi(); $('fHarita').value = 'uret'; ayar.haritaTohumu = rastgeleTohum(); alanlar(); uygula(eski); });
  function uygula(eskiHarita) {
    if (typeof eskiHarita !== 'string') eskiHarita = haritaKimligi();
    ayar.haritaKaynak = $('fHarita').value; ayar.karakter = +$('fKarakter').value;
    ayar.mod = $('fMod').value; ayar.hiveOrani = +$('fOran').value / 100; ayar.bagliOlmayanlar = $('fDiger').value;
    ayar.kavsakYonetimi = $('fKavsak').value; ayar.talep = +$('fTalep').value; ayar.tirOrani = +$('fTir').value / 100;
    ayar.ag.gecikmeMs = +$('fGecikme').value; ayar.ag.kayipOrani = +$('fKayip').value / 100; ayar.tohum = +$('fTohum').value || 1;
    // Harita değişince yol ve kavşak adları değişir: o haritaya bağlı planlı olaylar düşer
    let dusen = 0;
    if (eskiHarita !== haritaKimligi()) {
      const once = ayar.olaylar.length;
      ayar.olaylar = ayar.olaylar.filter(o => !(o.yol || o.dugum || o.kapi));
      dusen = once - ayar.olaylar.length;
    }
    if (kur() && dusen) D._gunluk(`Harita değişti: yere bağlı ${dusen} olay plandan çıkarıldı`);
  }
  $('uygula').addEventListener('click', uygula);

  /* ---------------- Üst düğmeler ---------------- */
  $('oynat').addEventListener('click', () => { calisiyor = !calisiyor; $('oynat').textContent = calisiyor ? '⏸' : '▶'; });
  document.querySelectorAll('[data-hiz]').forEach(b => b.addEventListener('click', () => {
    hizCarpani = +b.dataset.hiz;
    document.querySelectorAll('[data-hiz]').forEach(x => x.classList.toggle('secili', x === b));
  }));
  $('sifirla').addEventListener('click', () => kur());
  $('panelBtn').addEventListener('click', () => document.body.classList.toggle('panelAcik'));
  $('sigdir').addEventListener('click', () => cizer.sigdir(harita));

  /* ---------------- Araç çubuğu (anlık müdahale) ---------------- */
  document.querySelectorAll('[data-arac]').forEach(b => b.addEventListener('click', () => {
    arac = b.dataset.arac;
    document.querySelectorAll('[data-arac]').forEach(x => x.classList.toggle('secili', x === b));
  }));
  $('agKes').addEventListener('click', () => { const acik = $('agKes').classList.toggle('secili'); D.agKesintisi(acik); });
  $('baglantilar').addEventListener('click', () => { cizer.baglantiGoster = $('baglantilar').classList.toggle('secili'); });

  function dokun(px, py) {
    const p = cizer.ekranaDunya(px, py);
    if (secim) { yerSecildi(p); return; }
    if (arac === 'incele') {
      const a = D.aracBul(p.x, p.y, 14 / Math.max(cizer.olcek, 0.3));
      cizer.secili = a || null;
      if (a) { aracPaneli(); document.body.classList.add('panelAcik'); }
      else $('aracBilgi').innerHTML = 'Haritada bir araca dokun.';
    } else if (arac === 'engel') {
      const e = D.engelKoy(p.x, p.y);
      if (!e) for (const x of D.engeller.values()) if (!x.olayTip && Math.hypot(x.x - p.x, x.y - p.y) < 6) { D.engelKaldir(x.id); break; }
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
  tuval.addEventListener('pointerup', (e) => {
    if (surukle && !surukle.oynadi && imlecler.size === 1) dokun(e.offsetX * dpr(), e.offsetY * dpr());
    imlecler.delete(e.pointerId);
    if (imlecler.size < 2) pinch = null;
    if (!imlecler.size) surukle = null;
  });
  tuval.addEventListener('pointercancel', (e) => { imlecler.delete(e.pointerId); surukle = null; pinch = null; });
  tuval.addEventListener('wheel', (e) => { e.preventDefault(); cizer.yakinlas(e.offsetX * dpr(), e.offsetY * dpr(), e.deltaY < 0 ? 1.15 : 1 / 1.15); }, { passive: false });

  /* ---------------- Karşılaştırma ---------------- */
  $('karsilastirBtn').addEventListener('click', () => { $('karsilastirma').hidden = false; });
  $('kKapat').addEventListener('click', () => { karsi = null; $('karsilastirma').hidden = true; });
  $('kBaslat').addEventListener('click', () => {
    const sure = +$('kSure').value * 60;
    const temel = JSON.parse(JSON.stringify(ayar));
    temel.tohum = +$('kTohum').value || temel.tohum;
    if (!$('kOlay').checked) { temel.olaylar = []; temel.rastgeleOlay = { acik: false }; }
    const secilen = HS.SENARYOLAR.filter(s => $('ks_' + s.kod).checked);
    if (!secilen.length) return;
    karsi = new HS.Karsilastirma(harita, temel, secilen, sure, ayar.karsilastirma.isinmaSn);
    $('kSonuc').innerHTML = ''; $('kYorum').innerHTML = ''; $('kBaslat').disabled = true;
    const olayNotu = $('kOlay').checked && temel.olaylar.length ? ` · ${temel.olaylar.length} olay` : '';
    const adim = () => {
      if (!karsi) { $('kBaslat').disabled = false; return; }
      const i = karsi.adimla(45);
      $('kCubuk').style.width = (i * 100).toFixed(1) + '%';
      const aktifS = karsi.senaryolar[Math.min(karsi.i, karsi.senaryolar.length - 1)];
      $('kDurum').textContent = karsi.bitti ? `Bitti. ${harita.ad}${olayNotu}` : `${aktifS.ad} koşuluyor… %${(i * 100).toFixed(0)}${olayNotu}`;
      if (karsi.sonuclar.length) sonucTablosu(karsi.sonuclar);
      if (karsi.bitti) { $('kBaslat').disabled = false; $('kYorum').innerHTML = HS.karsilastirmaYorumu(karsi.sonuclar).map(s => `<li>${kacis(s)}</li>`).join(''); window._sonKarsilastirma = karsi.sonuclar; return; }
      setTimeout(adim, 0);
    };
    adim();
  });
  function sonucTablosu(S) {
    const O = HS.KARSILASTIRMA_OLCULERI;
    let h = '<div style="overflow-x:auto"><table class="karsi"><tr><th>Ölçüt</th>' + S.map(s => `<th>${kacis(s.ad)}</th>`).join('') + '</tr>';
    for (const [k, ad, birim, yon, ond] of O) {
      const degerler = S.map(s => s.ozet[k]);
      const en = yon === 'az' ? Math.min(...degerler) : Math.max(...degerler);
      h += `<tr><td>${ad}${birim ? ` <span class="soluk">${birim}</span>` : ''}</td>` + degerler.map(v => `<td class="${S.length > 1 && v === en ? 'eniyi' : ''}">${isFinite(v) ? v.toFixed(ond) : '-'}</td>`).join('') + '</tr>';
    }
    $('kSonuc').innerHTML = h + '</table></div>';
  }
  function sonucMetni(sep) {
    const S = window._sonKarsilastirma; if (!S) return null;
    const O = HS.KARSILASTIRMA_OLCULERI;
    return [['Ölçüt', ...S.map(s => s.ad)], ...O.map(([k, ad, b, y, ond]) => [ad, ...S.map(s => (isFinite(s.ozet[k]) ? s.ozet[k].toFixed(ond) : '-'))])].map(r => r.join(sep)).join('\n');
  }
  $('kIndir').addEventListener('click', () => {
    const csv = sonucMetni(','); if (!csv) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' }));
    a.download = 'hive-karsilastirma.csv'; a.click();
  });
  $('kKopyala').addEventListener('click', async () => {
    const m = sonucMetni('\t'); if (!m) return;
    try { await navigator.clipboard.writeText(`${harita.ad}\n${m}\n\n${HS.karsilastirmaYorumu(window._sonKarsilastirma).join('\n')}`); $('kDurum').textContent = 'Tablo panoya kopyalandı.'; }
    catch (e) { $('kDurum').textContent = 'Kopyalanamadı; tabloyu seçip elle kopyalayabilirsin.'; }
  });
  HS.SENARYOLAR.forEach(s => {
    const l = document.createElement('label');
    l.innerHTML = `<input type="checkbox" id="ks_${s.kod}" checked> ${kacis(s.ad)}`;
    $('kSenaryolar').appendChild(l);
  });

  // Konsoldan inceleme ve testler için: HIVE.dunya(), HIVE.cizer()
  window.HIVE = { dunya: () => D, cizer: () => cizer, ayar: () => ayar };
  if (kur()) requestAnimationFrame(dongu);
})();
