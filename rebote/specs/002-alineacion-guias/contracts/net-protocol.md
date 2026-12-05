# Contrato: protocolo en línea (versión 2)

El anfitrión tiene el estado verdadero y lo reparte; los invitados solo mandan intenciones. Todos
los mensajes llevan `proto: 2` (`C.PROTO`). El transporte (PeerJS, sala de claude.ai,
`BroadcastChannel` o el de memoria de la prueba de humo) entrega mensajes `{ topic, data, peer }`.

## Del anfitrión a los invitados

| Tema | `data` | Cuándo |
|------|--------|--------|
| `board` | `{ proto, n, board: { walls, targets, blocked, mirrors } }` | Al empezar la partida y cuando entra alguien. |
| `state` | `{ proto, seq, now, game }` | Después de cada cambio (agrupado cada 120 ms como mucho) y cada 3 s. |
| `state` | `{ proto, lobby: true }` | Sin partida. |
| `state` | `{ proto, closed: true }` | El anfitrión cerró la sala. |

`game` es `C.netView(estado)`: el estado del núcleo sin `board`, y si el anfitrión está explorando o
repitiendo la solución, con los robots donde quedó la partida. `now` es el reloj del anfitrión al
enviar; el invitado suma `suReloj − now` a los tiempos (`roundAt`, `stepAt`, `timerEnd`, `bids[].t`).

El invitado pasa cada `state` por `C.parseHostState(data, tableroPlano, Date.now())`:

- `{ ok: true, game }`: estado reconstruido campo por campo (índices de jugador, casillas dentro
  del tablero, apuestas de 1 a 99, códigos conocidos, textos recortados).
- `{ ok: true, lobby }` / `{ ok: true, closed }`.
- `{ ok: false, code: 'proto' }`: otra versión. La interfaz muestra, una vez por conexión y sin
  taparlo después: «El anfitrión tiene otra versión de Rebote. Recarguen la página los dos para
  jugar juntos.» No se dibuja ninguna partida.
- `{ ok: false, code: 'bad-message' }`: se ignora (por ejemplo, si el tablero aún no llegó).

Nunca lanza.

## De los invitados al anfitrión

| Tema | `data` | Acción del núcleo |
|------|--------|-------------------|
| `bid` | `{ proto, n }` | `{ type: 'bid', n, by }` |
| `act` | `{ proto, a: 'move', robot, dir }` | `{ type: 'move', robot, dir, by }` |
| `act` | `{ proto, a: 'undo' }` | `{ type: 'undo', by }` |
| `act` | `{ proto, a: 'fail' }` | `{ type: 'fail', reason: 'gaveUp', by }` |

El anfitrión pasa `data` por `C.parseIntent(tema, data)`; si vale, agrega `by` (el lugar del
jugador con esa conexión) y la aplica con `C.apply`, que revisa fase, turno y apuesta. Lo que no
vale se ignora sin cambiar nada. Un mensaje sin `proto` o con otro produce, una vez, el aviso
«Alguien en la sala tiene otra versión de Rebote: que recargue la página.»

## Presencia

Cada conexión publica `{ name, role: 'host' | 'client', code }`. El anfitrión:

- al cambiar los presentes aplica `{ type: 'seat', present }`: quien vuelve con otra conexión y el
  mismo nombre recupera su lugar y sus fichas; quien llega nuevo se suma (hasta 6);
- si quien demuestra ya no está, aplica `{ type: 'fail', reason: 'disconnected' }`;
- al empezar la demostración o pasar el turno, agrega `present` para que el núcleo salte a quien no
  está (`absent`).

## Compatibilidad

La versión 1 no llevaba `proto`. Un invitado de la versión 2 recibe el aviso de otra versión al
entrar a una sala de la versión 1. Un invitado de la versión 1 no entiende el estado nuevo y ve la
sala sin partida; el anfitrión de la versión 2 sí avisa. El prefijo de sala de PeerJS (`rebote-v1-`)
no cambia, para que ese aviso pueda llegar.
