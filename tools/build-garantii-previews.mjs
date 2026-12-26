// Сборка двух превью-вариантов блока «Гарантируем качественное обслуживание
// и безопасность перевозки» на главной:
//   A «Графитовый щит»    -> garantii-a/index.html
//   B «Светлый формуляр»  -> garantii-b/index.html
// Живой HTML читается с боевого https://evakuator32-br.ru/; тексты, H2, иконки
// и разметка не меняются — только подключается отдельный CSS варианта.
// Особенности черновика: noindex, Метрика и отправка формы отключены, пути к
// ассетам ведут в /evakuator32-br-hero-draft/ (GitHub Pages), внутренние ссылки —
// на боевой сайт.
//
// Запуск: node tools/build-garantii-previews.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = '/evakuator32-br-hero-draft';
const PROD = 'https://evakuator32-br.ru';
const LIVE = PROD + '/';
const UA = { 'user-agent': 'Mozilla/5.0 (garantii-preview-builder)' };

const VARIANTS = [
  { key: 'a', dir: 'garantii-a', css: 'garantii-a.css', label: 'Графитовый щит' },
  { key: 'b', dir: 'garantii-b', css: 'garantii-b.css', label: 'Светлый формуляр' },
  { key: 'c', dir: 'garantii-orbit', css: 'garantii-orbit.css', label: 'Орбита', injectOrbit: true },
];

const ORBIT_HTML =
  '<div class="orbit" aria-hidden="true">' +
  '<svg class="orbit__svg" viewBox="0 0 240 240" focusable="false">' +
  '<g class="orbit__spin"><circle class="orbit__ring" cx="120" cy="120" r="94"></circle></g>' +
  '<circle class="orbit__inner" cx="120" cy="120" r="62"></circle>' +
  '<circle class="orbit__node" cx="120" cy="26" r="7"></circle>' +
  '<circle class="orbit__node orbit__node--accent" cx="214" cy="120" r="9"></circle>' +
  '<circle class="orbit__node" cx="120" cy="214" r="7"></circle>' +
  '<circle class="orbit__node" cx="26" cy="120" r="7"></circle>' +
  '<circle class="orbit__pulse" cx="120" cy="120" r="14"></circle>' +
  '<circle class="orbit__core" cx="120" cy="120" r="7"></circle>' +
  '</svg></div>';

function splitUrl(u) {
  const m = u.match(/^([^?#]*)(.*)$/);
  return { pathname: m[1], tail: m[2] };
}

function isAssetPath(p) {
  if (p.startsWith('/_astro/') || p.startsWith('/images/') || p.startsWith('/favicon') || p.startsWith('/apple-touch-icon')) return true;
  if (p === '/manifest.json') return true;
  return /\.(css|js|mjs|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|otf|json|txt)$/i.test(p);
}

function patchHtml(html, cssFile, variant = {}) {
  let out = html;

  // 1) srcset картинок: корневые пути -> BASE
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

  // 3) черновик закрыт от индексации
  if (!/<meta name="robots"/.test(out)) throw new Error('robots meta not found');
  out = out.replace(/<meta name="robots" content="[^"]*">/, '<meta name="robots" content="noindex, nofollow">');

  // 4) Метрика не подключается
  out = out
    .replace(/<link rel="preconnect" href="https:\/\/mc\.yandex\.ru"\s*\/?>/g, '')
    .replace(/<link rel="dns-prefetch" href="https:\/\/mc\.yandex\.ru"\s*\/?>/g, '')
    .replace(/<noscript>[\s\S]*?mc\.yandex\.ru\/watch[\s\S]*?<\/noscript>/g, '');
  const ymCalls = (out.match(/loadYm\(\);/g) || []).length;
  if (ymCalls !== 1) throw new Error('unexpected loadYm() calls: ' + ymCalls);
  out = out.replace(/loadYm\(\);/g, '/* draft: Metrika disabled */');

  // 5) форма не отправляет данные
  const formMarker = '(function(){const ENDPOINT = "/api/lead.php";';
  if (!out.includes(formMarker)) throw new Error('lead form script marker not found');
  out = out.replace(
    formMarker,
    '(function(){window.fetch=function(){return Promise.reject(new Error("черновик — отправка отключена"));};const ENDPOINT = "/api/lead.php";',
  );

  // 6) CSS варианта — последним в head
  if (!out.includes('</head>')) throw new Error('</head> not found');
  out = out.replace('</head>', `  <link rel="stylesheet" href="${BASE}/_astro/${cssFile}">\n</head>`);

  // Проверки структуры блока
  const sec = (out.match(/class="section section--soft section--left guarantees"/g) || []).length;
  if (sec !== 1) throw new Error('guarantees section count: ' + sec);
  const feats = (out.match(/<div class="feature">/g) || []).length;
  if (feats !== 4) throw new Error('guarantees feature count: ' + feats);
  if (!out.includes('Гарантируем качественное обслуживание и&nbsp;безопасность перевозки')) {
    throw new Error('guarantees H2 changed/unexpected');
  }

  // Вариант C: декоративная орбита после H2 (без текста, aria-hidden)
  if (variant.injectOrbit) {
    const secMarker = 'class="section section--soft section--left guarantees"';
    const sIdx = out.indexOf(secMarker);
    if (sIdx < 0) throw new Error('guarantees section marker not found for orbit');
    const h2End = out.indexOf('</h2>', sIdx);
    if (h2End < 0) throw new Error('guarantees H2 end not found for orbit');
    out = out.slice(0, h2End + 5) + ' ' + ORBIT_HTML + out.slice(h2End + 5);
  }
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
console.log('[garantii] live', Buffer.byteLength(liveHtml), 'bytes sha256', crypto.createHash('sha256').update(liveHtml).digest('hex'));

for (const v of VARIANTS) {
  const srcCss = path.join(ROOT, 'src-overrides', v.css);
  const dstCss = path.join(ROOT, '_astro', v.css);
  fs.mkdirSync(path.dirname(dstCss), { recursive: true });
  fs.copyFileSync(srcCss, dstCss);

  const html = patchHtml(liveHtml, v.css, v);
  const dir = path.join(ROOT, v.dir);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), html);

  const checks = {
    bytes: Buffer.byteLength(html),
    sha256: crypto.createHash('sha256').update(html).digest('hex'),
    noindex: html.includes('<meta name="robots" content="noindex, nofollow">'),
    ymDisabled: !html.includes('loadYm();') && html.includes('/* draft: Metrika disabled */'),
    formDisabled: html.includes('черновик — отправка отключена'),
    cssLink: html.includes(`${BASE}/_astro/${v.css}`),
    basePrefixApplied: !/(?:src|href)="\/(?!evakuator32-br-hero-draft\/)/.test(html),
  };
  const bad = Object.entries(checks).filter(([k, val]) => typeof val === 'boolean' && !val).map(([k]) => k);
  console.log(`[garantii] ${v.key.toUpperCase()} ${v.dir}/`, JSON.stringify(checks));
  if (bad.length) throw new Error(`${v.dir} failed checks: ${bad.join(', ')}`);

  // Ассеты, которых нет в черновике, докачиваем с боевого сайта.
  const assets = collectLocalAssets(html);
  const missing = [];
  for (const p of assets) {
    const abs = path.join(ROOT, decodeURIComponent(p));
    if (!fs.existsSync(abs)) missing.push(p);
  }
  if (missing.length) {
    console.log(`[garantii] ${v.dir}: missing assets`, missing.length);
    for (const p of missing) {
      const r = await fetch(PROD + p, { headers: UA });
      if (!r.ok) throw new Error(`asset ${p}: HTTP ${r.status}`);
      const buf = Buffer.from(await r.arrayBuffer());
      const dest = path.join(ROOT, decodeURIComponent(p));
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, buf);
      console.log('[garantii] downloaded', p, buf.length);
    }
  }
}
console.log('[garantii] done');
