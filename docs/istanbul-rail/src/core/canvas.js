// 2B çizim yüzeyi: sayfada <canvas>, işçi çekirdekte OffscreenCanvas.
export const canvas = (w, h = w) => { let c; if (typeof document === 'undefined') c = new OffscreenCanvas(w, h); else { c = document.createElement('canvas'); c.width = w; c.height = h; } return [c, c.getContext('2d', { willReadFrequently: true })]; };
