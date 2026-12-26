// Сборка трёх превью-вариантов блока «Как мы работаем» на главной:
//   A «Ступенчатый маршрут»     -> how-a/index.html
//   B «Графитовый пульт»        -> how-b/index.html
//   C «Выездной чек-лист»       -> how-c/index.html
// Живой HTML читается с боевого https://evakuator32-br.ru/; тексты, H2, номера
// 01–04 и разметка не меняются — только подключается CSS варианта.
// Черновики: noindex, Метрика и отправка формы отключены, ассеты локальные,
// внутренние ссылки ведут на боевой сайт.
//
// Запуск: node tools/build-how-previews.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = '/evakuator32-br-hero-draft';
const PROD = 'https://evakuator32-br.ru';
const LIVE = PROD + '/';
const UA = { 'user-agent': 'Mozilla/5.0 (how-preview-builder)' };

const VARIANTS = [
  { key: 'a', dir: 'how-a', css: 'how-a.css', label: 'Ступенчатый маршрут' },
  { key: 'b', dir: 'how-b', css: 'how-b.css', label: 'Графитовый пульт' },
  { key: 'c', dir: 'how-c', css: 'how-c.css', label: 'Выездной чек-лист' },
];

function splitUrl(u) {
  const m = u.match(/^([^?#]*)(.*)$/);
  return { pathname: m[1], tail: m[2] };
}

function isAssetPath(p) {
  if (p.startsWith('/_astro/') || p.startsWith('/images/') || p.startsWith('/favicon') || p.startsWith('/apple-touch-icon')) return true;
  if (p === '/manifest.json') return true;
  return /\.(css|js|mjs|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|otf|json|txt)$/i.test(p);
}

function patchHtml(html, cssFile, cssVersion) {
  let out = html;

  // 1) srcset картинок
  out = out.replace(/\bsrcset="([^"]*)"/g, (m, val) => {
    const parts = val.split(',').map((part) => {
      const t = part.trim();
      if (!t) return t;
      const sp = t.search(/\s/);
      const url = sp === -1 ? t : t.slice(0, sp);
      const desc = sp === -1 ? '' : t.slice(sp);
      return url.startsWith('/') && !url.startsWith('//') ? BASE + url + desc : t;
    });
    return `srcset="${parts.join(', ')}"`;
  });

  // 2) href / src / poster
  out = out.replace(/\b(href|src|poster)="([^"]*)"/g, (m, attr, val) => {
    if (!val.startsWith('/') || val.startsWith('//')) return m;
    const { pathname, tail } = splitUrl(val);
    if (attr === 'href') {
      if (pathname === BASE || pathname.startsWith(BASE + '/')) return m;
      if (isAssetPath(pathname) && !pathname.endsWith('.xml')) return `href="${BASE}${val}"`;
      if (pathname === '/') {
        const hash = tail.includes('#') ? tail.slice(tail.indexOf('#')) : '';
        return `href="${BASE}/${hash}"`;
      }
      return `href="${PROD}${val}"`;
    }
    if (isAssetPath(pathname)) return `${attr}="${BASE}${val}"`;
    if (pathname === '/') return `${attr}="${BASE}/${tail}"`;
    return `${attr}="${PROD}${val}"`;
  });

  // 3) noindex
  if (!/<meta name="robots"/.test(out)) throw new Error('robots meta not found');
  out = out.replace(/<meta name="robots" content="[^"]*">/, '<meta name="robots" content="noindex, nofollow">');

  // 4) Метрика отключена
  out = out
    .replace(/<link rel="preconnect" href="https:\/\/mc\.yandex\.ru"\s*\/?>/g, '')
    .replace(/<link rel="dns-prefetch" href="https:\/\/mc\.yandex\.ru"\s*\/?>/g, '')
    .replace(/<noscript>[\s\S]*?mc\.yandex\.ru\/watch[\s\S]*?<\/noscript>/g, '');
  const ymCalls = (out.match(/loadYm\(\);/g) || []).length;
  if (ymCalls !== 1) throw new Error('unexpected loadYm() calls: ' + ymCalls);
  out = out.replace(/loadYm\(\);/g, '/* draft: Metrika disabled */');

  // 5) форма отключена
  const formMarker = '(function(){const ENDPOINT = "/api/lead.php";';
  if (!out.includes(formMarker)) throw new Error('lead form script marker not found');
  out = out.replace(
    formMarker,
    '(function(){window.fetch=function(){return Promise.reject(new Error("черновик — отправка отключена"));};const ENDPOINT = "/api/lead.php";',
  );

  // 6) CSS варианта — последним в head, с версией по хэшу
  if (!out.includes('</head>')) throw new Error('</head> not found');
  out = out.replace('</head>', `  <link rel="stylesheet" href="${BASE}/_astro/${cssFile}?v=${cssVersion}">\n</head>`);

  // Проверки исходного блока «Как мы работаем»
  const howSec = (out.match(/<section class="section section--left how">/g) || []).length;
  if (howSec !== 1) throw new Error('how section count: ' + howSec);
  const steps = (out.match(/<div class="step">/g) || []).length;
  if (steps !== 4) throw new Error('how step count: ' + steps);
  for (const t of ['Звонок', 'Цена и&nbsp;время', 'Выезд', 'Погрузка и&nbsp;доставка']) {
    if (!out.includes(`<div class="feature__t">${t}</div>`)) throw new Error('step title missing: ' + t);
  }
  for (const n of ['01', '02', '03', '04']) {
    if (!out.includes(`<div class="step__n">${n}</div>`)) throw new Error('step number missing: ' + n);
  }
  if (!out.includes('Как&nbsp;мы работаем')) throw new Error('how H2 missing');
  return out;
}

function collectLocalAssets(html) {
  const paths = new Set();
  const add = (u) => {
    if (!u || !u.startsWith(BASE + '/')) return;
    const rel = u.slice(BASE.length).split(/[?#]/)[0];
    if (/\.(css|js|mjs|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|otf|json|txt)$/i.test(rel) || rel.startsWith('/images/')) paths.add(rel);
  };
  for (const m of html.matchAll(/\bsrcset="([^"]*)"/g)) {
    for (const part of m[1].split(',')) {
      const t = part.trim();
      if (t) add(t.split(/\s+/)[0]);
    }
  }
  for (const m of html.matchAll(/\b(?:href|src|poster)="([^"]*)"/g)) add(m[1]);
  return [...paths];
}

const res = await fetch(LIVE + '?t=' + Date.now(), { headers: UA });
if (!res.ok) throw new Error('live fetch failed: ' + res.status);
const liveHtml = await res.text();
console.log('[how] live', Buffer.byteLength(liveHtml), 'bytes sha256', crypto.createHash('sha256').update(liveHtml).digest('hex'));

for (const v of VARIANTS) {
  const srcCss = path.join(ROOT, 'src-overrides', v.css);
  const dstCss = path.join(ROOT, '_astro', v.css);
  fs.mkdirSync(path.dirname(dstCss), { recursive: true });
  fs.copyFileSync(srcCss, dstCss);
  const cssVersion = crypto.createHash('sha256').update(fs.readFileSync(srcCss)).digest('hex').slice(0, 8);

  const html = patchHtml(liveHtml, v.css, cssVersion);
  const dir = path.join(ROOT, v.dir);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), html);

  const checks = {
    bytes: Buffer.byteLength(html),
    sha256: crypto.createHash('sha256').update(html).digest('hex'),
    noindex: html.includes('<meta name="robots" content="noindex, nofollow">'),
    ymDisabled: !html.includes('loadYm();') && html.includes('/* draft: Metrika disabled */'),
    formDisabled: html.includes('черновик — отправка отключена'),
    cssLink: html.includes(`${BASE}/_astro/${v.css}?v=${cssVersion}`),
    basePrefixApplied: !/(?:src|href)="\/(?!evakuator32-br-hero-draft\/)/.test(html),
  };
  const bad = Object.entries(checks).filter(([k, val]) => typeof val === 'boolean' && !val).map(([k]) => k);
  console.log(`[how] ${v.key.toUpperCase()} ${v.dir}/`, JSON.stringify(checks));
  if (bad.length) throw new Error(`${v.dir} failed checks: ${bad.join(', ')}`);

  const assets = collectLocalAssets(html);
  const missing = [];
  for (const p of assets) {
    const abs = path.join(ROOT, decodeURIComponent(p));
    if (!fs.existsSync(abs)) missing.push(p);
  }
  if (missing.length) {
    console.log(`[how] ${v.dir}: missing assets`, missing.length);
    for (const p of missing) {
      const r = await fetch(PROD + p, { headers: UA });
      if (!r.ok) throw new Error(`asset ${p}: HTTP ${r.status}`);
      const buf = Buffer.from(await r.arrayBuffer());
      const dest = path.join(ROOT, decodeURIComponent(p));
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, buf);
      console.log('[how] downloaded', p, buf.length);
    }
  }
}
console.log('[how] done');
