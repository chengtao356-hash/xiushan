#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
: "${JAVA_HOME:?Set JAVA_HOME to JDK 17}"
TOOLS="${BUILD_TOOLS:-${ANDROID_HOME:-}/build-tools/35.0.0}"
PLATFORM="${ANDROID_JAR:-${ANDROID_HOME:-}/platforms/android-35/android.jar}"
export PATH="$JAVA_HOME/bin:$PATH"
npm run build:offline
OUT="$PWD/android/build"
mkdir -p "$OUT" "$OUT/res/drawable-nodpi"
tmp=$(mktemp -d "$OUT/tmp.XXXXXXXX")
mkdir -p "$tmp/classes"
cp public/icon192.png "$OUT/res/drawable-nodpi/icon.png"
"$TOOLS/aapt2" compile --dir "$OUT/res" -o "$tmp/resources.zip"
"$TOOLS/aapt2" link -I "$PLATFORM" --manifest android/AndroidManifest.xml -A standalone -o "$tmp/base.apk" "$tmp/resources.zip"
javac -encoding UTF-8 -source 8 -target 8 -bootclasspath "$PLATFORM:$TOOLS/core-lambda-stubs.jar" -d "$tmp/classes" android/src/*.java
"$TOOLS/d8" --min-api 29 --lib "$PLATFORM" --output "$tmp" "$tmp/classes/cn/xiujian/repair/"*.class
(cd "$tmp" && zip -q -0 base.apk classes.dex)
"$TOOLS/zipalign" -f 4 "$tmp/base.apk" "$tmp/aligned.apk"
umask 077
mkdir -p .signing
if [ ! -f .signing/xiujian.p12 ]; then
  if [ ! -f .signing/password ]; then openssl rand -hex 24 > .signing/password; fi
  keytool -genkeypair -keystore .signing/xiujian.p12 -storetype PKCS12 -storepass:file .signing/password \
    -keyalg RSA -keysize 3072 -alias xiujian -dname 'CN=Xiujian Local' -validity 10000
fi
"$TOOLS/apksigner" sign --ks .signing/xiujian.p12 --ks-key-alias xiujian --ks-pass file:.signing/password --out "$OUT/Xiujian.apk" "$tmp/aligned.apk"
"$TOOLS/apksigner" verify --verbose "$OUT/Xiujian.apk"
echo "$OUT/Xiujian.apk"
