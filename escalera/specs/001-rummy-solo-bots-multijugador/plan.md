# Implementation Plan: Juego de rummy en solitario, contra bots y multijugador («Escalera»)

**Branch**: `001-rummy-solo-bots-multijugador` | **Date**: 2026-12-04 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/001-rummy-solo-bots-multijugador/spec.md`

## Summary

Juego de rummy de fichas en el navegador («Escalera», nombre provisional): 106 fichas (1–13 en 4
colores, dos copias, 2 comodines), 14 por jugador, bajada inicial de 30, mesa compartida que se
reorganiza libremente y robo del pozo. Modos: solitario contra el pozo, una persona contra 1–3
bots (fácil, normal, difícil), 2–4 personas en un dispositivo y 2–4 en línea, con bots para llenar
lugares. Por omisión **no hay pistas**; un modo pista opcional (básico o completo) sugiere jugadas.

Enfoque técnico (detalles en [research.md](./research.md)):

- **`core.js`** autocontenido (sin DOM, red ni `localStorage`), exportado como
  `window.EscaleraCore` y `module.exports`. Fichas como ids `0…105`; combinaciones como arreglos
  ordenados (el orden fija el valor del comodín).
- **Un turno = una acción**: la interfaz mantiene un borrador local mientras el jugador mueve
  fichas y al confirmar manda `play {table}` (mesa completa propuesta) o `draw`. El núcleo valida
  solo lo confirmado y **no expone** consultas que puedan servir de pista (FR-025).
- **Azar** con FNV-1a + mulberry32: cada mano baraja desde `semilla + "/mano/k"`; el pozo tiene
  orden fijo. Misma semilla y configuración ⇒ mismo reparto y mismos robos.
- **Motor de búsqueda único** para bots y pistas: búsqueda simple (atril + agregar a la mesa) y
  búsqueda completa por programación dinámica sobre los números 1–13 (reorganiza la mesa), con
  presupuesto de nodos para ser determinista. Trabaja solo sobre vistas redactadas. Corre en un
  Web Worker creado con `Blob`.
- **Guardado como registro de acciones** (semilla, configuración, acciones) que se vuelve a jugar
  al abrir; `useHint` va en el registro para contar pistas.
- **En línea**: capa de red de Rebote/Comarca (PeerJS por CDN, sala de claude.ai o
  `BroadcastChannel`). Anfitrión con autoridad que manda a cada puesto su vista; pausa de 5 min si
  el anfitrión se cae y reanudación con el mismo código.

## Technical Context

**Language/Version**: JavaScript ES2020 sin transpilar, en navegadores actuales (Chromium,
Firefox y Safari de los últimos 2 años) y Node ≥ 20 para las pruebas (local: v22.23).

**Primary Dependencies**: ninguna en reglas, IA ni interfaz. Opcional para el modo en línea:
PeerJS 1.5.x por CDN, cargado bajo demanda; sin él cae a la sala de claude.ai o a
`BroadcastChannel`.

**Storage**: `localStorage` con claves versionadas (`escalera-partida-v1`, `escalera-ajena-v1`,
`escalera-marcas-v1`, `escalera-prefs-v1`, `escalera-token-v1`, `escalera-sala-v1`), siempre
dentro de `try`. Archivo `.json` con el mismo serializador. La URL lleva solo semilla y
configuración.

**Testing**: `node --test` en `tests/` (sin dependencias): reglas, validación de jugadas,
puntuación, vista redactada, IA contra IA masiva (SC-002, SC-003), pistas (SC-010), ida y vuelta
de formatos, datos malos, pureza y rendimiento. Prueba de humo con `chromium` sin interfaz
(`?humo=1` y `?humo=solo`) leyendo el DOM con `--dump-dom`.

**Target Platform**: página estática; se abre `index.html` (incluso como `file://`) en celular
vertical (360 px) o escritorio. Publicable en GitHub Pages o como artefacto.

**Project Type**: juego web estático de una sola página (sin backend).

**Performance Goals**: validar, aplicar y redibujar una jugada en < 100 ms; turno de bot ≤ 3 s en
total en un celular de gama media (referencia: Chromium con CPU ×4 por CDP; decisión en Worker, el resto es animación); pista en < 2 s;
1 000 manos IA contra IA en Node en < 5 minutos.

**Constraints**: sin compilación, sin servidor propio, sin cuentas. Sin `Math.random` en el
núcleo. Funciona sin red salvo en línea. Dedo, ratón y teclado. Textos en español. Tema claro y
oscuro. `prefers-reduced-motion`. Ninguna señal de jugada posible antes de confirmar con el modo
pista apagado.

**Scale/Scope**: 1–4 jugadores; 106 fichas; mesa de hasta ~35 combinaciones. Unas 2 500–3 500
líneas en `core.js` (la mitad, IA y búsqueda) y otras tantas en `index.html`.

Sin NEEDS CLARIFICATION pendientes: las decisiones abiertas (representación, modelo de turno,
búsqueda, deshacer, formatos, red y pausa, interfaz sin pistas, humo) se resuelven en
[research.md](./research.md).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principio / restricción | Cómo lo cumple el diseño | Estado |
|---|---|---|
| I. Reglas aparte de la pantalla | `core.js` decide validez de la mesa, bajada inicial, fin de mano, puntuación y ganador; la interfaz solo arma el borrador, llama a `validate`/`apply`/`view` y dibuja. Doble export. | ✅ |
| II. Abrir y jugar | `index.html` + `core.js` estáticos; Worker con `Blob` (sirve en `file://`); PeerJS opcional por CDN. | ✅ |
| III. Repetible y compartible | Semilla de 6 símbolos sin ambiguos; barajado por mano desde la semilla; IA con flujo propio y presupuesto de nodos; sin `Math.random` (prueba de pureza). | ✅ |
| IV. Nunca se pierde lo del jugador | Autoguardado por acción; formatos con `v` y `migrations`; el enlace ajeno usa otra ranura; marcas de solitario versionadas. | ✅ |
| V. Lo externo se valida | URL, `.json` y mensajes pasan por decodificadores estrictos; las acciones se revalidan al volver a jugarlas o al recibirlas; lo inválido se ignora con un toast. | ✅ |
| VI. Cualquier mano | Arrastrar, tocar-y-colocar y teclado con las mismas jugadas; fichas ≥ 44 px a 360 px; colores con símbolo; jugadores con color y letra; `aria-label`, foco visible y contraste AA. | ✅ |
| VII. Juego propio | Nombre «Escalera», fichas y comodín con arte SVG propio, textos propios; sin nombre ni marca de juegos comerciales. | ✅ |
| Tres capas | Reglas (`core.js`), interfaz y red (en `index.html`); la red solo transporta y valida forma, el núcleo valida la jugada. | ✅ |
| Estado plano y deshacer (~300) | Estado JSON; pila de hasta 300 instantáneas del borrador del turno (deshacer y rehacer movimientos); lo confirmado es definitivo en todos los modos. | ✅ |
| Rendimiento y Worker | Búsquedas en Worker con «pensando…» y cancelar (el bot roba); presupuesto de nodos. | ✅ |
| Modos | Solitario, varios en un dispositivo (2–4) y en línea (2–4), lo que pide la spec (dentro del 1–6 de la constitución). | ✅ |
| En línea | Anfitrión con la verdad; intenciones validadas; reconexión con token; `proto: 1`. | ✅ |
| Información oculta | `view(state, seat)` sin atriles ajenos, pozo ni semilla; a cada invitado solo su vista; deshacer no sale del borrador del turno; en modos locales la semilla queda visible por decisión de la spec (FR-018, excepción aceptada; la regla de la constitución sobre la semilla aplica a los invitados en línea y se cumple); pantalla «Pasa a X» en un dispositivo. | ✅ |
| Interfaz | Mesa SVG con `viewBox` en unidades de ficha; toasts sin `alert`; tema claro y oscuro; español; animación opcional. | ✅ |
| Calidad | `node --check`, `node --test`, ida y vuelta, datos malos y humo en Chromium antes de cada commit. | ✅ |

**Nota sobre la guía (no es una violación):** la checklist de `../guias-juegos-de-mesa.md` dice
«la URL se actualiza sola con el código de estado». Aquí la URL lleva solo semilla y
configuración, porque el estado contiene atriles ocultos (constitución, «Información oculta»).
La guía cede ante la constitución.

**Resultado del gate (antes de Fase 0): PASA**, sin violaciones.

**Re-evaluación después de la Fase 1: PASA.** El contrato del núcleo no expone consultas de
jugadas (cumple FR-025 por construcción) y concentra las búsquedas en `hints`/`aiDecide`, que solo
reciben vistas. El modelo de datos mantiene la invariante de 106 fichas, el estado plano y
versionado, y la validación de todo lo externo. La pausa del anfitrión no transfiere estado oculto
a nadie.

## Project Structure

### Documentation (this feature)

```text
specs/001-rummy-solo-bots-multijugador/
├── plan.md              # Este archivo
├── research.md          # Fase 0: decisiones técnicas
├── data-model.md        # Fase 1: entidades, estado y transiciones
├── quickstart.md        # Fase 1: guía de validación
├── contracts/
│   ├── core-api.md      # API pública de core.js (acciones, errores, búsqueda, formatos)
│   ├── formats.md       # URL, .json, localStorage y migraciones
│   └── net-protocol.md  # Mensajes anfitrión ↔ invitado (proto 1), pausa y reconexión
├── checklists/
│   └── requirements.md
└── tasks.md             # Fase 2 (/speckit-tasks; no lo crea este comando)
```

### Source Code (repository root)

```text
index.html          # Interfaz: CSS + JS dentro. Pantallas Inicio / Configurar / Jugar / Reglas /
                    # Resultado; mesa SVG, atril, borrador del turno, pantalla «Pasa a X», pistas,
                    # toasts, guardado, red (sala, pausa, reanudar) y Worker de IA/pistas
core.js             # Reglas puras: fichas, combinaciones, reparto con semilla, acciones y
                    # validación, puntuación, vista redactada, búsqueda simple y completa,
                    # bots, pistas, formatos y migraciones
package.json        # Solo scripts (check, test, smoke), sin dependencias
tests/
├── helpers.js          # Partidas armadas, mesas fijas, atajos para crear fichas
├── tiles.test.js       # Ids, colores, números, comodines
├── combos.test.js      # Grupos, escaleras, comodines y ambigüedad
├── deal.test.js        # Reparto, pozo, jugador inicial, determinismo por semilla (SC-005)
├── play.test.js        # Validación de play: fichas, mesa, bajada inicial, errores con índice
├── turn.test.js        # Robar, pozo vacío, bloqueo, timeout, fin de mano
├── scoring.test.js     # FR-009 con salida y con bloqueo, empates, varias manos y objetivo
├── solo.test.js        # Solitario: fin, robos, marcas por nivel de pista
├── undo.test.js        # Historial del borrador: deshacer, rehacer, límite 300; sin deshacer de lo confirmado
├── view.test.js        # Redacción: atriles ajenos, pozo y semilla ocultos (SC-008)
├── search.test.js      # Búsqueda simple y completa: optimalidad en mesas pequeñas conocidas
├── hints.test.js       # Pistas legales, orden, básico sin reorganizar (SC-010)
├── ai.test.js          # 1 000 manos legales (SC-002); determinismo
├── ai-strength.test.js # Dificultades 200 manos 1 contra 1 (SC-003), lenta
├── config.test.js      # parseConfig por modo
├── net.test.js         # Validador de mensajes y reconexión simulada
├── formats.test.js     # Ida y vuelta URL/.json/localStorage; migraciones
├── badinput.test.js    # JSON roto, URL truncada, acciones fuera de rango
├── purity.test.js      # core.js sin Math.random, Date, DOM, localStorage ni fetch
├── perf.test.js        # apply, decodeSave, aiDecide y hints en las peores mesas
├── check-inline.js     # node --check del <script> de index.html
├── fixtures/           # Guardados de versiones anteriores y posiciones de prueba
└── smoke.sh            # chromium --headless --dump-dom 'index.html?humo=1' y '?humo=solo'
```

**Structure Decision**: un solo proyecto estático en la raíz, como Comarca y Rebote: `core.js`
(reglas, búsqueda, IA, pistas y formatos, cargable en Node) e `index.html` (interfaz y red).
Pruebas en `tests/` con `node --test`. `package.json` mínimo solo con scripts.

## Complexity Tracking

Sin violaciones de la constitución. No aplica.

## Revisión de tasks.md contra la checklist de la guía (T000, 2026-12-04)

| Punto de `../guias-juegos-de-mesa.md` | Tareas que lo cubren | Desviación |
|---|---|---|
| La spec describe componentes, reglas, victoria y modos | spec.md | — |
| `core.js` sin DOM, cargable en Node, con pruebas de reglas | T001, T006, T008–T021 | — |
| Azar solo desde la semilla | T010, T016, T018 | — |
| Código versionado; la URL se actualiza sola; copiar enlace | T055, T056, T059 | **Sí:** la URL lleva solo semilla y configuración, no el estado (los atriles son ocultos). Ya anotado arriba; la guía cede ante la constitución. |
| `localStorage` con versión, migración y `try` | T022, T051, T055, T058 | — |
| Deshacer y rehacer | T054, T061, T061b | **Sí:** solo dentro del borrador del turno (aclaración de la spec, FR-016); lo confirmado no se deshace. |
| Solitario; un dispositivo; en línea | US3, US2, US5 | — |
| En línea: el anfitrión valida todo; reconexión probada | T071–T080 | — |
| Ratón, toque y teclado; 360 px | T023, T081, T082 | La guía sugiere «teclas numéricas eligen pieza»; aquí las fichas del atril se recorren con flechas (hay hasta ~40 fichas, más que dígitos). |
| Humo en Chromium sin errores | T042, T043, T070, T080 | — |
| Nombre, arte y textos propios | T022, T041 | — |

Resultado: sin bloqueos; se puede empezar la Fase 2.

## Recorrido por CDP (T082, 2026-12-05)

Chromium sin interfaz manejado por CDP, con `prefers-reduced-motion`:

| Prueba | 360×740 claro | 1280×800 oscuro |
|---|---|---|
| Mano completa solo con teclado (bajada inicial armada con flechas, Enter y N; Z / Mayús+Z; C; D) | termina (`gameOver`), bajada aceptada | termina, bajada aceptada |
| Desborde horizontal | no | no |
| Errores de consola | 0 | 0 |

- Solo toques a 360 px: tocar-y-colocar y deshacer funcionan, arrastre con ratón atril → «nueva combinación» funciona, solitario completo robando con toques; sin desborde.
- CPU ×4: pista completa en la peor mesa de prueba 95 ms (SC-010 pide < 2 s); el peor turno de bot difícil en una mano entera de 4 bots difíciles, 26 ms (SC-004 pide < 3 s, con la animación aparte ≤ 1,6 s).
- Contraste (WCAG): fichas 5,2–15,3 en claro y 5,4–12,0 en oscuro; texto secundario ≥ 6,2; botón primario ≥ 6,3. Los colores también se distinguen por símbolo (● ▲ ■ ◆).
- En línea: se verificó con `?humo=red` (anfitrión con la interfaz real e invitado sin pantalla por un transporte en memoria: desconexión, robo por tiempo y reconexión) y con `tests/net.test.js`. **No se verificó** de punta a punta la interfaz del invitado (lobby, pausa con cuenta regresiva, «Reanudar sala») entre dos pestañas con `BroadcastChannel`, ni PeerJS entre dispositivos reales.

## Segunda revisión contra la checklist de la guía (T084)

Sin desviaciones nuevas respecto a T000: la URL lleva solo semilla y configuración, y deshacer se limita al borrador del turno (ambas decididas en la spec). Además:

- `searchFull` no busca disposiciones donde un comodín actúa como tercera copia de una ficha (dos copias reales ya en juego); en esos casos usa la búsqueda simple. Afecta solo a la fuerza del bot difícil y a la pista completa, nunca a la legalidad (toda jugada se valida con las mismas reglas).
- Partidas «hasta un puntaje»: tope de seguridad de 99 manos.
- El cronómetro del solitario se guarda en `sessionStorage` (sobrevive a recargar, no a cerrar el navegador).
- Los invitados en línea no guardan su última vista.
