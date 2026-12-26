// Сборка превью новой страницы /evakuator/ (черновик evakuator-a/index.html).
// Запуск: node tools/build-evakuator-preview.mjs
// Берёт живую /evakuator/ (контент, шапку, подвал, меню, cookie) и карту из
// src-overrides/evakuator-map.html + CSS/JS, собирает страницу для сравнения.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = '/evakuator32-br-hero-draft';
const PROD = 'https://evakuator32-br.ru';
const LIVE = 'https://evakuator32-br.ru/evakuator/';
const PHONE_TEL = '+79679705350';

const decode = (s) => s
  .replace(/&nbsp;/g, ' ')
  .replace(/&mdash;/g, '—')
  .replace(/&ndash;/g, '–')
  .replace(/&laquo;/g, '«')
  .replace(/&raquo;/g, '»')
  .replace(/&quot;/g, '"')
  .replace(/&#39;/g, "'")
  .replace(/&hellip;/g, '…')
  .replace(/&amp;/g, '&');
const norm = (s) => decode(String(s).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const escHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (s) => escHtml(s).replace(/"/g, '&quot;');

// Типографика: короткие слова и тире — к следующему слову неразрывным пробелом.
const SHORT = ['в', 'на', 'с', 'к', 'у', 'о', 'об', 'от', 'до', 'по', 'из', 'за', 'для', 'при', 'про', 'через', 'без', 'между', 'над', 'под', 'перед', 'около', 'после', 'кроме', 'и', 'или', 'а', 'но', 'не', 'что', 'как'];
function nbRaw(s) {
  let out = s.replace(new RegExp(`(^|[\\s(«"—])(${SHORT.join('|')})\\s+`, 'giu'), (m, pre, w) => pre + w + '\u00a0');
  out = out.replace(/—\s+/g, '—\u00a0');
  return out;
}
const txt = (s) => escHtml(nbRaw(escHtml(s))).replace(/\u00a0/g, '&nbsp;');

// Иконки
const svgIcon = (body) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const ICONS = {
  phone: svgIcon('<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.3 1.8.6 2.6a2 2 0 0 1-.5 2.1L8.1 9.5a16 16 0 0 0 6 6l1.1-1.1a2 2 0 0 1 2.1-.5c.8.3 1.7.5 2.6.6a2 2 0 0 1 1.7 2Z"/>'),
  arrow: svgIcon('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  arrowDown: svgIcon('<path d="M12 5v14M6 13l6 6 6-6"/>'),
};

// ---------- живой HTML /evakuator/ ----------
const res = await fetch(LIVE + '?t=' + Date.now(), { headers: { 'user-agent': 'Mozilla/5.0 (evakuator-preview-builder)' } });
if (!res.ok) throw new Error('live fetch failed: ' + res.status);
const liveHtml = await res.text();
if (!liveHtml.includes('class="card"') || liveHtml.includes('class="geo-map"')) throw new Error('live /evakuator/ is not the expected source version');

const liveTitle = norm(/<title>([\s\S]*?)<\/title>/.exec(liveHtml)?.[1] || '');
const liveDesc = decode(/<meta name="description" content="([^"]*)"/.exec(liveHtml)?.[1] || '');
const liveH1 = norm(/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(liveHtml)?.[1] || '');
const liveLead = norm(/<p class="muted" style="max-width:760px">([\s\S]*?)<\/p>/.exec(liveHtml)?.[1] || '');
if (!liveTitle || !liveDesc || !liveH1 || !liveLead) throw new Error('live head/h1/lead parse failed');

const mainStart = liveHtml.indexOf('<main id="main">');
const mainEnd = liveHtml.indexOf('</main>', mainStart) + 7;
if (mainStart < 0 || mainEnd < 7) throw new Error('live main not found');
const liveMain = liveHtml.slice(mainStart, mainEnd);

// 16 ссылок: первые 4 — районы, следующие 12 — города
const cards = [];
const cardRe = /<a class="card" href="([^"]+)"[^>]*>\s*<h3[^>]*>([\s\S]*?)<\/h3>\s*<p class="muted"[^>]*>([\s\S]*?)<\/p>/g;
let cm;
while ((cm = cardRe.exec(liveMain))) {
  cards.push({ href: cm[1], slug: cm[1].split('/').filter(Boolean).pop(), title: norm(cm[2]), meta: norm(cm[3]) });
}
if (cards.length !== 16) throw new Error('expected 16 geo links, got ' + cards.length);
const districts = cards.slice(0, 4);
const cities = cards.slice(4);
const CITY_LABELS = {
  klintsy: 'Клинцы', dyatkovo: 'Дятьково', novozybkov: 'Новозыбков', karachev: 'Карачев',
  zhukovka: 'Жуковка', unecha: 'Унеча', trubchevsk: 'Трубчевск', pochep: 'Почеп',
  starodub: 'Стародуб', sevsk: 'Севск', vygonichi: 'Выгоничи', zhiryatino: 'Жирятино',
};
for (const d of districts) if (d.slug.startsWith('bryansk-') === false) throw new Error('unexpected district slug: ' + d.slug);
for (const c of cities) if (!CITY_LABELS[c.slug]) throw new Error('unknown city slug: ' + c.slug);

// 4 текстовых блока .tip
function findDivEnd(html, start) {
  const re = /<\/?div\b[^>]*>/gi;
  re.lastIndex = start;
  let depth = 0, m;
  while ((m = re.exec(html))) {
    depth += m[0].startsWith('</') ? -1 : 1;
    if (depth === 0) return m.index + m[0].length;
  }
  throw new Error('div end not found');
}
const tips = [];
{
  let idx = 0;
  while (true) {
    const s = liveMain.indexOf('<div class="tip">', idx);
    if (s < 0) break;
    const e = findDivEnd(liveMain, s);
    const block = liveMain.slice(s, e);
    const title = norm(/<div class="feature__t">([\s\S]*?)<\/div>/.exec(block)?.[1] || '');
    const paras = [...block.matchAll(/<p class="feature__d"[^>]*>([\s\S]*?)<\/p>/g)].map((m) => norm(m[1]));
    tips.push({ title, paras });
    idx = e;
  }
}
if (tips.length !== 4 || tips.some((t) => !t.title || !t.paras.length)) throw new Error('expected 4 tip blocks, got ' + tips.length);

const crumbJsonLd = /<script type="application\/ld\+json">[\s\S]*?<\/script>/.exec(liveMain)?.[0];
if (!crumbJsonLd || !crumbJsonLd.includes('BreadcrumbList')) throw new Error('BreadcrumbList JSON-LD not found in live main');

// ---------- оболочка (шапка, подвал, меню, cookie) ----------
const headerHtml = /<header class="topbar">[\s\S]*?<\/header>/.exec(liveHtml)?.[0];
const footerHtml = /<footer class="footer">[\s\S]*?<\/footer>/.exec(liveHtml)?.[0];
const mmenuStart = liveHtml.indexOf('<div class="mmenu"');
const cookieStart = liveHtml.indexOf('<div class="cookie"');
if (!headerHtml || !footerHtml || mmenuStart < 0 || cookieStart < 0) throw new Error('shell parse failed');
const mmenuHtml = liveHtml.slice(mmenuStart, findDivEnd(liveHtml, mmenuStart));
const cookieHtml = liveHtml.slice(cookieStart, findDivEnd(liveHtml, cookieStart));
function extractScript(html, needle) {
  const i = html.indexOf(needle);
  if (i < 0) throw new Error('script not found: ' + needle);
  const s = html.lastIndexOf('<script', i);
  const e = html.indexOf('</script>', i) + 9;
  return html.slice(s, e);
}
const menuScript = extractScript(liveHtml, "getElementById('burger')");
function scopeShell(html) {
  let out = html;
  out = out.replace(/\b(src|href)="(\/(?:images|favicon|apple-touch-icon|manifest|_astro)[^"]*)"/g, (m, a, p) => `${a}="${BASE}${p}"`);
  out = out.replace(/(srcset)="([^"]*)"/g, (m, a, v) => `${a}="${v.replace(/(^|,\s*)\/(images\/[^\s,]+)/g, (x, pre, p) => `${pre}${BASE}/${p}`)}"`);
  out = out.replace(/\bhref="(\/(?!evakuator32-br-hero-draft\/)[^"]*)"/g, (m, p) => `href="${PROD}${p}"`);
  return out;
}
const header = scopeShell(headerHtml);
const footer = scopeShell(footerHtml);
const mmenu = scopeShell(mmenuHtml);
const cookie = scopeShell(cookieHtml);
const cookieScript = `<script>(function(){var KEY='cookie-consent';var b=document.getElementById('cookie-banner');var btn=document.getElementById('cookie-accept');function show(){if(b)b.style.display='flex';document.body.classList.add('cookie-open');}function hide(){if(b)b.style.display='none';document.body.classList.remove('cookie-open');}var hidden=false;try{hidden=!!localStorage.getItem(KEY);}catch(e){}if(!hidden)show();if(btn)btn.addEventListener('click',function(){try{localStorage.setItem(KEY,'acknowledged');}catch(e){}hide();});})();</script>`;
const baseCssFile = fs.readdirSync(path.join(ROOT, '_astro')).find((f) => /^BaseLayout\..*\.css$/.test(f));
if (!baseCssFile) throw new Error('BaseLayout css not found');

// ---------- карта из демо ----------
const mapCanvas = fs.readFileSync(path.join(ROOT, 'src-overrides', 'evakuator-map.html'), 'utf8').trim();
const mapScript = fs.readFileSync(path.join(ROOT, 'src-overrides', 'evakuator-map.js'), 'utf8').trim();

// ---------- разметка ----------
const crumbs = `<nav class="crumbs ev-crumbs" aria-label="Хлебные крошки">
        <a href="${PROD}/">Главная</a>
        <span class="crumbs__sep" aria-hidden="true">/</span>
        <span class="crumbs__cur" aria-current="page">Районы и города</span>
      </nav>`;

const districtItems = districts.map((d) => `              <li>
                <a href="${PROD}${d.href}" data-geo="bryansk" data-label="Брянск">
                  <span class="geo-map__text">
                    <h3>${txt(d.title)}</h3>
                    <span class="geo-map__meta">${txt(d.meta)}</span>
                  </span>
                  ${ICONS.arrow}
                </a>
              </li>`).join('\n');

const cityItems = cities.map((c) => `              <li>
                <a href="${PROD}${c.href}" data-geo="${escAttr(c.slug)}" data-label="${escAttr(CITY_LABELS[c.slug])}">
                  <span class="geo-map__text">
                    <h3>${txt(c.title)}</h3>
                    <span class="geo-map__meta">${txt(c.meta)}</span>
                  </span>
                  ${ICONS.arrow}
                </a>
              </li>`).join('\n');

const helpBlocks = tips.map((t) => `          <div class="ev-help__block">
            <p class="ev-help__title">${txt(t.title)}</p>
${t.paras.map((p) => `            <p>${txt(p)}</p>`).join('\n')}
          </div>`).join('\n');

const callbar = `<div class="ev-callbar" id="ev-callbar-bar" aria-hidden="true">
    <div class="ev-callbar__txt"><strong>Круглосуточно</strong><span>${txt('Подача 15–20 минут')}</span></div>
    <a class="btn btn--primary ev-callbar__btn" href="tel:${PHONE_TEL}">${ICONS.phone} Позвонить</a>
  </div>`;

const callbarScript = `<script>
  (function () {
    var bar = document.getElementById('ev-callbar-bar');
    if (!bar) return;
    function state() {
      var show = window.scrollY > 420;
      bar.classList.toggle('is-visible', show);
      bar.setAttribute('aria-hidden', show ? 'false' : 'true');
    }
    window.addEventListener('scroll', state, { passive: true });
    state();
  })();
</script>`;

const html = `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escHtml(liveTitle)}</title>
<meta name="description" content="${escAttr(liveDesc)}">
<meta name="robots" content="noindex, nofollow">
<link rel="canonical" href="${PROD}/evakuator/">
<meta name="theme-color" content="#14171a">
<link rel="shortcut icon" href="${BASE}/favicon.ico?v=2">
<link rel="icon" type="image/png" sizes="32x32" href="${BASE}/favicon-32.png?v=2">
<link rel="icon" type="image/png" sizes="192x192" href="${BASE}/favicon-192.png?v=2">
<link rel="apple-touch-icon" sizes="180x180" href="${BASE}/apple-touch-icon.png?v=2">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="preload" as="style" href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap" media="print" onload="this.media='all'">
<noscript><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap"></noscript>
<link rel="stylesheet" href="${BASE}/_astro/${baseCssFile}">
<link rel="stylesheet" href="${BASE}/_astro/mobile-header.css?v=1">
<link rel="stylesheet" href="${BASE}/_astro/typography.css?v=1">
<link rel="stylesheet" href="${BASE}/_astro/evakuator.css?v=1">
</head>
<body data-phone="+7 967 970 53 50">
  <a class="skip-link" href="#main">К содержанию</a>
  ${header}
<main id="main">
  <section class="ev-hero">
    <div class="ev-hero__bg" aria-hidden="true">
      <picture>
        <source type="image/webp" srcset="${BASE}/images/opt/hero-v2-800.webp 800w, ${BASE}/images/opt/hero-v2-1200.webp 1200w" sizes="100vw">
        <img src="${BASE}/images/hero-v2.jpg" alt="" width="1920" height="1280" fetchpriority="high" decoding="async">
      </picture>
    </div>
    <div class="ev-hero__scrim" aria-hidden="true"></div>
    <div class="container">
      ${crumbs}
      ${crumbJsonLd}
      <div class="ev-hero__content">
        <h1>${txt(liveH1)}</h1>
        <p class="ev-hero__lead">${txt(liveLead)}</p>
        <div class="ev-hero__actions">
          <a class="btn btn--primary btn--lg ev-btn" href="tel:${PHONE_TEL}">${ICONS.phone} Позвонить сейчас</a>
          <a class="btn btn--lg ev-btn ev-btn--ghost" href="#geo">Районы и города ${ICONS.arrowDown}</a>
        </div>
      </div>
    </div>
  </section>

  <section class="ev-map-section" id="geo">
    <div class="container">
      <div class="geo-map">
        ${mapCanvas}
        <div class="geo-map__lists">
          <div class="geo-map__col">
            <h2>Районы Брянска</h2>
            <ul class="geo-map__list">
${districtItems}
            </ul>
          </div>
          <div class="geo-map__col">
            <h2>Города Брянской области</h2>
            <ul class="geo-map__list geo-map__list--cities">
${cityItems}
            </ul>
          </div>
        </div>
      </div>
    </div>
  </section>

  <section class="ev-help">
    <div class="container">
      <div class="ev-help__grid">
${helpBlocks}
      </div>
    </div>
  </section>

  <section class="ev-cta">
    <div class="container ev-cta__row">
      <p class="ev-cta__title">Нужен эвакуатор прямо сейчас?</p>
      <a class="btn btn--primary btn--lg ev-btn ev-cta__btn" href="tel:${PHONE_TEL}">${ICONS.phone} Позвонить сейчас</a>
    </div>
  </section>
</main>
${footer}
  ${mmenu}
  ${cookie}
  ${menuScript}
  ${cookieScript}
  ${callbar}
  <script>
${mapScript}
  </script>
  ${callbarScript}
</body>
</html>
`;

fs.mkdirSync(path.join(ROOT, 'evakuator-a'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'evakuator-a', 'index.html'), html);
fs.copyFileSync(path.join(ROOT, 'src-overrides', 'evakuator.css'), path.join(ROOT, '_astro', 'evakuator.css'));
console.log(JSON.stringify({
  bytes: Buffer.byteLength(html),
  districts: districts.length,
  cities: cities.length,
  tips: tips.length,
  mapCanvasBytes: Buffer.byteLength(mapCanvas),
  cssBytes: fs.statSync(path.join(ROOT, '_astro', 'evakuator.css')).size,
}));
