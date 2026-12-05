# Feature Specification: Robots que deslizan y taller de tableros

**Feature Branch**: `001-robots-y-taller`

**Created**: 2026-12-05

**Status**: Implementado (spec retroactiva)

**Input**: Spec escrita después de construir el juego (2026-11-30 a 2026-12-04, sin spec-kit), para
dejar por escrito lo que Rebote ya hace y servir de base a las specs siguientes. Describe el
comportamiento observado en `core.js`, `index.html` y `photo.js`.

## Resumen

Un juego de mesa para el navegador del género «robots que deslizan»: sobre un tablero cuadriculado
con muros, cinco robots de colores avanzan en línea recta hasta chocar con un muro, una casilla
bloqueada u otro robot. En cada ronda hay un objetivo (color y forma) y gana quien lleve el robot de
ese color, o cualquiera si el objetivo es multicolor, en los menos movimientos posibles.

Además del juego, Rebote incluye un **taller de tableros**: diseñar un tablero propio, cargarlo
desde una foto y exportarlo para imprimirlo en 3D.

Tres maneras de jugar: **solitario** (contra el mínimo que encuentra el solucionador), **varios en
un dispositivo** (con apuestas y reloj de arena) y **en línea** (salas entre pares).

**Fuera de alcance**: cuentas, clasificaciones globales y chat.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Jugar en solitario (Priority: P1)

Una persona abre la página y juega una serie de objetivos en orden aleatorio, comparando sus
movimientos con el mínimo.

**Independent Test**: abrir `index.html`, elegir «Solo», jugar un objetivo hasta alcanzarlo y ver
el registro con movimientos, mínimo y tiempo.

**Acceptance Scenarios**:

1. **Given** una partida en solitario, **When** el jugador lleva el robot correcto al objetivo,
   **Then** se registran sus movimientos, el mínimo y el tiempo que tardó en pensarlo.
2. **Given** un objetivo en curso, **When** pulsa «Ver solución» (B), **Then** los robots vuelven
   al inicio del objetivo, se reproduce la solución más corta y el objetivo cuenta como «solución
   vista».
3. **Given** un objetivo ya resuelto, **When** pulsa «Explorar» (E), **Then** puede probar otras
   rutas desde el inicio sin cambiar el resultado, y al salir los robots vuelven a donde los dejó la
   solución que cuenta.
4. **Given** un objetivo que ya tiene encima su robot, **When** empieza la ronda, **Then** se deja
   para después; si no queda otro, se salta con un aviso.
5. **Given** un objetivo sin solución en 12 movimientos o menos, **When** el solucionador termina,
   **Then** se salta con un aviso.

### User Story 2 - Jugar entre varios en un dispositivo (Priority: P2)

De 2 a 6 personas comparten la pantalla. Todos buscan la solución a la vez y apuestan cuántos
movimientos necesitan.

**Acceptance Scenarios**:

1. **Given** la fase de apuestas, **When** alguien apuesta, **Then** arranca el reloj de arena
   (10 a 300 s, 60 por omisión) y cada quien solo puede bajar su apuesta.
2. **Given** que se acaba el reloj, **When** empieza la demostración, **Then** demuestra primero
   la apuesta más baja (y, si empatan, la más antigua), desde la posición inicial del objetivo.
3. **Given** una demostración, **When** el jugador usa todos sus movimientos sin llegar o se
   rinde, **Then** pasa el turno a la siguiente apuesta.
4. **Given** una demostración exitosa, **When** el robot llega, **Then** ese jugador gana un punto.

### User Story 3 - Jugar en línea (Priority: P3)

Una persona crea una sala y comparte un código; los demás entran desde su dispositivo.

**Acceptance Scenarios**:

1. **Given** una sala, **When** el anfitrión empieza la partida, **Then** todos ven el mismo
   tablero y objetivo.
2. **Given** la demostración, **When** un invitado mueve, **Then** envía su movimiento al
   anfitrión, que lo valida y lo aplica.
3. **Given** que a quien le toca demostrar no está en la sala, **When** llega su turno, **Then**
   pierde el turno; si no queda nadie, nadie gana la ronda.

### User Story 4 - Diseñar un tablero (Priority: P2)

**Acceptance Scenarios**:

1. **Given** el modo «Diseñar tablero», **When** el jugador usa las herramientas (muro, objetivo,
   casilla bloqueada, espejo, borrar), **Then** el tablero cambia y se puede deshacer y rehacer
   (Ctrl+Z / Ctrl+Y).
2. **Given** un tablero, **When** pulsa «Revisar objetivos», **Then** el solucionador indica cuáles
   tienen solución (y en cuántos movimientos), cuáles son imposibles y cuáles son demasiado
   difíciles para buscar a fondo.
3. **Given** un tablero, **When** lo guarda como `.json` y lo vuelve a abrir, **Then** obtiene el
   mismo tablero y los mismos robots.

### User Story 5 - Tablero desde una foto (Priority: P3)

**Acceptance Scenarios**:

1. **Given** una foto de un tablero, **When** el jugador marca las 4 esquinas, **Then** el juego
   endereza la foto y detecta muros, objetivos (color y forma), robots y bloque central, todo en su
   navegador.
2. **Given** la detección, **When** el jugador la revisa sobre la foto y acepta, **Then** el
   tablero se carga para jugar o editar.

### User Story 6 - Imprimir el tablero en 3D (Priority: P3)

**Acceptance Scenarios**:

1. **Given** un tablero, **When** el jugador elige los parámetros de impresión (casilla, grosores,
   cuadrantes con colas de milano, modo de color) y exporta, **Then** descarga un `.zip` con los
   archivos 3MF o STL, o una macro de FreeCAD.
2. **Given** el modo de color incrustado, **When** exporta, **Then** recibe el plan de cambios de
   filamento por capa.

## Requirements *(mandatory)*

### Reglas

- **FR-001**: Un robot DEBE avanzar en línea recta hasta chocar con un muro, el borde, una casilla
  bloqueada u otro robot.
- **FR-002**: Un espejo de otro color DEBE desviar al robot 90°; uno de su mismo color DEBE dejarlo
  pasar. Un bucle entre espejos DEBE terminar el movimiento.
- **FR-003**: Un objetivo de color DEBE alcanzarse solo con el robot de su color; el multicolor,
  con cualquiera.
- **FR-004**: El solucionador DEBE dar la solución más corta de hasta 12 movimientos, o decir que
  es imposible, que no hay solución en ese límite o que se agotó la búsqueda.
- **FR-005**: El tablero DEBE medir de 4 a 32 casillas por lado (siempre par), con un bloque
  central de casillas bloqueadas.

### Partida

- **FR-006**: Los objetivos de la partida DEBEN salir en orden aleatorio; con semilla, siempre en
  el mismo orden.
- **FR-007**: El registro DEBE mostrar, por objetivo, quién lo logró, en cuántos movimientos, el
  mínimo, la apuesta (si la hubo) y el tiempo.
- **FR-008**: En solitario DEBE haber «Reintentar», «Atrás» (Z), «Ver solución» (B), «Explorar»
  (E), «Saltar» y «Terminar».

### Compartir y guardar

- **FR-009**: Una semilla de 6 caracteres sin ambiguos DEBE reproducir tablero, robots y orden de
  objetivos.
- **FR-010**: El código para compartir (`?t=rr1.…`) DEBE llevar el tablero tal cual, los robots al
  empezar el objetivo en curso, el orden de los objetivos y cuál toca. La URL se actualiza sola.
- **FR-011**: El proyecto DEBE guardarse en `localStorage` (`rr-project-v2`) y como `.json`
  (versión 3), y abrir las versiones 1 y 2.

### Taller

- **FR-012**: El editor DEBE tener las herramientas muro, objetivo (color y forma), casilla
  bloqueada, espejo (color y orientación) y borrar, con deshacer y rehacer.
- **FR-013**: La foto DEBE procesarse solo en el navegador y no enviarse a ningún servicio.
- **FR-014**: La exportación 3D DEBE generarse en el navegador (3MF, STL o macro de FreeCAD), con
  parámetros guardados y migrados entre versiones (`rr-params-v2`, `paramsRev`).

### Interfaz

- **FR-015**: Robots con el teclado: 1–5 elige robot, flechas lo mueven; también clic en el robot y
  luego en su fila o columna, o arrastrarlo fuera de la partida.
- **FR-016**: Vista 3D opcional (three.js por CDN), que puede ser la vista principal.
- **FR-017**: Avisos breves (toasts) y avisos con sonido que se pueden apagar.

## Success Criteria *(mandatory)*

- **SC-001**: El solucionador busca en un Web Worker, así que la página no se congela mientras
  piensa, y se puede cancelar.
- **SC-002**: Un enlace copiado abre exactamente el mismo tablero, robots y objetivo en otro
  navegador.

## Diferencias con las guías al escribir esta spec

Rebote es anterior a `../guias-juegos-de-mesa.md`. Estas diferencias las resuelve
`../002-alineacion-guias/spec.md`:

| Guía | Cómo está hoy |
| --- | --- |
| Reglas solo en `core.js` | Rondas, apuestas, demostración y puntos viven en `index.html` |
| Nada de `Math.random` en las reglas | `randomBoard`, `randomRobots` y el barajado sin semilla lo usan por omisión |
| Pruebas del núcleo y de humo | No había pruebas |
| Celular primero, botones de 44 px | Los botones miden unos 33 px, y algunos menos (apuestas, lista de jugadores) |
| El mensaje de estado en línea lleva la versión del protocolo | No la lleva |
| Esc, atajos visibles, mismas teclas | Sin Esc; deshacer es Ctrl+Z / Ctrl+Y en el editor y Z en la partida |
| Tema claro y oscuro elegible | Solo sigue al sistema |
| Sin dependencias para lo básico | La tipografía se descarga de Google Fonts |
| Nombre propio, sin marcas | El código y los archivos exportados usaban el nombre de un juego comercial |
