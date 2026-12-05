'use strict';
// Ayudas para armar tableros y posiciones a mano en las pruebas.
const C = require('../core.js');

// Tablero vacío de n×n, sin bloque central (para que no estorbe salvo que la prueba lo pida).
function emptyBoard(n = 8) {
  const b = C.newBoard(n);
  b.blocked.clear();
  return b;
}

// Robots fuera del camino: cada uno en una esquina distinta salvo los que la prueba coloque.
function robotsAt(n, placed = {}) {
  const corners = [[0, 0], [0, n - 1], [n - 1, 0], [n - 1, n - 1], [0, 1]];
  const used = new Set(Object.values(placed).map(([r, c]) => r + ':' + c));
  const out = {};
  let i = 0;
  for (const name of Object.keys(C.ROBOTS)) {
    if (placed[name]) { out[name] = placed[name]; continue; }
    while (used.has(corners[i].join(':'))) i++;
    out[name] = corners[i]; used.add(corners[i].join(':')); i++;
  }
  return out;
}

// Aplica una lista de movimientos [{robot, dir}] y devuelve los robots al final.
function applyMoves(b, robots, moves) {
  const r = JSON.parse(JSON.stringify(robots));
  for (const m of moves) r[m.robot] = C.slide(b, r, m.robot, m.dir);
  return r;
}

// Búsqueda en anchura de referencia: ¿se puede llevar un robot válido a la meta en ≤ depth movimientos?
const DIRS = ['up', 'right', 'down', 'left'];
function reachableWithin(b, robots, goalKey, depth) {
  const t = b.targets[goalKey];
  const ok = (name, p) => p[0] + ':' + p[1] === goalKey && (t.color === 'multicolor' || t.color === name);
  let frontier = [robots];
  const seen = new Set([JSON.stringify(robots)]);
  for (let d = 0; d < depth; d++) {
    const next = [];
    for (const st of frontier) for (const name of Object.keys(st)) for (const dir of DIRS) {
      const to = C.slide(b, st, name, dir);
      if (to[0] === st[name][0] && to[1] === st[name][1]) continue;
      if (ok(name, to)) return true;
      const ns = { ...st, [name]: to }, k = JSON.stringify(ns);
      if (!seen.has(k)) { seen.add(k); next.push(ns); }
    }
    frontier = next;
  }
  return false;
}

module.exports = { C, emptyBoard, robotsAt, applyMoves, reachableWithin };
