'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { C, t } = require('./helpers.js');

const good = fs.readFileSync(path.join(__dirname, 'fixtures', 'partida-v1.json'), 'utf8');
const obj = () => JSON.parse(good);

test('decodeSave nunca lanza con datos malos', () => {
  const cases = [
    undefined, null, 42, '', '{', '[]', 'null', '"x"', '{"format":"otro","v":1}', 'x'.repeat(1000001),
    JSON.stringify(Object.assign(obj(), { v: 99 })), JSON.stringify(Object.assign(obj(), { v: 'uno' })),
    JSON.stringify(Object.assign(obj(), { seed: 'K0QW3M' })), JSON.stringify(Object.assign(obj(), { seed: 'K7QW' })),
    JSON.stringify(Object.assign(obj(), { config: { mode: 'raro' } })), JSON.stringify(Object.assign(obj(), { actions: 'x' })),
    JSON.stringify(Object.assign(obj(), { actions: new Array(5001).fill({ type: 'draw', seat: 0 }) })),
    JSON.stringify(Object.assign(obj(), { actions: [null, 3, 'x'] })),
  ];
  for (const c of cases) {
    let r;
    assert.doesNotThrow(() => { r = C.decodeSave(c); });
    assert.equal(r.ok, false);
    assert.equal(typeof r.error, 'string');
  }
  assert.equal(C.decodeSave(JSON.stringify(Object.assign(obj(), { v: 99 }))).error, 'version-futura');
  assert.equal(C.decodeSave('{').error, 'json');
});

test('acción inválida a media partida: partial con las acciones válidas', () => {
  const o = obj();
  const k = o.actions.findIndex((a) => a.type === 'play');
  assert.ok(k >= 0, 'el fixture debe tener una jugada');
  const a = o.actions[k];
  a.table = a.table.map((c) => c.slice());
  a.table[a.table.length - 1].push(a.table[a.table.length - 1][0]); // ficha duplicada
  const r = C.decodeSave(JSON.stringify(o));
  assert.equal(r.ok, false);
  assert.equal(r.error, 'accion-invalida');
  assert.equal(r.at, k);
  assert.equal(r.partial.actions.length, k);
  assert.equal(r.partial.state.phase, 'play');
});

test('acciones con tipos raros no rompen nada', () => {
  const o = obj();
  o.actions = [{ type: 'play', seat: 0, table: [[1e9, -1, 'a']] }];
  assert.equal(C.decodeSave(JSON.stringify(o)).error, 'accion-invalida');
  o.actions = [{ type: 'play', seat: 'x', table: null }];
  assert.equal(C.decodeSave(JSON.stringify(o)).error, 'accion-invalida');
  o.actions = [{ type: '__proto__', seat: 0 }];
  assert.equal(C.decodeSave(JSON.stringify(o)).error, 'accion-invalida');
});

test('semillas con símbolos ambiguos y URL truncada', () => {
  for (const s of ['K7QW3O', 'K7QW31', 'K7QWIL', 'K7Q', '', '#', '#v=1&s=', '#v=1&s=K7Q', '#%E0%A4%A', '#v=9&s=K7QW3M']) {
    let r;
    assert.doesNotThrow(() => { r = C.decodeUrl(s.startsWith('#') ? s : '#s=' + s); });
    assert.equal(r.ok, false, s);
  }
  assert.equal(C.decodeUrl(null).ok, false);
  assert.equal(C.decodeUrl('#v=9&s=K7QW3M').error, 'version-futura');
  assert.ok(C.decodeUrl('#s=K7QW3M').ok);
});

test('marcas, sala y prefs con JSON roto, v futura o campos fuera de rango nunca lanzan', () => {
  const bad = [undefined, null, '', '{', '[]', 'null', '{"v":2}', '{"v":"1"}', '{"v":1}', '{"v":1,"marks":[]}', 'x'.repeat(2e6)];
  for (const b of bad) {
    assert.doesNotThrow(() => C.decodeMarks(b));
    assert.doesNotThrow(() => C.decodeRoom(b));
    assert.doesNotThrow(() => C.decodePrefs(b));
    assert.equal(C.decodeMarks(b).ok, false);
    assert.equal(C.decodeRoom(b).ok, false);
    const p = C.decodePrefs(b);
    assert.deepEqual(p.prefs, { theme: 'auto', rackSort: null, name: '' });
  }
  const m = C.decodeMarks(JSON.stringify({ v: 1, marks: { 'K7QW3M/30/off': { draws: -1, ms: 1, rackPoints: 0, hints: 0 }, 'malo': { draws: 1, ms: 1, rackPoints: 0, hints: 0 }, 'K7QW3M/30/full': { draws: 1, ms: 1, rackPoints: 0, hints: 0 } } }));
  assert.deepEqual(Object.keys(m.marks), ['K7QW3M/30/full']);
  assert.equal(C.decodeRoom(JSON.stringify({ v: 1, code: 'QX0P', hintMax: 'off', savedAt: 1, seats: [] })).ok, false);
  assert.equal(C.decodeRoom(JSON.stringify({ v: 1, code: 'QX7P', hintMax: 'off', savedAt: 1, seats: [{ token: 'corto', name: 'Ana' }] })).ok, false);
  const p = C.decodePrefs(JSON.stringify({ v: 1, theme: 'neón', rackSort: 'tamaño', name: 5 }));
  assert.deepEqual(p.prefs, { theme: 'auto', rackSort: null, name: '' });
});

test('isToken rechaza tokens inválidos', () => {
  assert.ok(C.isToken('abcdefghijklmnopqrstuvwx'));
  assert.ok(C.isToken('ABCDEFGHIJKL012345678901'));
  for (const s of ['', 'abc', 'abcdefghijklmnopqrstuvw!', 'abcdefghijklmnopqrstuvwxy', null, 123, 'ñbcdefghijklmnopqrstuvwx']) assert.equal(C.isToken(s), false);
});

test('validate con acciones fuera de rango no lanza', () => {
  const g = C.newGame('K7QW3M', JSON.parse(good).config);
  const s = g.turn;
  for (const a of [{ type: 'play', seat: s, table: [[t('R1a'), 2.5, 3]] }, { type: 'play', seat: s, table: [null] }, { type: 'play', seat: 99 }, { type: 'useHint', seat: s, level: 'mucho' }, { type: 'draw', seat: -1 }, { type: 'draw' }]) {
    assert.doesNotThrow(() => C.validate(g, a));
    assert.notEqual(C.validate(g, a), null);
  }
});
