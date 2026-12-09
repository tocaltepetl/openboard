---

description: "Lista de tareas para implementar Comarca (001-hex-trading-game)"
---

# Tasks: Juego de colonización y comercio en tablero hexagonal («Comarca»)

**Input**: Documentos de diseño en `specs/001-hex-trading-game/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/ (core-api.md,
formats.md, net-protocol.md), quickstart.md

**Tests**: SÍ se incluyen. La constitución («Flujo de trabajo y calidad») y el plan exigen pruebas
del núcleo en Node (`node --test`), ida y vuelta de formatos, datos malos y prueba de humo en
Chromium. Cada historia escribe sus pruebas primero y comprueba que fallan antes de implementar.

**Organization**: Tareas agrupadas por historia de usuario para implementar y probar cada una por
separado.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: se puede hacer en paralelo (archivo distinto, sin dependencias pendientes)
- **[Story]**: historia a la que pertenece (US1…US6)
- Las rutas son relativas a la raíz del repositorio

## Path Conventions

Proyecto estático único en la raíz (plan.md, «Project Structure»): `core.js` (reglas puras, IA,
formatos), `index.html` (interfaz y red, con CSS y JS dentro) y `tests/` (`node --test`).
`core.js` e `index.html` son un archivo cada uno, así que las tareas sobre el mismo archivo **no**
llevan [P] entre sí; sí lo llevan las pruebas, que van en archivos separados.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Esqueleto del proyecto y herramientas de prueba

- [X] T001 Crear `core.js` como fábrica autocontenida `function ComarcaCoreFactory(){ … return api; }` con doble export (`window.ComarcaCore` y `module.exports`) y `api.source = ComarcaCoreFactory.toString()` para el Worker (research R9), sin DOM, red, `localStorage`, `Date` ni `Math.random`, en core.js
- [X] T002 [P] Crear `index.html` vacío con `<!DOCTYPE html>`, `lang="es"`, viewport móvil, bloques `<style>` y `<script>` internos, carga de `core.js` y contenedores de pantallas Inicio / Jugar / Diseñar / Reglas, en index.html
- [X] T003 [P] Crear `package.json` mínimo sin dependencias con scripts `check` (`node --check core.js && for f in tests/*.js; do node --check "$f"; done && node tests/check-inline.js`), `test` (`node --test`) y `smoke` (`bash tests/smoke.sh`), en package.json
- [X] T004 [P] Crear `tests/helpers.js` con: carga de `core.js`, configuración estándar de 3 y 4 jugadores, semilla fija, tablero fijo conocido y ayudante `play(state, ...actions)` que falla la prueba si alguna acción da `ok:false`, en tests/helpers.js
- [X] T005 [P] Crear la carpeta `tests/fixtures/` con un `README.md` que explica que ahí van archivos de muestra de versiones anteriores para las migraciones (contracts/formats.md §5), en tests/fixtures/README.md
- [X] T006 [P] Crear `tests/purity.test.js` que lee `core.js` como texto y falla si aparece `Math.random`, `Date`, `document`, `window.` (fuera del export), `localStorage` o `fetch` (principios I y III), en tests/purity.test.js
- [X] T006a [P] Crear `tests/check-inline.js`, que extrae cada `<script>` sin `src` de `index.html`, lo escribe en un archivo temporal y le pasa `node --check`, y falla indicando la línea dentro del HTML (constitución, «Antes de cada commit»), en tests/check-inline.js

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Constantes, azar, geometría, tablero, estado y motor de acciones del núcleo, más el
armazón visual de la interfaz. Todas las historias dependen de esto.

**⚠️ CRITICAL**: Ninguna historia puede empezar hasta terminar esta fase.

### Pruebas de la base (escribir primero, deben fallar)

- [X] T007 [P] Prueba de geometría: 19 casillas, 54 vértices, 72 aristas, 9 posiciones de puerto; vecindad simétrica; cada vértice con 1–3 casillas y 2–3 vecinos; cada arista con 2 vértices; cada puerto sobre 2 vértices costeros, en tests/geometry.test.js
- [X] T008 [P] Prueba de tablero: conteos `TILE_COUNTS` y `NUMBER_TOKENS` exactos, número `null` solo en el desierto, 4 puertos `any` + 1 por recurso, sin 6/8 en casillas vecinas en 1 000 semillas, misma semilla → mismo tablero (SC-006), bandoleros en el desierto, `parseSeed`/`newSeed` con el alfabeto de 31 símbolos, y `validateBoard` estricto y no estricto, en tests/board.test.js

### Implementación del núcleo base

- [X] T009 Definir constantes `RESOURCES`, `TILE_TYPES`, `TILE_COUNTS`, `NUMBER_TOKENS`, `PORT_TYPES`, `COSTS`, `PIECES`, `BANK_START`, `DECK`, `VP_TO_WIN`, `LONGEST_MIN`, `ARMY_MIN`, `SEED_ALPHABET`, `FORMAT_VERSION`, `PROTO` según data-model.md «Constantes», y exportarlas, en core.js
- [X] T010 Implementar azar: `fnv1a(text)`, `mulberry32` como paso puro `next(rngUint32) → {value, rng}` sobre el estado `Game.rng` (data-model.md `Game.rng`, uint32), `shuffle(arr, rng)`, `newSeed(rand32)` y `parseSeed(text)` (research R2, contracts/core-api.md), en core.js
- [X] T011 Calcular la geometría al cargar: casillas axiales de radio 2 en espiral, vértices y aristas con índices estables, listas de adyacencia y coordenadas `x, y`, `angle` para el SVG, y las 9 posiciones fijas de puerto (data-model.md «Geometría», research R1); exportar `GEOMETRY`, en core.js
- [X] T012 Implementar `generateBoard(seed)` con el flujo `seed + "/tablero"`: barajar tipos, repartir números en espiral con rechazo de 6/8 vecinos (máx. 1 000), barajar tipos de puerto; devuelve `Board` con `Board.tiles`, `Board.ports` y `Board.origin = "seed"` (data-model.md `Board.tiles`, `Board.ports`, `Board.origin`; research R3), en core.js
- [X] T013 Implementar `validateBoard(board, {strict})` según data-model.md «Validación (validateBoard)» para `Board.tiles`, `Board.ports` y `Board.origin`, devolviendo `null` o un `ErrorCode`, en core.js
- [X] T014 Implementar `newGame({seed, players, mode, board?})`: valida `Game.config` (data-model.md `Game.config`: players 3|4, mode), cada jugador (data-model.md `Player.name` saneado, `Player.color` distintos, `Player.kind`, `Player.aiLevel`), crea `Game` (data-model.md «Partida (Game)», campos citados a continuación) con `Game.v`, `Game.seed`, `Game.board`, `Game.robber` en el desierto, `Game.players` con `Player.hand`, `Player.cards`, `Player.newCards`, `Player.played`, `Player.pieces` iniciales, `Game.buildings` (54 `null`), `Game.roads` (72 `null`), `Game.bank` (`BANK_START`), `Game.deck` barajado con `Game.rng` arrancado en `fnv(seed + "/juego")`, `Game.turn = 0`, `Game.current = 0`, `Game.phase = "setup"`, `Game.setup`, `Game.rolled = false`, `Game.offer = null`, `Game.longest`, `Game.army`, `Game.winner = null`, `Game.log = []`; lanza `CoreError` si algo es inválido, en core.js
- [X] T015 Implementar el motor: `clone(state)` estructural, tabla de despacho `validate(state, action)` / `apply(state, action) → {ok, state, events}` que rechaza con `"bad-action"`, `"bad-index"`, `"not-your-turn"`, `"wrong-phase"` y `"game-over"` antes de llamar al manejador de cada `type`; los eventos se agregan a `Game.log` recortado a ~200 (data-model.md `Game.log`, `Event.kind`, `Event.data`); exportar `ERROR_CODES` y `ACTION_REVEALS` (contracts/core-api.md, tabla «Acciones»), en core.js
- [X] T016 Implementar `view(state, seat|null)` de redacción: manos y cartas ajenas como conteo, quitar `Game.deck` (solo el largo), `Game.rng` y `Game.seed` (hasta `ended`), y el recurso de `steal` solo para ladrón y víctima (research R8); y `isOver(state)`, en core.js

### Armazón de la interfaz

- [X] T017 [P] Escribir el CSS base: variables de tema claro y oscuro (`prefers-color-scheme` y preferencia manual), tipografía, botones ≥ 44 px, foco visible, `prefers-reduced-motion`, diseño de celular vertical a 360 px con panel de mano fijo abajo y cajón de registro, y diseño de escritorio, en index.html
- [X] T018 Crear la tabla `TEXTOS` en español con nombres del tema (recursos, cartas «Alguacil», «Escritura», «Cuadrilla de caminos», «Buena cosecha», «Acaparador», títulos, bandoleros) y la traducción de cada `ErrorCode` a un texto de toast (research R13), en index.html
- [X] T019 Implementar el sistema de toasts tipo chat abajo a la izquierda, con `role="status"`, que nunca usa `alert` y muestra nombres con `textContent`, en index.html
- [X] T020 Implementar el dibujo SVG del tablero desde `GEOMETRY` y `Game.board`: `viewBox` en unidades de casilla, casillas con color + patrón + icono por recurso, fichas de número con puntos de probabilidad y 6/8 resaltados, puertos con su tasa, bandoleros, caminos y poblados/ciudades con color + letra A–D + forma por jugador (data-model.md `Player.color`), en index.html
- [X] T021 Implementar la navegación entre pantallas (Inicio / Jugar / Diseñar / Reglas) y el selector de tema en Inicio, en index.html

**Checkpoint**: El núcleo crea partidas y tableros válidos, las pruebas de geometría y tablero
pasan y la interfaz dibuja un tablero al azar.

---

## Phase 3: User Story 1 - Partida completa en una pantalla (Priority: P1) 🎯 MVP

**Goal**: De 3 a 4 personas juegan en el mismo dispositivo desde la colocación inicial hasta que
alguien llega a 10 puntos, con todas las reglas del género salvo el comercio.

**Independent Test**: Tres personas juegan una partida de principio a fin en un celular y en una
computadora; el juego aplica todas las reglas y declara al ganador correcto (quickstart §2.1).

### Tests for User Story 1 ⚠️

> **Escribir primero y comprobar que fallan**

- [X] T022 [P] [US1] Prueba de colocación: serpiente 1→N→1 para 3 y 4 jugadores, poblado y luego camino unido a él, regla de distancia, cobro del 2.º poblado (US1-1), y paso a `preRoll` del primer jugador, en tests/setup.test.js
- [X] T023 [P] [US1] Prueba de turno: dados desde `Game.rng`; producción 1 por poblado y 2 por ciudad salvo la casilla de los bandoleros (US1-2); banco escaso con uno y con varios cobradores; 7 con descarte de `floor(mano/2)` para quien tiene > 7 y rechazo de descartes incompletos (`"bad-discard"`); mover bandoleros (`"same-robber-tile"`); robo con víctima única (también se elige, para poder deshacer el movimiento), sin víctimas y con varias (`"no-victim"`) (US1-3), en tests/turn.test.js
- [X] T024 [P] [US1] Prueba de construcción: costos FR-008, distancia y conexión FR-009 (`"distance-rule"`, `"not-connected"`, `"occupied"`), límites FR-010 (`"no-pieces"`), la ciudad devuelve su poblado a la reserva, `missing()` para la ciudad sin recursos (US1-4) y `targets()` por tipo, en tests/build.test.js
- [X] T025 [P] [US1] Prueba de cartas de gremio: mazo de 25 con la composición de `DECK`, compra con `"deck-empty"`, una carta por turno (`"card-already-played"`), nunca la comprada en el turno (`"card-not-playable"`), alguacil → `moveRobber`, cuadrilla → `roadBuilding` con 2 caminos gratis o sin opciones, buena cosecha con banco vacío, acaparador, y las de punto ocultas que cuentan para ganar; cuadrilla jugada en `preRoll` vuelve a `preRoll` y obliga a tirar; alguacil antes de tirar vuelve a `preRoll`; `endTurn` en `roadBuilding` → `"wrong-phase"`, en tests/cards.test.js
- [X] T026 [P] [US1] Prueba de puntuación: camino más largo con ramas, ciclos, corte por poblado rival, empate del titular (lo conserva), pérdida con empate de otros (sin dueño), umbral de 5; mayor guardia con umbral 3 y solo superando; victoria del jugador en turno con ≥ 10 (incluidas las cartas de punto ocultas) y desglose de todos (US1-5); `publicScore` sin cartas de punto, en tests/scoring.test.js
- [X] T027 [P] [US1] Prueba de deshacer: con un ayudante de pila (como el de la UI) sobre `ACTION_REVEALS`, se puede deshacer un camino antes de tirar y no después de `roll`, `buyCard`, `steal`, `playMonopoly` o `endTurn` (US1-6); rehacer repone la jugada y se vacía con una acción nueva, en tests/undo.test.js
- [X] T028 [P] [US1] Prueba de vista: `view(state, seat)` muestra la mano propia completa, las ajenas solo como conteo, oculta mazo, `rng` y semilla, y el recurso robado solo lo ven ladrón y víctima, en tests/view.test.js

### Implementation for User Story 1 (núcleo)

- [X] T029 [US1] Implementar `placeSettlement` y `placeRoad` de la fase `setup` con `Game.setup` (data-model.md `Game.setup`: `step` 0..2N-1, `need`, `lastVertex`), orden en serpiente, cobro del 2.º poblado y paso a `preRoll`, en core.js
- [X] T030 [US1] Implementar `roll`: dos dados desde `Game.rng`, `Game.dice` (data-model.md `Game.dice`), producción respetando `Game.robber` y el banco escaso (data-model.md `Game.bank` 0..19, invariante banco + manos = 19), y con 7 el paso a `discard` (llenando `Game.pendingDiscard`, data-model.md `Game.pendingDiscard`) o a `moveRobber`; pone `Game.rolled = true` (data-model.md `Game.rolled`), en core.js
- [X] T031 [US1] Implementar `discard` (cualquier asiento con pendiente; suma exacta y sin exceder `Player.hand`, data-model.md `Player.hand`), `moveRobber` (data-model.md `Game.robber` 0..18, distinto del actual) y `steal` (recurso al azar desde `Game.rng`; siempre se elige la víctima, aunque sea una sola, para que mover se pueda deshacer antes de robar; los guardados anteriores con robo automático se completan al cargarlos; vuelve a `Game.rolled ? "main" : "preRoll"`, data-model.md `Game.rolled`), en core.js
- [X] T032 [US1] Implementar `buildRoad`, `buildSettlement` y `buildCity` con costos, regla de distancia, conexión y piezas restantes (data-model.md `Player.pieces` roads 0..15, settlements 0..5, cities 0..4; `Game.buildings`, `Game.roads` e invariantes de «Construcciones»), en core.js
- [X] T033 [US1] Implementar `buyCard` (roba del final de `Game.deck` a `Player.newCards`, data-model.md `Game.deck`, `Player.newCards`) y `playKnight`, `playRoads`, `playPlenty`, `playMonopoly` con `Game.cardPlayedThisTurn` y `Game.freeRoads` (data-model.md `Game.cardPlayedThisTurn`, `Game.freeRoads` 0..2), sumando a `Player.played` (data-model.md `Player.played`) y descontando de `Player.cards` (data-model.md `Player.cards`); al acabar `roadBuilding` (2 caminos o sin opciones) se vuelve a `Game.rolled ? "main" : "preRoll"`, en core.js
- [X] T034 [US1] Implementar `endTurn`: pasa `newCards` a `cards`, cancela `Game.offer`, reinicia `cardPlayedThisTurn`, avanza `Game.current` y `Game.turn` (data-model.md `Game.current`, `Game.turn`) reinicia `Game.rolled` (data-model.md `Game.rolled`) y va a `preRoll`; solo se acepta en `main`, en core.js
- [X] T035 [US1] Implementar el camino más largo (DFS sin repetir aristas, cortado por construcciones rivales) y su reasignación tras cada camino o poblado, y la mayor guardia tras cada alguacil, en `Game.longest` y `Game.army` (data-model.md `Game.longest`, `Game.army`, «Puntuación»), en core.js
- [X] T036 [US1] Implementar `score`, `publicScore` y la comprobación de victoria tras cada acción del jugador en turno, que pasa a `ended` con `Game.winner` (data-model.md `Game.winner`, `Game.phase`) y un evento `win {seat, breakdown}`, en core.js
- [X] T037 [US1] Implementar `legalActions(state, seat)` (lista concreta por fase, con plantilla `{type:"discard", choose:…}`), `targets(state, seat, kind)` para `road`, `settlement`, `city` y `robber`, y `missing(state, seat, kind)`, en core.js

### Implementation for User Story 1 (interfaz)

- [X] T038 [US1] Pantalla «Nueva partida en una pantalla»: 3 o 4 jugadores, nombres de 1 a 20 caracteres y colores distintos (data-model.md `Player.name`, `Player.color`), semilla nueva con `crypto.getRandomValues` → `newSeed`, y arranque con `newGame`, en index.html
- [X] T039 [US1] Bucle de juego de la UI: un solo `dispatch(action)` que llama a `apply`, guarda el estado, redibuja y muestra el `ErrorCode` traducido en un toast si falla; la UI nunca decide reglas (principio I), en index.html
- [X] T040 [US1] Barra de estado siempre visible (FR-020): de quién es el turno, la fase, los puntos públicos, las cartas por jugador, los últimos dados y el registro de eventos legible desde `Game.log`, en index.html
- [X] T041 [US1] Resaltar en el SVG los `targets()` de la acción elegida con objetivos táctiles invisibles ≥ 44 px a 360 px, para la colocación inicial, construir y mover bandoleros, en index.html
- [X] T042 [US1] Panel de mano y acciones: recursos con iconos, botones Tirar / Camino / Poblado / Ciudad / Carta / Terminar turno habilitados según `legalActions`, y en los deshabilitados el texto de lo que falta según `missing()` (US1-4), en index.html
- [X] T043 [US1] Diálogos del 7: descarte por jugador (pasando el dispositivo, sin confirmar hasta sumar lo exacto), elegir víctima del robo y aviso del recurso robado solo al ladrón, en index.html
- [X] T044 [US1] Diálogos de cartas de gremio: lista de jugables y nuevas (no jugables) con nombres de `TEXTOS`, elegir 2 recursos para «Buena cosecha», 1 recurso para «Acaparador» y flujo de 2 caminos gratis, en index.html
- [X] T045 [US1] Pantalla «Pasa a X» que oculta la mano al pasar el turno hasta que el siguiente jugador confirma (FR-019), en index.html
- [X] T046 [US1] Deshacer y rehacer local: pila de instantáneas de 300 como máximo que se vacía tras cualquier acción con `ACTION_REVEALS` verdadero o de otro asiento, con botones y teclas Z / Mayús+Z, desactivado en línea (FR-022, research R6), en index.html
- [X] T047 [US1] Teclado (SC-005): flechas para recorrer los sitios válidos resaltados, Enter para confirmar, una letra por acción (D tirar, C camino, P poblado, U ciudad, R comprar, G cartas, B banco, T ofrecer, F terminar) y otra por recurso en los diálogos (M madera, A arcilla, E piedra, J paja, O oveja), Esc cerrar diálogo, con foco visible y el número de tecla visible junto a cada opción de los diálogos y del panel de mano (guía, «Interfaz»), en index.html
- [X] T048 [US1] Pantalla de fin: ganador y desglose de puntos de todos (US1-5) con botón de nueva partida, en index.html
- [X] T049 [US1] Pantalla «Reglas» corta en español con un ejemplo de turno (FR-024), accesible desde Inicio y desde la partida, en index.html

**Checkpoint**: Se juega una partida local completa (sin comercio) y `node --test` pasa para
setup, turn, build, cards, scoring, undo y view.

---

## Phase 4: User Story 2 - Comercio entre jugadores y con el banco (Priority: P1)

**Goal**: El jugador en turno ofrece intercambios a uno o a todos, que aceptan, rechazan o
contraofertan, y cambia con el banco a 4:1, 3:1 o 2:1 según sus puertos.

**Independent Test**: En una partida local, un jugador hace una oferta, otro la acepta y los
recursos cambian; otro jugador con puerto 2:1 cambia con el banco (quickstart §2.3).

### Tests for User Story 2 ⚠️

- [X] T050 [P] [US2] Prueba de comercio: `bankRate` 4/3/2 según puertos, `bankTrade` a cada tasa y con banco vacío (`"bank-empty"`); `offerTrade` solo del jugador en turno (US2-3, `"not-your-turn"`), validación de `give`/`get` (`"bad-trade"`); `respondTrade` accept/reject/counter; `confirmTrade` atómico que revalida las dos manos (US2-1); `cancelTrade` y `"offer-closed"`; la oferta se cancela al construir y al terminar el turno, en tests/trade.test.js

### Implementation for User Story 2

- [X] T051 [US2] Derivar los puertos de cada jugador al construir poblados, en `Player.ports` (data-model.md `Player.ports`), e implementar `bankRate(state, seat, r)`, en core.js
- [X] T052 [US2] Implementar `bankTrade {give, get}` con la tasa de `bankRate`, en fase `main`, en core.js
- [X] T053 [US2] Implementar `offerTrade`, `respondTrade`, `confirmTrade` y `cancelTrade` sobre `Game.offer` (data-model.md `Offer.id`, `Offer.from`, `Offer.to`, `Offer.give`, `Offer.get`, `Offer.responses`, «Validación» de Offer), con una sola oferta abierta y cancelación al construir, comprar o terminar el turno (research R5), en core.js
- [X] T054 [US2] Agregar a `legalActions` las plantillas de comercio `{type:"offerTrade", choose:…}`, `bankTrade` concretos y `respondTrade` para los rivales con oferta pendiente, en core.js
- [X] T055 [US2] Panel de comercio con el banco: elegir qué dar y qué recibir mostrando la tasa de cada recurso, en index.html
- [X] T056 [US2] Panel de oferta a jugadores: armar `give`/`get`, elegir destinatario o «todos», pantalla «Pasa el dispositivo a X» para que cada rival acepte, rechace o contraoferte, y lista de respuestas para que el jugador en turno confirme con quién o cancele, en index.html

**Checkpoint**: US1 y US2 juntas dan el juego de mesa completo en una pantalla.

---

## Phase 5: User Story 3 - Jugar contra la computadora (Priority: P2)

**Goal**: Una persona juega contra 2 o 3 rivales automáticos en nivel Fácil o Normal que tiran,
construyen, cambian con el banco y responden a ofertas.

**Independent Test**: Una persona juega una partida completa contra 3 rivales automáticos; nunca
hacen jugadas ilegales y la partida termina (quickstart §2.4).

### Tests for User Story 3 ⚠️

- [X] T057 [P] [US3] Prueba de IA: `aiDecide` solo devuelve acciones que pasan `validate`, en todas las fases (incluidos descarte y robo); misma semilla → mismo registro; `aiRespondTrade` devuelve `"accept"|"reject"`; 1 000 partidas IA contra IA (mitad fácil, mitad normal, 3 y 4 jugadores) terminan todas con ganador, sin jugadas ilegales y en < 2 min (SC-003, US3-3); la IA solo recibe `view()`, en tests/ai.test.js

### Implementation for User Story 3

- [X] T058 [US3] Implementar `aiSeed(seed, turn, seat, k)` con el flujo `fnv(seed + "/ia/" + turno + "/" + asiento)` que no toca `Game.rng` (research R2), en core.js
- [X] T059 [US3] Implementar la evaluación compartida para la IA sobre una `View`: puntos de producción por vértice, variedad, puertos útiles, objetivo actual (ciudad, poblado o carta) y distancia al objetivo, en core.js
- [X] T060 [US3] Implementar `aiDecide(view, seat, "easy", rngSeed)`: prioridades simples ciudad > poblado > carta > camino, colocación al azar ponderada por producción; siempre elige de `legalActions` o llena una plantilla que pasa `validate` (research R9), en core.js
- [X] T061 [US3] Implementar `aiDecide(view, seat, "normal", rngSeed)`: colocación por valor, plan de objetivo con cambios al banco y puerto, bandoleros al rival con más puntos sin tocar sus casillas, descarte de lo que menos sirve, cartas de gremio cuando convienen, en core.js
- [X] T062 [US3] Implementar `aiRespondTrade(view, seat, level, offer)` (fácil: acepta si no lo deja sin su siguiente construcción; normal: si mejora su distancia al objetivo y el ofertante tiene < 8 puntos) (depende de US2), en core.js
- [X] T063 [US3] Pantalla «Contra la computadora»: 1 humano + 2 o 3 rivales con `Player.kind = "ai"` y `Player.aiLevel` (data-model.md `Player.kind`, `Player.aiLevel`), nivel elegible, en index.html
- [X] T064 [US3] Worker de IA creado con `Blob` desde `ComarcaCore.source`, con caída al hilo principal si `Worker` falla; indicador «X está pensando…» con botón de cancelar que hace la jugada segura por defecto (research R9), en index.html
- [X] T065 [US3] Bucle de turno automático: aplica las acciones de la IA de una en una con pausas visibles de ~400 ms (instantáneas con `prefers-reduced-motion`) y turno total ≤ 2 s (SC-004); cada acción queda en el registro; las ofertas del humano se responden con `aiRespondTrade`; los descartes de la IA tras un 7 se resuelven sin pasar el dispositivo, en index.html

**Checkpoint**: Se puede jugar solo contra la computadora y la simulación masiva pasa.

---

## Phase 6: User Story 4 - Repetir y compartir una partida (Priority: P2)

**Goal**: La URL lleva solo la semilla; la partida se autoguarda, sobrevive a una recarga y se
guarda y abre como archivo, sin que un enlace ajeno pise la partida propia.

**Independent Test**: Dos navegadores abren la misma semilla y ven el mismo tablero; se cierra el
navegador a mitad de partida y al volver sigue donde estaba (quickstart §2.5).

### Tests for User Story 4 ⚠️

- [X] T066 [P] [US4] Prueba de formatos: `decodeUrl(encodeUrl(s)).seed === s` en cientos de semillas; `decodeSave(encodeSave(x))` reproduce el mismo estado (`JSON.stringify` igual) en cientos de partidas IA cortadas al azar; misma semilla y mismas acciones → mismos dados y cartas (US4-1); el `snapshot` que no coincide se descarta; `migrate` con `v` futura → `"version-futura"`; `decodePrefs(encodePrefs(p))` en cientos de preferencias al azar, en tests/formats.test.js
- [X] T067 [P] [US4] Prueba de datos malos: texto vacío, JSON truncado en cada posición, tipos cambiados, índices fuera de rango, acción de otro asiento, 20 piedras de más en una acción, `v` futura, archivo de más de 2 MB, más de 20 000 acciones y recursos inventados; nada lanza y todo devuelve error o advertencia `["acciones-invalidas", k]` con el estado hasta `k-1`; URLs `#v=1&s=0OO1IL` y `#v=9&s=K7PQ3M` → `null`; preferencias con campos inválidos vuelven a su valor por defecto, en tests/badinput.test.js

### Implementation for User Story 4

- [X] T068 [US4] Implementar `encodeUrl(seed)` → `#v=1&s=…` y `decodeUrl(hash)` que ignora claves desconocidas y nunca lanza (contracts/formats.md §1), en core.js
- [X] T069 [US4] Implementar `migrate(obj, format)` con una cadena de migraciones por formato y el error `"version-futura"` (contracts/formats.md §5), en core.js
- [X] T070 [US4] Implementar `encodeSave({seed, config, board, actions, snapshot})` y `decodeSave(text)`: `try` sobre `JSON.parse`, `format === "comarca-partida"`, tope de 2 MB, `migrate`, validación de forma (data-model.md `Game.seed`, `Game.config`, `Player.name`, `Player.color`, `Board.tiles` vía `validateBoard`), ≤ 20 000 acciones, y nueva partida que vuelve a jugar cada acción con `apply`, deteniéndose en la primera inválida (contracts/formats.md §2, research R7), en core.js
- [X] T070a [US4] Implementar `encodePrefs(prefs)` y `decodePrefs(text)` puros (contracts/formats.md §4, data-model.md «Ranuras de guardado»): `try` sobre `JSON.parse`, `migrate`, cada campo inválido se reemplaza por su valor por defecto y nunca lanza, en core.js
- [X] T071 [US4] Capa de almacenamiento de la UI con `try` en cada acceso a `localStorage` y las claves `comarca-partida-v1`, `comarca-ajena-v1` y `comarca-prefs-v1`; preferencias analizadas con `decodePrefs` del núcleo (contracts/formats.md §4), en index.html
- [X] T072 [US4] Autoguardado tras cada acción (registro de acciones + `snapshot`) y reanudación al cargar la página (US4-2), en index.html
- [X] T073 [US4] Al cargar, leer el `hash` con `decodeUrl`: si es inválido, toast «El enlace no es válido; se abrió tu partida»; si la semilla ≠ la propia, diálogo «Empezar partida nueva con el tablero K7PQ3M» que usa la ranura `comarca-ajena-v1` sin tocar `comarca-partida-v1` (US4-3, FR-028); actualizar el `hash` al empezar partida, en index.html
- [X] T074 [US4] Botón «Copiar enlace» con `navigator.clipboard.writeText` y respaldo de campo seleccionable (FR-027), en index.html
- [X] T075 [US4] Guardar partida como archivo `comarca-<SEMILLA>-turno-<N>.json` y abrir `.json` con `decodeSave`, mostrando toast en error y ofreciendo abrir hasta el último punto válido con la advertencia `acciones-invalidas`, sin tocar la partida actual si se cancela, en index.html

**Checkpoint**: La partida sobrevive a recargas, se comparte por enlace y se mueve como archivo.

---

## Phase 7: User Story 5 - Partida en línea (Priority: P3)

**Goal**: Un anfitrión crea una sala con código corto, los invitados entran desde sus
dispositivos, cada quien ve solo su mano y el anfitrión valida todo, con reconexión.

**Independent Test**: Tres dispositivos (o tres pestañas con `?net=local`) juegan una partida
completa; uno se desconecta y vuelve sin romperla (quickstart §2.7).

### Tests for User Story 5 ⚠️

- [X] T076 [P] [US5] Prueba de `timeoutSkip`: solo con `target` = jugador en turno o con descarte pendiente; descarte automático determinista de las pilas más grandes sin consumir `Game.rng`; oferta pendiente cuenta como rechazo; termina el turno, en tests/turn.test.js
- [X] T077 [P] [US5] Prueba de mensajes de red con `parseNetMessage`: `proto` distinto, `t` desconocido, más de 64 KB, `name` fuera de 1–20, `token` fuera de 16–32 `[A-Za-z0-9]`, `intent` con `timeoutSkip` o con `seat` incluido, `seq` no entero; copia del invitado rota, truncada o de `v` futura con `decodeCopy`; nada lanza y todo devuelve error, en tests/badinput.test.js

### Implementation for User Story 5

- [X] T078 [US5] Implementar la acción `timeoutSkip {target}` según contracts/net-protocol.md «Tiempos y reconexión», en core.js
- [X] T079 [US5] Implementar `parseNetMessage(obj)` puro que valida la forma, los tipos y los rangos de cada mensaje de las tablas de contracts/net-protocol.md (sin tocar la red), en core.js
- [X] T079a [US5] Implementar `encodeCopy(view, room)` y `decodeCopy(text)`, que valida la forma de la copia del invitado (`migrate`, `validateBoard` no estricto, rangos de la `View`) y nunca lanza (contracts/formats.md §6), en core.js
- [X] T080 [US5] Capa `net` intercambiable (`emit`, `on`, `peers`, `onPeers`, `leave`) con tres transportes en orden: PeerJS 1.5.x cargado bajo demanda por CDN con id `comarca-v1-<CÓDIGO>`, sala de claude.ai si existe, y `BroadcastChannel` con `?net=local` o en `file://` (research R10), en index.html
- [X] T081 [US5] Pantalla «En línea»: crear sala con código de 4 símbolos de `SEED_ALPHABET` o entrar escribiendo el código; lobby con lista de jugadores; estado de sala en `Room` (data-model.md `Room.code`, `Room.role`, `Room.seats`, `Room.proto`), en index.html
- [X] T082 [US5] Lado anfitrión: asociar conexión → puesto tras `hello` (token de puesto, reconexión o espectador), recibir `intent`, poner `seat` desde la conexión, validar con `parseNetMessage` + `validate`, aplicar o contestar `reject`; mandar `state` con `view(state, seat)` por puesto, agrupado a ≤ 5/s y latido cada 5 s, sin semilla ni `rng` hasta `ended`, y `presence` (US5-1, US5-2, US5-4), en index.html
- [X] T083 [US5] Lado invitado: `hello` con token guardado en `comarca-token-v1` (en `sessionStorage` con `?net=local`, para que cada pestaña sea un jugador; data-model.md «Ranuras de guardado»), `ping` cada 3 s, enviar `intent` con `seq`, descartar `state` con `rev` viejo, dibujar desde la `View` recibida, mostrar `reject` como toast, y sin deshacer, en index.html
- [X] T084 [US5] Presencia y tiempos en el anfitrión: desconectado tras 10 s sin mensajes; si el puesto en turno sigue desconectado 60 s, aplicar `timeoutSkip`; al volver con el mismo token, `welcome` + `state` completo de inmediato (US5-3, SC-007), en index.html
- [X] T085 [US5] Cierre de sala: el anfitrión manda `closed`; el invitado muestra aviso claro y guarda la última vista en `comarca-copia-v1` con `encodeCopy`, que solo se puede ver desde «Ver la última partida en línea» (tablero final y registro, sin retomarla); el anfitrión puede reabrir la sala desde su partida guardada y los invitados se reconectan con su token, en index.html

**Checkpoint**: Partida en línea completa con validación en el anfitrión y reconexión.

---

## Phase 8: User Story 6 - Diseñar un tablero propio (Priority: P3)

**Goal**: En un modo «Diseñar» aparte, el jugador arma un tablero (tipo y número de cada casilla
y tipo de cada puerto), juega con él y lo comparte como archivo.

**Independent Test**: Se diseña un tablero, se juega una partida en él y el archivo exportado abre
el mismo tablero en otro navegador (quickstart §2.8).

### Tests for User Story 6 ⚠️

- [X] T086 [P] [US6] Prueba de tableros diseñados: `boardWarnings` da `"adjacent-6-8"`, `"nonstandard"` y `"missing-resource"` cuando corresponde (US6-2); `validateBoard(board, {strict:false})` acepta mezclas libres con al menos 1 casilla productiva; ida y vuelta `decodeBoardFile(encodeBoardFile(b, name))`; `newGame` con `board` diseñado y la semilla solo para dados y mazo; partida guardada con `board` no nulo de ida y vuelta; ida y vuelta de `decodeBoardLibrary(encodeBoardLibrary(lib))` y biblioteca con una entrada rota que conserva las demás, en tests/board.test.js

### Implementation for User Story 6

- [X] T087 [US6] Implementar `boardWarnings(board)` y aceptar `board` con `Board.origin = "custom"` en `newGame` (data-model.md `Board.origin`, `Board.tiles`, `Board.ports`), en core.js
- [X] T088 [US6] Implementar `encodeBoardFile(board, name)` y `decodeBoardFile(text)` con `format === "comarca-tablero"`, nombre de 1 a 20 caracteres, `validateBoard(…, {strict:false})` y las advertencias, más `encodeBoardLibrary(lib)` y `decodeBoardLibrary(text)` para `comarca-tableros-v1`, que descartan las entradas inválidas sin perder las válidas (contracts/formats.md §3), en core.js
- [X] T089 [US6] Pantalla «Diseñar»: partir de un tablero al azar o vacío; tocar o usar teclado sobre una casilla para elegir tipo y número, y sobre un puerto para elegir tipo; ver las advertencias de `boardWarnings` en vivo (US6-1), en index.html
- [X] T090 [US6] Biblioteca de tableros en `localStorage["comarca-tableros-v1"]` con autoguardado de cada cambio, lista con nombre y fecha, renombrar y borrar (con confirmación propia, sin `confirm`), en index.html
- [X] T091 [US6] Exportar e importar tableros como `.json` con `decodeBoardFile` y toast en error; botón «Jugar con este tablero» que avisa (sin impedir) si hay advertencias (US6-2) y crea la partida con `board`; abrir Diseñar con `#…&modo=diseñar`, en index.html

**Checkpoint**: Todas las historias funcionan por separado.

---

## Phase 9: Polish & Cross-Cutting Concerns

**Purpose**: Calidad, accesibilidad, rendimiento y validación final

- [X] T092 Modo `?humo=1` en la UI: partida de 3 IA fáciles con semilla fija, sin animación, hasta terminar o 400 acciones; `window.onerror` y `console.error` envuelto cuentan errores; escribe `data-humo="ok|fallo"` y `data-errores="N"` en `<body>` (research R12), en index.html
- [X] T092a Modo `?humo=red`: transporte `memoria` en la capa `net` (anfitrión y 2 invitados IA en la misma página); a mitad de partida desconecta un invitado 3 s, lo reconecta con su token y comprueba que recupera su puesto y su mano en < 10 s (SC-007), que se aplica `timeoutSkip` si pasa de 60 s de tiempo virtual y que la partida termina sin errores (guía, checklist «reconexión probada»), en index.html
- [X] T093 [P] Script de humo que ejecuta `chromium --headless --virtual-time-budget=20000 --dump-dom "file://…/index.html?humo=1"` y falla si no encuentra `data-humo="ok"` y `data-errores="0"`; repite la comprobación con `?humo=red`, en tests/smoke.sh
- [X] T094 Revisión de accesibilidad: `aria-label` en botones de solo icono, `aria-live` en toasts y registro, contraste AA en los dos temas, jugadores distinguibles en escala de grises (letra y forma), sin dependencias de hover (principio VI), en index.html
- [X] T095 Revisión a 360 px en vertical y en escritorio: objetivos ≥ 44 px, panel de mano, cajón del registro y diálogos sin desbordes (SC-005), en index.html
- [X] T096 [P] Prueba de rendimiento: 1 acción `apply` + `legalActions` < 5 ms de media; volver a jugar una partida de ~800 acciones con `decodeSave` < 100 ms; `aiDecide` < 20 ms de media (plan «Performance Goals»), en tests/perf.test.js
- [X] T097 Repetir la revisión contra la checklist de `../guias-juegos-de-mesa.md` sobre lo implementado (la revisión previa a implementar está en plan.md, «Revisión de tareas contra la checklist de la guía») y anotar en plan.md cualquier desviación nueva
- [X] T098 Ejecutar quickstart.md completo: `node --check core.js`, `node --test`, `bash tests/smoke.sh`, `grep -n "Math.random" core.js` vacío, y los escenarios manuales §2.1–§2.9

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sin dependencias.
- **Foundational (Phase 2)**: depende de Setup. BLOQUEA todas las historias.
- **US1 (Phase 3)**: depende de Foundational. Es el MVP.
- **US2 (Phase 4)**: depende de Foundational; su UI se monta sobre el bucle de juego de US1
  (T039–T042), así que en la práctica va después de US1.
- **US3 (Phase 5)**: depende de US1 (reglas del turno completas para que la IA juegue).
  T062 (`aiRespondTrade`) depende de US2.
- **US4 (Phase 6)**: depende de US1 (necesita acciones que volver a jugar); T066 usa la IA de
  US3 para generar partidas al azar (si US3 no está, usar partidas de `tests/helpers.js`).
- **US5 (Phase 7)**: depende de US1 y US2 (y de `view`, ya en Foundational).
- **US6 (Phase 8)**: depende solo de Foundational para el núcleo; «Jugar con este tablero»
  necesita US1.
- **Polish (Phase 9)**: depende de las historias deseadas; T092 necesita US3; T092a necesita US5.

### User Story Dependencies

```text
Setup → Foundational → US1 ─┬─► US2 ─┬─► US5
                            │        └─► US3 (T062)
                            ├─► US3
                            ├─► US4
                            └─► US6 (UI de juego)
```

### Within Each User Story

- Pruebas primero, y deben fallar antes de implementar.
- Núcleo (`core.js`) antes que interfaz (`index.html`).
- Las tareas de un mismo archivo van en el orden de sus IDs.
- Cerrar la historia y validar su checkpoint antes de pasar a la siguiente prioridad.

### Parallel Opportunities

- Setup: T002–T006a en paralelo tras T001.
- Foundational: T007 y T008 (pruebas) en paralelo; T017 (CSS) en paralelo con el núcleo.
- Dentro de cada historia, todas las pruebas [P] van en paralelo (archivos distintos).
- Núcleo e interfaz de una historia pueden avanzar a la vez entre dos personas, ya que son
  archivos distintos, siempre que la interfaz espere a la función del núcleo que llama.
- Tras US1, el núcleo de US4 (T068–T070) y de US6 (T087–T088) puede hacerse en paralelo con US2
  y US3 si los trabaja otra persona (mismo `core.js`: coordinar por secciones).

---

## Parallel Example: User Story 1

```bash
# Lanzar juntas todas las pruebas de US1:
Task: "Prueba de colocación en tests/setup.test.js"
Task: "Prueba de turno en tests/turn.test.js"
Task: "Prueba de construcción en tests/build.test.js"
Task: "Prueba de cartas de gremio en tests/cards.test.js"
Task: "Prueba de puntuación en tests/scoring.test.js"
Task: "Prueba de deshacer en tests/undo.test.js"
Task: "Prueba de vista en tests/view.test.js"

# Luego, en paralelo por archivo:
Task: "T029–T037 núcleo de US1 en core.js"          # una persona
Task: "T038–T049 interfaz de US1 en index.html"     # otra persona, siguiendo al núcleo
```

## Parallel Example: User Story 4

```bash
Task: "Prueba de formatos en tests/formats.test.js"
Task: "Prueba de datos malos en tests/badinput.test.js"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Fase 1: Setup.
2. Fase 2: Foundational (bloquea todo).
3. Fase 3: US1.
4. **PARAR Y VALIDAR**: partida local completa de 3 jugadores en celular y escritorio.
5. Ya se puede jugar en familia (sin comercio entre jugadores).

### Incremental Delivery

1. Setup + Foundational → base lista.
2. + US1 → partida local (MVP).
3. + US2 → juego de mesa completo en una pantalla (las dos P1).
4. + US3 → modo un jugador; con ella, la simulación de 1 000 partidas (SC-003).
5. + US4 → guardar, recargar y compartir.
6. + US5 → en línea.
7. + US6 → diseñar tableros.
8. Polish → humo, accesibilidad, rendimiento y quickstart.

### Parallel Team Strategy

Con varias personas: todas juntas en Setup + Foundational; luego una lleva el núcleo
(`core.js`) historia por historia y otra la interfaz (`index.html`) detrás; las pruebas se
reparten por archivo.

---

## Notes

- [P] = archivo distinto y sin dependencias pendientes.
- La etiqueta [Story] enlaza cada tarea con su historia.
- Antes de cada commit: `node --check core.js` y `node --test` en verde (constitución).
- Commit tras cada tarea o grupo lógico.
- Evitar: tareas vagas, conflictos en el mismo archivo y dependencias entre historias que rompan
  su independencia.
