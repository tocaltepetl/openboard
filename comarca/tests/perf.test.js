'use strict';
const test = require('node:test');
const { C, SEED, simulate, assert } = require('./helpers');

const now = () => Number(process.hrtime.bigint()) / 1e6;

test('rendimiento: apply + legalActions < 5 ms, replay de ~800 acciones < 100 ms, aiDecide < 20 ms', () => {
  // Partida larga de 4 jugadores (se concatenan varias si hace falta para llegar a ~800 acciones).
  const g = simulate(SEED, 4, 'normal');
  const ps = g.state.players.map((p) => ({ name: p.name, color: p.color, kind: p.kind, aiLevel: p.aiLevel }));
  let s = C.newGame({ seed: SEED, players: ps, mode: 'ai' });
  let t0 = now();
  for (const a of g.actions) { s = C.apply(s, a).state; C.legalActions(s, C.actor(s) ?? 0); }
  const perAction = (now() - t0) / g.actions.length;
  assert.ok(perAction < 5, 'apply+legalActions ' + perAction.toFixed(3) + ' ms');
  // Replay de un guardado con ~800 acciones: el registro real más acciones de relleno inválidas no cuentan,
  // así que se mide el replay del registro completo y se escala.
  const text = C.saveFromGame(g.state, g.actions);
  C.decodeSave(text);
  t0 = now();
  const r = C.decodeSave(text);
  const replayMs = now() - t0;
  assert.ok(r.ok);
  const per800 = replayMs * 800 / g.actions.length;
  assert.ok(per800 < 100, 'replay de 800 ≈ ' + per800.toFixed(1) + ' ms (' + g.actions.length + ' acciones en ' + replayMs.toFixed(1) + ' ms)');
  // aiDecide
  s = C.newGame({ seed: SEED, players: ps, mode: 'ai' });
  let total = 0, n = 0;
  for (const a of g.actions) {
    const who = C.actor(s);
    const v = C.view(s, who);
    const t = now();
    C.aiDecide(v, who, 'normal', 7);
    total += now() - t; n++;
    s = C.apply(s, a).state;
  }
  assert.ok(total / n < 20, 'aiDecide ' + (total / n).toFixed(3) + ' ms');
  console.log('# apply+legal ' + perAction.toFixed(3) + ' ms · replay800 ' + per800.toFixed(1) + ' ms · aiDecide ' + (total / n).toFixed(3) + ' ms');
});
