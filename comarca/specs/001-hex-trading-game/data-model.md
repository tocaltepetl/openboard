# Data Model: Comarca (001-hex-trading-game)

El estado es JSON plano (sin `Set`, `Map` ni clases) para copiarlo, serializarlo y compararlo con
`JSON.stringify`. El núcleo usa claves neutras y la interfaz pone los nombres del tema
(véase research R13).

## Constantes

| Nombre | Valor |
|---|---|
| `RESOURCES` | `["wood","brick","ore","wheat","sheep"]` (madera, arcilla, piedra, paja, oveja) |
| `TILE_TYPES` | recursos + `"desert"` |
| `TILE_COUNTS` | wood 4, wheat 4, sheep 4, brick 3, ore 3, desert 1 |
| `NUMBER_TOKENS` | `[2,3,3,4,4,5,5,6,6,8,8,9,9,10,10,11,11,12]` |
| `PORT_TYPES` | 4× `"any"` (3:1) + 1 por recurso (2:1) |
| `COSTS` | road `{wood:1,brick:1}`, settlement `{wood:1,brick:1,wheat:1,sheep:1}`, city `{wheat:2,ore:3}`, card `{wheat:1,sheep:1,ore:1}` |
| `PIECES` | roads 15, settlements 5, cities 4 |
| `BANK_START` | 19 de cada recurso |
| `DECK` | knight 14, vp 5, roads 2, plenty 2, monopoly 2 (25) |
| `VP_TO_WIN` | 10 |
| `LONGEST_MIN` / `ARMY_MIN` | 5 tramos / 3 alguaciles |
| `SEED_ALPHABET` | `23456789ABCDEFGHJKMNPQRSTUVWXYZ`, largo 6 |
| `FORMAT_VERSION` / `PROTO` | 1 / 1 |

## Geometría (constante, calculada al cargar)

- **Casilla** `t ∈ 0..18`: `{q, r, vertices:[6 idx], neighbors:[idx]}`, en orden de espiral
  desde la esquina superior.
- **Vértice** `v ∈ 0..53`: `{tiles:[1..3 idx], vertices:[2..3 idx], edges:[2..3 idx], x, y}`
  (`x, y` en unidades de casilla, para el SVG).
- **Arista** `e ∈ 0..71`: `{vertices:[a,b], x, y, angle}`.
- **Posición de puerto** `p ∈ 0..8`: `{vertices:[a,b], x, y, angle}` (fija). El tipo de cada
  puerto lo pone el tablero.

## Tablero (`Board`)

```text
Board {
  tiles:   [{ type: TileType, number: 2..12 | null }] × 19   // null solo en el desierto
  ports:   [PortType] × 9                                    // tipo en cada posición fija
  origin:  "seed" | "custom"
}
```

Validación (`validateBoard`):
- 19 casillas y tipos válidos. Una diseñada puede tener cualquier mezcla, pero al menos 1 casilla
  productiva.
- Número `null` si y solo si es desierto, y si no, de 2 a 12 sin el 7.
- 9 puertos de tipo válido.
- Para un tablero al azar, también: los conteos de `TILE_COUNTS` y `NUMBER_TOKENS` exactos y sin
  6/8 juntos.
- `boardWarnings(board)` (solo avisa, US6-2): 6/8 juntos, distribución distinta de la estándar
  o falta de un recurso.

## Jugador (`Player`)

```text
Player {
  name:     string (1..20, saneado)
  color:    0..3          // índice a la paleta (color + letra A–D + forma)
  kind:     "human" | "ai" | "remote"
  aiLevel:  "easy" | "normal" | null
  hand:     { wood, brick, ore, wheat, sheep: int ≥ 0 }
  cards:    { knight, vp, roads, plenty, monopoly: int ≥ 0 }   // en mano, jugables
  newCards: { … igual … }                                      // compradas este turno
  played:   { knight: int, roads, plenty, monopoly }           // jugadas (públicas)
  pieces:   { roads: 0..15, settlements: 0..5, cities: 0..4 }  // restantes
  ports:    [PortType]                                         // derivado, en caché
}
```

## Construcciones

```text
buildings: [ { owner: seat, kind: "settlement" | "city" } | null ] × 54   // por vértice
roads:     [ seat | null ] × 72                                          // por arista
```

Invariantes: un vértice con construcción no tiene construcciones en los vértices vecinos (regla
de distancia), y cada carretera toca una construcción o carretera propia. Las piezas restantes
más las colocadas dan el total de `PIECES` (las ciudades devuelven su poblado a la reserva).

## Banco

```text
bank: { wood..sheep: 0..19 }
deck: [CardType]        // barajado con state.rng al crear la partida; se roba del final
```

Invariante: para cada recurso, `bank[r] + Σ hand[r] = 19`.

## Oferta de intercambio (`Offer`)

```text
Offer {
  id:        int (crece)
  from:      seat (siempre el jugador en turno)
  to:        seat | "all"
  give:      { recurso: int }   // lo que da el ofertante
  get:       { recurso: int }   // lo que pide
  responses: { [seat]: "pending" | "accept" | "reject" | { counter: {give, get} } }
}
```

Validación: `give` y `get` no vacíos, sin recurso repetido en ambos lados, con un total de 1 a
20, y el ofertante tiene lo que da en el momento de ofertar y de confirmar. Solo hay una oferta
abierta (`state.offer` o `null`).

## Partida (`Game` = estado del núcleo)

```text
Game {
  v:          1                       // FORMAT_VERSION del estado
  seed:       "K7PQ3M"
  config:     { players: 3|4, mode: "local"|"ai"|"online" }
  board:      Board
  robber:     0..18                   // casilla
  players:    [Player] × 3..4
  buildings, roads, bank, deck
  rng:        uint32                  // estado del flujo de la partida
  turn:       int ≥ 0                 // número de turno (para el registro y la IA)
  current:    seat                    // jugador en turno
  phase:      Phase                   // véase abajo
  setup:      { step: 0..2N-1, need: "settlement"|"road", lastVertex: v|null } | null
  dice:       [d1, d2] | null         // última tirada
  rolled:     bool                    // ya tiró este turno; decide a qué fase se vuelve
  pendingDiscard: { [seat]: int }     // cuánto debe descartar cada uno (fase discard)
  cardPlayedThisTurn: bool
  freeRoads:  0..2                    // fase roadBuilding
  offer:      Offer | null
  longest:    { holder: seat|null, length: int }
  army:       { holder: seat|null, size: int }
  winner:     seat | null
  log:        [Event]                 // eventos para el registro de la UI (últimos ~200)
}
```

`Event`: `{turn, seat, kind, data}`. Por ejemplo `roll {dice}`, `produce {seat: {r: n}}`,
`build {kind, at}`, `trade {with, give, get}`, `bank {give, get}`, `robber {tile}`,
`steal {from}` (el recurso solo va en las vistas del ladrón y la víctima), `card {type}`,
`title {kind, holder}` o `win {seat, breakdown}`.

## Fases y transiciones

```text
setup ──(2N poblados+caminos en serpiente)──► preRoll
preRoll ──playCard(knight)──► moveRobber ──► steal? ──► preRoll (ya con carta jugada)
preRoll ──playCard(roads)──► roadBuilding ──(2 caminos o sin opciones)──► preRoll
preRoll ──playCard(plenty|monopoly)──► preRoll
preRoll ──roll≠7──► (producción) ──► main
preRoll ──roll=7──► discard? ──(todos descartaron)──► moveRobber ──► steal? ──► main
main ──build/trade/bank/buyCard/playCard(…)──► main
main ──playCard(knight)──► moveRobber ──► steal? ──► main
main ──playCard(roads)──► roadBuilding ──(2 caminos o sin opciones)──► main
main ──endTurn──► preRoll (siguiente jugador; newCards → cards)
cualquiera ──(jugador en turno con ≥ 10 PV)──► ended
```

- `discard` se omite si nadie tiene más de 7 cartas.
- `steal` se omite si no hay rivales con construcción junto a la casilla. Si hay uno solo, el robo
  es automático.
- Después de `moveRobber`/`steal` y de `roadBuilding` se vuelve a `rolled ? main : preRoll`.
  En `roadBuilding` no se puede terminar el turno: para desistir de la carta se deshace
  (`playRoads` no revela nada).
- La victoria solo se comprueba para el jugador en turno, después de cada acción suya (FR-017).
  Las cartas de punto ocultas cuentan.

## Puntuación

`score(state, seat)` = poblados + 2·ciudades + cartas `vp` (en mano y nuevas) + 2·(camino más
largo) + 2·(mayor guardia). `publicScore` excluye las cartas `vp` ocultas.

**Camino más largo**: búsqueda en profundidad desde cada arista propia sin repetir aristas. Un
vértice con construcción **rival** corta el paso. Se recalcula para todos tras cada camino o
poblado. Reasignación: si el titular baja de 5 o queda empatado con otro, se aplican las reglas
del género: si el titular sigue empatado en el máximo, conserva el título. Si lo pierde y hay
empate entre otros, el título queda sin dueño. Si alguien es el único máximo con 5 o más, se lo
lleva.

**Mayor guardia**: la primera persona con 3 alguaciles jugados se lleva el título, y otra se lo
quita solo si la supera.

## Ranuras de guardado (interfaz)

```text
localStorage["comarca-partida-v1"]  = SaveFile (partida propia en curso)
localStorage["comarca-ajena-v1"]    = SaveFile (partida empezada desde un enlace ajeno, aparte)
localStorage["comarca-tableros-v1"] = { v:1, boards: [{ name, board, updated }] }
localStorage["comarca-prefs-v1"]    = { v:1, theme, reducedMotion, names, aiLevel, lastMode }
localStorage["comarca-token-v1"]    = { v:1, token }    // 24 símbolos [A-Za-z0-9], crypto.getRandomValues
localStorage["comarca-copia-v1"]    = { v:1, format:"comarca-copia", room, view }   // solo para ver
```

Con `?net=local` el token va en `sessionStorage`, para que cada pestaña sea un jugador distinto.
La copia del invitado **solo se puede ver** (tablero final y registro); no se retoma, porque la
partida verdadera la guarda el anfitrión y la `View` no lleva semilla ni registro de acciones.

El formato `SaveFile` está en [contracts/formats.md](./contracts/formats.md).

## Sala en línea (solo en la interfaz, no en el núcleo)

```text
Room {
  code:   "K7PQ"              // 4 símbolos de SEED_ALPHABET
  role:   "host" | "guest"
  seats:  [{ name, token, connected: bool, lastSeen: ms, kind }]
  proto:  1
}
```
