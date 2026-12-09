'use strict';
const test = require('node:test');
const { C, withHand, mainState, put, rigDice, assert } = require('./helpers');
const G = C.GEOMETRY;

// Pila como la de la interfaz: se vacía con cualquier acción que revela algo.
function makeHistory(state) {
  return { state, undo: [], redo: [] };
}
function act(h, action) {
  const r = C.apply(h.state, action);
  assert.ok(r.ok, r.error);
  if (C.actionReveals(h.state, action, r.state)) h.undo = [];
  else h.undo.push(h.state);
  if (h.undo.length > 300) h.undo.shift();
  h.redo = [];
  h.redo.action = null;
  h.lastAction = action;
  h.state = r.state;
}
function undo(h) { if (!h.undo.length) return false; h.redo.push(h.state); h.state = h.undo.pop(); return true; }
function redo(h) { if (!h.redo.length) return false; h.undo.push(h.state); h.state = h.redo.pop(); return true; }

const rich = () => { let s = withHand(mainState(3, 'preRoll'), 0, { wood: 5, brick: 5, wheat: 3, sheep: 3, ore: 3 }); put(s, 0, 'settlement', 20); return s; };

test('se deshace un camino mal puesto y se rehace (US1-6)', () => {
  const h = makeHistory(rigDice(rich(), 8));
  act(h, { type: 'roll', seat: 0 });
  assert.equal(h.undo.length, 0); // tirar revela
  assert.equal(h.state.phase, 'main');
  const before = h.state;
  act(h, { type: 'buildRoad', seat: 0, edge: G.vertices[20].edges[0] });
  assert.ok(undo(h));
  assert.equal(h.state, before);
  assert.ok(redo(h));
  assert.equal(h.state.roads[G.vertices[20].edges[0]], 0);
  // Una acción nueva vacía rehacer.
  undo(h);
  act(h, { type: 'bankTrade', seat: 0, give: 'wood', get: 'ore' });
  assert.equal(h.redo.length, 0);
});

test('no se deshace tras tirar, comprar, robar, acaparar o terminar el turno', () => {
  for (const [label, prep, action] of [
    ['roll', (s) => s, { type: 'roll', seat: 0 }],
    ['buyCard', (s) => { s.phase = 'main'; s.rolled = true; return s; }, { type: 'buyCard', seat: 0 }],
    ['playMonopoly', (s) => { s.players[0].cards.monopoly = 1; return s; }, { type: 'playMonopoly', seat: 0, resource: 'ore' }],
    ['endTurn', (s) => { s.phase = 'main'; s.rolled = true; return s; }, { type: 'endTurn', seat: 0 }],
  ]) {
    const s = prep(rich());
    const h = makeHistory(s);
    h.undo.push(s); // había algo que deshacer
    act(h, action);
    assert.equal(h.undo.length, 0, label);
  }
  // steal
  let s = rich(); s.phase = 'steal'; s.rolled = true;
  const t = G.vertices[33].tiles[0];
  s.robber = t;
  G.tiles[t].vertices.slice(0, 2).forEach((v, i) => { s.buildings[v] = null; });
  s.buildings[G.tiles[t].vertices[0]] = { owner: 1, kind: 'settlement' };
  s.buildings[G.tiles[t].vertices[3]] = { owner: 2, kind: 'settlement' };
  s = withHand(s, 1, { ore: 1 }); s = withHand(s, 2, { ore: 1 });
  const h = makeHistory(s); h.undo.push(s);
  act(h, { type: 'steal', seat: 0, from: 1 });
  assert.equal(h.undo.length, 0, 'steal');
  // Construir, cambiar con el banco y las cartas que no revelan sí se pueden deshacer.
  for (const a of ['buildRoad', 'bankTrade', 'playRoads', 'playPlenty']) assert.equal(C.ACTION_REVEALS[a], false, a);
});

test('mover a los bandoleros se deshace antes de robar, aun con una sola víctima', () => {
  let s = rich(); s.phase = 'moveRobber'; s.rolled = true;
  const t = G.tiles.findIndex((x, i) => i !== s.robber && !G.tiles[i].vertices.some((v) => s.buildings[v]));
  put(s, 1, 'settlement', G.tiles[t].vertices[0]);
  s = withHand(s, 1, { ore: 1 });
  const h = makeHistory(s);
  act(h, { type: 'moveRobber', seat: 0, tile: t });
  assert.equal(h.state.phase, 'steal');
  assert.equal(h.undo.length, 1);
  assert.ok(undo(h));
  assert.equal(h.state.phase, 'moveRobber');
  assert.equal(h.state.robber, s.robber);
  act(h, { type: 'moveRobber', seat: 0, tile: t });
  act(h, { type: 'steal', seat: 0, from: 1 });
  assert.equal(h.undo.length, 0, 'robar revela');
});
