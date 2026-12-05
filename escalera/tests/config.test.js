'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { C, seat, localConfig, botsConfig, soloConfig } = require('./helpers.js');

test('local: 2–4 personas con bots hasta 4 asientos', () => {
  assert.ok(C.parseConfig(localConfig(2)).ok);
  assert.ok(C.parseConfig(localConfig(4)).ok);
  const withBots = localConfig(2);
  withBots.seats.push(seat('Bot 1', 'ai', { aiLevel: 'hard', mark: 2 }), seat('Bot 2', 'ai', { aiLevel: 'easy', mark: 3 }));
  assert.ok(C.parseConfig(withBots).ok);
});

test('local rechaza 1 persona o 5 asientos', () => {
  const one = localConfig(1);
  one.seats.push(seat('Bot 1', 'ai', { aiLevel: 'hard', mark: 1 }));
  assert.equal(C.parseConfig(one).ok, false);
  const five = localConfig(4);
  five.seats.push(seat('Bot', 'ai', { aiLevel: 'hard', mark: 0 }));
  assert.equal(C.parseConfig(five).ok, false);
});

test('nombres vacíos o de más de 20 caracteres y marcas repetidas', () => {
  const a = localConfig(2); a.seats[0].name = '   ';
  assert.equal(C.parseConfig(a).ok, false);
  const b = localConfig(2); b.seats[0].name = 'x'.repeat(21);
  assert.equal(C.parseConfig(b).ok, false);
  const c = localConfig(2); c.seats[1].mark = 0;
  assert.equal(C.parseConfig(c).error, 'mark');
  const d = localConfig(2); d.seats[0].name = '  Ana  ';
  assert.equal(C.parseConfig(d).config.seats[0].name, 'Ana');
});

test('contra bots: exactamente 1 persona y 1–3 bots', () => {
  assert.ok(C.parseConfig(botsConfig(['easy'])).ok);
  assert.ok(C.parseConfig(botsConfig(['easy', 'normal', 'hard'])).ok);
  assert.equal(C.parseConfig(botsConfig([])).ok, false);
  const bad = botsConfig(['easy']); bad.seats[1].aiLevel = 'genio';
  assert.equal(C.parseConfig(bad).ok, false);
});

test('solitario: un asiento humano y siempre 1 mano', () => {
  const r = C.parseConfig(soloConfig({ hands: 5 }));
  assert.ok(r.ok);
  assert.equal(r.config.hands, 1);
  assert.equal(C.parseConfig(localConfig(2, { mode: 'solo' })).ok, false);
});

test('manos, tiempo, bajada inicial y pistas', () => {
  assert.ok(C.parseConfig(localConfig(2, { hands: { target: 200 } })).ok);
  assert.equal(C.parseConfig(localConfig(2, { hands: { target: 20 } })).ok, false);
  assert.equal(C.parseConfig(localConfig(2, { hands: 2 })).ok, false);
  assert.equal(C.parseConfig(localConfig(2, { turnSeconds: 45 })).ok, false);
  assert.ok(C.parseConfig(localConfig(2, { turnSeconds: 120 })).ok);
  assert.equal(C.parseConfig(localConfig(2, { initialMeld: 33 })).ok, false);
  assert.ok(C.parseConfig(localConfig(2, { initialMeld: 0 })).ok);
  // Nivel de pista por persona ≤ máximo de la partida (FR-028).
  const h = localConfig(2, { hintLevel: 'basic' }); h.seats[0].hintLevel = 'full';
  assert.equal(C.parseConfig(h).ok, false);
  h.seats[0].hintLevel = 'basic';
  assert.ok(C.parseConfig(h).ok);
  assert.equal(C.parseConfig(null).ok, false);
  assert.equal(C.parseConfig({ mode: 'raro', seats: [] }).ok, false);
});

test('en línea: el asiento 0 es el anfitrión y los demás remotos o bots', () => {
  const o = { mode: 'online', seats: [seat('Ana', 'human', { mark: 0 }), seat('Luis', 'remote', { mark: 1 }), seat('Bot 1', 'ai', { aiLevel: 'normal', mark: 2 })] };
  assert.ok(C.parseConfig(o).ok);
  o.seats[1].kind = 'human';
  assert.equal(C.parseConfig(o).ok, false);
});
