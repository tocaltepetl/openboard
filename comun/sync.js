#!/usr/bin/env node
'use strict';
// Copia comun/base.css y comun/ui.js dentro de la portada y del index.html de cada juego, entre las marcas
//   /* openboard:comun:inicio */ … /* openboard:comun:fin */
// Una pareja de marcas dentro de <style> recibe base.css; dentro de <script>, ui.js.
// Así cada página sigue siendo un solo archivo que funciona como file://.
//   node comun/sync.js           actualiza las copias
//   node comun/sync.js --check   no escribe; falla si alguna copia difiere
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const START = '/* openboard:comun:inicio */';
const END = '/* openboard:comun:fin */';
const check = process.argv.includes('--check');

const sources = {
  style: { file: 'comun/base.css', closing: '</style' },
  script: { file: 'comun/ui.js', closing: '</script' },
};
for (const k of Object.keys(sources)) {
  const s = sources[k];
  s.text = fs.readFileSync(path.join(ROOT, s.file), 'utf8').replace(/\s+$/, '');
  if (s.text.toLowerCase().includes(s.closing)) fail(s.file + ' no puede contener «' + s.closing + '»');
  if (s.text.includes(START) || s.text.includes(END)) fail(s.file + ' no puede contener las marcas');
  s.block = START + '\n/* Copia de ' + s.file + ': no la edites aquí. Cambia el original y corre `npm run sync` en la raíz. */\n' + s.text + '\n' + END;
}

function fail(msg) { process.stderr.write('sync: ' + msg + '\n'); process.exit(2); }

// ¿La posición i cae dentro de un <style> o de un <script>?
function context(html, i) {
  const before = html.slice(0, i).toLowerCase();
  const st = before.lastIndexOf('<style'), sc = before.lastIndexOf('<script');
  const open = Math.max(st, sc);
  if (open < 0) return null;
  const kind = open === st ? 'style' : 'script';
  if (before.indexOf('</' + kind, open) >= 0) return null;
  return kind;
}

function syncFile(file) {
  const html = fs.readFileSync(file, 'utf8');
  let out = '', pos = 0, blocks = 0;
  for (;;) {
    const a = html.indexOf(START, pos);
    if (a < 0) break;
    const b = html.indexOf(END, a + START.length);
    if (b < 0) throw new Error('falta ' + END + ' después de la línea ' + html.slice(0, a).split('\n').length);
    const next = html.indexOf(START, a + START.length);
    if (next >= 0 && next < b) throw new Error('marcas anidadas en la línea ' + html.slice(0, next).split('\n').length);
    const kind = context(html, a);
    if (!kind) throw new Error('las marcas de la línea ' + html.slice(0, a).split('\n').length + ' no están dentro de <style> ni de <script>');
    out += html.slice(pos, a) + sources[kind].block;
    pos = b + END.length;
    blocks++;
  }
  if (html.indexOf(END, pos) >= 0) throw new Error('sobra un ' + END);
  out += html.slice(pos);
  return { html, out, blocks };
}

// La portada (index.html en la raíz) y el index.html de cada juego.
const pages = (fs.existsSync(path.join(ROOT, 'index.html')) ? ['index.html'] : []).concat(
  fs.readdirSync(ROOT, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('.') && d.name !== 'comun' && d.name !== 'node_modules')
    .map((d) => d.name)
    .filter((g) => fs.existsSync(path.join(ROOT, g, 'index.html')))
    .sort()
    .map((g) => g + '/index.html'));

let bad = 0;
for (const rel of pages) {
  const file = path.join(ROOT, rel);
  let r;
  try { r = syncFile(file); } catch (e) { console.error('ERROR  ' + rel + ': ' + e.message); bad++; continue; }
  if (!r.blocks) { console.log('—      ' + rel + ': sin bloque común (pendiente de migrar)'); continue; }
  if (r.out === r.html) { console.log('OK     ' + rel + ': ' + r.blocks + ' bloque(s) al día'); continue; }
  if (check) { console.error('VIEJO  ' + rel + ': la copia de comun/ difiere; corre `npm run sync`'); bad++; continue; }
  fs.writeFileSync(file, r.out);
  console.log('COPIA  ' + rel + ': ' + r.blocks + ' bloque(s) actualizados');
}
process.exit(bad ? 1 : 0);
