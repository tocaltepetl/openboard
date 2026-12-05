'use strict';
// FR-001, FR-009 (spec 002): el avance de la partida vive en el núcleo como estado plano y acciones.
const test = require('node:test');
const assert = require('node:assert/strict');
const { C, emptyBoard } = require('./helpers.js');

const setBoard = (g) => C.deserializeProject({ version: 3, n: g.board.n, board: g.board, robots: g.robots }).board;
function boardFor(seed, n = 16, mirrors = false) {
  const rnd = C.seededRandom(seed), b = C.randomBoard(n, rnd, { mirrors });
  return { board: C.plainBoard(b), robots: C.randomRobots(b, rnd) };
}
// Lo que hace la interfaz con el Worker: resuelve desde la posición inicial y lo pasa como acción.
function solveRound(g) {
  const res = C.solve(setBoard(g), g.start, C.goalKey(g), { maxDepth: g.maxDepth, maxNodes: 3e6 });
  return { type: 'solution', round: g.round, res };
}
// Aplica y exige que se acepte.
function ok(g, a) {
  const r = C.apply(g, a);
  assert.ok(r.ok, 'acción rechazada: ' + JSON.stringify(a) + ' → ' + JSON.stringify(r.error));
  return r.game;
}
// Aplica y exige que se rechace sin tocar el estado.
function no(g, a, code) {
  const before = JSON.stringify(g);
  const r = C.apply(g, a);
  assert.equal(r.ok, false, 'debía rechazarse: ' + JSON.stringify(a));
  if (code) assert.equal(r.error.code, code, JSON.stringify(a));
  assert.equal(JSON.stringify(g), before, 'el estado no cambia');
}
// Espera la solución de la ronda (como el Worker); salta las rondas sin solución igual que la interfaz.
function withSolution(g) {
  while (!g.over && !g.sol) g = ok(g, solveRound(g));
  return g;
}

test('la misma semilla da el mismo orden de objetivos', () => {
  const { board, robots } = boardFor('ORDEN1');
  for (const seed of ['K7QW3M', 'ABCDEF', 'HUMO23']) {
    const a = C.newGame(seed, { board, robots }), b = C.newGame(seed, { board, robots });
    assert.deepEqual(a.deck, b.deck);
    assert.deepEqual(a.deck, C.deckFor(setBoard(a).targets, seed));
  }
  assert.notDeepEqual(C.newGame('AAAAAA', { board, robots }).deck, C.newGame('BBBBBB', { board, robots }).deck);
  assert.equal(C.newGame('X', { board: C.plainBoard(emptyBoard(8)), robots: null }), null, 'sin objetivos no hay partida');
});

test('el estado de la partida es plano y sobrevive a JSON', () => {
  const { board, robots } = boardFor('PLANO1');
  let g = withSolution(C.newGame('PLANO1', { board, robots, at: 1000 }));
  assert.deepEqual(JSON.parse(JSON.stringify(g)), g);
  g = ok(g, { type: 'move', robot: g.sol.moves[0].robot, dir: g.sol.moves[0].dir, at: 2000 });
  assert.deepEqual(JSON.parse(JSON.stringify(g)), g);
});

test('solitario: partida completa guiada por semilla', () => {
  const { board, robots } = boardFor('SOLO77');
  let g = C.newGame('SOLO77', { board, robots, at: 0 });
  const n = g.deck.length;
  let t = 0, solved = 0;
  while (!g.over) {
    g = withSolution(g);
    if (g.over) break;
    if (g.sol.status === 'solved') {
      for (const m of g.sol.moves) g = ok(g, { type: 'move', ...m, at: (t += 1000) });
      assert.ok(g.solved, 'llegó');
      assert.equal(g.myMoves, g.sol.moves.length);
      const last = g.log[g.log.length - 1];
      assert.equal(last.k, C.goalKey(g)); assert.equal(last.moves, last.opt); assert.ok(last.ms > 0);
      no(g, { type: 'move', robot: 'rojo', dir: 'up' }, 'locked');
      solved++;
    }
    g = ok(g, { type: 'next', at: (t += 1000) });
  }
  assert.equal(g.log.length, n, 'una entrada por objetivo');
  assert.ok(solved >= n / 2, 'resolvió ' + solved + ' de ' + n);
  no(g, { type: 'next' }, 'game-over');
});

test('solitario: saltar, reintentar, deshacer, ver la solución, repetirla y explorar', () => {
  const { board, robots } = boardFor('SOLO88');
  let g = withSolution(C.newGame('SOLO88', { board, robots, at: 0 }));
  while (g.sol.status !== 'solved' || g.sol.moves.length < 2) g = withSolution(ok(g, { type: 'next' }));
  const sol = g.sol.moves, i = g.i;
  g = ok(g, { type: 'move', ...sol[0] });
  assert.equal(g.moves, 1); assert.equal(g.hist.length, 1);
  assert.equal(g.trail.name, sol[0].robot);
  g = ok(g, { type: 'undo' });
  assert.equal(g.moves, 0); assert.deepEqual(g.robots, g.start);
  no(g, { type: 'undo' }, 'locked');
  g = ok(g, { type: 'move', ...sol[0] });
  g = ok(g, { type: 'retry' });
  assert.deepEqual(g.robots, g.start); assert.equal(g.moves, 0);
  // Ver la solución: cuenta como vista, no como lograda.
  g = ok(g, { type: 'reveal' });
  assert.ok(g.playing && g.revealed);
  no(g, { type: 'next' }, 'locked');
  for (const m of sol) g = ok(g, { type: 'move', ...m });
  g = ok(g, { type: 'playEnd' });
  assert.ok(g.solved && !g.playing);
  assert.deepEqual(g.log[g.log.length - 1], { k: C.goalKey(g), moves: null, why: 'revealed', opt: sol.length });
  no(g, { type: 'replay' }, 'locked');
  // Explorar otras rutas y volver a donde quedó.
  const after = g.robots;
  g = ok(g, { type: 'explore' });
  assert.deepEqual(g.robots, g.start);
  for (const m of sol) g = ok(g, { type: 'move', ...m });
  assert.equal(g.explore.found, sol.length);
  g = ok(g, { type: 'stopExplore' });
  assert.deepEqual(g.robots, after); assert.equal(g.explore, null);
  g = ok(g, { type: 'next' });
  assert.equal(g.i, i + 1);
  // Repetir la solución de un objetivo ya logrado deja los robots donde estaban.
  g = withSolution(g);
  while (!g.over && g.sol.status !== 'solved') g = withSolution(ok(g, { type: 'next' }));
  if (!g.over) {
    for (const m of g.sol.moves) g = ok(g, { type: 'move', ...m });
    const end = g.robots;
    g = ok(g, { type: 'replay' });
    for (const m of g.sol.moves) g = ok(g, { type: 'move', ...m });
    g = ok(g, { type: 'playEnd' });
    assert.deepEqual(g.robots, end);
  }
  g = ok(g, { type: 'end' });
  assert.ok(g.over);
});

test('un objetivo con su robot encima queda para después, o se salta si es el último', () => {
  const b = emptyBoard(8);
  b.targets['2:2'] = { color: 'rojo', shape: 'circulo' };
  b.targets['5:5'] = { color: 'azul', shape: 'cuadrado' };
  const robots = { rojo: [2, 2], verde: [0, 7], azul: [7, 0], amarillo: [7, 7], plata: [0, 0] };
  let g = C.newGame('X', { board: C.plainBoard(b), robots, deck: ['2:2', '5:5'] });
  assert.deepEqual(g.deck, ['5:5', '2:2']);
  assert.deepEqual(g.notice, { code: 'covered-later', k: '2:2' });
  g = ok(g, { type: 'next' });
  assert.ok(g.over, 'el rojo sigue encima: se salta el último');
  assert.deepEqual(g.log[1], { k: '2:2', moves: null, why: 'covered' });
});

test('un objetivo sin solución se salta al llegar el resultado del solucionador', () => {
  const { board, robots } = boardFor('SINSOL');
  let g = C.newGame('SINSOL', { board, robots });
  const i = g.i, k = C.goalKey(g);
  no(g, { type: 'solution', round: g.round + 1, res: { status: 'impossible' } }, 'stale');
  g = ok(g, { type: 'solution', round: g.round, res: { status: 'impossible' } });
  assert.equal(g.i, i + 1);
  assert.deepEqual(g.notice, { code: 'unsolvable', k });
  assert.deepEqual(g.log[0], { k, moves: null, why: 'impossible' });
  no(g, { type: 'solution', round: g.round, res: { status: 'solved', moves: [{ robot: 'rojo', dir: 'up' }, { robot: 'rojo', dir: 'down' }] } }, 'bad-solution');
});

test('varios jugadores: apuestas, reloj, orden de demostración, fallos y punto', () => {
  const { board, robots } = boardFor('VARIOS', 16, true);
  const players = [{ name: 'Ana' }, { name: 'Beto' }, { name: 'Caro' }];
  let g = C.newGame('VARIOS', { board, robots, players, bidMs: 60000, at: 0 });
  let t = 0, rounds = 0;
  while (!g.over && rounds < 4) {
    g = withSolution(g);
    if (g.over) break;
    if (g.sol.status !== 'solved') { g = ok(g, { type: 'next', at: (t += 10) }); continue; }
    const sol = g.sol.moves, n = sol.length, r0 = t;
    // Nadie toca los robots mientras se apuesta.
    no(g, { type: 'move', ...sol[0], by: 0 }, 'locked');
    no(g, { type: 'timeUp', at: t }, 'no-bids');
    g = ok(g, { type: 'bid', by: 1, n: n + 2, at: (t += 1000) });
    assert.equal(g.timerEnd, t + 60000, 'la primera apuesta pone en marcha el reloj');
    no(g, { type: 'bid', by: 1, n: n + 3, at: t + 1 }, 'bid-not-lower');
    no(g, { type: 'bid', by: 1, n: n + 2, at: t + 1 }, 'bid-not-lower');
    no(g, { type: 'bid', by: 0, n: 0 }, 'bad-bid');
    no(g, { type: 'bid', by: 0, n: 100 }, 'bad-bid');
    no(g, { type: 'bid', by: 7, n: 5 }, 'bad-player');
    no(g, { type: 'bid', n: 5 }, 'bad-player');
    // Empate: Caro apuesta lo mismo que Ana pero antes, así que demuestra primero (aunque sea en el mismo ms).
    g = ok(g, { type: 'bid', by: 2, n: Math.max(1, n - 1), at: (t += 1000) });
    g = ok(g, { type: 'bid', by: 0, n: Math.max(1, n - 1), at: t });
    g = ok(g, { type: 'bid', by: 1, n, at: (t += 1000) });
    assert.equal(g.bids[1].ms, t - r0, 'tiempo pensando hasta la apuesta');
    no(g, { type: 'timeUp', at: t }, 'too-soon');
    g = ok(g, { type: 'timeUp', at: r0 + 1000 + 60000 });
    assert.equal(g.phase, 'demo');
    assert.deepEqual(g.order, [2, 0, 1]);
    assert.deepEqual(g.robots, g.start);
    // Caro: fuera de turno nadie más mueve; ella se queda sin movimientos.
    no(g, { type: 'move', ...sol[0], by: 0 }, 'not-your-turn');
    no(g, { type: 'move', ...sol[0] }, 'bad-player');
    no(g, { type: 'fail', reason: 'outOfMoves' }, 'too-soon');
    no(g, { type: 'next' }, 'locked');
    for (const m of sol.slice(0, g.bids[2].n)) g = ok(g, { type: 'move', ...m, by: 2 });
    if (!g.solved) {
      no(g, { type: 'move', ...sol[g.moves], by: 2 }, 'locked');
      no(g, { type: 'fail', reason: 'outOfMoves', turn: 1 }, 'stale');
      g = ok(g, { type: 'fail', reason: 'outOfMoves', turn: 0, at: (t += 500) });
      assert.deepEqual(g.failed, [2]); assert.deepEqual(g.lastFail, { pi: 2, why: 'outOfMoves' });
      assert.deepEqual(g.robots, g.start); assert.equal(g.turn, 1);
      // Ana se rinde.
      g = ok(g, { type: 'fail', reason: 'gaveUp', by: 0, at: (t += 500) });
      assert.deepEqual(g.failed, [2, 0]);
      // Beto lo logra con su apuesta y gana la ficha.
      const before = g.scores.slice();
      g = ok(g, { type: 'move', ...sol[0], by: 1 });
      g = ok(g, { type: 'undo', by: 1 });
      for (const m of sol) g = ok(g, { type: 'move', ...m, by: 1 });
      assert.ok(g.solved); assert.equal(g.phase, 'done'); assert.equal(g.winner, 1);
      assert.equal(g.scores[1], before[1] + 1);
      const e = g.log[g.log.length - 1];
      assert.equal(e.by, 1); assert.equal(e.bid, n); assert.equal(e.moves, n); assert.equal(e.opt, n);
    }
    // Ya resuelto se puede explorar, pero no seguir moviendo para puntuar.
    no(g, { type: 'move', ...sol[0], by: 1 }, 'locked');
    g = ok(g, { type: 'explore' });
    g = ok(g, { type: 'stopExplore' });
    g = ok(g, { type: 'next', at: (t += 1000) });
    rounds++;
  }
  assert.ok(rounds >= 3, 'jugó ' + rounds + ' rondas');
  assert.equal(g.scores.reduce((a, b) => a + b, 0), g.log.filter((e) => e.by != null).length);
});

test('varios: si nadie lo logra, nadie gana la ficha', () => {
  const { board, robots } = boardFor('NADIE1');
  let g = withSolution(C.newGame('NADIE1', { board, robots, players: [{ name: 'A' }, { name: 'B' }] }));
  while (g.sol.status !== 'solved') g = withSolution(ok(g, { type: 'next' }));
  g = ok(g, { type: 'bid', by: 0, n: 3, at: 10 });
  g = ok(g, { type: 'endBids', at: 20 });
  assert.deepEqual(g.order, [0]);
  g = ok(g, { type: 'fail', reason: 'gaveUp' });
  assert.equal(g.phase, 'done'); assert.equal(g.winner, null); assert.ok(g.solved);
  assert.equal(g.log[g.log.length - 1].why, 'nobody');
  assert.deepEqual(g.scores, [0, 0]);
});

test('en línea: quien no está pierde su turno y quien vuelve recupera su lugar', () => {
  const { board, robots } = boardFor('RED001');
  const players = [{ name: 'Anfitrión', peer: 'h' }, { name: 'Invitado', peer: 'i1' }];
  let g = withSolution(C.newGame('RED001', { board, robots, players, net: true }));
  while (g.sol.status !== 'solved') g = withSolution(ok(g, { type: 'next' }));
  g = ok(g, { type: 'bid', by: 1, n: 2, at: 1 });
  g = ok(g, { type: 'bid', by: 0, n: 5, at: 2 });
  g = ok(g, { type: 'endBids', present: ['h'] });
  assert.deepEqual(g.failed, [1]); assert.deepEqual(g.lastFail, { pi: 1, why: 'absent' });
  assert.equal(C.currentPlayer(g), 0);
  // El invitado vuelve con otra conexión: recupera su lugar por nombre. Llega alguien nuevo: se suma.
  g = ok(g, { type: 'seat', present: [{ peer: 'h', name: 'Anfitrión' }, { peer: 'i2', name: 'Invitado' }, { peer: 'n', name: 'Nuevo' }] });
  assert.deepEqual(g.players.map((p) => p.peer), ['h', 'i2', 'n']);
  assert.deepEqual(g.scores, [0, 0, 0]);
  g = ok(g, { type: 'fail', reason: 'disconnected', present: ['i2', 'n'] });
  assert.equal(g.phase, 'done'); assert.equal(g.winner, null);
});

test('red: la vista del anfitrión vuelve a ser el mismo estado al validarla en el invitado', () => {
  const { board, robots } = boardFor('VISTA1');
  let g = withSolution(C.newGame('VISTA1', { board, robots, players: [{ name: 'A', peer: 'a' }, { name: 'B', peer: 'b' }], net: true, at: 5000, id: 7 }));
  g = ok(g, { type: 'bid', by: 1, n: 9, at: 6000 });
  const msg = JSON.parse(JSON.stringify(C.hostStateMsg(g, 3, 6500)));
  assert.equal(msg.proto, C.PROTO);
  assert.ok(!('board' in msg.game), 'el tablero va aparte');
  const r = C.parseHostState(msg, g.board, 106500); // el reloj del invitado va 100 s adelantado
  assert.ok(r.ok);
  assert.equal(r.game.timerEnd, g.timerEnd + 100000);
  assert.equal(r.game.roundAt, g.roundAt + 100000);
  const norm = (x) => ({ ...x, now: 0, roundAt: 0, stepAt: 0, timerEnd: 0, bids: Object.fromEntries(Object.entries(x.bids).map(([k, v]) => [k, { ...v, t: 0 }])) });
  assert.deepEqual(norm(r.game), norm(g));
  // Otra versión del protocolo: aviso, no partida rota.
  assert.deepEqual(C.parseHostState({ ...msg, proto: 1 }, g.board, 0), { ok: false, code: 'proto', proto: 1 });
  assert.equal(C.parseHostState({ seq: 1, robots: {} }, g.board, 0).code, 'proto', 'un anfitrión viejo no manda versión');
  for (const bad of [null, 'x', [], { proto: C.PROTO }, { proto: C.PROTO, now: 1, game: { deck: ['99:99'] } }, { proto: C.PROTO, now: 1, game: { ...msg.game, robots: { rojo: [-1, 0] } } }])
    assert.doesNotThrow(() => { const x = C.parseHostState(bad, g.board, 0); assert.equal(x.ok, false); });
});

test('red: las intenciones de los invitados se revisan', () => {
  const P = C.PROTO;
  assert.deepEqual(C.parseIntent('bid', { proto: P, n: 4 }), { ok: true, action: { type: 'bid', n: 4 } });
  assert.deepEqual(C.parseIntent('act', { proto: P, a: 'move', robot: 'azul', dir: 'left' }).action, { type: 'move', robot: 'azul', dir: 'left' });
  assert.deepEqual(C.parseIntent('act', { proto: P, a: 'fail' }).action, { type: 'fail', reason: 'gaveUp' });
  for (const [t, m] of [['bid', { n: 4 }], ['bid', { proto: P, n: 'x' }], ['act', { proto: P, a: 'move', robot: 'negro', dir: 'up' }], ['act', { proto: P, a: 'teleport' }], ['otro', { proto: P }], ['act', null]])
    assert.equal(C.parseIntent(t, m).ok, false, JSON.stringify(m));
});

test('clasificación: gana quien tiene más fichas; con empate, todos los empatados; sin fichas, nadie', () => {
  const g = { players: [{ name: 'A' }, { name: 'B' }, { name: 'C' }], scores: [2, 3, 3] };
  assert.deepEqual(C.standings(g), { rank: [{ pi: 1, n: 3 }, { pi: 2, n: 3 }, { pi: 0, n: 2 }], top: 3, winners: [1, 2] });
  assert.deepEqual(C.standings({ ...g, scores: [0, 0, 0] }).winners, []);
});
