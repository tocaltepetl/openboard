'use strict';
const test = require('node:test');
const { C, simulate, seeds, game, finishSetup, withHand, mainState, assert, checkBank } = require('./helpers');

test('1 000 partidas IA contra IA terminan con ganador y sin jugadas ilegales (SC-003, US3-3)', () => {
  const t0 = process.hrtime.bigint();
  const list = seeds(1000, 'ia');
  let turns = 0;
  list.forEach((sd, i) => {
    const n = i % 2 ? 4 : 3;
    const level = i < 500 ? 'easy' : 'normal';
    const r = simulate(sd, n, level);
    assert.ok(!r.error, sd + ': jugada ilegal ' + JSON.stringify(r.action) + ' → ' + r.error);
    assert.equal(r.state.phase, 'ended', sd + ' no terminó');
    assert.ok(r.state.winner !== null);
    assert.ok(C.score(r.state, r.state.winner).total >= 10);
    checkBank(r.state);
    turns += r.state.turn;
  });
  const secs = Number(process.hrtime.bigint() - t0) / 1e9;
  assert.ok(secs < 120, 'tardó ' + secs.toFixed(1) + ' s');
  console.log('# 1000 partidas en ' + secs.toFixed(1) + ' s, ' + (turns / 1000).toFixed(1) + ' turnos de media');
});

test('mezcla de niveles en la misma partida y misma semilla → mismo registro', () => {
  for (const sd of seeds(20, 'det')) {
    const a = simulate(sd, 4, ['easy', 'normal']);
    const b = simulate(sd, 4, ['easy', 'normal']);
    assert.equal(a.state.phase, 'ended');
    assert.equal(JSON.stringify(a.actions), JSON.stringify(b.actions));
    assert.equal(JSON.stringify(a.state), JSON.stringify(b.state));
  }
});

test('aiDecide solo devuelve acciones válidas en todas las fases, incluidos descarte y robo', () => {
  const phases = new Set();
  for (const sd of seeds(60, 'fases')) {
    const lvl = C.fnv1a(sd) % 2 ? 'easy' : 'normal';
    let s = C.newGame({ seed: sd, players: [0, 1, 2].map((i) => ({ name: 'IA' + i, color: i, kind: 'ai', aiLevel: lvl })) });
    let k = 0;
    while (s.phase !== 'ended') {
      const who = C.actor(s);
      phases.add(s.phase);
      const a = C.aiDecide(C.view(s, who), who, lvl, C.aiSeed(sd, s.turn, who, k++));
      assert.equal(C.validate(s, a), null, s.phase + ' ' + JSON.stringify(a));
      s = C.apply(s, a).state;
    }
  }
  for (const ph of ['setup', 'preRoll', 'main', 'discard', 'moveRobber', 'steal']) assert.ok(phases.has(ph), 'sin ' + ph);
});

test('la IA decide igual aunque cambie lo que no puede ver (solo recibe view)', () => {
  let s = finishSetup(game(3));
  s = withHand(s, 1, { ore: 3 });
  const a = C.aiDecide(C.view(s, 0), 0, 'normal', 99);
  const t = C.clone(s);
  t.deck.reverse(); t.rng = 12345; t.players[2].cards.knight = 3;
  const t2 = withHand(t, 1, { wood: 1, brick: 2 });
  assert.deepEqual(C.aiDecide(C.view(t2, 0), 0, 'normal', 99), a);
  const v = C.view(s, 0);
  assert.ok(!('deck' in v) && !('rng' in v) && v.players[1].hand === null);
});

test('aiRespondTrade devuelve accept o reject según le convenga', () => {
  let s = mainState(3);
  s.buildings[20] = { owner: 1, kind: 'settlement' };
  s = withHand(s, 1, { wheat: 1, ore: 3, wood: 3 });
  s = withHand(s, 0, { wheat: 2 });
  const offer = { from: 0, give: { wheat: 1 }, get: { wood: 1 } };
  for (const lvl of ['easy', 'normal']) {
    const r = C.aiRespondTrade(C.view(s, 1), 1, lvl, offer);
    assert.ok(r === 'accept' || r === 'reject');
  }
  assert.equal(C.aiRespondTrade(C.view(s, 1), 1, 'normal', offer), 'accept'); // le acerca a la ciudad
  assert.equal(C.aiRespondTrade(C.view(s, 1), 1, 'normal', { from: 0, give: { wood: 1 }, get: { ore: 1 } }), 'reject');
  assert.equal(C.aiRespondTrade(C.view(s, 1), 1, 'easy', { from: 0, give: { wood: 1 }, get: { sheep: 1 } }), 'reject'); // no lo tiene
});

test('aiSeed no toca el generador de la partida', () => {
  const s = finishSetup(game(3));
  const rng = s.rng;
  C.aiDecide(C.view(s, 0), 0, 'easy', C.aiSeed(s.seed, s.turn, 0, 0));
  assert.equal(s.rng, rng);
  assert.notEqual(C.aiSeed('K7PQ3M', 1, 0, 0), C.aiSeed('K7PQ3M', 1, 1, 0));
});
