'use strict';
const test = require('node:test');
const { C, assert } = require('./helpers');
const G = C.GEOMETRY;

test('19 casillas, 54 vértices, 72 aristas y 9 puertos', () => {
  assert.equal(G.tiles.length, 19);
  assert.equal(G.vertices.length, 54);
  assert.equal(G.edges.length, 72);
  assert.equal(G.ports.length, 9);
});

test('vecindad simétrica y grados correctos', () => {
  G.tiles.forEach((t, i) => {
    assert.equal(t.vertices.length, 6);
    t.neighbors.forEach((j) => assert.ok(G.tiles[j].neighbors.includes(i)));
  });
  G.vertices.forEach((v, i) => {
    assert.ok(v.tiles.length >= 1 && v.tiles.length <= 3, 'casillas del vértice ' + i);
    assert.ok(v.vertices.length >= 2 && v.vertices.length <= 3, 'vecinos del vértice ' + i);
    assert.equal(v.vertices.length, v.edges.length);
    v.vertices.forEach((u) => assert.ok(G.vertices[u].vertices.includes(i)));
    v.tiles.forEach((t) => assert.ok(G.tiles[t].vertices.includes(i)));
  });
  G.edges.forEach((e, i) => {
    assert.equal(e.vertices.length, 2);
    assert.notEqual(e.vertices[0], e.vertices[1]);
    e.vertices.forEach((v) => assert.ok(G.vertices[v].edges.includes(i)));
    assert.ok(G.vertices[e.vertices[0]].vertices.includes(e.vertices[1]));
  });
  assert.equal(G.tiles[18].q, 0); assert.equal(G.tiles[18].r, 0); // la central va al final de la espiral
});

test('cada puerto está sobre 2 vértices costeros y no comparten vértices', () => {
  const used = new Set();
  G.ports.forEach((p) => {
    assert.equal(p.vertices.length, 2);
    assert.equal(G.edges[p.edge].tiles.length, 1, 'arista costera');
    p.vertices.forEach((v) => {
      assert.ok(G.vertices[v].tiles.length < 3, 'vértice costero');
      assert.ok(!used.has(v), 'vértice compartido');
      used.add(v);
    });
  });
});
