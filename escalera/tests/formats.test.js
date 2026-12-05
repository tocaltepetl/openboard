'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { C, seat } = require('./helpers.js');

const LEVELS = ['easy', 'normal', 'hard'];
function randomConfig(rng) {
  const nb = 1 + Math.floor(rng() * 3);
  const hints = C.HINT_LEVELS[Math.floor(rng() * 3)];
  const seats = [seat('Ana', 'human', { mark: 0, hintLevel: hints })];
  for (let i = 0; i < nb; i++) seats.push(seat('Bot ' + (i + 1), 'ai', { aiLevel: LEVELS[Math.floor(rng() * 3)], mark: i + 1 }));
  const hands = [1, 3, 5, { target: 50 + 10 * Math.floor(rng() * 20) }][Math.floor(rng() * 4)];
  return { mode: 'bots', seats, hands, turnSeconds: C.TURN_SECONDS[Math.floor(rng() * 4)], initialMeld: 5 * Math.floor(rng() * 13), meldRearrange: rng() < 0.5, hintLevel: hints };
}
// Simula una partida (con varias manos y pistas) y devuelve sus acciones y el estado final.
function simulate(seed, config, rng, maxActions) {
  let g = C.newGame(seed, config);
  const actions = [];
  while (g.phase !== 'gameOver' && actions.length < maxActions) {
    let a;
    if (g.phase === 'handOver') a = { type: 'nextHand' };
    else if (g.turn === 0 && config.hintLevel !== 'off' && rng() < 0.1) a = { type: 'useHint', seat: 0, level: config.hintLevel };
    else a = C.aiDecide(C.view(g, g.turn), g.config.seats[g.turn].aiLevel || 'normal', null).action;
    const r = C.apply(g, a);
    assert.ok(r.ok, JSON.stringify(r.error));
    actions.push(a);
    g = r.state;
  }
  return { actions, state: g };
}

test('ida y vuelta encodeSave/decodeSave con cientos de partidas simuladas', { timeout: 300000 }, () => {
  const rng = C.mulberry32(99);
  for (let k = 0; k < 200; k++) {
    const seed = C.newSeed(k * 1103515245 + 12345);
    const config = randomConfig(rng);
    assert.ok(C.parseConfig(config).ok, JSON.stringify(config));
    const { actions, state } = simulate(seed, config, rng, 20 + Math.floor(rng() * 120));
    const text = C.encodeSave(seed, config, actions);
    const d = C.decodeSave(text);
    assert.ok(d.ok, d.error);
    assert.deepEqual(d.state, state);
    assert.deepEqual(d.actions, actions);
    assert.equal(C.encodeSave(d.seed, d.config, d.actions), text);
  }
});

test('encodeUrl/decodeUrl con todas las claves', () => {
  const rng = C.mulberry32(7);
  for (let k = 0; k < 300; k++) {
    const config = randomConfig(rng);
    if (k % 3 === 0) { config.mode = 'solo'; config.seats = config.seats.slice(0, 1); config.hands = 1; }
    const seed = C.newSeed(k);
    const url = C.encodeUrl({ seed, config });
    const d = C.decodeUrl('#' + url);
    assert.ok(d.ok);
    assert.deepEqual(d.warnings, []);
    assert.equal(d.seed, seed);
    assert.equal(d.mode, config.mode);
    assert.deepEqual(d.bots, config.seats.filter((s) => s.kind === 'ai').map((s) => s.aiLevel));
    assert.deepEqual(d.hands, config.hands);
    assert.equal(d.turnSeconds, config.turnSeconds);
    assert.equal(d.initialMeld, config.initialMeld);
    assert.equal(d.hintLevel, config.hintLevel);
    assert.equal(d.meldRearrange, config.meldRearrange);
  }
  assert.equal(C.decodeUrl('#v=1&s=K7QW3M&m=bots&b=enh&n=1&t=0&i=30&p=off').bots.join(), 'easy,normal,hard');
});

test('valores fuera de rango usan el valor por omisión y avisan', () => {
  const d = C.decodeUrl('#v=1&s=K7QW3M&m=xx&b=zz&n=7&t=45&i=33&p=mucho&r=2&zz=ignorada');
  assert.ok(d.ok);
  assert.equal(d.mode, 'bots');
  assert.deepEqual(d.bots, ['normal', 'normal', 'normal']);
  assert.equal(d.hands, 1);
  assert.equal(d.turnSeconds, null);
  assert.equal(d.initialMeld, 30);
  assert.equal(d.hintLevel, 'off');
  assert.equal(d.meldRearrange, false);
  assert.deepEqual(d.warnings.sort(), ['b', 'i', 'm', 'n', 'p', 'r', 't']);
});

test('migrate y los guardados de versiones anteriores (fixtures)', () => {
  const text = fs.readFileSync(path.join(__dirname, 'fixtures', 'partida-v1.json'), 'utf8');
  const d = C.decodeSave(text);
  assert.ok(d.ok, d.error);
  assert.equal(d.seed, 'K7QW3M');
  assert.equal(d.actions.length, 12);
  const obj = JSON.parse(text);
  assert.deepEqual(C.migrate(obj), obj);
  assert.equal(C.decodeSave(JSON.stringify(Object.assign({}, obj, { v: 2 }))).error, 'version-futura');
});

test('ida y vuelta de marcas, sala y preferencias con cientos de valores al azar', () => {
  const rng = C.mulberry32(3);
  const int = (n) => Math.floor(rng() * n);
  const token = () => { let s = ''; const A = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'; for (let i = 0; i < 24; i++) s += A[int(A.length)]; return s; };
  for (let k = 0; k < 300; k++) {
    const marks = {};
    for (let i = 0; i < int(6); i++) {
      marks[C.newSeed(int(1e9)) + '/' + 5 * int(13) + '/' + C.HINT_LEVELS[int(3)]] = { draws: int(80), ms: int(1e7), rackPoints: int(200), hints: int(30) };
    }
    const dm = C.decodeMarks(C.encodeMarks({ marks }));
    assert.ok(dm.ok);
    assert.deepEqual(dm.marks, marks);

    const room = { code: C.newRoomCode(int(1e9)), hintMax: C.HINT_LEVELS[int(3)], savedAt: int(2e12), seats: [] };
    for (let i = 0; i < int(5); i++) room.seats.push({ token: token(), name: 'Jugador ' + i });
    const dr = C.decodeRoom(C.encodeRoom(room));
    assert.ok(dr.ok, dr.error);
    assert.deepEqual(dr.room, room);

    const prefs = { theme: ['auto', 'light', 'dark'][int(3)], rackSort: ['color', 'number', null][int(3)], name: ['', 'Ana', 'Luis Ángel'][int(3)] };
    const dp = C.decodePrefs(C.encodePrefs(prefs));
    assert.ok(dp.ok);
    assert.deepEqual(dp.prefs, prefs);
  }
});
