# Çalışma Programı

Öğretmen ve öğrenci girişli haftalık ders çalışma programı. Google Apps Script üzerinde ücretsiz çalışır.

- **Site:** <https://script.google.com/macros/s/AKfycbwp1a5a1sPHI0htQHCEGRUvwtE-pb7PD51c30ebVnxq5bQPblQrlGIknHz9ap_tc19z/exec>
- **Kısa adres:** <https://hwl2k.github.io/calisma-programi/> (yukarıdaki siteye yönlendirir)
- **Veriler:** Apps Script projesinin kendi saklama alanında ("Komut dosyası özellikleri") sıkıştırılmış olarak durur; her öğrenci için son 8 hafta tutulur. Drive ya da E-Tablolar izni gerekmez. Şifrelerin yalnızca özeti saklanır; bu depoda veri ya da şifre yoktur.

## Klasörler

| Klasör | İçerik |
| --- | --- |
| `apps-script/` | Sitenin kodu: `Kod.gs` (sunucu), `Index.html` (sayfa), `appsscript.json` (ayarlar) |
| `docs/` | GitHub Pages sayfası; kısa adresi siteye yönlendirir |
| `.github/workflows/yayinla.yml` | `apps-script/` değişince siteyi otomatik olarak Google'a yükler |

## Otomatik yayınlama

`main` dalına `apps-script/` içinde bir değişiklik geldiğinde GitHub Actions kodu Google'a yükler ve site adresini yeni sürüme günceller. Bunun için deponun **Settings → Secrets and variables → Actions** bölümünde `CLASPRC_JSON` adlı anahtar bulunmalıdır.

Otomatik yayınlamayı durdurmak için anahtarı silmek ya da Google hesabında <https://myaccount.google.com/permissions> adresinden "clasp" erişimini kaldırmak yeterlidir. Site çalışmaya devam eder.
