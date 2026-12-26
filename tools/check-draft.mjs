// Проверка черновика: все локальные ссылки ведут внутрь подкаталога черновика
// и файлы существуют; служебные проверки SEO/аналитики/формы.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const BASE = '/evakuator32-br-hero-draft';
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

const refs = new Set();
for (const m of html.matchAll(/\bsrcset="([^"]*)"/g)) {
  for (const part of m[1].split(',')) {
    const t = part.trim();
    if (t) refs.add(t.split(/\s+/)[0]);
  }
}
for (const m of html.matchAll(/\b(?:href|src|poster)="([^"]*)"/g)) refs.add(m[1]);

const problems = [];
let localAssets = 0;
for (const u of refs) {
  if (!u || u.startsWith('#') || /^[a-z]+:/i.test(u) || u.startsWith('//')) continue;
  if (!u.startsWith(BASE + '/') && u !== BASE && u !== BASE + '/') {
    problems.push('NOT PREFIXED: ' + u);
    continue;
  }
  const rel = u.slice(BASE.length);
  if (rel === '' || rel === '/') continue;
  const p = path.join(ROOT, decodeURIComponent(rel.split('#')[0].split('?')[0]));
  if (!fs.existsSync(p)) problems.push('MISSING: ' + u);
  else localAssets++;
}

// manifest refs
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
for (const ic of manifest.icons || []) {
  if (!String(ic.src).startsWith(BASE + '/')) problems.push('MANIFEST NOT PREFIXED: ' + ic.src);
  else if (!fs.existsSync(path.join(ROOT, decodeURIComponent(ic.src.slice(BASE.length))))) problems.push('MANIFEST MISSING: ' + ic.src);
}
for (const sc of manifest.shortcuts || []) {
  if (sc.url !== BASE + '/') problems.push('MANIFEST SHORTCUT: ' + sc.url);
}

const checks = {
  status_index: html.includes('<title>Эвакуатор в Брянске и области — вызов круглосуточно</title>'),
  noindex_meta: html.includes('<meta name="robots" content="noindex, nofollow">'),
  robots_txt: fs.readFileSync(path.join(ROOT, 'robots.txt'), 'utf8').includes('Disallow: /'),
  nojekyll: fs.existsSync(path.join(ROOT, '.nojekyll')),
  metrika_call_disabled: html.includes('/* draft: Metrika disabled */') && !/^\s*loadYm\(\);/m.test(html),
  no_metrika_pixel: !/mc\.yandex\.ru\/watch/.test(html),
  no_metrika_markup: !/<(?:link|img|script)[^>]*mc\.yandex\.ru/i.test(html),
  form_guard: html.includes('черновик — отправка отключена'),
  css_link_last: (() => { const i = html.search(new RegExp(`${BASE}/_astro/hero-mobile\\.css\\?v=\\d+`)); return i > html.indexOf('BaseLayout.') && i < html.indexOf('</head>'); })(),
  cookie_css_v2: fs.readFileSync(path.join(ROOT, '_astro/hero-mobile.css'), 'utf8').includes('font-size: 11.5px'),
  hero_fullscreen: (() => { const c = fs.readFileSync(path.join(ROOT, '_astro/hero-mobile.css'), 'utf8'); return c.includes('min-height: calc(100svh - 65px)') && !c.includes('100dvh'); })(),
  h1_count_1: (html.match(/<h1\b/g) || []).length === 1,
  has_scrim: html.includes('<div class="hero-scrim-m" aria-hidden="true"></div>'),
  h1_text_same: html.includes('<h1>Вызвать эвакуатор <span class="nb">в Брянске</span> <span class="nb">и области</span></h1>'),
  hero_copy: (() => { const i = html.indexOf('<section class="hero"'); const s = html.slice(i, html.indexOf('</section>', i)); return i > 0 && s.includes('Эвакуация автомобилей, мототехники <span class="nb">и другой техники</span> <span class="nb">до 3,5</span> тонн</p>') && s.includes('Платформа <span class="nb">с лебёдкой</span> <span class="nb">и&nbsp;аккуратная&nbsp;погрузка</span></p>') && !s.includes('которую называем') && (s.match(/<li\b/g) || []).length === 4 && s.includes('Круглосуточно 24/7') && !s.includes('До 3,5 тонн'); })(),
  hero_css_sizes: (() => { const c = fs.readFileSync(path.join(ROOT, '_astro/hero-mobile.css'), 'utf8'); return c.includes('@media (min-width: 961px)') && c.includes('grid-template-columns: repeat(2, minmax(0, 1fr))') && c.includes('grid-template-columns: minmax(0, 1fr)') && c.includes('font-size: 18px') && c.includes('font-size: 16px') && c.includes('width: 18px') && c.includes('width: 20px'); })(),
  jsonld_present: html.includes('application/ld+json'),
  canonical_prod: html.includes('<link rel="canonical" href="https://evakuator32-br.ru/">'),
  tel_links_kept: html.includes('href="tel:+79679705350"'),
  internal_links_to_prod: html.includes('href="https://evakuator32-br.ru/uslugi/"'),
  root_links_scoped: html.includes(`href="${BASE}/"`),
  prices_css_link: (() => { const h = html.indexOf(`${BASE}/_astro/hero-mobile.css`); const p = html.search(new RegExp(`${BASE}/_astro/prices\\.css\\?v=\\d+`)); return p > h && p < html.indexOf('</head>'); })(),
  prices_board: html.includes('<div class="price-board">') && html.includes('<div class="price-board__main">') && html.includes('<div class="price-board__extra">'),
  prices_cards_4: (html.match(/class="price-card"/g) || []).length === 4,
  prices_extra_5: (() => { const m = html.match(/<ul class="price-extra">([\s\S]*?)<\/ul>/); return !!m && (m[1].match(/<li\b/g) || []).length === 5; })(),
  prices_note_merged: html.includes('только полная погрузка на платформу, без буксировки на тросе.') && html.includes('class="price-card__more"') && html.includes('Подробнее об эвакуации внедорожников →'),
  prices_promo_removed: !html.includes('padding:22px;margin-top:26px') && !html.includes('Внедорожники и кроссоверы — от 4 000 ₽'),
  prices_cta: html.includes('<div class="price-cta">'),
  geo_css_link: (() => { const p = html.indexOf(`${BASE}/_astro/prices.css`); const g = html.search(new RegExp(`${BASE}/_astro/geo\\.css\\?v=\\d+`)); return g > p && g < html.indexOf('</head>'); })(),
  geo_section: html.includes('<section class="section section--left geo">') && html.includes('<div class="grid grid--2">'),
  geo_before_guarantee: (() => { const g = html.indexOf('class="section section--left geo"'); const q = html.indexOf('Гарантируем качественное обслуживание и безопасность перевозки'); return g > 0 && q > g; })(),
  guarantee_on_soft: html.includes('<section class="section section--soft section--left guarantees"> <div class="container"> <h2 class="section__title">Гарантируем качественное обслуживание и безопасность перевозки</h2>'),
  guarantees_css_link: (() => { const g = html.indexOf(`${BASE}/_astro/geo.css`); const q = html.search(new RegExp(`${BASE}/_astro/guarantees\\.css\\?v=\\d+`)); return q > g && q < html.indexOf('</head>'); })(),
  guarantees_features_4: (() => { const i = html.indexOf('class="section section--soft section--left guarantees"'); const s = html.slice(i, html.indexOf('</section>', i)); return i > 0 && (s.match(/class="feature"/g) || []).length === 4; })(),
  guarantees_css_open: (() => { const c = fs.readFileSync(path.join(ROOT, '_astro/guarantees.css'), 'utf8'); return c.includes('grid-template-columns: repeat(4, minmax(0, 1fr))') && c.includes('box-shadow: none'); })(),
  how_css_link: (() => { const g = html.indexOf(`${BASE}/_astro/guarantees.css`); const q = html.search(new RegExp(`${BASE}/_astro/how\\.css\\?v=\\d+`)); return q > g && q < html.indexOf('</head>'); })(),
  how_section: html.includes('<section class="section section--left how">') && html.includes('<div class="steps">'),
  how_steps_4: (() => { const i = html.indexOf('class="section section--left how"'); const s = html.slice(i, html.indexOf('</section>', i)); return i > 0 && (s.match(/<div class="step">/g) || []).length === 4 && ['01', '02', '03', '04'].every((n) => s.includes(`<div class="step__n">${n}</div>`)); })(),
  how_texts_kept: html.includes('>Звонок</div>') && html.includes('>Цена и время</div>') && html.includes('>Выезд</div>') && html.includes('>Погрузка и доставка</div>'),
  how_css_route: (() => { const c = fs.readFileSync(path.join(ROOT, '_astro/how.css'), 'utf8'); return c.includes('grid-template-columns: repeat(4, minmax(0, 1fr))') && c.includes('border-top: 1px solid var(--line)') && c.includes('box-shadow: none'); })(),
  reviews_css_link: (() => { const h = html.indexOf(`${BASE}/_astro/how.css`); const r = html.search(new RegExp(`${BASE}/_astro/reviews\\.css\\?v=\\d+`)); return r > h && r < html.indexOf('</head>'); })(),
  reviews_ctrls_right: (() => { const c = fs.readFileSync(path.join(ROOT, '_astro/reviews.css'), 'utf8'); return c.includes('.reviews__top .reviews__ctrls') && c.includes('margin-left: auto'); })(),
  reviews_block_kept: html.includes('<section class="section section--soft section--left" id="otzyvy">') && (html.match(/class="review"/g) || []).length === 5,
  cta_css_link: (() => { const r = html.indexOf(`${BASE}/_astro/reviews.css`); const c = html.search(new RegExp(`${BASE}/_astro/cta\\.css\\?v=\\d+`)); return c > r && c < html.indexOf('</head>'); })(),
  cta_css_rules: (() => { const c = fs.readFileSync(path.join(ROOT, '_astro/cta.css'), 'utf8'); return c.includes('.btn.btn--outline.btn--lg') && c.includes('.complex__ctas .btn--outline') && c.includes('border: 2px solid var(--graphite-900)') && c.includes('font-size: 16px') && !c.includes('width: 100%'); })(),
  geo_lists: html.includes('<ul class="geo-list">') && html.includes('<ul class="geo-list geo-list--cities">'),
  geo_links_16: (() => { const i = html.indexOf('class="section section--left geo"'); const s = html.slice(i, html.indexOf('</section>', i)); return i > 0 && (s.match(/<li><a href="https:\/\/evakuator32-br\.ru\/evakuator\//g) || []).length === 16; })(),
  geo_inline_removed: !html.includes('text-decoration:none;font-weight:600') && !html.includes('columns:2'),
  geo_cards_2: (html.match(/class="card card--white geo-card"/g) || []).length === 2,
  geo_anchor_text_kept: html.includes('>Эвакуатор в Бежицком районе Брянска</a>') && html.includes('>Эвакуатор в Жирятино</a>'),
  geo_cta: html.includes('<div class="geo-cta">') && html.includes('href="https://evakuator32-br.ru/evakuator/"'),
};

console.log('[check-draft] local assets:', localAssets, '| problems:', problems.length);
if (problems.length) console.log(problems.slice(0, 30).join('\n'));
console.log('[check-draft] checks:', JSON.stringify(checks));
const failed = Object.entries(checks).filter(([, v]) => !v).map(([k]) => k);
if (problems.length || failed.length) {
  console.error('FAILED:', failed.join(', '));
  process.exit(1);
}
console.log('[check-draft] OK');
