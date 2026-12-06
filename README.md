# openboard

Compendio de juegos de mesa para el navegador. Cada juego es una página estática: abre su `index.html` y juega, sin instalar nada ni crear cuenta. La portada ([`index.html`](index.html) en la raíz) lista los juegos para elegir uno.

Se publica en **[juegos.tocaltepetl.org](https://juegos.tocaltepetl.org)**: portada en `/` y cada juego en `/<carpeta>/`. Cada versión (`feat` o `fix` en el título del PR) se despliega desde GitHub Actions tras aprobarla; ver [`docs/decisiones.md`](docs/decisiones.md).

| Juego | Carpeta | De qué trata |
| --- | --- | --- |
| Comarca | [`comarca/`](comarca/) | Funda poblados, comercia con tus vecinos y llega a 10 puntos antes que nadie. |
| Rebote | [`rebote/`](rebote/) | Lleva cada robot a su objetivo en los menos movimientos posibles; los robots avanzan hasta chocar. |
| Escalera | [`escalera/`](escalera/) | Forma escaleras y grupos, reorganiza la mesa y quédate sin fichas. |

## Cómo está hecho

Todos los juegos siguen las mismas reglas de construcción, descritas en [`guias-juegos-de-mesa.md`](guias-juegos-de-mesa.md): las reglas viven en `core.js` (sin DOM, se prueba en Node) y la interfaz en `index.html`.

Lo que comparten todos (colores, botones, pantallas, avisos, atajos y ajustes) vive en [`comun/`](comun/) y se copia dentro de cada `index.html` con `npm run sync`; así cada juego sigue siendo una sola página. Desde la raíz:

```sh
npm run sync    # copia comun/ en la portada y en cada juego
npm run check   # sintaxis y que ninguna copia de comun/ esté vieja
npm test        # pruebas de todos los juegos y del Worker (servicios/)
```

Para correr las pruebas de un juego:

```sh
cd comarca && npm test
```

Cada juego conserva su historial completo desde su repositorio original.

El sitio publicado tiene un Worker pequeño en [`servicios/`](servicios/) para `/api/*` (hoy solo `POST /api/reporte`, el formulario «Reportar o sugerir»). Ningún juego depende de él. Para probarlo en local: `npx wrangler@4.160.1 dev` y abre `http://localhost:8787/` (en local valida pero no publica).

## Privacidad

- Las partidas y los ajustes se guardan solo en tu navegador (`localStorage`).
- El modo «En línea» conecta a los jugadores con PeerJS.
- Conteo de visitas con Cloudflare Web Analytics (sin cookies ni datos personales), solo para saber cuánta gente juega. Va en la portada y en cada juego. Ver la [política de privacidad común](https://github.com/tocaltepetl/.github/blob/main/docs/privacidad.md).
- «Reportar o sugerir» (al pie del inicio y en el menú de la partida) publica una issue pública en este repo con lo que se ve en el formulario: el tipo, lo que escribiste y los datos técnicos que no quites (juego, versión, navegador y sistema en pocas palabras, tamaño de pantalla, página y código de la partida). No pide cuenta ni correo y no guarda la IP: el Worker solo la usa en memoria para limitar abusos. Para frenar el spam, el envío usa Cloudflare Turnstile, que carga un script de `challenges.cloudflare.com` solo al abrir el formulario en el sitio publicado.

## Pendientes

Lo que sigue está en [`TODO.md`](TODO.md): guías, demos interactivas, juegos en beta y participar sin programar.

## Contribuir

Issues y PRs bienvenidos. Para avisar de un error o proponer una idea sin cuenta, usa «Reportar o sugerir» dentro de cualquier juego; con cuenta, las [plantillas de issue](https://github.com/tocaltepetl/openboard/issues/new/choose). Lee el [CONTRIBUTING común](https://github.com/tocaltepetl/.github/blob/main/CONTRIBUTING.md) y el [código de conducta](https://github.com/tocaltepetl/.github/blob/main/CODE_OF_CONDUCT.md). Para cambiar o crear un juego, sigue [`guias-juegos-de-mesa.md`](guias-juegos-de-mesa.md) y corre `npm run check` y `npm test` antes de abrir el PR.

## Licencia

[MIT](LICENSE).
