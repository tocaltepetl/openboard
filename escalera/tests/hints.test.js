'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { C, ts, custom, localConfig, aiConfig, run, seat } = require('./helpers.js');

const contiguous = (oldT, newT) => {
  const s = newT.map((c) => ',' + c.join(',') + ',');
  return oldT.every((o) => s.some((x) => x.includes(',' + o.join(',') + ',')));
};

test('1 000 situaciones: toda pista es legal, ordenada, y la básica no mueve la mesa (SC-010)', { timeout: 600000 }, () => {
  let situations = 0, withHints = 0, k = 0;
  while (situations < 1000) {
    let g = C.newGame(C.newSeed(k++ * 6151 + 5), aiConfig(['hard', 'normal', 'easy']));
    while (g.phase === 'play' && situations < 1000) {
      const v = C.view(g, g.turn);
      if (g.turnCount % 3 === 0) {
        situations++;
        for (const level of ['basic', 'full']) {
          const list = C.hints(v, level);
          assert.ok(list.length <= 5);
          if (list.length) withHints++;
          for (let i = 0; i < list.length; i++) {
            const h = list[i];
            assert.equal(C.validate(g, { type: 'play', seat: g.turn, table: h.table }), null, 'pista ilegal');
            assert.ok(h.placed.length >= 1);
            if (i) assert.ok(list[i - 1].placed.length >= h.placed.length, 'pistas desordenadas');
            if (level === 'basic') assert.ok(contiguous(g.table, h.table), 'la pista básica movió la mesa');
            if (!g.melded[g.turn]) {
              assert.ok(contiguous(g.table, h.table));
              const fresh = h.table.filter((c) => !g.table.some((o) => o.join() === c.join()));
              assert.ok(fresh.reduce((s, c) => s + C.classify(c).points, 0) >= g.config.initialMeld);
            }
          }
        }
      }
      const d = C.aiDecide(v, g.config.seats[g.turn].aiLevel, null);
      g = C.apply(g, d.action).state;
    }
  }
  assert.ok(withHints > 100);
});

test('posición que solo se resuelve reorganizando: básica [] y completa la encuentra', () => {
  const d = C.decodeSave(fs.readFileSync(path.join(__dirname, 'fixtures', 'pista-reorganizar.json'), 'utf8'));
  assert.ok(d.ok, d.error);
  const g = d.state;
  assert.equal(g.turn, 0);
  assert.ok(g.melded[0]);
  const v = C.view(g, 0);
  assert.deepEqual(C.hints(v, 'basic'), []);
  const full = C.hints(v, 'full');
  assert.ok(full.length >= 1);
  assert.equal(C.validate(g, { type: 'play', seat: 0, table: full[0].table }), null);
  assert.ok(!contiguous(g.table, full[0].table), 'debía reorganizar la mesa');
});

test('nivel apagado no da pistas', () => {
  const g = C.newGame('K7QW3M', localConfig(2));
  assert.deepEqual(C.hints(C.view(g, 0), 'off'), []);
});

test('cada pista se calcula en menos de 2 s en la peor mesa', () => {
  const id = (c, n, b) => c * 26 + (n - 1) * 2 + b;
  const table = [];
  for (let c = 0; c < 4; c++) for (const [s, e] of [[1, 3], [4, 6], [7, 9], [10, 13]]) { const r = []; for (let n = s; n <= e; n++) r.push(id(c, n, 0)); table.push(r); }
  for (let n = 1; n <= 13; n++) table.push([id(0, n, 1), id(1, n, 1), id(2, n, 1)]);
  const rack = [104, 105, id(3, 5, 1), id(3, 9, 1), id(3, 12, 1)];
  const g = custom(localConfig(2), { table, racks: [rack, []], pool: [], melded: [true, true] });
  for (const level of ['basic', 'full']) {
    const a = process.hrtime.bigint();
    const list = C.hints(C.view(g, 0), level);
    const ms = Number(process.hrtime.bigint() - a) / 1e6;
    assert.ok(ms < 2000, level + ' ' + ms + ' ms');
    list.forEach((h) => assert.equal(C.validate(g, { type: 'play', seat: 0, table: h.table }), null));
  }
});

// ---- useHint (T063)
function hintGame(max, seatLevel) {
  const cfg = localConfig(2, { hintLevel: max });
  cfg.seats[0].hintLevel = seatLevel;
  return custom(cfg, { racks: [ts('R1a R2a A9a'), ts('M5a')] });
}

test('useHint se rechaza sobre el nivel del asiento o con la partida apagada', () => {
  assert.deepEqual(C.validate(hintGame('off', 'off'), { type: 'useHint', seat: 0, level: 'basic' }), { code: 'hint-not-allowed' });
  assert.deepEqual(C.validate(hintGame('full', 'basic'), { type: 'useHint', seat: 0, level: 'full' }), { code: 'hint-not-allowed' });
  assert.equal(C.validate(hintGame('full', 'basic'), { type: 'useHint', seat: 0, level: 'basic' }), null);
  assert.equal(C.validate(hintGame('full', 'full'), { type: 'useHint', seat: 0, level: 'full' }), null);
  assert.deepEqual(C.validate(hintGame('full', 'full'), { type: 'useHint', seat: 1, level: 'basic' }), { code: 'not-your-turn' });
});

test('useHint suma a hintsUsed sin pasar el turno, sobrevive al guardado y aparece en el resultado', () => {
  const cfg = { mode: 'bots', seats: [seat('Ana', 'human', { mark: 0, hintLevel: 'full' }), seat('Bot 1', 'ai', { aiLevel: 'normal', mark: 1 })], hands: 1, turnSeconds: null, initialMeld: 30, hintLevel: 'full' };
  let g = C.newGame('K7QW3M', cfg);
  const actions = [];
  const step = (a) => { actions.push(a); g = run(g, a); };
  while (g.turn !== 0) step({ type: 'draw', seat: g.turn });
  step({ type: 'useHint', seat: 0, level: 'basic' });
  step({ type: 'useHint', seat: 0, level: 'full' });
  step({ type: 'useHint', seat: 0, level: 'full' });
  assert.equal(g.turn, 0);
  assert.deepEqual(g.hintsUsed[0], { basic: 1, full: 2 });
  const d = C.decodeSave(C.encodeSave('K7QW3M', cfg, actions));
  assert.ok(d.ok);
  assert.deepEqual(d.state.hintsUsed[0], { basic: 1, full: 2 });
  while (g.phase === 'play') step({ type: 'draw', seat: g.turn });
  assert.deepEqual(g.handResults[0].hintsUsed[0], { basic: 1, full: 2 });
});
