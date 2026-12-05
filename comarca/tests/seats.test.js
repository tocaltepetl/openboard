'use strict';
const test = require('node:test');
const { C, SEED, players, game, mainState, assert } = require('./helpers');

const online = () => C.newGame({ seed: SEED, players: [{ name: 'Anfitrión', color: 0, kind: 'human', aiLevel: null }, { name: 'Bea', color: 1, kind: 'remote', aiLevel: null }, { name: 'Ciro', color: 2, kind: 'remote', aiLevel: null }], mode: 'online' });

test('setSeatKind: un bot toma el lugar y la persona lo recupera (en línea)', () => {
  let s = online();
  let r = C.apply(s, { type: 'setSeatKind', target: 1, kind: 'ai', aiLevel: 'normal' });
  assert.ok(r.ok, r.error);
  s = r.state;
  assert.equal(s.players[1].kind, 'ai');
  assert.equal(s.players[1].aiLevel, 'normal');
  assert.deepEqual(s.log[s.log.length - 1].data, { target: 1, kind: 'ai' });
  // Entra alguien nuevo en ese lugar, con su nombre.
  r = C.apply(s, { type: 'setSeatKind', target: 1, kind: 'remote', name: 'Dani' });
  assert.ok(r.ok, r.error);
  assert.equal(r.state.players[1].kind, 'remote');
  assert.equal(r.state.players[1].aiLevel, null);
  assert.equal(r.state.players[1].name, 'Dani');
  assert.deepEqual(r.state.log[r.state.log.length - 1].data, { target: 1, kind: 'remote', name: 'Dani' });
  // Revela/cambia quién juega: vacía deshacer.
  assert.equal(C.actionReveals(s, { type: 'setSeatKind' }, r.state), true);
});

test('setSeatKind: lo que no se permite', () => {
  const s = online();
  const err = (a) => C.apply(s, Object.assign({ type: 'setSeatKind' }, a)).error;
  assert.equal(err({ target: 0, kind: 'ai', aiLevel: 'easy' }), 'bad-action'); // el anfitrión no
  assert.equal(err({ target: 3, kind: 'ai', aiLevel: 'easy' }), 'bad-index');
  assert.equal(err({ target: 1, kind: 'human' }), 'bad-action'); // en línea: remote o ai
  assert.equal(err({ target: 1, kind: 'ai', aiLevel: 'dios' }), 'bad-action');
  assert.equal(err({ target: 1, kind: 'remote', name: '' }), 'bad-action');
  const l = game(3);
  assert.equal(C.apply(l, { type: 'setSeatKind', target: 1, kind: 'remote' }).error, 'bad-action'); // local: human o ai
  assert.ok(C.apply(l, { type: 'setSeatKind', target: 1, kind: 'ai', aiLevel: 'easy' }).ok);
  // Un invitado no puede mandarla.
  assert.equal(C.parseNetMessage({ t: 'intent', proto: 1, seq: 1, action: { type: 'setSeatKind', target: 1, kind: 'ai', aiLevel: 'easy' } }).ok, false);
});

test('setSeatKind en cualquier fase (también a mitad de turno) y la partida guardada se repite igual', () => {
  let s = mainState(3);
  const acts = [];
  const go = (a) => { const r = C.apply(s, a); assert.ok(r.ok, r.error); s = r.state; acts.push(a); };
  go({ type: 'setSeatKind', target: s.current, kind: 'ai', aiLevel: 'easy' });
  go({ type: 'setSeatKind', target: (s.current + 1) % 3, kind: 'ai', aiLevel: 'normal' });
  go({ type: 'setSeatKind', target: s.current, kind: 'human', name: 'Vuelve' });
  assert.equal(s.players[s.current].name, 'Vuelve');
  assert.ok(players(3).length === 3);
  const g = game(3);
  let t = g; const all = [];
  for (let k = 0; k < 60 && t.phase === 'setup'; k++) { const w = C.actor(t); const a = C.aiDecide(C.view(t, w), w, 'easy', C.aiSeed('s', t.turn, w, k)); t = C.apply(t, a).state; all.push(a); }
  const mid = [{ type: 'setSeatKind', target: 2, kind: 'ai', aiLevel: 'normal' }, { type: 'setSeatKind', target: 1, kind: 'ai', aiLevel: 'easy' }, { type: 'setSeatKind', target: 2, kind: 'human', name: 'Otra' }];
  for (const a of mid) { t = C.apply(t, a).state; all.push(a); }
  const r = C.decodeSave(C.saveFromGame(t, all, true));
  assert.ok(r.ok, r.error);
  assert.equal(JSON.stringify(r.state), JSON.stringify(t));
});
