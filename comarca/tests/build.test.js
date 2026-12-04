'use strict';
const test = require('node:test');
const { C, play, withHand, mainState, put, edgeBetween, assert, checkBank } = require('./helpers');
const G = C.GEOMETRY;
const ALL = { wood: 10, brick: 10, ore: 10, wheat: 10, sheep: 10 };

test('costos (FR-008)', () => {
  assert.deepEqual(C.COSTS.road, { wood: 1, brick: 1 });
  assert.deepEqual(C.COSTS.settlement, { wood: 1, brick: 1, wheat: 1, sheep: 1 });
  assert.deepEqual(C.COSTS.city, { wheat: 2, ore: 3 });
  assert.deepEqual(C.COSTS.card, { wheat: 1, sheep: 1, ore: 1 });
  let s = withHand(mainState(3), 0, ALL);
  const v = 20;
  put(s, 0, 'settlement', v);
  const e = G.vertices[v].edges[0];
  s = play(s, { type: 'buildRoad', seat: 0, edge: e });
  assert.deepEqual(s.players[0].hand, { wood: 9, brick: 9, ore: 10, wheat: 10, sheep: 10 });
  s = play(s, { type: 'buildCity', seat: 0, vertex: v });
  assert.deepEqual(s.players[0].hand, { wood: 9, brick: 9, ore: 7, wheat: 8, sheep: 10 });
  checkBank(s);
});

test('camino: conexión, ocupado, rival que corta el paso (FR-009)', () => {
  let s = withHand(mainState(3), 0, ALL);
  const v = 20; put(s, 0, 'settlement', v);
  const far = G.edges.findIndex((e) => !e.vertices.includes(v) && !e.vertices.some((u) => G.vertices[u].vertices.includes(v)));
  assert.equal(C.apply(s, { type: 'buildRoad', seat: 0, edge: far }).error, 'not-connected');
  assert.equal(C.apply(s, { type: 'buildRoad', seat: 0, edge: 72 }).error, 'bad-index');
  const e1 = G.vertices[v].edges[0];
  s = play(s, { type: 'buildRoad', seat: 0, edge: e1 });
  assert.equal(C.apply(s, { type: 'buildRoad', seat: 0, edge: e1 }).error, 'occupied');
  // Un poblado rival al final del camino corta la conexión hacia delante.
  const u = G.edges[e1].vertices.find((x) => x !== v);
  put(s, 1, 'settlement', u);
  const beyond = G.vertices[u].edges.find((e) => e !== e1);
  assert.equal(C.apply(s, { type: 'buildRoad', seat: 0, edge: beyond }).error, 'not-connected');
  assert.equal(C.apply(s, { type: 'buildRoad', seat: 1, edge: beyond }).error, 'not-your-turn');
});

test('poblado: distancia, conexión a camino propio y costo', () => {
  let s = withHand(mainState(3), 0, ALL);
  const v = 20; put(s, 0, 'settlement', v);
  const p = [v, ...[G.vertices[v].vertices[0]]];
  const e1 = edgeBetween(p[0], p[1]);
  put(s, 0, 'road', e1);
  assert.equal(C.apply(s, { type: 'buildSettlement', seat: 0, vertex: p[1] }).error, 'distance-rule');
  const w = G.vertices[p[1]].vertices.find((x) => x !== v);
  assert.equal(C.apply(s, { type: 'buildSettlement', seat: 0, vertex: w }).error, 'not-connected');
  put(s, 0, 'road', edgeBetween(p[1], w));
  assert.equal(C.apply(s, { type: 'buildSettlement', seat: 0, vertex: v }).error, 'occupied');
  const poor = withHand(s, 0, { wood: 1, brick: 1, wheat: 1 });
  assert.equal(C.apply(poor, { type: 'buildSettlement', seat: 0, vertex: w }).error, 'not-enough-resources');
  s = play(s, { type: 'buildSettlement', seat: 0, vertex: w });
  assert.equal(s.players[0].pieces.settlements, 3);
});

test('límites de piezas (FR-010) y la ciudad devuelve su poblado', () => {
  let s = withHand(mainState(3), 0, ALL);
  put(s, 0, 'settlement', 20);
  s.players[0].pieces.roads = 0;
  assert.equal(C.apply(s, { type: 'buildRoad', seat: 0, edge: G.vertices[20].edges[0] }).error, 'no-pieces');
  s.players[0].pieces.cities = 0;
  assert.equal(C.apply(s, { type: 'buildCity', seat: 0, vertex: 20 }).error, 'no-pieces');
  s.players[0].pieces.cities = 4;
  const before = s.players[0].pieces.settlements;
  s = play(s, { type: 'buildCity', seat: 0, vertex: 20 });
  assert.equal(s.players[0].pieces.settlements, before + 1);
  assert.equal(s.players[0].pieces.cities, 3);
  assert.equal(C.apply(s, { type: 'buildCity', seat: 0, vertex: 20 }).error, 'occupied');
  // Sin poblados en la reserva no hay poblado.
  s.players[0].pieces.settlements = 0;
  assert.ok(!C.legalActions(s, 0).some((a) => a.type === 'buildSettlement'));
});

test('missing() dice qué falta para la ciudad (US1-4) y targets() por tipo', () => {
  let s = withHand(mainState(3), 0, { wheat: 1, ore: 1 });
  assert.deepEqual(C.missing(s, 0, 'city'), { wheat: 1, ore: 2 });
  assert.deepEqual(C.missing(s, 0, 'road'), { wood: 1, brick: 1 });
  put(s, 0, 'settlement', 20);
  assert.ok(!C.legalActions(s, 0).some((a) => a.type === 'buildCity'));
  assert.deepEqual(C.targets(s, 0, 'city'), [20]);
  assert.deepEqual(C.targets(s, 0, 'road').sort(), G.vertices[20].edges.slice().sort());
  assert.deepEqual(C.targets(s, 0, 'settlement'), []);
  assert.equal(C.targets(s, 0, 'robber').length, 18);
  assert.ok(!C.targets(s, 0, 'robber').includes(s.robber));
});

test('el registro dice qué se pagó al construir o comprar (y nada en lo gratis)', () => {
  let s = withHand(mainState(3), 0, ALL);
  put(s, 0, 'settlement', 20);
  const last = (st) => st.log[st.log.length - 1];
  s = play(s, { type: 'buildRoad', seat: 0, edge: G.vertices[20].edges[0] });
  assert.deepEqual(s.log.filter((e) => e.kind === 'build').pop().data.paid, C.COSTS.road);
  s = play(s, { type: 'buildCity', seat: 0, vertex: 20 });
  assert.deepEqual(s.log.filter((e) => e.kind === 'build').pop().data.paid, C.COSTS.city);
  s = play(s, { type: 'buyCard', seat: 0 });
  assert.deepEqual(last(s).data.paid, C.COSTS.card);
  // Colocación inicial: gratis, sin «paid».
  const g = C.newGame({ seed: 'K7PQ3M', players: [0, 1, 2].map((i) => ({ name: 'J' + i, color: i, kind: 'human', aiLevel: null })), mode: 'local' });
  const t = play(g, { type: 'placeSettlement', seat: 0, vertex: C.targets(g, 0, 'settlement')[0] });
  assert.equal(t.log.filter((e) => e.kind === 'build').pop().data.paid, undefined);
});
