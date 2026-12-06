// openboard: interacción común (guías, «Sistema visual y de interacción»). Sin dependencias.
// Expone window.OpenBoardUI: tema, «Sin animaciones», sonido, avisos, pantallas, atajos con su
// etiqueta, Esc con una pila de «cerrar/volver» y copiar al portapapeles.
(function (root) {
  'use strict';
  if (!root || !root.document || root.OpenBoardUI) return;
  const doc = root.document;
  const html = doc.documentElement;
  const KEYS = { theme: 'openboard-tema', motion: 'openboard-sin-animaciones', sound: 'openboard-sonido' };
  const THEMES = ['auto', 'light', 'dark'];

  const store = {
    get(k) { try { return root.localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { root.localStorage.setItem(k, v); return true; } catch (e) { return false; } },
    del(k) { try { root.localStorage.removeItem(k); } catch (e) { /* sin almacenamiento */ } },
  };
  const media = (q) => { try { return root.matchMedia ? root.matchMedia(q) : null; } catch (e) { return null; } };
  const onMedia = (m, fn) => { if (!m) return; try { m.addEventListener('change', fn); } catch (e) { try { m.addListener(fn); } catch (e2) { /* navegador viejo */ } } };
  const darkMQ = media('(prefers-color-scheme: dark)');
  const motionMQ = media('(prefers-reduced-motion: reduce)');

  // ------------------------------------------------------------ Cambios de ajustes
  const listeners = [];
  function emit(what) { listeners.slice().forEach((fn) => { try { fn(what); } catch (e) { setTimeout(() => { throw e; }); } }); }

  // ------------------------------------------------------------ Tema
  let theme = THEMES.indexOf(store.get(KEYS.theme)) >= 0 ? store.get(KEYS.theme) : 'auto';
  const scheme = () => (theme === 'dark' || (theme === 'auto' && darkMQ && darkMQ.matches) ? 'dark' : 'light');
  function applyTheme() {
    html.setAttribute('data-theme', theme);
    html.setAttribute('data-scheme', scheme());
  }
  function setTheme(v, opts) {
    if (THEMES.indexOf(v) < 0) v = 'auto';
    theme = v;
    if (!opts || opts.save !== false) store.set(KEYS.theme, v);
    applyTheme();
    emit('theme');
  }
  onMedia(darkMQ, () => { applyTheme(); emit('theme'); });

  // ------------------------------------------------------------ Sin animaciones y sonido
  let noMotion = store.get(KEYS.motion) === '1';
  function applyMotion() { html.classList.toggle('reduce-motion', noMotion); }
  function setNoMotion(on, opts) {
    noMotion = !!on;
    if (!opts || opts.save !== false) store.set(KEYS.motion, noMotion ? '1' : '0');
    applyMotion();
    emit('motion');
  }
  const reducedMotion = () => noMotion || !!(motionMQ && motionMQ.matches);
  onMedia(motionMQ, () => emit('motion'));
  let sound = store.get(KEYS.sound) !== '0';
  function setSound(on, opts) {
    sound = !!on;
    if (!opts || opts.save !== false) store.set(KEYS.sound, sound ? '1' : '0');
    emit('sound');
  }

  // Une un <select> de tema o una casilla a su ajuste, en los dos sentidos.
  function bindTheme(select) {
    if (!select) return;
    select.value = theme;
    select.addEventListener('change', () => setTheme(select.value));
    listeners.push(() => { if (select.value !== theme) select.value = theme; });
  }
  function bindCheck(input, get, set) {
    if (!input) return;
    input.checked = get();
    input.addEventListener('change', () => set(input.checked));
    listeners.push(() => { input.checked = get(); });
  }

  // ------------------------------------------------------------ Avisos breves (nunca alert)
  function toastBox() {
    let box = doc.getElementById('toasts');
    if (!box) { box = doc.createElement('div'); box.id = 'toasts'; doc.body.appendChild(box); }
    if (!box.getAttribute('role')) box.setAttribute('role', 'status');
    if (!box.getAttribute('aria-live')) box.setAttribute('aria-live', 'polite');
    return box;
  }
  function toast(text, opts) {
    opts = opts || {};
    const box = toastBox();
    const t = doc.createElement('div');
    t.className = 'toast' + (opts.warn ? ' warn' : '');
    t.textContent = String(text);
    box.appendChild(t);
    // Hasta 4 a la vez; en celular 2, para no tapar la mesa.
    const max = media('(max-width: 600px)') && media('(max-width: 600px)').matches ? 2 : 4;
    while (box.children.length > max) box.removeChild(box.firstChild);
    setTimeout(() => { if (t.parentNode) t.parentNode.removeChild(t); }, opts.ms || (opts.warn ? 5000 : 3500));
    return t;
  }

  // ------------------------------------------------------------ Pantallas
  let current = null;
  function showScreen(id) {
    let shown = null;
    doc.querySelectorAll('.screen').forEach((s) => { const on = s.id === id; s.hidden = !on; if (on) shown = s; });
    current = id;
    return shown;
  }

  // ------------------------------------------------------------ Esc: pila de «cerrar/volver»
  const escStack = [];
  // Apila fn para la próxima Esc y devuelve con qué quitarla (p. ej. si el diálogo se cerró con un botón).
  // Al pulsar Esc se llama la de arriba y se quita, salvo que devuelva false (diálogo que no se cierra).
  function pushEsc(fn) {
    const entry = { fn };
    escStack.push(entry);
    return () => { const i = escStack.indexOf(entry); if (i >= 0) escStack.splice(i, 1); };
  }
  // Usable: conectado, habilitado, sin [hidden] arriba y dibujado (un display:none por CSS también cuenta).
  const usable = (el) => !!el && el.isConnected && !el.disabled && el.getAttribute('aria-disabled') !== 'true' &&
    !el.closest('[hidden]') && el.getClientRects().length > 0;
  // Un <dialog> modal abierto se cierra solo con Esc (evento cancel); mientras tanto, la pantalla de abajo no reacciona.
  const openDialog = () => doc.querySelector('dialog[open]');
  function escTarget() {
    const scr = current && doc.getElementById(current);
    const b = scr && scr.querySelector('[data-esc]');
    return usable(b) ? b : null;
  }

  // ------------------------------------------------------------ Atajos con su etiqueta visible
  const shortcuts = [];
  function parseKey(spec) {
    const parts = String(spec).split('+');
    const key = parts.pop();
    return { key: key.length === 1 ? key.toLowerCase() : key, shift: parts.indexOf('Shift') >= 0, letter: /^[a-z]$/i.test(key) };
  }
  function keyLabel(spec) {
    const p = parseKey(spec);
    const k = { Escape: 'Esc', Enter: 'Enter', ' ': 'Espacio', ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓' }[p.key] || p.key.toUpperCase();
    return (p.shift ? '⇧' : '') + k;
  }
  // key: 'Z', 'Shift+Z', 'M', '?'. target: botón (se pulsa) o función(evento).
  // opts: screen (id donde vale), when() (condición extra), modal (vale con un diálogo abierto),
  // label (false para no agregar la etiqueta), labelOn (elemento que lleva la etiqueta, si no es target),
  // labelAt ('end' para ponerla al final), underline (subraya la letra en el texto del botón).
  function shortcut(spec, target, opts) {
    opts = opts || {};
    const s = Object.assign({ spec, target }, parseKey(spec), { screen: opts.screen || null, when: opts.when || null, modal: !!opts.modal });
    shortcuts.push(s);
    if (target && target.nodeType === 1) {
      const prev = target.getAttribute('aria-keyshortcuts');
      target.setAttribute('aria-keyshortcuts', prev ? prev + ' ' + spec : spec);
      if (opts.underline && s.letter) {
        for (const n of target.childNodes) {
          if (n.nodeType !== 3) continue;
          const i = n.nodeValue.toLowerCase().indexOf(s.key);
          if (i < 0) continue;
          const rest = n.splitText(i);
          const u = doc.createElement('u');
          u.textContent = rest.nodeValue[0];
          rest.nodeValue = rest.nodeValue.slice(1);
          target.insertBefore(u, rest);
          break;
        }
      }
    }
    const labelEl = opts.labelOn && opts.labelOn.nodeType === 1 ? opts.labelOn : (target && target.nodeType === 1 ? target : null);
    if (labelEl) {
      if (opts.label !== false && !labelEl.querySelector('kbd')) {
        const k = doc.createElement('kbd');
        k.className = 'key';
        k.setAttribute('aria-hidden', 'true');
        k.textContent = keyLabel(spec);
        if (opts.labelAt === 'end') labelEl.appendChild(k); else labelEl.insertBefore(k, labelEl.firstChild);
      }
    }
    return () => { const i = shortcuts.indexOf(s); if (i >= 0) shortcuts.splice(i, 1); };
  }
  const typing = (t) => !!t && (/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName) || t.isContentEditable);
  function matches(s, e) {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (k !== s.key) return false;
    return !s.letter || e.shiftKey === s.shift;
  }
  doc.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.isComposing) return;
    const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (e.key === 'Escape') {
      if (escStack.length) {
        const top = escStack[escStack.length - 1];
        stop();
        if (top.fn(e) !== false) { const i = escStack.indexOf(top); if (i >= 0) escStack.splice(i, 1); }
        return;
      }
      if (openDialog()) return;
      const b = escTarget();
      if (b) { stop(); b.click(); }
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
    for (let i = shortcuts.length - 1; i >= 0; i--) {
      const s = shortcuts[i];
      if (!matches(s, e)) continue;
      if ((escStack.length || openDialog()) && !s.modal) continue;
      if (s.screen && s.screen !== current) continue;
      if (s.when && !s.when()) continue;
      if (typeof s.target === 'function') { stop(); s.target(e); return; }
      if (usable(s.target)) { stop(); s.target.click(); return; }
    }
  });

  // ------------------------------------------------------------ Copiar al portapapeles
  // Devuelve una promesa con true si se copió; si no, el juego muestra el texto para copiarlo a mano.
  function copyText(text) {
    const fallback = () => {
      try {
        const ta = doc.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
        doc.body.appendChild(ta);
        ta.select();
        const ok = doc.execCommand && doc.execCommand('copy');
        ta.remove();
        return !!ok;
      } catch (e) { return false; }
    };
    try {
      if (root.navigator.clipboard && root.navigator.clipboard.writeText) {
        return root.navigator.clipboard.writeText(text).then(() => true, () => fallback());
      }
    } catch (e) { /* sin portapapeles */ }
    return Promise.resolve(fallback());
  }

  applyTheme();
  applyMotion();

  root.OpenBoardUI = {
    version: 1,
    KEYS,
    store,
    theme: () => theme,
    scheme,
    setTheme,
    hasSavedTheme: () => THEMES.indexOf(store.get(KEYS.theme)) >= 0,
    bindTheme,
    reducedMotion,
    noMotion: () => noMotion,
    setNoMotion,
    bindMotion: (input) => bindCheck(input, () => noMotion, setNoMotion),
    sound: () => sound,
    setSound,
    bindSound: (input) => bindCheck(input, () => sound, setSound),
    onChange: (fn) => { listeners.push(fn); },
    toast,
    showScreen,
    screen: () => current,
    pushEsc,
    shortcut,
    keyLabel,
    copyText,
  };

  // ============================================================ Reportar o sugerir (inicio del bloque)
  // Diálogo común «Reportar o sugerir» (TODO.md, sección 1; docs/decisiones.md, «Reportar o sugerir sin
  // cuenta»). Cada página lo configura una vez y lo abre con una llamada:
  //   OpenBoardUI.reportSetup({ game: 'comarca', name: 'Comarca', state: () => enlaceDeLaPartida });
  //   OpenBoardUI.report();                     // o cualquier botón con el atributo data-ob-report
  // Opciones (en reportSetup o en report): game ('comarca', 'rebote', 'escalera' o 'sitio'), name,
  // state() (texto que permite repetir la partida: semilla o enlace de estado), version (si no, la de
  // `.ver` en la página), type ('error', 'idea' o 'regla') y onClose().
  // Envía a POST /api/reporte (servicios/reportes.js) solo en el dominio o en local. Si no se puede
  // (file://, sin clave de Turnstile, error), ofrece «Abrir en GitHub» y «Copiar reporte». Jugar nunca
  // depende de esto.
  const REPORT = {
    host: 'juegos.tocaltepetl.org',
    site: 'https://juegos.tocaltepetl.org',
    repo: 'https://github.com/tocaltepetl/openboard',
    endpoint: '/api/reporte',
    // Clave de sitio de Turnstile (es pública). Vacía hasta crear el widget para juegos.tocaltepetl.org:
    // mientras tanto, en el dominio no hay envío directo y se ofrecen GitHub y copiar.
    sitekey: '',
    maxState: 3000,
  };
  // Los mismos tres tipos que servicios/reportes.js y .github/ISSUE_TEMPLATE (plantilla = etiqueta).
  const REPORT_TYPES = {
    error: { label: 'Algo no funciona', hint: 'Un error, algo se ve mal o se traba', tag: 'algo-no-funciona', title: 'Algo no funciona',
      q1: '¿Qué pasó?', q2: '¿Qué esperabas que pasara?', ph1: 'Por ejemplo: toqué «Tirar» y no pasó nada.' },
    idea: { label: 'Tengo una idea', hint: 'Algo que te gustaría que tuviera', tag: 'tengo-una-idea', title: 'Idea',
      q1: '¿Cuál es tu idea?', q2: '¿Para qué serviría?', ph1: 'Por ejemplo: poder elegir el color de mis fichas.' },
    regla: { label: 'No entendí una regla', hint: 'Algo del juego no queda claro', tag: 'no-entendi-una-regla', title: 'No entendí una regla',
      q1: '¿Qué regla o qué momento no entendiste?', q2: '¿Qué esperabas que pasara?', ph1: 'Por ejemplo: no sé cuándo puedo comerciar.' },
  };
  const REPORT_GAMES = { comarca: 'Comarca', rebote: 'Rebote', escalera: 'Escalera', sitio: 'Portada (todo el sitio)' };
  let reportDefaults = {};
  let rep = null; // { dlg, form, $, opts, tech, widget, sent }

  function reportSetup(opts) { reportDefaults = Object.assign({}, reportDefaults, opts || {}); }

  // ¿Se puede enviar desde aquí? En el dominio, con clave de Turnstile; en local, sin Turnstile
  // (el Worker local no publica). Como file:// o en una vista previa, no.
  function reportMode() {
    const loc = root.location || {};
    if (!/^https?:$/.test(loc.protocol || '')) return { send: false, why: 'Abriste el juego desde un archivo, así que no se puede enviar desde aquí.' };
    if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(loc.hostname)) return { send: true, turnstile: false };
    if (loc.hostname === REPORT.host && REPORT.sitekey) return { send: true, turnstile: true };
    return { send: false, why: 'El envío sin cuenta todavía no está disponible aquí.' };
  }

  // Navegador y sistema en pocas palabras (no la cadena completa del navegador).
  function browserInfo() {
    const ua = (root.navigator && root.navigator.userAgent) || '';
    const m = (re) => { const r = ua.match(re); return r ? r[1] : ''; };
    let browser = 'Otro';
    if (/Firefox\//.test(ua)) browser = 'Firefox ' + m(/Firefox\/(\d+)/);
    else if (/Edg\//.test(ua)) browser = 'Edge ' + m(/Edg\/(\d+)/);
    else if (/OPR\//.test(ua)) browser = 'Opera ' + m(/OPR\/(\d+)/);
    else if (/SamsungBrowser\//.test(ua)) browser = 'Samsung Internet ' + m(/SamsungBrowser\/(\d+)/);
    else if (/Chrom(e|ium)\//.test(ua)) browser = 'Chrome ' + m(/Chrom(?:e|ium)\/(\d+)/);
    else if (/Safari\//.test(ua)) browser = 'Safari ' + m(/Version\/(\d+(?:\.\d+)?)/);
    let os = 'Otro';
    if (/Android/.test(ua)) os = 'Android ' + m(/Android (\d+)/);
    else if (/iPhone|iPad|iPod/.test(ua)) os = 'iOS ' + m(/OS (\d+)_/);
    else if (/CrOS/.test(ua)) os = 'ChromeOS';
    else if (/Windows/.test(ua)) os = 'Windows';
    else if (/Macintosh|Mac OS X/.test(ua)) os = 'macOS';
    else if (/Linux/.test(ua)) os = 'Linux';
    return { browser: browser.trim(), os: os.trim() };
  }

  function reportVersion(o) {
    if (o.version) return String(o.version);
    const v = doc.querySelector('.ver');
    return (v && v.textContent.trim()) || 'dev';
  }

  // Datos técnicos que se mandan, cada uno con su casilla para quitarlo.
  function techData(o) {
    const b = browserInfo();
    const loc = root.location || {};
    const dpr = Math.round((root.devicePixelRatio || 1) * 100) / 100;
    const coarse = media('(pointer: coarse)');
    const list = [
      ['version', 'Versión', reportVersion(o)],
      ['navegador', 'Navegador', b.browser],
      ['sistema', 'Sistema', b.os],
      ['pantalla', 'Pantalla', root.innerWidth + '×' + root.innerHeight + ', densidad ' + dpr + (coarse && coarse.matches ? ', táctil' : '')],
      ['pagina', 'Página', /^https?:$/.test(loc.protocol || '') ? loc.pathname : 'archivo abierto en el navegador'],
    ];
    if (typeof o.state === 'function') {
      let s = '';
      try { s = o.state(); } catch (e) { s = ''; }
      if (s) list.push(['partida', 'Código de la partida', String(s)]);
    }
    return list.map(([k, label, value]) => ({ k, label, value: String(value).slice(0, k === 'partida' ? 20000 : 200) }));
  }

  function buildReportDialog() {
    const dlg = doc.createElement('dialog');
    dlg.className = 'ob-rep';
    dlg.setAttribute('aria-labelledby', 'ob-rep-title');
    dlg.innerHTML =
      '<form class="stack" novalidate>' +
      '<h2 id="ob-rep-title">Reportar o sugerir</h2>' +
      '<p class="muted ob-rep-sobre"></p>' +
      '<fieldset class="ob-rep-tipos"><legend class="sr">¿Qué quieres contarnos?</legend>' +
      Object.keys(REPORT_TYPES).map((k) => '<label class="ob-rep-tipo"><input type="radio" name="tipo" value="' + k + '"><span><b>' +
        REPORT_TYPES[k].label + '</b><small>' + REPORT_TYPES[k].hint + '</small></span></label>').join('') +
      '</fieldset>' +
      '<label class="ob-rep-campo"><span class="ob-rep-q1"></span><textarea name="que_paso" rows="3" maxlength="2000"></textarea></label>' +
      '<label class="ob-rep-campo"><span><span class="ob-rep-q2"></span> <span class="muted">(opcional)</span></span><textarea name="que_esperabas" rows="2" maxlength="2000"></textarea></label>' +
      '<details class="ob-rep-tec" open><summary>Datos técnicos que se envían <span class="muted ob-rep-tec-n"></span></summary>' +
      '<p class="muted">Ayudan a repetir lo que pasó. Nada personal. Quita la palomita de lo que no quieras mandar.</p><div class="ob-rep-tec-list"></div></details>' +
      '<div class="ob-rep-trampa" aria-hidden="true"><label>No llenes este campo <input name="web" tabindex="-1" autocomplete="off"></label></div>' +
      '<div class="ob-rep-ts"></div>' +
      '<p class="muted ob-rep-aviso">Se publica como una issue pública en GitHub: no escribas tu nombre, correo ni otros datos personales. No pedimos correo ni guardamos tu IP.</p>' +
      '<p class="ob-rep-msg" role="status" aria-live="polite"></p>' +
      '<div class="row ob-rep-acciones">' +
      '<button type="submit" class="primary ob-rep-enviar">Enviar</button>' +
      '<a class="ob-rep-gh" target="_blank" rel="noopener">Abrir en GitHub</a>' +
      '<button type="button" class="ob-rep-copiar">Copiar reporte</button>' +
      '<span class="grow"></span>' +
      '<button type="button" class="ob-rep-cerrar" aria-keyshortcuts="Escape"><kbd class="key" aria-hidden="true">Esc</kbd>Cerrar</button>' +
      '</div>' +
      '<textarea class="ob-rep-texto" readonly hidden aria-label="Reporte para copiar"></textarea>' +
      '</form>';
    doc.body.appendChild(dlg);
    const $ = (s) => dlg.querySelector(s);
    const form = $('form');
    // Las teclas de la mesa no deben actuar mientras se escribe aquí. Esc la atiende el propio <dialog>.
    dlg.addEventListener('keydown', (e) => e.stopPropagation());
    dlg.addEventListener('close', () => {
      const cb = rep && rep.opts.onClose;
      if (rep && rep.sent) { form.reset(); rep.sent = false; }
      if (cb) { try { cb(); } catch (e) { setTimeout(() => { throw e; }); } }
    });
    form.addEventListener('change', (e) => {
      if (e.target.name === 'tipo') reportLabels();
      if (e.target.closest('.ob-rep-tec-list')) { reportCount(); reportLinks(); }
    });
    form.addEventListener('input', () => reportLinks());
    form.addEventListener('submit', (e) => { e.preventDefault(); reportSend(); });
    $('.ob-rep-cerrar').addEventListener('click', () => dlg.close());
    $('.ob-rep-gh').addEventListener('click', () => reportLinks()); // con lo último que se escribió
    $('.ob-rep-copiar').addEventListener('click', () => {
      const text = reportText();
      copyText(text).then((ok) => {
        if (ok) { reportMsg('Reporte copiado. Pégalo en un mensaje o en una issue de GitHub.', 'ok'); return; }
        const ta = $('.ob-rep-texto');
        ta.value = text; ta.hidden = false; ta.focus(); ta.select();
        reportMsg('No se pudo copiar solo: el reporte está abajo, selecciónalo y cópialo.', 'bad');
      });
    });
    return { dlg, form, $ };
  }

  const repType = () => { const r = rep.form.querySelector('input[name="tipo"]:checked'); return r ? r.value : 'error'; };
  function reportLabels() {
    const t = REPORT_TYPES[repType()];
    rep.$('.ob-rep-q1').textContent = t.q1;
    rep.$('.ob-rep-q2').textContent = t.q2;
    rep.form.elements.que_paso.placeholder = t.ph1;
    reportLinks();
  }
  function reportCount() {
    const n = rep.form.querySelectorAll('.ob-rep-tec-list input:checked').length;
    rep.$('.ob-rep-tec-n').textContent = '(' + n + ' de ' + rep.tech.length + ')';
  }
  function reportMsg(text, kind, node) {
    const m = rep.$('.ob-rep-msg');
    m.className = 'ob-rep-msg' + (kind ? ' ' + kind : '');
    m.textContent = text || '';
    if (node) m.appendChild(node);
  }
  function chosenTech() {
    const out = {};
    rep.form.querySelectorAll('.ob-rep-tec-list input:checked').forEach((c) => {
      const t = rep.tech[Number(c.value)];
      if (t) out[t.k] = t.value;
    });
    return out;
  }
  function reportFields() {
    const f = rep.form.elements;
    const tipo = repType();
    const game = REPORT_GAMES[rep.opts.game] ? rep.opts.game : 'sitio';
    const name = rep.opts.name || REPORT_GAMES[game];
    const tech = chosenTech();
    const techLines = rep.tech.filter((t) => tech[t.k] !== undefined).map((t) => t.label + ': ' + t.value).join('\n');
    return { tipo, t: REPORT_TYPES[tipo], game, name, que_paso: f.que_paso.value.trim(), que_esperabas: f.que_esperabas.value.trim(), tech, techLines };
  }
  function reportTitle(r) {
    const s = r.que_paso.replace(/\s+/g, ' ').slice(0, 50);
    return r.t.title + ' (' + r.name + ')' + (s ? ': ' + s : '');
  }
  function reportText() {
    const r = reportFields();
    return [reportTitle(r), '', 'Tipo: ' + r.t.label, 'Juego: ' + r.name, '', r.t.q1, r.que_paso || '(sin respuesta)', '',
      r.t.q2, r.que_esperabas || '(sin respuesta)', '', 'Datos técnicos:', r.techLines || '(quitados)'].join('\n');
  }
  // Enlace a una issue nueva con la plantilla del tipo y sus campos ya llenos.
  function reportGithubUrl() {
    const r = reportFields();
    const q = (k, v) => k + '=' + encodeURIComponent(v);
    const parts = [q('template', r.t.tag + '.yml'), q('title', reportTitle(r)), q('juego', r.name),
      q('que-paso', r.que_paso), q('que-esperabas', r.que_esperabas)];
    const labels = q('labels', r.t.tag + (r.game !== 'sitio' ? ',juego:' + r.game : ''));
    let url = REPORT.repo + '/issues/new?' + parts.concat(q('datos', r.techLines), labels).join('&');
    // GitHub no acepta direcciones muy largas: sin el código de la partida, que se puede pegar después.
    if (url.length > 7500) {
      const short = rep.tech.filter((t) => r.tech[t.k] !== undefined && t.k !== 'partida').map((t) => t.label + ': ' + t.value).join('\n');
      url = REPORT.repo + '/issues/new?' + parts.concat(q('datos', short + '\n(El código de la partida era muy largo: pégalo con «Copiar reporte».)'), labels).join('&');
    }
    return url;
  }
  function reportLinks() { if (rep && rep.opts) rep.$('.ob-rep-gh').href = reportGithubUrl(); }

  const REPORT_ERRORS = {
    que_paso: 'Cuéntanos qué pasó (una línea basta).',
    demasiadas: 'Enviaste varios reportes seguidos. Espera un minuto e intenta de nuevo.',
    verificacion: 'No pudimos verificar que eres una persona. Intenta de nuevo.',
    grande: 'El reporte es demasiado largo. Acórtalo o ábrelo en GitHub.',
  };
  function reportUnavailable(text) {
    rep.$('.ob-rep-enviar').hidden = true;
    rep.$('.ob-rep-gh').classList.add('primary');
    reportMsg(text + ' Puedes abrirlo en GitHub (con tu cuenta) o copiarlo para mandarlo por otro lado.', 'info');
  }
  async function reportSend() {
    const r = reportFields();
    if (!r.que_paso) { reportMsg(REPORT_ERRORS.que_paso, 'bad'); rep.form.elements.que_paso.focus(); return; }
    const mode = reportMode();
    if (!mode.send) { reportUnavailable(mode.why); return; }
    let token = '';
    if (mode.turnstile) {
      try { token = rep.widget !== null && root.turnstile ? root.turnstile.getResponse(rep.widget) || '' : ''; } catch (e) { token = ''; }
      if (!token) { reportMsg('Espera a que termine la verificación de abajo e intenta otra vez.', 'bad'); return; }
    }
    const tech = Object.assign({}, r.tech);
    if (tech.partida && tech.partida.length > REPORT.maxState) delete tech.partida;
    const body = { tipo: r.tipo, juego: r.game, que_paso: r.que_paso, que_esperabas: r.que_esperabas, tecnicos: tech,
      web: rep.form.elements.web.value, turnstile: token };
    const btn = rep.$('.ob-rep-enviar');
    btn.disabled = true;
    reportMsg('Enviando…');
    let res = null, d = {};
    try {
      const ctl = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = ctl ? setTimeout(() => ctl.abort(), 15000) : null;
      res = await root.fetch(REPORT.endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: ctl ? ctl.signal : undefined });
      if (timer) clearTimeout(timer);
      d = await res.json().catch(() => ({}));
    } catch (e) { res = null; }
    btn.disabled = false;
    if (res && res.ok && d.publicado && d.url) {
      rep.sent = true;
      btn.hidden = true;
      rep.$('.ob-rep-gh').hidden = true; // ya está publicada: que no se abra otra igual
      const a = doc.createElement('a');
      a.href = d.url; a.target = '_blank'; a.rel = 'noopener';
      a.textContent = 'issue #' + d.issue;
      const span = doc.createElement('span');
      span.append('Gracias. Tu reporte es la ', a, '. Guarda el enlace: ahí verás la respuesta, sin cuenta.');
      reportMsg('', 'ok', span);
      return;
    }
    if (res && res.ok && d.publicado === false) { reportUnavailable('Recibimos el reporte, pero aquí no se publica (pruebas o vista previa).'); return; }
    if (res && res.ok && d.ok) { rep.sent = true; btn.hidden = true; rep.$('.ob-rep-gh').hidden = true; reportMsg('Gracias, recibimos tu reporte.', 'ok'); return; }
    if (mode.turnstile && rep.widget !== null && root.turnstile) { try { root.turnstile.reset(rep.widget); } catch (e) { /* sin widget */ } }
    if (res && REPORT_ERRORS[d.error]) { reportMsg(REPORT_ERRORS[d.error], 'bad'); return; }
    reportMsg('No se pudo enviar. Puedes abrirlo en GitHub (con tu cuenta) o copiarlo para mandarlo por otro lado.', 'bad');
    rep.$('.ob-rep-gh').classList.add('primary');
  }

  // Turnstile: el script de challenges.cloudflare.com se carga solo al abrir este diálogo en el dominio.
  function reportTurnstile() {
    const box = rep.$('.ob-rep-ts');
    const render = () => {
      try {
        if (rep.widget !== null) root.turnstile.reset(rep.widget);
        else rep.widget = root.turnstile.render(box, { sitekey: REPORT.sitekey, language: 'es' });
      } catch (e) { reportUnavailable('No se pudo cargar la verificación antispam.'); }
    };
    if (root.turnstile) { render(); return; }
    if (doc.getElementById('ob-turnstile')) return; // ya se está cargando
    const s = doc.createElement('script');
    s.id = 'ob-turnstile';
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true;
    s.onload = () => { if (root.turnstile) render(); };
    s.onerror = () => { s.remove(); reportUnavailable('No se pudo cargar la verificación antispam.'); };
    doc.head.appendChild(s);
  }

  function report(opts) {
    const o = Object.assign({}, reportDefaults, opts || {});
    if (!rep) rep = Object.assign(buildReportDialog(), { widget: null, sent: false });
    if (rep.dlg.open) return;
    rep.opts = o;
    const name = o.name || REPORT_GAMES[o.game] || REPORT_GAMES.sitio;
    rep.$('.ob-rep-sobre').textContent = 'Sobre: ' + name + '. Sin cuenta y sin correo.';
    const checked = rep.form.querySelector('input[name="tipo"]:checked');
    const type = REPORT_TYPES[o.type] ? o.type : (checked ? checked.value : 'error');
    rep.form.querySelector('input[name="tipo"][value="' + type + '"]').checked = true;
    rep.tech = techData(o);
    const list = rep.$('.ob-rep-tec-list');
    list.textContent = '';
    rep.tech.forEach((t, i) => {
      const lab = doc.createElement('label');
      lab.className = 'check ob-rep-dato';
      const c = doc.createElement('input');
      c.type = 'checkbox'; c.checked = true; c.value = String(i);
      const sp = doc.createElement('span');
      const b = doc.createElement('b'); b.textContent = t.label + ': ';
      const v = doc.createElement('span'); v.className = 'ob-rep-valor'; v.textContent = t.value;
      sp.append(b, v);
      lab.append(c, sp);
      list.appendChild(lab);
    });
    reportCount();
    reportLabels();
    rep.$('.ob-rep-texto').hidden = true;
    rep.$('.ob-rep-gh').classList.remove('primary');
    rep.$('.ob-rep-gh').hidden = false;
    const mode = reportMode();
    rep.$('.ob-rep-enviar').hidden = !mode.send;
    rep.$('.ob-rep-enviar').disabled = false;
    rep.$('.ob-rep-ts').hidden = !mode.turnstile;
    if (mode.send) reportMsg('');
    else reportUnavailable(mode.why);
    try { rep.dlg.showModal(); } catch (e) { rep.dlg.setAttribute('open', ''); }
    if (mode.turnstile) reportTurnstile();
    rep.form.elements.que_paso.focus();
  }

  // Cualquier botón con data-ob-report abre el diálogo (pie del inicio, menú de la partida).
  doc.addEventListener('click', (e) => {
    const b = e.target && e.target.closest && e.target.closest('[data-ob-report]');
    if (b) { e.preventDefault(); report(); }
  });

  Object.assign(root.OpenBoardUI, { report, reportSetup, reportOpen: () => !!(rep && rep.dlg.open) });
  // ============================================================ Reportar o sugerir (fin del bloque)
})(typeof window !== 'undefined' ? window : null);
