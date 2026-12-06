# Cómo contribuir a openboard

Aquí solo está lo propio de openboard. Las reglas de toda la organización (privacidad, identidad, proceso, idioma) están en el [CONTRIBUTING común](https://github.com/tocaltepetl/.github/blob/main/CONTRIBUTING.md) y en el [código de conducta](https://github.com/tocaltepetl/.github/blob/main/CODE_OF_CONDUCT.md). Léelos primero; lo de aquí se suma a eso.

## Ayudar sin programar

No hace falta saber programar para mejorar los juegos. Lo que más ayuda es jugar y contar qué pasó.

**Jugar y reportar.** Juega en [juegos.tocaltepetl.org](https://juegos.tocaltepetl.org). Si algo falla, no entiendes una regla o se te ocurre una mejora, [abre una issue en GitHub](https://github.com/tocaltepetl/openboard/issues/new). Cuenta:

- qué juego y en qué modo;
- qué hiciste, qué pasó y qué esperabas;
- el código de la partida o el enlace, si lo tienes (con eso se puede repetir la misma partida);
- tu navegador y si era celular o computadora.

Por ahora hace falta una cuenta de GitHub. Estamos preparando un botón «Reportar o sugerir» dentro de cada juego, con un formulario que no pide cuenta ni correo ([`TODO.md`](TODO.md), sección 1). Todavía no está listo.

**Proponer ideas.** Una idea también es una issue: qué cambiarías y por qué. Si es grande, platicarla antes ahorra trabajo a todos.

**Mejorar textos.** Las reglas que ves en cada juego y las guías de este repo se pueden corregir: si algo se entiende mal, dilo en una issue o, si sabes usar el editor web de GitHub, propón el cambio ahí mismo. Los textos de la interfaz siguen las reglas de idioma de la [guía](guias-juegos-de-mesa.md#interfaz-y-experiencia): español claro y sin jerga.

**Proponer un juego.** Abre una issue con:

- **nombre:** propio, que no imite el de un juego comercial;
- **cómo se gana;**
- **cómo es un turno:** qué puede hacer cada jugador;
- **cuántos juegan:** y si se juega solo, contra la computadora o con otras personas.

Con eso basta para empezar: esa propuesta se convierte en la spec del juego (ver [Crear un juego nuevo](#crear-un-juego-nuevo)).

**Probar juegos beta.** Los juegos nuevos entran como «beta»: se pueden jugar, pero pueden tener errores. Tu opinión sobre ellos es justo lo que les hace falta para salir de beta. La sección «En prueba (beta)» de la portada llegará con el primer juego beta ([`TODO.md`](TODO.md), sección 4).

## Para quien programa

### Cómo está organizado

```
index.html                  portada con la lista de juegos
comun/                      lo compartido: base.css, ui.js, sync.js, run-all.js
comarca/ rebote/ escalera/  un juego por carpeta
  core.js                   las reglas, sin DOM (se prueba en Node)
  index.html                la interfaz, en una sola página
  tests/                    pruebas en Node y prueba de humo (smoke.sh)
  .specify/ specs/ .claude/ spec-kit del juego
guias-juegos-de-mesa.md     cómo se construye cualquier juego
docs/decisiones.md          qué se decidió y por qué
```

No hay compilación: cada juego se abre como `file://`. Desde la raíz:

```sh
npm run sync    # copia comun/ dentro de la portada y de cada index.html
npm run check   # sintaxis, y que ninguna copia de comun/ esté vieja
npm test        # pruebas de todos los juegos
npm run smoke   # pruebas de humo en Chromium sin interfaz (necesitas chromium)
```

Antes de abrir el PR corre `check` y `test`; `smoke` también si tocaste la interfaz. Para un solo juego, `cd <carpeta> && npm test`.

### Lo que más se olvida

- **No edites la copia de `comun/` dentro de un `index.html`** (lo que está entre `/* openboard:comun:inicio */` y `/* openboard:comun:fin */`). Cambia `comun/base.css` o `comun/ui.js` y corre `npm run sync`. Si cambias `comun/`, corre las pruebas de todos los juegos.
- **`core.js` no toca el DOM, la red ni `localStorage`.** La interfaz pregunta al núcleo; no decide reglas.
- **Nada de `Math.random` en las reglas:** todo el azar sale de la semilla.
- **Nada de `alert`, `confirm` ni `prompt`:** avisos breves (toasts) o un diálogo propio.
- **Lo que llega de fuera se valida:** URL, archivos y mensajes del modo en línea.
- **Lo guardado lleva versión y migración,** para que nadie pierda sus partidas o diseños.
- **Mismos nombres de modos, teclas y ajustes** que los demás juegos (ver «Sistema visual y de interacción» en la [guía](guias-juegos-de-mesa.md)).
- **Probado a 360 px de ancho, con dedo y teclado, en tema claro y oscuro.**

La lista completa es la checklist al final de [`guias-juegos-de-mesa.md`](guias-juegos-de-mesa.md).

### Pull requests

- **El título decide si se publica una versión.** Sigue la tabla de tipos del [CONTRIBUTING común](https://github.com/tocaltepetl/.github/blob/main/CONTRIBUTING.md#proceso): `feat` y `fix` publican una versión nueva del sitio; `docs`, `chore`, `ci` y los demás no. **Si el cambio se ve al jugar** (reglas, textos de la interfaz, estilos), usa `feat` o `fix`, aunque sea «solo texto». Puedes indicar el juego entre paréntesis: `fix(rebote): …`.
- **Se integra con squash merge:** el título del PR queda como el único commit en `main`, y de ahí salen la versión y las notas.
- **Vista previa automática:** cada PR recibe un comentario con una URL donde se puede jugar tal como quedó. Úsala para probar en tu celular y para que otras personas lo prueben antes de integrarlo. En los PR desde un fork el enlace se sirve directo desde GitHub, sin pasar por Cloudflare.
- La integración continua corre `npm run check`, `npm test` y una prueba del despliegue en cada PR.

## Crear un juego nuevo

Cada juego se diseña con [spec-kit](https://github.com/github/spec-kit) dentro de su propia carpeta, con [Claude Code](https://claude.com/claude-code) como agente. Los tres juegos actuales lo usan (spec-kit 1.4.5).

1. **Propuesta.** Parte de la propuesta del juego (nombre, cómo se gana, cómo es un turno, cuántos juegan), tuya o de una issue. Elige un nombre propio y una carpeta con ese nombre, en minúsculas.
2. **Iniciar spec-kit** en la carpeta nueva, desde la raíz del repo:
   ```sh
   specify init <carpeta> --integration claude --script py
   ```
   Crea `<carpeta>/.specify/` (plantillas y scripts) y `<carpeta>/.claude/skills/` (los comandos `/speckit-…`). Abre Claude Code **dentro de `<carpeta>/`**.
3. **Constitución:** `/speckit-constitution` con la sección «Principios» de [`guias-juegos-de-mesa.md`](guias-juegos-de-mesa.md). Queda en `.specify/memory/constitution.md`. Toma como modelo la de [`comarca`](comarca/.specify/memory/constitution.md) o la de [`escalera`](escalera/.specify/memory/constitution.md) y cambia solo lo propio del juego.
4. **Spec:** `/speckit-specify` con la propuesta. Describe solo lo propio del juego (componentes, reglas, cómo se gana, modos); lo demás ya lo dice la guía. Se crea `specs/001-<nombre>/spec.md`. Si quedan dudas, `/speckit-clarify`.
5. **Plan:** `/speckit-plan`. Usa las secciones de arquitectura, estado, modos, interfaz y pruebas de la guía como restricciones. Genera `plan.md`, `research.md`, `data-model.md` y lo demás en la misma carpeta.
6. **Tareas:** `/speckit-tasks`, y revísalas contra la checklist de la guía antes de seguir. `/speckit-analyze` revisa que spec, plan y tareas no se contradigan.
7. **Implementar:** `/speckit-implement`. El resultado debe tener lo mismo que los demás juegos:
   - `core.js`, `index.html` con las marcas del bloque común (corre `npm run sync` en la raíz), `favicon.svg` y `apple-touch-icon.png`;
   - `package.json` con los scripts `check`, `test` y `smoke` (copia el de [`escalera`](escalera/package.json)), para que `npm run check`, `npm test` y `npm run smoke` de la raíz lo incluyan;
   - `tests/` con pruebas de reglas y `smoke.sh`.
8. **Darlo de alta:** agrégalo a la portada (`index.html` de la raíz) y a la tabla del [`README.md`](README.md). `.assetsignore` ya deja fuera de lo publicado `.specify/`, `.claude/`, `specs/` y `tests/` de cualquier carpeta.
9. **PR** con título `feat: <nombre>, juego nuevo en beta` (o parecido).

**Todo juego nuevo entra como beta.** Sale de beta cuando cumple la checklist de la guía, tiene guía y tutorial, y pasó un tiempo sin reportes graves abiertos ([`TODO.md`](TODO.md), sección 4). Mientras no exista el registro `juegos.json`, el primer juego beta trae también la sección beta de la portada.

## Lo que no se acepta en openboard

Además de lo que dice el [CONTRIBUTING común](https://github.com/tocaltepetl/.github/blob/main/CONTRIBUTING.md) (rastreadores, datos personales, apariencia oficial):

- **Nombres, logos, ilustraciones, personajes o textos de juegos comerciales,** ni nombres que los imiten. Las mecánicas sí se valen; el nombre, el arte y los textos son propios (ver «Originalidad y propiedad intelectual» en la [guía](guias-juegos-de-mesa.md) y [`docs/decisiones.md`](docs/decisiones.md)).
- **Un juego que no se pueda abrir y jugar** como página estática: nada que pida compilar, cuenta o servidor propio para jugar. Los servicios del sitio (como el formulario de reportes) son opcionales y el juego funciona sin ellos.
- **Publicar lo que sube quien juega** (fotos o archivos de su tablero): se procesa en su navegador y ahí se queda.
- **Cambios a mano en las copias de `comun/`** dentro de un `index.html`: se pierden con el siguiente `npm run sync` y `npm run check` los rechaza.

Si un juego necesita romper una regla de la guía, se dice en su spec y se explica por qué; las decisiones de fondo se anotan en [`docs/decisiones.md`](docs/decisiones.md).
