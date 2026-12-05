'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { C, ts, custom, localConfig, run, allTiles } = require('./helpers.js');

test('draw roba pool[0] y pasa el turno', () => {
  const g = C.newGame('K7QW3M', localConfig(3));
  const s = g.turn, top = g.pool[0];
  const r = C.apply(g, { type: 'draw', seat: s });
  assert.ok(r.ok);
  assert.ok(r.state.racks[s].includes(top));
  assert.equal(r.state.pool.length, g.pool.length - 1);
  assert.equal(r.state.turn, (s + 1) % 3);
  assert.equal(r.state.draws[s], 1);
  assert.equal(r.state.turnCount, 1);
  assert.deepEqual(allTiles(r.state), Array.from({ length: 106 }, (_, i) => i));
});

test('timeout se comporta como robar', () => {
  const g = C.newGame('K7QW3M', localConfig(2));
  const a = C.apply(g, { type: 'timeout', seat: g.turn }).state;
  const b = C.apply(g, { type: 'draw', seat: g.turn }).state;
  assert.deepEqual(a.racks, b.racks);
  assert.equal(a.turn, b.turn);
});

test('con pozo vacío se pasa y suma passStreak; una ronda completa bloquea la mano', () => {
  let g = custom(localConfig(3), { racks: [ts('R1a R5a'), ts('A2a'), ts('M3a M4a')], pool: [], melded: [true, true, true] });
  g = run(g, { type: 'draw', seat: 0 });
  assert.equal(g.passStreak, 1);
  assert.equal(g.racks[0].length, 2);
  g = run(g, { type: 'draw', seat: 1 });
  assert.equal(g.phase, 'play');
  g = run(g, { type: 'draw', seat: 2 });
  assert.equal(g.phase, 'gameOver');
  assert.equal(g.handResults.length, 1);
  assert.equal(g.handResults[0].reason, 'blocked');
});

test('una jugada con pozo vacío reinicia passStreak', () => {
  let g = custom(localConfig(2), { racks: [ts('R1a R9a'), ts('M8a A2a')], pool: [], melded: [true, true], table: [ts('M5a M6a M7a')] });
  g = run(g, { type: 'draw', seat: 0 });
  assert.equal(g.passStreak, 1);
  g = run(g, { type: 'play', seat: 1, table: [ts('M5a M6a M7a M8a')] });
  assert.equal(g.passStreak, 0);
  assert.equal(g.phase, 'play');
});

test('vaciar el atril termina la mano con reason "out"', () => {
  let g = custom(localConfig(2, { hands: 3 }), { racks: [ts('R1a R2a R3a'), ts('A2a N9a')], melded: [true, false] });
  g = run(g, { type: 'play', seat: 0, table: [ts('R1a R2a R3a')] });
  assert.equal(g.phase, 'handOver');
  assert.equal(g.handResults[0].reason, 'out');
  assert.deepEqual(g.handResults[0].winners, [0]);
  assert.ok(C.isOver(g) === false);
});

test('acciones fuera de turno o fuera de fase se rechazan', () => {
  let g = C.newGame('K7QW3M', localConfig(2));
  const other = 1 - g.turn;
  assert.deepEqual(C.validate(g, { type: 'draw', seat: other }), { code: 'not-your-turn' });
  assert.deepEqual(C.validate(g, { type: 'timeout', seat: other }), { code: 'not-your-turn' });
  assert.deepEqual(C.validate(g, { type: 'nextHand' }), { code: 'wrong-phase' });
  g = custom(localConfig(2, { hands: 3 }), { racks: [ts('R1a R2a R3a'), ts('A2a')], melded: [true, false] });
  g = run(g, { type: 'play', seat: 0, table: [ts('R1a R2a R3a')] });
  assert.deepEqual(C.validate(g, { type: 'draw', seat: 1 }), { code: 'wrong-phase' });
  assert.deepEqual(C.validate(g, { type: 'play', seat: 1, table: [] }), { code: 'wrong-phase' });
  assert.equal(C.validate(g, { type: 'nextHand' }), null);
});

test('miles de turnos aleatorios no pierden ni duplican fichas', () => {
  const { playBots, aiConfig } = require('./helpers.js');
  for (let k = 0; k < 10; k++) {
    playBots(C.newSeed(k * 104729), aiConfig(['easy', 'normal', 'easy', 'normal']), {
      check: (g) => assert.deepEqual(allTiles(g), Array.from({ length: 106 }, (_, i) => i)),
    });
  }
});
