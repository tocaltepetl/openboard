# Feature Specification: Alinear Rebote con las guías y con sus hermanos

**Feature Branch**: `002-alineacion-guias`

**Created**: 2026-12-05

**Status**: Draft

**Input**: «Dale a Rebote el mismo tratamiento que a Comarca y Escalera: constitución, spec,
pruebas, y que sea el primer juego que se migre al sistema visual común.» Parte de la tabla
«Diferencias con las guías» de `../001-robots-y-taller/spec.md`.

## Resumen

Rebote funciona, pero se construyó antes de las guías. Esta spec no agrega mecánicas: cambia
**dónde viven las reglas**, **cómo se prueba el juego** y **cómo se ve y se maneja**, para que se
comporte como Comarca y Escalera. Al terminar, una persona que conoce un juego de openboard sabe
manejar los otros.

Fuera de alcance: mecánicas nuevas, cambios al solucionador y cambios a la exportación 3D (más allá
del nombre de los archivos).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Las reglas de la partida se prueban sin navegador (Priority: P1)

Quien colabora puede cambiar las reglas de la partida y saber, desde la terminal, si rompió algo.

**Independent Test**: `npm test` en `rebote/` juega partidas completas de solitario y de varios
jugadores (apuestas, demostración, rendirse, puntos) sin abrir la página.

**Acceptance Scenarios**:

1. **Given** el núcleo, **When** se crea una partida con una semilla, **Then** el orden de los
   objetivos es siempre el mismo para esa semilla.
2. **Given** una partida entre varios, **When** se aplican apuestas, el fin del reloj y los
   movimientos de la demostración como acciones, **Then** el núcleo decide el orden de
   demostración, los fallos y el punto, igual que hoy lo hace la interfaz.
3. **Given** una acción inválida (apostar más alto, mover fuera de turno, apostar 0 o 100),
   **When** se aplica, **Then** el núcleo la rechaza sin cambiar el estado.

### User Story 2 - Se reconoce como parte de openboard (Priority: P2)

Quien abre Rebote después de jugar Comarca o Escalera encuentra la misma estructura.

**Independent Test**: abrir los tres juegos en un celular de 360 px y en escritorio, y comprobar
que comparten pantalla de inicio, nombres de modos, colores base, tipografía, teclas y lugar de
los ajustes.

**Acceptance Scenarios**:

1. **Given** que se abre la página sin enlace, **When** carga, **Then** se ve una pantalla de
   inicio con los modos (Solitario, Varios en este dispositivo, En línea), «Diseñar un tablero»,
   «Reglas», «Abrir» y los ajustes (tema, sin animaciones, sonido).
2. **Given** que se abre con un enlace de partida (`?t=`), **When** carga, **Then** entra directo
   a esa partida, como hoy.
3. **Given** cualquier pantalla, **When** se pulsa Esc, **Then** se cierra el diálogo abierto o se
   vuelve a la pantalla anterior.
4. **Given** la partida o el editor, **When** se pulsa Z o Mayús+Z, **Then** se deshace o se rehace,
   igual que en los otros juegos (Ctrl+Z y Ctrl+Y siguen funcionando en el editor).
5. **Given** un celular de 360 px, **When** se juega una partida, **Then** todos los botones miden
   al menos 44 px y el tablero se ve completo sin desplazarse de lado.

### User Story 3 - Sin marcas ajenas (Priority: P2)

**Acceptance Scenarios**:

1. **Given** cualquier exportación (3MF, STL, FreeCAD, `.json`), **When** se descarga, **Then** ni
   el nombre de los archivos ni su contenido usan el nombre de un juego comercial.
2. **Given** lo ya guardado o compartido (`rr-…` en `localStorage`, códigos `rr1.`), **When** se
   abre, **Then** sigue funcionando: esos prefijos se conservan por compatibilidad.

## Requirements *(mandatory)*

### Núcleo

- **FR-001**: El avance de la partida DEBE pasar a `core.js` como datos planos y acciones:
  crear partida, empezar ronda (saltar objetivos cubiertos o sin solución), mover, alcanzar el
  objetivo, ver solución, explorar, saltar, terminar, apostar, fin del reloj, fallar o rendirse en
  la demostración, y ausentes en línea.
- **FR-002**: El núcleo NO DEBE usar `Math.random`, `Date` ni `performance`. El azar llega como
  semilla y el tiempo como dato de la acción. La interfaz puede elegir una semilla nueva al azar.
- **FR-003**: La interfaz y el anfitrión en línea DEBEN usar las mismas acciones del núcleo; el
  anfitrión valida con el núcleo lo que proponen los invitados.
- **FR-004**: El mensaje de estado en línea DEBE llevar la versión del protocolo, y un invitado con
  otra versión DEBE recibir un aviso claro en vez de una partida rota.

### Interfaz

- **FR-005**: Pantalla de inicio como la de Comarca y Escalera; las pestañas Jugar, Diseñar
  tablero e Imprimir en 3D pasan a ser modos dentro de la pantalla de juego.
- **FR-006**: Colores base, tipografía del sistema (sin Google Fonts), botones, esquinas, avisos y
  atajos DEBEN salir del sistema visual común de openboard. Rebote conserva solo los colores
  propios de su tablero (casillas, muros, robots).
- **FR-007**: Selector de tema (automático, claro, oscuro) y «Sin animaciones», guardados en el
  navegador.
- **FR-008**: Cada atajo DEBE verse junto a su botón con la misma etiqueta de tecla que Comarca.

### Pruebas

- **FR-009**: Las pruebas del núcleo DEBEN cubrir el avance de la partida (FR-001) con partidas
  completas guiadas por semilla.
- **FR-010**: La prueba de humo DEBE jugar también una partida entre varios y una en línea
  simulada (anfitrión e invitado en la misma página), como en Escalera.

## Success Criteria *(mandatory)*

- **SC-001**: `index.html` no contiene reglas de la partida: buscar `phase`, `bids` o `scores` en
  la interfaz solo da lecturas del estado, nunca decisiones.
- **SC-002**: La prueba de pureza de `core.js` pasa sin excepciones (hoy está marcada como
  pendiente).
- **SC-003**: Las capturas de los tres juegos en 360 px y en 1280 px muestran la misma pantalla de
  inicio, los mismos colores base y la misma barra de juego.
- **SC-004**: Lo guardado antes de esta spec (proyecto, parámetros, enlaces `rr1.`) se sigue
  abriendo igual.

## Dependencias

- Para FR-006: la guía visual común de openboard (`../../comun/` y la sección «Sistema visual y de
  interacción» de `../../guias-juegos-de-mesa.md`), que todavía no existe. User Story 1 no depende
  de ella y puede ir primero.
