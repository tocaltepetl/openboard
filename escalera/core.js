// Escalera: núcleo de reglas. Puro: sin pantalla, red, almacenamiento, reloj ni azar externo.
// En el navegador queda como EscaleraCore global; en Node se carga con require("./core.js").
// Está escrito como una fábrica autocontenida para poder serializarla (source) y crear un Worker.
(function () {
  function EscaleraCoreFactory() {
    'use strict';

    // ------------------------------------------------------------------ Constantes
    const TILE_COUNT = 106;
    const JOKERS = [104, 105];
    const RACK_SIZE = 14;
    const JOKER_POINTS = 30;
    const SEED_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
    const SEED_LENGTH = 6;
    const MODEL_VERSION = 1;
    const FORMAT_VERSION = 1;
    const PROTO = 1;
    const MODES = ['solo', 'bots', 'local', 'online'];
    const KINDS = ['human', 'ai', 'remote'];
    const AI_LEVELS = ['easy', 'normal', 'hard'];
    const HINT_LEVELS = ['off', 'basic', 'full'];
    const TURN_SECONDS = [null, 30, 60, 120];
    const MAX_HANDS = 99; // tope de seguridad para partidas «hasta un puntaje»
    const MAX_ACTIONS = 5000;
    const MAX_SAVE_BYTES = 1000000;
    const MAX_NET_BYTES = 65536;
    const DEFAULT_NODE_BUDGET = 200000;

    const isInt = (x) => Number.isInteger(x);
    const clone = (x) => JSON.parse(JSON.stringify(x));
    const hintRank = (l) => HINT_LEVELS.indexOf(l);
    const E = (code) => ({ code });

    // ------------------------------------------------------------------ Fichas (R1)
    const isTile = (id) => isInt(id) && id >= 0 && id < TILE_COUNT;
    const isJoker = (id) => id === 104 || id === 105;
    const tileColor = (id) => Math.floor(id / 26);
    const tileNumber = (id) => Math.floor((id % 26) / 2) + 1;
    const tilePoints = (id) => (isJoker(id) ? JOKER_POINTS : tileNumber(id));
    function rackPoints(ids) {
      let s = 0;
      for (const id of ids) s += tilePoints(id);
      return s;
    }
    function sortRack(ids, by) {
      const key = by === 'number'
        ? (id) => (isJoker(id) ? 10000 + id : tileNumber(id) * 100 + tileColor(id) * 2 + (id % 2))
        : (id) => (isJoker(id) ? 10000 + id : id);
      return ids.slice().sort((a, b) => key(a) - key(b));
    }

    // ------------------------------------------------------------------ Combinaciones (R2)
    function analyze(combo) {
      if (!Array.isArray(combo) || combo.length < 3) return { error: 'too-short' };
      const seen = new Set();
      for (const id of combo) {
        if (!isTile(id) || seen.has(id)) return { error: 'bad-tile' };
        seen.add(id);
      }
      const n = combo.length;
      const real = [];
      for (let i = 0; i < n; i++) if (!isJoker(combo[i])) real.push(i);
      if (!real.length) return { error: 'too-short' };
      const runOf = (start) => {
        const values = [];
        for (let i = 0; i < n; i++) values.push(start + i);
        return { kind: 'run', values };
      };
      const groupOf = (num) => ({ kind: 'group', values: combo.map(() => num) });
      if (real.length === 1) {
        const p = real[0], num = tileNumber(combo[p]), start = num - p;
        if (start >= 1 && start + n - 1 <= 13) return runOf(start);
        if (n <= 4) return groupOf(num);
        return { error: 'run-out-of-range' };
      }
      const nums = real.map((i) => tileNumber(combo[i]));
      const cols = real.map((i) => tileColor(combo[i]));
      if (nums.every((x) => x === nums[0])) {
        if (new Set(cols).size !== cols.length) return { error: 'group-same-color' };
        if (n > 4) return { error: 'group-too-long' };
        return groupOf(nums[0]);
      }
      if (cols.every((x) => x === cols[0])) {
        const start = nums[0] - real[0];
        for (let k = 1; k < real.length; k++) if (nums[k] !== start + real[k]) return { error: 'run-not-consecutive' };
        if (start < 1 || start + n - 1 > 13) return { error: 'run-out-of-range' };
        return runOf(start);
      }
      return { error: new Set(nums).size < nums.length ? 'group-different-number' : 'run-mixed-color' };
    }
    function classify(combo) {
      const a = analyze(combo);
      if (a.error) return null;
      return { kind: a.kind, values: a.values, points: a.values.reduce((s, x) => s + x, 0) };
    }
    function comboError(combo) {
      const a = analyze(combo);
      return a.error ? (a.error === 'bad-tile' ? 'unknown-tile' : a.error) : null;
    }

    // ------------------------------------------------------------------ Azar con semilla (R3)
    function fnv1a(str) {
      let h = 0x811c9dc5;
      for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 0x01000193) >>> 0;
      }
      return h >>> 0;
    }
    function mulberry32(a) {
      a = a >>> 0;
      return function () {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }
    function shuffle(arr, rng) {
      const a = arr.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
      }
      return a;
    }
    function newSeed(rand32) {
      const rng = mulberry32((rand32 >>> 0) ^ 0x9e3779b9);
      let s = '';
      for (let i = 0; i < SEED_LENGTH; i++) s += SEED_ALPHABET[Math.floor(rng() * SEED_ALPHABET.length)];
      return s;
    }
    function parseSeed(text) {
      if (typeof text !== 'string') return null;
      const s = text.replace(/\s+/g, '').toUpperCase();
      if (s.length !== SEED_LENGTH) return null;
      for (const ch of s) if (SEED_ALPHABET.indexOf(ch) < 0) return null;
      return s;
    }
    function newRoomCode(rand32) {
      return newSeed(rand32).slice(0, 4);
    }

    // ------------------------------------------------------------------ Configuración
    function parseSeat(s, maxHint) {
      if (!s || typeof s !== 'object') return null;
      const name = typeof s.name === 'string' ? s.name.trim() : '';
      if (name.length < 1 || name.length > 20) return null;
      if (KINDS.indexOf(s.kind) < 0) return null;
      let aiLevel = null;
      if (s.kind === 'ai') {
        if (AI_LEVELS.indexOf(s.aiLevel) < 0) return null;
        aiLevel = s.aiLevel;
      }
      const hintLevel = s.hintLevel === undefined ? 'off' : s.hintLevel;
      if (hintRank(hintLevel) < 0) return null;
      if (hintRank(hintLevel) > hintRank(maxHint)) return null;
      if (s.kind === 'ai' && hintLevel !== 'off') return null;
      if (!isInt(s.mark) || s.mark < 0 || s.mark > 3) return null;
      return { name, kind: s.kind, aiLevel, hintLevel, mark: s.mark };
    }
    function parseHands(h) {
      if (h === undefined) return 1;
      if (h === 1 || h === 3 || h === 5) return h;
      if (h && typeof h === 'object' && isInt(h.target) && h.target >= 50 && h.target <= 1000) return { target: h.target };
      return null;
    }
    function parseConfig(obj) {
      const fail = (error) => ({ ok: false, error });
      if (!obj || typeof obj !== 'object') return fail('config');
      if (MODES.indexOf(obj.mode) < 0) return fail('mode');
      const hintLevel = obj.hintLevel === undefined ? 'off' : obj.hintLevel;
      if (hintRank(hintLevel) < 0) return fail('hintLevel');
      if (!Array.isArray(obj.seats) || obj.seats.length < 1 || obj.seats.length > 4) return fail('seats');
      const seats = [];
      for (const raw of obj.seats) {
        const s = parseSeat(raw, hintLevel);
        if (!s) return fail('seat');
        seats.push(s);
      }
      if (new Set(seats.map((s) => s.mark)).size !== seats.length) return fail('mark');
      const count = (k) => seats.filter((s) => s.kind === k).length;
      const n = seats.length;
      if (obj.mode === 'solo') {
        if (n !== 1 || seats[0].kind !== 'human') return fail('seats');
      } else if (obj.mode === 'bots') {
        if (count('human') !== 1 || count('remote') || count('ai') < 1 || count('ai') > 3) return fail('seats');
      } else if (obj.mode === 'local') {
        if (count('human') < 2 || count('remote') || n > 4) return fail('seats');
      } else {
        if (n < 2 || seats[0].kind !== 'human' || seats.slice(1).some((s) => s.kind === 'human')) return fail('seats');
      }
      const hands = obj.mode === 'solo' ? 1 : parseHands(obj.hands);
      if (hands === null) return fail('hands');
      const turnSeconds = obj.turnSeconds === undefined ? null : obj.turnSeconds;
      if (TURN_SECONDS.indexOf(turnSeconds) < 0) return fail('turnSeconds');
      const initialMeld = obj.initialMeld === undefined ? 30 : obj.initialMeld;
      if (!isInt(initialMeld) || initialMeld < 0 || initialMeld > 60 || initialMeld % 5) return fail('initialMeld');
      // Variante: reorganizar la mesa en el mismo turno de la bajada inicial (por omisión, no).
      const meldRearrange = obj.meldRearrange === undefined ? false : obj.meldRearrange;
      if (typeof meldRearrange !== 'boolean') return fail('meldRearrange');
      return { ok: true, config: { mode: obj.mode, seats, hands, turnSeconds, initialMeld, meldRearrange, hintLevel } };
    }

    // ------------------------------------------------------------------ Partida
    function range(n) {
      const a = [];
      for (let i = 0; i < n; i++) a.push(i);
      return a;
    }
    function newGame(seed, config) {
      const n = config.seats.length;
      const g = {
        v: MODEL_VERSION, seed, config: clone(config), hand: 0, phase: 'play', first: 0, turn: 0, turnCount: 0,
        table: [], racks: [], pool: [], melded: [], passStreak: 0,
        scores: new Array(n).fill(0), handResults: [], hintsUsed: [], draws: [], log: [],
      };
      return dealInto(g, 1);
    }
    function dealHand(state, k) {
      return dealInto(clone(state), k);
    }
    function dealInto(g, k) {
      const n = g.config.seats.length;
      const rng = mulberry32(fnv1a(g.seed + '/mano/' + k));
      const tiles = shuffle(range(TILE_COUNT), rng);
      g.racks = [];
      for (let s = 0; s < n; s++) g.racks.push(tiles.slice(s * RACK_SIZE, (s + 1) * RACK_SIZE));
      g.pool = tiles.slice(n * RACK_SIZE);
      if (k === 1) g.first = Math.floor(rng() * n);
      g.hand = k;
      g.phase = 'play';
      g.turn = (g.first + k - 1) % n;
      g.turnCount = 0;
      g.table = [];
      g.melded = new Array(n).fill(false);
      g.passStreak = 0;
      g.hintsUsed = g.config.seats.map(() => ({ basic: 0, full: 0 }));
      g.draws = new Array(n).fill(0);
      g.log = [{ type: 'deal', hand: k, start: g.turn }];
      return g;
    }

    // Comprueba una mesa propuesta. Sirve igual para el estado completo y para una vista.
    function checkPlay(oldTable, rack, newTable, melded, initialMeld, rearrange) {
      if (!Array.isArray(newTable) || newTable.length > 106) return E('bad-action');
      for (const c of newTable) if (!Array.isArray(c) || c.length > 106) return E('bad-action');
      const seen = new Set();
      for (const c of newTable) {
        for (const id of c) {
          if (!isTile(id)) return E('unknown-tile');
          if (seen.has(id)) return E('duplicate-tile');
          seen.add(id);
        }
      }
      const onTable = new Set();
      for (const c of oldTable) for (const id of c) onTable.add(id);
      const inRack = new Set(rack);
      for (const id of seen) if (!onTable.has(id) && !inRack.has(id)) return E('tile-not-yours');
      for (const id of onTable) if (!seen.has(id)) return E('table-tile-missing');
      let placed = 0;
      for (const id of seen) if (inRack.has(id)) placed++;
      if (!placed) return E('nothing-played');
      for (let i = 0; i < newTable.length; i++) {
        const err = comboError(newTable[i]);
        if (err) return { code: err, combo: i };
      }
      if (!melded) {
        const left = new Map();
        for (const c of oldTable) {
          const k = c.join(',');
          left.set(k, (left.get(k) || 0) + 1);
        }
        const fresh = [];
        newTable.forEach((c, i) => {
          const k = c.join(',');
          if (left.get(k) > 0) left.set(k, left.get(k) - 1);
          else fresh.push(i);
        });
        if (!rearrange) {
          // Regla clásica: en el turno de la bajada no se toca la mesa. El error dice qué
          // combinaciones nuevas usan fichas de la mesa y cuáles son.
          const mixed = fresh.filter((i) => newTable[i].some((id) => onTable.has(id)) && newTable[i].some((id) => inRack.has(id)));
          if (mixed.length) {
            const tiles = [];
            mixed.forEach((i) => newTable[i].forEach((id) => { if (onTable.has(id)) tiles.push(id); }));
            return { code: 'meld-uses-table', combo: mixed[0], combos: mixed, tiles };
          }
          for (const c of oldTable) {
            const k = c.join(',');
            if (left.get(k) > 0) {
              const set = new Set(c);
              const combos = [];
              newTable.forEach((n, i) => { if (n.some((id) => set.has(id))) combos.push(i); });
              return { code: 'table-touched-before-meld', combo: combos[0], combos, tiles: c.slice() };
            }
          }
        }
        // Solo cuentan las combinaciones nuevas hechas por completo con fichas del atril.
        let points = 0;
        for (const i of fresh) if (newTable[i].every((id) => inRack.has(id))) points += classify(newTable[i]).points;
        if (points < initialMeld) return { code: 'meld-too-low', points };
      }
      return null;
    }

    function validate(state, a) {
      if (!a || typeof a !== 'object' || typeof a.type !== 'string') return E('bad-action');
      if (a.type === 'nextHand') return state.phase === 'handOver' ? null : E('wrong-phase');
      if (['play', 'draw', 'timeout', 'useHint'].indexOf(a.type) < 0) return E('bad-action');
      const n = state.config.seats.length;
      if (!isInt(a.seat) || a.seat < 0 || a.seat >= n) return E('bad-action');
      if (state.phase !== 'play') return E('wrong-phase');
      if (a.seat !== state.turn) return E('not-your-turn');
      if (a.type === 'draw' || a.type === 'timeout') return null;
      if (a.type === 'useHint') {
        if (a.level !== 'basic' && a.level !== 'full') return E('bad-action');
        const max = Math.min(hintRank(state.config.seats[a.seat].hintLevel), hintRank(state.config.hintLevel));
        return hintRank(a.level) > max ? E('hint-not-allowed') : null;
      }
      return checkPlay(state.table, state.racks[a.seat], a.table, state.melded[a.seat], state.config.initialMeld, !!state.config.meldRearrange);
    }

    function handScore(state) {
      const n = state.config.seats.length;
      const rp = state.racks.map(rackPoints);
      const counts = state.racks.map((r) => r.length);
      const out = counts.indexOf(0);
      const delta = new Array(n).fill(0);
      let reason, winners;
      if (out >= 0) {
        reason = 'out';
        winners = [out];
        let total = 0;
        for (let i = 0; i < n; i++) if (i !== out) { delta[i] = rp[i] ? -rp[i] : 0; total += rp[i]; }
        delta[out] = total;
      } else {
        reason = 'blocked';
        const min = Math.min.apply(null, rp);
        const cands = range(n).filter((i) => rp[i] === min);
        const fewest = Math.min.apply(null, cands.map((i) => counts[i]));
        winners = cands.filter((i) => counts[i] === fewest);
        let total = 0;
        for (let i = 0; i < n; i++) {
          if (winners.indexOf(i) >= 0) continue;
          const d = rp[i] - min;
          delta[i] = d ? -d : 0;
          total += d;
        }
        for (const w of winners) delta[w] = total;
      }
      if (n === 1) {
        delta[0] = 0;
        winners = reason === 'out' ? [0] : [];
      }
      return { hand: state.hand, reason, winners, rackPoints: rp, delta, hintsUsed: clone(state.hintsUsed), draws: state.draws.slice() };
    }
    function gameFinished(g) {
      const h = g.config.hands;
      if (typeof h === 'number') return g.hand >= h;
      return g.hand >= MAX_HANDS || g.scores.some((s) => s >= h.target);
    }
    function endHand(g, events) {
      const res = handScore(g);
      g.handResults.push(res);
      res.delta.forEach((d, i) => { g.scores[i] += d; });
      g.phase = gameFinished(g) ? 'gameOver' : 'handOver';
      const ev = { type: 'handOver', hand: g.hand, reason: res.reason, winners: res.winners.slice() };
      g.log.push(ev);
      events.push(ev);
    }
    function nextTurn(g) {
      g.turn = (g.turn + 1) % g.config.seats.length;
      g.turnCount++;
    }

    function apply(state, a) {
      const err = validate(state, a);
      if (err) return { ok: false, error: err };
      const g = clone(state);
      const events = [];
      const push = (ev) => { g.log.push(ev); events.push(ev); };
      const n = g.config.seats.length;
      if (a.type === 'nextHand') {
        dealInto(g, g.hand + 1);
        events.push(g.log[0]);
      } else if (a.type === 'useHint') {
        g.hintsUsed[a.seat][a.level]++;
        push({ type: 'hint', seat: a.seat, level: a.level });
      } else if (a.type === 'play') {
        const rack = new Set(g.racks[a.seat]);
        const placed = [];
        for (const c of a.table) for (const id of c) if (rack.has(id)) placed.push(id);
        const placedSet = new Set(placed);
        g.table = a.table.map((c) => c.slice());
        g.racks[a.seat] = g.racks[a.seat].filter((id) => !placedSet.has(id));
        g.melded[a.seat] = true;
        g.passStreak = 0;
        push({ type: 'play', seat: a.seat, placed });
        if (!g.racks[a.seat].length) endHand(g, events);
        else nextTurn(g);
      } else {
        if (g.pool.length) {
          const tile = g.pool.shift();
          g.racks[a.seat].push(tile);
          g.draws[a.seat]++;
          g.passStreak = 0;
          push({ type: 'draw', seat: a.seat, tile, timeout: a.type === 'timeout' });
        } else {
          g.passStreak++;
          push({ type: 'pass', seat: a.seat, timeout: a.type === 'timeout' });
        }
        if (g.passStreak >= n) endHand(g, events);
        else nextTurn(g);
      }
      return { ok: true, state: g, events };
    }

    // ------------------------------------------------------------------ Vista redactada (R8)
    function redactEvent(e, seat) {
      if (e.type === 'draw' && e.seat !== seat) {
        const c = Object.assign({}, e);
        delete c.tile;
        return c;
      }
      return Object.assign({}, e);
    }
    function view(state, seat) {
      const s = isInt(seat) && seat >= 0 && seat < state.config.seats.length ? seat : null;
      const v = {};
      for (const k of Object.keys(state)) {
        if (k === 'pool' || k === 'racks' || k === 'log') continue;
        if (k === 'seed' && state.phase !== 'gameOver') continue;
        v[k] = clone(state[k]);
      }
      v.seat = s;
      v.rack = s === null ? [] : state.racks[s].slice();
      v.rackCounts = state.racks.map((r) => r.length);
      v.poolCount = state.pool.length;
      v.log = state.log.map((e) => redactEvent(e, s));
      return v;
    }
    const isOver = (state) => state.phase === 'gameOver';

    // ------------------------------------------------------------------ Historial del borrador (R6)
    function historyNew(snapshot, limit) {
      return { past: [clone(snapshot)], future: [], limit: isInt(limit) && limit > 0 ? limit : 300 };
    }
    function historyPush(h, snapshot) {
      const past = h.past.concat([clone(snapshot)]);
      while (past.length > h.limit) past.shift();
      return { past, future: [], limit: h.limit };
    }
    function historyUndo(h) {
      if (h.past.length < 2) return null;
      const past = h.past.slice(0, -1);
      const nh = { past, future: [h.past[h.past.length - 1]].concat(h.future), limit: h.limit };
      return { h: nh, snapshot: clone(past[past.length - 1]) };
    }
    function historyRedo(h) {
      if (!h.future.length) return null;
      const snap = h.future[0];
      const nh = { past: h.past.concat([snap]), future: h.future.slice(1), limit: h.limit };
      return { h: nh, snapshot: clone(snap) };
    }

    // ------------------------------------------------------------------ Búsqueda de jugadas (R5)
    // Solo trabaja sobre vistas: nunca recibe el pozo ni los atriles ajenos.
    function assertView(v) {
      if (!v || typeof v !== 'object' || 'pool' in v || 'racks' in v || !Array.isArray(v.rack)) {
        throw new Error('la búsqueda solo recibe vistas redactadas');
      }
    }
    function posOf(v) {
      return {
        table: v.table, rack: v.rack, melded: !!(v.melded && v.melded[v.seat]),
        initialMeld: v.config ? v.config.initialMeld : 30,
        rearrange: !!(v.config && v.config.meldRearrange),
      };
    }
    // Puntos de las fichas colocadas, con el valor que tienen en la mesa final.
    function placedPoints(table, placed) {
      const set = new Set(placed);
      let pts = 0;
      for (const c of table) {
        const k = classify(c);
        if (!k) continue;
        c.forEach((id, i) => { if (set.has(id)) pts += k.values[i]; });
      }
      return pts;
    }
    function makeHint(pos, table) {
      if (checkPlay(pos.table, pos.rack, table, pos.melded, pos.initialMeld, pos.rearrange)) return null;
      const onTable = new Set();
      pos.table.forEach((c) => c.forEach((id) => onTable.add(id)));
      const placed = [];
      table.forEach((c) => c.forEach((id) => { if (!onTable.has(id)) placed.push(id); }));
      return { table, placed, points: placedPoints(table, placed) };
    }
    const hintKey = (h) => h.placed.slice().sort((a, b) => a - b).join(',') + '|' + h.table.map((c) => c.join(',')).sort().join(';');
    function sortHints(list) {
      return list.sort((a, b) => b.placed.length - a.placed.length || b.points - a.points);
    }
    function uniqueHints(list) {
      const seen = new Set(), out = [];
      for (const h of list) {
        const k = hintKey(h);
        if (!seen.has(k)) { seen.add(k); out.push(h); }
      }
      return out;
    }

    // Conjuntos de combinaciones nuevas formadas solo con fichas del atril.
    function rackSets(rack, opts) {
      const k = opts.k || 1, minPoints = opts.minPoints || 0, budget = opts.budget || 20000;
      const byCell = [];
      for (let c = 0; c < 4; c++) { byCell.push([]); for (let v = 0; v <= 13; v++) byCell[c].push([]); }
      const jokers = [];
      for (const id of rack) {
        if (isJoker(id)) jokers.push(id);
        else byCell[tileColor(id)][tileNumber(id)].push(id);
      }
      const J = jokers.length;
      const cnt = byCell.map((row) => row.map((ids) => ids.length));
      const cands = [];
      const addCand = (cells) => {
        // Combinación de muestra con ids reales para clasificarla (solo importan número y color).
        const used = byCell.map((row) => row.map(() => 0));
        let j = 0;
        const sample = cells.map((cell) => {
          if (cell === null) return jokers[j++];
          return byCell[cell[0]][cell[1]][used[cell[0]][cell[1]]++];
        });
        const kc = classify(sample);
        if (!kc) return;
        cands.push({ cells, tiles: cells.length, jokers: cells.filter((x) => x === null).length, points: kc.points });
      };
      for (let c = 0; c < 4; c++) {
        for (let s = 1; s <= 11; s++) {
          let missing = 0;
          const cells = [];
          for (let v = s; v <= 13; v++) {
            if (cnt[c][v] > 0) cells.push([c, v]);
            else { missing++; cells.push(null); }
            if (missing > J) break;
            if (cells.length >= 3 && missing < cells.length) addCand(cells.slice());
          }
        }
      }
      for (let v = 1; v <= 13; v++) {
        const cols = [0, 1, 2, 3].filter((c) => cnt[c][v] > 0);
        for (let mask = 1; mask < 1 << cols.length; mask++) {
          const S = cols.filter((_, i) => mask & (1 << i));
          for (let jk = 0; jk <= Math.min(J, 4 - S.length); jk++) {
            const size = S.length + jk;
            if (size < 3 || size > 4) continue;
            const cells = S.map((c) => [c, v]);
            for (let i = 0; i < jk; i++) cells.splice(1, 0, null);
            addCand(cells);
          }
        }
      }
      cands.sort((a, b) => b.tiles - a.tiles || a.jokers - b.jokers || b.points - a.points);
      const left = cnt.map((row) => row.slice());
      let jLeft = J, nodes = 0;
      const best = [];
      const chosen = [];
      const fits = (cd) => {
        const need = new Map();
        let jk = 0;
        for (const cell of cd.cells) {
          if (cell === null) { jk++; continue; }
          const key = cell[0] * 14 + cell[1];
          need.set(key, (need.get(key) || 0) + 1);
        }
        if (jk > jLeft) return false;
        for (const [key, q] of need) if (left[Math.floor(key / 14)][key % 14] < q) return false;
        return true;
      };
      const take = (cd, sign) => {
        for (const cell of cd.cells) {
          if (cell === null) jLeft -= sign;
          else left[cell[0]][cell[1]] -= sign;
        }
      };
      const consider = (tiles, points) => {
        const sol = { idx: chosen.slice(), tiles, points };
        best.push(sol);
        best.sort((a, b) => b.tiles - a.tiles || b.points - a.points);
        if (best.length > k) best.pop();
      };
      const total = rack.length;
      (function rec(i, tiles, points) {
        if (nodes++ > budget) return;
        if (tiles > 0 && points >= minPoints) consider(tiles, points);
        if (best.length >= k) {
          const worst = best[best.length - 1];
          if (tiles + (total - tiles) < worst.tiles) return;
        }
        for (let j = i; j < cands.length; j++) {
          if (nodes > budget) return;
          const cd = cands[j];
          if (!fits(cd)) continue;
          take(cd, 1);
          chosen.push(j);
          rec(j, tiles + cd.tiles, points + cd.points);
          chosen.pop();
          take(cd, -1);
        }
      })(0, 0, 0);
      // Convierte cada solución en combinaciones con ids concretos.
      return best.map((sol) => {
        const pools = byCell.map((row) => row.map((ids) => ids.slice()));
        const jp = jokers.slice();
        const combos = sol.idx.map((j) => cands[j].cells.map((cell) => (cell === null ? jp.shift() : pools[cell[0]][cell[1]].shift())));
        const used = new Set();
        combos.forEach((c) => c.forEach((id) => used.add(id)));
        return { combos, rest: rack.filter((id) => !used.has(id)), tiles: sol.tiles, points: sol.points };
      });
    }

    // Agrega fichas sueltas a los extremos de las combinaciones de la mesa sin mover nada.
    function extendTable(table, rest) {
      const t = table.map((c) => c.slice());
      let left = rest.slice().sort((a, b) => (isJoker(a) ? 1 : 0) - (isJoker(b) ? 1 : 0) || a - b);
      let changed = true;
      while (changed) {
        changed = false;
        for (let i = 0; i < left.length && !changed; i++) {
          const id = left[i];
          for (let ci = 0; ci < t.length && !changed; ci++) {
            const c = t[ci];
            for (const cand of [c.concat([id]), [id].concat(c)]) {
              if (!comboError(cand)) {
                t[ci] = cand;
                left = left.slice(0, i).concat(left.slice(i + 1));
                changed = true;
                break;
              }
            }
          }
        }
      }
      return { table: t, rest: left };
    }

    function searchSimple(v, opts) {
      assertView(v);
      opts = opts || {};
      const pos = posOf(v);
      const k = opts.k || 5;
      const budget = opts.budget || 20000;
      const out = [];
      if (!pos.melded) {
        for (const s of rackSets(pos.rack, { k, minPoints: Math.max(1, pos.initialMeld), budget })) {
          const h = makeHint(pos, pos.table.concat(s.combos));
          if (h) out.push(h);
        }
        return sortHints(uniqueHints(out)).slice(0, k);
      }
      const sets = rackSets(pos.rack, { k, budget });
      sets.push({ combos: [], rest: pos.rack.slice() });
      for (const s of sets) {
        let table = pos.table.concat(s.combos);
        if (!opts.onlyNew) table = extendTable(pos.table, s.rest).table.concat(s.combos);
        const h = makeHint(pos, table);
        if (h) out.push(h);
      }
      return sortHints(uniqueHints(out)).slice(0, k);
    }

    // Búsqueda completa: programación dinámica sobre los números 1…13. Por color se lleva el largo de
    // hasta dos escaleras abiertas (0, 1, 2 o 3+); lo que no va a escaleras forma grupos. Las fichas
    // de la mesa son obligatorias y las del atril opcionales. Presupuesto de nodos para que sea
    // determinista; si se agota, se usa la búsqueda simple.
    const PAIRS = [];
    const PAIR_INDEX = {};
    for (let a = 0; a <= 3; a++) for (let b = a; b <= 3; b++) { PAIR_INDEX[a * 4 + b] = PAIRS.length; PAIRS.push([a, b]); }
    // TRANS[pairIdx][x] = [{next, g, acts}] : acts por ranura (de la menor a la mayor): ext, end, idle, start.
    const TRANS = PAIRS.map((pr) => {
      const byX = [[], [], []];
      for (let x = 0; x <= 2; x++) {
        const seen = new Set();
        const optsFor = (len) => (len === 0 ? [['idle', 0, 0], ['start', 1, 1]] : len === 3 ? [['ext', 1, 3], ['end', 0, 0]] : [['ext', 1, len + 1]]);
        for (const o0 of optsFor(pr[0])) {
          for (const o1 of optsFor(pr[1])) {
            const used = o0[1] + o1[1];
            if (used > x) continue;
            const g = x - used;
            const na = Math.min(o0[2], o1[2]), nb = Math.max(o0[2], o1[2]);
            const next = PAIR_INDEX[na * 4 + nb];
            const key = next * 3 + g;
            if (seen.has(key)) continue;
            seen.add(key);
            byX[x].push({ next, g, acts: [o0[0], o1[0]] });
          }
        }
      }
      return byX;
    });
    function groupsOk(n1, n2) {
      if (n2 === 0) return n1 === 0 || n1 === 3 || n1 === 4;
      const tot = n1 + 2 * n2;
      return tot >= 6 && tot <= 8;
    }
    function searchFull(v, opts) {
      assertView(v);
      opts = opts || {};
      const pos = posOf(v);
      if (!pos.melded) return searchSimple(v, opts);
      const simple = searchSimple(v, { k: opts.k || 5, budget: opts.simpleBudget });
      const budget = opts.nodeBudget || DEFAULT_NODE_BUDGET;
      const tIds = [], rIds = [];
      for (let c = 0; c < 4; c++) { tIds.push([]); rIds.push([]); for (let x = 0; x <= 13; x++) { tIds[c].push([]); rIds[c].push([]); } }
      const tJ = [], rJ = [];
      for (const c of pos.table) for (const id of c) { if (isJoker(id)) tJ.push(id); else tIds[tileColor(id)][tileNumber(id)].push(id); }
      for (const id of pos.rack) { if (isJoker(id)) rJ.push(id); else rIds[tileColor(id)][tileNumber(id)].push(id); }
      const JT = tJ.length + rJ.length;
      const memo = new Map();
      let nodes = 0, aborted = false;
      const NEG = -1e9;
      function best(val, code, jUsed) {
        if (val === 14) {
          for (let c = 0, cc = code; c < 4; c++, cc = Math.floor(cc / 10)) {
            const p = PAIRS[cc % 10];
            if (p[0] === 1 || p[0] === 2 || p[1] === 1 || p[1] === 2) return { score: NEG };
          }
          if (jUsed < tJ.length) return { score: NEG };
          return { score: (jUsed - tJ.length) * (1000 + JOKER_POINTS) };
        }
        const key = (val * 10000 + code) * 3 + jUsed;
        const hit = memo.get(key);
        if (hit) return hit;
        let bestRes = { score: NEG };
        const pairs = [];
        for (let c = 0, cc = code; c < 4; c++, cc = Math.floor(cc / 10)) pairs.push(cc % 10);
        const pick = [];
        (function color(c, nextCode, mult, jU, n1, n2, gain) {
          if (aborted) return;
          if (c === 4) {
            if (++nodes > budget) { aborted = true; return; }
            if (!groupsOk(n1, n2)) return;
            const r = best(val + 1, nextCode, jU);
            if (aborted || r.score <= NEG) return;
            const sc = r.score + gain;
            if (sc > bestRes.score) bestRes = { score: sc, pick: pick.slice() };
            return;
          }
          const m = tIds[c][val].length, avail = m + rIds[c][val].length;
          for (let real = m; real <= Math.min(2, avail); real++) {
            for (let jk = 0; jk + real <= 2 && jU + jk <= JT; jk++) {
              const x = real + jk;
              const opts2 = TRANS[pairs[c]][x];
              for (let ti = 0; ti < opts2.length; ti++) {
                const tr = opts2[ti];
                pick.push({ real, jk, ti });
                color(c + 1, nextCode + tr.next * mult, mult * 10, jU + jk,
                  n1 + (tr.g === 1 ? 1 : 0), n2 + (tr.g === 2 ? 1 : 0), gain + (real - m) * (1000 + val));
                pick.pop();
                if (aborted) return;
              }
            }
          }
        })(0, 0, 1, jUsed, 0, 0, 0);
        memo.set(key, bestRes);
        return bestRes;
      }
      const root = best(1, 0, 0);
      let full = null;
      if (!aborted && root.score > 0) {
        // Reconstrucción de la mesa a partir de las decisiones guardadas.
        const slots = [0, 1, 2, 3].map(() => [[], []]);
        const jpool = tJ.concat(rJ);
        const table = [];
        let code = 0, jUsed = 0;
        const lenState = (s) => Math.min(s.length, 3);
        for (let val = 1; val <= 13; val++) {
          const node = memo.get((val * 10000 + code) * 3 + jUsed);
          const pairs = [];
          for (let c = 0, cc = code; c < 4; c++, cc = Math.floor(cc / 10)) pairs.push(cc % 10);
          const groupTiles = [];
          let nextCode = 0, mult = 1;
          for (let c = 0; c < 4; c++) {
            const pk = node.pick[c];
            const m = tIds[c][val].length;
            const tiles = tIds[c][val].concat(rIds[c][val].slice(0, pk.real - m));
            for (let i = 0; i < pk.jk; i++) tiles.push(jpool[jUsed + i]);
            jUsed += pk.jk;
            const tr = TRANS[pairs[c]][pk.real + pk.jk][pk.ti];
            slots[c].sort((a, b) => lenState(a) - lenState(b));
            for (let si = 0; si < 2; si++) {
              const act = tr.acts[si];
              if (act === 'ext') slots[c][si].push(tiles.shift());
              else if (act === 'start') slots[c][si] = [tiles.shift()];
              else if (act === 'end') { table.push(slots[c][si]); slots[c][si] = []; }
            }
            tiles.forEach((id) => groupTiles.push({ c, id }));
            nextCode += tr.next * mult;
            mult *= 10;
          }
          if (groupTiles.length) {
            const per = [0, 1, 2, 3].map((c) => groupTiles.filter((x) => x.c === c).map((x) => x.id));
            const G = per.some((l) => l.length === 2) ? 2 : 1;
            const groups = [];
            for (let i = 0; i < G; i++) groups.push([]);
            per.filter((l) => l.length === 2).forEach((l) => { groups[0].push(l[0]); groups[1].push(l[1]); });
            per.filter((l) => l.length === 1).forEach((l) => {
              const tgt = G === 1 || groups[0].length <= groups[1].length ? 0 : 1;
              groups[tgt].push(l[0]);
            });
            groups.forEach((gr) => {
              const reals = gr.filter((id) => !isJoker(id)), jk = gr.filter(isJoker);
              table.push(reals.length === 1 ? reals.concat(jk) : [reals[0]].concat(jk, reals.slice(1)));
            });
          }
          code = nextCode;
        }
        for (const pr of slots) for (const s of pr) if (s.length) table.push(s);
        full = makeHint(pos, table);
      }
      const all = full ? [full].concat(simple) : simple;
      return sortHints(uniqueHints(all)).slice(0, opts.k || 5);
    }

    // ------------------------------------------------------------------ Pistas (FR-026)
    function hints(v, level, opts) {
      assertView(v);
      opts = opts || {};
      if (level === 'basic') return searchSimple(v, { k: 5, budget: opts.budget });
      if (level === 'full') {
        const list = searchFull(v, { k: 5, nodeBudget: opts.nodeBudget }).concat(searchSimple(v, { k: 5, budget: opts.budget }));
        return sortHints(uniqueHints(list)).slice(0, 5);
      }
      return [];
    }

    // ------------------------------------------------------------------ Bots (FR-011)
    // Umbrales del bot difícil, ajustados con tests/ai-strength.test.js (SC-003):
    // - HARD_HOLD_RIVAL: guarda fichas mientras todos los rivales tengan más de estas fichas.
    // - HARD_HOLD_MIN: solo guarda si lo que bajaría (sin vaciar el atril) es menos que esto.
    // - HARD_HOLD_POOL: no guarda si en el pozo quedan menos fichas que esto.
    // Medido con estos valores (100 manos uno contra uno): difícil gana 100 % contra normal y normal
    // 98 % contra fácil; SC-003 pide ≥ 60 %. Guardar solo cuando bajaría una ficha suelta y los rivales
    // van lejos evita regalar huecos sin perder ritmo; umbrales más altos (guardar más) no mejoraron.
    const HARD_HOLD_RIVAL = 7;
    const HARD_HOLD_MIN = 2;
    const HARD_HOLD_POOL = 20;
    const EASY_SETTLE = 0.3;

    function aiRng(v) {
      return mulberry32(fnv1a('ia/' + v.hand + '/' + v.turnCount + '/' + v.seat + '/' + v.rack.join('.')));
    }
    function updateMemory(memory, v) {
      const seen = new Set(memory && Array.isArray(memory.seen) ? memory.seen.filter(isTile) : []);
      v.table.forEach((c) => c.forEach((id) => seen.add(id)));
      return { seen: Array.from(seen).sort((a, b) => a - b), hand: v.hand };
    }
    // Huecos que deja la mesa (extremos de escaleras y grupos de 3) cuyas fichas no se han visto.
    function gifts(table, rack, seen) {
      const known = new Set(seen);
      rack.forEach((id) => known.add(id));
      table.forEach((c) => c.forEach((id) => known.add(id)));
      const unseen = (c, n) => {
        if (n < 1 || n > 13) return 0;
        const a = c * 26 + (n - 1) * 2;
        return (known.has(a) ? 0 : 1) + (known.has(a + 1) ? 0 : 1);
      };
      let g = 0;
      for (const combo of table) {
        const k = classify(combo);
        if (!k) continue;
        const real = combo.find((id) => !isJoker(id));
        if (k.kind === 'run') {
          const c = tileColor(real);
          g += unseen(c, k.values[0] - 1) + unseen(c, k.values[k.values.length - 1] + 1);
        } else if (combo.length === 3) {
          const cols = new Set(combo.filter((id) => !isJoker(id)).map(tileColor));
          for (let c = 0; c < 4; c++) if (!cols.has(c)) g += unseen(c, k.values[0]);
        }
      }
      return g;
    }
    function aiDecide(v, aiLevel, memory) {
      assertView(v);
      const seat = v.seat;
      const mem = updateMemory(memory && memory.hand === v.hand ? memory : null, v);
      const draw = { action: { type: 'draw', seat }, memory: mem };
      if (v.phase !== 'play' || v.turn !== seat) return draw;
      const rng = aiRng(v);
      const pos = posOf(v);
      const asPlay = (h) => ({ action: { type: 'play', seat, table: h.table }, memory: updateMemory(mem, { table: h.table, hand: v.hand }) });
      if (aiLevel === 'easy') {
        const list = searchSimple(v, { onlyNew: true, k: 3, budget: 8000 });
        if (!list.length) return draw;
        let pick = list[0];
        if (pos.melded && rng() < EASY_SETTLE) {
          // A veces se conforma con una jugada más pequeña: solo la primera combinación nueva.
          const fresh = pick.table.slice(pos.table.length);
          if (fresh.length > 1) {
            const h = makeHint(pos, pos.table.concat([fresh[0]]));
            if (h) pick = h;
          }
        }
        return asPlay(pick);
      }
      if (aiLevel === 'normal') {
        const list = searchSimple(v, { k: 1, budget: 12000 });
        return list.length ? asPlay(list[0]) : draw;
      }
      // Difícil.
      const list = searchFull(v, { k: 5 });
      if (!list.length) return draw;
      const top = list[0];
      if (top.placed.length === pos.rack.length) return asPlay(top);
      const rivals = v.rackCounts.filter((_, i) => i !== seat);
      const minRival = rivals.length ? Math.min.apply(null, rivals) : 99;
      if (pos.melded && minRival > HARD_HOLD_RIVAL && v.poolCount >= HARD_HOLD_POOL && top.placed.length < HARD_HOLD_MIN) {
        return draw;
      }
      // Entre las jugadas que bajan tantas fichas como la mejor, la que deja menos huecos sin ver.
      const same = list.filter((h) => h.placed.length === top.placed.length);
      let pick = top, bestGift = Infinity;
      for (const h of same) {
        const g = gifts(h.table, pos.rack.filter((id) => h.placed.indexOf(id) < 0), mem.seen);
        if (g < bestGift) { bestGift = g; pick = h; }
      }
      return asPlay(pick);
    }

    // ------------------------------------------------------------------ Formatos (contracts/formats.md)
    const saveMigrations = {};
    const marksMigrations = {};
    const roomMigrations = {};
    const prefsMigrations = {};
    function runMigrations(obj, migrations, current) {
      let o = obj;
      while (o.v < current) {
        const f = migrations[o.v];
        if (!f) return null;
        o = f(o);
      }
      return o;
    }
    function migrate(obj) {
      if (!obj || typeof obj !== 'object' || !isInt(obj.v)) return obj;
      return runMigrations(clone(obj), saveMigrations, FORMAT_VERSION) || obj;
    }
    function encodeSave(seed, config, actions) {
      return JSON.stringify({ format: 'escalera-partida', v: FORMAT_VERSION, seed, config, actions });
    }
    function sanitizeAction(a) {
      if (!a || typeof a !== 'object' || Array.isArray(a)) return null;
      const out = { type: a.type };
      if ('seat' in a) out.seat = a.seat;
      if (a.type === 'play') {
        if (!Array.isArray(a.table) || a.table.length > 106) return out;
        out.table = a.table.map((c) => (Array.isArray(c) ? c.slice(0, 106) : c));
      }
      if (a.type === 'useHint') out.level = a.level;
      return out;
    }
    function parseJson(text, max) {
      if (typeof text !== 'string') return { error: 'formato' };
      if (text.length > max) return { error: 'demasiado-grande' };
      try { return { value: JSON.parse(text) }; } catch (e) { return { error: 'json' }; }
    }
    function decodeSave(text) {
      const p = parseJson(text, MAX_SAVE_BYTES);
      if (p.error) return { ok: false, error: p.error };
      let obj = p.value;
      if (!obj || typeof obj !== 'object' || obj.format !== 'escalera-partida') return { ok: false, error: 'formato' };
      if (!isInt(obj.v) || obj.v < 1) return { ok: false, error: 'formato' };
      if (obj.v > FORMAT_VERSION) return { ok: false, error: 'version-futura' };
      obj = runMigrations(obj, saveMigrations, FORMAT_VERSION);
      if (!obj || obj.v !== FORMAT_VERSION) return { ok: false, error: 'formato' };
      const seed = parseSeed(obj.seed);
      if (!seed) return { ok: false, error: 'semilla' };
      const pc = parseConfig(obj.config);
      if (!pc.ok) return { ok: false, error: 'configuracion' };
      if (!Array.isArray(obj.actions) || obj.actions.length > MAX_ACTIONS) return { ok: false, error: 'acciones' };
      let g = newGame(seed, pc.config);
      const actions = [];
      for (let k = 0; k < obj.actions.length; k++) {
        const a = sanitizeAction(obj.actions[k]);
        const r = a ? apply(g, a) : { ok: false };
        if (!r.ok) {
          return { ok: false, error: 'accion-invalida', at: k, partial: { seed, config: pc.config, actions, state: g } };
        }
        actions.push(a);
        g = r.state;
      }
      return { ok: true, seed, config: pc.config, actions, state: g };
    }

    const URL_BOT = { easy: 'e', normal: 'n', hard: 'h' };
    const URL_BOT_BACK = { e: 'easy', n: 'normal', h: 'hard' };
    function encodeUrl(o) {
      const cfg = o.config;
      const bots = cfg.seats.filter((s) => s.kind === 'ai').map((s) => URL_BOT[s.aiLevel]).join('');
      const n = typeof cfg.hands === 'number' ? String(cfg.hands) : 'o' + cfg.hands.target;
      const mode = cfg.mode === 'online' ? 'local' : cfg.mode;
      return 'v=1&s=' + o.seed + '&m=' + mode + '&b=' + bots + '&n=' + n + '&t=' + (cfg.turnSeconds || 0) + '&i=' + cfg.initialMeld + '&p=' + cfg.hintLevel + (cfg.meldRearrange ? '&r=1' : '');
    }
    function decodeUrl(hash) {
      if (typeof hash !== 'string') return { ok: false, error: 'enlace' };
      const params = {};
      for (const part of hash.replace(/^[#?]/, '').split('&')) {
        if (!part) continue;
        const i = part.indexOf('=');
        const key = i < 0 ? part : part.slice(0, i);
        let val = i < 0 ? '' : part.slice(i + 1);
        try { val = decodeURIComponent(val); } catch (e) { val = ''; }
        if (key.length <= 2 && val.length <= 40) params[key] = val;
      }
      if (params.v !== undefined && params.v !== '1') {
        return /^\d+$/.test(params.v) && Number(params.v) > 1 ? { ok: false, error: 'version-futura' } : { ok: false, error: 'enlace' };
      }
      const seed = parseSeed(params.s);
      if (!seed) return { ok: false, error: 'semilla' };
      const warnings = [];
      let mode = params.m;
      if (['solo', 'bots', 'local'].indexOf(mode) < 0) { if (mode !== undefined) warnings.push('m'); mode = 'bots'; }
      let bots = [];
      if (/^[enh]{0,3}$/.test(params.b || '')) bots = (params.b || '').split('').filter(Boolean).map((ch) => URL_BOT_BACK[ch]);
      else warnings.push('b');
      if (mode === 'solo') bots = [];
      if (mode === 'bots' && !bots.length) { if (params.b !== undefined && warnings.indexOf('b') < 0) warnings.push('b'); bots = ['normal', 'normal', 'normal']; }
      let hands = 1;
      if (params.n !== undefined) {
        if (params.n === '1' || params.n === '3' || params.n === '5') hands = Number(params.n);
        else if (/^o\d{2,4}$/.test(params.n) && Number(params.n.slice(1)) >= 50 && Number(params.n.slice(1)) <= 1000) hands = { target: Number(params.n.slice(1)) };
        else warnings.push('n');
      }
      let turnSeconds = null;
      if (params.t !== undefined) {
        if (['0', '30', '60', '120'].indexOf(params.t) >= 0) turnSeconds = params.t === '0' ? null : Number(params.t);
        else warnings.push('t');
      }
      let initialMeld = 30;
      if (params.i !== undefined) {
        const x = /^\d{1,2}$/.test(params.i) ? Number(params.i) : -1;
        if (x >= 0 && x <= 60 && x % 5 === 0) initialMeld = x;
        else warnings.push('i');
      }
      let hintLevel = 'off';
      if (params.p !== undefined) {
        if (hintRank(params.p) >= 0) hintLevel = params.p;
        else warnings.push('p');
      }
      let meldRearrange = false;
      if (params.r !== undefined) {
        if (params.r === '0' || params.r === '1') meldRearrange = params.r === '1';
        else warnings.push('r');
      }
      if (mode === 'solo') hands = 1;
      return { ok: true, seed, mode, bots, hands, turnSeconds, initialMeld, meldRearrange, hintLevel, warnings };
    }

    const MARK_KEY = new RegExp('^[' + SEED_ALPHABET + ']{6}/(0|[1-9]\\d?)/(off|basic|full)$');
    const isCount = (x) => isInt(x) && x >= 0 && x <= 1e14;
    function markKey(seed, initialMeld, hintsUsed) {
      const h = hintsUsed || { basic: 0, full: 0 };
      return seed + '/' + initialMeld + '/' + (h.full > 0 ? 'full' : h.basic > 0 ? 'basic' : 'off');
    }
    function compareMarks(a, b) {
      return a.rackPoints - b.rackPoints || a.draws - b.draws || a.ms - b.ms;
    }
    function encodeMarks(obj) {
      return JSON.stringify({ v: 1, marks: (obj && obj.marks) || {} });
    }
    function decodeMarks(text) {
      const p = parseJson(text, MAX_SAVE_BYTES);
      if (p.error) return { ok: false, error: p.error };
      let o = p.value;
      if (!o || typeof o !== 'object' || !isInt(o.v) || o.v < 1) return { ok: false, error: 'formato' };
      if (o.v > 1) return { ok: false, error: 'version-futura' };
      o = runMigrations(o, marksMigrations, 1);
      if (!o || !o.marks || typeof o.marks !== 'object' || Array.isArray(o.marks)) return { ok: false, error: 'formato' };
      const marks = {};
      for (const key of Object.keys(o.marks)) {
        const m = o.marks[key];
        if (!MARK_KEY.test(key) || !m || typeof m !== 'object') continue;
        if (![m.draws, m.ms, m.rackPoints, m.hints].every(isCount)) continue;
        marks[key] = { draws: m.draws, ms: m.ms, rackPoints: m.rackPoints, hints: m.hints };
      }
      return { ok: true, marks };
    }

    const isToken = (s) => typeof s === 'string' && /^[A-Za-z0-9]{24}$/.test(s);
    const isRoomCode = (s) => typeof s === 'string' && s.length === 4 && s.split('').every((ch) => SEED_ALPHABET.indexOf(ch) >= 0);
    const cleanName = (s) => (typeof s === 'string' && s.trim().length >= 1 && s.trim().length <= 20 ? s.trim() : null);
    function encodeRoom(room) {
      return JSON.stringify({ v: 1, code: room.code, hintMax: room.hintMax, savedAt: room.savedAt, seats: room.seats.map((s) => ({ token: s.token, name: s.name })) });
    }
    function decodeRoom(text) {
      const p = parseJson(text, MAX_NET_BYTES);
      if (p.error) return { ok: false, error: p.error };
      let o = p.value;
      if (!o || typeof o !== 'object' || !isInt(o.v) || o.v < 1) return { ok: false, error: 'formato' };
      if (o.v > 1) return { ok: false, error: 'version-futura' };
      o = runMigrations(o, roomMigrations, 1);
      if (!o || !isRoomCode(o.code) || hintRank(o.hintMax) < 0 || !isCount(o.savedAt) || !Array.isArray(o.seats) || o.seats.length > 4) {
        return { ok: false, error: 'formato' };
      }
      const seats = [];
      for (const s of o.seats) {
        if (!s || !isToken(s.token) || !cleanName(s.name)) return { ok: false, error: 'formato' };
        seats.push({ token: s.token, name: cleanName(s.name) });
      }
      return { ok: true, room: { code: o.code, hintMax: o.hintMax, savedAt: o.savedAt, seats } };
    }

    const DEFAULT_PREFS = { theme: 'auto', rackSort: null, name: '' };
    function encodePrefs(prefs) {
      const p = Object.assign({}, DEFAULT_PREFS, prefs || {});
      return JSON.stringify({ v: 1, theme: p.theme, rackSort: p.rackSort, name: p.name });
    }
    function decodePrefs(text) {
      const p = parseJson(text, 10000);
      if (p.error) return { ok: false, error: p.error, prefs: clone(DEFAULT_PREFS) };
      let o = p.value;
      if (!o || typeof o !== 'object' || !isInt(o.v) || o.v < 1) return { ok: false, error: 'formato', prefs: clone(DEFAULT_PREFS) };
      if (o.v > 1) return { ok: false, error: 'version-futura', prefs: clone(DEFAULT_PREFS) };
      o = runMigrations(o, prefsMigrations, 1) || {};
      return {
        ok: true,
        prefs: {
          theme: ['auto', 'light', 'dark'].indexOf(o.theme) >= 0 ? o.theme : 'auto',
          rackSort: o.rackSort === 'color' || o.rackSort === 'number' ? o.rackSort : null,
          name: typeof o.name === 'string' && o.name.trim().length <= 20 ? o.name.trim() : '',
        },
      };
    }

    // ------------------------------------------------------------------ Red (contracts/net-protocol.md)
    function netSize(msg) {
      try { return JSON.stringify(msg).length; } catch (e) { return Infinity; }
    }
    function parseIntent(a, roomHintMax) {
      if (!a || typeof a !== 'object' || Array.isArray(a)) return { ok: false, code: 'bad-message' };
      if (a.type === 'draw') return { ok: true, action: { type: 'draw' } };
      if (a.type === 'useHint') {
        if (a.level !== 'basic' && a.level !== 'full') return { ok: false, code: 'bad-message' };
        if (hintRank(a.level) > hintRank(roomHintMax || 'off')) return { ok: false, code: 'hint-not-allowed' };
        return { ok: true, action: { type: 'useHint', level: a.level } };
      }
      if (a.type === 'play') {
        if (!Array.isArray(a.table) || a.table.length > 60) return { ok: false, code: 'bad-message' };
        const table = [];
        for (const c of a.table) {
          if (!Array.isArray(c) || c.length > 13 || !c.every(isInt)) return { ok: false, code: 'bad-message' };
          table.push(c.slice());
        }
        return { ok: true, action: { type: 'play', table } };
      }
      return { ok: false, code: 'bad-message' };
    }
    // Mensajes de invitado a anfitrión. Nunca lanza.
    function parseNetMessage(msg, roomHintMax) {
      if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return { ok: false, code: 'bad-message' };
      if (netSize(msg) > MAX_NET_BYTES) return { ok: false, code: 'bad-message' };
      if (msg.proto !== PROTO) return { ok: false, code: 'proto' };
      const max = hintRank(roomHintMax) >= 0 ? roomHintMax : 'off';
      switch (msg.t) {
        case 'hello': {
          const name = cleanName(msg.name);
          if (!name || !isToken(msg.token)) return { ok: false, code: 'bad-message' };
          let hl = hintRank(msg.hintLevel) >= 0 ? msg.hintLevel : 'off';
          if (hintRank(hl) > hintRank(max)) hl = max;
          const version = typeof msg.version === 'string' ? msg.version.slice(0, 20) : '';
          return { ok: true, msg: { t: 'hello', proto: PROTO, name, token: msg.token, version, hintLevel: hl } };
        }
        case 'intent': {
          if (!isInt(msg.seq) || msg.seq < 0 || msg.seq > 1e9) return { ok: false, code: 'bad-message' };
          const r = parseIntent(msg.action, max);
          if (!r.ok) return r;
          return { ok: true, msg: { t: 'intent', proto: PROTO, seq: msg.seq, action: r.action } };
        }
        case 'ping': case 'bye':
          return { ok: true, msg: { t: msg.t, proto: PROTO } };
        default:
          return { ok: false, code: 'bad-message' };
      }
    }
    // Mensajes de anfitrión a invitado: solo se comprueba la forma. Nunca lanza.
    function parseHostMessage(msg) {
      if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return { ok: false, code: 'bad-message' };
      if (netSize(msg) > MAX_NET_BYTES * 4) return { ok: false, code: 'bad-message' };
      if (msg.proto !== PROTO) return { ok: false, code: 'proto' };
      const okv = (v) => v && typeof v === 'object' && Array.isArray(v.rack) && Array.isArray(v.table) && v.config && Array.isArray(v.config.seats) &&
        !('pool' in v) && !('racks' in v) && v.rack.every(isTile) && v.table.every((c) => Array.isArray(c) && c.every(isTile));
      switch (msg.t) {
        case 'welcome': return (msg.seat === null || isInt(msg.seat)) ? { ok: true, msg } : { ok: false, code: 'bad-message' };
        case 'lobby': return Array.isArray(msg.players) ? { ok: true, msg } : { ok: false, code: 'bad-message' };
        case 'state': return isInt(msg.rev) && okv(msg.view) ? { ok: true, msg } : { ok: false, code: 'bad-message' };
        case 'reject': return typeof msg.code === 'string' ? { ok: true, msg } : { ok: false, code: 'bad-message' };
        case 'presence': return Array.isArray(msg.seats) ? { ok: true, msg } : { ok: false, code: 'bad-message' };
        case 'paused': case 'resumed': case 'closed': case 'error': return { ok: true, msg };
        default: return { ok: false, code: 'bad-message' };
      }
    }

    // Lógica pura del anfitrión: recibe mensajes y el reloj desde fuera, devuelve mensajes a enviar.
    const GUEST_SILENCE_MS = 10000;
    function hostNew(o) {
      return {
        code: o.code, hintMax: hintRank(o.hintMax) >= 0 ? o.hintMax : 'off', phase: 'lobby', rev: 0,
        seats: [{ token: o.token, name: cleanName(o.name) || 'Anfitrión', kind: 'human', aiLevel: null, hintLevel: o.hintLevel && hintRank(o.hintLevel) <= hintRank(o.hintMax) ? o.hintLevel : 'off', peer: null, connected: true, lastSeen: 0, seq: -1 }],
        spectators: [], turnKey: '', turnStartedAt: 0,
      };
    }
    function hostPlayers(room) {
      return room.seats.map((s) => ({ name: s.name, connected: s.kind !== 'remote' || s.connected, bot: s.kind === 'ai' }));
    }
    function hostLobbyMsgs(room) {
      const players = hostPlayers(room);
      const cfg = { hintLevel: room.hintMax };
      return room.seats.filter((s) => s.kind === 'remote' && s.connected && s.peer).map((s) => ({ to: s.peer, msg: { t: 'lobby', proto: PROTO, players, config: cfg } }));
    }
    function hostAddBot(room, level) {
      const r = clone(room);
      if (r.phase !== 'lobby' || r.seats.length >= 4) return r;
      const n = r.seats.filter((s) => s.kind === 'ai').length + 1;
      r.seats.push({ token: null, name: 'Bot ' + n, kind: 'ai', aiLevel: AI_LEVELS.indexOf(level) >= 0 ? level : 'normal', hintLevel: 'off', peer: null, connected: true, lastSeen: 0, seq: -1 });
      return r;
    }
    function hostRemoveSeat(room, i) {
      const r = clone(room);
      if (r.phase !== 'lobby' || i < 1 || i >= r.seats.length) return r;
      r.seats.splice(i, 1);
      return r;
    }
    function hostConfig(room, base) {
      return {
        mode: 'online',
        seats: room.seats.map((s, i) => ({
          name: s.name, kind: i === 0 ? 'human' : s.kind === 'ai' ? 'ai' : 'remote', aiLevel: s.kind === 'ai' ? s.aiLevel : null,
          hintLevel: s.kind === 'ai' ? 'off' : (hintRank(s.hintLevel) <= hintRank(room.hintMax) ? s.hintLevel : room.hintMax), mark: i,
        })),
        hands: base.hands === undefined ? 1 : base.hands,
        turnSeconds: base.turnSeconds === undefined ? null : base.turnSeconds,
        initialMeld: base.initialMeld === undefined ? 30 : base.initialMeld,
        meldRearrange: !!base.meldRearrange,
        hintLevel: room.hintMax,
      };
    }
    function hostStateMsgs(room, game, last) {
      const out = [];
      const turnEndsAt = null;
      room.seats.forEach((s, i) => {
        if (s.kind === 'remote' && s.connected && s.peer) {
          out.push({ to: s.peer, msg: { t: 'state', proto: PROTO, rev: room.rev, view: view(game, i), last: (last || []).map((e) => redactEvent(e, i)), turnEndsAt } });
        }
      });
      room.spectators.forEach((peer) => out.push({ to: peer, msg: { t: 'state', proto: PROTO, rev: room.rev, view: view(game, null), last: (last || []).map((e) => redactEvent(e, null)), turnEndsAt } }));
      return out;
    }
    function hostStart(room, game) {
      const r = clone(room);
      r.phase = 'playing';
      r.rev++;
      return { room: r, out: hostStateMsgs(r, game, []) };
    }
    function hostApply(room, game, action) {
      const res = apply(game, action);
      if (!res.ok) return { room, game, out: [], error: res.error };
      const r = clone(room);
      r.rev++;
      return { room: r, game: res.state, out: hostStateMsgs(r, res.state, res.events), events: res.events };
    }
    function hostReceive(room, game, peer, raw, now) {
      const p = parseNetMessage(raw, room.hintMax);
      const err = (code) => ({ room, game, out: [{ to: peer, msg: { t: 'error', proto: PROTO, code } }] });
      if (!p.ok) return err(p.code);
      const m = p.msg;
      let r = clone(room);
      const idx = r.seats.findIndex((s) => s.kind === 'remote' && s.peer === peer);
      if (m.t === 'hello') {
        let i = r.seats.findIndex((s) => s.kind === 'remote' && s.token === m.token);
        if (i < 0 && r.phase === 'lobby') {
          if (r.seats.length >= 4) return err('full');
          r.seats.push({ token: m.token, name: m.name, kind: 'remote', aiLevel: null, hintLevel: m.hintLevel, peer, connected: true, lastSeen: now, seq: -1 });
          i = r.seats.length - 1;
        }
        if (i < 0) {
          if (r.spectators.indexOf(peer) < 0) r.spectators.push(peer);
          const out = [{ to: peer, msg: { t: 'welcome', proto: PROTO, seat: null, room: r.code, players: hostPlayers(r) } }];
          if (game && r.phase !== 'lobby') out.push({ to: peer, msg: { t: 'state', proto: PROTO, rev: r.rev, view: view(game, null), last: [], turnEndsAt: null } });
          return { room: r, game, out };
        }
        const s = r.seats[i];
        // Otro puesto con el mismo par (pestaña recargada con otro token) queda libre.
        r.seats.forEach((o, j) => { if (j !== i && o.peer === peer) { o.peer = null; o.connected = false; } });
        s.peer = peer; s.connected = true; s.lastSeen = now;
        if (r.phase === 'lobby') { s.name = m.name; s.hintLevel = m.hintLevel; }
        const out = [{ to: peer, msg: { t: 'welcome', proto: PROTO, seat: i, room: r.code, players: hostPlayers(r) } }];
        if (r.phase === 'lobby') return { room: r, game, out: out.concat(hostLobbyMsgs(r)) };
        out.push({ to: peer, msg: { t: 'state', proto: PROTO, rev: r.rev, view: view(game, i), last: [], turnEndsAt: null } });
        out.push(...r.seats.filter((o) => o.kind === 'remote' && o.connected && o.peer && o.peer !== peer).map((o) => ({ to: o.peer, msg: { t: 'presence', proto: PROTO, seats: hostPlayers(r) } })));
        return { room: r, game, out };
      }
      if (idx < 0) return err('bad-message');
      const s = r.seats[idx];
      s.lastSeen = now;
      if (!s.connected) s.connected = true;
      if (m.t === 'ping') return { room: r, game, out: [] };
      if (m.t === 'bye') { s.connected = false; return { room: r, game, out: [] }; }
      // intent
      if (r.phase !== 'playing' || !game) return { room: r, game, out: [{ to: peer, msg: { t: 'reject', proto: PROTO, seq: m.seq, code: 'wrong-phase' } }] };
      if (m.seq <= s.seq) return { room: r, game, out: [] };
      s.seq = m.seq;
      const action = Object.assign({}, m.action, { seat: idx });
      if (action.type === 'useHint' && hintRank(action.level) > hintRank(game.config.seats[idx].hintLevel)) {
        return { room: r, game, out: [{ to: peer, msg: { t: 'error', proto: PROTO, code: 'hint-not-allowed' } }] };
      }
      const e = validate(game, action);
      if (e) return { room: r, game, out: [{ to: peer, msg: Object.assign({ t: 'reject', proto: PROTO, seq: m.seq }, e) }] };
      const res = hostApply(r, game, action);
      return { room: res.room, game: res.game, out: res.out, events: res.events, applied: action };
    }
    // Sala reconstruida al reabrir el anfitrión (FR-030): mismos puestos y tokens, invitados desconectados
    // hasta que vuelvan, y el tiempo del turno en curso se reinicia.
    function hostResume(saved, game, hostToken) {
      const seats = game.config.seats.map((cs, i) => {
        const tok = i === 0 ? hostToken : (saved.seats[i] && saved.seats[i].token) || null;
        return { token: tok, name: cs.name, kind: i === 0 ? 'human' : cs.kind, aiLevel: cs.aiLevel, hintLevel: cs.hintLevel, peer: null, connected: i === 0 || cs.kind === 'ai', lastSeen: 0, seq: -1 };
      });
      return { code: saved.code, hintMax: saved.hintMax, phase: game.phase === 'gameOver' ? 'closed' : 'playing', rev: 1, seats, spectators: [], turnKey: '', turnStartedAt: 0 };
    }
    // Reloj del anfitrión: marca desconectados y resuelve el turno de un invitado ausente.
    function hostTick(room, game, now) {
      let r = clone(room);
      const out = [];
      let changed = false;
      r.seats.forEach((s) => {
        if (s.kind === 'remote' && s.connected && now - s.lastSeen > GUEST_SILENCE_MS) { s.connected = false; changed = true; }
      });
      if (changed) out.push(...r.seats.filter((o) => o.kind === 'remote' && o.connected && o.peer).map((o) => ({ to: o.peer, msg: { t: 'presence', proto: PROTO, seats: hostPlayers(r) } })));
      if (!game || r.phase !== 'playing' || game.phase !== 'play') return { room: r, game, out };
      const key = game.hand + '/' + game.turnCount;
      if (r.turnKey !== key) { r.turnKey = key; r.turnStartedAt = now; }
      const s = r.seats[game.turn];
      // Ausente: espera el límite del turno (o 30 s). Conectado: solo si hay límite, con 2 s de gracia por la red.
      const ts = game.config.turnSeconds;
      const limit = s && s.connected ? (ts ? ts * 1000 + 2000 : Infinity) : (ts || 30) * 1000;
      if (s && s.kind === 'remote' && now - r.turnStartedAt >= limit) {
        const res = hostApply(r, game, { type: 'timeout', seat: game.turn });
        if (res.error) return { room: r, game, out };
        return { room: res.room, game: res.game, out: out.concat(res.out), events: res.events, applied: { type: 'timeout', seat: game.turn } };
      }
      return { room: r, game, out };
    }

    // ------------------------------------------------------------------ API
    return {
      TILE_COUNT, JOKERS, RACK_SIZE, JOKER_POINTS, SEED_ALPHABET, FORMAT_VERSION, PROTO, MODEL_VERSION,
      MODES, AI_LEVELS, HINT_LEVELS, TURN_SECONDS,
      tileColor, tileNumber, isJoker, tilePoints, rackPoints, sortRack, classify, comboError,
      fnv1a, mulberry32, shuffle, newSeed, parseSeed, newRoomCode, parseConfig,
      newGame, dealHand, validate, apply, view, isOver, handScore,
      historyNew, historyPush, historyUndo, historyRedo,
      searchSimple, searchFull, hints, aiDecide,
      encodeSave, decodeSave, migrate, encodeUrl, decodeUrl,
      markKey, compareMarks, encodeMarks, decodeMarks, encodeRoom, decodeRoom, encodePrefs, decodePrefs, isToken,
      parseNetMessage, parseHostMessage,
      hostNew, hostResume, hostAddBot, hostRemoveSeat, hostConfig, hostStart, hostApply, hostReceive, hostTick, hostStateMsgs, hostLobbyMsgs, hostPlayers,
      HARD_HOLD_RIVAL, HARD_HOLD_MIN, HARD_HOLD_POOL,
    };
  }
  const api = EscaleraCoreFactory();
  api.source = EscaleraCoreFactory.toString();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.EscaleraCore = api;
})();
