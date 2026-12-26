// Проверка превью /evakuator/: node tools/check-evakuator-preview.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = '/evakuator32-br-hero-draft';
const file = path.join(ROOT, 'evakuator-a', 'index.html');
const problems = [];
const item = (cond, msg) => { if (!cond) problems.push(msg); };
if (!fs.existsSync(file)) {
  console.error('evakuator-a/index.html missing');
  process.exit(1);
}
const h = fs.readFileSync(file, 'utf8');
const css = fs.readFileSync(path.join(ROOT, '_astro', 'evakuator.css'), 'utf8');
const main = h.slice(h.indexOf('<main id="main">'), h.indexOf('</main>') + 7);

item(h.includes('<meta name="robots" content="noindex, nofollow">'), 'noindex missing');
item(h.includes('<link rel="canonical" href="https://evakuator32-br.ru/evakuator/">'), 'canonical missing');
item(!/mc\.yandex\.ru|loadYm\s*\(/.test(h), 'Metrika must be disabled in preview');
item((h.match(/<h1\b/g) || []).length === 1, 'expected one H1');
item((h.match(/<h2\b/g) || []).length === 2, 'expected two H2');
item((h.match(/<h3\b/g) || []).length === 16, 'expected 16 H3');
item(/<h2>Районы Брянска<\/h2>/.test(main), 'H2 «Районы Брянска» missing');
item(/<h2>Города Брянской области<\/h2>/.test(main), 'H2 «Города Брянской области» missing');

const links = [...main.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*data-geo="([^"]+)"[^>]*data-label="([^"]+)"/g)];
item(links.length === 16, 'expected 16 geo links, got ' + links.length);
const geo = new Set(links.map((m) => m[2]));
item(geo.size === 13 && geo.has('bryansk'), 'expected 12 city keys + bryansk');
const districts = links.filter((m) => m[2] === 'bryansk');
item(districts.length === 4, 'expected 4 district links');
const cities = links.filter((m) => m[2] !== 'bryansk');
item(cities.length === 12, 'expected 12 city links');

for (const m of links) item(m[1].startsWith('https://evakuator32-br.ru/evakuator/'), 'geo link must go to prod: ' + m[1]);
for (const m of new Set([...h.matchAll(/data-geo-group="([^"]+)"/g)].map((x) => x[1]))) item(geo.has(m), 'map group without list link: ' + m);
for (const m of new Set([...h.matchAll(/data-geo-line="([^"]+)"/g)].map((x) => x[1]))) item(geo.has(m), 'map line without list link: ' + m);
for (const key of geo) {
  if (key === 'bryansk') continue;
  item(h.includes(`data-geo-group="${key}"`), 'map group missing: ' + key);
  item(h.includes(`data-geo-line="${key}"`), 'map line missing: ' + key);
}

item(main.includes('<svg class="geo-map__svg"'), 'map svg missing');
item(main.includes('data-geo-tip'), 'map tooltip missing');
item(main.includes('class="ev-help__grid"') && (main.match(/class="ev-help__block"/g) || []).length === 4, 'expected 4 help blocks');
const plainMain = main.replace(/&nbsp;/g, ' ');
item(plainMain.includes('По Брянску действует фиксированный тариф'), 'help text missing');
item(plainMain.includes('Внутри города — во все четыре района'), 'help text missing 2');
item(h.includes('id="ev-callbar-bar"'), 'mobile callbar missing');
item(h.includes(`<link rel="stylesheet" href="${BASE}/_astro/typography.css?v=1">`), 'typography link missing');
item(h.includes(`<link rel="stylesheet" href="${BASE}/_astro/evakuator.css?v=1">`), 'evakuator css link missing');
item(!h.includes('ludmilakulesova') && !h.includes('evakuator32-br-demo'), 'demo/preview host leaked');
item(css.includes('position: sticky') && css.includes('@media (max-width: 900px)'), 'responsive/sticky map rules missing');

// локальные ассеты
const assets = new Set();
for (const m of h.matchAll(/(?:src|href)="\/evakuator32-br-hero-draft\/([^"?#]+)/g)) assets.add(m[1]);
for (const m of h.matchAll(/srcset="([^"]+)"/g)) for (const part of m[1].split(',')) {
  const p = part.trim().split(/\s+/)[0];
  if (p.startsWith(BASE + '/')) assets.add(p.slice(BASE.length + 1));
}
for (const a of assets) if (!fs.existsSync(path.join(ROOT, a))) problems.push('local asset missing: ' + a);

console.log('[check-evakuator-preview] problems:', problems.length);
if (problems.length) { console.log(problems.slice(0, 30).join('\n')); process.exit(1); }
console.log('[check-evakuator-preview] OK');
