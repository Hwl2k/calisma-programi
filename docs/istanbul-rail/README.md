# Peron 34 – İstanbul Ray

Marmaray (Hyundai Rotem E32000) ve M4 (CAF) sürüş oyunu. Three.js r188, WebGL2, derleme adımı yok: klasör bir web sunucusunda olduğu gibi çalışır.

## Kare hızı: hedef 60

- Motor ekranın kare hızını ölçer. 54'ün altına düşerse önce çözünürlüğü küçük adımlarla indirir, sonra parlamayı kapatır, en son kalite basamağını düşürür; rahatlayınca çözünürlüğü geri açar.
- Ekran 30'a kilitliyse (iPhone Düşük Güç Modu) bunu tanır ve görüntüyü boşuna bozmaz.
- Yağmur oturunca gölge geçişi hiç çizilmez. 3B taşlar, bina ayrıntıları ve traversler yalnız göründükleri yerde çizilir.
- **Kalite: Ultra** güçlü bilgisayarlar içindir (Shadow gibi bulut bilgisayarlar dahil). Otomatik kalite Ultra'yı seçmez; menüden açılır.

## Çalıştırma

```
cd docs/istanbul-rail
python3 -m http.server 8080      # sonra tarayıcıda http://localhost:8080
```

`node araclar/paketle.mjs cikti/` tek dosyalık oyunu ve internetsiz çalışma listesini (`sw.js`) üretir; esbuild ister. **Herhangi bir dosya değişince bu komut yeniden çalıştırılmalı**, yoksa ana ekrandaki kopya eski dosyayı kullanır.

iPhone: oyunu https adresinden Safari’de açın, Paylaş → Ana Ekrana Ekle. İlk açılıştan sonra internetsiz çalışır.

## Tuşlar

| Tuş | İş | Tuş | İş |
|---|---|---|---|
| `W` / `S` | çekiş–fren kolu | `R` | Yağmur: Kapalı, Çiseleme, Orta, Sağanak |
| `X` | kolu boşa al | `V` | Silecek: Kapalı, Fasılalı, Yavaş, Hızlı |
| `Boşluk` | acil fren | `T` | son durakta yön değiştir |
| `A` | otomatik sürüş | `F` / `L` | farlar / kabin ışığı |
| `D` | kapılar | `E` | yangın dolabı |
| `H` | korna | `U` | sürüş bilgilerini gizle |
| `1`–`6` | kabin, takip, yakın plan, peron, harita, koridor | `F3` | denetim ekranı |

Kabindeki düğmeler ve ekrandaki Yağmur/Silecek kutuları dokunmayla da çalışır.

## Dosya ağacı ve modül sözleşmesi

Oklar bağımlılık yönüdür: `config`, `core` → `geo` → `kinematics` → `models`, `world`, `fx` → `cab`, `audio`, `ui`, `qa` → `main.js`. Alt katman üst katmanı içe aktarmaz. `three` ve `three/addons` yalnız `core/jsmRegistry.js` içinden gelir.

```
index.html                  açılış ekranı, importmap, hata iletisi
manifest.webmanifest, sw.js ana ekran uygulaması ve internetsiz çalışma
araclar/paketle.mjs         sw.js ve tek dosya üretimi
data/                       OSM ekseni, durak, bina, yol; arazi, su, uydu
modeller/                   e32000.glb, m4.glb, ortak.glb, insan.bin (oyunun eski modelleri)
vendor/three/               Three.js r188 ve kullanılan jsm dosyaları
src/
  main.js                   yükleme, yolculuk, sürüş döngüsü, tuşlar, sürükle-bırak
  config/lines.js           hat ve araç ölçüleri            → LINES, LIVERIES
  config/settings.js        ayarlar, kalite basamakları     → settings, quality()
  core/jsmRegistry.js       jsm kapısı                      → JSM, jsmCheck(), gltfLoader()
  core/engine.js            çizim, kayan başlangıç noktası, bloom, kare hızı bekçisi → Engine
  core/materials.js         PBR malzeme fabrikası           → mat(), glass(), U
  core/rng.js               tohumlu rastgelelik             → mulberry32(), poisson()
  core/util.js              matematik, iş kuyruğu, Türkçe hata metni
  geo/enu.js                enlem/boylam ↔ metre            → latLonToENU(), enuToLatLon()
  geo/dem.js                arazi kotu                      → sampleGroundHeight(x, z)
  geo/spline.js             ray ekseni, kurp, dever, eğim   → RouteSpline
  geo/buildingData.js       OSM / GeoJSON bina verisi
  geo/overpass.js           canlı OSM, yeniden deneme, önbellek
  geo/tiles3d.js            OGC 3D Tiles
  geo/corridorMap.js        Overpass koridoru, yedek, rotalar → liveKoridor(), railRoutes(), RailRoute
  geo/sources.js            kaynak sırası ve dosya bırakma  → Sources
  kinematics/bogie.js       iki bojiye oturan gövde         → Kinematics, flangeGap()
  kinematics/trainDynamics.js çekiş, fren, ATP, ATO         → TrainDynamics
  models/consist.js         dizi                            → Consist
  models/e32000.js, m4.js   araca özgü sayılar
  models/bellows.js         körük köşe gölgelendiricisi     → Bellows
  models/pantograph.js      kol çözümü                      → solvePanto()
  models/fireBay.js         yangın tüpü bölmesi
  models/overrides.js       .glb giydirme, ölçek/pivot düzeltme → loadModel(), applyModel()
  models/cra61.js           CRA61 ekleri (V, kodlar, bayrak, eşik, uyarı şeridi, yangın tüpü) → CRA61, craParts(), drape()
  models/exportGlb.js       adlı parçalarla .glb çıktısı    → buildTrainScene(), exportTrain()
  models/trackParts.js      ray maketinden: 60E1 ray kesiti, B70 travers, W14 bağlantı (yakın, orta, uzak) → railStrips(), sleeperB70(), fastenW14()
  models/partsKit.js, props.js, trainAssets.js, trainMaterials.js
  world/proceduralScatter.js tohumlu serpiştirme            → scatterTrack(), scatterUrban()
  world/pools.js            InstancedMesh havuzları, uzaklık düzeyi, görüş ayıklaması
  world/pbrTextureAtlas.js  PBR doku sentezi                → buildTextures()
  world/buildingGenerator.js bina ve istasyon yapıları      → emitBuilding()
  world/mapGroup.js         koridorun sahne grubu               → class MapGroup
  world/lineside.js         hat kenarı ölçüleri: beton kenar, çit duvarı, panel çit, katener direği
  world/stoneShapes.js      kırma taş kalıpları ve kuşbakışı izdüşümü → protos(), stoneField()
  world/ballastStones.js    tek tek 3B balast taşları          → class BallastStones
  world/track.js, station.js, terrain.js, city.js, corridor.js, signals.js, sky.js, traffic.js, people.js
  fx/windshieldRain.js      ön cam yağmuru                  → WindshieldRain
  fx/wipers.js              silecek kolları                 → Wipers, glassSurface()
  fx/weather.js             dışarıda düşen yağmur           → RainFall
  cab/cab.js, cameras.js    kabin parçaları ve kameralar
  audio/audio.js            sentezlenen sesler
  ui/hud.js, map.js, menu.js, arayuz.css
  qa/selfAudit.js, f3.js    öz denetim ve F3 ekranı
```

## Ön cam yağmuru

- **Silme maskesi** (`wiperMaskRT`, 512×512): kırmızı buğu, yeşil duran damla, mavi su filmi ve lastiğin kenarda bıraktığı boncuk, alfa damla tohumu. Silecek kolunun o karede süpürdüğü açı aralığı gölgelendiriciye verilir; 3B kol ile maske aynı sayıdan döner.
- **Koşan damlalar**: yerçekimi, hıza bağlı hava akımı, takılıp kopma, kıvrılma, birleşme ve silecekle silinme işlemcide hesaplanır; yükseklik ve eğimleri dokuya yazılır.
- **Ana cam**: buğu, duran damla ve ince iz katmanları sahneyi kırar; kenar koyulaşması ve en yakın dört ışığın parıltısı eklenir.
- 0–20 km/sa damlalar durur ve aşağı süzülür; 40 km/sa üstünde cam ortasından yukarı ve dışarı uzar. Tünelde yeni damla düşmez, cam kurur.
- **Kalite: Düşük** basamağında damla sayısı azalır, maske dışındaki dokular yarıya iner ve sahne kopyası alınmaz.

## Sınama listesi

`F3` açıldığında ya da oyun açılırken 37 ölçüm kendiliğinden çalışır. Elle bakılacaklar:

- [ ] İki hat da açılıyor, konsolda hata yok, `F3` ekranında kırmızı satır yok
- [ ] Otomatik sürüş durakta duruyor; kapılar yalnız dururken açılıyor
- [ ] `1`–`5` kameraları; yakın planda boji, körük, pantograf
- [ ] `R` ile dört yağmur, `V` ile dört silecek durumu; kol geçtiği yerde cam temiz
- [ ] 0, 30 ve 90 km/sa’te damla yönü; tünele girince kuruma
- [ ] Kalite Yüksek → Düşük → Yüksek geçişi
- [ ] `.glb`, `.geojson` bırakma; bozuk dosyada Türkçe ileti
- [ ] Telefon dik ve yatay; ana ekrandan internetsiz açılış

## Marmaray CRA61MCF1

Ölçüler `models/cra61.js` içindeki `CRA61` tablosundadır; öz denetimdeki "CRA61MCF1 ölçüleri" satırı modeli bu tabloyla karşılaştırır: ray üstü y = 0, genişlik 2,95 m, yükseklik 4,05 m, baş vagon 20,80 m, ara vagon 19,60 m, zemin 1,15 m, iç tavan 2,18 m, teker 0,86 m, aks 2,20 m, direk aralığı 2,10 m. Her yanda beş kapı vardır.

- Kancalar (`Consist`): `doorOpenProgress` (0–1 ya da `{L, R}`), `wheelAngle`, `bellowsProgress`. Oyun kapıları kendisi yönettiği için `doorOpenProgress` değeri sürüşte oyunun durumuna döner.
- İnceleme araçları (yakın plan → Bütün tren, Yolcu bölmesi, Pantograf): içeri gir / dışarı çık, pantografı indir / kaldır (yalnız dururken; tren hareket edince ya da görünümden çıkınca kalkar), tel kafes, üçgen ve kare sayısı.
- Menü → "Marmaray modelini indir": baş vagon, pantograflı ara vagon, körük ve kaplin. Kök düğüm `Marmaray_CRA61MCF1`; adlar `MCF1_Door_R1_A`, `MCF1_Bogie_F_Wheelset_1`, `Gangway_Bellows`, `Pantograph` biçimindedir. UV, köşe rengi, PBR malzeme ve iki canlandırma (`Doors_Open`, `Wheels_Roll`) içerir.

## Koridor görünümü [6]

Bostancı–Yunus arasında rayın 150 m çevresi ayrı bir sahne grubunda (`mapGroup`) durur: `raylar`, `istasyonlar`, `altgecitler`, `yollar`, `binalar`. Sürüşte çizilmez, oyunun ışıklarını kullanır, kamerası yakın planla aynı OrbitControls'tür. 1 birim = 1 metre (`latLonToXZ`).

- **Veri sırası:** `data/koridor.json` (gerçek OSM kesiti) hemen açılır, ardından dört Overpass sunucusu denenir; gelen yanıt 14 gün saklanır. Hiçbiri yanıt vermezse gömülü harita kalır ve nedeni panelde yazar.
- **Yerel dosya:** Overpass'ten indirilen `.json` (hem `out geom` hem `out body; >; out skel`) panelden ya da sürükleyerek açılır.
- **Rotalar:** `oyun.koridor.routes[i].at(s)` → `{ x, y, z, h }` (metre, radyan); `oyun.koridor.exportRoutes()` ya da paneldeki “Rotayı indir” JSON verir. “Rota treni” bu rotayı sürer.

## Kaynaklar

Harita, hat ve binalar © OpenStreetMap katkıcıları (ODbL). Uydu: EOX Sentinel-2 cloudless. Arazi: açık yükseklik verisi. İnsan modelleri: MakeHuman (CC0). Three.js: MIT.

## Üst yollar

Marmaray hattının üstünden geçen 61 karayolu köprüsü `data/ustyol.json` dosyasındadır; `araclar/ustyol.mjs` bunları OpenStreetMap karolarından çıkarır. Köprünün yeri, genişliği ve yol sınıfı haritadandır. Harita köprü yüksekliği vermediği için tabliye kotu **hesaptır**: ray üstünden 7,45 m yol yüzeyi, %6 rampa (`"kot": "hesap"`). Kod: `src/geo/overpasses.js` (veri, sorgular), `src/world/crossings.js` (geometri).

### Alt geçitler, yaya köprüleri ve ağaçlar

`data/cevre.json` Overture Maps (OpenStreetMap, ODbL) verisinden `araclar/cevre/cevre.py` ile çıkarılır: 66 yol geçişi, 16 yaya köprüsü, 5.019 ağaç. Oyunda 47 alt geçit ve 15 yaya köprüsü kurulur. Kalan geçişlerin çoğu, yol rayın hemen yanında ona paralel gittiği için çizilmez. Yerler ve yol sınıfları haritadandır; yol genişliği sınıftan gelir, yol kotu ve rampalar hesaptır (tabliye altında 4,1 m açıklık). Yarma, zemin resminde saydam bırakılan şeritle açılır (`src/geo/underpasses.js`, `src/world/passages.js`).

Bina tabanları ve yükseklik verisi haritadandır; cephe rengi, balkon ve çıkma yerleri ölçü değil, üretimdir.

## İşlemci çekirdekleri ve otomatik kalite

Sürüş ve çizim ana çekirdektedir. Şehir ve arazi karoları `src/is/isci.js` işçilerinde hesaplanır (telefonda en çok 2, bilgisayarda 3); `src/is/isciler.js` işleri önem sırasıyla dağıtır. Hesap kodu (`src/world/cityTile.js`, `groundTile.js`, `cityGeometry.js`) çizim nesnesi üretmez, three'yi yalnız `src/core/threeCore.js` üzerinden alır. Tarayıcı işçiye izin vermezse ya da işçi durursa aynı kod ana çekirdekte dilim dilim koşar; sonuç aynıdır.

Otomatik kalite: kare hızı düşerse önce çözünürlük, sonra parlama, en son basamak iner. 25 saniye tam çözünürlükte 60 kare sürerse durakta bir üst basamak denenir; 45 saniye dayanırsa kalır, dayanmazsa geri iner ve o gün yeniden denenmez. Telefonda en çok Yüksek, bilgisayarda Ultra seçilir.

## Duyurular

Her güncellemede `src/config/duyurular.js` listesinin başına `no` değeri bir büyük yeni kayıt eklenir, sonra `node araclar/paketle.mjs` çalıştırılır. Açılış ekranında görülmemiş duyuru "Yeni" satırı olarak çıkar; menüde bütün liste vardır. Oyun açıkken yeni sürüm yayınlanırsa (10 dakikada bir ve ekrana dönünce bakılır) "Yeni güncelleme" duyurusu geçer, "Şimdi geç" yeni sürümü indirip açar. Tek dosyalık oyunda ağ denetimi yapılmaz.
