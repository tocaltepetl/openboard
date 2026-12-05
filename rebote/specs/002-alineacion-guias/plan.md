# Implementation Plan: Alinear Rebote con las guías y con sus hermanos

**Branch**: `rebote/002-reglas-en-core` | **Date**: 2026-12-05 | **Spec**: [spec.md](spec.md)

**Input**: `specs/002-alineacion-guias/spec.md`

**Alcance de este plan**: User Story 1 (reglas en el núcleo), FR-001 a FR-004, FR-009, FR-010 en
lo que toca a la red simulada, y User Story 3 (sin marcas ajenas). User Story 2 y FR-005 a FR-008
(pantalla de inicio, sistema visual, tema, etiquetas de tecla) dependen de `../../comun/`, que se
está escribiendo en paralelo; quedan como tareas pendientes en [tasks.md](tasks.md).

## Summary

El avance de la partida pasa de `index.html` a `core.js` como **estado plano y acciones puras**,
igual que en Escalera: `newGame(seed, config)` crea la partida y `apply(game, action)` devuelve un
estado nuevo o un error sin tocar el recibido. La interfaz solo elige a nombre de quién va cada
acción, lleva los tiempos de presentación (pausas y animaciones) y dibuja. El solucionador sigue en
el Web Worker y su resultado entra como la acción `solution`. El anfitrión en línea usa las mismas
acciones para validar lo que mandan los invitados, y su mensaje de estado lleva la versión del
protocolo. `core.js` deja de usar `Math.random`, `Date` y `performance`. Los archivos exportados y el
código dejan de usar el nombre de un juego comercial.

No cambian mecánicas ni aspecto: es un cambio de estructura. Las diferencias de comportamiento que
no se pudieron evitar están en «Decisiones y ambigüedades».

## Technical Context

**Language/Version**: JavaScript (ES2020) sin compilación; HTML y CSS dentro de `index.html`.

**Primary Dependencies**: ninguna en el núcleo. Interfaz: Three.js por CDN (opcional), PeerJS por CDN
(opcional, en línea).

**Storage**: `localStorage` (`rr-project-v2`, `rr-params-v2`, `rr-…`), sin cambios de formato.

**Testing**: `node --test` (núcleo), `node tests/check-inline.js` (sintaxis de los `<script>`),
`tests/smoke.sh` (Chromium sin interfaz, `?humo=solo|varios|red`).

**Target Platform**: navegadores actuales, de escritorio y celular, también como `file://`.

**Project Type**: página estática de un solo juego (`rebote/`).

**Performance Goals**: cada movimiento responde en menos de 100 ms. `apply` copia el estado (sin el
tablero, que se comparte por referencia y se reconstruye una vez por partida), unas decenas de
microsegundos en un tablero de 16×16.

**Constraints**: el núcleo sigue cargándose en el navegador (`window.RRCore`) y en Node
(`module.exports`); el solucionador sigue siendo autocontenido para el Worker.

## Constitution Check

| Principio | Antes | Con este plan |
|-----------|-------|---------------|
| I. Las reglas viven aparte de la pantalla | Rondas, apuestas, demostración y puntos en `index.html` | `core.js` decide todo con `apply`; `index.html` solo lee el estado (`phase`, `bids`, `scores`) para dibujar y elige a nombre de quién va la acción. **Cumple.** |
| II. Abrir y jugar | Cumple | Sin cambios: sin compilación, funciona como `file://`. **Cumple.** |
| III. Partidas repetibles y compartibles | `randomBoard`, `randomRobots` y el barajado sin semilla usaban `Math.random` | Todo el azar del núcleo llega como `rnd` o semilla; la interfaz elige una semilla nueva cuando no hay una (y la usa también para tablero, robots y foto). La misma semilla da el mismo orden de objetivos que antes. **Cumple** (prueba de pureza sin excepciones). |
| IV. Nunca se pierde lo del jugador | Cumple | Formatos sin cambios; se conservan `rr-` y `rr1.`. **Cumple.** |
| V. Todo lo que llega de fuera se valida | El invitado validaba a mano; el anfitrión revisaba turno y fase | El invitado valida con `C.parseHostState` (tipos, rangos, casillas, índices); el anfitrión pasa las intenciones por `C.parseIntent` y `C.apply` (turno, fase, apuesta). **Cumple.** |
| VI. Se juega con cualquier mano | Botones de menos de 44 px, sin Esc | Fuera de alcance (User Story 2, depende de `comun/`). **Pendiente, sin cambios.** |
| VII. Juegos propios | El nombre comercial aparecía en STL, FreeCAD, nombres de archivo y comentarios | Todo dice «Rebote»; prueba que lo revisa. **Cumple.** |
| Restricciones: «el mensaje de estado lleva la versión del protocolo» | No la llevaba | `proto: 2` en todos los mensajes; aviso claro si no coincide. **Cumple.** |
| Flujo: pruebas del avance de la partida | No había | `tests/game.test.js`: partidas completas de solitario y de varios por semilla, inválidas rechazadas sin cambiar el estado, red. **Cumple.** |
| Flujo: prueba de humo | Solitario y varios | Más `?humo=red` con reconexión. **Cumple.** |

No se rompe ningún principio. VI queda igual que antes, pendiente de la User Story 2.

## Modelo de datos: estado de partida

Un objeto plano, serializable con `JSON.stringify` (sin `Set` ni referencias). Lo crea `newGame` y
solo lo cambia `apply` (devolviendo una copia).

| Campo | Tipo | Qué es |
|-------|------|--------|
| `v` | número | Versión del modelo (1). |
| `id` | entero | Identificador que pone la interfaz para distinguir partidas (resultados del Worker tardíos). |
| `seed` | texto | Semilla del orden de objetivos. |
| `board` | `{ n, walls[], targets{}, blocked[], mirrors{} }` | Tablero plano. No cambia durante la partida. |
| `deck`, `i` | claves `"r:c"`, entero | Orden de los objetivos y el que toca. |
| `round` | entero | Contador de rondas empezadas: el resultado del solucionador lo cita para no aplicarse a otra ronda. |
| `over` | booleano | Partida terminada. |
| `multi`, `net` | booleanos | Varios jugadores; en línea. |
| `players` | `[{ name, peer }]` o `null` | Jugadores (el color sale del índice en la interfaz). |
| `scores` | enteros o `null` | Fichas ganadas por jugador. |
| `bidMs`, `maxDepth` | enteros | Duración del reloj de arena; límite del solucionador (12). |
| `robots`, `start` | `{ color: [r, c] }` | Posición actual y al empezar la ronda. |
| `moves`, `hist` | entero, lista de posiciones | Movimientos de la ronda y pila para deshacer. |
| `solved`, `myMoves`, `think` | booleano, enteros | Objetivo alcanzado, en cuántos y en cuánto tiempo. |
| `sol` | `{ status, moves?, depth? }` o `null` | Lo que dijo el solucionador (`null`: aún no llega). |
| `revealed`, `playing`, `replay` | | Se vio la solución; se está reproduciendo; a dónde volver al repetirla. |
| `explore` | `{ after, moves, found }` o `null` | Probando otras rutas después de resolver. |
| `notice` | `{ code, k? }` o `null` | Aviso de la ronda: `covered-skip`, `covered-later`, `none-busy`, `unsolvable`. |
| `log` | `[{ k, moves, opt?, ms?, robot?, by?, bid?, why? }]` | Registro por objetivo; `why`: `covered`, `impossible`, `none`, `revealed`, `nobody`. |
| `trail` | `{ id, name, path }` o `null` | Último recorrido (para que los invitados lo animen). |
| `now`, `roundAt`, `stepAt` | ms | Reloj de la última acción, inicio de la ronda, inicio del turno. |
| `phase` | `'bid' \| 'demo' \| 'done'` o `null` | Fase con varios jugadores. |
| `bids` | `{ índice: { n, t, ms, s } }` | Apuesta vigente, cuándo se hizo, cuánto pensó y su orden (para desempatar). |
| `timerEnd` | ms o `null` | Fin del reloj de arena (empieza con la primera apuesta). |
| `order`, `turn`, `failed`, `winner` | | Orden de demostración, turno, quiénes fallaron, ganador de la ficha. |
| `lastFail` | `{ pi, why }` o `null` | Último fallo; `why`: `gaveUp`, `outOfMoves`, `hostDecided`, `disconnected`, `absent`. |

Los textos que ve el jugador («ya tenía su robot encima: se saltó», «se rindió»…) salen de esos
códigos en la interfaz, igual que antes.

## Acciones

Cada acción es `{ type, at?, by?, … }`. `at` es el reloj (ms) que pone la interfaz; `by` es el
índice del jugador cuando importa quién actúa. Detalle en [contracts/core-api.md](contracts/core-api.md).

| Acción | Válida cuando | Efecto |
|--------|---------------|--------|
| `move {robot, dir, by?}` | `canMove`: no resuelto (o explorando, o reproduciendo); con varios, en la demostración, `by` = quien demuestra y sin pasar de su apuesta | Desliza; si llega con un robot válido: resuelto, registro y, con varios, ficha al ganador |
| `undo {by?}` | `canUndo` | Vuelve un movimiento y deja su recorrido al revés |
| `solution {round, res}` | `round` es la ronda actual y aún no hay solución; si dice `solved`, la solución tiene que llegar | Guarda la solución; si no hay, salta el objetivo (salvo «sin solución en ≤12» con apuestas ya hechas, que solo avisa) |
| `reveal` / `replay` / `playEnd` | Solitario sin resolver / ya resuelto / reproduciendo | Ver la solución (cuenta como vista) o repetirla (los robots vuelven a donde estaban) |
| `explore` / `stopExplore` | Resuelto / explorando | Probar desde el inicio y volver |
| `retry` | Solitario sin resolver, o explorando | Robots al inicio de la ronda |
| `next` | No en la demostración ni reproduciendo | Siguiente objetivo (registra «saltado» si no se resolvió) |
| `end` | No reproduciendo | Termina la partida |
| `reposition {robots}` | Solitario, o varios antes de la primera apuesta | Robots nuevos; la ronda vuelve a empezar |
| `bid {by, n}` | Fase de apuestas; `n` entero de 1 a 99 y menor que su apuesta | Apuesta; la primera pone en marcha el reloj |
| `endBids` / `timeUp` | Fase de apuestas con al menos una; `timeUp` además con el reloj acabado | Orden de demostración: la más baja; si empatan, la más antigua |
| `fail {reason, turn?, by?, present?}` | Demostración en curso y `turn` es el turno actual; `outOfMoves` solo si agotó la apuesta | Pasa el turno; si no queda nadie, nadie gana la ficha |
| `seat {present}` | En línea | Quien vuelve recupera su lugar por nombre; quien llega nuevo se suma |

`present` (lista de conexiones presentes) lo agrega el anfitrión: a quien le toca demostrar y no
está, pierde el turno.

## Red

Ver [contracts/net-protocol.md](contracts/net-protocol.md). El anfitrión manda `C.hostStateMsg`:
`{ proto: 2, seq, now, game }`, con el estado del núcleo sin el tablero (va en el mensaje `board`) y
sin lo que solo pasa en su pantalla (explorar, reproducir). El invitado lo pasa por
`C.parseHostState`, que reconstruye el estado campo por campo y pasa los tiempos a su reloj. Las
intenciones de los invitados (`bid`, `act`) llevan `proto` y se revisan con `C.parseIntent`; después
el anfitrión las aplica con `by` = el lugar de quien las mandó, y el núcleo decide si valen.

## Project Structure

```text
rebote/
├── core.js                  # + Partida (newGame, apply, …) y Red (netView, parseHostState, parseIntent)
├── index.html               # act(), gameSynced(), ensureSolver(); red con proto 2; ?humo=red
├── photo.js                 # sin cambios
├── tests/
│   ├── game.test.js         # nuevo: avance de la partida y red
│   ├── purity.test.js       # sin «todo»
│   ├── export.test.js       # + sin marcas ajenas
│   └── smoke.sh             # + ?humo=red
└── specs/002-alineacion-guias/
    ├── spec.md
    ├── plan.md              # este archivo
    ├── tasks.md
    └── contracts/
        ├── core-api.md
        └── net-protocol.md
```

## Decisiones y ambigüedades

Donde la spec no decía nada, se mantuvo el comportamiento de antes. Diferencias que no se pudieron
evitar o que se tomaron a propósito:

1. **Movimientos de más al agotar la apuesta.** Antes, en los 450 ms entre agotar la apuesta y el
   fallo se podía seguir moviendo (y en teoría llegar con un movimiento de más). Ahora el núcleo no
   acepta movimientos cuando ya se agotó la apuesta. Las flechas se ven desactivadas en ese momento.
2. **El invitado ya puede usar «Atrás» en su turno.** El anfitrión aceptaba `undo` de quien
   demuestra, pero el invitado no tenía la pila (el botón quedaba siempre desactivado). Ahora el
   estado incluye la pila y el botón funciona como para el anfitrión.
3. **Después de terminar la partida.** En solitario, los robots se siguen moviendo libres (como
   antes) pero «deshacer» con Z ya no recorre la pila de la última ronda. Con varios, los robots
   quedan quietos aunque se haya terminado en plena demostración.
4. **Orden de objetivos sin semilla.** Antes salía de `Math.random`; ahora de una semilla nueva al
   azar. Para el jugador es igual de aleatorio. Con semilla, el orden es el mismo que antes.
5. **Robots que faltan en un `.json` o código** (archivos dañados): se colocan con una semilla fija
   en vez de al azar.
6. **El mínimo oculto (ojo)** vuelve a ocultarse en cada ronda nueva, también al cambiar los robots
   con «Robots al azar» (antes también: se reiniciaba al empezar la ronda).
7. **Compatibilidad en línea.** Un invitado nuevo que entra a la sala de un anfitrión con la versión
   anterior ve «El anfitrión tiene otra versión de Rebote…». Un invitado con la versión anterior no
   puede saberlo (su código no conoce `proto`): verá la sala sin partida; el anfitrión nuevo sí le
   avisa al ver sus mensajes sin versión. Se conservó el prefijo de sala `rebote-v1-` para que ese
   aviso llegue, en vez de un «no hay ninguna sala con ese código» engañoso.
8. **Tiempos.** La interfaz usa `Date.now()` para todo el reloj de la partida (antes mezclaba
   `performance.now()` y `Date.now()`). No cambia lo que se ve.

## Complexity Tracking

Sin excepciones a la constitución.
