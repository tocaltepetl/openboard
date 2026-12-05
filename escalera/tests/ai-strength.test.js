'use strict';
// SC-003: en 200 manos uno contra uno, difícil ≥ 60 % contra normal y normal ≥ 60 % contra fácil.
// Prueba lenta. Los umbrales del bot difícil viven junto a sus constantes en core.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const { C, aiConfig, playBots } = require('./helpers.js');

function duel(a, b, n) {
  let wa = 0, wb = 0;
  for (let k = 0; k < n; k++) {
    const swap = k % 2 === 1;
    const levels = swap ? [b, a] : [a, b];
    const { state } = playBots(C.newSeed(k * 2654435761 + 17), aiConfig(levels), {});
    const w = state.handResults[0].winners;
    if (w.length !== 1) continue; // empate compartido: no cuenta para nadie
    if ((w[0] === 0) !== swap) wa++; else wb++;
  }
  return { wa, wb, rate: wa / n };
}

test('difícil gana ≥ 60 % contra normal', { timeout: 600000 }, () => {
  const r = duel('hard', 'normal', 200);
  assert.ok(r.rate >= 0.6, JSON.stringify(r));
});

test('normal gana ≥ 60 % contra fácil', { timeout: 600000 }, () => {
  const r = duel('normal', 'easy', 200);
  assert.ok(r.rate >= 0.6, JSON.stringify(r));
});
