'use strict';
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { C, SEED, simulate, seeds, players, assert } = require('./helpers');

function replay(seed, ps, actions, board) {
  let s = C.newGame({ seed, players: ps, mode: 'ai', board: board || null });
  for (const a of actions) s = C.apply(s, a).state;
  return s;
}

test('URL de ida y vuelta en cientos de semillas', () => {
  for (const sd of seeds(500, 'url')) {
    const h = C.encodeUrl(sd);
    assert.match(h, /^#v=1&s=[2-9A-Z]{6}$/);
    assert.equal(C.decodeUrl(h).seed, sd);
    assert.equal(C.decodeUrl(h.slice(1)).seed, sd);
  }
  assert.deepEqual(C.decodeUrl('#v=1&s=K7PQ3M&modo=dise%C3%B1ar&x=9'), { seed: 'K7PQ3M', modo: 'diseñar' });
});

test('partida guardada de ida y vuelta en cientos de partidas cortadas al azar', () => {
  for (const sd of seeds(150, 'save')) {
    const n = 3 + (C.fnv1a(sd) % 2);
    const full = simulate(sd, n, C.fnv1a(sd + 'l') % 2 ? 'easy' : 'normal');
    const cut = C.fnv1a(sd + 'c') % (full.actions.length + 1);
    const actions = full.actions.slice(0, cut);
    const ps = full.state.players.map((p) => ({ name: p.name, color: p.color, kind: p.kind, aiLevel: p.aiLevel }));
    const state = replay(sd, ps, actions);
    const text = C.saveFromGame(state, actions, true);
    const r = C.decodeSave(text);
    assert.ok(r.ok, sd + ' ' + r.error);
    assert.deepEqual(r.warnings, []);
    assert.equal(r.snapshotOk, true);
    assert.equal(JSON.stringify(r.state), JSON.stringify(state));
    assert.equal(r.save.actions.length, cut);
    // El guardado del guardado es idéntico.
    assert.equal(C.saveFromGame(r.state, r.save.actions, true), text);
  }
});

test('misma semilla y mismas jugadas → mismos dados y cartas (US4-1)', () => {
  const full = simulate(SEED, 3, 'normal');
  const ps = full.state.players.map((p) => ({ name: p.name, color: p.color, kind: p.kind, aiLevel: p.aiLevel }));
  const a = replay(SEED, ps, full.actions), b = replay(SEED, ps, full.actions);
  assert.deepEqual(a.log.filter((e) => e.kind === 'roll'), b.log.filter((e) => e.kind === 'roll'));
  assert.deepEqual(a.players.map((p) => p.cards), b.players.map((p) => p.cards));
  assert.equal(JSON.stringify(a), JSON.stringify(full.state));
});

test('una instantánea que no coincide se descarta y manda el registro', () => {
  const full = simulate(SEED, 3, 'easy');
  const actions = full.actions.slice(0, 40);
  const ps = full.state.players.map((p) => ({ name: p.name, color: p.color, kind: p.kind, aiLevel: p.aiLevel }));
  const real = replay(SEED, ps, actions);
  const fake = C.clone(real); fake.players[0].hand.ore += 20;
  const o = JSON.parse(C.saveFromGame(real, actions)); o.snapshot = fake;
  const r = C.decodeSave(JSON.stringify(o));
  assert.ok(r.ok);
  assert.equal(r.snapshotOk, false);
  assert.equal(JSON.stringify(r.state), JSON.stringify(real));
});

test('migrate: versión futura → version-futura; versión actual pasa igual', () => {
  for (const f of ['comarca-partida', 'comarca-tablero', 'comarca-tableros', 'comarca-prefs', 'comarca-copia']) {
    assert.throws(() => C.migrate({ v: 2 }, f), (e) => e.code === 'version-futura');
    assert.deepEqual(C.migrate({ v: 1, x: 1 }, f), { v: 1, x: 1 });
  }
  assert.throws(() => C.migrate({ v: 1 }, 'otro'), (e) => e.code === 'bad-format');
  const o = JSON.parse(C.encodeSave({ seed: SEED, config: { mode: 'local', players: players(3) }, actions: [] }));
  o.v = 2;
  assert.deepEqual(C.decodeSave(JSON.stringify(o)), { ok: false, error: 'version-futura' });
});

test('los archivos de muestra de la carpeta fixtures se abren', () => {
  const dir = path.join(__dirname, 'fixtures');
  const r = C.decodeSave(fs.readFileSync(path.join(dir, 'partida-v1.json'), 'utf8'));
  assert.ok(r.ok);
  assert.equal(r.state.players[0].name, 'Ana');
});

test('preferencias de ida y vuelta en cientos de valores al azar', () => {
  let x = 1;
  const rnd = (n) => { const r = C.next(x); x = r.rng; return Math.floor(r.value * n); };
  const pick = (arr) => arr[rnd(arr.length)];
  for (let i = 0; i < 300; i++) {
    const p = { v: 1, theme: pick(['auto', 'light', 'dark']), reducedMotion: !!rnd(2), names: Array.from({ length: rnd(5) }, (_, k) => 'Nombre ' + k + rnd(99)), aiLevel: pick(['easy', 'normal']), lastMode: pick(['local', 'ai', 'online']), logMode: pick(['table', 'full', 'none']), hideStats: !!rnd(2), animSpeed: rnd(5), skin: pick(['comarca', 'fantasia', 'marte']) };
    assert.deepEqual(C.decodePrefs(C.encodePrefs(p)), p);
  }
});

test('guardados de antes (robo automático con víctima única) se abren igual', () => {
  let checked = 0;
  for (const sd of seeds(40, 'robo-viejo')) {
    const full = simulate(sd, 3, 'normal');
    const ps = full.state.players.map((p) => ({ name: p.name, color: p.color, kind: p.kind, aiLevel: p.aiLevel }));
    // Quita el robo que sigue a cada moveRobber con una sola víctima, como lo guardaba la versión anterior.
    let s = C.newGame({ seed: sd, players: ps, mode: 'ai' });
    const old = [], ends = [];
    for (let k = 0; k < full.actions.length; k++) {
      const a = full.actions[k], prev = s;
      s = C.apply(s, a).state;
      const single = a.type === 'steal' && prev.phase === 'steal' && C.legalActions(prev, a.seat).filter((x) => x.type === 'steal').length === 1;
      if (single) { ends.push({ old: old.length, full: k + 1, state: s }); continue; }
      old.push(a);
    }
    if (!ends.length) continue;
    checked++;
    const r = C.decodeSave(JSON.stringify(Object.assign(JSON.parse(C.saveFromGame(full.state, full.actions, true)), { actions: old })));
    assert.ok(r.ok, sd + ' ' + r.error);
    assert.deepEqual(r.warnings, []);
    assert.equal(r.snapshotOk, true, sd);
    assert.deepEqual(r.save.actions, full.actions);
    // Guardado justo después del movimiento (la última jugada era el moveRobber que ya robaba).
    const e = ends[0];
    const cut = JSON.parse(C.saveFromGame(e.state, full.actions.slice(0, e.full), true));
    cut.actions = old.slice(0, e.old);
    const r2 = C.decodeSave(JSON.stringify(cut));
    assert.ok(r2.ok && r2.snapshotOk, sd + ' corte');
    assert.equal(JSON.stringify(r2.state), JSON.stringify(e.state));
  }
  assert.ok(checked > 5, 'pocas partidas con robo a víctima única: ' + checked);
});
