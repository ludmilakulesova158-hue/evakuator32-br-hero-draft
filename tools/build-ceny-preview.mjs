// Сборка превью новой страницы /ceny/ (черновик ceny-a/index.html).
// Запуск: node tools/build-ceny-preview.mjs
// Берёт живую /ceny/ (контент, шапку, подвал, меню, cookie, скрипты) и
// пересобирает только <main> в новом дизайне. Тексты, цены, ссылки, id/name
// полей, калькулятор, форма и FAQ сохраняются дословно.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = '/evakuator32-br-hero-draft';
const PROD = 'https://evakuator32-br.ru';
const LIVE = 'https://evakuator32-br.ru/ceny/';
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
const escHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (s) => escHtml(s).replace(/"/g, '&quot;');
const clean = (html) => decode(String(html).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const norm = (html) => clean(html);

// Типографика: короткие слова и тире — к следующему слову неразрывным пробелом.
const SHORT = ['в', 'на', 'с', 'к', 'у', 'о', 'об', 'от', 'до', 'по', 'из', 'за', 'для', 'при', 'про', 'через', 'без', 'между', 'над', 'под', 'перед', 'около', 'после', 'кроме', 'и', 'или', 'а', 'но', 'не', 'что', 'как'];
const NBSP = '\u00a0';
function nbRaw(s) {
  let out = s.replace(new RegExp(`(^|[\\s(«"—])(${SHORT.join('|')})\\s+`, 'giu'), (m, pre, w) => pre + w + NBSP);
  out = out.replace(/—\s+/g, '—' + NBSP);
  return out;
}
function typoText(s) {
  let out = s;
  out = out.replace(/(\d)\s+(\d{3})/g, '$1' + NBSP + '$2');
  out = out.replace(/(\d)\s+(₽)/g, '$1' + NBSP + '$2');
  out = out.replace(/(\d)\s+(км|шт|час|тонн|минут|минуты|часов|часа)(?=[\s.,;:!?)»]|$)/g, '$1' + NBSP + '$2');
  out = nbRaw(out);
  return out;
}
const T = (html) => escHtml(typoText(clean(html)));
function typoHtmlFragment(rawHtml) {
  return rawHtml.split(/(<[^>]+>)/g).map((part) => {
    if (part.startsWith('<')) return part;
    return escHtml(typoText(decode(part)));
  }).join('');
}
const absLinks = (html) => html.replace(/\bhref="\/(?!\/|evakuator32-br-hero-draft\/)([^"]*)"/g, (m, p) => `href="${PROD}/${p}"`);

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
function parseTable(tableHtml) {
  const thead = /<thead>([\s\S]*?)<\/thead>/.exec(tableHtml)?.[1] || '';
  const tbody = /<tbody>([\s\S]*?)<\/tbody>/.exec(tableHtml)?.[1] || '';
  const headers = [...thead.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((m) => clean(m[1]));
  const rows = [...tbody.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => [...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((x) => clean(x[1])));
  return { headers, rows };
}
function extractScript(html, needle) {
  const i = html.indexOf(needle);
  if (i < 0) throw new Error('script not found: ' + needle);
  const s = html.lastIndexOf('<script', i);
  const e = html.indexOf('</script>', i) + 9;
  return html.slice(s, e);
}

// ---------- живой HTML /ceny/ ----------
const res = await fetch(LIVE + '?t=' + Date.now(), { headers: { 'user-agent': 'Mozilla/5.0 (ceny-preview-builder)' } });
if (!res.ok) throw new Error('live fetch failed: ' + res.status);
const liveHtml = await res.text();
if (!liveHtml.includes('<main id="main">') || !liveHtml.includes('class="calc"') || !liveHtml.includes('id="lead-form"')) throw new Error('live /ceny/ is not the expected source version');

// ---------- head: сохраняем мета/JSON-LD, но ставим noindex для превью ----------
const headEnd = liveHtml.indexOf('</head>');
if (headEnd < 0) throw new Error('no </head>');
let head = liveHtml.slice(0, headEnd);
const robotsRe = /<meta name="robots" content="[^"]*">/;
if (!robotsRe.test(head)) throw new Error('robots meta not found in live head');
head = head.replace(robotsRe, '<meta name="robots" content="noindex, nofollow">');
// ассеты превью — с базой черновика
head = head.replace(/\b(src|href)="(\/(?:images|favicon|apple-touch-icon|manifest|_astro)[^"]*)"/g, (m, a, p) => `${a}="${BASE}${p}"`);
const headAdd = [
  `<link rel="preload" as="image" type="image/webp" imagesrcset="${BASE}/images/opt/hero-v2-800.webp 800w, ${BASE}/images/opt/hero-v2-1200.webp 1200w" imagesizes="100vw">`,
  `<link rel="stylesheet" href="${BASE}/_astro/typography.css?v=1">`,
  `<link rel="stylesheet" href="${BASE}/_astro/ceny.css?v=1">`,
].join('\n');

// ---------- разбор живого <main> ----------
const mainStart = liveHtml.indexOf('<main id="main">');
const mainEnd = liveHtml.indexOf('</main>', mainStart) + 7;
const liveMain = liveHtml.slice(mainStart, mainEnd);

const h1Text = clean(/<h1>([\s\S]*?)<\/h1>/.exec(liveMain)?.[1] || '');
const leadText = clean(/<p class="muted" style="max-width:760px">([\s\S]*?)<\/p>/.exec(liveMain)?.[1] || '');
if (!h1Text || !leadText) throw new Error('h1/lead parse failed');

const crumbJsonLd = /<script type="application\/ld\+json">[\s\S]*?<\/script>/.exec(liveMain)?.[0];
if (!crumbJsonLd || !crumbJsonLd.includes('BreadcrumbList')) throw new Error('BreadcrumbList JSON-LD not found in live main');

const tables = [...liveMain.matchAll(/<table>([\s\S]*?)<\/table>/g)].map((m) => parseTable(m[1]));
if (tables.length !== 2) throw new Error('expected 2 tables, got ' + tables.length);
const [mainTable, extraTable] = tables;
if (mainTable.rows.length !== 4 || mainTable.rows.some((r) => r.length !== 3)) throw new Error('unexpected main table structure');
if (extraTable.rows.length !== 5 || extraTable.rows.some((r) => r.length !== 2)) throw new Error('unexpected extra table structure');
const extraHeading = clean(/<h2 style="margin-top:36px">([\s\S]*?)<\/h2>/.exec(liveMain)?.[1] || '');
if (!extraHeading) throw new Error('extra services heading not found');

const noteText = clean(/<p class="muted" style="font-size:13\.5px;margin-top:16px">([\s\S]*?)<\/p>/.exec(liveMain)?.[1] || '');
if (!noteText) throw new Error('disclaimer not found');

// 4 текстовых блока
const proseMarker = '<div class="prose" style="margin-top:34px">';
const proseS = liveMain.indexOf(proseMarker);
if (proseS < 0) throw new Error('prose block not found');
const proseE = findDivEnd(liveMain, proseS);
const proseInner = liveMain.slice(proseS + proseMarker.length, proseE - '</div>'.length);
const proseBlocks = [];
for (const part of proseInner.split(/(?=<h2>)/).map((s) => s.trim()).filter(Boolean)) {
  const hm = /^<h2>([\s\S]*?)<\/h2>([\s\S]*)$/.exec(part);
  if (!hm) throw new Error('unexpected prose part');
  const rest = hm[2].replace(/<p>[\s\S]*?<\/p>/g, '').trim();
  if (rest) throw new Error('unexpected prose content outside <p>: ' + rest.slice(0, 60));
  const paras = [...hm[2].matchAll(/<p>([\s\S]*?)<\/p>/g)].map((m) => m[1].trim());
  proseBlocks.push({ title: clean(hm[1]), paras });
}
if (proseBlocks.length !== 4) throw new Error('expected 4 prose blocks, got ' + proseBlocks.length);
if (!proseBlocks.some((b) => b.paras.some((p) => p.includes('/uslugi/evakuator-vnedorozhnik/')))) throw new Error('prose link lost');

// калькулятор
const calcS = liveMain.indexOf('<div class="calc">');
if (calcS < 0) throw new Error('calc not found');
const calcE = findDivEnd(liveMain, calcS);
const calcHtml = liveMain.slice(calcS, calcE);
const calcHeading = clean(/<h3[^>]*>([\s\S]*?)<\/h3>/.exec(calcHtml)?.[1] || '');
const calcPs = [...calcHtml.matchAll(/<p class="muted"[^>]*>([\s\S]*?)<\/p>/g)].map((m) => m[1].trim());
if (!calcHeading || calcPs.length !== 2) throw new Error('calc content parse failed');
const calcLabelType = /<label for="calc-type"[^>]*>([\s\S]*?)<\/label>/.exec(calcHtml)?.[1].trim() || '';
const calcLabelKm = /<label for="calc-km"[^>]*>([\s\S]*?)<\/label>/.exec(calcHtml)?.[1].trim() || '';
const calcSelect = /<select id="calc-type">[\s\S]*?<\/select>/.exec(calcHtml)?.[0];
const calcRange = /<input id="calc-km"[^>]*>/.exec(calcHtml)?.[0];
const calcOutLabel = /<div class="muted"[^>]*>([\s\S]*?)<\/div>/.exec(calcHtml)?.[1].trim() || '';
const calcOut = /<div class="calc__out" id="calc-out">([\s\S]*?)<\/div>/.exec(calcHtml)?.[1].trim();
const calcBtn = /<a class="btn btn--primary btn--lg" href="([^"]+)">([\s\S]*?)<\/a>/.exec(calcHtml);
if (!calcLabelType || !calcLabelKm || !calcSelect || !calcRange || !calcOutLabel || !calcOut || !calcBtn) throw new Error('calc fields parse failed');
const calcScript = extractScript(liveMain, 'FREE_KM');

// форма «Рассчитать точно»
const cardS = liveMain.indexOf('<div class="card" style="padding:26px"');
if (cardS < 0) throw new Error('lead card not found');
const cardE = findDivEnd(liveMain, cardS);
const leadCardHtml = liveMain.slice(cardS, cardE);
const leadHeading = clean(/<h2[^>]*>([\s\S]*?)<\/h2>/.exec(leadCardHtml)?.[1] || '');
const leadSub = clean(/<p class="muted"[^>]*>([\s\S]*?)<\/p>/.exec(leadCardHtml)?.[1] || '');
const formS = leadCardHtml.indexOf('<form');
const formE = leadCardHtml.indexOf('</form>', formS) + '</form>'.length;
if (formS < 0 || formE < 7) throw new Error('lead form not found');
const leadFormHtml = leadCardHtml.slice(formS, formE);
const leadScript = extractScript(liveMain, 'ENDPOINT = "/api/lead.php"');
if (!leadHeading || !leadSub) throw new Error('lead card headings parse failed');

// FAQ
const faqTitle = clean(/<h2 class="section__title">([\s\S]*?)<\/h2>/.exec(liveMain)?.[1] || '');
const faqS = liveMain.indexOf('<div class="faq">');
if (!faqTitle || faqS < 0) throw new Error('faq not found');
const faqE = findDivEnd(liveMain, faqS);
const faqDetails = [...liveMain.slice(faqS, faqE).matchAll(/<details>([\s\S]*?)<\/details>/g)].map((m) => {
  const q = clean(/<summary>([\s\S]*?)<\/summary>/.exec(m[1])?.[1] || '');
  const a = clean(/<div class="faq__a">([\s\S]*?)<\/div>/.exec(m[1])?.[1] || '');
  if (!q || !a) throw new Error('faq item parse failed');
  return { q, a };
});
if (faqDetails.length !== 4) throw new Error('expected 4 FAQ items, got ' + faqDetails.length);

// ---------- оболочка (шапка, подвал, меню, cookie) ----------
const headerHtml = /<header class="topbar">[\s\S]*?<\/header>/.exec(liveHtml)?.[0];
const footerHtml = /<footer class="footer">[\s\S]*?<\/footer>/.exec(liveHtml)?.[0];
const mmenuStart = liveHtml.indexOf('<div class="mmenu"');
const cookieStart = liveHtml.indexOf('<div class="cookie"');
if (!headerHtml || !footerHtml || mmenuStart < 0 || cookieStart < 0) throw new Error('shell parse failed');
const mmenuHtml = liveHtml.slice(mmenuStart, findDivEnd(liveHtml, mmenuStart));
const cookieHtml = liveHtml.slice(cookieStart, findDivEnd(liveHtml, cookieStart));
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

// ---------- иконки и мобильная плашка ----------
const svgIcon = (body) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const ICONS = {
  phone: svgIcon('<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.3 1.8.6 2.6a2 2 0 0 1-.5 2.1L8.1 9.5a16 16 0 0 0 6 6l1.1-1.1a2 2 0 0 1 2.1-.5c.8.3 1.7.5 2.6.6a2 2 0 0 1 1.7 2Z"/>'),
  arrowDown: svgIcon('<path d="M12 5v14M6 13l6 6 6-6"/>'),
};
const callbar = `<div class="cn-callbar" id="cn-callbar-bar" aria-hidden="true">
    <div class="cn-callbar__txt"><strong>Круглосуточно</strong><span>Подача 15–20 минут</span></div>
    <a class="btn btn--primary cn-callbar__btn" href="tel:${PHONE_TEL}">${ICONS.phone} Позвонить</a>
  </div>`;
const callbarScript = `<script>
  (function () {
    var bar = document.getElementById('cn-callbar-bar');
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

// ---------- разметка нового <main> ----------
const mainRows = mainTable.rows.map(([name, price, note]) => `                <tr>
                  <td>${T(name)}</td>
                  <td>${T(price)}</td>
                  <td>${T(note)}</td>
                </tr>`).join('\n');
const extraRows = extraTable.rows.map(([name, price]) => `                <tr>
                  <td>${T(name)}</td>
                  <td>${T(price)}</td>
                </tr>`).join('\n');
const infoCards = proseBlocks.map((b) => `          <article class="cn-info__card">
            <h2>${T(b.title)}</h2>
${b.paras.map((p) => `            <p>${absLinks(typoHtmlFragment(p))}</p>`).join('\n')}
          </article>`).join('\n');
const faqItems = faqDetails.map((f) => `            <details>
              <summary>${T(f.q)}</summary>
              <div class="faq__a">${T(f.a)}</div>
            </details>`).join('\n');

const main = `<main id="main">
  <section class="cn-hero">
    <div class="cn-hero__bg" aria-hidden="true">
      <picture>
        <source type="image/webp" srcset="${BASE}/images/opt/hero-v2-800.webp 800w, ${BASE}/images/opt/hero-v2-1200.webp 1200w" sizes="100vw">
        <img src="${BASE}/images/hero-v2.jpg" alt="" width="1920" height="1280" fetchpriority="high" decoding="async">
      </picture>
    </div>
    <div class="cn-hero__scrim" aria-hidden="true"></div>
    <div class="container">
      <nav class="crumbs cn-crumbs" aria-label="Хлебные крошки">
        <a href="${PROD}/">Главная</a>
        <span class="crumbs__sep" aria-hidden="true">/</span>
        <span class="crumbs__cur" aria-current="page">Цены</span>
      </nav>
      ${crumbJsonLd}
      <div class="cn-hero__content">
        <h1>${T(h1Text)}</h1>
        <p class="cn-hero__lead">${T(leadText)}</p>
        <div class="cn-hero__actions">
          <a class="btn btn--primary btn--lg cn-btn" href="tel:${PHONE_TEL}">${ICONS.phone} Позвонить сейчас</a>
          <a class="btn btn--lg cn-btn cn-btn--ghost" href="#calc">Рассчитать стоимость ${ICONS.arrowDown}</a>
        </div>
      </div>
    </div>
  </section>

  <section class="cn-tariffs" id="tarify">
    <div class="container">
      <div class="cn-tariffs__grid">
        <div class="cn-card">
          <table class="cn-price-table">
            <thead>
              <tr>${mainTable.headers.map((h) => `<th>${T(h)}</th>`).join('')}</tr>
            </thead>
            <tbody>
${mainRows}
            </tbody>
          </table>
        </div>
        <div class="cn-card cn-card--extra">
          <h2>${T(extraHeading)}</h2>
          <table class="cn-price-table cn-price-table--extra">
            <thead>
              <tr>${extraTable.headers.map((h) => `<th>${T(h)}</th>`).join('')}</tr>
            </thead>
            <tbody>
${extraRows}
            </tbody>
          </table>
        </div>
      </div>
      <p class="cn-note">${T(noteText)}</p>
    </div>
  </section>

  <section class="cn-info">
    <div class="container">
      <div class="cn-info__grid">
${infoCards}
      </div>
    </div>
  </section>

  <section class="cn-interactive" id="calc">
    <div class="container">
      <div class="cn-interactive__grid">
        <div class="calc cn-calc">
          <h3>${T(calcHeading)}</h3>
          <p class="cn-calc__lead">${T(calcPs[0])}</p>
          <div class="cn-field">
            <label for="calc-type">${T(calcLabelType)}</label>
            ${typoHtmlFragment(calcSelect)}
          </div>
          <div class="cn-field">
            <label for="calc-km">${typoHtmlFragment(calcLabelKm).replace(/<\/b>\s*км/, '</b>&nbsp;км')}</label>
            ${calcRange}
          </div>
          <div class="cn-calc__out">
            <div class="cn-calc__label">${T(calcOutLabel)}</div>
            <div class="calc__out" id="calc-out">${T(calcOut)}</div>
          </div>
          <a class="btn btn--primary btn--lg" href="${calcBtn[1]}">${T(calcBtn[2])}</a>
          <p class="cn-calc__disc">${T(calcPs[1])}</p>
          ${calcScript}
        </div>
        <div class="cn-lead">
          <h2>${T(leadHeading)}</h2>
          <p class="cn-lead__sub">${T(leadSub)}</p>
          ${absLinks(typoHtmlFragment(leadFormHtml))}
          ${leadScript}
        </div>
      </div>
    </div>
  </section>

  <section class="cn-faq" id="faq">
    <div class="container">
      <h2 class="section__title">${T(faqTitle)}</h2>
      <div class="faq">
${faqItems}
      </div>
    </div>
  </section>
</main>`;

const html = `<!DOCTYPE html>
<html lang="ru">
${head}
${headAdd}
</head>
<body data-phone="+7 967 970 53 50">
  <a class="skip-link" href="#main">К содержанию</a>
  ${header}
${main}
${footer}
  ${mmenu}
  ${cookie}
  ${menuScript}
  ${cookieScript}
  ${callbar}
  ${callbarScript}
</body>
</html>
`;

fs.mkdirSync(path.join(ROOT, 'ceny-a'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'ceny-a', 'index.html'), html);
fs.copyFileSync(path.join(ROOT, 'src-overrides', 'ceny.css'), path.join(ROOT, '_astro', 'ceny.css'));
console.log(JSON.stringify({
  bytes: Buffer.byteLength(html),
  mainTariffs: mainTable.rows.length,
  extraServices: extraTable.rows.length,
  infoCards: proseBlocks.length,
  faq: faqDetails.length,
  cssBytes: fs.statSync(path.join(ROOT, '_astro', 'ceny.css')).size,
}));
