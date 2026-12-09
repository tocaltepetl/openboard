# Quickstart: validar Comarca de principio a fin

Esta guía sirve para comprobar que la función está completa. No contiene la implementación. Los
detalles están en [contracts/](./contracts/) y [data-model.md](./data-model.md).

## Requisitos

- Node ≥ 20 (`node --version`).
- Un `chromium` en el `PATH` para la prueba de humo (en este equipo: `~/.local/bin/chromium`).
- Un navegador cualquiera para las pruebas manuales. Para el modo en línea entre equipos hace
  falta red (PeerJS por CDN). Para probarlo en un solo equipo se usa `?net=local`.

## 1. Comprobaciones automáticas (antes de cada commit)

```bash
node --check core.js
node --test                 # reglas, formatos, datos malos, IA
bash tests/smoke.sh                # humo en Chromium sin interfaz
```

Resultado esperado:

| Prueba | Valida |
|---|---|
| `geometry`, `board` | 19/54/72, 9 puertos, distribución FR-001/002, sin 6/8 juntos, misma semilla → mismo tablero (SC-006) |
| `setup` | serpiente 1→N→1, cobro del 2.º poblado (US1-1) |
| `turn` | producción y bandoleros (US1-2), 7 con descarte y robo (US1-3), banco escaso |
| `build` | costos FR-008, distancia y conexión FR-009, límites FR-010, `missing` (US1-4) |
| `trade` | US2-1/2/3, puertos 3:1/2:1, solo en turno |
| `cards` | mazo de 25, una por turno, no la recién comprada, cartas de punto ocultas |
| `scoring` | camino más largo con cortes y empates, mayor guardia, victoria con desglose (US1-5) |
| `undo` | deshacer permitido o bloqueado según `ACTION_REVEALS` (US1-6) |
| `view` | manos ajenas solo como conteo, mazo y `rng` ocultos (US5-4) |
| `formats`, `badinput` | ida y vuelta de URL, `.json` y tableros. Datos truncados o manipulados no rompen nada (FR-029) |
| `ai` | 1 000 partidas IA contra IA: todas con ganador, 0 jugadas ilegales y la misma semilla da el mismo registro (SC-003, US3-3). Tarda < 2 min. |
| `smoke.sh` | `data-humo="ok"` y `data-errores="0"` |
| `debug` | `applyUnchecked` salta las reglas sin tocar `apply`; los dados elegidos solo valen al forzar |

Con `grep -n "Math.random" core.js` no debe aparecer nada (principio III).

### Modo debug

Abre `index.html?debug=1` y empieza o retoma una partida de este dispositivo (no funciona en línea). Aparece el botón 🐞 en el tablero (o la tecla <kbd>F2</kbd>). Desde ahí puedes:

- forzar jugadas inválidas: los botones apagados funcionan, cualquier sitio del tablero vale y se ignoran turno, fase y costo;
- actuar como cualquier jugador;
- elegir la próxima tirada (por ejemplo, un 7);
- cambiar a mano los recursos de cualquier jugador, darle cartas de gremio o dejarlo sin piezas;
- cambiar el turno y la fase.

En cuanto se fuerza o se toca algo, la partida deja de guardarse, así la partida guardada no se rompe. «Salir del modo debug» recarga la página sin `?debug=1`.

## 2. Escenarios manuales

Se abre `index.html` con doble clic (`file://`) y se repite desde un servidor estático
(`python3 -m http.server`) para el modo en línea con PeerJS.

1. **Partida en una pantalla (US1, SC-001/002/005)**: en un celular o con DevTools a 360×740,
   se empieza «Varios en una pantalla» con 3 jugadores. Se completa la colocación y se juega
   hasta que alguien gane. Hay que comprobar que: la mano se oculta al pasar el turno (FR-019);
   se ven el turno, la fase, los puntos públicos, las cartas por jugador, los dados y el registro
   (FR-020); el botón de ciudad sin recursos dice qué falta; Z deshace un camino antes de tirar
   y no deshace tras tirar; y al final aparece el desglose de puntos de todos.
2. **Solo teclado (SC-005)**: se juega una ronda completa sin ratón (Tab, flechas, Enter, D, F
   y Z) con el foco siempre visible.
3. **Comercio (US2)**: se ofrece «2 madera por 1 piedra» a todos, un rival contraoferta, se
   confirma y los recursos cambian. Un jugador con un puerto 2:1 cambia con el banco a 2:1.
4. **Contra la computadora (US3, SC-004)**: 1 humano y 3 IA en nivel Normal. Cada turno de la IA
   dura ≤ 2 s y en el registro se ve qué hizo. Una oferta a la IA se acepta o se rechaza.
5. **Repetir y compartir (US4, SC-006)**: se copia el enlace (`#v=1&s=…`) y se abre en otro
   navegador, donde sale el mismo tablero. Con la misma semilla y las mismas jugadas salen los
   mismos dados. Se recarga a mitad de partida y sigue igual. Se abre un enlace ajeno, se acepta
   y la partida propia sigue en su ranura. Se guarda la partida como `.json`, se abre en otro
   navegador y queda idéntica.
6. **Datos malos (FR-029)**: se abre `#v=1&s=0OO1IL`, `#v=9&s=K7PQ3M` y un `.json` editado a
   mano con 20 piedras de más. En cada caso sale un toast y la partida actual queda intacta.
7. **En línea (US5, SC-007)**: con `?net=local` en tres pestañas, o con tres dispositivos y
   PeerJS, el anfitrión crea la sala, los invitados entran con el código (o con el enlace «Copiar enlace de la sala», `?sala=CÓDIGO`, que abre la sala con el código ya puesto) y aparecen en la lista.
   Se juega. Desde la consola de un invitado se manda una `intent` fuera de turno: se rechaza y
   el estado no cambia. Se cierra la pestaña de un invitado y se vuelve a abrir: recupera su
   puesto y su mano en < 10 s. Si se deja desconectado en su turno, se salta a los 60 s. Cuando
   el anfitrión cierra, todos ven el aviso.
8. **Diseñar (US6)**: en «Diseñar» se cambian casillas, números y puertos. Se ponen dos 8 juntos
   y al jugar sale un aviso (sin bloquear). Se exporta el tablero y se importa en otro navegador
   igual.
9. **Accesibilidad y tema**: se alterna el tema claro y oscuro. Con `prefers-reduced-motion` no
   hay animaciones. Los jugadores se distinguen en escala de grises (letra y forma). Los botones
   de solo icono tienen `aria-label`.
