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
})(typeof window !== 'undefined' ? window : null);
