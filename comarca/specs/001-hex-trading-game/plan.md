# Implementation Plan: Juego de colonización y comercio en tablero hexagonal («Comarca»)

**Branch**: `001-hex-trading-game` | **Date**: 2026-12-03 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/001-hex-trading-game/spec.md`

## Summary

Juego de mesa en el navegador del género de colonización y comercio («Comarca»): tablero de 19
hexágonos, 5 recursos, bandoleros, cartas de gremio, comercio con rivales y con el banco, y
victoria a 10 puntos. Modos: varios en una pantalla, contra la computadora (2 niveles) y en
línea (anfitrión con autoridad, entre pares). Diseñar tableros propios es un modo aparte.

Enfoque técnico (detalles en [research.md](./research.md)):

- **`core.js`** autocontenido (sin DOM, red ni `localStorage`) que expone `window.ComarcaCore` y
  `module.exports`. Toda jugada es una **acción** plana `{type, ...}` que pasa por
  `apply(state, action) → {ok, state, events}` tras `validate`. El estado es JSON plano.
- **Azar** con FNV-1a + mulberry32. El tablero sale de su propio flujo (`semilla + "/tablero"`)
  y los dados, el mazo y los robos salen del flujo de la partida, cuyo contador se guarda en
  el estado. La misma semilla con las mismas acciones da la misma partida.
- **Guardado como registro de acciones** (semilla, configuración, acciones). Al abrir se vuelven a
  jugar todas las acciones con el núcleo, así cada archivo o enlace manipulado se valida solo.
  Deshacer usa una pila de instantáneas que se vacía al revelarse información.
- **IA heurística** dentro de `core.js` que decide sobre una **vista redactada** (solo lo que
  vería un humano). Corre en un Web Worker hecho con `Blob` desde el código del núcleo, y si no
  se puede, en el hilo principal.
- **En línea**: la capa de red de Rebote (PeerJS por CDN, salas de claude.ai si hay, y
  `BroadcastChannel` con `?net=local` o desde `file://`). Los invitados mandan intenciones y el
  anfitrión valida, aplica y manda a cada puesto su vista redactada.

## Technical Context

**Language/Version**: JavaScript ES2020 sin transpilar, en navegadores actuales (Chromium,
Firefox y Safari de los últimos 2 años) y Node ≥ 20 para las pruebas (local: v22.23).

**Primary Dependencies**: ninguna en reglas ni interfaz. Opcional para el modo en línea: PeerJS
1.5.x por CDN (unpkg), cargado bajo demanda. Sin PeerJS el juego funciona entero y el modo en
línea cae a la sala de claude.ai o a `BroadcastChannel` (pruebas locales).

**Storage**: `localStorage` con claves versionadas (`comarca-partida-v1`, `comarca-ajena-v1`,
`comarca-tableros-v1`, `comarca-prefs-v1`, `comarca-token-v1`, `comarca-copia-v1`), siempre envuelto en `try`. Archivos `.json` con el mismo serializador. La
URL lleva solo la semilla (`#v=1&s=K7PQ3M`).

**Testing**: `node --test` (corredor de pruebas que trae Node, sin dependencias) en `tests/`.
Hay pruebas de reglas, simulación masiva de IA contra IA (SC-003), ida y vuelta de formatos y
datos malos. Prueba de humo con el `chromium` del sistema sin interfaz:
`index.html?humo=1` juega una partida corta de IA y deja el resultado y los errores de consola
en el DOM, que se lee con `--dump-dom`.

**Target Platform**: página estática. Se abre `index.html` (incluso como `file://`) en celular
vertical (360 px) o en escritorio. Se puede publicar en GitHub Pages o como artefacto.

**Project Type**: juego web estático de una sola página (sin backend).

**Performance Goals**: cada jugada se valida, se aplica y se redibuja en menos de 100 ms. Un
turno de IA tarda ≤ 2 s en total, con pausas visibles de unos 400 ms entre acciones (la decisión
en sí tarda < 20 ms). 1 000 partidas IA contra IA en Node terminan en menos de 2 minutos.

**Constraints**: sin compilación, sin servidor propio, sin cuentas. Sin `Math.random` en las
reglas. Funciona sin red (excepto el modo en línea). Se usa con dedo, ratón o teclado. Textos
en español. Tema claro y oscuro. Se respeta `prefers-reduced-motion`.

**Scale/Scope**: de 3 a 4 jugadores por partida. Unos 2 000 a 3 000 líneas en `core.js` y otras
tantas en `index.html`. 19 casillas, 54 vértices, 72 aristas y 9 puertos.

Sin NEEDS CLARIFICATION pendientes: las decisiones abiertas (formato de guardado, redacción de
información oculta, IA, red, prueba de humo) se resuelven en [research.md](./research.md).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principio / restricción | Cómo lo cumple el diseño | Estado |
|---|---|---|
| I. Reglas aparte de la pantalla | `core.js` decide validez, efectos, fin y ganador; la UI solo llama a `legalActions` / `apply` / `view` y dibuja. Doble export `window.ComarcaCore` / `module.exports`. | ✅ |
| II. Abrir y jugar | `index.html` + `core.js` estáticos. El Worker se crea con `Blob` (sirve en `file://`). PeerJS es opcional y solo se carga por CDN. | ✅ |
| III. Repetible y compartible | Semilla de 6 caracteres sin ambiguos (alfabeto de 31). Flujos de azar con semilla y estado del generador dentro del estado. La IA usa su propio flujo derivado. Sin `Math.random` en el núcleo, cosa que una prueba revisa. | ✅ |
| IV. Nunca se pierde lo del jugador | Se autoguarda en cada acción. Formatos con `v`, más una cadena de migraciones `migrate[v]`. Abrir la semilla de otra persona pregunta antes y deja la partida propia en otra ranura. | ✅ |
| V. Lo externo se valida | URL, `.json` y mensajes de red pasan por `parse*` estrictos. Las acciones se vuelven a validar con `validate` al jugarlas otra vez o al recibirlas, y lo inválido se ignora y se avisa con un toast. | ✅ |
| VI. Cualquier mano | Tablero SVG con objetivos táctiles ≥ 44 px y navegación por teclado entre vértices, aristas y casillas válidas. Jugadores distinguidos con color, letra y forma. `aria-label`, foco visible y contraste AA. | ✅ |
| VII. Juego propio | Nombre «Comarca», arte SVG propio, sin nombres ni ilustraciones del juego comercial. Los tableros diseñados se procesan solo en el navegador. Sin carga desde foto (fuera de alcance). | ✅ |
| Tres capas | Reglas (`core.js`), interfaz y red (dentro de `index.html`). La red solo transporta y valida la forma, y el núcleo valida la jugada. | ✅ |
| Estado plano y deshacer (~300) | Estado JSON y pila de instantáneas de 300 como máximo, que se vacía al revelarse información (FR-022). | ✅ |
| Rendimiento y Worker | La IA corre en un Worker con indicador «pensando…» y botón de cancelar. Si no hay Worker, corre en el hilo principal (la decisión es < 20 ms). | ✅ |
| Modos | Constitución: «según lo pida la spec». Spec: de 3 a 4 jugadores (no de 2 a 6) y sin solitario puro (en su lugar, contra la computadora). | ✅ (lo acota la spec) |
| En línea | El anfitrión tiene la verdad, los invitados mandan intenciones y el estado lleva `proto`. Hay reconexión con token de puesto y salto de turno a los 60 s. | ✅ |
| Interfaz | SVG con `viewBox` en unidades de casilla, toasts tipo chat (sin `alert`), tema claro y oscuro, español. | ✅ |
| Calidad | `node --check`, `node --test`, ida y vuelta, datos malos y humo en Chromium. | ✅ |

**Nota sobre la guía (no es una violación):** la checklist de `../guias-juegos-de-mesa.md` dice
«la URL se actualiza sola con el código de estado». La spec (FR-027) decide que la URL lleve
**solo la semilla** para no revelar manos. La constitución no exige el estado en la URL y la
guía cede ante la spec. La URL sí lleva versión (`v=1`).

### Revisión de tareas contra la checklist de la guía (2026-12-03)

Hecha antes de implementar (constitución, «Flujo de trabajo y calidad»). 9 de 11 casillas
cumplen; 2 con desviación justificada (URL solo con semilla, FR-027; sin solitario puro, la
spec lo sustituye por «contra la computadora»). Huecos cubiertos con tareas: reconexión
probada de forma automática (T092a) y número de tecla visible junto a cada opción (T047).
T097 repite la revisión sobre lo implementado.

### Revisión de lo implementado contra la checklist de la guía (T097, 2026-12-03)

| Casilla | Estado | Evidencia |
|---|---|---|
| Spec sin repetir las guías | Cumple | spec.md sin cambios de alcance |
| `core.js` sin DOM, cargable en Node, con pruebas | Cumple | 84 pruebas en `node --test`; `purity.test.js` |
| Azar solo desde la semilla | Cumple | `grep -n "Math.random" core.js` vacío; pruebas de determinismo en board, ai y formats |
| Estado versionado, URL sola, botón de copiar | Cumple con la desviación ya anotada | `#v=1&s=…` (solo semilla, FR-027); «Copiar enlace» en el menú |
| `localStorage` con versión, migración y `try` | Cumple | `migrate`, `fixtures/partida-v1.json`, envoltorio `store` |
| Deshacer y rehacer | Cumple | Z y Mayús+Z; se bloquea tras revelar información (`undo.test.js`) |
| Solitario, un dispositivo y en línea | Cumple con la desviación ya anotada | Contra la computadora, pantalla de paso, anfitrión e invitados |
| En línea: el anfitrión valida; reconexión probada | Cumple | `?humo=red` (reconexión y salto por tiempo); prueba con 3 pestañas reales por BroadcastChannel: intención fuera de turno rechazada, reconexión con token en ~160 ms |
| Ratón, toque y teclado; 360 px | Cumple, con reserva | Recorridos automatizados por CDP a 360×740 y 1280×800, en los dos temas: sin desbordes, objetivos ≥ 44 px, contraste AA. El toque se simuló con eventos de ratón; falta probar en un teléfono real |
| Humo en Chromium sin errores | Cumple | `bash tests/smoke.sh`: `?humo=1` y `?humo=red`, 0 errores |
| Nombre, arte y textos propios | Cumple | «Comarca», piezas y casillas dibujadas en SVG, textos propios |

Desviaciones nuevas:

- Las fichas de jugador usan símbolos (★ puntos, 🂠 recursos, 📜 gremio, ⚔ alguaciles) para caber
  a 360 px. La leyenda está en Reglas y cada ficha tiene un `aria-label` con el texto completo.
- Hay un `package.json` mínimo, solo con scripts (`check`, `test`, `smoke`) y sin dependencias,
  como permite la decisión de estructura.
- Los escenarios manuales del quickstart (§2.1–§2.9) se recorrieron con Chromium sin interfaz
  manejado por CDP (teclas, clics, toques simulados y capturas), no por una persona. Quedan sin
  probar: PeerJS entre dispositivos reales (requiere red y la CDN), la sala de claude.ai, un
  teléfono táctil real, los selectores de archivo del sistema (se probó la decodificación del
  `.json`, no el diálogo) y el cambio 2:1 con el banco desde la interfaz (cubierto en
  `trade.test.js`).
- Orden TDD: `core.js` se escribió antes que buena parte de sus pruebas. Las pruebas cubren lo
  pedido en tasks.md, pero no se vieron fallar primero.

**Resultado del gate (antes de Fase 0): PASA**, sin violaciones.

**Re-evaluación después de la Fase 1: PASA.** El modelo de datos y los contratos mantienen el
núcleo puro, el estado plano y versionado, y la validación de todo lo externo. La redacción de
información oculta (`view(state, seat)`) se usa igual para la IA y para los invitados en línea,
lo que cumple FR-021 y la suposición de que la IA no hace trampa.

## Project Structure

### Documentation (this feature)

```text
specs/001-hex-trading-game/
├── plan.md              # Este archivo
├── research.md          # Fase 0: decisiones técnicas
├── data-model.md        # Fase 1: entidades, estado, fases y transiciones
├── quickstart.md        # Fase 1: guía de validación
├── contracts/
│   ├── core-api.md      # API pública de core.js (acciones, consultas, errores)
│   ├── formats.md       # URL, .json, localStorage y migraciones
│   └── net-protocol.md  # Mensajes anfitrión ↔ invitado (proto 1)
├── checklists/
│   └── requirements.md
└── tasks.md             # Fase 2 (/speckit-tasks; no lo crea este comando)
```

### Source Code (repository root)

```text
index.html          # Interfaz: CSS + JS dentro. Pantallas Inicio / Jugar / Diseñar / Reglas,
                    # tablero SVG, panel de mano, comercio, registro, toasts, guardado, red, Worker
core.js             # Reglas puras: geometría hex, generador, estado, acciones, validación,
                    # puntuación, camino más largo, vista redactada, IA, serialización, migraciones
tests/
├── helpers.js      # Partidas de prueba, tableros fijos, jugadas "a mano"
├── geometry.test.js    # 19/54/72, vecindad, puertos
├── board.test.js       # Distribución de recursos y números, sin 6/8 juntos, determinismo
├── setup.test.js       # Colocación en serpiente y cobro del 2.º poblado
├── turn.test.js        # Dados, producción, banco escaso, 7, descarte, bandoleros y robo
├── build.test.js       # Costos, distancia, conexión, límites de piezas
├── trade.test.js       # Ofertas, contraofertas, banco 4:1/3:1/2:1, solo en turno
├── cards.test.js       # Mazo de 25, una por turno, no la del mismo turno, cartas de punto
├── scoring.test.js     # Camino más largo (cortes, empates), mayor guardia, victoria
├── undo.test.js        # Deshacer permitido y bloqueado por información revelada
├── view.test.js        # Redacción: manos ajenas, mazo y generador ocultos
├── formats.test.js     # Ida y vuelta URL/.json/localStorage y migraciones
├── badinput.test.js    # Datos truncados, JSON roto y acciones fuera de rango
├── purity.test.js      # core.js sin Math.random, Date, DOM, localStorage ni fetch
├── perf.test.js        # Tiempos de apply, legalActions, decodeSave y aiDecide
├── check-inline.js     # node --check del <script> dentro de index.html
├── fixtures/           # Archivos de versiones anteriores para las migraciones
├── ai.test.js          # IA: solo jugadas legales; 1 000 partidas con ganador; determinismo
└── smoke.sh            # chromium --headless --dump-dom 'index.html?humo=1'
```

**Structure Decision**: un solo proyecto estático en la raíz con dos scripts, como Rebote:
`core.js` (reglas, IA y formatos, cargable en Node) e `index.html` (interfaz y red). Las pruebas
van en `tests/` con `node --test`. No hay `package.json` porque no hace falta, aunque puede haber
uno mínimo solo con scripts, sin dependencias.

## Complexity Tracking

Sin violaciones de la constitución. No aplica.
