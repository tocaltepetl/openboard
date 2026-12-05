'use strict';
const test = require('node:test');
const { C, play, mainState, assert } = require('./helpers');
const G = C.GEOMETRY;

test('applyUnchecked (modo debug): ignora reglas, no cambia apply', () => {
  const s = mainState(3);
  // Sin recursos ni conexión: apply lo rechaza; forzado se construye igual.
  const far = 40;
  assert.ok(!C.apply(s, { type: 'buildRoad', seat: 0, edge: far }).ok);
  const r = C.applyUnchecked(s, { type: 'buildRoad', seat: 0, edge: far });
  assert.ok(r.ok);
  assert.equal(r.state.roads[far], 0);
  // Fuera de turno también.
  assert.ok(C.applyUnchecked(s, { type: 'buildRoad', seat: 1, edge: 41 }).ok);
  // Tirada con dados elegidos solo al forzar; apply ignora «dice».
  const p = mainState(3, 'preRoll');
  const f = C.applyUnchecked(p, { type: 'roll', seat: 0, dice: [3, 4] });
  assert.deepEqual(f.state.dice, [3, 4]);
  assert.ok(f.state.phase === 'discard' || f.state.phase === 'moveRobber');
  const n = C.apply(p, { type: 'roll', seat: 0, dice: [3, 4] });
  const plain = C.apply(p, { type: 'roll', seat: 0 });
  assert.deepEqual(n.state.dice, plain.state.dice);
  // Lo que revienta al ejecutarse vuelve como error, sin lanzar.
  const bad = C.applyUnchecked(s, { type: 'buildCity', seat: 0, vertex: 999 });
  assert.equal(bad.ok, false);
  assert.ok(!C.applyUnchecked(s, { type: 'nada', seat: 0 }).ok);
  // El estado original no cambia.
  assert.equal(s.roads[far], null);
  assert.ok(G.edges.length > far);
});
