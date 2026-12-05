# Contrato: API de la partida en `core.js`

Se carga como `window.RRCore` en el navegador y con `require('./core.js')` en Node. Nada de esto toca
el DOM, la red ni `localStorage`, y no usa `Math.random`, `Date` ni `performance`.

## Azar

| Función | Contrato |
|---------|----------|
| `seededRandom(seed) → rnd` | Generador repetible (FNV-1a + mulberry32). |
| `randomBoard(n, rnd, opts)` | `rnd` obligatorio (lanza `TypeError` sin él). |
| `randomRobots(board, rnd)` | `rnd` obligatorio. |
| `newProject(n, rnd)`, `setSize(pr, n, rnd)` | `rnd` obligatorio. |
| `deserializeProject(o, rnd?)` | Si faltan robots, los coloca con `rnd` o con una semilla fija. |
| `shuffle(array, rnd)` | Mezcla en su lugar (Fisher-Yates) y devuelve el mismo arreglo. |
| `deckFor(targets, seed)` | Orden de los objetivos para una semilla: `shuffle(claves ordenadas, seededRandom(seed + '/objetivos'))`. |

## Partida

```js
const g = C.newGame(seed, {
  board,      // C.plainBoard(tablero) → { n, walls, targets, blocked, mirrors }
  robots,     // { rojo: [r, c], … } (si faltan o son inválidos: al azar con la semilla)
  players,    // [{ name, peer? }] o null (solitario)
  net,        // true en línea
  bidMs,      // reloj de arena en ms (60000)
  maxDepth,   // límite del solucionador (12)
  deck, i,    // opcional: orden y objetivo en curso (código rr1.); si no, deckFor(seed)
  at,         // reloj de la interfaz, en ms
  id,         // identificador de la partida (lo pone la interfaz)
});           // → estado (ver plan.md, «Modelo de datos») o null si el tablero no tiene objetivos

const r = C.apply(g, { type: 'move', robot: 'azul', dir: 'left', at: Date.now() });
// r = { ok: true, game, events } | { ok: false, error: { code } }
```

`apply` nunca cambia el estado que recibe. `events` sirve para dibujar:
`{ type: 'move', robot, path }` (también al deshacer, con el recorrido al revés), `{ type: 'solved' }`,
`{ type: 'skipped', k }`, `{ type: 'seat' | 'join', name }`.

### Acciones

| `type` | Campos | Errores típicos |
|--------|--------|-----------------|
| `move` | `robot`, `dir` (`up`/`right`/`down`/`left`), `by` (con varios en la demostración) | `locked`, `not-your-turn`, `bad-player`, `no-move` |
| `undo` | `by` (igual que `move`) | `locked` |
| `solution` | `round`, `res: { status: 'solved'\|'none'\|'impossible'\|'timeout', moves?, depth? }` | `stale`, `bad-solution` |
| `reveal`, `replay`, `playEnd` | — | `locked` |
| `explore`, `stopExplore` | — | `locked` |
| `retry`, `next`, `end` | — | `locked`, `game-over` |
| `reposition` | `robots` | `locked`, `bad-action` |
| `bid` | `by`, `n` (1 a 99, menor que la apuesta vigente) | `wrong-phase`, `bad-player`, `bad-bid`, `bid-not-lower` |
| `endBids`, `timeUp` | `present?` | `no-bids`, `too-soon` (solo `timeUp`) |
| `fail` | `reason` (`gaveUp`, `outOfMoves`, `hostDecided`, `disconnected`, `absent`), `turn?`, `by?`, `present?` | `wrong-phase`, `stale`, `not-your-turn`, `too-soon` |
| `seat` | `present: [{ peer, name }]` | `wrong-phase` |

Toda acción sobre una partida terminada devuelve `game-over`. Cualquier forma inesperada devuelve
`bad-action`.

### Consultas

| Función | Devuelve |
|---------|----------|
| `validate(g, a)` | `null` si la acción vale; si no, el error. |
| `canMove(g, by?)`, `canUndo(g, by?)` | Si ahora se puede mover o deshacer (a nombre de `by`). |
| `goalKey(g)`, `goalTarget(g)` | Objetivo en curso (`"r:c"` y `{ color, shape }`), o `null`. |
| `currentPlayer(g)` | Índice de quien demuestra, o `null`. |
| `optimal(g)` | Largo de la solución óptima, o `null`. |
| `standings(g)` | `{ rank: [{ pi, n }], top, winners: [pi] }`: de más a menos fichas; gana quien tenga más (al menos una). |
| `canReach(target, robot)` | Si ese robot vale para ese objetivo. |
| `plainBoard(board)` | Tablero con `Set` → tablero plano. |

## Red

Ver [net-protocol.md](net-protocol.md): `PROTO`, `netView`, `hostStateMsg`, `sanitizeGame`,
`parseHostState`, `parseIntent`.
