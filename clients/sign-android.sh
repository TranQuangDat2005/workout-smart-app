#!/usr/bin/env bash
set -euo pipefail
umask 077
tools="$ANDROID_HOME/build-tools/37.0.0"
store="$RUNNER_TEMP/workoutsmart.jks"
trap 'rm -f -- "$store"' EXIT
mapfile -t inputs < <(find src-tauri/gen/android/app/build/outputs/apk -type f -name '*-release-unsigned.apk')
[[ ${#inputs[@]} == 1 ]] || { echo 'Expected one unsigned universal APK'; exit 1; }
if [[ "$GITHUB_REF" == refs/tags/v* ]]; then
  : "${STORE_BASE64:?Missing signing keystore}" "${STORE_PASSWORD:?}" "${KEY_ALIAS:?}" "${KEY_PASSWORD:?}"
  printf %s "$STORE_BASE64" | base64 -d > "$store"
  label=release
else
  # An ephemeral key keeps preview builds separate from signed releases.
  export STORE_PASSWORD="$(openssl rand -hex 24)"
  export KEY_PASSWORD="$STORE_PASSWORD"
  KEY_ALIAS=preview
  keytool -genkeypair -storetype PKCS12 -keystore "$store" -alias "$KEY_ALIAS" \
    -storepass:env STORE_PASSWORD -keypass:env KEY_PASSWORD -keyalg RSA -keysize 3072 \
    -dname "CN=WorkoutSmart Preview" -validity 60
  label=preview
fi
mkdir -p out
file="WorkoutSmart-$label.apk"
"$tools/zipalign" -P 16 -f 4 "${inputs[0]}" "$RUNNER_TEMP/aligned.apk"
"$tools/apksigner" sign --ks "$store" --ks-key-alias "$KEY_ALIAS" \
  --ks-pass env:STORE_PASSWORD --key-pass env:KEY_PASSWORD --out "out/$file" "$RUNNER_TEMP/aligned.apk"
"$tools/apksigner" verify --verbose "out/$file"
(cd out && sha256sum "$file" > "$file.sha256")
