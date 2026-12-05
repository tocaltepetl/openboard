# Fixtures

Archivos que las pruebas abren tal cual. No se editan a mano salvo para crear uno nuevo.

- **Guardados de versiones anteriores** (`partida-v1.json`, …): cada vez que cambia un formato
  (contracts/formats.md «Migraciones») se añade aquí un guardado de la versión anterior, y
  `tests/formats.test.js` comprueba que sigue abriendo con `decodeSave` tras migrar.
- **Posiciones de prueba** (`pista-reorganizar.json`, …): partidas guardadas en un momento
  concreto, para probar la búsqueda y las pistas (por ejemplo, una posición donde la única forma
  de bajar es reorganizar la mesa).

Todas usan el mismo formato que `localStorage["escalera-partida-v1"]`: semilla, configuración y
registro de acciones; se vuelven a jugar con `validate` + `apply` al abrirlas.
