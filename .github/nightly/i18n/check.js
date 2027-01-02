// Are the translations of the service pages complete? (assets/i18n.js; owner, 1 Jan 2027: 16 languages.) Every English text a page can show —
// T('…') / T.n('…') in its scripts, its static text (read in a browser by I18N.collect()), the backend's messages — must be in every
// language's dictionary, with the same {names} and tags and the right number of plural forms.
//   node .github/nightly/i18n/check.js           → problems (exit 1); also run by render-smoke ("translations complete")
//   node .github/nightly/i18n/check.js --keys    → the English keys as JSON (for translators)
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..', '..', '..');
const DICTS = { places: { pages: ['signin.html', 'start.html', 'hotels/apply.html', 'tips/dashboard.html', 'tips/cards.html'], scripts: ['assets/tips-section.js'] },
  // base: loaded too on these pages — a text it already has isn't translated twice.
  hotel: { base: 'places', pages: ['hotels/dashboard.html'], scripts: ['assets/pick-photo.js'] },
  apartments: { base: 'places', pages: ['apartments/dashboard.html'], scripts: ['assets/pick-photo.js'] } };
const LANGS = ['fr', 'nl', 'de', 'es', 'it', 'pt', 'pl', 'ro', 'el', 'tr', 'uk', 'ar', 'zh', 'ja', 'th'];
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const LIT = /\bT(?:\.n)?\(\s*('(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*")/g;
const literals = src => [...src.matchAll(LIT)].map(m => vm.runInNewContext(m[1]));
// pageTexts(file) → the static texts (needs a browser: passed in).
async function keys(dict, pageTexts) {
  const d = DICTS[dict], out = new Set(require('./server-messages')[dict] || []);
  for (const f of [...d.pages, ...d.scripts]) literals(read(f)).forEach(k => out.add(k));
  for (const f of d.pages) (await pageTexts(f)).forEach(k => out.add(k));
  const had = d.base ? load(d.base, 'fr') || {} : {};
  return [...out].filter(k => !(k in had) && !/^(Tip (&|&amp;) Shou|https?:\S*|\S+@\S+)$/.test(k));
}
function load(dict, lang) {
  const f = path.join(ROOT, 'assets/i18n', `${dict}.${lang}.js`), got = {};
  if (!fs.existsSync(f)) return null;
  vm.runInNewContext(fs.readFileSync(f, 'utf8'), { I18N: { add: o => Object.assign(got, o) } });
  return got;
}
const FORMS = { pl: 3, uk: 3, ro: 3, ar: 6, zh: 1, ja: 1, th: 1 };
const names = (s, plural) => [...new Set(s.match(/\{\w+\}/g) || [])].filter(x => !plural || x !== '{n}').sort().join(), tags = s => (s.match(/<\/?[a-z][^>]*>/g) || []).sort().join();
function problems(dict, lang, list) {
  const d = load(dict, lang), bad = [];
  if (!d) return [`${lang}: no dictionary`];
  for (const k of list) {
    const v = d[k];
    if (typeof v !== 'string' || !v.trim()) { bad.push(`${lang}: missing "${k.slice(0, 80)}"`); continue; }
    const plural = /\|/.test(k) && /\{n\}/.test(k), parts = plural ? v.split('|') : [v], en = plural ? k.split('|')[1] : k;
    if (plural && parts.length !== (FORMS[lang] || 2)) bad.push(`${lang}: ${parts.length} plural forms, not ${FORMS[lang] || 2}: "${k.slice(0, 60)}"`);
    for (const p of parts) {
      if (names(p, plural) !== names(en, plural)) bad.push(`${lang}: {names} differ in "${k.slice(0, 60)}"`);
      if (tags(p) !== tags(en) && !(plural && tags(p) === '')) bad.push(`${lang}: tags differ in "${k.slice(0, 60)}"`);
    }
    if (/"/.test(v.replace(/<[^>]*>/g, ''))) bad.push(`${lang}: a straight " in "${k.slice(0, 60)}" (it breaks attributes)`);
  }
  for (const k of Object.keys(d)) if (!list.includes(k)) bad.push(`${lang}: not used any more: "${k.slice(0, 80)}"`);
  return bad;
}
// Every static English text of a page, read by I18N.collect() from the page as it is written (its scripts not run).
const pageTexts = (browser, base) => async f => {
  const p = await browser.newPage(); await p.route(u => !u.href.startsWith(base), x => x.abort());
  await p.goto(`${base}/${f}?lang=en`, { waitUntil: 'domcontentloaded' });
  const k = await p.evaluate(async () => { const t = await (await fetch(location.pathname)).text(); document.body.replaceWith(new DOMParser().parseFromString(t, 'text/html').body); return I18N.collect(); });
  await p.close(); return k;
};
// A made-up language: every text in ⟦ ⟧, so a visible text outside them never went through T().
const pseudo = list => `I18N.add(${JSON.stringify(Object.fromEntries(list.map(k => [k, /\|/.test(k) && /\{n\}/.test(k) ? k.split('|').map(x => `⟦${x}⟧`).join('|') : `⟦${k}⟧`])))});`;
// Runs in the page: the visible texts outside ⟦ ⟧ (a pair may span several elements), block by block.
const leaks = () => {
  const blocks = new Map(), w = document.createTreeWalker(document.body, 4); let n, depth = 0;
  while ((n = w.nextNode())) { const e = n.parentElement; if (!e || e.closest('script,style,[data-no-i18n]')) continue;
    let out = ''; for (const c of n.nodeValue) { if (c === '⟦') depth++; else if (c === '⟧') depth--; else if (!depth) out += c; }
    if (!out || !(e.closest('select') || e).getClientRects().length) continue;
    if (e.tagName === 'OPTION') { blocks.set(n, out); continue; }
    let b = e; while (b.parentElement && getComputedStyle(b).display.startsWith('inline')) b = b.parentElement; blocks.set(b, (blocks.get(b) || '') + out); }
  document.querySelectorAll('[placeholder],[title],[aria-label],img[alt]').forEach(e => { if (!e.closest('[data-no-i18n]') && e.getClientRects().length) for (const k of ['placeholder', 'title', 'aria-label', 'alt']) { const v = e.getAttribute(k); if (v && !v.includes('⟦')) blocks.set(e.outerHTML + k, v); } });
  return [...blocks.values()].map(x => x.replace(/\s+/g, ' ').trim()).filter(x => /[A-Za-z]{2}/.test(x));
};
module.exports = { DICTS, LANGS, keys, problems, load, literals, pageTexts, pseudo, leaks };
if (require.main === module) (async () => {
  const http = require('http'), { chromium } = require('playwright');
  const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : 'text/html; charset=utf-8' }); fs.createReadStream(f).pipe(r); }).listen(0);
  const b = await chromium.launch(), texts = pageTexts(b, `http://localhost:${srv.address().port}`);
  let code = 0;
  for (const dict of Object.keys(DICTS)) { const list = await keys(dict, texts);
    if (process.argv.includes('--keys')) { console.log(JSON.stringify(list, null, 1)); continue; }
    const bad = LANGS.flatMap(l => problems(dict, l, list)); console.log(`${dict}: ${list.length} texts × ${LANGS.length} languages, ${bad.length} problems`); bad.slice(0, 60).forEach(x => console.log('  ' + x)); if (bad.length) code = 1; }
  await b.close(); srv.close(); process.exitCode = code;
})();
