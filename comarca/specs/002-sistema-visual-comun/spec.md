# Feature Specification: Comarca con el sistema visual común de openboard

**Feature Branch**: `comarca/002-sistema-visual` (spec `002-sistema-visual-comun`)

**Created**: 2026-12-05

**Status**: Draft

**Input**: User description: "Que Comarca use el bloque común de `comun/` (variables, pantallas, nombres de modos, teclas, avisos y ajustes) como ya lo hace Escalera, sin cambiar sus reglas ni su mesa."

## Resumen

Las guías de `openboard` fijan un «Sistema visual y de interacción» común, implementado en
`comun/base.css` y `comun/ui.js` y copiado en cada `index.html` con `npm run sync`. Escalera ya lo
adoptó; ahora le toca a Comarca. Las reglas (`core.js`) y la mesa (hexágonos, mar, piezas, cartas)
no cambian; solo los colores generales, el inicio, las teclas comunes, los avisos y los ajustes.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Se ve y se llama igual que los demás juegos (Priority: P1)

Quien pasa de Escalera a Comarca encuentra la misma paleta, los mismos botones grandes con
subtítulo y los mismos nombres de modos: «Contra la computadora», «Varios en este dispositivo»,
«En línea» y «Diseñar un tablero», y al pie «Abrir partida» y «Reglas».

**Why this priority**: es el objetivo del cambio; sin esto no hay coherencia.

**Independent Test**: abrir `comarca/index.html` y comparar el inicio con el de Escalera y con la
tabla de colores de las guías.

**Acceptance Scenarios**:

1. **Given** el inicio, **When** se abre la página, **Then** los modos usan los nombres comunes, con
   subtítulo, y los colores salen de las variables comunes (`--bg`, `--panel`, `--accent`, `--bad`…).
2. **Given** tema oscuro (del sistema o elegido), **When** se juega, **Then** el mar y los resaltes
   usan sus colores oscuros y el resto la paleta oscura común.
3. **Given** otra ambientación (Reinos de leyenda, Conquista de Marte), **When** se juega en claro
   o en oscuro, **Then** cambian el mar y el acento, y nada más de la paleta general.

---

### User Story 2 - Las mismas teclas en todos los juegos (Priority: P1)

Z deshace, Mayús+Z rehace, M abre el menú de la partida, ? muestra los atajos, Esc cierra el
diálogo o vuelve a la pantalla anterior y, en la mesa, suelta el sitio que se estaba eligiendo. En
el inicio cada modo tiene su letra (C, V, L, D), A abre una partida y R las reglas. Las teclas
propias de Comarca (D tirar, C P U R G B T F de las acciones, L modo del registro, V minimizar el
diálogo, letras de recursos y F2 del modo debug) siguen igual.

**Why this priority**: la mitad de la coherencia es de manejo, no de aspecto.

**Independent Test**: con teclado, recorrer Inicio → Configurar → Jugar → menú → Reglas y volver
solo con letras y Esc.

**Acceptance Scenarios**:

1. **Given** Configurar, En línea, Diseñar o Reglas, **When** se pulsa Esc, **Then** se vuelve a la
   pantalla anterior.
2. **Given** un diálogo que se puede cerrar, **When** se pulsa Esc, **Then** se cierra y la partida no
   recibe la tecla; un diálogo obligatorio (descartar, elegir víctima…) no se cierra.
3. **Given** el inicio, **When** se pulsa C, V, L, D, A o R, **Then** se abre cada modo, «Abrir
   partida» o Reglas, y cada botón muestra su tecla y su letra subrayada.
4. **Given** la partida sin diálogo, **When** se pulsa M, **Then** se abre el menú de la partida.
5. **Given** un campo de texto con foco, **When** se escribe una letra, **Then** no se dispara ningún
   atajo.

---

### User Story 3 - Ajustes compartidos (Priority: P2)

«Tema» y «Sin animaciones» se guardan en `openboard-tema` y `openboard-sin-animaciones` y valen
en todos los juegos. La velocidad de animación y la ambientación siguen siendo ajustes propios de
Comarca (en `comarca-prefs-v1`).

**Why this priority**: coherencia de ajustes entre juegos; ya existían en Comarca.

**Independent Test**: elegir «Oscuro» en Comarca y abrir Escalera: también sale oscura.

**Acceptance Scenarios**:

1. **Given** un tema o «Sin animaciones» guardados antes en `comarca-prefs-v1` y nada en las claves
   comunes, **When** se abre la página, **Then** se respetan y pasan a las claves comunes, una vez.
2. **Given** «Sin animaciones» o `prefers-reduced-motion`, **When** sale una tirada, **Then** no hay
   giro de dados ni animaciones.

### Edge Cases

- Sin `localStorage`: los ajustes valen solo mientras la página siga abierta.
- Diálogo minimizado (V): Esc lo restaura en vez de cerrarlo, como antes.
- Esc en la sala en línea vuelve al inicio y sale de la sala, igual que el botón «Volver».
- Avisos con la mano a la vista: siguen encima del panel de la mano (`--toastBottom`).
- La copia de `comun/` dentro de `index.html` queda vieja: `npm run check` en la raíz falla.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: `index.html` MUST incluir el bloque común entre las marcas `openboard:comun` (en su
  `<style>` y en un `<script>` antes del suyo) y seguir funcionando como `file://`.
- **FR-002**: Los colores generales MUST salir de las variables comunes (`--danger` pasa a `--bad`);
  Comarca define solo los de su mesa (`--sea`, `--sea2`, `--hit`, `--hit-line`), con los oscuros y
  las ambientaciones en `:root[data-scheme="dark"]` y sin bloques duplicados de
  `prefers-color-scheme`.
- **FR-003**: Los modos MUST llamarse «Contra la computadora», «Varios en este dispositivo», «En
  línea» y «Diseñar un tablero»; al pie, «Abrir partida» y «Reglas».
- **FR-004**: Las pantallas MUST mostrarse con `OpenBoardUI.showScreen` y el atributo `hidden` (sin
  clase `.hidden`); cada pantalla que se deja con un botón lo marca con `data-esc`.
- **FR-005**: Z, Mayús+Z, M y ? MUST hacer lo de las guías en la partida; Esc MUST usar la pila de
  `OpenBoardUI.pushEsc` para diálogos y el registro desplegable.
- **FR-006**: Los avisos MUST usar `OpenBoardUI.toast` (las advertencias con `{warn: true}`) y
  «Copiar enlace» `OpenBoardUI.copyText`.
- **FR-007**: Las reglas, `core.js` y los formatos guardados MUST NOT cambiar; las 92 pruebas y las 2
  pruebas de humo siguen en verde.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: `npm run check`, `npm test` y `npm run smoke` de Comarca, y `npm run check` en la raíz,
  pasan.
- **SC-002**: Capturas de inicio, configuración y partida a 1280×800 y 390×844, en claro y oscuro, y
  con otra ambientación, antes y después, sin cortes ni desbordes y de la misma familia que Escalera.
- **SC-003**: Ninguna variable de color general queda con nombre propio de Comarca.

## Assumptions

- `comarca-prefs-v1` (formato de `core.js`) sigue guardando `theme` y `reducedMotion` por
  compatibilidad, pero mandan las claves comunes.
- R solo abre las reglas en el inicio; en la partida sigue siendo «comprar carta». D es «Diseñar»
  en el inicio y «Tirar» en la partida, como antes. M no se usaba en la partida (en los diálogos es
  la madera de la ambientación Comarca, y ahí no actúa el atajo común).
- Rebote se migra aparte; esta spec no toca `comun/`.
