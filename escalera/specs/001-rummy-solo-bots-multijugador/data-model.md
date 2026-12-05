# Data Model: Escalera (001-rummy-solo-bots-multijugador)

Todo el estado es JSON plano (objetos, arreglos, enteros y cadenas), copiable y serializable. Las
decisiones de fondo están en [research.md](./research.md); las firmas en
[contracts/core-api.md](./contracts/core-api.md).

## Ficha (`TileId`)

Entero `0…105` (R1).

| Campo derivado | Regla |
|---|---|
| `color` | `floor(id / 26)` → `0…3` (solo si `id < 104`) |
| `number` | `floor((id % 26) / 2) + 1` → `1…13` |
| `copy` | `id % 2` |
| `joker` | `id === 104 \|\| id === 105` |
| `points` (en el atril al final) | su número; comodín = 30 |

Invariante global: en todo momento la unión de `table`, todos los `racks` y `pool` es exactamente
`{0…105}`, sin repeticiones.

## Combinación (`Combo`)

Arreglo ordenado de `TileId` (R2). Válida si `classify(combo) !== null`.

| Tipo | Largo | Reglas |
|---|---|---|
| `group` | 3–4 | no comodines: mismo número, colores distintos |
| `run` | 3–13 | no comodines: mismo color; en orden, valores consecutivos dentro de `1…13`; los comodines ocupan los huecos según su posición |

`classify` devuelve `{kind, values: [número que vale cada posición], points: suma de values}`. Con
una sola ficha no comodín se prueba primero `run` y luego `group`.

## Configuración (`Config`)

| Campo | Tipo | Valores | Por omisión |
|---|---|---|---|
| `mode` | enum | `solo`, `bots`, `local`, `online` | — |
| `seats` | `[Seat]` | 1 en `solo`; 2–4 en los demás | — |
| `hands` | enum | `1`, `3`, `5` o `{target: int 50–1000}` | `1` |
| `turnSeconds` | int \| null | `null`, `30`, `60`, `120` | `null` |
| `initialMeld` | int | `0`–`60`, múltiplo de 5 | `30` |
| `hintLevel` | enum | `off`, `basic`, `full` (máximo permitido en la partida) | `off` |

Validación: `bots` lleva exactamente 1 persona (`human`) y 1–3 `ai`; `local` 2–4 `human` y bots
hasta 4 asientos; `online` el asiento 0 es el anfitrión (`human`), los demás `remote` o `ai`.

## Asiento (`Seat`)

| Campo | Tipo | Reglas |
|---|---|---|
| `name` | string | 1–20 caracteres, se muestra con `textContent` |
| `kind` | enum | `human`, `ai`, `remote` |
| `aiLevel` | enum \| null | `easy`, `normal`, `hard` si `kind === "ai"` |
| `hintLevel` | enum | `off`/`basic`/`full`, ≤ `config.hintLevel` (por persona, FR-028) |
| `mark` | int | `0…3`, color y letra del jugador (distintos entre asientos) |

## Estado de la partida (`Game`)

| Campo | Tipo | Notas |
|---|---|---|
| `v` | int | versión del modelo (1) |
| `seed` | string | 6 caracteres del alfabeto |
| `config` | `Config` | inmutable durante la partida |
| `hand` | int | número de mano, desde 1 |
| `phase` | enum | `play`, `handOver`, `gameOver` |
| `turn` | int | asiento en turno |
| `turnCount` | int | turnos jugados en la mano (para el flujo de la IA) |
| `table` | `[Combo]` | mesa actual |
| `racks` | `[[TileId]]` | atril de cada asiento (orden sin significado) |
| `pool` | `[TileId]` | pozo; se roba `pool[0]` |
| `melded` | `[bool]` | si cada asiento ya hizo la bajada inicial |
| `passStreak` | int | turnos seguidos sin bajar con el pozo vacío |
| `scores` | `[int]` | puntaje acumulado de la partida |
| `handResults` | `[HandResult]` | una por mano terminada |
| `hintsUsed` | `[{basic:int, full:int}]` | por asiento, en la mano actual |
| `draws` | `[int]` | robos por asiento en la mano (marca de solitario) |
| `log` | `[Event]` | eventos públicos de la mano |

### Resultado de mano (`HandResult`)

`{hand, reason: "out"|"blocked", winners: [seat], rackPoints: [int], delta: [int], hintsUsed,
draws}`. `delta` sigue FR-009: `out` → perdedores `−rackPoints`, ganador `+Σ`; `blocked` →
perdedores `−(rackPoints − mínimo)`, cada ganador `+Σ` de esas diferencias.

### Vista redactada (`View`, R8)

Igual que `Game` pero sin `pool` (solo `poolCount`), sin `seed` mientras `phase !== "gameOver"`,
con `racks` reemplazado por `rack` (el del asiento) y `rackCounts`, y con `log` sin las fichas
robadas por otros. `view(state, null)` es la de espectador (sin ningún atril).

## Transiciones

```text
newGame ──► play (mano 1, reparto desde fnv(seed+"/mano/1"))
play ──play válida──► play (turno siguiente)
     ──play que vacía el atril──► handOver (reason "out")
     ──draw/timeout con pozo > 0──► play (roba pool[0], turno siguiente)
     ──draw/timeout con pozo = 0──► play (passStreak+1) │ handOver si passStreak = nº asientos
handOver ──nextHand (quedan manos y nadie llegó al objetivo)──► play (mano+1, rota inicial)
         ──(última mano u objetivo alcanzado)──► gameOver
```

En `solo` (un asiento) la mano termina con `out` o cuando el pozo está vacío y el jugador pasa;
el resultado guarda `draws`, `rackPoints` y `hintsUsed`, y la interfaz añade el tiempo.

## Reglas de validación de `play` (resumen; detalle en el contrato)

1. `phase === "play"` y `seat === turn`.
2. `multiset(table nueva) = multiset(table) ∪ S` con `S ⊆ racks[seat]`, `|S| ≥ 1`.
3. Toda combinación de la mesa nueva es válida.
4. Si `!melded[seat]`: cada combinación de la mesa anterior aparece igual en la nueva, las
   combinaciones nuevas solo tienen fichas de `S`, y `Σ points ≥ config.initialMeld`.

## Datos guardados

| Clave / archivo | Contenido |
|---|---|
| `escalera-partida-v1` | partida propia: `{format, v, seed, config, actions}` |
| `escalera-ajena-v1` | partida abierta desde el enlace de otra persona |
| `escalera-marcas-v1` | `{ "<semilla>/<initialMeld>/<off\|basic\|full>": {draws, ms, rackPoints, hints} }` |
| `escalera-prefs-v1` | tema, orden del atril, último nombre |
| `escalera-token-v1` | token de puesto para reconectar como invitado |
| `escalera-sala-v1` | anfitrión: `{code, tokens, hintMax, savedAt}` para reanudar (FR-030) |
| `.json` | mismo formato que `escalera-partida-v1` |

## Entidades fuera del núcleo

- **Sala** (red, en la interfaz): código, anfitrión, puestos `{token, name, connected}`, nivel
  máximo de pista, estado `lobby | playing | paused | closed`.
- **Pista** (salida del motor de búsqueda): `{table: [Combo], placed: [TileId], level}`. No es
  estado: solo se guarda la acción `useHint`.
