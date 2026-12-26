// Проверка превью /ceny/: node tools/check-ceny-preview.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = '/evakuator32-br-hero-draft';
const file = path.join(ROOT, 'ceny-a', 'index.html');
const problems = [];
const item = (cond, msg) => { if (!cond) problems.push(msg); };
if (!fs.existsSync(file)) {
  console.error('ceny-a/index.html missing');
  process.exit(1);
}
const h = fs.readFileSync(file, 'utf8');
const css = fs.readFileSync(path.join(ROOT, '_astro', 'ceny.css'), 'utf8');
const norm = (s) => s
  .replace(/&nbsp;|\u00a0/g, ' ')
  .replace(/&mdash;/g, '—')
  .replace(/&ndash;/g, '–')
  .replace(/&laquo;/g, '«')
  .replace(/&raquo;/g, '»')
  .replace(/&quot;/g, '"')
  .replace(/&#39;/g, "'")
  .replace(/&amp;/g, '&')
  .replace(/<[^>]+>/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();
const plain = norm(h);

// превью-оболочка
item(h.includes('<meta name="robots" content="noindex, nofollow">'), 'noindex missing');
item(h.includes('<link rel="canonical" href="https://evakuator32-br.ru/ceny/">'), 'canonical missing');
item(!/YM_COUNTER|metrika\/tag\.js|ym\(/.test(h), 'Metrika loader must be disabled in preview');
item(!h.includes('evakuator32-br-demo') && !h.includes('ludmilakulesova'), 'demo/preview host leaked');
item(h.includes(`<link rel="stylesheet" href="${BASE}/_astro/typography.css?v=1">`), 'typography link missing');
item(h.includes(`<link rel="stylesheet" href="${BASE}/_astro/ceny.css?v=1">`), 'ceny.css link missing');
item(h.includes('imagesrcset="/evakuator32-br-hero-draft/images/opt/hero-v2-800.webp 800w, /evakuator32-br-hero-draft/images/opt/hero-v2-1200.webp 1200w"'), 'hero preload missing');
item(h.includes('<meta name="description"') && h.includes('<title>Цены на эвакуатор в Брянске — от 3 000 ₽, 24/7</title>'), 'title/description changed');
item(h.includes('"@type":"FAQPage"') && h.includes('"@type":"CollectionPage"') && h.includes('"@type":"OfferCatalog"') && h.includes('"@type":"BreadcrumbList"'), 'JSON-LD missing');
item(h.includes('property="og:title"') && h.includes('name="twitter:card"'), 'OG/Twitter missing');

// структура и заголовки
const main = h.slice(h.indexOf('<main id="main">'), h.indexOf('</main>') + 7);
item((main.match(/<h1\b/g) || []).length === 1, 'expected 1 H1');
item((main.match(/<h2\b/g) || []).length === 7, 'expected 7 H2');
item((main.match(/<h3\b/g) || []).length === 1, 'expected 1 H3');
item((main.match(/<table\b/g) || []).length === 2, 'expected 2 tables');
item((main.match(/<details\b/g) || []).length === 4, 'expected 4 FAQ details');
item((main.match(/<form\b/g) || []).length === 1, 'expected 1 form');
item(main.includes('id="lead-form"') && main.includes('id="calc-out"'), 'form/calc ids missing');
const headings = [...main.matchAll(/<h[123][^>]*>([\s\S]*?)<\/h[123]>/g)].map((m) => norm(m[1]));
const expectedHeadings = [
  'Сколько стоит эвакуатор в Брянске',
  'Дополнительные услуги',
  'Что входит в базовый тариф',
  'Частые вопросы об оплате',
  'Почему цены у разных служб отличаются',
  'Почему у нас без переплаты',
  'Калькулятор стоимости',
  'Рассчитать точно',
  'Частые вопросы',
];
item(JSON.stringify(headings) === JSON.stringify(expectedHeadings), 'headings changed: ' + JSON.stringify(headings));

// цены и тексты — дословно
const must = [
  'Финальная стоимость зависит от типа транспорта, расстояния и сложности погрузки. Диспетчер называет точную цену до выезда и фиксирует её — доплат на месте нет.',
  'Седан, хэтчбек, универсал', 'от 3 000 ₽', 'Погрузка на платформу без повреждений кузова',
  'Кроссовер, пикап, внедорожник', 'от 4 000 ₽', 'Полноприводные авто и АКПП — только полная погрузка',
  'Грузовые и микроавтобусы', 'от 5 000 ₽', 'Фургоны, микроавтобусы, техника до 3,5 тонн',
  'Мотоциклы и квадроциклы', 'Специальные крепления и подкатные тележки',
  'Извлечение из кювета', 'Заблокированное колесо или рулевое', 'от 1 000 ₽/шт', 'Подкатные тележки', '1 000 ₽/шт',
  'Простой', '2 000 ₽/час', 'Межгород', 'от 80 ₽/км',
  'Информация на странице не является публичной офертой. Итоговая стоимость подтверждается диспетчером при оформлении заказа.',
  'В базовую стоимость входит подача эвакуатора к месту, погрузка автомобиля на платформу, фиксация ремнями и противооткатными упорами, перевозка до указанного адреса и выгрузка. Работа лебёдкой при стандартной погрузке тоже включена — это не отдельная услуга.',
  'Оплата производится по факту оказания услуги — после доставки автомобиля.',
  'подробнее об эвакуации внедорожников',
  'Ориентир по цене. Точную стоимость диспетчер назовёт по телефону.',
  'Легковой (седан, хэтчбек, универсал)', 'Кроссовер, пикап, внедорожник', 'Микроавтобус, фургон, до 3,5 т', 'Мотоцикл, квадроцикл',
  'Предварительная стоимость', 'Уточнить точную цену',
  'Расчёт не является публичной офертой. Межгород считается по километражу: от 80 ₽/км.',
  'Оставьте контакт — диспетчер посчитает стоимость по вашему маршруту.',
  'От чего зависит цена эвакуатора?', 'Есть ли доплата ночью?', 'Что такое простой и когда он считается?', 'Как считается межгород?',
];
for (const s of must) item(plain.includes(s), 'text missing: ' + s.slice(0, 60));

// ссылки, поля и скрипты
item(main.includes(`href="https://evakuator32-br.ru/uslugi/evakuator-vnedorozhnik/"`), 'prose link missing');
item(main.includes('href="https://evakuator32-br.ru/politika-konfidencialnosti/"'), 'consent link missing');
item(main.includes('href="tel:+79679705350"'), 'phone link missing');
for (const id of ['lf-name', 'lf-contact', 'lf-message', 'lf-page', 'lf-status', 'calc-type', 'calc-km', 'calc-km-out']) item(main.includes(`id="${id}"`), 'id missing: ' + id);
for (const name of ['name="name"', 'name="contact"', 'name="message"', 'name="source" value="Цены — форма"', 'name="company"', 'name="consent"']) item(main.includes(name), 'form field missing: ' + name);
item(main.includes('FREE_KM') && main.includes('PER_KM = 80'), 'calculator script missing');
item(main.includes('ENDPOINT = "/api/lead.php"'), 'lead form script missing');
item(h.includes('id="cn-callbar-bar"') && h.includes("getElementById('cn-callbar-bar')"), 'callbar missing');

// CSS
for (const sel of ['.cn-hero', '.cn-tariffs__grid', '.cn-info__grid', '.cn-interactive__grid', '.cn-faq', '.cn-callbar', '.cn-price-table']) item(css.includes(sel), 'css selector missing: ' + sel);
item(css.includes('@media (max-width: 760px)') && css.includes('@media (max-width: 960px)'), 'responsive rules missing');

// локальные ассеты
const assets = new Set();
for (const m of h.matchAll(/(?:src|href)="\/evakuator32-br-hero-draft\/([^"?#]+)/g)) assets.add(m[1]);
for (const m of h.matchAll(/srcset="([^"]+)"/g)) for (const part of m[1].split(',')) {
  const p = part.trim().split(/\s+/)[0];
  if (p.startsWith(BASE + '/')) assets.add(p.slice(BASE.length + 1));
}
for (const a of assets) if (!fs.existsSync(path.join(ROOT, a))) problems.push('local asset missing: ' + a);

console.log('[check-ceny-preview] problems:', problems.length);
if (problems.length) { console.log(problems.slice(0, 30).join('\n')); process.exit(1); }
console.log('[check-ceny-preview] OK');
