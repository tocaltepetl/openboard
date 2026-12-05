# Contract: formatos guardados y compartidos

Todo formato lleva versión. Todo lo que llega de fuera pasa por un decodificador estricto que
**nunca lanza**: devuelve `{ok:false, error}`, la interfaz muestra un toast y la partida propia
queda intacta (principio V).

## 1. URL (FR-014)

```text
index.html#v=1&s=K7QW3M&m=bots&b=enh&n=1&t=0&i=30&p=off
```

| Clave | Significado | Valores |
|---|---|---|
| `v` | versión del formato | `1` |
| `s` | semilla | 6 símbolos del alfabeto |
| `m` | modo | `solo`, `bots`, `local` (en línea no se comparte por URL; se usa el código de sala) |
| `b` | bots, una letra por bot | `e` fácil, `n` normal, `h` difícil; 0–3 letras |
| `n` | manos | `1`, `3`, `5` o `o<objetivo>` |
| `t` | segundos por turno | `0` (sin límite), `30`, `60`, `120` |
| `i` | bajada inicial | `0`–`60`, múltiplo de 5 |
| `p` | nivel de pista máximo | `off`, `basic`, `full` |

- Solo lleva semilla y configuración: nunca atriles, mesa ni jugadas.
- Claves desconocidas se ignoran; un valor fuera de rango usa el valor por omisión y avisa.
  Semilla inválida ⇒ «El enlace no es válido; se abrió tu partida».
- Abrir un enlace con otra semilla pregunta «¿Empezar partida nueva con K7QW3M?» y usa la ranura
  `escalera-ajena-v1`, sin tocar `escalera-partida-v1` (principio IV).

## 2. Partida `.json` y `localStorage["escalera-partida-v1"]`

```json
{
  "format": "escalera-partida",
  "v": 1,
  "seed": "K7QW3M",
  "config": {
    "mode": "bots",
    "seats": [
      { "name": "Ana", "kind": "human", "aiLevel": null, "hintLevel": "off", "mark": 0 },
      { "name": "Bot 1", "kind": "ai", "aiLevel": "hard", "hintLevel": "off", "mark": 1 }
    ],
    "hands": 1,
    "turnSeconds": null,
    "initialMeld": 30,
    "hintLevel": "off"
  },
  "actions": [
    { "type": "play", "seat": 0, "table": [[0, 26, 52]] },
    { "type": "draw", "seat": 1 }
  ]
}
```

`decodeSave(text)`:

1. `JSON.parse` dentro de `try`; tamaño ≤ 1 MB; `format === "escalera-partida"`.
2. `migrate`: aplica `migrations[v]` hasta `FORMAT_VERSION`. `v` mayor ⇒ `version-futura`.
3. `parseSeed`, `parseConfig`, `actions` arreglo de ≤ 5 000 objetos.
4. `newGame` y `apply` de cada acción. Si la acción `k` falla ⇒ `{ok:false, error:"accion-invalida",
   partial: {actions: actions.slice(0,k)}}`; la interfaz ofrece abrir la partida hasta ahí.

En línea, el anfitrión guarda este mismo formato; los invitados guardan solo la última vista
(no pueden reconstruir la partida).

## 3. Marcas de solitario `escalera-marcas-v1`

```json
{ "v": 1, "marks": { "K7QW3M/30/off": { "draws": 7, "ms": 312000, "rackPoints": 0, "hints": 0 } } }
```

Clave: `<semilla>/<bajada inicial>/<nivel de pista más alto usado>`; solo se comparan retos con la misma bajada inicial. Mejor marca: menos `rackPoints` (0 si vació
el atril), luego menos `draws`, luego menos `ms` (FR-017).

## 4. Sala del anfitrión `escalera-sala-v1`

```json
{ "v": 1, "code": "QX7P", "hintMax": "basic", "savedAt": 1764892800000,
  "seats": [ { "token": "…", "name": "Luis" } ] }
```

Se borra al terminar la partida o al cerrar la sala a propósito. Si `savedAt` tiene más de
5 minutos, la interfaz ya no ofrece reanudar con invitados, solo abrir la partida en local.

## 5. Preferencias y token

- `escalera-prefs-v1`: `{v:1, theme:"auto"|"light"|"dark", rackSort:"color"|"number"|null, name}`.
- `escalera-token-v1`: 24 caracteres `[A-Za-z0-9]` de `crypto.getRandomValues`
  (`sessionStorage` con `?net=local` para probar varias pestañas).

## Migraciones

Cada formato versionado (partida, marcas, sala y prefs) tiene su propio objeto `migrations`
`{1: fn}`, vacío en la versión 1, y se lee y escribe solo con las funciones `encode*`/`decode*`
de `core.js` (contracts/core-api.md «Formatos»), para que su ida y vuelta se pruebe en Node. Cada cambio de formato agrega su
función y un archivo en `tests/fixtures/` con un guardado de la versión anterior que debe seguir
abriendo.
