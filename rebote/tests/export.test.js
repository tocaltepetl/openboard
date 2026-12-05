'use strict';
// FR-014: la exportación 3D se genera en el navegador y produce archivos bien formados.
const test = require('node:test');
const assert = require('node:assert/strict');
const { C } = require('./helpers.js');

const project = () => {
  const rnd = C.seededRandom('IMPR3D');
  const board = C.randomBoard(16, rnd, { mirrors: true });
  return { n: 16, board, robots: C.randomRobots(board, rnd) };
};

test('STL binario: cabecera de 80 bytes, número de triángulos y 50 bytes por triángulo', () => {
  const p = { ...C.DEFAULT_PARAMS, colorMode: 'relief', split: 'full' };
  const files = C.stlFiles(project(), p);
  assert.ok(files.length >= 1);
  for (const f of files.filter((x) => x.name.endsWith('.stl'))) {
    const buf = Buffer.from(f.buffer.buffer || f.buffer);
    const n = buf.readUInt32LE(80);
    assert.ok(n > 0, f.name + ' tiene triángulos');
    assert.equal(buf.length, 84 + 50 * n, f.name);
  }
});

test('modo incrustado: un 3MF por cuadrante y un plan de cambios de filamento', () => {
  const p = { ...C.DEFAULT_PARAMS };
  const pr = project();
  const files = C.stlFiles(pr, p);
  assert.ok(files.filter((f) => f.name.endsWith('.3mf')).length >= 4, files.map((f) => f.name).join(', '));
  assert.doesNotThrow(() => C.colorChangePlan(p, pr));
});

test('el .zip empieza con la firma PK y la macro de FreeCAD es texto de Python', () => {
  const pr = project(), p = { ...C.DEFAULT_PARAMS, colorMode: 'relief' };
  const z = C.zip(C.stlFiles(pr, p).map((f) => ({ name: f.name, data: new Uint8Array(f.buffer.buffer || f.buffer) })));
  const bytes = Buffer.from(z.buffer || z);
  assert.equal(bytes.subarray(0, 2).toString('latin1'), 'PK');
  const macro = C.freecadMacro(pr, p);
  assert.match(macro, /import FreeCAD/);
});
