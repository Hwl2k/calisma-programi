/* Harita, rota çizgileri, canlı trafik ve navigasyon kamerası */
const ISTANBUL = [29.0100, 41.0430];
const oku = (k, y) => { try { return JSON.parse(localStorage.getItem('enlem-' + k)) || y; } catch (e) { return y; } };
const yaz = (k, v) => { try { localStorage.setItem('enlem-' + k, JSON.stringify(v)); } catch (e) {} };
const AYAR = Object.assign({ tema: 'koyu', trafik: true, ses: true }, oku('ayar', {}));
const koyuMu = () => AYAR.tema === 'koyu' || (AYAR.tema === 'oto' && matchMedia('(prefers-color-scheme: dark)').matches);
const stilAdresi = () => 'https://tiles.openfreemap.org/styles/' + (koyuMu() ? 'dark' : 'liberty');
document.documentElement.dataset.tema = koyuMu() ? 'koyu' : 'acik';

const harita = new maplibregl.Map({
  container: 'harita', style: stilAdresi(), center: oku('son', ISTANBUL), zoom: 12.5, pixelRatio: Math.min(devicePixelRatio, 2), maxPitch: 65, attributionControl: false, fadeDuration: 150
});
harita.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: TT ? '© TomTom' : '' }), 'bottom-left');

const H = { rotalar: [], secili: 0, s: 0, igneler: [], ben: null };
const BOS = { type: 'FeatureCollection', features: [] };
const cizgi = (k, o) => ({ type: 'Feature', properties: o || {}, geometry: { type: 'LineString', coordinates: k } });

function trafikKatmani() {
  if (harita.getLayer('trafik')) harita.removeLayer('trafik');
  if (harita.getSource('trafik')) harita.removeSource('trafik');
  if (!TT || !AYAR.trafik) return;
  harita.addSource('trafik', { type: 'vector', maxzoom: 20, tiles: [TTK + '/traffic/map/4/tile/flow/relative/{z}/{x}/{y}.pbf?key=' + TT] });
  const koyu = koyuMu();
  harita.addLayer({
    id: 'trafik', type: 'line', source: 'trafik', 'source-layer': 'Traffic flow', layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': ['step', ['coalesce', ['get', 'traffic_level'], 1], koyu ? '#ff5a4e' : '#c81e2b', .35, koyu ? '#ffb02e' : '#e8890c', .75, koyu ? '#2f9e6e' : '#3dbb83'],
      'line-width': ['interpolate', ['linear'], ['zoom'], 8, 1, 12, 2.2, 16, 5], 'line-opacity': .9
    }
  }, harita.getLayer('rota-kenar') ? 'rota-kenar' : undefined);
}

/** Hazır koyu harita simsiyahtır; yollar seçilsin diye arayüzle aynı siyah ve grilere çekilir. */
function geceRengi(katmanlar) {
  const dolgu = { water: '#1a2029', park: '#161a17', landcover: '#151816', landuse: '#141415', building: '#1d1d1f', transportation: '#2a2a2d' };
  katmanlar.forEach(l => {
    const k = l['source-layer'];
    if (l.type === 'background') harita.setPaintProperty(l.id, 'background-color', '#111112');
    else if (l.type === 'fill' && dolgu[k]) harita.setPaintProperty(l.id, 'fill-color', dolgu[k]);
    else if (l.type === 'line' && k === 'transportation') harita.setPaintProperty(l.id, 'line-color', /motorway|trunk|major|primary/.test(l.id) ? '#4d4d52' : '#2e2e31');
    else if (l.type === 'line' && k === 'waterway') harita.setPaintProperty(l.id, 'line-color', '#1a2029');
    else if (l.type === 'symbol') { harita.setPaintProperty(l.id, 'text-color', '#a9a9ae'); harita.setPaintProperty(l.id, 'text-halo-color', '#111112'); }
  });
}

/** Stil her yüklendiğinde (açılış, tema değişimi) kendi katmanlarımız yeniden eklenir. */
harita.on('style.load', () => {
  const katmanlar = harita.getStyle().layers, yazilar = katmanlar.filter(l => l.type === 'symbol');
  if (koyuMu()) geceRengi(katmanlar);
  yazilar.forEach(l => {
    if (JSON.stringify((l.layout || {})['text-field'] || '').indexOf('name') > 0)
      harita.setLayoutProperty(l.id, 'text-field', ['coalesce', ['get', 'name:tr'], ['get', 'name:latin'], ['get', 'name']]);
  });
  // Rota bütün yolların (köprüler dahil) üstünde, yazıların altında durur.
  const sonYol = katmanlar.map(l => l.type).lastIndexOf('line');
  const alt = (katmanlar.find((l, i) => i > sonYol && l.type === 'symbol') || {}).id;
  harita.addSource('rota', { type: 'geojson', data: BOS });
  const w = x => ['interpolate', ['linear'], ['zoom'], 9, x * .55, 16, x], on = { 'line-cap': 'round', 'line-join': 'round' };
  [
    ['diger-kenar', 'diger', koyuMu() ? '#2a3140' : '#7386a8', 10], ['diger', 'diger', koyuMu() ? '#59657d' : '#a3b4d1', 7],
    ['rota-kenar', 'secili', koyuMu() ? '#17367e' : '#1546b0', 14], ['rota-ic', 'secili', koyuMu() ? '#5e97ff' : '#2468f2', 10],
    ['rota-orta', 'orta', koyuMu() ? '#ffb02e' : '#e8890c', 7], ['rota-agir', 'agir', koyuMu() ? '#ff5a4e' : '#c81e2b', 7]
  ].forEach(k => harita.addLayer({ id: k[0], type: 'line', source: 'rota', filter: ['==', ['get', 'tur'], k[1]], layout: on, paint: { 'line-color': k[2], 'line-width': w(k[3]) } }, alt));
  trafikKatmani();
  rotaCiz();
});
setInterval(() => { if (!document.hidden && harita.isStyleLoaded()) trafikKatmani(); }, 120000);

function rotaCiz() {
  const kaynak = harita.getSource('rota');
  if (!kaynak) return;
  const f = [];
  H.rotalar.forEach((r, n) => {
    if (n !== H.secili) return f.push(cizgi(r.cizgi, { tur: 'diger', n: n }));
    const i = parca(r, H.s), bas = nokta(r, H.s), kalan = [bas].concat(r.cizgi.slice(i + 1));
    if (kalan.length > 1) f.push(cizgi(kalan, { tur: 'secili', n: n }));
    r.sikisik.forEach(x => {
      if (x.son <= i) return;
      const k = x.ilk > i ? r.cizgi.slice(x.ilk, x.son + 1) : [bas].concat(r.cizgi.slice(i + 1, x.son + 1));
      if (k.length > 1) f.push(cizgi(k, { tur: x.agir ? 'agir' : 'orta', n: n }));
    });
  });
  kaynak.setData({ type: 'FeatureCollection', features: f });
}

function igneEl() {
  const d = document.createElement('div'); d.className = 'igne';
  d.innerHTML = '<svg viewBox="0 0 38 48" width="38" height="48"><path d="M19 47C13 38 2 30 2 18.500a17 17 0 0 1 34 0C36 30 25 38 19 47Z" fill="currentColor" stroke="#fff" stroke-width="2.500"/><circle cx="19" cy="18.500" r="6" fill="#fff"/></svg>';
  return d;
}
/** Yerleri iğneyle gösterir; önceki iğneler kalkar. */
function igneler(yerler, sec) {
  H.igneler.forEach(m => m.remove());
  H.igneler = yerler.map(y => {
    const el = igneEl();
    if (sec) el.addEventListener('click', e => { e.stopPropagation(); sec(y); });
    return new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(y.k).addTo(harita);
  });
}
const bosluk = () => ({ top: 100, left: 46, right: 70, bottom: document.getElementById('panel').offsetHeight + 36 });
function sigdir(noktalar) {
  const b = new maplibregl.LngLatBounds();
  noktalar.forEach(k => b.extend(k));
  harita.fitBounds(b, { padding: bosluk(), maxZoom: 15.5, duration: 700, pitch: 0, bearing: 0 });
}
const git = (k, z) => harita.easeTo({ center: k, zoom: z || Math.max(harita.getZoom(), 15), duration: 700, offset: [0, -document.getElementById('panel').offsetHeight / 2] });

/* --- Konum --- */
const Konum = {
  k: oku('konum', null), canli: false, izle: null, dinle: null,
  basla(goster) {
    if (!navigator.geolocation) return Konum.hata(goster);
    if (Konum.izle != null) navigator.geolocation.clearWatch(Konum.izle);
    let ilk = true;
    Konum.izle = navigator.geolocation.watchPosition(p => {
      Konum.k = [p.coords.longitude, p.coords.latitude]; Konum.canli = true;
      Konum.nokta();
      if (ilk) { ilk = false; yaz('konum', Konum.k); if (goster) git(Konum.k); document.dispatchEvent(new Event('konum')); }
      if (Konum.dinle) Konum.dinle(p.coords);
    }, () => { if (ilk) Konum.hata(goster); }, { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 });
  },
  hata(goster) { if (goster) bildir('Konum açılamadı. Haritada bulunduğun yere basılı tutup "Buradayım" de.'); },
  elle(k) { Konum.k = k; Konum.canli = false; yaz('konum', k); Konum.nokta(); document.dispatchEvent(new Event('konum')); },
  nokta() {
    if (!Konum.k) return;
    if (!H.ben) { const e = document.createElement('div'); e.className = 'ben'; H.ben = new maplibregl.Marker({ element: e }); }
    H.ben.setLngLat(Konum.k);
    if (!Nav.r) H.ben.addTo(harita);
  }
};

/* --- Navigasyon: her karede yalnızca imleç ve kamera taşınır --- */
const Nav = {
  r: null,
  basla(r, hedef, kip, onizle, ekran) {
    Object.assign(Nav, { r: r, hedef: hedef, kip: kip, onizle: onizle, ekran: ekran, s: 0, hizi: 0, hedefS: 0, son: performance.now(), cizilen: 0, disari: 0, soylenen: {}, yon: null, bagli: true, araniyor: false });
    H.rotalar = [r]; H.secili = 0; H.s = 0; rotaCiz();
    if (H.ben) H.ben.remove();
    const e = document.createElement('div');
    e.innerHTML = '<div class="ok"><svg viewBox="0 0 24 24" width="30" height="30"><path d="M12 2.500 19.500 20 12 16 4.500 20Z" fill="currentColor" stroke="currentColor" stroke-width="1.500" stroke-linejoin="round"/></svg></div>';
    Nav.ok = new maplibregl.Marker({ element: e, rotationAlignment: 'map', pitchAlignment: 'map' }).setLngLat(nokta(r, 0)).addTo(harita);
    if (!onizle) { Konum.dinle = Nav.konum; Konum.basla(false); Nav.uyanik(); }
    Nav.kare = requestAnimationFrame(Nav.ilerle);
    Nav.konus(r.adimlar[0] && r.adimlar[0].metin);
  },
  async uyanik() { try { Nav.kilit = await navigator.wakeLock.request('screen'); } catch (e) {} },
  konum(c) {
    const k = [c.longitude, c.latitude], o = oturt(Nav.r, k, Nav.hedefS);
    if (o.uzak > 45 + Math.min(40, c.accuracy || 0)) {
      if (++Nav.disari >= 3 && !Nav.araniyor) Nav.yenile(k);
      return;
    }
    Nav.disari = 0; Nav.hedefS = o.s; Nav.hizi = Math.max(0, c.speed || 0);
  },
  async yenile(k) {
    Nav.araniyor = true;
    const eski = Nav.r;
    try {
      const r = (await Servis.rota(k, Nav.hedef.k, Nav.kip))[0];
      if (Nav.r !== eski) return;
      Object.assign(Nav, { r: r, s: 0, hedefS: 0, disari: 0, soylenen: {} });
      H.rotalar = [r]; H.s = 0; rotaCiz(); Nav.konus('Yeni rota bulundu');
    } catch (e) { Nav.disari = 0; } finally { Nav.araniyor = false; }
  },
  ilerle(t) {
    if (!Nav.r) return;
    const dt = Math.min(.1, (t - Nav.son) / 1000), r = Nav.r;
    Nav.son = t;
    if (Nav.onizle) Nav.s = Math.min(r.boy, Nav.s + dt * Math.max(16, r.boy / 150));
    else {
      Nav.hedefS = Math.min(r.boy, Nav.hedefS + Nav.hizi * dt);
      Nav.s += (Nav.hedefS - Nav.s) * (1 - Math.exp(-dt * 2.500));
    }
    const k = nokta(r, Nav.s), ileri = yon(nokta(r, Nav.s - 4), nokta(r, Nav.s + 12));
    if (Nav.yon == null) Nav.yon = ileri;
    Nav.yon += ((ileri - Nav.yon + 540) % 360 - 180) * (1 - Math.exp(-dt * 3.500));
    Nav.ok.setLngLat(k).setRotation(ileri);
    if (Nav.bagli) harita.jumpTo({ center: k, bearing: Nav.yon, pitch: 55, zoom: 16.8, padding: { top: harita.getContainer().clientHeight * .38, bottom: 110, left: 0, right: 0 } });
    if (t - Nav.cizilen > 250) { Nav.cizilen = t; H.s = Nav.s; rotaCiz(); Nav.guncelle(); }
    if (Nav.r) Nav.kare = requestAnimationFrame(Nav.ilerle);
  },
  guncelle() {
    const r = Nav.r, n = r.adimlar.findIndex(a => a.at > Nav.s + 8), a = r.adimlar[n] || { at: r.boy, aci: null, metin: 'Varış noktası' };
    const kala = Math.max(0, a.at - Nav.s), bitti = r.boy - Nav.s < 25;
    const esik = kala < 60 ? 0 : kala < 320 ? 300 : kala < 1050 && r.sure && r.boy / r.sure > 14 ? 1000 : null;
    if (esik != null && !bitti && Nav.soylenen[n] !== esik) {
      const once = Nav.soylenen[n];
      Nav.soylenen[n] = esik;
      if (once == null || esik < once) Nav.konus((esik ? km(kala).replace(' m', ' metre').replace(' km', ' kilometre') + ' sonra, ' : '') + a.metin);
    }
    Nav.ekran({ adim: a, kala: kala, kalan: r.boy - Nav.s, sure: kalanSure(r, Nav.s), bitti: bitti });
  },
  konus(s) {
    if (!AYAR.ses || !s || !window.speechSynthesis) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(s); u.lang = 'tr-TR';
    speechSynthesis.speak(u);
  },
  /** Hareket durur, imleç ve harita olduğu yerde kalır (varış ekranı). */
  dur() { cancelAnimationFrame(Nav.kare); Nav.r = null; Konum.dinle = null; },
  bitir() {
    Nav.dur();
    if (Nav.ok) Nav.ok.remove();
    if (Nav.kilit) { Nav.kilit.release(); Nav.kilit = null; }
    if (window.speechSynthesis) speechSynthesis.cancel();
    H.rotalar = []; H.s = 0; rotaCiz(); Konum.nokta();
    harita.easeTo({ pitch: 0, bearing: 0, zoom: 14, padding: { top: 0, bottom: 0, left: 0, right: 0 }, duration: 600 });
  }
};
document.addEventListener('visibilitychange', () => { if (!document.hidden && Nav.r && !Nav.onizle) Nav.uyanik(); });
