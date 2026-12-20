#!/usr/bin/env bash
# Called by ~/simonStore/bin/publish.sh after a successful store publish:
#   simonstore-post-publish.sh <apk> <package> <versionCode> <versionName>
# Mirrors the APK to the challenge server, where the players download it
# (https://challenge.onlinesimon.duckdns.org/android/challenge.apk) and where the
# app checks for updates (version.json). No container rebuild: the directory is
# bind-mounted into the app container (deploy/docker-compose.yml).
set -euo pipefail

APK="$1" PKG="$2" VCODE="$3" VNAME="$4"
HOST="${CHALLENGE_SSH_HOST:-hetzner-8gb}"
DIR="/home/landlord/trainingschallenge/downloads/android"
URL="https://challenge.onlinesimon.duckdns.org"

[[ "$PKG" == "de.merowingerx.trainingschallenge" ]] || { echo "  unexpected package $PKG"; exit 1; }

TMP="$(mktemp)"
trap 'rm -f "$TMP"' EXIT
printf '{ "versionCode": %s, "versionName": "%s", "url": "/android/challenge.apk" }\n' "$VCODE" "$VNAME" > "$TMP"

echo "  uploading $VNAME ($VCODE) to $HOST:$DIR"
ssh -o BatchMode=yes "$HOST" "mkdir -p '$DIR'"
scp -q -o BatchMode=yes "$APK" "$HOST:$DIR/challenge.apk.new"
scp -q -o BatchMode=yes "$TMP" "$HOST:$DIR/version.json.new"
# APK first, then version.json: an app that sees the new version must find the new file.
ssh -o BatchMode=yes "$HOST" "cd '$DIR' && chmod 644 *.new && mv -f challenge.apk.new challenge.apk && mv -f version.json.new version.json && chown -R landlord:landlord '$DIR'"

want="$(sha256sum < "$APK" | cut -d' ' -f1)"
got="$(curl -fsS --max-time 60 "$URL/android/challenge.apk" | sha256sum | cut -d' ' -f1)"
[[ "$want" == "$got" ]] || { echo "  ERROR: download on $URL does not match the published APK"; exit 1; }
echo "  ok: $URL/android/challenge.apk = $VNAME ($VCODE)"
