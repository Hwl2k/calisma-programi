# Enlem – canlı trafikli harita (iPhone)

Koyu, sade bir harita üzerinde canlı trafiği gösteren, adım adım yol tarif eden iPhone uygulaması. Harita, arama, trafik ve yol tarifi Apple'ın MapKit çatısından gelir; anahtar, sunucu ya da aylık ücret gerekmez.

## Neler yapar

- **Canlı trafik:** Yavaşlayan yollar turuncu, tıkanan yollar kırmızı.
- **Ev ve İş:** Açılışta güncel süre ve trafiğin eklediği dakika.
- **Ne zaman çıkmalı?** Önümüzdeki dört saatte çıkış saatine göre yol süresi ve kazanılacak dakika.
- **Rota:** En çok üç seçenek; araba, yürüyüş, bisiklet; ücretli yol ve otoyoldan kaçınma.
- **Navigasyon:** Yolu izleyen eğik kamera, kavşağın gerçek açısıyla çizilen ok, Türkçe ses, rotadan çıkınca yeni yol, trafik değişince daha hızlı yol önerisi. Ekran kilitliyken de sürer.
- **Önizleme:** ▶ düğmesi rotayı yola çıkmadan baştan sona izletir.
- **Gizlilik:** Hesap, reklam ve takip yok; kayıtlı yerler yalnızca telefonda durur.

Türkçe ve İngilizcedir. iOS 18 ve üstü, iPhone, dikey ekran.

## Açmak ve denemek

1. Mac'te **Xcode 26** ya da üstüyle `Enlem.xcodeproj` dosyasını aç.
2. Üstten bir iPhone simülatörü seç ve ▶ düğmesine bas.
3. Kendi telefonunda denemek için **Signing & Capabilities** bölümünde Apple hesabını seç.

Mac yoksa: `harita/` içinde her değişiklikte GitHub Actions uygulamayı Apple'ın Xcode'u ile derler, simülatörde baştan sona dolaşır ve ekran görüntülerini çalışmanın **ekranlar** çıktısına koyar.

## App Store'a çıkmak

1. [Apple Developer Program](https://developer.apple.com/programs/) üyeliği al (yılda 99 USD).
2. `Config/Enlem.xcconfig` içinde adı, paket kimliğini ve ekip kimliğini yaz. **Paket kimliği ilk yüklemeden sonra değiştirilemez.**
3. App Store Connect'te yeni uygulama aç; metinleri `magaza/metinler.md`, sözleşmeyi `magaza/lisans.md` dosyasından al.
4. `docs/enlem/` sayfasının yayında olması için bu dalı `main` ile birleştir; gizlilik ve destek adresleri oradadır.
5. Xcode'da **Product → Archive → Distribute App**.

Bilinmesi gerekenler:

- Apple, yalnızca harita erişimi için para alınmasına izin vermez; ücret ancak uygulamanın kendi özellikleri için alınabilir.
- Haritadaki Apple logosu ve "Yasal" bağlantısı hiçbir ekranda örtülmemelidir.
- Mağaza metinlerinde başka markaların adı geçmemelidir.
- Apple bir telefonun dakikada en fazla 50 yol tarifi istemesine izin verir; uygulama bu sınırı kendisi sayar.

## Klasörler

| Klasör | İçerik |
| --- | --- |
| `Enlem/App` | Açılış, ekranlar arası akış, alt panel |
| `Enlem/Map` | Tek harita görünümü, rota çizgisi, konum imleci, kare saati |
| `Enlem/Features` | Ana panel, arama, yer kartı, rota, navigasyon, ayarlar |
| `Enlem/Design` | Renk, yazı, düğme ve dönüş oku |
| `Enlem/Services` | Konum, yol tarifi, arama, ses, kayıtlı yerler |
| `EnlemCore` | Ekrandan bağımsız mantık: rota geometrisi, yönlendirme, trafik. Linux'ta da `swift test` ile denenir |
| `EnlemUITests` | Uygulamayı simülatörde baştan sona dolaşan testler |
| `magaza` | App Store metinleri, sözleşme ve simgenin kaynağı |

## Tasarım kuralları

- Arayüz siyah ve beyazdır; **renk yalnızca trafiği anlatır.** Yoğunluk ayrıca çubuk sayısıyla da gösterilir.
- Haritanın kendi renkleri de soldurulur (koyu temada kömür siyahı, açık temada kırık beyaz); örtü trafiğin altında kaldığı için trafik canlı görünür.
- Başlangıç daire, varış karedir.
- Seçili rota düz beyaz çizgidir (açık temada siyah). MapKit trafiği rotanın üstüne çizer; sıkışık yerler çizginin üzerinde kendiliğinden turuncu ve kırmızı görünür.
- Süre balonunun sivri köşesi anlattığı yola değer; balon işaretleri, düğmeleri ve diğer balonları örtmez, harita kaydırılınca görünen yola taşınır.
- Dükkân ve lokanta simgeleri haritada gösterilmez, çünkü renkleri trafikle karışır; bunlar aramada çıkar.
- Haritanın üstünde canlı bulanıklık kullanılmaz; her karede yeniden hesaplandığı için akıcılığı bozar.
- Navigasyonda kare başına yalnızca imleç ve kamera taşınır; yazılar ancak değişince yenilenir.
