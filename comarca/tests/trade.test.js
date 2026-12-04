'use strict';
const test = require('node:test');
const { C, play, withHand, mainState, put, edgeBetween, assert, checkBank } = require('./helpers');
const G = C.GEOMETRY;

// Construye (con reglas) un poblado del asiento 0 sobre el puerto de tipo `kind`.
function onPort(kind) {
  let s = mainState(3);
  const pi = s.board.ports.indexOf(kind);
  const v = G.ports[pi].vertices[0];
  const u = G.vertices[v].vertices[0];
  put(s, 0, 'road', edgeBetween(u, v));
  put(s, 0, 'settlement', G.vertices[u].vertices.find((w) => w !== v && G.vertices[w].vertices.every((x) => x !== v)) ?? u);
  s = withHand(s, 0, { wood: 1, brick: 1, wheat: 1, sheep: 1 });
  s.buildings.forEach((b, i) => { if (b && G.vertices[i].vertices.includes(v)) s.buildings[i] = null; });
  s.players[0].pieces.settlements = 5 - s.buildings.filter((b) => b && b.owner === 0).length;
  return play(s, { type: 'buildSettlement', seat: 0, vertex: v });
}

test('bankRate 4 / 3 / 2 según los puertos derivados al construir', () => {
  const s = mainState(3);
  assert.equal(C.bankRate(s, 0, 'wood'), 4);
  const any = onPort('any');
  assert.deepEqual(any.players[0].ports, ['any']);
  assert.equal(C.bankRate(any, 0, 'ore'), 3);
  const ore = onPort('ore');
  assert.deepEqual(ore.players[0].ports, ['ore']);
  assert.equal(C.bankRate(ore, 0, 'ore'), 2);
  assert.equal(C.bankRate(ore, 0, 'wood'), 4);
});

test('cambio con el banco a cada tasa y con banco vacío (US2-2)', () => {
  let s = withHand(mainState(3), 0, { wood: 4 });
  s = play(s, { type: 'bankTrade', seat: 0, give: 'wood', get: 'ore' });
  assert.deepEqual(s.players[0].hand, { wood: 0, brick: 0, ore: 1, wheat: 0, sheep: 0 });
  checkBank(s);
  let o = withHand(onPort('ore'), 0, { ore: 2 });
  o = play(o, { type: 'bankTrade', seat: 0, give: 'ore', get: 'sheep' });
  assert.equal(o.players[0].hand.sheep, 1);
  assert.equal(o.players[0].hand.ore, 0);
  let a = withHand(onPort('any'), 0, { brick: 3 });
  a = play(a, { type: 'bankTrade', seat: 0, give: 'brick', get: 'wheat' });
  assert.equal(a.players[0].hand.wheat, 1);
  const poor = withHand(mainState(3), 0, { wood: 3 });
  assert.equal(C.apply(poor, { type: 'bankTrade', seat: 0, give: 'wood', get: 'ore' }).error, 'not-enough-resources');
  const empty = withHand(mainState(3), 0, { wood: 4 });
  empty.bank.ore = 0; empty.players[1].hand.ore = 19;
  assert.equal(C.apply(empty, { type: 'bankTrade', seat: 0, give: 'wood', get: 'ore' }).error, 'bank-empty');
  assert.equal(C.apply(empty, { type: 'bankTrade', seat: 0, give: 'wood', get: 'wood' }).error, 'bad-trade');
  assert.equal(C.apply(empty, { type: 'bankTrade', seat: 0, give: 'oro', get: 'wood' }).error, 'bad-trade');
});

const base = () => {
  let s = mainState(3);
  s = withHand(s, 0, { wood: 3, brick: 1 });
  s = withHand(s, 1, { ore: 2, wheat: 1 });
  s = withHand(s, 2, { ore: 1, sheep: 2 });
  return s;
};

test('solo el jugador en turno ofrece (US2-3); validación de give/get', () => {
  const s = base();
  assert.equal(C.apply(s, { type: 'offerTrade', seat: 1, to: 0, give: { ore: 1 }, get: { wood: 1 } }).error, 'not-your-turn');
  const bad = (o) => C.apply(s, Object.assign({ type: 'offerTrade', seat: 0, to: 'all', give: { wood: 1 }, get: { ore: 1 } }, o)).error;
  assert.equal(bad({ give: {} }), 'bad-trade');
  assert.equal(bad({ get: {} }), 'bad-trade');
  assert.equal(bad({ give: { wood: 1 }, get: { wood: 1 } }), 'bad-trade');
  assert.equal(bad({ give: { gold: 1 } }), 'bad-trade');
  assert.equal(bad({ give: { wood: -1 } }), 'bad-trade');
  assert.equal(bad({ give: { wood: 1.5 } }), 'bad-trade');
  assert.equal(bad({ get: { ore: 20 } }), 'bad-trade');
  assert.equal(bad({ to: 0 }), 'bad-trade');
  assert.equal(bad({ to: 9 }), 'bad-trade');
  assert.equal(bad({ give: { wood: 4 } }), 'not-enough-resources');
  assert.equal(bad({}), undefined);
});

test('aceptar, rechazar y contraofertar; confirmar aplica a los dos a la vez (US2-1)', () => {
  let s = play(base(), { type: 'offerTrade', seat: 0, to: 'all', give: { wood: 2 }, get: { ore: 1 } });
  const id = s.offer.id;
  assert.deepEqual(s.offer.responses, { 1: 'pending', 2: 'pending' });
  assert.equal(C.apply(s, { type: 'respondTrade', seat: 0, offerId: id, answer: 'accept' }).error, 'not-your-turn');
  assert.equal(C.apply(s, { type: 'respondTrade', seat: 1, offerId: id + 1, answer: 'accept' }).error, 'offer-closed');
  assert.equal(C.apply(s, { type: 'respondTrade', seat: 1, offerId: id, answer: 'maybe' }).error, 'bad-trade');
  assert.equal(C.apply(s, { type: 'confirmTrade', seat: 0, offerId: id, with: 1 }).error, 'bad-trade'); // aún pendiente
  s = play(s, { type: 'respondTrade', seat: 2, offerId: id, answer: 'reject' });
  s = play(s, { type: 'respondTrade', seat: 1, offerId: id, answer: { counter: { give: { wood: 3 }, get: { ore: 2 } } } });
  assert.deepEqual(s.offer.responses[1], { counter: { give: { wood: 3 }, get: { ore: 2 } } });
  s = play(s, { type: 'confirmTrade', seat: 0, offerId: id, with: 1 });
  assert.equal(s.offer, null);
  assert.equal(s.players[0].hand.wood, 0); assert.equal(s.players[0].hand.ore, 2);
  assert.equal(s.players[1].hand.wood, 3); assert.equal(s.players[1].hand.ore, 0);
  checkBank(s);
});

test('confirmar revalida las manos de los dos', () => {
  let s = play(base(), { type: 'offerTrade', seat: 0, to: 2, give: { wood: 1 }, get: { sheep: 2 } });
  s = play(s, { type: 'respondTrade', seat: 2, offerId: s.offer.id, answer: 'accept' });
  const t = C.clone(s); t.players[2].hand.sheep = 1; t.bank.sheep += 1;
  assert.equal(C.apply(t, { type: 'confirmTrade', seat: 0, offerId: s.offer.id, with: 2 }).error, 'not-enough-resources');
  assert.equal(C.apply(s, { type: 'respondTrade', seat: 1, offerId: s.offer.id, answer: 'accept' }).error, 'not-your-turn');
  s = play(s, { type: 'confirmTrade', seat: 0, offerId: s.offer.id, with: 2 });
  assert.equal(s.players[0].hand.sheep, 2);
});

test('cancelar; la oferta se cierra al construir y al terminar el turno', () => {
  let s = play(base(), { type: 'offerTrade', seat: 0, to: 'all', give: { wood: 1 }, get: { ore: 1 } });
  const id = s.offer.id;
  const c = play(s, { type: 'cancelTrade', seat: 0, offerId: id });
  assert.equal(c.offer, null);
  assert.equal(C.apply(c, { type: 'respondTrade', seat: 1, offerId: id, answer: 'accept' }).error, 'offer-closed');
  assert.equal(C.apply(c, { type: 'cancelTrade', seat: 0, offerId: id }).error, 'offer-closed');
  put(s, 0, 'settlement', 20);
  const b = play(s, { type: 'buildRoad', seat: 0, edge: G.vertices[20].edges[0] });
  assert.equal(b.offer, null);
  const e = play(s, { type: 'endTurn', seat: 0 });
  assert.equal(e.offer, null);
});

test('legalActions ofrece plantillas de comercio y respuestas a los rivales', () => {
  let s = base();
  const la = C.legalActions(s, 0);
  assert.ok(la.some((a) => a.type === 'offerTrade' && a.choose));
  s = play(s, { type: 'offerTrade', seat: 0, to: 'all', give: { wood: 1 }, get: { ore: 1 } });
  const r1 = C.legalActions(s, 1).map((a) => a.answer || a.choose);
  assert.deepEqual(r1, ['accept', 'reject', 'counter']);
  assert.ok(C.legalActions(s, 0).some((a) => a.type === 'cancelTrade'));
  s = play(s, { type: 'respondTrade', seat: 1, offerId: s.offer.id, answer: 'accept' });
  assert.ok(C.legalActions(s, 0).some((a) => a.type === 'confirmTrade' && a.with === 1));
});
