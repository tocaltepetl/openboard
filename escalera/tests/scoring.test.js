'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { C, ts, custom, localConfig, run, playBots, aiConfig } = require('./helpers.js');

test('salida: cada perdedor resta su atril y el ganador suma el total (FR-009)', () => {
  let g = custom(localConfig(3), { racks: [ts('R1a R2a R3a'), ts('A5a J0'), ts('M13a N2a')], melded: [true, false, false] });
  g = run(g, { type: 'play', seat: 0, table: [ts('R1a R2a R3a')] });
  const r = g.handResults[0];
  assert.equal(r.reason, 'out');
  assert.deepEqual(r.winners, [0]);
  assert.deepEqual(r.rackPoints, [0, 35, 15]);
  assert.deepEqual(r.delta, [50, -35, -15]);
  assert.deepEqual(g.scores, [50, -35, -15]);
});

test('bloqueo: gana el de menos puntos; los demás restan la diferencia', () => {
  let g = custom(localConfig(3), { racks: [ts('R10a A2a'), ts('M5a'), ts('N9a N9b')], pool: [], melded: [true, true, true] });
  g = run(g, { type: 'draw', seat: 0 }, { type: 'draw', seat: 1 }, { type: 'draw', seat: 2 });
  const r = g.handResults[0];
  assert.equal(r.reason, 'blocked');
  assert.deepEqual(r.winners, [1]);
  assert.deepEqual(r.rackPoints, [12, 5, 18]);
  assert.deepEqual(r.delta, [-7, 20, -13]);
});

test('bloqueo con empate en puntos: gana quien tiene menos fichas; si sigue, se comparte', () => {
  let g = custom(localConfig(3), { racks: [ts('R10a'), ts('M5a A5a'), ts('N12a')], pool: [], melded: [true, true, true] });
  g = run(g, { type: 'draw', seat: 0 }, { type: 'draw', seat: 1 }, { type: 'draw', seat: 2 });
  assert.deepEqual(g.handResults[0].winners, [0]);
  assert.deepEqual(g.handResults[0].delta, [2, 0, -2]);
  let h = custom(localConfig(3), { racks: [ts('R10a'), ts('M10a'), ts('N12a')], pool: [], melded: [true, true, true] });
  h = run(h, { type: 'draw', seat: 0 }, { type: 'draw', seat: 1 }, { type: 'draw', seat: 2 });
  assert.deepEqual(h.handResults[0].winners, [0, 1]);
  assert.deepEqual(h.handResults[0].delta, [2, 2, -2]);
});

test('comodín en el atril vale 30 en contra', () => {
  let g = custom(localConfig(2), { racks: [ts('R1a R2a R3a'), ts('J1')], melded: [true, false] });
  g = run(g, { type: 'play', seat: 0, table: [ts('R1a R2a R3a')] });
  assert.deepEqual(g.handResults[0].delta, [30, -30]);
});

test('partidas de 1, 3 y 5 manos; nextHand y gameOver', () => {
  for (const hands of [1, 3, 5]) {
    let g = C.newGame('K7QW3M', aiConfig(['normal', 'normal'], { hands }));
    const mem = [null, null];
    let guard = 0;
    while (g.phase !== 'gameOver' && guard++ < 5000) {
      if (g.phase === 'handOver') { g = run(g, { type: 'nextHand' }); continue; }
      const d = C.aiDecide(C.view(g, g.turn), 'normal', mem[g.turn]);
      mem[g.turn] = d.memory;
      g = run(g, d.action);
    }
    assert.equal(g.phase, 'gameOver');
    assert.equal(g.handResults.length, hands);
    assert.equal(g.hand, hands);
    const sum = g.handResults.reduce((acc, r) => acc.map((x, i) => x + r.delta[i]), [0, 0]);
    assert.deepEqual(g.scores, sum);
    assert.deepEqual(C.validate(g, { type: 'nextHand' }), { code: 'wrong-phase' });
  }
});

test('partida hasta un puntaje objetivo', () => {
  let g = C.newGame('K7QW3M', aiConfig(['hard', 'easy'], { hands: { target: 50 } }));
  const mem = [null, null];
  let guard = 0;
  while (g.phase !== 'gameOver' && guard++ < 20000) {
    if (g.phase === 'handOver') { g = run(g, { type: 'nextHand' }); continue; }
    const d = C.aiDecide(C.view(g, g.turn), g.config.seats[g.turn].aiLevel, mem[g.turn]);
    mem[g.turn] = d.memory;
    g = run(g, d.action);
  }
  assert.equal(g.phase, 'gameOver');
  assert.ok(g.scores.some((s) => s >= 50) || g.hand >= 99);
});

test('handScore calcula el resultado desde el estado', () => {
  const g = custom(localConfig(2), { racks: [[], ts('R5a')], melded: [true, true] });
  const r = C.handScore(g);
  assert.equal(r.reason, 'out');
  assert.deepEqual(r.delta, [5, -5]);
  assert.deepEqual(r.hintsUsed, [{ basic: 0, full: 0 }, { basic: 0, full: 0 }]);
});
