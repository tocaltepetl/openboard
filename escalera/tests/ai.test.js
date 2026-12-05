'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { C, ts, custom, localConfig, aiConfig, playBots } = require('./helpers.js');

const MIXES = [
  ['easy', 'normal', 'hard', 'hard'], ['hard', 'easy', 'normal', 'easy'], ['normal', 'normal', 'hard', 'easy'],
  ['hard', 'hard', 'hard', 'hard'], ['easy', 'easy', 'normal', 'hard'],
];

test('1 000 manos de 4 bots: todas las jugadas son legales y toda mano termina (SC-002)', { timeout: 600000 }, () => {
  const reasons = { out: 0, blocked: 0 };
  for (let k = 0; k < 1000; k++) {
    const levels = MIXES[k % MIXES.length];
    const { state } = playBots(C.newSeed(k * 40503 + 7), aiConfig(levels), {
      check: (g, a) => assert.equal(C.validate(g, a), null, 'jugada ilegal de bot ' + JSON.stringify(a)),
    });
    assert.equal(state.phase, 'gameOver');
    const r = state.handResults[0];
    assert.ok(r.reason === 'out' || r.reason === 'blocked');
    reasons[r.reason]++;
  }
  assert.equal(reasons.out + reasons.blocked, 1000);
});

test('aiDecide solo recibe vistas', () => {
  const g = C.newGame('K7QW3M', aiConfig(['normal', 'hard']));
  for (const lv of ['easy', 'normal', 'hard']) {
    assert.throws(() => C.aiDecide(g, lv, null), /vistas/);
    assert.throws(() => C.aiDecide(Object.assign({}, C.view(g, 0), { pool: g.pool }), lv, null), /vistas/);
  }
});

test('fácil nunca agrega a la mesa; normal nunca mueve fichas de la mesa (FR-011)', () => {
  const contiguous = (oldT, newT) => {
    const s = newT.map((c) => ',' + c.join(',') + ',');
    return oldT.every((o) => s.some((x) => x.includes(',' + o.join(',') + ',')));
  };
  for (let k = 0; k < 40; k++) {
    playBots(C.newSeed(k * 911 + 3), aiConfig(['easy', 'normal', 'easy', 'normal']), {
      check: (g, a) => {
        if (a.type !== 'play') return;
        const lv = g.config.seats[a.seat].aiLevel;
        if (lv === 'easy') {
          // Las combinaciones viejas quedan idénticas: lo nuevo son combinaciones aparte.
          const keys = a.table.map((c) => c.join(','));
          g.table.forEach((c) => assert.ok(keys.includes(c.join(',')), 'fácil tocó la mesa'));
        } else {
          assert.ok(contiguous(g.table, a.table), 'normal movió fichas de la mesa');
        }
      },
    });
  }
});

test('el difícil reorganiza la mesa cuando hace falta', () => {
  const g = custom(localConfig(2), { table: [ts('R3a R4a R5a R6a R7a')], racks: [ts('R5b N9a A1a'), ts('M2a')], melded: [true, true] });
  const v = C.view(g, 0);
  assert.equal(C.aiDecide(v, 'normal', null).action.type, 'draw');
  const d = C.aiDecide(v, 'hard', null);
  assert.equal(d.action.type, 'play');
  assert.equal(C.validate(g, d.action), null);
});

test('determinismo con la misma vista y memoria', () => {
  let g = C.newGame('K7QW3M', aiConfig(['hard', 'normal', 'easy']));
  for (let i = 0; i < 30 && g.phase === 'play'; i++) {
    const v = C.view(g, g.turn);
    const lv = g.config.seats[g.turn].aiLevel;
    const a = C.aiDecide(v, lv, { seen: [1, 2, 3], hand: 1 }), b = C.aiDecide(v, lv, { seen: [1, 2, 3], hand: 1 });
    assert.deepEqual(a, b);
    g = C.apply(g, a.action).state;
  }
});

test('la memoria del difícil acumula las fichas vistas en la mesa', () => {
  const g = custom(localConfig(2), { table: [ts('M4a M5a M6a')], racks: [ts('N1a A9a'), ts('R1a')], melded: [true, true] });
  const d = C.aiDecide(C.view(g, 0), 'hard', { seen: ts('R13a'), hand: 1 });
  assert.ok(d.memory.seen.includes(ts('R13a')[0]));
  assert.ok(d.memory.seen.includes(ts('M5a')[0]));
});
