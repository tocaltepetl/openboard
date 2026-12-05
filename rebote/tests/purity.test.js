'use strict';
// Principios I y III: core.js no toca la pantalla, el almacenamiento ni la red, y su azar sale de una semilla.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const src = fs.readFileSync(path.join(__dirname, '..', 'core.js'), 'utf8');
// La macro de FreeCAD es texto de Python dentro de core.js: no cuenta como código del núcleo.
const js = src.replace(/return `# -\*- coding[\s\S]*?`;/, '')
  .split('\n').filter((l) => !/^\s*(\*|\/\/|\/\*)/.test(l)).join('\n'); // sin comentarios

test('core.js no usa pantalla, almacenamiento ni red', () => {
  for (const [re, what] of [
    [/\bdocument\b/, 'document'], [/\blocalStorage\b/, 'localStorage'], [/\bsessionStorage\b/, 'sessionStorage'],
    [/\bfetch\(/, 'fetch'], [/\bXMLHttpRequest\b/, 'XMLHttpRequest'], [/\bWebSocket\b/, 'WebSocket'],
  ]) assert.ok(!re.test(js), 'aparece ' + what);
  const win = js.split('\n').filter((l) => /\bwindow\./.test(l));
  assert.deepEqual(win, [], 'window. fuera del export');
});

test('core.js no usa azar externo ni reloj', { todo: 'spec 002-alineacion-guias, FR-002' }, () => {
  for (const [re, what] of [[/Math\.random/, 'Math.random'], [/\bDate\b/, 'Date'], [/\bperformance\b/, 'performance']])
    assert.ok(!re.test(js), 'aparece ' + what);
});

test('el núcleo se carga en Node y expone el solucionador como texto para el Worker', () => {
  const C = require('../core.js');
  for (const f of ['slide', 'slidePath', 'solve', 'encodeState', 'decodeState', 'serializeProject', 'deserializeProject'])
    assert.equal(typeof C[f], 'function', f);
  assert.equal(typeof C.solverSource, 'string');
});
