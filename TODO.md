# Pendientes de openboard

La idea: que cualquier persona pueda **jugar** y también **aportar**, aunque no sepa programar. Cada punto se piensa primero para quien solo juega y después para quien programa.

Las piezas que van en todos los juegos (botones, pantallas, formularios) viven en `comun/`, para que se vean y funcionen igual en todos. Cada punto grande se convierte en una spec con `/speckit-specify` antes de implementarse.

## 0. Antes de todo

- [ ] Elegir licencia: MIT o GPL-3.0 para el código, CC BY o CC BY-SA para el arte y los textos.
- [ ] Publicar el repo en GitHub y el sitio en GitHub Pages, para que se pueda jugar desde un enlace, sin descargar nada.
- [ ] Portada (`index.html` en la raíz) con la lista de juegos, que comparta estilo con ellos.
- [ ] `CONTRIBUTING.md` en lenguaje sencillo: «Cómo ayudar sin programar» primero y «Cómo ayudar programando» después.

## 1. Reportar errores y sugerir ideas fácilmente

- [x] **A dónde llegan los reportes** (decidido el 2026-12-05): por los dos caminos.
  - **Formulario sin cuenta,** la opción principal y la que se ve primero. Es para quien no tiene cuenta de GitHub.
  - **Enlace «Abrir en GitHub»** con la issue ya llena (título, tipo y datos técnicos), para quien sí tiene cuenta.
- [ ] Elegir el servicio del formulario (Tally, Google Forms u otro) que se pueda llenar sin cuenta y sin publicidad.
- [ ] Definir cómo pasan las respuestas del formulario a issues: a mano al principio, y después automático si el volumen lo pide.
- [ ] **Botón «Reportar o sugerir»** en el inicio y en el menú de cada juego, en el mismo lugar en todos (`comun/ui.js`).
- [ ] **Formulario corto y en español,** con tres opciones: «Algo no funciona», «Tengo una idea» y «No entendí una regla». Solo pide lo indispensable: qué pasó y qué esperabas.
- [ ] **Datos técnicos automáticos,** sin pedírselos a la persona: juego, versión, navegador, tamaño de pantalla y el **código de la partida** (la semilla o el enlace de estado), para poder reproducir el error. Se muestran antes de enviar y se pueden quitar. Nunca se manda nada personal.
- [ ] **Captura de pantalla opcional,** procesada en el navegador.
- [ ] **Plantillas de issue** en `.github/ISSUE_TEMPLATE/` con los mismos tres tipos, en lenguaje sencillo, y etiquetas que lleven el mismo nombre que el formulario.
- [ ] **Avisar a quien reportó.** Si dejó un contacto opcional, se le avisa cuando se resuelve.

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

## 5. Para quien programa

- [ ] Integración continua en GitHub Actions: `npm run check`, las pruebas de todos los juegos y las pruebas de humo en cada pull request.
- [ ] Etiqueta «buena primera tarea» en issues pequeñas y bien explicadas.
- [ ] Una guía corta para crear un juego nuevo con spec-kit dentro de openboard.
