'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { C, botsConfig, localConfig, playBots, aiConfig, run } = require('./helpers.js');

function noHidden(v, seat, g) {
  assert.ok(!('pool' in v), 'la vista tiene pool');
  assert.ok(!('racks' in v), 'la vista tiene racks');
  if (g.phase !== 'gameOver') assert.ok(!('seed' in v), 'la vista tiene seed');
  const s = JSON.stringify(v);
  g.racks.forEach((r, i) => {
    if (i === seat || r.length < 3) return;
    // El atril ajeno completo nunca aparece como arreglo en la vista.
    assert.ok(!s.includes(JSON.stringify(r)), 'aparece el atril del asiento ' + i);
  });
}

test('view(state, seat) no contiene atriles ajenos, pozo ni semilla', () => {
  const g = C.newGame('K7QW3M', botsConfig());
  for (let s = 0; s < 4; s++) {
    const v = C.view(g, s);
    noHidden(v, s, g);
    assert.deepEqual(v.rack, g.racks[s]);
    assert.deepEqual(v.rackCounts, [14, 14, 14, 14]);
    assert.equal(v.poolCount, 50);
    assert.equal(v.seat, s);
    assert.deepEqual(v.melded, [false, false, false, false]);
    assert.deepEqual(v.scores, [0, 0, 0, 0]);
    assert.equal(v.hintsUsed.length, 4);
  }
});

test('el log de la vista no revela fichas robadas por otros', () => {
  let g = C.newGame('K7QW3M', localConfig(3));
  for (let i = 0; i < 6; i++) g = run(g, { type: 'draw', seat: g.turn });
  for (let s = 0; s < 3; s++) {
    const v = C.view(g, s);
    v.log.filter((e) => e.type === 'draw').forEach((e) => {
      if (e.seat === s) assert.equal(typeof e.tile, 'number');
      else assert.ok(!('tile' in e), 'robo ajeno con ficha');
    });
  }
});

test('view(state, null) es la del espectador', () => {
  const g = C.newGame('K7QW3M', localConfig(2));
  const v = C.view(g, null);
  assert.deepEqual(v.rack, []);
  assert.equal(v.seat, null);
  noHidden(v, -1, g);
  assert.ok(v.log.every((e) => !('tile' in e)));
});

test('durante manos enteras ninguna vista filtra información (SC-008)', () => {
  for (let k = 0; k < 5; k++) {
    playBots(C.newSeed(k * 31337), aiConfig(['normal', 'easy', 'normal']), {
      check: (g) => { for (let s = 0; s < 3; s++) noHidden(C.view(g, s), s, g); noHidden(C.view(g, null), -1, g); },
    });
  }
});

test('la semilla aparece solo al terminar la partida', () => {
  const { state } = playBots('K7QW3M', aiConfig(['normal', 'normal']));
  assert.equal(state.phase, 'gameOver');
  assert.equal(C.view(state, 0).seed, 'K7QW3M');
});
