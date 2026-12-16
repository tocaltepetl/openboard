// Comarca: núcleo de reglas. Puro: sin pantalla, red, almacenamiento, reloj ni azar externo.
// En el navegador queda como ComarcaCore global; en Node se carga con require("./core.js").
// Está escrito como una fábrica autocontenida para poder serializarla (source) y crear un Worker.
(function () {
  function ComarcaCoreFactory() {
    'use strict';

    // ------------------------------------------------------------------ Constantes
    const RESOURCES = ['wood', 'brick', 'ore', 'wheat', 'sheep'];
    const TILE_TYPES = RESOURCES.concat(['desert']);
    const TILE_COUNTS = { wood: 4, wheat: 4, sheep: 4, brick: 3, ore: 3, desert: 1 };
    const NUMBER_TOKENS = [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12];
    const PORT_TYPES = ['any', 'any', 'any', 'any'].concat(RESOURCES);
    const PORT_KINDS = ['any'].concat(RESOURCES);
    const COSTS = {
      road: { wood: 1, brick: 1 },
      settlement: { wood: 1, brick: 1, wheat: 1, sheep: 1 },
      city: { wheat: 2, ore: 3 },
      card: { wheat: 1, sheep: 1, ore: 1 },
    };
    const PIECES = { roads: 15, settlements: 5, cities: 4 };
    const BANK_START = 19;
    const DECK = { knight: 14, vp: 5, roads: 2, plenty: 2, monopoly: 2 };
    const CARD_TYPES = ['knight', 'vp', 'roads', 'plenty', 'monopoly'];
    const VP_TO_WIN = 10;
    const LONGEST_MIN = 5;
    const ARMY_MIN = 3;
    const SEED_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
    const SEED_LENGTH = 6;
    const FORMAT_VERSION = 1;
    const PROTO = 1;
    const LOG_MAX = 200;
    const PIPS = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1 };
    const ERROR_CODES = ['bad-action', 'not-your-turn', 'wrong-phase', 'bad-index', 'occupied',
      'distance-rule', 'not-connected', 'no-pieces', 'not-enough-resources', 'bank-empty',
      'deck-empty', 'card-not-playable', 'card-already-played', 'same-robber-tile', 'no-victim',
      'bad-discard', 'bad-trade', 'offer-closed', 'game-over'];
    const ACTION_REVEALS = {
      placeSettlement: false, placeRoad: false, roll: true, discard: true, moveRobber: false,
      steal: true, buildRoad: false, buildSettlement: false, buildCity: false, buyCard: true,
      playKnight: false, playRoads: false, playPlenty: false, playMonopoly: true, bankTrade: false,
      offerTrade: false, respondTrade: false, confirmTrade: true, cancelTrade: false,
      endTurn: true, timeoutSkip: true, setSeatKind: true,
    };

    function CoreError(code, detail) {
      const e = new Error(code + (detail ? ': ' + detail : ''));
      e.code = code;
      e.name = 'CoreError';
      return e;
    }

    const isInt = (n) => typeof n === 'number' && Number.isInteger(n);
    const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
    const emptyRes = () => ({ wood: 0, brick: 0, ore: 0, wheat: 0, sheep: 0 });
    const emptyCards = () => ({ knight: 0, vp: 0, roads: 0, plenty: 0, monopoly: 0 });
    const sumRes = (r) => (r ? RESOURCES.reduce((a, k) => a + (r[k] || 0), 0) : 0);
    function deep(o) {
      if (o === null || typeof o !== 'object') return o;
      if (Array.isArray(o)) { const a = new Array(o.length); for (let i = 0; i < o.length; i++) a[i] = deep(o[i]); return a; }
      const r = {};
      for (const k in o) if (o[k] !== undefined) r[k] = deep(o[k]);
      return r;
    }
    // Copia estructural. Los eventos del registro no se mutan nunca, así que se comparten.
    function clone(s) {
      if (!s || typeof s !== 'object' || !Array.isArray(s.log)) return deep(s);
      const r = {};
      for (const k in s) if (s[k] !== undefined) r[k] = k === 'log' ? s.log.slice() : deep(s[k]);
      return r;
    }

    // ------------------------------------------------------------------ Azar
    function fnv1a(text) {
      let h = 0x811c9dc5;
      const s = String(text);
      for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 0x01000193) >>> 0;
      }
      return h >>> 0;
    }
    // Paso puro de mulberry32: del estado (uint32) a {value en [0,1), rng siguiente}.
    function next(rng) {
      const a = (rng + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return { value: ((t ^ (t >>> 14)) >>> 0) / 4294967296, rng: a };
    }
    function shuffle(arr, rng) {
      const a = arr.slice();
      let r = rng >>> 0;
      for (let i = a.length - 1; i > 0; i--) {
        const n = next(r);
        r = n.rng;
        const j = Math.floor(n.value * (i + 1));
        const t = a[i]; a[i] = a[j]; a[j] = t;
      }
      return { array: a, rng: r };
    }
    // Azar del flujo de la partida (muta el estado ya copiado).
    function draw(s) {
      const n = next(s.rng);
      s.rng = n.rng;
      return n.value;
    }
    function newSeed(rand32) {
      let out = '';
      for (let i = 0; i < SEED_LENGTH; i++) out += SEED_ALPHABET[(rand32() >>> 0) % SEED_ALPHABET.length];
      return out;
    }
    function parseSeed(text) {
      if (typeof text !== 'string') return null;
      const s = text.replace(/\s+/g, '').toUpperCase();
      if (s.length !== SEED_LENGTH) return null;
      for (const ch of s) if (SEED_ALPHABET.indexOf(ch) < 0) return null;
      return s;
    }

    // ------------------------------------------------------------------ Geometría
    // Hexágonos de punta arriba, radio 1, coordenadas axiales (q, r) de radio 2, en espiral desde
    // la esquina superior izquierda en el sentido del reloj, y la casilla central al final.
    const GEOMETRY = (function buildGeometry() {
      const SQ3 = Math.sqrt(3);
      const coords = [];
      const dirs = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
      for (const radius of [2, 1]) {
        let q = 0, r = -radius;
        for (const d of dirs) for (let k = 0; k < radius; k++) { coords.push([q, r]); q += d[0]; r += d[1]; }
      }
      coords.push([0, 0]);
      const tiles = coords.map(([q, r]) => ({ q, r, x: SQ3 * (q + r / 2), y: 1.5 * r, vertices: [], edges: [], neighbors: [] }));
      tiles.forEach((t, i) => {
        tiles.forEach((u, j) => {
          const dq = t.q - u.q, dr = t.r - u.r;
          if (i !== j && (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2 === 1) t.neighbors.push(j);
        });
      });
      const key = (x, y) => Math.round(x * 1000) + ',' + Math.round(y * 1000);
      const vmap = new Map();
      const rawV = [];
      tiles.forEach((t) => {
        for (let i = 0; i < 6; i++) {
          const ang = (Math.PI / 180) * (60 * i - 90);
          const x = t.x + Math.cos(ang), y = t.y + Math.sin(ang);
          const k = key(x, y);
          if (!vmap.has(k)) { vmap.set(k, rawV.length); rawV.push({ x, y }); }
        }
      });
      // Índices estables: de arriba abajo y de izquierda a derecha.
      const order = rawV.map((v, i) => i).sort((a, b) => (Math.round(rawV[a].y * 1000) - Math.round(rawV[b].y * 1000)) || (rawV[a].x - rawV[b].x));
      const remap = []; order.forEach((old, nw) => { remap[old] = nw; });
      const vertices = order.map((old) => ({ x: rawV[old].x, y: rawV[old].y, tiles: [], vertices: [], edges: [] }));
      const emap = new Map();
      const rawE = [];
      tiles.forEach((t, ti) => {
        const vs = [];
        for (let i = 0; i < 6; i++) {
          const ang = (Math.PI / 180) * (60 * i - 90);
          vs.push(remap[vmap.get(key(t.x + Math.cos(ang), t.y + Math.sin(ang)))]);
        }
        t.vertices = vs;
        vs.forEach((v) => vertices[v].tiles.push(ti));
        for (let i = 0; i < 6; i++) {
          const a = Math.min(vs[i], vs[(i + 1) % 6]), b = Math.max(vs[i], vs[(i + 1) % 6]);
          const k = a + '-' + b;
          if (!emap.has(k)) { emap.set(k, rawE.length); rawE.push({ a, b, tiles: [] }); }
          rawE[emap.get(k)].tiles.push(ti);
        }
      });
      const midY = (e) => (vertices[e.a].y + vertices[e.b].y) / 2;
      const midX = (e) => (vertices[e.a].x + vertices[e.b].x) / 2;
      const eorder = rawE.map((e, i) => i).sort((i, j) => (Math.round(midY(rawE[i]) * 1000) - Math.round(midY(rawE[j]) * 1000)) || (midX(rawE[i]) - midX(rawE[j])));
      const edges = eorder.map((old) => {
        const e = rawE[old];
        const A = vertices[e.a], B = vertices[e.b];
        return { vertices: [e.a, e.b], tiles: e.tiles.slice(), x: (A.x + B.x) / 2, y: (A.y + B.y) / 2, angle: Math.atan2(B.y - A.y, B.x - A.x) * 180 / Math.PI };
      });
      edges.forEach((e, ei) => {
        const [a, b] = e.vertices;
        vertices[a].edges.push(ei); vertices[b].edges.push(ei);
        vertices[a].vertices.push(b); vertices[b].vertices.push(a);
        e.tiles.forEach((ti) => tiles[ti].edges.push(ei));
      });
      // Puertos: 9 posiciones fijas sobre aristas costeras, repartidas alrededor de la isla.
      const coast = edges.map((e, i) => i).filter((i) => edges[i].tiles.length === 1);
      const polar = (i) => { const a = Math.atan2(edges[i].x, -edges[i].y); return a < 0 ? a + 2 * Math.PI : a; };
      coast.sort((i, j) => polar(i) - polar(j));
      const picks = [0, 3, 7, 10, 13, 17, 20, 23, 27];
      const ports = picks.map((p) => {
        const ei = coast[p], e = edges[ei], t = tiles[e.tiles[0]];
        const dx = e.x - t.x, dy = e.y - t.y, len = Math.hypot(dx, dy);
        return { edge: ei, vertices: e.vertices.slice(), x: e.x + (dx / len) * 0.55, y: e.y + (dy / len) * 0.55, angle: e.angle };
      });
      const vertexPort = new Array(vertices.length).fill(-1);
      ports.forEach((p, pi) => p.vertices.forEach((v) => { vertexPort[v] = pi; }));
      return { tiles, vertices, edges, ports, vertexPort, coast };
    })();
    const NT = GEOMETRY.tiles.length, NV = GEOMETRY.vertices.length, NE = GEOMETRY.edges.length, NP = GEOMETRY.ports.length;

    // ------------------------------------------------------------------ Tablero
    function adjacent68(tiles) {
      for (let i = 0; i < NT; i++) {
        const n = tiles[i].number;
        if (n !== 6 && n !== 8) continue;
        for (const j of GEOMETRY.tiles[i].neighbors) {
          const m = tiles[j].number;
          if (m === 6 || m === 8) return true;
        }
      }
      return false;
    }
    function generateBoard(seed) {
      const sd = parseSeed(seed);
      if (!sd) throw CoreError('bad-action', 'semilla');
      let rng = fnv1a(sd + '/tablero');
      const types = [];
      for (const t of TILE_TYPES) for (let i = 0; i < TILE_COUNTS[t]; i++) types.push(t);
      let sh = shuffle(types, rng); rng = sh.rng;
      const tt = sh.array;
      let tiles = null;
      for (let attempt = 0; attempt < 1000 && !tiles; attempt++) {
        sh = shuffle(NUMBER_TOKENS, rng); rng = sh.rng;
        let k = 0;
        const cand = tt.map((type) => ({ type, number: type === 'desert' ? null : sh.array[k++] }));
        if (!adjacent68(cand)) tiles = cand;
      }
      if (!tiles) tiles = repair68(tt.map((type) => ({ type, number: null })));
      sh = shuffle(PORT_TYPES, rng);
      return { tiles, ports: sh.array, origin: 'seed' };
    }
    // Respaldo determinista (en la práctica nunca se usa): reparte los números evitando 6/8 juntos.
    function repair68(tiles) {
      const prod = tiles.map((t, i) => i).filter((i) => tiles[i].type !== 'desert');
      const reds = [6, 6, 8, 8], rest = NUMBER_TOKENS.filter((n) => n !== 6 && n !== 8);
      const used = new Set();
      for (const i of prod) {
        if (!reds.length) break;
        if (GEOMETRY.tiles[i].neighbors.some((j) => used.has(j))) continue;
        tiles[i].number = reds.shift(); used.add(i);
      }
      for (const i of prod) if (tiles[i].number === null) tiles[i].number = rest.shift();
      return tiles;
    }
    function validateBoard(board, opts) {
      const strict = !!(opts && opts.strict);
      if (!isObj(board) || !Array.isArray(board.tiles) || !Array.isArray(board.ports)) return 'bad-action';
      if (board.tiles.length !== NT || board.ports.length !== NP) return 'bad-index';
      if (board.origin !== 'seed' && board.origin !== 'custom') return 'bad-action';
      let productive = 0;
      const counts = {}, nums = [];
      for (const t of board.tiles) {
        if (!isObj(t) || TILE_TYPES.indexOf(t.type) < 0) return 'bad-action';
        if (t.type === 'desert') { if (t.number !== null) return 'bad-action'; }
        else {
          if (!isInt(t.number) || t.number < 2 || t.number > 12 || t.number === 7) return 'bad-action';
          productive++; nums.push(t.number);
        }
        counts[t.type] = (counts[t.type] || 0) + 1;
      }
      for (const p of board.ports) if (PORT_KINDS.indexOf(p) < 0) return 'bad-action';
      if (productive < 1) return 'bad-action';
      if (strict) {
        for (const t of TILE_TYPES) if ((counts[t] || 0) !== TILE_COUNTS[t]) return 'bad-action';
        const a = nums.slice().sort((x, y) => x - y).join(','), b = NUMBER_TOKENS.slice().sort((x, y) => x - y).join(',');
        if (a !== b) return 'bad-action';
        if (adjacent68(board.tiles)) return 'bad-action';
        const pc = {}; board.ports.forEach((p) => { pc[p] = (pc[p] || 0) + 1; });
        if (pc.any !== 4 || RESOURCES.some((r) => pc[r] !== 1)) return 'bad-action';
      }
      return null;
    }
    function boardWarnings(board) {
      const w = [];
      if (validateBoard(board, { strict: false })) return w;
      if (adjacent68(board.tiles)) w.push('adjacent-6-8');
      const counts = {};
      board.tiles.forEach((t) => { counts[t.type] = (counts[t.type] || 0) + 1; });
      const nums = board.tiles.filter((t) => t.number !== null).map((t) => t.number).sort((a, b) => a - b).join(',');
      const pc = {}; board.ports.forEach((p) => { pc[p] = (pc[p] || 0) + 1; });
      const standard = TILE_TYPES.every((t) => (counts[t] || 0) === TILE_COUNTS[t]) &&
        nums === NUMBER_TOKENS.slice().sort((a, b) => a - b).join(',') &&
        pc.any === 4 && RESOURCES.every((r) => pc[r] === 1);
      if (!standard) w.push('nonstandard');
      if (RESOURCES.some((r) => !counts[r])) w.push('missing-resource');
      return w;
    }

    // ------------------------------------------------------------------ Partida
    // Texto de chat: sin caracteres de control, espacios juntos, de 1 a CHAT_MAX caracteres.
    const CHAT_MAX = 200;
    function cleanChat(t) {
      if (typeof t !== 'string') return null;
      const s = t.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
      if (s.length < 1) return null;
      return Array.from(s).slice(0, CHAT_MAX).join('');
    }
    // Letra de un jugador: un solo carácter, letra o número, en mayúscula (opcional; sin ella se usa A–D por color).
    function cleanLetter(x) {
      if (typeof x !== 'string') return null;
      const ch = Array.from(x.trim().toLocaleUpperCase('es'));
      return ch.length === 1 && /^[\p{L}\p{N}]$/u.test(ch[0]) ? ch[0] : null;
    }
    function cleanName(n) {
      if (typeof n !== 'string') return null;
      const s = n.replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim();
      if (s.length < 1 || s.length > 20) return null;
      return s;
    }
    function newGame(cfg) {
      if (!isObj(cfg)) throw CoreError('bad-action', 'config');
      const seed = parseSeed(cfg.seed);
      if (!seed) throw CoreError('bad-action', 'semilla');
      const mode = cfg.mode === undefined ? 'local' : cfg.mode;
      if (['local', 'ai', 'online'].indexOf(mode) < 0) throw CoreError('bad-action', 'modo');
      if (!Array.isArray(cfg.players) || cfg.players.length < 3 || cfg.players.length > 4) throw CoreError('bad-action', 'jugadores');
      const colors = new Set(), letters = new Set();
      const players = cfg.players.map((p) => {
        if (!isObj(p)) throw CoreError('bad-action', 'jugador');
        const name = cleanName(p.name);
        if (!name) throw CoreError('bad-action', 'nombre');
        if (!isInt(p.color) || p.color < 0 || p.color > 3 || colors.has(p.color)) throw CoreError('bad-action', 'color');
        colors.add(p.color);
        let letter = null;
        if (p.letter !== undefined && p.letter !== null) {
          letter = cleanLetter(p.letter);
          if (!letter || letters.has(letter)) throw CoreError('bad-action', 'letra');
          letters.add(letter);
        }
        const kind = p.kind === undefined ? 'human' : p.kind;
        if (['human', 'ai', 'remote'].indexOf(kind) < 0) throw CoreError('bad-action', 'tipo');
        let aiLevel = null;
        if (kind === 'ai') {
          aiLevel = p.aiLevel === undefined || p.aiLevel === null ? 'normal' : p.aiLevel;
          if (aiLevel !== 'easy' && aiLevel !== 'normal') throw CoreError('bad-action', 'nivel');
        } else if (p.aiLevel !== undefined && p.aiLevel !== null) throw CoreError('bad-action', 'nivel');
        const out = {
          name, color: p.color, kind, aiLevel,
          hand: emptyRes(), cards: emptyCards(), newCards: emptyCards(),
          played: { knight: 0, roads: 0, plenty: 0, monopoly: 0 },
          pieces: { roads: PIECES.roads, settlements: PIECES.settlements, cities: PIECES.cities },
          ports: [],
        };
        if (letter) out.letter = letter; // solo si se eligió: así las partidas de antes quedan idénticas
        return out;
      });
      // Quién coloca y juega primero (0 si no se dice).
      const first = cfg.first === undefined || cfg.first === null ? 0 : cfg.first;
      if (!isInt(first) || first < 0 || first >= players.length) throw CoreError('bad-action', 'primero');
      let board;
      if (cfg.board !== undefined && cfg.board !== null) {
        const err = validateBoard(cfg.board, { strict: cfg.board.origin === 'seed' });
        if (err) throw CoreError(err, 'tablero');
        board = clone(cfg.board);
      } else board = generateBoard(seed);
      let robber = board.tiles.findIndex((t) => t.type === 'desert');
      if (robber < 0) robber = NT - 1;
      const deckList = [];
      for (const c of CARD_TYPES) for (let i = 0; i < DECK[c]; i++) deckList.push(c);
      const sh = shuffle(deckList, fnv1a(seed + '/juego'));
      const bank = emptyRes();
      RESOURCES.forEach((r) => { bank[r] = BANK_START; });
      return {
        v: FORMAT_VERSION, seed, config: Object.assign({ players: players.length, mode }, first ? { first } : {}), // solo si no es 0: las partidas de antes quedan idénticas
        board, robber, players,
        buildings: new Array(NV).fill(null), roads: new Array(NE).fill(null),
        bank, deck: sh.array, rng: sh.rng,
        turn: 0, current: first, phase: 'setup',
        setup: { step: 0, need: 'settlement', lastVertex: null },
        dice: null, rolled: false, pendingDiscard: {}, cardPlayedThisTurn: false, freeRoads: 0,
        offer: null, offerSeq: 0,
        longest: { holder: null, length: 0 }, army: { holder: null, size: 0 },
        winner: null, log: [],
      };
    }

    // ------------------------------------------------------------------ Ayudantes de reglas
    const handTotal = (p) => (p.hand ? sumRes(p.hand) : (p.handCount || 0));
    const deckLen = (s) => (Array.isArray(s.deck) ? s.deck.length : (s.deckCount || 0));
    const nPlayers = (s) => s.players.length;
    const firstSeat = (s) => s.config.first || 0;
    // Ida y vuelta desde quien empieza.
    const setupSeat = (s, step) => { const n = nPlayers(s); return (firstSeat(s) + (step < n ? step : 2 * n - 1 - step)) % n; };
    // Sorteo de quién empieza: sale de la semilla, así la misma semilla da el mismo resultado.
    const drawFirst = (seed, n) => Math.floor(next(fnv1a(seed + '/primero')).value * n);
    const backPhase = (s) => (s.rolled ? 'main' : 'preRoll');
    function canAfford(p, cost) {
      if (!p.hand) return false;
      for (const r in cost) if ((p.hand[r] || 0) < cost[r]) return false;
      return true;
    }
    function pay(s, seat, cost) {
      const p = s.players[seat];
      for (const r in cost) { p.hand[r] -= cost[r]; s.bank[r] += cost[r]; }
    }
    function distanceOk(s, v) {
      if (s.buildings[v]) return false;
      return GEOMETRY.vertices[v].vertices.every((u) => !s.buildings[u]);
    }
    function vertexTouchesOwnRoad(s, seat, v) {
      return GEOMETRY.vertices[v].edges.some((e) => s.roads[e] === seat);
    }
    function edgeConnected(s, seat, e) {
      for (const v of GEOMETRY.edges[e].vertices) {
        const b = s.buildings[v];
        if (b && b.owner === seat) return true;
        if (b && b.owner !== seat) continue; // una construcción rival corta el paso
        if (GEOMETRY.vertices[v].edges.some((f) => f !== e && s.roads[f] === seat)) return true;
      }
      return false;
    }
    function updatePorts(s, seat) {
      const set = [];
      s.buildings.forEach((b, v) => {
        if (b && b.owner === seat && GEOMETRY.vertexPort[v] >= 0) {
          const t = s.board.ports[GEOMETRY.vertexPort[v]];
          if (set.indexOf(t) < 0) set.push(t);
        }
      });
      s.players[seat].ports = set;
    }
    function bankRate(s, seat, r) {
      const ports = s.players[seat].ports || [];
      if (ports.indexOf(r) >= 0) return 2;
      if (ports.indexOf('any') >= 0) return 3;
      return 4;
    }
    function victims(s, seat, tile) {
      const out = [];
      for (const v of GEOMETRY.tiles[tile].vertices) {
        const b = s.buildings[v];
        if (b && b.owner !== seat && out.indexOf(b.owner) < 0 && handTotal(s.players[b.owner]) > 0) out.push(b.owner);
      }
      return out.sort((a, b) => a - b);
    }
    // Recurso → {r:int>0} validado; null si no es válido.
    function parseRes(o, maxTotal) {
      if (!isObj(o)) return null;
      const out = {};
      let total = 0;
      for (const k of Object.keys(o)) {
        if (RESOURCES.indexOf(k) < 0) return null;
        const n = o[k];
        if (!isInt(n) || n < 0 || n > 95) return null;
        if (n > 0) { out[k] = n; total += n; }
      }
      if (maxTotal !== undefined && total > maxTotal) return null;
      return out;
    }
    function hasRes(p, res) {
      if (!p.hand) return false;
      for (const r in res) if ((p.hand[r] || 0) < res[r]) return false;
      return true;
    }

    // ------------------------------------------------------------------ Camino más largo y títulos
    function longestFor(s, seat) {
      const used = new Uint8Array(NE);
      const rival = (v) => { const b = s.buildings[v]; return !!b && b.owner !== seat; };
      function walk(v, first) {
        if (!first && rival(v)) return 0;
        let best = 0;
        for (const e of GEOMETRY.vertices[v].edges) {
          if (used[e] || s.roads[e] !== seat) continue;
          used[e] = 1;
          const ev = GEOMETRY.edges[e].vertices, o = ev[0] === v ? ev[1] : ev[0];
          const l = 1 + walk(o, false);
          if (l > best) best = l;
          used[e] = 0;
        }
        return best;
      }
      let best = 0;
      const seen = new Uint8Array(NV);
      for (let e = 0; e < NE; e++) {
        if (s.roads[e] !== seat) continue;
        for (const v of GEOMETRY.edges[e].vertices) {
          if (seen[v]) continue;
          seen[v] = 1;
          const l = walk(v, true);
          if (l > best) best = l;
        }
      }
      return best;
    }
    function updateLongest(s, ev) {
      const lens = s.players.map((p, i) => longestFor(s, i));
      const max = Math.max.apply(null, lens);
      const prev = s.longest.holder;
      let holder = prev;
      if (prev !== null && lens[prev] >= LONGEST_MIN && lens[prev] === max) holder = prev;
      else {
        const leaders = lens.map((l, i) => i).filter((i) => lens[i] === max && max >= LONGEST_MIN);
        holder = leaders.length === 1 ? leaders[0] : null;
      }
      s.longest = { holder, length: holder === null ? 0 : lens[holder] };
      if (holder !== prev) ev.push(['title', { kind: 'longest', holder }]);
    }
    function updateArmy(s, seat, ev) {
      const k = s.players[seat].played.knight;
      if (k < ARMY_MIN) return;
      if (s.army.holder === seat) { s.army.size = k; return; }
      if (s.army.holder === null || k > s.army.size) {
        s.army = { holder: seat, size: k };
        ev.push(['title', { kind: 'army', holder: seat }]);
      }
    }
    function score(s, seat) {
      const p = s.players[seat];
      let settlements = 0, cities = 0;
      s.buildings.forEach((b) => { if (b && b.owner === seat) { if (b.kind === 'city') cities++; else settlements++; } });
      const vp = (p.cards ? p.cards.vp : 0) + (p.newCards ? p.newCards.vp : 0);
      const longest = s.longest.holder === seat ? 2 : 0;
      const army = s.army.holder === seat ? 2 : 0;
      return { total: settlements + 2 * cities + vp + longest + army, settlements, cities, vp, longest, army };
    }
    function publicScore(s, seat) {
      const sc = score(s, seat);
      sc.total -= sc.vp; sc.vp = 0;
      return sc;
    }

    // ------------------------------------------------------------------ Acciones
    const H = {};
    const anyIdx = (n, max) => isInt(n) && n >= 0 && n < max;

    H.placeSettlement = {
      phases: ['setup'],
      check(s, a) {
        if (s.setup.need !== 'settlement') return 'wrong-phase';
        if (!anyIdx(a.vertex, NV)) return 'bad-index';
        if (s.buildings[a.vertex]) return 'occupied';
        if (!distanceOk(s, a.vertex)) return 'distance-rule';
        return null;
      },
      run(s, a, ev) {
        const p = s.players[a.seat];
        s.buildings[a.vertex] = { owner: a.seat, kind: 'settlement' };
        p.pieces.settlements--;
        updatePorts(s, a.seat);
        ev.push(['build', { kind: 'settlement', at: a.vertex }]);
        if (s.setup.step >= nPlayers(s)) {
          const got = emptyRes();
          for (const t of GEOMETRY.vertices[a.vertex].tiles) {
            const type = s.board.tiles[t].type;
            if (type !== 'desert' && s.bank[type] > 0) { s.bank[type]--; p.hand[type]++; got[type]++; }
          }
          const g = {}; RESOURCES.forEach((r) => { if (got[r]) g[r] = got[r]; });
          if (sumRes(g)) ev.push(['produce', { [a.seat]: g }]);
        }
        s.setup.need = 'road';
        s.setup.lastVertex = a.vertex;
        updateLongest(s, ev);
      },
    };
    H.placeRoad = {
      phases: ['setup'],
      check(s, a) {
        if (s.setup.need !== 'road') return 'wrong-phase';
        if (!anyIdx(a.edge, NE)) return 'bad-index';
        if (s.roads[a.edge] !== null) return 'occupied';
        if (GEOMETRY.edges[a.edge].vertices.indexOf(s.setup.lastVertex) < 0) return 'not-connected';
        return null;
      },
      run(s, a, ev) {
        s.roads[a.edge] = a.seat;
        s.players[a.seat].pieces.roads--;
        ev.push(['build', { kind: 'road', at: a.edge }]);
        s.setup.step++;
        if (s.setup.step >= 2 * nPlayers(s)) {
          s.setup = null; s.phase = 'preRoll'; s.current = firstSeat(s); s.turn = 1;
          ev.push(['turn', { seat: s.current }]);
        } else {
          s.setup.need = 'settlement'; s.setup.lastVertex = null;
          s.current = setupSeat(s, s.setup.step);
        }
        updateLongest(s, ev);
      },
    };
    // Solo applyUnchecked (modo debug) lo activa: permite, p. ej., elegir los dados.
    let forcing = false;
    H.roll = {
      phases: ['preRoll'],
      check() { return null; },
      run(s, a, ev) {
        let d1 = 1 + Math.floor(draw(s) * 6), d2 = 1 + Math.floor(draw(s) * 6);
        if (forcing && Array.isArray(a.dice) && a.dice.length === 2 && a.dice.every((x) => isInt(x) && x >= 1 && x <= 6)) [d1, d2] = a.dice;
        const sum = d1 + d2;
        s.dice = [d1, d2];
        s.rolled = true;
        ev.push(['roll', { dice: [d1, d2] }]);
        if (sum === 7) {
          const pend = {};
          s.players.forEach((p, i) => { const n = handTotal(p); if (n > 7) pend[i] = Math.floor(n / 2); });
          s.pendingDiscard = pend;
          s.phase = Object.keys(pend).length ? 'discard' : 'moveRobber';
          return;
        }
        produce(s, sum, ev);
        s.phase = 'main';
      },
    };
    function produce(s, sum, ev) {
      const gains = s.players.map(() => emptyRes());
      s.board.tiles.forEach((t, ti) => {
        if (t.number !== sum || ti === s.robber || t.type === 'desert') return;
        for (const v of GEOMETRY.tiles[ti].vertices) {
          const b = s.buildings[v];
          if (b) gains[b.owner][t.type] += b.kind === 'city' ? 2 : 1;
        }
      });
      const got = {};
      for (const r of RESOURCES) {
        const takers = gains.map((g, i) => i).filter((i) => gains[i][r] > 0);
        if (!takers.length) continue;
        const total = takers.reduce((acc, i) => acc + gains[i][r], 0);
        if (total <= s.bank[r]) takers.forEach((i) => give(i, gains[i][r]));
        else if (takers.length === 1 && s.bank[r] > 0) give(takers[0], s.bank[r]);
        function give(i, n) {
          s.bank[r] -= n; s.players[i].hand[r] += n;
          (got[i] = got[i] || {})[r] = n;
        }
      }
      if (Object.keys(got).length) ev.push(['produce', got]);
    }
    H.discard = {
      phases: ['discard'], anySeat: true,
      check(s, a) {
        const need = s.pendingDiscard[a.seat];
        if (!need) return 'not-your-turn';
        const c = parseRes(a.cards);
        if (!c || sumRes(c) !== need || !hasRes(s.players[a.seat], c)) return 'bad-discard';
        return null;
      },
      run(s, a, ev) {
        const c = parseRes(a.cards);
        for (const r in c) { s.players[a.seat].hand[r] -= c[r]; s.bank[r] += c[r]; }
        delete s.pendingDiscard[a.seat];
        ev.push(['discard', { cards: c }]);
        if (!Object.keys(s.pendingDiscard).length) s.phase = 'moveRobber';
      },
    };
    H.moveRobber = {
      phases: ['moveRobber'],
      check(s, a) {
        if (!anyIdx(a.tile, NT)) return 'bad-index';
        if (a.tile === s.robber) return 'same-robber-tile';
        return null;
      },
      run(s, a, ev) {
        s.robber = a.tile;
        ev.push(['robber', { tile: a.tile }]);
        // Aun con una sola víctima se pasa a «steal»: así mover a los bandoleros se puede deshacer
        // antes de robar (el robo revela una carta y ya no se deshace).
        const vs = victims(s, a.seat, a.tile);
        s.phase = vs.length ? 'steal' : backPhase(s);
      },
    };
    function doSteal(s, seat, from, ev) {
      const h = s.players[from].hand;
      const total = sumRes(h);
      let k = Math.floor(draw(s) * total), res = null;
      for (const r of RESOURCES) { if (k < h[r]) { res = r; break; } k -= h[r]; }
      h[res]--; s.players[seat].hand[res]++;
      ev.push(['steal', { from, resource: res }]);
      s.phase = backPhase(s);
    }
    H.steal = {
      phases: ['steal'],
      check(s, a) {
        if (!isInt(a.from) || victims(s, a.seat, s.robber).indexOf(a.from) < 0) return 'no-victim';
        return null;
      },
      run(s, a, ev) { doSteal(s, a.seat, a.from, ev); },
    };
    function roadTargets(s, seat) {
      const out = [];
      for (let e = 0; e < NE; e++) if (s.roads[e] === null && edgeConnected(s, seat, e)) out.push(e);
      return out;
    }
    function finishRoadBuilding(s) {
      const p = s.players[s.current];
      if (s.freeRoads <= 0 || p.pieces.roads <= 0 || !roadTargets(s, s.current).length) {
        s.freeRoads = 0;
        s.phase = backPhase(s);
      }
    }
    H.buildRoad = {
      phases: ['main', 'roadBuilding'],
      check(s, a) {
        if (!anyIdx(a.edge, NE)) return 'bad-index';
        if (s.roads[a.edge] !== null) return 'occupied';
        if (!edgeConnected(s, a.seat, a.edge)) return 'not-connected';
        if (s.players[a.seat].pieces.roads <= 0) return 'no-pieces';
        if (s.phase === 'main' && !canAfford(s.players[a.seat], COSTS.road)) return 'not-enough-resources';
        return null;
      },
      run(s, a, ev) {
        const paid = s.phase === 'main';
        if (paid) { pay(s, a.seat, COSTS.road); s.offer = null; }
        else s.freeRoads--;
        s.roads[a.edge] = a.seat;
        s.players[a.seat].pieces.roads--;
        // «paid»: lo que se pagó (es público: el costo es fijo); falta en los caminos gratis.
        ev.push(['build', paid ? { kind: 'road', at: a.edge, paid: clone(COSTS.road) } : { kind: 'road', at: a.edge }]);
        updateLongest(s, ev);
        if (s.phase === 'roadBuilding') finishRoadBuilding(s);
      },
    };
    H.buildSettlement = {
      phases: ['main'],
      check(s, a) {
        if (!anyIdx(a.vertex, NV)) return 'bad-index';
        if (s.buildings[a.vertex]) return 'occupied';
        if (!distanceOk(s, a.vertex)) return 'distance-rule';
        if (!vertexTouchesOwnRoad(s, a.seat, a.vertex)) return 'not-connected';
        if (s.players[a.seat].pieces.settlements <= 0) return 'no-pieces';
        if (!canAfford(s.players[a.seat], COSTS.settlement)) return 'not-enough-resources';
        return null;
      },
      run(s, a, ev) {
        pay(s, a.seat, COSTS.settlement);
        s.offer = null;
        s.buildings[a.vertex] = { owner: a.seat, kind: 'settlement' };
        s.players[a.seat].pieces.settlements--;
        updatePorts(s, a.seat);
        ev.push(['build', { kind: 'settlement', at: a.vertex, paid: clone(COSTS.settlement) }]);
        updateLongest(s, ev);
      },
    };
    H.buildCity = {
      phases: ['main'],
      check(s, a) {
        if (!anyIdx(a.vertex, NV)) return 'bad-index';
        const b = s.buildings[a.vertex];
        if (!b || b.owner !== a.seat || b.kind !== 'settlement') return 'occupied';
        if (s.players[a.seat].pieces.cities <= 0) return 'no-pieces';
        if (!canAfford(s.players[a.seat], COSTS.city)) return 'not-enough-resources';
        return null;
      },
      run(s, a, ev) {
        pay(s, a.seat, COSTS.city);
        s.offer = null;
        s.buildings[a.vertex] = { owner: a.seat, kind: 'city' };
        s.players[a.seat].pieces.cities--;
        s.players[a.seat].pieces.settlements++;
        ev.push(['build', { kind: 'city', at: a.vertex, paid: clone(COSTS.city) }]);
      },
    };
    H.buyCard = {
      phases: ['main'],
      check(s, a) {
        if (deckLen(s) <= 0) return 'deck-empty';
        if (!canAfford(s.players[a.seat], COSTS.card)) return 'not-enough-resources';
        return null;
      },
      run(s, a, ev) {
        pay(s, a.seat, COSTS.card);
        s.offer = null;
        const c = s.deck.pop();
        s.players[a.seat].newCards[c]++;
        ev.push(['buy', { paid: clone(COSTS.card) }]);
      },
    };
    function cardCheck(s, a, type) {
      if (s.cardPlayedThisTurn) return 'card-already-played';
      const p = s.players[a.seat];
      if (!p.cards || p.cards[type] <= 0) return 'card-not-playable';
      return null;
    }
    function cardRun(s, a, type, ev, data) {
      const p = s.players[a.seat];
      p.cards[type]--; p.played[type]++;
      s.cardPlayedThisTurn = true;
      s.offer = null;
      ev.push(['card', Object.assign({ type }, data || {})]);
    }
    H.playKnight = {
      phases: ['preRoll', 'main'],
      check(s, a) { return cardCheck(s, a, 'knight'); },
      run(s, a, ev) {
        cardRun(s, a, 'knight', ev);
        updateArmy(s, a.seat, ev);
        s.phase = 'moveRobber';
      },
    };
    H.playRoads = {
      phases: ['preRoll', 'main'],
      check(s, a) { return cardCheck(s, a, 'roads'); },
      run(s, a, ev) {
        cardRun(s, a, 'roads', ev);
        s.freeRoads = Math.min(2, s.players[a.seat].pieces.roads);
        s.phase = 'roadBuilding';
        finishRoadBuilding(s);
      },
    };
    H.playPlenty = {
      phases: ['preRoll', 'main'],
      check(s, a) {
        const e = cardCheck(s, a, 'plenty');
        if (e) return e;
        if (!Array.isArray(a.take) || a.take.length !== 2 || a.take.some((r) => RESOURCES.indexOf(r) < 0)) return 'bad-action';
        const need = {}; a.take.forEach((r) => { need[r] = (need[r] || 0) + 1; });
        for (const r in need) if (s.bank[r] < need[r]) return 'bank-empty';
        return null;
      },
      run(s, a, ev) {
        cardRun(s, a, 'plenty', ev, { take: a.take.slice() });
        a.take.forEach((r) => { s.bank[r]--; s.players[a.seat].hand[r]++; });
      },
    };
    H.playMonopoly = {
      phases: ['preRoll', 'main'],
      check(s, a) {
        const e = cardCheck(s, a, 'monopoly');
        if (e) return e;
        if (RESOURCES.indexOf(a.resource) < 0) return 'bad-action';
        return null;
      },
      run(s, a, ev) {
        let total = 0;
        const from = {};
        s.players.forEach((p, i) => {
          if (i === a.seat) return;
          const n = p.hand[a.resource];
          if (n) { from[i] = n; total += n; p.hand[a.resource] = 0; }
        });
        s.players[a.seat].hand[a.resource] += total;
        cardRun(s, a, 'monopoly', ev, { resource: a.resource, total, from });
      },
    };
    H.bankTrade = {
      phases: ['main'],
      check(s, a) {
        if (RESOURCES.indexOf(a.give) < 0 || RESOURCES.indexOf(a.get) < 0 || a.give === a.get) return 'bad-trade';
        if (s.players[a.seat].hand[a.give] < bankRate(s, a.seat, a.give)) return 'not-enough-resources';
        if (s.bank[a.get] < 1) return 'bank-empty';
        return null;
      },
      run(s, a, ev) {
        const rate = bankRate(s, a.seat, a.give), p = s.players[a.seat];
        p.hand[a.give] -= rate; s.bank[a.give] += rate;
        p.hand[a.get]++; s.bank[a.get]--;
        ev.push(['bank', { give: { [a.give]: rate }, get: { [a.get]: 1 } }]);
      },
    };
    function tradeTerms(give, get) {
      const g = parseRes(give), t = parseRes(get);
      if (!g || !t) return null;
      const sg = sumRes(g), st = sumRes(t);
      if (sg < 1 || st < 1 || sg + st > 20) return null;
      for (const r in g) if (t[r]) return null;
      return { give: g, get: t };
    }
    H.offerTrade = {
      phases: ['main'],
      check(s, a) {
        const n = nPlayers(s);
        if (!(a.to === 'all' || (isInt(a.to) && a.to >= 0 && a.to < n && a.to !== a.seat))) return 'bad-trade';
        const terms = tradeTerms(a.give, a.get);
        if (!terms) return 'bad-trade';
        if (!hasRes(s.players[a.seat], terms.give)) return 'not-enough-resources';
        return null;
      },
      run(s, a, ev) {
        const terms = tradeTerms(a.give, a.get);
        const responses = {};
        s.players.forEach((p, i) => { if (i !== a.seat && (a.to === 'all' || a.to === i)) responses[i] = 'pending'; });
        s.offerSeq = (s.offerSeq || 0) + 1;
        s.offer = { id: s.offerSeq, from: a.seat, to: a.to, give: terms.give, get: terms.get, responses };
        ev.push(['offer', { id: s.offerSeq, to: a.to, give: terms.give, get: terms.get }]);
      },
    };
    H.respondTrade = {
      phases: ['main'], anySeat: true,
      check(s, a) {
        if (a.seat === s.current) return 'not-your-turn';
        if (!s.offer || s.offer.id !== a.offerId) return 'offer-closed';
        if (!(String(a.seat) in s.offer.responses)) return 'not-your-turn';
        const ans = a.answer;
        if (ans === 'reject') return null;
        if (ans === 'accept') return hasRes(s.players[a.seat], s.offer.get) ? null : 'not-enough-resources';
        if (isObj(ans) && isObj(ans.counter)) {
          const t = tradeTerms(ans.counter.give, ans.counter.get);
          if (!t) return 'bad-trade';
          return hasRes(s.players[a.seat], t.get) ? null : 'not-enough-resources';
        }
        return 'bad-trade';
      },
      run(s, a, ev) {
        const ans = a.answer;
        if (isObj(ans)) {
          const t = tradeTerms(ans.counter.give, ans.counter.get);
          s.offer.responses[a.seat] = { counter: t };
          ev.push(['respond', { id: s.offer.id, answer: 'counter', counter: t }]);
        } else {
          s.offer.responses[a.seat] = ans;
          ev.push(['respond', { id: s.offer.id, answer: ans }]);
        }
      },
    };
    function offerTermsWith(s, w) {
      const r = s.offer.responses[w];
      if (r === 'accept') return { give: s.offer.give, get: s.offer.get };
      if (isObj(r) && r.counter) return r.counter;
      return null;
    }
    H.confirmTrade = {
      phases: ['main'],
      check(s, a) {
        if (!s.offer || s.offer.id !== a.offerId) return 'offer-closed';
        if (!isInt(a.with) || !(String(a.with) in s.offer.responses)) return 'bad-trade';
        const t = offerTermsWith(s, a.with);
        if (!t) return 'bad-trade';
        if (!hasRes(s.players[a.seat], t.give) || !hasRes(s.players[a.with], t.get)) return 'not-enough-resources';
        return null;
      },
      run(s, a, ev) {
        const t = offerTermsWith(s, a.with);
        const me = s.players[a.seat].hand, other = s.players[a.with].hand;
        for (const r in t.give) { me[r] -= t.give[r]; other[r] += t.give[r]; }
        for (const r in t.get) { other[r] -= t.get[r]; me[r] += t.get[r]; }
        s.offer = null;
        ev.push(['trade', { with: a.with, give: t.give, get: t.get }]);
      },
    };
    H.cancelTrade = {
      phases: ['main'],
      check(s, a) { return !s.offer || s.offer.id !== a.offerId ? 'offer-closed' : null; },
      run(s, a, ev) { s.offer = null; ev.push(['cancel', {}]); },
    };
    H.endTurn = {
      phases: ['main'],
      check() { return null; },
      run(s, a, ev) {
        const p = s.players[a.seat];
        CARD_TYPES.forEach((c) => { p.cards[c] += p.newCards[c]; p.newCards[c] = 0; });
        s.offer = null;
        s.cardPlayedThisTurn = false;
        s.rolled = false;
        s.freeRoads = 0;
        s.current = (s.current + 1) % nPlayers(s);
        s.turn++;
        s.phase = 'preRoll';
        ev.push(['turn', { seat: s.current }]);
      },
    };
    // Salto por tiempo (solo lo emite el anfitrión en línea). Resuelve lo pendiente del puesto con
    // jugadas por defecto deterministas y termina su turno.
    // Quién juega un lugar: un bot toma el lugar de quien se fue, o una persona (la misma u otra)
    // se lo quita. Lo decide el anfitrión (o el dispositivo en partidas locales). No cambia reglas:
    // solo «kind», «aiLevel» y, si llega, el nombre de quien entra.
    H.setSeatKind = {
      phases: ['setup', 'preRoll', 'discard', 'moveRobber', 'steal', 'main', 'roadBuilding'], hostOnly: true,
      check(s, a) {
        const t = a.target;
        if (!isInt(t) || t < 0 || t >= nPlayers(s)) return 'bad-index';
        const online = s.config.mode === 'online';
        if (online && t === 0) return 'bad-action';
        const person = online ? 'remote' : 'human';
        if (a.kind !== 'ai' && a.kind !== person) return 'bad-action';
        if (a.kind === 'ai' && a.aiLevel !== 'easy' && a.aiLevel !== 'normal') return 'bad-action';
        if (a.name !== undefined && !cleanName(a.name)) return 'bad-action';
        return null;
      },
      run(s, a, ev) {
        const p = s.players[a.target];
        p.kind = a.kind;
        p.aiLevel = a.kind === 'ai' ? a.aiLevel : null;
        // El evento solo lleva lo que trae la acción (así repetir la partida da el mismo registro).
        const d = { target: a.target, kind: a.kind };
        if (a.name !== undefined) { p.name = cleanName(a.name); d.name = p.name; }
        ev.push(['seat', d]);
      },
    };
    H.timeoutSkip = {
      phases: ['setup', 'preRoll', 'discard', 'moveRobber', 'steal', 'main', 'roadBuilding'], hostOnly: true,
      check(s, a) {
        const t = a.target;
        if (!isInt(t) || t < 0 || t >= nPlayers(s)) return 'bad-index';
        if (t === s.current || s.pendingDiscard[t]) return null;
        if (s.offer && s.offer.responses[t] === 'pending') return null;
        return 'not-your-turn';
      },
      run(s, a, ev) {
        const t = a.target;
        ev.push(['timeout', { target: t }]);
        if (s.pendingDiscard[t]) autoDiscard(s, t, ev);
        if (s.offer && s.offer.responses[t] === 'pending') s.offer.responses[t] = 'reject';
        if (t !== s.current) return;
        const startTurn = s.turn;
        for (let guard = 0; guard < 40 && s.phase !== 'ended' && s.current === t && s.turn === startTurn; guard++) {
          let act = null;
          if (s.phase === 'setup') {
            if (s.setup.need === 'settlement') act = { type: 'placeSettlement', vertex: targets(s, t, 'settlement')[0] };
            else act = { type: 'placeRoad', edge: targets(s, t, 'road')[0] };
          } else if (s.phase === 'preRoll') act = { type: 'roll' };
          else if (s.phase === 'discard') {
            if (s.pendingDiscard[t]) autoDiscard(s, t, ev);
            if (s.phase === 'discard') break; // esperan los descartes de otros
            continue;
          } else if (s.phase === 'moveRobber') {
            const tiles = targets(s, t, 'robber');
            const safe = tiles.filter((ti) => !GEOMETRY.tiles[ti].vertices.some((v) => s.buildings[v] && s.buildings[v].owner === t));
            act = { type: 'moveRobber', tile: (safe.length ? safe : tiles)[0] };
          } else if (s.phase === 'steal') act = { type: 'steal', from: victims(s, t, s.robber)[0] };
          else if (s.phase === 'roadBuilding') {
            const rt = roadTargets(s, t);
            if (rt.length) act = { type: 'buildRoad', edge: rt[0] };
            else { s.freeRoads = 0; s.phase = backPhase(s); continue; }
          } else if (s.phase === 'main') act = { type: 'endTurn' };
          if (!act) break;
          act.seat = t;
          if (validate(s, act)) break;
          const inner = [];
          runInto(s, act, inner);
          inner.forEach((e) => ev.push(['__raw', e]));
        }
      },
    };
    function autoDiscard(s, seat, ev) {
      let need = s.pendingDiscard[seat] || 0;
      const h = s.players[seat].hand, out = {};
      while (need > 0) {
        let best = null;
        for (const r of RESOURCES) if (h[r] > 0 && (best === null || h[r] > h[best])) best = r;
        if (best === null) break;
        h[best]--; s.bank[best]++; out[best] = (out[best] || 0) + 1; need--;
      }
      delete s.pendingDiscard[seat];
      ev.push(['discard', { cards: out, seat }]);
      if (s.phase === 'discard' && !Object.keys(s.pendingDiscard).length) s.phase = 'moveRobber';
    }
    const ACTION_TYPES = Object.keys(H);

    function validate(s, a) {
      if (!isObj(a) || typeof a.type !== 'string' || !Object.prototype.hasOwnProperty.call(H, a.type)) return 'bad-action';
      const h = H[a.type];
      if (!s || !Array.isArray(s.players)) return 'bad-action';
      if (s.phase === 'ended') return 'game-over';
      if (!h.hostOnly) {
        if (!isInt(a.seat)) return 'bad-action';
        if (a.seat < 0 || a.seat >= s.players.length) return 'bad-index';
      }
      if (h.phases.indexOf(s.phase) < 0) return 'wrong-phase';
      if (!h.anySeat && !h.hostOnly && a.seat !== s.current) return 'not-your-turn';
      return h.check(s, a);
    }
    // Ejecuta una acción ya validada sobre un estado ya copiado.
    function runInto(s, a, raw) {
      const actor = a.seat, wasCurrent = s.current;
      const ev = [];
      H[a.type].run(s, a, ev);
      ev.forEach(([kind, data]) => {
        if (kind === '__raw') { raw.push(data); return; }
        const who = (kind === 'turn' || kind === 'discard') && data.seat !== undefined ? data.seat : actor;
        raw.push({ turn: s.turn, seat: who === undefined ? null : who, kind, data });
      });
      if (s.phase !== 'ended' && actor !== undefined && actor === wasCurrent && s.phase !== 'setup') {
        const sc = score(s, actor);
        if (sc.total >= VP_TO_WIN && s.current === actor) {
          s.phase = 'ended';
          s.winner = actor;
          const breakdown = s.players.map((p, i) => score(s, i));
          raw.push({ turn: s.turn, seat: actor, kind: 'win', data: { seat: actor, breakdown } });
        }
      }
    }
    function apply(state, action) {
      const err = validate(state, action);
      if (err) return { ok: false, error: err };
      const s = clone(state);
      const a = clone(action);
      if (H[a.type].hostOnly) a.seat = undefined;
      const events = [];
      runInto(s, a, events);
      s.log = s.log.concat(events);
      if (s.log.length > LOG_MAX) s.log = s.log.slice(s.log.length - LOG_MAX);
      return { ok: true, state: s, events };
    }
    // Modo debug: aplica una acción sin revisar fase, turno ni reglas, para ver cómo reacciona la
    // interfaz. Nunca se usa con acciones de la red. Si la acción revienta, vuelve como error.
    function applyUnchecked(state, action) {
      if (!isObj(action) || typeof action.type !== 'string' || !Object.prototype.hasOwnProperty.call(H, action.type)) return { ok: false, error: 'bad-action' };
      const s = clone(state), a = clone(action);
      if (H[a.type].hostOnly) a.seat = undefined;
      else if (!isInt(a.seat) || a.seat < 0 || a.seat >= s.players.length) return { ok: false, error: 'bad-index' };
      // Las reglas se saltan, pero los índices tienen que existir (si no, el estado queda roto).
      const inRange = (k, n) => a[k] === undefined || (isInt(a[k]) && a[k] >= 0 && a[k] < n);
      if (!inRange('vertex', GEOMETRY.vertices.length) || !inRange('edge', GEOMETRY.edges.length) || !inRange('tile', GEOMETRY.tiles.length)) return { ok: false, error: 'bad-index' };
      const events = [];
      forcing = true;
      try { runInto(s, a, events); } catch (e) { return { ok: false, error: 'debug-crash', message: String(e && e.message || e) }; } finally { forcing = false; }
      s.log = s.log.concat(events);
      if (s.log.length > LOG_MAX) s.log = s.log.slice(s.log.length - LOG_MAX);
      return { ok: true, state: s, events };
    }
    // Quién debe jugar ahora (un asiento con descarte pendiente o el jugador en turno).
    function actor(s) {
      if (s.phase === 'ended') return null;
      if (s.phase === 'discard') {
        const k = Object.keys(s.pendingDiscard).map(Number).sort((a, b) => a - b);
        return k.length ? k[0] : s.current;
      }
      // Con una oferta abierta, primero contestan los que faltan.
      if (s.phase === 'main' && s.offer) {
        const k = Object.keys(s.offer.responses).map(Number).filter((i) => s.offer.responses[i] === 'pending').sort((a, b) => a - b);
        if (k.length) return k[0];
      }
      return s.current;
    }
    // ¿Esta acción revela información (vacía deshacer)?
    function actionReveals(prev, action, nextState) {
      if (!action || !(action.type in ACTION_REVEALS)) return true;
      if (ACTION_REVEALS[action.type]) return true;
      if (prev && nextState && prev.current !== nextState.current) return true;
      if (nextState && nextState.phase === 'ended') return true;
      return false;
    }

    // ------------------------------------------------------------------ Consultas
    function targets(s, seat, kind) {
      const out = [];
      if (kind === 'robber') { for (let t = 0; t < NT; t++) if (t !== s.robber) out.push(t); return out; }
      if (kind === 'road') {
        if (s.phase === 'setup') {
          if (!s.setup || s.setup.need !== 'road' || s.setup.lastVertex === null) return out;
          return GEOMETRY.vertices[s.setup.lastVertex].edges.filter((e) => s.roads[e] === null);
        }
        return roadTargets(s, seat);
      }
      if (kind === 'settlement') {
        for (let v = 0; v < NV; v++) {
          if (!distanceOk(s, v)) continue;
          if (s.phase !== 'setup' && !vertexTouchesOwnRoad(s, seat, v)) continue;
          out.push(v);
        }
        return out;
      }
      if (kind === 'city') {
        s.buildings.forEach((b, v) => { if (b && b.owner === seat && b.kind === 'settlement') out.push(v); });
        return out;
      }
      return out;
    }
    function missing(s, seat, kind) {
      const cost = COSTS[kind] || {};
      const p = s.players[seat], out = {};
      for (const r in cost) {
        const have = p.hand ? p.hand[r] : 0;
        if (have < cost[r]) out[r] = cost[r] - have;
      }
      return out;
    }
    function legalActions(s, seat) {
      const out = [];
      if (!s || s.phase === 'ended' || !isInt(seat) || seat < 0 || seat >= s.players.length) return out;
      const p = s.players[seat];
      const add = (a) => { a.seat = seat; out.push(a); };
      if (s.phase === 'discard') {
        if (s.pendingDiscard[seat]) add({ type: 'discard', choose: { count: s.pendingDiscard[seat] } });
        return out;
      }
      if (s.phase === 'main' && seat !== s.current) {
        if (s.offer && s.offer.responses[seat] === 'pending') {
          if (hasRes(p, s.offer.get)) add({ type: 'respondTrade', offerId: s.offer.id, answer: 'accept' });
          add({ type: 'respondTrade', offerId: s.offer.id, answer: 'reject' });
          add({ type: 'respondTrade', offerId: s.offer.id, choose: 'counter' });
        }
        return out;
      }
      if (seat !== s.current) return out;
      if (s.phase === 'setup') {
        if (s.setup.need === 'settlement') targets(s, seat, 'settlement').forEach((v) => add({ type: 'placeSettlement', vertex: v }));
        else targets(s, seat, 'road').forEach((e) => add({ type: 'placeRoad', edge: e }));
        return out;
      }
      if (s.phase === 'moveRobber') { targets(s, seat, 'robber').forEach((t) => add({ type: 'moveRobber', tile: t })); return out; }
      if (s.phase === 'steal') { victims(s, seat, s.robber).forEach((v) => add({ type: 'steal', from: v })); return out; }
      if (s.phase === 'roadBuilding') { roadTargets(s, seat).forEach((e) => add({ type: 'buildRoad', edge: e })); return out; }
      const cardsOk = !s.cardPlayedThisTurn && p.cards;
      const cardActions = () => {
        if (!cardsOk) return;
        if (p.cards.knight > 0) add({ type: 'playKnight' });
        if (p.cards.roads > 0) add({ type: 'playRoads' });
        if (p.cards.plenty > 0) {
          for (let i = 0; i < 5; i++) for (let j = i; j < 5; j++) {
            const a = RESOURCES[i], b = RESOURCES[j];
            if (a === b ? s.bank[a] >= 2 : (s.bank[a] >= 1 && s.bank[b] >= 1)) add({ type: 'playPlenty', take: [a, b] });
          }
        }
        if (p.cards.monopoly > 0) RESOURCES.forEach((r) => add({ type: 'playMonopoly', resource: r }));
      };
      if (s.phase === 'preRoll') { add({ type: 'roll' }); cardActions(); return out; }
      if (s.phase === 'main') {
        if (p.pieces.cities > 0 && canAfford(p, COSTS.city)) targets(s, seat, 'city').forEach((v) => add({ type: 'buildCity', vertex: v }));
        if (p.pieces.settlements > 0 && canAfford(p, COSTS.settlement)) targets(s, seat, 'settlement').forEach((v) => add({ type: 'buildSettlement', vertex: v }));
        if (p.pieces.roads > 0 && canAfford(p, COSTS.road)) roadTargets(s, seat).forEach((e) => add({ type: 'buildRoad', edge: e }));
        if (deckLen(s) > 0 && canAfford(p, COSTS.card)) add({ type: 'buyCard' });
        cardActions();
        for (const g of RESOURCES) {
          if (p.hand[g] < bankRate(s, seat, g)) continue;
          for (const t of RESOURCES) if (t !== g && s.bank[t] > 0) add({ type: 'bankTrade', give: g, get: t });
        }
        if (handTotal(p) > 0) add({ type: 'offerTrade', choose: { to: 'seat|all', give: 'Res', get: 'Res' } });
        if (s.offer) {
          add({ type: 'cancelTrade', offerId: s.offer.id });
          for (const k in s.offer.responses) {
            const w = Number(k);
            const t = offerTermsWith(s, w);
            if (t && hasRes(p, t.give) && hasRes(s.players[w], t.get)) add({ type: 'confirmTrade', offerId: s.offer.id, with: w });
          }
        }
        add({ type: 'endTurn' });
      }
      return out;
    }
    function isOver(s) { return !!s && s.phase === 'ended'; }

    // ------------------------------------------------------------------ Vista redactada
    function view(s, seat) {
      const v = clone(s);
      const ended = s.phase === 'ended';
      v.deckCount = deckLen(s);
      delete v.deck;
      delete v.rng;
      if (!ended) delete v.seed;
      v.viewer = seat === null || seat === undefined ? null : seat;
      v.players.forEach((p, i) => {
        if (i === v.viewer || ended) return;
        p.handCount = sumRes(p.hand);
        p.cardCount = CARD_TYPES.reduce((a, c) => a + p.cards[c] + p.newCards[c], 0);
        p.hand = null; p.cards = null; p.newCards = null;
      });
      v.log = v.log.map((e) => {
        if (e.kind === 'steal' && !ended && v.viewer !== e.seat && v.viewer !== e.data.from) {
          const c = deep(e); delete c.data.resource; return c;
        }
        return e;
      });
      return v;
    }

    // ------------------------------------------------------------------ IA
    function aiSeed(seed, turn, seat, k) { return fnv1a(String(seed || '') + '/ia/' + turn + '/' + seat + '/' + (k || 0)); }
    // Estilos de juego: cada bot tiene uno. Sale del tablero y del asiento, que son públicos y fijos,
    // así que no cambia ningún formato, se repite igual con la misma partida y la IA sigue sin
    // necesitar nada que no esté en su vista. En una mesa, cada asiento tiene un estilo distinto.
    //   goal: valor base de cada objetivo · oreWheat: bono por pip de mineral y trigo · port: peso
    //   de los puertos · roadDist: castigo por tramo de camino hasta un sitio · knightEager: juega
    //   guardias en cuanto puede · robberLead: cuánto apunta los bandoleros al que va ganando ·
    //   tradeEager: acepta cambios parejos y con más gente · extraRoads: alarga su red sin esperar.
    const AI_STYLES = {
      builder: { goal: { city: 3.9, settlement: 2.9, road: 1.4, card: 1.0 }, oreWheat: 0.35, port: 1, roadDist: 2.5, knightEager: false, robberLead: 0.25, tradeEager: false, extraRoads: false },
      trader: { goal: { city: 3.2, settlement: 3.1, road: 1.6, card: 1.0 }, oreWheat: 0, port: 2.2, roadDist: 2.5, knightEager: false, robberLead: 0.25, tradeEager: true, extraRoads: false },
      warrior: { goal: { city: 3.0, settlement: 2.9, road: 1.4, card: 2.4 }, oreWheat: 0.15, port: 0.8, roadDist: 2.5, knightEager: true, robberLead: 0.6, tradeEager: false, extraRoads: false },
      explorer: { goal: { city: 2.9, settlement: 3.4, road: 2.2, card: 0.9 }, oreWheat: 0, port: 1, roadDist: 1.5, knightEager: false, robberLead: 0.25, tradeEager: false, extraRoads: true },
    };
    const AI_STYLE_IDS = ['builder', 'trader', 'warrior', 'explorer'];
    function aiStyle(s, seat) {
      const order = shuffle(AI_STYLE_IDS, fnv1a(JSON.stringify(s.board.tiles) + '/' + JSON.stringify(s.board.ports) + '/estilos')).array;
      return order[seat % order.length];
    }
    // Imprevisibilidad: en vez de tomar siempre lo mejor, elige con probabilidad exp(valor / temp).
    // Con temp baja casi siempre sale lo mejor; con temp alta, cualquier cosa razonable.
    const AI_TEMP = { easy: 1.5, normal: 0.4 };
    function softPick(items, f, temp, rng) {
      const vals = items.map(f);
      const m = Math.max.apply(null, vals);
      return pickWeighted(items, vals.map((v) => Math.exp((v - m) / temp)), rng);
    }
    function vertexValue(s, v, seat, level, st) {
      st = st || AI_STYLES.builder;
      let pips = 0;
      const kinds = {};
      for (const t of GEOMETRY.vertices[v].tiles) {
        const tile = s.board.tiles[t];
        if (tile.type === 'desert') continue;
        const pp = PIPS[tile.number] || 0;
        pips += t === s.robber ? pp * 0.4 : pp;
        kinds[tile.type] = (kinds[tile.type] || 0) + pp;
      }
      const bias = st.oreWheat * ((kinds.ore || 0) + (kinds.wheat || 0));
      const pi = GEOMETRY.vertexPort[v];
      if (level === 'easy') return pips + bias + (pi >= 0 ? (st.port - 1) * 1.5 : 0);
      let val = pips + bias + Object.keys(kinds).length * 1.2;
      const p = s.players[seat];
      const have = {};
      s.buildings.forEach((b, u) => {
        if (b && b.owner === seat) GEOMETRY.vertices[u].tiles.forEach((t) => { have[s.board.tiles[t].type] = true; });
      });
      for (const k in kinds) if (!have[k]) val += 1.5;
      if (kinds.ore && kinds.wheat) val += 1;
      if (pi >= 0) {
        const pt = s.board.ports[pi];
        if (pt === 'any') val += 1.5 * st.port;
        else if (kinds[pt] || have[pt]) val += 2 * st.port;
        else val += 0.5 * st.port;
      }
      if (p && p.ports && pi >= 0 && p.ports.indexOf(s.board.ports[pi]) >= 0) val -= 1;
      return val;
    }
    function pickWeighted(items, weights, rng) {
      const total = weights.reduce((a, b) => a + Math.max(0, b), 0);
      if (total <= 0) return items[Math.floor(rng() * items.length)];
      let k = rng() * total;
      for (let i = 0; i < items.length; i++) { k -= Math.max(0, weights[i]); if (k < 0) return items[i]; }
      return items[items.length - 1];
    }
    function argmax(items, f) {
      let best = null, bv = -Infinity;
      for (const it of items) { const v = f(it); if (v > bv) { bv = v; best = it; } }
      return best;
    }
    // Camino más corto (en aristas libres) desde la red propia hasta un sitio de poblado válido.
    function roadPlan(s, seat, level, st) {
      st = st || AI_STYLES.builder;
      const dist = new Array(NV).fill(-1), firstEdge = new Array(NV).fill(-1);
      const queue = [];
      for (let v = 0; v < NV; v++) {
        const b = s.buildings[v];
        if ((b && b.owner === seat) || (!b && vertexTouchesOwnRoad(s, seat, v))) { dist[v] = 0; queue.push(v); }
      }
      let best = null, bestScore = -Infinity;
      for (let qi = 0; qi < queue.length; qi++) {
        const v = queue[qi];
        if (dist[v] > 0 && distanceOk(s, v)) {
          const sc = vertexValue(s, v, seat, level, st) - dist[v] * st.roadDist;
          if (sc > bestScore) { bestScore = sc; best = v; }
        }
        if (dist[v] >= 4) continue;
        const b = s.buildings[v];
        if (b && b.owner !== seat) continue;
        for (const e of GEOMETRY.vertices[v].edges) {
          if (s.roads[e] !== null) continue;
          const ev = GEOMETRY.edges[e].vertices, o = ev[0] === v ? ev[1] : ev[0];
          if (dist[o] !== -1) continue;
          dist[o] = dist[v] + 1;
          firstEdge[o] = dist[v] === 0 ? e : firstEdge[v];
          queue.push(o);
        }
      }
      if (best === null) return null;
      return { vertex: best, edge: firstEdge[best], dist: dist[best] };
    }
    function spotAvailable(s, seat) {
      return targets(s, seat, 'settlement').length > 0;
    }
    function chooseGoal(s, seat, level, st) {
      st = st || AI_STYLES.builder;
      const p = s.players[seat];
      const opts = [];
      if (p.pieces.cities > 0 && targets(s, seat, 'city').length) opts.push('city');
      if (p.pieces.settlements > 0 && spotAvailable(s, seat)) opts.push('settlement');
      else if (p.pieces.settlements > 0 && p.pieces.roads > 0 && roadPlan(s, seat, level, st)) opts.push('road');
      if (deckLen(s) > 0) opts.push('card');
      if (!opts.length) return null;
      // El objetivo no se sortea: si cambiara a media jugada, el bot cambiaría hacia una cosa y
      // gastaría en otra. El estilo decide; Fácil ni siquiera mira cuánto le falta.
      if (level === 'easy') return argmax(opts, (g) => st.goal[g]);
      return argmax(opts, (g) => st.goal[g] - sumRes(missing(s, seat, g)) * 0.9);
    }
    function goalNeed(goal) {
      if (!goal) return emptyRes();
      const need = emptyRes();
      const c = goal === 'road' ? { wood: 2, brick: 2, wheat: 1, sheep: 1 } : COSTS[goal];
      for (const r in c) need[r] = c[r];
      return need;
    }
    function bestTradeFor(s, seat, goal, legal) {
      const p = s.players[seat];
      const need = goalNeed(goal);
      const lacking = RESOURCES.filter((r) => p.hand[r] < need[r]);
      if (!lacking.length) return null;
      const trades = legal.filter((a) => a.type === 'bankTrade' && lacking.indexOf(a.get) >= 0 &&
        p.hand[a.give] - bankRate(s, seat, a.give) >= need[a.give]);
      if (!trades.length) return null;
      return argmax(trades, (a) => p.hand[a.give] - need[a.give] - bankRate(s, seat, a.give) * 0.5);
    }
    function robberTile(s, seat, level, legal, rng, st) {
      const tiles = legal.map((a) => a.tile);
      const own = (t) => GEOMETRY.tiles[t].vertices.some((v) => s.buildings[v] && s.buildings[v].owner === seat);
      if (level === 'easy') {
        const safe = tiles.filter((t) => !own(t));
        const pool = safe.length ? safe : tiles;
        return pool[Math.floor(rng() * pool.length)];
      }
      const pts = s.players.map((p, i) => publicScore(s, i).total);
      return softPick(tiles, (t) => {
        if (own(t)) return -100 + (s.board.tiles[t].type === 'desert' ? 1 : 0);
        const tile = s.board.tiles[t];
        let v = 0;
        for (const u of GEOMETRY.tiles[t].vertices) {
          const b = s.buildings[u];
          if (b && b.owner !== seat) v += (PIPS[tile.number] || 0) * (b.kind === 'city' ? 2 : 1) * (1 + pts[b.owner] * st.robberLead) + (handTotal(s.players[b.owner]) > 0 ? 1 : 0);
        }
        return v;
      }, AI_TEMP.normal, rng);
    }
    function discardChoice(s, seat, level, n, st) {
      const p = s.players[seat];
      const h = Object.assign({}, p.hand);
      const goal = level === 'easy' ? null : chooseGoal(s, seat, level, st);
      const need = goalNeed(goal);
      const out = {};
      for (let k = 0; k < n; k++) {
        const r = argmax(RESOURCES.filter((x) => h[x] > 0), (x) => h[x] - (level === 'easy' ? 0 : need[x] * 1.5));
        h[r]--; out[r] = (out[r] || 0) + 1;
      }
      return out;
    }
    function aiDecide(vw, seat, level, rngSeed) {
      let rs = (rngSeed >>> 0) || 1;
      const rng = () => { const n = next(rs); rs = n.rng; return n.value; };
      const s = vw;
      level = level === 'easy' ? 'easy' : 'normal';
      const legal = legalActions(s, seat);
      if (!legal.length) return null;
      const p = s.players[seat];
      const of = (type) => legal.filter((a) => a.type === type);
      const strip = (a) => { const c = Object.assign({}, a); delete c.choose; return c; };
      const st = AI_STYLES[aiStyle(s, seat)];
      const temp = AI_TEMP[level];
      switch (s.phase) {
        case 'setup': {
          const ps = of('placeSettlement');
          if (ps.length) return softPick(ps, (a) => vertexValue(s, a.vertex, seat, level, st), temp, rng);
          const rd = of('placeRoad');
          if (level === 'easy') return rd[Math.floor(rng() * rd.length)];
          return softPick(rd, (a) => {
            const ev = GEOMETRY.edges[a.edge].vertices, o = ev[0] === s.setup.lastVertex ? ev[1] : ev[0];
            let best = 0;
            for (const u of GEOMETRY.vertices[o].vertices) if (distanceOk(s, u)) best = Math.max(best, vertexValue(s, u, seat, level, st));
            return best;
          }, temp, rng);
        }
        case 'discard': {
          const n = s.pendingDiscard[seat];
          return { type: 'discard', seat, cards: discardChoice(s, seat, level, n, st) };
        }
        case 'moveRobber': return { type: 'moveRobber', seat, tile: robberTile(s, seat, level, legal, rng, st) };
        case 'steal': {
          const sl = of('steal');
          return softPick(sl, (a) => publicScore(s, a.from).total * 2 + handTotal(s.players[a.from]), temp, rng);
        }
        case 'roadBuilding': {
          const plan = roadPlan(s, seat, level, st);
          const rd = of('buildRoad');
          if (plan) { const m = rd.find((a) => a.edge === plan.edge); if (m) return m; }
          return rd[Math.floor(rng() * rd.length)];
        }
        case 'preRoll': {
          const kn = of('playKnight');
          if (kn.length) {
            const blocked = GEOMETRY.tiles[s.robber].vertices.some((v) => s.buildings[v] && s.buildings[v].owner === seat);
            if (blocked || st.knightEager) return kn[0];
          }
          return of('roll')[0];
        }
        case 'main':
          // Le toca contestar una oferta ajena.
          if (seat !== s.current) {
            if (s.offer && s.offer.responses[seat] === 'pending') return { type: 'respondTrade', seat, offerId: s.offer.id, answer: aiRespondTrade(s, seat, level, s.offer) };
            return null;
          }
          return aiMain(s, seat, level, legal, rng, of, strip, p, st, temp);
        default: return legal[0];
      }
    }
    // Faltante para el objetivo: cuántas cartas le faltan en total.
    const deficit = (need, h) => RESOURCES.reduce((a, r) => a + Math.max(0, need[r] - (h[r] || 0)), 0);
    const handAfter = (h, give, get) => { const o = Object.assign({}, h); for (const r in give) o[r] -= give[r]; for (const r in get) o[r] = (o[r] || 0) + get[r]; return o; };
    // Su propia oferta ya contestada por todos: cambia con quien más le acerque al objetivo, o la retira.
    function aiCloseOffer(s, seat, level, p, st) {
      const o = s.offer;
      const need = goalNeed(chooseGoal(s, seat, level, st));
      let best = null, bestGain = 0;
      for (const k in o.responses) {
        const r = o.responses[k];
        const t = r === 'accept' ? { give: o.give, get: o.get } : (isObj(r) && r.counter ? r.counter : null);
        if (!t || !hasRes(p, t.give)) continue;
        const gain = deficit(need, p.hand) - deficit(need, handAfter(p.hand, t.give, t.get));
        // Lo que aceptan tal cual se cierra; una contraoferta, solo si acerca y no pide más de una carta extra.
        const ok = r === 'accept' ? gain >= 0 : gain > 0 && sumRes(t.give) <= sumRes(t.get) + 1;
        if (ok && (best === null || gain > bestGain)) { best = Number(k); bestGain = gain; }
      }
      return best !== null ? { type: 'confirmTrade', seat, offerId: o.id, with: best } : { type: 'cancelTrade', seat, offerId: o.id };
    }
    // Ofrecer a la mesa: una vez por turno, cuando le faltan 1 o 2 cartas para el objetivo y le
    // sobra algo que no necesita (1 por 1).
    function aiOffer(s, seat, goal, p) {
      if (!goal || !p.hand) return null;
      for (let i = s.log.length - 1; i >= 0; i--) {
        const e = s.log[i];
        if (e.kind === 'turn') break;
        if (e.kind === 'offer' && e.seat === seat) return null;
      }
      const need = goalNeed(goal);
      const lack = RESOURCES.filter((r) => p.hand[r] < need[r]).sort((a, b) => (need[b] - p.hand[b]) - (need[a] - p.hand[a]));
      const d = deficit(need, p.hand);
      if (!lack.length || d !== 1) return null; // solo cuando le falta una carta: así no llena la mesa de ofertas
      const spare = RESOURCES.filter((r) => p.hand[r] > need[r]).sort((a, b) => (p.hand[b] - need[b]) - (p.hand[a] - need[a]));
      if (!spare.length) return null;
      return { type: 'offerTrade', seat, to: 'all', give: { [spare[0]]: 1 }, get: { [lack[0]]: 1 } };
    }
    function aiMain(s, seat, level, legal, rng, of, strip, p, st, temp) {
      if (s.offer && s.offer.from === seat) {
        if (Object.keys(s.offer.responses).some((k) => s.offer.responses[k] === 'pending')) return null; // espera respuestas
        return aiCloseOffer(s, seat, level, p, st);
      }
      const cities = of('buildCity'), setts = of('buildSettlement');
      if (cities.length) return softPick(cities, (a) => vertexValue(s, a.vertex, seat, 'easy', st), temp, rng);
      if (setts.length) return softPick(setts, (a) => vertexValue(s, a.vertex, seat, level, st), temp, rng);
      const goal = chooseGoal(s, seat, level, st);
      // Cartas de gremio.
      if (!s.cardPlayedThisTurn && p.cards) {
        const need = goalNeed(goal);
        const mono = of('playMonopoly');
        if (mono.length && level === 'normal') {
          const others = s.players.reduce((a, q, i) => a + (i === seat ? 0 : handTotal(q)), 0);
          if (others >= 6) {
            const lack = RESOURCES.filter((r) => p.hand[r] < need[r]);
            const pick = mono.find((a) => a.resource === (lack[0] || 'wheat'));
            if (pick) return pick;
          }
        }
        const plenty = of('playPlenty');
        if (plenty.length) {
          const lack = [];
          RESOURCES.forEach((r) => { for (let i = p.hand[r]; i < need[r]; i++) lack.push(r); });
          if (lack.length) {
            const want = (lack.length >= 2 ? [lack[0], lack[1]] : [lack[0], lack[0]]).sort((a, b) => RESOURCES.indexOf(a) - RESOURCES.indexOf(b));
            const m = plenty.find((a) => a.take[0] === want[0] && a.take[1] === want[1]);
            if (m) return m;
          }
          if (level === 'easy') return plenty[0];
        }
        const rds = of('playRoads');
        if (rds.length && (goal === 'road' || level === 'easy' || st.extraRoads) && roadPlan(s, seat, level, st)) return rds[0];
        const kn = of('playKnight');
        if (kn.length) {
          const blocked = GEOMETRY.tiles[s.robber].vertices.some((v) => s.buildings[v] && s.buildings[v].owner === seat);
          const armyClose = p.played.knight + 1 >= ARMY_MIN && s.army.holder !== seat;
          if (blocked || armyClose || level === 'easy' || st.knightEager) return kn[0];
        }
      }
      // Cambio con el banco hacia el objetivo.
      const tr = bestTradeFor(s, seat, goal, legal);
      if (tr) return tr;
      // Si el banco no alcanza, pregunta a los demás.
      const off = aiOffer(s, seat, goal, p);
      if (off) return off;
      const roads = of('buildRoad');
      // La exploradora alarga su red sin esperar a quedarse sin sitios, mientras no tenga el título
      // y le quede madera y ladrillo para el poblado.
      const roam = st.extraRoads && s.longest.holder !== seat && (!spotAvailable(s, seat) || (p.hand.wood >= 2 && p.hand.brick >= 2));
      if (roads.length && (goal === 'road' || roam || (level === 'easy' && !spotAvailable(s, seat)))) {
        const plan = roadPlan(s, seat, level, st);
        if (plan) { const m = roads.find((a) => a.edge === plan.edge); if (m) return m; }
      }
      const buy = of('buyCard');
      if (buy.length && (goal === 'card' || goal === null || handTotal(p) > 7)) return buy[0];
      // Con la mano llena, gasta en lo que pueda para no perder la mitad con un 7.
      if (handTotal(p) > 7) {
        if (roads.length) {
          const plan = roadPlan(s, seat, level, st);
          if (plan) { const m = roads.find((a) => a.edge === plan.edge); if (m) return m; }
        }
        if (buy.length) return buy[0];
      }
      return of('endTurn')[0];
    }
    function aiRespondTrade(vw, seat, level, offer) {
      const s = vw, p = s.players[seat];
      if (!p || !p.hand || !offer || !hasRes(p, offer.get || {})) return 'reject';
      const after = Object.assign({}, p.hand);
      for (const r in offer.get) after[r] -= offer.get[r];
      for (const r in offer.give) after[r] = (after[r] || 0) + offer.give[r];
      const st = AI_STYLES[aiStyle(s, seat)];
      const goal = chooseGoal(s, seat, level === 'easy' ? 'easy' : 'normal', st);
      const need = goalNeed(goal);
      const def = (h) => RESOURCES.reduce((a, r) => a + Math.max(0, need[r] - h[r]), 0);
      if (level === 'easy') {
        const before = goal && RESOURCES.every((r) => p.hand[r] >= need[r]);
        const still = goal && RESOURCES.every((r) => after[r] >= need[r]);
        return before && !still ? 'reject' : 'accept';
      }
      const from = offer.from === undefined ? s.current : offer.from;
      // El mercader le cambia a casi cualquiera y acepta cambios parejos que no lo alejan de su
      // objetivo, siempre que reciba al menos tantas cartas como da.
      if (publicScore(s, from).total >= (st.tradeEager ? 9 : 8)) return 'reject';
      if (def(after) < def(p.hand)) return 'accept';
      return st.tradeEager && def(after) === def(p.hand) && sumRes(offer.give) >= sumRes(offer.get) ? 'accept' : 'reject';
    }

    // ------------------------------------------------------------------ Formatos
    const MIGRATIONS = {
      'comarca-partida': { 1: null }, 'comarca-tablero': { 1: null }, 'comarca-tableros': { 1: null },
      'comarca-prefs': { 1: null }, 'comarca-copia': { 1: null },
    };
    const CURRENT = { 'comarca-partida': 1, 'comarca-tablero': 1, 'comarca-tableros': 1, 'comarca-prefs': 1, 'comarca-copia': 1 };
    function migrate(obj, format) {
      if (!isObj(obj)) throw CoreError('bad-format');
      const chain = MIGRATIONS[format];
      if (!chain) throw CoreError('bad-format');
      let o = obj;
      if (!isInt(o.v) || o.v < 1) throw CoreError('bad-format', 'v');
      if (o.v > CURRENT[format]) throw CoreError('version-futura');
      while (o.v < CURRENT[format]) {
        const f = chain[o.v];
        if (typeof f !== 'function') throw CoreError('bad-format', 'migración');
        o = f(o);
      }
      return o;
    }
    function encodeUrl(seed) {
      const s = parseSeed(seed);
      if (!s) throw CoreError('bad-action', 'semilla');
      return '#v=1&s=' + s;
    }
    function decodeUrl(hash) {
      try {
        if (typeof hash !== 'string' || hash.length > 500) return null;
        const h = hash.replace(/^#/, '');
        const kv = {};
        for (const part of h.split('&')) {
          const i = part.indexOf('=');
          if (i < 0) continue;
          let k, v;
          try { k = decodeURIComponent(part.slice(0, i)); v = decodeURIComponent(part.slice(i + 1)); } catch (e) { continue; }
          kv[k] = v;
        }
        if (kv.v !== '1') return null;
        const seed = parseSeed(kv.s || '');
        if (!seed) return null;
        const out = { seed };
        if (kv.modo === 'diseñar' || kv.modo === 'disenar') out.modo = 'diseñar';
        return out;
      } catch (e) { return null; }
    }
    const SAVE_MAX = 2 * 1024 * 1024, ACTIONS_MAX = 20000;
    function encodeSave(o) {
      const out = {
        format: 'comarca-partida', v: FORMAT_VERSION, seed: o.seed,
        config: Object.assign({ mode: o.config.mode, players: o.config.players.map((p) => Object.assign({ name: p.name, color: p.color, kind: p.kind, aiLevel: p.aiLevel === undefined ? null : p.aiLevel }, p.letter ? { letter: p.letter } : {})) }, o.config.first ? { first: o.config.first } : {}),
        board: o.board || null,
        actions: o.actions || [],
      };
      if (o.snapshot) out.snapshot = o.snapshot;
      return JSON.stringify(out);
    }
    function saveFromGame(state, actions, withSnapshot) {
      return encodeSave({
        seed: state.seed,
        config: { mode: state.config.mode, players: state.players, first: state.config.first },
        board: state.board.origin === 'custom' ? state.board : null,
        actions, snapshot: withSnapshot ? state : undefined,
      });
    }
    function parseJson(text, max) {
      if (typeof text !== 'string' || !text.length) return { error: 'bad-json' };
      if (text.length > max) return { error: 'too-big' };
      try { return { obj: JSON.parse(text) }; } catch (e) { return { error: 'bad-json' }; }
    }
    function decodeSave(text) {
      try {
        const pj = parseJson(text, SAVE_MAX);
        if (pj.error) return { ok: false, error: pj.error };
        let o = pj.obj;
        if (!isObj(o) || o.format !== 'comarca-partida') return { ok: false, error: 'bad-format' };
        try { o = migrate(o, 'comarca-partida'); } catch (e) { return { ok: false, error: e.code || 'bad-format' }; }
        if (!parseSeed(o.seed) || !isObj(o.config) || !Array.isArray(o.config.players) || !Array.isArray(o.actions)) return { ok: false, error: 'bad-shape' };
        if (o.actions.length > ACTIONS_MAX) return { ok: false, error: 'too-big' };
        if (o.board !== null && o.board !== undefined && validateBoard(o.board, { strict: o.board && o.board.origin === 'seed' })) return { ok: false, error: 'bad-shape' };
        let state;
        try {
          state = newGame({ seed: o.seed, mode: o.config.mode, players: o.config.players, first: o.config.first, board: o.board || null });
        } catch (e) { return { ok: false, error: 'bad-shape' }; }
        const warnings = [], actions = [];
        for (let k = 0; k < o.actions.length; k++) {
          let r = apply(state, o.actions[k]);
          // Guardados de antes: con víctima única el robo era automático. Se agrega el robo implícito.
          if (!r.ok && state.phase === 'steal' && o.actions[k] && o.actions[k].type !== 'steal') {
            const vs = victims(state, state.current, state.robber);
            const implied = vs.length === 1 && apply(state, { type: 'steal', seat: state.current, from: vs[0] });
            if (implied && implied.ok) {
              const r2 = apply(implied.state, o.actions[k]);
              if (r2.ok) { actions.push({ type: 'steal', seat: state.current, from: vs[0] }); state = implied.state; r = r2; }
            }
          }
          if (!r.ok) { warnings.push('acciones-invalidas', k); break; }
          actions.push(o.actions[k]);
          state = r.state;
        }
        // Guardado de antes justo después de mover a los bandoleros sobre una víctima única.
        if (!warnings.length && state.phase === 'steal' && isObj(o.snapshot) && o.snapshot.phase !== 'steal') {
          const vs = victims(state, state.current, state.robber);
          const imp = vs.length === 1 && { type: 'steal', seat: state.current, from: vs[0] };
          const r = imp && apply(state, imp);
          if (r && r.ok) { actions.push(imp); state = r.state; }
        }
        const save = {
          seed: o.seed, config: Object.assign({ mode: state.config.mode, players: state.players.map((p) => Object.assign({ name: p.name, color: p.color, kind: p.kind, aiLevel: p.aiLevel }, p.letter ? { letter: p.letter } : {})) }, state.config.first ? { first: state.config.first } : {}),
          board: o.board || null, actions,
        };
        let snapshotOk = false;
        if (o.snapshot !== undefined) {
          try { snapshotOk = JSON.stringify(o.snapshot) === JSON.stringify(state); } catch (e) { snapshotOk = false; }
        }
        return { ok: true, state, save, warnings, snapshotOk };
      } catch (e) { return { ok: false, error: 'bad-shape' }; }
    }
    const PREFS_DEFAULT = { v: 1, theme: 'auto', reducedMotion: false, names: [], aiLevel: 'normal', lastMode: 'local', logMode: 'table', hideStats: false, animSpeed: 2, skin: 'comarca' };
    function encodePrefs(p) {
      const d = decodePrefs(JSON.stringify(Object.assign({ v: 1 }, p || {})));
      return JSON.stringify(d);
    }
    function decodePrefs(text) {
      const out = clone(PREFS_DEFAULT);
      try {
        const pj = parseJson(text, 64 * 1024);
        if (pj.error) return out;
        let o = pj.obj;
        if (!isObj(o)) return out;
        if (o.v === undefined) o = Object.assign({}, o, { v: 1 });
        try { o = migrate(o, 'comarca-prefs'); } catch (e) { return out; }
        if (['auto', 'light', 'dark'].indexOf(o.theme) >= 0) out.theme = o.theme;
        if (typeof o.reducedMotion === 'boolean') out.reducedMotion = o.reducedMotion;
        if (Array.isArray(o.names)) out.names = o.names.slice(0, 4).map(cleanName).filter(Boolean);
        if (o.aiLevel === 'easy' || o.aiLevel === 'normal') out.aiLevel = o.aiLevel;
        if (['local', 'ai', 'online'].indexOf(o.lastMode) >= 0) out.lastMode = o.lastMode;
        // Registro: «table» (turno actual y anterior), «full» (todo) o «none» (solo avisos).
        if (['table', 'full', 'none'].indexOf(o.logMode) >= 0) out.logMode = o.logMode;
        // Rivales «de memoria»: la interfaz no muestra sus puntos, cartas ni estilo.
        if (typeof o.hideStats === 'boolean') out.hideStats = o.hideStats;
        // Velocidad de las animaciones y del ritmo de los bots: 0 (muy lenta) … 4 (rápida).
        if (Number.isInteger(o.animSpeed) && o.animSpeed >= 0 && o.animSpeed <= 4) out.animSpeed = o.animSpeed;
        // Ambientación (solo aspecto): un id corto; la interfaz usa la de base si no la conoce.
        if (typeof o.skin === 'string' && /^[a-z]{1,20}$/.test(o.skin)) out.skin = o.skin;
      } catch (e) { /* valores por defecto */ }
      return out;
    }
    function cleanBoard(b) {
      return { tiles: b.tiles.map((t) => ({ type: t.type, number: t.type === 'desert' ? null : t.number })), ports: b.ports.slice(), origin: 'custom' };
    }
    function encodeBoardFile(board, name) {
      return JSON.stringify({ format: 'comarca-tablero', v: 1, name: cleanName(name) || 'Sin nombre', board: cleanBoard(board) });
    }
    function decodeBoardFile(text) {
      try {
        const pj = parseJson(text, 256 * 1024);
        if (pj.error) return { ok: false, error: pj.error };
        let o = pj.obj;
        if (!isObj(o) || o.format !== 'comarca-tablero') return { ok: false, error: 'bad-format' };
        try { o = migrate(o, 'comarca-tablero'); } catch (e) { return { ok: false, error: e.code || 'bad-format' }; }
        const name = cleanName(o.name);
        if (!name) return { ok: false, error: 'bad-shape' };
        if (!isObj(o.board)) return { ok: false, error: 'bad-shape' };
        const b = Object.assign({}, o.board, { origin: 'custom' });
        if (validateBoard(b, { strict: false })) return { ok: false, error: 'bad-shape' };
        const board = cleanBoard(b);
        return { ok: true, name, board, warnings: boardWarnings(board) };
      } catch (e) { return { ok: false, error: 'bad-shape' }; }
    }
    function encodeBoardLibrary(lib) {
      const boards = (lib && Array.isArray(lib.boards) ? lib.boards : []).map((e) => ({ name: cleanName(e.name) || 'Sin nombre', board: cleanBoard(e.board), updated: isInt(e.updated) && e.updated >= 0 ? e.updated : 0 }));
      return JSON.stringify({ v: 1, format: 'comarca-tableros', boards });
    }
    function decodeBoardLibrary(text) {
      const empty = { v: 1, boards: [] };
      try {
        const pj = parseJson(text, SAVE_MAX);
        if (pj.error) return { ok: false, error: pj.error, lib: empty, dropped: 0 };
        let o = pj.obj;
        if (!isObj(o)) return { ok: false, error: 'bad-format', lib: empty, dropped: 0 };
        try { o = migrate(o, 'comarca-tableros'); } catch (e) { return { ok: false, error: e.code || 'bad-format', lib: empty, dropped: 0 }; }
        if (!Array.isArray(o.boards)) return { ok: false, error: 'bad-shape', lib: empty, dropped: 0 };
        const boards = [];
        let dropped = 0;
        for (const e of o.boards.slice(0, 500)) {
          try {
            const name = isObj(e) ? cleanName(e.name) : null;
            const b = isObj(e) && isObj(e.board) ? Object.assign({}, e.board, { origin: 'custom' }) : null;
            if (!name || !b || validateBoard(b, { strict: false })) { dropped++; continue; }
            boards.push({ name, board: cleanBoard(b), updated: isInt(e.updated) && e.updated >= 0 ? e.updated : 0 });
          } catch (er) { dropped++; }
        }
        return { ok: true, lib: { v: 1, boards }, dropped };
      } catch (e) { return { ok: false, error: 'bad-shape', lib: empty, dropped: 0 }; }
    }
    const ROOM_RE = new RegExp('^[' + SEED_ALPHABET + ']{4}$');
    function checkView(v) {
      if (!isObj(v) || !isObj(v.board) || !Array.isArray(v.players)) return false;
      if (validateBoard(Object.assign({}, v.board, { origin: v.board.origin === 'seed' ? 'seed' : 'custom' }), { strict: false })) return false;
      if (v.players.length < 3 || v.players.length > 4) return false;
      for (const p of v.players) {
        if (!isObj(p) || !cleanName(p.name) || !isInt(p.color) || p.color < 0 || p.color > 3) return false;
        if (p.letter !== undefined && cleanLetter(p.letter) !== p.letter) return false;
        if (p.hand !== null && p.hand !== undefined && !parseRes(p.hand)) return false;
      }
      if (!Array.isArray(v.buildings) || v.buildings.length !== NV || !Array.isArray(v.roads) || v.roads.length !== NE) return false;
      for (const b of v.buildings) if (b !== null && (!isObj(b) || !anyIdx(b.owner, v.players.length) || (b.kind !== 'settlement' && b.kind !== 'city'))) return false;
      for (const r of v.roads) if (r !== null && !anyIdx(r, v.players.length)) return false;
      if (!anyIdx(v.robber, NT)) return false;
      if (v.log !== undefined && !Array.isArray(v.log)) return false;
      return true;
    }
    function encodeCopy(vw, room) {
      return JSON.stringify({ v: 1, format: 'comarca-copia', room: String(room || ''), view: vw });
    }
    function decodeCopy(text) {
      try {
        const pj = parseJson(text, SAVE_MAX);
        if (pj.error) return { ok: false, error: pj.error };
        let o = pj.obj;
        if (!isObj(o) || o.format !== 'comarca-copia') return { ok: false, error: 'bad-format' };
        try { o = migrate(o, 'comarca-copia'); } catch (e) { return { ok: false, error: e.code || 'bad-format' }; }
        if (typeof o.room !== 'string' || !ROOM_RE.test(o.room)) return { ok: false, error: 'bad-shape' };
        if (!checkView(o.view)) return { ok: false, error: 'bad-shape' };
        return { ok: true, room: o.room, view: o.view };
      } catch (e) { return { ok: false, error: 'bad-shape' }; }
    }

    // ------------------------------------------------------------------ Mensajes de red (forma)
    const NET_MAX = 64 * 1024;
    const TOKEN_RE = /^[A-Za-z0-9]{16,32}$/;
    function parseNetMessage(input) {
      try {
        let obj = input, size;
        if (typeof input === 'string') {
          if (input.length > NET_MAX) return { ok: false, error: 'bad-message' };
          try { obj = JSON.parse(input); } catch (e) { return { ok: false, error: 'bad-message' }; }
          size = input.length;
        } else {
          try { size = JSON.stringify(input).length; } catch (e) { return { ok: false, error: 'bad-message' }; }
        }
        if (size > NET_MAX) return { ok: false, error: 'bad-message' };
        if (!isObj(obj) || typeof obj.t !== 'string') return { ok: false, error: 'bad-message' };
        if (obj.proto !== PROTO) return { ok: false, error: 'proto' };
        const m = obj;
        const ok = (msg) => ({ ok: true, msg });
        const bad = { ok: false, error: 'bad-message' };
        const seatOrNull = (x) => x === null || anyIdx(x, 4);
        switch (m.t) {
          case 'hello': {
            const name = cleanName(m.name);
            if (!name || typeof m.token !== 'string' || !TOKEN_RE.test(m.token)) return bad;
            if (m.version !== undefined && (typeof m.version !== 'string' || m.version.length > 20)) return bad;
            const pref = {};
            if (cleanLetter(m.letter)) pref.letter = cleanLetter(m.letter); // preferencias: el anfitrión decide si están libres
            if (anyIdx(m.color, 4)) pref.color = m.color;
            return ok(Object.assign({ t: 'hello', proto: PROTO, name, token: m.token, version: m.version || '' }, pref));
          }
          case 'intent': {
            if (!isInt(m.seq) || m.seq < 0) return bad;
            const a = m.action;
            if (!isObj(a) || typeof a.type !== 'string' || ACTION_TYPES.indexOf(a.type) < 0 || H[a.type].hostOnly) return bad;
            if ('seat' in a) return bad;
            return ok({ t: 'intent', proto: PROTO, seq: m.seq, action: clone(a) });
          }
          case 'ping': case 'bye': return ok({ t: m.t, proto: PROTO });
          // Chat. Del invitado: solo { text }. Del anfitrión: { id, from, seat, text }; el nombre lo pone
          // el anfitrión según el puesto de quien lo mandó, nunca lo toma del mensaje.
          case 'chat': {
            const text = cleanChat(m.text);
            if (!text) return bad;
            if (m.from === undefined) return ok({ t: 'chat', proto: PROTO, text });
            const from = cleanName(m.from);
            if (!from || !isInt(m.id) || m.id < 0 || !seatOrNull(m.seat)) return bad;
            return ok({ t: 'chat', proto: PROTO, id: m.id, from, seat: m.seat, text });
          }
          case 'welcome': {
            if (!seatOrNull(m.seat) || typeof m.room !== 'string' || !ROOM_RE.test(m.room) || !Array.isArray(m.players) || m.players.length > 4) return bad;
            return ok({ t: 'welcome', proto: PROTO, seat: m.seat, room: m.room, players: m.players.map((p) => ({ name: (isObj(p) && cleanName(p.name)) || '?' })) });
          }
          case 'lobby': {
            if (!Array.isArray(m.players) || m.players.length > 4) return bad;
            const players = m.players.map((p) => ({ name: (isObj(p) && cleanName(p.name)) || '?', connected: !!(isObj(p) && p.connected), bot: isObj(p) && p.bot === true, letter: (isObj(p) && cleanLetter(p.letter)) || null, color: isObj(p) && anyIdx(p.color, 4) ? p.color : null }));
            return ok({ t: 'lobby', proto: PROTO, players, config: isObj(m.config) ? m.config : {} });
          }
          case 'state': {
            if (!isInt(m.rev) || m.rev < 0 || !checkView(m.view)) return bad;
            if (m.last !== undefined && !Array.isArray(m.last)) return bad;
            return ok({ t: 'state', proto: PROTO, rev: m.rev, view: m.view, last: m.last || [] });
          }
          case 'reject': {
            if (!isInt(m.seq) || ERROR_CODES.indexOf(m.code) < 0) return bad;
            return ok({ t: 'reject', proto: PROTO, seq: m.seq, code: m.code });
          }
          case 'presence': {
            if (!Array.isArray(m.seats) || m.seats.length > 4) return bad;
            return ok({ t: 'presence', proto: PROTO, seats: m.seats.map((x) => ({ connected: !!(isObj(x) && x.connected), name: (isObj(x) && cleanName(x.name)) || '?' })) });
          }
          case 'closed': return ok({ t: 'closed', proto: PROTO, reason: typeof m.reason === 'string' ? m.reason.slice(0, 100) : '' });
          case 'error': {
            if (['proto', 'full', 'bad-message'].indexOf(m.code) < 0) return bad;
            return ok({ t: 'error', proto: PROTO, code: m.code });
          }
          default: return bad;
        }
      } catch (e) { return { ok: false, error: 'bad-message' }; }
    }

    return {
      RESOURCES, TILE_TYPES, TILE_COUNTS, NUMBER_TOKENS, PORT_TYPES, PORT_KINDS, COSTS, PIECES,
      BANK_START, DECK, CARD_TYPES, VP_TO_WIN, LONGEST_MIN, ARMY_MIN, SEED_ALPHABET, SEED_LENGTH,
      FORMAT_VERSION, PROTO, PIPS, ERROR_CODES, ACTION_REVEALS, ACTION_TYPES, GEOMETRY,
      CoreError, fnv1a, next, shuffle, newSeed, parseSeed,
      generateBoard, validateBoard, boardWarnings, newGame,
      validate, apply, applyUnchecked, actor, actionReveals, legalActions, targets, missing, bankRate,
      score, publicScore, longestFor, view, isOver, clone,
      AI_STYLE_IDS, aiSeed, aiStyle, aiDecide, aiRespondTrade,
      migrate, encodeUrl, decodeUrl, encodeSave, decodeSave, saveFromGame,
      encodePrefs, decodePrefs, encodeBoardFile, decodeBoardFile, encodeBoardLibrary, decodeBoardLibrary,
      encodeCopy, decodeCopy, parseNetMessage, cleanChat, CHAT_MAX, cleanLetter, drawFirst,
    };
  }
  const api = ComarcaCoreFactory();
  api.source = ComarcaCoreFactory.toString();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.ComarcaCore = api;
})();
