// Concierge QA runner (theshou plan P1.3 "the 100-question QA passes", 2026-11-27).
//
// Asks every question in questions.js on the REAL hotel guest page (hotels/sample.html,
// served from this repo; demo hotel 'sample-hotel'), the way a guest types it, and
// scores the answer (score.js). Reads come from production shou-backend: the hotel's
// recommendations, the live AI search and the concierge's AI sentences — so a run
// COSTS MONEY (≈ 60 AI searches ≈ €0.30–0.50). Never nightly; run by hand:
//   Actions → Concierge QA → Run workflow    or
//   node .github/qa/concierge-qa.js [--page=hotel|apartment] [--only=events] [--limit=20]
// --page=apartment asks the apartment guest guide (apartments/sample.html, unit
// 'shou-sample', welcome book from APT_FIXTURE; ~16 searches ≈ €0.10–0.15).
// --page=hotel-abroad asks the same hotel page for a test hotel in London and one in Paris
// (questions.js ABROAD_HOTELS; ~30 searches) and scores with scoreAbroad (no Belgian event,
// the city's own day). It refuses to run unless the test hotels load with their country (--city=london,paris,amsterdam picks).
// Writes are stubbed (question log, usage beacons, guest requests). The demo hotel's
// "At the hotel" facts are replaced by FIXTURE so the answers can be checked. Search
// calls carry x-shou-caller: qa (the admin AI-usage panel counts them apart).
// Output: a markdown report (stdout + $GITHUB_STEP_SUMMARY) and qa-report-<page>.json.
// Exit 1 when fewer than THRESHOLD of the answers pass.

const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const { QUESTIONS, FIXTURE, APT_QUESTIONS, APT_FIXTURE, ABROAD_QUESTIONS, ABROAD_HOTELS, ABROAD_CITIES } = require('./questions');
const S = require('./score');

const ROOT = path.resolve(__dirname, '..', '..');
const API = 'https://shou-backend.vercel.app/api';
const PORT = 8910;
const THRESHOLD = 0.9;
const arg = k => { const a = process.argv.find(x => x.startsWith(`--${k}=`)); return a ? a.split('=')[1] : null; };

const srv = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); }
  r.setHeader('Content-Type', f.endsWith('.html') ? 'text/html; charset=utf-8' : f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream');
  fs.createReadStream(f).pipe(r);
}).listen(PORT);

const PAGES = {
  hotel: { path: '/hotels/sample.html?slug=sample-hotel', label: 'hotels/sample.html (sample-hotel, Brussels)', qs: QUESTIONS, ask: '#tabAskBtn', input: '#chatInput' },
  apartment: { path: '/apartments/sample.html', label: 'apartments/sample.html (shou-sample, Brussels)', qs: APT_QUESTIONS, ask: '#tAsk', input: '#ci' },
  'hotel-abroad': { abroad: true, label: 'hotels/sample.html (test hotels in London, Paris + Amsterdam; --city= to pick)', qs: ABROAD_QUESTIONS, ask: '#tabAskBtn', input: '#chatInput' },
};

async function main() {
  const P = PAGES[arg('page') || 'hotel'];
  if (!P) throw new Error('--page must be hotel, apartment or hotel-abroad');
  let qs = P.qs;
  // --city=london,paris (2026-12-27): only those cities' questions and test hotels — London + Paris still run before Amsterdam is seeded.
  const cities = P.abroad && arg('city') ? arg('city').split(',').map(c => c.trim()).filter(Boolean) : null;
  if (cities) {
    const bad = cities.filter(c => !ABROAD_CITIES[c]);
    if (bad.length) throw new Error(`--city: unknown ${bad.join(', ')} (known: ${Object.keys(ABROAD_CITIES).join(', ')})`);
    qs = qs.filter(q => cities.includes(q.city));
  }
  if (P.abroad) {
    const missing = Object.keys(ABROAD_CITIES).filter(c => (!cities || cities.includes(c)) && !ABROAD_HOTELS[c]);
    if (missing.length) throw new Error(`--page=hotel-abroad needs a test hotel in ${missing.join(', ')} (questions.js ABROAD_HOTELS — an owner decision); nothing was asked`);
    // Each test hotel must exist with its city's country before any paid search (one free read each).
    for (const [city, slug] of Object.entries(ABROAD_HOTELS).filter(([c]) => !cities || cities.includes(c))) {
      const r = await fetch(`${API}/hotel-portal`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'public_content', slug }) });
      const h = r.ok ? ((await r.json().catch(() => ({}))).hotel || null) : null;
      if (!h || h.country !== ABROAD_CITIES[city].country) throw new Error(`test hotel '${slug}' (${city}) ${h ? `is in ${h.country}, not ${ABROAD_CITIES[city].country}` : `not found (HTTP ${r.status})`}: run shou-backend seed-sample-hotels-abroad.js --write first; nothing was asked`);
    }
  }
  if (arg('only')) qs = qs.filter(q => q.kind === arg('only'));
  if (arg('id')) qs = qs.filter(q => arg('id').split(',').includes(q.id));   // re-ask single questions
  if (arg('limit')) qs = qs.slice(0, Number(arg('limit')));
  const browser = await chromium.launch();
  const ctx = { today: S.bxDay(), hotel: null, picks: {} };
  const results = [];
  let searches = 0;

  // One page per UI language; questions asked one after another, like a guest.
  const byUi = {};
  for (const q of qs) { const k = P.abroad ? `${q.city}|${q.ui}` : q.ui; (byUi[k] = byUi[k] || []).push(q); }
  for (const list of Object.values(byUi)) {
    const ui = list[0].ui, city = P.abroad ? list[0].city : null;
    if (city) Object.assign(ctx, { today: S.localDay(ABROAD_CITIES[city].tz), hotel: null, picks: {} });   // the city's own day
    const pg = await browser.newPage({ viewport: { width: 390, height: 900 }, locale: ui });
    const errs = [];
    pg.on('pageerror', e => errs.push(e.message));
    let lastSearch = null;
    await pg.route('**/*', async route => {
      try {
        const rq = route.request(), u = rq.url();
        if (u.startsWith(`http://localhost:${PORT}`)) return route.continue();
        if (/googletagmanager|facebook|vercel-insights|_vercel\/insights/.test(u)) return route.abort();
        if (/[?&]ph=/.test(u)) return route.abort();   // Google photos of picks: billed per load, not what QA checks
        if (u.startsWith(API + '/track')) return route.fulfill({ contentType: 'application/json', body: '{"ok":true}' });
        // Apartment guide: the unit (GET) with the welcome book from the fixture; every POST
        // (question log, usage, requests) stubbed.
        if (u.startsWith(API + '/apt')) {
          if (rq.method() !== 'GET') return route.fulfill({ contentType: 'application/json', body: '{"ok":true}' });
          if (/[?&]slug=/.test(u)) {
            const real = await route.fetch(); const j = await real.json();
            const unit = j && j.unit;
            if (unit) {
              unit.content = unit.content || {};
              unit.content.welcome = APT_FIXTURE.welcome;
              delete unit.content.departure;            // the plain check-out answer, not the departure checklist
              for (const tr of Object.values(unit.content.i18n || {}))   // the host's translations of the REAL welcome book
                for (const k of Object.keys(APT_FIXTURE.welcome)) if (tr) delete tr[k];
              ctx.hotel = { lat: unit.lat, lng: unit.lng };
              for (const [k, arr] of Object.entries(unit.content.picks || {})) ctx.picks[k] = (arr || []).map(p => p && p.n).filter(Boolean);
            }
            return route.fulfill({ contentType: 'application/json', body: JSON.stringify(j) });
          }
          return route.continue();
        }
        if (u.startsWith(API + '/hotel-portal') && rq.method() === 'POST') {
          let body = {}; try { body = JSON.parse(rq.postData() || '{}'); } catch (_) {}
          if (body.action === 'public_content') {
            const real = await route.fetch(); const j = await real.json();
            if (j && j.hotel) {
              j.hotel.info = FIXTURE.info; j.hotel.rooms = FIXTURE.rooms;
              ctx.hotel = { lat: j.hotel.lat, lng: j.hotel.lng };
              ctx.hotelCountry = j.hotel.country || null;
              for (const [k, arr] of Object.entries(j.hotel.picks || {})) ctx.picks[k] = (arr || []).map(p => p && p.n).filter(Boolean);
            }
            return route.fulfill({ contentType: 'application/json', body: JSON.stringify(j) });
          }
          return route.fulfill({ contentType: 'application/json', body: '{"ok":true}' });   // log_q, track_event, requests: stubbed
        }
        if (u.startsWith(API + '/search')) {
          searches++;
          return route.continue({ headers: { ...rq.headers(), 'x-shou-caller': 'qa' } });
        }
        return route.continue();
      } catch (e) { if (!/disposed|closed|Target/i.test(e.message || '')) throw e; }
    });
    pg.on('response', async resp => {
      if (resp.url().startsWith(API + '/search') && resp.request().method() === 'POST') {
        try { lastSearch = await resp.json(); } catch (_) { lastSearch = { error: 'unreadable' }; }
      }
    });
    const pagePath = city ? `/hotels/sample.html?slug=${encodeURIComponent(ABROAD_HOTELS[city])}` : P.path;
    ctx.hotelCountry = undefined;
    await pg.goto(`http://localhost:${PORT}${pagePath}`, { waitUntil: 'domcontentloaded' });
    await pg.waitForTimeout(3000);
    // Abroad: the test hotel must have loaded with its city's country, else every answer would be
    // the Brussels demo's — stop before any paid search (not seeded: shou-backend seed-sample-hotels-abroad.js --write).
    if (city && ctx.hotelCountry !== ABROAD_CITIES[city].country) {
      await browser.close();
      throw new Error(`test hotel '${ABROAD_HOTELS[city]}' did not load as ${ABROAD_CITIES[city].country} (got ${ctx.hotelCountry === undefined ? 'no hotel' : ctx.hotelCountry}); run shou-backend seed-sample-hotels-abroad.js --write first. Searches so far: ${searches}`);
    }
    if (ui !== 'en') { await pg.selectOption('#langSel', ui).catch(() => {}); await pg.waitForTimeout(1500); }
    await pg.click(P.ask).catch(() => {});
    // Phone layout (2026-12-26 quick fixes): at this 390 px width the top tab row is hidden behind the bottom bar (#gnav), so
    // the tab click above does nothing — open the concierge from the bottom bar's own button instead.
    if (!await pg.isVisible(P.input).catch(() => false)) await pg.click('#gnav button[data-go="ask"]').catch(() => {});
    await pg.waitForTimeout(300);
    for (const q of list) {
      lastSearch = null;
      const before = await pg.$$eval('#msgs > *', x => x.length);
      await pg.fill(P.input, q.q);
      await pg.press(P.input, 'Enter');
      // Done = the page's own in-flight flag (`asking`, both pages) is off, no
      // "thinking…" bubble is left, and an answer arrived.
      const t0 = Date.now();
      await pg.waitForFunction(from => (typeof asking === 'undefined' || !asking) && !document.querySelector('#msgs .typing')
        && document.querySelectorAll('#msgs > *').length > from + 1, before, { timeout: 45000 }).catch(() => {});
      await pg.waitForTimeout(1200);   // AI lead swaps / late cards
      const got = await pg.$$eval('#msgs > *', (nodes, from) => {
        const fresh = nodes.slice(from);
        return {
          answer: fresh.filter(n => n.classList.contains('msg') && n.classList.contains('ai')).map(n => n.innerText).join('\n').trim(),
          shown: fresh.flatMap(n => [...n.querySelectorAll('.ev[data-id]')].map(e => e.getAttribute('data-id'))).filter(Boolean),
        };
      }, before);
      const res = (P.abroad ? S.scoreAbroad : S.scoreAnswer)(q, { ...got, search: lastSearch, error: errs.length ? errs.splice(0).join(' | ') : null }, ctx);
      res.ms = Date.now() - t0;
      res.answer = got.answer.slice(0, 400);
      results.push(res);
      process.stderr.write(`${res.pass ? '✅' : '❌'} ${q.id} ${q.q}${res.pass ? '' : `  → ${JSON.stringify(res.answer.slice(0, 140))}`}\n`);
      await pg.waitForTimeout(q.kind === 'events' || q.kind === 'any' ? 1500 : 300);
    }
    await pg.unrouteAll({ behavior: 'ignoreErrors' }).catch(() => {});
    await pg.close();
  }
  await browser.close(); srv.close();

  const meta = { page: P.label, today: ctx.today, searches, threshold: THRESHOLD };
  const md = S.markdown(results, meta);
  console.log(md);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + '\n');
  fs.writeFileSync(path.join(process.cwd(), `qa-report-${arg('page') || 'hotel'}.json`), JSON.stringify({ meta, summary: S.summarize(results), results }, null, 2));
  if (S.summarize(results).rate < THRESHOLD) process.exitCode = 1;
}
main().catch(e => { console.error(e); process.exitCode = 1; srv.close(); });
