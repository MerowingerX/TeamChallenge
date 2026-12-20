#!/usr/bin/env bash
# Builds the signed Android app and puts it into the web app (frontend/public/android/),
# together with version.json for the in-app update check.
#
# Before a new release: raise versionCode/versionName in frontend/android/app/build.gradle.
# Signing key: simonStore release key via ~/keys/key.properties (never commit, keep a backup!)
# Store release afterwards: ~/simonStore/bin/publish.sh ~/repositories/TrainingsChallenge/frontend/android
set -euo pipefail
cd "$(dirname "$0")/../frontend"

JDK="${JAVA_HOME_21:-$HOME/.local/share/jdk-21}"
[ -x "$JDK/bin/java" ] || { echo "Java 21 fehlt ($JDK)"; exit 1; }
[ -f "$HOME/keys/key.properties" ] || { echo "Signaturschlüssel fehlt (~/keys/key.properties)"; exit 1; }

npx cap sync android
(cd android && JAVA_HOME="$JDK" ./gradlew assembleRelease --console=plain -q)

code=$(grep -oP 'versionCode \K\d+' android/app/build.gradle)
name=$(grep -oP 'versionName "\K[^"]+' android/app/build.gradle)
mkdir -p public/android
cp android/app/build/outputs/apk/release/app-release.apk public/android/challenge.apk
cat > public/android/version.json <<JSON
{ "versionCode": $code, "versionName": "$name", "url": "/android/challenge.apk" }
JSON
echo "Android-App $name ($code) -> frontend/public/android/challenge.apk"
