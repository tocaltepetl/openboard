#!/bin/sh
# Genera las imágenes para compartir (og.png, 1200×630) desde los SVG de esta carpeta.
# Necesita Inkscape, ImageMagick y la fuente Noto Sans. Uso, desde la raíz: sh assets/og/generar.sh
set -e
cd "$(dirname "$0")/../.."
gen() {
  inkscape "assets/og/$1.svg" --export-type=png --export-filename=.og-tmp.png -w 1200 -h 630 >/dev/null 2>&1
  # Paleta de 64 colores sin tramado: los dibujos son de colores planos y así pesa poco.
  magick .og-tmp.png -strip +dither -colors 64 -define png:compression-level=9 "PNG8:$2"
  rm -f .og-tmp.png
  echo "$2: $(wc -c < "$2") bytes"
}
gen portada og.png
gen comarca comarca/og.png
gen rebote rebote/og.png
gen escalera escalera/og.png
