// Сборка черновика главной evakuator32-br.ru для GitHub Pages.
// Скачивает текущую боевую главную и её ассеты, переписывает корневые пути
// под подкаталог GitHub Pages (/evakuator32-br-hero-draft), добавляет
// мобильный CSS-оверлей hero-mobile.css и отключает на черновике Метрику,
// отправку формы и индексацию. Боевой сайт не изменяется.
import fs from 'node:fs';
import path from 'node:path';

const PROD = 'https://evakuator32-br.ru';
const BASE = '/evakuator32-br-hero-draft';
const ROOT = path.resolve(import.meta.dirname, '..');
const UA = { 'user-agent': 'Mozilla/5.0 (draft-preview-builder)' };

const KEEP = new Set(['tools', 'src-overrides', 'README.md', '.git', '.gitignore']);

function resetRoot() {
  for (const e of fs.readdirSync(ROOT)) {
    if (KEEP.has(e)) continue;
    fs.rmSync(path.join(ROOT, e), { recursive: true, force: true });
  }
}

async function fetchOk(url) {
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`);
  return r;
}

function splitUrl(u) {
  const m = u.match(/^([^?#]*)(.*)$/);
  return { pathname: m[1], tail: m[2] };
}

function isAssetPath(p) {
  if (p.startsWith('/_astro/') || p.startsWith('/images/') || p.startsWith('/favicon') || p.startsWith('/apple-touch-icon')) return true;
  if (p === '/manifest.json') return true;
  return /\.(css|js|mjs|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|otf|json|txt)$/i.test(p);
}

function collectAssetsFromHtml(html) {
  const out = new Set();
  const add = (u) => {
    if (!u.startsWith('/') || u.startsWith('//')) return;
    const { pathname } = splitUrl(u);
    if (isAssetPath(pathname) && !pathname.endsWith('.xml')) out.add(pathname);
  };
  for (const m of html.matchAll(/\bsrcset="([^"]*)"/g)) {
    for (const part of m[1].split(',')) {
      const t = part.trim();
      if (t) add(t.split(/\s+/)[0]);
    }
  }
  for (const m of html.matchAll(/\b(?:href|src|poster)="([^"]*)"/g)) add(m[1]);
  return [...out];
}

const seen = new Map();
async function downloadAsset(u, extra) {
  const { pathname } = splitUrl(u);
  if (seen.has(pathname)) return seen.get(pathname);
  const p = (async () => {
    const res = await fetchOk(PROD + pathname);
    const buf = Buffer.from(await res.arrayBuffer());
    const dest = path.join(ROOT, decodeURIComponent(pathname));
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, buf);
    if (/\.css$/i.test(pathname)) {
      const css = buf.toString('utf8');
      const refs = [];
      for (const m of css.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g)) {
        const ref = m[2].trim();
        if (ref.startsWith('/') && !ref.startsWith('//')) refs.push(splitUrl(ref).pathname);
      }
      if (refs.length) await pool([...new Set(refs)], (r) => downloadAsset(r));
    }
    return buf.length;
  })();
  seen.set(pathname, p);
  return p;
}

async function pool(items, worker, limit = 8) {
  let i = 0;
  const results = [];
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      results[idx] = await worker(items[idx], idx);
    }
  });
  await Promise.all(runners);
  return results;
}

function patchManifest(v) {
  if (typeof v === 'string') return v.startsWith('/') && !v.startsWith('//') ? BASE + v : v;
  if (Array.isArray(v)) return v.map(patchManifest);
  if (v && typeof v === 'object') {
    for (const k of Object.keys(v)) v[k] = patchManifest(v[k]);
    return v;
  }
  return v;
}

function findMatchingDivEnd(html, startIdx) {
  const re = /<\/?div\b[^>]*>/g;
  re.lastIndex = startIdx;
  let depth = 0;
  let m;
  while ((m = re.exec(html))) {
    if (m[0].startsWith('</')) {
      depth--;
      if (depth === 0) return m.index + m[0].length;
    } else {
      depth++;
    }
  }
  throw new Error('matching </div> not found');
}

function patchHtml(html) {
  let out = html;

  // 1) srcset (картинки): префиксуем корневые пути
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
        return `href="${hash || BASE + '/'}"`;
      }
      return `href="${PROD}${val}"`;
    }
    if (isAssetPath(pathname)) return `${attr}="${BASE}${val}"`;
    if (pathname === '/') return `${attr}="${BASE}/${tail}"`;
    return `${attr}="${PROD}${val}"`;
  });

  // 3) черновик: закрываем от индексации
  if (!/<meta name="robots"/.test(out)) throw new Error('robots meta not found');
  out = out.replace(/<meta name="robots" content="[^"]*">/, '<meta name="robots" content="noindex, nofollow">');

  // 4) Метрика не подключается: убираем preconnect, пиксель и вызов loadYm()
  out = out
    .replace(/<link rel="preconnect" href="https:\/\/mc\.yandex\.ru"\s*\/?>/g, '')
    .replace(/<link rel="dns-prefetch" href="https:\/\/mc\.yandex\.ru"\s*\/?>/g, '')
    .replace(/<noscript>[\s\S]*?mc\.yandex\.ru\/watch[\s\S]*?<\/noscript>/g, '');
  const ymCalls = (out.match(/loadYm\(\);/g) || []).length;
  if (ymCalls !== 1) throw new Error('unexpected loadYm() calls: ' + ymCalls);
  out = out.replace(/loadYm\(\);/g, '/* draft: Metrika disabled */');

  // 5) форма: не отправляем на боевой /api/lead.php, показываем честное сообщение
  const formMarker = '(function(){const ENDPOINT = "/api/lead.php";';
  if (!out.includes(formMarker)) throw new Error('lead form script marker not found');
  out = out.replace(
    formMarker,
    '(function(){window.fetch=function(){return Promise.reject(new Error("черновик — отправка отключена"));};const ENDPOINT = "/api/lead.php";',
  );

  // 6) декоративный слой затемнения для мобильного hero (на десктопе скрыт CSS)
  const heroStart = out.indexOf('<section class="hero">');
  const bgStart = heroStart >= 0 ? out.indexOf('<div class="hero__bg">', heroStart) : -1;
  if (bgStart < 0) throw new Error('hero__bg not found');
  const bgEnd = findMatchingDivEnd(out, bgStart);
  out = out.slice(0, bgEnd) + '<div class="hero-scrim-m" aria-hidden="true"></div>' + out.slice(bgEnd);

  // 7) наш мобильный CSS — последним в head
  if (!out.includes('</head>')) throw new Error('</head> not found');
  out = out.replace(
    '</head>',
    `  <link rel="stylesheet" href="${BASE}/_astro/hero-mobile.css?v=4">\n</head>`,
  );

  out = out.replace('<!DOCTYPE html>', '<!DOCTYPE html>\n<!-- Draft preview of evakuator32-br.ru homepage: mobile hero override only. noindex; Metrika and lead sending disabled. -->');
  return out;
}

const NOT_FOUND = `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Черновик главной — Эвакуатор 24/7</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:#f4f5f7;font-family:Manrope,system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;color:#14171a}.box{max-width:440px;background:#fff;border:1px solid #e5e8ec;border-radius:18px;padding:28px 26px}.h{font-size:24px;font-weight:800;line-height:1.2;margin:0 0 10px}.p{font-size:16px;line-height:1.5;margin:0 0 18px;color:#3d454e}.a{display:inline-flex;align-items:center;min-height:48px;padding:12px 22px;border-radius:999px;background:#e11d2e;color:#fff;font-weight:700;text-decoration:none}</style>
</head>
<body><main class="box"><h1 class="h">Страница не найдена</h1><p class="p">Это черновик только главной страницы. Откройте главную черновика.</p><a class="a" href="${BASE}/">На главную черновика</a></main></body>
</html>
`;

async function main() {
  resetRoot();
  console.log('[draft] fetching production homepage...');
  const htmlRaw = await (await fetchOk(PROD + '/?t=' + Date.now())).text();
  fs.writeFileSync(path.join(ROOT, '.prod-home-snapshot.html'), htmlRaw);

  const assets = collectAssetsFromHtml(htmlRaw);
  console.log('[draft] assets referenced:', assets.length);
  await pool(assets, (a) => downloadAsset(a), 8);

  // manifest.json: докачиваем иконки/шорткаты и префиксуем пути под подкаталог
  const manifestPath = path.join(ROOT, 'manifest.json');
  if (fs.existsSync(manifestPath)) {
    const m = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const mIconRefs = (m.icons || []).map((ic) => splitUrl(String(ic.src || '')).pathname).filter(Boolean);
    for (const r of new Set(mIconRefs)) {
      if (r.startsWith('/') && !fs.existsSync(path.join(ROOT, decodeURIComponent(r)))) await downloadAsset(r);
    }
    // шорткаты PWA ведут на главную черновика (внутренних страниц в черновике нет)
    for (const s of m.shortcuts || []) s.url = '/';
    fs.writeFileSync(manifestPath, JSON.stringify(patchManifest(m), null, 2) + '\n');
  }

  const html = patchHtml(htmlRaw);
  fs.writeFileSync(path.join(ROOT, 'index.html'), html);

  // наш мобильный CSS
  fs.mkdirSync(path.join(ROOT, '_astro'), { recursive: true });
  fs.copyFileSync(
    path.join(ROOT, 'src-overrides', 'hero-mobile.css'),
    path.join(ROOT, '_astro', 'hero-mobile.css'),
  );

  fs.writeFileSync(path.join(ROOT, '.nojekyll'), '');
  fs.writeFileSync(path.join(ROOT, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
  fs.writeFileSync(path.join(ROOT, '404.html'), NOT_FOUND);
  fs.rmSync(path.join(ROOT, '.prod-home-snapshot.html'), { force: true });

  // Отчёт
  const files = [];
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name === '.git' || e.name === 'tools' || e.name === 'src-overrides' || e.name === 'README.md') continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else files.push(path.relative(ROOT, p).replace(/\\/g, '/'));
    }
  })(ROOT);
  console.log('[draft] files written:', files.length);
  console.log('[draft] index.html bytes:', Buffer.byteLength(html));
  console.log('[draft] checks:', JSON.stringify({
    base: BASE,
    noindex: html.includes('<meta name="robots" content="noindex, nofollow">'),
    metrikaCallDisabled: html.includes('/* draft: Metrika disabled */'),
    hasCssLink: html.includes(`${BASE}/_astro/hero-mobile.css?v=4`),
    formGuard: html.includes('черновик — отправка отключена'),
    cssAsset: fs.existsSync(path.join(ROOT, '_astro', 'hero-mobile.css')),
  }));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
