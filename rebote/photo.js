/* Tablero desde una foto: corrige la perspectiva con las 4 esquinas y detecta en el navegador, sin servicios
 * externos, los muros, los objetivos (color y forma), los robots y el bloque central. El resultado se revisa
 * sobre la foto y se carga con window.RRApp.loadBoard.
 */
(() => {
  'use strict';
  const C = window.RRCore;
  const $ = (s, el = document) => el.querySelector(s);
  const SIZES = [8, 10, 12, 14, 16, 18, 20, 22, 24];
  const CELL_PX = 64;     // resolución de la foto enderezada (px por casilla)
  const SRC_MAX = 2400;   // lado mayor de la copia de trabajo de la foto
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------- Homografía ----------
  // Resuelve H (3×3, h8 = 1) tal que H·[x, y, 1] ∝ [u, v, 1] para las 4 parejas (x, y) → (u, v).
  function homography(from, to) {
    const A = [];
    for (let i = 0; i < 4; i++) {
      const [x, y] = from[i], [u, v] = to[i];
      A.push([x, y, 1, 0, 0, 0, -x * u, -y * u, u]);
      A.push([0, 0, 0, x, y, 1, -x * v, -y * v, v]);
    }
    for (let col = 0; col < 8; col++) {
      let piv = col;
      for (let r = col + 1; r < 8; r++) if (Math.abs(A[r][col]) > Math.abs(A[piv][col])) piv = r;
      if (Math.abs(A[piv][col]) < 1e-12) return null;
      [A[col], A[piv]] = [A[piv], A[col]];
      for (let r = 0; r < 8; r++) {
        if (r === col) continue;
        const f = A[r][col] / A[col][col];
        for (let k = col; k < 9; k++) A[r][k] -= f * A[col][k];
      }
    }
    const h = A.map((row, i) => row[8] / row[i]);
    return [...h, 1];
  }
  const apply = (H, x, y) => {
    const w = H[6] * x + H[7] * y + H[8];
    return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w];
  };
  // Del tablero (en casillas: x = columna, y = fila) a la foto. Esquinas: sup-izq, sup-der, inf-der, inf-izq.
  const boardToPhoto = (N, corners) => homography([[0, 0], [N, 0], [N, N], [0, N]], corners);

  // Endereza la foto: un lienzo de N·px de lado donde cada casilla mide px.
  function rectify(src, corners, N, px) {
    const H = boardToPhoto(N, corners); if (!H) return null;
    const S = N * px, out = document.createElement('canvas');
    out.width = out.height = S;
    const sw = src.width, sh = src.height, sd = src.ctx.getImageData(0, 0, sw, sh).data;
    const octx = out.getContext('2d'), od = octx.createImageData(S, S), o = od.data;
    for (let Y = 0; Y < S; Y++) for (let X = 0; X < S; X++) {
      let [x, y] = apply(H, (X + 0.5) / px, (Y + 0.5) / px);
      x = clamp(x - 0.5, 0, sw - 1.001); y = clamp(y - 0.5, 0, sh - 1.001);
      const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, i = (y0 * sw + x0) * 4, j = (Y * S + X) * 4;
      for (let ch = 0; ch < 3; ch++) {
        const a = sd[i + ch], b = sd[i + 4 + ch], c = sd[i + sw * 4 + ch], d = sd[i + sw * 4 + 4 + ch];
        o[j + ch] = (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
      }
      o[j + 3] = 255;
    }
    octx.putImageData(od, 0, 0);
    return out;
  }

  // ---------- Detección local de muros ----------
  // Un muro es una franja gruesa sobre el borde entre dos casillas que se distingue del fondo de ambas;
  // las líneas de la cuadrícula son finas. Para cada borde se mide, a lo ancho, cuánto se aparta el color
  // del de las casillas vecinas; la nota es el peor valor de la mejor ventana de ~7 % de casilla (así una línea
  // fina no cuenta). El umbral sale de Otsu sobre todas las notas.
  function detectWalls(rect, N, blocked, robotCells = new Set()) {
    const S = rect.width, cs = S / N, d = rect.getContext('2d').getImageData(0, 0, S, S).data;
    const col = (x, y) => { const i = (clamp(Math.round(y), 0, S - 1) * S + clamp(Math.round(x), 0, S - 1)) * 4; return [d[i], d[i + 1], d[i + 2]]; };
    const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    const median = (vals) => { const s = vals.slice().sort((a, b) => a - b); return s[s.length >> 1]; };
    const half = Math.max(3, Math.round(cs * 0.22)), win = Math.max(2, Math.round(cs * 0.07)), U = 16;
    const edges = [];
    // Junto a un robot sólo se miran los extremos del borde: el cuerpo redondo del robot tapa el centro.
    const ALONG = Array.from({ length: U }, (_, k) => 0.2 + 0.6 * (k + 0.5) / U);
    const ENDS = Array.from({ length: U }, (_, k) => (k < U / 2 ? 0.04 + 0.14 * (k + 0.5) / (U / 2) : 0.82 + 0.14 * (k - U / 2 + 0.5) / (U / 2)));
    const measure = (pt, robot) => { // pt(u, v): punto a lo largo (u ∈ 0..1) y a lo ancho (v en px) del borde
      const us = robot ? ENDS : ALONG;
      const ref = [0, 1, 2].map((ch) => median(Array.from({ length: U * 2 }, (_, k) => col(...pt(robot ? us[k >> 1] : 0.15 + 0.7 * ((k >> 1) + 0.5) / U, (k & 1 ? 1 : -1) * cs * 0.32))[ch])));
      const prof = [];
      for (let v = -half; v <= half; v++) {
        let s = 0;
        for (const u of us) s += dist(col(...pt(u, v)), ref);
        prof.push(s / U);
      }
      let best = 0;
      for (let p = 0; p + win <= prof.length; p++) best = Math.max(best, Math.min(...prof.slice(p, p + win)));
      return best;
    };
    const isB = (r, c) => blocked.has(`${r}:${c}`), isR = (r, c) => robotCells.has(`${r}:${c}`);
    for (let r = 1; r < N; r++) for (let c = 0; c < N; c++) {
      if (isB(r - 1, c) && isB(r, c)) continue;
      edges.push({ key: C.hKey(r, c), score: measure((u, v) => [(c + u) * cs, r * cs + v], isR(r - 1, c) || isR(r, c)) });
    }
    for (let r = 0; r < N; r++) for (let c = 1; c < N; c++) {
      if (isB(r, c - 1) && isB(r, c)) continue;
      edges.push({ key: C.vKey(r, c), score: measure((u, v) => [c * cs + v, (r + u) * cs], isR(r, c - 1) || isR(r, c)) });
    }
    const max = Math.max(...edges.map((e) => e.score));
    if (max < 35) return new Set();
    // Otsu con 64 cajas
    const B = 64, hist = new Array(B).fill(0);
    for (const e of edges) hist[Math.min(B - 1, Math.floor((e.score / max) * B))]++;
    let sum = 0; hist.forEach((h, i) => { sum += i * h; });
    let wB = 0, sB = 0, best = -1, th = B / 2;
    for (let i = 0; i < B; i++) {
      wB += hist[i]; if (!wB) continue;
      const wF = edges.length - wB; if (!wF) break;
      sB += i * hist[i];
      const between = wB * wF * (sB / wB - (sum - sB) / wF) ** 2;
      if (between > best) { best = between; th = i + 1; }
    }
    const t = Math.max(35, (th / B) * max);
    return new Set(edges.filter((e) => e.score >= t).map((e) => e.key));
  }

  // ---------- Detección local de objetivos y robots (por color) ----------
  // En el centro de cada casilla (sin los bordes, donde van muros y líneas) se cuentan los píxeles de color
  // saturado y se clasifican por tono. Una casilla con varios tonos fuertes es el vórtice multicolor. Los robots
  // se ven como manchas de color mucho más grandes que los objetivos impresos; la forma de cada objetivo se
  // compara con las siluetas del juego y, dentro de cada color, se reparte una forma distinta a cada uno.
  const HUES = ['rojo', 'amarillo', 'verde', 'azul'];
  function hueClass(r, g, b) {
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (mx < 60 || d < 50 || d / mx < 0.35) return -1;
    let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
    if (h < 22 || h >= 330) return 0;
    if (h < 72) return 1;
    if (h < 170) return 2;
    if (h >= 185 && h < 265) return 3;
    return -1; // cian, violeta, magenta: no son colores del juego
  }
  // Silueta de cada forma en una rejilla G×G (1 dentro, 0 fuera), centrada y ajustada a su caja.
  const G = 24;
  const shapeMasks = (() => {
    const out = {};
    for (const s of ['circulo', 'triangulo', 'cuadrado', 'hexagono', 'estrella']) {
      const P = C.shapeUnit(s).map(([x, y]) => [x, -y]);
      const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const m = new Uint8Array(G * G);
      for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
        const x = x0 + (i + 0.5) / G * (x1 - x0), y = y0 + (j + 0.5) / G * (y1 - y0);
        let inside = false;
        for (let a = 0, b = P.length - 1; a < P.length; b = a++)
          if ((P[a][1] > y) !== (P[b][1] > y) && x < (P[b][0] - P[a][0]) * (y - P[a][1]) / (P[b][1] - P[a][1]) + P[a][0]) inside = !inside;
        m[j * G + i] = inside ? 1 : 0;
      }
      out[s] = m;
    }
    return out;
  })();
  function iou(a, b) { let i = 0, u = 0; for (let k = 0; k < a.length; k++) { i += a[k] & b[k]; u += a[k] | b[k]; } return u ? i / u : 0; }

  function detectPieces(rect, N, blocked, { robots: wantRobots = true } = {}) {
    const S = rect.width, cs = S / N, d = rect.getContext('2d').getImageData(0, 0, S, S).data;
    const inset = Math.round(cs * 0.14), side = Math.round(cs) - 2 * inset, area = side * side;
    const cells = [];
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      if (blocked.has(`${r}:${c}`)) continue;
      const cnt = [0, 0, 0, 0], mask = new Uint8Array(side * side);
      const x0 = Math.round(c * cs) + inset, y0 = Math.round(r * cs) + inset;
      for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) {
        const p = ((y0 + j) * S + x0 + i) * 4, h = hueClass(d[p], d[p + 1], d[p + 2]);
        if (h >= 0) { cnt[h]++; mask[j * side + i] = 1; }
      }
      const tot = cnt.reduce((a, b) => a + b, 0);
      if (tot < area * 0.05) continue;
      const strong = cnt.map((n, h) => [n, h]).filter(([n]) => n >= tot * 0.16 && n >= area * 0.02);
      const main = cnt.indexOf(Math.max(...cnt));
      cells.push({ r, c, frac: tot / area, color: strong.length >= 3 ? 'multicolor' : HUES[main], mask, side });
    }
    // Robots: por color, la mancha más grande si destaca claramente sobre los objetivos.
    const robots = {}, taken = new Set();
    if (wantRobots) {
      const fr = cells.filter((x) => x.color !== 'multicolor').map((x) => x.frac).sort((a, b) => a - b);
      const med = fr.length ? fr[fr.length >> 1] : 0;
      for (const name of HUES) {
        const cand = cells.filter((x) => x.color === name).sort((a, b) => b.frac - a.frac)[0];
        if (cand && cand.frac > 0.42 && cand.frac > med * 1.5) { robots[name] = [cand.r, cand.c]; taken.add(cand); }
      }
    }
    // Objetivos con su forma
    const targets = {}, byColor = {};
    for (const x of cells) {
      if (taken.has(x)) continue;
      if (x.color === 'multicolor') { targets[`${x.r}:${x.c}`] = { color: 'multicolor', shape: 'vortice' }; continue; }
      (byColor[x.color] = byColor[x.color] || []).push(x);
    }
    const SH = Object.keys(shapeMasks);
    for (const [color, list] of Object.entries(byColor)) {
      const sc = list.map((x) => { const m = blobMask(x.mask, x.side); return SH.map((s) => (m ? iou(m, shapeMasks[s]) : 0)); });
      // Reparto con formas distintas (fuerza bruta: hasta 5 formas para los primeros 5 objetivos del color)
      const idx = list.map((_, i) => i).sort((a, b) => Math.max(...sc[b]) - Math.max(...sc[a]));
      const head = idx.slice(0, SH.length);
      let best = null, bestS = -1;
      const perm = (k, used, acc, s) => {
        if (k === head.length) { if (s > bestS) { bestS = s; best = acc.slice(); } return; }
        for (let j = 0; j < SH.length; j++) if (!used[j]) { used[j] = 1; acc.push(j); perm(k + 1, used, acc, s + sc[head[k]][j]); acc.pop(); used[j] = 0; }
      };
      perm(0, [], [], 0);
      list.forEach((x, i) => {
        const pos = head.indexOf(i);
        const s = pos >= 0 && best ? SH[best[pos]] : SH[sc[i].indexOf(Math.max(...sc[i]))];
        targets[`${x.r}:${x.c}`] = { color, shape: s };
      });
    }
    return { targets, robots };
  }
  // Recorta la máscara a la caja de su mancha principal y la remuestrea a G×G.
  function blobMask(m, side) {
    let x0 = side, y0 = side, x1 = -1, y1 = -1;
    for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) if (m[j * side + i]) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; }
    if (x1 - x0 < 3 || y1 - y0 < 3) return null;
    const out = new Uint8Array(G * G);
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
      const x = Math.min(x1, Math.floor(x0 + (i + 0.5) / G * (x1 - x0 + 1))), y = Math.min(y1, Math.floor(y0 + (j + 0.5) / G * (y1 - y0 + 1)));
      out[j * G + i] = m[y * side + x];
    }
    return out;
  }

  // Todo lo que se detecta sin LLM.
  function detectLocal(rect, N, opts) {
    const blocked = centerBlocked(N);
    const { targets, robots } = detectPieces(rect, N, blocked, opts);
    const robotCells = new Set(Object.values(robots).map((p) => p.join(':')));
    return { walls: detectWalls(rect, N, blocked, robotCells), targets, blocked, mirrors: {}, robots };
  }
  function centerBlocked(N) { const b = C.newBoard(N); return new Set(b.blocked); }

  // ---------- Interfaz ----------
  const css = `
  #photoDlg { width: min(1040px, calc(100vw - 24px)); max-height: calc(100vh - 24px); padding: 0; border: 1px solid var(--line); border-radius: 12px; background: var(--panel); color: var(--ink); box-shadow: 0 20px 60px rgba(0,0,0,.35); }
  #photoDlg::backdrop { background: rgba(10,14,20,.55); }
  #photoDlg .ph-head { display: flex; align-items: center; gap: 10px; padding: 10px 14px; border-bottom: 1px solid var(--line); }
  #photoDlg .ph-head h3 { margin: 0; font: 600 16px/1.2 var(--font); flex: 1; }
  #photoDlg .ph-steps { display: flex; gap: 6px; font-size: 12px; color: var(--muted); }
  #photoDlg .ph-steps span.on { color: var(--ink); font-weight: 600; }
  #photoDlg .ph-body { padding: 14px; display: grid; gap: 12px; }
  #photoDlg .ph-drop { display: grid; place-items: center; gap: 10px; min-height: 260px; border: 2px dashed var(--line); border-radius: 10px; text-align: center; padding: 20px; color: var(--muted); }
  #photoDlg .ph-drop.over { border-color: var(--accent); background: var(--accent-soft); }
  #photoDlg .ph-work { display: grid; grid-template-columns: minmax(0, 1fr) 270px; gap: 14px; align-items: start; }
  #photoDlg canvas { width: 100%; height: auto; display: block; border-radius: 8px; background: var(--preview); touch-action: none; }
  #photoDlg .ph-side { display: grid; gap: 8px; align-content: start; }
  #photoDlg .ph-side p { margin: 0; }
  #photoDlg .ph-stats { font-size: 13px; font-variant-numeric: tabular-nums; }
  #photoDlg .ph-status { font-size: 13px; min-height: 1.4em; }
  #photoDlg .ph-status.err { color: var(--bad); }
  #photoDlg .ph-status.busy::before { content: ''; display: inline-block; width: 10px; height: 10px; margin-right: 6px; border-radius: 50%; border: 2px solid var(--accent); border-right-color: transparent; animation: phSpin .8s linear infinite; vertical-align: -1px; }
  @keyframes phSpin { to { transform: rotate(360deg); } }
  #photoDlg select { font: inherit; padding: 4px 6px; border: 1px solid var(--line); border-radius: 6px; background: var(--panel); color: var(--ink); }
  @media (max-width: 760px) { #photoDlg .ph-work { grid-template-columns: 1fr; } }`;

  const html = `
  <div class="ph-head"><h3>Tablero desde una foto</h3>
    <div class="ph-steps"><span data-st="pick">1 · Foto</span>›<span data-st="corners">2 · Esquinas</span>›<span data-st="review">3 · Revisar</span></div>
    <button data-act="close" title="Cerrar (Esc)" aria-label="Cerrar">✕</button></div>
  <div class="ph-body">
    <div data-step="pick">
      <label class="ph-drop" id="phDrop">
        <span style="font-size:34px">📷</span>
        <span><b>Elige o arrastra aquí una foto del tablero</b><br>También puedes pegarla con Ctrl+V. Sirve el oficial, uno impreso o uno hecho a mano.</span>
        <span class="primary" style="padding:10px 14px;border-radius:var(--radius);background:var(--accent);color:var(--accent-ink);font-weight:600">Elegir foto…</span>
        <input type="file" id="phFile" accept="image/*" hidden>
      </label>
      <p class="hint">Mejor desde arriba, con buena luz y el tablero entero en la foto. Si hay robots encima, también se reconocen.</p>
    </div>
    <div data-step="corners" class="ph-work" hidden>
      <canvas id="phCorners"></canvas>
      <div class="ph-side">
        <p>Arrastra los 4 puntos a las <b>esquinas de la zona de juego</b> (por dentro del marco), hasta que la cuadrícula azul caiga sobre las casillas.</p>
        <label class="row" style="grid-template-columns:1fr 80px">Casillas por lado <select id="phN"></select></label>
        <div class="grid2"><button data-act="rotate" title="Gira el tablero 90° (la esquina sup. izq. pasa a ser otra)">↻ Girar 90°</button><button data-act="repick">Otra foto</button></div>
        <button class="primary" data-act="toReview">Siguiente: reconocer →</button>
      </div>
    </div>
    <div data-step="review" class="ph-work" hidden>
      <canvas id="phReview"></canvas>
      <div class="ph-side">
        <p class="ph-stats" id="phStats"></p>
        <p class="ph-status" id="phStatus"></p>
        <label class="chk"><input type="checkbox" id="phRobots" checked> La foto tiene robots encima</label>
        <label class="chk"><input type="checkbox" id="phOverlay" checked> Ver lo detectado sobre la foto</label>
        <button data-act="local">↻ Volver a detectar</button>
        <p class="hint">Clic sobre un borde para poner o quitar un muro. Objetivos, robots y bloqueos se corrigen después en <b>Diseñar</b>, con la foto debajo como guía.</p>
        <button data-act="back">← Ajustar esquinas</button>
        <div class="grid2"><button data-act="loadEdit">Cargar y editar</button><button class="primary" data-act="loadPlay">Cargar y jugar</button></div>
      </div>
    </div>
  </div>`;

  const style = document.createElement('style'); style.textContent = css; document.head.append(style);
  const dlg = document.createElement('dialog'); dlg.id = 'photoDlg'; dlg.innerHTML = html; document.body.append(dlg);
  $('#phN', dlg).innerHTML = SIZES.map((n) => `<option value="${n}">${n}</option>`).join('');

  const st = { step: 'pick', src: null, corners: null, N: 16, rect: null, res: null };
  const status = (t, cls = '') => { const el = $('#phStatus', dlg); el.textContent = t; el.className = 'ph-status ' + cls; };

  function show(step) {
    st.step = step;
    dlg.querySelectorAll('[data-step]').forEach((el) => { el.hidden = el.dataset.step !== step; });
    dlg.querySelectorAll('[data-st]').forEach((el) => el.classList.toggle('on', el.dataset.st === step));
    if (step === 'corners') drawCorners();
    if (step === 'review') drawReview();
  }

  function open() {
    const App = window.RRApp;
    if (App && App.canLoad && !App.canLoad()) { App.toast && App.toast('En una sala en línea sólo el anfitrión puede cambiar el tablero', { warn: true }); return; }
    st.N = SIZES.includes(App && App.getProject().n) ? App.getProject().n : 16;
    $('#phN', dlg).value = st.N;
    show(st.src ? 'corners' : 'pick');
    dlg.showModal();
    // Esc lo cierra por la pila común (comun/ui.js), sin que llegue a la pantalla de detrás.
    const OB = window.OpenBoardUI;
    if (OB) { const off = OB.pushEsc(() => close()); dlg.addEventListener('close', off, { once: true }); }
  }
  function close() { dlg.close(); }

  // ---------- Paso 1: elegir foto ----------
  async function loadFile(file) {
    if (!file || !/^image\//.test(file.type)) return;
    let bmp;
    try { bmp = await createImageBitmap(file); } catch { alertBox('No se pudo abrir esa imagen.'); return; }
    const k = Math.min(1, SRC_MAX / Math.max(bmp.width, bmp.height));
    const cv = document.createElement('canvas');
    cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(bmp, 0, 0, cv.width, cv.height);
    bmp.close && bmp.close();
    st.src = { canvas: cv, ctx, width: cv.width, height: cv.height };
    const s = Math.min(cv.width, cv.height), mx = (cv.width - s) / 2 + s * 0.1, my = (cv.height - s) / 2 + s * 0.1, e = s * 0.8;
    st.corners = guessCorners() || [[mx, my], [mx + e, my], [mx + e, my + e], [mx, my + e]];
    st.rect = null; st.res = null;
    show('corners');
  }
  function alertBox(t) { const d = $('#phDrop', dlg); d.querySelector('b').textContent = t; }

  // Primera aproximación de las esquinas. El tablero tiene mucho detalle (cuadrícula, muros, símbolos) y la mesa
  // suele ser lisa: se busca la mancha más grande de «densidad de bordes», su envolvente convexa y, de ésta,
  // el cuadrilátero de mayor área. Luego se encoge lo que agrandó el desenfoque. El usuario la afina después.
  function guessCorners() {
    const { width: W, height: H } = st.src;
    const k = Math.min(1, 320 / Math.max(W, H)), w = Math.max(16, Math.round(W * k)), h = Math.max(16, Math.round(H * k));
    const t = document.createElement('canvas'); t.width = w; t.height = h;
    const tc = t.getContext('2d'); tc.drawImage(st.src.canvas, 0, 0, w, h);
    const d = tc.getImageData(0, 0, w, h).data, gray = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) gray[i] = 0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2];
    const grad = new Float32Array(w * h);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; grad[i] = Math.abs(gray[i + 1] - gray[i - 1]) + Math.abs(gray[i + w] - gray[i - w]); }
    // desenfoque de caja separable (integral por filas y columnas)
    const R = Math.max(2, Math.round(Math.max(w, h) / 45));
    const blur = (src) => { // media en una ventana (2R+1)², con sumas acumuladas por filas y luego por columnas
      const tmp = new Float32Array(w * h), out = new Float32Array(w * h), acc = new Float64Array(Math.max(w, h) + 1);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) acc[x + 1] = acc[x] + src[y * w + x];
        for (let x = 0; x < w; x++) tmp[y * w + x] = acc[Math.min(w, x + R + 1)] - acc[Math.max(0, x - R)];
      }
      for (let x = 0; x < w; x++) {
        for (let y = 0; y < h; y++) acc[y + 1] = acc[y] + tmp[y * w + x];
        for (let y = 0; y < h; y++) out[y * w + x] = acc[Math.min(h, y + R + 1)] - acc[Math.max(0, y - R)];
      }
      return out;
    };
    const den = blur(grad);
    let mx = 0; for (const v of den) if (v > mx) mx = v;
    if (!mx) return null;
    const B = 64, hist = new Array(B).fill(0);
    for (const v of den) hist[Math.min(B - 1, Math.floor(v / mx * B))]++;
    let sum = 0; hist.forEach((n, i) => { sum += i * n; });
    let wB = 0, sB = 0, best = -1, th = B / 2;
    for (let i = 0; i < B; i++) { wB += hist[i]; if (!wB) continue; const wF = w * h - wB; if (!wF) break; sB += i * hist[i]; const v = wB * wF * (sB / wB - (sum - sB) / wF) ** 2; if (v > best) { best = v; th = i + 1; } }
    const mask = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) mask[i] = den[i] >= th / B * mx ? 1 : 0;
    // componente conexa más grande
    const lab = new Int32Array(w * h); let bestL = 0, bestN = 0, L = 0;
    for (let i = 0; i < w * h; i++) {
      if (!mask[i] || lab[i]) continue;
      L++; let n = 0; const stack = [i]; lab[i] = L;
      while (stack.length) { const j = stack.pop(); n++; const x = j % w, y = (j / w) | 0;
        for (const q of [x > 0 ? j - 1 : -1, x < w - 1 ? j + 1 : -1, y > 0 ? j - w : -1, y < h - 1 ? j + w : -1]) if (q >= 0 && mask[q] && !lab[q]) { lab[q] = L; stack.push(q); } }
      if (n > bestN) { bestN = n; bestL = L; }
    }
    if (bestN < w * h * 0.08) return null;
    const pts = [];
    for (let y = 0; y < h; y++) { let a = -1, b = -1; for (let x = 0; x < w; x++) if (lab[y * w + x] === bestL) { if (a < 0) a = x; b = x; } if (a >= 0) pts.push([a, y], [b, y]); }
    // envolvente convexa (cadena monótona)
    pts.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], up = [];
    for (const p of pts) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    let hull = lo.slice(0, -1).concat(up.slice(0, -1));
    if (hull.length < 4) return null;
    if (hull.length > 40) { const st2 = hull.length / 40; hull = Array.from({ length: 40 }, (_, i) => hull[Math.floor(i * st2)]); }
    const n = hull.length, area = (a, b, c, e) => Math.abs(cross(a, b, c) + cross(a, c, e)) / 2;
    let bq = null, ba = 0;
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let c = b + 1; c < n; c++) for (let e = c + 1; e < n; e++) {
      const A = area(hull[a], hull[b], hull[c], hull[e]); if (A > ba) { ba = A; bq = [hull[a], hull[b], hull[c], hull[e]]; }
    }
    if (!bq || ba < w * h * 0.08) return null;
    // encoger lo que agrandó el desenfoque y ordenar: sup-izq, sup-der, inf-der, inf-izq
    const cx = bq.reduce((s, p) => s + p[0], 0) / 4, cy = bq.reduce((s, p) => s + p[1], 0) / 4;
    const q = bq.map(([x, y]) => { const dx = x - cx, dy = y - cy, L2 = Math.hypot(dx, dy) || 1, m = Math.max(0, L2 - R * 1.2) / L2; return [cx + dx * m, cy + dy * m]; });
    q.sort((p1, p2) => Math.atan2(p1[1] - cy, p1[0] - cx) - Math.atan2(p2[1] - cy, p2[0] - cx)); // horario desde la izquierda
    let s0 = 0; q.forEach((p, i) => { if (p[0] + p[1] < q[s0][0] + q[s0][1]) s0 = i; });
    return [0, 1, 2, 3].map((i) => q[(s0 + i) % 4]).map(([x, y]) => [x / k, y / k]);
  }

  const drop = $('#phDrop', dlg);
  $('#phFile', dlg).addEventListener('change', (e) => { loadFile(e.target.files[0]); e.target.value = ''; });
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); loadFile(e.dataTransfer.files[0]); });
  document.addEventListener('paste', (e) => {
    if (!dlg.open) return;
    const f = [...(e.clipboardData?.files || [])].find((x) => /^image\//.test(x.type));
    if (f) { e.preventDefault(); loadFile(f); }
  });

  // ---------- Paso 2: esquinas ----------
  const cvC = $('#phCorners', dlg);
  let dragI = -1, loupe = null;
  function drawCorners() {
    if (!st.src) return;
    const { canvas: src, width: W, height: H } = st.src;
    const maxW = 1400, k = Math.min(1, maxW / W);
    cvC.width = Math.round(W * k); cvC.height = Math.round(H * k);
    cvC.style.maxHeight = '68vh'; cvC.style.objectFit = 'contain';
    const g = cvC.getContext('2d');
    g.drawImage(src, 0, 0, cvC.width, cvC.height);
    const P = st.corners.map(([x, y]) => [x * k, y * k]);
    const Hm = boardToPhoto(st.N, st.corners);
    const lw = Math.max(1.5, cvC.width / 700);
    if (Hm) {
      g.strokeStyle = 'rgba(40,140,255,.85)'; g.lineWidth = lw;
      g.beginPath();
      for (let i = 1; i < st.N; i++) {
        const a = apply(Hm, i, 0), b = apply(Hm, i, st.N), c = apply(Hm, 0, i), d = apply(Hm, st.N, i);
        g.moveTo(a[0] * k, a[1] * k); g.lineTo(b[0] * k, b[1] * k); g.moveTo(c[0] * k, c[1] * k); g.lineTo(d[0] * k, d[1] * k);
      }
      g.stroke();
    }
    g.strokeStyle = '#ff3b6b'; g.lineWidth = lw * 1.6;
    g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.stroke();
    const R = Math.max(9, cvC.width / 90);
    P.forEach(([x, y], i) => {
      g.fillStyle = i === dragI ? '#ff3b6b' : 'rgba(255,59,107,.35)'; g.strokeStyle = '#fff'; g.lineWidth = 2;
      g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); g.stroke();
      g.fillStyle = '#fff'; g.font = `700 ${R}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(['↖', '↗', '↘', '↙'][i], x, y);
    });
    if (loupe) { // lupa: zoom ×4 alrededor de la esquina que se arrastra, en la esquina opuesta del lienzo
      const Z = 4, L = Math.round(cvC.width * 0.22), [sx, sy] = st.corners[dragI];
      const lx = sx * k < cvC.width / 2 ? cvC.width - L - 8 : 8, ly = sy * k < cvC.height / 2 ? cvC.height - L - 8 : 8;
      const sz = L / (Z * k);
      g.save(); g.beginPath(); g.rect(lx, ly, L, L); g.clip();
      g.fillStyle = '#000'; g.fillRect(lx, ly, L, L);
      g.drawImage(src, sx - sz / 2, sy - sz / 2, sz, sz, lx, ly, L, L);
      g.strokeStyle = '#ff3b6b'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(lx + L / 2, ly); g.lineTo(lx + L / 2, ly + L); g.moveTo(lx, ly + L / 2); g.lineTo(lx + L, ly + L / 2); g.stroke();
      g.restore(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.strokeRect(lx, ly, L, L);
    }
  }
  const toSrc = (e) => { const b = cvC.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * st.src.width, (e.clientY - b.top) / b.height * st.src.height]; };
  cvC.addEventListener('pointerdown', (e) => {
    if (!st.src) return;
    const [x, y] = toSrc(e), b = cvC.getBoundingClientRect(), per = st.src.width / b.width;
    let best = -1, bd = 36 * per;
    st.corners.forEach(([cx, cy], i) => { const d = Math.hypot(cx - x, cy - y); if (d < bd) { bd = d; best = i; } });
    if (best < 0) return;
    dragI = best; loupe = true; cvC.setPointerCapture(e.pointerId); drawCorners();
  });
  cvC.addEventListener('pointermove', (e) => {
    if (dragI < 0) return;
    const [x, y] = toSrc(e);
    st.corners[dragI] = [clamp(x, 0, st.src.width), clamp(y, 0, st.src.height)];
    drawCorners();
  });
  const endDrag = () => { if (dragI >= 0) { dragI = -1; loupe = null; st.rect = null; drawCorners(); } };
  cvC.addEventListener('pointerup', endDrag); cvC.addEventListener('pointercancel', endDrag);
  $('#phN', dlg).addEventListener('change', (e) => { st.N = +e.target.value; st.rect = null; drawCorners(); });

  // ---------- Paso 3: revisar ----------
  const cvR = $('#phReview', dlg);
  function prepareRect() {
    if (st.rect && st.rect.width === st.N * CELL_PX) return true;
    st.rect = rectify(st.src, st.corners, st.N, CELL_PX);
    if (!st.rect) return false;
    st.res = detectLocal(st.rect, st.N, { robots: $('#phRobots', dlg).checked });
    return true;
  }

  function drawReview() {
    if (!st.rect) return;
    const N = st.N, S = st.rect.width, cs = S / N;
    cvR.width = cvR.height = S;
    cvR.style.maxHeight = '72vh'; cvR.style.objectFit = 'contain';
    const g = cvR.getContext('2d');
    g.drawImage(st.rect, 0, 0);
    stats();
    if (!$('#phOverlay', dlg).checked || !st.res) return;
    const r = st.res;
    g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(0, 0, S, S);
    for (const k of r.blocked) { const [y, x] = k.split(':').map(Number); g.fillStyle = 'rgba(30,34,40,.55)'; g.fillRect(x * cs, y * cs, cs, cs); }
    for (const [k, t] of Object.entries(r.targets)) {
      const [y, x] = k.split(':').map(Number), R = cs * 0.3;
      g.beginPath();
      C.shapeUnit(t.shape).forEach(([u, v], i) => { const px = (x + 0.5) * cs + u * R, py = (y + 0.5) * cs - v * R; i ? g.lineTo(px, py) : g.moveTo(px, py); });
      g.closePath();
      g.fillStyle = t.color === 'multicolor' ? 'rgba(155,89,182,.85)' : C.COLORS[t.color].hex; g.globalAlpha = 0.85; g.fill(); g.globalAlpha = 1;
      g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke();
    }
    for (const [k, m] of Object.entries(r.mirrors)) {
      const [y, x] = k.split(':').map(Number), i = 0.15;
      g.strokeStyle = C.COLORS[m.color].hex; g.lineWidth = cs * 0.12; g.lineCap = 'round';
      g.beginPath();
      if (m.dir === '/') { g.moveTo((x + i) * cs, (y + 1 - i) * cs); g.lineTo((x + 1 - i) * cs, (y + i) * cs); }
      else { g.moveTo((x + i) * cs, (y + i) * cs); g.lineTo((x + 1 - i) * cs, (y + 1 - i) * cs); }
      g.stroke();
    }
    for (const [name, [y, x]] of Object.entries(r.robots)) {
      g.beginPath(); g.arc((x + 0.5) * cs, (y + 0.5) * cs, cs * 0.3, 0, 7);
      g.fillStyle = C.ROBOTS[name].hex; g.fill(); g.strokeStyle = '#111'; g.lineWidth = 3; g.stroke();
    }
    g.strokeStyle = '#ff2d7a'; g.lineWidth = Math.max(4, cs * 0.12); g.lineCap = 'round';
    g.beginPath();
    for (const k of r.walls) {
      const [t, y, x] = k.split(':'); const R = +y, Cc = +x;
      if (t === 'h') { g.moveTo(Cc * cs, R * cs); g.lineTo((Cc + 1) * cs, R * cs); } else { g.moveTo(Cc * cs, R * cs); g.lineTo(Cc * cs, (R + 1) * cs); }
    }
    g.stroke();
  }
  function stats() {
    const r = st.res; if (!r) { $('#phStats', dlg).textContent = ''; return; }
    const n = (o) => (o instanceof Set ? o.size : Object.keys(o).length);
    const src = 'Detectado en el navegador';
    $('#phStats', dlg).innerHTML = '';
    const b = document.createElement('b'); b.textContent = src;
    $('#phStats', dlg).append(b, document.createElement('br'),
      `${n(r.walls)} muros · ${n(r.targets)} objetivos · ${n(r.robots)} robots · ${n(r.blocked)} casillas bloqueadas${n(r.mirrors) ? ` · ${n(r.mirrors)} espejos` : ''}`);
  }
  cvR.addEventListener('click', (e) => {
    if (!st.res) return;
    const b = cvR.getBoundingClientRect(), N = st.N;
    const bx = (e.clientX - b.left) / b.width * N, by = (e.clientY - b.top) / b.height * N;
    const dy = Math.abs(by - Math.round(by)), dx = Math.abs(bx - Math.round(bx));
    let key = null;
    if (dy <= dx && dy < 0.22) { const r = Math.round(by), c = Math.floor(bx); if (r > 0 && r < N && c >= 0 && c < N) key = C.hKey(r, c); }
    else if (dx < 0.22) { const c = Math.round(bx), r = Math.floor(by); if (c > 0 && c < N && r >= 0 && r < N) key = C.vKey(r, c); }
    if (!key) return;
    if (st.res.walls.has(key)) st.res.walls.delete(key); else st.res.walls.add(key);
    drawReview();
  });
  $('#phOverlay', dlg).addEventListener('change', drawReview);
  function redetect() {
    if (!st.rect) return;
    st.res = detectLocal(st.rect, st.N, { robots: $('#phRobots', dlg).checked });
    status('Detectado de nuevo en el navegador (se descartan los cambios a mano).');
    drawReview();
  }
  $('#phRobots', dlg).addEventListener('change', redetect);

  function load(play) {
    const App = window.RRApp; if (!App || !App.loadBoard || !st.res) return;
    const r = st.res;
    const ok = App.loadBoard({
      n: st.N,
      board: { walls: [...r.walls], targets: r.targets, blocked: [...r.blocked], mirrors: r.mirrors },
      robots: r.robots,
      photo: st.rect.toDataURL('image/jpeg', 0.82),
    }, { play });
    if (ok !== false) close();
  }

  dlg.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
    const a = b.dataset.act;
    if (a === 'close') close();
    else if (a === 'repick') { st.src = null; show('pick'); }
    else if (a === 'rotate') { const c = st.corners; st.corners = [c[3], c[0], c[1], c[2]]; st.rect = null; drawCorners(); }
    else if (a === 'toReview') {
      status('Enderezando la foto…', 'busy');
      setTimeout(() => { // deja pintar el aviso antes del cálculo
        if (!prepareRect()) { status('Las esquinas no forman un cuadrilátero válido.', 'err'); return; }
        status('Revisa sobre la foto lo detectado (muros en rosa) y corrige lo que haga falta.');
        show('review');
      }, 20);
    }
    else if (a === 'back') show('corners');
    else if (a === 'local') redetect();
    else if (a === 'loadEdit') load(false);
    else if (a === 'loadPlay') load(true);
  });

  document.addEventListener('click', (e) => { if (e.target.closest('[data-photo-open]')) open(); });

  // Para pruebas desde la consola o Node
  window.RRPhoto = { open, homography, apply, rectify, detectWalls, detectPieces, detectLocal, state: st };
})();
