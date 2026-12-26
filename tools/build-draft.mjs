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

  // 7) блок цен: одна панель-прайс (тарифы слева, допуслуги справа) без дублирующей белой карточки
  const gridStart0 = out.indexOf('<div class="price-grid">');
  if (gridStart0 < 0) throw new Error('price-grid not found');
  const secStart = out.lastIndexOf('<section', gridStart0);
  const secTagEnd = out.indexOf('>', secStart);
  const secTag = out.slice(secStart, secTagEnd + 1);
  if (secTag !== '<section class="section section--soft section--left">') {
    throw new Error('unexpected price section tag: ' + secTag);
  }
  out = out.slice(0, secStart) + '<section class="section section--soft section--left prices">' + out.slice(secTagEnd + 1);

  const noteOld = 'Полноприводные авто и АКПП — только полная погрузка</p>';
  if (!out.includes(noteOld)) throw new Error('crossover note not found');
  out = out.replace(
    noteOld,
    'Полноприводные авто и АКПП — только полная погрузка на платформу, без буксировки на тросе. <a class="price-card__more" href="https://evakuator32-br.ru/uslugi/evakuator-vnedorozhnik/">Подробнее об эвакуации внедорожников →</a></p>',
  );

  const gridStart = out.indexOf('<div class="price-grid">');
  const gridEnd = findMatchingDivEnd(out, gridStart);
  const subStart = out.indexOf('<h3 class="price-sub">', gridEnd);
  const ulStart = subStart >= 0 ? out.indexOf('<ul class="price-extra">', subStart) : -1;
  const ulClose = ulStart >= 0 ? out.indexOf('</ul>', ulStart) : -1;
  if (gridEnd < 0 || subStart < 0 || ulStart < 0 || ulClose < 0) throw new Error('price extras markup not found');
  const ulEnd = ulClose + '</ul>'.length;
  const board =
    '<div class="price-board">' +
    '<div class="price-board__main">' + out.slice(gridStart, gridEnd) + '</div>' +
    '<div class="price-board__extra">' + out.slice(subStart, ulEnd) + '</div>' +
    '</div>';
  out = out.slice(0, gridStart) + board + out.slice(ulEnd);

  const promoStart = out.indexOf('<div class="card card--white" style="padding:22px;margin-top:26px">');
  if (promoStart < 0) throw new Error('promo card not found');
  const promoEnd = findMatchingDivEnd(out, promoStart);
  const promoHtml = out.slice(promoStart, promoEnd);
  if (!promoHtml.includes('Внедорожники и кроссоверы') || !promoHtml.includes('evakuator-vnedorozhnik')) {
    throw new Error('promo card content unexpected');
  }
  out = out.slice(0, promoStart) + out.slice(promoEnd);

  const ctaOld = '<div style="margin-top:26px"> <a class="btn btn--outline btn--lg" href="https://evakuator32-br.ru/ceny/">';
  if (!out.includes(ctaOld)) throw new Error('price CTA wrapper not found');
  out = out.replace(ctaOld, '<div class="price-cta"> <a class="btn btn--outline btn--lg" href="https://evakuator32-br.ru/ceny/">');

  // 8) блок географии: списки районов и городов — строки-ссылки (без inline-стилей)
  const geoAnchor = out.indexOf('bryansk-bezhickij-rajon');
  if (geoAnchor < 0) throw new Error('geo anchor not found');
  const geoSecStart = out.lastIndexOf('<section', geoAnchor);
  const geoOpenEnd = out.indexOf('>', geoSecStart);
  const geoSecTag = out.slice(geoSecStart, geoOpenEnd + 1);
  if (geoSecTag !== '<section class="section section--soft section--left">') {
    throw new Error('unexpected geo section tag: ' + geoSecTag);
  }
  const geoSecEnd = out.indexOf('</section>', geoSecStart) + '</section>'.length;
  let geo = out.slice(geoSecStart, geoSecEnd);
  geo = geo.replace(geoSecTag, '<section class="section section--soft section--left geo">');

  const ulDistricts = '<ul style="list-style:none;padding:0;margin:0;display:grid;gap:8px">';
  const ulCities = '<ul style="list-style:none;padding:0;margin:0;display:grid;gap:8px;columns:2">';
  if (!geo.includes(ulDistricts) || !geo.includes(ulCities)) throw new Error('geo lists markup not found');
  geo = geo.replace(ulDistricts, '<ul class="geo-list">').replace(ulCities, '<ul class="geo-list geo-list--cities">');

  const geoLinkStyle = / style="text-decoration:none;font-weight:600"/g;
  const geoLinks = (geo.match(geoLinkStyle) || []).length;
  if (geoLinks !== 16) throw new Error('unexpected geo links count: ' + geoLinks);
  geo = geo.replace(geoLinkStyle, '');

  const geoCardOld = 'class="card card--white" style="padding:22px"';
  if (geo.split(geoCardOld).length - 1 !== 2) throw new Error('unexpected geo cards count');
  geo = geo.split(geoCardOld).join('class="card card--white geo-card"');

  const geoCtaOld = '<div style="margin-top:26px"> <a class="btn btn--outline btn--lg" href="https://evakuator32-br.ru/evakuator/">';
  if (!geo.includes(geoCtaOld)) throw new Error('geo CTA wrapper not found');
  geo = geo.replace(geoCtaOld, '<div class="geo-cta"> <a class="btn btn--outline btn--lg" href="https://evakuator32-br.ru/evakuator/">');

  out = out.slice(0, geoSecStart) + geo + out.slice(geoSecEnd);

  // 9) меняем местами «Работаем по всему Брянску и области» и «Гарантируем…»;
  //    фон чередуем: гео — белая секция, гарантии — на светлом фоне (как было у гео)
  const guaranteeAnchor = out.indexOf('time-twenty-four-192.webp');
  const geoAnchor2 = out.indexOf('bryansk-bezhickij-rajon');
  if (guaranteeAnchor < 0 || geoAnchor2 < 0) throw new Error('swap anchors not found');
  const gStart = out.lastIndexOf('<section', guaranteeAnchor);
  const gEnd = out.indexOf('</section>', gStart) + '</section>'.length;
  const geoSecStart2 = out.lastIndexOf('<section', geoAnchor2);
  const geoEnd2 = out.indexOf('</section>', geoSecStart2) + '</section>'.length;
  if (!(gStart >= 0 && gEnd > gStart && geoSecStart2 >= gEnd && geoEnd2 > geoSecStart2)) {
    throw new Error('unexpected geo/guarantee order before swap');
  }
  const between = out.slice(gEnd, geoSecStart2);
  if (between.trim() !== '') throw new Error('unexpected content between geo and guarantee sections');
  let gSec = out.slice(gStart, gEnd);
  let geoSec = out.slice(geoSecStart2, geoEnd2);
  const gTag = '<section class="section section--left">';
  const geoTag = '<section class="section section--soft section--left geo">';
  if (!gSec.startsWith(gTag) || !geoSec.startsWith(geoTag)) throw new Error('unexpected tags before swap');
  gSec = gSec.replace(gTag, '<section class="section section--soft section--left guarantees">');
  geoSec = geoSec.replace(geoTag, '<section class="section section--left geo">');
  out = out.slice(0, gStart) + geoSec + between + gSec + out.slice(geoEnd2);

  // 10) «Как мы работаем»: секция получает класс how (маршрут заявки)
  const stepsIdx = out.indexOf('<div class="steps">');
  if (stepsIdx < 0) throw new Error('steps block not found');
  const howSecStart = out.lastIndexOf('<section', stepsIdx);
  const howOpenEnd = out.indexOf('>', howSecStart);
  const howTag = out.slice(howSecStart, howOpenEnd + 1);
  if (howTag !== '<section class="section section--left">') {
    throw new Error('unexpected how section tag: ' + howTag);
  }
  out = out.slice(0, howSecStart) + '<section class="section section--left how">' + out.slice(howOpenEnd + 1);

  // 11) наши CSS — последними в head
  if (!out.includes('</head>')) throw new Error('</head> not found');
  out = out.replace(
    '</head>',
    `  <link rel="stylesheet" href="${BASE}/_astro/hero-mobile.css?v=6">\n  <link rel="stylesheet" href="${BASE}/_astro/prices.css?v=1">\n  <link rel="stylesheet" href="${BASE}/_astro/geo.css?v=2">\n  <link rel="stylesheet" href="${BASE}/_astro/guarantees.css?v=1">\n  <link rel="stylesheet" href="${BASE}/_astro/how.css?v=1">\n  <link rel="stylesheet" href="${BASE}/_astro/reviews.css?v=1">\n  <link rel="stylesheet" href="${BASE}/_astro/cta.css?v=1">\n</head>`,
  );

  out = out.replace('<!DOCTYPE html>', '<!DOCTYPE html>\n<!-- Draft preview of evakuator32-br.ru homepage: mobile hero + prices + geo links overrides. noindex; Metrika and lead sending disabled. -->');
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

  // наши CSS
  fs.mkdirSync(path.join(ROOT, '_astro'), { recursive: true });
  fs.copyFileSync(
    path.join(ROOT, 'src-overrides', 'hero-mobile.css'),
    path.join(ROOT, '_astro', 'hero-mobile.css'),
  );
  fs.copyFileSync(
    path.join(ROOT, 'src-overrides', 'prices.css'),
    path.join(ROOT, '_astro', 'prices.css'),
  );
  fs.copyFileSync(
    path.join(ROOT, 'src-overrides', 'geo.css'),
    path.join(ROOT, '_astro', 'geo.css'),
  );
  fs.copyFileSync(
    path.join(ROOT, 'src-overrides', 'guarantees.css'),
    path.join(ROOT, '_astro', 'guarantees.css'),
  );
  fs.copyFileSync(
    path.join(ROOT, 'src-overrides', 'how.css'),
    path.join(ROOT, '_astro', 'how.css'),
  );
  fs.copyFileSync(
    path.join(ROOT, 'src-overrides', 'reviews.css'),
    path.join(ROOT, '_astro', 'reviews.css'),
  );
  fs.copyFileSync(
    path.join(ROOT, 'src-overrides', 'cta.css'),
    path.join(ROOT, '_astro', 'cta.css'),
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
    hasCssLink: html.includes(`${BASE}/_astro/hero-mobile.css?v=6`),
    hasPricesCssLink: html.includes(`${BASE}/_astro/prices.css?v=1`),
    hasGeoCssLink: html.includes(`${BASE}/_astro/geo.css?v=2`),
    hasGuaranteesCssLink: html.includes(`${BASE}/_astro/guarantees.css?v=1`),
    hasHowCssLink: html.includes(`${BASE}/_astro/how.css?v=1`),
    hasReviewsCssLink: html.includes(`${BASE}/_astro/reviews.css?v=1`),
    hasCtaCssLink: html.includes(`${BASE}/_astro/cta.css?v=1`),
    guaranteesClass: html.includes('<section class="section section--soft section--left guarantees">'),
    howClass: html.includes('<section class="section section--left how">') && html.includes('<div class="steps">'),
    geoList: html.includes('class="geo-list geo-list--cities"') && html.includes('<section class="section section--left geo">'),
    geoInlineRemoved: !html.includes('text-decoration:none;font-weight:600') && !html.includes('columns:2'),
    formGuard: html.includes('черновик — отправка отключена'),
    cssAsset: fs.existsSync(path.join(ROOT, '_astro', 'hero-mobile.css')),
    pricesCssAsset: fs.existsSync(path.join(ROOT, '_astro', 'prices.css')),
    geoCssAsset: fs.existsSync(path.join(ROOT, '_astro', 'geo.css')),
    guaranteesCssAsset: fs.existsSync(path.join(ROOT, '_astro', 'guarantees.css')),
    howCssAsset: fs.existsSync(path.join(ROOT, '_astro', 'how.css')),
    reviewsCssAsset: fs.existsSync(path.join(ROOT, '_astro', 'reviews.css')),
    ctaCssAsset: fs.existsSync(path.join(ROOT, '_astro', 'cta.css')),
  }));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
