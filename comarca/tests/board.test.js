'use strict';
const test = require('node:test');
const { C, SEED, players, seeds, simulate, assert } = require('./helpers');

const countBy = (arr) => arr.reduce((o, x) => { o[x] = (o[x] || 0) + 1; return o; }, {});
const adj68 = (b) => C.GEOMETRY.tiles.some((t, i) => [6, 8].includes(b.tiles[i].number) && t.neighbors.some((j) => [6, 8].includes(b.tiles[j].number)));

test('tablero al azar: conteos, números y puertos estándar', () => {
  const b = C.generateBoard(SEED);
  assert.equal(b.origin, 'seed');
  assert.deepEqual(countBy(b.tiles.map((t) => t.type)), C.TILE_COUNTS);
  b.tiles.forEach((t) => assert.equal(t.number === null, t.type === 'desert'));
  assert.deepEqual(b.tiles.filter((t) => t.number !== null).map((t) => t.number).sort((x, y) => x - y), C.NUMBER_TOKENS);
  assert.deepEqual(countBy(b.ports), { any: 4, wood: 1, brick: 1, ore: 1, wheat: 1, sheep: 1 });
  assert.equal(C.validateBoard(b, { strict: true }), null);
});

test('sin 6/8 juntos en 1 000 semillas, y cada tablero estricto es válido', () => {
  for (const s of seeds(1000, 'tableros')) {
    const b = C.generateBoard(s);
    assert.ok(!adj68(b), 'semilla ' + s);
    assert.equal(C.validateBoard(b, { strict: true }), null);
  }
});

test('misma semilla → mismo tablero (SC-006); semillas distintas suelen dar otro', () => {
  assert.deepEqual(C.generateBoard(SEED), C.generateBoard(SEED));
  assert.deepEqual(C.generateBoard('k7pq 3m'), C.generateBoard(SEED));
  assert.notDeepEqual(C.generateBoard('ABCDEF'), C.generateBoard(SEED));
});

test('los bandoleros empiezan en el desierto', () => {
  const g = C.newGame({ seed: SEED, players: players(3) });
  assert.equal(g.board.tiles[g.robber].type, 'desert');
});

test('parseSeed y newSeed usan el alfabeto de 31 símbolos', () => {
  assert.equal(C.SEED_ALPHABET.length, 31);
  for (const ch of '0O1IL') assert.ok(!C.SEED_ALPHABET.includes(ch));
  assert.equal(C.parseSeed(' k7pq3m '), 'K7PQ3M');
  assert.equal(C.parseSeed('K7PQ3'), null);
  assert.equal(C.parseSeed('K7PQ3MM'), null);
  assert.equal(C.parseSeed('0OO1IL'), null);
  assert.equal(C.parseSeed(42), null);
  let x = 7;
  const rand = () => (x = (x * 1103515245 + 12345) >>> 0);
  for (let i = 0; i < 200; i++) assert.equal(C.parseSeed(C.newSeed(rand)) !== null, true);
});

test('validateBoard estricto y no estricto', () => {
  const b = C.generateBoard(SEED);
  const bad = (f) => { const c = JSON.parse(JSON.stringify(b)); f(c); return c; };
  assert.notEqual(C.validateBoard(bad((c) => { c.tiles.pop(); }), { strict: false }), null);
  assert.notEqual(C.validateBoard(bad((c) => { c.tiles[0].number = 7; }), { strict: false }), null);
  assert.notEqual(C.validateBoard(bad((c) => { const d = c.tiles.find((t) => t.type === 'desert'); d.number = 5; }), { strict: false }), null);
  assert.notEqual(C.validateBoard(bad((c) => { c.tiles[0].type = 'gold'; }), { strict: false }), null);
  assert.notEqual(C.validateBoard(bad((c) => { c.ports[0] = 'x'; }), { strict: false }), null);
  assert.notEqual(C.validateBoard(null, { strict: false }), null);
  // Mezcla libre: válido sin estricto, inválido estricto.
  const mix = bad((c) => { c.origin = 'custom'; c.tiles.forEach((t) => { t.type = 'wood'; t.number = 5; }); });
  assert.equal(C.validateBoard(mix, { strict: false }), null);
  assert.notEqual(C.validateBoard(mix, { strict: true }), null);
  // Sin casillas productivas no vale.
  const allDesert = bad((c) => { c.origin = 'custom'; c.tiles.forEach((t) => { t.type = 'desert'; t.number = null; }); });
  assert.notEqual(C.validateBoard(allDesert, { strict: false }), null);
});

// ---- Tableros diseñados (US6, T086)
function custom(f) {
  const b = JSON.parse(JSON.stringify(C.generateBoard(SEED)));
  b.origin = 'custom';
  if (f) f(b);
  return b;
}

test('boardWarnings avisa de 6/8 juntos, reparto no estándar y recurso faltante', () => {
  assert.deepEqual(C.boardWarnings(custom()), []);
  const b68 = custom((b) => {
    const i = C.GEOMETRY.tiles.findIndex((t, k) => b.tiles[k].type !== 'desert' && t.neighbors.some((j) => b.tiles[j].type !== 'desert'));
    const j = C.GEOMETRY.tiles[i].neighbors.find((k) => b.tiles[k].type !== 'desert');
    b.tiles[i].number = 6; b.tiles[j].number = 8;
  });
  assert.ok(C.boardWarnings(b68).includes('adjacent-6-8'));
  assert.ok(C.boardWarnings(b68).includes('nonstandard'));
  const noOre = custom((b) => b.tiles.forEach((t) => { if (t.type === 'ore') t.type = 'wood'; }));
  assert.ok(C.boardWarnings(noOre).includes('missing-resource'));
  assert.ok(C.boardWarnings(noOre).includes('nonstandard'));
});

test('archivo de tablero de ida y vuelta', () => {
  const b = custom((x) => { x.tiles[0] = { type: 'sheep', number: 12 }; });
  const r = C.decodeBoardFile(C.encodeBoardFile(b, 'Isla del norte'));
  assert.ok(r.ok);
  assert.equal(r.name, 'Isla del norte');
  assert.deepEqual(r.board, b);
  assert.ok(Array.isArray(r.warnings));
});

test('partida con tablero diseñado: la semilla solo da dados y mazo', () => {
  const b = custom((x) => { x.tiles.forEach((t) => { if (t.type === 'desert') { t.type = 'wheat'; t.number = 4; } }); });
  const g = C.newGame({ seed: SEED, players: players(3), board: b });
  const g0 = C.newGame({ seed: SEED, players: players(3) });
  assert.deepEqual(g.board, b);
  assert.deepEqual(g.deck, g0.deck);
  assert.equal(g.rng, g0.rng);
  assert.equal(g.robber, 18); // sin desierto, los bandoleros empiezan en el centro
});

test('partida guardada con tablero diseñado, de ida y vuelta', () => {
  const b = custom((x) => { x.ports[0] = 'ore'; });
  let s = C.newGame({ seed: SEED, players: players(3), board: b });
  const actions = [];
  while (s.phase === 'setup') { const a = C.legalActions(s, s.current)[0]; actions.push(a); s = C.apply(s, a).state; }
  const text = C.saveFromGame(s, actions);
  const r = C.decodeSave(text);
  assert.ok(r.ok);
  assert.deepEqual(r.warnings, []);
  assert.equal(JSON.stringify(r.state), JSON.stringify(s));
  assert.deepEqual(r.save.board, b);
});

test('biblioteca de tableros de ida y vuelta; una entrada rota no tumba las demás', () => {
  const lib = { v: 1, boards: [{ name: 'Uno', board: custom(), updated: 5 }, { name: 'Dos', board: custom((x) => { x.tiles[3].number = 2; }), updated: 9 }] };
  const r = C.decodeBoardLibrary(C.encodeBoardLibrary(lib));
  assert.ok(r.ok);
  assert.deepEqual(r.lib.boards, lib.boards);
  const raw = JSON.parse(C.encodeBoardLibrary(lib));
  raw.boards.splice(1, 0, { name: '', board: {} }, 'basura', { name: 'Mala', board: { tiles: [], ports: [] } });
  const r2 = C.decodeBoardLibrary(JSON.stringify(raw));
  assert.ok(r2.ok);
  assert.equal(r2.lib.boards.length, 2);
  assert.equal(r2.dropped, 3);
  // Cientos de bibliotecas al azar.
  for (const sd of seeds(200, 'biblio')) {
    const n = C.fnv1a(sd) % 5;
    const L = { v: 1, boards: Array.from({ length: n }, (_, i) => ({ name: 'T' + sd + i, board: Object.assign(C.generateBoard(sd), { origin: 'custom' }), updated: i })) };
    assert.deepEqual(C.decodeBoardLibrary(C.encodeBoardLibrary(L)).lib, L);
  }
});
