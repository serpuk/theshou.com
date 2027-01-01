// Are the guest pages complete in the nine languages that load on demand? (assets/guest-i18n.js; owner, 2 Jan 2027: guest pages from 7 to 16.)
// Every English text of the pages' tables (GUEST.texts(), read in a browser) must be in every assets/i18n/guest.<lang>.js with the same {names} and tags,
// each language has its word lists for typed questions, and no {en:…} table of a page is left out of GUEST.tables().
//   node .github/nightly/i18n/guest-check.js   → problems (exit 1); also run by render-smoke ("guest languages: …")
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..', '..', '..'), LANGS = ['pt', 'pl', 'ro', 'el', 'tr', 'ar', 'zh', 'ja', 'th'];
const PAGES = ['hotels/sample.html', 'apartments/u.html', 'apartments/sample.html', 'tips/venue.html'];
const ASK = ['wifi', 'checkout', 'checkin', 'luggage', 'emergency', 'parking', 'breakfast', 'dinner', 'bar', 'coffee', 'supermarket', 'pharmacy', 'transport', 'taxi', 'thanks'];
// Tables that hold no words for the guest (flags, places' own rows, the DEMO unit).
const NOT_TEXT = ['FLAG_SVG', 'LOCMAP'];
function load(lang) {
  const got = {}; vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'assets/i18n', `guest.${lang}.js`), 'utf8'), { GUEST: { add: (t, w) => { got.texts = t; got.words = w || {}; } } });
  return got;
}
async function texts(browser, base) {
  const all = new Set();
  await Promise.all(PAGES.map(async f => { const p = await browser.newPage(); await p.route(u => !u.href.startsWith(base), x => x.abort());
    await p.goto(`${base}/${f}`, { waitUntil: 'domcontentloaded' }); (await p.evaluate(() => Object.keys(GUEST.texts()))).forEach(k => all.add(k)); await p.close(); }));
  return [...all];
}
function unlisted() {
  const bad = [];
  for (const f of PAGES) { const s = fs.readFileSync(path.join(ROOT, f), 'utf8'), reg = (s.match(/GUEST\.tables\('page',function\(\)\{return \{([^}]*)\}/) || [])[1] || '', names = reg.split(',').map(x => x.split(':')[0].trim());
    for (const m of s.matchAll(/(?:const|var|let)\s+(\w+)\s*=\s*\{\s*(?:\/\/[^\n]*\n\s*)?(?:\w+\s*:\s*\{\s*)?en\s*:/g)) if (!names.includes(m[1]) && !NOT_TEXT.includes(m[1])) bad.push(`${f}: table ${m[1]} is not in GUEST.tables()`); }
  return bad;
}
function problems(list) {
  const names = s => (s.match(/\{\w+\}/g) || []).sort().join(), tags = s => (s.match(/<\/?[a-z][^>]*>/g) || []).sort().join(), bad = unlisted();
  for (const l of LANGS) { const d = load(l), plain = k => k.replace(/@[\w.]+$/, '');
    for (const k of list) { const v = d.texts[k]; if (typeof v !== 'string' || !v.trim()) bad.push(`${l}: missing "${k.slice(0, 70)}"`); else if (names(v) !== names(k) || tags(v) !== tags(k)) bad.push(`${l}: {names} or tags differ in "${k.slice(0, 70)}"`); }
    for (const k in d.texts) if (!list.includes(plain(k))) bad.push(`${l}: not used any more: "${k.slice(0, 70)}"`);
    for (const k of ASK) if (!((d.words.ask || {})[k] || []).length) bad.push(`${l}: no words for ${k}`);
    if (((d.words.broken || []).length) < 5) bad.push(`${l}: no words for something broken`); }
  return bad;
}
const pseudo = list => `GUEST.add(${JSON.stringify(Object.fromEntries(list.map(k => [k, `⟦${k}⟧`])))},{});`;
module.exports = { LANGS, PAGES, texts, problems, pseudo, load };
if (require.main === module) (async () => {
  const http = require('http'), { chromium } = require('playwright');
  const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : 'text/html; charset=utf-8' }); fs.createReadStream(f).pipe(r); }).listen(0);
  const b = await chromium.launch(), list = await texts(b, `http://localhost:${srv.address().port}`), bad = problems(list); await b.close(); srv.close();
  console.log(`${list.length} texts × ${LANGS.length} languages, ${bad.length} problems`); bad.slice(0, 40).forEach(x => console.log('  ' + x)); process.exitCode = bad.length ? 1 : 0;
})();
