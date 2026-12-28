// Ana ekrana ekleme kutusu ve internetsiz kullanım
(() => {
  const uygulama = navigator.standalone || matchMedia('(display-mode: standalone)').matches, ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const kutu = document.createElement('div'); kutu.id = 'kur'; kutu.setAttribute('role', 'status');
  const yaz = (b, m) => { kutu.replaceChildren(); const x = document.createElement('b'), p = document.createElement('span'), k = document.createElement('button'); x.textContent = b; p.textContent = m; k.textContent = 'Kapat'; k.onclick = () => kutu.remove(); kutu.append(x, p, k); document.body.append(kutu); };
  if (!uygulama && ios) yaz('Uygulama gibi kur', 'Safari\'de Paylaş düğmesine, sonra "Ana Ekrana Ekle"ye dokun. Oyunu ana ekrandaki simgeden aç.');
  document.getElementById('go')?.addEventListener('click', () => kutu.remove());
  if (!('serviceWorker' in navigator)) return;
  const ilk = !navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then(async () => { await navigator.serviceWorker.ready; navigator.storage?.persist?.(); if (ilk && uygulama && !document.getElementById('title').hidden) { yaz('İndirildi', 'Oyun artık internetsiz de açılır.'); setTimeout(() => kutu.remove(), 5000); } }).catch(e => console.warn('İnternetsiz kayıt olmadı', e));
})();
