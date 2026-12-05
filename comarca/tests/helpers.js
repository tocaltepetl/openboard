'use strict';
// Ayudantes compartidos por las pruebas del núcleo.
const assert = require('node:assert/strict');
const path = require('node:path');
const C = require(path.join(__dirname, '..', 'core.js'));

const SEED = 'K7PQ3M';
const players = (n, extra) => Array.from({ length: n }, (_, i) => Object.assign({ name: 'J' + (i + 1), color: i, kind: 'human', aiLevel: null }, extra || {}));
const aiPlayers = (n, level) => Array.from({ length: n }, (_, i) => ({ name: 'IA ' + (i + 1), color: i, kind: 'ai', aiLevel: level }));

function game(n, opts) {
  return C.newGame(Object.assign({ seed: SEED, players: players(n || 3), mode: 'local' }, opts || {}));
}
// Tablero fijo conocido (el de la semilla de pruebas).
const BOARD = C.generateBoard(SEED);

// Aplica acciones y falla la prueba si alguna no es válida.
function play(state, ...actions) {
  let s = state;
  for (const a of actions) {
    const r = C.apply(s, a);
    assert.ok(r.ok, 'acción rechazada: ' + JSON.stringify(a) + ' → ' + r.error);
    s = r.state;
  }
  return s;
}
// Completa la colocación inicial con la primera jugada legal de cada paso.
function finishSetup(state) {
  let s = state;
  while (s.phase === 'setup') s = play(s, C.legalActions(s, s.current)[0]);
  return s;
}
// Pone el generador en un valor con el que la próxima tirada suma `sum`.
function rigDice(s, sum) {
  for (let r = 0; r < 1e6; r++) {
    const a = C.next(r), b = C.next(a.rng);
    if (2 + Math.floor(a.value * 6) + Math.floor(b.value * 6) === sum) { s.rng = r; return s; }
  }
  throw new Error('sin tirada');
}
const res = (o) => Object.assign({ wood: 0, brick: 0, ore: 0, wheat: 0, sheep: 0 }, o || {});
// Copia del estado con la mano de un asiento reemplazada (y el banco ajustado).
function withHand(state, seat, hand) {
  const s = C.clone(state);
  for (const r of C.RESOURCES) { s.bank[r] += s.players[seat].hand[r]; s.players[seat].hand[r] = 0; }
  for (const r of C.RESOURCES) { const n = (hand && hand[r]) || 0; s.players[seat].hand[r] = n; s.bank[r] -= n; }
  return s;
}
// Partida automática completa: devuelve {state, actions}.
function simulate(seed, n, level, maxSteps) {
  const lv = (i) => (Array.isArray(level) ? level[i % level.length] : level);
  const ps = Array.from({ length: n }, (_, i) => ({ name: 'IA ' + (i + 1), color: i, kind: 'ai', aiLevel: lv(i) }));
  let s = C.newGame({ seed, players: ps, mode: 'ai' });
  const actions = [];
  let k = 0, lastTurn = -1;
  for (let step = 0; s.phase !== 'ended' && step < (maxSteps || 6000); step++) {
    const who = C.actor(s);
    if (s.turn !== lastTurn) { k = 0; lastTurn = s.turn; }
    const a = C.aiDecide(C.view(s, who), who, s.players[who].aiLevel, C.aiSeed(seed, s.turn, who, k++));
    const r = C.apply(s, a);
    if (!r.ok) return { state: s, actions, error: r.error, action: a };
    s = r.state;
    actions.push(a);
  }
  return { state: s, actions };
}
// Semillas deterministas para las pruebas masivas.
function seeds(count, salt) {
  let x = C.fnv1a('semillas/' + (salt || ''));
  const rand = () => { const n = C.next(x); x = n.rng; return Math.floor(n.value * 4294967296); };
  return Array.from({ length: count }, () => C.newSeed(rand));
}
function sumRes(r) { return C.RESOURCES.reduce((a, k) => a + (r[k] || 0), 0); }
// Invariante: banco + manos = 19 por recurso.
function checkBank(s) {
  for (const r of C.RESOURCES) assert.equal(s.bank[r] + s.players.reduce((a, p) => a + p.hand[r], 0), 19, 'banco de ' + r);
}

module.exports = { C, SEED, BOARD, players, aiPlayers, game, play, finishSetup, rigDice, res, withHand, simulate, seeds, sumRes, checkBank, assert };

// Partida ya en la fase principal (tras tirar) para probar reglas sueltas sobre un tablero vacío.
function mainState(n, phase) {
  const s = game(n || 3);
  s.phase = phase || 'main';
  s.setup = null;
  s.rolled = s.phase === 'main';
  s.turn = 1;
  return s;
}
// Coloca construcciones directamente (sin reglas) y ajusta las piezas.
function put(s, seat, what, at) {
  const p = s.players[seat];
  if (what === 'road') { s.roads[at] = seat; p.pieces.roads--; }
  else if (what === 'settlement') { s.buildings[at] = { owner: seat, kind: 'settlement' }; p.pieces.settlements--; }
  else if (what === 'city') { s.buildings[at] = { owner: seat, kind: 'city' }; p.pieces.cities--; }
  return s;
}
// Camino simple de `len` aristas que empieza en el vértice v0.
function simplePath(v0, len, avoid) {
  const G = C.GEOMETRY;
  const vs = [v0], es = [];
  const bad = (v) => !!avoid && avoid.has(v);
  function dfs(v) {
    if (es.length === len) return true;
    for (const e of G.vertices[v].edges) {
      const ev = G.edges[e].vertices, o = ev[0] === v ? ev[1] : ev[0];
      if (vs.includes(o) || bad(o)) continue;
      vs.push(o); es.push(e);
      if (dfs(o)) return true;
      vs.pop(); es.pop();
    }
    return false;
  }
  if (!dfs(v0)) throw new Error('sin camino');
  return { vertices: vs, edges: es };
}
const edgeBetween = (a, b) => C.GEOMETRY.vertices[a].edges.find((e) => C.GEOMETRY.edges[e].vertices.includes(b));
module.exports.mainState = mainState;
module.exports.put = put;
module.exports.simplePath = simplePath;
module.exports.edgeBetween = edgeBetween;
