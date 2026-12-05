# Feature Specification: Escalera con el sistema visual común de openboard

**Feature Branch**: `comun/sistema-visual` (spec `002-sistema-visual-comun`)

**Created**: 2026-12-05

**Status**: Draft

**Input**: User description: "Los juegos no tienen coherencia visual ni de UX. Escalera es el piloto: que use el bloque común de `comun/` (variables, pantallas, nombres de modos, teclas, avisos y ajustes) sin cambiar sus reglas."

## Resumen

Las guías de `openboard` fijan ahora un «Sistema visual y de interacción» común, implementado en
`comun/base.css` y `comun/ui.js` y copiado en cada `index.html` con `npm run sync`. Escalera es el
primer juego que lo adopta. Las reglas (`core.js`) no cambian; solo la interfaz.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Se ve y se llama igual que los demás juegos (Priority: P1)

Quien pasa de Comarca a Escalera encuentra la misma paleta, los mismos botones y los mismos
nombres de modos: «Contra la computadora», «Solitario», «Varios en este dispositivo», «En línea»,
y al pie «Abrir partida» y «Reglas».

**Why this priority**: es el objetivo del cambio; sin esto no hay coherencia.

**Independent Test**: abrir `escalera/index.html` y comparar el inicio con la tabla de colores y la
lista de modos de las guías.

**Acceptance Scenarios**:

1. **Given** el inicio, **When** se abre la página, **Then** los modos usan los nombres comunes y
   los colores salen de las variables comunes (`--bg`, `--panel`, `--accent`, …).
2. **Given** tema oscuro (del sistema o elegido), **When** se juega, **Then** la mesa usa sus
   colores oscuros y el resto la paleta oscura común.

---

### User Story 2 - Las mismas teclas en todos los juegos (Priority: P1)

Z deshace, Mayús+Z rehace, M abre el menú de la partida, Esc cierra el diálogo o vuelve a la
pantalla anterior y, en la mesa, suelta la ficha. En el inicio, R abre las reglas y cada modo
tiene su letra. Los atajos se ven con la etiqueta de tecla.

**Why this priority**: la mitad de la coherencia es de manejo, no de aspecto.

**Independent Test**: con teclado, recorrer Inicio → Configurar → Jugar → menú → Reglas y volver
solo con las letras y Esc.

**Acceptance Scenarios**:

1. **Given** Configurar o Reglas, **When** se pulsa Esc, **Then** se vuelve a la pantalla anterior.
2. **Given** un diálogo abierto (que se pueda cerrar), **When** se pulsa Esc, **Then** se cierra y
   la partida no recibe la tecla.
3. **Given** el inicio, **When** se pulsa R, C, S, V, L o A, **Then** se abre Reglas, cada modo o
   «Abrir partida», y cada botón muestra su tecla.
4. **Given** un campo de texto con foco, **When** se escribe una letra, **Then** no se dispara ningún
   atajo.

---

### User Story 3 - «Sin animaciones» y tema compartidos (Priority: P2)

En el inicio hay «Tema» y «Sin animaciones». Lo elegido se guarda en `openboard-tema` y
`openboard-sin-animaciones`, y vale también en los demás juegos.

**Why this priority**: mejora de accesibilidad que ya tiene Comarca.

**Independent Test**: marcar «Sin animaciones», empezar una partida contra la computadora y ver que
las fichas de los rivales aparecen sin vuelo ni anillo.

**Acceptance Scenarios**:

1. **Given** «Sin animaciones» marcado o `prefers-reduced-motion`, **When** un rival juega, **Then**
   no hay animación y no queda ningún anillo visible.
2. **Given** un tema guardado antes en `escalera-prefs-v1` y ninguno en `openboard-tema`, **When** se
   abre la página, **Then** se respeta el tema guardado y se pasa a la clave común.

### Edge Cases

- Sin `localStorage` (modo privado estricto): los ajustes valen solo mientras la página siga abierta.
- Diálogo bloqueado (sala en pausa esperando al anfitrión): Esc no lo cierra.
- La copia de `comun/` dentro de `index.html` queda vieja: `npm run check` en la raíz falla.
- Pantallas táctiles sin ratón: las etiquetas de tecla de los botones se ocultan; las teclas siguen.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: `index.html` MUST incluir el bloque común de `comun/base.css` y `comun/ui.js` entre las
  marcas `openboard:comun`, sin enlazar archivos externos, y seguir funcionando como `file://`.
- **FR-002**: Los colores generales MUST salir de las variables comunes; Escalera solo define las de
  su mesa (fieltro, huecos, fichas, colores de ficha y de jugador).
- **FR-003**: Los modos MUST llamarse «Contra la computadora», «Solitario», «Varios en este
  dispositivo» y «En línea», también en Configurar y en «Continuar partida».
- **FR-004**: Z, Mayús+Z y M MUST hacer lo de las guías en la partida; Esc MUST cerrar diálogos y volver
  en Configurar, Sala y Reglas; R MUST abrir las reglas desde el inicio.
- **FR-005**: Los botones con atajo MUST mostrar la etiqueta de tecla y llevar `aria-keyshortcuts`.
- **FR-006**: El inicio MUST tener «Sin animaciones», que se suma a `prefers-reduced-motion`.
- **FR-007**: Los avisos MUST usar `OpenBoardUI.toast`.
- **FR-008**: Las reglas, `core.js` y los formatos guardados MUST NOT cambiar; las 114 pruebas y las 3
  pruebas de humo siguen en verde.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: `npm run check`, `npm test` y `npm run smoke` de Escalera, y `npm run check` en la raíz,
  pasan.
- **SC-002**: Capturas a 1280×800 y a 390×844, antes y después, sin cortes ni desbordes.
- **SC-003**: Ninguna variable de color general queda con nombre propio de Escalera (`--bad` es común).

## Assumptions

- Comarca y Rebote se migran después con el mismo bloque; esta spec no los toca.
- Las teclas propias de Escalera (C confirmar, D robar, R regresar mesa, O ordenar, P pista, N nueva
  combinación) se quedan: R solo abre las reglas en el inicio, donde no choca con «Regresar mesa».
- `escalera-prefs-v1` sigue guardando el tema por compatibilidad, pero manda `openboard-tema`.
