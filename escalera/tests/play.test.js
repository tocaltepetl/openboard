'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { C, ts, t, custom, localConfig, soloConfig, run, allTiles } = require('./helpers.js');

const RACK0 = 'R10a R11a R12a A4a M4a N4a R1a A9a A13a M2a J0 N7a N8a N9a';
const RACK1 = 'A1a A2a A3a M10a M11a M12a M13a R5a A5a N5a R6b N12a N13a A8a';
function base(extra) {
  return custom(localConfig(2), Object.assign({ racks: [ts(RACK0), ts(RACK1)] }, extra || {}));
}
const play = (seat, table) => ({ type: 'play', seat, table: table.map((c) => (typeof c === 'string' ? ts(c) : c)) });

test('bajada inicial válida: solo atril y ≥ 30', () => {
  const g = base();
  assert.equal(C.validate(g, play(0, ['R10a R11a R12a'])), null);
  const r = C.apply(g, play(0, ['R10a R11a R12a']));
  assert.ok(r.ok);
  assert.deepEqual(r.state.melded, [true, false]);
  assert.equal(r.state.racks[0].length, 11);
  assert.equal(r.state.turn, 1);
  assert.deepEqual(allTiles(r.state), Array.from({ length: 106 }, (_, i) => i));
});

test('bajada inicial insuficiente: meld-too-low con los puntos alcanzados', () => {
  assert.deepEqual(C.validate(base(), play(0, ['A4a M4a N4a'])), { code: 'meld-too-low', points: 12 });
  assert.equal(C.validate(base(), play(0, ['A4a M4a N4a', 'N7a N8a N9a'])), null);
});

test('bajada inicial que toca la mesa o usa fichas de la mesa', () => {
  const g = base({ table: [ts('M5a M6a M7a')] });
  assert.deepEqual(C.validate(g, play(0, ['M5a M6a M7a', 'R10a R11a R12a'])), null);
  assert.deepEqual(C.validate(g, play(0, ['M4a M5a M6a M7a', 'R10a R11a R12a'])), { code: 'meld-uses-table' });
  assert.deepEqual(C.validate(g, play(0, ['M5a M6a M7a J0', 'R10a R11a R12a'])), { code: 'meld-uses-table' });
  const g2 = base({ table: [ts('M5a M6a M7a'), ts('R2a A2a N2a')] });
  assert.deepEqual(C.validate(g2, play(0, ['M5a M6a M7a', 'A2a N2a R2a', 'R10a R11a R12a'])), { code: 'table-touched-before-meld' });
});

test('reorganización válida tras la bajada', () => {
  const g = base({ table: [ts('M5a M6a M7a M8a'), ts('R2a A2a N2a')], melded: [true, false] });
  // Divide la escalera y agrega el 4 ámbar y el 2 ámbar del atril.
  assert.equal(C.validate(g, play(0, ['M4a M5a M6a M7a M8a', 'R2a A2a N2a M2a'])), null);
  const g3 = base({ table: [ts('A6a A7a A8a A9b A10a A11a')], melded: [true, false] });
  // Divide una escalera de 6 en dos y mete el 9 azul del atril.
  assert.equal(C.validate(g3, play(0, ['A6a A7a A8a A9a', 'A9b A10a A11a'])), null);
  // Solo dividir, sin fichas propias, no basta.
  assert.deepEqual(C.validate(g3, play(0, ['A6a A7a A8a', 'A9b A10a A11a'])), { code: 'nothing-played' });
});

test('jugada sin ninguna ficha propia: nothing-played', () => {
  const g = base({ table: [ts('M5a M6a M7a M8a')], melded: [true, false] });
  assert.deepEqual(C.validate(g, play(0, ['M5a M6a M7a M8a'])), { code: 'nothing-played' });
  assert.deepEqual(C.validate(g, play(0, [])), { code: 'table-tile-missing' });
});

test('códigos de error de fichas', () => {
  const g = base({ melded: [true, false] });
  assert.deepEqual(C.validate(g, play(1, ['A1a A2a A3a'])), { code: 'not-your-turn' });
  assert.deepEqual(C.validate(g, { type: 'play', seat: 0, table: [[200, 1, 2]] }), { code: 'unknown-tile' });
  assert.deepEqual(C.validate(g, { type: 'play', seat: 0, table: [[t('R10a'), t('R10a'), t('R11a')]] }), { code: 'duplicate-tile' });
  assert.deepEqual(C.validate(g, play(0, ['A1a A2a A3a'])), { code: 'tile-not-yours' });
  assert.deepEqual(C.validate(g, { type: 'play', seat: 0, table: 'x' }), { code: 'bad-action' });
  assert.deepEqual(C.validate(g, { type: 'vuela', seat: 0 }), { code: 'bad-action' });
  assert.deepEqual(C.validate(g, null), { code: 'bad-action' });
});

test('códigos de error de combinaciones con índice', () => {
  const g = base({ melded: [true, false], table: [ts('N10a N11a N12a')] });
  const cases = [
    [['N10a N11a N12a', 'R10a R11a'], 'too-short', 1],
    [['N10a N11a N12a', 'A9a N9a R1a'], 'group-different-number', 1],
    [['R10a R11a R12a', 'N10a N11a N12a', 'A4a M4a N4a N7a'], 'group-different-number', 2],
    [['R10a R11a A13a', 'N10a N11a N12a'], 'run-mixed-color', 0],
    [['N10a N11a N12a', 'N7a N8a N4a'], 'run-not-consecutive', 1],
    [['N10a N11a N12a', 'R12a J0'], 'too-short', 1],
    [['N10a N11a N12a J0'], null, null],
  ];
  for (const [table, code, combo] of cases) {
    const e = C.validate(g, play(0, table));
    if (code === null) assert.equal(e, null, JSON.stringify(table));
    else assert.deepEqual(e, { code, combo }, JSON.stringify(table));
  }
  const g3 = custom(localConfig(2), { racks: [ts('R7b A7b M7b R1a'), ts('A1a')], melded: [true, true], table: [ts('R7a A7a M7a')] });
  assert.deepEqual(C.validate(g3, play(0, ['R7a A7a M7a', 'R7b A7b M7b'])), null);
  assert.deepEqual(C.validate(g3, play(0, ['R7a R7b A7a M7a'])), { code: 'group-same-color', combo: 0 });
  assert.deepEqual(C.validate(g3, play(0, ['R7b A7b M7b'])), { code: 'table-tile-missing' });
  assert.deepEqual(C.validate(g3, play(0, ['R7a R7b A7a', 'M7a A7b M7b'])), { code: 'group-same-color', combo: 0 });
});

test('apply no muta el estado de entrada y deja config igual', () => {
  const g = base();
  const before = JSON.stringify(g);
  const r = C.apply(g, play(0, ['R10a R11a R12a']));
  assert.ok(r.ok);
  assert.equal(JSON.stringify(g), before);
  assert.deepEqual(r.state.config, g.config);
  assert.notEqual(r.state.config, g.config);
  const bad = C.apply(g, play(0, ['A4a M4a N4a']));
  assert.equal(bad.ok, false);
  assert.equal(bad.error.code, 'meld-too-low');
});

test('no existe acción de deshacer', () => {
  const g = base();
  assert.deepEqual(C.validate(g, { type: 'undo', seat: 0 }), { code: 'bad-action' });
});

test('solitario con bajada inicial 0 acepta cualquier combinación válida', () => {
  const g = custom(soloConfig({ initialMeld: 0 }), { racks: [ts('R1a R2a R3a A9a')] });
  assert.equal(C.validate(g, play(0, ['R1a R2a R3a'])), null);
  run(g, play(0, ['R1a R2a R3a']));
});
