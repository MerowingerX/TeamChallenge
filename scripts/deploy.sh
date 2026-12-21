#!/usr/bin/env bash
# Deploys the web app + backend to the Hetzner server and checks that the
# challenge site and the other services on that server are fine afterwards.
# (Android app releases go through the simonStore, see README.)
#
#   scripts/deploy.sh
set -euo pipefail
cd "$(dirname "$0")/.."

HOST="${CHALLENGE_SSH_HOST:-hetzner-8gb}"
DIR="/home/landlord/trainingschallenge"
URL="https://challenge.onlinesimon.duckdns.org"

commit="$(git rev-parse --short HEAD)"
dirty=false; [[ -n "$(git status --porcelain --untracked-files=no)" ]] && dirty=true
printf '{ "commit": "%s", "dirty": %s, "date": "%s" }\n' "$commit" "$dirty" "$(date -u +%FT%TZ)" > frontend/build-info.json
trap 'rm -f frontend/build-info.json "$TGZ"' EXIT
$dirty && echo "Hinweis: nicht committete Änderungen, Version wird als $commit* angezeigt."

TGZ="$(mktemp --suffix=.tgz)"
tar --exclude=node_modules --exclude=frontend/android --exclude=backend/pb_data --exclude=backend/pb_public \
    --exclude=backend/pocketbase --exclude=.git --exclude=downloads -czf "$TGZ" .

echo "Hochladen und bauen auf $HOST ..."
scp -q -o BatchMode=yes "$TGZ" "$HOST:/tmp/trainingschallenge.tgz"
ssh -o BatchMode=yes "$HOST" "set -e; cd $DIR && tar -xzf /tmp/trainingschallenge.tgz && rm /tmp/trainingschallenge.tgz \
  && chown -R landlord:landlord . && cd deploy && docker compose up -d --build 2>&1 | tail -1" 2>&1 | grep -v openclaw

echo "Prüfen ..."
for i in $(seq 1 20); do
  curl -fsS --max-time 5 "$URL/api/health" >/dev/null 2>&1 && break
  sleep 2
done
curl -fsS --max-time 10 "$URL/api/health" >/dev/null && echo "  Challenge: ok ($URL)" || { echo "  Challenge: FEHLER"; exit 1; }
ssh -o BatchMode=yes "$HOST" 'docker ps --filter name=sportplatz-buchung --format "  Platzbuchung: {{.Status}}"' 2>&1 | grep -v openclaw
echo "  Version: $commit$($dirty && echo '*')"
