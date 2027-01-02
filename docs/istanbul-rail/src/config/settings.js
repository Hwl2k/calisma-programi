// Ayarlar ve kalite basamakları. Tarayıcıda saklanır; saklama kapalıysa oyun yine çalışır.
const KEY = 'istanbul-rail:ayar:v1';
export const QUALITY = {
  ultra: { name: 'Ultra', dpr: 2, px: 8.3e6, shadow: 4096, shadowR: 110, bloom: true, smaa: false, msaa: 4, city: 3600, near: 190, detay: 260, tas: [26, 70], terrain: 16000, props: 460, trees: 620, people: 60, ground: 1024, interior: 120, aniso: 16 },
  yuksek: { name: 'Yüksek', dpr: 2, px: 2.6e6, shadow: 2048, shadowR: 90, bloom: true, smaa: false, msaa: 4, city: 2600, near: 125, detay: 150, tas: [15, 42], terrain: 14000, props: 320, trees: 420, people: 46, ground: 1024, interior: 90, aniso: 8 },
  orta: { name: 'Orta', dpr: 1.75, px: 1.6e6, shadow: 1536, shadowR: 70, bloom: true, smaa: false, msaa: 2, city: 1700, near: 62, detay: 85, tas: [9, 28], terrain: 10000, props: 220, trees: 300, people: 30, ground: 512, interior: 60, aniso: 4 },
  dusuk: { name: 'Düşük', dpr: 1.25, px: .9e6, shadow: 0, shadowR: 0, bloom: false, smaa: false, msaa: 0, city: 950, near: 34, detay: 40, tas: [0, 16], terrain: 7000, props: 130, trees: 170, people: 16, ground: 256, interior: 36, aniso: 2 }
};
const phone = Math.min(screen.width, screen.height) < 560;
const DEF = { quality: 'oto', time: 'gunduz', line: 'MR', livery: 'mavi', cars: { MR: 10, M4: 8 }, sound: true, voice: true, shake: true, live: true, hud: true, rain: 0, tiles3d: '', fov: 66 };
export const settings = (() => { try { return Object.assign({}, DEF, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { return { ...DEF }; } })();
let timer = 0;
export function saveSettings() { clearTimeout(timer); timer = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* özel pencere */ } }, 250); }
export const auto = { level: phone ? 'orta' : 'yuksek' }; // 'oto' seçiliyken geçerli basamak; kare hızı düşerse iner
export const quality = () => QUALITY[settings.quality === 'oto' ? auto.level : settings.quality] || QUALITY.orta;
export const isPhone = phone;
