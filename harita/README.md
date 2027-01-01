# Enlem – canlı trafikli harita (iPhone)

Sade, siyah bir harita üzerinde canlı trafiği gösteren, adım adım yol tarif eden iPhone uygulaması. Harita, arama, trafik ve yol tarifi Apple'ın MapKit çatısından gelir; anahtar, sunucu ya da aylık ücret gerekmez.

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
3. Kendi telefonunda denemek için **Signing & Capabilities** bölümünde Apple hesabını seç. Ücretsiz hesap yeter; uygulama yedi gün çalışır, sonra ▶ ile yeniden kurulur.

Mac yoksa: `harita/` içinde her değişiklikte GitHub Actions uygulamayı Apple'ın Xcode'u ile derler, simülatörde baştan sona dolaşır ve ekran görüntülerini çalışmanın **ekranlar** çıktısına koyar.

## Ücretsiz ilk etap

Yılda 99 USD'lik üyelik yalnızca **yayınlamak** için gerekir. Denemek için her derleme iki dosya üretir; ikisi de "Yayın derlemesi" çalışmasının **kurulum** çıktısındadır:

| Dosya | Ne işe yarar |
| --- | --- |
| `Enlem.ipa` | Windows ya da Mac'e kablo ile bağlı gerçek bir iPhone'a kurulur (iOS 18 ve üstü). İmzasızdır; [Sideloadly](https://sideloadly.io/) gibi bir araç onu ücretsiz Apple hesabınla imzalar. |
| `Enlem-simulator.zip` | Bilgisayar yoksa: [Appetize](https://appetize.io/upload) sayfasına yüklenir, uygulama tarayıcıda çalışır. |

Ücretsiz hesapta Apple'ın sınırları: uygulama 7 gün çalışır (yeniden kurunca veriler durur), aynı anda en çok 3 cihaz ve cihaz başına 3 uygulama. Kurduktan sonra iPhone'da **Ayarlar → Gizlilik ve Güvenlik → Geliştirici Modu** açılır.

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

- Her rengin tek bir işi vardır: arayüz **siyah ve beyaz**, **mavi** yalnızca konum ve rota, **yeşil, turuncu ve kırmızı** yalnızca trafik. İlk açılışta siyah tema gelir. Yoğunluk ayrıca çubuk sayısıyla da gösterilir.
- Renkler `Assets.xcassets/Renkler` içinde, açık ve koyu tema için ayrı ayrı durur; yazıların zemine karşıtlığı en az 4,5'tir.
- Yazı tipi iPhone'un kendi sade yazısıdır (San Francisco); kalın yazı az kullanılır.
- Harita kendi renkleriyle çizilir; üstüne örtü konmaz.
- Başlangıç mavi halka, varış siyah iğnedir (koyu temada beyaz). Seçili rota koyu mavi, öteki seçenekler soluk mavidir. MapKit trafiği rotanın üstüne çizer; sıkışık yerler çizginin üzerinde kendiliğinden turuncu ve kırmızı görünür.
- Süre balonunun sivri köşesi anlattığı yola değer; balon işaretleri, düğmeleri ve diğer balonları örtmez, harita kaydırılınca görünen yola taşınır.
- Dükkân ve lokanta simgeleri haritada gösterilmez, çünkü renkleri trafikle karışır; bunlar aramada çıkar.
- Haritanın üstünde canlı bulanıklık kullanılmaz; her karede yeniden hesaplandığı için akıcılığı bozar.
- Navigasyonda kare başına yalnızca imleç ve kamera taşınır; yazılar ancak değişince yenilenir.
