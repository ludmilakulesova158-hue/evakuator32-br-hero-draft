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
  { key: 'c', dir: 'garantii-orbit', css: 'garantii-orbit.css', label: 'Орбита — 3 пункта', orbitThree: true },
];

const ORBIT_HTML =
  '<div class="orbit" aria-hidden="true">' +
  '<svg class="orbit__svg" viewBox="0 0 240 240" focusable="false">' +
  '<g class="orbit__spin">' +
  '<circle class="orbit__ring" cx="120" cy="120" r="94"></circle>' +
  '<circle class="orbit__dot" cx="186.47" cy="186.47" r="3"></circle>' +
  '<circle class="orbit__dot" cx="53.53" cy="186.47" r="3"></circle>' +
  '<circle class="orbit__dot" cx="53.53" cy="53.53" r="3"></circle>' +
  '<circle class="orbit__dot" cx="186.47" cy="53.53" r="3"></circle>' +
  '</g>' +
  '<circle class="orbit__inner" cx="120" cy="120" r="62"></circle>' +
  '<circle class="orbit__node" cx="120" cy="26" r="7"></circle>' +
  '<circle class="orbit__node orbit__node--accent" cx="214" cy="120" r="9"></circle>' +
  '<circle class="orbit__node" cx="120" cy="214" r="7"></circle>' +
  '<circle class="orbit__node" cx="26" cy="120" r="7"></circle>' +
  '<circle class="orbit__pulse" cx="120" cy="120" r="14"></circle>' +
  '<circle class="orbit__core" cx="120" cy="120" r="7"></circle>' +
  '</svg></div>';

const ICON_ATTRS = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" focusable="false"';
const ICONS_ORBIT = {
  direct:
    `<svg ${ICON_ATTRS}><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.3 1.8.6 2.6a2 2 0 0 1-.5 2.1L8.1 9.5a16 16 0 0 0 6 6l1.1-1.1a2 2 0 0 1 2.1-.5c.8.3 1.7.5 2.6.6a2 2 0 0 1 1.7 2Z"></path></svg>`,
  pay:
    `<svg ${ICON_ATTRS}><rect x="2.5" y="5" width="19" height="14" rx="2.5"></rect><path d="M2.5 10h19"></path><path d="M6.5 15h4"></path></svg>`,
  weight:
    `<svg ${ICON_ATTRS}><path d="M7 20h10l2-10H5l2 10Z"></path><circle cx="12" cy="6.5" r="3"></circle></svg>`,
};

const ORBIT_FEATURES = [
  {
    icon: ICONS_ORBIT.direct,
    title: 'Без&nbsp;посредников',
    text: 'Работаем напрямую: заявку принимает и&nbsp;выполняет наша служба.',
  },
  {
    icon: ICONS_ORBIT.pay,
    title: 'Удобная оплата',
    text: 'Наличными или&nbsp;банковской картой&nbsp;—&nbsp;как&nbsp;вам удобнее.',
  },
  {
    icon: ICONS_ORBIT.weight,
    title: 'Грузоподъёмность',
    text: 'До&nbsp;3,5 тонн: легковые авто, кроссоверы, микроавтобусы и&nbsp;небольшая спецтехника.',
  },
];

const GUARANTEES_ORBIT_HTML =
  '<section class="section section--soft section--left guarantees"> <div class="container"> ' +
  '<h2 class="section__title">Гарантируем качественное обслуживание и&nbsp;безопасность перевозки</h2> ' +
  ORBIT_HTML +
  ' <div class="grid grid--4"> ' +
  ORBIT_FEATURES.map(
    (f) =>
      `<div class="feature"> <span class="feature__icon" aria-hidden="true">${f.icon}</span> <div class="feature__t">${f.title}</div> <p class="feature__d">${f.text}</p> </div>`,
  ).join(' ') +
  ' </div> </div> </section>';

function splitUrl(u) {
  const m = u.match(/^([^?#]*)(.*)$/);
  return { pathname: m[1], tail: m[2] };
}

function isAssetPath(p) {
  if (p.startsWith('/_astro/') || p.startsWith('/images/') || p.startsWith('/favicon') || p.startsWith('/apple-touch-icon')) return true;
  if (p === '/manifest.json') return true;
  return /\.(css|js|mjs|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|otf|json|txt)$/i.test(p);
}

function patchHtml(html, cssFile, variant = {}, cssVersion = '') {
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

  // 6) CSS варианта — последним в head (query по хэшу CSS, чтобы не залипал кэш)
  if (!out.includes('</head>')) throw new Error('</head> not found');
  const cssQuery = cssVersion ? `?v=${cssVersion}` : '';
  out = out.replace('</head>', `  <link rel="stylesheet" href="${BASE}/_astro/${cssFile}${cssQuery}">\n</head>`);

  // Проверки структуры блока
  const sec = (out.match(/class="section section--soft section--left guarantees"/g) || []).length;
  if (sec !== 1) throw new Error('guarantees section count: ' + sec);
  const feats = (out.match(/<div class="feature">/g) || []).length;
  if (feats !== 4) throw new Error('guarantees feature count: ' + feats);
  if (!out.includes('Гарантируем качественное обслуживание и&nbsp;безопасность перевозки')) {
    throw new Error('guarantees H2 changed/unexpected');
  }

  // Вариант C: новая суть блока (3 пункта + орбита) и убираем «до 3,5 тонн» с первого экрана
  if (variant.orbitThree) {
    // 1) hero: убираем только видимую фразу «до 3,5 тонн» из подзаголовка
    const heroSubMatch = /<div class="hero__sub">[\s\S]*?<\/div>/.exec(out);
    if (!heroSubMatch) throw new Error('hero__sub not found');
    const heroSubOld = heroSubMatch[0];
    const heroPhrase = ' <span class="nb">до&nbsp;3,5</span> тонн';
    if (!heroSubOld.includes(heroPhrase)) throw new Error('hero capacity phrase not found');
    const heroSubNew = heroSubOld.replace(heroPhrase, '');
    out = out.replace(heroSubOld, () => heroSubNew);

    // 2) блок гарантий: 3 новых пункта, H2 и орбита
    const sStart = out.indexOf('<section class="section section--soft section--left guarantees">');
    if (sStart < 0) throw new Error('guarantees section start not found for orbit');
    const sEnd = out.indexOf('</section>', sStart) + '</section>'.length;
    if (sEnd <= sStart) throw new Error('guarantees section end not found for orbit');
    out = out.slice(0, sStart) + GUARANTEES_ORBIT_HTML + out.slice(sEnd);

    const newFeats = (out.match(/<div class="feature">/g) || []).length;
    if (newFeats !== 3) throw new Error('orbit feature count: ' + newFeats);
    if (!out.includes('Без&nbsp;посредников') || !out.includes('Удобная оплата') || !out.includes('Грузоподъёмность')) {
      throw new Error('orbit feature titles missing');
    }
    if (!out.includes('<div class="orbit" aria-hidden="true">')) throw new Error('orbit svg missing');
    if (out.includes('до&nbsp;3,5</span> тонн')) throw new Error('hero capacity phrase still present');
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
  const cssVersion = crypto.createHash('sha256').update(fs.readFileSync(srcCss)).digest('hex').slice(0, 8);

  const html = patchHtml(liveHtml, v.css, v, cssVersion);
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
