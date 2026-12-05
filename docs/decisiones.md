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

- `wrangler.jsonc` publica la raíz del repo como archivos estáticos. `.assetsignore` deja fuera pruebas, specs, documentación y configuración. No hay paso de compilación: los juegos se siguen abriendo como `file://`.
- Por ahora no hay Worker con código. El primero será el de los reportes (`/api/solicitud`, tomado de estado-gob).
- Se publica solo desde GitHub Actions, con los workflows de `camiones-basura-gdl`.

## Reportes: formulario sin cuenta y enlace a GitHub (2026-12-05)

- La mayoría de quienes juegan no tienen cuenta de GitHub. El formulario dentro del juego es la vía principal, y el enlace a una issue ya llena es para quien sí tiene cuenta.
- El formulario usa el mismo diseño que `POST /api/solicitud` de estado-gob: Turnstile, límite por IP sin guardar la IP, campo trampa, texto libre en bloques de código, sin correo y sin base de datos. Solo producción abre issues.
- Los servicios del sitio son opcionales: si el formulario no está disponible, el juego ofrece el enlace a GitHub o copia el reporte.

## Íconos y logo (2026-12-05)

- Cada juego tiene su `favicon.svg` (y `apple-touch-icon.png` de 180 px para la pantalla de inicio) con una pieza propia: Comarca, una loseta hexagonal con un poblado; Rebote, un robot que se desliza hasta una pared; Escalera, fichas numeradas sobre el paño.
- El logo del sitio junta una pieza de cada juego sobre el azul de acento común (`assets/brand/logo.svg`). La versión con nombre está en `assets/brand/logo-horizontal-claro.svg` y `-oscuro.svg`, con el texto convertido a trazos para que no dependa de las fuentes instaladas. En la raíz van `favicon.svg`, `favicon.ico` y `apple-touch-icon.png`, porque algunos navegadores piden `/favicon.ico` aunque no esté enlazado.
- Son SVG hechos a mano con los colores que ya usa cada juego. Los PNG y el `.ico` se generan con Inkscape y ImageMagick.

## Pendiente de decidir

- Cómo conectar las salas en línea sin el servidor público de PeerJS (ver `TODO.md`, sección 6).
