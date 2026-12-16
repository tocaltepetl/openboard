# Contract: protocolo en línea (proto 1)

Topología en estrella: el **anfitrión** tiene el `Game` verdadero y los **invitados** solo mandan
intenciones. El transporte (PeerJS, sala de claude.ai o `BroadcastChannel`) es intercambiable
detrás de la interfaz `net` de Rebote: `emit(topic, data)`, `on(topic, fn)`, `peers()`,
`onPeers(fn)` y `leave()`.

Id de sala en PeerJS: `comarca-v1-<CÓDIGO>`, donde el código tiene 4 símbolos de
`SEED_ALPHABET`.

## Mensajes

Todos son objetos JSON con `{ t, proto: 1, ... }`. Tamaño máximo aceptado: 64 KB. Lo que tenga un
`proto` distinto se contesta con `{t:"error", code:"proto"}` y se ignora.

### Invitado → anfitrión

| `t` | Campos | Efecto |
|---|---|---|
| `hello` | `name` (1–20), `token` (16 a 32 caracteres `[A-Za-z0-9]`), `version` (versión del juego), `letter` y `color` (preferencias opcionales: el anfitrión las respeta si están libres; si no, asigna la siguiente letra libre del nombre y el primer color libre) | Si el `token` coincide con un puesto, se reconecta. Si no, ocupa un puesto libre en el lobby. Si la partida ya empezó y no hay puesto, entra como espectador. |
| `intent` | `seq` (int, crece), `action` (Action del núcleo, **sin** `seat`) | El anfitrión pone `seat` = el puesto de quien envía (nunca lo toma del mensaje), valida con `validate` y aplica. Si es inválida, contesta `reject`. |
| `ping` | — | Mantiene `lastSeen`. |
| `chat` | `text` (1–200 caracteres; se quitan los de control y se juntan los espacios) | El anfitrión lo reparte a toda la sala como `chat` con el nombre del puesto de quien lo mandó (nunca lo toma del mensaje). Máximo 5 mensajes cada 10 s por conexión; lo demás se descarta. |
| `bye` | — | Marca desconectado. A mitad de partida, un bot sigue por ese puesto y el puesto queda libre para quien entre. |

### Anfitrión → invitado

| `t` | Campos | Notas |
|---|---|---|
| `welcome` | `seat` (o `null` para espectador), `room`, `players` (lista pública) | |
| `lobby` | `players` (`name`, `connected`, `bot`, `letter`, `color`), `config` | Antes de empezar. `config.first`: puesto que coloca primero, o `-1` si se sortea. `bot: true` marca un puesto que juega la IA en el navegador del anfitrión. |
| `state` | `rev` (int, crece), `view` (`view(state, seat)`), `last` (eventos nuevos redactados) | Solo cuando cambia, agrupado a ≤ 5/s, y además cada 5 s como latido. El invitado descarta `rev` ≤ el último recibido. **No** incluye la semilla ni `rng` hasta `ended`. |
| `reject` | `seq`, `code` (ErrorCode) | El invitado muestra un toast. Su vista no cambia. |
| `presence` | `seats: [{connected, name}]` | |
| `closed` | `reason` | El anfitrión cerró la sala. El invitado muestra un aviso y guarda la última vista en local. |
| `error` | `code` | `proto`, `full`, `bad-message`. |
| `chat` | `id` (int, crece), `from` (nombre del puesto, 1–20), `seat` (o `null` para espectador), `text` | A todos, también a quien lo mandó (así todos ven el mismo orden). Los del anfitrión salen con `seat: 0`. Una versión anterior lo ignora sin romperse. Los mensajes viven solo en memoria: no se guardan ni pasan por un servidor nuestro. |

## Validación en el anfitrión (cada mensaje)

1. Que sea un objeto con `t` conocido, `proto === 1`, tamaño ≤ 64 KB y campos de los tipos y
   rangos de la tabla.
2. Que el remitente esté asociado a un puesto (por id de conexión, tras `hello`).
3. `intent.action.type` debe estar en la lista de acciones del núcleo, sin las acciones que solo emite el
   anfitrión (`timeoutSkip`, `setSeatKind`).
4. `validate(state, {...action, seat})` debe dar `null`.
5. Si cualquier paso falla, se ignora (y se contesta `reject`/`error`) y el estado no cambia.

## Tiempos y reconexión

- El invitado manda `ping` cada 3 s y cuenta como desconectado tras 10 s sin mensajes.
- Si un puesto sigue desconectado 20 s (10 s sin señal + 20 s), el anfitrión aplica
  `setSeatKind{target, kind:'ai'}`: un bot juega por él y el puesto queda **reservado** para su
  `token`. Al volver con el mismo `token`, el anfitrión aplica `setSeatKind{kind:'remote'}` y la
  persona sigue donde iba.
- Quien entra a mitad de partida sin puesto toma el primer puesto de bot **no reservado** (bots de
  la sala o de quien salió con `bye`), con su nombre (`setSeatKind{kind:'remote', name}`). Si no
  hay, entra como espectador; desde el menú puede pedir de nuevo un puesto («Jugar en el lugar de
  un bot»), que reenvía `hello`.
- Modo anterior, usado por la prueba de humo en red (`awayMode: 'skip'`): si el puesto **en turno**
  sigue desconectado 60 s, el anfitrión aplica `timeoutSkip{target}`, que termina el turno. Si ese puesto debe **descartar**, descarta
  automáticamente de forma determinista (de los recursos de los que más tiene, sin consumir
  `rng`). Si tiene una **oferta** pendiente, cuenta como rechazo.
- Al reconectar con el mismo `token`, recibe `welcome` y un `state` completo de inmediato
  (SC-007: < 10 s).
- Si se va el anfitrión, cada invitado conserva la última vista. No hay migración de anfitrión
  (fuera de alcance), pero el anfitrión puede volver a abrir la sala con la misma partida
  guardada y los invitados se reconectan con su token.

## Seguridad

- Nunca se ejecuta ni se interpreta como HTML nada de lo recibido. Los nombres y los mensajes del
  chat se muestran con `textContent`.
- Cada vista que recibe un invitado es la de **su** puesto. Las manos ajenas solo van como conteo.
