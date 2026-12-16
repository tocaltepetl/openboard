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

test('puede empezar cualquiera: la colocación va de ida y vuelta desde esa persona', () => {
  const mk = (n, first) => C.newGame({ seed: SEED, mode: 'ai', first, players: Array.from({ length: n }, (_, i) => ({ name: 'J' + i, color: i, kind: 'ai' })) });
  for (const n of [3, 4]) for (let first = 0; first < n; first++) {
    let s = mk(n, first);
    const order = [], acts = [];
    while (s.phase === 'setup') {
      if (s.setup.need === 'settlement') order.push(s.current);
      const a = C.aiDecide(C.view(s, s.current), s.current, 'easy', 1);
      acts.push(a); s = C.apply(s, a).state;
    }
    const ida = Array.from({ length: n }, (_, i) => (first + i) % n);
    assert.deepEqual(order, ida.concat(ida.slice().reverse()));
    assert.equal(s.current, first); // y tira primero
    s.players.forEach((p) => { assert.equal(p.pieces.settlements, 3); assert.ok(sumRes(p.hand) > 0); });
    // El guardado conserva quién empezó.
    const text = C.saveFromGame(s, acts, true), r = C.decodeSave(text);
    assert.ok(r.ok && r.snapshotOk); assert.deepEqual(r.warnings, []);
    assert.equal(C.saveFromGame(r.state, r.save.actions, true), text);
    assert.equal(JSON.parse(C.saveFromGame(s, acts)).config.first, first || undefined);
  }
  for (const bad of [-1, 3, 1.5, '1']) assert.throws(() => mk(3, bad), /primero/);
  assert.ok(!('first' in mk(3).config)); // como antes
});

test('el sorteo de quién empieza sale de la semilla y es parejo', () => {
  const { seeds } = require('./helpers');
  for (const n of [3, 4]) {
    const c = new Array(n).fill(0);
    seeds(3000, 'primero').forEach((sd) => { c[C.drawFirst(sd, n)]++; });
    c.forEach((x) => assert.ok(Math.abs(x / 3000 - 1 / n) < 0.04, c.join()));
  }
  assert.equal(C.drawFirst(SEED, 4), C.drawFirst(SEED, 4));
});
