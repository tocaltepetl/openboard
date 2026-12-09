'use strict';
const test = require('node:test');
const { C, SEED, game, play, assert, sumRes, checkBank } = require('./helpers');
const G = C.GEOMETRY;

for (const n of [3, 4]) {
  test('colocación en serpiente 1→' + n + '→1 con ' + n + ' jugadores', () => {
    let s = game(n);
    const order = [];
    while (s.phase === 'setup') {
      order.push(s.current);
      const st = C.legalActions(s, s.current)[0];
      assert.equal(st.type, 'placeSettlement');
      s = play(s, st);
      assert.equal(s.setup.need, 'road');
      s = play(s, C.legalActions(s, s.current)[0]);
    }
    const expect = [...Array(n).keys(), ...[...Array(n).keys()].reverse()];
    assert.deepEqual(order, expect);
    assert.equal(s.phase, 'preRoll');
    assert.equal(s.current, 0);
    s.players.forEach((p, i) => {
      assert.equal(s.buildings.filter((b) => b && b.owner === i).length, 2);
      assert.equal(s.roads.filter((r) => r === i).length, 2);
      assert.equal(p.pieces.settlements, 3);
      assert.equal(p.pieces.roads, 13);
    });
    checkBank(s);
  });
}

test('primero poblado y luego camino unido a él; regla de distancia', () => {
  let s = game(3);
  assert.equal(C.apply(s, { type: 'placeRoad', seat: 0, edge: 0 }).error, 'wrong-phase');
  assert.equal(C.apply(s, { type: 'placeSettlement', seat: 1, vertex: 10 }).error, 'not-your-turn');
  assert.equal(C.apply(s, { type: 'placeSettlement', seat: 0, vertex: 99 }).error, 'bad-index');
  s = play(s, { type: 'placeSettlement', seat: 0, vertex: 20 });
  assert.equal(C.apply(s, { type: 'placeSettlement', seat: 0, vertex: 30 }).error, 'wrong-phase');
  const far = G.edges.findIndex((e) => !e.vertices.includes(20));
  assert.equal(C.apply(s, { type: 'placeRoad', seat: 0, edge: far }).error, 'not-connected');
  s = play(s, { type: 'placeRoad', seat: 0, edge: G.vertices[20].edges[0] });
  assert.equal(C.apply(s, { type: 'placeSettlement', seat: 1, vertex: 20 }).error, 'occupied');
  assert.equal(C.apply(s, { type: 'placeSettlement', seat: 1, vertex: G.vertices[20].vertices[0] }).error, 'distance-rule');
});

test('el 2.º poblado cobra un recurso por casilla productiva vecina (US1-1); el 1.º no', () => {
  let s = game(4);
  for (let i = 0; i < 4; i++) {
    s = play(s, C.legalActions(s, s.current)[0], );
    assert.equal(sumRes(s.players[s.current].hand), 0);
    s = play(s, C.legalActions(s, s.current)[0]);
  }
  while (s.phase === 'setup') {
    const seat = s.current;
    // Elige el sitio con más casillas productivas.
    const opts = C.legalActions(s, seat);
    const st = opts.reduce((a, b) => (G.vertices[b.vertex].tiles.length > G.vertices[a.vertex].tiles.length ? b : a));
    const before = Object.assign({}, s.players[seat].hand);
    s = play(s, st);
    const expect = {};
    G.vertices[st.vertex].tiles.forEach((t) => { const ty = s.board.tiles[t].type; if (ty !== 'desert') expect[ty] = (expect[ty] || 0) + 1; });
    for (const r of C.RESOURCES) assert.equal(s.players[seat].hand[r] - before[r], expect[r] || 0, r);
    s = play(s, C.legalActions(s, seat)[0]);
  }
  checkBank(s);
});

test('letra del jugador: opcional, un carácter, en mayúscula y sin repetir', () => {
  const base = (letters) => ({ seed: SEED, mode: 'local', players: letters.map((l, i) => ({ name: 'J' + i, color: i, kind: 'human', letter: l })) });
  const g = C.newGame(base(['m', 'Ñ', '7']));
  assert.deepEqual(g.players.map((p) => p.letter), ['M', 'Ñ', '7']);
  assert.throws(() => C.newGame(base(['A', 'a', 'B'])), /letra/);
  assert.throws(() => C.newGame(base(['AB', 'C', 'D'])), /letra/);
  assert.throws(() => C.newGame(base(['#', 'C', 'D'])), /letra/);
  // Sin letra, el jugador no lleva el campo (las partidas de antes quedan idénticas).
  const old = C.newGame({ seed: SEED, mode: 'local', players: [0, 1, 2].map((i) => ({ name: 'J' + i, color: i, kind: 'human' })) });
  assert.ok(old.players.every((p) => !('letter' in p)));
  // La letra viaja en el guardado y vuelve igual.
  const r = C.decodeSave(C.saveFromGame(g, [], true));
  assert.ok(r.ok && r.snapshotOk);
  assert.deepEqual(r.state.players.map((p) => p.letter), ['M', 'Ñ', '7']);
  assert.deepEqual(r.save.config.players.map((p) => p.letter), ['M', 'Ñ', '7']);
  assert.equal(C.view(g, 0).players[1].letter, 'Ñ');
});
