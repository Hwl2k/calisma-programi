/* Dış servisler. Araba yolu ve trafik: anahtar varsa TomTom, yoksa OpenStreetMap tabanlı açık servisler (trafiksiz).
   Arama: Photon. Hız kameraları: Overpass. Toplu taşıma: Transitous. Koordinatlar her yerde [boylam, enlem]. */
const oku = (k, y) => { try { return JSON.parse(localStorage.getItem('enlem-' + k)) || y; } catch (e) { return y; } };
const yaz = (k, v) => { try { localStorage.setItem('enlem-' + k, JSON.stringify(v)); } catch (e) {} };
/* Trafik anahtarı yalnızca bu telefonda durur. */
let TT = '';
try { TT = localStorage.getItem('enlem-anahtar') || ''; } catch (e) {}
const AYAR = Object.assign({ tema: 'koyu', trafik: true, ses: true, arac: 'beyaz', renk: 0, hitap: '', ucretsiz: false, otoyolsuz: false }, oku('ayar', {}));

const bekle = ms => new Promise(r => setTimeout(r, ms));
async function getir(adres, veri, enCok = 15000) {
  const u = new URL(adres);
  for (const k in veri || {}) if (veri[k] != null) [].concat(veri[k]).forEach(x => u.searchParams.append(k, x));
  const kes = new AbortController(), sure = setTimeout(() => kes.abort(), enCok);
  try {
    const y = await fetch(u, { signal: kes.signal });
    if (!y.ok) { const h = new Error('HTTP ' + y.status); h.durum = y.status; throw h; }
    return await y.json();
  } finally { clearTimeout(sure); }
}
/* Açık rota servisi saniyede bir istek kabul eder; istekler sıraya girer. */
let osmSirasi = 0;
async function osmGetir(adres, veri) {
  const an = Math.max(Date.now(), osmSirasi); osmSirasi = an + 1050;
  if (an > Date.now()) await bekle(an - Date.now());
  return getir(adres, veri);
}

const KATEGORI = [
  { ad: 'Yakıt', simge: 'yakit', osm: 'amenity:fuel' }, { ad: 'Şarj', simge: 'sarj', osm: 'amenity:charging_station' }, { ad: 'Otopark', simge: 'park', osm: 'amenity:parking' },
  { ad: 'Yemek', simge: 'yemek', osm: 'amenity:restaurant' }, { ad: 'Kahve', simge: 'kahve', osm: 'amenity:cafe' }, { ad: 'Market', simge: 'sepet', osm: 'shop:supermarket' },
  { ad: 'Eczane', simge: 'ilac', osm: 'amenity:pharmacy' }, { ad: 'Hastane', simge: 'arti', osm: 'amenity:hospital' }, { ad: 'ATM', simge: 'kart', osm: 'amenity:atm' }, { ad: 'Otel', simge: 'yatak', osm: 'tourism:hotel' }
];
const osmYer = f => {
  const p = f.properties, sokak = p.street && [p.street, p.housenumber].filter(Boolean).join(' ');
  const adres = [sokak, p.district, p.city, p.state].filter((x, i, a) => x && x !== p.name && a.indexOf(x) === i).join(', ');
  return { ad: p.name || sokak || p.district || p.city || 'İşaretli yer', adres: p.name ? adres : adres.replace(sokak + ', ', ''), k: f.geometry.coordinates };
};

const Servis = {
  async ara(q, yakin) {
    const v = await getir('https://photon.komoot.io/api/', { q, lat: yakin[1].toFixed(3), lon: yakin[0].toFixed(3), limit: 12 }), gor = {};
    return v.features.map(osmYer).filter(y => { const k = y.ad + '|' + y.adres; return !gor[k] && (gor[k] = true); });
  },
  async yakinda(kat, yer) {
    const v = await getir('https://photon.komoot.io/reverse', { lat: yer[1], lon: yer[0], radius: 6, limit: 20, osm_tag: kat.osm });
    return v.features.map(f => { const y = osmYer(f); if (!f.properties.name) { y.adres = [y.ad, y.adres].filter(Boolean).join(', '); y.ad = kat.ad; } return y; });
  },
  async burasi(k) {
    try { return Object.assign(osmYer((await getir('https://photon.komoot.io/reverse', { lat: k[1], lon: k[0] })).features[0]), { k }); }
    catch (e) { return { ad: 'İşaretli yer', adres: k[1].toFixed(5) + ', ' + k[0].toFixed(5), k }; }
  },
  /** Yalnızca süre: Ev/İş satırları ve çıkış saati grafiği */
  async sure(a, b, zaman) {
    if (TT) try {
      const v = await getir(ttRota(a, b), { key: TT, traffic: true, computeTravelTimeFor: 'all', routeRepresentation: 'summaryOnly', travelMode: 'car', avoid: kacin(['tollRoads', 'motorways']), departAt: zaman ? zaman.toISOString() : null });
      return ozet(v.routes[0].summary);
    } catch (e) { if (zaman) throw e; }
    const r = (await Servis.rota(a, b, 'araba', { acik: true, tek: true }))[0];
    return { sure: r.sure, gecikme: null };
  },
  async rota(a, b, kip, o = {}) {
    let l;
    // Anahtar tükenmiş ya da yanlış olabilir; yol tarifi yine de kesilmez.
    if (TT && kip === 'araba' && !o.acik) try { l = await ttRotalar(a, b, !o.tek); } catch (e) { l = null; }
    if (!l || !l.length) {
      const dene = exclude => osmGetir('https://routing.openstreetmap.de/routed-' + { araba: 'car', yaya: 'foot', bisiklet: 'bike' }[kip] + '/route/v1/driving/' + a.join(',') + ';' + b.join(','),
        { overview: 'full', geometries: 'geojson', steps: true, alternatives: !o.tek, exclude });
      const yok = kip === 'araba' ? kacin(['toll', 'motorway']) : [];
      let v;
      try { v = await dene(yok.length ? yok.join(',') : null); } catch (e) { if (!yok.length || !e.durum) throw e; v = await dene(null); }
      l = (v.routes || []).map(r => osrmRota(r, kip));
    }
    l = l.filter(r => r.boy > 0).sort((x, y) => x.sure - y.sure);
    if (!l.length) throw new Error('yol yok');
    return l;
  },
  /** Rotanın önündeki elli kilometrenin uyarıları */
  async uyarilar(r, s) {
    const son = Math.min(r.boy, s + 50000), n = Array.from({ length: 41 }, (_, i) => nokta(r, s + (son - s) * i / 40)), x = n.map(k => k[0]), y = n.map(k => k[1]), p = .01;
    const g = Math.min(...y) - p, ku = Math.max(...y) + p, ba = Math.min(...x) - p, d = Math.max(...x) + p;
    const kamera = getir('https://overpass-api.de/api/interpreter', { data: '[out:json][timeout:20];node["highway"="speed_camera"](' + [g, ba, ku, d].map(v => v.toFixed(4)) + ');out 400;' }, 25000)
      .then(v => v.elements.map(e => ({ id: 'kamera' + e.id, tur: 'radar', k: [e.lon, e.lat] }))).catch(() => []);
    const olay = !TT ? [] : getir(TTK + '/traffic/services/5/incidentDetails', { key: TT, bbox: [ba, g, d, ku].map(v => v.toFixed(5)).join(','), fields: '{incidents{geometry{type,coordinates},properties{id,iconCategory,delay,from,to,events{description}}}}', language: 'tr-TR', timeValidityFilter: 'present' })
      .then(v => v.incidents.map(i => {
        const o = i.properties, c = i.geometry.coordinates, tur = { 1: 'kaza', 7: 'calisma', 9: 'calisma', 8: 'kapali', 6: 'trafik', 3: 'tehlike', 5: 'tehlike', 11: 'tehlike', 14: 'tehlike' }[o.iconCategory];
        // Her küçük yavaşlama uyarı değildir.
        return !tur || (tur === 'trafik' && (o.delay || 0) < 180) ? null : { id: o.id, tur, k: Array.isArray(c[0]) ? c[0] : c, gecikme: o.delay, ayrinti: (o.events && o.events[0] && o.events[0].description) || o.from };
      }).filter(Boolean)).catch(() => []);
    return (await olay).concat(await kamera);
  },
  async toplu(a, b) {
    const v = await getir('https://api.transitous.org/api/v5/plan', { fromPlace: a[1] + ',' + a[0], toPlace: b[1] + ',' + b[0], time: new Date().toISOString(), numItineraries: 4, language: 'tr' }, 25000), gor = {};
    return (v.itineraries || []).map(i => {
      const parca = i.legs.map(l => {
        const tur = { WALK: 'yaya', BUS: 'otobus', COACH: 'otobus', TRAM: 'tramvay', SUBWAY: 'metro', METRO: 'metro', FERRY: 'vapur' }[l.mode] || (/RAIL|SUBURBAN|DISTANCE/.test(l.mode) ? 'tren' : 'otobus');
        const c = l.legGeometry && l.legGeometry.points ? coz(l.legGeometry.points, l.legGeometry.precision || 6) : [];
        return {
          tur, hat: tur === 'yaya' ? '' : l.routeShortName || l.displayName || l.routeLongName || '', yon: l.headsign || '', renk: /^[0-9a-f]{6}$/i.test(l.routeColor || '') ? '#' + l.routeColor : '#2f6fe0',
          bas: +new Date(l.startTime), son: +new Date(l.endTime), nereden: l.from.name, nereye: l.to.name, durak: (l.intermediateStops || []).length + 1, cizgi: c.length > 1 ? c : [[l.from.lon, l.from.lat], [l.to.lon, l.to.lat]]
        };
      }).filter(l => l.tur !== 'yaya' || l.son - l.bas >= 30000);
      return { parca, bas: parca[0] && parca[0].bas, son: parca.length && parca[parca.length - 1].son };
    }).filter(p => p.parca.some(l => l.tur !== 'yaya')).sort((x, y) => x.son - y.son)
      .filter(p => { const k = p.parca.map(l => l.hat).join('|'); return !gor[k] && (gor[k] = true); });
  }
};
const kacin = adlar => [AYAR.ucretsiz && adlar[0], AYAR.otoyolsuz && adlar[1]].filter(Boolean);
const ttRota = (a, b) => TTK + '/routing/1/calculateRoute/' + a[1] + ',' + a[0] + ':' + b[1] + ',' + b[0] + '/json';
const ozet = s => ({ sure: s.travelTimeInSeconds, gecikme: s.noTrafficTravelTimeInSeconds ? Math.max(0, s.travelTimeInSeconds - s.noTrafficTravelTimeInSeconds) : (s.trafficDelayInSeconds || 0) });
/** Google'ın sıkıştırılmış çizgi biçimi */
function coz(s, hassas) {
  const o = Math.pow(10, hassas), l = []; let i = 0, y = 0, x = 0;
  const sonraki = () => { let v = 0, k = 1, b; do { b = s.charCodeAt(i++) - 63; v += (b & 31) * k; k *= 32; } while (b >= 32); return v % 2 ? -(v + 1) / 2 : v / 2; };
  while (i < s.length) { y += sonraki(); x += sonraki(); l.push([x / o, y / o]); }
  return l;
}

/* --- Dönüşler: {tur, aci (sağ +, sol -), yol, yon, kod, no} --- */
const aciFarki = (a, b) => (b - a + 540) % 360 - 180;
function osrmRota(r, kip) {
  const ham = [].concat(...r.legs.map(l => l.steps)), yolAdi = s => s.name || (s.ref || '').split(';')[0] || '', adimlar = [], uz = {};
  let at = 0;
  ham.forEach((s, n) => {
    const d = s.maneuver.type === 'arrive' ? (n === ham.length - 1 ? { tur: 'varis', aci: 0 } : null) : osrmDonus(s, ham[n + 1], yolAdi);
    if (d) adimlar.push(Object.assign(d, { at }));
    at += s.distance;
    if (yolAdi(s)) uz[yolAdi(s)] = (uz[yolAdi(s)] || 0) + s.distance;
  });
  return bitir({ ad: enUzun(uz), kip, cizgi: r.geometry.coordinates, uzunluk: r.distance, sure: r.duration, gecikme: null, sikisik: [], ilkYol: ham.length ? yolAdi(ham[0]) : '', adimlar });
}
const enUzun = o => Object.keys(o).sort((a, b) => o[b] - o[a])[0] || '';
/** Adı değişen ama düz giden yol söylenmez; yalnızca karar verilen yerler gösterilir. */
function osrmDonus(s, sonraki, yolAdi) {
  const m = s.maneuver, mod = m.modifier || 'straight', yan = /left$/.test(mod) ? -1 : /right$/.test(mod) ? 1 : 0, tipik = /^sharp/.test(mod) ? 135 : /^slight/.test(mod) ? 35 : yan ? 90 : 0;
  const olcu = aciFarki(m.bearing_before || 0, m.bearing_after || 0), aci = yan && olcu * yan < 10 ? tipik * yan : olcu;
  const yonu = x => x && x.destinations ? x.destinations.split(':').pop().split(',').slice(0, 2).map(t => t.trim()).filter(Boolean).join(', ') : '';
  const d = { tur: 'don', aci, yol: yolAdi(s), yon: yonu(s) };
  if (/^(roundabout|rotary)$/.test(m.type)) {
    const c = sonraki && /^exit/.test(sonraki.maneuver.type) ? sonraki : null;
    Object.assign(d, { tur: 'kavsak', yol: (c && yolAdi(c)) || d.yol, yon: yonu(c) || d.yon, no: m.exit, aci: aciFarki(m.bearing_before || 0, c ? c.maneuver.bearing_after : m.bearing_after || 0) });
  } else if (/^(exit roundabout|exit rotary|depart|notification|new name|use lane)$/.test(m.type)) return s.mode === 'ferry' ? Object.assign(d, { tur: 'feribot' }) : null;
  else if (m.type === 'off ramp') { d.tur = 'cikis'; d.kod = (s.exits || '').split(';')[0]; if (!yan) d.aci = 35; }
  else if (m.type === 'on ramp' || m.type === 'fork') { if (!yan) return null; d.tur = Math.abs(aci) > 60 ? 'don' : 'kal'; }
  else if (m.type === 'merge') { if (!yan) return null; d.tur = 'kal'; }
  else if (mod === 'uturn') d.tur = 'geri';
  else if (!yan) return null;
  if (s.mode === 'ferry') d.tur = 'feribot';
  return d;
}
async function ttRotalar(a, b, secenek) {
  const v = await getir(ttRota(a, b), {
    key: TT, traffic: true, computeTravelTimeFor: 'all', maxAlternatives: secenek ? 2 : 0, instructionsType: 'text', language: 'tr-TR', sectionType: ['traffic', 'tollRoad'], travelMode: 'car', avoid: kacin(['tollRoads', 'motorways'])
  });
  return v.routes.map(r => {
    const s = ozet(r.summary), ad = (r.guidance && r.guidance.instructions) || [], yolAdi = i => i.street || (i.roadNumbers || [])[0] || '', uz = {}, bolum = r.sections || [];
    ad.forEach((i, n) => { const y = yolAdi(i), son = ad[n + 1] ? ad[n + 1].routeOffsetInMeters : r.summary.lengthInMeters; if (y) uz[y] = (uz[y] || 0) + son - i.routeOffsetInMeters; });
    return bitir({
      ad: enUzun(uz), kip: 'araba', cizgi: [].concat(...r.legs.map(l => l.points.map(p => [p.longitude, p.latitude]))), uzunluk: r.summary.lengthInMeters, sure: s.sure, gecikme: s.gecikme,
      ucretli: bolum.some(x => x.sectionType === 'TOLL_ROAD'), ilkYol: ad.length ? yolAdi(ad[0]) : '',
      sikisik: bolum.filter(x => x.sectionType === 'TRAFFIC' && x.magnitudeOfDelay > 0 && x.endPointIndex > x.startPointIndex).map(x => ({ ilk: x.startPointIndex, son: x.endPointIndex, duzey: x.magnitudeOfDelay > 2 ? 2 : 1 })),
      adimlar: ad.map(i => { const d = ttDonus(i, yolAdi(i)); return d && Object.assign(d, { at: i.routeOffsetInMeters }); }).filter(Boolean)
    });
  });
}
function ttDonus(i, yol) {
  const m = i.maneuver || '', yan = /LEFT/.test(m) ? -1 : 1, olcu = i.turnAngleInDecimalDegrees || 0, aci = t => olcu * yan > 10 ? olcu : t * yan;
  const d = { tur: 'don', aci: 0, yol, yon: i.signpostText && i.signpostText !== yol ? i.signpostText : '' };
  if (/^ARRIVE/.test(m)) d.tur = 'varis';
  else if (/^TURN_/.test(m)) d.aci = aci(90);
  else if (/^SHARP_/.test(m)) d.aci = aci(135);
  else if (/^BEAR_/.test(m)) d.aci = aci(35);
  else if (/^KEEP_/.test(m)) { d.tur = 'kal'; d.aci = 32 * yan; }
  else if (/UTURN/.test(m)) { d.tur = 'geri'; d.aci = 180; }
  else if (/EXIT/.test(m) && !/^ROUND/.test(m)) { d.tur = 'cikis'; d.aci = 35 * yan; d.kod = i.exitNumber || ''; }
  else if (/^ENT/.test(m)) { d.tur = 'kal'; d.aci = 32; }
  else if (m === 'TAKE_FERRY') d.tur = 'feribot';
  else if (/^ROUNDABOUT/.test(m)) { d.tur = 'kavsak'; d.no = i.roundaboutExitNumber; d.aci = i.turnAngleInDecimalDegrees != null ? olcu : /LEFT$/.test(m) ? -90 : /RIGHT$/.test(m) ? 90 : /BACK$/.test(m) ? 180 : 0; }
  else return null;
  return d;
}

/* --- Tabela ve sesli cümle --- */
const SIRA = ['birinci', 'ikinci', 'üçüncü', 'dördüncü', 'beşinci', 'altıncı', 'yedinci', 'sekizinci'];
const buyukBas = s => s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1);
/** Cümle ortasında ilk harf küçülür; "D100" gibi adlar kalır. */
const kucukBas = s => /^\p{Lu}\p{Ll}/u.test(s) ? s.charAt(0).toLocaleLowerCase('tr-TR') + s.slice(1) : s;
function hareket(d) {
  const sag = d.aci >= 0, a = Math.abs(d.aci);
  switch (d.tur) {
    case 'varis': return 'Varış noktası';
    case 'feribot': return 'Feribota binin';
    case 'geri': return 'U dönüşü yapın';
    case 'kal': return sag ? 'Sağdan gidin' : 'Soldan gidin';
    case 'cikis': return sag ? 'Çıkıştan çıkın' : 'Soldan çıkıştan çıkın';
    case 'kavsak': return d.no && SIRA[d.no - 1] ? buyukBas(SIRA[d.no - 1]) + ' çıkıştan çıkın' : 'Kavşağı dönün';
    default: return a < 18 ? 'Düz gidin' : a < 52 ? (sag ? 'Hafif sağa dönün' : 'Hafif sola dönün') : a < 118 ? (sag ? 'Sağa dönün' : 'Sola dönün') : sag ? 'Keskin sağa dönün' : 'Keskin sola dönün';
  }
}
/** Büyük yazı yol adı, altında yönü; ad yoksa hareketin kendisi */
const tabela = d => d.tur === 'varis' ? [hareket(d), ''] : d.yol ? [d.yol, d.yon || ''] : d.yon ? [d.yon, ''] : [hareket(d), ''];
/** "Barbaros Bulvarı" → "Barbaros Bulvarı'na", "Lale Sokak" → "Lale Sokağa", "D100" → "D100 yoluna" */
function yonelme(ad) {
  const son = ad.slice(-1);
  if (!/\p{L}/u.test(son)) return ad + ' yoluna';
  if (/Sokak$/.test(ad)) return ad.slice(0, -1) + 'ğa';
  if (/Cadde$/.test(ad)) return ad + 'ye';
  const unlu = ad.toLocaleLowerCase('tr-TR').match(/[aeıioöuü]/g), ek = !unlu || /[eiöü]/.test(unlu[unlu.length - 1]) ? 'e' : 'a', iyelik = /(si|sı|su|sü|ağı|varı|olu|rüsü|ydanı|neli|eçidi)$/.test(ad);
  return ad + "'" + (/[aeıioöuü]/i.test(son) || son === 'İ' ? (iyelik ? 'n' : 'y') : '') + ek;
}
const ACILIM = [[/(\d\.\s*)(?:Sk|Sok)(?![\p{L}])\.?/gu, '$1Sokak'], [/(\d\.\s*)(?:Cd|Cad)(?![\p{L}])\.?/gu, '$1Cadde'], [/(?<![\p{L}])(?:Sk(?![\p{L}])\.?|Sok\.)/gu, 'Sokağı'], [/(?<![\p{L}])(?:Cd|Cad)(?![\p{L}])\.?/gu, 'Caddesi'],
  [/(?<![\p{L}])(?:Blv|Bulv)(?![\p{L}])\.?/gu, 'Bulvarı'], [/(?<![\p{L}])(?:Mh|Mah)(?![\p{L}])\.?/gu, 'Mahallesi'], [/(?<![\p{L}])([DEO])-(\d)/gu, '$1 $2'], [/\s*\/\s*/g, ', ']];
/** Kısaltmaları ses harf harf okumasın. */
const acik = s => ACILIM.reduce((t, x) => t.replace(x[0], x[1]), s);
/** Yanındaki kişinin söyleyeceği gibi: "Sağa dönüp Barbaros Bulvarı'na girin" */
function cumle(d) {
  const yol = d.yol && acik(d.yol), hedef = yol && yonelme(yol), yan = d.aci >= 0 ? 'sağ' : 'sol', a = Math.abs(d.aci);
  switch (d.tur) {
    case 'varis': return 'Vardınız. Hedefiniz burada.';
    case 'feribot': return 'Feribota binin';
    case 'geri': return 'Uygun yerde U dönüşü yapın';
    case 'kal': return d.yon ? buyukBas(yan) + 'dan, ' + d.yon + ' yönünde devam edin' : buyukBas(yan) + 'dan devam edin' + (yol ? ', ' + yol : '');
    case 'cikis': { const c = (d.aci >= 0 ? '' : 'soldaki ') + (d.kod ? d.kod + ' numaralı ' : '') + 'çıkıştan çıkın', y = d.yon || yol; return buyukBas(y ? y + ' yönünde, ' + c : c); }
    case 'kavsak': { const s = SIRA[d.no - 1]; return 'Dönel kavşakta ' + (s ? s + ' çıkıştan' : 'kavşağı dönüp') + (hedef ? (s ? ' çıkıp ' : ' ') + hedef + ' girin' : ' çıkın'); }
  }
  if (a < 18) return 'Düz devam edin' + (yol ? ', ' + yol : '');
  return buyukBas(a < 52 ? 'hafif ' + yan + 'a' : a < 118 ? yan + 'a' : 'keskin ' + yan + 'a') + (hedef ? ' dönüp ' + hedef + ' girin' : ' dönün');
}
const yuvar = (v, a) => Math.round(v / a) * a;
function sozluUzaklik(m) {
  if (m < 950) return Math.max(10, yuvar(m, m < 100 ? 10 : m < 300 ? 50 : 100)) + ' metre';
  const y = Math.round(m / 500);
  return Math.floor(y / 2) + (y % 2 ? ' buçuk' : '') + ' kilometre';
}
function sozluSure(s) { const m = Math.max(1, Math.round(s / 60)), h = Math.floor(m / 60); return [h && h + ' saat', m % 60 && m % 60 + ' dakika'].filter(Boolean).join(' '); }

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
  r.boy = r.c[r.c.length - 1] || 0;
  const oran = r.uzunluk ? r.boy / r.uzunluk : 1;
  r.adimlar.forEach(a => { a.at = a.tur === 'varis' ? r.boy : a.at * oran; });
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
/** Rotanın s1–s2 metreleri arasındaki parçası */
function dilim(r, s1, s2) {
  s2 = Math.min(r.boy, s2);
  if (s2 - s1 < .5) return [];
  return [nokta(r, s1)].concat(r.cizgi.slice(parca(r, s1) + 1, parca(r, s2) + 1), [nokta(r, s2)]);
}
/** Noktayı rotanın s1–s2 aralığına oturtur: {uzak, s} */
function oturt(r, k, s1 = 0, s2 = Infinity) {
  const en = { uzak: Infinity, s: s1 }, cos = Math.cos(k[1] * RAD);
  for (let i = parca(r, Math.max(0, s1)); i < r.cizgi.length - 1 && r.c[i] <= s2; i++) {
    const a = r.cizgi[i], b = r.cizgi[i + 1], ux = (b[0] - a[0]) * cos, uy = b[1] - a[1], px = (k[0] - a[0]) * cos, py = k[1] - a[1];
    const t = Math.max(0, Math.min(1, (px * ux + py * uy) / (ux * ux + uy * uy || 1))), d = Math.hypot(px - ux * t, py - uy * t) * 111195;
    if (d < en.uzak) { en.uzak = d; en.s = r.c[i] + (r.c[i + 1] - r.c[i]) * t; }
  }
  return en;
}

/* --- Yazılar --- */
const kac = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const dk = s => { const m = Math.max(1, Math.round(s / 60)); return m < 60 ? m + ' dk' : Math.floor(m / 60) + ' sa' + (m % 60 ? ' ' + m % 60 + ' dk' : ''); };
/** [değer, birim]: 300 metreye kadar onar, sonra ellişer */
function kmIki(m) {
  m = Math.max(0, m);
  if (m < 995) return [String(yuvar(m, m < 300 ? 10 : 50)), 'm'];
  const o = Math.round(m / 100);
  return [o >= 100 ? String(Math.round(m / 1000)) : String(o / 10).replace('.', ','), 'km'];
}
const km = m => kmIki(m).join(' ');
const saat = t => new Date(t).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
