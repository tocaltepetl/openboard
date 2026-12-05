---

description: "Lista de tareas para alinear Rebote con las guías (002-alineacion-guias)"
---

# Tasks: Alinear Rebote con las guías y con sus hermanos

**Input**: `specs/002-alineacion-guias/` (spec.md, plan.md, contracts/core-api.md,
contracts/net-protocol.md)

**Tests**: SÍ. La constitución pide pruebas del núcleo en Node, datos malos y prueba de humo en
Chromium. Antes de cada commit: `npm run check && npm test && npm run smoke` en `rebote/`.

**Organización**: por historia. US1 y US3 se hacen ahora; US2 (y FR-005 a FR-008, FR-010 en lo
visual) espera al sistema visual común de `../../comun/`.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: se puede hacer en paralelo (archivo distinto, sin dependencias pendientes)
- Rutas relativas a `rebote/`. `core.js` e `index.html` son un archivo cada uno: las tareas sobre el
  mismo archivo no llevan [P] entre sí.

---

## Phase 1: Setup

- [X] T001 Plan con revisión contra la constitución, modelo de datos y acciones en specs/002-alineacion-guias/plan.md
- [X] T002 [P] Contratos del núcleo y de la red en specs/002-alineacion-guias/contracts/

---

## Phase 2: User Story 3 - Sin marcas ajenas (P2) — se hace primero por ser independiente y corta

**Independent Test**: `npm test` (export.test.js) revisa nombres y contenido de todas las exportaciones y de los archivos fuente.

- [X] T010 [P] [US3] Prueba: ninguna exportación (3MF, STL, robot, FreeCAD) ni `core.js`/`index.html`/`photo.js` contiene el nombre comercial, en tests/export.test.js
- [X] T011 [US3] Cabecera STL, documento y mensajes de FreeCAD, prefijos de archivo y comentario de cabecera dicen «Rebote», en core.js
- [X] T012 [US3] Nombres de descarga `rebote_proyecto.json`, `rebote_tablero_…`, en index.html (se conservan `rr-` y `rr1.`)

---

## Phase 3: User Story 1 - Las reglas de la partida se prueban sin navegador (P1) 🎯

**Goal**: el avance de la partida vive en `core.js` como estado plano y acciones (FR-001), sin azar
ni reloj propios (FR-002); la interfaz y el anfitrión usan esas acciones (FR-003); la red lleva la
versión del protocolo (FR-004).

**Independent Test**: `npm test` juega partidas completas de solitario y de varios por semilla, y
`npm run smoke` juega solitario, varios y en línea simulada.

### Pruebas

- [X] T020 [P] [US1] Quitar el `todo` de la prueba de pureza (sin Math.random, Date ni performance) en tests/purity.test.js
- [X] T021 [P] [US1] La misma semilla da el mismo orden de objetivos; estado plano que sobrevive a JSON, en tests/game.test.js
- [X] T022 [P] [US1] Solitario completo por semilla; saltar, reintentar, deshacer, ver y repetir la solución, explorar; objetivo cubierto que queda para después o se salta; sin solución que se salta, en tests/game.test.js
- [X] T023 [P] [US1] Varios completo por semilla: apuestas (solo bajar, 1 a 99), reloj, orden por apuesta y antigüedad, fuera de turno, agotar la apuesta, rendirse, punto al ganador, nadie lo logra; cada inválida se rechaza sin cambiar el estado, en tests/game.test.js
- [X] T024 [P] [US1] En línea: ausentes pierden el turno, quien vuelve recupera su lugar; la vista del anfitrión validada en el invitado da el mismo estado; otra versión → `proto`; intenciones malas rechazadas, en tests/game.test.js

### Implementación

- [X] T030 [US1] `randomBoard`, `randomRobots`, `newProject`, `setSize` con `rnd` obligatorio; `decodeState` y `deserializeProject` con semilla; el solucionador sin `Date.now()`, en core.js
- [X] T031 [US1] La interfaz pasa un generador con semilla nueva donde antes usaba Math.random (proyecto nuevo, tamaño, tablero al azar, robots al azar, foto, esquina de la L), en index.html
- [X] T032 [US1] `newGame`, `apply`, `validate`, `canMove`, `canUndo` y consultas (contracts/core-api.md), en core.js
- [X] T033 [US1] Red en el núcleo: `netView`, `hostStateMsg`, `sanitizeGame`, `parseHostState`, `parseIntent` (contracts/net-protocol.md), en core.js
- [X] T034 [US1] `act()`, `gameSynced()` y `ensureSolver()`: la interfaz aplica acciones y el resultado del Worker entra como `solution`; quitar startRound, checkGoal, nextRound, placeBid, startDemo, failDemo, skipAbsent de la interfaz, en index.html
- [X] T035 [US1] Anfitrión: intenciones de invitados por `parseIntent` + `apply` con `by`; `seat`, `fail` por desconexión y `present`; estado con `proto: 2`, en index.html
- [X] T036 [US1] Invitado: `parseHostState`; aviso claro y persistente si la versión no coincide, en index.html
- [X] T037 [US1] Prueba de humo: solitario y varios con las acciones; `?humo=red` con transporte en memoria, invitado sin pantalla, movimiento fuera de turno, reconexión, desconexión en su turno y aviso de otra versión, en index.html y tests/smoke.sh

**Checkpoint**: `npm run check`, `npm test` (39 pruebas) y `npm run smoke` (solo, varios, red) en verde.

---

## Phase 4: User Story 2 - Se reconoce como parte de openboard (P2)

Usa el bloque común de `../../comun/` (copiado con `npm run sync` en la raíz), como Escalera.

- [X] T040 [US2] Pantalla de inicio con Solitario, Varios en este dispositivo, En línea, «Diseñar un tablero», «Reglas», «Abrir» y ajustes; `?t=` entra directo a la partida (FR-005), en index.html
- [X] T041 [US2] Jugar, Diseñar tablero e Imprimir en 3D como modos dentro de la pantalla de juego (FR-005), en index.html
- [X] T042 [US2] Colores base, tipografía del sistema (quitar Google Fonts), botones, esquinas, avisos y atajos desde `../comun/`; conservar solo los colores del tablero (FR-006), en index.html
- [X] T043 [US2] Selector de tema (automático, claro, oscuro) y «Sin animaciones», guardados (FR-007), en index.html
- [X] T044 [US2] Etiqueta de tecla junto a cada botón como en Comarca (FR-008); Esc cierra o vuelve; Z / Mayús+Z deshacen y rehacen (Ctrl+Z/Ctrl+Y siguen en el editor), en index.html
- [X] T045 [US2] Botones de al menos 44 px y tablero completo en 360 px, en index.html
- [X] T046 [US2] Prueba de humo y capturas a 360 y 1280 px de los tres juegos (SC-003), en tests/smoke.sh
  (`?humo=pantallas` recorre inicio, reglas, editor y partida en un marco de 360 px: teclas, Esc, menú,
  tema oscuro, botones de 44 px y tablero sin desplazarse. Capturas de Rebote antes y después junto a las
  de Escalera; Comarca aún no está migrada, así que su comparación queda para cuando lo esté.)

---

## Phase 5: Cierre

- [X] T050 Revisar SC-001 (index.html solo lee `phase`, `bids` y `scores`) y SC-002 (pureza sin excepciones)
- [ ] T051 SC-004: abrir proyectos, parámetros y enlaces `rr1.` guardados antes de la spec (cubierto por formats.test.js; falta una pasada a mano en el navegador)
- [ ] T052 Revisar tasks.md contra la checklist de `../../guias-juegos-de-mesa.md` cuando exista la parte visual

## Dependencias

- US3 no depende de nada.
- US1: T030 → T031; T032 → T033 → T034 → T035/T036 → T037. Las pruebas T020-T024 van antes de T030-T033.
- US2 depende de `../../comun/`. No depende de US1, pero conviene hacerla después para no mezclar
  cambios de estructura con cambios visuales en index.html.

**Checkpoint US2**: `npm run check`, `npm test` (39 pruebas) y `npm run smoke` (solo, varios, red y
pantallas) en verde; `npm run check` en la raíz (con `sync --check`) en verde.
