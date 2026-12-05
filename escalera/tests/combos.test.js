'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { C, ts } = require('./helpers.js');

const ok = (s) => C.classify(ts(s));
const err = (s) => C.comboError(ts(s));

test('grupos de 3 y 4 válidos', () => {
  assert.deepEqual(ok('R7a A7a M7b'), { kind: 'group', values: [7, 7, 7], points: 21 });
  assert.equal(ok('R7a A7a M7b N7a').points, 28);
  assert.equal(ok('R7a J0 N7a').kind, 'group');
});

test('grupos inválidos', () => {
  assert.equal(err('R7a R7b A7a'), 'group-same-color');
  assert.equal(err('R7a A8a M7a'), 'group-different-number');
  assert.equal(err('R7a A7a M7a N7a J0'), 'group-too-long');
  assert.equal(err('R7a A7a'), 'too-short');
  assert.equal(err(''), 'too-short');
  assert.equal(C.classify(ts('R7a R7b A7a')), null);
});

test('escaleras de 3 a 13', () => {
  assert.deepEqual(ok('R1a R2a R3a'), { kind: 'run', values: [1, 2, 3], points: 6 });
  assert.equal(ok('A1a A2a A3a A4a A5a A6a A7a A8a A9a A10a A11a A12a A13a').points, 91);
  assert.equal(ok('M11a M12a M13b').kind, 'run');
});

test('escaleras inválidas', () => {
  assert.equal(err('R1a A2a R3a'), 'run-mixed-color');
  assert.equal(err('R1a R2a R4a'), 'run-not-consecutive');
  assert.equal(err('R12a R13a R1a'), 'run-not-consecutive');
  assert.equal(err('R3a R2a R1a'), 'run-not-consecutive');
  assert.equal(err('J0 R1a R2a'), 'run-out-of-range');
  assert.equal(err('R12a R13a J0'), 'run-out-of-range');
});

test('comodines en medio y en los extremos toman el valor de su posición', () => {
  assert.deepEqual(ok('R4a J0 R6a').values, [4, 5, 6]);
  assert.deepEqual(ok('J0 R5a R6a').values, [4, 5, 6]);
  assert.deepEqual(ok('R5a R6a J1').values, [5, 6, 7]);
  assert.deepEqual(ok('R5a J0 J1 R8a').values, [5, 6, 7, 8]);
  assert.equal(err('R5a J0 R8a'), 'run-not-consecutive');
});

test('ambigüedad con una sola ficha no comodín: primero escalera, luego grupo', () => {
  assert.deepEqual(ok('J0 J1 R5a'), { kind: 'run', values: [3, 4, 5], points: 12 });
  assert.deepEqual(ok('J0 J1 R1a'), { kind: 'group', values: [1, 1, 1], points: 3 });
  assert.deepEqual(ok('R13a J0 J1'), { kind: 'group', values: [13, 13, 13], points: 39 });
  assert.deepEqual(ok('R12a J0 J1').kind, 'group');
  assert.deepEqual(ok('R11a J0 J1').values, [11, 12, 13]);
});

test('ids fuera de rango o repetidos no forman combinación', () => {
  assert.equal(C.classify([1, 1, 2]), null);
  assert.equal(C.classify([0, 2, 106]), null);
  assert.equal(C.classify(['a', 2, 4]), null);
});
