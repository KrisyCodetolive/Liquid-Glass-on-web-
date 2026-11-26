#!/usr/bin/env bash
# Sert le dossier en local et ouvre Chrome dessus.
# (Chrome Flatpak n'a pas accès à ~/Bureau : on passe par http://localhost.)
cd "$(dirname "$0")" || exit 1
PAGE="${1:-tabbar.html}"
PORT="${2:-8765}"
URL="http://localhost:$PORT/$PAGE"

python3 -m http.server "$PORT" --bind 127.0.0.1 >/dev/null 2>&1 &
SERVER=$!
trap 'kill $SERVER 2>/dev/null' EXIT INT TERM
sleep 0.6

echo "Liquid Glass Lab → $URL   (Ctrl+C pour arrêter)"
if flatpak info com.google.Chrome >/dev/null 2>&1; then
  flatpak run com.google.Chrome "$URL" >/dev/null 2>&1 &
elif command -v google-chrome >/dev/null; then google-chrome "$URL" &
elif command -v chromium >/dev/null; then chromium "$URL" &
else xdg-open "$URL" &
fi
wait $SERVER
