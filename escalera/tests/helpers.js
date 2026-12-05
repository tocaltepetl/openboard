'use strict';
// Ayudantes comunes de las pruebas: carga del núcleo, fichas por nombre legible, configuraciones
// estándar y un atajo para aplicar acciones que deben ser válidas.
const assert = require('node:assert/strict');
const C = require('../core.js');

const COLORS = { R: 0, A: 1, M: 2, N: 3 }; // rojo, azul, ámbar, negro
const SEED = 'K7QW3M';

// t("R7a") → id de la ficha 7 roja, copia a; t("J0") / t("J1") → comodines.
function t(name) {
  const m = /^([RAMN])(\d{1,2})([ab]?)$/.exec(name);
  if (/^J[01]$/.test(name)) return 104 + Number(name[1]);
  if (!m) throw new Error('ficha desconocida: ' + name);
  const n = Number(m[2]);
  if (n < 1 || n > 13) throw new Error('número fuera de rango: ' + name);
  return COLORS[m[1]] * 26 + (n - 1) * 2 + (m[3] === 'b' ? 1 : 0);
}
const ts = (s) => (s.trim() ? s.trim().split(/\s+/).map(t) : []);

function seat(name, kind, extra) {
  return Object.assign({ name, kind, aiLevel: null, hintLevel: 'off', mark: 0 }, extra || {});
}
function soloConfig(extra) {
  return Object.assign({ mode: 'solo', seats: [seat('Ana', 'human')], hands: 1, turnSeconds: null, initialMeld: 30, hintLevel: 'off' }, extra || {});
}
function botsConfig(levels, extra) {
  levels = levels || ['easy', 'normal', 'hard'];
  const seats = [seat('Ana', 'human', { mark: 0 })].concat(levels.map((l, i) => seat('Bot ' + (i + 1), 'ai', { aiLevel: l, mark: i + 1 })));
  return Object.assign({ mode: 'bots', seats, hands: 1, turnSeconds: null, initialMeld: 30, hintLevel: 'off' }, extra || {});
}
function localConfig(n, extra) {
  const names = ['Ana', 'Luis', 'Eva', 'Paco'];
  const seats = [];
  for (let i = 0; i < (n || 2); i++) seats.push(seat(names[i], 'human', { mark: i }));
  return Object.assign({ mode: 'local', seats, hands: 1, turnSeconds: null, initialMeld: 30, hintLevel: 'off' }, extra || {});
}
function aiConfig(levels, extra) {
  const seats = levels.map((l, i) => seat('Bot ' + (i + 1), 'ai', { aiLevel: l, mark: i }));
  // Solo bots: se usa el modo local con asientos de IA (las pruebas no pasan por parseConfig).
  return Object.assign({ mode: 'local', seats, hands: 1, turnSeconds: null, initialMeld: 30, hintLevel: 'off' }, extra || {});
}

// Aplica acciones en orden; falla la prueba si alguna da ok:false.
function run(state, ...actions) {
  for (const a of actions) {
    const r = C.apply(state, a);
    assert.ok(r.ok, 'acción rechazada: ' + JSON.stringify(a) + ' → ' + JSON.stringify(r.error));
    state = r.state;
  }
  return state;
}

// Estado armado a mano: mesa, atriles y pozo; el resto de fichas va al final del pozo.
function custom(config, { table = [], racks, pool, turn = 0, melded, seed = SEED } = {}) {
  let g = C.newGame(seed, config);
  g = JSON.parse(JSON.stringify(g));
  const used = new Set();
  table.forEach((c) => c.forEach((x) => used.add(x)));
  racks.forEach((r) => r.forEach((x) => used.add(x)));
  (pool || []).forEach((x) => used.add(x));
  const rest = [];
  for (let i = 0; i < 106; i++) if (!used.has(i)) rest.push(i);
  g.table = table.map((c) => c.slice());
  g.racks = racks.map((r) => r.slice());
  g.pool = (pool || []).concat(pool ? [] : rest);
  g.turn = turn;
  g.melded = melded ? melded.slice() : config.seats.map(() => false);
  return g;
}

// Todas las fichas de un estado (para la invariante de 106).
function allTiles(g) {
  const a = [];
  g.table.forEach((c) => a.push(...c));
  g.racks.forEach((r) => a.push(...r));
  a.push(...g.pool);
  return a.sort((x, y) => x - y);
}

// Juega una mano entera solo con bots; devuelve {state, actions}.
function playBots(seed, config, opts) {
  opts = opts || {};
  let g = C.newGame(seed, config);
  const mem = config.seats.map(() => null);
  const actions = [];
  let guard = 0;
  while (g.phase === 'play' && guard++ < (opts.maxTurns || 2000)) {
    const s = g.turn;
    const v = C.view(g, s);
    const d = C.aiDecide(v, config.seats[s].aiLevel || 'normal', mem[s]);
    mem[s] = d.memory;
    if (opts.check) opts.check(g, d.action);
    const r = C.apply(g, d.action);
    if (!r.ok) throw new Error('jugada de bot rechazada: ' + JSON.stringify(r.error) + ' ' + JSON.stringify(d.action));
    actions.push(d.action);
    g = r.state;
  }
  return { state: g, actions };
}

module.exports = { C, t, ts, SEED, seat, soloConfig, botsConfig, localConfig, aiConfig, run, custom, allTiles, playBots };
