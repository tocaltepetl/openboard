'use strict';
// core.js debe ser puro (principios I y III).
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
  assert.deepEqual(win.map((l) => l.trim()), ["if (typeof window !== 'undefined') window.ComarcaCore = api;"], 'window. fuera del export');
});

test('el núcleo se carga en Node y expone su fuente para el Worker', () => {
  const C = require('../core.js');
  assert.equal(typeof C.apply, 'function');
  assert.equal(typeof C.source, 'string');
  const again = new Function('return (' + C.source + ')();')();
  assert.deepEqual(again.generateBoard('K7PQ3M'), C.generateBoard('K7PQ3M'));
});
