# Kule Vinç ve Ekskavatör Simülatörü

Tarayıcıda çalışan 3D şantiye simülatörü (Three.js). Kurulum gerekmez: `index.html` bir web sunucusundan açılır (`python3 -m http.server` ile denenebilir). Tüm modeller ve dokular kodla üretilir; dışarıdan model ya da resim yüklenmez.

## İçerik

- **Kule vinç (VT-550 flat-top, 8 t, 56 m):** kafes kule, bom, karşı bom ve beton karşı ağırlıklar, kaldırma tamburu, araba ve makaralar, iki halat düşüşlü kanca bloğu, kabin (koltuk, joystickler, canlı moment ekranı), anemometre, ikaz lambaları, bom üstü yük tabelaları.
- **Vinç fiziği:** ivme sınırlı dönüş/araba/kaldırma sürücüleri, Verlet sarkaç ile yük salınımı, gevşeyebilen halat, rüzgar kuvveti (yüksekliğe göre artar), yük diyagramı ve moment sınırlayıcı (%90 ön uyarı, %100'de kaldırma ve araba dışarı kilidi), kanca üst limiti, sert indirme algılama.
- **Ekskavatör (EX-210, 1,0 m³ kova):** animasyonlu palet pabuçları, zincir dişlisi ve makaralar, eğri karşı ağırlık, ROPS kabin, muz bom, arm, kova, konumdan hesaplanan hidrolik silindirler ve gerçek 4 çubuklu kova bağlantısı, hortumlar, egzoz dumanı, döner ikaz lambası.
- **Kazı:** yükseklik haritalı zemin, bıçak hareketine bağlı kesme hacmi, doğal şev açısı, kamyon kasasına ya da zemine boşaltma, kamyon dolunca gidip geri gelir.
- **Şantiye:** A blok (5 kat karkas, iskele, kalıp), 15 katlı B blok (giydirme cephe, tırmanır kalıp, güvenlik ekranı) ve onun daha yüksek ikinci kule vinci (otomatik çalışır), 6 m derin C blok temel çukuru (palplanş, kuşak kirişi, payandalar, hasır donatı, merdiven kulesi, çukurda çalışan ekskavatör), açık bomlu beton pompası, demir atölyesi, otopark, caddede trafik, yürüyen işçiler.
- **Ekskavatör mekaniği:** devirle orantılı pompa debisi ve fonksiyonlar arası debi paylaşımı, güç/eko mod, otomatik rölanti, zemin katmanları (bitkisel toprak, kil, sert zemin) ve kazı direnci, emniyet valfi, kabarma katsayısı, kova yükünün dönüş ataletine etkisi, bom yere bastırılınca makinenin önden kalkması, yakıt/su ısısı/çalışma saati.
- **Proje paftaları (J):** vaziyet planı (akslar, ölçüler, vinç çalışma yarıçapları, antet) ve hafriyat paftası; hafriyat paftasına kazı alanı çizip kot seçerek projeye ekleme, her alan yeni bir görev olur.
- **Makine kontrol:** bom doğrultusunda kesit, tasarım kotu ve kova ucunun kota farkı; K tuşuyla zeminde kazılacak/kotta/fazla kazı renklendirmesi.
- **Görevler:** 5 vinç görevi (demir paketi, tuğla paleti, çelik kiriş, 6 t jeneratör, beton kovası) ve 2 ekskavatör görevi (hendek kazısı, kamyon yükleme); puan, süre ve yıldız.
- **Kumanda:** klavye (orantılı rampa), oyun kolu, dokunmatik joystick. Kabin, kanca kamerası, dış ve yer görünümü.

## Tuşlar

| | Vinç | Ekskavatör (ISO) |
| --- | --- | --- |
| A / D | Dönüş | Kule dönüşü |
| W / S | Araba dışarı / içeri | Arm dışarı / içeri |
| ↑ / ↓ | Kaldır / indir | Bom kaldır / indir |
| ← / → | — | Kova kapat / boşalt |
| B | Yükü bağla / çöz | — |
| Z / X | Kılavuz halatla döndür | — |
| M | — | Kazı / yürüyüş modu |

Shift hassas mod, C kamera, Tab araç değiştir, G görevler, J proje paftaları, K makine kontrol renkleri, E güç/eko mod, H korna, P duraklat.

`vendor/` klasöründe Three.js r170 (MIT lisanslı) bulunur.
