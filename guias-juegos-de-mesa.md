# Guías generales para juegos de mesa en el navegador

## Propósito

Estas guías dicen cómo se construye cualquier juego de mesa para el navegador. Cubren lo que vale para todos los juegos, no las reglas de uno en particular.

Cómo usarlas con Spec Kit:

1. **Constitución.** Pasa la sección «Principios» a `/speckit.constitution`. Queda guardada en `.specify/memory/constitution.md` y cada plan se revisa contra ella.
2. **Spec de cada juego.** En `/speckit.specify` describe solo lo propio del juego: componentes, reglas, cómo se gana y qué modos tendrá. Todo lo demás ya lo cubre este documento.
3. **Plan y tareas.** En `/speckit.plan`, usa las secciones de arquitectura, estado, modos, interfaz y pruebas como restricciones técnicas. Antes de implementar, revisa `/speckit.tasks` con la checklist del final.

Si un juego necesita romper una guía, se dice en su spec y se explica por qué.

## Principios

1. **Las reglas viven aparte de la pantalla.** Un módulo de reglas, sin DOM y sin red, decide qué jugadas son válidas, qué pasa al hacerlas y quién gana. La interfaz solo le pregunta y dibuja.
2. **Abrir y jugar.** El juego es una página estática: se abre el `index.html` y funciona. No hay que compilar, ni tener servidor propio, ni crear cuenta. Se evitan las dependencias; si hace falta alguna, se carga por CDN y el juego funciona sin ella.
3. **Una partida se puede repetir y compartir.** Todo el azar sale de una semilla.
4. **Nunca se pierde lo del jugador.** Lo que juega o diseña se guarda solo en el navegador. Los formatos llevan número de versión y lo guardado con versiones anteriores se sigue abriendo. Abrir el enlace de otra persona no pisa lo propio.
5. **Todo lo que llega de fuera se valida.** La URL, los archivos y los mensajes de otros jugadores en línea son datos no confiables. Se revisan contra las reglas, y lo inválido se ignora sin romper la partida.
6. **Se juega con cualquier mano.** Ratón, dedo y teclado hacen lo mismo. El juego funciona en un celular en vertical y en una pantalla grande.
7. **Juegos propios.** Se pueden usar mecánicas de cualquier género o juego.

## Arquitectura

Cada juego tiene tres capas, y solo la de arriba toca la pantalla:

| Capa     | Archivo               | Qué hace                                                                                                          | Qué no hace                           |
| -------- | --------------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| Reglas   | `core.js`             | Modelo del estado, jugadas válidas, aplicar una jugada, fin de partida, puntuación, IA o solucionador, serializar | Tocar el DOM, la red o `localStorage` |
| Interfaz | `index.html`          | Dibujar, recibir clics, toques y teclas, guardar en el navegador, mostrar avisos                                  | Decidir reglas por su cuenta          |
| Red      | dentro de la interfaz | Llevar jugadas y estado entre jugadores                                                                           | Confiar en lo que recibe              |

- **El núcleo funciona en el navegador y en Node:** `window.XCore` en el navegador y `module.exports` en Node. Así se prueba desde la terminal sin abrir la página.
- **Estado como datos planos:** objetos y arreglos que se pueden copiar y serializar. Las jugadas son funciones `estado → estado` o mutaciones fáciles de deshacer.
- **Cálculos pesados en un Web Worker** (IA, búsqueda de soluciones), con cancelación. La interfaz nunca se congela.
- **Una sola página.** El CSS y el JS de la interfaz van dentro de `index.html`, y en archivos aparte solo lo que se reutiliza o pesa mucho. Funciona abierta como `file://`.
- **El 3D o las animaciones son una capa opcional** encima del 2D: si fallan o se desactivan, el juego sigue.
- **Los servicios del sitio son opcionales.** El sitio publicado (`juegos.tocaltepetl.org`) puede tener servicios en un Worker, como el formulario de reportes. Ningún juego depende de ellos para jugarse: si fallan, o si el juego se abre como `file://`, se ofrece una alternativa (por ejemplo, el enlace a GitHub).

## Estado, azar y compartir

- **Azar con semilla.** Nunca se llama a `Math.random` dentro de las reglas: se usa un generador con semilla (por ejemplo, FNV-1a para pasar el texto a número y mulberry32 para la secuencia). La misma semilla da el mismo reparto, el mismo orden y las mismas tiradas.
- **Semilla legible.** Unos 6 caracteres sin ambiguos (sin 0/O ni 1/I/L), fáciles de dictar.
- **Persistencia.** `localStorage` con claves versionadas (`juego-proyecto-v2`). Se envuelve en `try`, porque puede no existir. Cada formato nuevo trae su migración desde el anterior.
- **Deshacer y rehacer** con instantáneas serializadas en una pila limitada (unas 300).
- **Archivo:** guardar y abrir el estado como `.json`, con el mismo serializador.

## Modos de juego

| Modo                     | Quién | Cómo se sincroniza                                  | Puntos a cuidar                                                     |
| ------------------------ | ----- | --------------------------------------------------- | ------------------------------------------------------------------- |
| Solitario                | 1     | No hace falta                                       | Cronómetro, mejor resultado, ver la solución                        |
| Varios en este dispositivo | 2–6 | Turnos en la misma pantalla                         | Nombres y colores por jugador; que quede claro de quién es el turno |
| En línea                 | 2–6   | Entre pares (WebRTC o similar), sin servidor propio | Anfitrión con autoridad; los invitados solo proponen                |

Reglas para el modo en línea:

- **El anfitrión manda.** Tiene el estado verdadero y lo reenvía agrupado, unas pocas veces por segundo como mucho, solo cuando cambia, y además cada pocos segundos por si se perdió un mensaje.
- **Los invitados envían intenciones** («muevo X», «apuesto 7»). El anfitrión las valida con las reglas y las aplica o las descarta.
- **Todo mensaje recibido se valida:** tipos, rangos, que las piezas existan, que sea su turno. Ante datos raros, se ignoran.
- **Entrar, salir y reconectarse** no rompen la partida: quien falta pierde su turno y quien vuelve recibe el estado completo.
- **Código de sala corto** para compartir, y un aviso claro cuando el anfitrión cierra la sala.
- **Mismo protocolo en todos.** Anfitrión e invitados deben usar la misma versión del juego; el mensaje de estado lleva su versión.

## Interfaz y experiencia

- **Tablero en SVG**, escalable y nítido en cualquier pantalla, con `viewBox` en unidades de casilla.
- **Tres maneras de jugar lo mismo:** clic, arrastrar con el dedo o el ratón, y teclado. Las teclas numéricas eligen pieza y las flechas la mueven; Z deshace y Enter confirma. El número de tecla se ve junto a cada pieza.
- **Celular primero.** Funciona en vertical a 360 px de ancho y los botones miden al menos 44 px. Nada depende de pasar el ratón por encima.
- **Lo importante, a la vista:** objetivo actual, turno, jugadas hechas y tiempo. Los avisos son breves (toasts) y nunca usan `alert`.
- **Modos de pantalla separados** (jugar, diseñar, imprimir o exportar, si aplica). Al jugar se oculta lo que no sirve para jugar.
- **Colores con significado:** cada jugador o pieza tiene su color, y se distingue también por forma o letra (daltonismo). Hay tema claro y oscuro.
- **Accesibilidad básica:** `aria-label` en los botones de solo icono, foco visible y contraste suficiente.
- **Idioma:** los textos de la interfaz en español, claros y sin jerga. Las reglas se explican en una pantalla corta, con un ejemplo.
- **Animación con propósito:** mostrar el recorrido de una jugada o una traza que se desvanece. Se respeta `prefers-reduced-motion`.

## Sistema visual y de interacción

Todos los juegos se ven y se manejan igual fuera de la mesa. Lo común vive en `comun/base.css` y `comun/ui.js` (`window.OpenBoardUI`). Como cada juego es una sola página, no se enlazan: `npm run sync` copia su contenido dentro de cada `index.html` (la portada de la raíz incluida), entre las marcas `/* openboard:comun:inicio */` y `/* openboard:comun:fin */`, y `npm run check` falla si alguna copia quedó vieja. Se edita el original, nunca la copia.

**Colores.** Variables con el mismo nombre en todos los juegos:

| Variable       | Para qué                   | Claro     | Oscuro    |
| -------------- | -------------------------- | --------- | --------- |
| `--bg`         | Fondo de la página         | `#f4efe4` | `#17191c` |
| `--panel`      | Paneles, botones, diálogos | `#fffaf0` | `#22252a` |
| `--ink`        | Texto                      | `#23201a` | `#ece7dc` |
| `--muted`      | Texto secundario           | `#5e574a` | `#b3ab9b` |
| `--line`       | Bordes y separadores       | `#cfc4ad` | `#3c4047` |
| `--accent`     | Acción principal, turno    | `#1f5f8b` | `#6fb3e6` |
| `--accent-ink` | Texto sobre el acento      | `#ffffff` | `#0d1b26` |
| `--bad`        | Error, peligro             | `#b3261e` | `#ff8a80` |
| `--ok`         | Éxito                      | `#2e7d32` | `#81c784` |
| `--focus`      | Foco y selección           | `#e0a000` | `#ffc533` |
| `--shadow`     | Sombra de lo que flota     | `0 2px 8px rgba(0,0,0,.15)` | `0 2px 8px rgba(0,0,0,.5)` |
| `--toast`, `--toast-ink`, `--toast-warn` | Avisos: fondo, texto y borde de advertencia | `#23201a`, `#fffaf0`, `#ff6b5b` | `#ece7dc`, `#17191c`, `#b3261e` |

- **Tema:** `<html data-theme="auto|light|dark">`. En `auto` manda `prefers-color-scheme`. `OpenBoardUI` pone además `data-scheme="light|dark"` con el tema que quedó, y así cada juego escribe sus colores oscuros una sola vez (`:root[data-scheme="dark"] { … }`).
- **Cada juego define aparte solo los colores de su mesa** (fieltro, fichas, mar, jugadores) con nombres propios. Una ambientación cambia esos colores y, si hace falta, `--accent`; nunca el resto.

**Tipografía.** La del sistema (`system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`), a 16 px. Números con `tabular-nums` donde cambian (contadores, relojes). No se descargan fuentes.

**Medidas.** Botones y campos de al menos 44 px de alto y de ancho. Esquinas de 10 px en controles y de 14 px en tarjetas y diálogos. Espacios de la escala 4, 8, 12, 16, 24 y 32 px (`--s1` a `--s6`). Las pantallas de menú miden 720 px de ancho como mucho.

**Pantallas.** Inicio → Configurar → Jugar, y Reglas desde el inicio y desde el menú de la partida. Cada una es una `<section class="screen">` y solo se ve una a la vez (`OpenBoardUI.showScreen`). El inicio tiene el nombre, una línea que dice de qué trata, «Continuar partida» si hay una guardada, los modos como botones grandes con subtítulo (`.ob-big`) y, al pie, «Abrir partida», «Reglas» y los ajustes. Las herramientas (diseñar, imprimir) van en pantallas aparte de Jugar.

**Nombres de los modos**, iguales en todos los juegos: «Solitario», «Contra la computadora», «Varios en este dispositivo», «En línea» y «Diseñar un tablero», cuando existan. Al pie, «Reglas» y «Abrir partida». El modo más jugado puede ir primero, como botón primario.

**Teclas comunes.**

| Tecla   | Qué hace                                                                                     |
| ------- | -------------------------------------------------------------------------------------------- |
| Z       | Deshacer                                                                                     |
| Mayús+Z | Rehacer                                                                                      |
| Esc     | Cerrar el diálogo abierto o volver a la pantalla anterior; en la mesa, soltar lo que se tiene, nunca salir de ella |
| M       | Menú de la partida                                                                           |
| R       | Reglas, desde el inicio                                                                      |
| ?       | Lista de atajos                                                                              |

- En el inicio, cada modo tiene su letra (la inicial, o la primera que no choque), subrayada en el nombre.
- Los atajos se ven con la etiqueta de tecla (`<kbd>`, como en Comarca) dentro del botón, con `aria-keyshortcuts`. Si falta espacio, la etiqueta se oculta en pantallas táctiles, pero la tecla sigue funcionando.
- Esc usa una pila: cada diálogo que se abre apila su «cerrar», y cada pantalla marca con `data-esc` el botón que la deja. Un `<dialog>` abierto se cierra con su propio Esc. Ningún atajo actúa mientras se escribe en un campo, ni sobre un botón oculto o apagado.
- **Esc nunca saca de la mesa** con una partida en curso: para volver al inicio están el botón ← y el menú. Si salir afecta a otras personas (cerrar la sala en línea como anfitrión), se pregunta antes.
- Un botón que no se puede usar pero explica por qué al pulsarlo lleva `aria-disabled="true"` (borde punteado, texto gris). Uno que no hace nada lleva `disabled`.

**Avisos breves (toasts).** Abajo a la izquierda, encima de todo, sin tapar los controles principales. Duran 3,5 s (5 s las advertencias, que llevan borde rojo) y se ven 4 como mucho (2 en celular). El contenedor tiene `role="status"` y `aria-live="polite"`. Nunca `alert`, `confirm` ni `prompt`: lo que pide una decisión va en un diálogo propio.

**Ajustes comunes,** en el inicio: tema (Automático, Claro, Oscuro), «Sin animaciones» y «Sonido», si el juego tiene. «Sin animaciones» se suma a `prefers-reduced-motion`: con cualquiera de los dos se quitan las animaciones y lo que dependía de ellas queda en su estado final. Se guardan en `localStorage` con claves compartidas (`openboard-tema`, `openboard-sin-animaciones`, `openboard-sonido`), así que valen en todos los juegos. Los ajustes propios del juego llevan su prefijo (`comarca-…`).

## Pruebas y calidad

- **El núcleo se prueba en Node,** sin navegador: jugadas válidas e inválidas, fin de partida, puntuación, y que la misma semilla dé siempre el mismo resultado.
- **Ida y vuelta de todo formato:** `decode(encode(x)) == x` para el código de la URL, el `.json` y `localStorage`, con cientos de estados al azar y en todos los tamaños. Los formatos viejos deben migrar bien.
- **Datos malos:** códigos truncados, JSON roto y mensajes de red con valores fuera de rango no deben romper nada.
- **En el navegador:** una prueba de humo con Chromium sin interfaz que cargue la página, juegue una partida corta y revise que la consola no tenga errores.
- **Rendimiento:** responder a una jugada en menos de 100 ms. Lo que tarde más va en un Worker, con indicador de progreso y opción de cancelar.
- **Antes de cada commit:** `node --check` en cada script y que las pruebas pasen.

## Originalidad y propiedad intelectual

- **Sí:** mecánicas y géneros (colocar fichas, deducir, subastar, carreras, robots que deslizan), reglas propias o variantes, y arte, nombres y textos propios.
- **No:** el nombre, el logo, las ilustraciones, nombres de personajes de un juego existente, a no ser que se cambie el nombre.
- **Diseños del usuario:** si el jugador sube una foto o un archivo de su propio tablero para jugarlo, se procesa en su navegador y no se publica.
- **El nombre de cada juego** es propio y no imita una marca.

## Forma de trabajo

Todos los juegos viven en el repo `openboard`, cada uno en su carpeta. Lo que comparten (estas guías y `comun/`) está en la raíz.

- **Worktrees para trabajo en paralelo.** Si dos cambios no dependen uno del otro y tocan archivos distintos (por ejemplo, las reglas de un juego y el sistema visual común), cada uno va en su propia rama y en su propio worktree (`git worktree add ../openboard-<tema> -b <rama>`). Se integra a `main` cuando sus pruebas pasan, y después se borra el worktree. Si el cambio es pequeño o los dos tocan los mismos archivos, se trabaja en una sola rama: un worktree no compensa los conflictos.
- **Subagentes cuando aportan.** Se le pasa a un subagente una tarea acotada que se pueda hacer sola: implementar una spec o una historia en su worktree, revisar un cambio con ojos frescos, o buscar algo en muchos archivos. Las tareas marcadas `[P]` en `/speckit.tasks` son buenas candidatas. El encargo dice qué spec seguir, qué archivos puede tocar y cuáles no, y cómo comprobar su trabajo (`npm run check`, `npm test`, `npm run smoke`). No se delega lo que necesita una decisión del usuario, ni lo que se hace más rápido directamente.
- **Antes de integrar:** las pruebas del juego que se tocó, en verde; si cambió `comun/`, las de todos los juegos.

## Checklist para cada juego nuevo

- [ ] La spec describe componentes, reglas, condición de victoria y modos, sin repetir estas guías
- [ ] `core.js` sin DOM, cargable en Node, con pruebas de reglas
- [ ] Azar solo desde la semilla; misma semilla, misma partida
- [ ] Código de estado versionado; la URL se actualiza sola; botón para copiar el enlace
- [ ] Guardado en `localStorage` con versión, migración y `try`
- [ ] Deshacer y rehacer
- [ ] Solitario funcionando; varios en un dispositivo y en línea, si la spec los pide
- [ ] En línea: el anfitrión valida todo; reconexión probada
- [ ] Jugable con ratón, toque y teclado; probado a 360 px
- [ ] Usa el bloque común de `comun/` (colores, pantallas, nombres de modos, teclas, avisos y ajustes); `npm run check` en la raíz pasa
- [ ] Prueba de humo en Chromium sin interfaz, sin errores en la consola
- [ ] Nombre, arte y textos propios
- [ ] Trabajo en paralelo en worktrees y con subagentes cuando aporta; pruebas en verde antes de integrar a `main`
