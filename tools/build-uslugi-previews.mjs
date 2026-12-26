// Сборка двух превью-вариантов страницы /uslugi/ для сравнения:
//   A «Диспетчерская»           -> uslugi-a/index.html
//   C «Подбор за 30 секунд»     -> uslugi-c/index.html
// Запуск: node tools/build-uslugi-previews.mjs
// Живой HTML /uslugi/ читается с боевого сайта; тексты услуг и подсказок не меняются.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = '/evakuator32-br-hero-draft';
const PROD = 'https://evakuator32-br.ru';
const LIVE = 'https://evakuator32-br.ru/uslugi/';
const PHONE_TEL = '+79679705350';

// ---------- утилиты ----------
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

const SHORT = new Set(['в', 'на', 'с', 'к', 'у', 'о', 'об', 'от', 'до', 'по', 'из', 'за', 'для', 'при', 'про', 'через', 'без', 'между', 'над', 'под', 'перед', 'около', 'после', 'кроме', 'и', 'или', 'а', 'но', 'не', 'что', 'как']);
// Привязка коротких слов и тире к следующему слову неразрывным пробелом.
function nb(escaped) {
  return escaped
    .replace(/(^|[\s(«"—])([A-Za-zА-Яа-яЁё]+) /g, (m, pre, w) => pre + w + (SHORT.has(w.toLowerCase()) ? '&nbsp;' : ' '))
    .replace(/ — /g, '&nbsp;— ');
}
const txt = (s) => nb(escHtml(s));

// ---------- загрузка живого /uslugi/ ----------
const res = await fetch(LIVE + '?t=' + Date.now(), { headers: { 'user-agent': 'Mozilla/5.0 (uslugi-preview-builder)' } });
if (!res.ok) throw new Error('live fetch failed: ' + res.status);
const liveHtml = await res.text();

const liveTitle = norm(/<title>([\s\S]*?)<\/title>/.exec(liveHtml)?.[1] || '');
const liveDesc = norm(/<meta name="description" content="([^"]*)"/.exec(liveHtml)?.[1] || '').replace(/&#([0-9]+);/g, (_, n) => String.fromCharCode(Number(n)));
const liveH1 = norm(/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(liveHtml)?.[1] || '');
const liveLead = norm(/<p class="muted" style="max-width:760px">([\s\S]*?)<\/p>/.exec(liveHtml)?.[1] || '');
if (!liveTitle || !liveDesc || !liveH1 || !liveLead) throw new Error('live head/h1/lead parse failed');

// 14 услуг — порядок, href, названия и описания как на боевой странице
const services = [];
const serviceRe = /<a class="card" href="([^"]+)"[^>]*>\s*<h2[^>]*>([\s\S]*?)<\/h2>\s*<p class="muted"[^>]*>([\s\S]*?)<\/p>/g;
let sm;
while ((sm = serviceRe.exec(liveHtml))) {
  const href = sm[1];
  services.push({
    href,
    url: PROD + href,
    slug: href.split('/').filter(Boolean).pop(),
    title: norm(sm[2]),
    desc: norm(sm[3]),
  });
}
if (services.length !== 14) throw new Error('expected 14 services, got ' + services.length);
const bySlug = Object.fromEntries(services.map((s) => [s.slug, s]));

// Подсказки — дословно с боевой страницы
const TIPS = [
  {
    title: 'Как выбрать услугу',
    paras: [
      'Если не уверены, какая услуга нужна, — просто опишите ситуацию диспетчеру. Он определит, достаточно ли стандартной эвакуации или потребуется работа лебёдкой, подкатные тележки или специальные крепления.',
      'Большинство заявок в Брянске закрывают эвакуаторы с платформой и лебёдкой: они подходят для легковых, кроссоверов и микроавтобусов. Для техники, грузов и сельхозтехники подбирается отдельный способ погрузки с учётом массы и габаритов. Цену называем до выезда — она не меняется на месте.',
    ],
  },
  {
    title: 'Что влияет на выбор способа эвакуации',
    paras: [
      'Ключевых параметров три: масса транспорта, состояние ходовой части и место, где стоит машина. Если колёса вращаются и руль работает, подойдёт стандартная погрузка по аппарелям.',
      'Если колесо заблокировано, руль не поворачивается или машина села днищем на препятствие, потребуется лебёдка, а иногда и подкатные тележки. Автомобили с автоматической коробкой и полным приводом перевозим только целиком на платформе — буксировка таких машин на тросе запрещена производителями.',
      'Платформа рассчитана на транспорт массой до 3,5 тонн и длиной до 5 метров, поэтому перед заказом уточните параметры техники. Если сомневаетесь в способе погрузки — опишите ситуацию диспетчеру, он подберёт вариант.',
    ],
  },
];
// Контроль: тексты услуг и подсказок действительно есть на боевой странице
const liveNorm = norm(liveHtml);
for (const s of services) {
  if (!liveNorm.includes(s.title)) throw new Error('title not found in live: ' + s.title);
  if (!liveNorm.includes(s.desc)) throw new Error('desc not found in live: ' + s.desc);
}
for (const t of TIPS) {
  if (!liveNorm.includes(t.title)) throw new Error('tip not found in live: ' + t.title);
  for (const p of t.paras) if (!liveNorm.includes(p)) throw new Error('tip paragraph not found in live: ' + p.slice(0, 60));
}

// ---------- иконки (24×24, stroke) ----------
const icon = (body) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const ICONS = {
  phone: icon('<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.3 1.8.6 2.6a2 2 0 0 1-.5 2.1L8.1 9.5a16 16 0 0 0 6 6l1.1-1.1a2 2 0 0 1 2.1-.5c.8.3 1.7.5 2.6.6a2 2 0 0 1 1.7 2Z"/>'),
  check: icon('<path d="M20 6 9 17l-5-5"/>'),
  arrow: icon('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  close: icon('<path d="M6 6l12 12M18 6 6 18"/>'),
  arrowDown: icon('<path d="M12 5v14M6 13l6 6 6-6"/>'),
  arrowLeft: icon('<path d="M19 12H5M11 6l-6 6 6 6"/>'),
  crash: icon('<path d="M4 15.5V13l1.8-4.2A2 2 0 0 1 7.6 7.5h8.8a2 2 0 0 1 1.8 1.3L20 13v2.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 15.5Z"/><path d="M4 13h16"/><path d="M7.5 17.5v1M16.5 17.5v1"/><path d="m12 2 .3 2M15.5 3.2l-.8 1.6M8.5 3.2l.8 1.6"/>'),
  ditch: icon('<path d="M2 6h20"/><path d="m5 6 4 13h6l4-13"/><path d="M12 9v5M9.5 12l2.5 2.5 2.5-2.5"/>'),
  wheel: icon('<circle cx="10.5" cy="12" r="6"/><circle cx="10.5" cy="12" r="2"/><path d="M10.5 6v4M6.2 15.5l2.9-1.9M14.8 15.5l-2.9-1.9"/><rect x="16.5" y="12.5" width="4.5" height="4" rx="1"/><path d="M17.8 12.5v-1.1a1.45 1.45 0 0 1 2.9 0v1.1"/>'),
  wrench: icon('<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L4 17l3 3 5.3-5.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4 2.6-2.6Z"/>'),
  low: icon('<path d="M3 16h18"/><path d="M4 13h16l-1.7-3.4a2 2 0 0 0-1.8-1.1H7.5a2 2 0 0 0-1.8 1.1L4 13Z"/><circle cx="7.5" cy="15" r="1.2"/><circle cx="16.5" cy="15" r="1.2"/><path d="M12 3v4M10 5l2 2 2-2"/>'),
  curb: icon('<path d="M3 19h18"/><path d="M4 15h6v4"/><path d="M10 15V9h3l4 6h3"/><circle cx="18.5" cy="17" r="1.5"/>'),
  moto: icon('<circle cx="5.5" cy="16.5" r="2.8"/><circle cx="18.5" cy="16.5" r="2.8"/><path d="M8.3 16.5h4.7l3-5.5h-4l-2.2-2.5H7"/><path d="m12 10.5-2-3"/><path d="M18.5 13.2V10h2"/>'),
  hook: icon('<path d="M5 5h8a4 4 0 0 1 4 4v5"/><path d="M17 14a3 3 0 1 0 3 3"/><circle cx="6.5" cy="5" r="2"/>'),
  tech: icon('<path d="M3 16V9h11v7"/><path d="M14 11h4l3 3v2h-3"/><circle cx="7" cy="17" r="2"/><circle cx="18" cy="17" r="2"/><path d="M9 17h7"/><path d="M6 6h5"/>'),
  tractor: icon('<circle cx="7" cy="16" r="3.5"/><circle cx="18" cy="17" r="2.2"/><path d="M10 16V8h5l2 5h3"/><path d="M10 10H6"/><path d="M15 8V5h3"/>'),
  truck: icon('<path d="M3 16V8h11v8"/><path d="M14 11h4l3 3v2h-3"/><circle cx="7" cy="17" r="2"/><circle cx="18" cy="17" r="2"/><path d="M9 17h7"/>'),
  route: icon('<path d="M7 21 10 3M17 21 14 3"/><path d="M12 7v2M12 12v2M12 17v2"/>'),
  parking: icon('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M9.5 17V7h3.5a3 3 0 0 1 0 6h-3.5"/>'),
  suv: icon('<path d="M3 16v-4l2-4.5h11l3 4.5 2 .5V16h-2"/><path d="M4 12h16"/><circle cx="8" cy="16.5" r="1.8"/><circle cx="17" cy="16.5" r="1.8"/>'),
};
const SERVICE_ICON = {
  'evakuator-s-lebedkoj': 'hook',
  'evakuator-posle-dtp': 'crash',
  'izvlechenie-iz-kyuveta': 'ditch',
  's-blokirovannymi-kolesami': 'wheel',
  's-nerabochej-transmissiej': 'wrench',
  'nizkij-klirens': 'low',
  's-bordyura-yamy': 'curb',
  'mototehnika': 'moto',
  'spetstehnika-3-5t': 'tech',
  'selhoztehnika': 'tractor',
  'gruzy-do-3-5t': 'truck',
  'mezhgorod': 'route',
  'evakuaciya-s-parkinga': 'parking',
  'evakuator-vnedorozhnik': 'suv',
};

// ---------- оболочка страницы (шапка, подвал, меню, cookie) ----------
function findDivEnd(html, start) {
  const re = /<\/?div\b[^>]*>/gi;
  re.lastIndex = start;
  let depth = 0, m;
  while ((m = re.exec(html))) {
    depth += m[0].startsWith('</') ? -1 : 1;
    if (depth === 0) return m.index + m[0].length;
  }
  throw new Error('div end not found at ' + start);
}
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
  // ассеты — в базу черновика
  out = out.replace(/\b(src|href)="(\/(?:images|favicon|apple-touch-icon|manifest|_astro)[^"]*)"/g, (m, a, p) => `${a}="${BASE}${p}"`);
  out = out.replace(/(srcset)="([^"]*)"/g, (m, a, v) => `${a}="${v.replace(/(^|,\s*)\/(images\/[^\s,]+)/g, (x, pre, p) => `${pre}${BASE}/${p}`)}"`);
  // внутренние ссылки — на боевой сайт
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

function pageHead({ variantCss, typography = false }) {
  return `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escHtml(liveTitle)}</title>
<meta name="description" content="${escAttr(liveDesc)}">
<meta name="robots" content="noindex, nofollow">
<link rel="canonical" href="${PROD}/uslugi/">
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
<link rel="stylesheet" href="${BASE}/_astro/${variantCss}?v=1">
${typography ? `<link rel="stylesheet" href="${BASE}/_astro/typography.css?v=1">\n` : ''}</head>`;
}

const crumbs = (darkClass) => `<nav class="crumbs ${darkClass}" aria-label="Хлебные крошки">
        <a href="${PROD}/">Главная</a>
        <span class="crumbs__sep" aria-hidden="true">/</span>
        <span class="crumbs__cur" aria-current="page">Услуги</span>
      </nav>`;

const facts = (cls) => [
  'Круглосуточно 24/7',
  'Подача 15–20 минут',
  'До 3,5 тонн',
  'Цена до выезда',
].map((f) => `<li>${ICONS.check}<span>${txt(f)}</span></li>`).join('\n          ');

const callbar = (cls) => `<div class="${cls}" id="${cls}-bar" aria-hidden="true">
    <div class="${cls}__txt"><strong>Круглосуточно</strong><span>${txt('Подача 15–20 минут')}</span></div>
    <a class="btn btn--primary ${cls}__btn" href="tel:${PHONE_TEL}">${ICONS.phone} Позвонить</a>
  </div>`;

const phoneBtn = (extraClass) => `<a class="btn btn--primary btn--lg ${extraClass}" href="tel:${PHONE_TEL}">${ICONS.phone} Позвонить сейчас</a>`;

// ---------- ВАРИАНТ A: «Диспетчерская» ----------
const A_SITUATIONS = [
  { key: 'dtp', label: 'После ДТП', icon: 'crash', slugs: ['evakuator-posle-dtp', 'evakuator-s-lebedkoj'] },
  { key: 'kyuvet', label: 'Съехала в кювет или канаву', icon: 'ditch', slugs: ['izvlechenie-iz-kyuveta'] },
  { key: 'kolesa', label: 'Заблокированы колёса', icon: 'wheel', slugs: ['s-blokirovannymi-kolesami'] },
  { key: 'trans', label: 'Не едет: коробка или руль', icon: 'wrench', slugs: ['s-nerabochej-transmissiej'] },
  { key: 'low', label: 'Низкая машина, бордюр или яма', icon: 'low', slugs: ['nizkij-klirens', 's-bordyura-yamy'] },
  { key: 'moto', label: 'Мотоцикл или квадроцикл', icon: 'moto', slugs: ['mototehnika'] },
  { key: 'tech', label: 'Спецтехника, сельхоз или груз', icon: 'truck', slugs: ['spetstehnika-3-5t', 'selhoztehnika', 'gruzy-do-3-5t'] },
  { key: 'suv', label: 'Кроссовер или внедорожник', icon: 'suv', slugs: ['evakuator-vnedorozhnik'] },
  { key: 'far', label: 'Межгород или парковка', icon: 'route', slugs: ['mezhgorod', 'evakuaciya-s-parkinga'] },
];
const A_GROUPS = [
  { title: 'Аварийные ситуации', slugs: ['evakuator-posle-dtp', 'izvlechenie-iz-kyuveta', 's-blokirovannymi-kolesami', 's-bordyura-yamy'] },
  { title: 'Сложная погрузка', slugs: ['s-nerabochej-transmissiej', 'nizkij-klirens', 'evakuator-vnedorozhnik'] },
  { title: 'Мото, спецтехника и грузы', slugs: ['mototehnika', 'spetstehnika-3-5t', 'selhoztehnika', 'gruzy-do-3-5t'] },
  { title: 'Дальние поездки и парковка', slugs: ['mezhgorod', 'evakuaciya-s-parkinga'] },
];
// Проверка полноты: каждая из 14 услуг ровно один раз в каталоге A
{
  const featured = 'evakuator-s-lebedkoj';
  const all = [featured, ...A_GROUPS.flatMap((g) => g.slugs)];
  if (all.length !== 14 || new Set(all).size !== 14 || !all.every((s) => bySlug[s])) throw new Error('catalog A coverage failed');
  const filt = A_SITUATIONS.flatMap((s) => s.slugs);
  if (![...new Set(filt)].every((s) => bySlug[s])) throw new Error('situation filter references unknown slug');
}

const featured = bySlug['evakuator-s-lebedkoj'];
const groupsHtml = A_GROUPS.map((g) => `
        <div class="ua-group" data-group="${escAttr(g.title)}">
          <div class="ua-group__head">
            <p class="ua-group__title">${txt(g.title)}</p>
            <span class="ua-group__count">${g.slugs.length} ${g.slugs.length === 1 ? 'услуга' : g.slugs.length < 5 ? 'услуги' : 'услуг'}</span>
          </div>
          <div class="ua-svc-grid">
${g.slugs.map((slug) => {
  const s = bySlug[slug];
  return `            <a class="ua-svc" href="${s.url}" data-service="${s.slug}">
              <span class="ua-svc__ico">${ICONS[SERVICE_ICON[s.slug]]}</span>
              <span class="ua-svc__body">
                <h2>${txt(s.title)}</h2>
                <span class="ua-svc__desc">${txt(s.desc)}</span>
              </span>
              <span class="ua-svc__arrow">${ICONS.arrow}</span>
            </a>`;
}).join('\n')}
          </div>
        </div>`).join('');

const situationsHtml = A_SITUATIONS.map((s) => `        <button class="ua-sit" type="button" data-filter="${s.key}" aria-pressed="false" aria-controls="katalog">
          <span class="ua-sit__ico">${ICONS[s.icon]}</span>
          <span class="ua-sit__label">${txt(s.label)}</span>
          <span class="ua-sit__arrow">${ICONS.arrow}</span>
        </button>`).join('\n');

const tipsHtmlA = TIPS.map((t, i) => `          <div class="ua-tip">
            <p class="ua-tip__title">${txt(t.title)}</p>
${i === 1 ? `            <div class="ua-params" aria-hidden="true"><span>Масса</span><span>Ходовая часть</span><span>Место</span></div>
` : ''}${t.paras.map((p) => `            <p>${txt(p)}</p>`).join('\n')}
          </div>`).join('\n');

const filterMapJson = JSON.stringify(Object.fromEntries(A_SITUATIONS.map((s) => [s.key, s.slugs])));
const filterLabelsJson = JSON.stringify(Object.fromEntries(A_SITUATIONS.map((s) => [s.key, txt(s.label).replace(/&nbsp;/g, '\u00a0')])));

const htmlA = `${pageHead({ variantCss: 'uslugi-a.css', typography: true })}
<body data-phone="+7 967 970 53 50">
  <a class="skip-link" href="#main">К содержанию</a>
  ${header}
<main id="main">
  <section class="ua-hero">
    <div class="ua-hero__bg" aria-hidden="true">
      <picture>
        <source type="image/webp" srcset="${BASE}/images/opt/hero-v2-800.webp 800w, ${BASE}/images/opt/hero-v2-1200.webp 1200w" sizes="100vw">
        <img src="${BASE}/images/hero-v2.jpg" alt="" width="1920" height="1280" fetchpriority="high" decoding="async">
      </picture>
    </div>
    <div class="ua-hero__scrim" aria-hidden="true"></div>
    <div class="container">
      ${crumbs('ua-crumbs')}
      <div class="ua-hero__content">
        <h1>${txt(liveH1)}</h1>
        <p class="ua-hero__lead">${txt(liveLead)}</p>
        <ul class="ua-facts" aria-label="Коротко о службе">
          ${facts('ua')}
        </ul>
        <div class="ua-hero__actions">
          ${phoneBtn('ua-btn')}
          <a class="btn btn--lg ua-btn ua-btn--ghost" href="#situations">Подобрать по ситуации ${ICONS.arrowDown}</a>
        </div>
      </div>
    </div>
  </section>

  <section class="ua-situations" id="situations">
    <div class="container">
      <div class="ua-head">
        <p class="ua-title">Что случилось с&nbsp;машиной?</p>
        <p class="ua-sub">${txt('Выберите ситуацию — покажем подходящие услуги. Если сомневаетесь, позвоните: диспетчер подберёт вариант.')}</p>
      </div>
      <div class="ua-sit-grid" role="group" aria-label="Что случилось с машиной">
${situationsHtml}
      </div>
      <p class="ua-sit-note">${txt('Не уверены, какая услуга нужна?')} <a href="tel:${PHONE_TEL}">${txt('Позвоните диспетчеру')}</a> — ${txt('он подберёт вариант.')}</p>
    </div>
  </section>

  <section class="ua-catalog" id="katalog">
    <div class="container">
      <div class="ua-cat-head">
        <p class="ua-title ua-title--sm" id="katalog-title" tabindex="-1">Все услуги эвакуатора</p>
        <div class="ua-cat-meta">
          <p class="ua-status" id="ua-status" aria-live="polite">14 услуг</p>
          <button class="ua-filter-chip" type="button" id="ua-filter-chip" hidden aria-label="Показать все услуги">
            <span id="ua-filter-label"></span>${ICONS.close}
          </button>
        </div>
      </div>

      <a class="ua-feature" href="${featured.url}" data-service="${featured.slug}">
        <span class="ua-feature__media">
          <picture>
            <source type="image/webp" srcset="${BASE}/images/uslugi/opt/evakuaciya-iz-kyuveta-400.webp 400w, ${BASE}/images/uslugi/opt/evakuaciya-iz-kyuveta-800.webp 800w" sizes="(max-width: 820px) 100vw, 520px">
            <img src="${BASE}/images/uslugi/evakuaciya-iz-kyuveta.jpg" alt="Эвакуатор с лебёдкой вытягивает автомобиль из кювета" width="1100" height="825" loading="lazy" decoding="async">
          </picture>
        </span>
        <span class="ua-feature__body">
          <h2>${txt(featured.title)}</h2>
          <span class="ua-feature__desc">${txt(featured.desc)}</span>
          <span class="ua-link">Подробнее ${ICONS.arrow}</span>
        </span>
      </a>

      <div class="ua-groups" id="ua-groups">
${groupsHtml}
      </div>
    </div>
  </section>

  <section class="ua-help">
    <div class="container">
      <p class="ua-title ua-title--sm">Как выбрать способ эвакуации</p>
      <div class="ua-help__grid">
${tipsHtmlA}
      </div>
    </div>
  </section>

  <section class="ua-cta">
    <div class="container ua-cta__row">
      <div>
        <p class="ua-cta__title">Нужен эвакуатор прямо сейчас?</p>
        <p class="ua-cta__text">${txt('Работаем круглосуточно по Брянску и области. Опишите ситуацию диспетчеру — он подберёт вариант.')}</p>
      </div>
      ${phoneBtn('ua-btn')}
    </div>
  </section>
</main>
${footer}
  ${mmenu}
  ${cookie}
  ${menuScript}
  ${cookieScript}
  ${callbar('ua-callbar')}
  <script>
  (function () {
    var MAP = ${filterMapJson};
    var LABELS = ${filterLabelsJson};
    var TOTAL = 14;
    var tiles = Array.prototype.slice.call(document.querySelectorAll('.ua-sit'));
    var cards = Array.prototype.slice.call(document.querySelectorAll('[data-service]'));
    var groups = Array.prototype.slice.call(document.querySelectorAll('.ua-group'));
    var status = document.getElementById('ua-status');
    var chip = document.getElementById('ua-filter-chip');
    var chipLabel = document.getElementById('ua-filter-label');
    var katalog = document.getElementById('katalog');
    var katalogTitle = document.getElementById('katalog-title');
    var active = null;

    function apply(key) {
      active = key;
      var slugs = key ? MAP[key] : null;
      tiles.forEach(function (t) {
        var on = t.getAttribute('data-filter') === key;
        t.classList.toggle('is-active', on);
        t.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      cards.forEach(function (c) {
        var show = !slugs || slugs.indexOf(c.getAttribute('data-service')) !== -1;
        c.hidden = !show;
      });
      groups.forEach(function (g) {
        var visible = Array.prototype.slice.call(g.querySelectorAll('.ua-svc')).filter(function (c) { return !c.hidden; });
        Array.prototype.slice.call(g.querySelectorAll('.ua-svc--wide')).forEach(function (c) { c.classList.remove('ua-svc--wide'); });
        if (visible.length % 2 === 1) visible[visible.length - 1].classList.add('ua-svc--wide');
        g.hidden = visible.length === 0;
      });
      if (slugs) {
        status.textContent = 'Найдено ' + slugs.length + ' из ' + TOTAL + ' услуг';
        chipLabel.textContent = LABELS[key] || '';
        chip.setAttribute('aria-label', 'Сбросить фильтр: ' + (LABELS[key] || '') + '. Показать все услуги');
        chip.hidden = false;
        katalog.setAttribute('data-filtered', '1');
      } else {
        status.textContent = TOTAL + ' услуг';
        chip.hidden = true;
        chip.removeAttribute('aria-label');
        chipLabel.textContent = '';
        katalog.removeAttribute('data-filtered');
      }
    }

    tiles.forEach(function (t) {
      t.addEventListener('click', function () {
        var key = t.getAttribute('data-filter');
        apply(active === key ? null : key);
        var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        katalog.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
        if (katalogTitle) katalogTitle.focus({ preventScroll: true });
      });
    });
    chip.addEventListener('click', function () {
      apply(null);
      if (katalogTitle) katalogTitle.focus({ preventScroll: true });
    });

    var bar = document.getElementById('ua-callbar-bar');
    function barState() {
      if (!bar) return;
      var show = window.scrollY > 420;
      bar.classList.toggle('is-visible', show);
      bar.setAttribute('aria-hidden', show ? 'false' : 'true');
    }
    window.addEventListener('scroll', barState, { passive: true });
    barState();
  })();
  </script>
</body>
</html>
`;

// ---------- ВАРИАНТ C: «Подбор за 30 секунд» ----------
const QUIZ_SERVICES = Object.fromEntries(services.map((s) => [s.slug, { title: txt(s.title), desc: txt(s.desc), url: s.url }]));
const NOT_SURE_NOTE = TIPS[0].paras[0];
const QUIZ_STEPS = {
  root: {
    q: 'Что случилось с машиной?',
    opts: [
      { label: 'После ДТП', result: 'evakuator-posle-dtp', also: ['evakuator-s-lebedkoj'] },
      { label: 'Не едет своим ходом', next: 'ne-edet' },
      { label: 'Съехала в кювет или канаву', result: 'izvlechenie-iz-kyuveta', also: ['evakuator-s-lebedkoj'] },
      { label: 'Села на бордюр или в яму', result: 's-bordyura-yamy' },
      { label: 'Мотоцикл или квадроцикл', result: 'mototehnika' },
      { label: 'Спецтехника, сельхоз или груз', next: 'tech' },
      { label: 'Межгород или парковка', next: 'far' },
      { label: 'Не знаю, что нужно', result: 'evakuator-s-lebedkoj', note: NOT_SURE_NOTE, wide: true },
    ],
  },
  'ne-edet': {
    q: 'Машина не едет своим ходом. Почему?',
    opts: [
      { label: 'Заблокированы колёса', result: 's-blokirovannymi-kolesami' },
      { label: 'Коробка или руль', result: 's-nerabochej-transmissiej' },
      { label: 'Низкая машина, клиренс', result: 'nizkij-klirens' },
      { label: 'Кроссовер или внедорожник', result: 'evakuator-vnedorozhnik' },
      { label: 'Просто не заводится', result: 'evakuator-s-lebedkoj', wide: true },
    ],
  },
  tech: {
    q: 'Что нужно перевезти?',
    opts: [
      { label: 'Спецтехника до 3,5 т', result: 'spetstehnika-3-5t' },
      { label: 'Сельхозтехника', result: 'selhoztehnika' },
      { label: 'Грузовой эвакуатор до 3,5 т', result: 'gruzy-do-3-5t', wide: true },
    ],
  },
  far: {
    q: 'Куда нужна эвакуация?',
    opts: [
      { label: 'Межгород: область и регионы', result: 'mezhgorod', wide: true },
      { label: 'С парковки или штрафстоянки', result: 'evakuaciya-s-parkinga', wide: true },
    ],
  },
};
// Нормализуем тексты квиза: NBSP + проверка ссылок на услуги
for (const step of Object.values(QUIZ_STEPS)) {
  step.q = txt(step.q);
  for (const o of step.opts) {
    o.label = txt(o.label);
    if (o.result && !QUIZ_SERVICES[o.result]) throw new Error('quiz unknown result: ' + o.result);
    if (o.also) o.also = o.also.map((slug) => {
      if (!QUIZ_SERVICES[slug]) throw new Error('quiz unknown also: ' + slug);
      return { slug, title: QUIZ_SERVICES[slug].title, url: QUIZ_SERVICES[slug].url };
    });
    if (o.note) o.note = txt(o.note);
  }
}
const quizData = { services: QUIZ_SERVICES, steps: QUIZ_STEPS };
const quizDataJson = JSON.stringify(quizData).replace(/</g, '\\u003c');

const catalogHtmlC = services.map((s, i) => `        <a class="uc-svc" href="${s.url}">
          <span class="uc-svc__top">
            <h2 class="uc-svc__title"><span class="uc-svc__num" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span><span>${txt(s.title)}</span></h2>
            <span class="uc-svc__arrow">${ICONS.arrow}</span>
          </span>
          <span class="uc-svc__desc">${txt(s.desc)}</span>
        </a>`).join('\n');

const tipsHtmlC = TIPS.map((t, i) => `          <div class="uc-tip${i === 1 ? ' uc-tip--tinted' : ''}">
            <p class="uc-tip__title">${txt(t.title)}</p>
${i === 1 ? `            <div class="uc-params" aria-hidden="true"><span>Масса</span><span>Ходовая часть</span><span>Место</span></div>
` : ''}${t.paras.map((p) => `            <p>${txt(p)}</p>`).join('\n')}
          </div>`).join('\n');

const htmlC = `${pageHead({ variantCss: 'uslugi-c.css' })}
<body data-phone="+7 967 970 53 50">
  <a class="skip-link" href="#main">К содержанию</a>
  ${header}
<main id="main">
  <section class="uc-hero">
    <div class="container">
      ${crumbs('uc-crumbs')}
      <div class="uc-hero__grid">
        <div class="uc-hero__intro">
          <h1>${txt(liveH1)}</h1>
          <p class="uc-hero__lead">${txt(liveLead)}</p>
        </div>

        <div class="uc-quiz" id="uc-quiz">
          <div class="uc-quiz__top">
            <p class="uc-quiz__kicker">Подбор за 30 секунд</p>
            <span class="uc-quiz__step" id="uc-step">Шаг 1 из 2</span>
          </div>
          <div class="uc-quiz__bar" aria-hidden="true"><i id="uc-progress"></i></div>
          <div class="uc-quiz__body" id="uc-body" aria-live="polite"></div>
        </div>

        <div class="uc-hero__cta">
          <ul class="uc-facts" aria-label="Коротко о службе">
            ${facts('uc')}
          </ul>
          ${phoneBtn('uc-btn')}
          <noscript><p class="uc-hero__lead">Позвоните нам: +7 967 970 53 50 — диспетчер подберёт услугу.</p></noscript>
        </div>
      </div>
    </div>
  </section>

  <section class="uc-catalog" id="katalog">
    <div class="container">
      <div class="uc-cat-head">
        <p class="uc-kicker">Каталог</p>
        <p class="uc-title">Все услуги эвакуатора</p>
        <p class="uc-sub">${txt('Если подбор не подошёл — выберите услугу в списке или позвоните диспетчеру.')}</p>
      </div>
      <div class="uc-svc-grid">
${catalogHtmlC}
      </div>
    </div>
  </section>

  <section class="uc-help">
    <div class="container">
      <p class="uc-kicker">Полезно знать</p>
      <p class="uc-title" style="font-size:clamp(24px,2.5vw,30px)">Как выбрать способ эвакуации</p>
      <div class="uc-help__grid">
${tipsHtmlC}
      </div>
    </div>
  </section>

  <section class="uc-cta">
    <div class="container">
      <div class="uc-cta__box">
        <div>
          <p class="uc-cta__title">Нужен эвакуатор прямо сейчас?</p>
          <p class="uc-cta__text">${txt('Работаем круглосуточно по Брянску и области. Опишите ситуацию диспетчеру — он подберёт вариант.')}</p>
        </div>
        ${phoneBtn('uc-btn')}
      </div>
    </div>
  </section>
</main>
${footer}
  ${mmenu}
  ${cookie}
  ${menuScript}
  ${cookieScript}
  ${callbar('uc-callbar')}
  <script>
  (function () {
    var DATA = ${quizDataJson};
    var quiz = document.getElementById('uc-quiz');
    var body = document.getElementById('uc-body');
    var stepEl = document.getElementById('uc-step');
    var progress = document.getElementById('uc-progress');
    var history = [];
    var current = 'root';

    var arrow = ${JSON.stringify(ICONS.arrow)};
    var arrowLeft = ${JSON.stringify(ICONS.arrowLeft)};
    var phone = ${JSON.stringify(ICONS.phone)};
    var phoneTel = ${JSON.stringify('tel:' + PHONE_TEL)};

    function scrollBehavior() {
      return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    }

    function focusQuestion() {
      var q = body.querySelector('.uc-q');
      if (q) q.focus({ preventScroll: true });
    }

    function renderStep(key, isBack) {
      current = key;
      var step = DATA.steps[key];
      quiz.classList.remove('is-result');
      stepEl.textContent = key === 'root' ? 'Шаг 1 из 2' : 'Шаг 2 из 2';
      progress.style.width = key === 'root' ? '33.333%' : '66.666%';
      var opts = step.opts.map(function (o) {
        var attr = o.next ? 'data-next="' + o.next + '"' : 'data-result="' + o.result + '"';
        if (o.note) attr += ' data-note="' + o.note.replace(/"/g, '&quot;') + '"';
        if (o.also) attr += ' data-also="' + o.also.map(function (a) { return a.slug; }).join(',') + '"';
        return '<button class="uc-opt' + (o.wide ? ' uc-opt--wide' : '') + '" type="button" ' + attr + '><span>' + o.label + '</span>' + arrow + '</button>';
      }).join('');
      var nav = key === 'root' ? '' :
        '<div class="uc-result__nav">' +
          '<button class="uc-linkbtn" type="button" data-back>' + arrowLeft + ' Назад</button>' +
          '<button class="uc-linkbtn" type="button" data-reset>Начать заново</button>' +
        '</div>';
      body.innerHTML = '<p class="uc-q" tabindex="-1">' + step.q + '</p>' +
        '<div class="uc-options' + (key === 'far' ? ' uc-options--single' : '') + '">' + opts + '</div>' + nav;
      if (!isBack) focusQuestion();
    }

    function renderResult(slug, alsoSlugs, note) {
      var s = DATA.services[slug];
      if (!s) return;
      quiz.classList.add('is-result');
      stepEl.textContent = 'Готово';
      progress.style.width = '100%';
      var also = (alsoSlugs || []).filter(function (x) { return x && x !== slug; }).map(function (x) {
        var a = DATA.services[x];
        return a ? '<a href="' + a.url + '">' + a.title + '</a>' : '';
      }).filter(Boolean);
      var html = '<div class="uc-result">' +
        '<p class="uc-result__eyebrow">Вам подойдёт</p>' +
        '<p class="uc-result__title uc-q" tabindex="-1">' + s.title + '</p>' +
        '<p class="uc-result__desc">' + s.desc + '</p>' +
        (note ? '<p class="uc-result__note">' + note + '</p>' : '') +
        (also.length ? '<p class="uc-result__also">Также подойдёт: ' + also.join(', ') + '</p>' : '') +
        '<div class="uc-result__actions">' +
          '<a class="btn btn--primary" href="' + phoneTel + '">' + phone + ' Позвонить сейчас</a>' +
          '<a class="uc-result__mine" href="' + s.url + '">Подробнее ' + arrow + '</a>' +
        '</div>' +
        '<div class="uc-result__nav">' +
          '<button class="uc-linkbtn" type="button" data-back>' + arrowLeft + ' Назад</button>' +
          '<button class="uc-linkbtn" type="button" data-reset>Начать заново</button>' +
        '</div>' +
      '</div>';
      body.innerHTML = html;
      focusQuestion();
    }

    body.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('button, a') : null;
      if (!t) return;
      if (t.hasAttribute('data-back')) {
        var prev = history.pop() || 'root';
        if (prev.indexOf('result:') === 0) {
          var parts = prev.split('|');
          renderResult(parts[0].slice(7), parts[1] ? parts[1].split(',') : [], parts[2] || '');
        } else {
          renderStep(prev, true);
        }
        return;
      }
      if (t.hasAttribute('data-reset')) {
        history = [];
        renderStep('root');
        return;
      }
      if (t.hasAttribute('data-next')) {
        history.push(current);
        renderStep(t.getAttribute('data-next'));
        return;
      }
      if (t.hasAttribute('data-result')) {
        history.push(current);
        var slug = t.getAttribute('data-result');
        var also = (t.getAttribute('data-also') || '').split(',').filter(Boolean);
        var note = t.getAttribute('data-note') || '';
        renderResult(slug, also, note);
        return;
      }
    });

    renderStep('root');

    var bar = document.getElementById('uc-callbar-bar');
    function barState() {
      if (!bar) return;
      var show = window.scrollY > 420;
      bar.classList.toggle('is-visible', show);
      bar.setAttribute('aria-hidden', show ? 'false' : 'true');
    }
    window.addEventListener('scroll', barState, { passive: true });
    barState();
  })();
  </script>
</body>
</html>
`;

// ---------- запись ----------
fs.mkdirSync(path.join(ROOT, 'uslugi-a'), { recursive: true });
fs.mkdirSync(path.join(ROOT, 'uslugi-c'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'uslugi-a', 'index.html'), htmlA);
fs.writeFileSync(path.join(ROOT, 'uslugi-c', 'index.html'), htmlC);
for (const css of ['uslugi-a.css', 'uslugi-c.css']) {
  fs.copyFileSync(path.join(ROOT, 'src-overrides', css), path.join(ROOT, '_astro', css));
}
console.log(JSON.stringify({
  services: services.length,
  a: { bytes: Buffer.byteLength(htmlA), situations: A_SITUATIONS.length, groups: A_GROUPS.length },
  c: { bytes: Buffer.byteLength(htmlC), steps: Object.keys(QUIZ_STEPS).length },
}));
