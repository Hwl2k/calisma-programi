// Oyun içi duyurular, en yenisi en üstte. Yeni güncellemede buraya bir kayıt eklenir; `node araclar/paketle.mjs` bundan duyurular.json üretir,
// açık oyunlar o dosyayı izleyip "yeni güncelleme" duyurusu geçer. `no` her güncellemede bir artar.
export const DUYURULAR = [
  { no: 4, tarih: '2 Ocak 2027', baslik: 'Raylar ve taşlar yenilendi', maddeler: ['Gerçek kesitli 60E1 raylar: parlak yuvarlanma şeridi, paslı gövde', 'Kavisli B70 beton traversler ve tek tek yaylı W14 ray bağlantıları', 'Köşeli kırma taş balast; ray kenarındaki taşlara pas tozu siniyor'] },
  { no: 3, tarih: '2 Ocak 2027', baslik: 'Telefonun öbür çekirdekleri de çalışıyor', maddeler: ['Şehir ve arazi artık ayrı işlemci çekirdeklerinde kuruluyor: sürüşte daha az takılma', 'Yolculuk daha çabuk açılıyor', 'Otomatik kalite artık yalnız inmiyor: telefon rahatsa durakta kendiliğinden yükseliyor', 'Kaç çekirdeğin çalıştığı Menü → Kalite altında yazıyor'] },
  { no: 2, tarih: '2 Ocak 2027', baslik: 'Gerçek üst yollar ve Bostancı–Yunus koridoru', maddeler: ['Marmaray hattının üstünden geçen 61 gerçek karayolu köprüsü: rampa, ayak, korkuluk, lamba ve araçlarıyla', 'Koridor haritası Bostancı’dan Yunus’a uzadı; duraklar gerçek sırasında', 'Yeni güncelleme gelince oyunda duyuru çıkıyor'] },
  { no: 1, tarih: '2 Ocak 2027', baslik: 'Marmaray treni yenilendi', maddeler: ['Türk bayrağı, CRA61MCF1 kodu ve yan Marmaray logosu', 'Sürücü kapısı tutamakları, kaplin ızgarası', 'Kapı ve acil düğmesi panosu, zemin uyarı etiketi, camlı yangın tüpü dolabı'] }
];
