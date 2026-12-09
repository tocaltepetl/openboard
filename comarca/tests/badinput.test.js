'use strict';
const test = require('node:test');
const { C, SEED, simulate, players, assert } = require('./helpers');

const full = simulate(SEED, 3, 'easy');
const ps = full.state.players.map((p) => ({ name: p.name, color: p.color, kind: p.kind, aiLevel: p.aiLevel }));
const goodSave = (actions) => JSON.parse(C.encodeSave({ seed: SEED, config: { mode: 'ai', players: ps }, actions: actions || full.actions.slice(0, 60) }));
const noThrow = (f) => { let r; assert.doesNotThrow(() => { r = f(); }); return r; };

test('archivos de partida rotos: nada lanza y todo devuelve error', () => {
  const text = JSON.stringify(goodSave(full.actions.slice(0, 12)));
  for (const t of ['', ' ', 'null', '[]', '{}', '"x"', '42', 'nope{', text.replace('comarca-partida', 'otra')]) {
    const r = noThrow(() => C.decodeSave(t));
    assert.equal(r.ok, false, t);
  }
  assert.equal(C.decodeSave(undefined).ok, false);
  assert.equal(C.decodeSave(12).ok, false);
  // JSON truncado en cada posición.
  for (let i = 0; i < text.length; i++) assert.equal(noThrow(() => C.decodeSave(text.slice(0, i))).ok, false, 'corte ' + i);
});

test('tipos cambiados y valores fuera de rango', () => {
  const muts = [
    (o) => { o.seed = 123; }, (o) => { o.seed = '0OO1IL'; }, (o) => { o.config = 'x'; },
    (o) => { o.config.players = []; }, (o) => { o.config.players[0].name = ''; },
    (o) => { o.config.players[0].name = 'x'.repeat(21); }, (o) => { o.config.players[1].color = 0; },
    (o) => { o.config.players[0].color = 9; }, (o) => { o.config.players[0].kind = 'dios'; },
    (o) => { o.actions = {}; }, (o) => { o.board = { tiles: 3 }; }, (o) => { o.v = '1'; }, (o) => { o.v = 99; },
    (o) => { o.config.mode = 'trampa'; },
  ];
  muts.forEach((m, i) => {
    const o = goodSave(); m(o);
    const r = noThrow(() => C.decodeSave(JSON.stringify(o)));
    assert.equal(r.ok, false, 'mutación ' + i);
  });
});

test('acciones inválidas: se juega hasta la anterior y se avisa con acciones-invalidas', () => {
  const bad = [
    { type: 'placeSettlement', seat: 0, vertex: 99 },
    { type: 'placeSettlement', seat: 1, vertex: 10 }, // de otro asiento
    { type: 'discard', seat: 0, cards: { ore: 20 } },   // 20 piedras de más
    { type: 'bankTrade', seat: 0, give: 'oro', get: 'wood' }, // recurso inventado
    { type: 'hechizo', seat: 0 }, null, 'roll', [], { seat: 0 },
  ];
  for (const k of [0, 5, 30]) {
    for (const b of bad) {
      const actions = full.actions.slice(0, k).concat([b], full.actions.slice(k, k + 5));
      const r = noThrow(() => C.decodeSave(JSON.stringify(goodSave(actions))));
      assert.ok(r.ok);
      assert.deepEqual(r.warnings, ['acciones-invalidas', k]);
      let s = C.newGame({ seed: SEED, players: ps, mode: 'ai' });
      for (const a of full.actions.slice(0, k)) s = C.apply(s, a).state;
      assert.equal(JSON.stringify(r.state), JSON.stringify(s));
      assert.equal(r.save.actions.length, k);
    }
  }
});

test('archivos enormes: más de 2 MB o más de 20 000 acciones', () => {
  const o = goodSave(); o.pad = 'x'.repeat(2 * 1024 * 1024);
  assert.deepEqual(C.decodeSave(JSON.stringify(o)), { ok: false, error: 'too-big' });
  const many = goodSave(new Array(20001).fill({ type: 'roll', seat: 0 }));
  assert.equal(C.decodeSave(JSON.stringify(many)).ok, false);
});

test('URLs inválidas devuelven null', () => {
  for (const h of ['#v=1&s=0OO1IL', '#v=9&s=K7PQ3M', '#s=K7PQ3M', '#v=1', '', '#', '#v=1&s=%E0%A4%A', '#v=1&s=K7PQ3', null, 7, '#' + 'x'.repeat(1000)]) {
    assert.equal(noThrow(() => C.decodeUrl(h)), null, String(h));
  }
});

test('preferencias con campos inválidos vuelven a su valor por defecto', () => {
  const d = C.decodePrefs('');
  assert.deepEqual(d, { v: 1, theme: 'auto', reducedMotion: false, names: [], aiLevel: 'normal', lastMode: 'local', logMode: 'table', hideStats: false, animSpeed: 2, skin: 'comarca' });
  const r = C.decodePrefs(JSON.stringify({ v: 1, theme: 'neón', reducedMotion: 'sí', names: ['Ana', '', 5, 'x'.repeat(30)], aiLevel: 'dios', lastMode: 'local', logMode: 'todo', hideStats: 'sí', animSpeed: 9, skin: '<script>' }));
  assert.deepEqual(r, { v: 1, theme: 'auto', reducedMotion: false, names: ['Ana'], aiLevel: 'normal', lastMode: 'local', logMode: 'table', hideStats: false, animSpeed: 2, skin: 'comarca' });
  // Y antes de existir la velocidad: «pausada».
  assert.equal(C.decodePrefs('{"v":1,"theme":"dark"}').animSpeed, 2);
  // Preferencias guardadas antes de existir el modo de registro: quedan en «mesa».
  assert.equal(C.decodePrefs('{"v":1,"theme":"dark"}').logMode, 'table');
  // Y antes de existir «rivales de memoria»: quedan a la vista.
  assert.equal(C.decodePrefs('{"v":1,"theme":"dark"}').hideStats, false);
  // Y antes de existir las ambientaciones: la de base.
  assert.equal(C.decodePrefs('{"v":1,"theme":"dark"}').skin, 'comarca');
  assert.equal(C.decodePrefs('{"v":1,"skin":"marte"}').skin, 'marte');
  assert.deepEqual(C.decodePrefs('{"v":5,"theme":"dark"}'), d);
  assert.deepEqual(C.decodePrefs('{roto'), d);
});

test('archivos de tablero y biblioteca rotos', () => {
  for (const t of ['', '{}', '{"format":"comarca-tablero","v":1}', '{"format":"comarca-tablero","v":1,"name":"a","board":{"tiles":[]}}', '{"format":"comarca-tablero","v":2,"name":"a","board":{}}']) {
    assert.equal(noThrow(() => C.decodeBoardFile(t)).ok, false, t);
  }
  assert.equal(C.decodeBoardLibrary('xx').ok, false);
  assert.deepEqual(C.decodeBoardLibrary('xx').lib, { v: 1, boards: [] });
});

// ---- Mensajes de red (US5, T077)
const token = 'abcDEF1234567890';
test('parseNetMessage rechaza lo que no cumple el protocolo y nunca lanza', () => {
  const ok = (m) => C.parseNetMessage(Object.assign({ proto: 1 }, m));
  assert.ok(ok({ t: 'hello', name: 'Ana', token }).ok);
  assert.ok(ok({ t: 'intent', seq: 3, action: { type: 'roll' } }).ok);
  assert.ok(ok({ t: 'ping' }).ok);
  // Sala: «bot» llega como booleano estricto (cualquier otra cosa es false).
  const lob = ok({ t: 'lobby', players: [{ name: 'Ana', connected: true }, { name: 'Robot', connected: true, bot: true }, { name: 'Raro', connected: true, bot: 'sí' }], config: {} });
  assert.deepEqual(lob.msg.players.map((p) => p.bot), [false, true, false]);
  assert.equal(C.parseNetMessage({ t: 'ping', proto: 2 }).error, 'proto');
  for (const m of [
    { t: 'nada' }, { t: 'hello', name: '', token }, { t: 'hello', name: 'x'.repeat(21), token },
    { t: 'hello', name: 'Ana', token: 'corto' }, { t: 'hello', name: 'Ana', token: 'x'.repeat(33) },
    { t: 'hello', name: 'Ana', token: 'abc-DEF_1234567890' },
    { t: 'intent', seq: 1, action: { type: 'timeoutSkip', target: 0 } },
    { t: 'intent', seq: 1, action: { type: 'roll', seat: 2 } },
    { t: 'intent', seq: 1.5, action: { type: 'roll' } }, { t: 'intent', seq: '1', action: { type: 'roll' } },
    { t: 'intent', seq: 1, action: { type: 'hechizo' } }, { t: 'intent', seq: 1 },
    { t: 'reject', seq: 1, code: 'inventado' }, { t: 'error', code: 'x' }, { t: 'state', rev: 1, view: {} },
    { t: 'welcome', seat: 9, room: 'K7PQ', players: [] }, { t: 'welcome', seat: 0, room: 'k7', players: [] },
  ]) {
    const r = noThrow(() => ok(m));
    assert.equal(r.ok, false, JSON.stringify(m));
  }
  const big = { t: 'hello', proto: 1, name: 'Ana', token, pad: 'x'.repeat(70 * 1024) };
  assert.equal(C.parseNetMessage(big).ok, false);
  assert.equal(C.parseNetMessage(JSON.stringify(big)).ok, false);
  for (const x of [null, undefined, 5, 'x', '{', [], { proto: 1 }]) assert.equal(noThrow(() => C.parseNetMessage(x)).ok, false);
  // Mensajes del anfitrión válidos.
  const s = C.view(full.state, 0);
  assert.ok(ok({ t: 'state', rev: 4, view: s, last: [] }).ok);
  assert.ok(ok({ t: 'welcome', seat: null, room: 'K7PQ', players: [{ name: 'Ana' }] }).ok);
  assert.ok(ok({ t: 'reject', seq: 2, code: 'not-your-turn' }).ok);
});

test('copia del invitado rota, truncada o de versión futura', () => {
  const v = C.view(full.state, 1);
  const text = C.encodeCopy(v, 'K7PQ');
  const r = C.decodeCopy(text);
  assert.ok(r.ok);
  assert.equal(r.room, 'K7PQ');
  assert.deepEqual(r.view, JSON.parse(JSON.stringify(v)));
  for (let i = 0; i < text.length; i += 97) assert.equal(noThrow(() => C.decodeCopy(text.slice(0, i))).ok, false);
  const o = JSON.parse(text);
  for (const m of [(x) => { x.v = 2; }, (x) => { x.room = 'ab'; }, (x) => { x.view.buildings = []; }, (x) => { x.view.players = []; }, (x) => { x.view.robber = 40; }, (x) => { x.format = 'otra'; }]) {
    const c = JSON.parse(JSON.stringify(o)); m(c);
    assert.equal(noThrow(() => C.decodeCopy(JSON.stringify(c))).ok, false);
  }
  assert.equal(C.decodeCopy(JSON.stringify(Object.assign({}, o, { v: 2 }))).error, 'version-futura');
});

test('newGame rechaza configuraciones inválidas con CoreError', () => {
  for (const cfg of [null, {}, { seed: SEED, players: players(2) }, { seed: SEED, players: players(5) }, { seed: 'xx', players: players(3) }, { seed: SEED, players: players(3), mode: 'x' }]) {
    assert.throws(() => C.newGame(cfg), (e) => e.name === 'CoreError');
  }
});

test('apply con basura no lanza', () => {
  const s = C.newGame({ seed: SEED, players: players(3) });
  for (const a of [null, undefined, 1, 'x', [], {}, { type: 'roll' }, { type: 'roll', seat: '0' }, { type: 'roll', seat: 5 }, { type: '__proto__', seat: 0 }, { type: 'constructor', seat: 0 }, { type: 'placeSettlement', seat: 0, vertex: '3' }]) {
    const r = noThrow(() => C.apply(s, a));
    assert.equal(r.ok, false, JSON.stringify(a));
  }
});

test('chat: el invitado solo manda texto; el anfitrión pone remitente y puesto', () => {
  const p = (m) => C.parseNetMessage(Object.assign({ proto: 1, t: 'chat' }, m));
  // Del invitado.
  assert.deepEqual(p({ text: '  hola \n  a todos ' }).msg, { t: 'chat', proto: 1, text: 'hola a todos' });
  assert.equal(p({ text: '   ' }).ok, false);
  assert.equal(p({ text: 42 }).ok, false);
  assert.equal(p({}).ok, false);
  assert.equal(p({ text: 'x'.repeat(500) }).msg.text.length, C.CHAT_MAX);
  assert.equal(p({ text: '<b>hola</b>' }).msg.text, '<b>hola</b>'); // se muestra como texto, no como HTML
  // Del anfitrión.
  assert.deepEqual(p({ id: 3, from: 'Ana', seat: 1, text: 'va' }).msg, { t: 'chat', proto: 1, id: 3, from: 'Ana', seat: 1, text: 'va' });
  assert.equal(p({ id: 3, from: 'Ana', seat: null, text: 'va' }).ok, true);
  assert.equal(p({ id: 3, from: 'Ana', seat: 7, text: 'va' }).ok, false);
  assert.equal(p({ id: -1, from: 'Ana', seat: 1, text: 'va' }).ok, false);
  assert.equal(p({ id: 3, from: '', seat: 1, text: 'va' }).ok, false);
  assert.equal(p({ id: 3, from: 'x'.repeat(30), seat: 1, text: 'va' }).ok, false);
});

test('hello y lobby: la letra y el color son preferencias opcionales y se limpian', () => {
  const p = (m) => C.parseNetMessage(Object.assign({ proto: 1 }, m));
  const tok = 'abcdefghijklmnop';
  assert.equal(p({ t: 'hello', name: 'Ana', token: tok, letter: 'x', color: 2 }).msg.letter, 'X');
  assert.equal(p({ t: 'hello', name: 'Ana', token: tok, letter: 'x', color: 2 }).msg.color, 2);
  const m = p({ t: 'hello', name: 'Ana', token: tok, letter: '<>', color: 9 }).msg;
  assert.equal(m.letter, undefined); assert.equal(m.color, undefined);
  const l = p({ t: 'lobby', players: [{ name: 'Ana', letter: 'q', color: 1 }, { name: 'Beto', letter: '!!', color: 'x' }] }).msg.players;
  assert.deepEqual([l[0].letter, l[0].color, l[1].letter, l[1].color], ['Q', 1, null, null]);
});
