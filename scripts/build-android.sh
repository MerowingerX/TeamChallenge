#!/usr/bin/env bash
# Builds the signed Android app locally (for testing on a device via adb).
# Releases go through the simonStore instead, which also updates the download on
# the challenge server (frontend/android/simonstore-post-publish.sh):
#
#   # raise versionCode/versionName in frontend/android/app/build.gradle first
#   ~/simonStore/bin/publish.sh ~/repositories/TrainingsChallenge/frontend/android
set -euo pipefail
cd "$(dirname "$0")/../frontend"
[ -f "$HOME/keys/key.properties" ] || { echo "Signaturschlüssel fehlt (~/keys/key.properties)"; exit 1; }
npx cap sync android
(cd android && ./gradlew assembleRelease --console=plain -q)
echo "APK: frontend/android/app/build/outputs/apk/release/app-release.apk"
