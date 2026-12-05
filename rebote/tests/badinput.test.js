'use strict';
// Principio V: lo que llega de fuera (URL, archivo) se valida y lo inválido no rompe nada.
const test = require('node:test');
const assert = require('node:assert/strict');
const { C } = require('./helpers.js');

test('códigos inválidos o truncados devuelven null sin lanzar', () => {
  for (const bad of [null, undefined, '', 'basura', 'rr1.', 'rr1.!!!!', 'rr2.AAAA', 42, {}, 'rr1.' + 'A'.repeat(5000)])
    assert.doesNotThrow(() => C.decodeState(bad));
  assert.equal(C.decodeState('basura'), null);
  const rnd = C.seededRandom('TRUNC1');
  const board = C.randomBoard(16, rnd), code = C.encodeState({ board, robots: C.randomRobots(board, rnd), deck: Object.keys(board.targets), i: 3 });
  for (let cut = 4; cut < code.length; cut += 3) {
    const st = C.decodeState(code.slice(0, cut));
    if (st) { // si algo decodifica, debe ser un estado coherente
      assert.ok(st.board.n >= 4 && st.board.n <= 32 && st.board.n % 2 === 0);
      for (const p of Object.values(st.robots)) assert.ok(p[0] < st.board.n && p[1] < st.board.n);
    }
  }
});

test('un .json vacío se rechaza con un error, no con un estado roto', () => {
  assert.throws(() => C.deserializeProject(null), /archivo vacío/);
  assert.throws(() => C.deserializeProject('texto'), /archivo vacío/);
});

test('un .json con datos fuera de rango se limpia', () => {
  const pr = C.deserializeProject({
    version: 3, n: 'ocho',
    board: {
      walls: ['h:3:3', 'h:99:99', 'basura'],
      targets: { '2:2': { color: 'morado', shape: 'circulo' }, '3:3': { color: 'rojo', shape: 'luna' }, '4:4': { color: 'rojo', shape: 'circulo' }, '40:40': { color: 'rojo', shape: 'circulo' } },
      mirrors: { '5:5': { color: 'rojo', dir: '|' }, '6:6': { color: 'azul', dir: '/' } },
    },
    robots: { rojo: [-1, 2], verde: [1, 1], azul: [2, 2], amarillo: [3, 4], plata: [5, 6] },
  });
  assert.equal(pr.n, 16, 'tamaño inválido: 16 por omisión');
  assert.deepEqual(Object.keys(pr.board.targets), ['4:4']);
  assert.deepEqual(Object.keys(pr.board.mirrors), ['6:6']);
  assert.ok(!pr.board.walls.has('h:99:99'));
  assert.equal(Object.keys(pr.robots).length, 5);
  for (const p of Object.values(pr.robots)) assert.ok(p[0] >= 0 && p[1] >= 0 && p[0] < 16 && p[1] < 16);
});
