---

description: "Lista de tareas para que Escalera use el sistema visual común (002-sistema-visual-comun)"
---

# Tasks: Escalera con el sistema visual común de openboard

**Input**: `specs/002-sistema-visual-comun/spec.md` y la sección «Sistema visual y de interacción» de
`guias-juegos-de-mesa.md`

**Tests**: no hay pruebas nuevas del núcleo (no cambia). Se comprueba con `npm run check`,
`npm test`, `npm run smoke`, `npm run check` en la raíz y capturas antes y después.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: se puede hacer en paralelo (archivo distinto, sin dependencias pendientes)
- Las rutas son relativas a la raíz del repositorio

## Phase 1: Preparación

- [X] T001 Capturas «antes» del inicio y de la mesa a 1280×800 y 390×844, en claro y oscuro
- [X] T002 [P] `comun/base.css`, `comun/ui.js`, `comun/sync.js` y `package.json` de la raíz

## Phase 2: User Story 1 - Se ve y se llama igual (P1)

- [X] T003 [US1] Poner las marcas `openboard:comun` en el `<style>` y en un `<script>` propio antes del
      del juego en `escalera/index.html`, y correr `npm run sync`
- [X] T004 [US1] Quitar de `escalera/index.html` lo que ya da `base.css` (variables generales, reset,
      botones, `.big`, `.card`, `.row`, `.stack`, `kbd`, avisos) y dejar solo las variables de la mesa
- [X] T005 [US1] `--bad` común; colores oscuros de la mesa en `:root[data-scheme="dark"]`
- [X] T006 [US1] Nombres de modos comunes en el inicio, en Configurar y en `describe()`

## Phase 3: User Story 2 - Las mismas teclas (P1)

- [X] T007 [US2] `show()` usa `OpenBoardUI.showScreen`; los botones «←» llevan `data-esc`
- [X] T008 [US2] El diálogo apila su «cerrar» con `OpenBoardUI.pushEsc` (salvo el bloqueado)
- [X] T009 [US2] Z, Mayús+Z y M con `OpenBoardUI.shortcut`; el resto de teclas de la mesa se queda
- [X] T010 [US2] Atajos del inicio (C, S, V, L, R, A) con etiqueta de tecla y letra subrayada

## Phase 4: User Story 3 - Ajustes compartidos (P2)

- [X] T011 [US3] Tema con `OpenBoardUI.bindTheme`, migrando el de `escalera-prefs-v1` si no hay común
- [X] T012 [US3] Casilla «Sin animaciones»; `reducedMotion()` usa `OpenBoardUI.reducedMotion()` y el
      anillo de fichas nuevas queda oculto sin animaciones
- [X] T013 [US3] `toast()` y «Copiar enlace» usan `OpenBoardUI.toast` y `OpenBoardUI.copyText`

## Phase 5: Cierre

- [X] T014 `npm run check && npm test && npm run smoke` en `escalera/` y `npm run check` en la raíz
- [X] T015 Capturas «después» y revisión a 390 px
