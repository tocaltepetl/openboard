<!--
Sync Impact Report
- Versión: (sin constitución) → 1.0.0
- Constitución retroactiva: Rebote se construyó antes de usar spec-kit (desde 2026-11-30). Se
  adopta la misma base que ../comarca y ../escalera, tomada de la sección «Principios» de
  ../guias-juegos-de-mesa.md:
  I. Las reglas viven aparte de la pantalla
  II. Abrir y jugar
  III. Partidas repetibles y compartibles
  IV. Nunca se pierde lo del jugador
  V. Todo lo que llega de fuera se valida
  VI. Se juega con cualquier mano
  VII. Juegos propios
- Secciones añadidas: «Restricciones técnicas», «Flujo de trabajo y calidad», «Gobierno».
- Ajustes propios de un juego de robots que deslizan respecto a los hermanos:
  - Tablero en SVG con `viewBox` en unidades de casilla; información perfecta (no hay nada oculto).
  - La semilla reproduce el tablero, la posición de los robots y el orden de los objetivos.
  - El taller de tableros (diseñar, imprimir en 3D, tablero desde una foto) es parte del juego: las
    exportaciones se calculan en `core.js` y se generan en el navegador.
- Incumplimientos conocidos al ratificar (los resuelve ../specs/002-alineacion-guias):
  - Las reglas de la partida (rondas, apuestas, demostración, puntos) viven en `index.html`.
  - `randomBoard`, `randomRobots` y el barajado sin semilla usan `Math.random`.
  - Sin pantalla de inicio, sin Esc, botones de menos de 44 px y sin selector de tema.
  - La tipografía se descarga de Google Fonts.
- TODOs pendientes: ninguno.
-->

# Constitución de Rebote

## Core Principles

### I. Las reglas viven aparte de la pantalla

- Un módulo de reglas (`core.js`) DEBE decidir cómo se desliza cada robot, cuándo se alcanza un
  objetivo, cómo avanza la partida (rondas, apuestas, demostraciones), cómo se puntúa y quién gana.
- `core.js` NO DEBE tocar el DOM, la red ni `localStorage`, y DEBE cargarse tanto en el navegador
  (`window.RRCore`) como en Node (`module.exports`).
- La interfaz NO DEBE decidir reglas por su cuenta: solo consulta al núcleo y dibuja.

Razón: así las reglas se prueban desde la terminal y la interfaz se puede cambiar sin romperlas.

### II. Abrir y jugar

- El juego DEBE ser una página estática que funciona al abrir `index.html`, incluso como
  `file://`.
- NO DEBE requerir compilación, servidor propio ni cuenta de usuario.
- Las dependencias se evitan. Si se usa alguna (la vista 3D, la red entre pares), DEBE cargarse por
  CDN y el juego DEBE seguir funcionando sin ella.

Razón: cualquiera puede jugar sin instalar nada, y el proyecto sigue vivo sin infraestructura.

### III. Partidas repetibles y compartibles

- Todo el azar DEBE salir de una semilla, mediante un generador con semilla. `Math.random` NO
  DEBE usarse dentro de las reglas.
- La misma semilla DEBE producir el mismo tablero, los mismos robots y el mismo orden de objetivos.
- La semilla DEBE ser legible: unos 6 caracteres sin caracteres ambiguos (sin 0/O ni 1/I/L).
- El código para compartir DEBE llevar el tablero tal cual (aunque se haya editado) y el estado de
  la partida.

Razón: una partida se puede repetir, depurar y compartir con un enlace o dictándola.

### IV. Nunca se pierde lo del jugador

- Lo que el jugador juega o diseña DEBE guardarse solo en su navegador.
- Todo formato guardado (`localStorage`, `.json`, código en la URL) DEBE llevar número de versión,
  y lo guardado con versiones anteriores DEBE seguir abriéndose mediante migraciones.
- Abrir el enlace de otra persona NO DEBE sobrescribir el tablero propio sin poder deshacerlo.

Razón: el trabajo del jugador vale más que cualquier cambio de formato.

### V. Todo lo que llega de fuera se valida

- La URL, los archivos abiertos, las fotos y los mensajes de otros jugadores en línea son datos no
  confiables.
- Todo dato externo DEBE revisarse contra las reglas (tipos, rangos, que las casillas existan, que
  sea su turno de demostrar). Lo inválido DEBE ignorarse sin romper la partida.

Razón: un enlace mal copiado o un par malicioso no deben poder dañar el estado del juego.

### VI. Se juega con cualquier mano

- Ratón, dedo y teclado DEBEN permitir hacer las mismas jugadas.
- El juego DEBE funcionar en un celular en vertical (360 px de ancho, botones de al menos 44 px)
  y en una pantalla grande. Nada DEBE depender de pasar el ratón por encima.
- Los robots y los objetivos DEBEN distinguirse por algo más que el color (número de tecla, forma),
  y se DEBEN cumplir `aria-label` en botones de solo icono, foco visible y contraste suficiente.

Razón: el juego es para cualquiera, en cualquier dispositivo.

### VII. Juegos propios

- Se PUEDEN usar mecánicas y géneros de cualquier juego (robots que deslizan hasta chocar,
  apuestas de número de movimientos, reloj de arena).
- El juego DEBE tener nombre, arte y textos propios, y NO DEBE imitar una marca: ni en la interfaz,
  ni en los archivos que exporta, ni en el código.
- Si el jugador sube una foto o un archivo de su propio tablero, se DEBE procesar en su navegador
  y NO DEBE publicarse.

Razón: el proyecto toma ideas de un género sin fines comerciales.

## Restricciones técnicas

- **Tres capas:** reglas (`core.js`), interfaz (`index.html`, con su CSS y JS dentro, más
  `photo.js` para la foto) y red (dentro de la interfaz). Solo la interfaz toca la pantalla; la red
  no confía en lo que recibe.
- **Estado como datos planos:** objetos y arreglos copiables y serializables. Las jugadas son
  funciones `estado → estado` o mutaciones fáciles de deshacer.
- **Persistencia:** `localStorage` con claves versionadas (`rr-project-v2`, `rr-params-v2`),
  siempre envuelto en `try`. Guardar y abrir el proyecto como `.json` con el mismo serializador.
- **Deshacer y rehacer** con instantáneas serializadas en una pila limitada (unas 300).
- **Rendimiento:** cada movimiento DEBE responder en menos de 100 ms. El solucionador DEBE ir en
  un Web Worker, con cancelación, y caer al hilo principal solo si no hay Worker.
- **Modos de juego:** solitario, varios en un dispositivo y en línea entre pares sin servidor
  propio.
- **En línea:** el anfitrión tiene el estado verdadero; los invitados solo envían intenciones
  (apostar, mover, rendirse) y el anfitrión las valida. Entrar, salir y reconectarse no rompen la
  partida. El mensaje de estado lleva la versión del protocolo.
- **Interfaz:** tablero en SVG con `viewBox` en unidades de casilla; textos en español, claros y
  sin jerga; avisos breves (toasts), nunca `alert`; tema claro y oscuro; se respeta
  `prefers-reduced-motion`. La vista 3D es una capa opcional sobre el 2D.
- **Sistema visual común:** colores, tipografía, botones, pantallas y atajos DEBEN seguir los de
  la familia (`../comarca`, `../escalera`) en cuanto exista la guía visual común.

## Flujo de trabajo y calidad

- **Specs:** `/speckit-specify` describe solo lo propio del juego. Lo general lo cubre esta
  constitución y `../guias-juegos-de-mesa.md`.
- **Pruebas del núcleo en Node,** sin navegador: deslizamiento (muros, robots, casillas
  bloqueadas, espejos), solucionador (soluciones válidas y mínimas), avance de la partida y que la
  misma semilla dé siempre el mismo resultado.
- **Ida y vuelta de todo formato:** `decode(encode(x)) == x` para el código de la URL, el `.json`
  y `localStorage`, con cientos de estados al azar y en todos los tamaños. Los formatos viejos
  DEBEN migrar bien.
- **Datos malos:** códigos truncados, JSON roto y mensajes de red fuera de rango NO DEBEN romper
  nada.
- **Prueba de humo** en Chromium sin interfaz: carga la página, juega una partida corta y verifica
  que la consola no tenga errores.
- **Antes de cada commit:** `npm run check` y `npm test` en verde.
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

**Version**: 1.0.0 | **Ratified**: 2026-12-05 | **Last Amended**: 2026-12-05
