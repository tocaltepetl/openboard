'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { C, ts, custom, soloConfig, run } = require('./helpers.js');

test('un asiento, 14 fichas, mesa vacía y misma bajada inicial', () => {
  const g = C.newGame('K7QW3M', soloConfig());
  assert.equal(g.racks.length, 1);
  assert.equal(g.racks[0].length, 14);
  assert.equal(g.pool.length, 92);
  assert.deepEqual(g.table, []);
  assert.equal(g.turn, 0);
  const g2 = custom(soloConfig(), { racks: [ts('R1a R2a R3a A9a')] });
  assert.equal(C.validate(g2, { type: 'play', seat: 0, table: [ts('R1a R2a R3a')] }).code, 'meld-too-low');
});

test('el turno siempre vuelve al único asiento', () => {
  let g = C.newGame('K7QW3M', soloConfig());
  g = run(g, { type: 'draw', seat: 0 }, { type: 'draw', seat: 0 });
  assert.equal(g.turn, 0);
  assert.equal(g.draws[0], 2);
});

test('fin al vaciar el atril', () => {
  let g = custom(soloConfig({ initialMeld: 0 }), { racks: [ts('R1a R2a R3a')] });
  g = run(g, { type: 'play', seat: 0, table: [ts('R1a R2a R3a')] });
  assert.equal(g.phase, 'gameOver');
  const r = g.handResults[0];
  assert.equal(r.reason, 'out');
  assert.deepEqual(r.rackPoints, [0]);
  assert.deepEqual(r.draws, [0]);
  assert.deepEqual(r.hintsUsed, [{ basic: 0, full: 0 }]);
});

test('fin al pasar con el pozo vacío; resultado con puntos del atril, robos y pistas', () => {
  let g = custom(soloConfig({ hintLevel: 'full' }), { racks: [ts('R1a A9a')], pool: ts('M5a') });
  g.config.seats[0].hintLevel = 'full';
  g = run(g, { type: 'useHint', seat: 0, level: 'basic' }, { type: 'draw', seat: 0 });
  assert.equal(g.phase, 'play');
  g = run(g, { type: 'draw', seat: 0 });
  assert.equal(g.phase, 'gameOver');
  const r = g.handResults[0];
  assert.equal(r.reason, 'blocked');
  assert.deepEqual(r.rackPoints, [15]);
  assert.deepEqual(r.draws, [1]);
  assert.deepEqual(r.hintsUsed, [{ basic: 1, full: 0 }]);
  assert.equal(C.markKey('K7QW3M', 30, r.hintsUsed[0]), 'K7QW3M/30/basic');
});

test('comparación de marcas: menos puntos, luego menos robos, luego menos tiempo (FR-017)', () => {
  const m = (rackPoints, draws, ms) => ({ rackPoints, draws, ms, hints: 0 });
  assert.ok(C.compareMarks(m(0, 9, 900), m(3, 1, 10)) < 0);
  assert.ok(C.compareMarks(m(0, 5, 900), m(0, 6, 10)) < 0);
  assert.ok(C.compareMarks(m(0, 5, 100), m(0, 5, 200)) < 0);
  assert.equal(C.compareMarks(m(1, 1, 1), m(1, 1, 1)), 0);
});

test('marcas por semilla, bajada inicial y nivel de pista más alto usado', () => {
  assert.equal(C.markKey('K7QW3M', 30, { basic: 0, full: 0 }), 'K7QW3M/30/off');
  assert.equal(C.markKey('K7QW3M', 30, { basic: 3, full: 1 }), 'K7QW3M/30/full');
  assert.notEqual(C.markKey('K7QW3M', 30, { basic: 0, full: 0 }), C.markKey('K7QW3M', 25, { basic: 0, full: 0 }));
});

test('misma semilla, mismos robos en solitario', () => {
  let a = C.newGame('K7QW3M', soloConfig()), b = C.newGame('K7QW3M', soloConfig());
  for (let i = 0; i < 20; i++) { a = run(a, { type: 'draw', seat: 0 }); b = run(b, { type: 'draw', seat: 0 }); }
  assert.deepEqual(a.racks, b.racks);
});
