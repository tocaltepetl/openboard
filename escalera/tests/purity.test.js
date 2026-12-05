'use strict';
// core.js debe ser puro (principios I y III) y no exponer consultas que sirvan de pista (FR-025).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const src = fs.readFileSync(path.join(__dirname, '..', 'core.js'), 'utf8');

test('core.js no usa azar externo, reloj, pantalla, almacenamiento ni red', () => {
  for (const [re, what] of [
    [/Math\.random/, 'Math.random'], [/\bDate\b/, 'Date'], [/\bdocument\b/, 'document'],
    [/\blocalStorage\b/, 'localStorage'], [/\bsessionStorage\b/, 'sessionStorage'], [/\bfetch\b/, 'fetch'],
    [/\bXMLHttpRequest\b/, 'XMLHttpRequest'], [/\bperformance\b/, 'performance'],
  ]) assert.ok(!re.test(src), 'aparece ' + what);
  const win = src.split('\n').filter((l) => /\bwindow\./.test(l));
  assert.deepEqual(win.map((l) => l.trim()), ["if (typeof window !== 'undefined') window.EscaleraCore = api;"], 'window. fuera del export');
});

test('el núcleo se carga en Node y expone su fuente para el Worker', () => {
  const C = require('../core.js');
  assert.equal(typeof C.apply, 'function');
  assert.equal(typeof C.source, 'string');
  const again = new Function('return (' + C.source + ')();')();
  const cfg = { mode: 'solo', seats: [{ name: 'Ana', kind: 'human', aiLevel: null, hintLevel: 'off', mark: 0 }], hands: 1, turnSeconds: null, initialMeld: 30, hintLevel: 'off' };
  assert.deepEqual(again.newGame('K7QW3M', cfg), C.newGame('K7QW3M', cfg));
});

test('la API no tiene consultas de jugadas posibles (FR-025)', () => {
  const C = require('../core.js');
  const banned = /legal|target|canplay|fits|missing|possible|playable|^moves|where/i;
  const bad = Object.keys(C).filter((k) => banned.test(k));
  assert.deepEqual(bad, [], 'funciones que podrían servir de pista: ' + bad.join(', '));
});

test('validate solo devuelve el código de la regla y el índice de la combinación', () => {
  const C = require('../core.js');
  const { custom, soloConfig, ts } = require('./helpers.js');
  const g = custom(soloConfig(), { racks: [ts('R4a A4a M4a R9a R10a R11a N1a N2a N3a A13a A13b M5a M6a M8a')] });
  const e1 = C.validate(g, { type: 'play', seat: 0, table: [ts('R4a A4a M4a')] });
  assert.deepEqual(Object.keys(e1).sort(), ['code', 'points']);
  const e2 = C.validate(g, { type: 'play', seat: 0, table: [ts('R9a R10a')] });
  assert.deepEqual(Object.keys(e2).sort(), ['code', 'combo']);
  const e3 = C.validate(g, { type: 'play', seat: 1, table: [] });
  assert.deepEqual(Object.keys(e3), ['code']);
});
