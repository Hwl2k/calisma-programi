# Şantiye uygulama paketleri

`hazirla.sh`, `../santiye` içindeki oyunu uygulama paketlerine çevirir. Hepsi internetsiz çalışır.

- `Santiye.swiftpm.zip`: iPad'de Swift Playgrounds ya da Mac'te Xcode ile açılır.
- `web/`: iPhone için. `docs/santiye` olarak GitHub Pages'te yayınlanır, Safari'den ana ekrana eklenir.
- `Santiye.apk`: Android 8 ve üstü.

APK için Android build-tools 35 ve `android-35/android.jar` gerekir; değişkenler `hazirla.sh` başında yazıyor.
İmza dosyası depoya konmaz. Farklı imzayla derlenen APK eskisinin üstüne kurulmaz, önce eskisi silinmelidir.

Yazı tipi Barlow, SIL Open Font License (`font/OFL.txt`).
