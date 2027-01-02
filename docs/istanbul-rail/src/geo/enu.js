// Tek metre çerçevesi: 41,03° K 28,98° D çevresinde yerel Doğu–Kuzey–Yukarı düzlem.
// Dünya eksenleri: x = doğu, y = yukarı (deniz seviyesinden), z = −kuzey. Ray, istasyon, bina, yol, arazi, harita, 3D Tiles: hepsi buradan geçer.
export const ENU = { lat0: 41.03, lon0: 28.98, kx: 84020, ky: 111050, geoid: 36.6 };
export const latLonToENU = (lat, lon, alt = 0) => ({ x: (lon - ENU.lon0) * ENU.kx, y: alt, z: -(lat - ENU.lat0) * ENU.ky });
export const enuToLatLon = (x, z, y = 0) => ({ lat: -z / ENU.ky + ENU.lat0, lon: x / ENU.kx + ENU.lon0, alt: y });

// Web Mercator karoları (z = 14)
const N14 = 16384;
export const tileX = lon => (lon + 180) / 360 * N14;
export const tileY = lat => (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * N14;
export const tileToENU = (tx, ty) => latLonToENU(Math.atan(Math.sinh(Math.PI * (1 - 2 * ty / N14))) * 180 / Math.PI, tx / N14 * 360 - 180);

/** WGS84 yer merkezli koordinat → enlem, boylam, elipsoit yüksekliği (Bowring). 3D Tiles için. */
export function ecefToLatLon(x, y, z) {
  const a = 6378137, f = 1 / 298.257223563, b = a * (1 - f), e2 = f * (2 - f), ep = (a * a - b * b) / (b * b), p = Math.hypot(x, y), t = Math.atan2(z * a, p * b);
  const la = Math.atan2(z + ep * b * Math.sin(t) ** 3, p - e2 * a * Math.cos(t) ** 3), N = a / Math.sqrt(1 - e2 * Math.sin(la) ** 2);
  return { lat: la * 180 / Math.PI, lon: Math.atan2(y, x) * 180 / Math.PI, alt: p / Math.cos(la) - N };
}
