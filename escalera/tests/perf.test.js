'use strict';
// SC-004 / SC-010: tiempos en Node sobre las peores mesas de prueba.
const test = require('node:test');
const assert = require('node:assert/strict');
const { C, custom, localConfig } = require('./helpers.js');

const id = (c, n, b) => c * 26 + (n - 1) * 2 + b;
// Mesa llena (~32 combinaciones con casi todas las fichas) y dos comodines en el atril.
function worstTable() {
  const table = [];
  for (let c = 0; c < 4; c++) for (const [s, e] of [[1, 3], [4, 6], [7, 9], [10, 13]]) { const r = []; for (let n = s; n <= e; n++) r.push(id(c, n, 0)); table.push(r); }
  for (let n = 1; n <= 13; n++) table.push([id(0, n, 1), id(1, n, 1), id(2, n, 1)]);
  for (const [s, e] of [[1, 4], [5, 8], [9, 13]]) { const r = []; for (let n = s; n <= e; n++) r.push(id(3, n, 1)); table.push(r); }
  return table;
}
const ms = (f) => { const a = process.hrtime.bigint(); const r = f(); return { r, ms: Number(process.hrtime.bigint() - a) / 1e6 }; };

test('apply tarda menos de 5 ms', () => {
  let g = C.newGame('K7QW3M', localConfig(4));
  let worst = 0;
  for (let i = 0; i < 40; i++) {
    const m = ms(() => C.apply(g, { type: 'draw', seat: g.turn }));
    worst = Math.max(worst, m.ms);
    g = m.r.state;
  }
  assert.ok(worst < 5, 'apply ' + worst + ' ms');
});

test('aiDecide difícil, searchFull y pistas en la peor mesa: < 1 s', () => {
  const g = custom(localConfig(2), { table: worstTable(), racks: [[104, 105], []], pool: [], melded: [true, true] });
  const v = C.view(g, 0);
  const a = ms(() => C.searchFull(v, {}));
  assert.ok(a.ms < 1000, 'searchFull ' + a.ms + ' ms');
  assert.ok(a.r.length >= 1);
  const b = ms(() => C.aiDecide(v, 'hard', null));
  assert.ok(b.ms < 1000, 'aiDecide ' + b.ms + ' ms');
  assert.equal(C.validate(g, b.r.action), null);
  const c = ms(() => C.hints(v, 'full'));
  assert.ok(c.ms < 2000, 'hints ' + c.ms + ' ms');
});

test('decodeSave de una partida larga tarda poco', () => {
  const { playBots, aiConfig } = require('./helpers.js');
  const cfg = { mode: 'bots', seats: [
    { name: 'Ana', kind: 'human', aiLevel: null, hintLevel: 'off', mark: 0 },
    { name: 'Bot 1', kind: 'ai', aiLevel: 'normal', hintLevel: 'off', mark: 1 },
    { name: 'Bot 2', kind: 'ai', aiLevel: 'normal', hintLevel: 'off', mark: 2 }], hands: 1, turnSeconds: null, initialMeld: 30, hintLevel: 'off' };
  const { actions } = playBots('K7QW3M', Object.assign({}, cfg, { seats: cfg.seats.map((s) => Object.assign({}, s, { aiLevel: s.aiLevel || 'normal' })) }));
  const text = C.encodeSave('K7QW3M', cfg, actions);
  const m = ms(() => C.decodeSave(text));
  assert.ok(m.r.ok);
  assert.ok(m.ms < 500, 'decodeSave ' + m.ms + ' ms');
  void aiConfig;
});
