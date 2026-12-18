#!/usr/bin/env node
// JobZone CI integrity checks — zero dependencies, runs in ~1s.
// Catches the class of bugs that shipped silently before: dead i18n keys,
// missing SW cache files, syntax errors, unescaped id interpolation.
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const fails = [];
const fail = m => fails.push(m);

// 1) syntax
const jsFiles = ['sw.js', 'vendor/app.js'];
for (const d of ['functions/api', 'functions/tiles']) {
  if (existsSync(d)) for (const f of readdirSync(d)) if (f.endsWith('.js')) jsFiles.push(d + '/' + f);
}
for (const f of jsFiles) {
  try { execFileSync('node', ['--check', f], { stdio: 'pipe' }); }
  catch (e) { fail(`syntax: ${f} — ${String(e.stderr).split('\n')[0]}`); }
}

const app = readFileSync('vendor/app.js', 'utf8');
const html = readFileSync('index.html', 'utf8');

// 2) i18n keys: every t('x') / data-i18n="x" must exist in the EN dictionary
const dictStart = app.indexOf('const EN = {');
const dict = dictStart >= 0 ? app.slice(dictStart, app.indexOf('function t(key)', dictStart)) : '';
const defined = new Set([...dict.matchAll(/'([A-Za-z0-9_.]+)'\s*:/g)].map(m => m[1]));
const used = new Set([
  ...[...app.matchAll(/\bt\(\s*'([A-Za-z0-9_.]+)'\s*\)/g)].map(m => m[1]),
  ...[...app.matchAll(/t\(\s*'[^']*'\s*\?\s*'([A-Za-z0-9_.]+)'\s*:\s*'([A-Za-z0-9_.]+)'/g)].flatMap(m => [m[1], m[2]]),
  ...[...html.matchAll(/data-i18n(?:-ph)?="([A-Za-z0-9_.]+)"/g)].map(m => m[1]),
]);
for (const k of used) if (!defined.has(k)) fail(`i18n: key '${k}' referenced but not in EN dictionary`);

// 3) SW precache list must exist on disk
const sw = readFileSync('sw.js', 'utf8');
const preBlock = sw.match(/const PRE = \[([\s\S]*?)\]/);
if (!preBlock) fail('sw: PRE list not found');
else for (const p of [...preBlock[1].matchAll(/'\/([^']*)'/g)].map(m => m[1])) {
  const f = p || 'index.html';
  if (!existsSync(f)) fail(`sw: precache file missing: /${p}`);
}

// 4) unescaped external-data interpolation guard (XSS defense in depth)
for (const m of app.matchAll(/\$\{([A-Za-z_$][\w.$]*(?:\.id|\.title|\.company|\.city|\.source))\}/g)) {
  if (!m[0].startsWith('${esc(')) fail(`esc: unescaped interpolation ${m[0]}`);
}

if (fails.length) { console.error('CI CHECK FAILED:\n' + fails.map(f => ' ✗ ' + f).join('\n')); process.exit(1); }
console.log(`CI CHECK PASSED — ${jsFiles.length} files syntax-OK, ${defined.size} i18n keys, ${used.size} referenced, SW PRE + esc guards clean`);
