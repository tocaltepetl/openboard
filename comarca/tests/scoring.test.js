'use strict';
const test = require('node:test');
const { C, play, withHand, mainState, put, simplePath, edgeBetween, assert } = require('./helpers');
const G = C.GEOMETRY;

const roads = (s, seat, edges) => { edges.forEach((e) => put(s, seat, 'road', e)); return s; };

test('camino más largo: línea, ramas y ciclos', () => {
  const s = mainState(3);
  const p = simplePath(0, 6);
  roads(s, 0, p.edges);
  assert.equal(C.longestFor(s, 0), 6);
  // Una rama corta en medio no alarga el camino más largo.
  const mid = p.vertices[3];
  const branch = G.vertices[mid].edges.find((e) => !p.edges.includes(e));
  if (branch !== undefined) { put(s, 0, 'road', branch); assert.equal(C.longestFor(s, 0), 6); }
  // Ciclo: las 6 aristas de una casilla.
  const c = mainState(3);
  roads(c, 1, G.tiles[18].edges);
  assert.equal(C.longestFor(c, 1), 6);
  // Ciclo con una cola: 6 + 1.
  const v = G.tiles[18].vertices[0];
  const tail = G.vertices[v].edges.find((e) => !G.tiles[18].edges.includes(e));
  put(c, 1, 'road', tail);
  assert.equal(C.longestFor(c, 1), 7);
});

test('un poblado rival corta el camino; se recalcula al construir', () => {
  let s = withHand(mainState(3), 1, { wood: 1, brick: 1, wheat: 1, sheep: 1 });
  const p = simplePath(0, 5);
  roads(s, 0, p.edges);
  s.longest = { holder: 0, length: 5 };
  // El rival construye en el vértice central del camino.
  const mid = p.vertices[2];
  const re = G.vertices[mid].edges.find((e) => !p.edges.includes(e));
  put(s, 1, 'road', re);
  s.current = 1;
  s = play(s, { type: 'buildSettlement', seat: 1, vertex: mid });
  assert.equal(C.longestFor(s, 0), 3);
  assert.equal(s.longest.holder, null);
});

// Caminos disjuntos (con un vértice de separación) para varios jugadores.
function disjointPaths(lens) {
  const used = new Set();
  return lens.map((len) => {
    for (let v0 = 0; v0 < G.vertices.length; v0++) {
      if (used.has(v0)) continue;
      try {
        const p = simplePath(v0, len, used);
        p.vertices.forEach((v) => { used.add(v); G.vertices[v].vertices.forEach((u) => used.add(u)); });
        return p;
      } catch (e) { /* probar otro inicio */ }
    }
    throw new Error('sin caminos');
  });
}
// Recalcula los títulos con un camino suelto del jugador 3 (de 4).
function trigger(s) {
  const v = G.vertices.findIndex((x, i) => C.targets(s, 3, 'settlement').length >= 0 && !s.buildings[i] && x.vertices.every((u) => !s.buildings[u]) && x.edges.some((e) => s.roads[e] === null && G.edges[e].vertices.every((w) => !s.buildings[w] || w === i)));
  put(s, 3, 'settlement', v);
  const e = G.vertices[v].edges.find((x) => s.roads[x] === null);
  s.current = 3;
  s = withHand(s, 3, { wood: 1, brick: 1 });
  return play(s, { type: 'buildRoad', seat: 3, edge: e });
}

test('empates del camino más largo: el titular empatado conserva; si lo pierde y empatan otros, sin dueño', () => {
  // A: titular con 5 y otro llega a 5 → conserva.
  let [p0, p1, p2] = disjointPaths([5, 5, 4]);
  let s = mainState(4);
  roads(s, 0, p0.edges); roads(s, 1, p1.edges); roads(s, 2, p2.edges);
  s.longest = { holder: 0, length: 5 };
  s = trigger(s);
  assert.equal(s.longest.holder, 0);
  // B: el titular queda cortado y los otros dos empatan con 5 → sin dueño.
  [p0, p1, p2] = disjointPaths([6, 5, 5]);
  s = mainState(4);
  roads(s, 0, p0.edges); roads(s, 1, p1.edges); roads(s, 2, p2.edges);
  s.longest = { holder: 0, length: 6 };
  put(s, 3, 'settlement', p0.vertices[3]);
  assert.ok(C.longestFor(s, 0) < 5);
  s = trigger(s);
  assert.equal(s.longest.holder, null);
  // C: lo mismo, pero solo uno tiene 5 → se lo lleva.
  [p0, p1, p2] = disjointPaths([6, 5, 4]);
  s = mainState(4);
  roads(s, 0, p0.edges); roads(s, 1, p1.edges); roads(s, 2, p2.edges);
  s.longest = { holder: 0, length: 6 };
  put(s, 3, 'settlement', p0.vertices[3]);
  s = trigger(s);
  assert.equal(s.longest.holder, 1);
  assert.equal(C.score(s, 1).longest, 2);
  // D: sin titular y empate a 5 → nadie; con 4 tramos tampoco hay título.
  [p0, p1] = disjointPaths([5, 5]);
  s = mainState(4);
  roads(s, 0, p0.edges); roads(s, 1, p1.edges);
  s = trigger(s);
  assert.equal(s.longest.holder, null);
  [p0] = disjointPaths([4]);
  s = mainState(4);
  roads(s, 0, p0.edges);
  s = trigger(s);
  assert.equal(s.longest.holder, null);
});

test('mayor guardia: con 3 alguaciles, y otro se la quita solo superándolo', () => {
  let s = mainState(3);
  s.players[0].played.knight = 2; s.players[0].cards.knight = 1;
  s = play(s, { type: 'playKnight', seat: 0 });
  assert.deepEqual(s.army, { holder: 0, size: 3 });
  s.phase = 'main'; s.current = 1; s.cardPlayedThisTurn = false;
  s.players[1].played.knight = 2; s.players[1].cards.knight = 1;
  s = play(s, { type: 'playKnight', seat: 1 });
  assert.equal(s.army.holder, 0); // empatar no basta
  s.phase = 'main'; s.cardPlayedThisTurn = false; s.players[1].cards.knight = 1;
  s = play(s, { type: 'playKnight', seat: 1 });
  assert.deepEqual(s.army, { holder: 1, size: 4 });
  assert.equal(C.score(s, 1).army, 2);
  assert.equal(C.score(s, 0).army, 0);
});

test('victoria del jugador en turno con 10 y desglose de todos (US1-5)', () => {
  let s = mainState(3);
  [0, 10, 30].forEach((v) => put(s, 0, 'city', v));
  [40, 50].forEach((v) => put(s, 0, 'settlement', v));
  s.army = { holder: 0, size: 3 }; // 6 + 2 + 2 = 10, pero se comprueba tras su acción
  s = withHand(s, 0, { wood: 4 });
  put(s, 1, 'settlement', 25);
  s = play(s, { type: 'bankTrade', seat: 0, give: 'wood', get: 'ore' });
  assert.equal(s.phase, 'ended');
  assert.equal(s.winner, 0);
  const win = s.log[s.log.length - 1];
  assert.equal(win.kind, 'win');
  assert.equal(win.data.breakdown.length, 3);
  assert.deepEqual(win.data.breakdown[0], { total: 10, settlements: 2, cities: 3, vp: 0, longest: 0, army: 2 });
  assert.equal(win.data.breakdown[1].total, 1);
  assert.equal(C.apply(s, { type: 'endTurn', seat: 0 }).error, 'game-over');
  assert.equal(C.isOver(s), true);
});

test('publicScore no cuenta las cartas de punto ocultas', () => {
  const s = mainState(3);
  put(s, 0, 'settlement', 20);
  s.players[0].cards.vp = 1; s.players[0].newCards.vp = 1;
  assert.equal(C.score(s, 0).total, 3);
  assert.equal(C.publicScore(s, 0).total, 1);
  assert.equal(C.publicScore(s, 0).vp, 0);
});
