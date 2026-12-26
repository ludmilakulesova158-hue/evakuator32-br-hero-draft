// Проверка превью-вариантов /uslugi/: node tools/check-uslugi-previews.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = '/evakuator32-br-hero-draft';
const PROD = 'https://evakuator32-br.ru';
const problems = [];

const serviceSlugs = [
  'evakuator-s-lebedkoj', 'evakuator-posle-dtp', 'izvlechenie-iz-kyuveta', 's-blokirovannymi-kolesami',
  's-nerabochej-transmissiej', 'nizkij-klirens', 's-bordyura-yamy', 'mototehnika',
  'spetstehnika-3-5t', 'selhoztehnika', 'gruzy-do-3-5t', 'mezhgorod', 'evakuaciya-s-parkinga', 'evakuator-vnedorozhnik',
];
const serviceTitles = [
  'Эвакуатор с лебёдкой', 'Эвакуация после ДТП', 'Извлечение из кювета, канавы, сугроба', 'Эвакуация с заблокированными колёсами',
  'Авто с неисправной трансмиссией или рулевым', 'Эвакуация авто с низким клиренсом', 'Эвакуатор с бордюра и из ямы', 'Эвакуатор для мотоцикла и квадроцикла',
  'Эвакуация спецтехники до 3,5 тонн', 'Эвакуация сельхозтехники', 'Грузовой эвакуатор до 3,5 т', 'Межгород: область и другие регионы',
  'Эвакуация с парковки и штрафстоянки', 'Эвакуатор для внедорожника',
];

for (const v of ['uslugi-a', 'uslugi-c']) {
  const file = path.join(ROOT, v, 'index.html');
  if (!fs.existsSync(file)) { problems.push(`${v}: index.html missing`); continue; }
  const h = fs.readFileSync(file, 'utf8');
  const plain = h.replace(/&nbsp;/g, ' ').replace(/&laquo;/g, '«').replace(/&raquo;/g, '»').replace(/&mdash;/g, '—').replace(/\s+/g, ' ');
  const heroStart = h.indexOf('<main');
  const heroSlice = h.slice(heroStart, h.indexOf('</main>', heroStart));
  const item = (cond, msg) => { if (!cond) problems.push(`${v}: ${msg}`); };

  item(h.includes('<meta name="robots" content="noindex, nofollow">'), 'noindex meta missing');
  item(h.includes(`<link rel="canonical" href="${PROD}/uslugi/">`), 'canonical missing');
  item(h.includes('<title>Услуги эвакуатора в Брянске — цены</title>'), 'title changed');
  item((h.match(/<h1\b/g) || []).length === 1 && plain.includes('>Услуги эвакуатора в Брянске</h1>'), 'H1 changed');
  item((h.match(/<h1\b/g) || []).length === 1, 'expected one H1');
  item((h.match(/<h2\b/g) || []).length === 14, 'expected 14 H2');
  item(!/mc\.yandex\.ru|loadYm\s*\(/.test(h), 'Metrika must be disabled in preview');
  item(!h.includes('evakuator32-br.ru/api/lead.php'), 'unexpected lead endpoint');
  item(h.includes('class="skip-link"'), 'skip-link missing');
  item(h.includes('id="cookie-banner"'), 'cookie banner missing');
  item(h.includes('id="mobile-menu"'), 'mobile menu missing');

  for (const slug of serviceSlugs) {
    const href = `${PROD}/uslugi/${slug}/`;
    const n = heroSlice.split(`href="${href}"`).length - 1;
    item(n === 1, `service link ${slug} expected once in main, got ${n}`);
  }
  for (const title of serviceTitles) {
    item(plain.includes(title), `service title missing: ${title}`);
  }
  item(plain.includes('Работаем круглосуточно по Брянску и области. Платформа с лебёдкой, техника до 3,5 тонн и длиной до 5 метров. Цену называем до выезда.'), 'hero lead changed');
  item(plain.includes('Если не уверены, какая услуга нужна'), 'tip 1 text missing');
  item(plain.includes('Платформа рассчитана на транспорт массой до 3,5 тонн и длиной до 5 метров'), 'tip 2 text missing');
  item(h.includes('href="tel:+79679705350"'), 'phone link missing');
  item(!/href="\/uslugi\//.test(h), 'unscoped root-relative /uslugi/ link');
  item(!/src="\/(?!evakuator32-br-hero-draft\/)/.test(h), 'unscoped root-relative src');

  // Локальные ассеты должны существовать
  const assets = new Set();
  for (const m of h.matchAll(/(?:src|href)="\/evakuator32-br-hero-draft\/([^"?#]+)/g)) assets.add(m[1]);
  for (const m of h.matchAll(/srcset="([^"]+)"/g)) {
    for (const part of m[1].split(',')) {
      const p = part.trim().split(/\s+/)[0];
      if (p.startsWith(BASE + '/')) assets.add(p.slice(BASE.length + 1));
    }
  }
  for (const a of assets) {
    if (!fs.existsSync(path.join(ROOT, a))) problems.push(`${v}: local asset missing: ${a}`);
  }
  // JS-метки: меню/фильтр/квиз и мобильная плашка
  item(h.includes(`id="${v === 'uslugi-a' ? 'ua-callbar-bar' : 'uc-callbar-bar'}"`), 'callbar missing');
  item(h.includes("getElementById('burger')"), 'mobile menu script missing');
  if (v === 'uslugi-a') {
    item((h.match(/data-filter="/g) || []).length === 9, 'expected 9 situation tiles');
    item((h.match(/aria-controls="katalog"/g) || []).length === 9, 'tiles need aria-controls="katalog"');
    item(h.includes('data-service="evakuator-s-lebedkoj"'), 'featured service missing');
    item(h.includes("status.textContent = 'Найдено ' + slugs.length + ' из ' + TOTAL + ' услуг'"), 'filter status script missing');
    item(h.includes('id="ua-filter-chip"') && h.includes('id="ua-filter-label"'), 'filter chip missing');
    item(h.includes('katalogTitle.focus'), 'focus reset target missing');
    item(!h.includes('ua-kicker'), 'uppercase kicker still present in A');
    item(!h.includes('ua-feature__kicker'), 'featured kicker still present in A');
    const cssA = fs.readFileSync(path.join(ROOT, '_astro', 'uslugi-a.css'), 'utf8');
    item(h.includes('class="ua-sub">Выберите, что&nbsp;произошло, —&nbsp;покажем подходящие услуги.</p>'), 'situations subtitle missing');
    item(!h.includes('Выберите ситуацию'), 'old subtitle copy still present');
    item(h.includes(`<link rel="stylesheet" href="${BASE}/_astro/typography.css?v=1">`), 'typography.css link missing');
    item((h.match(/typography\.css\?v=1/g) || []).length === 1, 'typography.css link should appear once');
    item(cssA.includes('.ua-svc:last-child:nth-child(odd)'), 'odd service span rule missing');
    item(cssA.includes('.ua-sit:last-child:nth-child(odd)'), 'odd situation span rule missing');
  } else {
    item(h.includes('id="uc-quiz"'), 'quiz missing');
    item(h.includes('"next":"ne-edet"') && h.includes('"next":"tech"') && h.includes('"next":"far"'), 'quiz steps missing');
    item((h.match(/class="uc-svc"/g) || []).length === 14, 'expected 14 catalog items in C');
  }
}
// CSS ссылки существуют
for (const css of ['uslugi-a.css', 'uslugi-c.css', 'mobile-header.css']) {
  if (!fs.existsSync(path.join(ROOT, '_astro', css))) problems.push('missing css: ' + css);
}

console.log('[check-uslugi-previews] problems:', problems.length);
if (problems.length) { console.log(problems.slice(0, 40).join('\n')); process.exit(1); }
console.log('[check-uslugi-previews] OK');
