# openboard

Compendio de juegos de mesa para el navegador. Cada juego es una página estática: abre su `index.html` y juega, sin instalar nada ni crear cuenta.

| Juego | Carpeta | De qué trata |
| --- | --- | --- |
| Comarca | [`comarca/`](comarca/) | Funda poblados, comercia con tus vecinos y llega a 10 puntos antes que nadie. |
| Rebote | [`rebote/`](rebote/) | Lleva cada robot a su objetivo en los menos movimientos posibles; los robots avanzan hasta chocar. |
| Escalera | [`escalera/`](escalera/) | Forma escaleras y grupos, reorganiza la mesa y quédate sin fichas. |

## Cómo está hecho

Todos los juegos siguen las mismas reglas de construcción, descritas en [`guias-juegos-de-mesa.md`](guias-juegos-de-mesa.md): las reglas viven en `core.js` (sin DOM, se prueba en Node) y la interfaz en `index.html`.

Lo que comparten todos (colores, botones, pantallas, avisos, atajos y ajustes) vive en [`comun/`](comun/) y se copia dentro de cada `index.html` con `npm run sync`; así cada juego sigue siendo una sola página. Desde la raíz:

```sh
npm run sync    # copia comun/ en cada juego
npm run check   # sintaxis y que ninguna copia de comun/ esté vieja
npm test        # pruebas de todos los juegos
```

Para correr las pruebas de un juego:

```sh
cd comarca && npm test
```

Cada juego conserva su historial completo desde su repositorio original.

## Pendientes

Lo que sigue está en [`TODO.md`](TODO.md): reportar errores sin saber programar, guías, demos interactivas y juegos en beta.
