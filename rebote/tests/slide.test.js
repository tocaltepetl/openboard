'use strict';
// FR-001 y FR-002: cómo se desliza un robot.
const test = require('node:test');
const assert = require('node:assert/strict');
const { C, emptyBoard, robotsAt } = require('./helpers.js');

test('avanza hasta el borde en las cuatro direcciones', () => {
  const b = emptyBoard(8), rb = robotsAt(8, { rojo: [3, 4] });
  assert.deepEqual(C.slide(b, rb, 'rojo', 'up'), [0, 4]);
  assert.deepEqual(C.slide(b, rb, 'rojo', 'down'), [7, 4]);
  assert.deepEqual(C.slide(b, rb, 'rojo', 'left'), [3, 0]);
  assert.deepEqual(C.slide(b, rb, 'rojo', 'right'), [3, 7]);
});

test('se detiene en un muro interior (borde superior e izquierdo de cada casilla)', () => {
  const b = emptyBoard(8), rb = robotsAt(8, { rojo: [3, 4] });
  b.walls.add(C.hKey(1, 4)); // muro sobre (1,4): subiendo, para en (1,4)
  b.walls.add(C.vKey(3, 6)); // muro a la izquierda de (3,6): a la derecha, para en (3,5)
  assert.deepEqual(C.slide(b, rb, 'rojo', 'up'), [1, 4]);
  assert.deepEqual(C.slide(b, rb, 'rojo', 'right'), [3, 5]);
});

test('se detiene antes de otro robot y de una casilla bloqueada', () => {
  const b = emptyBoard(8), rb = robotsAt(8, { rojo: [3, 1], verde: [3, 6] });
  assert.deepEqual(C.slide(b, rb, 'rojo', 'right'), [3, 5]);
  b.blocked.add('6:1');
  assert.deepEqual(C.slide(b, rb, 'rojo', 'down'), [5, 1]);
});

test('el bloque central de un tablero nuevo detiene a los robots', () => {
  const b = C.newBoard(16), rb = robotsAt(16, { rojo: [7, 0] });
  assert.ok(b.blocked.has('7:7') && b.blocked.has('8:8'));
  assert.deepEqual(C.slide(b, rb, 'rojo', 'right'), [7, 6]);
});

test('un espejo de otro color desvía 90°; el de su color lo deja pasar', () => {
  const b = emptyBoard(8);
  b.mirrors['3:4'] = { color: 'verde', dir: '/' };
  const rb = robotsAt(8, { rojo: [3, 0] });
  // Hacia la derecha, '/' desvía hacia arriba.
  assert.deepEqual(C.slide(b, rb, 'rojo', 'right'), [0, 4]);
  assert.deepEqual(C.slidePath(b, rb, 'rojo', 'right'), [[3, 0], [3, 1], [3, 2], [3, 3], [3, 4], [2, 4], [1, 4], [0, 4]]);
  const rv = robotsAt(8, { verde: [3, 0] });
  assert.deepEqual(C.slide(b, rv, 'verde', 'right'), [3, 7]);
  b.mirrors['3:4'] = { color: 'verde', dir: '\\' };
  assert.deepEqual(C.slide(b, rb, 'rojo', 'right'), [7, 4]);
});

test('un bucle entre espejos termina el movimiento', () => {
  const b = emptyBoard(8);
  // Cuatro espejos en cuadro: el robot entra y daría vueltas para siempre.
  b.mirrors['2:2'] = { color: 'azul', dir: '\\' };
  b.mirrors['2:5'] = { color: 'azul', dir: '/' };
  b.mirrors['5:5'] = { color: 'azul', dir: '\\' };
  b.mirrors['5:2'] = { color: 'azul', dir: '/' };
  const rb = robotsAt(8, { rojo: [3, 2] });
  const path = C.slidePath(b, rb, 'rojo', 'up');
  assert.ok(path.length < 100, 'el recorrido termina');
});

test('si no puede moverse se queda donde está', () => {
  const b = emptyBoard(8), rb = robotsAt(8, { rojo: [0, 3] });
  assert.deepEqual(C.slide(b, rb, 'rojo', 'up'), [0, 3]);
});
