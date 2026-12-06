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
npm test        # pruebas de todos los juegos
```

Para correr las pruebas de un juego:

```sh
cd comarca && npm test
```

Cada juego conserva su historial completo desde su repositorio original.

## Privacidad

- Las partidas y los ajustes se guardan solo en tu navegador (`localStorage`).
- El modo «En línea» conecta a los jugadores con PeerJS.
- Conteo de visitas con Cloudflare Web Analytics (sin cookies ni datos personales), solo para saber cuánta gente juega. Va en la portada y en cada juego. Ver la [política de privacidad común](https://github.com/tocaltepetl/.github/blob/main/docs/privacidad.md).

## Pendientes

Lo que sigue está en [`TODO.md`](TODO.md): reportar errores sin saber programar, guías, demos interactivas y juegos en beta.

## Contribuir

Issues y PRs bienvenidos, también si no programas: cómo ayudar jugando, proponer un juego o crear uno con spec-kit está en [`CONTRIBUTING.md`](CONTRIBUTING.md). Lee también el [CONTRIBUTING común](https://github.com/tocaltepetl/.github/blob/main/CONTRIBUTING.md) y el [código de conducta](https://github.com/tocaltepetl/.github/blob/main/CODE_OF_CONDUCT.md). Para cambiar o crear un juego, sigue [`guias-juegos-de-mesa.md`](guias-juegos-de-mesa.md) y corre `npm run check` y `npm test` antes de abrir el PR.

## Licencia

[MIT](LICENSE).
