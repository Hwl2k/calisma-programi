// Hatların ve araçların sayıları. Ölçüler metre, hızlar km/sa.
export const LINES = {
  MR: {
    id: 'MR', code: 'B1', name: 'Marmaray', long: 'Halkalı – Gebze', color: '#c8102e', accent: '#1f3f95', vmax: 105, vline: 90, platform: 230, half: 2.25, halfStation: 6.75, halfTunnel: 5.4, halfUnder: 7.6, floor: 1.18, wire: 5.55, wireTunnel: 5.05, kV: '25 kV AC',
    train: 'e32000', cars: [5, 10], carsDefault: 10, carLen: 20.30, bodyLen: 19.60, nose: 1.20, unit: 10, coupling: 1.75, bogie: 7.30, axle: 1.10, width: 2.95, height: 4.05, wheelR: .43,
    mass: 46e3, power: 480e3, tractive: 41e3, brake: 1.0, accel: .95, ends: ['HALKALI', 'GEBZE'],
    destinations: ['GEBZE', 'HALKALI', 'AYRILIK ÇEŞMESİ', 'KARTAL', 'PENDİK', 'ATAKÖY']
  },
  M4: {
    id: 'M4', code: 'M4', name: 'M4', long: 'Kadıköy – Sabiha Gökçen Havalimanı', color: '#e5007d', accent: '#e5007d', vmax: 80, vline: 80, platform: 180, halfConst: 8.6, half: 8.6, halfStation: 8.6, halfTunnel: 8.6, halfUnder: 8.6, floor: 1.03, wire: 4.55, wireTunnel: 4.55, kV: '1500 V DC',
    train: 'm4', cars: [4, 8], carsDefault: 8, carLen: 22.52, bodyLen: 21.82, nose: 1.05, unit: 4, coupling: 1.75, bogie: 7.5, axle: 1.05, width: 3.10, height: 3.88, wheelR: .43,
    mass: 36e3, power: 420e3, tractive: 42e3, brake: 1.1, accel: 1.1, ends: ['KADIKÖY', 'S.GÖKÇEN'],
    destinations: ['S.GÖKÇEN', 'KADIKÖY', 'TAVŞANTEPE', 'KARTAL']
  }
};
export const LIVERIES = {
  MR: [{ id: 'standart', name: 'Beyaz, kırmızı, lacivert' }],
  M4: [{ id: 'mavi', name: 'Açık mavi', body: '#7db9e6', dark: '#2b62b5', white: '#eef3f7' }, { id: 'turuncu', name: 'Turuncu', body: '#e8701a', dark: '#a8430d', white: '#f3efe9' }, { id: 'bordo', name: 'Bordo', body: '#8d1230', dark: '#5c0a1e', white: '#f4f4f2' }]
};
export const LINE_COLORS = { MR: '#5a5f5c', MB: '#8a8f93', M1: '#e3172a', M1A: '#e3172a', M1B: '#e3172a', M2: '#00914c', M3: '#00a8e1', M4: '#e5007d', M5: '#7b3f98', M6: '#c0a36a', M7: '#f49ac1', M8: '#4a8fd0', M9: '#ffd200', M11: '#a35aa0', M12: '#90b43c', T1: '#1f3f95', T4: '#f08300', T5: '#8a6fb0' };
