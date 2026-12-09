'use strict';
const test = require('node:test');
const { C, game, play, finishSetup, rigDice, withHand, mainState, put, assert, sumRes, checkBank } = require('./helpers');
const G = C.GEOMETRY;

test('los dados salen del generador del estado: misma partida, misma tirada', () => {
  const s = finishSetup(game(3));
  const a = play(s, { type: 'roll', seat: 0 }), b = play(s, { type: 'roll', seat: 0 });
  assert.deepEqual(a.dice, b.dice);
  assert.notEqual(a.rng, s.rng);
  assert.equal(a.rolled, true);
  assert.equal(C.apply(a, { type: 'roll', seat: 0 }).error, 'wrong-phase');
});

function tileWith(s, num, notRobber) {
  return s.board.tiles.findIndex((t, i) => t.number === num && (!notRobber || i !== s.robber));
}

test('producción: 1 por poblado y 2 por ciudad, salvo la casilla de los bandoleros (US1-2)', () => {
  let s = mainState(3, 'preRoll');
  const t = tileWith(s, 8, true);
  const [v0, , v2, , v4] = G.tiles[t].vertices;
  put(s, 0, 'settlement', v0); put(s, 1, 'city', v2); put(s, 2, 'settlement', v4);
  s.robber = s.board.tiles.findIndex((x) => x.type === 'desert');
  const type = s.board.tiles[t].type;
  // Quita otras casillas con 8 de en medio para medir solo esta.
  const before = s.players.map((p) => p.hand[type]);
  const extra = s.players.map((p, i) => G.tiles.reduce((acc, tt, ti) => acc + (ti !== t && s.board.tiles[ti].number === 8 && s.board.tiles[ti].type === type ? tt.vertices.filter((v) => s.buildings[v] && s.buildings[v].owner === i).length : 0), 0));
  rigDice(s, 8);
  const r = play(s, { type: 'roll', seat: 0 });
  assert.equal(r.phase, 'main');
  assert.equal(r.players[0].hand[type] - before[0] - extra[0], 1);
  assert.equal(r.players[1].hand[type] - before[1] - extra[1] * 2, 2);
  assert.equal(r.players[2].hand[type] - before[2] - extra[2], 1);
  checkBank(r);
  // Con los bandoleros encima, esa casilla no produce.
  s.robber = t;
  const r2 = play(s, { type: 'roll', seat: 0 });
  assert.equal(r2.players[0].hand[type] - before[0], extra[0]);
});

test('banco escaso: un solo cobrador recibe lo que queda; si cobran varios, nadie', () => {
  const base = mainState(3, 'preRoll');
  const t = tileWith(base, 6, true);
  const type = base.board.tiles[t].type;
  const other6 = base.board.tiles.findIndex((x, i) => x.number === 6 && i !== t);
  base.robber = other6; // la otra casilla con 6 queda bloqueada
  // Un cobrador con ciudad (pide 2) y banco con 1.
  let s = C.clone(base);
  put(s, 0, 'city', G.tiles[t].vertices[0]);
  s.bank[type] = 1; s.players[2].hand[type] = 18;
  rigDice(s, 6);
  let r = play(s, { type: 'roll', seat: 0 });
  assert.equal(r.players[0].hand[type], 1);
  assert.equal(r.bank[type], 0);
  // Dos cobradores y no alcanza: nadie cobra.
  s = C.clone(base);
  put(s, 0, 'city', G.tiles[t].vertices[0]); put(s, 1, 'settlement', G.tiles[t].vertices[3]);
  s.bank[type] = 2; s.players[2].hand[type] = 17;
  rigDice(s, 6);
  r = play(s, { type: 'roll', seat: 0 });
  assert.equal(r.players[0].hand[type], 0);
  assert.equal(r.players[1].hand[type], 0);
  assert.equal(r.bank[type], 2);
});

test('con 7: descarta la mitad quien tiene más de 7; descartes incompletos se rechazan (US1-3)', () => {
  let s = mainState(3, 'preRoll');
  s = withHand(s, 0, { wood: 3, brick: 3, ore: 3 }); // 9 → descarta 4
  s = withHand(s, 1, { wheat: 7 });                    // 7 → no descarta
  s = withHand(s, 2, { sheep: 8, ore: 3 });           // 11 → descarta 5
  rigDice(s, 7);
  s = play(s, { type: 'roll', seat: 0 });
  assert.equal(s.phase, 'discard');
  assert.deepEqual(s.pendingDiscard, { 0: 4, 2: 5 });
  assert.equal(C.apply(s, { type: 'discard', seat: 1, cards: {} }).error, 'not-your-turn');
  assert.equal(C.apply(s, { type: 'discard', seat: 2, cards: { sheep: 4 } }).error, 'bad-discard');
  assert.equal(C.apply(s, { type: 'discard', seat: 2, cards: { wood: 5 } }).error, 'bad-discard');
  assert.equal(C.apply(s, { type: 'discard', seat: 2, cards: { sheep: 6 } }).error, 'bad-discard');
  assert.equal(C.apply(s, { type: 'moveRobber', seat: 0, tile: 0 }).error, 'wrong-phase');
  s = play(s, { type: 'discard', seat: 2, cards: { sheep: 3, ore: 2 } });
  assert.equal(s.phase, 'discard');
  s = play(s, { type: 'discard', seat: 0, cards: { wood: 2, brick: 1, ore: 1 } });
  assert.equal(s.phase, 'moveRobber');
  assert.equal(sumRes(s.players[0].hand), 5);
  checkBank(s);
});

test('mover bandoleros y robar: víctima única automática, ninguna o varias', () => {
  const base = mainState(3, 'moveRobber');
  base.rolled = true;
  const t = G.tiles.findIndex((x, i) => i !== base.robber);
  assert.equal(C.apply(base, { type: 'moveRobber', seat: 0, tile: base.robber }).error, 'same-robber-tile');
  assert.equal(C.apply(base, { type: 'moveRobber', seat: 0, tile: 19 }).error, 'bad-index');
  // Sin víctimas.
  let s = play(base, { type: 'moveRobber', seat: 0, tile: t });
  assert.equal(s.phase, 'main');
  // Víctima única: también se elige (así mover se puede deshacer antes de robar).
  s = C.clone(base);
  put(s, 1, 'settlement', G.tiles[t].vertices[0]);
  s = withHand(s, 1, { ore: 2 });
  s = play(s, { type: 'moveRobber', seat: 0, tile: t });
  assert.equal(s.phase, 'steal');
  assert.equal(s.log[s.log.length - 1].kind, 'robber');
  s = play(s, { type: 'steal', seat: 0, from: 1 });
  assert.equal(s.phase, 'main');
  assert.equal(s.players[0].hand.ore, 1);
  assert.equal(s.players[1].hand.ore, 1);
  assert.equal(s.log[s.log.length - 1].kind, 'steal');
  // Víctima sin cartas no cuenta; dos víctimas → fase steal.
  s = C.clone(base);
  put(s, 1, 'settlement', G.tiles[t].vertices[0]); put(s, 2, 'settlement', G.tiles[t].vertices[3]);
  s = withHand(s, 1, { wood: 1 }); s = withHand(s, 2, { brick: 1 });
  s = play(s, { type: 'moveRobber', seat: 0, tile: t });
  assert.equal(s.phase, 'steal');
  assert.equal(C.apply(s, { type: 'steal', seat: 0, from: 0 }).error, 'no-victim');
  assert.equal(C.apply(s, { type: 'steal', seat: 0, from: 'x' }).error, 'no-victim');
  s = play(s, { type: 'steal', seat: 0, from: 2 });
  assert.equal(s.players[0].hand.brick, 1);
  assert.equal(s.phase, 'main');
  // Antes de tirar (alguacil) se vuelve a preRoll.
  s = C.clone(base); s.rolled = false;
  s = play(s, { type: 'moveRobber', seat: 0, tile: t });
  assert.equal(s.phase, 'preRoll');
});

// ---- timeoutSkip (US5, T076)
test('timeoutSkip: solo para el jugador en turno, con descarte pendiente o con oferta pendiente', () => {
  const s = finishSetup(game(3));
  assert.equal(C.apply(s, { type: 'timeoutSkip', target: 1 }).error, 'not-your-turn');
  assert.equal(C.apply(s, { type: 'timeoutSkip', target: 7 }).error, 'bad-index');
  const r = play(s, { type: 'timeoutSkip', target: 0 });
  assert.equal(r.current, 1);
  assert.equal(r.phase, 'preRoll');
  assert.equal(r.turn, s.turn + 1);
});

test('timeoutSkip: descarte automático determinista de las pilas más grandes, sin gastar el generador', () => {
  let s = mainState(3, 'preRoll');
  s = withHand(s, 1, { wood: 5, brick: 3, sheep: 2 }); // 10 → descarta 5
  s = withHand(s, 2, { ore: 9 });
  rigDice(s, 7);
  s = play(s, { type: 'roll', seat: 0 });
  const rng = s.rng;
  const a = play(s, { type: 'timeoutSkip', target: 1 });
  assert.equal(a.rng, rng);
  assert.deepEqual(a.players[1].hand, { wood: 1, brick: 2, ore: 0, wheat: 0, sheep: 2 });
  assert.deepEqual(play(s, { type: 'timeoutSkip', target: 1 }), a);
  assert.equal(a.phase, 'discard');
  checkBank(a);
});

test('timeoutSkip: una oferta pendiente cuenta como rechazo y el turno termina', () => {
  let s = mainState(3);
  s = withHand(s, 0, { wood: 2 }); s = withHand(s, 1, { ore: 1 });
  s = play(s, { type: 'offerTrade', seat: 0, to: 'all', give: { wood: 2 }, get: { ore: 1 } });
  const r = play(s, { type: 'timeoutSkip', target: 1 });
  assert.equal(r.offer.responses[1], 'reject');
  assert.equal(r.current, 0);
  const e = play(s, { type: 'timeoutSkip', target: 0 });
  assert.equal(e.offer, null);
  assert.equal(e.current, 1);
});
