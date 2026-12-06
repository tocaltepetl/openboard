# Pendientes de openboard

La idea: que cualquier persona pueda **jugar** y también **aportar**, aunque no sepa programar. Cada punto se piensa primero para quien solo juega y después para quien programa.

Las piezas que van en todos los juegos (botones, pantallas, formularios) viven en `comun/`, para que se vean y funcionen igual en todos. Cada punto grande se convierte en una spec con `/speckit-specify` antes de implementarse.

## 0. Antes de todo

openboard es parte de la organización **tocaltepetl** y se publica en **`juegos.tocaltepetl.org`**, con una ruta por juego (`/comarca/`, `/rebote/`, `/escalera/`). Se reutiliza lo que ya tienen sus otros proyectos; ver `docs/decisiones.md`.

- [x] **Antes del primer push:** reescribir los correos del historial con `.mailmap` y `git filter-repo`, para que salga la dirección noreply y no el correo personal. Los commits nuevos se hacen con la cuenta `tocaltepetl-dev`.
- [x] Crear el repo `tocaltepetl/openboard` y subirlo.
- [x] Licencia **MIT** (la de la organización) para todo el repo. Si se quiere otra para el arte y los textos (CC BY o CC BY-SA), se decide aparte.
- [x] **Publicar en Cloudflare Workers** con archivos estáticos y el dominio propio `juegos.tocaltepetl.org`. Ya hay un borrador en `wrangler.jsonc`.
- [x] Copiar y adaptar los workflows de `camiones-basura-gdl`: `desplegar.yml`, `release.yml`, `pr-titulo.yml`, `vista-previa.yml` y `vista-previa-fork.yml`. Los títulos de PR siguen Conventional Commits.
- [x] **Conteo de visitas** con Cloudflare Web Analytics en la portada y en cada juego, más el aviso de transparencia (página, README y `docs/decisiones.md`).
- [x] Portada (`index.html` en la raíz) con la lista de juegos, que comparta estilo con ellos.
- [x] README con la sección «Contribuir», que enlaza al `CONTRIBUTING.md` común de tocaltepetl.
- [ ] Un `CONTRIBUTING.md` propio solo para lo específico de openboard: cómo ayudar sin programar y cómo crear un juego con spec-kit.
- [ ] Imagen para compartir (`og.png`) de la portada y de cada juego. Revisar que el `.gitignore` no la excluya.

## 1. Reportar errores y sugerir ideas fácilmente

- [x] **A dónde llegan los reportes** (decidido el 2026-12-05): por los dos caminos.
  - **Formulario sin cuenta,** la opción principal y la que se ve primero. Es para quien no tiene cuenta de GitHub.
  - **Enlace «Abrir en GitHub»** con la issue ya llena (título, tipo y datos técnicos), para quien sí tiene cuenta.
- [x] **Llevar `POST /api/solicitud` de `tocaltepetl/estado-gob` a openboard** (`estado-gob/src/solicitudes.js`). Un Worker recibe el formulario y abre la issue a nombre del bot, con la etiqueta `via-web`. Ya trae Turnstile, un límite por IP sin guardar la IP, un campo trampa y el texto libre dentro de bloques de código. No pide correo, y solo publica desde producción. Hecho como `POST /api/reporte` en `servicios/`.
  - [ ] **Activarlo en producción:** crear el widget de Turnstile para `juegos.tocaltepetl.org`, poner la clave de sitio en `comun/ui.js` (`REPORT.sitekey`) y los secretos `TURNSTILE_SECRET` y `GITHUB_TOKEN` en el Worker (ver `docs/decisiones.md`). Mientras tanto, el juego ofrece «Abrir en GitHub» y «Copiar reporte».
- [x] Si el formulario no está disponible (por ejemplo, al abrir el juego como `file://`), ofrecer el enlace a GitHub o copiar el reporte. Jugar nunca depende del formulario.
- [x] **Botón «Reportar o sugerir»** en el inicio y en el menú de cada juego, en el mismo lugar en todos (`comun/ui.js`).
- [x] **Formulario corto y en español,** con tres opciones: «Algo no funciona», «Tengo una idea» y «No entendí una regla». Solo pide lo indispensable: qué pasó y qué esperabas.
- [x] **Datos técnicos automáticos,** sin pedírselos a la persona: juego, versión, navegador, tamaño de pantalla y el **código de la partida** (la semilla o el enlace de estado), para poder reproducir el error. Se muestran antes de enviar y se pueden quitar. Nunca se manda nada personal.
- [ ] **Captura de pantalla opcional,** procesada en el navegador. Pendiente: la API de GitHub no adjunta imágenes a una issue, así que hace falta decidir dónde vive la imagen (por ejemplo, R2 con caducidad y un enlace en la issue) antes de hacerlo. Mientras tanto, quien usa «Abrir en GitHub» puede pegar su captura ahí.
- [x] **Plantillas de issue** en `.github/ISSUE_TEMPLATE/` con los mismos tres tipos, en lenguaje sencillo, y etiquetas que lleven el mismo nombre que el formulario.
- [x] **Seguimiento sin correo:** al enviar, la página da el enlace a la issue, como hace estado-gob. No se guardan datos personales.

## 2. Botón de «Guía» en cada juego

- [ ] **Botón «Guía»** con la misma tecla en todos los juegos. Está en el inicio y también **durante la partida**, sin perder el juego en curso.
- [ ] **El mismo formato en todas las guías:**
  - el objetivo en una frase;
  - cómo es un turno;
  - un ejemplo con dibujo;
  - los atajos de teclado;
  - preguntas frecuentes.
  Comarca y Escalera ya tienen pantalla de reglas; Rebote no tiene.
- [ ] **Ayuda según el momento:** «¿Qué puedo hacer ahora?», que explique la fase en la que está el jugador.
- [ ] **Guías fáciles de corregir para quien no programa:** el texto vive en un bloque claro y separado del código, y hay un enlace «Mejorar esta guía» que abre el editor web de GitHub en ese bloque.
- [ ] **Preguntas frecuentes que salen de los reportes:** cada reporte de «No entendí una regla» que se repite se convierte en una pregunta de la guía.

## 3. Demos interactivas de cada juego

- [ ] **Tutorial guiado:** una partida preparada con semilla fija, en pasos cortos. Resalta dónde tocar, pide una jugada concreta y no avanza hasta hacerla. Se sale con Esc.
- [ ] **«Mira una partida»:** una demo automática que se juega sola, con pausa y velocidad. Puede reutilizar lo que ya hacen las pruebas de humo (`?humo=`), que ya juegan partidas solas.
- [ ] **Abrir la demo con un enlace** (`?demo=1`), sin guardar sobre la partida ni los diseños propios.
- [ ] **Demo en la portada:** al elegir un juego, se ve unos segundos jugándose antes de entrar.
- [ ] **Una prueba de humo que recorra el tutorial completo,** para que no se rompa sin que nadie lo note.

## 4. Sección de juegos «beta»

- [ ] **Registro de juegos** (`juegos.json` en la raíz): nombre, carpeta, descripción, estado (`beta` o `estable`) y versión. La portada se arma con él. Marcar un juego como beta no lo mueve de carpeta, así sus enlaces no se rompen.
- [ ] **Portada con dos secciones:** «Juegos» y «En prueba (beta)». La segunda explica en una línea qué significa: puede tener errores y la opinión de quien juega ayuda mucho.
- [ ] **Etiqueta «Beta» dentro del juego,** junto al título, con el botón de reportar más visible.
- [ ] **Criterios para salir de beta:** cumple la checklist de `guias-juegos-de-mesa.md`, tiene guía y tutorial, y pasó un tiempo sin reportes graves abiertos.
- [ ] **«Propón un juego»:** una plantilla para quien no programa (nombre, cómo se gana, cómo es un turno, cuántos juegan). Esa propuesta sirve de entrada para `/speckit-specify`, y el juego que salga entra como beta.

## 5. Participar sin programar: proponer cambios y verlos antes de enviarlos

La persona edita dentro del juego, ve el resultado jugando y, si le gusta, lo envía. Muchas aportaciones son **datos** y no código: tableros, ambientaciones, variantes de reglas, textos de la guía. Así nadie ejecuta código ajeno.

- [ ] **Contenido como datos:** separar en archivos de datos versionados lo que se puede proponer en cada juego:
  - Rebote: tableros;
  - Comarca: ambientaciones y mapas;
  - Escalera: variantes de reglas;
  - todos: textos de la guía y preguntas frecuentes.
  El núcleo valida esos datos antes de usarlos (principio V).
- [ ] **Modo «Proponer un cambio»** en cada juego, con el mismo botón y el mismo recorrido para todos (`comun/`). Editar → probar jugando al instante → enviar. Rebote ya tiene un editor de tableros, y Comarca ya tiene ambientaciones y un editor de mapas.
- [ ] **Probar antes de enviar:** la propuesta se juega en la misma página, sin guardar sobre lo propio. También se puede compartir con un enlace (código de estado) para que otras personas la prueben antes de enviarla.
- [ ] **«Enviar propuesta»:** el Worker de reportes (mismo diseño que `/api/solicitud`) abre un **PR automático** con el archivo de datos y una descripción en lenguaje sencillo, con la etiqueta `propuesta` y `via-web`.
- [ ] **Validar en el servidor también:** el Worker y la integración continua revisan la propuesta con el mismo núcleo antes de abrir o aceptar el PR. Lo inválido se rechaza con un mensaje claro.
- [ ] **Vista previa del PR:** el workflow de vista previa publica la propuesta en su propia URL y la comenta en el PR. Quien la envió recibe ese enlace en la página, sin cuenta.
- [ ] **Seguimiento sin cuenta ni correo:** al enviar se muestra el enlace al PR (se puede leer sin cuenta) y en qué va: en revisión, aceptada o con cambios pedidos.
- [ ] **Una persona revisa e integra siempre;** nada se integra solo.
- [ ] Prueba de humo que recorra el flujo completo con una propuesta de ejemplo, hasta el paso antes de enviarla.

## 6. Privacidad en el modo en línea

- [ ] **Reemplazar el servidor público de PeerJS** por una conexión propia: un Worker con Durable Objects que solo une a los jugadores de una sala y no guarda nada. La política de privacidad de tocaltepetl no acepta llamadas a terceros con datos del usuario. Requiere enmendar la constitución de cada juego («sin servidor propio») y anotarlo en `docs/decisiones.md`. La conexión entre pares sigue siendo directa.
- [ ] Servir three.js (vista 3D de Rebote) desde el propio sitio en vez de unpkg, o anotar por qué se queda.

## 7. Para quien programa

- [ ] Integración continua en GitHub Actions: `npm run check`, las pruebas de todos los juegos y las pruebas de humo en cada pull request.
- [ ] Etiqueta «buena primera tarea» en issues pequeñas y bien explicadas.
- [ ] Una guía corta para crear un juego nuevo con spec-kit dentro de openboard.
- [ ] **Diálogo común en `comun/`** (`<dialog>` con título, texto y botones) y migrar a él los tres sistemas de diálogo actuales (Comarca `#dlg`, Rebote `#overlay`, Escalera `openModal`). Una spec y un subagente por juego.
- [ ] **Lista de atajos «?» generada sola** a partir de los atajos registrados con `OpenBoardUI.shortcut` (con una descripción por atajo), en lugar de las tres listas escritas a mano.
