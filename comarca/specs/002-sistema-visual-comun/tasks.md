---

description: "Lista de tareas para que Comarca use el sistema visual común (002-sistema-visual-comun)"
---

# Tasks: Comarca con el sistema visual común de openboard

**Input**: `specs/002-sistema-visual-comun/spec.md` y la sección «Sistema visual y de interacción» de
`guias-juegos-de-mesa.md`

**Tests**: no hay pruebas nuevas del núcleo (no cambia). Se comprueba con `npm run check`,
`npm test`, `npm run smoke`, `npm run check` en la raíz y capturas antes y después.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: se puede hacer en paralelo (archivo distinto, sin dependencias pendientes)
- Las rutas son relativas a la raíz del repositorio

## Phase 1: Preparación

- [X] T001 Capturas «antes» de inicio, configuración y partida a 1280×800 y 390×844, en claro y
      oscuro, y con otra ambientación
- [X] T002 [P] Leer `comun/base.css`, `comun/ui.js`, `comun/sync.js` y la migración de Escalera

## Phase 2: User Story 1 - Se ve y se llama igual (P1)

- [X] T003 [US1] Marcas `openboard:comun` en el `<style>` y en un `<script>` antes del de Comarca en
      `comarca/index.html`; `npm run sync`
- [X] T004 [US1] Quitar lo que ya da `base.css` (variables generales, reset, botones, `kbd`, avisos,
      reducción de movimiento) y dejar las variables de la mesa; `--danger` → `--bad`
- [X] T005 [US1] Oscuros y ambientaciones en `:root[data-scheme="dark"]` / `:root[data-skin]`; sin
      bloques `auto` ni `prefers-color-scheme`; tema y ambientación solo en `<html>`
- [X] T006 [US1] Clases que chocan con `base.css` (`.big` de los carteles, `.warn`) renombradas o
      acotadas
- [X] T007 [US1] Inicio con botones `.big` y subtítulo, nombres de modos comunes y «Varios en este
      dispositivo» también en Configurar

## Phase 3: User Story 2 - Las mismas teclas (P1)

- [X] T008 [US2] `.hidden` → atributo `hidden` en HTML, CSS y JS; `show()` usa
      `OpenBoardUI.showScreen`; botones de volver con `data-esc`
- [X] T009 [US2] Diálogos y registro desplegable apilan su «cerrar» con `OpenBoardUI.pushEsc`
- [X] T010 [US2] Atajos del inicio con `OpenBoardUI.shortcut` y `underline`; Z, Mayús+Z, M y ? en la
      partida

## Phase 4: User Story 3 - Ajustes compartidos (P2)

- [X] T011 [US3] Tema y «Sin animaciones» con `bindTheme` / `bindMotion`, adoptando una vez lo de
      `comarca-prefs-v1`; «Cambiar tema» del menú usa `OpenBoardUI.setTheme`
- [X] T012 [US3] `toast()` sobre `OpenBoardUI.toast` (`'err'` → `{warn: true}`), conservando
      `--toastBottom`; «Copiar enlace» con `OpenBoardUI.copyText`

## Phase 5: Cierre

- [X] T013 `npm run check && npm test && npm run smoke` en `comarca/` y `npm run check` en la raíz
- [X] T014 Capturas «después», comparación con Escalera y revisión a 390 px
