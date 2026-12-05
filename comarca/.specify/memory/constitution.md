<!--
Sync Impact Report
- Versión: (plantilla sin versión) → 1.0.0
- Principios: los 5 marcadores de la plantilla se reemplazan por 7 principios, tomados de la
  sección «Principios» de ../guias-juegos-de-mesa.md:
  I. Las reglas viven aparte de la pantalla
  II. Abrir y jugar
  III. Partidas repetibles y compartibles
  IV. Nunca se pierde lo del jugador
  V. Todo lo que llega de fuera se valida
  VI. Se juega con cualquier mano
  VII. Juegos
- Secciones añadidas: «Restricciones técnicas», «Flujo de trabajo y calidad», «Gobierno».
- Secciones quitadas: ninguna.
-->

# Constitución del juego de mesa en el navegador

## Core Principles

### I. Las reglas viven aparte de la pantalla

- Un módulo de reglas (`core.js`) DEBE decidir qué jugadas son válidas, qué pasa al hacerlas,
  cuándo termina la partida y quién gana.
- `core.js` NO DEBE tocar el DOM, la red ni `localStorage`, y DEBE cargarse tanto en el navegador
  (`window.XCore`) como en Node (`module.exports`).
- La interfaz NO DEBE decidir reglas por su cuenta: solo consulta al núcleo y dibuja.

Razón: así las reglas se prueban desde la terminal y la interfaz se puede cambiar sin romperlas.

### II. Abrir y jugar

- El juego DEBE ser una página estática que funciona al abrir `index.html`, incluso como
  `file://`.
- NO DEBE requerir compilación, servidor propio ni cuenta de usuario.
- Las dependencias se evitan. Si se usa alguna, DEBE cargarse por CDN y el juego DEBE seguir
  funcionando sin ella.

Razón: cualquiera puede jugar sin instalar nada, y el proyecto sigue vivo sin infraestructura.

### III. Partidas repetibles y compartibles

- Todo el azar DEBE salir de una semilla, mediante un generador con semilla. `Math.random` NO
  DEBE usarse dentro de las reglas.
- La misma semilla DEBE producir el mismo reparto, el mismo orden y las mismas tiradas.
- La semilla DEBE ser legible: unos 6 caracteres sin caracteres ambiguos (sin 0/O ni 1/I/L).

Razón: una partida se puede repetir, depurar y compartir con un enlace o dictándola.

### IV. Nunca se pierde lo del jugador

- Lo que el jugador juega o diseña DEBE guardarse solo en su navegador.
- Todo formato guardado (`localStorage`, `.json`, código en la URL) DEBE llevar número de versión,
  y lo guardado con versiones anteriores DEBE seguir abriéndose mediante migraciones.
- Abrir el enlace de otra persona NO DEBE sobrescribir el progreso propio.

Razón: el trabajo del jugador vale más que cualquier cambio de formato.

### V. Todo lo que llega de fuera se valida

- La URL, los archivos abiertos y los mensajes de otros jugadores en línea son datos no confiables.
- Todo dato externo DEBE revisarse contra las reglas (tipos, rangos, que las piezas existan, que
  sea su turno). Lo inválido DEBE ignorarse sin romper la partida.

Razón: un enlace mal copiado o un par malicioso no deben poder dañar el estado del juego.

### VI. Se juega con cualquier mano

- Ratón, dedo y teclado DEBEN permitir hacer las mismas jugadas.
- El juego DEBE funcionar en un celular en vertical (360 px de ancho, botones de al menos 44 px)
  y en una pantalla grande. Nada DEBE depender de pasar el ratón por encima.
- Los jugadores DEBEN distinguirse por algo más que el color (forma o letra), y se DEBEN cumplir
  `aria-label` en botones de solo icono, foco visible y contraste suficiente.

Razón: el juego es para cualquiera, en cualquier dispositivo.

### VII. Juegos propios

- Se PUEDEN usar mecánicas y géneros de cualquier juego (colocar fichas, comerciar, construir en
  un tablero de casillas, subastar, etc.).
- El juego DEBE tener arte propio.
- El nombre de la carpeta del proyecto es solo una
  referencia de trabajo, no el nombre del juego.
- Si el jugador sube una foto o un archivo de su propio tablero, se DEBE procesar en su navegador
  y NO DEBE publicarse.

Razón: el proyecto toma ideas de un género sin fines comerciales.

## Restricciones técnicas

- **Tres capas:** reglas (`core.js`), interfaz (`index.html`, con su CSS y JS dentro) y red
  (dentro de la interfaz). Solo la interfaz toca la pantalla; la red no confía en lo que recibe.
- **Estado como datos planos:** objetos y arreglos copiables y serializables. Las jugadas son
  funciones `estado → estado` o mutaciones fáciles de deshacer.
- **Persistencia:** `localStorage` con claves versionadas, siempre envuelto en `try`. Guardar y
  abrir la partida como `.json` con el mismo serializador.
- **Deshacer y rehacer** con instantáneas serializadas en una pila limitada (unas 300).
- **Rendimiento:** cada jugada DEBE responder en menos de 100 ms. Los cálculos más pesados (IA,
  búsquedas) DEBEN ir en un Web Worker con indicador de progreso y opción de cancelar.
- **Modos de juego:** solitario, varios en un dispositivo (2–6) y en línea entre pares sin
  servidor propio, según lo pida la spec.
- **En línea:** el anfitrión tiene el estado verdadero; los invitados solo envían intenciones y el
  anfitrión las valida. Entrar, salir y reconectarse no rompen la partida. El mensaje de estado
  lleva la versión del protocolo.
- **Interfaz:** tablero en SVG con `viewBox` en unidades de casilla; textos en español, claros y
  sin jerga; avisos breves (toasts), nunca `alert`; tema claro y oscuro; se respeta
  `prefers-reduced-motion`. El 3D o las animaciones son una capa opcional sobre el 2D.

## Flujo de trabajo y calidad

- **Specs:** `/speckit-specify` describe solo lo propio del juego (componentes, reglas, condición
  de victoria y modos). Lo general lo cubre esta constitución y `../guias-juegos-de-mesa.md`.
- **Pruebas del núcleo en Node,** sin navegador: jugadas válidas e inválidas, fin de partida,
  puntuación y que la misma semilla dé siempre el mismo resultado.
- **Ida y vuelta de todo formato:** `decode(encode(x)) == x` para la URL, el `.json` y
  `localStorage`, con cientos de estados al azar. Los formatos viejos DEBEN migrar bien.
- **Datos malos:** códigos truncados, JSON roto y mensajes de red fuera de rango NO DEBEN romper
  nada.
- **Prueba de humo** en Chromium sin interfaz: carga la página, juega una partida corta y verifica
  que la consola no tenga errores.
- **Antes de cada commit:** `node --check` en cada script y todas las pruebas en verde.
- **Antes de implementar:** revisar `/speckit-tasks` contra la checklist de
  `../guias-juegos-de-mesa.md`.

## Gobierno

- Esta constitución prevalece sobre cualquier otra práctica del proyecto. Cada plan
  (`/speckit-plan`) DEBE incluir una revisión de cumplimiento contra ella.
- Si una spec necesita romper un principio, DEBE decirlo explícitamente y justificarlo; la
  excepción vale solo para esa spec.
- **Enmiendas:** se hacen con `/speckit-constitution`, dejando el motivo en el Sync Impact Report
  y actualizando la fecha de última enmienda.
- **Versionado semántico:** MAJOR al quitar o redefinir un principio de forma incompatible; MINOR
  al añadir un principio o sección o ampliar una guía de forma material; PATCH para aclaraciones y
  redacción.
- Las guías detalladas de desarrollo están en `../guias-juegos-de-mesa.md`. Si contradicen esta
  constitución, prevalece la constitución.

**Version**: 1.0.0 | **Ratified**: 2026-12-03 | **Last Amended**: 2026-12-03
