# App Store metinleri

App Store Connect'e yapıştırmaya hazır metinler. Parantezdeki sayılar Apple'ın karakter sınırlarıdır.

## Türkçe

**Ad (30)**

```
Enlem: Canlı Trafik ve Harita
```

**Alt başlık (30)**

```
Yola çıkmadan trafiği görün
```

**Tanıtım metni (170)**

```
Ev’e ve İş’e kaç dakika, trafik kaç dakika ekliyor, ne zaman çıkarsanız yol daha kısa sürer? Hepsi tek ekranda.
```

**Açıklama (4000)**

```
Enlem, şehirdeki canlı trafiği sade bir harita üzerinde gösterir ve sizi varacağınız yere adım adım götürür.

NE ZAMAN ÇIKMALI?
Enlem yalnızca şu anki süreyi söylemez. Önümüzdeki dört saati karşılaştırır ve biraz beklemenin size kaç dakika kazandıracağını gösterir.

CANLI TRAFİK
• Yavaşlayan yollar turuncu, tıkanan yollar kırmızı
• Ev ve İş için güncel süre ve trafiğin eklediği dakika
• Yoldayken daha hızlı bir yol açılırsa öneri

ADIM ADIM YOL TARİFİ
• Kavşağın gerçek açısını gösteren oklar
• Müziğinizi kesmeden, kısarak konuşan sesli yönlendirme
• Ekran kilitliyken de süren tarif
• Rotadan çıkınca kendiliğinden bulunan yeni yol
• Ücretli yollardan ve otoyollardan kaçınma
• Araba, yürüyüş ve bisiklet
• Yola çıkmadan rotayı baştan sona izleme

TASARIM
• Siyah beyaz, sade bir ekran; renk yalnızca rota ve trafikte
• Üç boyutlu harita ve uydu görünümü
• Siyah, beyaz ve telefonunuza uyan otomatik tema

GİZLİLİK
Hesap yok, reklam yok, takip yok. Ev, İş, son yerleriniz ve yolculuk özetleriniz yalnızca telefonunuzda durur.

Trafik ve yol tarifinin kapsamı bölgeye göre değişir ve internet bağlantısı gerektirir. Arka planda GPS kullanmak pil ömrünü belirgin biçimde kısaltabilir. Rotanızı yola çıkmadan ayarlayın; trafik işaretleri her zaman uygulamadan önce gelir.
```

**Anahtar sözcükler (100)**

```
navigasyon,yol tarifi,yol durumu,rota,sürüş,gps,köprü,istanbul,ankara,izmir,otopark,şarj,konum
```

## English

**Name (30)**

```
Enlem: Live Traffic & Maps
```

**Subtitle (30)**

```
See traffic before you go
```

**Promotional text (170)**

```
How long to Home and Work, how many minutes traffic adds, and when to leave for the shortest trip. All on one screen.
```

**Description (4000)**

```
Enlem shows live city traffic on a clean map and takes you where you are going, turn by turn.

WHEN TO LEAVE
Enlem does more than tell you the time right now. It compares the next four hours and shows how many minutes a short wait would save you.

LIVE TRAFFIC
• Slow roads in orange, jammed roads in red
• Current travel time to Home and Work, and the minutes traffic adds
• A suggestion when a faster route opens up on the way

TURN-BY-TURN DIRECTIONS
• Arrows drawn at the real angle of the junction
• Voice guidance that lowers your music instead of stopping it
• Guidance that continues while the screen is locked
• A new route on its own when you leave the planned one
• Avoid tolls and highways
• Driving, walking and cycling
• Watch the whole route before you set off

DESIGN
• A minimal black and white interface; color only for route and traffic
• 3D map and satellite view
• Black, white and automatic themes

PRIVACY
No account, no ads, no tracking. Home, Work, recent places and trip summaries stay on your phone.

Traffic and directions coverage varies by region and needs an internet connection. Continued use of GPS in the background can dramatically decrease battery life. Set your route before you drive; road signs always come before the app.
```

**Keywords (100)**

```
navigation,directions,gps,route,commute,driving,road,toll,parking,ev,charging,istanbul,turkey
```

## Ortak alanlar

| Alan | Değer |
| --- | --- |
| Kategori | Navigasyon; ikinci: Seyahat |
| Yaş sınıfı | Anketteki bütün sorulara "Yok" (en düşük yaş sınıfı) |
| Gizlilik politikası adresi | `https://hwl2k.github.io/calisma-programi/enlem/#gizlilik` |
| Destek adresi | `https://hwl2k.github.io/calisma-programi/enlem/#destek` |
| Uygulama gizliliği (App Privacy) | **Veri toplanmıyor** (Data Not Collected) |
| Şifreleme sorusu | Sorulmaz; `Info.plist` içinde yanıtlı |
| Lisans sözleşmesi | Özel; metni `lisans.md` içinde |

Gizlilik ve destek sayfası bu depodaki `docs/enlem/` klasöründedir ve `main` dalına birleştirilince yayına girer.

## İnceleme ekibine not (Review Notes)

```
No account or sign-in is needed.

Location is requested "While Using the App". The location and audio background modes are used only during turn-by-turn navigation, so guidance continues while the screen is locked. Both stop when the trip ends.

To review navigation without driving: tap "Where to?", pick any place, tap Directions, then tap the ▶ button. The app previews the whole route with voice guidance.

The map, live traffic, search and directions come from MapKit. The app has no server and collects no data. The license agreement and the in-app "Terms and safety" screen include the real time route guidance notice.
```
