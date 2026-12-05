# Contract: API pública de `core.js`

Se carga como `window.EscaleraCore` en el navegador y con `require('./core.js')` en Node. Todas
las funciones son **puras**: no mutan sus argumentos, no tocan el DOM, la red ni `localStorage`,
y no usan `Math.random` ni `Date`. `EscaleraCore.source` es el texto de la fábrica, para crear el
Worker con `Blob`.

## Fichas y combinaciones

| Función | Devuelve | Notas |
|---|---|---|
| `tileColor(id)` / `tileNumber(id)` / `isJoker(id)` | int / int / bool | R1 |
| `classify(combo)` | `{kind, values, points} \| null` | R2; `combo` es un arreglo ordenado de ids |
| `rackPoints(ids)` | int | comodín = 30 |
| `sortRack(ids, by)` | `[id]` | `by`: `"color"` o `"number"` (FR-022). Solo ordena, no agrupa ni sugiere |

## Partida

| Función | Devuelve | Notas |
|---|---|---|
| `newSeed(rand32)` | `"K7QW3M"` | `rand32` lo da la UI (crypto) |
| `parseSeed(text)` | `string \| null` | mayúsculas, sin espacios; `null` si no son 6 símbolos del alfabeto |
| `parseConfig(obj)` | `{ok, config} \| {ok:false, error}` | valida contra el modelo de datos |
| `newGame(seed, config)` | `Game` | reparte la mano 1 (R3) |
| `validate(state, action)` | `null \| {code, combo?}` | |
| `apply(state, action)` | `{ok:true, state, events} \| {ok:false, error}` | siempre valida antes |
| `view(state, seat \| null)` | `View` | R8 |
| `isOver(state)` | bool | |
| `handScore(state)` | `HandResult` | al pasar a `handOver` |

**No existen** (a propósito, FR-025): funciones que digan dónde encaja una ficha, si el jugador
tiene alguna jugada o qué fichas completan la bajada inicial. La única forma de saberlo es pedir
una pista (`hints`) con el nivel activo.

## Acciones

Todas llevan `seat`, salvo `nextHand`.

| `type` | Campos | Válida cuando |
|---|---|---|
| `play` | `table: [Combo]` | turno del asiento; reglas de `play` (abajo) |
| `draw` | — | turno del asiento |
| `timeout` | — | turno del asiento; solo la emite el reloj local o el anfitrión |
| `useHint` | `level: "basic"\|"full"` | turno del asiento; `level ≤ seats[seat].hintLevel` |
| `nextHand` | — | `phase === "handOver"` y la partida no terminó |

Toda acción aplicada es definitiva: el núcleo no tiene acción de deshacer (FR-016). Deshacer y
rehacer solo existen en el borrador del turno, con las funciones de «Historial del borrador».

### Historial del borrador

Funciones puras sobre datos planos; no conocen el estado de la partida ni revelan nada.

| Función | Devuelve | Notas |
|---|---|---|
| `historyNew(snapshot, limit = 300)` | `History` | `{past: [snapshot], future: [], limit}` |
| `historyPush(h, snapshot)` | `History` | vacía `future`; descarta lo más viejo si pasa de `limit` |
| `historyUndo(h)` / `historyRedo(h)` | `{h, snapshot} \| null` | `null` si no hay a dónde ir |

### Reglas de `play`

1. Las fichas de `table` son exactamente las de la mesa actual más un subconjunto no vacío del
   atril del asiento. Errores: `not-your-turn`, `unknown-tile`, `duplicate-tile`,
   `tile-not-yours`, `table-tile-missing`, `nothing-played`.
2. Cada combinación es válida. Errores (con `combo` = índice): `too-short`,
   `group-same-color`, `group-different-number`, `group-too-long`, `run-mixed-color`,
   `run-not-consecutive`, `run-out-of-range`.
3. Sin bajada inicial y con la regla clásica (`config.meldRearrange` falso, el valor por omisión):
   `table-touched-before-meld` si cambió alguna combinación previa;
   `meld-uses-table` si una combinación nueva tiene fichas de la mesa. Ambos errores traen
   `combo` (la primera), `combos` (todas las afectadas) y `tiles` (las fichas de la mesa en juego).
   Con `meldRearrange` verdadero se permite reorganizar en ese mismo turno; para la bajada solo
   suman las combinaciones nuevas hechas por completo con fichas del atril. En el enlace es `r=1`;
   `meld-too-low` si `Σ points < initialMeld` (el error incluye `points` alcanzados, que el
   jugador ya ve en su contador).

Cada código de error tiene en la interfaz un texto que **nombra la regla**, sin sugerir qué ficha
mover.

## Búsqueda (IA y pistas)

Trabajan **solo sobre una `View`**; nunca reciben el estado completo.

| Función | Devuelve | Notas |
|---|---|---|
| `hints(view, level, opts)` | `[Hint]` (≤ 5) | `level`: `"basic"` o `"full"`. Ordenadas de más a menos fichas bajadas. `[]` si no hay jugada |
| `aiDecide(view, aiLevel, memory)` | `{action, memory}` | `action` es `play` o `draw`; `memory` es el estado plano del bot difícil (fichas vistas), que la interfaz guarda entre turnos |
| `searchSimple(view, opts)` / `searchFull(view, opts)` | `[Hint]` | expuestas para pruebas; `opts.nodeBudget` (por omisión 200 000) |

`Hint = {table: [Combo], placed: [TileId], points}`. Una pista nunca se aplica sola: si el jugador
elige «Hacer esta jugada», la interfaz la carga en el borrador y el jugador confirma.

## Formatos

| Función | Devuelve | Notas |
|---|---|---|
| `encodeSave(seed, config, actions)` | string JSON | [formats.md](./formats.md) |
| `decodeSave(text)` | `{ok, seed, config, actions, state} \| {ok:false, error, partial?}` | migra y vuelve a jugar; nunca lanza |
| `encodeUrl({seed, config})` / `decodeUrl(hash)` | string / `{ok, …}` | |
| `migrate(obj)` | obj | cadena `migrations[v]` |
| `encodeMarks(obj)` / `decodeMarks(text)` | string / `{ok, marks} \| {ok:false, error}` | formats.md §3; nunca lanza |
| `encodeRoom(obj)` / `decodeRoom(text)` | string / `{ok, room} \| {ok:false, error}` | formats.md §4; nunca lanza |
| `encodePrefs(obj)` / `decodePrefs(text)` | string / `{ok, prefs}` | formats.md §5; valores inválidos ⇒ por omisión; nunca lanza |
| `isToken(s)` | bool | 24 caracteres `[A-Za-z0-9]` |
| `FORMAT_VERSION`, `PROTO` | int | 1 y 1 |

## Conducta que cada prueba verifica

- `apply` nunca deja el estado con fichas duplicadas o perdidas (prueba con miles de turnos
  simulados).
- Misma semilla + configuración ⇒ mismo reparto y misma secuencia de robos (SC-005).
- `aiDecide` y `hints` solo devuelven jugadas que `validate` acepta (SC-002, SC-010).
- `aiDecide`/`hints` dan el mismo resultado con la misma vista (presupuesto de nodos, no tiempo).
- `view` no contiene atriles ajenos, `pool` ni `seed` (SC-008).
- `core.js` no contiene `Math.random`, `Date`, `document`, `window.` (salvo el export),
  `localStorage` ni `fetch`.
