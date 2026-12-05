'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { C, t, ts } = require('./helpers.js');

test('106 fichas: 4 colores × 13 números × 2 copias + 2 comodines', () => {
  assert.equal(C.TILE_COUNT, 106);
  assert.deepEqual(C.JOKERS, [104, 105]);
  const seen = new Set();
  for (let id = 0; id < 104; id++) {
    assert.ok(!C.isJoker(id));
    const c = C.tileColor(id), n = C.tileNumber(id);
    assert.ok(c >= 0 && c <= 3 && n >= 1 && n <= 13);
    seen.add(c * 100 + n * 2 + (id % 2));
  }
  assert.equal(seen.size, 104);
  assert.ok(C.isJoker(104) && C.isJoker(105));
});

test('color, número y copia según el modelo de datos', () => {
  assert.equal(t('R1a'), 0);
  assert.equal(t('R1b'), 1);
  assert.equal(t('A1a'), 26);
  assert.equal(C.tileNumber(t('M7b')), 7);
  assert.equal(C.tileColor(t('M7b')), 2);
  assert.equal(C.tileNumber(t('N13b')), 13);
  assert.equal(C.tileColor(t('N13b')), 3);
});

test('rackPoints: cada ficha vale su número y el comodín 30', () => {
  assert.equal(C.rackPoints([]), 0);
  assert.equal(C.rackPoints(ts('R1a A13a M7b')), 21);
  assert.equal(C.rackPoints(ts('J0 R5a')), 35);
  assert.equal(C.rackPoints(ts('J0 J1')), 60);
});

test('sortRack por color y por número, sin mutar', () => {
  const r = ts('N2a J0 R9a A2a R1b M13a');
  const copy = r.slice();
  assert.deepEqual(C.sortRack(r, 'color'), ts('R1b R9a A2a M13a N2a J0'));
  assert.deepEqual(C.sortRack(r, 'number'), ts('R1b A2a N2a R9a M13a J0'));
  assert.deepEqual(r, copy);
});
