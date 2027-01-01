# Çalışma Programı

Yönetici, koç ve öğrenci girişli YKS çalışma portalı: haftalık program, deneme takibi, konu takibi ve analizi, yapay zeka asistanı. Google Apps Script üzerinde ücretsiz çalışır; telefonda uygulama gibi açılır.

- **Site:** <https://script.google.com/macros/s/AKfycbwp1a5a1sPHI0htQHCEGRUvwtE-pb7PD51c30ebVnxq5bQPblQrlGIknHz9ap_tc19z/exec>
- **Kısa adres:** <https://hwl2k.github.io/calisma-programi/> (yukarıdaki siteye yönlendirir)
- **Veriler:** Apps Script projesinin kendi saklama alanında ("Komut dosyası özellikleri") sıkıştırılmış olarak durur; her öğrenci için son 8 hafta ve son 80 deneme tutulur. Drive ya da E-Tablolar izni gerekmez. Şifrelerin yalnızca özeti saklanır; bu depoda veri ya da şifre yoktur.

## Roller

| Rol | Ne yapar |
| --- | --- |
| **Yönetici** | Koç ve öğrenci hesaplarını açar, öğrencileri koçlara bağlar, herkesi görür. Kurum adını ve yapay zeka anahtarını **Ayarlar**'dan girer. İlk kurulan hesap yöneticidir. |
| **Koç** | Yalnızca kendisine bağlı öğrencileri görür. Koç Paneli'nde dikkat gerektiren öğrencileri (giriş yapmayan, programı geride kalan, neti düşen) görür; program, konu takibi ve denemeleri düzenler. |
| **Öğrenci** | Kendi Ana Sayfa, Program, Denemeler, Konular ve Asistan bölümlerini görür. Kendi programını kurar (görev ve ders ekler, hedef soru ve saati, notu yazar); ✓/✗, çözülen soru, konu işaretleri ve deneme sonuçlarını girer. Koçu aynı programı görür ve düzenler. |

## Öğrencinin kendi kaydı

Giriş ekranındaki **Kayıt ol** ile öğrenci kendi hesabını açar (şifre en az 6 karakter), hemen girer ve programını kendisi kurar. Bu öğrenciler koçsuz başlar; yönetici Öğrenciler sayfasından bir koça bağlayabilir. Yönetici **Ayarlar → Kurum** bölümünden kaydı kapatabilir. Saatte en fazla 30 yeni kayıt alınır; saklama alanı %90 dolunca kayıt durur.

## Bölümler

- **Program:** Hafta özeti (yüzde halkası, görev, soru ve saat), 7 günlük hafta panosu (telefonda yana kaydırılır), gün görünümünde ilerleme çubuklu görev kartları ve isteyene Excel benzeri tablo.
- **Denemeler:** TYT, AYT ve branş denemeleri; ders ders doğru/yanlış, otomatik net, gidişat grafiği ve her dersin yanlış yapılan konuları.
- **Konular:** Müfredattaki konuların takibi ve **Analiz**: son denemelerde en sık yanlış yapılan konular, ders bazlı net değişimi, haftalık çözülen soru grafiği.
- **Kayıp net analizi ve puan tahmini:** Son denemede ders ders yanlışlardan kaybedilen net, başarı yüzdesi ve İyi/Orta/Kritik durumu; son TYT ve AYT denemesine göre yaklaşık TYT/SAY/EA/SÖZ puanı ve koçun girdiği hedef puana uzaklık.
- **Tema:** Üç tema var: Yeşil (varsayılan; beyaz zemin, siyah düğmeler, yeşil vurgular), Koyu (Abacus'ta hazırlanan YKS Takip tasarımı) ve Mavi. Sağ üstteki hesap menüsünden seçilir.
- **Asistan:** Google Gemini ile çalışan yapay zeka. Öğrencinin programını, denemelerini ve konu takibini görür; soru fotoğrafını adım adım çözer. Öğrencinin adı yapay zekaya gönderilmez.

## Yapay zeka asistanını açmak (ücretsiz)

1. <https://aistudio.google.com/apikey> adresinden **Create API key** ile ücretsiz bir Gemini anahtarı al.
2. Sitede yönetici olarak gir: **Ayarlar → Yapay zeka asistanı** bölümüne yapıştır, **Kaydet**, sonra **Bağlantıyı dene**.

Anahtar yalnızca sunucuda saklanır. Ücretsiz katmanda günlük kullanım sınırı vardır; öğrenci başına 6 saatte en fazla 40 mesaj gönderilebilir.

### Bir kerelik izin

Asistan, Google'ın dış bağlantı (UrlFetchApp) iznini kullanır. Bu sürüm yayınlandıktan sonra bir kez:

1. <https://script.google.com> adresinde projeyi aç.
2. Üstteki işlev listesinden **`yetkilendir`**'i seç ve **Çalıştır**'a bas.
3. Google'ın gösterdiği izin ekranında hesabını seçip izin ver ("Gelişmiş → güvenli olmayana git" uyarısı kendi projen için çıkar).

Bu izin verilene kadar site açılmayabilir.

## Klasörler

| Klasör | İçerik |
| --- | --- |
| `apps-script/` | Sitenin kodu: `Kod.gs` (sunucu), `Index.html` (sayfa iskeleti), `Stil.html` (tasarım), `Js*.html` (sayfa kodu, bölüm bölüm), `appsscript.json` (ayarlar) |
| `docs/` | GitHub Pages sayfası; kısa adresi siteye yönlendirir |
| `.github/workflows/yayinla.yml` | `apps-script/` değişince siteyi otomatik olarak Google'a yükler |
| `docs/harita/` | Enlem'in web sürümü: <https://hwl2k.github.io/calisma-programi/harita/>. Kurulum ve ücret istemez; canlı trafik için Ayarlar'dan ücretsiz TomTom anahtarı girilir, anahtar yalnızca o telefonda durur |
| `harita/` | Bu siteden bağımsız ayrı bir proje: Enlem, canlı trafikli iPhone haritası ([kılavuzu](harita/README.md)). Gizlilik ve destek sayfası `docs/enlem/` içindedir |

## Otomatik yayınlama

`main` dalına `apps-script/` içinde bir değişiklik geldiğinde GitHub Actions kodu Google'a yükler ve site adresini yeni sürüme günceller. Bunun için deponun **Settings → Secrets and variables → Actions** bölümünde `CLASPRC_JSON` adlı anahtar bulunmalıdır.

Otomatik yayınlamayı durdurmak için anahtarı silmek ya da Google hesabında <https://myaccount.google.com/permissions> adresinden "clasp" erişimini kaldırmak yeterlidir. Site çalışmaya devam eder.
