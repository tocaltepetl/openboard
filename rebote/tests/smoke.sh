#!/usr/bin/env bash
# Prueba de humo en Chromium sin interfaz: juega tres objetivos en solitario y tres entre dos jugadores
# (con apuestas, una demostración fallida y una exitosa), una en línea simulada (anfitrión e invitado en
# la misma página, con reconexión) y un recorrido por las pantallas a 360 px de ancho (inicio, reglas,
# editor, partida, menú, teclas comunes, tema oscuro, botones de 44 px y tablero sin desplazarse de lado),
# y falla si la página no marca
# data-humo="ok" con data-errores="0".
set -u
cd "$(dirname "$0")/.."
CHROME="${CHROMIUM:-$(command -v chromium || command -v chromium-browser || command -v google-chrome || true)}"
if [ -z "$CHROME" ]; then echo "No encuentro chromium en el PATH (define CHROMIUM=…)"; exit 1; fi
URL="file://$(pwd)/index.html"
fail=0
run() {
  local mode="$1" budget="$2"
  local profile out info
  profile="$(mktemp -d)"
  out="$(timeout 180 "$CHROME" --headless --disable-gpu --no-sandbox --no-first-run --user-data-dir="$profile" \
    --virtual-time-budget="$budget" --dump-dom "$URL?humo=$mode" 2>/dev/null)"
  rm -rf "$profile"
  info="$(printf '%s' "$out" | grep -o 'humo=[a-z]* errores=[0-9]*[^<]*' | head -1)"
  if printf '%s' "$out" | grep -q 'data-humo="ok"' && printf '%s' "$out" | grep -q 'data-errores="0"'; then
    echo "OK    ?humo=$mode  $info"
  else
    echo "FALLO ?humo=$mode  ${info:-sin resultado (no terminó dentro del tiempo virtual)}"
    fail=1
  fi
}
run solo 60000
run varios 60000
run red 120000
run pantallas 60000
exit $fail
