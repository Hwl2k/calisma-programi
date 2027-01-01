/* Harita, işaretler, rota çizgileri ve konum */
const ISTANBUL = [29.01, 41.043];
const koyuMu = () => AYAR.tema === 'koyu' || (AYAR.tema === 'oto' && matchMedia('(prefers-color-scheme: dark)').matches);
const RENKLER = [['Tema', ''], ['Mavi', '#2f6fe0'], ['Yeşil', '#23a35a'], ['Mor', '#7a5af0'], ['Turuncu', '#ef7d0a']];
const $ = s => document.querySelector(s);
document.documentElement.dataset.tema = koyuMu() ? 'koyu' : 'acik';
const stil = () => waltStili(koyuMu(), AYAR.trafik && TT, RENKLER[AYAR.renk] && RENKLER[AYAR.renk][1]);

const harita = new maplibregl.Map({
  container: 'harita', style: stil(), center: oku('son', ISTANBUL), zoom: 14.5, minZoom: 3, maxPitch: 65, pixelRatio: Math.min(devicePixelRatio, 2), attributionControl: false, fadeDuration: 150, dragRotate: true
});
harita.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');
// Kaynak bilgisi açık başlar, birkaç saniye sonra düğmeye küçülür.
setTimeout(() => { const a = $('.maplibregl-ctrl-attrib'); if (a) { a.classList.remove('maplibregl-compact-show'); a.removeAttribute('open'); } }, 6000);

/* --- Simgeler: 24×24 tuvalde çizgiler; "f" ile işaretli parçalar doludur --- */
const SIMGE = {
  ara: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>', kapat: '<path d="m6 6 12 12M18 6 6 18"/>', geri: '<path d="M20 12H4.5M11 5l-7 7 7 7"/>', ileri: '<path d="M4 12h15.5M13 5l7 7-7 7"/>', asagi: '<path d="m6 9.5 6 6 6-6"/>',
  ayar: '<path d="M3.5 6.5h11M19 6.5h1.5M3.5 12H6M10.5 12h10M3.5 17.5h9M17 17.5h3.5"/><circle cx="16.8" cy="6.5" r="2.2"/><circle cx="8.2" cy="12" r="2.2"/><circle cx="14.8" cy="17.5" r="2.2"/>',
  ev: '<path class="f" d="M12 3.2 2.8 11.3l1.3 1.4 1.4-1.2V19A1.5 1.5 0 0 0 7 20.5h3.2v-5.7h3.6v5.7H17a1.5 1.5 0 0 0 1.5-1.5v-7.5l1.4 1.2 1.3-1.4-3.2-2.8V5h-2.2v1.6Z"/>',
  is: '<path class="f" d="M8 6.5V5.8A2.3 2.3 0 0 1 10.3 3.5h3.4A2.3 2.3 0 0 1 16 5.8v.7h3a2 2 0 0 1 2 2v3.3H3V8.5a2 2 0 0 1 2-2Zm2 0h4v-.6a.4.4 0 0 0-.4-.4h-3.2a.4.4 0 0 0-.4.4ZM3 13.3h7v1.2a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1v-1.2h7v5.2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
  park: '<path stroke-width="3" d="M8 20V4.5h5a4.6 4.6 0 0 1 0 9.2H8"/>', arti: '<path stroke-width="5" stroke-linecap="butt" d="M12 4v16M4 12h16"/>', eksi: '<path stroke-width="3" d="M6 12h12"/>', ekle: '<path stroke-width="2.4" d="M12 5v14M5 12h14"/>',
  ilac: '<path class="f" fill-rule="evenodd" d="M9 6V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V6h3.5a2 2 0 0 1 2 2v10.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Zm1.8 0h2.4V4.8h-2.4Zm-.1 4v2.2H8.5v2.6h2.2V17h2.6v-2.2h2.2v-2.6h-2.2V10Z"/>',
  yakit: '<path class="f" fill-rule="evenodd" d="M4 5.5A2 2 0 0 1 6 3.5h6a2 2 0 0 1 2 2v14h1v1.5H3v-1.5h1Zm2.3.5v4h5.4V6Z"/><path d="M14.5 12.5h1.2a1.3 1.3 0 0 1 1.3 1.3v2.4a1.6 1.6 0 0 0 3.2 0V9l-3-3"/>',
  sarj: '<path class="f" d="M13.5 2.5 5 13.7h5.8L10 21.5l8.8-11.5h-5.9Z"/>', yemek: '<path stroke-width="2.2" d="M7.5 11.5v9M4.5 3.5V8a3 3 0 0 0 6 0V3.5M7.5 3.5V9M17 20.5v-17c-2.5 1.2-3.5 4-3.5 7.5 0 1.5.8 2.5 3.5 2.5"/>',
  kahve: '<path class="f" d="M4 7h13v6.5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5Z"/><path d="M17 8.5h1a2.7 2.7 0 0 1 0 5.4h-1.3M5 21h11"/>', sepet: '<path class="f" d="M6 6h15l-1.8 8.5H7.7Z"/><path d="M2.5 3.5h2.3l2.7 13h11"/><circle class="f" cx="9" cy="20" r="1.7"/><circle class="f" cx="17" cy="20" r="1.7"/>',
  kart: '<path class="f" d="M4.5 5h15a2 2 0 0 1 2 2v1.5h-19V7a2 2 0 0 1 2-2Zm-2 6h19v6a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2Z"/>', yatak: '<path stroke-width="2.2" d="M3 5v14M3 16.5h18V19M21 16v-2.5a3 3 0 0 0-3-3h-7v5"/><circle class="f" cx="7" cy="12" r="2"/>',
  muze: '<path class="f" d="M12 3 3 7.8V9.5h18V7.8ZM3.5 18.5h17V21h-17Z"/><path stroke-width="2.2" d="M6.5 11v6M12 11v6M17.5 11v6"/>', agac: '<path class="f" d="M12 2.5a6.5 6.5 0 0 1 4.8 10.8A4.5 4.5 0 0 1 13.2 16v5h-2.4v-5a4.5 4.5 0 0 1-3.6-2.7A6.5 6.5 0 0 1 12 2.5Z"/>',
  kitap: '<path class="f" d="M3 5c3-1 6-.8 8.2.8v13.7C9 18 6 17.8 3 18.7Zm18 0c-3-1-6-.8-8.2.8v13.7C15 18 18 17.8 21 18.7Z"/>', ucak: '<path class="f" d="M12 2.5c-.9 0-1.5 1-1.5 2.5v4L3 13.7v2l7.5-2.2v4.3L8 19.7V21l4-1 4 1v-1.3l-2.5-1.9v-4.3L21 15.7v-2L13.5 9V5c0-1.5-.6-2.5-1.5-2.5Z"/>',
  tren: '<path class="f" fill-rule="evenodd" d="M8 2.5h8a3 3 0 0 1 3 3V15a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V5.5a3 3 0 0 1 3-3ZM7 6.5V11h10V6.5Zm2 6.7a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6Zm6 0a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6Z"/><path d="m8.5 18.5-2 3M15.5 18.5l2 3"/>',
  otobus: '<path class="f" fill-rule="evenodd" d="M7 3h10a3 3 0 0 1 3 3v12h-1.5v2h-3v-2h-7v2h-3v-2H4V6a3 3 0 0 1 3-3ZM6 6.5V12h12V6.5Zm2 7.2a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4Zm8 0a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4Z"/>',
  vapur: '<path class="f" d="M8 4h8v3h3v5l2 1-2.5 5h-13L3 13l2-1V7h3Z"/><path d="M3 21c1.5 0 1.5-1 3-1s1.5 1 3 1 1.5-1 3-1 1.5 1 3 1 1.5-1 3-1 1.5 1 3 1"/>', film: '<path class="f" fill-rule="evenodd" d="M4 4h16v16H4Zm2 2v2h2V6Zm10 0v2h2V6ZM6 11v2h2v-2Zm10 0v2h2v-2ZM6 16v2h2v-2Zm10 0v2h2v-2Z"/>',
  araba: '<path class="f" fill-rule="evenodd" d="M6.7 4.5h10.6a2 2 0 0 1 1.9 1.4l1.3 4.3A3 3 0 0 1 21.5 12.5V19a1 1 0 0 1-1 1H19a1 1 0 0 1-1-1v-1.5H6V19a1 1 0 0 1-1 1H3.5a1 1 0 0 1-1-1v-6.5a3 3 0 0 1 1-2.3l1.3-4.3a2 2 0 0 1 1.9-1.4ZM7 6.5l-1 3.3h12l-1-3.3Zm-.7 5.8a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8Zm11.4 0a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8Z"/>',
  yaya: '<circle class="f" cx="13" cy="4" r="2.1"/><path stroke-width="2.3" d="m8.5 21 2.8-6.5L9.8 11l1-4 3.2 2.3L15 12h3M12 14.5l2.5 2.5.5 4M10.8 7 7.5 9.5 7 12.5"/>', bisiklet: '<circle cx="6" cy="16" r="3.7"/><circle cx="18" cy="16" r="3.7"/><path d="M6 16 9.5 9h5.3l3.2 7M9.5 9l3 7H6M14.8 9 14 6.3h2.3M8 9h3"/>',
  konum: '<path class="f" d="M20.8 3.2 3.3 10.5c-.9.4-.8 1.6.1 1.8l6.8 1.5 1.5 6.8c.2.9 1.4 1 1.8.1Z"/>', ortala: '<circle cx="12" cy="12" r="6.5"/><path d="M12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5"/>',
  saat: '<path d="M4 12a8 8 0 1 0 2.6-5.9L4 8.5M4 4v4.5h4.5M12 7.5V12l3 2"/>', igne: '<circle class="f" cx="12" cy="6.5" r="4"/><path d="M12 10v11"/>', yildiz: '<path class="f" d="m12 2.8 2.8 6 6.5.8-4.8 4.5 1.3 6.5L12 17.3l-5.8 3.3 1.3-6.5L2.7 9.6l6.5-.8Z"/>', yildizbos: '<path d="m12 3.5 2.6 5.6 6 .7-4.5 4.2 1.2 6-5.3-3-5.3 3 1.2-6-4.5-4.2 6-.7Z"/>',
  oynat: '<path class="f" d="M7 4v16l13-8Z"/>', paylas: '<path d="M12 15V3.5M8 7l4-4 4 4M7 10.5H5.5V20h13v-9.5H17"/>', liste: '<path d="M8.5 6h12M8.5 12h12M8.5 18h12M4 6h.01M4 12h.01M4 18h.01" stroke-width="2.2"/>', kaldir: '<path d="M4.5 6.5h15M9 6.5v-2h6v2M6.5 6.5l.8 13.5h9.4l.8-13.5"/>',
  sesli: '<path class="f" d="M3 9.5v5h3.5L12 19V5L6.5 9.5Z"/><path d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>', sessiz: '<path class="f" d="M3 9.5v5h3.5L12 19V5L6.5 9.5Z"/><path d="m16 9.5 5 5M21 9.5l-5 5"/>', bildir: '<path class="f" fill-rule="evenodd" d="M5.5 3h13a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H13l-5 4.5V17H5.5a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Zm5.4 3 .3 5h1.6l.3-5ZM12 12.3a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4Z"/>',
  hepsi: '<circle cx="5.5" cy="18.5" r="2.5"/><circle class="f" cx="18.5" cy="5.5" r="2.5"/><path d="M8 18.5h6.5a3.5 3.5 0 0 0 0-7h-5a3 3 0 0 1 0-6H16"/>', bitis: '<path class="f" d="M5 3h1.8v1.2h12L16.5 9l2.3 4.8h-12V21H5Z"/>', tamam: '<path stroke-width="2.8" d="m5 12.5 4.7 4.7L19 7.5"/>',
  kaza: '<path class="f" fill-rule="evenodd" d="M12 3a1.8 1.8 0 0 1 1.6 1l7.7 14a1.8 1.8 0 0 1-1.6 2.7H4.3A1.8 1.8 0 0 1 2.7 18l7.7-14A1.8 1.8 0 0 1 12 3Zm-1.1 5.5.3 5.5h1.6l.3-5.5ZM12 15.3a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4Z"/>', polis: '<path class="f" d="M12 2.5 20 5.3V12c0 4.7-3.3 8-8 9.5C7.3 20 4 16.7 4 12V5.3Z"/>',
  radar: '<path class="f" fill-rule="evenodd" d="M8.5 4.5h7L17 7h2.5a2 2 0 0 1 2 2v8.5a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2H7Zm3.5 4.3a4.2 4.2 0 1 0 0 8.4 4.2 4.2 0 0 0 0-8.4Zm0 2a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4Z"/>', calisma: '<path class="f" d="M10.5 3h3l1.3 4H9.2ZM8.5 9h7l1.3 4H7.2ZM6.5 15h11l1.2 4H21v2H3v-2h2.3Z"/>', tehlike: '<path stroke-width="3.5" d="M12 4.5v9"/><circle class="f" cx="12" cy="19" r="2.2"/>'
};
SIMGE.kapali = SIMGE.eksi; SIMGE.trafik = SIMGE.araba; SIMGE.metro = SIMGE.tramvay = SIMGE.tren;
const sim = (ad, b = 22) => '<svg viewBox="0 0 24 24" width="' + b + '" height="' + b + '" aria-hidden="true">' + SIMGE[ad] + '</svg>';

/** Haritadaki yerlerin gri simgeleri; ilk gerektiğinde çizilir. */
harita.on('styleimagemissing', e => {
  const ad = /^walt-(.+)/.exec(e.id); if (!ad || harita.hasImage(e.id)) return;
  const t = document.createElement('canvas'), c = t.getContext('2d'), k = koyuMu(), s = SIMGE[YER_SIMGESI[ad[1]]];
  t.width = t.height = 44;
  c.beginPath(); c.arc(22, 22, 20, 0, 7); c.fillStyle = k ? '#737373' : '#858585'; c.fill(); c.lineWidth = 3; c.strokeStyle = k ? '#bdbdbd' : '#fff'; c.stroke();
  if (s) {
    c.translate(10.5, 10.5); c.scale(23 / 24, 23 / 24); c.fillStyle = c.strokeStyle = '#fff'; c.lineCap = c.lineJoin = 'round';
    (s.match(/<[^>]+>/g) || []).forEach(x => {
      const o = n => (new RegExp(' ' + n + '="([^"]*)"').exec(x) || [])[1];
      const y = new Path2D(o('d') || undefined); if (o('r')) y.arc(+o('cx'), +o('cy'), +o('r'), 0, 7);
      if (o('class')) c.fill(y, o('fill-rule') || 'nonzero'); else { c.lineWidth = +(o('stroke-width') || 2); c.stroke(y); }
    });
  }
  harita.addImage(e.id, c.getImageData(0, 0, 44, 44), { pixelRatio: 2 });
});

/* --- Araç --- */
const ARACLAR = { beyaz: '#fff', kirmizi: '#e5483a', mavi: '#2f6fe0', koyu: '#333842', ok: '' };
const aracCiz = (ad, h) => ad === 'ok'
  ? '<svg viewBox="0 0 60 60" width="' + h * .8 + '" height="' + h * .8 + '"><circle cx="30" cy="30" r="28" fill="#000"/><circle cx="30" cy="30" r="22" fill="#fff"/><path d="M30 16 40.5 41 30 36l-10.5 5Z" fill="#000"/></svg>'
  : '<svg viewBox="0 0 44 84" width="' + h * 44 / 84 + '" height="' + h + '"><rect x="1" y="17" width="42" height="9" rx="3" fill="#14161a"/><path d="M8 12Q9 3 22 3T36 12L37 72Q37 81 22 81T7 72Z" fill="' + ARACLAR[ad] + '" stroke="' + (ad === 'koyu' ? 'rgba(255,255,255,.35)' : 'rgba(0,0,0,.28)') + '"/><path d="M11 27Q22 22 33 27L30.5 37h-17ZM13 62h18l2 8Q22 74 11 70ZM10.5 32l2 7v18l-2 6ZM33.5 32l-2 7v18l2 6Z" fill="#14161a"/></svg>';

/* --- Rota çizgileri --- */
const H = { rotalar: [], secili: 0, igneler: [], balonlar: [], uyarilar: [], ben: null, toplu: null, parca: null };
const cizgi = (k, o) => ({ type: 'Feature', properties: o || {}, geometry: { type: 'LineString', coordinates: k } });
function kaynak(ad, f) { const k = harita.getSource(ad); if (k) k.setData({ type: 'FeatureCollection', features: f || [] }); }
const sikisiklar = (r, s) => r.sikisik.filter(x => r.c[x.son] > s).map(x => cizgi(dilim(r, Math.max(s, r.c[x.ilk]), r.c[x.son]), { duzey: x.duzey })).filter(f => f.geometry.coordinates.length > 1);
/** Yola çıkmadan önce: seçili rota, diğerleri ve toplu taşıma */
function rotaCiz() {
  H.parca = null;
  const r = H.rotalar[H.secili], yaya = r && r.kip === 'yaya';
  kaynak('diger', H.rotalar.filter(x => x !== r).map(x => cizgi(x.cizgi, { n: H.rotalar.indexOf(x) })));
  kaynak('yakin'); kaynak('uzak', r && !yaya ? [cizgi(r.cizgi)] : []);
  kaynak('sikisik', r ? sikisiklar(r, 0) : []);
  const t = H.toplu ? H.toplu.parca : [];
  kaynak('toplu', t.filter(l => l.tur !== 'yaya').map(l => cizgi(l.cizgi, { renk: l.renk })));
  kaynak('adim', yaya ? [cizgi(r.cizgi)] : t.filter(l => l.tur === 'yaya').map(l => cizgi(l.cizgi)));
}
/** Sürüşte geçilen yol silinir. Uzun rotanın tamamı her seferinde yeniden çizilmesin diye yalnızca yakın parça güncellenir. */
function rotaKirp(r, s) {
  const yakin = r.kip === 'yaya' ? 'adim' : 'yakin';
  if (!H.parca || H.parca.r !== r || s > H.parca.son - 250 && H.parca.son < r.boy) {
    H.parca = { r, son: Math.min(r.boy, s + 1500), sikisik: -1e9 };
    const u = dilim(r, H.parca.son, r.boy);
    kaynak('diger'); kaynak('toplu'); kaynak('uzak', u.length && r.kip !== 'yaya' ? [cizgi(u)] : []);
    if (r.kip === 'yaya') { H.parca.son = r.boy; kaynak('yakin'); } else kaynak('adim');
  }
  const d = dilim(r, s, H.parca.son);
  kaynak(yakin, d.length ? [cizgi(d)] : []);
  if (r.sikisik.length && s - H.parca.sikisik > 15) { H.parca.sikisik = s; kaynak('sikisik', sikisiklar(r, s)); }
}
function stilKur() {
  document.documentElement.dataset.tema = koyuMu() ? 'koyu' : 'acik';
  $('meta[name=theme-color]').content = koyuMu() ? '#1b1b1b' : '#ffffff';
  harita.setStyle(stil(), { diff: false });
}
harita.on('style.load', () => { if (window.Nav && Nav.r) { H.parca = null; rotaKirp(Nav.r, Nav.s); } else rotaCiz(); });
setInterval(() => { if (!document.hidden && harita.getSource('traffic') && harita.refreshTiles) harita.refreshTiles('traffic'); }, 120000);

/* --- İşaretler --- */
function isaret(html, sinif, k, o = {}, tikla) {
  const e = document.createElement(tikla ? 'button' : 'div'); e.className = sinif; e.innerHTML = html;
  if (o.ad) e.setAttribute('aria-label', o.ad);
  if (tikla) e.addEventListener('click', x => { x.stopPropagation(); tikla(); });
  return new maplibregl.Marker(Object.assign({ element: e }, o)).setLngLat(k).addTo(harita);
}
const temizle = ad => { H[ad].forEach(m => m.remove()); H[ad] = []; };
/** Seçilen yer: gövdesi yere inen iğne */
function igne(y, simge) { temizle('igneler'); if (y) H.igneler = [isaret('<i>' + (simge ? sim(simge) : '<b></b>') + '</i>', 'igne', y.k, { anchor: 'bottom', ad: y.ad })]; }
/** Arama sonuçları */
function sonucIgneleri(l, simge, sec) { temizle('igneler'); H.igneler = l.map(y => isaret(sim(simge, 17), 'nokta', y.k, { ad: y.ad }, () => sec(y))); }
function balonlar(sec) {
  temizle('balonlar');
  H.rotalar.forEach((r, n) => {
    // Balon, öbür rotalardan en uzak yerinde durur.
    let en = [-1, .5];
    if (H.rotalar.length > 1) for (let t = .2; t < .81; t += .1) { const k = nokta(r, r.boy * t), u = Math.min(...H.rotalar.filter(x => x !== r).map(x => oturt(x, k).uzak)); if (u > en[0]) en = [u, t]; }
    H.balonlar.push(isaret(dk(r.sure), 'balon' + (n === H.secili ? ' sec' : ''), nokta(r, r.boy * en[1]), { anchor: 'bottom-left', ad: dk(r.sure) }, () => sec(n)));
  });
}
const UYARI = { kaza: ['Kaza', 'kirmizi'], polis: ['Polis', 'mavi'], radar: ['Radar', 'mor'], calisma: ['Yol çalışması', 'turuncu'], kapali: ['Yol kapalı', 'kirmizi'], trafik: ['Trafik', 'turuncu'], tehlike: ['Tehlike', 'turuncu'] };
function uyariIgneleri(l) { temizle('uyarilar'); H.uyarilar = l.map(u => isaret(sim(u.tur, 18), 'uyari ' + UYARI[u.tur][1], u.k, { ad: UYARI[u.tur][0] })); }

/* --- Kamera --- */
const panelBoyu = () => { const p = $('#panel'); return p.classList.contains('tam') ? innerHeight * .5 : (parseFloat(p.style.height) || p.offsetHeight) + 8; };
/** iPad gibi geniş ekranda panel solda durur, harita sağda kalır. */
const genisMi = () => innerWidth >= 760;
const bosluk = alt => genisMi() ? { top: 0, bottom: 0, left: 420, right: 0 } : { top: document.body.classList.contains('surus') ? 130 : 60, bottom: Math.min(innerHeight - 260, alt || panelBoyu()), left: 0, right: 0 };
function sigdir(noktalar, alt) {
  const b = new maplibregl.LngLatBounds(), p = bosluk(alt);
  noktalar.forEach(k => b.extend(k));
  harita.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
  harita.fitBounds(b, { padding: { top: p.top + 60, left: p.left + 50, right: 76, bottom: p.bottom + 40 }, maxZoom: 16, duration: 800, pitch: 0, bearing: 0 });
}
const git = (k, z, alt) => harita.easeTo({ center: k, zoom: z || Math.max(harita.getZoom(), 15), duration: 700, padding: bosluk(alt) });

/* --- Konum --- */
const Konum = {
  k: oku('konum', null), canli: false, izle: null, dinle: null, kapali: false,
  basla(goster) {
    if (!navigator.geolocation) { Konum.kapali = true; return Konum.haber(); }
    if (Konum.izle != null) navigator.geolocation.clearWatch(Konum.izle);
    let ilk = true;
    Konum.izle = navigator.geolocation.watchPosition(p => {
      const c = p.coords, k = [c.longitude, c.latitude], once = Konum.son, t = p.timestamp / 1000;
      // Bazı telefonlar hız vermez; art arda iki ölçümden çıkarılır.
      let hiz = c.speed, yonu = c.heading;
      if (hiz == null && once && t > once.t) { hiz = mesafe(once.k, k) / (t - once.t); if (hiz > 1.5 && yonu == null) yonu = yon(once.k, k); }
      Konum.son = { k, t, hata: c.accuracy || 0, hiz, yon: hiz > 1 && !isNaN(yonu) ? yonu : null };
      Konum.k = k; Konum.canli = true; Konum.kapali = false; Konum.nokta();
      if (ilk) { ilk = false; yaz('konum', k); if (goster) git(k); Konum.haber(); }
      if (Konum.dinle) Konum.dinle(Konum.son);
    }, h => { if (h.code === 1) { Konum.kapali = true; Konum.canli = false; } if (ilk) { Konum.haber(); if (goster) bildir(h.code === 1 ? 'Konum izni kapalı. Ayarlar → Gizlilik → Konum Servisleri → Safari’den açabilirsin.' : 'Konum bulunamadı, açık alanda yeniden dene.'); } },
    { enableHighAccuracy: true, maximumAge: 1000, timeout: 20000 });
  },
  haber() { document.dispatchEvent(new Event('konum')); },
  nokta() {
    if (!Konum.k || (window.Nav && Nav.r)) { if (H.ben) { H.ben.remove(); H.ben = null; } return; }
    if (!H.ben) H.ben = isaret('<i></i>', 'ben', Konum.k, { ad: 'Konumun', rotationAlignment: 'map' });
    H.ben.setLngLat(Konum.k);
    const y = Konum.son && Konum.son.yon;
    H.ben.getElement().classList.toggle('yonlu', y != null); if (y != null) H.ben.setRotation(y);
  }
};
