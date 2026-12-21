#!/usr/bin/env bash
# Run after assembleRelease and bundleRelease on a disposable emulator.
set -eu
cd "$(dirname "$0")/.."
: "${ANDROID_HOME:?Set ANDROID_HOME to the local SDK}"
: "${ANDROID_SERIAL:?Set ANDROID_SERIAL to the target emulator}"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/build-tools/36.0.0:$PATH"
[[ "$ANDROID_SERIAL" == emulator-* && "$(adb shell getprop ro.kernel.qemu)" == 1 ]] || {
  echo "Use an Android emulator for this test." >&2
  exit 1
}
key="${ANDROID_USER_HOME:-$HOME/.android}/debug.keystore"
sdk="$ANDROID_HOME/platforms/android-36/android.jar"
apk="${PEEVUE_TEST_APK:-$PWD/app/build/outputs/apk/release/app-release-unsigned.apk}"
bundle="$PWD/app/build/outputs/bundle/release/app-release.aab"
src="$PWD/release-check"
python3 check-diagnostics.py "$bundle"
python3 - "$apk" "$bundle" <<'PY'
import sys
from zipfile import ZipFile

with ZipFile(sys.argv[1]) as apk, ZipFile(sys.argv[2]) as bundle:
    code = {n: apk.read(n) for n in apk.namelist() if n.endswith(".dex")}
    shipped = {n.split("/")[-1]: bundle.read(n) for n in bundle.namelist() if n.endswith(".dex")}
    if not code or code != shipped:
        sys.exit("Test APK and release bundle code differ")
PY
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cd "$work"
mkdir classes
javac --release 11 -cp "$sdk" -d classes "$src/Smoke.java"
d8 --min-api 28 --lib "$sdk" classes/com/peevue/check/*.class
aapt2 link -I "$sdk" --manifest "$src/AndroidManifest.xml" -o plain.apk
zip -q plain.apk classes.dex
zipalign -f 4 plain.apk aligned.apk
for input in "$apk" aligned.apk; do
  apksigner sign --ks "$key" --ks-pass pass:android --out test.apk "$input"
  adb install --no-incremental -r test.apk
done
result=$(adb shell am instrument -w com.peevue.check/.Smoke)
echo "$result"
[[ "$result" == *"INSTRUMENTATION_RESULT: verified="* && "$result" == *"INSTRUMENTATION_CODE: -1"* ]]
