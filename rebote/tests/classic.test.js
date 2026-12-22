'use strict';
// Tablero clásico: cuatro paneles fijos en 6 acomodos; acomodo, robots y orden de objetivos salen de la semilla.
const test = require('node:test');
const assert = require('node:assert/strict');
const { C } = require('./helpers.js');

// Los 6 tableros esperados, como código para compartir (en el orden de CLASSIC_ORDERS).
const CODES = [
  'rr1.RBlAUYECxXlPvYWC8sJwjBBiCKaU8wxxwpCSE6J8ixVDMmZUktBba22pOSc659JCiFGqMYexBobRXEPGOcdBJyUTnoPOmhIEVGQUhpbU2HlaENqSHOBcMoJmwpLEEkTmCKCKZIzETDASRn_4AJ1yimbIC1w',
  'rr1.RBlAUYECxX3mMBest8JwjBBiCKaU8wxxwpCSE6J8ixVDMmYSWgtpTSEipFcI8Jia1UqKVQwhlzTmmOseOcdBJyUTnoPOmhIEVpZY4ppE3BBc0MJmwpLEEkTmCKCKZIzETDAQyVBWkqQSIj_4AJ1yimbIC4Q',
  'rr1.RBlAUYBb71wKEeWC8sJwjBBiCKaU8wxxkupdc49pa6l2KMSOqdcSw1jtmdC4F1JCiFGqMYexBobRXEPGOcdBJyUTnoPOmhIEVLCUZBh5WJRaENzWHDKC4EJmxBJEtMpkjNIMMA6mkuLSRn_4AK0SitTICFo',
  'rr1.RBlAUYF5SwQKEfest8JwjBBiCKaU8wxx3HOMcG0NZSylDpIOqdcSw1jtmdC4Fxia1UqKVQwhlzTmmOseOcdBJyUTnoPOmhIEVlCWlljimhYc0NxiwuBCZsQSRLTKZIzSDDAOppDJUqQSNH_4AKCSipFICFo',
  'rr1.RBlAUYBb713mMAK-BcJwjBBiCKaU8wxxkupdc49pa6l2KMSSWgtpTSEipFcI8MzBljJlUIiNAbonQsBYOcdBJyUTnoPOmhIEVLCYlFpE3BBc1gLCgmbEEkTgxolKZIqUDLZMMBBWkuLSIj_4AK0SitTIC4Q',
  'rr1.RBlAUYF5SwFPvYK-BcJwjBBiCKaU8wxx3HOMcG0NZSylDpJUktBba22pOSc658zBljJlUIiNAbonQsBYOcdBJyUTnoPOmhIEVIaW1NZQmhYakhzgXGLCwoJmxBJE4MaJSmSKlAy2TDASNH_4AKCSipFIC1w',
];
const plain = (b) => { const o = C.plainBoard(b); return { ...o, walls: [...o.walls].sort(), blocked: [...o.blocked].sort() }; };

test('los 6 acomodos dan los tableros esperados', () => {
  assert.equal(C.CLASSIC_ORDERS.length, 6);
  C.CLASSIC_ORDERS.forEach((o, i) => assert.deepEqual(plain(C.classicBoard(o)), plain(C.decodeState(CODES[i]).board), 'acomodo ' + o));
});

test('cada combinación de color y forma sale una sola vez, más el vórtice', () => {
  const t = Object.values(C.classicBoard(C.CLASSIC_ORDERS[0]).targets).map((x) => x.color + ' ' + x.shape);
  assert.equal(t.length, 17);
  assert.equal(new Set(t).size, 17);
  assert.equal(t.filter((x) => x === 'multicolor vortice').length, 1);
});

test('la semilla clásica es repetible y sortea acomodo, robots y objetivos', () => {
  const boards = new Set(), robots = new Set(), decks = new Set();
  for (let k = 0; k < 200; k++) {
    const seed = C.CLASSIC_PREFIX + 'S' + k, a = C.projectFromSeed(seed, { n: 8, mirrors: true }), b = C.projectFromSeed(seed);
    assert.deepEqual(plain(a.board), plain(b.board));
    assert.deepEqual(a.robots, b.robots);
    assert.equal(a.n, 16);
    assert.equal(Object.keys(a.robots).length, 5);
    for (const p of Object.values(a.robots)) assert.ok(!a.board.targets[p.join(':')] && !a.board.blocked.has(p.join(':')));
    boards.add(JSON.stringify(plain(a.board))); robots.add(JSON.stringify(a.robots));
    decks.add(C.deckFor(a.board.targets, seed).join());
  }
  assert.equal(boards.size, 6, 'salen los 6 acomodos');
  assert.equal(robots.size, 200);
  assert.equal(decks.size, 200);
});

test('las semillas de siempre dan el mismo tablero al azar que antes', () => {
  const rnd = C.seededRandom('K7QW3M'), board = C.randomBoard(12, rnd, { mirrors: true }), robots = C.randomRobots(board, rnd);
  const p = C.projectFromSeed('K7QW3M', { n: 12, mirrors: true });
  assert.deepEqual(plain(p.board), plain(board));
  assert.deepEqual(p.robots, robots);
});
