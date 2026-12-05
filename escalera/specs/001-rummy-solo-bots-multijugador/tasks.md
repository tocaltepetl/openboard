---

description: "Lista de tareas para implementar Escalera (001-rummy-solo-bots-multijugador)"
---

# Tasks: Juego de rummy en solitario, contra bots y multijugador («Escalera»)

**Input**: Documentos de diseño en `specs/001-rummy-solo-bots-multijugador/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/ (core-api.md,
formats.md, net-protocol.md), quickstart.md

**Tests**: SÍ se incluyen. La constitución («Flujo de trabajo y calidad») exige pruebas del
núcleo en Node (`node --test`), ida y vuelta de formatos, datos malos y prueba de humo en Chromium.
En cada historia las pruebas se escriben primero y deben fallar antes de implementar.

**Organization**: Tareas agrupadas por historia de usuario para implementar y probar cada una por
separado. Orden de fases según prioridad de la spec: US1 (P1), US2 (P1), US3 (P2), US4 (P2),
US6 (P2), US5 (P3).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: se puede hacer en paralelo (archivo distinto, sin dependencias pendientes)
- **[Story]**: historia a la que pertenece (US1…US6)
- Las rutas son relativas a la raíz del repositorio

## Path Conventions

Proyecto estático único en la raíz (plan.md, «Project Structure»): `core.js` (reglas puras,
búsqueda, IA, pistas y formatos), `index.html` (interfaz y red, con CSS y JS dentro) y `tests/`
(`node --test`). `core.js` e `index.html` son un archivo cada uno, así que las tareas sobre el
mismo archivo **no** llevan [P] entre sí; sí lo llevan las pruebas, que van en archivos separados.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Esqueleto del proyecto y herramientas de prueba

- [X] T001 Crear `core.js` como fábrica autocontenida `function EscaleraCoreFactory(){ … return api; }` con doble export (`window.EscaleraCore` y `module.exports`) y `api.source = EscaleraCoreFactory.toString()` para el Worker (research R5), sin DOM, red, `localStorage`, `Date` ni `Math.random`, en core.js
- [X] T002 [P] Crear `index.html` con `<!DOCTYPE html>`, `lang="es"`, viewport móvil, bloques `<style>` y `<script>` internos, carga de `core.js`, tabla `TEXTOS` (research R12) y contenedores de pantallas Inicio / Configurar / Jugar / Reglas / Resultado, en index.html
- [X] T003 [P] Crear `package.json` sin dependencias con scripts `check` (`node --check core.js && for f in tests/*.js; do node --check "$f" || exit 1; done && node tests/check-inline.js`), `test` (`node --test`) y `smoke` (`bash tests/smoke.sh`), en package.json
- [X] T004 [P] Crear `tests/helpers.js` con: carga de `core.js`, atajo `t("R7a")`/`t("J0")` que convierte nombres legibles en ids (data-model.md `Ficha`), configuraciones estándar de solitario, contra bots y local, semilla fija, y ayudante `run(state, ...actions)` que falla la prueba si alguna acción da `ok:false`, en tests/helpers.js
- [X] T005 [P] Crear `tests/fixtures/README.md` que explica que ahí van guardados de versiones anteriores (contracts/formats.md «Migraciones») y posiciones de prueba, en tests/fixtures/README.md
- [X] T006 [P] Crear `tests/purity.test.js` que lee `core.js` como texto y falla si aparece `Math.random`, `Date`, `document`, `window.` (fuera del export), `localStorage` o `fetch` (principios I y III), en tests/purity.test.js
- [X] T007 [P] Crear `tests/check-inline.js`, que extrae cada `<script>` sin `src` de `index.html`, le pasa `node --check` desde un archivo temporal y falla indicando la línea dentro del HTML, en tests/check-inline.js
- [X] T000 Revisar este tasks.md contra la checklist de `../guias-juegos-de-mesa.md` antes de empezar la Fase 2 y anotar las desviaciones en plan.md (constitución, «Antes de implementar»), en specs/001-rummy-solo-bots-multijugador/plan.md

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Fichas, combinaciones, azar y reparto, estado, motor de acciones `play`/`draw`, vista
redactada y armazón visual de la mesa. Todas las historias dependen de esto.

**⚠️ CRITICAL**: Ninguna historia puede empezar hasta terminar esta fase.

### Pruebas de la base (escribir primero, deben fallar)

- [X] T008 [P] Prueba de fichas: 106 ids, `tileColor`/`tileNumber`/`isJoker` según data-model.md `Ficha.color`, `Ficha.number`, `Ficha.copy`, `Ficha.joker`; `rackPoints` con comodín = 30 (data-model.md `Ficha.points`); `sortRack` por color y por número, en tests/tiles.test.js
- [X] T009 [P] Prueba de combinaciones: grupos de 3–4 válidos e inválidos (color repetido, número distinto, 5 fichas), escaleras de 3–13 (mezcla de colores, hueco, 13→1 inválido, 1 solo al inicio), comodines en medio y en extremos, comodín que caería fuera de 1…13, y la regla de ambigüedad con una sola ficha no comodín (data-model.md `Combinación`, research R2); `classify` devuelve `values` y `points` correctos, en tests/combos.test.js
- [X] T010 [P] Prueba de reparto: con 1–4 asientos cada atril tiene 14 y el pozo el resto; la unión de mesa, atriles y pozo es exactamente 0…105 (invariante de data-model.md `Ficha`); 500 semillas repartidas dos veces dan el mismo reparto y la misma secuencia de robos (SC-005); la mano 2 usa su propio flujo y rota el jugador inicial (research R3); `parseSeed`/`newSeed` con el alfabeto de 31 símbolos (data-model.md `Game.seed`), en tests/deal.test.js
- [X] T011 [P] Prueba de `play`: todos los códigos de error de contracts/core-api.md «Reglas de `play`» con el índice `combo` correcto; bajada inicial que toca la mesa, usa fichas de la mesa o no llega a `initialMeld` (data-model.md `Config.initialMeld`); reorganización válida tras la bajada; jugada sin ninguna ficha propia rechazada; `apply` no muta el estado de entrada y deja `config` idéntico (data-model.md `Game.config`, inmutable), en tests/play.test.js
- [X] T012 [P] Prueba de turno: `draw` roba `pool[0]` y pasa el turno; con pozo vacío pasa y suma a data-model.md `Game.passStreak`; vaciar el atril lleva a `handOver` con `reason:"out"`; una ronda completa de pases lleva a `handOver` con `reason:"blocked"` (transiciones de data-model.md); acciones fuera de turno o en `handOver` rechazadas, en tests/turn.test.js
- [X] T013 [P] Prueba de vista: `view(state, seat)` no contiene atriles ajenos, `pool` ni `seed` mientras `phase !== "gameOver"`; tiene `rack`, `rackCounts`, `poolCount`, `melded`, `scores`, `hintsUsed`; el `log` no revela fichas robadas por otros; `view(state, null)` sin ningún atril (data-model.md `View`, SC-008), en tests/view.test.js

### Implementación de la base

- [X] T014 Implementar fichas: constantes `TILE_COUNT=106`, `JOKERS=[104,105]`, `tileColor`, `tileNumber`, `isJoker`, `rackPoints`, `sortRack` (data-model.md `Ficha.color`, `Ficha.number`, `Ficha.copy`, `Ficha.joker`, `Ficha.points`; contracts/core-api.md «Fichas y combinaciones»), en core.js
- [X] T015 Implementar `classify(combo)` con grupos, escaleras, comodines por posición y la regla de ambigüedad (data-model.md `Combinación`, research R2), en core.js
- [X] T016 Implementar azar: `fnv1a`, `mulberry32`, `SEED_ALPHABET`, `newSeed(rand32)`, `parseSeed` y `shuffle(arr, rng)` Fisher–Yates (research R3; data-model.md `Game.seed`), en core.js
- [X] T017 Implementar `parseConfig(obj)` validando data-model.md `Config.mode`, `Config.seats`, `Config.hands`, `Config.turnSeconds`, `Config.initialMeld`, `Config.hintLevel` y cada `Seat.name`, `Seat.kind`, `Seat.aiLevel`, `Seat.hintLevel`, `Seat.mark`, con sus combinaciones válidas por modo (sección «Configuración» de data-model.md), en core.js
- [X] T018 Implementar `newGame(seed, config)` y `dealHand(state, k)`: baraja desde `fnv(seed+"/mano/"+k)`, 14 fichas por asiento en orden, pozo, jugador inicial (mano 1 por semilla, luego rotación) e inicializa data-model.md `Game.v` (= 1), `Game.seed`, `Game.config`, `Game.hand`, `Game.phase`, `Game.turn`, `Game.turnCount`, `Game.table`, `Game.racks`, `Game.pool`, `Game.melded`, `Game.passStreak`, `Game.scores`, `Game.hintsUsed`, `Game.draws`, `Game.log`, en core.js
- [X] T019 Implementar `validate(state, action)` para `play`, `draw` y `timeout` con los códigos de error de contracts/core-api.md (fichas, combinaciones con índice, bajada inicial), en core.js
- [X] T020 Implementar `apply(state, action)` para `play`, `draw` y `timeout` (copia estructural, eventos públicos, avance de turno, `melded`, `passStreak`, `draws`, paso a `handOver` según las transiciones de data-model.md), sin modificar nunca data-model.md `Game.config` (inmutable); toda acción aplicada es definitiva y no hay acción de deshacer (FR-016), en core.js
- [X] T021 Implementar `view(state, seat|null)` e `isOver(state)` (data-model.md `View`; research R8), en core.js
- [X] T022 Armazón visual: mesa SVG con `viewBox` en unidades de ficha (1 × 1,4) con reflujo de combinaciones por filas, atril fijo abajo (dos filas a 360 px), dibujo de fichas con color + símbolo (● ▲ ■ ◆) y comodín estrella propio, contador del pozo y barra de jugadores con color y letra (research R10), tema claro y oscuro con selector auto/claro/oscuro guardado en `escalera-prefs-v1` con `encodePrefs`/`decodePrefs` dentro de `try`, en index.html
- [X] T023 Borrador del turno en la interfaz: copia local de mesa y atril, mover fichas entre atril, combinaciones y «nueva combinación» con arrastre por puntero, tocar-y-colocar y teclado (flechas, Enter, N, Esc, R regresar mesa, C confirmar, D robar); todos los lugares de soltar con **el mismo aspecto** sin consultar al núcleo; fichas salidas del atril este turno con borde punteado; suma de lo colocado antes de la bajada inicial (FR-021, FR-025, research R10), en index.html
- [X] T024 Confirmación: al pulsar «Confirmar» enviar `play {table}` al núcleo; si falla, marcar solo la combinación `combo` con el texto de `TEXTOS` que nombra la regla, sin sugerir fichas; «Robar» envía `draw`; toasts abajo a la izquierda sin `alert` (FR-007), en index.html

**Checkpoint**: el núcleo reparte, valida y aplica turnos; la interfaz permite armar y confirmar
jugadas sin ninguna señal previa de validez.

---

## Phase 3: User Story 1 - Partida contra bots (Priority: P1) 🎯 MVP

**Goal**: una persona juega una mano (o varias) contra 1–3 bots de tres dificultades, con
puntuación correcta.

**Independent Test**: una persona juega una mano completa contra 3 bots en celular y escritorio;
el juego aplica todas las reglas sin pistas, los bots juegan legalmente en < 3 s y la puntuación
sigue FR-009 (quickstart §2.1).

### Tests for User Story 1 ⚠️

- [X] T025 [P] [US1] Prueba de puntuación: salida (`out`) y bloqueo (`blocked`) según FR-009 y data-model.md `HandResult.reason`, `HandResult.delta`, `HandResult.winners`; empates en bloqueo (menos fichas, luego victoria compartida); comodín = 30; partidas de 1, 3 y 5 manos y con objetivo (data-model.md `Config.hands`); `nextHand` y `gameOver`, en tests/scoring.test.js
- [X] T026 [P] [US1] Prueba de búsqueda: `searchSimple` encuentra combinaciones nuevas del atril y agregados a la mesa en posiciones conocidas; `searchFull` encuentra la jugada óptima (máximo de fichas bajadas) en 30 mesas pequeñas verificadas por fuerza bruta, incluida una que solo se resuelve reorganizando; antes de la bajada inicial solo usa el atril y exige `initialMeld`; resultado idéntico en dos corridas (presupuesto de nodos), en tests/search.test.js
- [X] T027 [P] [US1] Prueba de IA: 1 000 manos de 4 bots con dificultades mezcladas, todas las jugadas aceptadas por `validate` y todas las manos terminan con `out` o `blocked` (SC-002); `aiDecide` solo recibe `view` (prueba que falla si se le pasa un estado con `pool`); fácil nunca agrega a la mesa, normal nunca mueve fichas de la mesa (FR-011); determinismo con la misma vista y memoria, en tests/ai.test.js
- [X] T028 [P] [US1] Prueba de dificultades: 200 manos uno contra uno, difícil ≥ 60 % contra normal y normal ≥ 60 % contra fácil (SC-003), marcada como lenta (`{ timeout: 600000 }`), en tests/ai-strength.test.js
- [X] T029 [P] [US1] Prueba de rendimiento: `apply` < 5 ms; `aiDecide` difícil y `searchFull` dentro del presupuesto en la peor mesa de prueba (mesa con ~35 combinaciones y dos comodines en el atril) en < 1 s en Node (SC-004), en tests/perf.test.js

### Implementation for User Story 1

- [X] T030 [US1] Implementar `handScore(state)`, el paso `handOver` → `nextHand`/`gameOver` y la acción `nextHand` con rotación del jugador inicial (FR-008, FR-009; data-model.md `HandResult.reason`, `HandResult.winners`, `HandResult.rackPoints`, `HandResult.delta`, `Game.scores`, `Game.handResults`), en core.js
- [X] T031 [US1] Implementar `searchSimple(view, opts)`: backtracking sobre el atril para combinaciones nuevas y agregados sin mover fichas de la mesa (extremos de escaleras, 4.ª de grupo, comodín en extremo), con modo «solo atril» para la bajada inicial; ordena por fichas bajadas y puntos (research R5), en core.js
- [X] T032 [US1] Implementar `searchFull(view, opts)`: programación dinámica sobre los números 1…13 con estado por color (escaleras abiertas 0/1/2/3+ para dos copias) y comodines usados; fichas de mesa obligatorias y del atril opcionales; maximiza fichas del atril bajadas; reconstruye la partición en combinaciones; memoización, poda por cota y `opts.nodeBudget` (200 000 por omisión) con caída a `searchSimple` (research R5), en core.js
- [X] T033 [US1] Implementar `aiDecide(view, aiLevel, memory)` con las tres dificultades de FR-011 y research R5: fácil (solo combinaciones nuevas del atril, a veces se conforma con menos usando el flujo IA de research R3), normal (`searchSimple` completa), difícil (`searchFull` + memoria de fichas vistas + planificación de guardar o bajar + preferencia por mesas que dejan menos huecos con fichas no vistas); devuelve `play` o `draw` y la memoria actualizada, en core.js
- [X] T034 [US1] Ajustar los umbrales del bot difícil (fichas de rivales para dejar de guardar, mínimo a bajar) con `tests/ai-strength.test.js` hasta cumplir SC-003, documentando los valores elegidos en un comentario junto a las constantes, en core.js
- [X] T035 [US1] Worker de IA: crear el Worker con `Blob` desde `EscaleraCore.source`, mensajes `{kind:"ai", view, level, memory}` → `{action, memory}`, caída al hilo principal si `Worker` falla, indicador «X está pensando…» con botón cancelar (el bot roba al cancelar) (research R5), en index.html
- [X] T036 [US1] Pantalla Configurar para «Contra bots»: nombre (rellenado con el último usado, de `escalera-prefs-v1`), 1–3 bots con dificultad, manos (1/3/5/objetivo), tiempo por turno, bajada inicial y semilla opcional, validada con `parseConfig` (FR-010, FR-012; data-model.md `Config.hands`, `Config.turnSeconds`, `Config.initialMeld`, `Seat.aiLevel`), en index.html
- [X] T037 [US1] Bucle de partida: turnos de bots automáticos con recorrido animado de sus fichas (instantáneo con `prefers-reduced-motion`), pausa visible ≤ 3 s por turno de bot, barra con turno, fichas por atril, pozo, quién hizo la bajada inicial (FR-023), en index.html
- [X] T038 [US1] Reloj de turno: cuenta regresiva visible si `turnSeconds` no es `null`; al agotarse, regresa la mesa del borrador y aplica `timeout` (spec Edge Cases «Tiempo de turno»), en index.html
- [X] T039 [US1] Botones «Ordenar por color» y «Ordenar por número» que reordenan el atril con `sortRack` sin agrupar ni marcar fichas, y guardan el orden elegido en `escalera-prefs-v1` con `encodePrefs`/`decodePrefs` (FR-022), en index.html
- [X] T040 [US1] Pantalla Resultado de mano y de partida: atril que quedó a cada jugador, `delta`, puntaje acumulado, pistas usadas y botón «Siguiente mano» o «Nueva partida» (FR-009, FR-029), en index.html
- [X] T041 [US1] Pantalla Reglas corta con un ejemplo dibujado de grupo, escalera y reorganización, y la lista de teclas (FR-024), en index.html
- [X] T042 [US1] Prueba de humo: `index.html?humo=1` arranca 4 bots (fácil, normal, difícil, difícil) con semilla fija y animación instantánea, juega hasta terminar la mano y escribe `data-humo` y `data-errores` en `<body>` contando `window.onerror` y `console.error` (research R11), en index.html
- [X] T043 [P] [US1] Crear `tests/smoke.sh` que ejecuta `chromium --headless --virtual-time-budget=30000 --dump-dom "file://$PWD/index.html?humo=1"` y falla si no encuentra `data-humo="ok"` y `data-errores="0"`, en tests/smoke.sh

**Checkpoint**: MVP jugable contra bots en `file://`, sin pistas y con puntuación.

---

## Phase 4: User Story 2 - Multijugador en un dispositivo (Priority: P1)

**Goal**: 2–4 personas en el mismo dispositivo, con bots opcionales y la mano oculta entre turnos.

**Independent Test**: dos personas y un bot juegan una mano en una tableta; ninguna persona ve las
fichas de otra en ningún momento (quickstart §2.4).

### Tests for User Story 2 ⚠️

- [X] T044 [P] [US2] Prueba de configuración local: `parseConfig` acepta 2–4 personas con bots hasta 4 asientos y rechaza 1 persona o 5 asientos, nombres vacíos o de más de 20 caracteres y marcas repetidas (data-model.md `Config.seats`, `Seat.name`, `Seat.kind`, `Seat.mark`), en tests/config.test.js

### Implementation for User Story 2

- [X] T045 [US2] Pantalla Configurar para «Un dispositivo»: 2–4 personas con nombre y marca (color + letra) y lugares libres con bot y dificultad (FR-010; data-model.md `Seat.name`, `Seat.mark`, `Seat.kind`), en index.html
- [X] T046 [US2] Pantalla «Pasa a X»: al terminar el turno de una persona se oculta el atril y se muestra el nombre del siguiente; el atril solo aparece tras pulsar «Soy X»; los turnos de bots pasan sin esta pantalla y sin mostrar ningún atril (FR-018), en index.html
- [X] T047 [US2] Al recargar con una partida local a mitad de turno de una persona, volver a la pantalla «Pasa a X» en lugar de mostrar el atril (spec Edge Cases «Mano pública por error»), en index.html

**Checkpoint**: US1 y US2 funcionan por separado.

---

## Phase 5: User Story 3 - Solitario (Priority: P2)

**Goal**: reto sin rivales contra el pozo con resultado y mejor marca por semilla.

**Independent Test**: una persona juega un reto completo con una semilla, ve robos y tiempo, y al
repetir la semilla recibe el mismo reparto y los mismos robos (quickstart §2.5).

### Tests for User Story 3 ⚠️

- [X] T048 [P] [US3] Prueba de solitario: un asiento, mesa vacía al inicio, misma bajada inicial; fin al vaciar el atril (`out`) o al pasar con pozo vacío; el resultado tiene data-model.md `HandResult.rackPoints`, `Game.draws` y `Game.hintsUsed`; comparación de marcas (menos `rackPoints`, luego `draws`, luego `ms`) según contracts/formats.md §3 y FR-017; marcas con distinta bajada inicial no se comparan, en tests/solo.test.js

### Implementation for User Story 3

- [X] T049 [US3] Soporte de `mode:"solo"` en `newGame`/`apply`: un asiento, fin con pozo vacío y pase, y función pura `compareMarks(a, b)` (FR-017; data-model.md `Config.mode`, `Game.draws`), en core.js
- [X] T050 [US3] Pantalla de solitario: botón «Solitario» en Inicio con semilla opcional, cronómetro visible, contador de robos y resultado con robos, tiempo, pistas y si mejoró la marca, en index.html
- [X] T051 [US3] Guardar y leer marcas en `localStorage["escalera-marcas-v1"]` dentro de `try`, con clave `<semilla>/<initialMeld>/<nivel de pista más alto usado>`, leyendo y escribiendo solo con `encodeMarks`/`decodeMarks` de core.js (contracts/formats.md §3; data-model.md «Datos guardados»), en index.html

**Checkpoint**: solitario jugable con marcas.

---

## Phase 6: User Story 4 - Repetir y compartir una partida (Priority: P2)

**Goal**: semilla legible, enlace, guardado automático, archivo y deshacer dentro del turno.

**Independent Test**: se copia el enlace de una partida con `K7QW3M` y en otro navegador sale el
mismo reparto; se recarga a media partida y se retoma; un `.json` alterado no rompe nada
(quickstart §2.6).

### Tests for User Story 4 ⚠️

- [X] T052 [P] [US4] Prueba de formatos: ida y vuelta `encodeSave`/`decodeSave` con cientos de partidas simuladas (mismo estado final); `encodeUrl`/`decodeUrl` con todas las claves de contracts/formats.md §1; valores fuera de rango usan el valor por omisión; `migrate` con `tests/fixtures/partida-v1.json`; ida y vuelta de marcas, sala y prefs (`encodeMarks`/`decodeMarks`, `encodeRoom`/`decodeRoom`, `encodePrefs`/`decodePrefs`) con cientos de valores al azar (constitución, «Ida y vuelta de todo formato»), en tests/formats.test.js
- [X] T053 [P] [US4] Prueba de datos malos: JSON roto, `format` ajeno, `v` futura, más de 5 000 acciones, ficha duplicada en una `play`, semilla con símbolos ambiguos, URL truncada; `decodeSave` nunca lanza y devuelve `partial` con las acciones válidas; `decodeMarks`/`decodeRoom`/`decodePrefs` con JSON roto, `v` futura o campos fuera de rango nunca lanzan; `isToken` rechaza tokens inválidos (principio V), en tests/badinput.test.js
- [X] T054 [P] [US4] Prueba del historial del borrador: `historyPush`/`historyUndo`/`historyRedo` deshacen y rehacen instantáneas en orden, un `push` tras deshacer vacía lo rehacible, el límite de 300 descarta lo más viejo y deshacer al inicio devuelve `null`; `EscaleraCore` no exporta ninguna acción ni función para deshacer acciones aplicadas (FR-016, research R6, contracts/core-api.md «Historial del borrador»), en tests/undo.test.js

### Implementation for User Story 4

- [X] T055 [US4] Implementar `encodeSave`, `decodeSave` (migración, validación de forma y reproducción con `validate`+`apply`, `partial` si falla), `migrate`, `FORMAT_VERSION` y `PROTO`, rechazando un data-model.md `Game.v` desconocido tras migrar (contracts/formats.md §2); y `encodeMarks`/`decodeMarks`, `encodeRoom`/`decodeRoom`, `encodePrefs`/`decodePrefs` e `isToken`, cada formato con sus `migrations` (contracts/formats.md §3–§5 y «Migraciones»), en core.js
- [X] T056 [US4] Implementar `encodeUrl`/`decodeUrl` con las claves `v,s,m,b,n,t,i,p` (contracts/formats.md §1; data-model.md `Config.mode`, `Config.hands`, `Config.turnSeconds`, `Config.initialMeld`, `Config.hintLevel`, `Seat.aiLevel`), en core.js
- [X] T057 [P] [US4] Crear `tests/fixtures/partida-v1.json` con una partida corta guardada en el formato v1, en tests/fixtures/partida-v1.json
- [X] T058 [US4] Autoguardado en `localStorage["escalera-partida-v1"]` tras cada acción (envoltorio `store` con `try`) y botón «Continuar» en Inicio cuando hay una partida guardada (FR-015), en index.html
- [X] T059 [US4] «Copiar enlace» con `navigator.clipboard` y campo seleccionable de respaldo; al abrir un enlace con otra semilla, diálogo «¿Empezar partida nueva con …?» que usa `escalera-ajena-v1` sin tocar la partida propia; enlace inválido ⇒ toast (FR-014, contracts/formats.md §1), en index.html
- [X] T060 [US4] «Guardar partida» (descarga `.json`) y «Abrir partida» (selector de archivo) con `decodeSave`; si falla, toast y ofrecer la parte válida (FR-014), en index.html
- [X] T061 [US4] Implementar `historyNew`/`historyPush`/`historyUndo`/`historyRedo` puras (contracts/core-api.md «Historial del borrador», research R6), en core.js
- [X] T061b [US4] Deshacer y rehacer movimientos del borrador (Z y Mayús+Z, y botones), igual en todos los modos: cada movimiento hace `historyPush`; «Regresar mesa» vuelve a la primera instantánea; al confirmar, robar o agotarse el tiempo el historial se descarta y no hay reversa (FR-016), en index.html

**Checkpoint**: partidas repetibles, compartibles y recuperables.

---

## Phase 7: User Story 6 - Sin pistas por omisión, con modo pista opcional (Priority: P2)

**Goal**: ninguna señal de jugadas posibles con el modo pista apagado; pistas básicas o completas
configurables y contadas.

**Independent Test**: con el modo pista apagado, arrastrar cada ficha sobre la mesa no cambia nada
según la validez; con pistas, se muestra una jugada legal que baja al menos una ficha
(quickstart §2.2 y §2.3).

### Tests for User Story 6 ⚠️

- [X] T062 [P] [US6] Prueba de pistas: en 1 000 situaciones simuladas toda pista de `hints(view, level)` es aceptada por `validate`; vienen ordenadas de más a menos fichas; las básicas nunca mueven fichas de la mesa; con `tests/fixtures/pista-reorganizar.json` la básica devuelve `[]` y la completa una reorganización; antes de la bajada inicial respetan `initialMeld`; cada pista se calcula en < 2 s en la peor mesa (SC-010), en tests/hints.test.js
- [X] T063 [P] [US6] Prueba de `useHint`: se rechaza si `level` supera data-model.md `Seat.hintLevel` o si el nivel de la partida es `off` (data-model.md `Config.hintLevel`); suma a data-model.md `Game.hintsUsed` del asiento; sobrevive a `encodeSave`/`decodeSave`; aparece en `HandResult`, en tests/hints.test.js
- [X] T064 [P] [US6] Prueba de ausencia de pistas en la API: `EscaleraCore` no exporta funciones con nombres tipo `legalActions`, `targets`, `canPlay` o `fits`, y `validate` solo devuelve `{code, combo?}` (más `points` en `meld-too-low`) (FR-025, contracts/core-api.md «No existen»), en tests/purity.test.js
- [X] T065 [P] [US6] Crear `tests/fixtures/pista-reorganizar.json`: partida guardada en una posición donde la única forma de bajar es reorganizar la mesa, verificada por la prueba de búsqueda, en tests/fixtures/pista-reorganizar.json

### Implementation for User Story 6

- [X] T066 [US6] Implementar `hints(view, level, opts)` (básico = `searchSimple`; completo = `searchFull` y luego `searchSimple` para variar; ≤ 5 jugadas distintas, de más a menos fichas) y la acción `useHint` en `validate`/`apply` (FR-026, FR-027, FR-029; data-model.md `Game.hintsUsed`, `Seat.hintLevel`, `Config.hintLevel`), en core.js
- [X] T067 [US6] Opciones de pista en Configurar: nivel máximo de la partida (apagado/básico/completo, apagado por omisión) y, en un dispositivo, nivel por persona ≤ el máximo (FR-012, FR-028; data-model.md `Config.hintLevel`, `Seat.hintLevel`), en index.html
- [X] T068 [US6] Botón «Pista» (tecla P) solo visible si el nivel del jugador no es `off`: registra `useHint`, pide la pista al Worker con la vista del jugador mostrando «Buscando…» con botón «Cancelar» (al cancelar no se muestra pista y el uso no se cuenta), la muestra como superposición («bajaría estas fichas, así quedaría la mesa») con «Otra pista», «Hacer esta jugada» (la carga en el borrador, sin confirmar) y «Cerrar»; si no hay, dice «No encontré jugada» (básico: «sin reorganizar la mesa») (FR-026, FR-027), en index.html
- [X] T069 [US6] Auditoría de no-pistas en la interfaz: revisar que arrastre, hover, foco de teclado, botón «Robar», sonidos y avisos no cambian según haya jugadas válidas, y que los textos de error solo nombran la regla; documentar el resultado en un comentario `/* FR-025 auditado */` junto al código del borrador (SC-009), en index.html
- [X] T070 [US6] Prueba de humo de pistas: `index.html?humo=solo` juega un solitario con pistas completas tomando siempre la primera pista o robando, y `tests/smoke.sh` también la comprueba (research R11), en index.html y tests/smoke.sh

**Checkpoint**: sin pistas por omisión; pistas opcionales contadas en resultados y marcas.

---

## Phase 8: User Story 5 - Partida en línea (Priority: P3)

**Goal**: 2–4 personas en sus dispositivos con anfitrión que valida, bots para llenar lugares,
reconexión y pausa si el anfitrión se cae.

**Independent Test**: tres personas en tres dispositivos (o pestañas con `?net=local`) juegan una
mano; una se desconecta y vuelve sin romper la partida; el anfitrión se cae y la sala se reanuda;
nadie recibe fichas ajenas ni el pozo (quickstart §2.7).

### Tests for User Story 5 ⚠️

- [X] T071 [P] [US5] Prueba del validador de mensajes del anfitrión como función pura `parseNetMessage(msg)` en core.js: `proto` distinto, tamaño > 64 KB, `t` desconocido, campos fuera de rango, `action.type` no permitido (`timeout`, `nextHand`), `useHint` sobre el máximo de la sala, `hello` con `hintLevel` mayor que `hintMax` se limita a `hintMax` (contracts/net-protocol.md «Validación en el anfitrión»), en tests/net.test.js
- [X] T072 [P] [US5] Prueba de reconexión simulada en Node con dos instancias del lado anfitrión/invitado conectadas por una cola en memoria: el invitado recupera su atril con su token; un invitado desconectado en su turno recibe `timeout` tras el plazo; la vista enviada nunca contiene `pool` ni `seed` (SC-007, SC-008), en tests/net.test.js

### Implementation for User Story 5

- [X] T073 [US5] Implementar `parseNetMessage(msg, roomHintMax)` puro (contracts/net-protocol.md «Mensajes» y «Validación»), en core.js
- [X] T074 [US5] Capa `net` con tres transportes (PeerJS 1.5.x por CDN cargado bajo demanda con id `escalera-v1-<CÓDIGO>`, sala de claude.ai si existe, `BroadcastChannel` con `?net=local` o `file://`) y la interfaz `emit/on/peers/onPeers/leave` (research R9), en index.html
- [X] T075 [US5] Lobby: crear sala con código de 4 símbolos y nivel máximo de pista; entrar con código, nombre y nivel de pista ≤ el máximo de la sala (FR-028; data-model.md `Seat.hintLevel`); lista de jugadores; llenar lugares con bots; token en `escalera-token-v1` validado con `isToken` (`sessionStorage` con `?net=local`) (contracts/formats.md §5; data-model.md `Seat.kind`), en index.html
- [X] T076 [US5] Anfitrión: recibe `intent`, pone el `seat` del remitente, valida con `parseNetMessage` + `validate`, aplica, manda `state` con `view(state, seat)` a cada puesto (≤ 5/s y latido cada 5 s) o `reject`; corre los bots de la sala en su Worker (contracts/net-protocol.md), en index.html
- [X] T077 [US5] Invitado: manda `hello`, `intent` y `ping` cada 3 s; aplica solo `state` con `rev` mayor; muestra `reject` como en local conservando su borrador; deshacer limitado al borrador (FR-016, FR-019), en index.html
- [X] T078 [US5] Desconexión de invitados: marcar desconectado tras 10 s sin mensajes, reservar el puesto para su token, aplicar `timeout` en su turno tras `turnSeconds` (o 30 s), y reenviar `welcome` + `state` completo al volver (FR-020), en index.html
- [X] T079 [US5] Pausa del anfitrión: el anfitrión guarda `escalera-sala-v1` en cada acción con `encodeRoom` (y la lee con `decodeRoom`); el invitado sin mensajes 10 s muestra «Partida en pausa» con cuenta de 5 min y reintenta cada 3 s; al reabrir, el anfitrión ve «Reanudar sala», recupera el id, reinicia el tiempo del turno y manda `resumed` + `state`; al llegar a 0, el invitado muestra «La partida terminó»; «Terminar sala» manda `closed` y borra la sala (FR-030; contracts/net-protocol.md «Tiempos, desconexión y pausa»; contracts/formats.md §4), en index.html
- [X] T080 [US5] Prueba de humo en red: `index.html?humo=red&net=local` abre anfitrión e invitado en la misma página (dos instancias con `BroadcastChannel`), juega una mano corta con un invitado desconectado y reconectado, mide el tiempo desde la reconexión hasta que el invitado recibe `state` con su atril (falla si supera 10 s, SC-007) y escribe el resultado en `<body>`; añadirla a `tests/smoke.sh`, en index.html y tests/smoke.sh

**Checkpoint**: todas las historias funcionan por separado.

---

## Phase 9: Polish & Cross-Cutting Concerns

**Purpose**: Accesibilidad, rendimiento, revisión contra la guía y cierre

- [X] T081 [P] Accesibilidad: `aria-label` en botones de solo icono y en cada ficha («7 rojo círculo», «comodín»), foco visible, contraste AA en ambos temas, objetivos ≥ 44 px a 360 px, colores distinguibles en escala de grises (principio VI, SC-006), en index.html
- [X] T082 Recorrido por CDP con Chromium sin interfaz a 360×740 y 1280×800 en ambos temas: una mano completa solo con teclado y otra solo con toques simulados, sin desbordes ni errores de consola; repetir un turno de bot difícil y una pista con la CPU ralentizada ×4 y anotar los tiempos (SC-004, SC-010); anotar resultados en plan.md (SC-006), en specs/001-rummy-solo-bots-multijugador/plan.md
- [X] T083 [P] Optimizar `searchFull` si `tests/perf.test.js` o la medición con la CPU ×4 de T082 superan los objetivos (SC-004, SC-010), en core.js
- [X] T084 Repetir sobre lo implementado la revisión contra la checklist de `../guias-juegos-de-mesa.md` (la primera la hizo T000), anotando las desviaciones en plan.md (constitución, «Flujo de trabajo y calidad»), en specs/001-rummy-solo-bots-multijugador/plan.md
- [X] T085 Recorrer quickstart.md completo (§1 y §2.1–§2.8) y anotar qué se probó y qué no (p. ej. PeerJS entre dispositivos reales); medir con una persona que no conoce el juego el tiempo desde abrir `index.html` hasta su primer turno contra bots (objetivo < 30 s, SC-001), en specs/001-rummy-solo-bots-multijugador/quickstart.md
- [X] T086 Ejecutar `npm run check`, `npm test` y `npm run smoke` en verde antes del commit final (constitución, «Antes de cada commit»), en package.json

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sin dependencias.
- **Foundational (Phase 2)**: depende de Setup, incluida la revisión T000; bloquea todas las
  historias.
- **US1 (Phase 3)**: depende de Foundational. Contiene la búsqueda (`searchSimple`,
  `searchFull`) y el Worker que reutilizan US6 y US5.
- **US2 (Phase 4)**: depende de Foundational; usa los bots de US1 solo para llenar lugares
  (sin bots, se puede probar con 2–4 personas).
- **US3 (Phase 5)**: depende de Foundational y de `handScore` (T030).
- **US4 (Phase 6)**: depende de Foundational (el deshacer usa el borrador de T023).
- **US6 (Phase 7)**: depende de la búsqueda de US1 (T031, T032) y del Worker (T035).
- **US5 (Phase 8)**: depende de Foundational y US1 (bots en la sala); usa `encodeSave` de US4
  para la pausa del anfitrión (T079).
- **Polish (Phase 9)**: después de las historias elegidas.

### User Story Dependencies

```text
Setup → Foundational ─┬─► US1 ─┬─► US6
                      │        ├─► US5 (también necesita US4 para la pausa)
                      │        └─► US3
                      ├─► US2
                      └─► US4
```

### Within Each User Story

- Pruebas primero, deben fallar.
- `core.js` antes que `index.html` dentro de cada historia.
- Checkpoint al final de cada fase: la historia funciona sola.

### Parallel Opportunities

- Setup: T002–T007 en paralelo tras T001.
- Foundational: pruebas T008–T013 en paralelo; luego `core.js` (T014–T021) en secuencia y, en
  paralelo con ese bloque, `index.html` (T022–T024).
- US1: pruebas T025–T029 en paralelo; T043 en paralelo con el resto.
- Tras US1: US2, US3, US4 y US6 pueden avanzar en paralelo si trabajan en ramas distintas (todas
  tocan `core.js`/`index.html`, así que conviene integrarlas una por una).

---

## Parallel Example: User Story 1

```bash
# Escribir juntas las pruebas de US1:
Task: "Prueba de puntuación en tests/scoring.test.js"
Task: "Prueba de búsqueda en tests/search.test.js"
Task: "Prueba de IA en tests/ai.test.js"
Task: "Prueba de dificultades en tests/ai-strength.test.js"
Task: "Prueba de rendimiento en tests/perf.test.js"
```

## Parallel Example: User Story 6

```bash
Task: "Prueba de pistas en tests/hints.test.js"
Task: "Prueba de ausencia de pistas en la API en tests/purity.test.js"
Task: "Posición de prueba en tests/fixtures/pista-reorganizar.json"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Phase 1: Setup.
2. Phase 2: Foundational (núcleo y borrador sin pistas).
3. Phase 3: US1 (bots, puntuación, humo).
4. **Parar y validar**: quickstart §2.1 y §2.2 (sin pistas ya se cumple desde la base).
5. Se puede publicar como página estática.

### Incremental Delivery

1. Setup + Foundational → base lista.
2. US1 → MVP contra bots.
3. US2 → con familia en un dispositivo.
4. US3 → solitario con marcas.
5. US4 → enlaces, guardado y deshacer dentro del turno.
6. US6 → modo pista.
7. US5 → en línea.
8. Polish.

---

## Notes

- [P] = archivo distinto, sin dependencias pendientes.
- Las pruebas se ven fallar antes de implementar.
- Commit al cerrar cada tarea o grupo lógico, con `npm run check` y `npm test` en verde.
- FR-025 (sin pistas) se cumple desde la Fase 2 por diseño: no agregar en ninguna tarea
  resaltados, validación en vivo ni consultas de jugadas fuera de `hints`.
