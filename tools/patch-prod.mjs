// Патч боевой главной evakuator32-br.ru: переносит только разметку под новые
// CSS (hero-scrim, панель цен, ссылки гео, перестановка гео/гарантий, классы
// guarantees и how, шесть <link>). Не трогает robots/noindex, Метрику, форму,
// пути и ссылки — в отличие от сборщика черновика (tools/build-draft.mjs).
//
// Использование:
//   node tools/patch-prod.mjs <скачанный-боевой-index.html> <новый-index.html>
import fs from 'node:fs';

const [, , inFile, outFile] = process.argv;
if (!inFile || !outFile) {
  console.error('usage: node tools/patch-prod.mjs <prod-index.html> <out-index.html>');
  process.exit(1);
}

const VERSION = '1';
const CSS_FILES = [
  'hero-mobile.css',
  'prices.css',
  'geo.css',
  'guarantees.css',
  'how.css',
  'reviews.css',
  'cta.css',
];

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

function patch(html) {
  let out = html;

  // 1) декоративный слой затемнения мобильного hero
  const heroStart = out.indexOf('<section class="hero">');
  const bgStart = heroStart >= 0 ? out.indexOf('<div class="hero__bg">', heroStart) : -1;
  if (bgStart < 0) throw new Error('hero__bg not found');
  const bgEnd = findMatchingDivEnd(out, bgStart);
  out = out.slice(0, bgEnd) + '<div class="hero-scrim-m" aria-hidden="true"></div>' + out.slice(bgEnd);

  // 2) блок цен: одна панель-прайс, объединённое примечание, без белой карточки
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
    'Полноприводные авто и АКПП — только полная погрузка на платформу, без буксировки на тросе. <a class="price-card__more" href="/uslugi/evakuator-vnedorozhnik/">Подробнее об эвакуации внедорожников →</a></p>',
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

  const ctaOld = '<div style="margin-top:26px"> <a class="btn btn--outline btn--lg" href="/ceny/">';
  if (!out.includes(ctaOld)) throw new Error('price CTA wrapper not found');
  out = out.replace(ctaOld, '<div class="price-cta"> <a class="btn btn--outline btn--lg" href="/ceny/">');

  // 3) блок географии: списки-ссылки без inline-стилей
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

  const geoCtaOld = '<div style="margin-top:26px"> <a class="btn btn--outline btn--lg" href="/evakuator/">';
  if (!geo.includes(geoCtaOld)) throw new Error('geo CTA wrapper not found');
  geo = geo.replace(geoCtaOld, '<div class="geo-cta"> <a class="btn btn--outline btn--lg" href="/evakuator/">');

  out = out.slice(0, geoSecStart) + geo + out.slice(geoSecEnd);

  // 4) перестановка «Работаем…» и «Гарантируем…» + обмен фона + класс guarantees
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

  // 5) «Как мы работаем»: класс how
  const stepsIdx = out.indexOf('<div class="steps">');
  if (stepsIdx < 0) throw new Error('steps block not found');
  const howSecStart = out.lastIndexOf('<section', stepsIdx);
  const howOpenEnd = out.indexOf('>', howSecStart);
  const howTag = out.slice(howSecStart, howOpenEnd + 1);
  if (howTag !== '<section class="section section--left">') throw new Error('unexpected how section tag: ' + howTag);
  out = out.slice(0, howSecStart) + '<section class="section section--left how">' + out.slice(howOpenEnd + 1);

  // 6) шесть <link> последними в head (без noindex/метрик/прочих правок черновика)
  if (out.includes('/_astro/hero-mobile.css')) throw new Error('production already has hero-mobile.css link');
  if (!out.includes('</head>')) throw new Error('</head> not found');
  const links = CSS_FILES.map((f) => `  <link rel="stylesheet" href="/_astro/${f}?v=${VERSION}">`).join('\n');
  out = out.replace('</head>', `${links}\n</head>`);

  return out;
}

const input = fs.readFileSync(inFile, 'utf8');
const output = patch(input);
fs.writeFileSync(outFile, output);

const checks = {
  inputBytes: Buffer.byteLength(input),
  outputBytes: Buffer.byteLength(output),
  linksAdded: (output.match(/\/_astro\/(hero-mobile|prices|geo|guarantees|how|reviews|cta)\.css\?v=1/g) || []).length,
  metrikaCalls: (output.match(/loadYm\(\);/g) || []).length,
  noindexAbsent: !/<meta name="robots" content="noindex/.test(output),
  robotsMeta: /<meta name="robots" content="[^"]*">/.exec(output)?.[0] || null,
  titleSame: /<title>([^<]*)<\/title>/.exec(input)?.[1] === /<title>([^<]*)<\/title>/.exec(output)?.[1],
  canonicalSame: /<link rel="canonical" href="([^"]*)"/.exec(input)?.[1] === /<link rel="canonical" href="([^"]*)"/.exec(output)?.[1],
  h1Same: /<h1[\s\S]*?<\/h1>/.exec(input)?.[0] === /<h1[\s\S]*?<\/h1>/.exec(output)?.[0],
  jsonLdSame: (input.match(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g) || []).join('\n') === (output.match(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g) || []).join('\n'),
  formScriptSame: input.includes('const ENDPOINT = "/api/lead.php";') === output.includes('const ENDPOINT = "/api/lead.php";'),
  heroScrim: output.includes('<div class="hero-scrim-m" aria-hidden="true"></div>'),
  priceBoard: output.includes('<div class="price-board">'),
  promoRemoved: !output.includes('Внедорожники и кроссоверы — от 4 000 ₽'),
  geoCards: (output.match(/class="card card--white geo-card"/g) || []).length,
  howClass: output.includes('<section class="section section--left how">'),
  guaranteesClass: output.includes('<section class="section section--soft section--left guarantees">'),
  absoluteProdLinksSame: (input.match(/https:\/\/evakuator32-br\.ru/g) || []).length === (output.match(/https:\/\/evakuator32-br\.ru/g) || []).length,
};
console.log('[patch-prod] wrote', outFile);
console.log('[patch-prod] checks:', JSON.stringify(checks));
const bad = Object.entries(checks).filter(([k, v]) => ['linksAdded', 'geoCards'].includes(k) ? v !== (k === 'linksAdded' ? 7 : 2) : v === false).map(([k]) => k);
if (bad.length) { console.error('[patch-prod] FAILED checks:', bad.join(', ')); process.exit(1); }
console.log('[patch-prod] OK');
