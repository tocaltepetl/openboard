'use strict';
// FR-009 a FR-011: semilla, código para compartir y proyecto .json, de ida y vuelta.
const test = require('node:test');
const assert = require('node:assert/strict');
const { C } = require('./helpers.js');

const boardOf = (b) => JSON.parse(JSON.stringify({ n: b.n, ...C.serializeProject({ n: b.n, board: b, robots: {} }).board }));
const norm = (b) => { const o = boardOf(b); o.walls.sort(); o.blocked.sort(); return o; };
const SIZES = [4, 6, 8, 10, 12, 16, 20, 24, 32];

test('la misma semilla da el mismo tablero y los mismos robots', () => {
  for (const seed of ['K7QW3M', 'ABCDEF', 'Z9Z9Z9']) for (const n of [8, 16]) {
    const r1 = C.seededRandom(seed), r2 = C.seededRandom(seed);
    const b1 = C.randomBoard(n, r1, { mirrors: true }), b2 = C.randomBoard(n, r2, { mirrors: true });
    assert.deepEqual(norm(b1), norm(b2));
    assert.deepEqual(C.randomRobots(b1, r1), C.randomRobots(b2, r2));
  }
  assert.notDeepEqual(norm(C.randomBoard(16, C.seededRandom('AAAAAA'))), norm(C.randomBoard(16, C.seededRandom('BBBBBB'))));
});

test('evenSize deja el tamaño par entre 4 y 32', () => {
  assert.equal(C.evenSize(7), 8);
  assert.equal(C.evenSize(2), 4);
  assert.equal(C.evenSize(99), 32);
  assert.equal(C.evenSize('basura'), 16);
});

test('código rr1: decode(encode(x)) == x con cientos de estados al azar', () => {
  let k = 0;
  for (const n of SIZES) for (let s = 0; s < 35; s++, k++) {
    const rnd = C.seededRandom('FMT' + n + '/' + s);
    const board = C.randomBoard(n, rnd, { mirrors: s % 2 === 0 });
    const robots = C.randomRobots(board, rnd);
    const keys = Object.keys(board.targets);
    const deck = s % 4 === 0 ? null : keys.slice().sort(() => rnd() - 0.5);
    const i = deck ? Math.floor(rnd() * deck.length) : 0;
    const code = C.encodeState({ board, robots, deck, i });
    assert.ok(code.startsWith('rr1.'));
    assert.ok(/^[A-Za-z0-9._-]+$/.test(code), 'el código va bien en una URL');
    const st = C.decodeState(code);
    assert.ok(st, 'decodifica ' + code);
    assert.deepEqual(norm(st.board), norm(board), 'tablero ' + n + '/' + s);
    assert.deepEqual(st.robots, robots);
    if (deck) { assert.deepEqual(st.deck, deck); assert.equal(st.i, i); } else assert.equal(st.i, null);
  }
  assert.ok(k >= 300);
});

test('proyecto .json: ida y vuelta por JSON', () => {
  for (const n of SIZES) {
    const rnd = C.seededRandom('PRJ' + n);
    const board = C.randomBoard(n, rnd, { mirrors: true });
    const pr = { n, board, robots: C.randomRobots(board, rnd) };
    const back = C.deserializeProject(JSON.parse(JSON.stringify(C.serializeProject(pr))));
    assert.equal(back.n, n);
    assert.deepEqual(norm(back.board), norm(board));
    assert.deepEqual(back.robots, pr.robots);
  }
});

test('abre los formatos viejos: versión 2 (juegos A y B) y versión 1 (tablero suelto)', () => {
  const rnd = C.seededRandom('VIEJO1');
  const board = C.randomBoard(16, rnd), robots = C.randomRobots(board, rnd);
  const s = C.serializeProject({ n: 16, board, robots }).board;
  const v2 = C.deserializeProject({ version: 2, n: 16, A: s, B: { walls: [] }, robots });
  assert.deepEqual(norm(v2.board), norm(board));
  assert.deepEqual(v2.robots, robots);
  const v1 = C.deserializeProject({ n: 16, ...s });
  assert.deepEqual(norm(v1.board), norm(board));
  assert.equal(Object.keys(v1.robots).length, 5, 'la versión 1 no tenía robots: se colocan');
});
