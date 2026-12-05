# Contract: protocolo en línea (proto 1)

Estrella: el **anfitrión** (asiento 0) tiene el `Game` verdadero; los **invitados** solo mandan
intenciones. El transporte (PeerJS, sala de claude.ai o `BroadcastChannel`) es intercambiable
detrás de la interfaz `net` de Rebote: `emit(topic, data)`, `on(topic, fn)`, `peers()`,
`onPeers(fn)`, `leave()`.

Id de sala en PeerJS: `escalera-v1-<CÓDIGO>`, con 4 símbolos de `SEED_ALPHABET`.

## Mensajes

Objetos JSON `{t, proto: 1, ...}`, ≤ 64 KB. `proto` distinto ⇒ `{t:"error", code:"proto"}` y se
ignora.

### Invitado → anfitrión

| `t` | Campos | Efecto |
|---|---|---|
| `hello` | `name` (1–20), `token` (24 `[A-Za-z0-9]`), `version`, `hintLevel` (`off`/`basic`/`full`; el anfitrión lo limita a `hintMax`) | Token conocido ⇒ recupera su puesto y su mano. Si no, ocupa un puesto libre en el lobby; con la partida empezada y sin puesto reservado ⇒ espectador. |
| `intent` | `seq` (int creciente), `action` (`play`, `draw` o `useHint`, **sin** `seat`) | El anfitrión pone `seat` = puesto del remitente, valida y aplica. |
| `ping` | — | Mantiene `lastSeen`. |
| `bye` | — | Se va a propósito; su puesto sigue reservado para su token. |

### Anfitrión → invitado

| `t` | Campos | Notas |
|---|---|---|
| `welcome` | `seat` (o `null`), `room`, `players` | |
| `lobby` | `players` (`name`, `connected`, `bot`), `config` (con `hintLevel` máximo) | Antes de empezar. |
| `state` | `rev` (int creciente), `view` (`view(state, seat)`), `last` (eventos públicos nuevos), `turnEndsAt` (ms relativos) | Al cambiar (≤ 5/s) y cada 5 s como latido. Nunca incluye `pool` ni `seed` hasta `gameOver`. |
| `reject` | `seq`, `code`, `combo?` | Mismo error que `validate`; el invitado lo muestra y su borrador sigue ahí. |
| `presence` | `seats: [{name, connected}]` | |
| `paused` | `until` (ms relativos) | Solo lo manda un anfitrión que se va de forma ordenada (p. ej. recarga); si se cae, los invitados lo deducen por silencio. |
| `resumed` | — | Tras reanudar; le sigue un `state` completo. |
| `closed` | `reason` | El anfitrión terminó la sala a propósito. |
| `error` | `code` | `proto`, `full`, `bad-message`, `hint-not-allowed`. |

## Validación en el anfitrión (cada mensaje)

1. Objeto con `t` conocido, `proto === 1`, ≤ 64 KB, campos con tipos y rangos de la tabla.
2. Remitente asociado a un puesto (tras `hello`).
3. `action.type` ∈ {`play`, `draw`, `useHint`} (`timeout` y `nextHand` solo los emite el anfitrión).
4. `useHint.level` ≤ nivel máximo de la sala, si no ⇒ `error hint-not-allowed`.
5. `validate(state, {...action, seat})` debe dar `null`, si no ⇒ `reject`.
6. Si algo falla, el estado no cambia para nadie.

## Información oculta

- Cada invitado recibe solo la vista de **su** puesto: su atril y lo público (mesa, conteos,
  quién hizo la bajada inicial, puntajes, pistas usadas).
- Los eventos `last` de robos ajenos solo dicen «robó una ficha».
- Las pistas se calculan en el dispositivo del invitado con su vista; el anfitrión solo registra
  `useHint`.

## Tiempos, desconexión y pausa

- **Latido**: el invitado manda `ping` cada 3 s; el anfitrión lo marca desconectado tras 10 s.
- **Invitado desconectado** (FR-020): su puesto queda reservado para su token. Si es su turno, el
  anfitrión espera `turnSeconds` (o 30 s si no hay límite) y aplica `timeout` (roba una ficha).
  Al volver con su token recibe `welcome` y un `state` completo (SC-007: < 10 s).
- **Anfitrión desconectado** (FR-030):
  1. Un invitado sin mensajes del anfitrión durante 10 s pasa a **pausa**: muestra «Partida en
     pausa: esperando al anfitrión» con cuenta regresiva de 5 minutos desde el último mensaje, y
     reintenta conectar a la sala cada 3 s con su token.
  2. El anfitrión, al reabrir el juego con `escalera-sala-v1` vigente, ve «Reanudar sala QX7P»;
     al aceptar, recupera el mismo id de sala, carga la partida desde su guardado, reinicia el
     tiempo del turno en curso y manda `resumed` + `state` a quien se reconecte.
  3. Si la cuenta llega a 0, el invitado muestra «La partida terminó: el anfitrión no volvió» y
     guarda la última vista.
  4. El papel de anfitrión no pasa a otro jugador.
- **Cierre a propósito**: el anfitrión confirma «Terminar sala» ⇒ `closed` a todos y borra
  `escalera-sala-v1`.

## Seguridad

- Nada recibido se interpreta como HTML; los nombres se muestran con `textContent`.
- El asiento de una intención lo pone el anfitrión, nunca el mensaje.
