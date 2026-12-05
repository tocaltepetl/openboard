# Research: Escalera (001-rummy-solo-bots-multijugador)

Decisiones técnicas que resuelven los puntos abiertos del plan. Formato: Decisión / Razón /
Alternativas. Donde aplica, se reutiliza lo ya probado en `../comarca` (Comarca) y `../rebote`
(Rebote) para que los juegos de la familia compartan piezas.

## R1. Representación de las fichas

- **Decisión**: cada ficha física tiene un id entero estable `0…105`. Para `id < 104`:
  `color = floor(id / 26)`, `número = floor((id % 26) / 2) + 1` y `copia = id % 2`. Los ids `104` y `105` son los comodines. El núcleo
  exporta `tileColor(id)`, `tileNumber(id)` e `isJoker(id)`. Los colores son índices `0…3`; su
  color en pantalla y su símbolo (●, ▲, ■, ◆) viven en la interfaz.
- **Razón**: con ids únicos se puede comprobar que ninguna ficha se duplica ni desaparece entre la
  mesa, los atriles y el pozo (validación trivial: el conjunto de los tres es exactamente
  `0…105`). Los formatos guardan enteros pequeños.
- **Alternativas**: fichas como `{color, número}` sin id (no se puede seguir una ficha concreta ni
  detectar duplicados al validar) o cadenas como `"R7a"` (más pesadas y con más formas de
  escribirse mal).

## R2. Combinaciones y comodines

- **Decisión**: una combinación es un **arreglo ordenado de ids**. El orden es el que el jugador
  dejó en la mesa y define la posición de cada comodín. `classify(ids)` devuelve
  `{kind:"group"|"run", values:[n…], points}` o `null`:
  - **Grupo**: 3 o 4 fichas; todas las no comodín con el mismo número y colores distintos.
  - **Escalera**: 3 a 13 fichas; las no comodín del mismo color y, leídas en orden, cada una vale
    la anterior + 1, con los comodines ocupando los números que faltan; todos los valores en
    `1…13` (el 1 solo antes del 2).
  - **Ambigüedad** (solo cuando hay una ficha no comodín, p. ej. `[★, ★, 5]`): se interpreta como
    escalera si es válida en ese orden; si no, como grupo. Así el valor de un comodín para la
    bajada inicial y la puntuación es siempre único y determinista.
- **Razón**: el valor del comodín (FR-004) y la validez dependen de su posición; guardar el orden
  lo resuelve sin campos extra. Como las fichas de la mesa nunca vuelven a un atril (supuesto de
  la spec), la regla «el comodín liberado se usa en el mismo turno» se cumple sola.
- **Alternativas**: guardar explícitamente qué representa cada comodín (dato redundante que hay
  que validar contra el resto) o dejar que la interfaz pregunte al jugador en cada caso ambiguo
  (más pasos y más pantallas).

## R3. Azar y semilla

- **Decisión**: FNV-1a (texto → 32 bits) + mulberry32, igual que Comarca y Rebote. Alfabeto
  `23456789ABCDEFGHJKMNPQRSTUVWXYZ` (31 símbolos, sin 0/O/1/I/L), 6 caracteres. Flujos:
  - Mano `k` (1, 2, …): `fnv(semilla + "/mano/" + k)` baraja las 106 fichas con Fisher–Yates; de
    ahí salen los atriles (14 cada uno, repartidos en orden de asiento), el pozo y el jugador
    inicial de la mano 1. Las manos siguientes rotan el jugador inicial.
  - El pozo es un arreglo con orden fijo; robar toma el siguiente. No hace falta guardar estado
    del generador durante la mano: todo el azar se consume al repartir.
  - IA: `fnv(semilla + "/ia/" + mano + "/" + turno + "/" + asiento)` para desempates; nunca toca
    el reparto.
  - Las semillas nuevas en la UI salen de `crypto.getRandomValues` (fuera del núcleo).
- **Razón**: la misma semilla y configuración dan el mismo reparto y la misma secuencia de robos
  (FR-013, SC-005), incluso en solitario, donde la marca se compara por semilla.
- **Alternativas**: un solo flujo para toda la partida (la mano 2 dependería de cuántas veces se
  robó en la mano 1, lo que hace difícil repetir una mano suelta) o barajar al robar (más
  estado sin ventaja).

## R4. Modelo de turno y acciones (sin pistas en el núcleo)

- **Decisión**: el turno es **un borrador en la interfaz y una sola acción en el núcleo**.
  Mientras el jugador mueve fichas, la interfaz mantiene un borrador local de la mesa y el atril;
  el núcleo no se consulta. Al confirmar se envía:
  - `play {seat, table: [[id…]…]}`: la mesa completa propuesta tras el turno.
  - `draw {seat}`: no baja nada y roba (o pasa si el pozo está vacío).
  - `timeout {seat}` (solo lo emite el reloj local o el anfitrión): igual que `draw`.
  - `useHint {seat, level}`: registra que se pidió una pista (solo cuenta; ver R7).
  - `nextHand {}`: empieza la mano siguiente cuando la partida tiene varias.

  `validate(state, action)` para `play` comprueba, en este orden: que sea el turno del asiento;
  que las fichas de la mesa nueva sean exactamente las de la mesa anterior más un subconjunto no
  vacío del atril (sin duplicados ni fichas ajenas); que cada combinación sea válida; y, si el
  jugador aún no hizo su bajada inicial, que la mesa anterior aparezca intacta y que las
  combinaciones nuevas, solo con fichas del atril, sumen al menos `config.initialMeld` puntos.
  El error devuelve `{code, combo?}`: el código de la regla y el índice de la combinación que
  falla (FR-007), nada más.
- **Razón**: FR-025 exige que el juego no dé señales antes de confirmar. Con este diseño el núcleo
  **no expone** funciones del tipo «dónde encaja esta ficha» o «jugadas legales»: la interfaz no
  tiene de dónde sacar una pista aunque quisiera. La validación al confirmar es la única
  respuesta. Las búsquedas viven solo en el módulo de IA/pistas (R5) y la interfaz solo lo llama
  si el nivel de pista lo permite. Una acción por turno también deja el registro corto y la red
  simple (una intención por turno).
- **Alternativas**: acciones finas (mover ficha, dividir, unir) validadas una a una (el núcleo
  tendría que aceptar mesas intermedias inválidas y el registro crece mucho) o validar en vivo
  mientras se arrastra (es justo la pista que la spec prohíbe).

## R5. Búsqueda de jugadas: IA y pistas

- **Decisión**: un único motor de búsqueda dentro de `core.js`, que trabaja sobre una **vista**
  (R8) y nunca sobre el estado completo, con dos niveles:
  - **Búsqueda simple** (`searchSimple`): con backtracking sobre el atril (≤ ~40 fichas)
    enumera combinaciones nuevas solo con fichas del atril y agregados a combinaciones de la mesa
    sin moverlas (extremos de escaleras, 4.ª ficha de un grupo, comodín libre en un extremo).
    Devuelve jugadas ordenadas por fichas bajadas y luego por puntos.
  - **Búsqueda completa** (`searchFull`): programación dinámica sobre los números 1…13 (enfoque
    publicado para este género: recorrer los valores llevando, por color, cuántas escaleras hay
    abiertas y de qué largo, 0/1/2/3+, con dos copias por color, más los comodines usados). Las
    fichas de la mesa son obligatorias y las del atril opcionales; se maximiza el número de
    fichas del atril bajadas (desempate: puntos). Al final se reconstruye una partición en
    combinaciones, que es la mesa propuesta. Tiene un **presupuesto de nodos** (no de tiempo)
    para que el resultado sea igual en cualquier dispositivo; si se agota, devuelve la mejor
    solución encontrada (al menos la de `searchSimple`).
  - Antes de la bajada inicial ambas búsquedas usan solo el atril y exigen
    `≥ config.initialMeld` puntos.
- **Uso por dificultad (FR-011)**:
  - **Fácil**: `searchSimple` limitada a combinaciones nuevas del atril; juega la que más fichas
    baja. Con probabilidad baja (del flujo IA) se conforma con una jugada más pequeña.
  - **Normal**: `searchSimple` completa (incluye agregar a la mesa).
  - **Difícil**: `searchFull` más planificación y memoria:
    - **Memoria**: fichas no vistas = todas − mesa − su atril. Estima la probabilidad de que un
      rival tenga una ficha como `atril del rival / no vistas`.
    - **Planificación**: si puede vaciar el atril, lo hace. Si no, compara «bajar ahora» con
      «guardar» (robar y bajar más después) según cuántas fichas tienen los rivales y cuántas
      quedan en el pozo; guarda mientras ningún rival esté cerca de terminar (≤ 5 fichas) y lo
      que bajaría sea poco. Los umbrales se ajustan con la simulación de SC-003.
    - **No dar jugadas fáciles**: entre mesas finales equivalentes, prefiere la que deja menos
      huecos (extremos abiertos y grupos de 3) cuyas fichas sigan sin verse.
- **Uso por nivel de pista (FR-026)**: básico = `searchSimple`; completo = `searchFull` y luego
  `searchSimple` para variar. La pista toma la vista del jugador que la pide y devuelve hasta 5
  jugadas distintas, de más a menos fichas bajadas.
- **Ejecución**: en un Web Worker creado con `Blob` desde `EscaleraCore.source` (patrón de Rebote
  y Comarca); si no hay Worker, en el hilo principal. La interfaz muestra «X está pensando…» con
  botón de cancelar; al cancelar, el bot roba.
- **Razón**: un solo motor sirve a los bots y a las pistas, lo que hace verificable SC-010 con el
  mismo código que SC-002. El presupuesto de nodos mantiene el determinismo (pruebas repetibles)
  y el límite de 3 s (SC-004).
- **Alternativas**: programación lineal entera (necesita un resolvedor externo, contra el
  principio II), búsqueda exhaustiva de particiones (explota con mesas grandes) o MCTS (lento en
  celular y no determinista con límite de tiempo).
- **Riesgo**: el espacio de estados de la búsqueda completa (≈ 10⁴ estados por valor × comodines)
  puede ser lento en un celular viejo. Mitigación: memoización por valor, poda por cota superior,
  el presupuesto de nodos y una prueba de rendimiento en `tests/perf.test.js` con las peores
  mesas conocidas (mesa llena, dos comodines en el atril).

## R6. Deshacer y rehacer (FR-016)

- **Decisión**: deshacer y rehacer existen **solo dentro del borrador del turno**, igual en todos
  los modos (solitario, contra bots, un dispositivo y en línea). Cada movimiento de fichas del
  borrador guarda una instantánea `{table, rack}` en una pila de hasta 300 (funciones puras
  `historyNew`/`historyPush`/`historyUndo`/`historyRedo` en `core.js`); «Regresar mesa» vuelve a
  la primera. Al confirmar (`play`), robar (`draw`) o agotarse el tiempo (`timeout`), la pila se
  descarta: lo confirmado es definitivo y el núcleo no tiene acción de deshacer.
- **Razón**: el borrador solo contiene la mesa pública y el atril propio, así que deshacer nunca
  revela información oculta (constitución, «Deshacer y rehacer»): ni la ficha robada ni las
  fichas que un bot bajó después. Además es la regla más simple de explicar y la misma en línea.
- **Alternativas**: deshacer jugadas confirmadas con una pila que se vacía al robar o cuando un
  bot baja fichas (rechazada: revelaba atriles de bots y no servía en un dispositivo compartido,
  donde cada confirmación pasa a otra persona).

## R7. Guardado, formatos y conteo de pistas

- **Decisión**: igual que Comarca: se guarda **semilla + configuración + registro de acciones**
  (`{format:"escalera-partida", v:1, seed, config, actions:[…]}`) y al abrir se vuelve a jugar
  todo con `validate` + `apply`. `useHint` va en el registro: no cambia la mesa, solo suma al
  contador del asiento, así que el conteo de pistas (FR-029) sobrevive a recargas y archivos.
  Se autoguarda en `localStorage` tras cada acción. Marcas de solitario en
  `escalera-marcas-v1`, con clave `semilla + "/" + nivelDePistaMásAlto`.
- **Razón**: volver a jugar valida por construcción (principio V) y prueba la repetibilidad (III).
  Una partida de 5 manos tiene unas 300 acciones; volver a jugarla tarda < 50 ms.
- **Alternativas**: guardar el estado (hay que validar cada invariante a mano) o contar pistas solo
  en la interfaz (se perderían al recargar).

## R8. Información oculta (FR-018, FR-019)

- **Decisión**: `view(state, seat)` devuelve una copia redactada: atril propio completo, de los
  demás solo cuántas fichas tienen, la mesa, cuántas fichas quedan en el pozo (sin su orden), si
  cada uno ya hizo la bajada inicial, puntajes, pistas usadas, y el registro público (quién bajó
  qué; los robos solo como «robó una ficha»). Se quitan el pozo y la semilla mientras la partida
  no termine. La IA y los invitados en línea **solo reciben vistas**. En un dispositivo, la
  interfaz muestra la vista del asiento activo solo tras la pantalla «Pasa a X» (y vuelve a ella
  al recargar).
- **Razón**: una sola función de redacción, probada en Node, para red, IA y pistas (FR-011 y
  FR-027 exigen usar solo la información del jugador).
- **Alternativas**: que la IA lea el estado completo con disciplina (no se puede probar) o cifrar
  entre pares (innecesario con un anfitrión de confianza).

## R9. Partida en línea y pausa del anfitrión

- **Decisión**: se reutiliza la capa `net` de Rebote/Comarca (`emit/on/peers/leave`) con tres
  transportes: PeerJS 1.5.x por CDN (estrella, id de sala `escalera-v1-<CÓDIGO>`), la capacidad
  `room` de claude.ai si existe, y `BroadcastChannel` con `?net=local` o en `file://`. Código de
  sala de 4 caracteres del alfabeto sin ambiguos. Protocolo `proto: 1`
  ([contracts/net-protocol.md](./contracts/net-protocol.md)).
  - Invitados: `hello` con token de puesto (`localStorage["escalera-token-v1"]`) e `intent` (una
    acción por turno). El anfitrión valida, aplica y manda a cada puesto su vista.
  - **Desconexión de un invitado** (FR-020): su lugar queda reservado para su token; en su turno,
    el anfitrión espera el límite de turno (o 30 s si no hay límite) y aplica `timeout`. No lo
    sustituye un bot.
  - **Desconexión del anfitrión** (FR-030): el anfitrión guarda en su navegador la partida y la
    sala (`escalera-sala-v1`: código, tokens, nivel máximo de pista). Los invitados que no reciben
    nada en 10 s muestran «Partida en pausa» con una cuenta de 5 minutos y reintentan conectar cada
    3 s. Al reabrir el juego, el anfitrión ve «Reanudar sala ABCD», recupera el mismo id de sala y
    los invitados vuelven con su token. El turno en curso reinicia su tiempo. Si la cuenta llega a
    cero, cada invitado muestra que la partida terminó. El papel de anfitrión nunca pasa a otro.
  - El anfitrión decide el nivel máximo de pista; una `useHint` por encima de ese nivel se
    rechaza. Las pistas se calculan en el dispositivo de quien las pide, a partir de su vista.
- **Razón**: probado en los juegos hermanos, sin servidor propio, y cumple la constitución.
- **Alternativas**: migrar el anfitrión (habría que entregar el pozo a otro jugador, descartado
  en la aclaración) o servidor con WebSocket (prohibido por la constitución).

## R10. Interfaz sin pistas y accesible

- **Decisión**:
  - **Mesa en SVG** con `viewBox` en unidades de ficha (1 ficha = 1 × 1,4). Las combinaciones se
    acomodan en filas que se reflujan al ancho; el atril va fijo abajo en dos filas en celular.
  - **Tres formas de mover** (FR-021): arrastrar con puntero (ratón o dedo); tocar una ficha y
    luego tocar un lugar; teclado (flechas para moverse por el atril y la mesa, Enter para tomar y
    soltar, N para «nueva combinación», Esc para devolver la ficha, R para regresar la mesa al
    inicio del turno, C para confirmar, D para robar, Z / Mayús+Z para deshacer y rehacer movimientos del borrador, P para
    pista si está activa).
  - **Sin pistas** (FR-025): todos los lugares donde se puede soltar una ficha se ven igual,
    sean válidos o no; no hay resaltados al pasar o arrastrar, ni marcas de «jugable», ni cambio
    en el botón de robar según haya jugadas. Lo único que se distingue es **estado**: las fichas
    que salieron del atril en este turno (borde punteado) y la suma de esas fichas antes de la
    bajada inicial. Los errores solo aparecen al confirmar, marcando la combinación que falla
    con el nombre de la regla.
  - **Colores con símbolo**: cada color lleva su símbolo (● ▲ ■ ◆) dentro de la ficha; el
    comodín es una estrella propia. Jugadores con color y letra. Contraste AA en tema claro y
    oscuro. Fichas de ≥ 44 px de alto a 360 px de ancho (atril en dos filas, mesa con zoom).
  - Toasts abajo a la izquierda, sin `alert`; `prefers-reduced-motion` desactiva el recorrido
    animado de las jugadas de los bots.
- **Razón**: cumple FR-021 a FR-025 y el principio VI. Mantener idéntico el aspecto de los lugares
  de soltar es la forma más simple de garantizar que no se filtren pistas, y es fácil de revisar
  (SC-009).
- **Alternativas**: canvas (peor accesibilidad) o arrastrar como única forma (no sirve con
  teclado).

## R11. Prueba de humo

- **Decisión**: como Comarca: `index.html?humo=1` arranca una partida de 4 bots (fácil, normal,
  difícil, difícil) con semilla fija y animación instantánea, juega hasta terminar la mano y
  escribe `<body data-humo="ok|fallo" data-errores="N">`. `?humo=solo` juega un solitario con
  pistas completas tomando siempre la primera pista. `tests/smoke.sh` usa el `chromium` del
  sistema con `--headless --virtual-time-budget --dump-dom`.
- **Razón**: sin dependencias; `chromium` ya está instalado (`~/.local/bin/chromium`).
- **Alternativas**: Playwright (falta el paquete de Node).

## R12. Nombres y tema

- **Decisión**: nombre de trabajo **Escalera**. El núcleo usa claves neutras (`group`, `run`,
  colores `0…3`); los textos en pantalla viven en la tabla `TEXTOS` de la interfaz: «grupo»,
  «escalera», «comodín», «atril», «pozo», «bajada inicial», «pista básica», «pista completa».
  Colores en pantalla: rojo, azul, ámbar y negro/blanco según el tema, cada uno con su símbolo.
- **Razón**: el nombre y el tema pueden cambiar sin tocar las reglas (spec, Resumen).
- **Alternativas**: textos dentro del núcleo (acopla tema y reglas).
