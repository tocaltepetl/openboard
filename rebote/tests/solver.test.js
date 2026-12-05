'use strict';
// FR-003 y FR-004: el solucionador da soluciones válidas y mínimas.
const test = require('node:test');
const assert = require('node:assert/strict');
const { C, emptyBoard, robotsAt, applyMoves, reachableWithin } = require('./helpers.js');

const reaches = (b, robots, goal, moves) => {
  const t = b.targets[goal], end = applyMoves(b, robots, moves), last = moves[moves.length - 1];
  return end[last.robot].join(':') === goal && (t.color === 'multicolor' || t.color === last.robot);
};

test('un objetivo a un movimiento se resuelve en uno', () => {
  const b = emptyBoard(8);
  b.targets['0:3'] = { color: 'rojo', shape: 'circulo' };
  const rb = robotsAt(8, { rojo: [5, 3] });
  const res = C.solve(b, rb, '0:3', { maxDepth: 6 });
  assert.equal(res.status, 'solved');
  assert.deepEqual(res.moves, [{ robot: 'rojo', dir: 'up' }]);
});

test('el objetivo de color solo vale con su robot; el multicolor con cualquiera', () => {
  const b = emptyBoard(8);
  b.targets['0:3'] = { color: 'azul', shape: 'cuadrado' };
  const rb = robotsAt(8, { rojo: [5, 3], azul: [6, 6] });
  const res = C.solve(b, rb, '0:3', { maxDepth: 6 });
  assert.equal(res.status, 'solved');
  assert.ok(res.moves.length > 1, 'el rojo llega en uno, pero no cuenta');
  assert.ok(reaches(b, rb, '0:3', res.moves));
  b.targets['0:3'] = { color: 'multicolor', shape: 'vortice' };
  assert.deepEqual(C.solve(b, rb, '0:3', { maxDepth: 6 }).moves, [{ robot: 'rojo', dir: 'up' }]);
});

test('con un límite corto dice que no hay solución en ese límite', () => {
  const b = emptyBoard(8);
  b.targets['3:3'] = { color: 'rojo', shape: 'circulo' };
  b.walls.add(C.hKey(3, 3)); // para llegar a (3,3) hay que subir desde abajo hasta su muro
  const rb = robotsAt(8, { rojo: [7, 7] });
  const res = C.solve(b, rb, '3:3', { maxDepth: 1 });
  assert.ok(['none', 'impossible', 'timeout'].includes(res.status), res.status);
  assert.equal(C.solve(b, rb, '3:3', { maxDepth: 6 }).status, 'solved');
});

test('en tableros al azar, cada solución es válida y ninguna más corta existe', () => {
  let checked = 0;
  for (let s = 0; s < 40 && checked < 25; s++) {
    const rnd = C.seededRandom('SOLV' + s);
    const b = C.randomBoard(8, rnd, { mirrors: s % 3 === 0 });
    const rb = C.randomRobots(b, rnd);
    for (const goal of Object.keys(b.targets)) {
      const res = C.solve(b, rb, goal, { maxDepth: 5, maxNodes: 2e6 });
      if (res.status !== 'solved') continue;
      assert.ok(reaches(b, rb, goal, res.moves), 'la solución llega (' + s + ', ' + goal + ')');
      if (res.moves.length <= 4) assert.ok(!reachableWithin(b, rb, goal, res.moves.length - 1), 'hay una más corta (' + s + ', ' + goal + ')');
      checked++;
    }
  }
  assert.ok(checked >= 25, 'se revisaron ' + checked + ' objetivos');
});

test('el solucionador funciona igual desde su texto (como en el Web Worker)', () => {
  const S = new Function('return (' + C.solverSource + ')')();
  const rnd = C.seededRandom('WORKER');
  const b = C.randomBoard(16, rnd), rb = C.randomRobots(b, rnd);
  const goal = Object.keys(b.targets)[0];
  const spec = C.solverSpec(b, rb, goal, { maxDepth: 8, maxNodes: 1e6 });
  const a = C.solverResult(S.solve(spec)), z = C.solverResult(C.solveSpec(spec));
  assert.equal(a.status, z.status);
  assert.deepEqual(a.moves, z.moves);
});
