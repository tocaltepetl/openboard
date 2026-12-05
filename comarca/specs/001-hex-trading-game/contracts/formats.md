# Contract: formatos guardados y compartidos

Todo formato lleva versión. Todo lo que se lee desde fuera pasa por un decodificador estricto que
**nunca lanza**: devuelve `{ok:false, error}` y la UI muestra un toast y deja la partida actual
intacta (FR-029, principio V).

## 1. URL (FR-027)

```text
index.html#v=1&s=K7PQ3M
index.html#v=1&s=K7PQ3M&modo=diseñar    (opcional: abre el modo Diseñar)
```

- Solo lleva la **semilla**: ni estado, ni manos, ni jugadores.
- `decodeUrl`: `v` debe ser un entero conocido (1). `s` pasa por `parseSeed`. Las claves
  desconocidas se ignoran. Si es inválida, se ignora con el aviso «El enlace no es válido; se
  abrió tu partida».
- Abrir un enlace cuya semilla ≠ la de la partida propia muestra el diálogo «Empezar partida
  nueva con el tablero K7PQ3M», que usa la ranura `comarca-ajena-v1` y no toca
  `comarca-partida-v1` (FR-028).
- Botón «Copiar enlace»: `navigator.clipboard.writeText`, con un respaldo de campo seleccionable.

## 2. Archivo de partida `.json` y `localStorage["comarca-partida-v1"]`

```json
{
  "format": "comarca-partida",
  "v": 1,
  "seed": "K7PQ3M",
  "config": {
    "mode": "local",
    "players": [
      { "name": "Ana", "color": 0, "kind": "human", "aiLevel": null },
      { "name": "Robot 1", "color": 1, "kind": "ai", "aiLevel": "normal" }
    ]
  },
  "board": null,
  "actions": [ { "type": "placeSettlement", "seat": 0, "vertex": 12 } ],
  "snapshot": { "...": "estado Game en caché (opcional, se descarta si no coincide)" }
}
```

- `board` es `null` con un tablero al azar (sale de `seed`) o un `Board` completo si es diseñado.
- `decodeSave(text)`:
  1. Hace `JSON.parse` dentro de `try` y comprueba que `format === "comarca-partida"`.
  2. `migrate`: aplica `migrations[v]` hasta llegar a `FORMAT_VERSION`. Si `v` > el actual, sale
     `"version-futura"`.
  3. Valida la forma: semilla, de 3 a 4 jugadores, nombres de 1 a 20 caracteres, colores
     distintos, `board` vía `validateBoard` y `actions` como arreglo de ≤ 20 000 elementos.
  4. Hace `newGame` y aplica cada acción con `apply`. Si la acción `k` falla, devuelve
     `{ok:true, state: estadoHasta(k-1), warnings:["acciones-invalidas", k]}` y la UI ofrece
     abrirla hasta ahí.
- Nombre del archivo descargado: `comarca-K7PQ3M-turno-23.json`.
- Tope de tamaño al abrir: 2 MB.

## 3. Archivo de tablero `.json` y `localStorage["comarca-tableros-v1"]`

```json
{ "format": "comarca-tablero", "v": 1, "name": "Isla del norte",
  "board": { "tiles": [{ "type": "wood", "number": 6 }], "ports": ["any"], "origin": "custom" } }
```

`decodeBoardFile` valida con `validateBoard(board, {strict:false})` y devuelve también
`boardWarnings` (US6-2).

## 4. Preferencias `localStorage["comarca-prefs-v1"]`

`{ "v":1, "theme":"auto|light|dark", "names":[…], "aiLevel":"easy|normal", "lastMode":"local|ai|online", "logMode":"table|full|none" }`. `logMode` falta en preferencias anteriores y vale `table` por defecto (sin cambio de versión).
Cada campo inválido se reemplaza por su valor por defecto. Lo hace `decodePrefs(text)`, en el
núcleo, para poder probarlo en Node.

## 5. Migraciones

`migrate(obj, format)` mantiene una cadena por formato: `comarca-partida`, `comarca-tablero`,
`comarca-tableros`, `comarca-prefs` y `comarca-copia`, cada una `{ 1: null }` al inicio. Todo
`decode*` la llama antes de validar. Cada versión nueva `n` de un formato agrega
`migrations[format][n-1] = obj → obj` y una prueba con un archivo de muestra de la versión
anterior en `tests/fixtures/`.

## 6. Datos del invitado en línea

- `localStorage["comarca-token-v1"] = { "v":1, "token":"…" }`: 24 símbolos `[A-Za-z0-9]` hechos
  con `crypto.getRandomValues`. Con `?net=local` va en `sessionStorage` (un jugador por pestaña).
  Si falta o es inválido, se genera uno nuevo.
- `localStorage["comarca-copia-v1"] = { "v":1, "format":"comarca-copia", "room":"K7PQ", "view":View }`:
  la última vista que recibió el invitado cuando el anfitrión cerró la sala. **Solo se puede
  ver** (tablero final y registro); no se retoma. `decodeCopy(text)` valida la forma
  (`migrate`, `validateBoard` no estricto, rangos de la `View`) y nunca lanza.

## Propiedades que deben probarse

- `decodePrefs(encodePrefs(p))` y `decodeBoardLibrary(encodeBoardLibrary(lib))` para cientos de
  valores al azar; un campo o una entrada inválida no tumba el resto.

- `decodeUrl(encodeUrl(s)).seed === s` para cientos de semillas al azar.
- `decodeSave(encodeSave(x))` reproduce un estado idéntico (`JSON.stringify` igual) para cientos
  de partidas simuladas, cortadas en puntos al azar.
- Un tablero de ida y vuelta queda igual.
- Datos malos: texto vacío, JSON truncado en cada posición, tipos cambiados, índices fuera de
  rango, una acción de otro asiento, `v` futura, archivo de más de 2 MB o recursos inventados. Ninguno lanza y
  todos devuelven un error o una advertencia.
