#!/usr/bin/env bash
# Local development: PocketBase on :8090, Vite dev server on :5173 (proxies /api).
set -euo pipefail
cd "$(dirname "$0")/.."

PB_VERSION=0.40.6
if [ ! -x backend/pocketbase ]; then
  echo "Lade PocketBase $PB_VERSION ..."
  tmp=$(mktemp -d)
  curl -sSL -o "$tmp/pb.zip" "https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/pocketbase_${PB_VERSION}_linux_amd64.zip"
  unzip -oq "$tmp/pb.zip" pocketbase -d backend
  rm -rf "$tmp"
fi
[ -d frontend/node_modules ] || (cd frontend && npm install)

(cd backend && ./pocketbase serve --http 127.0.0.1:8090) &
PB=$!
trap 'kill $PB' EXIT
cd frontend && npx vite
