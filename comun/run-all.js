#!/usr/bin/env node
'use strict';
// Corre `npm run <script>` en cada carpeta cuyo package.json lo tenga (los juegos y `servicios/`, el
// Worker de /api/*), y falla si alguno falla.
//   node comun/run-all.js test
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const script = process.argv[2];
if (!script) { process.stderr.write('uso: node comun/run-all.js <script>\n'); process.exit(2); }

const games = fs.readdirSync(ROOT, { withFileTypes: true })
  .filter((d) => d.isDirectory() && !d.name.startsWith('.') && d.name !== 'comun' && d.name !== 'node_modules')
  .map((d) => d.name)
  .sort();

const failed = [];
let ran = 0;
for (const g of games) {
  const pkgFile = path.join(ROOT, g, 'package.json');
  if (!fs.existsSync(pkgFile)) continue;
  let pkg;
  try { pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8')); } catch (e) { console.error(g + ': package.json ilegible'); failed.push(g); continue; }
  if (!pkg.scripts || !pkg.scripts[script]) continue;
  console.log('\n=== ' + g + ': npm run ' + script);
  const r = spawnSync('npm', ['run', '--silent', script], { cwd: path.join(ROOT, g), stdio: 'inherit' });
  ran++;
  if (r.status !== 0) failed.push(g);
}
console.log('\n' + (failed.length ? 'FALLÓ en: ' + failed.join(', ') : 'Todo en verde') + ' (' + ran + ' carpeta(s) con «' + script + '»)');
process.exit(failed.length ? 1 : 0);
