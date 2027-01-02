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
- Por ahora no hay Worker con código. El primero será el de los reportes (`/api/solicitud`, tomado de estado-gob).
- Se publica solo desde GitHub Actions, con los workflows de `camiones-basura-gdl`:
  - `release.yml`: con cada push a `main` calcula la versión a partir de los commits (Conventional Commits). Si hay `feat` o `fix`, espera aprobación en el ambiente «production», despliega y crea el tag y el Release.
  - `desplegar.yml`: publica a mano un tag (para regresar a una versión) o `main`.
  - `vista-previa.yml`: una URL de vista previa en cada PR de una rama del repo. (`vista-previa-fork.yml` se quitó el 2026-12-08: GitHub bloquea `pull_request_target` en repos públicos.)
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

## Buscadores: sitemap, robots y canonical (2026-12-08)

- El sitio no aparecía en buscadores: no había `noindex` ni `Disallow`, pero faltaban el mapa del sitio y la URL canónica.
- `robots.txt` y `sitemap.xml` van en la raíz del repo, que es la carpeta publicada (`assets.directory: "."`; `.assetsignore` no los excluye). Cloudflare antepone a `robots.txt` sus comentarios de «content signals».
- El sitemap lista la portada y la página de cada juego (`/comarca/`, `/escalera/`, `/rebote/`), sin `<lastmod>` para que no se quede viejo. Al agregar un juego, se agrega aquí. Las guías (`*.md`) no se publican, así que no entran; tampoco `404.html`.
- Cada página indexable lleva `<link rel="canonical">` con `https://juegos.tocaltepetl.org/<carpeta>/`, la forma a la que redirige Cloudflare (la portada enlaza a `<carpeta>/index.html` para que funcione como `file://`).
- El alta en Google Search Console y Bing Webmaster Tools la hace el mantenedor con su cuenta, como propiedad de dominio `tocaltepetl.org`.

## Imagen para compartir (2026-12-05)

- La portada y cada juego tienen su `og.png` de 1200×630 (`og.png` en la raíz, `comarca/og.png`, `rebote/og.png`, `escalera/og.png`), para que los enlaces se vean con imagen en WhatsApp y en redes.
- Usan los mismos dibujos y colores que los íconos: la portada lleva el logo, «Juegos de mesa» y una línea; cada juego, su pieza, su nombre y la descripción de su inicio. Abajo va una franja con el azul de acento y `juegos.tocaltepetl.org`.
- Las fuentes son SVG en `assets/og/` (texto en Noto Sans, que debe estar instalada). No se publican (`.assetsignore`); solo los PNG.
- Para regenerarlas, desde la raíz: `sh assets/og/generar.sh`. Exporta con Inkscape y reduce con ImageMagick a una paleta de 64 colores; cada una pesa unos 18 KB. Si cambia el nombre o la descripción de un juego, se cambia también su SVG.
- En el `<head>` de cada página van las etiquetas `og:*` (con la URL absoluta de la imagen), `twitter:card=summary_large_image` y `<meta name="description">`.
- El `.gitignore` no excluye PNG. Tras desplegar, `curl -s -o /dev/null -w '%{http_code}' https://juegos.tocaltepetl.org/og.png` debe dar 200.

## Rebote: tablero clásico por defecto (2026-12-22)

- En el inicio de Rebote se elige el tablero de la partida nueva: «Clásica» (siempre la opción por defecto al entrar), «Al azar» o «Mi tablero».
- La clásica tiene cuatro paneles fijos de 8×8, escritos en `core.js`. En cada partida se sortean uno de sus 6 acomodos, la posición de los robots y el orden de los objetivos. Son 6 y no 24 porque los demás son los mismos tableros girados.
- Sus semillas empiezan con `C-`, para que también se pueda repetir y dictar. Las semillas anteriores dan los mismos tableros que antes.
- Jugar en «Clásica» o «Al azar» desde el inicio no reemplaza el tablero guardado del jugador.
- Los paneles se transcribieron de la foto de un tablero físico que eligió el mantenedor. Traen cada combinación de color y forma una sola vez, más el vórtice. Es una excepción al principio VII de la constitución de Rebote (no publicar tableros tomados de una foto), confirmada por el mantenedor el 2026-12-22. Se descartó diseñar paneles propios.

## Botón «Apoya el proyecto» (2027-01-01)

- Botón «Apoya el proyecto» en la portada y en cada juego, que abre
  [tocaltepetl.org/apoya](https://tocaltepetl.org/apoya). Ahí están los medios de pago, para
  cambiarlos en un solo lugar.
- Es un enlace normal: sin ventanas emergentes ni scripts de terceros, según las
  [reglas de patrocinio](https://github.com/tocaltepetl/.github/blob/main/docs/patrocinio.md).

## Fusionar publica, sin aprobación aparte (2027-01-01)

- Fusionar a `main` es la aprobación: `release.yml` despliega solo y luego comprueba que el sitio
  muestre la versión nueva. Reemplaza lo dicho antes sobre aprobar en `production`.
- **Por qué:** quien fusiona y quien aprobaba es la misma cuenta, así que el segundo paso no agregaba
  otra revisión. Lo sustituyen las pruebas obligatorias para fusionar y `main` solo por PR.
- Para regresar a una versión anterior: Actions → Desplegar con el tag.

## Rebote en celular: la misma página con otro acomodo (2027-01-01)

- No hay un sitio aparte para celular: es la misma página y el mismo enlace, así que una partida compartida se abre igual en cualquier dispositivo. `layoutCel()` pone la clase `cel` en pantallas de hasta 600 px de ancho, o táctiles de hasta 500 px de alto (celular acostado).
- El solitario cabe entero en la pantalla, sin desplazarse: objetivo arriba, tablero, y abajo los robots y los botones de la jugada. Ver la solución, saltar y terminar pasan al menú «⋯». Las opciones del tablero y los ajustes del inicio quedan plegados.
- En pantallas táctiles no se muestran las teclas, como en Comarca, pero siguen funcionando si hay un teclado conectado. Cada robot lleva el nombre de su color en vez del número, para no distinguirlo solo por el color.
- Las flechas de pantalla no se ven durante el solitario en celular: se desliza el dedo, o se toca una casilla de la fila o columna del robot.

## Pendiente de decidir

- Cómo conectar las salas en línea sin el servidor público de PeerJS (ver `TODO.md`, sección 6).
