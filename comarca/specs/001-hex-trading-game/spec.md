# Feature Specification: Juego de colonización y comercio en tablero hexagonal

**Feature Branch**: `001-hex-trading-game`

**Created**: 2026-12-03

**Status**: Draft

**Input**: User description: "Vamos a construir un juego con las mismas mecanicas de catan, revisa /home/moy/Projects/ricochet para que te des ideas, de momento NO incluiremos el tema del modelado 3d para impresión, quizá en un futuro"

## Resumen

Un juego de mesa para el navegador del género de colonización y comercio: los jugadores
construyen en un tablero de casillas hexagonales, cada casilla produce un recurso cuando sale su
número en dos dados, y con esos recursos (y el comercio entre jugadores) construyen caminos,
poblados y ciudades hasta llegar a 10 puntos de victoria.

Usa las mecánicas del género completas, con nombre, tema y arte propios. Tema de trabajo:
**Comarca** (nombre provisional). Los jugadores fundan poblados y ciudades en una comarca de
tierra firme. Los cinco recursos son madera, arcilla, piedra, paja y oveja. El bloqueador son
los **bandoleros**, que se instalan en una casilla, y las cartas de progreso se llaman
**cartas de gremio**. El
tema puede cambiarse más adelante sin tocar las reglas.

Ideas tomadas del proyecto Rebote (ricochet): tablero al azar desde una semilla legible que se
comparte en la URL, modo para varios en una pantalla, modo en línea con
salas y anfitrión que valida, avisos tipo chat que no tapan el tablero, deshacer con Z y modos de
pantalla separados (jugar / diseñar).

**Fuera de alcance por ahora**: modelado 3D para impresión (STL, piezas físicas), vista 3D del
tablero y cargar un tablero desde una foto.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Partida completa en una pantalla (Priority: P1)

Entre 3 y 4 personas juegan en el mismo dispositivo pasándose el turno. Se genera un tablero al
azar, cada quien coloca sus dos poblados y caminos iniciales, y luego por turnos tiran los
dados, cobran recursos, comercian, construyen y compran cartas de gremio hasta que alguien
llega a 10 puntos.

**Why this priority**: es el juego en sí. Sin esto no hay nada que probar; con solo esto ya se
puede jugar una partida real en familia.

**Independent Test**: tres personas juegan una partida de principio a fin en un celular y en una
computadora; el juego aplica todas las reglas y declara al ganador correcto.

**Acceptance Scenarios**:

1. **Given** una partida nueva con 4 jugadores, **When** termina la fase de colocación inicial,
   **Then** cada jugador tiene 2 poblados y 2 caminos, y recibió un recurso por cada casilla
   productiva junto a su segundo poblado.
2. **Given** que es el turno de un jugador, **When** tira los dados y sale un 8, **Then** cada
   poblado junto a una casilla con el 8 recibe 1 recurso y cada ciudad 2, salvo la casilla
   donde están los bandoleros.
3. **Given** que sale un 7, **When** hay jugadores con más de 7 cartas, **Then** cada uno descarta
   la mitad (redondeando hacia abajo), y el jugador en turno mueve a los bandoleros y roba una carta
   al azar a un rival con construcción junto a esa casilla.
4. **Given** un jugador sin recursos suficientes, **When** intenta construir una ciudad, **Then**
   la acción no está disponible y se ve qué le falta.
5. **Given** un jugador con 9 puntos, **When** construye algo que le da el punto 10 durante su
   turno, **Then** la partida termina y se muestra el ganador y el desglose de puntos de todos.
6. **Given** una jugada hecha por error en el turno propio (por ejemplo, un camino mal puesto),
   **When** el jugador pulsa deshacer antes de tirar dados o revelar información oculta,
   **Then** la jugada se revierte.

---

### User Story 2 - Comercio entre jugadores y con el banco (Priority: P1)

En su turno, el jugador ofrece un intercambio («doy 2 de X por 1 de Y») a uno o a todos los
rivales, que aceptan o rechazan; o cambia con el banco a 4:1, o a 3:1 / 2:1 si tiene un puerto.

**Why this priority**: el comercio es la mecánica central del género; sin él la partida se
atasca.

**Independent Test**: en una partida en una pantalla, un jugador hace una oferta, otro la acepta
y los recursos cambian de mano; otro jugador con puerto 2:1 cambia con el banco.

**Acceptance Scenarios**:

1. **Given** una oferta abierta, **When** un rival la acepta y ambos tienen los recursos,
   **Then** el intercambio se aplica a los dos al mismo tiempo.
2. **Given** un jugador con un poblado en un puerto 2:1 de un recurso, **When** cambia 2 de
   ese recurso con el banco, **Then** recibe 1 recurso a su elección.
3. **Given** que no es el turno de un jugador, **When** intenta proponer un intercambio,
   **Then** no puede (solo puede aceptar o rechazar ofertas del jugador en turno).

---

### User Story 3 - Jugar contra la computadora (Priority: P2)

Una persona sola juega contra 2 o 3 rivales controlados por la computadora, con dificultad
elegible. Los rivales tiran, construyen, comercian con el banco y responden a ofertas.

**Why this priority**: la constitución pide un modo para un jugador, y es la forma de jugar
cuando no hay más gente.

**Independent Test**: una persona juega una partida completa contra 3 rivales de la
computadora; los rivales nunca hacen jugadas ilegales y la partida termina.

**Acceptance Scenarios**:

1. **Given** una partida contra la computadora, **When** es turno de un rival automático,
   **Then** juega solo en un tiempo corto y se ve qué hizo (tiró, construyó, cambió).
2. **Given** que el jugador humano ofrece un intercambio, **When** lo recibe un rival
   automático, **Then** acepta o rechaza según le convenga.
3. **Given** cualquier partida automática, **When** se simulan 100 partidas solo entre rivales
   automáticos, **Then** todas terminan con un ganador y sin jugadas ilegales.

---

### User Story 4 - Repetir y compartir una partida (Priority: P2)

El tablero y todo el azar (dados, mazo de cartas de gremio, robos) salen de una semilla de unos
6 caracteres. La URL lleva solo la semilla: al copiar el enlace, otra persona empieza una
partida nueva con el mismo tablero y el mismo azar. Lo jugado se guarda en el navegador y se
puede guardar y abrir como archivo para retomarlo.

**Why this priority**: lo piden los principios III y IV de la constitución, y permite retomar
una partida interrumpida.

**Independent Test**: dos personas abren la misma semilla y ven el mismo tablero; se cierra el
navegador a mitad de partida y al volver la partida sigue donde estaba.

**Acceptance Scenarios**:

1. **Given** una semilla, **When** dos personas empiezan una partida con ella, **Then** ven el
   mismo tablero y, con las mismas jugadas, salen los mismos dados y las mismas cartas.
2. **Given** una partida en curso, **When** se recarga la página, **Then** la partida continúa
   en el mismo punto.
3. **Given** un enlace con la semilla de otra persona, **When** se abre, **Then** se ofrece
   empezar una partida nueva con esa semilla sin borrar la partida guardada propia.

---

### User Story 5 - Partida en línea (Priority: P3)

Un anfitrión crea una sala con un código corto; otras personas entran desde sus dispositivos.
Cada quien ve sus cartas (ocultas para los demás) y juega en su turno. El anfitrión lleva la
partida y valida todo.

**Why this priority**: amplía el juego a personas en distintos lugares, pero requiere que las
historias 1 y 2 estén firmes.

**Independent Test**: tres dispositivos juegan una partida completa en línea; uno se desconecta
y vuelve a entrar sin romper la partida.

**Acceptance Scenarios**:

1. **Given** una sala creada, **When** un invitado escribe el código, **Then** entra y aparece
   en la lista de jugadores.
2. **Given** una partida en línea, **When** un invitado envía una jugada ilegal o fuera de
   turno, **Then** el anfitrión la descarta y la partida sigue igual.
3. **Given** que un invitado se desconecta, **When** le toca, **Then** su turno se salta tras un
   tiempo de espera; al volver recupera su lugar y su mano.
4. **Given** una partida en línea, **When** un jugador mira la pantalla, **Then** ve cuántas
   cartas tienen los rivales pero no cuáles.

---

### User Story 6 - Diseñar un tablero propio (Priority: P3)

En un modo «Diseñar» aparte, el jugador arma un tablero eligiendo el tipo de cada casilla, su
número y la ubicación de los puertos, y luego juega con él o lo comparte como archivo.

**Why this priority**: igual que en Rebote, da rejugabilidad, pero el juego funciona sin esto.

**Independent Test**: se diseña un tablero, se juega una partida en él y el archivo exportado
abre el mismo tablero en otro navegador.

**Acceptance Scenarios**:

1. **Given** el modo diseñar, **When** el jugador cambia una casilla y su número, **Then** el
   cambio se ve en el tablero y se guarda.
2. **Given** un tablero diseñado con dos casillas de 6 u 8 juntas, **When** se intenta jugar,
   **Then** se avisa (sin impedirlo) que el reparto es desequilibrado.

### Edge Cases

- No quedan piezas de un tipo (poblados, ciudades, caminos): la construcción no se ofrece.
- El banco no tiene suficientes cartas de un recurso para todos los que cobran: si solo cobra una
  jugador recibe lo que queda; si cobran varios, nadie cobra ese recurso.
- Se acaba el mazo de cartas de gremio: ya no se pueden comprar.
- El jugador en turno mueve a los bandoleros a una casilla sin rivales: no roba a nadie.
- Empate en camino más largo cuando un camino se corta por un poblado rival: el título se
  reasigna o queda sin dueño según las reglas.
- Una carta de gremio comprada en este turno no puede jugarse en el mismo turno (salvo las de
  punto de victoria, que cuentan al revelarse para ganar).
- Enlace o archivo truncado, de otra versión o manipulado: se ignora y se muestra un aviso, sin
  romper la partida actual.
- En línea, el anfitrión cierra la sala: todos ven un aviso claro y conservan una copia local.
- Un jugador intenta descartar menos cartas de las que debe tras un 7: no puede confirmar.

## Requirements *(mandatory)*

### Functional Requirements

**Tablero y preparación**

- **FR-001**: El tablero DEBE tener 19 casillas hexagonales: 18 productivas de 5 tipos de recurso
  (4, 4, 4, 3, 3) y 1 casilla desierta sin producción, rodeadas de mar con 9 puertos (4 genéricos
  3:1 y 5 específicos 2:1, uno por recurso).
- **FR-002**: Cada casilla productiva DEBE llevar un número del 2 al 12 (sin el 7) con la
  distribución estándar del género (un 2, un 12 y dos de cada uno del 3 al 11), y el generador
  al azar NO DEBE poner dos casillas de 6 u 8 juntas.
- **FR-003**: El tablero al azar DEBE salir de la semilla de la partida.
- **FR-004**: Al crear la partida se elige quién empieza: al azar (sale de la semilla) o alguien en
  particular; en línea lo decide el anfitrión. Esa persona coloca y tira primero. La colocación
  inicial DEBE ser en serpiente desde ahí (1→N y luego N→1): cada jugador pone un
  poblado y un camino unido a él, dos veces; el segundo poblado cobra un recurso de
  cada casilla vecina.
- **FR-005**: El juego DEBE admitir 3 o 4 jugadores.

**Turno**

- **FR-006**: Cada turno DEBE seguir el orden: (opcional) jugar una carta de gremio, tirar dos
  dados, cobrar, y luego comerciar y construir en cualquier orden, y terminar el turno.
- **FR-007**: Al salir un 7, todo jugador con más de 7 cartas DEBE descartar la mitad
  (redondeando hacia abajo); luego el jugador en turno DEBE mover a los bandoleros a otra casilla y
  robar 1 carta al azar a un rival con construcción junto a ella. La casilla con los bandoleros
  no produce.
- **FR-008**: Las construcciones DEBEN costar: camino = 1 madera + 1 arcilla; poblado = 1 madera +
  1 arcilla + 1 paja + 1 oveja; ciudad = 2 paja + 3 piedra; carta de gremio = 1 paja +
  1 oveja + 1 piedra.
- **FR-009**: Un poblado DEBE ponerse en un vértice libre a 2 o más aristas de cualquier otro
  poblado o ciudad (regla de distancia) y, fuera de la colocación inicial, unido a un camino
  propio. Un camino DEBE unirse a una construcción o camino propio. Una ciudad sustituye a un
  poblado propio.
- **FR-010**: Cada jugador DEBE tener un límite de 15 caminos, 5 poblados y 4 ciudades.

**Comercio**

- **FR-011**: El jugador en turno DEBE poder ofrecer intercambios a uno o a todos los rivales;
  los rivales DEBEN poder aceptar, rechazar o (en una pantalla y en línea) contraofertar.
- **FR-012**: El jugador en turno DEBE poder cambiar con el banco a 4:1, a 3:1 con puerto
  genérico y a 2:1 con el puerto de ese recurso.
- **FR-013**: Solo el jugador en turno DEBE poder comerciar; los rivales no comercian entre sí.

**Cartas de progreso**

- **FR-014**: El mazo DEBE tener 25 cartas: 14 de alguacil (mueve a los bandoleros y roba), 5 de
  punto de victoria, 2 de construir dos caminos gratis, 2 de tomar dos recursos del banco y 2 de
  monopolio (todos los rivales entregan un recurso elegido). Los nombres de las cartas siguen
  el tema.
- **FR-015**: Se DEBE poder jugar como mucho una carta de gremio por turno, nunca la comprada
  ese mismo turno; las de punto de victoria quedan ocultas hasta ganar.

**Puntos y fin**

- **FR-016**: Puntos: poblado 1, ciudad 2, carta de punto 1, camino más largo (5 o más
  tramos seguidos, el más largo) 2, mayor guardia (3 o más alguaciles jugados, la mayor) 2.
- **FR-017**: La partida DEBE terminar en cuanto el jugador en turno tenga 10 puntos o más, y
  mostrar el desglose de todos.

**Modos, información y presentación**

- **FR-018**: El juego DEBE ofrecer los modos: varios en una pantalla (3–4), contra la
  computadora (1 humano + 2–3 rivales automáticos, con al menos dos niveles de dificultad) y en
  línea (3–4 con sala y código corto).
- **FR-019**: En una pantalla, la mano del jugador en turno DEBE ocultarse al pasar el turno
  hasta que el siguiente jugador confirme que mira él.
- **FR-020**: Siempre DEBEN verse: de quién es el turno, la fase del turno, los puntos públicos
  de cada jugador, cuántas cartas tiene cada uno, el último resultado de dados y un registro de
  lo que ha pasado.
- **FR-021**: Los rivales automáticos y el anfitrión en línea DEBEN usar las mismas reglas que
  los jugadores; nunca pueden hacer una jugada ilegal.
- **FR-022**: El jugador DEBE poder deshacer sus jugadas del turno mientras no se haya revelado
  información nueva (dados, carta robada, carta comprada, intercambio aceptado). Mover a los
  bandoleros se puede deshacer hasta elegir a quién robar (también con una sola víctima). En línea
  no hay deshacer.
- **FR-023**: DEBE haber un modo «Diseñar» separado del modo «Jugar» para armar tableros propios
  y compartirlos como archivo.
- **FR-024**: Las reglas DEBEN explicarse en una pantalla corta con un ejemplo, y los textos DEBEN
  estar en español.
- **FR-025**: El juego DEBE tener nombre y arte propios; el tema de trabajo es «Comarca»
  (ver Resumen).

**Repetir, guardar y compartir**

- **FR-026**: Todo el azar (tablero, dados, mazo, robos) DEBE salir de la semilla de la partida.
- **FR-027**: La URL DEBE llevar solo la semilla de la partida (no el estado de la partida) y
  DEBE haber un botón para copiar el enlace.
- **FR-028**: La partida DEBE guardarse sola en el navegador y poder guardarse y abrirse como
  archivo; abrir el enlace con la semilla de otra persona NO DEBE borrar la partida propia.
- **FR-029**: Todo enlace, archivo o mensaje en línea DEBE validarse; si es inválido se ignora con
  un aviso.

### Key Entities

- **Tablero**: casillas hexagonales (tipo de recurso o desierto, número), vértices, aristas y
  puertos (tipo y vértices que cubre); posición de los bandoleros.
- **Jugador**: nombre, color con forma o letra distintiva, tipo (humano, automático, remoto),
  mano de recursos, cartas de gremio (nuevas, jugables, jugadas), piezas restantes, puntos.
- **Construcción**: camino (arista), poblado o ciudad (vértice), con dueño.
- **Banco**: existencias de cada recurso (19 por tipo) y mazo de cartas de gremio.
- **Partida**: semilla, jugadores, orden y turno actual, fase, títulos (camino más largo, mayor
  guardia), registro de eventos, historial para deshacer, versión del formato.
- **Oferta de intercambio**: quién ofrece, a quién, qué da, qué pide, estado.
- **Sala en línea**: código, anfitrión, jugadores conectados y sus puestos.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Tres personas que conocen el género terminan una partida en una pantalla sin
  consultar reglas externas ni encontrarse con una jugada que el juego acepte mal.
- **SC-002**: Una partida de 4 jugadores en una pantalla dura 60 minutos o menos.
- **SC-003**: 1 000 partidas simuladas entre rivales automáticos terminan todas con ganador, sin
  jugadas ilegales, y la misma semilla con las mismas jugadas da siempre el mismo resultado.
- **SC-004**: Cada jugada se refleja en pantalla de inmediato (menos de una décima de segundo
  percibida) y el turno de un rival automático dura 2 segundos o menos.
- **SC-005**: Una partida completa se puede jugar solo con el dedo en un celular vertical de 360 px
  y solo con el teclado en una computadora.
- **SC-006**: Un enlace copiado genera exactamente el mismo tablero en otro navegador en el
  100 % de los casos probados.
- **SC-007**: En línea, un jugador que se desconecta y vuelve recupera su lugar en menos de 10
  segundos tras reconectar, sin que la partida se rompa.

## Assumptions

- El reglamento base es el del género de colonización y comercio en su forma estándar (tablero
  de 19 casillas, 10 puntos para ganar); no se incluyen expansiones (barcos, otras variantes,
  etc.).
- Como la URL lleva solo la semilla, compartir un enlace no revela las manos de nadie.
- El rival automático no hace trampa: decide solo con la información que tendría un jugador
  humano en su lugar.
- El comercio con contraoferta está en una pantalla y en línea; los rivales automáticos aceptan o
  rechazan pero no contraofertan.
- Un turno en línea sin respuesta se salta tras 60 segundos de desconexión.
- Fuera de alcance: impresión 3D y STL, vista 3D, tablero desde una foto, expansiones, cuentas de
  usuario y clasificaciones.
