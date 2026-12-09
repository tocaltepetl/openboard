'use strict';
const test = require('node:test');
const { C, game, play, finishSetup, withHand, mainState, put, assert } = require('./helpers');
const G = C.GEOMETRY;

test('la vista muestra la mano propia y las ajenas solo como conteo; oculta mazo, rng y semilla', () => {
  let s = finishSetup(game(3));
  s = withHand(s, 1, { ore: 2, wheat: 1 });
  s.players[1].cards.knight = 1; s.players[1].newCards.vp = 1;
  const v = C.view(s, 0);
  assert.deepEqual(v.players[0].hand, s.players[0].hand);
  assert.equal(v.players[1].hand, null);
  assert.equal(v.players[1].handCount, 3);
  assert.equal(v.players[1].cards, null);
  assert.equal(v.players[1].newCards, null);
  assert.equal(v.players[1].cardCount, 2);
  assert.ok(!('deck' in v)); assert.equal(v.deckCount, 25);
  assert.ok(!('rng' in v)); assert.ok(!('seed' in v));
  const spectator = C.view(s, null);
  assert.ok(spectator.players.every((p) => p.hand === null));
  // No muta el estado original.
  assert.ok(Array.isArray(s.deck));
  assert.ok(s.players[1].hand);
});

test('el recurso robado solo lo ven ladrón y víctima', () => {
  let s = mainState(3, 'moveRobber'); s.rolled = true;
  const t = G.tiles.findIndex((x, i) => i !== s.robber);
  put(s, 1, 'settlement', G.tiles[t].vertices[0]);
  s = withHand(s, 1, { brick: 1 });
  s = play(s, { type: 'moveRobber', seat: 0, tile: t });
  s = play(s, { type: 'steal', seat: 0, from: 1 });
  const ev = (v) => v.log.find((e) => e.kind === 'steal');
  assert.equal(ev(C.view(s, 0)).data.resource, 'brick');
  assert.equal(ev(C.view(s, 1)).data.resource, 'brick');
  assert.equal(ev(C.view(s, 2)).data.resource, undefined);
  assert.equal(ev(C.view(s, null)).data.resource, undefined);
  assert.equal(ev(s).data.resource, 'brick'); // el estado verdadero sigue completo
});

test('al terminar la partida la vista muestra todo, semilla incluida', () => {
  const s = mainState(3); s.phase = 'ended'; s.winner = 0;
  const v = C.view(s, 1);
  assert.equal(v.seed, s.seed);
  assert.ok(v.players[0].hand);
});
