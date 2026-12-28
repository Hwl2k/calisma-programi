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

# iPhone: Safari'den ana ekrana eklenen sürüm (bir sitede yayınlanması gerekir)
W="$T/web"; cp -r "$T/oyun" "$W"; cp "$K"/iphone/* "$W/"
for b in 180 192 512; do convert "$K/ikon.png" -resize $b "$W/ikon-$b.png"; done
sed -i 's|</head>|<link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="ikon-180.png"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Şantiye"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><link rel="stylesheet" href="kur.css"></head>|; s|</body>|<script defer src="kur.js"></script></body>|' "$W/index.html"
grep -q 'kur.js' "$W/index.html" && grep -q 'apple-touch-icon' "$W/index.html"
python3 - "$W" <<'P'
import hashlib,json,os,sys
w=sys.argv[1]; l=sorted(os.path.relpath(os.path.join(d,f),w) for d,_,fs in os.walk(w) for f in fs if f not in('sw.js','index.html','KREDI.md'))
h=hashlib.sha256()
for f in l+['index.html']: h.update(open(os.path.join(w,f),'rb').read())
p=os.path.join(w,'sw.js'); s=open(p).read().replace('__SURUM__',h.hexdigest()[:10]).replace('__DOSYALAR__',json.dumps(['./']+l)); open(p,'w').write(s)
P
rm -rf "$C/web"; cp -r "$W" "$C/web"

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
