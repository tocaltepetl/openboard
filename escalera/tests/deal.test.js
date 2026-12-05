'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { C, SEED, soloConfig, botsConfig, localConfig, allTiles, run } = require('./helpers.js');

const full = Array.from({ length: 106 }, (_, i) => i);

test('reparto de 14 por asiento con 1 a 4 asientos; la unión es 0…105', () => {
  for (const cfg of [soloConfig(), localConfig(2), botsConfig(['easy', 'hard']), botsConfig()]) {
    const g = C.newGame(SEED, cfg);
    const n = cfg.seats.length;
    assert.equal(g.racks.length, n);
    g.racks.forEach((r) => assert.equal(r.length, 14));
    assert.equal(g.pool.length, 106 - 14 * n);
    assert.deepEqual(g.table, []);
    assert.deepEqual(allTiles(g), full);
    assert.ok(g.turn >= 0 && g.turn < n);
    assert.equal(g.v, 1);
    assert.equal(g.hand, 1);
    assert.equal(g.phase, 'play');
  }
});

test('500 semillas: mismo reparto y misma secuencia de robos (SC-005)', () => {
  const cfg = botsConfig();
  for (let k = 0; k < 500; k++) {
    const seed = C.newSeed((k * 2654435761) >>> 0);
    const a = C.newGame(seed, cfg), b = C.newGame(seed, cfg);
    assert.deepEqual(a, b);
    let x = a, y = b;
    for (let i = 0; i < 8; i++) {
      x = run(x, { type: 'draw', seat: x.turn });
      y = run(y, { type: 'draw', seat: y.turn });
    }
    assert.deepEqual(x.racks, y.racks);
  }
});

test('semillas distintas dan repartos distintos', () => {
  const cfg = soloConfig();
  assert.notDeepEqual(C.newGame('K7QW3M', cfg).racks, C.newGame('K7QW3N', cfg).racks);
});

test('la mano 2 usa su propio flujo y rota el jugador inicial', () => {
  const cfg = localConfig(3, { hands: 3 });
  const g1 = C.newGame(SEED, cfg);
  const g2 = C.dealHand(g1, 2);
  assert.equal(g2.hand, 2);
  assert.equal(g2.turn, (g1.turn + 1) % 3);
  assert.notDeepEqual(g2.racks, g1.racks);
  assert.deepEqual(allTiles(g2), full);
  assert.deepEqual(C.dealHand(g1, 2), g2);
});

test('semillas: alfabeto de 31 símbolos sin ambiguos', () => {
  assert.equal(C.SEED_ALPHABET, '23456789ABCDEFGHJKMNPQRSTUVWXYZ');
  assert.equal(C.SEED_ALPHABET.length, 31);
  assert.equal(C.parseSeed(' k7qw3m '), 'K7QW3M');
  assert.equal(C.parseSeed('K7QW3'), null);
  assert.equal(C.parseSeed('K7QW3O'), null);
  assert.equal(C.parseSeed('K1QW3M'), null);
  assert.equal(C.parseSeed(null), null);
  assert.equal(C.parseSeed(123456), null);
  for (let i = 0; i < 100; i++) assert.equal(C.parseSeed(C.newSeed(i * 7919)), C.newSeed(i * 7919));
});
