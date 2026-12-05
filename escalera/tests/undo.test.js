'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { C } = require('./helpers.js');

const snap = (i) => ({ table: [[i, i + 1, i + 2]], rack: [i] });

test('deshacer y rehacer instantáneas en orden', () => {
  let h = C.historyNew(snap(0));
  h = C.historyPush(h, snap(1));
  h = C.historyPush(h, snap(2));
  let r = C.historyUndo(h);
  assert.deepEqual(r.snapshot, snap(1));
  r = C.historyUndo(r.h);
  assert.deepEqual(r.snapshot, snap(0));
  assert.equal(C.historyUndo(r.h), null);
  let f = C.historyRedo(r.h);
  assert.deepEqual(f.snapshot, snap(1));
  f = C.historyRedo(f.h);
  assert.deepEqual(f.snapshot, snap(2));
  assert.equal(C.historyRedo(f.h), null);
});

test('un push tras deshacer vacía lo rehacible', () => {
  let h = C.historyPush(C.historyPush(C.historyNew(snap(0)), snap(1)), snap(2));
  const r = C.historyUndo(h);
  h = C.historyPush(r.h, snap(9));
  assert.equal(C.historyRedo(h), null);
  assert.deepEqual(C.historyUndo(h).snapshot, snap(1));
});

test('el límite de 300 descarta lo más viejo', () => {
  let h = C.historyNew(snap(0));
  for (let i = 1; i <= 400; i++) h = C.historyPush(h, snap(i));
  assert.equal(h.past.length, 300);
  assert.deepEqual(h.past[0], snap(101));
  let n = 0, r = { h };
  while ((r = C.historyUndo(r.h))) n++;
  assert.equal(n, 299);
});

test('las instantáneas son copias', () => {
  const s = snap(5);
  const h = C.historyNew(s);
  s.rack.push(99);
  assert.deepEqual(h.past[0], snap(5));
});

test('no hay acción ni función para deshacer jugadas confirmadas (FR-016)', () => {
  const bad = Object.keys(C).filter((k) => /undo|revert|rollback|takeback/i.test(k) && k !== 'historyUndo');
  assert.deepEqual(bad, []);
  const g = C.newGame('K7QW3M', { mode: 'solo', seats: [{ name: 'Ana', kind: 'human', aiLevel: null, hintLevel: 'off', mark: 0 }], hands: 1, turnSeconds: null, initialMeld: 30, hintLevel: 'off' });
  for (const type of ['undo', 'redo', 'revert']) assert.deepEqual(C.validate(g, { type, seat: 0 }), { code: 'bad-action' });
});
