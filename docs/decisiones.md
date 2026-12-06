# Decisiones

Registro de decisiones de openboard: qué se decidió, por qué y qué se descartó. Lo más nuevo va al final.

## Un solo repo para todos los juegos (2026-12-05)

- Comarca, Rebote y Escalera vivían en repos separados (`comarca`, `ricochet`, `escalera`). Se juntaron en `openboard`, cada uno en su carpeta y con su historial completo (`git filter-repo --to-subdirectory-filter`).
- Por qué: comparten la guía (`guias-juegos-de-mesa.md`) y el sistema visual (`comun/`). Un cambio común es un solo PR, y hay un solo sitio publicado y un solo lugar para reportar.
- Las carpetas usan los nombres propios de los juegos, no los de juegos comerciales.
- Se descartó un repo por juego: obligaba a copiar `comun/` entre repos o a publicarlo como paquete.

## Organización tocaltepetl (2026-12-05)

- openboard entra a la organización `tocaltepetl` y sigue sus reglas comunes (`.github`: CONTRIBUTING, código de conducta, privacidad).
- Por qué: la organización ya tiene lo que openboard necesita para que cualquiera juegue y aporte. Ya publica en Cloudflare con dominio propio, tiene vistas previas por PR y un formulario sin cuenta que abre issues (`estado-gob`).

## Dominio: juegos.tocaltepetl.org con una ruta por juego (2026-12-05)

- La portada está en `/` y cada juego en `/<carpeta>/`, igual que en el repo.
- Por qué:
  - un solo origen permite que el tema, «Sin animaciones» y el sonido (claves `openboard-…` en `localStorage`) valgan en todos los juegos;
  - un solo certificado, el que da Cloudflare gratis para un nivel de subdominio;
  - un juego nuevo o beta es solo una carpeta, sin tocar DNS.
- Se descartó `rebote.openboard.tocaltepetl.org` (un subdominio por juego): cada juego tendría su propio `localStorage`, el certificado gratis de Cloudflare no cubre dos niveles, y la dirección es larga de dictar.
- Se descartó `openboard` como subdominio: los demás proyectos de la organización tienen nombres en español. El repo sí conserva el nombre `openboard`.

## Despliegue en Cloudflare Workers con archivos estáticos (2026-12-05)

- `wrangler.jsonc` publica la raíz del repo como archivos estáticos. `.assetsignore` deja fuera pruebas, specs, documentación, configuración y `comun/` (su contenido ya va copiado dentro de cada página). No hay paso de compilación: los juegos se siguen abriendo como `file://`.
- Por ahora no hay Worker con código. El primero será el de los reportes (`/api/solicitud`, tomado de estado-gob). (Ya existe: ver «Reportar o sugerir sin cuenta».)
- Se publica solo desde GitHub Actions, con los workflows de `camiones-basura-gdl`:
  - `release.yml`: con cada push a `main` calcula la versión a partir de los commits (Conventional Commits). Si hay `feat` o `fix`, espera aprobación en el ambiente «production», despliega y crea el tag y el Release.
  - `desplegar.yml`: publica a mano un tag (para regresar a una versión) o `main`.
  - `vista-previa.yml` y `vista-previa-fork.yml`: una URL de vista previa en cada PR.
  - `pr-titulo.yml`: el título del PR sigue Conventional Commits.
  - `pruebas.yml` (propio de openboard): `npm run check`, `npm test` y `wrangler deploy --dry-run` en cada PR.
- Merge solo con squash, como en los demás repos de la organización: el título del PR queda como el commit en `main`, y de ahí salen la versión y las notas. Los merges anteriores al despliegue se quedan como están.
- La portada muestra la versión al pie (`class="ver"`), que el despliegue reemplaza; en local se ve «dev».
- `404.html` en la raíz para las rutas que no existen (`not_found_handling: "404-page"`).
- `compatibility_date` es 2026-11-17, la más nueva que acepta el wrangler fijado en los workflows (4.160.1). Para archivos estáticos no cambia nada.

## Reportes: formulario sin cuenta y enlace a GitHub (2026-12-05)

- La mayoría de quienes juegan no tienen cuenta de GitHub. El formulario dentro del juego es la vía principal, y el enlace a una issue ya llena es para quien sí tiene cuenta.
- El formulario usa el mismo diseño que `POST /api/solicitud` de estado-gob: Turnstile, límite por IP sin guardar la IP, campo trampa, texto libre en bloques de código, sin correo y sin base de datos. Solo producción abre issues.
- Los servicios del sitio son opcionales: si el formulario no está disponible, el juego ofrece el enlace a GitHub o copia el reporte.

## Íconos y logo (2026-12-05)

- Cada juego tiene su `favicon.svg` (y `apple-touch-icon.png` de 180 px para la pantalla de inicio) con una pieza propia: Comarca, una loseta hexagonal con un poblado; Rebote, un robot que se desliza hasta una pared; Escalera, fichas numeradas sobre el paño.
- El logo del sitio junta una pieza de cada juego sobre el azul de acento común (`assets/brand/logo.svg`). La versión con nombre está en `assets/brand/logo-horizontal-claro.svg` y `-oscuro.svg`, con el texto convertido a trazos para que no dependa de las fuentes instaladas. En la raíz van `favicon.svg`, `favicon.ico` y `apple-touch-icon.png`, porque algunos navegadores piden `/favicon.ico` aunque no esté enlazado.
- Son SVG hechos a mano con los colores que ya usa cada juego. Los PNG y el `.ico` se generan con Inkscape y ImageMagick.

## Portada para elegir el juego (2026-12-05)

- `index.html` en la raíz lista los juegos con su logo, de qué trata y sus modos. Cada uno abre con un clic o con su inicial (C, R, E), igual que los modos en el inicio de cada juego.
- Usa el mismo bloque común (`comun/base.css` y `comun/ui.js`, copiado por `npm run sync`) y los mismos ajustes de tema y «Sin animaciones», que valen en todos los juegos.
- Enlaza a `<carpeta>/index.html` y no a `<carpeta>/`, para que también funcione al abrirla como `file://`. En el dominio, Cloudflare redirige a `/<carpeta>/`.
- Cada juego tiene al pie de su inicio «← Todos los juegos» (`.ob-pie`, en `comun/base.css`).
- Por ahora la lista está escrita en el HTML. El registro `juegos.json` (con juegos en beta) queda para cuando haya un juego beta (`TODO.md`, sección 4): leerlo con `fetch` no funciona como `file://`.

## Conteo de visitas con Cloudflare Web Analytics (2026-12-05)

- Beacon de Cloudflare Web Analytics, con el token del sitio tocaltepetl.org, antes de `</body>` en la portada y en cada juego. Es regla de la organización.
- Va a mano porque los Workers con archivos estáticos no reciben la inyección automática.
- No usa cookies ni guarda datos personales. Se avisa en la portada, al pie del inicio de cada juego y en el README, con enlace a la política de privacidad común.
- No hay CSP. Si se agrega, debe permitir `script-src static.cloudflareinsights.com` y `connect-src cloudflareinsights.com`.

## Licencia MIT (2026-12-05)

- Todo el repo queda bajo MIT, la licencia de los demás proyectos de la organización.
- El arte de los juegos (SVG dentro del código) y los textos de las reglas entran en la misma licencia. Si después se quiere CC BY o CC BY-SA para arte y textos, se decide aparte y se anota aquí.

## Reportar o sugerir sin cuenta (2026-12-05)

- **Dónde está el botón.** «Reportar o sugerir» va en el pie (`.ob-pie`) del inicio de cada juego y de la portada, y al final del menú de la partida (en Comarca, con la letra P dentro del menú). El mismo diálogo para todos vive en `comun/ui.js` (bloque «Reportar o sugerir»): cada página lo configura con `OpenBoardUI.reportSetup({ game, name, state })` y lo abre con `OpenBoardUI.report()` o con un botón `data-ob-report`.
- **Formulario.** Tres tipos («Algo no funciona», «Tengo una idea», «No entendí una regla»), «qué pasó» y «qué esperabas» (opcional). Las preguntas cambian un poco según el tipo. No se pide nombre ni correo, ni casilla de confirmación: un aviso dice que se publica y que no se escriban datos personales.
- **Datos técnicos visibles y quitables.** Se muestran abiertos antes de enviar, cada uno con su casilla: versión (la de `.ver`, que el despliegue pone también en el pie de cada juego), navegador y sistema en pocas palabras (no la cadena completa del navegador), tamaño de la ventana y densidad, la ruta de la página (como `file://` solo dice «archivo abierto en el navegador», para no mandar rutas de la computadora) y el código de la partida. El código es un enlace a `juegos.tocaltepetl.org` que repite la partida: la semilla y el turno en Comarca, la semilla y la configuración en Escalera, el tablero y la partida en Rebote. Ninguno lleva nombres de jugadores.
- **`POST /api/reporte`** (`servicios/reportes.js`, portado de `POST /api/solicitud` de estado-gob). Se llama «reporte» porque eso es lo que la persona manda; «solicitud» era propio de estado-gob. Mismo diseño:
  - Cloudflare Turnstile (secreto `TURNSTILE_SECRET`; la clave de sitio, pública, va en `comun/ui.js`, `REPORT.sitekey`). El script de `challenges.cloudflare.com` se carga solo al abrir el formulario en el dominio, no al jugar.
  - Límite de 3 por minuto por IP con el binding de rate limit `LIMITE_REPORTE` (`namespace_id` 1101, distinto de los de estado-gob). La IP solo es la llave en memoria; no se guarda ni se devuelve.
  - Campo trampa (`web`): si viene lleno, se finge éxito sin publicar.
  - Validación con listas cerradas (tipo y juego) y límites de tamaño (2000 caracteres por texto, 3000 el código de la partida, 12 000 el cuerpo). El texto libre y los datos técnicos van en bloques de código, y en el título se quitan `@` y `#`.
  - Abre la issue a nombre del bot con `GITHUB_TOKEN` y las etiquetas del tipo, `via-web` y `juego:<carpeta>` (menos en la portada). Responde el número y el enlace, y la página los muestra: el seguimiento es en la issue, sin correo y sin base de datos.
  - **Solo publica en `juegos.tocaltepetl.org` y con los dos secretos.** En vistas previas (comparten los secretos), en local o sin secretos valida y responde `{publicado: false}`. Sin `TURNSTILE_SECRET` no verifica, pero tampoco publica, así que nunca sale una issue sin Turnstile.
- **El Worker.** `servicios/worker.js` atiende solo `/api/*` (`run_worker_first`); lo demás lo sirve Cloudflare sin pasar por código. `servicios` ya estaba en `.assetsignore`. Sus pruebas (`servicios/tests`, sin red) corren con `npm test` desde la raíz: `comun/run-all.js` recorre cada carpeta con `package.json`, y `servicios/` tiene el suyo.
- **Si no se puede enviar,** el juego lo dice y ofrece «Abrir en GitHub» y «Copiar reporte». Pasa como `file://`, en vistas previas, en el dominio mientras no haya clave de Turnstile, si el script de Turnstile no carga o si el envío falla. «Abrir en GitHub» abre la plantilla del tipo (`.github/ISSUE_TEMPLATE/`) con título, juego, textos y datos técnicos ya llenos (los campos de las plantillas tienen los mismos `id`). Si el enlace pasa de unos 7500 caracteres, se deja fuera el código de la partida, que se puede pegar con «Copiar reporte». En local (`wrangler dev`) se envía sin Turnstile y el Worker responde que no publicó.
- **Las etiquetas se llaman igual que el formulario:** `algo-no-funciona`, `tengo-una-idea`, `no-entendi-una-regla`, además de `via-web` y `juego:comarca`, `juego:rebote` y `juego:escalera`.
- **Captura de pantalla: pendiente.** La API de GitHub no permite adjuntar imágenes a una issue. Habría que guardarla en otro lado (por ejemplo, R2 con caducidad) y enlazarla, o subirla al repo con más permisos para el token. Las dos opciones guardan algo de quien reporta, así que se decide aparte. Mientras tanto, con «Abrir en GitHub» se puede pegar la captura en la issue.
- **Teclado.** El diálogo es un `<dialog>` nativo: Esc lo cierra y las teclas de la mesa no actúan mientras está abierto (el diálogo no deja pasar las teclas a la página).
- **CSP:** sigue sin haber. Si se agrega, además de lo del conteo de visitas debe permitir `script-src https://challenges.cloudflare.com` y `frame-src https://challenges.cloudflare.com`.
- **Para activarlo en producción:**
  1. Crear un widget de Turnstile (Cloudflare → Turnstile → Add widget) para el dominio `juegos.tocaltepetl.org`, en modo «Managed». Poner la clave de sitio en `comun/ui.js` (`REPORT.sitekey`), correr `npm run sync` y publicar (PR `feat`/`fix`).
  2. Crear un token fine-grained de GitHub con la misma cuenta que el de estado-gob (las issues salen a su nombre), con «Resource owner» `tocaltepetl`, solo para el repo `tocaltepetl/openboard` y solo «Issues: Read and write» (los metadatos de solo lectura se agregan solos). Si la organización pide aprobar tokens, aprobarlo. Ponerle fecha de caducidad y anotarla.
  3. Poner los secretos en el Worker `juegos`: `npx wrangler@4.160.1 secret put TURNSTILE_SECRET` y `npx wrangler@4.160.1 secret put GITHUB_TOKEN`. Igual que en estado-gob, son secretos del Worker en Cloudflare, no de GitHub Actions, y siguen ahí entre despliegues.
- Se descartó pedir correo (obligaría a guardar datos personales) y moderar en una base de datos antes de publicar (más mantenimiento). Si el spam rebasa a Turnstile, ese es el siguiente paso.

## Pendiente de decidir

- Cómo conectar las salas en línea sin el servidor público de PeerJS (ver `TODO.md`, sección 6).
