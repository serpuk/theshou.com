// Nightly static checks for theshou.com (copied from shou-landing's, 2026-12-20) (run by .github/workflows/nightly-pages.yml).
//   node .github/nightly/check-pages.js
// 1. Every inline <script> of every tracked .html page compiles (vm.Script —
//    compiled, never run). A broken inline script fails silently in the browser.
// 2. Every JSON-LD block parses.
// 3. apartments/sample.html and u.html don't drift further apart (see MIRROR_BASELINE).
// 4. No leftover merge-conflict markers in any tracked text file.
const fs = require('fs'), vm = require('vm'), { execSync } = require('child_process');

const files = execSync('git ls-files', { encoding: 'utf8' }).split('\n').filter(Boolean);
const errors = [];

// 5. Every public page feeds the admin's Traffic panel (shou-backend api/hit.js, 2026-12-26): the cookieless counter
//    script (a copy of shou-backend api/_shared/hit-script.js hitScript('theshou.com')). Signed-in tools, invoices,
//    flyers (print) and the 404 page are left out on purpose.
const NO_COUNTER = /^(404\.html|(hotels|apartments)\/(dashboard|invoice|flyer[\w-]*|demo-generator)\.html|tips\/(dashboard|cards)\.html)/;
for (const f of files.filter(x => x.endsWith('.html') && !NO_COUNTER.test(x) && !x.startsWith('.github/'))) {
  const s = fs.readFileSync(f, 'utf8');
  if (!s.includes('shou-backend.vercel.app/api/hit') || !s.includes('S="theshou.com"')) errors.push(`${f}: the visitor counter script is missing (admin Traffic)`);
}
let scripts = 0, jsonld = 0, mirrorNote = 'mirror not checked';

for (const f of files.filter(x => x.endsWith('.html'))) {
  const s = fs.readFileSync(f, 'utf8');
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(s))) {
    const attrs = m[1], code = m[2];
    if (/\bsrc\s*=/.test(attrs) || !code.trim()) continue;
    const line = s.slice(0, m.index).split('\n').length;
    if (/application\/ld\+json/i.test(attrs)) {
      jsonld++;
      try { JSON.parse(code); } catch (e) { errors.push(`${f}:${line} JSON-LD: ${e.message}`); }
      continue;
    }
    if (/type\s*=\s*["']?(module|text\/template|application\/json)/i.test(attrs)) continue;
    scripts++;
    try { new vm.Script(code, { filename: `${f}:${line}` }); }
    catch (e) { errors.push(`${f}:${line} script: ${e.message}`); }
  }
}

// Shared page scripts under assets/ (hotel-stay-planner, 2026-12-18: stay-planner.js is loaded by the apartments
// guide AND the hotel guest page — a syntax error there breaks both silently).
for (const f of files.filter(x => /^assets\/[^/]+\.js$/.test(x))) {
  scripts++;
  try { new vm.Script(fs.readFileSync(f, 'utf8'), { filename: f }); } catch (e) { errors.push(`${f} script: ${e.message}`); }
}

// 5. IndexNow key file (backend api/_shared/indexnow.js, 2026-12-05): exactly one /<32 hex>.txt at the root whose
//    content is its own name — Bing refuses the ingest's notifications for theshou.com without it.
const keyFiles = files.filter(f => /^[0-9a-f]{32}\.txt$/.test(f));
if (keyFiles.length !== 1) errors.push(`IndexNow: expected one <key>.txt at the root, found ${keyFiles.length}`);
else if (fs.readFileSync(keyFiles[0], 'utf8').trim() !== keyFiles[0].slice(0, 32)) errors.push(`IndexNow: ${keyFiles[0]} does not hold its key`);

// 6b. No shou.be email address on a hotel / apartment page either (owner, 2026-12-20: hotels@, apartments@, privacy@theshou.com exist).
for (const f of files.filter(x => x.endsWith('.html') && /^(hotels|apartments|tips)(\.html$|\/)|^(terms|dpa|privacy-guests|privacy)\.html$/.test(x))) {
  const m = fs.readFileSync(f, 'utf8').match(/[a-z0-9._-]+@shou\.be\b/i);
  if (m) errors.push(`${f}: shows the shou.be address ${m[0]} (use the theshou.com one)`);
}

// 6. No shou.be pages (owner, 2026-12-20: hotels + apartments moved to theshou.com): no theshou.com page links or
//    points (href, src, canonical, og:url, script strings) at a shou.be PAGE. Email addresses (…@shou.be), the
//    Instagram handle, schema.org sameAs and code comments don't count. A Belgian EVENT page link (shou.be/e/…)
//    would also be a shou.be page, so it fails too.
// Only the hotel / apartment pages: the home and city pages link Belgium's own pages on shou.be on purpose.
const BIZ = /^(hotels|apartments|tips)(\.html$|\/)|^(terms|dpa|privacy-guests)\.html$/;
for (const f of files.filter(x => x.endsWith('.html') && BIZ.test(x))) {
  const lines = fs.readFileSync(f, 'utf8').split('\n');
  lines.forEach((l, i) => {
    if (/^\s*(\/\/|\/\*|\*)/.test(l) || /"sameAs"/.test(l)) return;
    const hits = (l.match(/https?:\/\/(www\.)?shou\.be(\/[^"' )<>`]*)?|['"`]shou\.be\/[^"'`]*/g) || []);
    if (hits.length) errors.push(`${f}:${i + 1} links shou.be: ${hits.slice(0, 2).join(', ')}`);
  });
}

// Mirror: sample.html = u.html on the demo unit. They are not byte-identical (the
// sample has its own loader + demo data and fewer comments), so count the differing
// non-comment lines after </head> and fail when that GROWS past the baseline — a
// change made to one file and not the other. Raise MIRROR_BASELINE (with a note in
// the commit) only for an intended sample-only change.
const MIRROR_BASELINE = 56;   // 2026-11-23
if (files.includes('apartments/u.html') && files.includes('apartments/sample.html')) {
  const strip = f => fs.readFileSync(f, 'utf8').split(/<\/head>/i)[1].split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n') + '\n';
  const tmp = require('os').tmpdir(), a = tmp + '/mirror-u.txt', b = tmp + '/mirror-s.txt';
  fs.writeFileSync(a, strip('apartments/u.html')); fs.writeFileSync(b, strip('apartments/sample.html'));
  let diff = '';
  try { execSync(`diff ${a} ${b}`, { encoding: 'utf8' }); } catch (e) { diff = e.stdout || ''; }
  const n = diff.split('\n').filter(l => /^[<>]/.test(l)).length;
  mirrorNote = `mirror drift ${n} lines (baseline ${MIRROR_BASELINE})`;
  if (n > MIRROR_BASELINE) errors.push(`apartments/u.html and sample.html drifted apart: ${n} differing lines > baseline ${MIRROR_BASELINE}. Make the same change in both (CLAUDE.md), or raise MIRROR_BASELINE if the difference is intended.\n${diff.split('\n').slice(0, 30).join('\n')}`);
}

for (const f of files) {
  if (!/\.(html|js|css|json|txt|md|xml)$/.test(f)) continue;
  const s = fs.readFileSync(f, 'utf8');
  if (/^(<<<<<<<|>>>>>>>) /m.test(s) || /^=======$/m.test(s) && /^<<<<<<< /m.test(s)) errors.push(`${f}: merge-conflict markers`);
}

const out = `### Page checks — ${errors.length ? errors.length + ' problem(s)' : 'all passed'}\n\n` +
  `${scripts} inline scripts compiled, ${jsonld} JSON-LD blocks parsed, ${mirrorNote}, no conflict markers.\n\n` +
  (errors.length ? errors.map(e => '- ❌ ' + e).join('\n') + '\n' : '');
console.log(out);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, out);
process.exit(errors.length ? 1 : 0);
