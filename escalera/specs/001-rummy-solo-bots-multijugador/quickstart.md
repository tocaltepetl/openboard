# Quickstart: validar Escalera (001-rummy-solo-bots-multijugador)

Guía para comprobar de punta a punta que la funcionalidad cumple la spec. Los detalles de API y
formatos están en [contracts/](./contracts/) y [data-model.md](./data-model.md).

## 0. Requisitos

- Node ≥ 20 (local: v22.23) y `chromium` en el `PATH` (local: `~/.local/bin/chromium`).
- Sin instalación de dependencias. Desde la raíz del repositorio:

```bash
npm run check    # node --check en core.js, tests/*.js y el <script> de index.html
npm test         # node --test: reglas, IA, pistas, formatos, datos malos, pureza, rendimiento
npm run smoke    # bash tests/smoke.sh: ?humo=1 y ?humo=solo en Chromium sin interfaz
```

Resultado esperado: todo en verde y la prueba de humo con `data-humo="ok" data-errores="0"`.

## 1. Pruebas automáticas que cubren criterios de éxito

| Criterio | Prueba | Qué se espera |
|---|---|---|
| SC-002 | `tests/ai.test.js` («1 000 manos») | 100 % jugadas legales; toda mano termina con `out` o `blocked` |
| SC-003 | `tests/ai.test.js` («dificultades», 200 manos 1 contra 1) | difícil ≥ 60 % contra normal; normal ≥ 60 % contra fácil |
| SC-004 | `tests/perf.test.js` | `apply` < 5 ms; `aiDecide` difícil dentro del presupuesto en la peor mesa de prueba (< 1 s en Node) |
| SC-005 | `tests/deal.test.js` | 500 semillas: mismo reparto y misma secuencia de robos en dos corridas |
| SC-008 | `tests/view.test.js` | ninguna vista contiene atriles ajenos, `pool` ni `seed` |
| SC-010 | `tests/hints.test.js` | 1 000 situaciones: toda pista es legal; básica nunca mueve fichas de la mesa |
| Principio V | `tests/badinput.test.js`, `tests/formats.test.js` | JSON roto, URL truncada y acciones fuera de rango no rompen nada; ida y vuelta exacta |
| Principio I | `tests/purity.test.js` | `core.js` sin `Math.random`, `Date`, DOM, `localStorage` ni `fetch` |

## 2. Recorridos manuales (o por CDP)

Abrir `index.html` directamente (`file://`) en un celular en vertical (360 px) y en escritorio.

### 2.1 Contra bots (US1)

1. «Jugar contra bots» → 3 bots (fácil, normal, difícil), semilla `K7QW3M`.
2. Esperado: 14 fichas en el atril, pozo con 50, se ve de quién es el turno.
3. Intentar bajar un grupo de 3 cuatros (12 puntos) sin bajada inicial y confirmar → rechazo «La
   bajada inicial debe sumar al menos 30; llevas 12». No se sugiere qué añadir.
4. Hacer una bajada válida; en un turno posterior, dividir una escalera de la mesa y agregar una
   ficha propia → se acepta. Dejar una combinación de 2 y confirmar → se marca esa combinación con
   «Una combinación necesita al menos 3 fichas»; «Regresar mesa» deja todo como al inicio del turno.
5. Los bots juegan en < 3 s cada uno, con el recorrido de sus fichas visible.
6. Al terminar, la tabla de puntuación cumple FR-009.

### 2.2 Sin pistas (US6, SC-009)

Con el modo pista apagado, arrastrar cada ficha del atril sobre cada combinación y hueco de la
mesa, con ratón, con dedo y con teclado. Esperado: ningún lugar cambia de aspecto según la jugada
sea válida o no; el botón «Robar» se ve igual tenga o no jugadas; no aparece ningún aviso antes de
confirmar.

### 2.3 Modo pista (US6)

1. Partida contra bots con pistas «básico». Pulsar «Pista» (P) → aparece una jugada que solo usa
   fichas del atril o agrega a combinaciones existentes; «Otra pista» muestra otras, de más a menos
   fichas.
2. Abrir con «Abrir partida» el archivo `tests/fixtures/pista-reorganizar.json` (partida guardada
   en una posición donde solo se puede bajar reorganizando la mesa):
   básico dice «No encontré jugada sin reorganizar la mesa»; completo muestra la reorganización.
3. El resultado de la mano muestra las pistas usadas.

### 2.4 Un dispositivo (US2)

2 personas + 1 bot. Al terminar el turno de una persona aparece «Pasa a Luis»; el atril no se ve
hasta pulsar «Soy Luis». Recargar la página a mitad de turno vuelve a esa pantalla. Deshacer solo
retrocede movimientos del turno sin confirmar; tras «Confirmar» o «Robar» no hay reversa.

### 2.5 Solitario (US3)

Solitario con `K7QW3M`. Jugar hasta vaciar el atril o agotar el pozo. Esperado: resultado con robos,
tiempo y pistas; repetir la semilla da el mismo reparto y los mismos robos; la marca con pistas se
guarda aparte de la marca sin pistas.

### 2.6 Repetir y compartir (US4)

«Copiar enlace» → abrir en otro navegador → mismo reparto. Recargar a media partida → «Continuar».
Abrir el enlace de otra persona con una partida propia guardada → la propia sigue en «Continuar».
Abrir un `.json` alterado (una ficha duplicada) → aviso y la partida propia intacta.

### 2.7 En línea (US5)

Con `?net=local` en tres pestañas (o tres dispositivos con red):

1. Pestaña A crea sala (pistas máximo «básico»); B y C entran con el código.
2. B intenta jugar fuera de turno (forzado desde la consola) → `reject`, nadie cambia.
3. Cerrar C en su turno → a los 30 s roba sola; reabrir C → recupera su atril en < 10 s.
4. Cerrar A → B y C muestran «Partida en pausa» con cuenta de 5 min. Reabrir A → «Reanudar sala» →
   B y C vuelven con su atril y el turno en curso con su tiempo reiniciado.
5. Repetir 4 sin reabrir A → al llegar a 0, B y C ven «La partida terminó».
6. En ningún mensaje recibido por B o C (inspeccionar en consola) aparecen atriles ajenos, el pozo o
   la semilla.

### 2.8 Accesibilidad

Jugar una mano completa solo con teclado en escritorio y solo con el dedo a 360 px (SC-006). Los
colores se distinguen por símbolo en escala de grises. Tema claro y oscuro con contraste AA.

## Resultado del recorrido (T085, 2026-12-05)

| Sección | Cómo se probó | Resultado |
|---|---|---|
| §0 | `npm run check`, `npm test`, `npm run smoke` | en verde (ver T086) |
| §1 | pruebas automáticas | todas pasan; SC-003: difícil 100 % contra normal, normal 98 % contra fácil (100 manos) |
| §2.1 | CDP a 360 y 1280 px | rechazo de bajada baja, error de combinación marcada, «Regresar mesa», bots en < 3 s |
| §2.2 | revisión del código del borrador (comentario `FR-025 auditado`) y capturas | ningún destino cambia de aspecto según la validez |
| §2.3 | CDP + `tests/hints.test.js` con `pista-reorganizar.json` | básica «No encontré jugada sin reorganizar la mesa»; completa reorganiza |
| §2.4 | CDP: 2 personas + 1 bot | «Pasa a X» oculta el atril; al recargar vuelve a esa pantalla |
| §2.5 | `?humo=solo` y CDP | resultado con robos, tiempo y pistas; marcas por nivel de pista |
| §2.6 | CDP | enlace ajeno pregunta y usa `escalera-ajena-v1`; la propia queda intacta; enlace malo ⇒ aviso |
| §2.7 | `?humo=red` (memoria) y `tests/net.test.js` | **parcial:** no se probó con tres pestañas reales ni entre dispositivos (PeerJS) |
| §2.8 | CDP solo teclado y solo toques; contraste calculado | sin desbordes; contraste AA |

**No se midió** SC-001 (una persona que no conoce el juego empieza en < 30 s): requiere a una persona real. Desde Inicio son dos toques («Jugar contra bots» → «Empezar») con valores por omisión.
