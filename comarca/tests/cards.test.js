'use strict';
const test = require('node:test');
const { C, game, play, withHand, mainState, put, assert, checkBank } = require('./helpers');
const G = C.GEOMETRY;

const withCard = (s, seat, type, n) => { s.players[seat].cards[type] = n === undefined ? 1 : n; return s; };

test('mazo de 25 cartas con la composición de DECK', () => {
  const s = game(3);
  assert.equal(s.deck.length, 25);
  const c = {}; s.deck.forEach((x) => { c[x] = (c[x] || 0) + 1; });
  assert.deepEqual(c, C.DECK);
});

test('comprar: va a cartas nuevas, cuesta y falla con mazo vacío', () => {
  let s = withHand(mainState(3), 0, { wheat: 2, sheep: 2, ore: 2 });
  const top = s.deck[s.deck.length - 1];
  s = play(s, { type: 'buyCard', seat: 0 });
  assert.equal(s.players[0].newCards[top], 1);
  assert.equal(s.deck.length, 24);
  s.deck = [];
  assert.equal(C.apply(s, { type: 'buyCard', seat: 0 }).error, 'deck-empty');
  checkBank(s);
});

test('una carta por turno y nunca la comprada en el mismo turno', () => {
  let s = mainState(3);
  s.players[0].newCards.knight = 1;
  assert.equal(C.apply(s, { type: 'playKnight', seat: 0 }).error, 'card-not-playable');
  withCard(s, 0, 'plenty', 2);
  s = play(s, { type: 'playPlenty', seat: 0, take: ['wood', 'ore'] });
  assert.equal(C.apply(s, { type: 'playPlenty', seat: 0, take: ['wood', 'ore'] }).error, 'card-already-played');
  // Al terminar el turno las nuevas pasan a jugables.
  s = play(s, { type: 'endTurn', seat: 0 });
  assert.equal(s.players[0].cards.knight, 1);
  assert.equal(s.players[0].newCards.knight, 0);
  assert.equal(C.apply(s, { type: 'playKnight', seat: 0 }).error, 'not-your-turn');
});

test('alguacil: mueve bandoleros; antes de tirar se vuelve a preRoll y hay que tirar', () => {
  let s = withCard(mainState(3, 'preRoll'), 0, 'knight');
  s = play(s, { type: 'playKnight', seat: 0 });
  assert.equal(s.phase, 'moveRobber');
  assert.equal(s.players[0].played.knight, 1);
  s = play(s, { type: 'moveRobber', seat: 0, tile: s.robber === 0 ? 1 : 0 });
  assert.equal(s.phase, 'preRoll');
  assert.equal(C.apply(s, { type: 'endTurn', seat: 0 }).error, 'wrong-phase');
  s = play(s, { type: 'roll', seat: 0 });
});

test('cuadrilla de caminos: 2 caminos gratis, o sin opciones; en preRoll vuelve a preRoll', () => {
  let s = withCard(mainState(3, 'preRoll'), 0, 'roads');
  put(s, 0, 'settlement', 20);
  s = play(s, { type: 'playRoads', seat: 0 });
  assert.equal(s.phase, 'roadBuilding');
  assert.equal(C.apply(s, { type: 'endTurn', seat: 0 }).error, 'wrong-phase');
  const e1 = G.vertices[20].edges[0];
  s = play(s, { type: 'buildRoad', seat: 0, edge: e1 });
  assert.equal(s.phase, 'roadBuilding');
  assert.equal(s.log.filter((e) => e.kind === 'build').pop().data.paid, undefined);
  s = play(s, { type: 'buildRoad', seat: 0, edge: C.targets(s, 0, 'road')[0] });
  assert.equal(s.phase, 'preRoll');
  assert.equal(s.players[0].pieces.roads, 13);
  assert.equal(s.players[0].hand.wood, 0);
  // Sin sitio donde poner caminos: la carta se gasta y no hay fase de caminos.
  let t = withCard(mainState(3), 0, 'roads');
  t = play(t, { type: 'playRoads', seat: 0 });
  assert.equal(t.phase, 'main');
  assert.equal(t.players[0].played.roads, 1);
});

test('buena cosecha: toma 2 del banco; con banco vacío no se puede', () => {
  let s = withCard(mainState(3), 0, 'plenty');
  s.bank.ore = 1; s.players[1].hand.ore = 18;
  assert.equal(C.apply(s, { type: 'playPlenty', seat: 0, take: ['ore', 'ore'] }).error, 'bank-empty');
  assert.equal(C.apply(s, { type: 'playPlenty', seat: 0, take: ['ore', 'gold'] }).error, 'bad-action');
  s = play(s, { type: 'playPlenty', seat: 0, take: ['ore', 'wheat'] });
  assert.equal(s.players[0].hand.ore, 1);
  assert.equal(s.players[0].hand.wheat, 1);
  checkBank(s);
});

test('acaparador: todos los rivales entregan el recurso elegido', () => {
  let s = withCard(mainState(4), 0, 'monopoly');
  s = withHand(s, 1, { sheep: 3 }); s = withHand(s, 2, { sheep: 1, ore: 2 }); s = withHand(s, 3, { wood: 1 });
  s = play(s, { type: 'playMonopoly', seat: 0, resource: 'sheep' });
  assert.equal(s.players[0].hand.sheep, 4);
  assert.equal(s.players[1].hand.sheep, 0);
  assert.equal(s.players[2].hand.ore, 2);
  checkBank(s);
});

test('las cartas de punto no se juegan pero cuentan, ocultas, para ganar', () => {
  let s = mainState(3);
  for (let i = 0; i < 4; i++) put(s, 0, 'city', [0, 10, 30, 50][i]);
  put(s, 0, 'settlement', 40); // 9 puntos visibles
  assert.equal(C.publicScore(s, 0).total, 9);
  s = withHand(s, 0, { wheat: 1, sheep: 1, ore: 1 });
  s.deck.push('vp');
  assert.ok(!C.legalActions(s, 0).some((a) => a.type === 'playVp'));
  s = play(s, { type: 'buyCard', seat: 0 });
  assert.equal(s.phase, 'ended');
  assert.equal(s.winner, 0);
  assert.equal(C.score(s, 0).vp, 1);
});
