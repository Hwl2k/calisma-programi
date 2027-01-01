/* Dış servisler. Anahtar varsa her şey TomTom'dan (canlı trafikli); yoksa OpenStreetMap tabanlı
   açık servislerden (trafiksiz) gelir. Koordinatlar her yerde [boylam, enlem]. */
/* Trafik anahtarı yalnızca bu telefonda durur. */
let TT = '';
try { TT = localStorage.getItem('enlem-anahtar') || ''; } catch (e) {}
const TTK = 'https://api.tomtom.com';
async function getir(adres, veri) {
  const u = new URL(adres);
  for (const k in veri || {}) if (veri[k] != null) u.searchParams.set(k, veri[k]);
  const kes = new AbortController(), sure = setTimeout(() => kes.abort(), 15000);
  try {
    const y = await fetch(u, { signal: kes.signal });
    if (!y.ok) { const h = new Error('HTTP ' + y.status); h.durum = y.status; throw h; }
    return await y.json();
  } finally { clearTimeout(sure); }
}

const KATEGORI = [
  { ad: 'Benzinlik', simge: 'yakit', ton: 'mavi', tt: 7311, osm: 'amenity:fuel' },
  { ad: 'Otopark', simge: 'park', ton: 'mavi', tt: '7369,7313', osm: 'amenity:parking' },
  { ad: 'Şarj', simge: 'sarj', ton: 'mavi', tt: 7309, osm: 'amenity:charging_station' },
  { ad: 'Kafe', simge: 'kahve', tt: 9376, osm: 'amenity:cafe' },
  { ad: 'Lokanta', simge: 'yemek', tt: 7315, osm: 'amenity:restaurant' },
  { ad: 'Eczane', simge: 'ilac', tt: 7326, osm: 'amenity:pharmacy' },
  { ad: 'Hastane', simge: 'saglik', tt: 7321, osm: 'amenity:hospital' },
  { ad: 'ATM', simge: 'para', tt: 7397, osm: 'amenity:atm' }
];

const ttYer = r => ({
  ad: (r.poi && r.poi.name) || r.address.streetName || r.address.freeformAddress || 'İşaretli yer',
  adres: r.address.freeformAddress || '', k: [r.position.lon, r.position.lat]
});
const osmYer = f => {
  const p = f.properties, p2 = [p.street && [p.street, p.housenumber].filter(Boolean).join(' '), p.district, p.city, p.state];
  const adres = p2.filter((x, i, a) => x && x !== p.name && a.indexOf(x) === i).join(', ');
  return { ad: p.name || p.street || adres || 'İşaretli yer', adres: adres, k: f.geometry.coordinates };
};

const Servis = {
  async ara(q, yakin) {
    if (TT) {
      const v = await getir(TTK + '/search/2/search/' + encodeURIComponent(q) + '.json', { key: TT, lat: yakin[1], lon: yakin[0], language: 'tr-TR', limit: 10, typeahead: true });
      return v.results.map(ttYer);
    }
    const v = await getir('https://photon.komoot.io/api/', { q: q, lat: yakin[1], lon: yakin[0], limit: 10 });
    return v.features.map(osmYer);
  },
  async yakinda(kat, yer) {
    if (TT) {
      const v = await getir(TTK + '/search/2/nearbySearch/.json', { key: TT, lat: yer[1], lon: yer[0], radius: 6000, limit: 20, categorySet: kat.tt, language: 'tr-TR' });
      return v.results.map(ttYer);
    }
    const v = await getir('https://photon.komoot.io/reverse', { lat: yer[1], lon: yer[0], radius: 6, limit: 20, osm_tag: kat.osm });
    return v.features.map(f => { const y = osmYer(f); if (!f.properties.name) { y.adres = y.ad; y.ad = kat.ad; } return y; });
  },
  async burasi(k) {
    try {
      if (TT) {
        const v = await getir(TTK + '/search/2/reverseGeocode/' + k[1] + ',' + k[0] + '.json', { key: TT, language: 'tr-TR' });
        const a = v.addresses[0].address;
        return { ad: a.streetNameAndNumber || a.streetName || a.municipalitySubdivision || 'İşaretli yer', adres: a.freeformAddress || '', k: k };
      }
      const v = await getir('https://photon.komoot.io/reverse', { lat: k[1], lon: k[0] });
      return Object.assign(osmYer(v.features[0]), { k: k });
    } catch (e) { return { ad: 'İşaretli yer', adres: k[1].toFixed(5) + ', ' + k[0].toFixed(5), k: k }; }
  },
  /** Yalnızca süre: Ev/İş kartları ve çıkış saati grafiği */
  async sure(a, b, zaman) {
    if (!TT) { const r = (await Servis.rota(a, b, 'araba'))[0]; return { sure: r.sure, gecikme: 0 }; }
    const v = await getir(ttRota(a, b), { key: TT, traffic: true, computeTravelTimeFor: 'all', routeRepresentation: 'summaryOnly', travelMode: 'car', departAt: zaman ? zaman.toISOString() : null });
    return ozet(v.routes[0].summary);
  },
  async rota(a, b, kip) {
    if (TT) {
      const v = await getir(ttRota(a, b), {
        key: TT, traffic: true, computeTravelTimeFor: 'all', maxAlternatives: kip === 'araba' ? 2 : 0, instructionsType: 'text', language: 'tr-TR',
        sectionType: 'traffic', travelMode: { araba: 'car', yaya: 'pedestrian', bisiklet: 'bicycle' }[kip]
      });
      return v.routes.map(r => {
        const cizgi = [].concat.apply([], r.legs.map(l => l.points.map(p => [p.longitude, p.latitude])));
        const s = ozet(r.summary), ad = ((r.guidance && r.guidance.instructions) || []);
        return bitir({
          cizgi: cizgi, uzunluk: r.summary.lengthInMeters, sure: s.sure, gecikme: s.gecikme, trafikli: kip === 'araba',
          adimlar: ad.map(i => ({ at: i.routeOffsetInMeters, t: i.travelTimeInSeconds, aci: ttAci(i.maneuver), metin: i.message, yol: i.street || (i.roadNumbers || [])[0] || '' })),
          sikisik: (r.sections || []).filter(x => x.sectionType === 'TRAFFIC' && x.magnitudeOfDelay > 0).map(x => ({ ilk: x.startPointIndex, son: x.endPointIndex, agir: x.magnitudeOfDelay > 2 }))
        });
      });
    }
    const v = await getir('https://routing.openstreetmap.de/routed-' + { araba: 'car', yaya: 'foot', bisiklet: 'bike' }[kip] + '/route/v1/driving/' + a.join(',') + ';' + b.join(','),
      { overview: 'full', geometries: 'geojson', steps: true, alternatives: kip === 'araba' });
    return v.routes.map(r => {
      let at = 0, t = 0;
      const adimlar = r.legs[0].steps.map(s => {
        const x = { at: at, t: t, yol: s.name || s.ref || '', aci: osrmAci(s.maneuver) };
        x.metin = osrmMetin(s.maneuver, x.yol); at += s.distance; t += s.duration; return x;
      });
      return bitir({ cizgi: r.geometry.coordinates, uzunluk: r.distance, sure: r.duration, gecikme: 0, trafikli: false, adimlar: adimlar, sikisik: [] });
    });
  }
};
const ttRota = (a, b) => TTK + '/routing/1/calculateRoute/' + a[1] + ',' + a[0] + ':' + b[1] + ',' + b[0] + '/json';
const ozet = s => ({ sure: s.travelTimeInSeconds, gecikme: s.noTrafficTravelTimeInSeconds ? Math.max(0, s.travelTimeInSeconds - s.noTrafficTravelTimeInSeconds) : (s.trafficDelayInSeconds || 0) });

/* Dönüş açısı: 0 düz, + sağ, - sol, 180 geri, null varış */
function ttAci(m) {
  if (/ARRIVE/.test(m)) return null;
  if (/UTURN/.test(m)) return 180;
  const b = /SHARP/.test(m) ? 135 : /KEEP|BEAR|EXIT|ENTRANCE/.test(m) ? 40 : 90;
  return /LEFT/.test(m) ? -b : /RIGHT/.test(m) ? b : 0;
}
function osrmAci(m) {
  if (m.type === 'arrive') return null;
  return { uturn: 180, 'sharp right': 135, right: 90, 'slight right': 40, straight: 0, 'slight left': -40, left: -90, 'sharp left': -135 }[m.type === 'depart' ? 'straight' : m.modifier] || 0;
}
function osrmMetin(m, yol) {
  if (m.type === 'arrive') return 'Varış noktasına ulaştınız';
  if (m.type === 'depart') return yol ? yol + ' üzerinde ilerleyin' : 'Yola çıkın';
  let s;
  if (/roundabout|rotary/.test(m.type) && m.exit) s = 'Dönel kavşakta ' + m.exit + '. çıkıştan çıkın';
  else s = { 0: 'Düz devam edin', 40: 'Sağda kalın', 90: 'Sağa dönün', 135: 'Keskin sağa dönün', '-40': 'Solda kalın', '-90': 'Sola dönün', '-135': 'Keskin sola dönün', 180: 'Geri dönün' }[osrmAci(m)];
  return yol ? s + ', ' + yol : s;
}

/* --- Rota geometrisi --- */
const RAD = Math.PI / 180;
function mesafe(a, b) {
  const x = (b[0] - a[0]) * Math.cos((a[1] + b[1]) / 2 * RAD), y = b[1] - a[1];
  return Math.sqrt(x * x + y * y) * 111195;
}
const yon = (a, b) => (Math.atan2((b[0] - a[0]) * Math.cos(a[1] * RAD), b[1] - a[1]) / RAD + 360) % 360;
/** Birikimli uzaklıkları ekler; adım konumlarını çizginin kendi uzunluğuna oturtur. */
function bitir(r) {
  r.c = [0];
  for (let i = 1; i < r.cizgi.length; i++) r.c.push(r.c[i - 1] + mesafe(r.cizgi[i - 1], r.cizgi[i]));
  r.boy = r.c[r.c.length - 1];
  const oran = r.uzunluk ? r.boy / r.uzunluk : 1;
  r.adimlar.forEach(a => { a.at *= oran; });
  return r;
}
function parca(r, s) {
  let a = 0, b = r.c.length - 1;
  while (b - a > 1) { const o = (a + b) >> 1; if (r.c[o] <= s) a = o; else b = o; }
  return a;
}
function nokta(r, s) {
  s = Math.max(0, Math.min(r.boy, s));
  const i = parca(r, s), a = r.cizgi[i], b = r.cizgi[i + 1] || a, d = r.c[i + 1] - r.c[i], t = d > 0 ? (s - r.c[i]) / d : 0;
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}
/** Konumu rotaya oturtur. Yol kendi üstünden geçtiğinde atlamasın diye yalnızca yakın kısma bakar. */
function oturt(r, k, once) {
  let en = { uzak: Infinity, s: once || 0 };
  const cos = Math.cos(k[1] * RAD);
  for (let i = 0; i < r.cizgi.length - 1; i++) {
    if (once != null && (r.c[i + 1] < once - 60 || r.c[i] > once + 1500)) continue;
    const a = r.cizgi[i], b = r.cizgi[i + 1], ux = (b[0] - a[0]) * cos, uy = b[1] - a[1], px = (k[0] - a[0]) * cos, py = k[1] - a[1];
    const t = Math.max(0, Math.min(1, (px * ux + py * uy) / (ux * ux + uy * uy || 1)));
    const d = Math.hypot(px - ux * t, py - uy * t) * 111195;
    if (d < en.uzak) en = { uzak: d, s: r.c[i] + (r.c[i + 1] - r.c[i]) * t };
  }
  return en;
}
/** s metresindeyken kalan saniye; adımların kendi sürelerinden */
function kalanSure(r, s) {
  const n = r.adimlar.concat([{ at: r.boy, t: r.sure }]);
  for (let i = 1; i < n.length; i++) if (n[i].at >= s && n[i].at > n[i - 1].at)
    return Math.max(0, r.sure - n[i - 1].t - (n[i].t - n[i - 1].t) * (s - n[i - 1].at) / (n[i].at - n[i - 1].at));
  return 0;
}

/* --- Yazılar --- */
const kac = s => { s = String(s == null ? '' : s); return s.replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'); };
const dk = s => { const m = Math.max(1, Math.round(s / 60)); return m < 60 ? m + ' dk' : Math.floor(m / 60) + ' sa' + (m % 60 ? ' ' + m % 60 + ' dk' : ''); };
const km = m => m < 1000 ? Math.max(10, Math.round(m / 10) * 10) + ' m' : (m < 10000 ? (m / 1000).toFixed(1).replace('.0', '').replace('.', ',') : Math.round(m / 1000)) + ' km';
const saat = t => new Date(t).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
