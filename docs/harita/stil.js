/* Haritanın kendi görünüşü: açık harita karoları (OpenFreeMap, OpenMapTiles şeması) Walt'un renkleriyle boyanır. */
const TTK = 'https://api.tomtom.com';
function waltStili(koyu, anahtar, rotaRengi) {
  const p = koyu
    ? { zemin: '#3f434a', ince: '#2d3039', inceKenar: '#2d3039', ana: '#22252e', anaKenar: '#22252e', su: '#545a68', park: '#3d4a47', blok: '#454950', yazi: '#f1f1ee', hale: '#15161a', suYazi: '#b4bccd', yer: '#b3b5b9', ray: '#565a63', bina: '#4b5059', rota: '#ffffff', kilif: '#111216', diger: '#8a8f9a' }
    : { zemin: '#e5e8ee', ince: '#ffffff', inceKenar: '#dadee6', ana: '#ffffff', anaKenar: '#c9cfdb', su: '#a9cdf5', park: '#b5dfbd', blok: '#dde1e8', yazi: '#43474f', hale: '#ffffff', suYazi: '#4a78ad', yer: '#5d636e', ray: '#bcc2cd', bina: '#d5dae3', rota: '#3d3d3f', kilif: '#000000', diger: '#9aa4b8' };
  const biri = (k, l) => ['match', ['get', k], l, true, false];
  /** Yakınlaştıkça üstel büyüyen kalınlık */
  const buyu = d => ['interpolate', ['exponential', 1.45], ['zoom']].concat(...Object.keys(d).map(Number).sort((a, b) => a - b).map(k => [k, d[k]]));
  const her = (d, f) => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, f(v)]));
  const dolgu = (id, katman, renk, filtre, saydam = 1) => ({ id, type: 'fill', source: 'map', 'source-layer': katman, ...(filtre && { filter: filtre }), paint: { 'fill-color': renk, 'fill-opacity': saydam, 'fill-antialias': false } });
  const cizgi = (id, katman, renk, en, filtre, kesik, bas = 0) => ({
    id, type: 'line', source: 'map', 'source-layer': katman, minzoom: bas, filter: filtre, layout: { 'line-cap': kesik ? 'butt' : 'round', 'line-join': 'round' },
    paint: { 'line-color': renk, 'line-width': buyu(en), ...(kesik && { 'line-dasharray': kesik }) }
  });
  const acikta = ['!=', ['get', 'brunnel'], 'tunnel'];
  const sokak = biri('class', ['minor', 'service']), orta = biri('class', ['secondary', 'tertiary']), ana = biri('class', ['motorway', 'trunk', 'primary']);
  const eS = { 12.5: .4, 14: 1.6, 16: 6, 18: 17, 20: 44 }, eO = { 9: .5, 12: 1.8, 14: 4.2, 16: 10.5, 18: 25, 20: 60 }, eA = { 5: .6, 9: 1.7, 12: 3.8, 14: 6.5, 16: 14, 18: 32, 20: 76 };
  const kenar = d => her(d, v => v + Math.max(.8, v * .1));

  const zemin = [
    { id: 'land', type: 'background', paint: { 'background-color': p.zemin } },
    dolgu('blocks', 'landuse', p.blok, biri('class', ['residential', 'commercial', 'industrial', 'retail', 'school', 'university', 'hospital']), koyu ? .35 : .5),
    dolgu('wood', 'landcover', p.park, biri('class', ['wood', 'grass']), ['interpolate', ['linear'], ['zoom'], 7, .35, 12, .75]),
    dolgu('park', 'park', p.park, null, .8),
    dolgu('green', 'landuse', p.park, biri('class', ['cemetery', 'pitch', 'stadium', 'zoo', 'theme_park']), .8),
    dolgu('water', 'water', p.su, acikta),
    cizgi('rivers', 'waterway', p.su, { 8: .6, 14: 2.5, 18: 9 }, acikta),
    dolgu('runway', 'aeroway', p.ince, ['==', ['geometry-type'], 'Polygon'], .5),
    cizgi('borders', 'boundary', p.ray, { 3: .5, 10: 1.4 }, ['all', ['<=', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]], [3, 2])
  ];
  const yollar = [
    cizgi('rail', 'transportation', p.ray, { 10: .5, 16: 2 }, biri('class', ['rail', 'transit'])),
    cizgi('paths', 'transportation', p.ince, { 14: .5, 18: 3.5 }, biri('class', ['path', 'track']), [2, 1.4], 14),
    ...(koyu ? [] : [
      cizgi('street-edge', 'transportation', p.inceKenar, kenar(eS), sokak, null, 13),
      cizgi('middle-edge', 'transportation', p.inceKenar, kenar(eO), orta, null, 11),
      cizgi('main-edge', 'transportation', p.anaKenar, kenar(eA), ana, null, 7)
    ]),
    cizgi('street', 'transportation', p.ince, eS, sokak, null, 12), cizgi('middle', 'transportation', p.ince, eO, orta, null, 9), cizgi('main', 'transportation', p.ana, eA, ana, null, 5),
    {
      id: 'buildings', type: 'fill-extrusion', source: 'map', 'source-layer': 'building', minzoom: 15, filter: ['!=', ['get', 'hide_3d'], true],
      paint: {
        'fill-extrusion-color': p.bina, 'fill-extrusion-opacity': koyu ? .55 : .6,
        'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 15, 0, 15.6, ['coalesce', ['get', 'render_height'], 5]],
        'fill-extrusion-base': ['interpolate', ['linear'], ['zoom'], 15, 0, 15.6, ['coalesce', ['get', 'render_min_height'], 0]]
      }
    }
  ];

  const duzey = ['coalesce', ['get', 'traffic_level'], 1], buyukYol = ['match', ['get', 'road_type'], ['Motorway', 'International road', 'Major road', 'Secondary road'], true, false];
  const akis = (id, filtre, bas, en) => ({
    id, type: 'line', source: 'traffic', 'source-layer': 'Traffic flow', minzoom: bas, filter: filtre, layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': ['step', duzey, '#e5483a', .35, '#f0a02c', .75, '#35a873'], 'line-width': buyu(en), 'line-opacity': ['interpolate', ['linear'], duzey, .7, 1, 1, .75] }
  });
  const trafik = anahtar ? [akis('traffic-minor', ['!', buyukYol], 13.5, { 13: 1, 16: 2.6, 19: 5 }), akis('traffic-major', buyukYol, 8, { 8: 1, 12: 2, 16: 4, 19: 7 })] : [];

  const en = { 8: 4, 12: 5.5, 15: 9, 17: 15, 19: 24 }, nokta = { 12: 4.5, 15: 7, 18: 12 }, kilif = d => her(d, v => v * 1.35 + 2);
  const rota = (id, kaynak, renk, d, saydam = 1, kesik) => ({ id, type: 'line', source: kaynak, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': renk, 'line-width': buyu(d), 'line-opacity': saydam, ...(kesik && { 'line-dasharray': kesik }) } });
  const renk = rotaRengi || p.rota;
  const rotalar = [
    rota('diger-kilif', 'diger', p.kilif, her(en, v => v + 2), .55), rota('diger', 'diger', p.diger, her(en, v => v * .8)),
    rota('uzak-kilif', 'uzak', p.kilif, kilif(en)), rota('yakin-kilif', 'yakin', p.kilif, kilif(en)), rota('uzak', 'uzak', renk, en), rota('yakin', 'yakin', renk, en),
    rota('sikisik', 'sikisik', ['match', ['get', 'duzey'], 2, '#e5483a', '#f0a02c'], en),
    rota('toplu-kilif', 'toplu', p.kilif, kilif(en)), rota('toplu', 'toplu', ['get', 'renk'], en),
    // Yürünen yol: art arda mavi noktalar
    rota('adim-kilif', 'adim', koyu ? '#0d1a33' : '#ffffff', her(nokta, v => v * 1.4), 1, [0, 1.8 / 1.4]), rota('adim', 'adim', '#2f6fe0', nokta, 1, [0, 1.8])
  ];

  const ad = ['coalesce', ['get', 'name:tr'], ['get', 'name']];
  const yazi = (id, katman, filtre, boy, renk, o = {}) => ({
    id, type: 'symbol', source: 'map', 'source-layer': katman, minzoom: o.bas || 0, maxzoom: o.son || 24, filter: filtre,
    layout: { 'text-field': ad, 'text-font': [o.harf || 'Noto Sans Bold'], 'text-size': buyu(boy), 'text-max-width': 8, ...o.duzen }, paint: { 'text-color': renk, 'text-halo-color': p.hale, 'text-halo-width': 1.4 }
  });
  const boyunca = { 'symbol-placement': 'line', 'text-rotation-alignment': 'map', 'text-pitch-alignment': 'viewport', 'symbol-spacing': 320, 'text-max-angle': 32 };
  const yer = (id, filtre, bas) => ({
    id, type: 'symbol', source: 'map', 'source-layer': 'poi', minzoom: bas, filter: filtre,
    layout: {
      'icon-image': ['concat', 'walt-', ['get', 'class']], 'icon-padding': 3, 'text-field': ad, 'text-font': ['Noto Sans Regular'], 'text-size': 11.5, 'text-anchor': 'left', 'text-offset': [1.15, 0],
      'text-max-width': 8, 'text-justify': 'left', 'text-optional': true, 'symbol-sort-key': ['coalesce', ['get', 'rank'], 99]
    },
    paint: { 'text-color': p.yer, 'text-halo-color': p.hale, 'text-halo-width': 1 }
  });
  const bilinen = biri('class', Object.keys(YER_SIMGESI)), yolda = biri('class', ['fuel', 'parking']), sira = ['coalesce', ['get', 'rank'], 99];
  const onemli = biri('class', ['hospital', 'stadium', 'museum', 'railway', 'airport', 'college', 'attraction', 'castle', 'park']);
  const yazilar = [
    yazi('streets', 'transportation_name', biri('class', ['minor', 'service', 'tertiary']), { 14: 10.5, 18: 14 }, p.yazi, { harf: 'Noto Sans Regular', bas: 14.5, duzen: boyunca }),
    yazi('avenues', 'transportation_name', biri('class', ['secondary', 'primary', 'trunk', 'motorway']), { 11: 10.5, 18: 15.5 }, p.yazi, { bas: 11.5, duzen: boyunca }),
    yazi('waters', 'water_name', ['has', 'name'], { 6: 11, 14: 14 }, p.suYazi, { harf: 'Noto Sans Italic', bas: 5 }),
    yer('places-minor', ['all', bilinen, ['!', onemli], ['!', yolda], ['<=', sira, ['step', ['zoom'], 8, 16, 25, 17, 200]]], 15),
    yer('places-major', ['all', bilinen, onemli, ['<=', sira, ['step', ['zoom'], 3, 14, 15, 16, 200]]], 13),
    yer('places-roadside', ['all', bilinen, yolda], 15),
    yazi('quarters', 'place', biri('class', ['suburb', 'neighbourhood', 'quarter']), { 11: 11, 15: 15 }, p.yer, { bas: 11, son: 16 }),
    yazi('towns', 'place', biri('class', ['town', 'village']), { 8: 11, 14: 18 }, p.yazi, { bas: 8, son: 15 }),
    yazi('cities', 'place', biri('class', ['city']), { 4: 11, 10: 20 }, p.yazi, { bas: 4, son: 13, duzen: { 'symbol-sort-key': sira } }),
    yazi('countries', 'place', biri('class', ['country']), { 2: 11, 6: 17 }, p.yer, { bas: 1, son: 7 })
  ];

  const sources = { map: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } };
  ROTA_KAYNAKLARI.forEach(k => { sources[k] = { type: 'geojson', data: BOS, tolerance: .2 }; });
  if (anahtar) sources.traffic = { type: 'vector', minzoom: 5, maxzoom: 18, tiles: [TTK + '/traffic/map/4/tile/flow/relative/{z}/{x}/{y}.pbf?key=' + anahtar], attribution: '© TomTom' };
  return { version: 8, name: 'Walt', glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf', sources, layers: [...zemin, ...yollar, ...trafik, ...rotalar, ...yazilar] };
}
const BOS = { type: 'FeatureCollection', features: [] };
const ROTA_KAYNAKLARI = ['diger', 'uzak', 'yakin', 'sikisik', 'toplu', 'adim'];
/** Haritada simgesi olan yer türleri → çizilecek simge */
const YER_SIMGESI = {
  cafe: 'kahve', bakery: 'kahve', restaurant: 'yemek', fast_food: 'yemek', grocery: 'sepet', shop: 'sepet', pharmacy: 'arti', hospital: 'arti', bank: 'kart', atm: 'kart', lodging: 'yatak', fuel: 'yakit',
  parking: 'park', museum: 'muze', attraction: 'muze', castle: 'muze', stadium: 'yildiz', park: 'agac', college: 'kitap', school: 'kitap', library: 'kitap', railway: 'tren', bus: 'otobus', airport: 'ucak', harbor: 'vapur', cinema: 'film'
};
