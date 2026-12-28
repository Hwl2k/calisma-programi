#!/usr/bin/env bash
# santiye/ klasöründen iPad paketi ve (Android SDK varsa) APK üretir.
#   ./hazirla.sh <çıktı klasörü>
# APK için: ANDROID_BT=build-tools klasörü, ANDROID_JAR=android.jar, ANAHTAR=imza dosyası, ANAHTAR_SIFRE=parola
set -euo pipefail
K=$(cd "$(dirname "$0")" && pwd); C=${1:?çıktı klasörü gerekli}; mkdir -p "$C"; C=$(cd "$C" && pwd)
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT

mkdir "$T/oyun"; cp -r "$K"/../santiye/. "$T/oyun/"; cp -r "$K/font" "$T/oyun/font"
# İnternetten gelen yazı tipi yerine paketteki kullanılır
sed -i 's|<link rel="stylesheet" href="https://fonts.googleapis.com[^>]*>|<link rel="stylesheet" href="font/font.css">|' "$T/oyun/index.html"
if grep -qE '(src|<link[^>]*href)="https?:' "$T/oyun/index.html"; then echo "Oyun hâlâ internetten dosya istiyor" >&2; exit 1; fi

A="$T/Santiye.swiftpm"; mkdir "$A"; cp "$K"/apple/*.swift "$A/"; cp -r "$T/oyun" "$A/Oyun"
I="$A/Assets.xcassets/AppIcon.appiconset"; mkdir -p "$I"; cp "$K/ikon.png" "$I/ikon.png"
echo '{"info":{"author":"xcode","version":1}}' > "$A/Assets.xcassets/Contents.json"
echo '{"images":[{"filename":"ikon.png","idiom":"universal","platform":"ios","size":"1024x1024"}],"info":{"author":"xcode","version":1}}' > "$I/Contents.json"
rm -f "$C/Santiye.swiftpm.zip"; (cd "$T" && zip -qr "$C/Santiye.swiftpm.zip" Santiye.swiftpm)

if [ -n "${ANDROID_BT:-}" ]; then
  R="$T/res"; cp -r "$K/android/res" "$R"
  for b in mdpi:48 hdpi:72 xhdpi:96 xxhdpi:144 xxxhdpi:192; do mkdir -p "$R/mipmap-${b%:*}"; convert "$K/ikon.png" -resize ${b#*:} "$R/mipmap-${b%:*}/ikon.png"; done
  mkdir "$T/assets" "$T/cls" "$T/dex"; cp -r "$T/oyun" "$T/assets/oyun"
  "$ANDROID_BT/aapt2" compile --dir "$R" -o "$T/res.zip"
  "$ANDROID_BT/aapt2" link -I "$ANDROID_JAR" --manifest "$K/android/AndroidManifest.xml" -A "$T/assets" -o "$T/a.apk" "$T/res.zip"
  javac -Xlint:deprecation -source 11 -target 11 -classpath "$ANDROID_JAR" -d "$T/cls" $(find "$K/android/src" -name '*.java')
  "$ANDROID_BT/d8" --release --min-api 26 --lib "$ANDROID_JAR" --output "$T/dex" $(find "$T/cls" -name '*.class')
  (cd "$T/dex" && zip -q "$T/a.apk" classes.dex)
  "$ANDROID_BT/zipalign" -f 4 "$T/a.apk" "$T/b.apk"
  "$ANDROID_BT/apksigner" sign --ks "$ANAHTAR" --ks-pass env:ANAHTAR_SIFRE --out "$C/Santiye.apk" "$T/b.apk"
  "$ANDROID_BT/apksigner" verify "$C/Santiye.apk"
fi
ls -lh "$C"
