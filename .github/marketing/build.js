// The marketing pages in other languages (owner, 2 Jan 2027: one page per language, its own address, not one per country).
// The ENGLISH page is the source; this writes fr/…, nl/…, de/… from it: real pages with the text in them, for visitors and Google.
//   node .github/marketing/build.js           → write them (needs Chromium through playwright)
//   node .github/marketing/build.js --check   → fail when a page is not what the sources give (also a render check: "marketing languages")
//   node .github/marketing/build.js --keys    → every English text that needs a translation, as JSON
// Translations: .github/marketing/<lang>.json = { "English text": "translation" } (HTML inside a sentence stays in the key, as in assets/i18n.js).
// In a page's scripts: /*t*/'English text' = translated at build time; /*tmap*/['A','B'] = a lookup of the backend's sentences.
// data-no-i18n = leave alone; data-translated-only = shown on the translated pages only. Never edit fr/ nl/ de/ by hand.
const fs = require('fs'), path = require('path');
const SITE = 'https://theshou.com';   // tipshou.com has a copy of this file: only SITE, PAGES and SERVICE differ
const ROOT = path.join(__dirname, '../..'), LANGS = ['fr', 'nl', 'de'];
const PAGES = { '/hotels': 'hotels.html', '/hotels/pricing': 'hotels/pricing.html', '/apartments': 'apartments.html', '/apartments/pricing': 'apartments/pricing.html' };
// Read by a native speaker and approved by the owner → indexed: no noindex, and hreflang on every version. Until then a page is public but noindex.
const INDEXED = [];
// Pages that follow ?lang= themselves (assets/i18n.js).
const SERVICE = ['/start', '/signin', '/hotels/apply', '/hotels/dashboard', '/apartments/dashboard'];
const outFile = (url, l) => url === '/' ? `${l}.html` : `${l}${url}.html`;
const dict = l => { const f = path.join(__dirname, l + '.json'); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {}; };

// Runs in the browser: the page's HTML → { html, used: every English text, missing } (lang 'en' = only collect).
function work({ src, url, lang, D, cfg }) {
  const doc = new DOMParser().parseFromString(src, 'text/html'), used = {}, missing = {};
  const squash = s => String(s).replace(/\s+/g, ' ').trim(), letters = /[A-Za-z]{2}|^e\.g\. /;
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), un = s => { const t = doc.createElement('textarea'); t.innerHTML = s; return t.value; };
  const tr = k => { used[k] = 1; if (lang === 'en') return null; if (Object.prototype.hasOwnProperty.call(D, k)) return D[k]; missing[k] = 1; return null; };
  const text = s => { const v = tr(esc(squash(s))); return v == null ? null : un(v); };
  // prices on their own: €49 → 49 € / € 49
  const price = s => lang === 'en' ? s : s.replace(/€(\d[\d,]*(?:\.\d+)?)/g, (m, n) => { n = n.replace(/,/g, ' ').replace('.', ',').replace(' ', lang === 'fr' ? ' ' : '.'); return lang === 'nl' ? '€ ' + n : n + ' €'; }).replace(/^(\s*)(\d+)\.(\d\d)(\s*)$/, '$1$2,$3$4');
  const PIECES = 'button,input,select,textarea,label,p,div,ul,li,h1,h2,h3,svg,img,i[style],[data-no-i18n],[id]';
  const walk = el => {
    if (el.nodeType !== 1 || /^(SCRIPT|STYLE|IFRAME|svg|NOSCRIPT)$/.test(el.tagName) || el.hasAttribute('data-no-i18n') || el.hasAttribute('data-langs')) return;
    for (const a of ['placeholder', 'title', 'aria-label', 'alt']) { const v = el.getAttribute(a); if (v && letters.test(v) && !/^https?:\S*$|^\S+@\S+$/.test(v)) { const t = text(v); if (t != null) el.setAttribute(a, t); } }
    const own = [...el.childNodes].some(c => c.nodeType === 3 && letters.test(c.nodeValue));
    if (own && !el.querySelector(PIECES)) { const h = squash(el.innerHTML), v = tr(h); if (v != null) el.innerHTML = v; return; }
    for (const n of [...el.childNodes]) { if (n.nodeType === 1) walk(n);
      else if (n.nodeType === 3) { if (letters.test(n.nodeValue)) { const v = text(n.nodeValue); if (v != null) n.nodeValue = n.nodeValue.replace(/^(\s*)[\s\S]*?(\s*)$/, (m, a, b) => a + v + b); } else n.nodeValue = price(n.nodeValue); } }
  };
  walk(doc.body);
  const ti = text(doc.title); if (ti != null) doc.title = ti;
  doc.querySelectorAll('meta[name=description],meta[property="og:title"],meta[property="og:description"],meta[name^="twitter:"]').forEach(m => { const c = m.getAttribute('content'); if (/image|card|site/.test(m.getAttribute('name') || '')) return; const v = text(c); if (v != null) m.setAttribute('content', v); });
  const loc = (p, l = lang) => l === 'en' ? p : '/' + l + (p === '/' ? '' : p);   // the address of a page in a language
  // JSON-LD: the same sentences, the addresses of this version
  const here = u => { if (!String(u).startsWith(cfg.site + '/')) return u; const p = u.slice(cfg.site.length), q = p.split('#')[0]; return cfg.pages.includes(q) ? cfg.site + loc(q) + p.slice(q.length) : u; };
  const ld = v => { if (Array.isArray(v)) return v.map(ld); if (v && typeof v === 'object') { const o = {}; for (const k in v) { const x = v[k];
    o[k] = typeof x !== 'string' ? ld(x) : /^(url|@id)$/.test(k) ? here(x) : /^(name|text|description|serviceType|audienceType|unitText)$/.test(k) && / /.test(x) ? (text(x) ?? x) : x; } return o; } return v; };
  doc.querySelectorAll('script[type="application/ld+json"]').forEach(s => { s.textContent = '\n' + JSON.stringify(ld(JSON.parse(s.textContent))).replace(/</g, '\\u003c') + '\n'; });
  // scripts
  const q = s => "'" + s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/<\//g, '<\\/') + "'", lit = s => (0, eval)(s), LIT = "'(?:[^'\\\\\\n]|\\\\.)*'";
  doc.querySelectorAll('script:not([src]):not([type])').forEach(s => { s.textContent = s.textContent
    .replace(new RegExp('/\\*t\\*/(' + LIT + ')', 'g'), (m, a) => { const v = tr(lit(a)); return v == null ? m : q(v); })
    .replace(new RegExp('/\\*tmap\\*/\\[((?:\\s*' + LIT + ',?)+)\\]', 'g'), (m, a) => { const L = lit('[' + a + ']'), o = {}; L.forEach(k => { const v = tr(k); if (v != null) o[k] = v; }); return lang === 'en' ? m : JSON.stringify(o).replace(/<\//g, '<\\/'); }); });
  if (lang === 'en') return { used: Object.keys(used) };
  // this version's own addresses and links
  doc.documentElement.lang = lang;
  doc.querySelectorAll('[data-translated-only]').forEach(e => e.removeAttribute('hidden'));
  doc.querySelectorAll('link[rel=canonical]').forEach(e => e.setAttribute('href', here(e.getAttribute('href'))));
  doc.querySelectorAll('meta[property="og:url"]').forEach(e => e.setAttribute('content', here(e.getAttribute('content'))));
  doc.querySelectorAll('a[href]').forEach(a => { if (a.closest('[data-langs]')) return; const h = a.getAttribute('href'), m = /^(https:\/\/[^\/?#]+)?(\/[^?#]*)(\?[^#]*)?(#.*)?$/.exec(h); if (!m) return;
    if ((!m[1] || m[1] === cfg.site) && cfg.pages.includes(m[2])) a.setAttribute('href', (m[1] || '') + loc(m[2]) + (m[3] || '') + (m[4] || ''));
    else if ((m[1] || cfg.site) === 'https://theshou.com' && cfg.service.includes(m[2])) a.setAttribute('href', (m[1] || '') + m[2] + (m[3] ? m[3] + '&' : '?') + 'lang=' + lang + (m[4] || '')); });
  doc.querySelectorAll('[data-langs] div > *').forEach(e => { const l = e.getAttribute('lang'), x = doc.createElement(l === lang ? 'b' : 'a'); x.textContent = e.textContent; x.setAttribute('lang', l);
    if (l === lang) { x.setAttribute('aria-current', 'true'); const sm = e.closest('[data-langs]').querySelector('summary'); sm.textContent = l.toUpperCase(); sm.setAttribute('aria-label', e.textContent); }
    else { x.setAttribute('href', loc(url, l)); x.setAttribute('hreflang', l); } e.replaceWith(x); });
  doc.querySelectorAll('[data-en-only]').forEach(e => e.remove());
  doc.querySelectorAll('meta[name=robots],link[rel=alternate][hreflang]').forEach(e => e.remove());
  const canon = doc.querySelector('link[rel=canonical]');
  if (!cfg.indexed.includes(lang)) canon.insertAdjacentHTML('beforebegin', '<meta name="robots" content="noindex,follow">\n');
  else canon.insertAdjacentHTML('afterend', cfg.alternates(url));
  return { html: '<!doctype html>\n<!-- Written by .github/marketing/build.js from the English page: change that page or .github/marketing/' + lang + '.json, never this file. -->\n' + doc.documentElement.outerHTML + '\n', missing: Object.keys(missing), used: Object.keys(used) };
}

async function run(browser) {
  const pg = await browser.newPage(), out = {}, used = new Set(), missing = {};
  const call = (url, lang) => pg.evaluate(`(${work})(Object.assign(${JSON.stringify({ src: fs.readFileSync(path.join(ROOT, PAGES[url]), 'utf8'), url, lang, D: dict(lang) })},{cfg:{site:${JSON.stringify(SITE)},pages:${JSON.stringify(Object.keys(PAGES))},service:${JSON.stringify(SERVICE)},indexed:${JSON.stringify(INDEXED)},
    alternates:u=>['en'].concat(${JSON.stringify(INDEXED)}).map(l=>'\\n<link rel="alternate" hreflang="'+l+'" href="${SITE}'+(l==='en'?u:'/'+l+(u==='/'?'':u))+'">').join('')+'\\n<link rel="alternate" hreflang="x-default" href="${SITE}'+u+'">'}}))`);
  for (const url of Object.keys(PAGES)) { (await call(url, 'en')).used.forEach(k => used.add(k));
    for (const l of LANGS) { const r = await call(url, l); out[outFile(url, l)] = r.html; (missing[l] = missing[l] || new Set()); r.missing.forEach(k => missing[l].add(k)); } }
  await pg.close();
  const problems = [];
  for (const l of LANGS) { const d = dict(l), tags = s => (s.match(/<\/?[a-z][^>]*>/g) || []).map(x => x.replace(/ (aria-label|title|alt)="[^"]*"/g, '')).sort().join(), names = s => (s.match(/\{\w+\}/g) || []).sort().join();
    missing[l].forEach(k => problems.push(`${l}: no translation of "${k.slice(0, 90)}"`));
    for (const k in d) { if (!used.has(k)) problems.push(`${l}: not used any more: "${k.slice(0, 90)}"`); else if (tags(k) !== tags(d[k]) || names(k) !== names(d[k])) problems.push(`${l}: tags or {names} differ in "${k.slice(0, 90)}"`); } }
  return { out, used: [...used], problems };
}
module.exports = { run, PAGES, LANGS, INDEXED, ROOT };
if (require.main === module) (async () => {
  const { chromium } = require('playwright'), b = await chromium.launch(), r = await run(b); await b.close();
  if (process.argv.includes('--keys')) return console.log(JSON.stringify(r.used, null, 1));
  const check = process.argv.includes('--check'), old = [];
  for (const f in r.out) { const p = path.join(ROOT, f); if (check) { if (!fs.existsSync(p) || fs.readFileSync(p, 'utf8') !== r.out[f]) old.push(f); } else { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, r.out[f]); } }
  console.log(`${Object.keys(r.out).length} pages, ${r.used.length} texts, ${r.problems.length} problems${old.length ? ', not up to date: ' + old.join(', ') : ''}`);
  r.problems.slice(0, 40).forEach(x => console.log('  ' + x)); process.exitCode = r.problems.length || old.length ? 1 : 0;
})();
