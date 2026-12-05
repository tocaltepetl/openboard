'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { C } = require('./helpers.js');

const TOK = (ch) => ch.repeat(24);
const hello = (name, tok, extra) => Object.assign({ t: 'hello', proto: 1, name, token: tok, version: '1', hintLevel: 'off' }, extra || {});

test('validador del anfitrión: proto, tamaño, tipo y rangos', () => {
  const bad = (m, code, max) => assert.equal(C.parseNetMessage(m, max || 'off').code, code, JSON.stringify(m).slice(0, 80));
  bad(null, 'bad-message');
  bad([], 'bad-message');
  bad({ t: 'ping', proto: 2 }, 'proto');
  bad({ t: 'ping' }, 'proto');
  bad({ t: 'baila', proto: 1 }, 'bad-message');
  bad({ t: 'ping', proto: 1, pad: 'x'.repeat(70000) }, 'bad-message');
  bad(hello('', TOK('a')), 'bad-message');
  bad(hello('x'.repeat(21), TOK('a')), 'bad-message');
  bad(hello('Ana', 'corto'), 'bad-message');
  bad({ t: 'intent', proto: 1, seq: -1, action: { type: 'draw' } }, 'bad-message');
  bad({ t: 'intent', proto: 1, seq: 1.5, action: { type: 'draw' } }, 'bad-message');
  bad({ t: 'intent', proto: 1, seq: 1, action: { type: 'timeout' } }, 'bad-message');
  bad({ t: 'intent', proto: 1, seq: 1, action: { type: 'nextHand' } }, 'bad-message');
  bad({ t: 'intent', proto: 1, seq: 1, action: { type: 'play', table: [[1, 2, 'x']] } }, 'bad-message');
  bad({ t: 'intent', proto: 1, seq: 1, action: { type: 'play', table: new Array(61).fill([1, 2, 3]) } }, 'bad-message');
  bad({ t: 'intent', proto: 1, seq: 1, action: { type: 'useHint', level: 'basic' } }, 'hint-not-allowed', 'off');
  bad({ t: 'intent', proto: 1, seq: 1, action: { type: 'useHint', level: 'full' } }, 'hint-not-allowed', 'basic');
  const ok = C.parseNetMessage({ t: 'intent', proto: 1, seq: 3, action: { type: 'play', seat: 2, table: [[1, 3, 5]] } }, 'off');
  assert.ok(ok.ok);
  assert.ok(!('seat' in ok.msg.action), 'el asiento lo pone el anfitrión');
  assert.ok(C.parseNetMessage({ t: 'intent', proto: 1, seq: 1, action: { type: 'useHint', level: 'basic' } }, 'full').ok);
});

test('hello con hintLevel mayor que hintMax se limita a hintMax', () => {
  assert.equal(C.parseNetMessage(hello('Ana', TOK('a'), { hintLevel: 'full' }), 'basic').msg.hintLevel, 'basic');
  assert.equal(C.parseNetMessage(hello('Ana', TOK('a'), { hintLevel: 'full' }), 'off').msg.hintLevel, 'off');
  assert.equal(C.parseNetMessage(hello('Ana', TOK('a'), { hintLevel: 'raro' }), 'full').msg.hintLevel, 'off');
});

test('mensajes del anfitrión: el invitado rechaza estados con pool o atriles', () => {
  assert.equal(C.parseHostMessage({ t: 'state', proto: 1, rev: 1, view: { rack: [], table: [], config: { seats: [] }, pool: [1] } }).ok, false);
  assert.equal(C.parseHostMessage({ t: 'state', proto: 2, rev: 1 }).code, 'proto');
  assert.equal(C.parseHostMessage('x').ok, false);
});

// ---- Reconexión simulada: anfitrión e invitados unidos por una cola en memoria (T072)
function harness(hintMax) {
  const queue = [];
  const H = { room: C.hostNew({ code: 'QX7P', hintMax, token: TOK('h'), name: 'Ana' }), game: null, now: 0 };
  const guests = {};
  function deliver(out) { out.forEach((o) => queue.push(o)); }
  function guest(peer, name, tok) {
    const g = { peer, name, tok, seat: undefined, view: null, rev: -1, rejects: [], errors: [], online: true, seen: [] };
    guests[peer] = g;
    return g;
  }
  function send(g, msg) {
    if (!g.online) return;
    const r = C.hostReceive(H.room, H.game, g.peer, JSON.parse(JSON.stringify(msg)), H.now);
    H.room = r.room; H.game = r.game; deliver(r.out);
  }
  function flush() {
    while (queue.length) {
      const { to, msg } = queue.shift();
      const g = guests[to];
      if (!g || !g.online) continue;
      const p = C.parseHostMessage(JSON.parse(JSON.stringify(msg)));
      assert.ok(p.ok, 'mensaje del anfitrión con mala forma: ' + JSON.stringify(msg).slice(0, 120));
      g.seen.push(msg);
      if (msg.t === 'welcome') g.seat = msg.seat;
      if (msg.t === 'state' && msg.rev > g.rev) { g.rev = msg.rev; g.view = msg.view; }
      if (msg.t === 'reject') g.rejects.push(msg);
      if (msg.t === 'error') g.errors.push(msg);
    }
  }
  function tick(ms) {
    H.now += ms;
    const r = C.hostTick(H.room, H.game, H.now);
    H.room = r.room; H.game = r.game; deliver(r.out);
    flush();
  }
  function start(seed) {
    const cfg = C.hostConfig(H.room, { hands: 1, turnSeconds: null, initialMeld: 30 });
    const pc = C.parseConfig(cfg);
    assert.ok(pc.ok, pc.error);
    H.game = C.newGame(seed, pc.config);
    const r = C.hostStart(H.room, H.game);
    H.room = r.room; deliver(r.out); flush();
  }
  function hostAct(a) {
    const r = C.hostApply(H.room, H.game, a);
    assert.ok(!r.error, JSON.stringify(r.error));
    H.room = r.room; H.game = r.game; deliver(r.out); flush();
  }
  return { H, guest, send, flush, tick, start, hostAct };
}

test('reconexión: el invitado recupera su atril con su token; vista sin pool ni seed', () => {
  const N = harness('basic');
  const b = N.guest('pB', 'Luis', TOK('b')), c = N.guest('pC', 'Eva', TOK('c'));
  N.send(b, hello('Luis', TOK('b'), { hintLevel: 'full' }));
  N.send(c, hello('Eva', TOK('c')));
  N.flush();
  assert.equal(b.seat, 1);
  assert.equal(c.seat, 2);
  assert.equal(N.H.room.seats[1].hintLevel, 'basic');
  assert.ok(b.seen.some((m) => m.t === 'lobby' && m.players.length === 3));
  N.start('K7QW3M');
  assert.deepEqual(b.view.rack, N.H.game.racks[1]);
  // Se desconecta y vuelve con otro par pero el mismo token.
  b.online = false;
  N.tick(11000);
  assert.equal(N.H.room.seats[1].connected, false);
  const b2 = N.guest('pB2', 'Luis', TOK('b'));
  const t0 = N.H.now;
  N.send(b2, hello('Luis', TOK('b')));
  N.flush();
  assert.equal(b2.seat, 1);
  assert.deepEqual(b2.view.rack, N.H.game.racks[1]);
  assert.ok(N.H.now - t0 < 10000);
  // Ningún mensaje recibido por invitados contiene el pozo, la semilla ni atriles ajenos.
  for (const g of [b, c, b2]) {
    for (const m of g.seen) {
      if (m.t !== 'state') continue;
      assert.ok(!('pool' in m.view) && !('seed' in m.view) && !('racks' in m.view));
      assert.equal(m.view.seat, g.seat);
    }
  }
});

test('un invitado desconectado en su turno recibe timeout tras el plazo', () => {
  const N = harness('off');
  const b = N.guest('pB', 'Luis', TOK('b'));
  N.send(b, hello('Luis', TOK('b')));
  N.flush();
  N.start('K7QW3M');
  // Avanza turnos hasta que le toque al invitado.
  while (N.H.game.turn !== 1) N.hostAct({ type: 'draw', seat: N.H.game.turn });
  const before = N.H.game.racks[1].length;
  b.online = false;
  N.tick(1000);
  N.tick(11000);
  assert.equal(N.H.game.turn, 1);
  N.tick(20000);
  assert.equal(N.H.game.turn, 0, 'debía aplicarse timeout');
  assert.equal(N.H.game.racks[1].length, before + 1);
  assert.equal(N.H.game.log[N.H.game.log.length - 1].timeout, true);
});

test('intenciones inválidas, fuera de turno o repetidas no cambian nada', () => {
  const N = harness('basic');
  const b = N.guest('pB', 'Luis', TOK('b'));
  N.send(b, hello('Luis', TOK('b'), { hintLevel: 'basic' }));
  N.flush();
  N.start('K7QW3M');
  if (N.H.game.turn === 1) N.hostAct({ type: 'draw', seat: 1 });
  const snap = JSON.stringify(N.H.game);
  N.send(b, { t: 'intent', proto: 1, seq: 1, action: { type: 'draw' } });
  N.flush();
  assert.equal(b.rejects[0].code, 'not-your-turn');
  assert.equal(JSON.stringify(N.H.game), snap);
  N.send(b, { t: 'intent', proto: 1, seq: 2, action: { type: 'play', table: [[0, 1, 2]] } });
  N.send(b, { t: 'intent', proto: 1, seq: 3, action: { type: 'useHint', level: 'full' } });
  N.send(N.guest('pX', 'X', TOK('x')), { t: 'intent', proto: 1, seq: 1, action: { type: 'draw' } });
  N.flush();
  assert.equal(JSON.stringify(N.H.game), snap);
  while (N.H.game.turn !== 1) N.hostAct({ type: 'draw', seat: N.H.game.turn });
  const rev = N.H.room.rev;
  N.send(b, { t: 'intent', proto: 1, seq: 1, action: { type: 'draw' } }); // seq repetido: se ignora
  assert.equal(N.H.room.rev, rev);
  N.send(b, { t: 'intent', proto: 1, seq: 10, action: { type: 'useHint', level: 'basic' } });
  N.send(b, { t: 'intent', proto: 1, seq: 11, action: { type: 'draw' } });
  N.flush();
  assert.deepEqual(N.H.game.hintsUsed[1], { basic: 1, full: 0 });
  assert.equal(N.H.game.turn, 0);
});

test('con la partida empezada, un desconocido entra como espectador sin atril', () => {
  const N = harness('off');
  const b = N.guest('pB', 'Luis', TOK('b'));
  N.send(b, hello('Luis', TOK('b')));
  N.flush();
  N.start('K7QW3M');
  const s = N.guest('pS', 'Mira', TOK('s'));
  N.send(s, hello('Mira', TOK('s')));
  N.flush();
  assert.equal(s.seat, null);
  assert.deepEqual(s.view.rack, []);
});
