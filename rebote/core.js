/* Núcleo de Rebote: robots que deslizan hasta chocar y taller de tableros.
 * Modelo (tablero de 4 paneles y robots), espejos diagonales, código para compartir,
 * geometría 3D, exportación STL y macro de FreeCAD.
 * Sin dependencias: funciona en el navegador (window.RRCore) y en Node (module.exports).
 */
(function (root) {
  'use strict';

  const COLORS = {
    rojo: { hex: '#e0393e', rgb: [0.88, 0.22, 0.24] },
    verde: { hex: '#2fa84f', rgb: [0.18, 0.66, 0.31] },
    azul: { hex: '#2d6fd8', rgb: [0.18, 0.44, 0.85] },
    amarillo: { hex: '#f2c230', rgb: [0.95, 0.76, 0.19] },
    multicolor: { hex: '#9b59b6', rgb: [0.61, 0.35, 0.71] },
  };
  const SHAPES = ['circulo', 'triangulo', 'cuadrado', 'hexagono', 'estrella', 'vortice'];
  const ROBOTS = {
    rojo: { hex: '#e0393e' }, verde: { hex: '#2fa84f' }, azul: { hex: '#2d6fd8' },
    amarillo: { hex: '#f2c230' }, plata: { hex: '#9aa3ad' },
  };

  const DEFAULT_PARAMS = {
    cell: 20,        // tamaño de casilla (mm)
    baseT: 3,        // grosor de la base (mm)
    groove: 0.6,     // profundidad de las ranuras de la cuadrícula (mm)
    gap: 0.8,        // ancho de las ranuras (mm)
    wallT: 2,        // grosor de muro (mm)
    wallH: 0.4,      // altura de muro sobre la superficie (mm): 2 capas de 0.2
    blockH: 0.4,     // altura de las casillas bloqueadas (mm): 2 capas de 0.2
    targetH: 0.6,    // relieve / profundidad de los objetivos (mm)
    targetSize: 0.6, // diámetro del objetivo como fracción de la casilla
    split: 'quad',   // 'full' | 'quad'
    separateTargets: false,
    engrave: true,   // sólo FreeCAD: objetivos grabados (con incrustación de color)
    joints: true,    // uniones de cola de milano entre cuadrantes
    labels: true,    // etiqueta A1…B4 hundida en la casilla central de cada panel (deja ver el color de la base)
    colorMode: 'inlay', // 'inlay': todos los colores incrustados a ras en las capas de arriba (un filamento por pieza);
                        // 'inserts': insertos a presión; 'relief': un color
    colorLayers: 1,  // incrustado: capas de la superficie donde conviven los colores
    gridColor: true, // incrustado: líneas de la cuadrícula de otro color
    inserts: true,   // (antiguo) objetivos y espejos como insertos a presión; ahora lo decide colorMode
    insertDepth: 1.2, // profundidad del hueco desde la superficie (mm)
    insertClear: 0.15, // holgura del encaje por lado (mm)
    layerH: 0.2,     // altura de capa en el slicer (mm), para calcular los cambios de color
    firstLayerH: 0.2, // altura de la primera capa (mm)
    paramsRev: 5,    // versión de los valores por defecto (para migrar lo guardado en el navegador)
    jointDepth: 7,   // largo de la pestaña (mm)
    jointWidth: 12,  // ancho de la pestaña en la raíz (mm)
    jointClear: 0.2, // holgura lateral (mm)
    frameW: 6,       // ancho del marco exterior (mm), donde van las marcas de filas y columnas
    frameMarks: true, // marcas en el marco: punto en las filas/columnas pares, raya en las impares
    jointClearZ: 0.2, // holgura vertical: cuánto más baja es la pestaña que la hembra (mm)
    robotDiam: 15.5, // diámetro de la peana del robot (mm)
    robotH: 25,      // altura del robot (mm)
  };

  // Orden de los cuadrantes: 0 sup-izq, 1 sup-der, 2 inf-izq, 3 inf-der
  const QUADS = [
    { id: 'Q1_sup_izq', qr: 0, qc: 0 },
    { id: 'Q2_sup_der', qr: 0, qc: 1 },
    { id: 'Q3_inf_izq', qr: 1, qc: 0 },
    { id: 'Q4_inf_der', qr: 1, qc: 1 },
  ];
  const MIRROR_COLORS = ['rojo', 'verde', 'azul', 'amarillo'];

  const evenSize = (n) => { n = Math.max(4, Math.min(32, Math.round(+n || 16))); return n % 2 ? n + 1 : n; };

  // Azar repetible: la misma semilla (texto) da siempre la misma secuencia (FNV-1a + mulberry32).
  function seededRandom(seed) {
    let a = 2166136261;
    for (const ch of String(seed)) a = Math.imul(a ^ ch.codePointAt(0), 16777619);
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------- Tablero ----------
  // mirrors: { 'r:c': { color, dir: '/' | '\\' } } — espejos diagonales (variante)
  function newBoard(n) {
    const b = { n, walls: new Set(), targets: {}, blocked: new Set(), mirrors: {} };
    resetCenter(b);
    return b;
  }

  function resetCenter(b) {
    b.blocked.clear();
    const n = b.n, lo = Math.floor((n - 1) / 2), hi = Math.floor(n / 2);
    for (let r = lo; r <= hi; r++) for (let c = lo; c <= hi; c++) b.blocked.add(`${r}:${c}`);
  }

  const hKey = (r, c) => `h:${r}:${c}`; // borde superior de la casilla (r,c)
  const vKey = (r, c) => `v:${r}:${c}`; // borde izquierdo de la casilla (r,c)
  const parseEdge = (k) => { const [t, r, c] = k.split(':'); return [t, +r, +c]; };
  const parseCell = (k) => k.split(':').map(Number);

  function isOuter(b, key) {
    const [t, r, c] = parseEdge(key);
    return t === 'h' ? (r === 0 || r === b.n) : (c === 0 || c === b.n);
  }
  function hasWall(b, key) { return isOuter(b, key) || b.walls.has(key); }

  function allWallEdges(b) {
    const out = [], N = b.n;
    for (let r = 0; r <= N; r++) for (let c = 0; c < N; c++)
      if (r === 0 || r === N || b.walls.has(hKey(r, c))) out.push(['h', r, c]);
    for (let r = 0; r < N; r++) for (let c = 0; c <= N; c++)
      if (c === 0 || c === N || b.walls.has(vKey(r, c))) out.push(['v', r, c]);
    return out;
  }

  function clampToSize(b) {
    const N = b.n;
    for (const k of [...b.walls]) {
      const [t, r, c] = parseEdge(k);
      const ok = t === 'h' ? (r > 0 && r < N && c >= 0 && c < N) : (c > 0 && c < N && r >= 0 && r < N);
      if (!ok) b.walls.delete(k);
    }
    const inCell = (k) => { const [r, c] = parseCell(k); return r >= 0 && c >= 0 && r < N && c < N; };
    for (const k of Object.keys(b.targets)) if (!inCell(k)) delete b.targets[k];
    for (const k of [...b.blocked]) if (!inCell(k)) b.blocked.delete(k);
    b.mirrors = b.mirrors || {};
    for (const k of Object.keys(b.mirrors)) if (!inCell(k)) delete b.mirrors[k];
  }

  const serializeBoard = (b) => ({ walls: [...b.walls], targets: b.targets, blocked: [...b.blocked], mirrors: b.mirrors });
  function deserializeBoard(n, o) {
    o = o || {};
    const b = { n, walls: new Set(o.walls || []), targets: {}, blocked: new Set(o.blocked || []), mirrors: {} };
    for (const [k, t] of Object.entries(o.targets || {}))
      if (COLORS[t.color] && SHAPES.includes(t.shape)) b.targets[k] = { color: t.color, shape: t.shape };
    for (const [k, m] of Object.entries(o.mirrors || {}))
      if (MIRROR_COLORS.includes(m.color) && (m.dir === '/' || m.dir === '\\')) b.mirrors[k] = { color: m.color, dir: m.dir };
    if (!o.blocked) resetCenter(b);
    clampToSize(b);
    return b;
  }

  // ---------- Código para compartir: tablero, robots y partida en un texto corto ----------
  // «rr1.» + bits en base64url. Los objetivos van en el orden de la baraja; i es el objetivo en curso.
  // Sin baraja (no hay partida) i vale NO_GAME y al decodificar sale i: null.
  const CODE_PREFIX = 'rr1.', NO_GAME = 2047;
  function encodeState({ board: b, robots, deck, i = 0 }) {
    const bits = [], put = (v, w) => { for (let k = w - 1; k >= 0; k--) bits.push((v >> k) & 1); };
    const N = b.n, cb = Math.ceil(Math.log2(N + 1));
    const cell = (k) => { const [r, c] = parseCell(k); put(r, cb); put(c, cb); };
    put(N / 2, 5);
    const center = newBoard(N).blocked;
    const sameCenter = b.blocked.size === center.size && [...b.blocked].every((k) => center.has(k));
    put(sameCenter ? 1 : 0, 1);
    if (!sameCenter) { put(b.blocked.size, 11); b.blocked.forEach(cell); }
    const walls = [...b.walls].filter((k) => !isOuter(b, k));
    put(walls.length, 11);
    for (const k of walls) { const [t, r, c] = parseEdge(k); put(t === 'v' ? 1 : 0, 1); put(r, cb); put(c, cb); }
    const keys = Object.keys(b.targets), order = [...new Set([...(deck || []).filter((k) => b.targets[k]), ...keys.sort()])];
    put(order.length, 11);
    for (const k of order) { const t = b.targets[k]; cell(k); put(Object.keys(COLORS).indexOf(t.color), 3); put(SHAPES.indexOf(t.shape), 3); }
    put(deck ? Math.max(0, Math.min(NO_GAME - 1, i | 0)) : NO_GAME, 11);
    const mirrors = Object.entries(b.mirrors || {});
    put(mirrors.length, 11);
    for (const [k, m] of mirrors) { cell(k); put(MIRROR_COLORS.indexOf(m.color), 2); put(m.dir === '/' ? 0 : 1, 1); }
    for (const name of Object.keys(ROBOTS)) {
      const p = robots && robots[name];
      put(p ? 1 : 0, 1); if (p) { put(p[0], cb); put(p[1], cb); }
    }
    let bin = '';
    for (let k = 0; k < bits.length; k += 8) { let v = 0; for (let j = 0; j < 8; j++) v = (v << 1) | (bits[k + j] || 0); bin += String.fromCharCode(v); }
    const b64 = typeof btoa === 'function' ? btoa(bin) : Buffer.from(bin, 'binary').toString('base64');
    return CODE_PREFIX + b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  // Devuelve { board, robots, deck, i } o null si el texto no es un código válido.
  function decodeState(text) {
    text = String(text || '').trim();
    if (!text.startsWith(CODE_PREFIX)) return null;
    try {
      const b64 = text.slice(CODE_PREFIX.length).replace(/-/g, '+').replace(/_/g, '/');
      const bin = typeof atob === 'function' ? atob(b64) : Buffer.from(b64, 'base64').toString('binary');
      let pos = 0;
      const total = bin.length * 8;
      const get = (w) => {
        if (pos + w > total) throw new Error('código incompleto');
        let v = 0;
        for (let k = 0; k < w; k++, pos++) v = (v << 1) | ((bin.charCodeAt(pos >> 3) >> (7 - (pos & 7))) & 1);
        return v;
      };
      const N = evenSize(get(5) * 2), cb = Math.ceil(Math.log2(N + 1));
      const cell = () => `${get(cb)}:${get(cb)}`;
      const o = { walls: [], targets: {}, mirrors: {} };
      if (!get(1)) { o.blocked = []; for (let k = get(11); k > 0; k--) o.blocked.push(cell()); }
      for (let k = get(11); k > 0; k--) { const t = get(1) ? 'v' : 'h'; o.walls.push(`${t}:${get(cb)}:${get(cb)}`); }
      const deck = [];
      for (let k = get(11); k > 0; k--) {
        const key = cell(), color = Object.keys(COLORS)[get(3)], shape = SHAPES[get(3)];
        if (!o.targets[key]) deck.push(key);
        o.targets[key] = { color, shape };
      }
      const i = get(11);
      for (let k = get(11); k > 0; k--) { const key = cell(); o.mirrors[key] = { color: MIRROR_COLORS[get(2)], dir: get(1) ? '\\' : '/' }; }
      const board = deserializeBoard(N, o);
      let robots = {};
      for (const name of Object.keys(ROBOTS)) if (get(1)) { const r = get(cb), c = get(cb); if (r < N && c < N) robots[name] = [r, c]; }
      if (Object.keys(robots).length !== Object.keys(ROBOTS).length) robots = randomRobots(board, seededRandom(text));
      const d = deck.filter((k) => board.targets[k]);
      return { board, robots, deck: d, i: i === NO_GAME ? null : Math.min(i, Math.max(0, d.length - 1)) };
    } catch { return null; }
  }

  const inQuad = (N, qi, r, c) => {
    const h = Math.floor(N / 2), q = QUADS[qi];
    return r >= 0 && c >= 0 && r < N && c < N && (r >= h) === !!q.qr && (c >= h) === !!q.qc;
  };

  function wallCenter(b) {
    for (const k of b.blocked) { // muros alrededor del bloque central
      const [r, c] = parseCell(k);
      if (!b.blocked.has(`${r - 1}:${c}`)) b.walls.add(hKey(r, c));
      if (!b.blocked.has(`${r + 1}:${c}`)) b.walls.add(hKey(r + 1, c));
      if (!b.blocked.has(`${r}:${c - 1}`)) b.walls.add(vKey(r, c));
      if (!b.blocked.has(`${r}:${c + 1}`)) b.walls.add(vKey(r, c + 1));
    }
  }

  // ---------- Generador aleatorio ----------
  // Todo el azar llega de fuera como `rnd` (p. ej. seededRandom(semilla)): el núcleo no tiene azar propio.
  const needRnd = (rnd, who) => { if (typeof rnd !== 'function') throw new TypeError(who + ' necesita un generador rnd (seededRandom)'); };
  function randomBoard(n, rnd, opts = {}) {
    needRnd(rnd, 'randomBoard');
    const b = newBoard(n);
    const N = n, h = Math.floor(N / 2);
    const ri = (a, z) => a + Math.floor(rnd() * (z - a + 1));
    const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const colors = ['rojo', 'verde', 'azul', 'amarillo'];
    const shapes = ['circulo', 'triangulo', 'cuadrado', 'hexagono'];
    const cperm = shuffle(colors.slice()), sperm = shuffle(shapes.slice());
    const vortexQ = ri(0, 3);
    const taken = [];
    const bad = (r, c) => {
      for (const k of b.blocked) { const [br, bc] = parseCell(k); if (Math.abs(br - r) <= 1 && Math.abs(bc - c) <= 1) return true; }
      return taken.some(([tr, tc]) => Math.abs(tr - r) <= 1 && Math.abs(tc - c) <= 1);
    };
    QUADS.forEach(({ qr, qc }, qi) => {
      const r0 = qr ? h : 0, r1 = qr ? N - 1 : h - 1, c0 = qc ? h : 0, c1 = qc ? N - 1 : h - 1;
      const list = [];
      for (let i = 0; i < 4; i++) list.push({ color: cperm[(i + qi) % 4], shape: sperm[(i + 2 * qi) % 4] });
      if (qi === vortexQ) list.push({ color: 'multicolor', shape: 'vortice' });
      for (const t of list) {
        for (let tries = 0; tries < 200; tries++) {
          const r = ri(r0 + 1, r1 - 1), c = ri(c0 + 1, c1 - 1);
          if (bad(r, c)) continue;
          taken.push([r, c]);
          b.targets[`${r}:${c}`] = t;
          const corner = ri(0, 3);
          b.walls.add(corner < 2 ? hKey(r, c) : hKey(r + 1, c));
          b.walls.add(corner % 2 === 0 ? vKey(r, c) : vKey(r, c + 1));
          break;
        }
      }
      if (h >= 4) { // un muro perpendicular a cada borde exterior del cuadrante
        b.walls.add(vKey(qr ? N - 1 : 0, ri(c0 + 2, c1 - 1)));
        b.walls.add(hKey(ri(r0 + 2, r1 - 1), qc ? N - 1 : 0));
      }
    });
    if (opts.mirrors) { // dos espejos por cuadrante, lejos de objetivos y del centro
      QUADS.forEach(({ qr, qc }) => {
        const r0 = qr ? h : 0, r1 = qr ? N - 1 : h - 1, c0 = qc ? h : 0, c1 = qc ? N - 1 : h - 1;
        for (let i = 0, tries = 0; i < 2 && tries < 300; tries++) {
          const r = ri(r0 + 1, r1 - 1), c = ri(c0 + 1, c1 - 1);
          if (bad(r, c)) continue;
          taken.push([r, c]);
          b.mirrors[`${r}:${c}`] = { color: MIRROR_COLORS[ri(0, 3)], dir: rnd() < 0.5 ? '/' : '\\' };
          i++;
        }
      });
    }
    wallCenter(b);
    clampToSize(b);
    return b;
  }

  // ---------- Tablero clásico: cuatro paneles fijos que se acomodan de 6 maneras ----------
  // Cada panel está escrito como si fuera el de arriba a la izquierda: [casilla, muros, color, forma]. Los muros
  // son t (arriba), r (derecha), b (abajo) y l (izquierda) de esa casilla; sin color, es un muro suelto del borde.
  const CLASSIC_N = 16;
  const CLASSIC_PANELS = [
    [ // A
      ['0:5', 'l'],
      ['6:0', 't'],
      ['1:6', 'rb', 'amarillo', 'hexagono'],
      ['2:1', 'tl', 'verde', 'triangulo'],
      ['5:6', 'tr', 'azul', 'cuadrado'],
      ['6:3', 'bl', 'rojo', 'circulo'],
    ],
    [ // B
      ['4:0', 'b'],
      ['0:5', 'l'],
      ['6:1', 'rb', 'verde', 'hexagono'],
      ['1:2', 'tl', 'amarillo', 'circulo'],
      ['5:4', 'tr', 'rojo', 'cuadrado'],
      ['3:6', 'bl', 'azul', 'triangulo'],
    ],
    [ // C
      ['5:0', 'b'],
      ['0:3', 'r'],
      ['5:7', 'tl', 'amarillo', 'cuadrado'],
      ['4:2', 'rb', 'azul', 'hexagono'],
      ['2:6', 'tr', 'verde', 'circulo'],
      ['1:1', 'bl', 'rojo', 'triangulo'],
    ],
    [ // D
      ['0:4', 'r'],
      ['5:0', 't'],
      ['4:6', 'tl', 'amarillo', 'triangulo'],
      ['6:5', 'tr', 'azul', 'circulo'],
      ['7:3', 'rb', 'multicolor', 'vortice'],
      ['1:2', 'rb', 'rojo', 'hexagono'],
      ['3:1', 'bl', 'verde', 'cuadrado'],
    ],
  ];
  // Acomodos en el sentido del reloj desde arriba a la izquierda. El panel 0 se queda fijo: los otros 18 órdenes
  // son estos mismos tableros girados.
  const CLASSIC_ORDERS = [[0, 1, 2, 3], [0, 1, 3, 2], [0, 2, 1, 3], [0, 2, 3, 1], [0, 3, 1, 2], [0, 3, 2, 1]];
  function classicBoard(order) {
    const b = newBoard(CLASSIC_N), N = CLASSIC_N;
    order.forEach((panel, turns) => { // al pasar al lugar siguiente, el panel gira 90° para seguir viendo al centro
      for (const [cell, sides, color, shape] of CLASSIC_PANELS[panel]) {
        let [r, c] = parseCell(cell);
        for (let k = 0; k < turns; k++) [r, c] = [c, N - 1 - r];
        if (color) b.targets[`${r}:${c}`] = { color, shape };
        for (const s of sides) {
          const side = ('trbl'.indexOf(s) + turns) % 4;
          b.walls.add([hKey(r, c), vKey(r, c + 1), hKey(r + 1, c), vKey(r, c)][side]);
        }
      }
    });
    wallCenter(b);
    return b;
  }
  // Las semillas «C-…» son del tablero clásico: de ellas salen el acomodo, los robots y el orden de los objetivos.
  const CLASSIC_PREFIX = 'C-';
  const isClassicSeed = (seed) => String(seed ?? '').startsWith(CLASSIC_PREFIX);
  // Tablero y robots de una semilla. El clásico es siempre de 16×16 y sin espejos.
  function projectFromSeed(seed, { n = 16, mirrors = false } = {}) {
    const rnd = seededRandom(seed);
    const board = isClassicSeed(seed) ? classicBoard(CLASSIC_ORDERS[Math.floor(rnd() * CLASSIC_ORDERS.length)]) : randomBoard(evenSize(n), rnd, { mirrors });
    return { n: board.n, board, robots: randomRobots(board, rnd) };
  }

  // ---------- Proyecto: tablero y robots ----------
  function newProject(n, rnd) {
    n = evenSize(n);
    const board = randomBoard(n, rnd);
    return { n, board, robots: randomRobots(board, rnd) };
  }

  function serializeProject(pr) {
    return { version: 3, n: pr.n, board: serializeBoard(pr.board), robots: pr.robots };
  }

  // Abre también lo guardado antes: la versión 2 tenía dos juegos (A y B) y se queda con el A;
  // la 1 era el tablero suelto. Si faltan robots se colocan con `rnd` (o con una semilla fija).
  function deserializeProject(o, rnd) {
    if (!o || typeof o !== 'object') throw new Error('archivo vacío');
    const n = evenSize(o.n);
    const pr = { n, board: deserializeBoard(n, o.version === 3 ? o.board : o.version === 2 ? o.A : o), robots: {} };
    if (o.version >= 2) for (const name of Object.keys(ROBOTS)) {
      const p = o.robots && o.robots[name];
      if (Array.isArray(p) && p[0] >= 0 && p[1] >= 0 && p[0] < n && p[1] < n) pr.robots[name] = [p[0] | 0, p[1] | 0];
    }
    if (Object.keys(pr.robots).length !== Object.keys(ROBOTS).length) pr.robots = randomRobots(pr.board, rnd || seededRandom('robots/' + n));
    return pr;
  }

  function setSize(pr, n, rnd) {
    n = evenSize(n);
    pr.board.n = n; clampToSize(pr.board); resetCenter(pr.board);
    pr.n = n;
    pr.robots = randomRobots(pr.board, rnd);
  }

  function randomRobots(b, rnd) {
    needRnd(rnd, 'randomRobots');
    const out = {}, used = new Set();
    for (const name of Object.keys(ROBOTS)) {
      for (let tries = 0; tries < 500; tries++) {
        const r = Math.floor(rnd() * b.n), c = Math.floor(rnd() * b.n), k = `${r}:${c}`;
        if (used.has(k) || b.blocked.has(k) || b.targets[k] || (b.mirrors && b.mirrors[k])) continue;
        used.add(k); out[name] = [r, c]; break;
      }
    }
    return out;
  }

  // Desvío de un espejo: '/' va de abajo-izquierda a arriba-derecha (en pantalla).
  const DEFLECT = {
    '/': { right: 'up', up: 'right', left: 'down', down: 'left' },
    '\\': { right: 'down', down: 'right', left: 'up', up: 'left' },
  };

  // Desliza un robot hasta chocar con un muro, una casilla bloqueada u otro robot.
  // Los espejos de otro color lo desvían 90°; los de su mismo color los atraviesa.
  function slide(b, robots, name, dir) { const p = slidePath(b, robots, name, dir); return p[p.length - 1]; }

  // Casillas que recorre el robot, desde la de salida hasta la de llegada (incluye los giros en espejos).
  function slidePath(b, robots, name, dir) {
    let [r, c] = robots[name];
    const path = [[r, c]];
    const occ = new Set(Object.entries(robots).filter(([k]) => k !== name).map(([, p]) => `${p[0]}:${p[1]}`));
    const mirrors = b.mirrors || {}, seen = new Set();
    for (;;) {
      let nr = r, nc = c, edge;
      if (dir === 'up') { nr = r - 1; edge = hKey(r, c); }
      else if (dir === 'down') { nr = r + 1; edge = hKey(r + 1, c); }
      else if (dir === 'left') { nc = c - 1; edge = vKey(r, c); }
      else { nc = c + 1; edge = vKey(r, c + 1); }
      if (hasWall(b, edge) || b.blocked.has(`${nr}:${nc}`) || occ.has(`${nr}:${nc}`)) break;
      r = nr; c = nc;
      path.push([r, c]);
      const m = mirrors[`${r}:${c}`];
      if (m && m.color !== name) dir = DEFLECT[m.dir][dir];
      const state = `${r}:${c}:${dir}`;
      if (seen.has(state)) break; // bucle entre espejos
      seen.add(state);
    }
    return path;
  }

  // ---------- Solucionador ----------
  // Núcleo autocontenido (no usa nada de fuera) para poder ejecutarlo también en un Web Worker:
  // se convierte a texto con toString().
  // Direcciones: 0 arriba, 1 derecha, 2 abajo, 3 izquierda.
  function solverKernel() {
    const DEF = [[1, 0, 3, 2], [3, 2, 1, 0]]; // espejo '/' y '\'
    // spec: { n, open: bits por casilla (dirección libre), mirrors: -1 o colorIdx*2+diag,
    //         robots: [casilla de cada robot], goal: casilla, who: robot que debe llegar (-1 = cualquiera),
    //         maxDepth, maxNodes }
    function solve(spec) {
      const { n, open, mirrors, goal, who } = spec, R = spec.robots.length, NN = n * n;
      const maxDepth = spec.maxDepth || 12, maxNodes = spec.maxNodes || 3e6;
      const step = [-n, 1, n, -1], pos = Int32Array.from(spec.robots), guard = 4 * NN + 4;
      function slide(ri, d) {
        let c = pos[ri], k = 0;
        for (;;) {
          if (!((open[c] >> d) & 1)) break;
          const nc = c + step[d];
          let hit = false;
          for (let j = 0; j < R; j++) if (j !== ri && pos[j] === nc) { hit = true; break; }
          if (hit) break;
          c = nc;
          const m = mirrors[c];
          if (m >= 0 && (m >> 1) !== ri) d = DEF[m & 1][d];
          if (++k > guard) break; // bucle entre espejos
        }
        return c;
      }
      // Cota inferior por robot: movimientos mínimos hasta la meta suponiendo que puede pararse en cualquier
      // casilla de su trayectoria (otros robots podrían servirle de tope). Nunca sobreestima.
      function lowerBound(ri) {
        const rev = Array.from({ length: NN }, () => []);
        for (let s = 0; s < NN; s++) for (let d0 = 0; d0 < 4; d0++) {
          let c = s, d = d0, k = 0;
          const seen = new Set();
          for (;;) {
            if (!((open[c] >> d) & 1)) break;
            c += step[d];
            const m = mirrors[c];
            if (m >= 0 && (m >> 1) !== ri) d = DEF[m & 1][d];
            if (c !== s && !seen.has(c)) { seen.add(c); rev[c].push(s); }
            if (++k > guard) break;
          }
        }
        const h = new Uint8Array(NN).fill(255), q = [goal];
        h[goal] = 0;
        for (let i = 0; i < q.length; i++) for (const s of rev[q[i]]) if (h[s] === 255) { h[s] = h[q[i]] + 1; q.push(s); }
        return h;
      }
      const cand = who >= 0 ? [who] : Array.from({ length: R }, (_, i) => i);
      const hs = [];
      for (const ri of cand) hs[ri] = lowerBound(ri);
      const hOf = () => { let m = 255; for (const ri of cand) { const v = hs[ri][pos[ri]]; if (v < m) m = v; } return m; };
      const h0 = hOf();
      if (h0 === 255) return { status: 'impossible', nodes: 0 };
      const order = [...cand, ...Array.from({ length: R }, (_, i) => i).filter((i) => !cand.includes(i))];
      const key = () => { let k = 0; for (let i = 0; i < R; i++) k = k * NN + pos[i]; return k; };
      const tt = new Map(), path = [];
      let nodes = 0, limit = 0, aborted = false;
      function dfs(g) {
        for (const ri of order) for (let d = 0; d < 4; d++) {
          const old = pos[ri], np = slide(ri, d);
          if (np === old) continue;
          if (++nodes > maxNodes) { aborted = true; return false; }
          pos[ri] = np; path.push([ri, d]);
          if (np === goal && (who < 0 || who === ri)) return true;
          const rem = limit - g - 1;
          if (rem > 0 && hOf() <= rem) {
            const k = key(), seen = tt.get(k);
            if (seen === undefined || seen < rem) {
              tt.set(k, rem);
              if (dfs(g + 1)) return true;
              if (aborted) return false;
            }
          }
          pos[ri] = old; path.pop();
        }
        return false;
      }
      for (limit = Math.max(1, h0); limit <= maxDepth; limit++) {
        if (dfs(0)) return { status: 'solved', moves: path.slice(), nodes };
        if (aborted) return { status: 'timeout', depth: limit - 1, nodes };
      }
      return { status: 'none', depth: maxDepth, nodes };
    }
    return { solve };
  }
  const SOLVER = solverKernel();
  const DIRS = ['up', 'right', 'down', 'left'];

  // Prepara la búsqueda para un tablero, unas posiciones de robots y un objetivo.
  function solverSpec(b, robots, goalKey, opts = {}) {
    const N = b.n, names = Object.keys(ROBOTS), open = new Uint8Array(N * N), mirrors = new Int8Array(N * N).fill(-1);
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const free = (edge, nr, nc) => !hasWall(b, edge) && !b.blocked.has(`${nr}:${nc}`);
      let bits = 0;
      if (free(hKey(r, c), r - 1, c)) bits |= 1;
      if (free(vKey(r, c + 1), r, c + 1)) bits |= 2;
      if (free(hKey(r + 1, c), r + 1, c)) bits |= 4;
      if (free(vKey(r, c), r, c - 1)) bits |= 8;
      open[r * N + c] = bits;
      const m = (b.mirrors || {})[`${r}:${c}`];
      if (m) mirrors[r * N + c] = names.indexOf(m.color) * 2 + (m.dir === '/' ? 0 : 1);
    }
    const [gr, gc] = parseCell(goalKey), t = b.targets[goalKey];
    const who = !t || t.color === 'multicolor' ? -1 : names.indexOf(t.color);
    return { n: N, open, mirrors, robots: names.map((k) => robots[k][0] * N + robots[k][1]), goal: gr * N + gc, who,
      maxDepth: opts.maxDepth || 12, maxNodes: opts.maxNodes || 3e6 };
  }
  // Convierte el resultado a nombres: moves = [{robot, dir}].
  function solverResult(res) {
    const names = Object.keys(ROBOTS);
    return res.moves ? { ...res, moves: res.moves.map(([ri, d]) => ({ robot: names[ri], dir: DIRS[d] })) } : res;
  }
  function solve(b, robots, goalKey, opts) { return solverResult(SOLVER.solve(solverSpec(b, robots, goalKey, opts))); }
  const solverSource = `(${solverKernel.toString()})()`;

  // ---------- Formas ----------
  function ring(count, radii, start) {
    const pts = [];
    for (let i = 0; i < count; i++) {
      const a = (start + (360 * i) / count) * Math.PI / 180, r = radii[i % radii.length];
      pts.push([r * Math.cos(a), r * Math.sin(a)]);
    }
    return pts;
  }
  // Puntos unitarios (y hacia arriba), antihorario, con forma de estrella respecto al origen.
  function shapeUnit(shape) {
    switch (shape) {
      case 'circulo': return ring(40, [0.9], 0);
      case 'triangulo': return ring(3, [1.05], 90).map(([x, y]) => [x, y - 0.12]);
      case 'cuadrado': return ring(4, [0.92], 45);
      case 'hexagono': return ring(6, [0.95], 0);
      case 'estrella': return ring(10, [1, 0.45], 90);
      case 'vortice': return ring(16, [1, 0.5], 90);
      default: return ring(32, [0.9], 0);
    }
  }

  // ---------- Geometría del tablero ----------
  // Altura del fondo de los huecos de los insertos (respeta la capa de las colas de milano).
  function insertFloor(p) {
    const top = p.baseT + Math.max(0, p.groove);
    const min = (p.joints ? jointLayer(p) : 0) + 0.4;
    return Math.min(top - 0.2, Math.max(min, top - p.insertDepth));
  }

  // ---------- Modo incrustado: todos los colores en la misma capa ----------
  // La placa es del filamento de las casillas; en las últimas `colorLayers` capas bajo la superficie conviven,
  // a ras y sin solaparse, las casillas, las líneas de la cuadrícula, los objetivos y los espejos, cada uno
  // como pieza aparte con su filamento. Encima van los muros, el borde y el bloque central.
  // El slicer cambia de filamento dentro de esas capas (M600 en una impresora de un extrusor).
  const FILAMENTS = ['casillas', 'lineas', 'rojo', 'verde', 'azul', 'amarillo', 'muros']; // número = índice + 1
  const FILAMENT_NAMES = { casillas: 'casillas', lineas: 'líneas', rojo: 'rojo', verde: 'verde', azul: 'azul', amarillo: 'amarillo', muros: 'muros' };
  const WEDGES = ['rojo', 'azul', 'amarillo', 'verde']; // objetivo multicolor: arriba, izquierda, abajo, derecha
  const isInlay = (p) => p.colorMode === 'inlay';
  const usesInserts = (p) => !isInlay(p) && (p.colorMode ? p.colorMode === 'inserts' : !!p.inserts);
  const r3 = (x) => Math.round(x * 1000) / 1000;
  const surfaceZ = (p) => p.baseT + Math.max(0, p.groove);
  const colorDepth = (p) => Math.max(1, Math.round(p.colorLayers || 1)) * (p.layerH > 0 ? p.layerH : 0.2);
  // Filamento de cada pieza.
  function filamentOf(it) {
    if (it.part === 'targets' || it.part === 'mirrors') return it.color;
    if (it.part === 'lines') return 'lineas';
    if (it.part === 'walls' || it.part === 'blocks') return 'muros';
    return 'casillas';
  }

  // Gajo de un polígono con forma de estrella respecto a c, entre los ángulos a0 y a1 (radianes, a1 > a0).
  function sectorPoly(poly, c, a0, a1) {
    const [cx, cy] = c, TAU = Math.PI * 2, cr = (ax, ay, bx, by) => ax * by - ay * bx;
    const hit = (a) => {
      const dx = Math.cos(a), dy = Math.sin(a);
      let best = Infinity;
      for (let i = 0; i < poly.length; i++) {
        const [px, py] = poly[i], [qx, qy] = poly[(i + 1) % poly.length], ex = qx - px, ey = qy - py;
        const den = cr(dx, dy, ex, ey);
        if (Math.abs(den) < 1e-12) continue;
        const t = cr(px - cx, py - cy, ex, ey) / den, s = cr(px - cx, py - cy, dx, dy) / den;
        if (s >= -1e-9 && s <= 1 + 1e-9 && t > 1e-9 && t < best) best = t;
      }
      return [cx + dx * best, cy + dy * best];
    };
    const span = a1 - a0;
    const verts = poly.map((v) => ({ v, rel: (((Math.atan2(v[1] - cy, v[0] - cx) - a0) % TAU) + TAU) % TAU }))
      .filter((o) => o.rel > 1e-7 && o.rel < span - 1e-7).sort((x, y) => x.rel - y.rel).map((o) => o.v);
    return [[cx, cy], hit(a0), ...verts, hit(a1)];
  }

  // Marco exterior: el tablero se agranda `frameW` por cada lado, más allá del medio muro del contorno.
  const frameW = (p) => Math.max(0, +p.frameW || 0);
  const edgeM = (p) => p.wallT / 2 + frameW(p);

  // Paridad de una fila/columna contada desde el centro hacia fuera (1, 2, 3…). Así el dibujo es el mismo
  // al girar un panel, que es lo que pasa en la combinación (contando desde un borde se invertiría).
  const markIndex = (N, i) => (i < N / 2 ? N / 2 - i : i - N / 2 + 1);
  const markIsDot = (N, i) => markIndex(N, i) % 2 === 0;

  // Marcas del marco (polígonos en mm): punto en las pares y raya perpendicular al borde en las impares.
  // `cell` es la casilla del borde a la que corresponden (sirve para repartirlas por cuadrante).
  function frameMarks(N, p) {
    const F = frameW(p);
    if (!F || p.frameMarks === false) return [];
    const cs = p.cell, L = N * cs, off = p.wallT / 2 + F / 2, out = [];
    const dotR = Math.min(1.2, F * 0.22), len = Math.min(F * 0.6, cs * 0.5) / 2, w = 0.5;
    const circle = (x, y) => Array.from({ length: 20 }, (_, k) => [x + dotR * Math.cos((k * Math.PI) / 10), y + dotR * Math.sin((k * Math.PI) / 10)]);
    const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    for (let i = 0; i < N; i++) {
      const dot = markIsDot(N, i), u = i * cs + cs / 2, v = (N - 1 - i) * cs + cs / 2;
      for (const s of [{ x: u, y: L + off, vert: true, cell: [0, i] }, { x: u, y: -off, vert: true, cell: [N - 1, i] },
        { x: -off, y: v, vert: false, cell: [i, 0] }, { x: L + off, y: v, vert: false, cell: [i, N - 1] }]) {
        const poly = dot ? circle(s.x, s.y) : s.vert ? rect(s.x - w, s.y - len, s.x + w, s.y + len) : rect(s.x - len, s.y - w, s.x + len, s.y + w);
        out.push({ poly, center: [s.x, s.y], cell: s.cell });
      }
    }
    return out;
  }
  const markItems = (N, p, z) => frameMarks(N, p).map((mk) => ({ k: 'prism', poly: mk.poly, center: mk.center, z0: z, z1: z + p.wallH, part: 'walls', cell: mk.cell, mark: true }));

  function inlayItems(b, p) {
    const N = b.n, cs = p.cell, m = p.wallT / 2, g = Math.max(0, p.gap), L = N * cs;
    const S = surfaceZ(p), zC = r3(S - colorDepth(p));
    const lines = p.gridColor && g > 0, gh = lines ? g / 2 : 0;
    const items = [];
    const box = (x0, y0, z0, x1, y1, z1, part, cell) => { items.push({ k: 'box', b: [x0, y0, z0, x1, y1, z1], part, cell }); return items[items.length - 1]; };
    const E = edgeM(p);
    box(-E, -E, 0, L + E, L + E, zC, 'base').plate = true;
    if (E > m) { // marco exterior, en el filamento de las casillas
      box(-E, -E, zC, -m, L + E, S, 'base'); box(L + m, -E, zC, L + E, L + E, S, 'base');
      box(-m, -E, zC, L + m, -m, S, 'base'); box(-m, L + m, zC, L + m, L + E, S, 'base');
    }
    // Líneas: franjas centradas en cada borde de casilla; las del contorno llegan hasta el canto (quedan bajo el muro).
    if (lines) {
      for (let i = 0; i <= N; i++) {
        const u = i * cs, a = i === 0 ? -m : u - gh, z = i === N ? L + m : u + gh;
        box(a, -m, zC, z, L + m, S, 'lines'); // vertical
        box(-m, a, zC, L + m, z, S, 'lines'); // horizontal
      }
    } else {
      // sin líneas de color: el contorno es del filamento de las casillas
      box(-m, -m, zC, 0, L + m, S, 'base'); box(L, -m, zC, L + m, L + m, S, 'base');
      box(0, -m, zC, L, 0, S, 'base'); box(0, L, zC, L, L + m, S, 'base');
    }
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const key = `${r}:${c}`, x0 = c * cs, y0 = (N - 1 - r) * cs, cx = x0 + cs / 2, cy = y0 + cs / 2, cell = [r, c];
      const rect = [x0 + gh, y0 + gh, x0 + cs - gh, y0 + cs - gh];
      const t = b.blocked.has(key) ? null : b.targets[key], mi = b.blocked.has(key) ? null : (b.mirrors || {})[key];
      let hole = null;
      if (t) {
        hole = targetPoly(N, p, r, c, t.shape);
        if (t.color === 'multicolor') {
          WEDGES.forEach((color, i) => {
            const a0 = Math.PI / 4 + (i * Math.PI) / 2;
            items.push({ k: 'poly', poly: sectorPoly(hole, [cx, cy], a0, a0 + Math.PI / 2), z0: zC, z1: S, part: 'targets', color, cell });
          });
        } else items.push({ k: 'prism', poly: hole, center: [cx, cy], z0: zC, z1: S, part: 'targets', color: t.color, cell });
      } else if (mi) {
        hole = mirrorPoly(N, p, r, c, mi.dir, 0.25);
        items.push({ k: 'prism', poly: hole, center: [cx, cy], z0: zC, z1: S, part: 'mirrors', color: mi.color, cell });
      }
      if (hole) items.push({ k: 'holed', rect, hole, z0: zC, z1: S, part: 'base', cell });
      else box(rect[0], rect[1], zC, rect[2], rect[3], S, 'base', cell);
    }
    for (const k of b.blocked) {
      const [r, c] = parseCell(k), x0 = c * cs, y0 = (N - 1 - r) * cs;
      box(x0 - 0.02, y0 - 0.02, S, x0 + cs + 0.02, y0 + cs + 0.02, S + p.blockH, 'blocks', [r, c]);
    }
    for (const w of wallRects(b, p)) box(w[0], w[1], S, w[2], w[3], S + p.wallH, 'walls');
    items.push(...markItems(N, p, S));
    return items;
  }

  // Colores que usa el tablero (el multicolor usa los cuatro).
  function usedColors(pr, p) {
    const ALL = ['rojo', 'verde', 'azul', 'amarillo'];
    if (!pr) return new Set(ALL);
    const out = new Set();
    const b = pr.board;
    for (const [k, t] of Object.entries(b.targets)) if (!b.blocked.has(k)) (t.color === 'multicolor' ? ALL : [t.color]).forEach((c) => out.add(c));
    for (const [k, mi] of Object.entries(b.mirrors || {})) if (!b.blocked.has(k)) out.add(mi.color);
    return out;
  }

  // Polígono nominal de un objetivo y de un espejo (coordenadas del tablero, mm).
  function targetPoly(N, p, r, c, shape) {
    const cs = p.cell, R = (p.targetSize * cs) / 2, cx = c * cs + cs / 2, cy = (N - 1 - r) * cs + cs / 2;
    return shapeUnit(shape).map(([x, y]) => [cx + x * R, cy + y * R]);
  }

  // Huecos (polígono agrandado con la holgura) de cada casilla con objetivo o espejo.
  function pocketMap(b, p) {
    const N = b.n, cs = p.cell, out = {}, R = (p.targetSize * cs) / 2, k = (R + p.insertClear) / R;
    for (const [key, t] of Object.entries(b.targets)) {
      if (b.blocked.has(key)) continue;
      const [r, c] = parseCell(key), cx = c * cs + cs / 2, cy = (N - 1 - r) * cs + cs / 2;
      out[key] = shapeUnit(t.shape).map(([x, y]) => [cx + x * R * k, cy + y * R * k]);
    }
    for (const [key, mi] of Object.entries(b.mirrors || {})) {
      if (b.blocked.has(key)) continue;
      const [r, c] = parseCell(key);
      out[key] = mirrorPoly(N, p, r, c, mi.dir, p.insertClear);
    }
    return out;
  }

  function buildItems(b, p) {
    if (isInlay(p)) return inlayItems(b, p);
    const N = b.n, cs = p.cell, m = p.wallT / 2, g = p.gap, bT = p.baseT;
    const gd = Math.max(0, p.groove), top = bT + gd, L = N * cs, E = edgeM(p);
    const items = [];
    const box = (x0, y0, z0, x1, y1, z1, part, cell) => { items.push({ k: 'box', b: [x0, y0, z0, x1, y1, z1], part, cell }); return items[items.length - 1]; };
    const holed = (rect, hole, z0, z1, cell) => items.push({ k: 'holed', rect, hole, z0, z1, part: 'base', cell });
    const grooves = gd > 0 && g > 0;
    const pockets = usesInserts(p) ? pocketMap(b, p) : {};
    const hasPockets = Object.keys(pockets).length > 0;
    const zf = hasPockets ? insertFloor(p) : null;
    const plateTop = grooves ? bT : top;
    const eps = 0.01;

    if (hasPockets && zf < plateTop) {
      // La base se corta en zf: debajo, una placa entera; encima, una losa por casilla (con hueco donde toca).
      box(-E, -E, 0, L + E, L + E, zf, 'base').plate = true;
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        const x0 = c * cs, y0 = (N - 1 - r) * cs, rect = [x0 - eps, y0 - eps, x0 + cs + eps, y0 + cs + eps];
        const hole = pockets[`${r}:${c}`];
        if (hole) holed(rect, hole, zf, plateTop, [r, c]);
        else box(rect[0], rect[1], zf, rect[2], rect[3], plateTop, 'base');
      }
      box(-E, -E, zf, 0 + eps, L + E, plateTop, 'base'); box(L - eps, -E, zf, L + E, L + E, plateTop, 'base');
      box(-E, -E, zf, L + E, 0 + eps, plateTop, 'base'); box(-E, L - eps, zf, L + E, L + E, plateTop, 'base');
    } else {
      box(-E, -E, 0, L + E, L + E, plateTop, 'base').plate = true;
    }
    if (grooves && E > m) { // el marco llega a la superficie (las ranuras solo van entre casillas)
      box(-E, -E, bT, -m, L + E, top, 'base'); box(L + m, -E, bT, L + E, L + E, top, 'base');
      box(-m, -E, bT, L + m, -m, top, 'base'); box(-m, L + m, bT, L + m, L + E, top, 'base');
    }
    if (grooves) {
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        if (b.blocked.has(`${r}:${c}`)) continue;
        const x0 = c * cs, y0 = (N - 1 - r) * cs, rect = [x0 + g / 2, y0 + g / 2, x0 + cs - g / 2, y0 + cs - g / 2];
        const hole = pockets[`${r}:${c}`];
        if (hole) holed(rect, hole, bT, top, [r, c]);
        else box(rect[0], rect[1], bT, rect[2], rect[3], top, 'base', [r, c]);
      }
    }

    for (const k of b.blocked) {
      const [r, c] = parseCell(k), x0 = c * cs, y0 = (N - 1 - r) * cs;
      box(x0 - 0.02, y0 - 0.02, bT, x0 + cs + 0.02, y0 + cs + 0.02, top + p.blockH, 'blocks', [r, c]);
    }
    for (const w of wallRects(b, p)) box(w[0], w[1], bT, w[2], w[3], top + p.wallH, 'walls');

    // Objetivos: en relieve, o insertos a ras de la superficie. Espejos: pared diagonal de color.
    for (const [k, t] of Object.entries(b.targets)) {
      const [r, c] = parseCell(k), cx = c * cs + cs / 2, cy = (N - 1 - r) * cs + cs / 2;
      const ins = !!pockets[k];
      items.push({ k: 'prism', poly: targetPoly(N, p, r, c, t.shape), center: [cx, cy], z0: ins ? zf : top, z1: ins ? top : top + p.targetH,
        part: 'targets', color: t.color, cell: [r, c], insert: ins });
    }
    for (const [k, mi] of Object.entries(b.mirrors || {})) {
      const [r, c] = parseCell(k), ins = !!pockets[k];
      items.push({ k: 'prism', poly: mirrorPoly(N, p, r, c, mi.dir), center: [c * cs + cs / 2, (N - 1 - r) * cs + cs / 2],
        z0: ins ? zf : bT, z1: top + p.wallH, part: 'mirrors', color: mi.color, cell: [r, c], insert: ins });
    }
    items.push(...markItems(N, p, top));
    return items;
  }

  function mirrorPoly(N, p, r, c, dir, grow = 0) {
    const cs = p.cell, x0 = c * cs, y0 = (N - 1 - r) * cs, w = p.wallT / 2 + grow, inset = p.wallT * 0.75 + cs * 0.04 - grow / Math.SQRT2;
    // '/' en pantalla = de (x0, y0) a (x1, y1) con y hacia arriba
    const [ax, ay, bx, by] = dir === '/' ? [x0 + inset, y0 + inset, x0 + cs - inset, y0 + cs - inset] : [x0 + inset, y0 + cs - inset, x0 + cs - inset, y0 + inset];
    return ccw(strokeQuad(ax, ay, bx, by, w, 0));
  }

  // Rectángulo de un trazo de `a` a `b`, de semiancho w, prolongado `ext` en los extremos.
  function strokeQuad(ax, ay, bx, by, w, ext) {
    const L = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / L, uy = (by - ay) / L, nx = -uy * w, ny = ux * w;
    ax -= ux * ext; ay -= uy * ext; bx += ux * ext; by += uy * ext;
    return [[ax - nx, ay - ny], [bx - nx, by - ny], [bx + nx, by + ny], [ax + nx, ay + ny]];
  }

  // ---------- Número del panel (1…4) hundido en su casilla central ----------
  // Tipografía de trazos en una rejilla de 4×6.
  const GLYPHS = {
    1: [[2, 0, 2, 6], [2, 6, 0.8, 4.8], [1, 0, 3, 0]],
    2: [[0, 5, 1, 6], [1, 6, 3, 6], [3, 6, 4, 5], [4, 5, 4, 4], [4, 4, 0, 0], [0, 0, 4, 0]],
    3: [[0, 6, 4, 6], [4, 6, 4, 0], [4, 0, 0, 0], [1.2, 3, 4, 3]],
    4: [[3, 0, 3, 6], [3, 6, 0, 2], [0, 2, 4, 2]],
  };
  function labelItems(text, cx, cy, height, z0, z1) {
    const sc = height / 6, w = Math.max(0.5, sc * 0.45), adv = 5.6 * sc;
    const x0 = cx - (adv * text.length - 1.6 * sc) / 2, y0 = cy - height / 2, items = [];
    [...text].forEach((ch, i) => {
      for (const [a, b, c, d] of GLYPHS[ch] || []) {
        const poly = ccw(strokeQuad(x0 + i * adv + a * sc, y0 + b * sc, x0 + i * adv + c * sc, y0 + d * sc, w, w * 0.8));
        const mx = poly.reduce((s, v) => s + v[0], 0) / 4, my = poly.reduce((s, v) => s + v[1], 0) / 4;
        items.push({ k: 'prism', poly, center: [mx, my], z0, z1, part: 'label' });
      }
    });
    return items;
  }
  // Casilla central (esquina interior) del cuadrante qi.
  function quadCenterCell(N, qi) { const h = N / 2, q = QUADS[qi]; return [q.qr ? h : h - 1, q.qc ? h : h - 1]; }
  // Trazos de la etiqueta del panel: se restan del bloque central desde la superficie hacia arriba,
  // así las letras quedan hundidas y en el fondo se ve el filamento de la base.
  function panelLabelItems(b, p, qi) {
    const N = b.n, [r, c] = quadCenterCell(N, qi);
    if (!b.blocked.has(`${r}:${c}`) || p.blockH <= 0) return [];
    const cs = p.cell, top = surfaceZ(p);
    return labelItems(`${qi + 1}`, c * cs + cs / 2, (N - 1 - r) * cs + cs / 2, cs * 0.42, top, top + p.blockH);
  }

  // Bloque central con letras hundidas: debajo de la superficie, una caja; encima, la casilla en una
  // cuadrícula fina (0.2 mm) sin los puntos que caen dentro de las letras, fusionada en rectángulos.
  function engravedBlock(blockItem, strokes, top, res = 0.2) {
    const [x0, y0, z0, x1, y1, z1] = blockItem.b, out = [];
    if (top > z0) out.push({ ...blockItem, b: [x0, y0, z0, x1, y1, top] });
    const nx = Math.max(1, Math.round((x1 - x0) / res)), ny = Math.max(1, Math.round((y1 - y0) / res));
    const dx = (x1 - x0) / nx, dy = (y1 - y0) / ny;
    const inside = (px, py) => strokes.some((s) => {
      const P = s.poly; // cuadrilátero convexo antihorario
      for (let i = 0; i < P.length; i++) {
        const [ax, ay] = P[i], [bx, by] = P[(i + 1) % P.length];
        if ((bx - ax) * (py - ay) - (by - ay) * (px - ax) < 0) return false;
      }
      return true;
    });
    let open = new Map(); // "i0:i1" -> fila inicial
    const flush = (key, jStart, jEnd) => {
      const [i0, i1] = key.split(':').map(Number);
      out.push({ ...blockItem, b: [x0 + i0 * dx, y0 + jStart * dy, top, x0 + i1 * dx, y0 + jEnd * dy, z1] });
    };
    for (let j = 0; j <= ny; j++) {
      const runs = new Set();
      if (j < ny) {
        let i0 = -1;
        for (let i = 0; i <= nx; i++) {
          const solid = i < nx && !inside(x0 + (i + 0.5) * dx, y0 + (j + 0.5) * dy);
          if (solid && i0 < 0) i0 = i;
          if (!solid && i0 >= 0) { runs.add(`${i0}:${i}`); i0 = -1; }
        }
      }
      const next = new Map();
      for (const [key, js] of open) { if (runs.has(key)) next.set(key, js); else flush(key, js, j); }
      for (const key of runs) if (!next.has(key)) next.set(key, j);
      open = next;
    }
    return out;
  }

  function wallRects(b, p) {
    const N = b.n, cs = p.cell, m = p.wallT / 2;
    return allWallEdges(b).map(([t, r, c]) => {
      if (t === 'h') { const y = (N - r) * cs; return [c * cs - m, y - m, (c + 1) * cs + m, y + m]; }
      const x = c * cs; return [x - m, (N - r - 1) * cs - m, x + m, (N - r) * cs + m];
    });
  }

  function quadRegion(N, cs, q) {
    const h = Math.floor(N / 2), hx = h * cs, hy = (N - h) * cs, B = 1e5;
    return [q.qc ? hx : -B, q.qr ? -B : hy, q.qc ? B : hx, q.qr ? hy : B];
  }

  // ---------- Uniones ----------
  // Cola de milano en "molinete": todos los paneles llevan el mismo par de uniones —un macho en el borde
  // que mira al siguiente panel en sentido horario y una hembra en el que mira al anterior—, a la misma
  // distancia del centro. Así cualquier panel encaja en cualquier posición girándolo.
  // Los machos ocupan la mitad inferior de la base y las hembras están abiertas por abajo: los tres
  // primeros paneles se bajan en vertical; para el cuarto se levanta un poco el lado exterior del primero,
  // se mete el cuarto por debajo y se baja el primero.
  const FLARE = Math.tan((15 * Math.PI) / 180);
  const jointLayer = (p) => p.baseT / 2;
  const isSplit = (p) => p.split === 'quad';

  function dims(p, flare, clear) {
    const r = p.jointWidth / 2, d = p.jointDepth, t = r + d * flare, k = clear / Math.cos(Math.atan(flare));
    return { R: r + k, T: t + k, D: d + clear };
  }

  // Distancias de las uniones al centro, a lo largo de cada borde interior.
  function jointDistances(N, p) {
    const half = Math.floor(N / 2) * p.cell, tip = p.jointWidth / 2 + p.jointDepth * FLARE + p.jointClear;
    if (half < 4 * tip) return [];
    const k = Math.max(1, Math.round(half / 80));
    return Array.from({ length: k }, (_, i) => (half * (i + 0.5)) / k);
  }

  // Bordes interiores de cada posición. tab: borde con machos (hacia el siguiente en sentido horario);
  // notch: borde con hembras. dir = sentido hacia el que apunta el macho / hacia dentro de la hembra.
  // along = sentido a lo largo del borde alejándose del centro.
  const EDGES = [
    { tab: { axis: 'v', dir: 1, along: 1 }, notch: { axis: 'h', dir: 1, along: -1 } },   // sup-izq: macho → der, hembra abajo
    { tab: { axis: 'h', dir: -1, along: 1 }, notch: { axis: 'v', dir: 1, along: 1 } },   // sup-der: macho ↓, hembra izq
    { tab: { axis: 'h', dir: 1, along: -1 }, notch: { axis: 'v', dir: -1, along: -1 } }, // inf-izq: macho ↑, hembra der
    { tab: { axis: 'v', dir: -1, along: -1 }, notch: { axis: 'h', dir: -1, along: 1 } }, // inf-der: macho ←, hembra arriba
  ];

  // Características de unión de un cuadrante: huecos (se restan de la capa inferior) y pestañas (se suman).
  function quadFeatures(N, p, qi) {
    if (!isSplit(p) || !p.joints) return { notches: [], tabs: [] };
    const h = Math.floor(N / 2), hx = h * p.cell, hy = (N - h) * p.cell;
    const place = (e, d) => ({ axis: e.axis, dir: e.dir, s: e.axis === 'v' ? hx : hy, u: (e.axis === 'v' ? hy : hx) + e.along * d });
    const ds = jointDistances(N, p), dn = dims(p, FLARE, p.jointClear), dt = dims(p, FLARE, 0);
    return {
      tabs: ds.map((d) => ({ ...place(EDGES[qi].tab, d), ...dt })),
      notches: ds.map((d) => ({ ...place(EDGES[qi].notch, d), ...dn })),
    };
  }

  const localToGlobal = (f, w, u) => (f.axis === 'v' ? [f.s + f.dir * w, u] : [u, f.s + f.dir * w]);

  function polyArea(poly) {
    let a = 0;
    for (let i = 0; i < poly.length; i++) { const [x0, y0] = poly[i], [x1, y1] = poly[(i + 1) % poly.length]; a += x0 * y1 - x1 * y0; }
    return a / 2;
  }
  const ccw = (poly) => (polyArea(poly) < 0 ? poly.slice().reverse() : poly);

  // Polígono de la característica; `back` la prolonga detrás de la junta (solape o corte limpio).
  function featurePoly(f, back) {
    return ccw([[-back, -f.R], [0, -f.R], [f.D, -f.T], [f.D, f.T], [0, f.R], [-back, f.R]]
      .map(([w, u]) => localToGlobal(f, w, f.u + u)));
  }

  // Contorno de la capa inferior: rectángulo con los huecos recortados en sus bordes.
  function lowerOutline(rect, notches) {
    const [x0, y0, x1, y1] = rect;
    const edges = [
      { from: [x0, y0], axis: 'h', s: y0, sgn: 1 },
      { from: [x1, y0], axis: 'v', s: x1, sgn: 1 },
      { from: [x1, y1], axis: 'h', s: y1, sgn: -1 },
      { from: [x0, y1], axis: 'v', s: x0, sgn: -1 },
    ];
    const pts = [];
    for (const e of edges) {
      pts.push(e.from);
      const mine = notches.filter((f) => f.axis === e.axis && Math.abs(f.s - e.s) < 1e-6).sort((a, b) => e.sgn * (a.u - b.u));
      for (const f of mine) {
        const sg = e.sgn;
        for (const [w, du] of [[0, -sg * f.R], [f.D, -sg * f.T], [f.D, sg * f.T], [0, sg * f.R]]) pts.push(localToGlobal(f, w, f.u + du));
      }
    }
    return pts;
  }

  // Triangulación por recorte de orejas (polígono simple antihorario).
  function triangulate(poly) {
    const idx = poly.map((_, i) => i), tris = [];
    const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const inside = (p, a, b, c) => cross(a, b, p) > 1e-9 && cross(b, c, p) > 1e-9 && cross(c, a, p) > 1e-9;
    let guard = 0;
    while (idx.length > 3 && guard++ < 20000) {
      let cut = false;
      for (let i = 0; i < idx.length; i++) {
        const ia = idx[(i + idx.length - 1) % idx.length], ib = idx[i], ic = idx[(i + 1) % idx.length];
        const a = poly[ia], b = poly[ib], c = poly[ic], cr = cross(a, b, c);
        if (cr < -1e-9) continue;
        if (cr > 1e-9 && idx.some((j) => j !== ia && j !== ib && j !== ic && inside(poly[j], a, b, c))) continue;
        tris.push([ia, ib, ic]); idx.splice(i, 1); cut = true; break; // (los colineales dan triángulos planos)
      }
      if (!cut) break;
    }
    if (idx.length === 3) tris.push(idx.slice());
    return tris;
  }

  // Piezas: [{id, q, off:[dx,dy], items}]
  function buildModel(b, p) {
    const items = buildItems(b, p);
    if (!isSplit(p)) return [{ id: '', q: -1, off: [0, 0], items }];
    const N = b.n, cs = p.cell, h = Math.floor(N / 2), m = p.wallT / 2, L = N * cs, tL = jointLayer(p);
    const plate = items.find((i) => i.plate);
    return QUADS.map((q, qi) => {
      const [rx0, ry0, rx1, ry1] = quadRegion(N, cs, q);
      const out = [];
      const f = quadFeatures(N, p, qi);
      const useJoints = f.notches.length || f.tabs.length;
      if (useJoints) {
        const E = edgeM(p), rect = [Math.max(-E, rx0), Math.max(-E, ry0), Math.min(L + E, rx1), Math.min(L + E, ry1)];
        out.push({ k: 'poly', poly: lowerOutline(rect, f.notches), z0: 0, z1: tL, part: 'base' });
        out.push({ k: 'box', b: [rect[0], rect[1], tL, rect[2], rect[3], plate.b[5]], part: 'base' });
        for (const t of f.tabs) {
          const poly = featurePoly(t, 0.6);
          const cx = poly.reduce((s, v) => s + v[0], 0) / poly.length, cy = poly.reduce((s, v) => s + v[1], 0) / poly.length;
          out.push({ k: 'prism', poly, center: [cx, cy], z0: 0, z1: Math.max(0.2, tL - (p.jointClearZ ?? p.jointClear)), part: 'base' });
        }
      }
      const strokes = p.labels !== false ? panelLabelItems(b, p, qi) : [];
      const [lr, lc] = quadCenterCell(N, qi);
      const topZ = surfaceZ(p);
      for (const it of items) {
        if (strokes.length && it.part === 'blocks' && it.cell && it.cell[0] === lr && it.cell[1] === lc) {
          // se recorta a la región del cuadrante y se le hunden las letras
          const [x0, y0, z0, x1, y1, z1] = it.b;
          const cb = { ...it, b: [Math.max(x0, rx0), Math.max(y0, ry0), z0, Math.min(x1, rx1), Math.min(y1, ry1), z1] };
          out.push(...engravedBlock(cb, strokes, topZ));
          continue;
        }
        if (useJoints && it.plate) continue;
        if (it.k !== 'box') {
          const [r, c] = it.cell;
          if ((r >= h) === !!q.qr && (c >= h) === !!q.qc) out.push(it);
          continue;
        }
        const [x0, y0, z0, x1, y1, z1] = it.b;
        const nx0 = Math.max(x0, rx0), ny0 = Math.max(y0, ry0), nx1 = Math.min(x1, rx1), ny1 = Math.min(y1, ry1);
        if (nx1 - nx0 > 1e-6 && ny1 - ny0 > 1e-6) out.push({ ...it, b: [nx0, ny0, z0, nx1, ny1, z1] });
      }
      return { id: q.id, q: qi, off: [q.qc ? 1 : -1, q.qr ? -1 : 1], items: out };
    });
  }

  // ---------- Robot (diseño propio y sencillo, centrado en el origen) ----------
  function robotItems(p) {
    const R = p.robotDiam / 2, H = p.robotH;
    const cyl = (r, z0, z1, n = 48) => ({ k: 'prism', poly: ring(n, [r], 0), center: [0, 0], z0, z1, part: 'robot' });
    const hw = 0.52 * R, hd = 0.42 * R;
    return [
      cyl(R, 0, 0.1 * H),                                    // peana
      cyl(0.77 * R, 0.1 * H, 0.62 * H),                      // cuerpo
      { k: 'prism', poly: [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]], center: [0, 0], z0: 0.62 * H, z1: 0.84 * H, part: 'robot' }, // cabeza
      cyl(Math.max(0.8, 0.09 * R), 0.84 * H, 0.95 * H, 16),   // antena
      cyl(0.2 * R, 0.95 * H, H, 24),                          // bola
    ];
  }

  // ---------- Mallas ----------
  function pushPrism(out, poly, center, z0, z1, dx = 0, dy = 0) {
    const n = poly.length, cx = center[0] + dx, cy = center[1] + dy;
    for (let i = 0; i < n; i++) {
      const ax = poly[i][0] + dx, ay = poly[i][1] + dy;
      const bx = poly[(i + 1) % n][0] + dx, by = poly[(i + 1) % n][1] + dy;
      out.push(cx, cy, z1, ax, ay, z1, bx, by, z1);
      out.push(cx, cy, z0, bx, by, z0, ax, ay, z0);
      out.push(ax, ay, z0, bx, by, z0, bx, by, z1);
      out.push(ax, ay, z0, bx, by, z1, ax, ay, z1);
    }
  }

  function pushPolyPrism(out, poly, z0, z1, dx = 0, dy = 0) {
    const P = poly.map(([x, y]) => [x + dx, y + dy]);
    for (const [a, b, c] of triangulate(P)) {
      out.push(P[a][0], P[a][1], z1, P[b][0], P[b][1], z1, P[c][0], P[c][1], z1);
      out.push(P[a][0], P[a][1], z0, P[c][0], P[c][1], z0, P[b][0], P[b][1], z0);
    }
    for (let i = 0; i < P.length; i++) {
      const [ax, ay] = P[i], [bx, by] = P[(i + 1) % P.length];
      out.push(ax, ay, z0, bx, by, z0, bx, by, z1);
      out.push(ax, ay, z0, bx, by, z1, ax, ay, z1);
    }
  }

  // Prisma de un rectángulo con un agujero poligonal (hueco de un inserto).
  function pushHoledPrism(out, rect, hole, z0, z1, dx = 0, dy = 0) {
    const [x0, y0, x1, y1] = rect;
    const outer = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    const h = ccw(hole).slice().reverse(); // agujero en sentido horario
    let ri = 0; h.forEach((v, i) => { if (v[0] > h[ri][0]) ri = i; });
    const hv = h[ri], P = [x1, hv[1]];
    // Polígono "ojo de cerradura": el contorno exterior unido al agujero por un puente horizontal.
    const key = [outer[0], outer[1], P];
    for (let i = 0; i <= h.length; i++) key.push(h[(ri + i) % h.length]);
    key.push(P, outer[2], outer[3]);
    const K = key.map(([x, y]) => [x + dx, y + dy]);
    for (const [a, b, c] of triangulate(K)) {
      out.push(K[a][0], K[a][1], z1, K[b][0], K[b][1], z1, K[c][0], K[c][1], z1);
      out.push(K[a][0], K[a][1], z0, K[c][0], K[c][1], z0, K[b][0], K[b][1], z0);
    }
    const outerLoop = [outer[0], outer[1], P, outer[2], outer[3]]; // incluye P para no dejar uniones en T
    for (const loop of [outerLoop, h]) for (let i = 0; i < loop.length; i++) {
      const ax = loop[i][0] + dx, ay = loop[i][1] + dy, bx = loop[(i + 1) % loop.length][0] + dx, by = loop[(i + 1) % loop.length][1] + dy;
      out.push(ax, ay, z0, bx, by, z0, bx, by, z1);
      out.push(ax, ay, z0, bx, by, z1, ax, ay, z1);
    }
  }

  function itemTris(it, out, dx = 0, dy = 0, dz = 0) {
    if (it.k === 'holed') { pushHoledPrism(out, it.rect, it.hole, it.z0 + dz, it.z1 + dz, dx, dy); return; }
    if (it.k === 'box') {
      const [x0, y0, z0, x1, y1, z1] = it.b;
      pushPrism(out, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], [(x0 + x1) / 2, (y0 + y1) / 2], z0 + dz, z1 + dz, dx, dy);
    } else if (it.k === 'poly') {
      pushPolyPrism(out, it.poly, it.z0 + dz, it.z1 + dz, dx, dy);
    } else {
      pushPrism(out, it.poly, it.center, it.z0 + dz, it.z1 + dz, dx, dy);
    }
  }

  function trisOf(items) { const out = []; for (const it of items) itemTris(it, out); return out; }

  function stlBinary(tris, name = 'rebote') {
    const count = tris.length / 9;
    const buf = new ArrayBuffer(84 + count * 50), dv = new DataView(buf);
    const header = `Rebote - ${name}`.slice(0, 80);
    for (let i = 0; i < header.length; i++) dv.setUint8(i, header.charCodeAt(i) & 0x7f);
    dv.setUint32(80, count, true);
    let o = 84;
    for (let t = 0; t < tris.length; t += 9) {
      const ax = tris[t], ay = tris[t + 1], az = tris[t + 2];
      const ux = tris[t + 3] - ax, uy = tris[t + 4] - ay, uz = tris[t + 5] - az;
      const vx = tris[t + 6] - ax, vy = tris[t + 7] - ay, vz = tris[t + 8] - az;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1;
      dv.setFloat32(o, nx / l, true); dv.setFloat32(o + 4, ny / l, true); dv.setFloat32(o + 8, nz / l, true); o += 12;
      for (let j = 0; j < 9; j++) { dv.setFloat32(o, tris[t + j], true); o += 4; }
      dv.setUint16(o, 0, true); o += 2;
    }
    return buf;
  }

  const toFile = (name, items) => { const tris = trisOf(items); return { name, tris: tris.length / 9, buffer: stlBinary(tris, name) }; };

  // Archivos STL del tablero: [{name, tris, buffer}]
  // Acomoda piezas sueltas (insertos) en filas sobre la cama, apoyadas en z = 0.
  function layoutPieces(items, maxW = 200, gap = 3) {
    const out = [];
    let x = 0, y = 0, rowH = 0;
    for (const it of items) {
      const xs = it.poly.map((v) => v[0]), ys = it.poly.map((v) => v[1]);
      const minX = Math.min(...xs), minY = Math.min(...ys), w = Math.max(...xs) - minX, h = Math.max(...ys) - minY;
      if (x > 0 && x + w > maxW) { x = 0; y += rowH + gap; rowH = 0; }
      const dx = x - minX, dy = y - minY;
      out.push({ ...it, poly: it.poly.map(([a, b]) => [a + dx, b + dy]), center: [it.center[0] + dx, it.center[1] + dy], z0: 0, z1: it.z1 - it.z0 });
      x += w + gap; rowH = Math.max(rowH, h);
    }
    return out;
  }

  // Archivos STL del tablero: [{name, tris, buffer}]
  function stlFiles(pr, p) {
    if (isInlay(p)) return inlayFiles(pr, p);
    const files = [], inserts = {};
    const push = (pre, items) => {
      const loose = items.filter((i) => i.insert);
      for (const it of loose) (inserts[it.color] ||= []).push(it);
      const rest = items.filter((i) => !i.insert);
      if (p.separateTargets && !isInlay(p)) {
        files.push({ name: `${pre}_tablero.stl`, items: rest.filter((i) => i.part !== 'targets' && i.part !== 'mirrors') });
        for (const color of Object.keys(COLORS)) {
          const its = rest.filter((i) => i.part === 'targets' && i.color === color);
          if (its.length) files.push({ name: `${pre}_objetivos_${color}.stl`, items: its });
          const mis = rest.filter((i) => i.part === 'mirrors' && i.color === color);
          if (mis.length) files.push({ name: `${pre}_espejos_${color}.stl`, items: mis });
        }
      } else files.push({ name: `${pre}.stl`, items: rest });
    };
    for (const piece of buildModel(pr.board, p))
      push('rebote' + (piece.id ? `_${piece.id}` : ''), piece.items);
    // Insertos: un archivo por color con todas las piezas de todos los paneles (un solo cambio de filamento por color)
    for (const color of Object.keys(COLORS)) {
      const its = inserts[color];
      if (!its || !its.length) continue;
      // primero los espejos (más altos), luego los objetivos
      its.sort((a, b) => (b.z1 - b.z0) - (a.z1 - a.z0));
      files.push({ name: `rebote_insertos_${color}.stl`, items: layoutPieces(its) });
    }
    return files.map((f) => toFile(f.name, f.items));
  }

  // Modo incrustado: un .3mf por panel con cada pieza ya asignada a su filamento, y los mismos STL sueltos
  // (uno por filamento, en una carpeta por panel) por si se prefieren cargar a mano.
  function inlayFiles(pr, p) {
    const files = [], projects = [];
    for (const piece of buildModel(pr.board, p)) {
      const pre = 'rebote' + (piece.id ? `_${piece.id}` : '');
      const parts = [];
      FILAMENTS.forEach((key, i) => {
        const its = piece.items.filter((it) => filamentOf(it) === key);
        if (!its.length) return;
        const tris = trisOf(its), name = `${i + 1}_${key}`;
        parts.push({ name, filament: i + 1, tris });
        files.push({ name: `stl_sueltos/${pre}/${pre}_${name}.stl`, tris, buffer: stlBinary(tris, `${pre}_${name}`) });
      });
      projects.push({ name: `${pre}.3mf`, buffer: threeMf([{ name: piece.id ? `Panel ${piece.q + 1}` : 'Tablero', parts }]) });
    }
    return [...projects, ...files];
  }

  // ---------- Cambio de color por altura ----------
  // Devuelve el filamento inicial y las pausas (M600). Cada cambio se hace antes de la capa que empieza
  // en `z`; en el slicer se marca la capa cuya parte superior es `layerTop` (la que muestra la barra de capas).
  // `pr` (opcional) sirve para saltarse los colores que no usa ningún panel.
  function colorChangePlan(p, pr) {
    const lh = p.layerH, flh = p.firstLayerH, eps = 1e-6;
    const top = surfaceZ(p);
    const onBoundary = (z) => z <= flh + eps ? Math.abs(z - flh) < 1e-4 : Math.abs((z - flh) / lh - Math.round((z - flh) / lh)) < 1e-3;
    const nextTop = (z) => {
      if (z <= eps) return r3(flh);
      const start = z <= flh + 1e-4 ? flh : flh + Math.ceil((z - flh) / lh - 1e-3) * lh;
      return r3(start + lh);
    };
    const changes = [], warnings = [];
    if (!(lh > 0) || !(flh > 0)) return { changes, warnings: ['Indica la altura de capa y de la primera capa.'] };
    const out = { changes, warnings };
    if (isInlay(p)) {
      // Filamentos que aparecen en las capas de color y cuántas pausas hará el slicer: en cada capa empieza
      // con el último filamento de la anterior y pasa por los demás; luego uno más para los muros.
      const used = usedColors(pr, p), present = ['casillas', ...(p.gridColor && p.gap > 0 ? ['lineas'] : []), ...['rojo', 'verde', 'azul', 'amarillo'].filter((c) => used.has(c))];
      const nL = Math.max(1, Math.round(p.colorLayers || 1));
      const zC = r3(top - colorDepth(p));
      out.filaments = FILAMENTS.map((key, i) => ({ n: i + 1, key, name: FILAMENT_NAMES[key], used: key === 'muros' || present.includes(key) }));
      out.colorLayers = { from: nextTop(zC), to: r3(top), n: nL };
      out.pauses = nL * (present.length - 1) + 1;
      out.wallsAt = nextTop(top);
      if (!onBoundary(zC) || !onBoundary(top)) warnings.push(`La superficie (${r3(top)} mm) no cae en un borde de capa: ajusta el grosor de la base o de las ranuras para que sea ${r3(flh)} + un múltiplo de ${r3(lh)} mm.`);
    } else {
      changes.push({ z: r3(top), layerTop: nextTop(top), to: 'de los muros', note: 'muros, borde y bloque central' });
      if (!onBoundary(top)) warnings.push(`La superficie (${r3(top)} mm) no cae justo en un borde de capa, así que una capa mezclará suelo y muros. Ajusta el grosor de la base o de las ranuras para que sea ${r3(flh)} + un múltiplo de ${r3(lh)} mm.`);
      if (!usesInserts(p)) warnings.push('En este modo los objetivos en relieve y los espejos salen del color de los muros.');
    }
    for (const [name, h] of [['Los muros', p.wallH], ['El bloque central', p.blockH]]) {
      const n = h / lh;
      if (Math.abs(n - Math.round(n)) > 1e-3) warnings.push(`${name} (${r3(h)} mm) no son un número entero de capas de ${r3(lh)} mm; el slicer los redondeará.`);
    }
    return out;
  }

  // ---------- 3MF con una pieza por filamento (formato de OrcaSlicer / Bambu Studio) ----------
  // objects: [{name, parts: [{name, filament (1…), tris}]}], colocados uno al lado del otro.
  function threeMf(objects) {
    const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const fmt = (x) => (Math.round(x * 10000) / 10000).toString();
    let id = 0;
    const res = [], build = [], cfg = [];
    let xoff = 0;
    for (const ob of objects) {
      let minX = Infinity, minY = Infinity, maxX = -Infinity;
      for (const pt of ob.parts) for (let i = 0; i < pt.tris.length; i += 3) { minX = Math.min(minX, pt.tris[i]); maxX = Math.max(maxX, pt.tris[i]); minY = Math.min(minY, pt.tris[i + 1]); }
      const partIds = [];
      for (const pt of ob.parts) {
        const map = new Map(), verts = [], tris = [];
        const vi = (x, y, z) => {
          const k = `${fmt(x)} ${fmt(y)} ${fmt(z)}`;
          let v = map.get(k);
          if (v === undefined) { v = verts.length; map.set(k, v); verts.push(`<vertex x="${fmt(x - minX)}" y="${fmt(y - minY)}" z="${fmt(z)}"/>`); }
          return v;
        };
        for (let i = 0; i < pt.tris.length; i += 9) {
          const a = vi(pt.tris[i], pt.tris[i + 1], pt.tris[i + 2]), b = vi(pt.tris[i + 3], pt.tris[i + 4], pt.tris[i + 5]), c = vi(pt.tris[i + 6], pt.tris[i + 7], pt.tris[i + 8]);
          if (a !== b && b !== c && a !== c) tris.push(`<triangle v1="${a}" v2="${b}" v3="${c}"/>`);
        }
        const oid = ++id; partIds.push([oid, pt]);
        res.push(`<object id="${oid}" type="model"><mesh><vertices>${verts.join('')}</vertices><triangles>${tris.join('')}</triangles></mesh></object>`);
      }
      const oid = ++id;
      res.push(`<object id="${oid}" type="model"><components>${partIds.map(([pid]) => `<component objectid="${pid}"/>`).join('')}</components></object>`);
      build.push(`<item objectid="${oid}" transform="1 0 0 0 1 0 0 0 1 ${fmt(xoff)} 0 0" printable="1"/>`);
      xoff += maxX - minX + 10;
      cfg.push(`  <object id="${oid}">\n    <metadata key="name" value="${esc(ob.name)}"/>\n    <metadata key="extruder" value="1"/>\n` +
        partIds.map(([pid, pt]) => `    <part id="${pid}" subtype="normal_part">\n      <metadata key="name" value="${esc(pt.name)}"/>\n      <metadata key="extruder" value="${pt.filament}"/>\n    </part>\n`).join('') + '  </object>');
    }
    const model = `<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">\n<metadata name="Application">BambuStudio-01.09.00.00</metadata>\n<resources>${res.join('\n')}</resources>\n<build>${build.join('')}</build>\n</model>\n`;
    return zip([
      { name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/><Default Extension="config" ContentType="text/xml"/></Types>\n' },
      { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>\n' },
      { name: '3D/3dmodel.model', data: model },
      { name: 'Metadata/model_settings.config', data: `<?xml version="1.0" encoding="UTF-8"?>\n<config>\n${cfg.join('\n')}\n</config>\n` },
    ]);
  }

  const robotStl = (p) => toFile('rebote_robot.stl', robotItems(p));

  // ---------- ZIP (sin compresión) para entregar varios archivos en una sola descarga ----------
  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  function crc32(u8) { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = CRC_TABLE[(c ^ u8[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
  // files: [{name, data: string | ArrayBuffer | Uint8Array}] → Uint8Array
  function zip(files) {
    const enc = new TextEncoder(), parts = [], central = [];
    let offset = 0;
    for (const f of files) {
      const name = enc.encode(f.name);
      const data = typeof f.data === 'string' ? enc.encode(f.data) : new Uint8Array(f.data);
      const crc = crc32(data);
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true);
      lh.setUint16(8, 0, true); lh.setUint16(10, 0, true); lh.setUint16(12, 0x21, true);
      lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true);
      lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
      parts.push(new Uint8Array(lh.buffer), name, data);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true);
      ch.setUint16(10, 0, true); ch.setUint16(12, 0, true); ch.setUint16(14, 0x21, true);
      ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true);
      ch.setUint16(28, name.length, true); ch.setUint32(42, offset, true);
      central.push(new Uint8Array(ch.buffer), name);
      offset += 30 + name.length + data.length;
    }
    const csize = central.reduce((s, a) => s + a.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, csize, true); end.setUint32(16, offset, true);
    const all = [...parts, ...central, new Uint8Array(end.buffer)];
    const out = new Uint8Array(all.reduce((s, a) => s + a.length, 0));
    let o = 0; for (const a of all) { out.set(a, o); o += a.length; }
    return out;
  }

  // ---------- Macro de FreeCAD ----------
  function freecadMacro(pr, p) {
    // La macro no modela el modo incrustado: genera la versión con insertos.
    if (isInlay(p)) p = { ...p, colorMode: 'inserts' };
    const N = pr.n, cs = p.cell, split = isSplit(p);
    const f = (x) => (Math.round(x * 1000) / 1000).toString();
    const tup = (a) => `(${a.map(f).join(', ')})`;
    const pts = (poly) => `[${poly.map(tup).join(', ')}]`;
    const R = (p.targetSize * cs) / 2, tL = jointLayer(p);

    const boardData = (() => {
      const b = pr.board;
      const walls = wallRects(b, p).map((w) => `        ${tup(w)},`).join('\n');
      const blocks = [...b.blocked].map((k) => { const [r, c] = parseCell(k); return `        ${tup([c * cs, (N - 1 - r) * cs, (c + 1) * cs, (N - r) * cs])},`; }).join('\n');
      // Piezas de color (objetivos y espejos) y huecos que se restan del panel, según el modo.
      const top = p.baseT + Math.max(0, p.groove);
      const pockets = usesInserts(p) ? pocketMap(b, p) : {};
      const zf = insertFloor(p), pocketList = [];
      const quadOf = (r, c) => (split ? QUADS.findIndex((_, qi) => inQuad(N, qi, r, c)) : -1);
      const targets = Object.entries(b.targets).map(([k, t]) => {
        const [r, c] = parseCell(k), poly = targetPoly(N, p, r, c, t.shape);
        let z0 = top, h = p.targetH;
        if (pockets[k]) { z0 = zf; h = top - zf; pocketList.push(`        (${pts(pockets[k])}, ${f(zf)}),`); }
        else if (p.engrave) { z0 = top - p.targetH; pocketList.push(`        (${pts(poly)}, ${f(z0)}),`); }
        return `        ("${t.color}", ${quadOf(r, c)}, ${pts(poly)}, ${f(z0)}, ${f(h)}),`;
      });
      const mirrors = Object.entries(b.mirrors || {}).map(([k, mi]) => {
        const [r, c] = parseCell(k);
        let z0 = p.baseT;
        if (pockets[k]) { z0 = zf; pocketList.push(`        (${pts(pockets[k])}, ${f(zf)}),`); }
        return `        ("${mi.color}", ${quadOf(r, c)}, ${pts(mirrorPoly(N, p, r, c, mi.dir))}, ${f(z0)}, ${f(top + p.wallH - z0)}),`;
      });
      // Letras hundidas: se restan del panel desde la superficie hacia arriba
      if (split && p.labels !== false) QUADS.forEach((_, qi) => panelLabelItems(b, p, qi).forEach((it) => pocketList.push(`        (${pts(it.poly)}, ${f(it.z0)}),`)));
      const labels = [];
      return `    [\n${walls}\n    ], [\n${blocks}\n    ], [\n${targets.join('\n')}\n    ], [\n${labels.join('\n')}\n    ], [\n${mirrors.join('\n')}\n    ], [\n${pocketList.join('\n')}\n    ],`;
    })();

    const pieces = split ? QUADS.map((q, qi) => {
      const reg = quadRegion(N, cs, q).map((v) => Math.max(-1e4, Math.min(1e4, v)));
      const fe = quadFeatures(N, p, qi);
      const cuts = fe.notches.map((n) => `(${pts(featurePoly(n, 1))}, -1, ${f(tL + 1)})`).join(', ');
      const adds = fe.tabs.map((t) => `(${pts(featurePoly(t, 0.6))}, 0, ${f(Math.max(0.2, tL - (p.jointClearZ ?? p.jointClear)))})`).join(', ');
      return `    (${qi}, "${q.id}", ${tup(reg)}, [${cuts}], [${adds}]),`;
    }).join('\n') : '    (-1, "", None, [], []),';

    const robot = robotItems(p).map((it) => `    (${pts(it.poly)}, ${f(it.z0)}, ${f(it.z1 - it.z0)}),`).join('\n');
    const colorRGB = Object.entries(COLORS).map(([k, v]) => `    "${k}": ${tup(v.rgb)},`).join('\n');

    return `# -*- coding: utf-8 -*-
# Macro generada por el taller de tableros de Rebote
# Uso: abre este archivo en FreeCAD (Archivo > Abrir) y pulsa "Ejecutar macro" (Ctrl+F6).
# Crea un documento nuevo con el tablero como sólidos reales (exportable a STEP/STL/3MF).
import FreeCAD as App
import Part

N = ${N}                     # casillas por lado
CS = ${f(cs)}                # tamaño de casilla (mm)
BASE_T = ${f(p.baseT)}       # grosor de la base (mm)
GROOVE_D = ${f(p.groove)}    # profundidad de ranuras (mm)
GROOVE_W = ${f(p.gap)}       # ancho de ranuras (mm)
WALL_T = ${f(p.wallT)}       # grosor de muro (mm)
FRAME_W = ${f(frameW(p))}     # ancho del marco exterior (mm)
WALL_H = ${f(p.wallH)}       # altura de muro (mm)
BLOCK_H = ${f(p.blockH)}     # altura del bloque central (mm)
TARGET_H = ${f(p.targetH)}   # relieve/profundidad de objetivos (mm)
INSERTS = ${usesInserts(p) ? 'True' : 'False'}   # True: objetivos y espejos son insertos a presión (piezas aparte)

# Tablero: (muros (x0, y0, x1, y1), casillas bloqueadas,
#           objetivos (color, cuadrante, polígono, z0, alto), etiquetas (cuadrante, polígono, z0, alto),
#           espejos: paredes diagonales de color (color, cuadrante, polígono, z0, alto),
#           huecos que se restan del panel (polígono, z0))
BOARD = (
${boardData}
)
# Marcas del marco (punto en filas/columnas pares, raya en impares, contadas desde el centro)
MARKS = [
${frameMarks(N, p).map((mk) => `    ${pts(mk.poly)},`).join('\n')}
]
# Piezas: (cuadrante, nombre, región, recortes, añadidos); recortes/añadidos: (polígono, z0, alto)
PIECES = [
${pieces}
]
ROBOT = [
${robot}
]
COLORS = {
${colorRGB}
}

M = WALL_T / 2.0
E = M + FRAME_W  # borde exterior del tablero
L = N * CS
TOP = BASE_T + GROOVE_D


def box(x0, y0, z0, x1, y1, z1):
    return Part.makeBox(x1 - x0, y1 - y0, z1 - z0, App.Vector(x0, y0, z0))


def prism(pts, z0, h):
    vs = [App.Vector(x, y, z0) for x, y in pts]
    return Part.Face(Part.makePolygon(vs + [vs[0]])).extrude(App.Vector(0, 0, h))


doc = App.newDocument("Rebote")


def add(name, shape, rgb, dx=0.0, dy=0.0):
    try:
        if shape.isNull() or shape.Volume < 1e-6:
            return
    except Exception:
        return
    obj = doc.addObject("Part::Feature", name)
    obj.Shape = shape
    obj.Placement = App.Placement(App.Vector(dx, dy, 0), App.Rotation())
    if App.GuiUp:
        obj.ViewObject.ShapeColor = rgb


def build_board(walls, blocks):
    board = box(-E, -E, 0, L + E, L + E, TOP)
    if GROOVE_D > 0 and GROOVE_W > 0:
        cuts = []
        for i in range(1, N):
            cuts.append(box(i * CS - GROOVE_W / 2, -M, BASE_T, i * CS + GROOVE_W / 2, L + M, TOP + 1))
            cuts.append(box(-M, i * CS - GROOVE_W / 2, BASE_T, L + M, i * CS + GROOVE_W / 2, TOP + 1))
        board = board.cut(cuts)
    raised = [box(x0, y0, BASE_T, x1, y1, TOP + WALL_H) for (x0, y0, x1, y1) in walls]
    raised += [box(x0, y0, BASE_T, x1, y1, TOP + BLOCK_H) for (x0, y0, x1, y1) in blocks]
    raised += [prism(pts, TOP, WALL_H) for pts in MARKS]
    return board.fuse(raised) if raised else board


walls, blocks, targets, labels, mirrors, pockets = BOARD
board = build_board(walls, blocks)
if pockets:
    board = board.cut([prism(pp, pz, 100) for pp, pz in pockets])
board = board.removeSplitter()
tshapes = [(c, q, prism(pp, z0, h)) for c, q, pp, z0, h in targets]
mpieces = [(c, q, prism(pp, z0, h)) for c, q, pp, z0, h in mirrors]
kind = "Insertos_" if INSERTS else ""

for qi, qname, reg, cuts, adds in PIECES:
    if reg is None:
        piece = board.copy()
    else:
        piece = board.common(box(reg[0], reg[1], -10, reg[2], reg[3], 1000))
    if cuts:
        piece = piece.cut([prism(c[0], c[1], c[2]) for c in cuts])
    adds = list(adds) + [(lp, lz, lh) for (lq, lp, lz, lh) in labels if lq == qi]
    if adds:
        piece = piece.fuse([prism(a[0], a[1], a[2]) for a in adds])
    if cuts or adds:
        piece = piece.removeSplitter()
    suffix = ("_" + qname) if qname else ""
    add("Tablero" + suffix, piece, (0.86, 0.83, 0.77))
    for color in COLORS:
        shapes = [s for c, q, s in tshapes if c == color and (qi < 0 or q == qi)]
        if shapes:
            add(kind + "Objetivos_" + color + suffix, Part.makeCompound(shapes), COLORS[color])
        mshapes = [s for c, q, s in mpieces if c == color and (qi < 0 or q == qi)]
        if mshapes:
            add(kind + "Espejos_" + color + suffix, Part.makeCompound(mshapes), COLORS[color])

robot = prism(*ROBOT[0]).fuse([prism(*r) for r in ROBOT[1:]]).removeSplitter()
add("Robot", robot, (0.6, 0.63, 0.68), -40, L / 2)

doc.recompute()
if App.GuiUp:
    import FreeCADGui
    FreeCADGui.activeDocument().activeView().viewIsometric()
    FreeCADGui.SendMsgToActiveView("ViewFit")
App.Console.PrintMessage("Tablero de Rebote generado.\\n")
`;
  }

  // ---------- Partida (contracts/core-api.md) ----------
  // Estado plano y serializable; las jugadas son acciones { type, … } que `apply` valida y aplica sobre una
  // copia. El tiempo llega en la acción (`at`, en ms) y el azar como semilla: aquí no hay reloj ni azar.
  // El solucionador no corre aquí: su resultado entra como la acción `solution`.
  const GAME_VERSION = 1, PROTO = 2, MAX_PLAYERS = 6, MAX_BID = 99, BID_MS = 60000;
  const FAIL_REASONS = ['gaveUp', 'outOfMoves', 'hostDecided', 'disconnected', 'absent'];
  const LOG_WHY = ['covered', 'impossible', 'none', 'revealed', 'nobody'];
  const NOTICES = ['covered-skip', 'covered-later', 'none-busy', 'unsolvable'];
  const SOL_STATUS = ['solved', 'none', 'impossible', 'timeout'];
  const DIR_NAMES = ['up', 'right', 'down', 'left'];
  const isInt = (v) => Number.isInteger(v);
  const intIn = (v, lo, hi) => (isInt(v) && v >= lo && v <= hi ? v : null);
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const cleanName = (s) => String(s ?? '').trim().slice(0, 20) || 'Sin nombre';

  function shuffle(a, rnd) {
    needRnd(rnd, 'shuffle');
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  // Orden de los objetivos para una semilla (el mismo que antes daba la interfaz).
  const deckFor = (targets, seed) => shuffle(Object.keys(targets).sort(), seededRandom(seed + '/objetivos'));
  const canReach = (t, name) => !!t && (t.color === 'multicolor' || t.color === name);
  const plainBoard = (b) => clone({ n: b.n, ...serializeBoard(b) });

  // El tablero de la partida va plano en el estado; para deslizar hace falta con Sets. Se reutiliza
  // mientras el objeto plano sea el mismo (apply no lo copia: el tablero no cambia durante la partida).
  const boardCache = new WeakMap();
  function boardOf(g) {
    let b = boardCache.get(g.board);
    if (!b) { b = deserializeBoard(g.board.n, g.board); boardCache.set(g.board, b); }
    return b;
  }
  const copyGame = (g) => { const c = clone({ ...g, board: null }); c.board = g.board; return c; };

  // Robots válidos para el tablero: los cinco, dentro y sin repetirse. `free`: además, fuera de las casillas
  // bloqueadas (para robots nuevos; al empezar se respetan los del tablero tal como estén).
  function cleanRobots(b, o, free = false) {
    if (!o || typeof o !== 'object') return null;
    const out = {}, used = new Set();
    for (const name of Object.keys(ROBOTS)) {
      const p = o[name];
      if (!Array.isArray(p) || intIn(p[0], 0, b.n - 1) == null || intIn(p[1], 0, b.n - 1) == null) return null;
      const k = p[0] + ':' + p[1];
      if (used.has(k) || (free && b.blocked.has(k))) return null;
      used.add(k); out[name] = [p[0], p[1]];
    }
    return out;
  }

  const goalKey = (g) => (g && !g.over ? g.deck[g.i] || null : null);
  const goalTarget = (g) => { const k = goalKey(g); return k ? boardOf(g).targets[k] || null : null; };
  const optimal = (g) => (g && g.sol && g.sol.status === 'solved' ? g.sol.moves.length : null);
  // Clasificación con varios: de más a menos fichas (empates en el orden de los jugadores); gana quien tenga
  // más, si tiene al menos una.
  function standings(g) {
    const rank = g.players.map((_, pi) => ({ pi, n: g.scores[pi] })).sort((a, b) => b.n - a.n);
    const top = rank.length ? rank[0].n : 0;
    return { rank, top, winners: top > 0 ? rank.filter((x) => x.n === top).map((x) => x.pi) : [] };
  }
  const currentPlayer = (g) => (g && g.multi && g.phase === 'demo' && g.turn < g.order.length ? g.order[g.turn] : null);

  // ¿Se puede mover un robot ahora? `by`: quien mueve (con varios, solo quien demuestra; sin `by`, quien sea).
  function canMove(g, by) {
    if (!g || g.over) return false;
    if (g.explore || g.playing) return true;
    if (g.solved) return false;
    if (!g.multi) return true;
    if (g.phase !== 'demo') return false;
    const cur = currentPlayer(g);
    if (cur == null || (by != null && by !== cur)) return false;
    return g.moves < g.bids[cur].n; // agotó su apuesta: espera el fallo
  }
  function canUndo(g, by) {
    if (!g || g.over || g.playing || !g.hist.length) return false;
    if (g.explore) return true;
    if (g.solved || (g.multi && g.phase !== 'demo')) return false;
    return !g.multi || by == null || by === currentPlayer(g);
  }

  function goalCovered(g, b, k) {
    const t = b.targets[k]; if (!t) return false;
    return Object.keys(g.robots).some((n) => canReach(t, n) && g.robots[n][0] + ':' + g.robots[n][1] === k);
  }
  // Empieza el objetivo g.deck[g.i]. Como en el juego de mesa: si su robot ya está encima, ese objetivo se
  // deja para después; si todos los que quedan lo están, se salta.
  function startRound(g, b) {
    if (goalCovered(g, b, g.deck[g.i])) {
      const k0 = g.deck[g.i];
      let tries = g.deck.length - g.i - 1;
      while (tries-- > 0 && goalCovered(g, b, g.deck[g.i])) g.deck.push(g.deck.splice(g.i, 1)[0]);
      if (goalCovered(g, b, g.deck[g.i])) {
        const k = g.deck[g.i];
        g.log.push({ k, moves: null, why: 'covered' });
        g.notice = { code: 'covered-skip', k };
        nextRound(g, b, false); return;
      }
      g.notice = { code: 'covered-later', k: k0 };
    }
    g.solved = false; g.explore = null; g.moves = 0; g.start = clone(g.robots);
    g.sol = null; g.revealed = false; g.playing = false; g.replay = null; g.hist = [];
    if (g.multi) { g.phase = 'bid'; g.bids = {}; g.timerEnd = null; g.order = []; g.turn = 0; g.failed = []; g.winner = null; }
    g.round++;
    g.stepAt = g.roundAt = g.now;
  }
  function stopExplore(g) {
    if (!g.explore) return;
    g.robots = g.explore.after; g.moves = g.explore.moves; g.hist = []; g.explore = null;
  }
  function nextRound(g, b, skipped) {
    stopExplore(g);
    if (skipped && !g.solved) g.log.push({ k: g.deck[g.i], moves: null });
    if (skipped) g.notice = null;
    g.i++;
    if (g.i >= g.deck.length) { g.over = true; return; }
    startRound(g, b);
  }
  function checkGoal(g, b, name) {
    const k = goalKey(g), t = k && b.targets[k];
    const here = g.robots[name][0] + ':' + g.robots[name][1] === k;
    if (g.explore && !g.playing && canReach(t, name) && here) g.explore.found = g.moves;
    if (g.solved || !canReach(t, name) || !here) return;
    g.solved = true; g.myMoves = g.moves; g.think = Math.round(g.now - g.roundAt);
    const opt = optimal(g);
    if (g.multi && !g.revealed) {
      const pi = g.order[g.turn];
      g.winner = pi; g.scores[pi]++; g.phase = 'done';
      g.log.push({ k, by: pi, moves: g.moves, bid: g.bids[pi].n, opt, ms: g.bids[pi].ms });
      return;
    }
    g.log.push(g.revealed ? { k, moves: null, why: 'revealed', opt } : { k, robot: name, moves: g.moves, opt, ms: g.think });
  }
  // En línea, a quien le toca demostrar y no está en la sala pierde el turno; si no queda nadie, nadie lo logró.
  function skipAbsent(g, present) {
    if (g.net && Array.isArray(present)) {
      const here = new Set(present.map(String));
      while (g.turn < g.order.length && !here.has(String(g.players[g.order[g.turn]].peer))) {
        g.failed.push(g.order[g.turn]);
        g.lastFail = { pi: g.order[g.turn], why: 'absent' };
        g.turn++;
      }
    }
    if (g.turn >= g.order.length) {
      g.phase = 'done'; g.solved = true; g.winner = null;
      g.log.push({ k: g.deck[g.i], moves: null, why: 'nobody' });
    }
  }
  // Demuestra primero la apuesta más baja; si empatan, la más antigua (s: orden en que se hicieron las apuestas).
  function startDemo(g, b, present) {
    g.order = Object.keys(g.bids).map(Number).sort((x, y) => g.bids[x].n - g.bids[y].n || g.bids[x].s - g.bids[y].s);
    g.phase = 'demo'; g.turn = 0; g.stepAt = g.now;
    g.robots = clone(g.start); g.moves = 0; g.hist = [];
    skipAbsent(g, present);
  }
  // ¿La solución lleva un robot válido al objetivo desde la posición inicial de la ronda?
  function solutionReaches(g, b, moves) {
    const k = goalKey(g), t = b.targets[k];
    let robots = clone(g.start), last = null;
    for (const m of moves) { robots[m.robot] = slide(b, robots, m.robot, m.dir); last = m.robot; }
    return !!last && canReach(t, last) && robots[last].join(':') === k;
  }

  // config: { board (plano: {n, walls, targets, blocked, mirrors}), robots, players: [{name, peer}] | null,
  //           net, bidMs, maxDepth, deck, i, at, id }. Devuelve null si el tablero no tiene objetivos.
  function newGame(seed, config = {}) {
    const raw = config.board || {};
    const b = deserializeBoard(evenSize(raw.n), raw);
    const keys = Object.keys(b.targets);
    if (!keys.length) return null;
    const deck = Array.isArray(config.deck) ? [...new Set([...config.deck.filter((k) => b.targets[k]), ...keys.sort()])] : deckFor(b.targets, seed);
    const players = Array.isArray(config.players) && config.players.length
      ? config.players.slice(0, MAX_PLAYERS).map((p) => ({ name: cleanName(p && p.name), peer: p && p.peer != null ? String(p.peer).slice(0, 64) : null })) : null;
    const at = Number.isFinite(config.at) ? config.at : 0;
    const robots = cleanRobots(b, config.robots) || randomRobots(b, seededRandom(seed + '/robots'));
    const g = {
      v: GAME_VERSION, id: isInt(config.id) ? config.id : 0, seed: String(seed ?? ''), board: plainBoard(b),
      deck, i: intIn(config.i, 0, deck.length - 1) ?? 0, round: 0, over: false,
      multi: !!players, net: !!(players && config.net), players, scores: players ? players.map(() => 0) : null,
      bidMs: intIn(config.bidMs, 1000, 600000) ?? BID_MS, maxDepth: intIn(config.maxDepth, 1, 40) ?? 12,
      robots, start: clone(robots), moves: 0, hist: [], solved: false, myMoves: null, think: null,
      revealed: false, playing: false, replay: null, sol: null, explore: null, notice: null, log: [], trail: null,
      now: at, roundAt: at, stepAt: at,
      phase: null, bids: {}, timerEnd: null, order: [], turn: 0, failed: [], winner: null, lastFail: null,
    };
    startRound(g, b);
    return g;
  }

  const E = (code) => ({ ok: false, error: { code } });
  // Aplica una acción. Devuelve { ok: true, game, events } con un estado nuevo, o { ok: false, error }
  // sin tocar el estado recibido.
  function apply(state, a) {
    if (!state || !a || typeof a !== 'object' || typeof a.type !== 'string') return E('bad-action');
    const g = copyGame(state), b = boardOf(g), events = [];
    if (Number.isFinite(a.at)) g.now = a.at;
    const by = a.by == null ? null : a.by;
    if (by != null && (!g.multi || intIn(by, 0, g.players.length - 1) == null)) return E('bad-player');
    const demoTurn = () => g.multi && g.phase === 'demo' && !g.explore && !g.playing;
    if (g.over && a.type !== 'seat') return E('game-over');
    switch (a.type) {
      case 'move': {
        if (!ROBOTS[a.robot] || !DIR_NAMES.includes(a.dir)) return E('bad-action');
        if (demoTurn() && by == null) return E('bad-player');
        if (!canMove(g, by)) return E(g.multi && g.phase === 'demo' && by !== currentPlayer(g) ? 'not-your-turn' : 'locked');
        const path = slidePath(b, g.robots, a.robot, a.dir), to = path[path.length - 1];
        if (to[0] === g.robots[a.robot][0] && to[1] === g.robots[a.robot][1]) return E('no-move');
        const exploring = !!g.explore;
        if (exploring ? !g.playing : !g.solved) g.hist.push(clone(g.robots));
        g.robots[a.robot] = to; g.moves++;
        if (!exploring) g.trail = { id: (g.trail ? g.trail.id : 0) + 1, name: a.robot, path };
        events.push({ type: 'move', robot: a.robot, path });
        checkGoal(g, b, a.robot);
        if (g.solved) events.push({ type: 'solved' });
        break;
      }
      case 'undo': {
        if (demoTurn() && by == null) return E('bad-player');
        if (!canUndo(g, by)) return E('locked');
        const was = g.robots;
        g.robots = g.hist.pop(); g.moves = Math.max(0, g.moves - 1);
        const moved = Object.keys(g.robots).filter((n) => was[n].join() !== g.robots[n].join());
        if (moved.length === 1) {
          const name = moved[0];
          for (const dir of ['up', 'down', 'left', 'right']) {
            const path = slidePath(b, g.robots, name, dir);
            if (path[path.length - 1].join() !== was[name].join()) continue;
            path.reverse();
            events.push({ type: 'move', robot: name, path });
            if (!g.explore) g.trail = { id: (g.trail ? g.trail.id : 0) + 1, name, path };
            break;
          }
        }
        break;
      }
      case 'solution': {
        const r = a.res;
        if (a.round !== g.round || g.sol) return E('stale');
        if (!r || !SOL_STATUS.includes(r.status)) return E('bad-action');
        const sol = { status: r.status };
        if (r.status === 'solved') {
          if (!Array.isArray(r.moves) || !r.moves.length || r.moves.length > 99 || !r.moves.every((m) => m && ROBOTS[m.robot] && DIR_NAMES.includes(m.dir))) return E('bad-action');
          sol.moves = r.moves.map((m) => ({ robot: m.robot, dir: m.dir }));
          if (!solutionReaches(g, b, sol.moves)) return E('bad-solution');
        } else sol.depth = intIn(r.depth, 0, 99) ?? 0;
        g.sol = sol;
        const busy = g.multi && (g.phase !== 'bid' || Object.keys(g.bids).length);
        if (r.status === 'none' && busy) g.notice = { code: 'none-busy' };
        else if (r.status === 'impossible' || r.status === 'none') {
          const k = goalKey(g);
          g.log.push({ k, moves: null, why: r.status });
          g.notice = { code: 'unsolvable', k };
          nextRound(g, b, false);
          events.push({ type: 'skipped', k });
        }
        break;
      }
      case 'reveal':
        if (g.multi || g.playing || g.solved || optimal(g) == null) return E('locked');
        g.revealed = true; g.playing = true; g.notice = null;
        g.robots = clone(g.start); g.moves = 0;
        break;
      case 'replay':
        if (g.playing || !g.solved || g.revealed || optimal(g) == null) return E('locked');
        g.playing = true; g.notice = null; g.replay = { after: clone(g.robots), moves: g.moves };
        g.robots = clone(g.start); g.moves = 0;
        break;
      case 'playEnd':
        if (!g.playing) return E('locked');
        g.playing = false;
        if (g.replay) { g.robots = g.replay.after; g.moves = g.replay.moves; g.replay = null; }
        break;
      case 'explore':
        if (!g.solved || g.playing || g.explore) return E('locked');
        g.explore = { after: clone(g.robots), moves: g.moves, found: null };
        g.robots = clone(g.start); g.moves = 0; g.hist = [];
        break;
      case 'stopExplore':
        if (!g.explore || g.playing) return E('locked');
        stopExplore(g);
        break;
      case 'retry':
        if (g.playing || (g.solved && !g.explore) || (g.multi && !g.explore)) return E('locked');
        g.robots = clone(g.start); g.moves = 0; g.hist = [];
        break;
      case 'next':
        if (g.playing || (g.multi && g.phase === 'demo')) return E('locked');
        nextRound(g, b, true);
        break;
      case 'end':
        if (g.playing) return E('locked');
        stopExplore(g);
        g.over = true;
        break;
      case 'reposition': {
        if (g.playing || (g.multi && (g.phase !== 'bid' || g.timerEnd))) return E('locked');
        const robots = cleanRobots(b, a.robots, true);
        if (!robots) return E('bad-action');
        g.robots = robots; g.moves = 0;
        startRound(g, b);
        break;
      }
      case 'bid': {
        if (!g.multi || g.phase !== 'bid') return E('wrong-phase');
        if (by == null) return E('bad-player');
        const n = Math.round(Number(a.n));
        if (!(n >= 1 && n <= MAX_BID)) return E('bad-bid');
        const cur = g.bids[by];
        if (cur && n >= cur.n) return E('bid-not-lower'); // solo se puede bajar la apuesta
        g.bids[by] = { n, t: g.now, ms: Math.round(g.now - g.roundAt), s: 1 + Object.values(g.bids).reduce((m, x) => Math.max(m, x.s || 0), 0) };
        if (!g.timerEnd) g.timerEnd = g.now + g.bidMs;
        break;
      }
      case 'endBids': case 'timeUp':
        if (!g.multi || g.phase !== 'bid') return E('wrong-phase');
        if (!Object.keys(g.bids).length) return E('no-bids');
        if (a.type === 'timeUp' && !(g.timerEnd && g.now >= g.timerEnd)) return E('too-soon');
        startDemo(g, b, a.present);
        break;
      case 'fail': {
        if (!g.multi || g.phase !== 'demo' || g.solved) return E('wrong-phase');
        const turn = a.turn == null ? g.turn : a.turn;
        if (turn !== g.turn) return E('stale'); // ese turno ya terminó
        if (!FAIL_REASONS.includes(a.reason)) return E('bad-action');
        const cur = currentPlayer(g);
        if (by != null && by !== cur) return E('not-your-turn');
        if (a.reason === 'outOfMoves' && g.moves < g.bids[cur].n) return E('too-soon');
        g.failed.push(cur);
        g.lastFail = { pi: cur, why: a.reason };
        g.robots = clone(g.start); g.moves = 0; g.hist = [];
        g.turn++; g.stepAt = g.now;
        skipAbsent(g, a.present);
        break;
      }
      case 'seat': { // en línea: quien vuelve recupera su lugar por nombre; quien llega nuevo se suma al final
        if (!g.net || g.over) return E('wrong-phase');
        if (!Array.isArray(a.present)) return E('bad-action');
        const present = a.present.filter((p) => p && p.peer != null).map((p) => ({ peer: String(p.peer).slice(0, 64), name: cleanName(p.name) }));
        const here = new Set(present.map((p) => p.peer));
        for (const p of present) {
          if (g.players.some((x) => x.peer === p.peer)) continue;
          const seat = g.players.find((x) => x.name === p.name && !here.has(x.peer));
          if (seat) { seat.peer = p.peer; events.push({ type: 'seat', name: p.name }); }
          else if (g.players.length < MAX_PLAYERS) {
            g.players.push({ name: p.name, peer: p.peer }); g.scores.push(0);
            events.push({ type: 'join', name: p.name });
          }
        }
        break;
      }
      default: return E('bad-action');
    }
    return { ok: true, game: g, events };
  }
  const validate = (g, a) => { const r = apply(g, a); return r.ok ? null : r.error; };

  // ---------- Red (contracts/net-protocol.md) ----------
  // Lo que el anfitrión manda: su estado sin el tablero (va aparte) y sin lo que solo ve él (explorar,
  // reproducir la solución en su pantalla).
  function netView(g) {
    const v = copyGame(g);
    delete v.board;
    if (v.explore) { v.robots = v.explore.after; v.moves = v.explore.moves; v.explore = null; }
    v.playing = false; v.replay = null;
    return v;
  }
  function hostStateMsg(g, seq, now) {
    return { proto: PROTO, seq, now, game: netView(g) };
  }
  // Estado de partida que llega de fuera: se reconstruye campo por campo con tipos y rangos.
  // Devuelve null si no sirve (o si el tablero del anfitrión aún no llegó).
  function sanitizeGame(o, boardPlain, offset = 0) {
    if (!o || typeof o !== 'object' || !boardPlain) return null;
    const b = deserializeBoard(evenSize(boardPlain.n), boardPlain), N = b.n;
    if (!Array.isArray(o.deck) || !o.deck.length || o.deck.length > 400) return null;
    const deck = [...new Set(o.deck.map(String).filter((k) => b.targets[k]))];
    if (deck.length !== o.deck.length) return null;
    if (!Array.isArray(o.players) || !o.players.length) return null;
    const players = o.players.slice(0, MAX_PLAYERS).map((p) => ({ name: cleanName(p && p.name), peer: p && p.peer != null ? String(p.peer).slice(0, 64) : null }));
    const np = players.length, idx = (v) => intIn(v, 0, np - 1);
    const cell = (p) => Array.isArray(p) && intIn(p[0], 0, N - 1) != null && intIn(p[1], 0, N - 1) != null;
    const robotsOf = (r) => { if (!r || typeof r !== 'object') return null; const out = {}; for (const k of Object.keys(ROBOTS)) { if (!cell(r[k])) return null; out[k] = [r[k][0], r[k][1]]; } return out; };
    const robots = robotsOf(o.robots); if (!robots) return null;
    const time = (v) => (Number.isFinite(v) && Math.abs(v) < 1e15 ? v + offset : null);
    const bids = {};
    for (const [k, v] of Object.entries(o.bids && typeof o.bids === 'object' ? o.bids : {}))
      if (idx(+k) != null && v && intIn(v.n, 1, MAX_BID) != null) bids[+k] = { n: v.n, t: time(v.t) ?? 0, ms: intIn(v.ms, 0, 864e5), s: intIn(v.s, 0, 1e6) ?? 0 };
    let sol = null;
    if (o.sol && typeof o.sol === 'object' && SOL_STATUS.includes(o.sol.status)) {
      sol = { status: o.sol.status };
      if (o.sol.status === 'solved') {
        sol.moves = (Array.isArray(o.sol.moves) ? o.sol.moves : []).slice(0, 99).filter((m) => m && ROBOTS[m.robot] && DIR_NAMES.includes(m.dir)).map((m) => ({ robot: m.robot, dir: m.dir }));
        if (!sol.moves.length) sol = null;
      } else sol.depth = intIn(o.sol.depth, 0, 99) ?? 0;
    }
    const keyOk = (k) => typeof k === 'string' && !!b.targets[k];
    const notice = o.notice && NOTICES.includes(o.notice.code) ? { code: o.notice.code, ...(keyOk(o.notice.k) ? { k: o.notice.k } : {}) } : null;
    const log = (Array.isArray(o.log) ? o.log : []).slice(0, 400).filter((e) => e && keyOk(e.k)).map((e) => {
      const out = { k: e.k, moves: intIn(e.moves, 0, 999) };
      if (idx(e.by) != null) out.by = e.by;
      if (ROBOTS[e.robot]) out.robot = e.robot;
      for (const f of ['bid', 'opt']) if (intIn(e[f], 0, 99) != null) out[f] = e[f];
      if (intIn(e.ms, 0, 864e5) != null) out.ms = e.ms;
      if (LOG_WHY.includes(e.why)) out.why = e.why;
      return out;
    });
    const hist = (Array.isArray(o.hist) ? o.hist : []).slice(-999).map(robotsOf).filter(Boolean);
    const i = intIn(o.i, 0, deck.length) ?? 0;
    const trail = o.trail && intIn(o.trail.id, 0, 1e9) != null && ROBOTS[o.trail.name] && Array.isArray(o.trail.path)
      ? { id: o.trail.id, name: o.trail.name, path: o.trail.path.slice(0, 4 * N * N).filter(cell).map((p) => [p[0], p[1]]) } : null;
    const lastFail = o.lastFail && idx(o.lastFail.pi) != null && FAIL_REASONS.includes(o.lastFail.why) ? { pi: o.lastFail.pi, why: o.lastFail.why } : null;
    const now = time(o.now) ?? 0;
    return {
      v: GAME_VERSION, id: intIn(o.id, 0, Number.MAX_SAFE_INTEGER) ?? 0, seed: String(o.seed ?? '').slice(0, 40), board: plainBoard(b),
      deck, i, round: intIn(o.round, 0, 1e9) ?? 0, over: !!o.over || i >= deck.length,
      multi: true, net: true, players, scores: players.map((_, j) => intIn(o.scores && o.scores[j], 0, 999) ?? 0),
      bidMs: intIn(o.bidMs, 1000, 600000) ?? BID_MS, maxDepth: intIn(o.maxDepth, 1, 40) ?? 12,
      robots, start: robotsOf(o.start) || clone(robots), moves: intIn(o.moves, 0, 999) ?? 0, hist,
      solved: !!o.solved, myMoves: intIn(o.myMoves, 0, 999), think: intIn(o.think, 0, 864e5),
      revealed: false, playing: false, replay: null, sol, explore: null, notice, log, trail,
      now, roundAt: time(o.roundAt) ?? now, stepAt: time(o.stepAt) ?? now,
      phase: ['bid', 'demo', 'done'].includes(o.phase) ? o.phase : 'bid', bids,
      timerEnd: time(o.timerEnd), order: (Array.isArray(o.order) ? o.order : []).map(idx).filter((v) => v != null),
      turn: intIn(o.turn, 0, np) ?? 0, failed: (Array.isArray(o.failed) ? o.failed : []).map(idx).filter((v) => v != null),
      winner: idx(o.winner), lastFail,
    };
  }
  // Mensaje de estado del anfitrión. `localNow`: el reloj del invitado, para pasar los tiempos a su reloj.
  // Nunca lanza: { ok: true, game } | { ok: true, lobby } | { ok: true, closed } | { ok: false, code: 'proto' | 'bad-message' }.
  function parseHostState(msg, boardPlain, localNow) {
    if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return { ok: false, code: 'bad-message' };
    if (msg.proto !== PROTO) return { ok: false, code: 'proto', proto: msg.proto ?? null };
    if (msg.closed) return { ok: true, closed: true };
    if (msg.lobby) return { ok: true, lobby: true };
    if (!Number.isFinite(msg.now)) return { ok: false, code: 'bad-message' };
    try {
      const game = sanitizeGame(msg.game, boardPlain, Number.isFinite(localNow) ? localNow - msg.now : 0);
      return game ? { ok: true, game, seq: intIn(msg.seq, 0, 1e12) ?? 0 } : { ok: false, code: 'bad-message' };
    } catch { return { ok: false, code: 'bad-message' }; }
  }
  // Lo que manda un invitado al anfitrión (temas 'bid' y 'act'). Nunca lanza. El anfitrión añade `by`.
  function parseIntent(topic, msg) {
    if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return { ok: false, code: 'bad-message' };
    if (msg.proto !== PROTO) return { ok: false, code: 'proto' };
    if (topic === 'bid') return typeof msg.n === 'number' && Number.isFinite(msg.n) ? { ok: true, action: { type: 'bid', n: msg.n } } : { ok: false, code: 'bad-message' };
    if (topic !== 'act') return { ok: false, code: 'bad-message' };
    if (msg.a === 'move') return ROBOTS[msg.robot] && DIR_NAMES.includes(msg.dir) ? { ok: true, action: { type: 'move', robot: msg.robot, dir: msg.dir } } : { ok: false, code: 'bad-message' };
    if (msg.a === 'undo') return { ok: true, action: { type: 'undo' } };
    if (msg.a === 'fail') return { ok: true, action: { type: 'fail', reason: 'gaveUp' } };
    return { ok: false, code: 'bad-message' };
  }

  const api = {
    COLORS, SHAPES, ROBOTS, MIRROR_COLORS, DEFAULT_PARAMS, QUADS,
    seededRandom, evenSize, encodeState, decodeState, newBoard, resetCenter, CLASSIC_PREFIX, CLASSIC_ORDERS, classicBoard, isClassicSeed, projectFromSeed, randomBoard, clampToSize,
    newProject, serializeProject, deserializeProject, setSize, randomRobots, slide, slidePath, solve, solverSpec, solverResult, solverSource, solveSpec: (spec) => SOLVER.solve(spec),
    hKey, vKey, isOuter, hasWall, allWallEdges, shapeUnit, markIsDot, edgeM,
    buildItems, buildModel, robotItems, itemTris, trisOf, triangulate,
    stlBinary, stlFiles, robotStl, freecadMacro, isSplit, zip, colorChangePlan, surfaceZ, isInlay, usesInserts, filamentOf, FILAMENTS, FILAMENT_NAMES, threeMf,
    GAME_VERSION, PROTO, MAX_PLAYERS, FAIL_REASONS, shuffle, deckFor, plainBoard, newGame, apply, validate, canMove, canUndo,
    goalKey, goalTarget, optimal, currentPlayer, standings, canReach, netView, hostStateMsg, sanitizeGame, parseHostState, parseIntent,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RRCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
