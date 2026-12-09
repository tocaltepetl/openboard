'use strict';
const test = require('node:test');
const { C, simulate, seeds, game, finishSetup, withHand, mainState, assert, checkBank } = require('./helpers');

test('1 000 partidas IA contra IA terminan con ganador y sin jugadas ilegales (SC-003, US3-3)', () => {
  const t0 = process.hrtime.bigint();
  const list = seeds(1000, 'ia');
  let turns = 0;
  list.forEach((sd, i) => {
    const n = i % 2 ? 4 : 3;
    const level = i < 500 ? 'easy' : 'normal';
    const r = simulate(sd, n, level);
    assert.ok(!r.error, sd + ': jugada ilegal ' + JSON.stringify(r.action) + ' → ' + r.error);
    assert.equal(r.state.phase, 'ended', sd + ' no terminó');
    assert.ok(r.state.winner !== null);
    assert.ok(C.score(r.state, r.state.winner).total >= 10);
    checkBank(r.state);
    turns += r.state.turn;
  });
  const secs = Number(process.hrtime.bigint() - t0) / 1e9;
  assert.ok(secs < 120, 'tardó ' + secs.toFixed(1) + ' s');
  console.log('# 1000 partidas en ' + secs.toFixed(1) + ' s, ' + (turns / 1000).toFixed(1) + ' turnos de media');
});

test('mezcla de niveles en la misma partida y misma semilla → mismo registro', () => {
  for (const sd of seeds(20, 'det')) {
    const a = simulate(sd, 4, ['easy', 'normal']);
    const b = simulate(sd, 4, ['easy', 'normal']);
    assert.equal(a.state.phase, 'ended');
    assert.equal(JSON.stringify(a.actions), JSON.stringify(b.actions));
    assert.equal(JSON.stringify(a.state), JSON.stringify(b.state));
  }
});

test('aiDecide solo devuelve acciones válidas en todas las fases, incluidos descarte y robo', () => {
  const phases = new Set();
  for (const sd of seeds(60, 'fases')) {
    const lvl = C.fnv1a(sd) % 2 ? 'easy' : 'normal';
    let s = C.newGame({ seed: sd, players: [0, 1, 2].map((i) => ({ name: 'IA' + i, color: i, kind: 'ai', aiLevel: lvl })) });
    let k = 0;
    while (s.phase !== 'ended') {
      const who = C.actor(s);
      phases.add(s.phase);
      const a = C.aiDecide(C.view(s, who), who, lvl, C.aiSeed(sd, s.turn, who, k++));
      assert.equal(C.validate(s, a), null, s.phase + ' ' + JSON.stringify(a));
      s = C.apply(s, a).state;
    }
  }
  for (const ph of ['setup', 'preRoll', 'main', 'discard', 'moveRobber', 'steal']) assert.ok(phases.has(ph), 'sin ' + ph);
});

test('la IA decide igual aunque cambie lo que no puede ver (solo recibe view)', () => {
  let s = finishSetup(game(3));
  s = withHand(s, 1, { ore: 3 });
  const a = C.aiDecide(C.view(s, 0), 0, 'normal', 99);
  const t = C.clone(s);
  t.deck.reverse(); t.rng = 12345; t.players[2].cards.knight = 3;
  const t2 = withHand(t, 1, { wood: 1, brick: 2 });
  assert.deepEqual(C.aiDecide(C.view(t2, 0), 0, 'normal', 99), a);
  const v = C.view(s, 0);
  assert.ok(!('deck' in v) && !('rng' in v) && v.players[1].hand === null);
});

test('aiRespondTrade devuelve accept o reject según le convenga', () => {
  let s = mainState(3);
  s.buildings[20] = { owner: 1, kind: 'settlement' };
  s = withHand(s, 1, { wheat: 1, ore: 3, wood: 3 });
  s = withHand(s, 0, { wheat: 2 });
  const offer = { from: 0, give: { wheat: 1 }, get: { wood: 1 } };
  for (const lvl of ['easy', 'normal']) {
    const r = C.aiRespondTrade(C.view(s, 1), 1, lvl, offer);
    assert.ok(r === 'accept' || r === 'reject');
  }
  assert.equal(C.aiRespondTrade(C.view(s, 1), 1, 'normal', offer), 'accept'); // le acerca a la ciudad
  assert.equal(C.aiRespondTrade(C.view(s, 1), 1, 'normal', { from: 0, give: { wood: 1 }, get: { ore: 1 } }), 'reject');
  assert.equal(C.aiRespondTrade(C.view(s, 1), 1, 'easy', { from: 0, give: { wood: 1 }, get: { sheep: 1 } }), 'reject'); // no lo tiene
});

test('aiSeed no toca el generador de la partida', () => {
  const s = finishSetup(game(3));
  const rng = s.rng;
  C.aiDecide(C.view(s, 0), 0, 'easy', C.aiSeed(s.seed, s.turn, 0, 0));
  assert.equal(s.rng, rng);
  assert.notEqual(C.aiSeed('K7PQ3M', 1, 0, 0), C.aiSeed('K7PQ3M', 1, 1, 0));
});

test('cada asiento tiene un estilo distinto, fijo y que sale solo de lo público', () => {
  for (const sd of seeds(30, 'estilos')) {
    const s = C.newGame({ seed: sd, players: [0, 1, 2, 3].map((i) => ({ name: 'IA' + i, color: i, kind: 'ai', aiLevel: 'normal' })) });
    const styles = [0, 1, 2, 3].map((i) => C.aiStyle(s, i));
    assert.equal(new Set(styles).size, 4, sd + ': ' + styles);
    styles.forEach((st) => assert.ok(C.AI_STYLE_IDS.indexOf(st) >= 0));
    assert.deepEqual([0, 1, 2, 3].map((i) => C.aiStyle(C.view(s, i), i)), styles);
  }
  const seen = new Set(seeds(40, 'estilos2').map((sd) => C.aiStyle(game(3, { seed: sd }), 0)));
  assert.equal(seen.size, 4, 'el primer asiento no siempre tiene el mismo estilo');
});

test('imprevisible: Normal casi siempre elige su favorito, pero no siempre', () => {
  // En un tablero con un sitio claramente mejor no varía; se mide sobre muchos tableros.
  let fav = 0, total = 0;
  for (const sd of seeds(40, 'variedad')) {
    const s = game(4, { seed: sd });
    const count = {};
    for (let k = 0; k < 30; k++) {
      const v = C.aiDecide(C.view(s, 0), 0, 'normal', C.aiSeed(sd, 0, 0, k)).vertex;
      count[v] = (count[v] || 0) + 1;
    }
    fav += Math.max(...Object.values(count)); total += 30;
  }
  const rate = fav / total;
  assert.ok(rate > 0.5 && rate < 0.9, 'elige su favorito el ' + Math.round(rate * 100) + '%');
});

test('los estilos se notan: la guerrera juega más guardias y la exploradora hace más caminos', () => {
  const tally = {};
  for (const sd of seeds(150, 'estilos3')) {
    const s = simulate(sd, 4, 'normal').state;
    for (let i = 0; i < 4; i++) {
      const t = (tally[C.aiStyle(s, i)] = tally[C.aiStyle(s, i)] || { knights: 0, roads: 0 });
      t.knights += s.players[i].played.knight;
      t.roads += C.PIECES.roads - s.players[i].pieces.roads;
    }
  }
  const others = (k, f) => Math.max(...C.AI_STYLE_IDS.filter((x) => x !== k).map((x) => tally[x][f]));
  assert.ok(tally.warrior.knights > others('warrior', 'knights'), JSON.stringify(tally));
  assert.ok(tally.explorer.roads > others('explorer', 'roads'), JSON.stringify(tally));
});

test('los bots ofrecen cambios a la mesa, una vez por turno, y cierran o retiran su oferta', () => {
  let offers = 0, trades = 0;
  for (const sd of seeds(12, 'ofertas')) {
    const r = simulate(sd, 3, 'normal');
    assert.equal(r.error, undefined, sd + ' ' + r.error);
    assert.equal(r.state.phase, 'ended', sd);
    const ps = r.state.players.map((p) => ({ name: p.name, color: p.color, kind: p.kind, aiLevel: p.aiLevel }));
    let s = C.newGame({ seed: sd, players: ps, mode: 'ai' });
    const perTurn = new Map();
    for (const a of r.actions) {
      if (a.type === 'offerTrade') {
        offers++;
        const key = s.turn + ':' + a.seat;
        assert.ok(!perTurn.has(key), 'dos ofertas en un turno');
        perTurn.set(key, 1);
        assert.equal(a.to, 'all');
      }
      if (a.type === 'confirmTrade') trades++;
      if (a.type === 'endTurn') assert.equal(s.offer, null, 'termina el turno con la oferta abierta');
      s = C.apply(s, a).state;
    }
  }
  assert.ok(offers > 20, 'pocas ofertas: ' + offers);
  assert.ok(trades > 5, 'pocos cambios: ' + trades);
});
