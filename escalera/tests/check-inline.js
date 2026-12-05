'use strict';
// node --check de cada <script> sin src dentro de index.html.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const file = path.join(__dirname, '..', 'index.html');
const html = fs.readFileSync(file, 'utf8');
const re = /<script(\s[^>]*)?>([\s\S]*?)<\/script>/gi;
let m, n = 0, bad = 0;
while ((m = re.exec(html))) {
  const attrs = m[1] || '';
  if (/\bsrc\s*=/.test(attrs) || /type\s*=\s*["'](?!module|text\/javascript)/.test(attrs)) continue;
  n++;
  const line = html.slice(0, m.index).split('\n').length;
  const pad = '\n'.repeat(line - 1); // mantiene el número de línea del HTML
  const tmp = path.join(os.tmpdir(), 'escalera-inline-' + process.pid + '-' + n + '.js');
  fs.writeFileSync(tmp, pad + m[2]);
  try { execFileSync(process.execPath, ['--check', tmp], { stdio: 'pipe' }); }
  catch (e) {
    bad++;
    const msg = String(e.stderr || e.message).replace(new RegExp(tmp.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), 'index.html');
    process.stderr.write('Error en el <script> que empieza en la línea ' + line + ' de index.html:\n' + msg + '\n');
  } finally { fs.unlinkSync(tmp); }
}
if (!n) { process.stderr.write('index.html no tiene <script> internos\n'); process.exit(1); }
if (bad) process.exit(1);
console.log('index.html: ' + n + ' script(s) internos sin errores de sintaxis');
