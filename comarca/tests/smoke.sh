#!/usr/bin/env bash
# Prueba de humo en Chromium sin interfaz (research R12): juega una partida de IA y una en línea
# simulada, y falla si la página no marca data-humo="ok" con data-errores="0".
set -u
cd "$(dirname "$0")/.."
CHROME="${CHROMIUM:-$(command -v chromium || command -v chromium-browser || command -v google-chrome || true)}"
if [ -z "$CHROME" ]; then echo "No encuentro chromium en el PATH (define CHROMIUM=…)"; exit 1; fi
URL="file://$(pwd)/index.html"
PROFILE="$(mktemp -d)"
trap 'rm -rf "$PROFILE"' EXIT
fail=0
run() {
  local mode="$1" budget="$2"
  local out
  out="$(timeout 180 "$CHROME" --headless --disable-gpu --no-sandbox --no-first-run --user-data-dir="$PROFILE" \
    --virtual-time-budget="$budget" --dump-dom "$URL?humo=$mode" 2>/dev/null)"
  local info
  info="$(printf '%s' "$out" | grep -o 'humo=[a-z]* errores=[0-9]*[^<]*' | head -1)"
  if printf '%s' "$out" | grep -q 'data-humo="ok"' && printf '%s' "$out" | grep -q 'data-errores="0"'; then
    echo "OK   ?humo=$mode  $info"
  else
    echo "FALLO ?humo=$mode  ${info:-sin resultado (no terminó dentro del tiempo virtual)}"
    fail=1
  fi
}
run 1 20000
run red 60000
exit $fail
