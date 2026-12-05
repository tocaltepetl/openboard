# Contract: API pública de `core.js`

Se carga como `window.ComarcaCore` en el navegador y como `require('./core.js')` en Node. Todas
las funciones son **puras**: no mutan sus argumentos, no tocan el DOM, la red ni
`localStorage`, y no usan `Math.random` ni `Date`.

## Creación y consultas

| Función | Devuelve | Notas |
|---|---|---|
| `newSeed(rand32)` | `"K7PQ3M"` | `rand32()` lo da la UI (crypto); el núcleo no genera entropía. |
| `parseSeed(text)` | `string \| null` | Pasa a mayúsculas y quita espacios. `null` si el largo no es 6 o hay símbolos fuera del alfabeto. |
| `generateBoard(seed)` | `Board` | Determinista (R3). |
| `validateBoard(board, {strict})` | `null \| ErrorCode` | `strict` exige la distribución estándar. |
| `boardWarnings(board)` | `[WarningCode]` | `"adjacent-6-8"`, `"nonstandard"` o `"missing-resource"`. |
| `newGame({seed, players:[{name,color,kind,aiLevel}], mode, board?})` | `Game` | Valida todo. Lanza `CoreError` si la configuración es inválida. |
| `legalActions(state, seat)` | `[Action]` | Lista completa de acciones concretas que ese asiento puede hacer ahora. Para el comercio y el descarte (combinatorios) devuelve **plantillas** `{type, choose:…}` que la UI llena y `validate` comprueba. |
| `targets(state, seat, kind)` | `[idx]` | Sitios válidos para `"road" \| "settlement" \| "city" \| "robber"`, para resaltarlos en la UI. |
| `missing(state, seat, kind)` | `{recurso:int}` | Lo que falta para construir o comprar (US1-4). |
| `bankRate(state, seat, resource)` | `2 \| 3 \| 4` | |
| `score(state, seat)` / `publicScore(state, seat)` | `{total, settlements, cities, vp, longest, army}` | |
| `view(state, seat \| null)` | `View` | Redacción (R8). `null` es la vista de espectador. |
| `isOver(state)` | `bool` | |

## Acciones

`apply(state, action) → { ok: true, state, events } | { ok: false, error: ErrorCode }`.
`validate(state, action) → null | ErrorCode` (`apply` siempre valida antes).

Todas llevan `seat` (quién la hace). `r` = un recurso de `RESOURCES` y `Res` = `{r: int>0}`.

| `type` | Campos | Fase | Revela (vacía deshacer) |
|---|---|---|---|
| `placeSettlement` | `vertex` | setup | no |
| `placeRoad` | `edge` | setup | no (sí cuando cierra el turno de colocación) |
| `roll` | — | preRoll | **sí** |
| `discard` | `cards: Res` | discard (cualquier asiento con pendiente) | **sí** (para los demás) |
| `moveRobber` | `tile` | moveRobber | no |
| `steal` | `from: seat` | steal | **sí** |
| `buildRoad` | `edge` | main, roadBuilding | no |
| `buildSettlement` | `vertex` | main | no |
| `buildCity` | `vertex` | main | no |
| `buyCard` | — | main | **sí** |
| `playKnight` | — | preRoll, main | no (lleva a moveRobber) |
| `playRoads` | — | preRoll, main | no |
| `playPlenty` | `take: [r, r]` | preRoll, main | no |
| `playMonopoly` | `resource: r` | preRoll, main | **sí** |
| `bankTrade` | `give: r, get: r` | main | no |
| `offerTrade` | `to: seat\|"all", give: Res, get: Res` | main | no |
| `respondTrade` | `offerId, answer: "accept"\|"reject"\|{counter:{give,get}}` | main (asiento ≠ en turno) | no |
| `confirmTrade` | `offerId, with: seat` | main | **sí** |
| `cancelTrade` | `offerId` | main | no |
| `endTurn` | — | main (en `roadBuilding` no: se deshace `playRoads`) | **sí** |
| `timeoutSkip` | `target: seat` | cualquiera salvo ended (solo lo emite el anfitrión) | **sí** |
| `setSeatKind` | `target: seat, kind, aiLevel?, name?` | cualquiera salvo ended (solo el anfitrión o el dispositivo). En línea `kind` es `remote` o `ai` y no vale para el puesto 0; en local, `human` o `ai`. Cambia quién juega el puesto (y el nombre si llega); el evento `seat` solo lleva lo que trae la acción, para que repetir la partida dé el mismo registro. | **sí** |

`ACTION_REVEALS` exporta esta tabla. La UI permite deshacer solo hasta la última acción que
revela algo y solo en modo local (FR-022).

Reglas de conducta clave (cada una tiene su prueba):
- `roll` en preRoll: los dados salen de `state.rng`. Con 7 se va a `discard` o `moveRobber`. Con
  otro número se produce: si el banco no alcanza un recurso y cobran varios jugadores, nadie lo
  cobra, y si cobra uno solo, recibe lo que queda.
- `discard.cards` debe sumar exactamente `pendingDiscard[seat]` (`floor(mano/2)`) y no exceder
  la mano.
- `moveRobber.tile` ≠ la casilla actual.
- `steal.from` debe tener construcción junto a la casilla de los bandoleros y cartas en la mano.
  El recurso robado sale de `state.rng`.
- Las cartas de gremio: una por turno (`cardPlayedThisTurn`), nunca de `newCards`. Las `vp` no se
  juegan.
- `playPlenty` toma 2 del banco (si el banco no tiene, no es legal ese recurso).
- `endTurn` pasa `newCards` a `cards`, cancela la oferta y avanza `current` y `turn`.
- Tras cada acción del jugador en turno, si `score.total ≥ 10`, se pasa a `ended` con `winner`.

## Códigos de error (`ErrorCode`)

`"bad-action"`, `"not-your-turn"`, `"wrong-phase"`, `"bad-index"`, `"occupied"`,
`"distance-rule"`, `"not-connected"`, `"no-pieces"`, `"not-enough-resources"`, `"bank-empty"`,
`"deck-empty"`, `"card-not-playable"`, `"card-already-played"`, `"same-robber-tile"`,
`"no-victim"`, `"bad-discard"`, `"bad-trade"`, `"offer-closed"`, `"game-over"`.

La UI traduce cada código a un texto en español para el toast. Son estables: los usan las
pruebas y el protocolo de red.

## IA

| Función | Notas |
|---|---|
| `aiDecide(view, seat, level, rngSeed)` | Devuelve **una** `Action` que es miembro de `legalActions` (o una plantilla llenada que pasa `validate`). Solo recibe la vista redactada. |
| `aiRespondTrade(view, seat, level, offer)` | `"accept" \| "reject"` (la IA no contraoferta). |
| `aiSeed(seed, turn, seat, k)` | Semilla derivada para el flujo de la IA (R2). |
| `source` | Texto de la fábrica del núcleo, para crear el Worker con `Blob`. |

## Formatos (véase [formats.md](./formats.md))

`encodeSave(saveObj) → string`, `decodeSave(text) → {ok, state, save, warnings} | {ok:false, error}`,
`encodeUrl(seed) → "#v=1&s=K7PQ3M"`, `decodeUrl(hash) → {seed} | null`,
`encodeBoardFile(board, name)`, `decodeBoardFile(text)`, `encodeBoardLibrary(lib)`,
`decodeBoardLibrary(text)`, `encodePrefs(prefs)`, `decodePrefs(text)`, `encodeCopy(view, room)`,
`decodeCopy(text)`, `migrate(obj, format) → obj`. Tras `moveRobber`, `steal` y `roadBuilding`
se vuelve a `state.rolled ? "main" : "preRoll"`.
