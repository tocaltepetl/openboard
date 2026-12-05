# Feature Specification: Juego de rummy en solitario, contra bots y multijugador

**Feature Branch**: `001-rummy-solo-bots-multijugador`

**Created**: 2026-12-04

**Status**: Draft

**Input**: User description: "Crea un juego rummy multijugador y singleplayer, tanto en solitario como con bots"

## Resumen

Un juego de mesa para el navegador del género rummy: cada jugador recibe una mano de fichas
numeradas y por turnos las baja a la mesa formando combinaciones (escaleras y grupos), puede
reorganizar todo lo que ya está en la mesa y, si no puede o no quiere bajar, roba del pozo. Gana
la mano quien se queda sin fichas primero.

Variante base: **rummy de fichas**, con fichas numeradas y una mesa compartida que cualquier
jugador puede reorganizar en su turno.

Tres maneras de jugar: **solitario** (una persona sin rivales), **contra bots** (una persona
contra la computadora) y **multijugador** (varias personas, en el mismo dispositivo o en línea,
con bots opcionales para llenar lugares).

**Descubrir las jugadas es parte del juego.** Por omisión el juego no da ninguna pista visual de
qué se puede hacer con una ficha: solo valida lo que el jugador propone. Un **modo pista**
opcional, que se activa en la configuración, puede sugerir jugadas que bajen una o varias fichas.

Nombre de trabajo: **Escalera** (provisional). Arte, nombre y textos propios; el nombre puede
cambiarse sin tocar las reglas.

**Fuera de alcance por ahora**: cuentas de usuario, clasificaciones globales, chat de voz,
apuestas con dinero real y variantes de reglas distintas a la base (salvo los ajustes listados en
FR-012).

## Clarifications

### Session 2026-12-04

- Q: ¿Qué distingue las tres dificultades de los bots? → A: Fácil solo baja combinaciones de su
  atril; normal además agrega fichas a combinaciones de la mesa; difícil reorganiza toda la mesa,
  planea (guarda fichas para bajar muchas de golpe), recuerda las fichas jugadas y estima qué
  tienen los rivales.
- Q: ¿Las pistas incluyen reorganizar la mesa o solo jugadas desde el atril? → A: Nivel de pista
  configurable: «básico» (solo bajar del atril o agregar a combinaciones existentes) o «completo»
  (incluye reorganizar la mesa).
- Q: ¿Qué pasa si el anfitrión de una partida en línea se desconecta o cierra el juego? → A: La
  partida se pausa; si el anfitrión vuelve en 5 minutos, la sala se reanuda desde su copia guardada
  con el mismo código; si no, termina con un aviso.
- Q: ¿Cómo se puntúa una mano que termina por pozo vacío y bloqueo? → A: Gana quien tenga menos
  puntos en su atril; cada rival resta la diferencia entre su total y el del ganador, y el ganador
  suma la suma de esas diferencias.
- Q: ¿Se pueden deshacer jugadas ya confirmadas? → A: No. Mientras el jugador no confirma su
  turno puede deshacer y rehacer cada movimiento; al confirmar (o robar) la jugada es definitiva
  en todos los modos.
- Q: ¿La semilla se puede ver durante la partida, aunque permita reconstruir el pozo? → A: Sí, en
  los modos locales; el juego no tiene fines competitivos. En línea no se envía a los invitados.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Partida contra bots (Priority: P1)

Una persona abre el juego, elige cuántos rivales computadora quiere (1 a 3) y su dificultad, y
juega una mano completa: recibe sus 14 fichas, hace su bajada inicial, baja y reorganiza
combinaciones, roba cuando no puede jugar, y la partida termina cuando alguien vacía su atril o se
acaba el pozo.

**Why this priority**: contiene todas las reglas del juego y se puede jugar sin nadie más. Con
solo esto ya hay un juego completo y probable desde el primer día.

**Independent Test**: una persona juega una mano completa contra 3 bots en un celular y en una
computadora; el juego aplica todas las reglas sin dar pistas, los bots juegan legalmente y se declara al ganador
con la puntuación correcta.

**Acceptance Scenarios**:

1. **Given** una partida nueva con 1 persona y 3 bots, **When** se reparte, **Then** cada jugador
   tiene 14 fichas, el pozo tiene las 50 restantes y el turno inicial se decide por la semilla.
2. **Given** un jugador que aún no hizo su bajada inicial, **When** intenta bajar combinaciones
   que suman menos de 30 puntos, **Then** la jugada se rechaza y se ve la suma que alcanzó frente
   a los 30 requeridos, sin sugerir qué fichas añadir.
3. **Given** un jugador que ya hizo su bajada inicial, **When** reorganiza fichas de la mesa y
   agrega fichas propias, **Then** la jugada se acepta solo si al confirmar todas las
   combinaciones de la mesa son válidas y bajó al menos una ficha propia.
4. **Given** una reorganización que deja una combinación inválida, **When** el jugador confirma,
   **Then** la jugada se rechaza, se marca la combinación inválida y puede corregirla o devolver
   la mesa a como estaba al empezar su turno.
5. **Given** que es su turno, **When** el jugador decide no bajar nada, **Then** roba una ficha
   del pozo y el turno pasa.
6. **Given** que es el turno de un bot, **When** el bot juega, **Then** su jugada es legal, se
   muestra paso a paso de forma que se entienda qué hizo, y termina en menos de 3 segundos.
7. **Given** que un jugador vacía su atril, **When** termina la mano, **Then** se muestra la
   puntuación: cada rival resta el valor de sus fichas y el ganador suma el total.

---

### User Story 2 - Multijugador en un dispositivo (Priority: P1)

De 2 a 4 personas juegan en el mismo dispositivo pasándose el turno, con bots opcionales en los
lugares libres. Entre turnos el atril se oculta para que nadie vea las fichas de otro.

**Why this priority**: es la forma más simple de jugar con familia o amigos, sin red, y reutiliza
todo lo de la historia 1.

**Independent Test**: dos personas y un bot juegan una mano en una tableta; ninguna persona ve
las fichas de otra en ningún momento.

**Acceptance Scenarios**:

1. **Given** una partida de 3 personas, **When** termina el turno de una, **Then** aparece una
   pantalla de cambio de turno con el nombre del siguiente jugador y su atril no se muestra hasta
   que la persona confirma que es ella.
2. **Given** una partida de 2 personas y 2 bots, **When** juegan los bots, **Then** sus turnos
   pasan sin pantalla de cambio y sin mostrar ninguna mano.
3. **Given** cualquier momento de la partida, **When** se mira la pantalla, **Then** se ve de
   quién es el turno, cuántas fichas tiene cada jugador y cuántas quedan en el pozo.

---

### User Story 3 - Solitario (Priority: P2)

Una persona juega sola, sin rivales, contra el pozo: con un reparto desde una semilla intenta
vaciar su atril robando lo menos posible. Al terminar ve su resultado y su mejor marca para esa
semilla.

**Why this priority**: da partidas rápidas sin esperar turnos ajenos y un reto repetible, pero el
juego ya es jugable sin este modo.

**Independent Test**: una persona juega un reto completo con una semilla, termina, ve su número
de robos y su tiempo, y al repetir la misma semilla recibe exactamente el mismo reparto y las
mismas fichas al robar.

**Acceptance Scenarios**:

1. **Given** un reto nuevo, **When** empieza, **Then** el jugador recibe 14 fichas y la mesa está
   vacía; se aplican las mismas reglas de combinaciones y de bajada inicial.
2. **Given** que el jugador vacía su atril, **When** termina el reto, **Then** se muestran los
   robos, el tiempo y si mejoró su marca anterior para esa semilla.
3. **Given** que se acaba el pozo sin vaciar el atril, **When** termina el reto, **Then** se
   muestra el valor de las fichas que quedaron como resultado.

---

### User Story 4 - Repetir y compartir una partida (Priority: P2)

Cada partida nace de una semilla corta y legible. El jugador puede copiar un enlace o dictar la
semilla para que otra persona juegue el mismo reparto, y puede guardar y retomar una partida.

**Why this priority**: permite retar a otros con el mismo reparto y no perder una partida a
medias; también sirve para reproducir errores.

**Independent Test**: se juega una partida con la semilla `K7QW3M`, se abre en otro navegador el
enlace copiado y se obtiene el mismo reparto; se recarga la página a media partida y se retoma
donde estaba.

**Acceptance Scenarios**:

1. **Given** una partida en curso, **When** el jugador pulsa «Copiar enlace», **Then** el enlace
   abre una partida nueva con la misma semilla, la misma configuración y el mismo reparto.
2. **Given** una partida a medias, **When** se cierra y se vuelve a abrir el juego, **Then** se
   ofrece continuarla en el mismo estado.
3. **Given** una partida guardada propia, **When** se abre el enlace de otra persona, **Then** la
   partida propia no se pierde.
4. **Given** un jugador que está moviendo fichas en su turno, **When** deshace antes de
   confirmar, **Then** vuelve al movimiento anterior (y puede rehacerlo); **When** ya confirmó o
   robó, **Then** no hay forma de deshacer esa jugada.

---

### User Story 5 - Partida en línea (Priority: P3)

Una persona crea una sala y comparte un código corto. De 2 a 4 personas entran desde sus propios
dispositivos; los lugares libres se pueden llenar con bots. Cada quien ve solo su atril.

**Why this priority**: amplía el juego a amigos a distancia, pero depende de que las reglas y la
interfaz ya estén completas.

**Independent Test**: tres personas en tres dispositivos juegan una mano completa; una se
desconecta y vuelve a entrar sin que la partida se rompa, y ninguna recibe en ningún momento las
fichas de las demás ni el orden del pozo.

**Acceptance Scenarios**:

1. **Given** una sala creada, **When** un invitado escribe el código, **Then** entra a la sala y
   todos ven su nombre en la lista de jugadores.
2. **Given** una partida en línea, **When** un invitado intenta una jugada inválida o fuera de su
   turno, **Then** el anfitrión la rechaza y el estado no cambia para nadie.
3. **Given** que un invitado se desconecta en su turno, **When** pasa el tiempo límite del turno,
   **Then** roba una ficha automáticamente y el turno pasa; si vuelve, recibe el estado completo
   con su atril.
4. **Given** que el anfitrión se desconecta o cierra el juego, **When** ocurre, **Then** la
   partida se pausa para todos con un aviso y una cuenta regresiva de 5 minutos.
5. **Given** una partida pausada por el anfitrión, **When** el anfitrión vuelve a abrir el juego
   antes de que acabe la cuenta, **Then** la sala se reanuda con el mismo código desde su copia
   guardada y los invitados reconectados recuperan su lugar y su atril; si la cuenta termina, la
   partida acaba para todos con un aviso claro.
6. **Given** que el anfitrión termina la sala a propósito, **When** lo confirma, **Then** la
   partida acaba de inmediato para todos con un aviso claro.

---

### User Story 6 - Sin pistas por omisión, con modo pista opcional (Priority: P2)

Por omisión el jugador tiene que darse cuenta solo de qué jugadas puede hacer: el juego no marca
fichas jugables, ni lugares donde encaja una ficha, ni combinaciones posibles. Quien quiera ayuda
activa el modo pista en la configuración y, durante su turno, pide una pista que le muestra una
jugada para bajar una o varias fichas.

**Why this priority**: sin pistas es como se juega de verdad y es lo que hace interesante al
juego; el modo pista hace el juego accesible a quien está aprendiendo, pero no es necesario para
jugar.

**Independent Test**: con el modo pista apagado, se arrastra cada ficha del atril sobre la mesa
y en ningún momento cambia la apariencia de fichas, combinaciones o huecos según si la jugada
sería válida; con el modo pista en cualquier nivel, al pedir una pista se muestra una jugada legal que baja
al menos una ficha.

**Acceptance Scenarios**:

1. **Given** el modo pista apagado, **When** el jugador selecciona o arrastra una ficha,
   **Then** ninguna ficha, combinación ni lugar de la mesa se resalta, atenúa o marca de forma
   distinta según si la ficha encajaría ahí.
2. **Given** el modo pista apagado, **When** el jugador tiene jugadas posibles o no las tiene,
   **Then** nada en la pantalla lo indica (ni el botón de robar, ni avisos, ni el atril).
3. **Given** el modo pista en nivel básico o completo y que es su turno, **When** el jugador pide una pista,
   **Then** se muestra una jugada legal (respetando la bajada inicial si aún no la hizo) y qué
   fichas bajaría; el jugador decide si la hace o no.
4. **Given** el modo pista en nivel básico o completo, **When** el jugador pide más pistas en el mismo turno,
   **Then** se muestran otras jugadas, empezando por las que bajan más fichas; si no hay ninguna,
   la pista lo dice.
5. **Given** el modo pista en nivel básico y una mesa donde solo se puede bajar reorganizando,
   **When** el jugador pide una pista, **Then** la pista dice que no encontró jugada sin
   reorganizar; en nivel completo, sí muestra la reorganización.
6. **Given** un reto de solitario jugado con pistas, **When** termina, **Then** el resultado
   indica cuántas pistas se usaron y la marca se guarda en la categoría del nivel de pista más alto
   usado.
7. **Given** una partida en línea, **When** el anfitrión fija el nivel máximo de pista al crear la sala,
   **Then** ningún jugador puede pedir pistas de un nivel mayor; si lo fija en apagado, nadie puede
   pedir pistas.

---

### Edge Cases

- **Pozo vacío:** si el jugador en turno no puede bajar y no hay fichas para robar, pasa. Si todos
  pasan una ronda completa sin bajar, la mano termina y gana quien tenga menos puntos en su atril
  (en empate, quien tenga menos fichas; si persiste, se comparte la victoria y cada ganador suma
  las diferencias completas). La puntuación sigue FR-009.
- **Comodines:** un comodín puede sustituir cualquier ficha. Quien lo reemplaza en la mesa por la
  ficha que representa debe usarlo en ese mismo turno en otra combinación. Un comodín que queda
  en el atril al final vale 30 puntos en contra.
- **Bajada inicial:** solo cuenta lo que sale del atril propio; no se pueden usar fichas de la
  mesa para completar los 30 puntos.
- **Deshacer dentro del turno:** antes de confirmar, el jugador puede mover fichas libremente y
  volver la mesa al estado de inicio del turno; nada de eso cuenta hasta confirmar.
- **Tiempo de turno:** si se activó un límite y se agota, la mesa vuelve al inicio del turno, el
  jugador roba una ficha y el turno pasa.
- **Enlace o archivo dañado:** una semilla inválida, un código truncado o un archivo de partida
  roto muestran un aviso y no rompen el juego ni lo guardado.
- **Atril a la vista por error:** en un dispositivo compartido, recargar la página a mitad de turno
  vuelve a la pantalla de cambio de turno, no al atril visible.
- **Pistas y validación:** decir por qué una jugada propuesta es inválida (al confirmar) no es
  una pista y se permite siempre; sugerir qué ficha mover o dónde ponerla sí lo es. Al rechazar
  una jugada, el aviso MUST limitarse a señalar la combinación que falla y la regla que rompe.
- **Contador de bajada inicial:** mostrar la suma de las fichas que el jugador ya colocó en la mesa
  este turno no es una pista; decir qué fichas del atril completarían los 30 puntos sí lo es.
- **Anfitrión que vuelve:** al reanudarse una sala pausada, el turno continúa donde estaba; el
  tiempo del turno en curso se reinicia y nadie pierde su turno por la pausa.
- **Bot sin jugada:** un bot que no encuentra jugada legal roba; nunca se queda pensando más del
  límite.

## Requirements *(mandatory)*

### Functional Requirements

**Componentes y reparto**

- **FR-001**: El juego MUST usar 106 fichas: números del 1 al 13 en 4 colores, dos copias de cada
  una, más 2 comodines. Cada color MUST distinguirse también por un símbolo, no solo por color.
- **FR-002**: Al empezar una mano el juego MUST repartir 14 fichas a cada jugador y dejar el resto
  boca abajo en el pozo, todo determinado por la semilla de la partida.

**Combinaciones y turno**

- **FR-003**: Una combinación válida MUST ser un **grupo** (3 o 4 fichas del mismo número y
  colores distintos) o una **escalera** (3 o más fichas consecutivas del mismo color; el 1 va
  solo antes del 2, no después del 13).
- **FR-004**: La primera vez que un jugador baje fichas, MUST sumar al menos 30 puntos solo con
  fichas de su atril (cada ficha vale su número; un comodín vale lo que representa).
- **FR-005**: Después de su bajada inicial, un jugador MUST poder en su turno agregar fichas a
  combinaciones de la mesa, dividirlas, unirlas y mover fichas entre ellas, siempre que al
  confirmar toda la mesa quede en combinaciones válidas y haya bajado al menos una ficha propia.
- **FR-006**: Si un jugador no baja ninguna ficha en su turno, MUST robar una ficha del pozo (si
  queda alguna) y el turno pasa.
- **FR-007**: El juego MUST rechazar cualquier jugada que deje la mesa inválida, indicando qué
  combinación falla, y MUST permitir devolver la mesa al estado de inicio del turno.
- **FR-008**: La mano MUST terminar cuando un jugador vacía su atril, o según la regla de pozo
  vacío descrita en Edge Cases.
- **FR-009**: Al terminar la mano porque alguien vació su atril, cada perdedor MUST restar la suma
  de sus fichas (comodín = 30) y el ganador MUST sumar el total de lo que restaron los demás. Si la
  mano termina por pozo vacío y bloqueo, cada perdedor MUST restar la diferencia entre el total de
  su atril y el del ganador, y el ganador MUST sumar la suma de esas diferencias. Una partida MUST poder ser de una
  sola mano o de varias manos con puntaje acumulado (configurable: 1, 3 o 5 manos, o hasta un
  puntaje objetivo).

**Modos**

- **FR-010**: El juego MUST ofrecer: solitario (historia 3), una persona contra 1 a 3 bots,
  de 2 a 4 personas en un dispositivo y de 2 a 4 personas en línea; en los dos últimos, los
  lugares libres MUST poder llenarse con bots hasta un total de 4 jugadores.
- **FR-011**: Los bots MUST tener tres dificultades, MUST jugar solo jugadas legales usando
  únicamente la información que tendría una persona en su lugar (su atril, la mesa, lo que se ha
  jugado y cuántas fichas tiene cada rival), y MUST terminar su turno en menos de 3 segundos:
  - **Fácil:** solo baja combinaciones nuevas formadas con fichas de su atril.
  - **Normal:** además agrega fichas de su atril a combinaciones que ya están en la mesa.
  - **Difícil:** además reorganiza toda la mesa (dividir, unir y mover fichas), planea guardando
    fichas para bajar muchas de golpe, recuerda las fichas jugadas y estima qué fichas tienen
    los rivales para no dejarles jugadas fáciles.
- **FR-012**: Antes de empezar, el anfitrión o jugador MUST poder ajustar: número de manos o puntaje
  objetivo, límite de tiempo por turno (sin límite, 30, 60 o 120 segundos) y puntos de la bajada
  inicial (30 por omisión) y el nivel de pista disponible (apagado, básico o completo; apagado por
  omisión).

**Partida, guardado y compartir**

- **FR-013**: Cada partida MUST nacer de una semilla de 6 caracteres legibles; la misma semilla y
  configuración MUST producir el mismo reparto y las mismas fichas al robar.
- **FR-014**: El jugador MUST poder copiar un enlace con la semilla y la configuración, y guardar y
  abrir la partida como archivo.
- **FR-015**: La partida en curso MUST guardarse sola en el navegador tras cada jugada confirmada y
  MUST ofrecerse para continuar al volver a abrir el juego.
- **FR-016**: Durante su turno y antes de confirmar, el jugador MUST poder deshacer y rehacer
  cada movimiento de fichas y devolver la mesa al estado de inicio del turno. Una jugada
  confirmada o un robo MUST ser definitivo en todos los modos: no se puede deshacer.
- **FR-017**: El modo solitario MUST guardar la mejor marca por semilla: gana el resultado con
  menos puntos en el atril al final (0 si lo vació); en empate, menos robos; si persiste, menos
  tiempo. La marca MUST guardarse por semilla y por puntos de bajada inicial; solo se comparan
  retos con la misma configuración.

**Información oculta y en línea**

- **FR-018**: Ningún jugador MUST poder ver las fichas de otro jugador ni el orden del pozo, en
  ningún modo. En un dispositivo compartido, el atril MUST ocultarse entre turnos de personas.
  Excepción aceptada: en los modos locales la semilla se puede ver y compartir durante la
  partida aunque con ella se podría reconstruir el pozo, porque el juego no tiene fines
  competitivos; en línea la semilla MUST NOT enviarse a los invitados mientras dura la partida.
- **FR-019**: En línea, el anfitrión MUST validar cada jugada recibida y descartar las inválidas o
  fuera de turno sin afectar a los demás; a cada invitado MUST llegarle solo su propio atril y la
  información pública.
- **FR-020**: En línea, una persona desconectada MUST poder volver a entrar con el código de sala y
  recuperar su lugar y su atril; mientras falta, su turno se resuelve como turno agotado.
- **FR-030**: En línea, si el anfitrión se desconecta, la partida MUST pausarse para todos durante
  un máximo de 5 minutos. Si el anfitrión vuelve en ese plazo, la sala MUST reanudarse con el mismo
  código desde la copia guardada en su navegador; si no, la partida MUST terminar con un aviso. El
  papel de anfitrión MUST NOT pasar a otro jugador.

**Interfaz**

- **FR-021**: El jugador MUST poder mover fichas con arrastre (ratón o dedo), con clics o toques
  (seleccionar y colocar) y con teclado, con las mismas jugadas disponibles de las tres formas.
- **FR-022**: El jugador MUST poder ordenar su atril por color o por número con un botón.
- **FR-023**: La pantalla MUST mostrar siempre: de quién es el turno, fichas en el atril de cada
  jugador, fichas en el pozo, si cada jugador ya hizo su bajada inicial y el tiempo restante del
  turno si hay límite.
- **FR-024**: El juego MUST incluir una pantalla corta de reglas con un ejemplo de grupo, escalera
  y reorganización.

**Pistas**

- **FR-025**: Con el modo pista apagado (valor por omisión), el juego MUST NOT dar ninguna señal
  visual, sonora o de texto sobre qué fichas se pueden jugar, dónde encaja una ficha o qué
  combinaciones se pueden formar o reorganizar, ni antes ni durante la jugada. Solo MUST validar
  la jugada que el jugador confirma.
- **FR-026**: El modo pista MUST poder configurarse en la partida como apagado, **básico** o
  **completo**. Activado, el jugador MUST poder pedir en su turno una pista que muestre una jugada
  legal que baje una o varias fichas, ordenando las sugerencias de más a menos fichas bajadas:
  - **Básico:** solo sugiere combinaciones nuevas con fichas del atril o agregar fichas del atril a
    combinaciones que ya están en la mesa, sin mover fichas de la mesa.
  - **Completo:** también sugiere jugadas que reorganizan la mesa (dividir, unir y mover fichas).
- **FR-027**: Una pista MUST ser una sugerencia: no MUST mover fichas por el jugador a menos que
  este lo pida expresamente, y MUST usar solo información que el jugador ya tiene (su atril y la
  mesa).
- **FR-028**: En un dispositivo compartido, el nivel de pista MUST poder configurarse por jugador;
  en línea, el anfitrión MUST decidir el nivel máximo permitido en la sala y cada jugador puede
  usar ese nivel o uno menor.
- **FR-029**: El juego MUST contar las pistas usadas por cada jugador y mostrarlas en el resultado
  de la mano; en solitario, las marcas MUST guardarse por separado según el nivel de pista más alto usado
  (sin pistas, básico o completo).

### Key Entities

- **Ficha**: número (1–13) y color (uno de 4), o comodín. Cada ficha existe dos veces.
- **Atril**: las fichas de un jugador, ocultas para los demás.
- **Mesa**: el conjunto de combinaciones bajadas, visible para todos y reorganizable.
- **Combinación**: grupo o escalera de fichas en la mesa.
- **Pozo**: fichas boca abajo de las que se roba, en un orden fijado por la semilla.
- **Jugador**: persona o bot; nombre, distintivo (color y símbolo), dificultad si es bot, si ya
  hizo su bajada inicial y puntaje acumulado.
- **Partida**: semilla, configuración (modo, jugadores, manos, tiempo, bajada inicial), mano
  actual, turno y puntajes.
- **Sala**: código corto, anfitrión, lista de jugadores conectados y lugares con bot.
- **Marca de solitario**: semilla, robos, tiempo y pistas usadas del mejor resultado (sin pistas, con pistas
  básicas y con pistas completas, por separado).
- **Pista**: una jugada legal sugerida para el jugador en turno: qué fichas baja y cómo queda la
  mesa.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Una persona que nunca ha jugado puede empezar una partida contra bots en menos de
  30 segundos desde abrir el juego, sin instrucciones externas.
- **SC-002**: En 1 000 manos simuladas entre bots, el 100 % de las jugadas son legales y todas las
  manos terminan con un ganador o según la regla de pozo vacío.
- **SC-003**: En 200 manos simuladas uno contra uno, el bot difícil gana al menos el 60 % contra el
  normal y el normal al menos el 60 % contra el fácil.
- **SC-004**: Toda jugada de una persona recibe respuesta visible en menos de 0,1 segundos, y todo
  turno de bot termina en menos de 3 segundos en un celular de gama media (referencia: Chromium
  con la CPU ralentizada ×4 por CDP).
- **SC-005**: Una misma semilla con la misma configuración produce el mismo reparto y la misma
  secuencia de robos en el 100 % de 500 pruebas.
- **SC-006**: Una mano completa se puede jugar en un celular en vertical de 360 px de ancho usando
  solo el dedo, y en una computadora usando solo el teclado.
- **SC-007**: En una partida en línea de 3 personas, una desconexión y reconexión no rompe la
  partida y la persona recupera su atril en menos de 10 segundos.
- **SC-008**: En ninguna prueba un jugador recibe o ve en pantalla fichas ajenas o el orden del
  pozo (la semilla visible en modos locales es la excepción aceptada de FR-018).
- **SC-009**: Con el modo pista apagado, en una revisión de todas las pantallas e interacciones de
  una mano completa no aparece ninguna señal que distinga una jugada posible de una imposible antes
  de confirmarla.
- **SC-010**: Con el modo pista en nivel básico o completo, el 100 % de las pistas mostradas en 1 000 situaciones
  simuladas son jugadas legales, y cuando existe una jugada que baja fichas, la pista la encuentra
  en menos de 2 segundos.

## Assumptions

- Variante base de fichas (confirmada por el usuario).
- «Solitario» es un reto sin rivales contra el pozo (confirmado por el usuario).
- El modo pista viene apagado por omisión; mostrar la suma de lo colocado y explicar por qué se
  rechazó una jugada no cuentan como pistas.
- Partidas de 2 a 4 jugadores en total (personas más bots), lo habitual para esta variante.
- Las fichas de la mesa nunca vuelven a un atril: al reorganizar, todas deben quedar en la mesa
  (regla común del género).
- La regla de pozo vacío, el valor del comodín (30) y la bajada inicial de 30 puntos son las más
  comunes del género y se toman por omisión.
- El modo en línea es entre pares, sin servidor propio ni cuentas, con un anfitrión que valida,
  como fija la constitución.
- El juego no es competitivo: mostrar la semilla en modos locales se acepta aunque permita hacer
  trampa calculando el pozo.
- La puntuación entre manos se lleva solo durante la partida; no hay historial ni clasificaciones
  entre partidas, salvo la mejor marca de solitario.
- Lo general (accesibilidad, guardado versionado, validación de datos externos, tema claro y
  oscuro, textos en español) lo cubre la constitución y no se repite aquí.
