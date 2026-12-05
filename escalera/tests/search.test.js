'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { C, ts, custom, localConfig } = require('./helpers.js');

const pos = (table, rack, melded = true, extra) => C.view(custom(localConfig(2, extra), { table: table.map(ts), racks: [ts(rack), ts('N1b')], melded: [melded, false] }), 0);
const legal = (v, h) => C.validate(custom(localConfig(2, { initialMeld: v.config.initialMeld }), { table: v.table, racks: [v.rack, ts('N1b')], melded: [v.melded[0], false] }), { type: 'play', seat: 0, table: h.table }) === null;

test('searchSimple encuentra combinaciones nuevas del atril', () => {
  const v = pos([], 'R10a R11a R12a A2a N9a', true);
  const h = C.searchSimple(v, {});
  assert.ok(h.length >= 1);
  assert.deepEqual(h[0].placed.slice().sort((a, b) => a - b), ts('R10a R11a R12a'));
  assert.ok(h.every((x) => legal(v, x)));
});

test('searchSimple agrega a la mesa en los extremos y como 4.ª de grupo', () => {
  const v = pos(['A4a A5a A6a', 'R9a A9a M9a'], 'A3a A7a N9a M1a');
  const h = C.searchSimple(v, {});
  assert.equal(h[0].placed.length, 3);
  assert.ok(legal(v, h[0]));
  // Las combinaciones de la mesa siguen ahí, contiguas y en el mismo orden.
  const s = h[0].table.map((c) => ',' + c.join(',') + ',');
  for (const old of v.table) assert.ok(s.some((x) => x.includes(',' + old.join(',') + ',')));
});

test('searchSimple con comodín libre en un extremo', () => {
  const v = pos(['M4a M5a M6a'], 'J0 R1a');
  const h = C.searchSimple(v, {});
  assert.ok(h[0].placed.includes(104));
});

test('antes de la bajada inicial solo usa el atril y exige initialMeld', () => {
  const v = pos(['M4a M5a M6a'], 'R1a R2a R3a R4a A7a M7a N7a M3a', false);
  const h = C.searchSimple(v, {});
  assert.ok(h.length >= 1);
  assert.ok(h[0].points >= 30);
  assert.ok(!h[0].placed.includes(ts('M3a')[0]) || h[0].table.some((c) => c.join() === ts('M4a M5a M6a').join()));
  assert.ok(h.every((x) => legal(v, x)));
  const low = pos([], 'R1a R2a R3a A7a', false);
  assert.deepEqual(C.searchSimple(low, {}), []);
  assert.deepEqual(C.searchFull(low, {}), []);
  const zero = pos([], 'R1a R2a R3a A7a', false, { initialMeld: 0 });
  assert.equal(C.searchSimple(zero, {})[0].placed.length, 3);
});

test('solo reorganizando: simple no encuentra, completa sí', () => {
  const v = pos(['R3a R4a R5a R6a R7a'], 'R5b N9a');
  assert.deepEqual(C.searchSimple(v, {}), []);
  const h = C.searchFull(v, {});
  assert.equal(h.length >= 1, true);
  assert.deepEqual(h[0].placed, ts('R5b'));
  assert.ok(legal(v, h[0]));
});

test('la búsqueda rechaza un estado completo', () => {
  const g = custom(localConfig(2), { racks: [ts('R1a'), ts('A1a')] });
  assert.throws(() => C.searchSimple(g, {}));
  assert.throws(() => C.searchFull(g, {}));
});

// ---- Optimalidad en mesas pequeñas, comprobada por fuerza bruta
function canCombo(tiles) {
  if (tiles.length < 3) return false;
  const real = tiles.filter((x) => !C.isJoker(x)), J = tiles.length - real.length;
  if (!real.length) return false;
  const nums = real.map(C.tileNumber), cols = real.map(C.tileColor);
  if (nums.every((n) => n === nums[0]) && new Set(cols).size === cols.length && tiles.length <= 4) return true;
  if (cols.every((c) => c === cols[0]) && new Set(nums).size === nums.length) {
    const lo = Math.min(...nums), hi = Math.max(...nums);
    const gaps = hi - lo + 1 - real.length;
    return gaps <= J && tiles.length <= 13;
  }
  return false;
}
function partitionable(tiles) {
  if (!tiles.length) return true;
  const [first, ...rest] = tiles;
  const n = rest.length;
  for (let mask = 0; mask < 1 << n; mask++) {
    const pick = [first], other = [];
    for (let i = 0; i < n; i++) (mask & (1 << i) ? pick : other).push(rest[i]);
    if (pick.length < 3 || pick.length > 13) continue;
    if (canCombo(pick) && partitionable(other)) return true;
  }
  return false;
}
function bruteBest(table, rack) {
  const base = table.flat();
  let best = 0;
  for (let mask = 1; mask < 1 << rack.length; mask++) {
    const s = rack.filter((_, i) => mask & (1 << i));
    if (s.length <= best) continue;
    if (partitionable(base.concat(s))) best = s.length;
  }
  return best;
}
test('searchFull encuentra el máximo de fichas en 30 mesas pequeñas', () => {
  const rng = C.mulberry32(12345);
  const pick = (a) => a[Math.floor(rng() * a.length)];
  let checked = 0, k = 0;
  while (checked < 30 && k++ < 500) {
    // Mesa: 1 o 2 combinaciones al azar; atril: 4 o 5 fichas cercanas.
    const used = new Set(), table = [];
    const ncombo = 1 + Math.floor(rng() * 2);
    for (let i = 0; i < ncombo; i++) {
      const c = Math.floor(rng() * 4), copy = Math.floor(rng() * 2);
      if (rng() < 0.5) {
        const s = 1 + Math.floor(rng() * 9), len = 3 + Math.floor(rng() * 3);
        const run = [];
        for (let n = s; n < s + len && n <= 13; n++) run.push(c * 26 + (n - 1) * 2 + copy);
        if (run.length >= 3 && run.every((x) => !used.has(x))) { run.forEach((x) => used.add(x)); table.push(run); }
      } else {
        const n = 1 + Math.floor(rng() * 13);
        const grp = [0, 1, 2, 3].filter(() => rng() < 0.8).map((cc) => cc * 26 + (n - 1) * 2 + copy);
        if (grp.length >= 3 && grp.every((x) => !used.has(x))) { grp.forEach((x) => used.add(x)); table.push(grp); }
      }
    }
    if (!table.length) continue;
    const near = [];
    for (const c of table) for (const x of c) {
      const col = C.tileColor(x), n = C.tileNumber(x);
      for (const dn of [-2, -1, 0, 1, 2]) for (const cp of [0, 1]) for (const cc of [col, (col + 1) % 4]) {
        const nn = n + dn;
        if (nn >= 1 && nn <= 13) near.push(cc * 26 + (nn - 1) * 2 + cp);
      }
    }
    const rack = [];
    const size = 4 + Math.floor(rng() * 2);
    let guard = 0;
    while (rack.length < size && guard++ < 100) {
      const x = rng() < 0.08 ? 104 : pick(near);
      if (!used.has(x) && !rack.includes(x)) rack.push(x);
    }
    const g = custom(localConfig(2), { table, racks: [rack, [0 === rack[0] ? 1 : 0].filter((x) => !used.has(x) && !rack.includes(x))], melded: [true, true] });
    const v = C.view(g, 0);
    const best = bruteBest(table, rack);
    const h = C.searchFull(v, {});
    const got = h.length ? h[0].placed.length : 0;
    assert.equal(got, best, 'mesa ' + JSON.stringify(table) + ' atril ' + JSON.stringify(rack));
    h.forEach((x) => assert.equal(C.validate(g, { type: 'play', seat: 0, table: x.table }), null));
    checked++;
  }
  assert.equal(checked, 30);
});

test('resultado idéntico en dos corridas (presupuesto de nodos, no tiempo)', () => {
  const v = pos(['R3a R4a R5a R6a R7a', 'A9a M9a N9a', 'N10a N11a N12a'], 'R5b J0 A10a M10a R8a R8b');
  assert.deepEqual(C.searchFull(v, {}), C.searchFull(v, {}));
  assert.deepEqual(C.searchSimple(v, {}), C.searchSimple(v, {}));
  assert.deepEqual(C.searchFull(v, { nodeBudget: 50 }), C.searchFull(v, { nodeBudget: 50 }));
});
