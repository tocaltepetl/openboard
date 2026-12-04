# Research: Comarca (001-hex-trading-game)

Decisiones técnicas que resuelven los puntos abiertos del plan. Formato: Decisión / Razón /
Alternativas.

## R1. Geometría del tablero hexagonal

- **Decisión**: coordenadas axiales `(q, r)` para las 19 casillas (radio 2) con hexágonos de
  punta arriba. Los vértices y las aristas se calculan una vez al cargar el núcleo y se guardan
  en tablas con índices enteros estables (`V0…V53`, `E0…E71`), junto con sus listas de
  adyacencia: casilla→vértices, vértice→casillas, vértice→vértices, vértice→aristas y
  arista→vértices. El orden de los índices es fijo y se documenta en el contrato. Los
  formatos solo guardan índices.
- **Razón**: con índices enteros la validación es trivial (rango de 0 a 53), el formato es
  compacto y el camino más largo y la regla de distancia se resuelven con búsquedas en arreglos.
  Con 54 y 72 elementos el costo es despreciable.
- **Alternativas**: claves de texto como `"q,r,dir"` (más pesadas en el formato y con varias
  formas de escribir el mismo vértice) o coordenadas cúbicas para todo (no aportan nada a este
  tamaño).

## R2. Generador al azar y semilla

- **Decisión**: FNV-1a (texto → 32 bits) más mulberry32, como en Rebote. Alfabeto de la semilla:
  `23456789ABCDEFGHJKMNPQRSTUVWXYZ` (31 símbolos, sin 0/O/1/I/L) y 6 caracteres (unas 887 M
  semillas). La semilla se normaliza a mayúsculas y se rechaza si tiene otros símbolos.
  Hay dos flujos:
  - `rngTablero = mulberry32(fnv(semilla + "/tablero"))`: solo genera el tablero.
  - `state.rng`: un entero de 32 bits guardado en el estado, que arranca en
    `fnv(semilla + "/juego")`. Cada dado, barajado del mazo o robo al azar lo avanza. Deshacer
    restaura el entero junto con el resto del estado.
  - La IA usa un tercer flujo derivado `fnv(semilla + "/ia/" + turno + "/" + asiento)` que no
    toca `state.rng`, así que sus decisiones no cambian los dados.
  - Las semillas nuevas en la UI salen de `crypto.getRandomValues` (fuera del núcleo).
- **Razón**: con el estado del generador dentro del estado, todo es serializable y repetible.
  Como el tablero va en un flujo aparte, un tablero diseñado puede usar la semilla solo para los
  dados y el mazo.
- **Alternativas**: un único flujo para todo (diseñar el tablero cambiaría los dados) o pregenerar
  todas las tiradas en una lista (pesa más y no aporta).

## R3. Generación del tablero

- **Decisión**: (1) barajar los 19 tipos (4 madera, 4 paja, 4 oveja, 3 arcilla, 3 piedra y
  1 desierto) en las 19 casillas. (2) Barajar las 18 fichas de número y ponerlas en las casillas
  productivas en orden de espiral. Si quedan dos casillas de 6 u 8 juntas, se vuelve a barajar
  el paso 2, como mucho 1 000 veces. Con eso siempre hay solución y en la práctica bastan unas
  decenas de intentos. (3) Los puertos van en 9 posiciones fijas del anillo de mar, cada una
  sobre una arista costera (2 vértices), y lo que se baraja es su tipo: 4 genéricos 3:1 y 5 de
  2:1, uno por recurso. (4) Los bandoleros empiezan en el desierto.
- **Razón**: el rechazo es simple, determinista con la semilla y cumple FR-002. Con posiciones
  de puerto fijas se evitan puertos imposibles o pegados entre sí.
- **Alternativas**: el orden fijo en espiral del manual (no garantiza que no haya 6/8 juntos si
  los recursos se barajan) o un solucionador con retroceso (más código sin ventaja).

## R4. Modelo de acciones y fases

- **Decisión**: máquina de estados explícita con `state.phase` ∈ {`setup`, `preRoll`,
  `discard`, `moveRobber`, `steal`, `main`, `roadBuilding`, `ended`} (más subestados de setup).
  Toda interacción es una acción `{type, seat, ...}`. `legalActions(state, seat)` enumera o
  describe las jugadas posibles, `validate(state, action)` devuelve `null` o un código de error,
  y `apply(state, action)` devuelve un estado nuevo (copia estructural) más eventos para el
  registro. El descarte tras un 7 admite acciones de varios jugadores en cualquier orden, y la
  fase avanza cuando todos terminaron.
- **Razón**: el mismo conjunto de acciones sirve para la UI, la IA, la red (intenciones), el
  registro, el guardado (volver a jugar) y las pruebas. La copia por acción con el estado pequeño
  (unos 5 KB) cabe de sobra en los 100 ms.
- **Alternativas**: mutar el estado y llevar un diario inverso para deshacer (más propenso a
  errores) o eventos sin máquina de fases (la validación queda dispersa).

## R5. Comercio entre jugadores

- **Decisión**: el jugador en turno crea una oferta `{give, get, to: seat | "all"}`. Los
  destinatarios responden `accept`, `reject` o `counter` (con su propia oferta, que reemplaza
  a la original para ese rival). El jugador en turno confirma con `confirmTrade(conSeat)` y el
  intercambio se aplica de forma atómica tras validar que los dos tienen los recursos en ese
  momento. Solo hay una oferta abierta a la vez y se cancela al construir, al tirar, al terminar
  el turno o al pedirlo el jugador. En una pantalla, la respuesta de cada rival se toma pasándole
  el dispositivo, con un aviso «Pasa el dispositivo a X». Los rivales de la IA responden al
  instante con `aiRespondTrade`.
- **Razón**: cumple FR-011 a FR-013. La confirmación del ofertante evita que se cierre solo un
  trato cuando varios aceptan.
- **Alternativas**: aplicar con la primera aceptación (quita control al ofertante) o un comercio
  libre entre rivales (lo prohíbe FR-013).

## R6. Deshacer (FR-022)

- **Decisión**: pila de instantáneas `{state, logLength}`, con 300 como máximo, solo para las
  acciones del jugador local en su turno. Se **vacía** con cualquier acción que revele
  información o involucre a otro: tirar los dados, robar una carta (por bandoleros, alguacil o
  monopolio), comprar una carta de gremio, que se acepte un intercambio entre jugadores,
  terminar el turno o el descarte de otro jugador. Construir, cambiar con el banco y jugar
  «Cuadrilla de caminos» o «Buena cosecha» **sí** se pueden deshacer, porque no revelan nada.
  El núcleo marca cada acción con `reveals: true/false` (`ACTION_REVEALS`) y la UI decide con
  eso. En línea no hay deshacer. La lista completa está en `contracts/core-api.md`.
- **Razón**: es simple y coincide con la constitución (instantáneas serializadas).
- **Alternativas**: acciones inversas (más código y frágil) o deshacer sin límite que también
  cambie los dados (rompe la repetibilidad y permite trampas).

## R7. Guardado y formatos

- **Decisión**: guardar **semilla + configuración + registro de acciones**, no el estado.
  `encodeSave` produce `{format:"comarca-partida", v:1, seed, config, board?, actions:[…]}`.
  `board` solo va si el tablero es diseñado. `decodeSave` valida la forma, migra desde `v` y
  **vuelve a jugar** cada acción con `validate` + `apply`. Si una acción falla, se detiene, se
  avisa y se ofrece la partida hasta el último punto válido. Se autoguarda en `localStorage` tras
  cada acción. El archivo `.json` usa el mismo serializador. Para una carga rápida se guarda
  también una instantánea en caché (`snapshot`), que se descarta si no coincide con la del
  registro tras jugarlo de nuevo, aunque la fuente de verdad es el registro.
- **Razón**: volver a jugar valida por construcción (principio V: un archivo manipulado no puede
  dar 20 piedras) y prueba la repetibilidad (III). Una partida de unas 800 acciones se juega de
  nuevo en < 100 ms.
- **Alternativas**: guardar el estado completo (hay que validar cada invariante a mano y se
  podría inventar cualquier estado) o solo la semilla (pierde lo jugado).

## R8. Información oculta (FR-019, US5-4, IA honesta)

- **Decisión**: `view(state, seat)` devuelve una copia redactada. Las manos ajenas quedan como
  número total, las cartas de gremio ajenas como número (más las jugadas, que son públicas), y
  se quitan el mazo (solo queda cuántas cartas faltan), `state.rng` y la semilla. La carta robada
  solo la ven el ladrón y la víctima. Los invitados en línea y la IA **solo reciben vistas**. En
  línea, la semilla de la partida no se manda a los invitados hasta que termina, porque con la
  semilla y el registro se podrían predecir dados y mazo. En una pantalla todo el estado está en
  el dispositivo y la UI oculta la mano al pasar el turno (pantalla de «Pasa a X»).
- **Razón**: una sola función de redacción para la red y la IA, que se prueba en Node.
- **Alternativas**: que la IA lea el estado completo con disciplina (no se puede probar) o cifrar
  (innecesario entre pares que confían en el anfitrión).

## R9. Rival de la computadora

- **Decisión**: IA heurística en `core.js`, `aiDecide(view, level, rng) → action`, con dos
  niveles:
  - **Fácil**: elige entre las jugadas legales con prioridades simples (ciudad > poblado > carta >
    camino), coloca al azar ponderado por la producción y acepta cualquier intercambio que no lo
    deje sin recursos para su siguiente construcción.
  - **Normal**: valora vértices por puntos de producción (dados: 1 a 5 por número), variedad de
    recursos y puertos útiles. Planea un objetivo (ciudad, poblado o carta), cambia con el banco
    y el puerto para cumplirlo, mueve los bandoleros al rival con más puntos y mayor producción
    (sin tocar sus propias casillas) y descarta lo que menos le sirve para el objetivo. Acepta un
    intercambio si mejora la distancia a su objetivo y el ofertante no tiene 8 puntos o más.
  - Siempre elige una acción de `legalActions` (nunca la construye a mano), así que es imposible
    que haga una jugada ilegal, y una prueba lo verifica en 1 000 partidas.
  - Corre en un Web Worker creado con `Blob` a partir de `ComarcaCore.source` (el núcleo se
    escribe como fábrica autocontenida y se serializa con `toString()`, igual que el solucionador
    de Rebote). Si `Worker` falla (por CSP o por un navegador viejo), corre en el hilo principal.
    La UI muestra «X está pensando…» con un botón de cancelar, y si se cancela hace la jugada
    segura por defecto (terminar turno o la primera legal).
- **Razón**: cumple SC-003 y SC-004 sin búsqueda costosa. Los dos niveles son FR-018.
- **Alternativas**: MCTS (lento en el celular y difícil de dejar determinista dentro del tiempo)
  o reglas en la UI (rompe el principio I).

## R10. Partida en línea

- **Decisión**: se reusa la capa de red de Rebote (`net` con `emit/on/peers/leave`) con tres
  transportes en este orden: (1) PeerJS 1.5.x por CDN (estrella con el anfitrión en el centro y
  el id de sala `comarca-v1-<CÓDIGO>`), (2) la capacidad `room` de claude.ai si existe y
  (3) `BroadcastChannel` con `?net=local` o en `file://` (pruebas en pestañas). Código de sala de
  4 caracteres del alfabeto sin ambiguos. Protocolo `proto: 1` (véase
  [contracts/net-protocol.md](./contracts/net-protocol.md)): los invitados mandan `hello`
  (con un token de puesto guardado en `localStorage["comarca-token-v1"]`, o en `sessionStorage` con `?net=local`) e `intent` (una acción).
  El anfitrión valida y aplica con el núcleo y manda `state` con la vista redactada de cada
  puesto cuando cambia (agrupado, ≤ 5/s) y cada 5 s como latido. Para reconectar, quien vuelve
  con el mismo token recupera su puesto y su mano (SC-007 < 10 s). Si un puesto lleva 60 s
  desconectado en su turno, el anfitrión aplica `timeoutSkip`. Si debe descartar, descarta
  automáticamente de forma determinista (de las pilas más grandes, sin gastar el generador). Si
  tiene una oferta pendiente, cuenta como rechazo. Al cerrar el anfitrión, los invitados reciben
  `bye` o detectan que se fue, ven el aviso y conservan la última vista en local.
- **Razón**: es probado en Rebote, sin servidor propio, y cumple la constitución (el anfitrión
  manda y el protocolo lleva versión).
- **Alternativas**: WebSocket con servidor (lo prohíbe la constitución) o malla entre todos (más
  difícil de validar y sin autoridad clara).

## R11. Interfaz y accesibilidad

- **Decisión**: SVG con `viewBox` en unidades de casilla (radio 1). Las casillas llevan color,
  textura o patrón e icono por recurso (no solo color), la ficha de número muestra puntos de
  probabilidad y el 6 y el 8 van resaltados. Los objetivos táctiles de vértices y aristas son
  círculos o rectángulos invisibles de ≥ 44 px a 360 px (el `viewBox` se ajusta para que el
  tablero ocupe el ancho). Teclado: Tab para ir a los paneles, flechas para moverse entre los
  sitios válidos resaltados, Enter para confirmar, Z para deshacer, D para tirar, F para
  terminar el turno y del 1 al 5 para elegir recurso en los diálogos. Jugadores: 4 colores
  (rojo, azul, blanco/crema y naranja) con letra (A/B/C/D) y forma distinta en el poblado. En
  celular vertical el panel de la mano queda fijo abajo y el registro va en un cajón. Los toasts
  aparecen abajo a la izquierda, tipo chat, como en Rebote.
- **Razón**: cumple el principio VI y SC-005.
- **Alternativas**: canvas (peor accesibilidad y nitidez) o arrastrar como única forma (no sirve
  con teclado).

## R12. Prueba de humo

- **Decisión**: `index.html?humo=1` arranca una partida de 3 IA en nivel fácil con una semilla
  fija y animación instantánea. Juega hasta terminar (o como mucho 400 acciones) y escribe en
  `<body data-humo="ok|fallo" data-errores="N">`. `window.onerror` y un `console.error`
  envuelto cuentan los errores. `tests/smoke.sh` ejecuta
  `chromium --headless --virtual-time-budget=20000 --dump-dom "file://…/index.html?humo=1"`
  y busca `data-humo="ok"` y `data-errores="0"`.
- **Razón**: el `chromium` del sistema ya está instalado y no hace falta Playwright ni ninguna
  dependencia.
- **Alternativas**: Playwright (hay navegadores en caché, pero falta el paquete de Node) o un
  script con CDP por WebSocket (más código; se puede agregar si hiciera falta interacción real).

## R13. Nombres del tema (FR-014, FR-025)

- **Decisión**: los nombres viven en una tabla `TEXTOS` de la interfaz, y el núcleo usa claves
  neutras (`wood, brick, ore, wheat, sheep`, `knight, vp, roads, plenty, monopoly`). En pantalla:
  madera, arcilla, piedra, paja y oveja. Cartas de gremio: «Alguacil», «Escritura» (punto),
  «Cuadrilla de caminos», «Buena cosecha» y «Acaparador». Títulos: «Camino más largo» y
  «Mayor guardia». El bloqueador: «bandoleros».
- **Razón**: el tema puede cambiar sin tocar las reglas (lo dice el resumen de la spec).
- **Alternativas**: nombres del tema dentro del núcleo (acopla tema y reglas).
