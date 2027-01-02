# Ray maketi

İki demiryolu hattının gerçek ölçülü 3B maketi. Derleme adımı yok; three.js `../istanbul-rail/vendor` klasöründen gelir.

```
cd docs && python3 -m http.server 8080   # http://localhost:8080/ray-maketi/
```

| | Beton traversli (düz) | Ahşap traversli (kurp) |
|---|---|---|
| Ray | 60E1, 172 mm | 136RE, 185,7 mm |
| Travers | B70, 2600 × 300 mm, 600 mm aralık | 2591 × 229 × 178 mm, 495 mm aralık |
| Bağlantı | W14, Skl 14 yay, tirfon | bağlama plakası, ray çivisi, cebire |

Kurp yarıçapı (26 m) makete sığsın diye gerçeğinden çok küçüktür.

## Dosyalar

- `modeller/ray-beton.glb` (6,00 m) ve `modeller/ray-ahsap.glb` (4,95 m): tek hatlı parça. Z ekseninde boyu kadar kaydırılıp uç uca dizilir. Birim metre, y = 0 travers üstü. Düğümler: `ray`, `baglanti`, `travers`, `balast`, `alt-balast`.
- `src/parca.js` ray kesitleri ve tek tek parçalar · `src/hat.js` hattın dizilişi · `src/doku.js` malzemeler · `src/aktar.js` .glb çıktısı · `src/ana.js` görüntüleyici.
