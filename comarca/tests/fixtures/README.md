# Archivos de muestra para migraciones

Aquí van archivos guardados con versiones anteriores de cada formato (`comarca-partida`,
`comarca-tablero`, `comarca-tableros`, `comarca-prefs`, `comarca-copia`).

Cuando un formato pase a la versión `n`, se agrega `migrations[formato][n-1]` en `core.js` y
un archivo de la versión `n-1` en esta carpeta, con una prueba en `tests/formats.test.js` que
compruebe que se abre bien (contracts/formats.md §5).

Hoy todos los formatos están en la versión 1, así que solo hay muestras de la versión actual.
