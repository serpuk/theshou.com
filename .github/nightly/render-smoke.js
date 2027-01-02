// Nightly render smoke for theshou.com's hotel and apartment pages (run by .github/workflows/nightly-pages.yml).
// Moved from shou-landing on 2026-12-20 with the pages themselves (hotels + apartments now live on theshou.com).
//   npm i --no-save playwright && npx playwright install --with-deps chromium
//   node .github/nightly/render-smoke.js
// Serves this folder locally and opens the key pages in headless Chromium at phone
// width. Reads from shou-backend go to PRODUCTION (fetched by Node, so the backend's
// CORS doesn't block localhost); every write is STUBBED — no POST reaches production
// except the read-only public_content. Fails on a page error, a missing key element,
// or horizontal overflow on the guest pages.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');

const ROOT = path.resolve(__dirname, '../..'), PORT = 8899, API = 'https://shou-backend.vercel.app/api';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
const srv = http.createServer((q, r) => {
  let f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.statusCode = 404; return r.end(); }
  if (fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  r.setHeader('Content-Type', TYPES[path.extname(f)] || 'application/octet-stream');
  fs.createReadStream(f).pipe(r);
}).listen(PORT);

const ymd = n => { const d = new Date(Date.now() + n * 864e5); return d.toISOString().slice(0, 10); };
const results = [];
const GREY_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGM4AQAAygDJmcpdfgAAAABJRU5ErkJggg==', 'base64');
const posted = [];   // stubbed write requests, for checks that inspect what a page sent
// Test numbers for the dashboards' usage panels (the real endpoint needs a signed-in owner).
const USAGE = { ok: true, usage: { days: 7, opens: 37, visitors: 37, questions: 12, unanswered: 1, requests: 2,
  taps: { picks: 8, services: 2, tours: 1, book: 3, events: 4, map: 0, info: 5 },
  byDay: [3, 5, 9, 4, 0, 8, 8].map((n, i) => ({ date: ymd(i - 6), opens: n })), topQuestions: [], langs: [],
  perUnit: [{ unit_id: 'a', name: 'Loft', opens: 30, questions: 10, requests: 2, taps: 9 }] },
  change: { opens: 15, questions: -20 }, weekly_digest: true };

// apiStub(body): a fixture answer for one API action (signed-in pages), else null.
// getStub(url): a fixture answer for one backend GET (e.g. a guest page's own unit), else null = production read.
// timezoneId: the visitor's phone clock (a traveller abroad), default the runner's.
async function page(browser, name, url, check, { mobile = true, apiStub = null, session = false, getStub = null, timezoneId = undefined } = {}) {
  const pg = await browser.newPage({ viewport: mobile ? { width: 375, height: 800 } : { width: 1280, height: 900 }, ...(timezoneId ? { timezoneId } : {}) });
  const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  if (session) await pg.addInitScript(() => { try { localStorage.setItem('shou_hotel_sess', 'nightly-fixture'); } catch (e) {} });
  // A request still in flight when the page closes (an image, a passthrough read) must
  // not crash the whole run: route errors after close are ignored (2026-11-27, a closed
  // page's route.fetch threw "Request context disposed" and ended the nightly early).
  await pg.route('**/*', async route => { try { await handleRoute(route); } catch (e) { if (!/disposed|closed|Target/i.test(e.message || '')) throw e; } });
  async function handleRoute(route) {
    const rq = route.request(), u = rq.url();
    if (u.startsWith(`http://localhost:${PORT}`)) return route.continue();
    if (u.startsWith(API)) {
      if (rq.method() === 'GET') {
        // Google photos of picks (the apt.js ?ph= proxy) are billed per load: a grey 1×1 stands in (2027-01-02, Places bill).
        if (/[?&]ph=/.test(u)) return route.fulfill({ contentType: 'image/png', body: GREY_PNG });
        const gx = getStub && getStub(u);
        if (gx) return route.fulfill({ status: gx._status || 200, contentType: 'application/json', body: JSON.stringify(gx) });
        return route.fulfill({ response: await route.fetch() });
      }
      let body = {}; try { body = JSON.parse(rq.postData() || '{}'); } catch (e) { /* beacon text */ }
      if (body.action !== 'track_event' && body.action !== 'public_content') posted.push(body);   // also when a fixture answers
      const fx = apiStub && apiStub(body, u);
      if (fx) return route.fulfill({ status: fx._status || 200, contentType: 'application/json', body: JSON.stringify(fx) });   // _status: a fixture's HTTP status (410…)
      if (body.action === 'public_content') return route.fulfill({ response: await route.fetch() });
      if (body.action === 'usage') return route.fulfill({ contentType: 'application/json', body: JSON.stringify(USAGE) });
      return route.fulfill({ contentType: 'application/json', body: '{"ok":true,"requests":[],"items":[],"issues":[]}' });   // writes: stubbed
    }
    if (/googletagmanager|facebook|connect\.facebook|vercel-insights|_vercel\/insights/.test(u)) return route.abort();
    return route.continue();
  }
  const t0 = Date.now();
  let note = '', ok = true;
  try {
    await pg.goto(`http://localhost:${PORT}${url}`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await pg.waitForTimeout(3500);
    note = (await check(pg)) || '';
    if (mobile) {
      const sw = await pg.evaluate(() => document.documentElement.scrollWidth);
      if (sw > 380) { ok = false; note += ` · overflow ${sw}px`; }
    }
  } catch (e) { ok = false; note = e.message.split('\n')[0]; }
  if (errs.length) { ok = false; note += ' · page error: ' + errs.slice(0, 2).join(' | '); }
  results.push({ name, ok, ms: Date.now() - t0, note });
  await pg.unrouteAll({ behavior: 'ignoreErrors' }).catch(() => {});
  await pg.close();
}
const need = async (pg, sel, what) => { if (!(await pg.$(sel))) throw new Error(`missing ${what || sel}`); };

(async () => {
  const browser = await chromium.launch();

  await page(browser, 'apartments (marketing)', '/apartments.html', async pg => need(pg, 'h1', 'heading'));
  await page(browser, 'hotel guest page (demo)', '/hotels/sample.html', async pg => {
    await need(pg, '.hname'); await need(pg, '#tabWeekBtn', 'This week tab');
    return (await pg.textContent('.hname')).trim();
  });
  // Google photos of picks never leave the runner (2027-01-02: sample pages made most of December's Places photo bill).
  await page(browser, 'hotel guest page: pick photos come from the stand-in, not Google', '/hotels/sample.html', async pg => {
    const srcs = await pg.$$eval('img', is => is.map(i => ({ s: i.currentSrc || i.src, w: i.naturalWidth })).filter(x => /[?&]ph=/.test(x.s)));
    const big = srcs.filter(x => x.w > 1);
    if (big.length) throw new Error(`${big.length} pick photo(s) loaded from Google`);
    return `${srcs.length} pick photos stubbed`;
  });
  // Our own category photos (2 Jan 2027): a pick without a photo of its own shows img/picks/<kind>-<n>.jpg (loaded, not the icon),
  // and a card without a Google photo credits only the rating. Production public_content of the London sample.
  await page(browser, 'hotel guest page: picks without a photo show our category photos, "Rating via Google"', '/hotels/sample.html?slug=sample-london', async pg => {
    const r = await pg.evaluate(() => [pickStock('dinner', 'Cora Pearl'), pickStock('breakfast', 'X'), pickStock('atm', 'X'), pickStock('dinner', 'Cora Pearl')]);
    const rot = await pg.evaluate(() => { PICK_SEEN = {}; return [pickStock('supermarket', 'A'), pickStock('supermarket', 'B'), pickStock('supermarket', 'A'), pickStock('pharmacy', 'P'), pickStock('pharmacy', 'Q')]; });
    if (rot[0] === rot[1] || rot[0] !== rot[2] || rot[3] === rot[4]) throw new Error('neighbours share a photo: ' + rot.join(' '));
    const three = await pg.evaluate(() => { PICK_SEEN = {}; return ['A', 'B', 'C'].map(n => pickStock('pharmacy', n)); });
    if (new Set(three).size !== 3) throw new Error('three pharmacies need three photos: ' + three.join(' '));
    if (!/^\/img\/picks\/dinner-[123]\.jpg$/.test(r[0]) || !/^\/img\/picks\/coffee-[123]\.jpg$/.test(r[1]) || r[2] !== '' || r[0] !== r[3]) throw new Error('pickStock: ' + r.join(' '));
    await pg.waitForTimeout(1500);
    const imgs = await pg.$$eval('img.pick-ph', is => is.map(i => ({ s: i.getAttribute('src'), w: i.naturalWidth })));
    const stock = imgs.filter(x => /^\/img\/picks\//.test(x.s));
    if (!stock.length) throw new Error('no category photo shown');
    if (stock.some(x => !x.w)) throw new Error('a category photo did not load: ' + stock.filter(x => !x.w).map(x => x.s).join(' '));
    const credits = await pg.$$eval('.pick-src', e => e.map(x => x.textContent));
    if (credits.some(c => /Photo & rating/.test(c))) throw new Error('"Photo & rating via Google" on a card without a Google photo');
    return `${stock.length} category photos, ${credits.length} rating credits`;
  });
  // First screen (2026-12-21, owner + the hotel-page review): the hotel's photo, "Welcome to <city>", no placeholder rating,
  // ONE concierge box whose own field asks the concierge (opens its tab, the question shows there).
  await page(browser, 'hotel guest page: first screen — welcome, no fake stars, the concierge box asks', '/hotels/sample.html', async pg => {
    const eb = (await pg.textContent('#welcomeEyebrow')).trim();
    if (!/^Welcome/.test(eb)) throw new Error('eyebrow: ' + eb);
    if (await pg.isVisible('.hc-stars')) throw new Error('placeholder stars shown');
    if (await pg.isVisible('.hc-badges')) throw new Error('placeholder badges shown');
    const asks = await pg.$$eval('.at-head', h => h.length);
    if (asks !== 1) throw new Error('concierge boxes: ' + asks);
    await pg.fill('#atInput', 'what is the wifi password?'); await pg.click('#atBtn');
    await pg.waitForTimeout(800);
    if (!(await pg.getAttribute('#tabAskBtn', 'class')).includes('on')) throw new Error('concierge tab not opened');
    const n = await pg.$$eval('#msgs .msg', m => m.length);
    if (n < 1) throw new Error('the question did not reach the concierge');
    return eb;
  });
  await page(browser, 'hotel guest page: concierge answers Wi-Fi', '/hotels/sample.html', async pg => {
    await pg.evaluate(() => document.getElementById('tabAskBtn').click()); await pg.fill('#chatInput', 'what is the wifi password?'); await pg.press('#chatInput', 'Enter');
    await pg.waitForTimeout(800);
    const n = await pg.$$eval('#msgs .msg', m => m.length);
    if (n < 2) throw new Error('no concierge reply');
  });
  // A hotel abroad (theshou, 2026-12-03): the backend stores a property's country + time zone from its
  // coordinates; the guest page sends them with each search, so a Paris hotel gets Paris events and
  // Paris time. Search is stubbed here (no request reaches /api/search); we read what the page sent.
  await page(browser, 'hotel guest page abroad: search carries the hotel\'s country + time zone', '/hotels/sample.html', async pg => {
    await pg.evaluate(() => { HOTEL.country = 'FR'; HOTEL.tz = 'Europe/Paris'; HOTEL.lat = 48.8606; HOTEL.lng = 2.3376; });
    const from = posted.length;
    await pg.evaluate(() => document.getElementById('tabAskBtn').click()); await pg.fill('#chatInput', 'concerts tonight'); await pg.press('#chatInput', 'Enter');
    await pg.waitForTimeout(2500);
    const sent = posted.slice(from).find(b => b && typeof b.query === 'string');
    if (!sent) throw new Error('no search was sent for an events question');
    if (sent.country !== 'FR' || sent.tz !== 'Europe/Paris') throw new Error(`search sent country=${sent.country} tz=${sent.tz}`);
    return 'FR · Europe/Paris';
  });
  // The answer's map (2026-12-21): one card far away or without a position used to hide the whole map (a Paris answer
  // had none); a city-centre stand-in ('city') would pin the Panthéon on the Hôtel de Ville. Pure: the page's own filter.
  await page(browser, 'hotel guest page: answer map keeps the good pins', '/hotels/sample.html', async pg => {
    const r = await pg.evaluate(() => {
      HOTEL.lat = 48.8566; HOTEL.lng = 2.3522;
      const e = (name, lat, lng, geoPrecision) => ({ name, lat, lng, geoPrecision, date: '2026-12-21' });
      return eventPoints([e('Bernardins', 48.84883, 2.35198), e('Panthéon', 48.86085, 2.35181, 'city'),
        e('No position', null, null), e('Disneyland', 48.8722, 2.7758), e('Street', 48.8867, 2.3431, 'street')]).map(p => p.n);
    });
    if (r.join('|') !== 'Bernardins|Street') throw new Error('pins: ' + r.join('|'));
    return r.length + ' pins';
  });
  // The "This week near your hotel" rails abroad: /api/events reads Belgium unless the page sends the hotel's country
  // (shou-backend events-near-country.js) — Sample Hotel London once listed Forest National. A read; we only look at the URLs.
  await page(browser, 'hotel guest page abroad: week rails ask for the hotel\'s country', '/hotels/sample.html', async pg => {
    const urls = []; pg.on('request', r => { if (/\/api\/events\?/.test(r.url())) urls.push(r.url()); });
    await pg.evaluate(() => { HOTEL.country = 'FR'; HOTEL.tz = 'Europe/Paris'; HOTEL.lat = 48.8606; HOTEL.lng = 2.3376; return loadCatalog(); });
    const rails = urls.filter(u => /category=/.test(u));
    if (!rails.length) throw new Error('no rail request');
    const bad = rails.filter(u => !/[?&]country=FR(&|$)/.test(u));
    if (bad.length) throw new Error(`rail without country=FR: ${bad[0]}`);
    return `${rails.length} rails · country=FR`;
  });
  // Sample Hotel London (a real portal hotel abroad, no picks): never the demo page's four Brussels places.
  await page(browser, 'hotel guest page: Sample Hotel London shows no Brussels demo places', '/hotels/sample.html?slug=sample-london', async pg => {
    await pg.waitForFunction(() => typeof HOTEL === 'object' && HOTEL.country === 'GB', null, { timeout: 15000 });
    await pg.waitForTimeout(1500);
    const txt = await pg.evaluate(() => document.body.innerText);
    for (const n of ['La Pierre Bleue', 'Ristorante Bocconi', 'Bath & Barley']) if (txt.includes(n)) throw new Error(`demo place "${n}" on a real hotel`);
    return 'GB · no demo places';
  });
  // Some feeds send their description as HTML text ("<p>London Christmas…"): event cards never show a tag.
  await page(browser, 'hotel guest page: card descriptions without HTML tags', '/hotels/sample.html', async pg => {
    const html = await pg.evaluate(() => evCard({ id: 'x', name: 'Test', desc: '<p>A walk beyond the crowds</p>\\n', date: '2026-12-15', categorySlug: 'other' }, '2026-12-15'));
    if (/&lt;p&gt;|<p>A walk|\\n/.test(html)) throw new Error('a tag or an escaped newline in the card');
    if (!/A walk beyond the crowds/.test(html)) throw new Error('description missing');
    return 'tags stripped';
  });
  await page(browser, 'hotel guest page: arrival form (?arrive=1)', '/hotels/sample.html?arrive=1', async pg => {
    const portal = await pg.evaluate(() => typeof PORTAL !== 'undefined' && PORTAL);
    if (!portal) return 'demo hotel not set up (skipped)';
    if (!(await pg.evaluate(() => document.getElementById('arrModal').classList.contains('on')))) throw new Error('arrival form did not open');
  });
  await page(browser, 'hotel guest page: feedback form (?fb=)', '/hotels/sample.html?fb=nightly', async pg => {
    const portal = await pg.evaluate(() => typeof PORTAL !== 'undefined' && PORTAL);
    if (!portal) return 'demo hotel not set up (skipped)';
    if (!(await pg.evaluate(() => document.getElementById('fbModal').classList.contains('on')))) throw new Error('feedback form did not open');
  });
  // "Book direct next time" (hotel-book-direct, 2026-12-17): the after-stay block + the footer link, and the dashboard fields.
  await page(browser, 'hotel guest page: "Book direct next time" (after stay + footer)', '/hotels/sample.html', async pg => {
    if (await pg.isVisible('#bdFoot')) throw new Error('footer link shown for a hotel without one');
    await pg.evaluate(() => { BOOKD = { url: 'https://hotel-example.com/book', code: 'DIRECT10', note: '10% off' }; renderBookDirect(); openFb(); });
    if (!(await pg.isVisible('#fbBook'))) throw new Error('after-stay block not shown');
    if (!/Book direct next time/.test(await pg.textContent('#fbBook')) || !/DIRECT10/.test(await pg.textContent('#fbBook'))) throw new Error('wording / code missing');
    for (const sel of ['#fbBookGo', '#bdFootA']) {
      const a = await pg.$eval(sel, e => [e.getAttribute('href'), e.target, e.rel]);
      if (a[0] !== 'https://hotel-example.com/book' || a[1] !== '_blank' || !/noopener/.test(a[2])) throw new Error(`${sel}: ${a.join(' ')}`);
    }
  });
  // "Late check-out?" in the concierge (during-stay-parity #15, 2026-12-23): ported from the apartment guide's matchAddon.
  // The hotel's own requests (SERVICES by kind) then its extras (by label); answered on the page with a Request button that
  // opens the reception form on that request; nothing offered = the question goes on as before.
  await page(browser, 'hotel guest page: concierge offers the hotel\'s extras (late check-out, ported from apartments)', '/hotels/sample.html', async pg => {
    const r = await pg.evaluate(() => {
      SERVICES = [{ kind: 'late_checkout' }, { kind: 'luggage' }]; EXTRAS = [{ label: 'Airport transfer by car', price: '£45' }];
      const k = q => { const a = matchAddon(q); return a ? (a.kind || a.extra) : '-'; };
      return [k('Can we have a late check out?'), k('Kunnen we later uitchecken?'), k('Can you store my luggage after check-out?'),
        k('Do you do an airport transfer?'), k('What is on tonight?'), k('Best breakfast near the hotel?'), k('Early check in possible?')];
    });
    if (r.join() !== 'late_checkout,late_checkout,luggage,Airport transfer by car,-,-,-') throw new Error('matcher: ' + r.join());
    const before = posted.filter(b => b.query).length;
    await pg.evaluate(() => { ask('Can we have a late check out?'); });
    await pg.waitForTimeout(300);
    const last = await pg.evaluate(() => { const m = [...document.querySelectorAll('.msg.ai')].pop(); const b = m && m.querySelector('button.ex');
      return m ? [m.textContent, b && b.textContent] : null; });
    if (!last || !/The hotel offers/.test(last[0]) || !/Late check-out/.test(last[0]) || last[1] !== 'Request') throw new Error('answer: ' + (last && last.join(' | ')));
    if (posted.filter(b => b.query).length !== before) throw new Error('the question went to the search');
    await pg.evaluate(() => { [...document.querySelectorAll('.msg.ai button.ex')].pop().click(); });
    const form = await pg.evaluate(() => [document.getElementById('svcModal').classList.contains('on'), _svcKind]);
    if (!form[0] || form[1] !== 'late_checkout') throw new Error('request form: ' + form.join());
    await pg.evaluate(() => { closeSvc(); ask('Do you do an airport transfer?'); });
    await pg.waitForTimeout(300);
    await pg.evaluate(() => { [...document.querySelectorAll('.msg.ai button.ex')].pop().click(); });
    const x = await pg.evaluate(() => [_svcKind, [...document.querySelectorAll('#svcXtras input:checked')].length]);
    if (x[0] !== 'extras' || x[1] !== 1) throw new Error('extra not ticked: ' + x.join());
    return 'answered on the page, request form opens on it';
  });
  // "Report a problem" (during-stay-parity #16, 2026-12-24): ported from the apartment guide. A real hotel's page shows the card;
  // "the heating is broken" is answered on the page with a pre-filled report (never the search); the modal names the hotel's
  // country's emergency number; sending = guest_request kind 'issue' (stubbed here). The bare demo / a preview: no card.
  await page(browser, 'hotel guest page: "Report a problem" (card, chat detection, modal, ported from apartments)', '/hotels/sample.html', async pg => {
    if (!(await pg.evaluate(() => PORTAL)) && await pg.isVisible('#issCard')) throw new Error('card shown on the bare demo');
    const r = await pg.evaluate(() => [hasTrouble('The heating is not working'), hasTrouble('Le chauffage ne marche pas'), hasTrouble('De wifi werkt niet'),
      hasTrouble('Die Dusche ist kaputt'), hasTrouble('What is on tonight?'), hasTrouble('Where can I get breakfast?'), hasTrouble('No complaints, all good'),
      guessIssueCat('The heating is not working'), guessIssueCat('De wifi werkt niet')]);
    if (r.join() !== 'true,true,true,true,false,false,false,heating,wifi') throw new Error('detection: ' + r.join());
    await pg.evaluate(() => { ISS_OK = true; HOTEL.country = 'GB'; applyChrome(); });
    if (!(await pg.isVisible('#issCard'))) throw new Error('card not shown on a hotel page');
    if (!/Something not working/.test(await pg.textContent('#issCard')) || !/reception/.test(await pg.textContent('#issCard'))) throw new Error('card wording');
    const before = posted.filter(b => b.query).length;
    await pg.evaluate(() => { setTab(false); ask('The heating is not working in my room'); });
    await pg.waitForTimeout(300);
    const last = await pg.evaluate(() => { const m = [...document.querySelectorAll('.msg.ai')].pop(); const b = m && m.querySelector('button.ex');
      return m ? [m.textContent, b && b.textContent] : null; });
    if (!last || !/report it to reception/.test(last[0]) || !/Report this to reception/.test(last[1] || '')) throw new Error('answer: ' + (last && last.join(' | ')));
    if (posted.filter(b => b.query).length !== before) throw new Error('the question went to the search');
    await pg.evaluate(() => { [...document.querySelectorAll('.msg.ai button.ex')].pop().click(); });
    const form = await pg.evaluate(() => [document.getElementById('issueModal').classList.contains('on'), _issCat, document.getElementById('issDesc').value,
      document.getElementById('issEmg').textContent, document.querySelectorAll('#issCats .iss-cat').length]);
    if (!form[0] || form[1] !== 'heating' || !/heating/.test(form[2])) throw new Error('modal: ' + form.slice(0, 3).join());
    if (!/\b999\b/.test(form[3]) || /\b112\b/.test(form[3])) throw new Error('emergency line: ' + form[3]);
    if (form[4] !== 10) throw new Error('categories: ' + form[4]);
    await pg.click('#issSend');
    if (!/room number or name/.test(await pg.textContent('#issMsg'))) throw new Error('sent without a room or a name');
    await pg.fill('#issRoom', '204'); await pg.check('#issUrgent'); await pg.click('#issSend');
    await pg.waitForTimeout(1200);
    const b = posted.filter(x => x.action === 'guest_request' && x.kind === 'issue').pop();
    if (!b || b.category !== 'heating' || b.urgency !== 'urgent' || b.room !== '204' || !b.description) throw new Error('request: ' + JSON.stringify(b));
    if (!/reception has been notified/.test(await pg.textContent('#issMsg'))) throw new Error('no confirmation');
    await pg.evaluate(() => { HOTEL.country = 'BE'; openIssueModal(); });
    if (!/\b112\b/.test(await pg.textContent('#issEmg'))) throw new Error('Belgian emergency line');
    return 'card, chat offer, modal (999 / 112), issue sent (stubbed)';
  });
  // Quick fixes from the page review (2026-12-26): weak Google picks hidden, quick tiles, one tab row on phones, pick rails,
  // calm ALL-CAPS titles / no "No description available", one language flag. Production public_content of the Paris sample.
  await page(browser, 'hotel guest page: quick fixes (picks filter, stay tiles, rails, one tab row)', '/hotels/sample.html?slug=sample-paris', async pg => {
    const r = await pg.evaluate(() => [weakPick({ gpid: 'x', gratings: 1, gphoto: 'p' }), weakPick({ gpid: 'x', gratings: 7 }), weakPick({ gpid: 'x', gratings: 7, gphoto: 'p' }), weakPick({ gpid: 'x', gratings: 7, img: 'https://i/a.jpg' }),
      weakPick({ n: 'Our own pick' }), JSON.stringify(cleanPicks({ bar: [{ gpid: 'a', gratings: 0 }], food: [{ n: 'Own' }] })),
      calmCaps('ROCK NIGHT AT THE ROXY'), calmCaps('Rock night at the ROXY'), noDesc('No description available'), noDesc('A real line.')]);
    if (r.join('|') !== 'true|true|false|false|false|{"food":[{"n":"Own"}]}|Rock Night At The Roxy|Rock night at the ROXY||A real line.') throw new Error('helpers: ' + r.join('|'));
    const weak = await pg.evaluate(() => Object.values(PICKS || {}).flat().filter(weakPick).length);
    if (weak) throw new Error(weak + ' weak picks still listed');
    await pg.evaluate(() => { INFO = [{ key: 'wifi', value: 'SampleGuest · pass hello' }, { key: 'checkout', value: '11:00' }]; ISS_OK = true; applyChrome(); renderInfoCard(); });
    // One row of equal tiles (2 Jan 2027): no separate quick tiles; At the hotel (check-out with its time) + Something not working
    // as tiles of the stay grid, each with its line icon.
    if (await pg.isVisible('#qTiles')) throw new Error('the old quick tiles row is still shown');
    if (!(await pg.isVisible('#infoCard')) || !(await pg.isVisible('#issCard'))) throw new Error('At the hotel / Something not working tile missing');
    const sub = await pg.textContent('#infoS');
    if (!/Check-out 11:00/.test(sub)) throw new Error('At the hotel subtitle: ' + sub);
    const grid = await pg.evaluate(() => [getComputedStyle(document.getElementById('stay')).display, getComputedStyle(document.getElementById('stay')).gridTemplateColumns.split(' ').length]);
    if (grid[0] !== 'grid' || grid[1] !== 1) throw new Error('stay tiles not one column on a phone: ' + grid.join(' '));
    if (await pg.$$eval('#stay .svc-card:not([hidden]) .svc-ic svg', x => x.length) < 2) throw new Error('tiles without line icons');
    await pg.click('#infoCard');
    if (!(await pg.evaluate(() => document.getElementById('infoModal').classList.contains('on')))) throw new Error('At the hotel tile did not open the info');
    // The panel like the other pop-ups: Wi-Fi first in its box with a Copy button, every item with its line icon.
    const panel = await pg.evaluate(() => { INFO = [{ key: 'checkout', value: 'By 11:00.' }, { key: 'wifi', value: { network: 'Guest', password: 'pw123' } }, { key: 'zzz', value: 'x' }]; openInfo();
      const rows = [...document.querySelectorAll('#infoList .inf-row')];
      return [rows[0] && rows[0].classList.contains('inf-wifi'), !!document.querySelector('#infoList .inf-copy[data-copy="pw123"]'), rows.every(r => r.querySelector('.inf-ic svg')), rows.length]; });
    if (!panel[0] || !panel[1] || !panel[2] || panel[3] !== 3) throw new Error('At the hotel panel: ' + panel.join(' '));
    const v = await pg.evaluate(() => [getComputedStyle(document.querySelector('.tabs')).display, getComputedStyle(document.getElementById('langFlag')).display,
      document.querySelector('#langSel option').textContent, (document.querySelector('.picks') ? getComputedStyle(document.querySelector('.picks')).display : 'flex'),
      getComputedStyle(document.querySelector('.hc-name')).display]);
    if (v[0] !== 'none') throw new Error('second tab row shown with the bottom bar');
    if (v[1] !== 'none' || /\p{Extended_Pictographic}|[\u{1F1E6}-\u{1F1FF}]/u.test(v[2])) throw new Error('language flag on a phone: ' + v[1] + ' / ' + v[2]);
    if (v[3] !== 'flex') throw new Error('picks not a rail on a phone: ' + v[3]);
    if (v[4] !== 'none') throw new Error('hotel name repeated in the hero');
    return 'weak picks hidden, tiles, rails, one tab row, no emoji flag';
  });
  // "Can I book direct next time?" in the concierge (during-stay-parity, 2026-12-22): ported from the apartment guide's ask().
  // Answered on the page (lead + code + the hotel's own link), never sent to the search; no link set = no such answer.
  await page(browser, 'hotel guest page: concierge answers "book direct next time" (ported from apartments)', '/hotels/sample.html', async pg => {
    const r = await pg.evaluate(() => [isBookDirectQ('Can we book direct next time?'), isBookDirectQ('Kunnen we volgende keer rechtstreeks boeken?'),
      isBookDirectQ('Réserver en direct ?'), isBookDirectQ('What is on tonight?'), isBookDirectQ('Where can I get breakfast?')]);
    if (r.join() !== 'true,true,true,false,false') throw new Error('matcher: ' + r.join());
    const before = posted.filter(b => b.query).length;
    await pg.evaluate(() => { BOOKD = { url: 'https://hotel-example.com/book', code: 'DIRECT10', note: '' }; ask('Can we book direct next time?'); });
    await pg.waitForTimeout(300);
    const last = await pg.evaluate(() => { const m = [...document.querySelectorAll('.msg.ai')].pop(); const a = m && m.querySelector('a.ex');
      return m ? [m.textContent, a && a.getAttribute('href'), a && a.target, a && a.rel] : null; });
    if (!last || !/Book direct next time/.test(last[0]) || !/DIRECT10/.test(last[0])) throw new Error('answer wording / code missing: ' + (last && last[0]));
    if (last[1] !== 'https://hotel-example.com/book' || last[2] !== '_blank' || !/noopener/.test(last[3])) throw new Error('link: ' + last.slice(1).join(' '));
    if (posted.filter(b => b.query).length !== before) throw new Error('the question went to the search');
    return 'answered on the page';
  });
  await page(browser, 'hotel dashboard: book-direct fields + copy option', '/hotels/dashboard.html', async pg => {
    await pg.evaluate(() => { DATA = { ro: false, hotel: { content: { after: { on: true }, bookDirect: { url: 'https://hotel-example.com/book', code: 'DIRECT10' } } } }; afterLoad(); });
    if ((await pg.inputValue('#bdUrl')) !== 'https://hotel-example.com/book' || (await pg.inputValue('#bdCode')) !== 'DIRECT10') throw new Error('fields not filled');
    const bd = await pg.evaluate(() => { document.getElementById('bdNote').value = 'Free breakfast'; return collectBookDirect(); });
    if (!bd || bd.note !== 'Free breakfast' || bd.code !== 'DIRECT10') throw new Error('collect lost a field');
    if (!(await pg.evaluate(() => GRP_PARTS.some(p => p[0] === 'bookdirect')))) throw new Error('copy option missing');
  }, { mobile: false });
  // Pick photos from the places' own sites (2027-01-02, no Google photos on guest pages): a Save adds the photo the server
  // found to its row (so the next Save keeps it), the "asked" mark rides along, and a removed photo is marked -1 (never refilled).
  await page(browser, 'hotel dashboard: pick photos from the places\' own sites (save merge, removal mark)', '/hotels/dashboard.html', async pg => {
    const r = await pg.evaluate(() => {
      DATA = { ro: false, hotel: { content: {} } };
      renderPicks({ coffee: [{ n: 'Café A', gpid: 'ChIJa' }, { n: 'Café B', gpid: 'ChIJb' }] });
      mergePickEnrichment({ coffee: [{ n: 'Café A', gpid: 'ChIJa', img: 'https://x.supabase.co/a.jpg' }, { n: 'Café B', gpid: 'ChIJb', its: 1767300000000 }] });
      const got = collectPicks().coffee;
      const thumbs = document.querySelectorAll('#picksBody .pk-thumb').length;
      document.querySelector('#picksBody .pk-thumb').click();          // opens the photo chooser (assets/pick-photo.js)
      document.querySelector('.pk-choose .pk-ch-rm').click();
      const after = collectPicks().coffee;
      return JSON.stringify([got[0].img, got[1].its, thumbs, after[0].img || '', after[0].its]);
    });
    if (r !== '["https://x.supabase.co/a.jpg",1767300000000,1,"",-1]') throw new Error(r);
    return 'merged, mark kept, removal = -1';
  }, { mobile: false });
  // A pick's photo chosen by the manager (2027-01-02, owner): our 3 photos of its category, "Upload your own" or a pasted link
  // (photo_from_link = the backend's copy, stubbed) — the same chooser in both dashboards (assets/pick-photo.js).
  for (const [name, url] of [['hotel', '/hotels/dashboard.html'], ['apartment', '/apartments/dashboard.html']]) {
    await page(browser, `${name} dashboard: pick photo chooser — our category photos or a pasted link, no upload (stubbed)`, url, async pg => {
      const r = await pg.evaluate(async () => {
        if (typeof DATA !== 'undefined' && !DATA) DATA = { ro: false, hotel: { content: {} } };
        renderPicks({ bar: [{ n: 'Bar A' }, { n: 'Bar B', img: 'https://x.supabase.co/b.jpg' }] });
        const rows = () => document.querySelectorAll('#picksBody .pick-grp[data-k="bar"] .pick-row');
        rows()[0].querySelector('.pk-nothumb').click();
        const opts = [...document.querySelectorAll('.pk-choose .pk-ch-i')].map(b => b.getAttribute('data-url'));
        const extra = [!!document.querySelector('.pk-choose input[type=file]'), !!document.querySelector('.pk-choose .pk-ch-ln input'), !!document.querySelector('.pk-choose .pk-ch-rm')];
        document.querySelector('.pk-choose .pk-ch-i[data-url$="bar-2.jpg"]').click();
        rows()[1].querySelector('.pk-thumb').click();
        const rm = !!document.querySelector('.pk-choose .pk-ch-rm');
        document.querySelector('.pk-choose .pk-ch-ln input').value = 'https://example.com/bar.jpg';
        document.querySelector('.pk-choose .pk-ch-ln button').click();
        await new Promise(r => setTimeout(r, 400));
        return { opts, extra, rm, imgs: collectPicks().bar.map(p => p.img || '') };
      });
      if (r.opts.join() !== ['1', '2', '3'].map(n => `https://theshou.com/img/picks/bar-${n}.jpg`).join()) throw new Error('category photos: ' + r.opts.join());
      if (r.extra.join() !== 'false,true,false') throw new Error('upload / link / remove on an empty pick: ' + r.extra.join());
      if (!r.rm) throw new Error('no "Remove" on a pick with a photo');
      const sent = posted.filter(b => b.action === 'photo_from_link').pop();
      if (!sent || sent.url !== 'https://example.com/bar.jpg') throw new Error('link not sent');
      if (r.imgs.join() !== 'https://theshou.com/img/picks/bar-2.jpg,https://x.supabase.co/copied.jpg') throw new Error('picks: ' + r.imgs.join());
      return 'stock + link';
    }, { mobile: false, apiStub: b => b.action === 'photo_from_link' ? { ok: true, url: 'https://x.supabase.co/copied.jpg' } : null });
  }
  // "Report a problem" (during-stay-parity #16): a guest's report shows in the reception inbox with its category + URGENT.
  await page(browser, 'hotel dashboard: reported problems in the guest requests inbox', '/hotels/dashboard.html', async pg => {
    await pg.evaluate(() => { DATA = { ro: false, hotel: { content: {} } }; _rq = [
      { id: 'a', kind: 'issue', room: '204', note: 'Problem: Heating / AC · URGENT\nThe heater is off', status: 'new', created_at: '2026-12-24T09:00:00Z' },
      { id: 'b', kind: 'late_checkout', room: '12', wanted: '13:00', status: 'new', created_at: '2026-12-24T08:00:00Z' }]; renderRequests(); });
    const cards = await pg.$$eval('#rqList .rq-card', c => c.map(x => x.textContent));
    if (cards.length !== 2) throw new Error('cards: ' + cards.length);
    if (!/Problem: Heating \/ AC/.test(cards[0]) || !/URGENT/.test(cards[0]) || !/The heater is off/.test(cards[0]) || /Problem: Heating \/ AC · URGENT/.test(cards[0])) throw new Error('issue card: ' + cards[0]);
    if (!/Late check-out/.test(cards[1]) || /URGENT/.test(cards[1])) throw new Error('request card: ' + cards[1]);
    return 'problem + urgent chip';
  }, { mobile: false });
  // "What your guests asked" by language (hotel-insight-languages, 2026-12-17): the topics bars + the "By language" pie.
  await page(browser, 'hotel dashboard: guest questions by language', '/hotels/dashboard.html', async pg => {
    await pg.evaluate(() => { DATA = { ro: false, questions: { total: 6, intents: [{ intent: 'dinner', count: 4, unanswered: 0 }, { intent: 'wifi', count: 2, unanswered: 2 }],
      langs: [{ lang: 'fr', count: 3 }, { lang: 'de', count: 2 }, { lang: 'en', count: 1 }] } }; renderQuestions(); });
    const txt = await pg.textContent('#qBody');
    if (!/By language/.test(txt) || !/Français/.test(txt) || !/50%/.test(txt) || !/Deutsch/.test(txt)) throw new Error('languages missing: ' + txt.slice(0, 120));
    if (!/conic-gradient/.test(await pg.innerHTML('#qBody'))) throw new Error('no language pie');
  }, { mobile: false });
  // "Thank the team" (hotel-thank-team, 2026-12-17): the card, the form and what it sends (stubbed), the after-stay link.
  // "Rate us on Google" (2026-12-21): the hotel's review link only at the after-stay moments (feedback form, after a thank-you),
  // named after its site; none without a link.
  await page(browser, 'hotel guest page: "Rate us on Google" after the stay', '/hotels/sample.html', async pg => {
    await pg.evaluate(() => { REVIEW = null; openFb(); });
    if (await pg.isVisible('#fbRate')) throw new Error('rate button without a review link');
    await pg.evaluate(() => { closeFb(); REVIEW = 'https://g.page/r/nightly/review'; openFb(); });
    if (!(await pg.isVisible('#fbRate'))) throw new Error('no rate button in the feedback form');
    const t = await pg.textContent('#fbRate'), href = await pg.getAttribute('#fbRate', 'href');
    if (!/Rate us on Google/.test(t) || href !== 'https://g.page/r/nightly/review') throw new Error('button: ' + t + ' ' + href);
    await pg.evaluate(() => { closeFb(); REVIEW = 'https://www.tripadvisor.com/Hotel_Review-x'; THX = { teams: [{ key: 'team' }], people: [] }; renderThxCard(); openThx(); });
    if (await pg.isVisible('#thxRate')) throw new Error('rate button before the thank-you is sent');
    await pg.click('#thxTeams button'); await pg.click('#thxSend'); await pg.waitForTimeout(600);
    if (!/Rate us on Tripadvisor/.test(await pg.textContent('#thxRate')) || !(await pg.isVisible('#thxRate'))) throw new Error('no rate button after the thank-you');
    return 'feedback · after thanks · named by site';
  });
  // Dark themes (2026-12-21, owner screenshot: white team buttons with white text in "boutique"): every form button keeps
  // readable contrast in each theme (WCAG luminance ratio ≥ 3 between its text and its background).
  await page(browser, 'hotel guest page: form buttons readable in every theme', '/hotels/sample.html', async pg => {
    const bad = await pg.evaluate(() => {
      const lum = c => { const m = c.match(/[\d.]+/g).map(Number); const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
        return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); };
      const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
      THX = { teams: [{ key: 'reception' }, { key: 'team' }], people: [] }; renderThxCard(); openThx();
      const out = [];
      for (const th of ['', 'warm', 'nordic', 'bold', 'botanical', 'boutique', 'mediterranean']) {
        if (th) document.body.setAttribute('data-theme', th); else document.body.removeAttribute('data-theme');
        for (const sel of ['#thxTeams button', '.svsend']) {
          const el = document.querySelector(sel); const cs = getComputedStyle(el);
          const bg = cs.backgroundColor !== 'rgba(0, 0, 0, 0)' ? cs.backgroundColor : getComputedStyle(document.querySelector('#thxModal .svbox')).backgroundColor;
          if (/gradient/.test(cs.backgroundImage)) continue;   // a gradient: checked by eye (screenshots), not here
          const r = ratio(cs.color, bg); if (r < 3) out.push(`${th || 'classic'} ${sel} ${r.toFixed(2)}`);
        }
      }
      return out;
    });
    if (bad.length) throw new Error('low contrast: ' + bad.join(' · '));
    return '7 themes';
  });
  await page(browser, 'hotel guest page: "Thank the team" card + form (stubbed)', '/hotels/sample.html', async pg => {
    if (await pg.isVisible('#thxCard')) throw new Error('card shown for a hotel without thanks');
    await pg.evaluate(() => { THX = { teams: [{ key: 'reception', label: 'Front desk' }, { key: 'housekeeping' }, { key: 'team' }] }; renderThxCard(); });
    if (!(await pg.isVisible('#thxCard'))) throw new Error('card not shown');
    await pg.click('#thxCard');
    if ((await pg.$$('#thxTeams button')).length !== 3) throw new Error('teams missing');
    if (!/Front desk/.test(await pg.textContent('#thxTeams'))) throw new Error('custom team name not shown');
    await pg.click('#thxSend');
    if (!/Choose who/.test(await pg.textContent('#thxMsg'))) throw new Error('no "choose a team" message');
    await pg.click('#thxTeams button >> nth=1');
    await pg.fill('#thxName', 'Anna'); await pg.fill('#thxText', 'Spotless room, thank you! <b>x</b>');
    await pg.click('#thxSend'); await pg.waitForTimeout(500);
    const b = posted.filter(x => x.action === 'guest_request' && x.kind === 'thanks').pop();
    if (!b || b.team !== 'housekeeping' || b.staffName !== 'Anna' || !/Spotless/.test(b.message || '')) throw new Error('thanks not sent as expected');
    if (/tip|€|\$|£/i.test(await pg.textContent('#thxModal'))) throw new Error('money / tip wording on the thanks form');
    // hearts: outline = thanks (no tip possible here)
    if (!(await pg.$('#thxSend .hrt:not(.full)')) || (await pg.$('#thxCard svg.full'))) throw new Error('thanks heart missing / filled without tips');
    await pg.evaluate(() => openFb());
    if (!(await pg.isVisible('#fbThx'))) throw new Error('after-stay link to thank the team missing');
    if (!(await pg.$('#fbThx .hrt'))) throw new Error('heart missing on the after-stay link');
    return 'sent (stubbed): housekeeping · Anna';
  });
  // Tips through the hotel's own provider (2026-12-18, step 1): "Leave a tip" opens the provider's page; the tap is counted (stubbed).
  await page(browser, 'hotel guest page: "Leave a tip" (hotel\'s own tipping link, stubbed)', '/hotels/sample.html', async pg => {
    await pg.evaluate(() => { THX = { teams: [{ key: 'reception', tipUrl: 'https://tips.example.com/team' }, { key: 'housekeeping' }],
      people: [{ name: 'Anna', team: 'reception', tipUrl: 'https://tips.example.com/anna' }, { name: 'Bo', team: 'reception' }] }; renderThxCard(); });
    if (!/tip/i.test(await pg.textContent('#thxT'))) throw new Error('card title does not mention tips');
    await pg.click('#thxCard');
    await pg.click('#thxTeams button >> nth=1');
    if (await pg.isVisible('#thxTip')) throw new Error('tip button shown for a team without a link');
    await pg.click('#thxTeams button >> nth=0');
    if ((await pg.$$('#thxPeople button')).length !== 2) throw new Error('people chips missing');
    if (await pg.getAttribute('#thxTip', 'href') !== 'https://tips.example.com/team') throw new Error('team link not used');
    await pg.click('#thxPeople button >> nth=0');
    if (await pg.getAttribute('#thxTip', 'href') !== 'https://tips.example.com/anna') throw new Error('person link not used');
    if (await pg.getAttribute('#thxTip', 'target') !== '_blank' || !/noopener/.test(await pg.getAttribute('#thxTip', 'rel'))) throw new Error('not a new tab / noopener');
    if (!/tips\.example\.com/.test(await pg.textContent('#thxVia'))) throw new Error('provider host not named');
    if (!(await pg.$('#thxTip .hrt.full')) || !(await pg.$('#thxCard svg.full')) || (await pg.textContent('#thxTip')) !== 'Leave a tip') throw new Error('filled heart on "Leave a tip" missing');
    await pg.click('#thxPeople button >> nth=1');
    if (await pg.getAttribute('#thxTip', 'href') !== 'https://tips.example.com/team') throw new Error('person without a link should use the team link');
    await pg.click('#thxPeople button >> nth=0');
    const [popup] = await Promise.all([pg.context().waitForEvent('page', { timeout: 3000 }).catch(() => null), pg.click('#thxTip')]);
    if (popup) await popup.close().catch(() => {});
    await pg.waitForTimeout(400);
    const tap = posted.filter(x => x.action === 'guest_request' && x.kind === 'tip_tap').pop();
    if (!tap || tap.team !== 'reception' || tap.staffName !== 'Anna') throw new Error('tap not counted as expected');
    if (/€|\$|£/.test(await pg.textContent('#thxModal'))) throw new Error('an amount on the guest page');
    return 'team + person links, new tab, tap sent (stubbed)';
  });
    // Hotel system (PMS, 2026-12-18): Mews read-only + "others are coming". Data stubbed; no API call reaches Mews.
  await page(browser, 'hotel dashboard: "Hotel system" card (Mews; others coming)', '/hotels/dashboard.html', async pg => {
    const txt = () => pg.textContent('#pmsCard');
    await pg.evaluate(() => { DATA = { ro: false }; _pms = { enabled: false, connection: null, coming: ['cloudbeds', 'apaleo', 'opera', 'protel'] }; renderPms(null); });
    if (!/coming soon/i.test(await txt()) || !/Cloudbeds/.test(await txt())) throw new Error('coming-soon state missing');
    await pg.evaluate(() => { _pms = { enabled: true, connection: null }; renderPms(null); });
    if (!(await pg.$('#pmsToken')) || !(await pg.$('#pmsConnect'))) throw new Error('connect form missing');
    await pg.evaluate(() => { _pms = { enabled: true, connection: { provider: 'mews', enterprise_name: 'Test Hotel <b>x</b>' } };
      renderPms({ arrivals: [{ first_name: 'Alice<script>', arrival: '2026-12-19', arrival_time: '15:00', nights: 2, guests: 3, lang: 'fr' }],
        departures: [{ first_name: 'Ben', departure: '2026-12-19', departure_time: '11:00', nights: 1, guests: 1 }] }); });
    const t = await txt();
    if (!/Connected to Mews/.test(t) || !/Alice/.test(t) || !/Ben/.test(t) || !/2 nights/.test(t) || !/FR/.test(t)) throw new Error('stays missing');
    if (await pg.$('#pmsCard script') || await pg.$('#pmsCard b b')) throw new Error('names not escaped');
    await pg.evaluate(() => { DATA.ro = true; renderPms(null); });
    if (!/visible to the hotel only/.test(await txt())) throw new Error('admin view shows guests');
    if (await pg.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw new Error('page overflows');
    return 'coming soon · connect · connected + stays · admin hidden';
  });
  await page(browser, 'hotel dashboard: "Team thanks" panel', '/hotels/dashboard.html', async pg => {
    await pg.evaluate(() => { DATA = { ro: false, hotel: { content: { thanks: { on: true, teams: { reception: { label: 'Front desk' }, restaurant: { hidden: true } } } } } };
      renderThanksCard();
      const m = new Date().toISOString().slice(0, 7);
      _th = { total: 3, months: [{ month: m, total: 3, byTeam: { reception: 2, team: 1 }, byName: { Anna: 2 } }],
        latest: [{ team: 'reception', teamLabel: 'Front desk', name: 'Anna', message: 'Great tips <script>x</script>', at: new Date().toISOString() }] };
      renderThanks(); });
    const txt = await pg.textContent('#thxCard');
    if (!/Front desk/.test(txt) || !/Anna/.test(txt) || !/Great tips/.test(txt)) throw new Error('panel missing counts / messages');
    if (await pg.$('#thBody script')) throw new Error('message not escaped');
    if (!(await pg.$eval('#thOn', e => e.checked))) throw new Error('switch not on');
    if (!(await pg.$eval('[data-thh="restaurant"]', e => e.checked))) throw new Error('hidden team not ticked');
    const saved = await pg.evaluate(() => collectThanks());
    await pg.evaluate(() => { DATA.hotel.content.thanks.teams.reception.tipUrl = 'https://tips.example.com/team';
      DATA.hotel.content.thanks.people = [{ name: 'Anna', team: 'reception', tipUrl: 'https://tips.example.com/anna' }]; renderThanksCard();
      const m = new Date().toISOString().slice(0, 7);
      _th = { total: 0, taps: 4, months: [{ month: m, total: 0, byTeam: {}, byName: {}, taps: 4, tapsByTeam: { reception: 4 }, tapsByName: { Anna: 3 } }], latest: [] }; renderThanks(); });
    if (await pg.$eval('[data-thu="reception"]', e => e.value) !== 'https://tips.example.com/team') throw new Error('team tip link not shown');
    if ((await pg.$$('#thPeople [data-pi]')).length !== 1) throw new Error('people editor missing');
    if (!/shown to your guests/.test(await pg.textContent('#thStaffNote'))) throw new Error('staff-names notice missing');
    if (!/Leave a tip.*: 4/.test(await pg.textContent('#thBody'))) throw new Error('tip taps not shown');
    await pg.evaluate(() => $('thAddP').click());
    if ((await pg.$$('#thPeople [data-pi]')).length !== 2) throw new Error('add a person failed');
        if (saved.on !== true || !saved.teams.restaurant || !saved.teams.restaurant.hidden || saved.teams.reception.label !== 'Front desk') throw new Error('collect lost settings');
    const saved2 = await pg.evaluate(() => collectThanks());
    if (saved2.teams.reception.tipUrl !== 'https://tips.example.com/team' || saved2.people.length !== 1 || saved2.people[0].tipUrl !== 'https://tips.example.com/anna') throw new Error('collect lost tip links / people');
  }, { mobile: false });
  // Staff photos (owner, 20 Dec 2026): a photo per person, only with the consent tick; the guest page shows it beside the name.
  await page(browser, 'hotel dashboard: staff photo needs the consent tick', '/hotels/dashboard.html', async pg => {
    const PH = 'https://theshou.com/img/samples/staff/reception-1.jpg';
    await pg.evaluate(ph => { DATA = { ro: false, hotel: { content: { thanks: { on: true, teams: {}, people: [{ name: 'Ana', team: 'reception', photo: ph, photoOk: true }, { name: 'Ben', team: 'reception' }] } } } }; renderThanksCard(); }, PH);
    if (!(await pg.$('#thPeople [data-pi="0"] img.th-av'))) throw new Error('photo not shown in the editor');
    if (!(await pg.$('#thPeople [data-pi="1"] [data-pup]'))) throw new Error('no "+ Photo" button');
    let c = await pg.evaluate(() => collectThanks());
    if (c.people[0].photo !== PH || c.people[0].photoOk !== true || c.people[1].photo) throw new Error('collect lost the photo / consent');
    await pg.evaluate(() => { document.querySelector('#thPeople [data-pi="0"] [data-pok]').checked = false; });
    const err = await pg.evaluate(() => saveThanks().then(() => '', e => e.message));
    if (!/agreed to show their photo/.test(err)) throw new Error('saved a photo without consent: ' + err);
    await pg.evaluate(() => document.querySelector('#thPeople [data-pi="0"] [data-pdel]').click());
    c = await pg.evaluate(() => collectThanks());
    if (c.people[0].photo) throw new Error('remove photo did not clear it');
  }, { mobile: false });
  await page(browser, 'hotel guest page: staff photo beside the name', '/hotels/sample.html', async pg => {
    await pg.evaluate(() => { THX = { teams: [{ key: 'reception' }], people: [{ name: 'Ana', team: 'reception', photo: 'https://theshou.com/img/samples/staff/reception-1.jpg' }, { name: 'Ben', team: 'reception' }] }; renderThxCard(); });
    await pg.click('#thxCard');
    if ((await pg.$$('#thxPeople button img.thx-av')).length !== 1) throw new Error('expected one photo chip');
    // photo cards (2026-12-20): with a photo in the team every person is a card, the photo ≥ 64 px wide
    if (!(await pg.$eval('#thxPeople', e => e.classList.contains('cards')))) throw new Error('not shown as photo cards');
    const w = await pg.$eval('#thxPeople img.thx-av', e => e.getBoundingClientRect().width);
    if (w < 64) throw new Error('photo too small: ' + w + 'px');
    if (!(await pg.$('#thxPeople .thx-ini'))) throw new Error('no initial for the person without a photo');
    if (!/Ben/.test(await pg.textContent('#thxPeople'))) throw new Error('name without photo missing');
  });
  // Tips PAID on the guest page (hotel-tips, 2026-12-20): the fee is shown BEFORE paying, the request names team / person /
  // amount only, and the page goes to Mollie's checkout (stubbed — never a real payment).
  await page(browser, 'hotel guest page: tip paid online — fee shown before paying (stubbed)', '/hotels/sample.html', async pg => {
    await pg.evaluate(() => { THX = { teams: [{ key: 'reception', label: 'Front desk' }, { key: 'team' }], people: [{ name: 'Ana', team: 'reception' }],
      online: { currency: 'EUR', presets: [200, 500, 1000], min: 100, max: 20000, feePct: 2, feePayer: 'guest' } }; renderThxCard(); });
    await pg.click('#thxCard');
    if (await pg.isVisible('#tpBox')) throw new Error('amounts shown before a team is picked');
    await pg.click('#thxTeams button >> nth=0');
    await pg.click('#thxPeople button >> nth=0');
    if (!(await pg.isVisible('#tpBox'))) throw new Error('tip amounts missing');
    if (await pg.isVisible('#thxTip')) throw new Error('provider link shown next to online tips');
    await pg.click('#tpAmts button >> nth=1');
    const sum = await pg.textContent('#tpSum');
    if (!/5\.00/.test(sum) || !/0\.10/.test(sum) || !/5\.10/.test(sum)) throw new Error('fee breakdown wrong: ' + sum);
    if (!/5\.10/.test(await pg.textContent('#tpPay'))) throw new Error('pay button does not show the total');
    const from = posted.length;
    await pg.click('#tpPay');
    await pg.waitForTimeout(600);
    const sent = posted.slice(from).find(b => b.action === 'tip_pay');
    if (!sent || sent.team !== 'reception' || sent.person !== 'Ana' || sent.amount !== 500) throw new Error('tip_pay request wrong: ' + JSON.stringify(sent));
    if (Object.keys(sent).some(k => /email|name|card/i.test(k))) throw new Error('guest data sent');
    return 'reception · Ana · 5.00 + 0.10 = 5.10';
  }, { mobile: false, apiStub: b => b.action === 'tip_pay' ? { ok: true, id: '00000000-0000-0000-0000-000000000000', checkoutUrl: 'https://nightly.invalid/checkout' } : null });
  // Tip & Shou, a restaurant's guest page (tips-venue-page, 2026-12-30): /tips/<slug>. Venue, payment, status and events are all stubbed.
  const TIPV = (split, o = {}) => ({ ok: true, venue: { slug: 'sample-restaurant', name: 'Sample Restaurant Brussels', kind: 'restaurant', area: 'near the Sablon, Brussels', country: 'BE',
    tz: 'Europe/Brussels', lat: 50.8412, lng: 4.3549, teams: [{ key: 'kitchen' }, { key: 'floor', label: 'Dining room' }, { key: 'bar' }],
    people: [{ key: 'p:floor:Noah', name: 'Noah', team: 'floor' }, { key: 'p:bar:Sofia', name: 'Sofia', team: 'bar' }], split, sample: true,
    online: { currency: 'EUR', presets: [200, 500, 1000], min: 200, max: 20000, feePct: 2, feePayer: 'guest' }, ...o } });
  const TIP_SHARES = { kitchen: 40, floor: 40, bar: 20 }, TIP_REVIEW = { review: 'https://g.page/r/nightly/review' }, TIP_ID = '11111111-1111-4111-8111-111111111111';
  const tipStub = (venue, status) => b => b.action === 'venue' ? venue : b.action === 'tip_status' ? { ok: true, amount: 500, currency: 'EUR', status }
    : b.action === 'tip_pay' ? { ok: true, id: TIP_ID, checkoutUrl: 'https://nightly.invalid/checkout' } : null;
  // 8 good events today (6 shown) + three that must never show: a shou.be link, a venue known only to the city, one 5 km away.
  const tipEvents = u => { if (!u.includes('/events?')) return null; if (!u.includes('category=music')) return { events: [] };
    const d = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels' }).format(new Date());
    const ev = (i, o) => ({ id: 'n' + i, name: 'AN INVENTED CONCERT WITH A VERY LONG TITLE ' + i, venue: 'Invented <b>Hall</b> ' + i, url: 'https://nightly.invalid/e' + i, seg: 'Live music',
      categorySlug: 'music', date: d, time: '20:00', geoPrecision: 'exact', lat: 50.8442, lng: 4.3549, ...o });
    return { events: [ev(90, { url: 'https://shou.be/e/x', name: 'HIDDEN' }), ev(91, { geoPrecision: 'city', name: 'HIDDEN' }), ev(92, { lat: 50.89, name: 'HIDDEN' }), ...[1, 2, 3, 4, 5, 6, 7, 8].map(i => ev(i))] }; };
  const tipPay = async pg => { const from = posted.length; await pg.click('#pay'); await pg.waitForTimeout(600); return posted.slice(from).find(b => b.action === 'tip_pay') || {}; };
  await page(browser, 'tip page: the guest picks a person, the fee shows before paying (stubbed)', '/tips/venue.html', async pg => {
    if ((await pg.textContent('#vname')) !== 'Sample Restaurant Brussels') throw new Error('name missing');
    if (await pg.isVisible('#shareBox') || await pg.isVisible('#review') || !(await pg.isVisible('#sample'))) throw new Error('shares / review card shown, or no sample line');
    if (!(await pg.isDisabled('#pay'))) throw new Error('pay enabled before a choice');
    await pg.click('#teams button >> nth=1');
    if (!/Dining room/.test(await pg.textContent('#teams')) || (await pg.$$('#people button')).length !== 1) throw new Error('team label / its people wrong');
    await pg.click('#people button >> nth=0');
    await pg.fill('#other', '1');
    if (!/at least €2/.test(await pg.textContent('#min')) || !(await pg.isDisabled('#pay'))) throw new Error('1.00 accepted');
    await pg.click('#amts button >> nth=1');
    const sum = await pg.textContent('#sum');
    if (!/5\.00.*0\.10.*5\.10/.test(sum) || !/5\.10/.test(await pg.textContent('#pay'))) throw new Error('breakdown wrong: ' + sum);
    await pg.fill('#msg', 'Lovely evening');
    const b = await tipPay(pg);
    if (b.pick !== 'p:floor:Noah' || b.amount !== 500 || b.message !== 'Lovely evening' || b.shares || b.from) throw new Error('request wrong: ' + JSON.stringify(b));
    return 'Noah · 5.00 + 0.10 = 5.10';
  }, { apiStub: tipStub(TIPV({ mode: 'guest', shares: null })), getStub: tipEvents });
  // Every kind of place (2027-01-01): a salon opens with its people (names, teams below), its own team, no restaurant word.
  const SALON = { kind: 'salon', name: 'Nightly Hair', sample: false, peopleFirst: true, teams: [{ key: 'stylists' }, { key: 'reception' }, { key: 't1', label: 'Nails <b>' }],
    people: [{ key: 'p:stylists:Lea', name: 'Lea', team: 'stylists' }, { key: 'p:t1:Zoé', name: 'Zoé', team: 't1' }] };
  await page(browser, 'tip page: a salon opens with its people, then the teams (stubbed)', '/tips/venue.html?lang=fr', async pg => {
    const y = async s => (await (await pg.$(s)).boundingBox()).y;
    if ((await pg.$$('#people button')).length !== 2 || (await y('#people')) > (await y('#teams')) || !/Ou choisissez une équipe/.test(await pg.textContent('#pplH'))) throw new Error('people not first');
    if (!/Stylistes/.test(await pg.textContent('#teams')) || !/Accueil/.test(await pg.textContent('#teams')) || await pg.$('#teams b')) throw new Error('team names');
    await pg.click('#people button >> nth=1'); await pg.click('#amts button >> nth=1');
    if (await pg.$('#teams [aria-pressed="true"]')) throw new Error('team and person both picked');
    const a = (await tipPay(pg)).pick; await pg.waitForTimeout(200);
    if (a !== 'p:t1:Zoé') throw new Error('person: ' + a);
    return a;
  }, { apiStub: tipStub(TIPV({ mode: 'guest', shares: null }, SALON)), getStub: tipEvents });
  await page(browser, 'tip page: a salon, a team instead of a person (stubbed)', '/tips/venue.html', async pg => {
    await pg.click('#people button >> nth=0'); await pg.click('#amts button >> nth=0'); await pg.click('#people button >> nth=0');
    if (!(await pg.isDisabled('#pay'))) throw new Error('nobody picked, yet it can be paid');
    await pg.click('#teams button >> nth=2');
    const a = (await tipPay(pg)).pick; if (a !== 't1') throw new Error('team: ' + a);
  }, { apiStub: tipStub(TIPV({ mode: 'guest', shares: null }, SALON)), getStub: tipEvents });
  const APTV = { kind: 'apartment', slug: 'nightly-loft', name: 'Nightly Loft', area: null, lat: undefined, lng: undefined, sample: false, peopleFirst: true, teams: [{ key: 'host' }, { key: 'cleaning' }], people: [{ key: 'p:cleaning:Maria', name: 'Maria', team: 'cleaning' }] };
  await page(browser, 'tip page: from an apartment\'s guide, and back to it (stubbed)', '/tips/venue.html?apt=nightly-loft&lang=nl', async pg => {
    const g = await pg.$eval('#guide', a => a.getAttribute('href') + '|' + a.textContent);
    if (g !== '/apartments/u/nightly-loft?lang=nl|‹ Terug naar je gids') throw new Error('guide link: ' + g);
    if (!/Je host/.test(await pg.textContent('#teams')) || !/Schoonmaak/.test(await pg.textContent('#people'))) throw new Error('names');
    await pg.click('#teams button >> nth=0'); await pg.click('#amts button >> nth=1');
    const b = await tipPay(pg); if (b.apt !== 'nightly-loft' || b.slug || b.pick !== 'host') throw new Error('sent: ' + JSON.stringify(b));
  }, { apiStub: tipStub(TIPV({ mode: 'guest', shares: null }, APTV)), getStub: tipEvents });
  await page(browser, 'tip page: fixed shares are shown and can\'t be changed (stubbed)', '/tips/venue.html?lang=fr', async pg => {
    if (await pg.isVisible('#pickBox') || (await pg.$$('.step')).length) throw new Error('the guest can change fixed shares');
    await pg.click('#amts button >> nth=1');
    const x = (await pg.textContent('#shares')).replace(/\s/g, ' ');
    if (!/Cuisine.*2,00.*40 %.*Dining room.*40 %.*Bar.*1,00.*20 %/.test(x)) throw new Error('shares wrong: ' + x);
    const b = await tipPay(pg);
    if (b.amount !== 500 || b.shares || b.pick || b.lang !== 'fr') throw new Error('request wrong: ' + JSON.stringify(b));
    return 'fr · 40 / 40 / 20';
  }, { apiStub: tipStub(TIPV({ mode: 'fixed', shares: TIP_SHARES })), getStub: tipEvents });
  await page(browser, 'tip page: suggested shares change and always make 100 % (stubbed)', '/tips/venue.html', async pg => {
    await pg.click('#amts button >> nth=1');
    const pcs = () => pg.$$eval('.pc', e => e.map(x => parseInt(x.textContent, 10)));
    const step = async d => { const b = await pg.$(`.share:first-child .step[data-d="${d}"]:not([disabled])`); if (!b) return false; await b.click();
      const p = await pcs(); if (p.reduce((a, c) => a + c, 0) !== 100) throw new Error('shares sum to ' + p); return true; };
    for (let i = 0; i < 25 && await step(5); i++) { /* to the top */ }
    if ((await pcs()).join() !== '100,0,0') throw new Error('kitchen does not reach 100: ' + await pcs());
    await step(-5); await step(-5);
    const p = await pcs(), b = await tipPay(pg);
    if (!b.shares || [b.shares.kitchen, b.shares.floor, b.shares.bar].join() !== p.join() || b.pick) throw new Error('request wrong: ' + JSON.stringify(b));
    return p.join(' / ');
  }, { apiStub: tipStub(TIPV({ mode: 'suggest', shares: TIP_SHARES }, TIP_REVIEW)), getStub: tipEvents });
  await page(browser, 'tip page: back from the payment — thank-you, review, nearby (stubbed)', '/tips/venue.html?tip=' + TIP_ID, async pg => {
    if (!/€5\.00 was paid/.test(await pg.textContent('#thanksT')) || await pg.isVisible('#tip')) throw new Error('no thank-you');
    if (!(await pg.isVisible('#thanksRev')) || (await pg.getAttribute('#thanksRev', 'href')) !== TIP_REVIEW.review) throw new Error('review missing in the thank-you');
    if (/tip=/.test(pg.url())) throw new Error('URL not cleaned');
    const evs = await pg.textContent('#evs');
    if ((await pg.$$('#evs a.ev')).length !== 6 || !/min walk/.test(evs) || /HIDDEN/i.test(evs) || await pg.$('#evs b')) throw new Error('event cards wrong');
    await pg.click('#again');
    if (!(await pg.isVisible('#tip'))) throw new Error('no way to tip again');
    return 'paid · 6 events';
  }, { apiStub: tipStub(TIPV({ mode: 'guest', shares: null }, TIP_REVIEW), 'paid'), getStub: tipEvents });
  await page(browser, 'tip page: a payment that failed says nothing was charged (stubbed)', '/tips/venue.html?lang=uk&tip=' + TIP_ID, async pg => {
    if (!/Кошти не списано/.test(await pg.textContent('#thanksT')) || await pg.isVisible('#thanksRev')) throw new Error('wrong message after a failed payment');
    return 'uk · not charged';
  }, { apiStub: tipStub(TIPV({ mode: 'guest', shares: null }, TIP_REVIEW), 'canceled'), getStub: tipEvents });
  await page(browser, 'tip page: tips switched off → review and nearby stay (stubbed)', '/tips/venue.html', async pg => {
    if (!(await pg.isVisible('#off')) || await pg.isVisible('#tip') || !(await pg.isVisible('#review')) || !(await pg.isVisible('#near'))) throw new Error('wrong areas');
  }, { apiStub: tipStub(TIPV({ mode: 'guest', shares: null }, { online: null, ...TIP_REVIEW })), getStub: tipEvents });
  await page(browser, 'tip page: a QR card\'s person is picked (stubbed)', '/tips/venue.html?p=p:bar:Sofia', async pg => {
    if (!/Sofia/.test(await pg.textContent('#people [aria-pressed="true"]'))) throw new Error('?p= not picked');
  }, { apiStub: tipStub(TIPV({ mode: 'guest', shares: null })), getStub: tipEvents });
  await page(browser, 'tip page: a draft opens for its manager only, and says so (stubbed)', '/tips/venue.html', async pg => {
    if (!/isn’t live yet/.test(await pg.textContent('#sample')) || !(await pg.isVisible('#sample'))) throw new Error('no preview line');
  }, { apiStub: tipStub({ ...TIPV({ mode: 'guest', shares: null }, { online: null, sample: undefined }), preview: 'draft' }), getStub: tipEvents });
  await page(browser, 'tip page: an unknown place (stubbed)', '/tips/venue.html?slug=nightly-unknown', async pg => {
    if (!/isn’t available/.test(await pg.textContent('#goneT')) || await pg.isVisible('#tip')) throw new Error('no "not available"');
  }, { apiStub: b => b.action === 'venue' ? { _status: 404, error: 'not found' } : null });
  // The restaurant dashboard + its QR cards (tips-venue-dashboard, 2026-12-31): every answer stubbed, nothing saved or connected.
  const VD_CONTENT = { teams: { kitchen: { on: true }, floor: { on: true, label: 'Dining room' }, bar: { on: true } }, people: [{ name: 'Noah', team: 'floor' }, { name: 'Sofia <b>', team: 'bar' }],
    split: { mode: 'suggest', shares: { kitchen: 40, floor: 40, bar: 20 } } };
  const VD_KEYS = ['kitchen', 'floor', 'bar', 'p:floor:Noah', 'p:bar:Sofia <b>'];
  const vdMe = (o = {}, tips = {}) => ({ ok: true, venue: { id: 1, slug: 'nightly-bistro', name: 'Nightly Bistro', kind: 'restaurant', area: 'Ghent', address: '', country: 'BE', tz: 'Europe/Brussels', lat: null, lng: null,
      review_url: null, status: 'draft', sample: false, content: VD_CONTENT, guestUrl: 'https://theshou.com/tips/nightly-bistro', ...o },
    teams: [['kitchen', 'Kitchen'], ['floor', 'Floor'], ['bar', 'Bar'], ['team', 'The whole team']].map(([key, name]) => ({ key, name, on: key !== 'team' })), keys: VD_KEYS,
    ownTeams: ['t1', 't2'], kinds: [['restaurant', 'Restaurant'], ['bar', 'Bar'], ['salon', 'Hair or beauty salon'], ['other', 'Other place']].map(([key, name]) => ({ key, name })),
    tips: { allowed: true, enabled: true, testmode: true, feePct: 2, currency: 'EUR', online: false, connection: null, ...tips } });
  const VD_REP = { ok: true, week: '2026-12-28', until: '2027-01-03', thisWeek: '2026-12-28', weeks: ['2026-12-28', '2026-12-21'], count: 2, tips: 1501, fees: 30, currency: 'EUR', testmode: true,
    lines: [{ key: 'p:bar:Ana', team: 'bar', label: 'Bar', person: 'Ana', count: 2, cents: 900 }, { key: 'kitchen', team: 'kitchen', label: 'Kitchen', person: null, count: 1, cents: 601 }],
    messages: [{ day: '2026-12-28', from: 'Mia', message: 'Merci <img src=x onerror=alert(1)>' }], csv: 'a,b\n', tipsCsv: 'c,d\n' };
  const vdStub = (me, extra) => b => (extra && extra(b)) || (b.action === 'me' ? me : b.action === 'tips_list' ? VD_REP : null);
  await page(browser, 'tips dashboard: signed out → Your places', '/tips/dashboard.html', async pg => {
    if (!(await pg.isVisible('#out')) || await pg.isVisible('#app') || !(await pg.$('#out a[href="/signin"]'))) throw new Error('no way back to Your places');
  });
  await page(browser, 'tips dashboard: weekly report, team, shares, go live (stubbed)', '/tips/dashboard.html?s=nightly-fixture', async pg => {
    if (/[?&]s=/.test(pg.url())) throw new Error('session left in the address bar');
    const rep = await pg.textContent('#tipsCard');
    if (!/€15\.01/.test(rep) || !/Ana/.test(rep) || !/€6\.01/.test(rep) || !/Test payments/.test(rep)) throw new Error('report wrong');
    if (await pg.$('#tipsCard img') || !/Merci </.test(rep)) throw new Error('a guest message is not shown as plain text');
    const n0 = posted.length, sent = a => posted.slice(n0).filter(b => b.action === a).pop();
    // shares: never saved unless they make 100 %
    await pg.fill('#shares input >> nth=0', '50');
    if (!(await pg.isDisabled('#saveS')) || !/Total 110 %/.test(await pg.textContent('#tot'))) throw new Error('110 % can be saved');
    await pg.fill('#shares input >> nth=1', '30'); await pg.click('#saveS'); await pg.waitForTimeout(300);
    const s = sent('save_split');
    if (!s || s.mode !== 'suggest' || s.shares.kitchen !== 50 || Object.values(s.shares).reduce((a, c) => a + c, 0) !== 100) throw new Error('shares sent wrong: ' + JSON.stringify(s));
    await pg.click('#modes input[value="guest"]');
    if (await pg.$('#shares input')) throw new Error('shares shown though the guest chooses');
    // the team
    await pg.click('#addP'); await pg.fill('#people .person:last-child [data-n]', 'Léa'); await pg.selectOption('#people .person:last-child select', 'kitchen');
    await pg.click('#saveP'); await pg.waitForTimeout(300);
    const p = sent('save_people');
    if (!p || p.people.length !== 3 || p.people[2].name !== 'Léa' || p.people[2].team !== 'kitchen' || p.teams.floor.label !== 'Dining room' || p.teams.team) throw new Error('team sent wrong: ' + JSON.stringify(p));
    if (!/please check them/i.test(await pg.textContent('#splM'))) throw new Error('changed shares not said');
    await pg.click('#liveGo'); await pg.waitForTimeout(300);
    if ((sent('set_status') || {}).status !== 'live' || !/live/i.test(await pg.textContent('#state'))) throw new Error('go live');
    const links = await pg.$$eval('#liveCard a', a => a.map(x => x.getAttribute('href')).join());
    if (links !== '/tips/nightly-bistro,/tips/cards?slug=nightly-bistro') throw new Error('links: ' + links);
    return '€15.01 · 100 % · live';
  }, { apiStub: vdStub(vdMe(), b => b.action === 'save_split' ? vdMe() : b.action === 'save_people' ? { ...vdMe(), splitChanged: true } : b.action === 'set_status' ? vdMe({ status: b.status }) : null) });
  const SALON_ME = { ...vdMe({ kind: 'salon', content: { teams: {}, split: { mode: 'guest' } } }), teams: [{ key: 'stylists', name: 'Stylists', on: true }, { key: 'reception', name: 'Reception', on: true }, { key: 'team', name: 'The whole team', on: false }], keys: ['stylists', 'reception'] };
  await page(browser, 'tips dashboard: another kind of place, a team of its own (stubbed)', '/tips/dashboard.html?s=nightly-fixture', async pg => {
    const n0 = posted.length, sent = a => posted.slice(n0).filter(b => b.action === a).pop();
    await pg.selectOption('#fKind', 'salon'); await pg.click('#saveV'); await pg.waitForTimeout(300);
    if ((sent('save_venue') || {}).kind !== 'salon' || !/Stylists/.test(await pg.textContent('#teams')) || /Kitchen/.test(await pg.textContent('#teams'))) throw new Error('teams do not follow the kind');
    await pg.click('#addT'); await pg.fill('#teams .team:last-child [data-l]', 'Nails'); await pg.click('#addP');
    await pg.fill('#people .person:last-child [data-n]', 'Zoé'); await pg.selectOption('#people .person:last-child select', { label: 'Nails' });
    await pg.click('#addT'); if (await pg.isVisible('#addT')) throw new Error('more teams than allowed');
    if ((await pg.inputValue('#people .person:last-child [data-n]')) !== 'Zoé') throw new Error('a typed name was lost');
    await pg.click('#saveP'); await pg.waitForTimeout(300);
    const p = sent('save_people'), z = p.people[p.people.length - 1];
    if (p.teams.t1.label !== 'Nails' || !p.teams.t1.on || z.name !== 'Zoé' || z.team !== 't1') throw new Error('sent wrong: ' + JSON.stringify(p));
    return 'Nails · Zoé';
  }, { apiStub: vdStub(vdMe(), b => b.action === 'save_venue' || b.action === 'save_people' ? SALON_ME : null) });
  const APT_ME = { ...vdMe({ kind: 'apartment', name: 'Apartments', guestUrl: null, status: 'live', content: { teams: {}, split: { mode: 'guest' } } }, { connection: { org: 'Loft BV', ready: true } }), extras: { open: true, testmode: true },
    teams: [{ key: 'host', name: 'Host', on: true }, { key: 'cleaning', name: 'Cleaning', on: true }, { key: 'team', name: 'The whole team', on: false }], keys: ['host', 'cleaning'] };
  const APT_REP = { places: [{ name: 'Loft <i>', count: 2, cents: 1000 }, { name: 'Studio', count: 1, cents: 501 }], extras: [{ when: '2026-12-30T10:00:00Z', label: 'Late check-out', place: 'Studio', cents: 2500, currency: 'EUR', testmode: true, guest: 'Mia <b>', contact: 'mia@example.com' }] };
  await page(browser, 'tips dashboard: a host\'s apartments — tips and extras in one place (stubbed)', '/tips/dashboard.html?s=nightly-fixture', async pg => {
    await pg.waitForSelector('#tsPlaces');
    for (const id of ['liveCard', 'placeCard', 'delCard', 'state']) if (await pg.isVisible('#' + id)) throw new Error(id + ' shown');
    if ((await pg.getAttribute('#back', 'href')) !== '/apartments/dashboard' || (await pg.textContent('#vname')) !== 'Your apartments') throw new Error('head');
    const x = await pg.textContent('#tips');
    for (const w of ['in my guides', 'tips and for the extras|Tips and paid extras', 'Loft <i>', 'Extras paid online', 'Late check-out', '€25.00', 'Mia <b>']) if (!new RegExp(w).test(x)) throw new Error('missing: ' + w);
    if (await pg.$('#tips td i, #tips td small b')) throw new Error('a name is not shown as plain text');
    if (!/Host/.test(await pg.textContent('#teams')) || !/Cleaning/.test(await pg.textContent('#teams'))) throw new Error('teams');
    await pg.evaluate(() => { D.tips.allowed = false; drawTips(); });
    if (!(await pg.$('#tsSoonTips')) || !(await pg.$('#tsDisc')) || await pg.$('#tsOnline')) throw new Error('extras only: Mollie yes, tips "soon"');
    const sw = await pg.evaluate(() => document.documentElement.scrollWidth); if (sw > 400) throw new Error('overflow at phone width ' + sw);
  }, { apiStub: b => b.action === 'me' ? APT_ME : b.action === 'tips_list' ? { ...VD_REP, ...APT_REP } : null });
  await page(browser, 'tips dashboard: Mollie back, tips on, the place saved (stubbed)', '/tips/dashboard.html?s=nightly-fixture&tips=ok', async pg => {
    if (!/Mollie is connected/.test(await pg.textContent('#tsMsg')) || !/Test mode/.test(await pg.textContent('#tips'))) throw new Error('back from Mollie not said / no test badge');
    const n0 = posted.length, sent = a => posted.slice(n0).filter(b => b.action === a).pop();
    await pg.check('#tsOnline'); await pg.waitForTimeout(300);
    if ((sent('set_online') || {}).on !== true || !(await pg.isChecked('#tsOnline')) || !/can leave a tip/.test(await pg.textContent('#tsMsg'))) throw new Error('tips not switched on');
    await pg.fill('#fRev', 'https://evil.example/'); await pg.click('#saveV'); await pg.waitForTimeout(300);
    if (!/must be a Google link/.test(await pg.textContent('#venM'))) throw new Error('the refusal is not shown');
    if ((sent('save_venue') || {}).name !== 'Nightly Bistro') throw new Error('details not sent');
    await pg.fill('#delN', 'wrong'); await pg.click('#del'); await pg.waitForTimeout(300);
    if (!/exactly/.test(await pg.textContent('#delM'))) throw new Error('delete without the name');
  }, { apiStub: vdStub(vdMe({ status: 'live' }, { connection: { org: 'Nightly BV', ready: true } }), b => b.action === 'set_online' ? vdMe({ status: 'live' }, { online: b.on, connection: { org: 'Nightly BV', ready: true } })
    : b.action === 'save_venue' ? { _status: 400, error: 'The review link must be a Google link.' } : b.action === 'delete_venue' ? { _status: 400, error: 'Type the place’s name exactly to confirm.' } : null) });
  await page(browser, 'tips dashboard: a new place before online tips open (stubbed)', '/tips/dashboard.html?s=nightly-fixture', async pg => {
    if (!/open for new places soon/.test(await pg.textContent('#tips')) || await pg.$('#tips button') || await pg.$('#tips input')) throw new Error('online tips offered');
  }, { apiStub: vdStub(vdMe({}, { allowed: false })) });
  await page(browser, 'tips dashboard: company details asked before real tips (stubbed)', '/tips/dashboard.html?s=nightly-fixture', async pg => {
    if (!/Add your company and VAT details/.test(await pg.textContent('#tsDetails')) || (await pg.getAttribute('#tsDetails a', 'href')) !== '/signin#account') throw new Error('not asked');
    if (!(await pg.isDisabled('#tsOnline'))) throw new Error('real tips can be switched on without the details');
    await pg.evaluate(() => { D.tips.testmode = true; drawTips(); });
    await pg.check('#tsOnline'); await pg.waitForTimeout(300);
    if (await pg.isChecked('#tsOnline') || !/details first/.test(await pg.textContent('#tsMsg'))) throw new Error('the refusal is not shown');
  }, { apiStub: vdStub(vdMe({ status: 'live' }, { testmode: false, details: { ready: false, reason: 'none', mine: true }, connection: { org: 'Nightly BV', ready: true } }),
    b => b.action === 'set_online' ? { _status: 409, error: 'Add your company and VAT details first: theshou.com/signin, tab Account.', code: 'details_needed' } : null) });
  // ONE section for every kind of place (1 Jan 2027): hotels and restaurants show the same steps, in the same order, with the same words.
  let SECT = null;
  const steps = pg => pg.$$eval('[data-step] .ts-h', a => a.map(x => x.textContent).join('|'));
  await page(browser, 'tips and payments: the restaurant section on a phone (stubbed)', '/tips/dashboard.html?s=nightly-fixture', async pg => {
    await pg.waitForSelector('#tsPeriod'); SECT = await steps(pg);
    if (SECT !== 'Your company details (done)|Your Mollie account (done)|Let guests tip (done)|Tips for your team') throw new Error('steps: ' + SECT);
    if (!(await pg.evaluate(() => { const c = document.getElementById('tips').getBoundingClientRect(); return [...document.querySelectorAll('#tips *')].every(e => e.getBoundingClientRect().right <= c.right + 1); }))) throw new Error('something is wider than its card');
    const sw = await pg.evaluate(() => document.documentElement.scrollWidth); if (sw > 400) throw new Error('overflow at phone width ' + sw);
  }, { apiStub: vdStub(vdMe({ status: 'live' }, { online: true, details: { ready: true, reason: null, mine: true }, connection: { org: 'Nightly BV', ready: true } })) });
  await page(browser, 'tips and payments: the hotel section = the restaurant section, on a phone (stubbed)', '/hotels/dashboard.html', async pg => {
    await pg.evaluate(() => { DATA = { ro: false, hotel: { content: { thanks: { on: true, online: true } } } }; for (let e = document.getElementById('tipsCard').parentElement; e && e !== document.body; e = e.parentElement) { e.hidden = false; e.style.display = 'block'; e.classList.remove('hidden', 'hide'); }
      _tp = { ok: true, allowed: true, enabled: true, testmode: true, fee: { pct: 2 }, currency: 'EUR', online: true, details: { ready: true, mine: true }, connection: { org: 'Nightly BV', ready: true } };
      _tpList = { ok: true, month: '2026-12', months: ['2026-12'], summary: { count: 1, tips: 500, fees: 10, currency: 'EUR', testmode: true, byPerson: [{ team: 'team', name: 'Ana <i>', count: 1, tips: 500 }], byTeam: {} }, csv: 'x' }; renderTips(); });
    const now = await steps(pg); if (!SECT || now !== SECT) throw new Error('not the same section: ' + now);
    const fits = await pg.evaluate(() => { const c = document.getElementById('tipsCard').getBoundingClientRect(); return c.width > 250 && [...document.querySelectorAll('#tpDash *')].every(e => e.getBoundingClientRect().right <= c.right + 1); });
    if (!fits) throw new Error('hidden, or wider than its card');
    if (await pg.$('#tpDash i')) throw new Error('a name is not shown as plain text');
  });
  const CARDV = split => b => b.action === 'venue' ? { ok: true, venue: { slug: 'nightly-bistro', name: 'Nightly Bistro', teams: [{ key: 'kitchen' }, { key: 'floor', label: 'Dining room' }],
    people: [{ key: 'p:floor:Noé', name: 'Noé', team: 'floor' }], split, online: null } } : null;
  await page(browser, 'tip cards: a QR per place, team and person, drawn in the page (stubbed)', '/tips/cards.html?slug=nightly-bistro', async pg => {
    const c = await pg.$$eval('.qc', a => a.map(x => [x.getAttribute('data-url'), !!x.querySelector('svg path[fill="#000"]')]));
    const want = ['', '?team=kitchen', '?team=floor', '?p=p%3Afloor%3ANo%C3%A9'].map(q => 'https://theshou.com/tips/nightly-bistro' + q);
    if (c.map(x => x[0]).join() !== want.join() || !c.every(x => x[1])) throw new Error('cards wrong: ' + JSON.stringify(c));
    // One code's exact modules (read back correctly with a QR reader on 31 Dec 2026): a change in qr.js must be checked with a reader again.
    const h = await pg.evaluate(async () => { const s = ShouQR.matrix('https://theshou.com/tips/nightly-bistro').map(r => r.map(x => x ? 1 : 0).join('')).join('\n');
      return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join(''); });
    if (h !== '759edea1d604faa9') throw new Error('QR modules changed: ' + h);
    await pg.selectOption('#lang', 'fr'); if (!/Scannez/.test(await pg.textContent('.qc'))) throw new Error('language');
    return '4 cards';
  }, { apiStub: CARDV({ mode: 'guest', shares: null }) });
  await page(browser, 'tip cards: shared tips → the same card for every table (stubbed)', '/tips/cards.html?slug=nightly-bistro', async pg => {
    const c = await pg.$$eval('.qc', a => a.map(x => x.getAttribute('data-url')));
    if (c.length !== 4 || new Set(c).size !== 1) throw new Error('cards: ' + c);
  }, { apiStub: CARDV({ mode: 'fixed', shares: { kitchen: 50, floor: 50 } }) });
  // "Other" never below the smallest preset (2026-12-22): the hint names the minimum in the hotel's currency, a lower amount is
  // explained and never sent (min 100 from an older server still shows 2.00 = the smallest preset).
  await page(browser, 'hotel guest page: tip "Other" below the minimum (stubbed)', '/hotels/sample.html', async pg => {
    await pg.evaluate(() => { THX = { teams: [{ key: 'reception' }],
      online: { currency: 'GBP', presets: [200, 500, 1000], min: 100, max: 20000, feePct: 2, feePayer: 'guest' } }; renderThxCard(); });
    await pg.click('#thxCard');
    const hint = await pg.textContent('#tpMin');
    if (!/Minimum £2\.00/.test(hint)) throw new Error('no minimum hint: ' + hint);
    await pg.fill('#tpOther', '1.5');
    if (!/at least £2\.00/.test(await pg.textContent('#tpMin')) || !(await pg.$eval('#tpMin', e => e.classList.contains('err')))) throw new Error('below-minimum not explained');
    if (!(await pg.$eval('#tpPay', e => e.disabled))) throw new Error('pay enabled below the minimum');
    const from = posted.length;
    await pg.$eval('#tpPay', e => e.click()); await pg.waitForTimeout(300);
    if (posted.slice(from).some(b => b.action === 'tip_pay')) throw new Error('tip_pay sent below the minimum');
    await pg.fill('#tpOther', '2');
    if (await pg.$eval('#tpPay', e => e.disabled)) throw new Error('pay disabled at the minimum');
    if (/at least/.test(await pg.textContent('#tpMin'))) throw new Error('error left at the minimum');
    return 'Minimum £2.00 · 1.50 refused on the page · 2.00 ok';
  }, { mobile: false });
  // "Messages only with a tip" (2026-12-22, public_content thanks.tipOnly): no free "Send my thanks"; with online tips the
  // message appears once an amount is chosen and travels with tip_pay; with tip links only, only "Leave a tip" shows.
  await page(browser, 'hotel guest page: messages only with a tip (stubbed)', '/hotels/sample.html', async pg => {
    // switch off = as before
    await pg.evaluate(() => { THX = { teams: [{ key: 'team' }] }; renderThxCard(); });
    await pg.click('#thxCard');
    if (!(await pg.isVisible('#thxText')) || !(await pg.isVisible('#thxSend')) || await pg.$eval('#thxSend', e => e.disabled)) throw new Error('free thanks missing without the switch');
    await pg.click('#thxClose');
    // tip links only: no message, no send button, only "Leave a tip"
    await pg.evaluate(() => { THX = { teams: [{ key: 'reception', tipUrl: 'https://tips.example.com/r' }], tipOnly: true, online: null }; renderThxCard(); });
    await pg.click('#thxCard');
    if (await pg.isVisible('#thxText') || await pg.isVisible('#thxSend')) throw new Error('free message offered with tip links only');
    if (!(await pg.isVisible('#thxTip'))) throw new Error('"Leave a tip" missing');
    await pg.click('#thxClose');
    // online tips: the message appears once an amount is chosen and goes with tip_pay (the page then leaves for the checkout)
    await pg.evaluate(() => { THX = { teams: [{ key: 'reception' }, { key: 'team' }], people: [{ name: 'Ana', team: 'reception' }], tipOnly: true,
      online: { currency: 'EUR', presets: [200, 500, 1000], min: 200, max: 20000, feePct: 2, feePayer: 'guest' } }; renderThxCard(); });
    await pg.click('#thxCard');
    if (await pg.isVisible('#thxText') || await pg.isVisible('#thxName')) throw new Error('message shown before an amount');
    if (!(await pg.isVisible('#thxSend')) || !(await pg.$eval('#thxSend', e => e.disabled)) || !/Choose an amount to leave a message/.test(await pg.textContent('#thxSend')))
      throw new Error('send button not "Choose an amount to leave a message" (disabled)');
    await pg.click('#thxTeams button >> nth=1');
    if (await pg.isVisible('#thxText')) throw new Error('message shown before an amount (team picked)');
    await pg.click('#tpAmts button >> nth=1');
    if (!(await pg.isVisible('#thxText')) || !(await pg.isVisible('#thxName'))) throw new Error('message not shown after an amount');
    if (await pg.isVisible('#thxSend')) throw new Error('free "Send my thanks" offered');
    await pg.fill('#thxName', 'Bob'); await pg.fill('#thxText', 'Thanks for everything');
    const from = posted.length;
    await pg.click('#tpPay'); await pg.waitForTimeout(600);
    const sent = posted.slice(from).find(b => b.action === 'tip_pay');
    if (!sent || sent.amount !== 500 || sent.team !== 'team' || sent.message !== 'Thanks for everything' || sent.staffName !== 'Bob') throw new Error('tip_pay without the message: ' + JSON.stringify(sent));
    if (posted.slice(from).some(b => b.action === 'guest_request' && b.kind === 'thanks')) throw new Error('a free thanks was sent');
    return 'off: as before · links only: "Leave a tip" only · online: message after an amount, sent with the tip';
  }, { mobile: false, apiStub: b => b.action === 'tip_pay' ? { ok: true, id: '00000000-0000-0000-0000-000000000000', checkoutUrl: 'https://nightly.invalid/checkout' } : null });
  // The after-stay email's "Thank the team" button links the guest page with ?thx=1: the form opens by itself.
  await page(browser, 'hotel guest page: ?thx=1 opens "Thank the team" (after-stay email)', '/hotels/sample.html?thx=1', async pg => {
    // boot() already ran handleThxParam with the page's own (thanks-less) sample data; replay it with Thank the team on.
    await pg.evaluate(() => { THX = { teams: [{ key: 'team' }] }; renderThxCard(); history.replaceState({}, '', location.pathname + '?thx=1'); handleThxParam(); });
    if (!(await pg.evaluate(() => document.getElementById('thxModal').classList.contains('on')))) throw new Error('form not opened');
    if (/[?&]thx=/.test(await pg.evaluate(() => location.search))) throw new Error('?thx=1 left in the URL');
    return 'opened · URL cleaned';
  });
  // "how can I tip?" (2026-12-21, owner): answered from Thank the team, not the event search; "tips for dinner" stays a places question.
  await page(browser, 'hotel guest page: "how can I tip?" → Thank the team', '/hotels/sample.html', async pg => {
    await pg.evaluate(() => { THX = { teams: [{ key: 'team', tipUrl: 'https://example.org/tip' }] }; renderThxCard(); });
    const r = await pg.evaluate(() => ({ intent: qIntent('how can I tip?'), fr: qIntent('pourboire ?'), dinner: qIntent('any tips for dinner?'),
      html: (conciergePick('how can I tip?') || {}).html || '' }));
    if (r.intent !== 'thanks' || r.fr !== 'thanks') throw new Error('not recognised: ' + JSON.stringify(r));
    if (r.dinner === 'thanks') throw new Error('"tips for dinner" taken as a tip question');
    if (!/data-thx-open/.test(r.html) || !/leave a tip/i.test(r.html)) throw new Error('no answer with the Thank the team link');
    await pg.evaluate(() => { const d = document.createElement('div'); d.innerHTML = conciergePick('how can I tip?').html; document.body.appendChild(d); d.querySelector('[data-thx-open]').click(); });
    if (!(await pg.evaluate(() => document.getElementById('thxModal').classList.contains('on')))) throw new Error('form not opened');
    const off = await pg.evaluate(() => { THX = null; return conciergePick('how can I tip?'); });
    if (off) throw new Error('answered although the hotel has no Thank the team');
    return 'thanks intent · tip wording · opens the form · off → search as before';
  });
  await page(browser, 'hotel dashboard: tips paid online — connect, month, payroll (stubbed)', '/hotels/dashboard.html', async pg => {
    await pg.evaluate(() => { DATA = { ro: false, hotel: { content: { thanks: { on: true, online: true } } } };
      _tp = { ok: true, allowed: true, enabled: true, testmode: true, fee: { pct: 2, payer: 'guest' }, currency: 'EUR', online: true,
        connection: { org: 'Nightly Hotel BV', canReceive: false, ready: true } };
      _tpList = { ok: true, month: '2026-12', months: ['2026-12'], year: { year: '2026', count: 7, tips: 4200, fees: 84, currency: 'EUR' }, summary: { count: 2, tips: 1500, fees: 30, currency: 'EUR',
        byPerson: [{ team: 'reception', name: 'Ana', count: 2, tips: 1500 }], byTeam: { reception: { team: 'reception', count: 2, tips: 1500 } } },
        statement: { fees: 30, net: 25, vat: 5, rate: 21, testmode: true }, csv: 'month,team,person,tips,amount_eur\n' };
      renderTips(); });
    const txt = await pg.textContent('#tpDash');
    for (const w of ['Test mode', 'Nightly Hotel BV', 'Ana', 'Download for payroll', 'Shou’s service fee, already collected by Mollie: €0.30 (€0.25 + VAT 21% €0.05)', 'December 2026', '2026 so far · 7 tips', '€42.00'])
      if (!txt.includes(w)) throw new Error('missing: ' + w);
    if (!(await pg.$eval('#tsOnline', e => e.checked))) throw new Error('online switch not ticked');
    if (!(await pg.evaluate(() => collectThanks().online === true))) throw new Error('save loses the online switch');
    await pg.evaluate(() => { _tp.connection = null; renderTips(); });
    if (!(await pg.$('#tsConnect')) || !(await pg.isDisabled('#tsOnline'))) throw new Error('no Connect Mollie button / tips on without Mollie');
    return 'connected · month · CSV · statement · connect';
  }, { mobile: false });
  // Every tip on its own line + the UK Tips Act note (owner, 24 Dec 2026): a second CSV button when the list carries tipsCsv;
  // a UK hotel (tips_status country GB) is told Mollie's fee is its own cost; a Belgian hotel sees no such note.
  await page(browser, 'hotel dashboard: "Download every tip" + UK Tips Act note (stubbed)', '/hotels/dashboard.html', async pg => {
    const set = cc => pg.evaluate(cc => { DATA = { ro: false, hotel: { content: { thanks: { on: true, online: true } } } };
      _tp = { ok: true, allowed: true, enabled: true, testmode: true, fee: { pct: 2, payer: 'guest' }, currency: cc === 'GB' ? 'GBP' : 'EUR', country: cc, online: true,
        connection: { org: 'Nightly Hotel Ltd', canReceive: true, ready: true } };
      _tpList = { ok: true, month: '2026-12', months: ['2026-12'], summary: { count: 1, tips: 500, fees: 10, currency: _tp.currency,
        byPerson: [{ team: 'reception', name: 'Ana', count: 1, tips: 500 }], byTeam: { reception: { team: 'reception', count: 1, tips: 500 } } },
        statement: { fees: 10, net: 10, vat: 0, rate: 0, testmode: true }, csv: 'month,team,person,tips,amount\n',
        tipsCsv: 'date,time,team,person,tip,shou_fee_paid_by_guest,guest_paid,currency,payment_reference,mode\n2026-12-03,22:41,"Reception","Ana",5.00,0.10,5.10,GBP,"tr_abc",test\n' };
      renderTips(); }, cc);
    await set('GB');
    if (!(await pg.$('#tsAll'))) throw new Error('no "Download every tip" button');
    const uk = await pg.$('#tsUk');
    if (!uk || !/Mollie’s payment fee is your cost/.test(await uk.textContent()) || !/3 years/.test(await uk.textContent())) throw new Error('UK note missing');
    const name = await pg.evaluate(() => { let got = null; const orig = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () { got = this.download; }; document.getElementById('tsAll').click();
      HTMLAnchorElement.prototype.click = orig; return got; });
    if (!/^tips-2026-12-every-tip\.csv$/.test(name || '')) throw new Error('file name: ' + name);
    await set('BE');
    if (await pg.$('#tsUk')) throw new Error('UK note shown to a Belgian hotel');
    return 'every-tip CSV downloads · UK note for GB only';
  }, { mobile: false });
  // Online tips first (owner, 24 Dec 2026): "Tips paid on your page" sits right under the Thank the team switch, marked
  // Recommended; a tipping service's links only where the hotel already saved one (31 Dec 2026, owner: no new ones).
  await page(browser, 'hotel dashboard: online tips first, tipping-service links only where one is saved, company details asked', '/hotels/dashboard.html', async pg => {
    await pg.evaluate(() => { DATA = { ro: false, hotel: { content: { thanks: { on: true } } } }; renderThanksCard(); });
    const order = await pg.evaluate(() => { const c = document.getElementById('thxCard'); const kids = [...c.querySelectorAll('#thOn, #thTeams')];
      return kids.map(e => e.id).join(','); });
    if (order !== 'thOn,thTeams' || !(await pg.evaluate(() => !!(document.getElementById('tipsCard').compareDocumentPosition(document.getElementById('thxCard')) & 4)))) throw new Error('order: ' + order);
    const shown = () => pg.$eval('[data-thu="reception"]', e => getComputedStyle(e).display !== 'none');
    if (await shown() || await pg.$('#thLinksOn')) throw new Error('a new hotel can add a tipping link');
    await pg.evaluate(() => { DATA = { ro: false, hotel: { content: { thanks: { on: true, teams: { reception: { tipUrl: 'https://tips.example.com/r' } } } } } }; renderThanksCard(); });
    if (!(await shown())) throw new Error('saved link hidden');
    await pg.evaluate(() => { _tp = { ok: true, allowed: true, enabled: true, testmode: false, fee: { pct: 2, payer: 'guest' }, currency: 'EUR', online: false, connection: null }; renderTips(); });
    // The switch is saved on its own, at once, and "Thank the team" comes on with it.
    await pg.evaluate(() => { _tp.connection = { org: 'Nightly BV', ready: true }; DATA.hotel.content = { info: 1, thanks: { on: false } }; renderThanksCard(); renderTips(); });
    const n0 = posted.length; await pg.$eval('#tsOnline', e => e.click()); await pg.waitForTimeout(400);
    const sent = posted.slice(n0).find(b => b.action === 'tips_online');
    if (!sent || sent.on !== true || posted.slice(n0).some(b => b.action === 'save_thanks') || !(await pg.evaluate(() => document.getElementById('thOn').checked && collectThanks().online === true && DATA.hotel.content.info === 1))) throw new Error('switch not saved on its own');
    const det = d => pg.evaluate(x => { _tp.details = x; renderTips(); const e = document.getElementById('tsDetails'); return e ? e.textContent + '|' + ((e.querySelector('a') || { getAttribute() {} }).getAttribute('href') || '') : ''; }, d);
    if (!/Add your company and VAT details.*\|\/signin#account$/.test(await det({ ready: false, reason: 'none', mine: true }))) throw new Error('company details not asked');
    if (!/the person who added this place.*\|$/.test(await det({ ready: false, reason: 'none', mine: false }))) throw new Error('a colleague is sent to an account that is not theirs');
    if (await det({ ready: true, reason: null, mine: true }) || await det(null)) throw new Error('asked although complete');
    return 'online tips first · only a saved link shows · company details asked';
  }, { mobile: false, apiStub: b => b.action === 'tips_online' ? { ok: true, thanks: { on: true, online: true } } : null });
  // "Messages only with a tip" (2026-12-22): the switch is usable only with a tip link / online tips, and is saved (stubbed).
  await page(browser, 'hotel dashboard: "Messages only with a tip" switch saves (stubbed)', '/hotels/dashboard.html', async pg => {
    await pg.evaluate(() => { DATA = { ro: false, hotel: { content: { thanks: { on: true } } } }; renderThanksCard(); });
    if (!(await pg.$eval('#thTipOnly', e => e.disabled))) throw new Error('switch usable without any way to tip');
    if (!/Needs tips paid on your page/.test(await pg.textContent('#thTipOnlyNote'))) throw new Error('no note when disabled');
    await pg.evaluate(() => { DATA = { ro: false, hotel: { content: { thanks: { on: true, teams: { reception: { tipUrl: 'https://tips.example.com/r' } } } } } }; renderThanksCard(); });
    if (await pg.$eval('#thTipOnly', e => e.disabled)) throw new Error('switch still disabled with a tip link');
    if (!/only see “Leave a tip”/.test(await pg.textContent('#thTipOnlyNote'))) throw new Error('tip-link note missing');
    await pg.$eval('#thTipOnly', e => { e.checked = true; });
    const from = posted.length;
    await pg.evaluate(() => saveThanks().catch(() => {})); await pg.waitForTimeout(400);
    const sent = posted.slice(from).find(b => b.action === 'save_thanks');
    if (!sent || !sent.thanks || sent.thanks.tipOnly !== true) throw new Error('tipOnly not saved: ' + JSON.stringify(sent));
    await pg.evaluate(() => { DATA = { ro: false, hotel: { content: { thanks: { on: true } } } }; renderThanksCard(); });
    if (await pg.evaluate(() => 'tipOnly' in collectThanks())) throw new Error('tipOnly saved while off');
    return 'disabled without tips · enabled with a link · saved';
  }, { mobile: false, apiStub: b => b.action === 'save_thanks' ? { ok: true, thanks: b.thanks } : null });
  // "Plan my stay" (hotel-stay-planner, 2026-12-18): ONE planner (/assets/stay-planner.js + .css) on the apartments guide
  // AND the hotel guest page. The AI day summary is a POST (stubbed here, like every write): never a Gemini call.
  await page(browser, 'hotel guest page: "Plan my stay" planner (shared script)', '/hotels/sample.html', async pg => {
    if (!(await pg.evaluate(() => !!window.StayPlanner && typeof SPH === 'object' && SPH))) throw new Error('stay-planner.js not loaded');
    if (await pg.$eval('#tabPlanBtn', e => e.hidden)) throw new Error('"Plan my stay" tab hidden on the sample hotel');
    await pg.evaluate(() => document.getElementById('tabPlanBtn').click());
    await pg.waitForTimeout(400);
    const cards = await pg.$$eval('#plan .ps-card', x => x.length);
    if (cards !== 3) throw new Error(`overview shows ${cards} days, expected 3`);
    if (!(await pg.isVisible('#plan .pt-prefs'))) throw new Error('planner controls missing');
    const from = posted.length;
    await pg.evaluate(() => document.querySelector('#plan .ps-card[data-view="0"]').click());
    await pg.waitForTimeout(1200);
    const slots = await pg.$$eval('#plan .pt-slabel', x => x.length);
    if (!slots && !(await pg.$('#plan .pl-free'))) throw new Error('day view empty');
    const sum = posted.slice(from).find(b => b && b.action === 'plan_summary');
    if (sum && !sum.slug) throw new Error('day summary sent without the hotel slug');
    // The hotel's switch (public_content planner:false, business hotels) hides the tab.
    await pg.evaluate(() => { PLAN_OK = false; planInit(); });
    if (!(await pg.evaluate(() => document.getElementById('tabPlanBtn').hidden && document.getElementById('plan').style.display === 'none'))) throw new Error('switched-off planner still shown');
    return `${slots} slots${sum ? ' · summary asked (stubbed)' : ''}`;
  });
  await page(browser, 'hotel guest page: standalone planner (?view=plan)', '/hotels/sample.html?view=plan', async pg => {
    if (await pg.evaluate(() => !(HOTEL.lat && HOTEL.lng))) return 'no hotel position (skipped)';
    if (!(await pg.evaluate(() => document.body.classList.contains('planner')))) throw new Error('not in planner mode');
    if (!(await pg.isVisible('#plan .pl-actions'))) throw new Error('share / print bar missing');
    if (await pg.isVisible('.tabs')) throw new Error('tabs still shown in planner mode');
  });
  await page(browser, 'apartment guide: "Plan my stay" planner (shared script)', '/apartments/sample.html', async pg => {
    if (!(await pg.evaluate(() => !!window.StayPlanner && !!SPL))) throw new Error('stay-planner.js not loaded');
    if (!(await pg.$('#tPlan'))) return 'no Plan tab (unit without a position — skipped)';
    await pg.evaluate(() => document.getElementById('tPlan').click());
    await pg.waitForTimeout(400);
    if (!(await pg.$('#plan .pt-tabs'))) throw new Error('planner did not render');
    if (!/Plan my stay/.test(await pg.textContent('#tPlan'))) throw new Error('tab label (shared strings) missing');
    await pg.evaluate(() => document.querySelector('#plan .ps-card[data-view="0"]').click());
    await pg.waitForTimeout(600);
    if (!(await pg.$('#plan .pt-dhead'))) throw new Error('day view missing');
  });
  // "Share your guest page" (2026-12-21, owner: "how can this be practical for hotels with hundreds of guests daily?"): ready-to-
  // paste text for the hotel's OWN emails; sending to one guest by hand is folded away.
  await page(browser, 'hotel dashboard: "Share your guest page" texts for the hotel\'s own emails', '/hotels/dashboard.html', async pg => {
    const x = await pg.evaluate(() => {
      DATA = { ro: false, hotel: { name: 'Nightly <Hotel>', portal_slug: 'nightly-hotel', content: { thanks: { on: true }, after: { reviewUrl: 'https://g.page/r/nightly' }, bookDirect: { url: 'https://nightly.example/book' } } } };
      $('afReview').value = 'https://g.page/r/nightly'; $('bdUrl').value = 'https://nightly.example/book'; $('shLang').value = 'fr'; shRender();
      return { url: $('shUrl').value, pre: $('shPre').value, after: $('shAfter').value, open: $('paOne').open };
    });
    if (x.url !== 'https://theshou.com/hotels/nightly-hotel') throw new Error('page link: ' + x.url);
    if (!/hotels\/nightly-hotel\?arrive=1/.test(x.pre) || !/Votre séjour/.test(x.pre)) throw new Error('pre-arrival text: ' + x.pre);
    if (!/g\.page\/r\/nightly/.test(x.after) || !/\?thx=1/.test(x.after) || !/nightly\.example\/book/.test(x.after)) throw new Error('after-stay text: ' + x.after);
    if (x.open) throw new Error('"Send to one guest yourself" should start folded');
    const noThx = await pg.evaluate(() => { DATA.hotel.content.thanks = { on: false }; $('shLang').value = 'en'; shRender(); return $('shAfter').value; });
    if (/\?thx=1/.test(noThx)) throw new Error('"Thank the team" offered while it is off');
    return 'fr texts · link · folded';
  }, { mobile: false });
  // "Before you leave" (during-stay parity #17, 2026-12-24): the checklist is a row of the "At the hotel" card and joins the
  // concierge's check-out answer (under the check-out time); answered on the page, never sent to the search.
  await page(browser, 'hotel guest page: "Before you leave" checklist (card + check-out answer, ported from apartments)', '/hotels/sample.html', async pg => {
    const none = await pg.evaluate(() => infoAnswer('checkout'));
    if (none && /Before you leave/.test(none.html)) throw new Error('checklist shown for a hotel without one');
    await pg.evaluate(() => { INFO = [{ key: 'checkout', value: 'By 11:00' }]; DEPART = 'Leave your key card at reception.\nWe keep your luggage.'; renderInfoCard(); openInfo(); });
    if (!/Before you leave/.test(await pg.textContent('#infoS'))) throw new Error('card summary without "Before you leave"');
    const row = await pg.$eval('#infoList [data-depart] .inf-v', e => e.textContent);
    if (!/key card at reception/.test(row) || !/luggage/.test(row)) throw new Error('card row: ' + row);
    await pg.evaluate(() => closeInfo());
    const q0 = posted.filter(b => b.query).length;
    await pg.evaluate(() => { lang = 'fr'; ask('À quelle heure est le check-out ?'); });
    await pg.waitForTimeout(400);
    const last = await pg.evaluate(() => { const m = [...document.querySelectorAll('.msg.ai')].pop(); return m ? m.textContent : ''; });
    if (!/By 11:00/.test(last) || !/Avant de partir/.test(last) || !/key card/.test(last)) throw new Error('check-out answer: ' + last.slice(0, 160));
    if (posted.filter(b => b.query).length !== q0) throw new Error('the check-out question went to the search');
    const only = await pg.evaluate(() => { INFO = []; return (infoAnswer('checkout') || {}).html || ''; });
    if (!/key card/.test(only)) throw new Error('checklist alone (no check-out time) not answered');
  });
  await page(browser, 'hotel dashboard: "Before you leave" saves the checklist', '/hotels/dashboard.html', async pg => {
    await pg.evaluate(() => { DATA = { ro: false, hotel: { content: {} } }; renderDepartureCard(); });
    if (await pg.$eval('#f_departure', e => e.value)) throw new Error('empty hotel shows a checklist');
    const from = posted.length;
    await pg.evaluate(() => saveDeparture());
    if (posted.slice(from).some(b => b.action === 'save_departure')) throw new Error('saved without a change');
    await pg.evaluate(() => { $('f_departure').value = '  Key cards in the box by the lift.  '; return saveDeparture().catch(() => {}); });
    const sent = posted.slice(from).find(b => b.action === 'save_departure');
    if (!sent || sent.departure !== 'Key cards in the box by the lift.') throw new Error('not sent: ' + JSON.stringify(sent));
    if ((await pg.$eval('#f_departure', e => e.getAttribute('maxlength'))) !== '1200') throw new Error('maxlength');
  }, { mobile: false, apiStub: b => b.action === 'save_departure' ? { ok: true, departure: String(b.departure).trim() || null } : null });
  // Video guide + playlist (during-stay parity #18, 2026-12-25): a "Video guide" card opening a modal with the apartment
  // guide's embeds; players are built only when the modal opens and emptied when it closes.
  await page(browser, 'hotel guest page: video guide + playlist (card + modal, ported from apartments)', '/hotels/sample.html', async pg => {
    await pg.evaluate(() => { VIDEOS = []; PLAYLIST = ''; renderVidCard(); });
    if (!(await pg.$eval('#vidCard', e => e.hidden))) throw new Error('card shown for a hotel without videos');
    await pg.evaluate(() => { PLAYLIST = 'https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M'; renderVidCard(); });
    if (!/The playlist/.test(await pg.textContent('#vidT'))) throw new Error('playlist-only card title: ' + await pg.textContent('#vidT'));
    await pg.evaluate(() => { VIDEOS = [{ url: 'https://www.youtube.com/watch?v=abcdefg12', title: 'Welcome' }, { url: 'https://vimeo.com/123456' }]; lang = 'fr'; renderVidCard(); });
    if (!/Guide vidéo/.test(await pg.textContent('#vidT'))) throw new Error('fr card title');
    if ((await pg.$$('#vidList iframe')).length) throw new Error('players built before the modal opened');
    await pg.evaluate(() => openVid());
    const srcs = await pg.$$eval('#vidList iframe', f => f.map(x => x.src));
    if (srcs.length !== 3 || !/youtube\.com\/embed\/abcdefg12/.test(srcs[0]) || !/player\.vimeo\.com\/video\/123456/.test(srcs[1]) || !/open\.spotify\.com\/embed\/playlist\//.test(srcs[2])) throw new Error('embeds: ' + srcs.join(' '));
    if (!/Welcome/.test(await pg.textContent('#vidList'))) throw new Error('video title missing');
    await pg.evaluate(() => closeVid());
    if ((await pg.$$('#vidList iframe')).length) throw new Error('players kept after closing');
  });
  await page(browser, 'hotel dashboard: video guide + playlist save', '/hotels/dashboard.html', async pg => {
    await pg.evaluate(() => { DATA = { ro: false, hotel: { content: {} } }; renderMediaCard(); });
    if ((await pg.$$('#vidList .vid-row')).length || await pg.$eval('#f_playlist', e => e.value)) throw new Error('empty hotel shows media');
    const from = posted.length;
    await pg.evaluate(() => saveMedia());
    if (posted.slice(from).some(b => b.action === 'save_media')) throw new Error('saved without a change');
    await pg.evaluate(() => { $('vidAdd').click(); const r = document.querySelector('#vidList .vid-row'); r.querySelector('.vd-t').value = 'Welcome'; r.querySelector('.vd-u').value = 'youtu.be/abcdefg12'; $('f_playlist').value = ' https://open.spotify.com/playlist/abc123 '; return saveMedia().catch(() => {}); });
    const sent = posted.slice(from).find(b => b.action === 'save_media');
    if (!sent || JSON.stringify(sent.videos) !== JSON.stringify([{ url: 'https://youtu.be/abcdefg12', title: 'Welcome' }]) || sent.playlist !== 'https://open.spotify.com/playlist/abc123') throw new Error('not sent: ' + JSON.stringify(sent));
    for (let i = 0; i < 9; i++) await pg.evaluate(() => $('vidAdd').click());
    if ((await pg.$$('#vidList .vid-row')).length !== 8) throw new Error('more than 8 video rows');
  }, { mobile: false, apiStub: b => b.action === 'save_media' ? { ok: true, videos: b.videos.length ? b.videos : null, playlist: b.playlist || null } : null });
  // Which tabs guests see (during-stay parity #20, 2026-12-25): a hidden Discover (public_content tabs: []) opens the page on
  // the Concierge; ?tabs= can only hide (the apartment guide's display override); one tab left = no tab bar.
  await page(browser, 'hotel guest page: the hotel picks which tabs guests see (ported from apartments)', '/hotels/sample.html', async pg => {
    await pg.evaluate(() => { HTABS = null; applyTabs(); });
    if (await pg.$eval('#tabWeekBtn', e => e.hidden)) throw new Error('Discover hidden by default');
    await pg.evaluate(() => { setTab(true); HTABS = []; applyTabs(); });
    if (!(await pg.$eval('#tabWeekBtn', e => e.hidden))) throw new Error('Discover tab still shown');
    if (!(await pg.$eval('#gnav button[data-go="week"]', e => e.hidden))) throw new Error('bar Discover button still shown');
    if (await pg.evaluate(() => curTab) !== 'ask') throw new Error('page did not open on the Concierge');
    await pg.evaluate(() => setTab(true));
    if (await pg.evaluate(() => curTab) !== 'ask') throw new Error('setTab(true) reached a hidden Discover');
    const plan = await pg.$eval('#tabPlanBtn', e => e.hidden);
    if (plan && !(await pg.$eval('.tabs', e => e.hidden))) throw new Error('tab bar shown with only the Concierge');
    if (!(await pg.evaluate(() => tabOn('ask')))) throw new Error('Concierge must stay on');
  });
  await page(browser, 'hotel guest page: ?tabs=ask = concierge only (display override)', '/hotels/sample.html?tabs=ask', async pg => {
    const r = await pg.evaluate(() => ({ week: tabOn('week'), plan: tabOn('plan'), cur: curTab, bar: document.querySelector('.tabs').hidden }));
    if (r.week || r.plan || r.cur !== 'ask' || !r.bar) throw new Error(JSON.stringify(r));
  });
  await page(browser, 'hotel dashboard: guest page tabs (Discover switch)', '/hotels/dashboard.html', async pg => {
    await pg.evaluate(() => { DATA = { ro: false, hotel: { content: {} } }; renderTabsCard(); });
    if (!(await pg.$eval('#tbWeek', e => e.checked))) throw new Error('Discover should be on by default');
    const from = posted.length;
    await pg.evaluate(() => saveTabs());
    if (posted.slice(from).some(b => b.action === 'save_tabs')) throw new Error('saved without a change');
    await pg.evaluate(() => { $('tbWeek').checked = false; return saveTabs().catch(() => {}); });
    const sent = posted.slice(from).find(b => b.action === 'save_tabs');
    if (!sent || JSON.stringify(sent.tabs) !== '[]') throw new Error('not sent: ' + JSON.stringify(sent));
    if (await pg.evaluate(() => JSON.stringify(DATA.hotel.content.tabs)) !== '[]') throw new Error('stored copy not updated');
  }, { mobile: false, apiStub: b => b.action === 'save_tabs' ? { ok: true, tabs: (b.tabs || []).includes('week') ? null : [] } : null });
  // "Show all N" card groups (during-stay parity #21, 2026-12-25): a long picks category folds (6 cards on a desktop), opens with
  // "Show all N", and stays open when the tab is rebuilt (a language switch). Phones show every card in a swipeable rail (2026-12-26).
  await page(browser, 'hotel guest page: picks are swipeable rails on a phone', '/hotels/sample.html', async pg => {
    await pg.evaluate(() => { setTab(true); PICKS = { bar: Array.from({ length: 8 }, (_, i) => ({ n: 'Nightly bar ' + (i + 1) })) }; GRP_OPEN = {}; renderWeek(); });
    const r = await pg.evaluate(() => { const p = document.querySelector('[data-grp="pk-bar"] .picks'); const b = document.querySelector('[data-grp="pk-bar"] .grp-more');
      return [getComputedStyle(p).display, p.scrollWidth > p.clientWidth, document.querySelectorAll('[data-grp="pk-bar"] .pick').length, b.getClientRects().length]; });
    if (r[0] !== 'flex' || !r[1] || r[2] !== 8 || r[3]) throw new Error('rail: ' + r.join());
  });
  for (const [label, mobile, folded] of [['desktop', false, 6]]) {
    await page(browser, `hotel guest page: picks fold into "Show all N" groups (ported from apartments, ${label})`, '/hotels/sample.html', async pg => {
      await pg.evaluate(() => { setTab(true); PICKS = { bar: Array.from({ length: 8 }, (_, i) => ({ n: 'Nightly bar ' + (i + 1) })), coffee: [{ n: 'Nightly coffee' }, { n: 'Nightly coffee 2' }] }; GRP_OPEN = {}; renderWeek(); });
      const vis = sel => pg.$$eval(sel, els => els.filter(e => e.getClientRects().length > 0).length);
      if (await vis('[data-grp="pk-bar"] .pick') !== folded) throw new Error('folded bar picks: ' + await vis('[data-grp="pk-bar"] .pick'));
      const btn = await pg.$eval('[data-grp="pk-bar"] .grp-more', e => e.textContent);
      if (!/Show all 8/.test(btn)) throw new Error('button: ' + btn);
      if (await vis('[data-grp="pk-coffee"] .grp-more')) throw new Error('a 2-card group has a button');
      await pg.click('[data-grp="pk-bar"] .grp-more');
      if (await vis('[data-grp="pk-bar"] .pick') !== 8) throw new Error('opened group does not show all 8');
      await pg.evaluate(() => { lang = 'fr'; renderWeek(); });
      if (await vis('[data-grp="pk-bar"] .pick') !== 8) throw new Error('group snapped shut on a re-render');
      if (!/Afficher moins/.test(await pg.$eval('[data-grp="pk-bar"] .grp-more', e => e.textContent))) throw new Error('fr label');
      if (mobile && await pg.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)) throw new Error('horizontal overflow at 375 px');
    }, { mobile });
  }
  // Language flag beside the menu (during-stay parity #22, 2026-12-25): an SVG flag that follows the picked language.
  await page(browser, 'hotel guest page: language flag beside the menu (ported from apartments)', '/hotels/sample.html', async pg => {
    const fill = () => pg.$eval('#langFlag', e => [...e.querySelectorAll('rect,path')].map(x => x.getAttribute('fill') || '').join(','));
    if (!(await pg.$('#langFlag svg'))) throw new Error('no flag');
    await pg.selectOption('#langSel', 'fr');
    await pg.waitForTimeout(300);
    if (!/#002395/.test(await fill())) throw new Error('flag did not follow French: ' + await fill());
    await pg.selectOption('#langSel', 'uk');
    await pg.waitForTimeout(300);
    if (!/#0057B7/.test(await fill())) throw new Error('flag did not follow Ukrainian');
  }, { mobile: false });
  // Up to 440 px the flag goes so a long hotel name keeps its room (2026-12-30, .hname); the language menu itself stays.
  await page(browser, 'hotel guest page: no language flag on a phone, the menu stays', '/hotels/sample.html', async pg => {
    if (await pg.isVisible('#langFlag') || !(await pg.isVisible('#langSel'))) throw new Error('flag shown, or language menu missing, at 375 px');
  });
  await page(browser, 'hotel dashboard: "Plan my stay" switch', '/hotels/dashboard.html', async pg => {
    await pg.evaluate(() => { DATA = { ro: false, hotel: { content: {} } }; renderPlannerCard(); });
    if (!(await pg.$eval('#plOn', e => e.checked))) throw new Error('planner should be on by default');
    const from = posted.length;
    await pg.evaluate(() => { $('plOn').checked = false; return savePlanner(); });
    const sent = posted.slice(from).find(b => b.action === 'save_planner');
    if (!sent || !sent.planner || sent.planner.off !== true) throw new Error('switch-off not sent');
  }, { mobile: false });
  // Step 2 of the hotel-page review (2026-12-21): "How can we help you today?" holds the hotel's own cards and shows only with
  // one; on a phone a bottom bar reaches Discover / My stay / Concierge / My plan; on a desktop there is no bar.
  await page(browser, 'hotel guest page: phone bottom bar + "How can we help you today?"', '/hotels/sample.html', async pg => {
    if (!(await pg.isVisible('#gnav'))) throw new Error('no bottom bar on a phone');
    await pg.evaluate(() => { THX = { teams: [{ key: 'team' }] }; renderThxCard(); });
    await pg.waitForTimeout(100);
    if (!(await pg.isVisible('#stay')) || !(await pg.isVisible('#gnavStay'))) throw new Error('"My stay" not shown with a card');
    await pg.click('#gnav button[data-go="ask"]'); await pg.waitForTimeout(300);
    if (!(await pg.getAttribute('#tabAskBtn', 'class')).includes('on')) throw new Error('Concierge did not open the concierge');
    if (!(await pg.getAttribute('#gnav button[data-go="ask"]', 'class')).includes('on')) throw new Error('bar does not follow the tab');
    const emoji = await pg.$$eval('.svc-ic, .hlink', els => els.filter(e => /\p{Extended_Pictographic}/u.test(e.textContent)).length);
    if (emoji) throw new Error(emoji + ' emoji icons left');
    return 'bar · my stay · concierge';
  });
  // Step 3 (2026-12-21): a concierge answer card = photo on top, walking time, price, and Directions / Tickets links that
  // open the venue / ticket page — not the card's details pop-up.
  const ANS = { matchingIds: ['n1'], suggestedIds: [], suggestedEvents: [], reasoning: 'One idea.', events: [{ id: 'n1', name: 'Nightly jazz', date: new Date().toISOString().slice(0, 10),
    time: '20:00', venue: 'Nightly Hall', city: 'Brussels', lat: 50.8484, lng: 4.3486, url: 'https://example.org/tix', seg: 'Live music', categorySlug: 'music', mn: 0, desc: 'A <b>quiet</b> set.' }] };
  await page(browser, 'hotel guest page: answer card — walk, price, Directions / Tickets (stubbed)', '/hotels/sample.html', async pg => {
    await pg.fill('#atInput', 'jazz tonight'); await pg.click('#atBtn'); await pg.waitForSelector('#msgs .ans', { timeout: 8000 });
    const c = await pg.$eval('#msgs .ans', el => ({ text: el.textContent, dir: (el.querySelector('.ans-act[href*="google.com/maps/dir"]') || {}).href || '',
      tix: (el.querySelector('.ans-act.ans-main') || {}).href || '' }));
    if (!/min walk/.test(c.text)) throw new Error('no walking time');
    if (!/Free/.test(c.text)) throw new Error('no price line for a free event');
    if (!/50\.8484,4\.3486/.test(c.dir)) throw new Error('directions link: ' + c.dir);
    if (c.tix !== 'https://example.org/tix') throw new Error('tickets link: ' + c.tix);
    if (/<b>/.test(c.text)) throw new Error('HTML in the description');
    return 'walk · free · directions · tickets';
  }, { apiStub: b => (typeof b.query === 'string' ? ANS : null) });
  await page(browser, 'hotel guest page: no bottom bar on a desktop', '/hotels/sample.html', async pg => {
    if (await pg.isVisible('#gnav')) throw new Error('bottom bar shown on a desktop');
  }, { mobile: false });
  await page(browser, 'hotel dashboard: "Classic" theme = the guest page default', '/hotels/dashboard.html', async pg => {
    const ids = await pg.evaluate(() => THEME_OPTS.map(o => o.id));
    if (ids[0] !== 'classic' || ids.length !== 7) throw new Error('themes: ' + ids.join(','));
  }, { mobile: false });
  await page(browser, 'hotel guest page: room types + rooms answer', '/hotels/sample.html', async pg => {
    await pg.evaluate(() => { ROOMS = [{ name: 'Family room', beds: '1 double + 2 single', guests: 4 }]; renderInfoCard(); openInfo(); });
    if (!/Family room/.test(await pg.textContent('#infoList'))) throw new Error('rooms missing in the card');
    await pg.evaluate(() => closeInfo());
    await pg.evaluate(() => document.getElementById('tabAskBtn').click()); await pg.fill('#chatInput', 'do you have a family room?'); await pg.press('#chatInput', 'Enter');
    await pg.waitForTimeout(600);
    if (!/Family room/.test(await pg.textContent('#msgs'))) throw new Error('concierge did not answer from the rooms');
  });
  await page(browser, 'hotel dashboard: rooms editor + webhook', '/hotels/dashboard.html', async pg => {
    await pg.evaluate(() => { DATA = { ro: false, hotel: { content: { rooms: [{ name: 'Twin', guests: 2 }], webhook: { url: 'https://example.com/h', secret: 'whsec_test' } } } }; renderRooms(); renderWebhook(); });
    if ((await pg.$$('#rmList .rm-row')).length !== 1) throw new Error('rooms editor did not render');
    if (!/whsec_test/.test(await pg.textContent('#whInfo'))) throw new Error('webhook secret not shown');
  }, { mobile: false });
  // Collapsible cards (owner 20 Dec 2026: "the arrows are not visible"): a round 30 px chevron button, keyboard-operable.
  await page(browser, 'hotel dashboard: section toggles are visible buttons', '/hotels/dashboard.html', async pg => {
    await pg.evaluate(() => { document.getElementById('app').style.display = 'block'; document.querySelectorAll('#app > .card').forEach(c => { c.style.display = 'block'; }); wireCollapse(); });
    const head = await pg.$('#app > .card .sec-head[role="button"]');
    if (!head) throw new Error('no toggle header');
    const box = await (await head.$('.chev')).boundingBox();
    if (!box || box.width < 28 || box.height < 28) throw new Error('chevron too small: ' + JSON.stringify(box));
    if ((await head.getAttribute('aria-expanded')) !== 'true') throw new Error('should start open');
    await head.focus(); await pg.keyboard.press('Enter');
    if ((await head.getAttribute('aria-expanded')) !== 'false') throw new Error('Enter did not collapse');
    await head.click();
    if ((await head.getAttribute('aria-expanded')) !== 'true') throw new Error('click did not reopen');
    return Math.round(box.width) + ' px chevron · Enter / click';
  }, { mobile: false });
  await page(browser, 'hotel dashboard: signed-in header fits a phone', '/hotels/dashboard.html', async pg => {
    await pg.evaluate(() => { ['hdrSave', 'hdrPreview', 'signout'].forEach(id => { document.getElementById(id).style.display = ''; });
      document.getElementById('allPlaces').hidden = false;
      document.getElementById('who').textContent = 'Hotel Metropole Grand Brussels Centre'; });
    const sw = await pg.evaluate(() => document.documentElement.scrollWidth);
    if (sw > 375) throw new Error(`header overflows: ${sw}px`);
  });
  // "‹ All my places" (2026-12-20): back to theshou.com/signin, only for someone signed in there (account session).
  for (const [name, url] of [['hotel', '/hotels/dashboard.html'], ['apartment', '/apartments/dashboard.html']]) {
    await page(browser, `${name} dashboard: "All my places" only with an account session`, url, async pg => {
      if (await pg.isVisible('#allPlaces')) throw new Error('shown without an account session');
      await pg.evaluate(() => localStorage.setItem('shou_acct_sess', 'nightly'));
      await pg.reload({ waitUntil: 'domcontentloaded' }); await pg.waitForTimeout(800);
      if (!(await pg.isVisible('#allPlaces'))) throw new Error('missing with an account session');
      if ((await pg.getAttribute('#allPlaces', 'href')) !== '/signin') throw new Error('wrong link');
      await pg.evaluate(() => localStorage.removeItem('shou_acct_sess'));
      return 'hidden → shown → /signin';
    }, { mobile: false });
  }
  // One sign-in (2027-01-02, owner "remove the old ones"): the dashboards only link theshou.com/signin, which opens them again.
  await page(browser, 'hotel dashboard (signed out) → one sign-in link', '/hotels/dashboard.html', async pg => {
    if (await pg.$('#email')) throw new Error('the old email form is back');
    if ((await pg.$eval('#loginBtn', a => a.getAttribute('href'))) !== '/signin?next=hotel') throw new Error('no /signin?next=hotel link');
  }, { mobile: false });
  await page(browser, 'apartment guide (sample)', '/apartments/sample.html', async pg => need(pg, '.tab', 'tabs'));
  await page(browser, 'apartment guide: stay window', `/apartments/u.html?u=shou-sample&stay=${ymd(1)}_${ymd(3)}`, async pg => {
    const days = await pg.$$eval('.tl-day', x => x.length);
    if (days && days !== 3) throw new Error(`timeline shows ${days} days, expected 3`);
    return days ? '3 days' : 'no events in window';
  });
  await page(browser, 'apartment guide: feedback form', '/apartments/sample.html?fb=nightly', async pg => {
    if (!(await pg.evaluate(() => document.getElementById('fbModal').classList.contains('on')))) throw new Error('feedback form did not open');
  });
  await page(browser, 'apartment dashboard (signed out) → one sign-in link, keeps the unit', '/apartments/dashboard.html?unit=0a1b2c3d-0000-4000-8000-00000000abcd', async pg => {
    if (await pg.$('#email')) throw new Error('the old email form is back');
    const h = await pg.$eval('#loginBtn', a => a.getAttribute('href'));
    if (h !== '/signin?next=apartments&unit=0a1b2c3d-0000-4000-8000-00000000abcd') throw new Error('link ' + h);
  }, { mobile: false });
  // Apartments in any country (shou-backend apartments-any-country, 2026-12-22): a Paris and a London apartment (invented
  // fixtures, no street address) render complete — welcome book, events of THEIR country, tours in their currency, the
  // place's own "today" on a phone set to another zone, the place's emergency number, and no map link falling back to Brussels.
  const ABROAD_APT = {
    'nightly-paris': { cc: 'FR', tz: 'Europe/Paris', lat: 48.8606, lng: 2.3376, name: 'Nightly Marais Flat', cur: 'EUR', sign: '€', emg: '112' },
    'nightly-london': { cc: 'GB', tz: 'Europe/London', lat: 51.5117, lng: -0.124, name: 'Nightly Covent Garden Flat', cur: 'GBP', sign: '£', emg: '999' },
  };
  for (const [slug, P] of Object.entries(ABROAD_APT)) {
    const seen = [];
    const unit = { slug, name: P.name, building: null, address: null, lat: P.lat, lng: P.lng, baseLang: 'en', country: P.cc, tz: P.tz,
      branding: { theme: 'classic', tone: 'host' }, published: true, payOnline: false,
      content: { welcome: { wifi: 'NightlyNet · password nightly-2026', checkin: 'From 15:00 · key box', checkout: 'By 11:00', emergency: 'Host: +00 000 · ' + P.emg },
        picks: { bar: [{ n: 'Nightly Corner Bar', lat: P.lat + 0.001, lng: P.lng + 0.001, dist: '120 m' }] }, expOn: true, tiqOn: true } };
    const ev = { id: 'nightly-ev-' + P.cc, slug: 'nightly-ev', name: 'Nightly Jazz Night', categorySlug: 'music', seg: 'Concert', date: null, time: '20:00',
      venue: 'Nightly Hall', city: null, lat: P.lat + 0.002, lng: P.lng, geoPrecision: 'exact', mn: 12, mx: 20, cur: P.cur, img: null, sources: [] };
    await page(browser, `apartment guide: a ${P.cc === 'FR' ? 'Paris' : 'London'} apartment renders complete (any country, stubbed)`, `/apartments/u.html?u=${slug}`, async pg => {
      await need(pg, '.tab', 'tabs');
      const x = await pg.evaluate(() => {
        const want = new Intl.DateTimeFormat('en-CA', { timeZone: U.tz }).format(new Date());
        openIssueModal(); const emg = document.getElementById('issEmg').textContent;
        const brussels = [...document.querySelectorAll('a[href]')].map(a => a.href).filter(h => /brussel/i.test(decodeURIComponent(h)));
        return { today: todayISO(), want, emg, brussels, poi: poiValue('supermarket'), price: priceHtml({ mn: 12, mx: 20, cur: U.country === 'GB' ? 'GBP' : 'EUR' }),
          book: (document.getElementById('root').textContent || '').includes('NightlyNet') };
      });
      if (x.today !== x.want) throw new Error(`today ${x.today}, the apartment's day is ${x.want}`);
      if (!new RegExp(`\\b${P.emg}\\b`).test(x.emg)) throw new Error('emergency line: ' + x.emg);
      if (P.emg !== '112' && /\b112\b/.test(x.emg)) throw new Error('emergency line still says 112: ' + x.emg);
      if (x.brussels.length) throw new Error('map link falls back to Brussels: ' + x.brussels[0]);
      if (/brussel/i.test(decodeURIComponent(x.poi)) || !x.poi.includes(String(P.lat))) throw new Error('welcome-book map search not at the apartment: ' + x.poi);
      if (!x.price.startsWith(P.sign)) throw new Error('event price: ' + x.price);
      if (!x.book) throw new Error('welcome book (Wi-Fi) not rendered');
      const evq = seen.find(q => /\/api\/events\?/.test(q));
      if (!evq || !evq.includes('country=' + P.cc) || !evq.includes('tz=' + encodeURIComponent(P.tz))) throw new Error('events not asked for the apartment\'s country: ' + evq);
      const tours = seen.filter(q => /\/api\/(viator|tiqets)\?/.test(q));
      if (tours.length < 2) throw new Error('tours / tickets not asked');
      if (P.cur !== 'EUR' ? !tours.every(q => q.includes('currency=' + P.cur)) : tours.some(q => q.includes('currency='))) throw new Error('tours currency: ' + tours.join(' '));
      const tourTxt = await pg.evaluate(() => expCard({ title: 'Nightly tour', url: 'https://example.invalid/t', fromPrice: 30, currency: U.country === 'GB' ? 'GBP' : 'EUR' }));
      if (!tourTxt.includes(P.sign + '30')) throw new Error('tour price not in ' + P.cur);
      return `today ${x.today} · ${P.emg} · ${P.sign} · events ${P.cc}`;
    }, { timezoneId: 'America/Los_Angeles', getStub: u => {
      seen.push(u);
      if (/\/api\/apt\?slug=/.test(u)) return u.includes('slug=' + slug) ? { unit } : null;
      if (/\/api\/events\?/.test(u)) return { events: /category=music/.test(u) ? [{ ...ev, date: new Intl.DateTimeFormat('en-CA', { timeZone: P.tz }).format(new Date()) }] : [], total: 1, country: P.cc };
      if (/\/api\/viator\?/.test(u)) return { experiences: [{ title: 'Nightly walking tour', url: 'https://example.invalid/tour', fromPrice: 25, currency: P.cur, rating: 4.8, reviews: 10 }] };
      if (/\/api\/tiqets\?/.test(u)) return { attractions: [{ title: 'Nightly museum', url: 'https://example.invalid/museum', fromPrice: 18, currency: P.cur, rating: 4.6, reviews: 8 }] };
      return null;
    } });
  }
  // Tips for a host's apartments (2027-01-01, shou-backend apt-tips.js): the guide's card → the tip page; the host's way in. All stubbed.
  const TIP_UNIT = { slug: 'nightly-loft', name: 'Nightly Loft', baseLang: 'en', country: 'BE', tz: 'Europe/Brussels', branding: {}, published: true, content: { welcome: { wifi: 'NightlyNet' } } };
  const guideTip = async pg => { await need(pg, '.tab', 'tabs'); return pg.$eval('#tipCard', a => a.href).catch(() => null); };
  await page(browser, 'apartment guide: "Leave a tip" card → the tip page (stubbed)', '/apartments/u.html?u=nightly-loft', async pg => {
    const h = await guideTip(pg); if (!/^https:\/\/theshou\.com\/tips\/venue\?apt=nightly-loft&lang=/.test(h || '')) throw new Error('card: ' + h);
    const b = await (await pg.$('#tipCard')).boundingBox(); if (!b || b.height < 44) throw new Error('too small to tap');
  }, { getStub: u => /\/api\/apt\?slug=/.test(u) ? { unit: { ...TIP_UNIT, tipUrl: 'https://theshou.com/tips/venue?apt=nightly-loft' } } : /\/api\/(events|viator|tiqets)/.test(u) ? { events: [], experiences: [], attractions: [] } : null });
  await page(browser, 'apartment guide: no tip card without tips, or for another address (stubbed)', '/apartments/u.html?u=nightly-loft', async pg => {
    if (await guideTip(pg)) throw new Error('a card for a foreign address');
  }, { getStub: u => /\/api\/apt\?slug=/.test(u) ? { unit: { ...TIP_UNIT, tipUrl: 'https://evil.example/tips/' } } : /\/api\/(events|viator|tiqets)/.test(u) ? { events: [], experiences: [], attractions: [] } : null });
  await page(browser, 'apartment dashboard: the way into "Tips and payments" (stubbed)', '/apartments/dashboard.html', async pg => {
    const n0 = posted.length;
    await pg.evaluate(() => { openEditor({ id: 'n-1', name: 'Nightly', country: 'BE', content: { welcome: {}, addons: [] }, branding: {} }); payState = { available: true, connected: true, org: 'Loft <b>', testmode: true }; renderPayPanel(); });
    const txt = await pg.$eval('#payPanel', e => e.textContent); if (!/Connected to Mollie — Loft <b>/.test(txt) || !/Open tips and payments/.test(txt)) throw new Error('panel: ' + txt);
    for (const l of ['fr', 'nl', 'en']) { const x = await pg.evaluate(k => { uiLang = k; payState.connected = false; renderPayPanel(); return $('payPanel').textContent; }, l); if (/undefined|ppT|ppO/.test(x) || x.length < 80) throw new Error(l + ': ' + x); }
    await pg.evaluate(() => $('ppOpen').click()); await pg.waitForTimeout(400);
    if (!posted.slice(n0).some(b => b.action === 'tips_open')) throw new Error('not asked');
    if (!/switched on for apartments yet/.test(await pg.$eval('#edMsg', e => e.textContent)) || await pg.$eval('#ppOpen', b => b.disabled)) throw new Error('the refusal is not shown');
  }, { mobile: false, apiStub: b => b.action === 'tips_open' ? { _status: 503, error: 'Tips aren’t switched on for apartments yet.' } : null });
  await page(browser, 'apartment guide: extras basket', '/apartments/sample.html', async pg => {
    if (!(await pg.$('.xt-req'))) return 'sample has no extras (skipped)';
    await pg.evaluate(() => document.querySelector('.xt-req').click());
    await pg.waitForTimeout(300);
    if (!(await pg.isVisible('#reqMore'))) return 'only one extra on the sample (skipped)';
    await pg.check('#reqMore input >> nth=0');
    await pg.fill('#reqName', 'Nightly check');
    await pg.evaluate(() => document.getElementById('reqSend').click());
    await pg.waitForTimeout(500);
    const req = posted.filter(b => b.action === 'request_addon').pop();
    if (!req || !Array.isArray(req.addons) || req.addons.length < 2) throw new Error('basket request did not carry 2+ extras');
    return req.addons.length + ' extras in one request (stubbed)';
  });
  await page(browser, 'apartment dashboard: emergency example follows the apartment\'s country', '/apartments/dashboard.html', async pg => {
    const ph = await pg.evaluate(() => { const out = {};
      for (const cc of ['BE', 'FR', 'GB']) { openEditor({ id: 'n-' + cc, name: 'Nightly', country: cc, content: { welcome: {} }, branding: {} }); out[cc] = $('w_emergency').placeholder; }
      return out; });
    await pg.goto(pg.url().split('?')[0] + '?lang=fr', { waitUntil: 'domcontentloaded' }); await pg.waitForTimeout(600);
    ph.frGB = await pg.evaluate(() => { emgPh({ country: 'GB' }); return $('w_emergency').placeholder; });
    if (ph.BE !== 'Host: +32 … · EU emergency: 112') throw new Error('Belgium changed: ' + ph.BE);
    if (!ph.FR.includes('+33') || !ph.FR.includes('112')) throw new Error('Paris: ' + ph.FR);
    if (!ph.GB.includes('+44') || !ph.GB.includes('999') || ph.GB.includes('112')) throw new Error('London: ' + ph.GB);
    if (!/^Hôte : \+44 … · urgences : 999$/.test(ph.frGB)) throw new Error('London in French: ' + ph.frGB);
    return 'BE · FR · GB · fr';
  }, { mobile: false });
  await page(browser, 'apartment dashboard: usage panel', '/apartments/dashboard.html', async pg => {
    await pg.evaluate(() => loadUsage()); await pg.waitForTimeout(600);
    if (!(await pg.evaluate(() => document.getElementById('usPanel').style.display !== 'none'))) throw new Error('usage panel hidden');
    const txt = await pg.textContent('#usPanel');
    if (!/37/.test(txt) || !/Loft/.test(txt)) throw new Error('usage panel missing numbers');
  });
  await page(browser, 'hotel dashboard: usage panel', '/hotels/dashboard.html', async pg => {
    await pg.evaluate(() => { DATA = DATA || { ro: false }; loadUsage(); }); await pg.waitForTimeout(600);
    const txt = await pg.textContent('#usBody');
    if (!/37/.test(txt)) throw new Error('usage panel missing numbers');
  });
  await page(browser, 'hotel pricing: room bands + room picker', '/hotels/pricing.html', async pg => {
    const n = await pg.$$eval('#bands .band', x => x.length);
    if (n !== 5) throw new Error(`${n} band cards, expected 5`);
    await pg.fill('#roomsIn', '45');
    const on = await pg.$eval('.band.on', e => e.dataset.band).catch(() => null);
    if (on !== 'r60') throw new Error(`45 rooms highlighted ${on}, expected r60`);
    return (await pg.textContent('#roomsOut')).trim();
  });
  await page(browser, 'hotel pricing: several hotels are self-service', '/hotels/pricing.html', async pg => {
    const q = await pg.textContent('#bands .band.q');
    if (/several hotels/.test(q) || !/5\+ hotels/.test(q)) throw new Error(`quote band says "${q.trim()}"`);
    return q.trim().replace(/\s+/g, ' ');
  });
  await page(browser, 'hotel sign-up form (stubbed)', '/hotels/apply.html', async pg => {
    await pg.fill('#hotelName', 'Nightly Check Hotel'); await pg.fill('#contactName', 'Nightly'); await pg.fill('#email', 'nightly@example.com');
    await pg.fill('#city', 'Ghent'); await pg.fill('#rooms', '45');
    await pg.click('#submitBtn'); await pg.waitForTimeout(600);
    const sent = posted.filter(b => b.action === 'signup').pop();
    if (!sent || sent.rooms !== '45' || sent.city !== 'Ghent') throw new Error('sign-up did not post the form');
    if (!(await pg.isVisible('#doneBox'))) throw new Error('no "check your inbox" panel');
  });
  await page(browser, 'hotel dashboard: free trial card (monthly / yearly)', '/hotels/dashboard.html', async pg => {
    await pg.evaluate(() => { DATA = { ro: false, legal: { complete: true }, billing: { status: 'none', self_signup: true, page_live: false, trialed: false, rooms: 45, band: 'r60', band_label: '21–60 rooms', vat_rate: 21, year_months: 10, trial_days: 14, terms: { plan: 'r60', monthly_cents: 7900 } } }; renderBilling(); });
    if (!/Start your 14-day free trial — 21–60 rooms/.test(await pg.textContent('#plans'))) throw new Error('trial panel / band missing');
    // The app panel is hidden while signed out: drive the controls from the page.
    await pg.evaluate(() => { const r = document.querySelector('input[name="billIv"][value="year"]'); r.checked = true; r.onchange(); document.getElementById('startSub').click(); });
    await pg.waitForTimeout(500);
    const sent = posted.filter(b => b.action === 'start_checkout').pop();
    if (!sent || sent.interval !== 'year') throw new Error('checkout did not carry the yearly choice');
    await pg.evaluate(() => { DATA.billing = Object.assign(DATA.billing, { status: 'trialing', interval: 'year', trial_ends_at: '2030-01-08T00:00:00Z', page_live: true }); renderBilling(); });
    if (!/Free trial running/.test(await pg.textContent('#plans'))) throw new Error('trialing state missing');
    await pg.evaluate(() => { DATA.billing.answers_month = 412; DATA.billing.fair_use = 900; renderBilling(); });
    if (!/412 of 900 included/.test(await pg.textContent('#billInfo'))) throw new Error('AI answers this month missing');
  }, { mobile: false });
  await page(browser, 'hotel guest page: paused notice', '/hotels/sample.html', async pg => {
    await pg.evaluate(() => showPaused('Nightly Hotel'));
    const t = await pg.textContent('#pausedOv');
    if (!/not available/.test(t)) throw new Error('paused overlay missing');
  });
  await page(browser, 'hotel pricing: yearly switch', '/hotels/pricing.html', async pg => {
    await pg.click('.ivt button[data-iv="year"]');
    const t = await pg.textContent('#bands');
    if (!/\/yr/.test(t)) throw new Error('yearly prices not shown');
  });
  await page(browser, 'hotel invoice: reverse charge (0%) with the legal mention', '/hotels/invoice.html?id=1', async pg => {
    const t = await pg.textContent('#out');
    if (!/Article 196/.test(t)) throw new Error('reverse-charge mention missing');
    if (!/FR12345678901/.test(t)) throw new Error('buyer VAT number missing');
    if (/21%/.test(t)) throw new Error('a 0% invoice shows 21%');
    if (!/yearly subscription/.test(t)) throw new Error('yearly invoice described as monthly');
  }, { session: true, apiStub: b => b.action === 'invoice' ? { ok: true, sellerReady: true,
      seller: { name: 'ABSS Analytics', vat: 'BE0804852055', address: 'Brussels' },
      buyer: { name: 'ACME SAS', address: '1 rue X, Lille', vat: 'FR12345678901', country: 'FR' },
      invoice: { no: 'S-2026-0001', issued_at: '2026-12-08', paid_at: '2026-12-08', kind: 'subscription', interval: 'year',
        net_cents: 79000, vat_cents: 0, gross_cents: 79000, vat_rate: 0, status: 'paid',
        vat_mention: 'Reverse charge – Article 196, Directive 2006/112/EC' } } : null });
  // From theshou.com/signin's Account tab: the hotel session rides in the fragment (#s=), is used, and leaves the address bar.
  await page(browser, 'hotel invoice: opened from the Account tab (#s= session, stubbed)', '/hotels/invoice.html?id=1#s=acct-fragment', async pg => {
    if (/#s=/.test(pg.url())) throw new Error('session left in the address bar');
    if (!/S-2026-0001/.test(await pg.textContent('#out'))) throw new Error('invoice not shown with the fragment session');
  }, { apiStub: b => b.action === 'invoice' ? { ok: true, sellerReady: true, seller: { name: 'ABSS Analytics', vat: 'BE0804852055', address: 'Brussels' },
      buyer: { name: 'Paying BV', address: 'Main street 1', vat: 'BE0123456789', country: 'BE' },
      invoice: { no: 'S-2026-0001', issued_at: '2026-12-08', paid_at: '2026-12-08', kind: 'subscription', net_cents: 4900, vat_cents: 1029, gross_cents: 5929, vat_rate: 21, status: 'paid' } } : null });
  await page(browser, 'hotel dashboard: billing details country + reverse-charge price', '/hotels/dashboard.html', async pg => {
    if (!(await pg.$('#lg-country option[value="FR"]'))) throw new Error('country select missing');
    await pg.evaluate(() => { DATA = { ro: false, legal: { complete: true, country: 'FR', vat: 'FR12345678901', vat_verified: true }, billing: { status: 'none', vat_rate: 0, reverse_charge: true, rooms: 45, band: 'r60', band_label: '21–60 rooms', year_months: 10, trial_days: 14, terms: { plan: 'r60', monthly_cents: 7900 } } }; renderLegal(); renderBilling(); });
    if (!/VIES/.test(await pg.textContent('#lg-vatnote'))) throw new Error('VIES note missing');
    const t = await pg.textContent('#plans');
    if (!/79\.00 \/ month excl\. VAT \(reverse charge\)/.test(t)) throw new Error('0% price label wrong: ' + t.slice(0, 120));
  }, { mobile: false });
  // Card checkout in EUR outside Belgium (2026-12-09, uk-eur-billing; backend checkout-payment.js + vat.js):
  // a UK company (no VAT number needed) sees "no Belgian VAT" (never "reverse charge") and pays by card;
  // a Belgian hotel keeps the Bancontact text. start_checkout is stubbed — no payment is ever created.
  await page(browser, 'hotel dashboard: UK company — card checkout in EUR, no Belgian VAT (stubbed)', '/hotels/dashboard.html', async pg => {
    if (!(await pg.$('#lg-country option[value="GB"]'))) throw new Error('United Kingdom missing from the country select');
    await pg.evaluate(() => { DATA = { ro: false, legal: { complete: true, country: 'GB', vat: '', name: 'Nightly Test Ltd', address: '1 Test Street, London' },
      billing: { status: 'none', self_signup: true, trialed: false, vat_rate: 0, reverse_charge: false, vat_code: 'outside_eu_b2b', checkout_method: 'creditcard',
        rooms: 45, band: 'r60', band_label: '21–60 rooms', year_months: 10, trial_days: 14, terms: { plan: 'r60', monthly_cents: 7900 } } }; renderLegal(); renderBilling(); });
    if (!/optional/.test(await pg.textContent('#lg-vatnote'))) throw new Error('UK VAT-number note missing');
    const t = await pg.textContent('#plans');
    if (!/by card, in euros \(EUR\)/.test(t)) throw new Error('card checkout text missing: ' + t.slice(0, 160));
    if (!/no Belgian VAT/.test(t) || /reverse charge|Bancontact|SEPA/i.test(t)) throw new Error('UK VAT / payment words wrong: ' + t.slice(0, 160));
    if (!/€79\.00 \/ month excl\. VAT \(no Belgian VAT — outside Belgium\)/.test(t)) throw new Error('UK price label wrong');
    await pg.evaluate(() => document.getElementById('startSub').click());
    await pg.waitForTimeout(500);
    if (!posted.length || posted[posted.length - 1].action !== 'start_checkout') throw new Error('checkout not started (stubbed)');
    await pg.evaluate(() => { DATA.legal.country = 'BE'; DATA.billing = Object.assign(DATA.billing, { vat_rate: 21, vat_code: 'be', checkout_method: 'bancontact' }); renderBilling(); });
    const be = await pg.textContent('#plans');
    if (!/\(Bancontact\)/.test(be) || /by card/.test(be)) throw new Error('Belgian checkout text changed');
  }, { mobile: false });
  // One place to subscribe (2026-12-27, unified billing step 5): a new host (door 'account') is sent to the billing account — no
  // plan buttons here; a running account shows the host's apartments as live; a host on their own trial keeps it + the move line.
  await page(browser, 'apartment dashboard: a new host subscribes in the account (one place to subscribe)', '/apartments/dashboard.html', async pg => {
    const r = await pg.evaluate(() => { renderBilling({ ok: true, configured: true, door: 'account', account_ok: false, account_url: 'https://theshou.com/signin#account',
      billing: { billing_status: 'none' }, vat: { rate: 21, reverse_charge: false, code: 'be' }, checkout_method: 'bancontact' });
      const el = document.getElementById('billing');
      return [!!el.querySelector('[data-plan]'), (el.querySelector('#acctLink') || {}).href || '', DARK]; });
    if (r[0]) throw new Error('plan buttons still offered');
    if (r[1] !== 'https://theshou.com/signin#account') throw new Error('account link: ' + r[1]);
    if (r[2] !== true) throw new Error('pages should read not live before the account runs');
    const live = await pg.evaluate(() => { renderBilling({ ok: true, configured: true, door: 'account', account_ok: true, billing: { billing_status: 'none' }, vat: { rate: 21, code: 'be' } });
      return [DARK, document.getElementById('billing').textContent]; });
    if (live[0] !== false || !/Billed in your account/.test(live[1])) throw new Error('running account not shown as live');
    // An old subscription that ended: the account card, never "restart" (2026-12-30).
    const ended = await pg.evaluate(() => { renderBilling({ ok: true, configured: true, door: 'account', account_ok: false, billing: { billing_status: 'canceled', plan: 'advanced' }, vat: { rate: 21, code: 'be' } });
      return [!!document.querySelector('#billing [data-plan]'), !!document.getElementById('acctLink')]; });
    if (ended[0] || !ended[1]) throw new Error('a canceled host is offered the old billing');
    // An apartment on Basic in the account: the tabs guests don't see are marked, the upgrade links the account.
    const gate = await pg.evaluate(() => { editing = { id: 'x1' }; lastBilling = { door: 'account', account_url: '/signin#account', unit_plans: { x1: 'basic' }, billing: {} }; paintTabGate();
      const a = document.getElementById('tabGateUp'), r = [a && a.getAttribute('href'), document.querySelectorAll('#tabPick .tab-adv:not([hidden])').length];
      lastBilling.unit_plans.x1 = 'advanced'; paintTabGate(); r.push(document.getElementById('tabGate').hidden); editing = null; return r; });
    if (gate[0] !== '/signin#account' || gate[1] !== 3 || gate[2] !== true) throw new Error('tab gate by the account plan: ' + JSON.stringify(gate));
    const gone = await pg.evaluate(() => ['legalCard', 'pubModal', 'planChooser'].filter(id => document.getElementById(id)));
    if (gone.length) throw new Error('old billing UI still there: ' + gone);
    // An old open publish link (?publish=) and a refused publish only point at the account.
    const st = await pg.evaluate(() => [(DARK = false, pubStatusLine({ slug: 'x', published: true })), (DARK = true, pubStatusLine({ slug: 'x', published: true }))]);
    if (st[0] === st[1]) throw new Error('a page that is dark reads as live: ' + st);
  });
  // URL importer drafts (backend url-importer-draft, 2026-12-15): a hotel link → the hotel sign-up, pre-filled (no
  // apartment draft); an apartment link → the editor, filled, with the detected type noted. Answers stubbed.
  await page(browser, 'apartment dashboard: import a hotel / an apartment link (stubbed)', '/apartments/dashboard.html', async pg => {
    await pg.evaluate(() => { openImportModal(); document.getElementById('impUrl').value = 'https://hotel-nightly.example/'; document.getElementById('impGo').click(); });
    await pg.waitForTimeout(600);
    const href = await pg.$eval('#impHotelGo', a => a.getAttribute('href')).catch(() => null);
    if (!href || !/^\/hotels\/apply\.html\?name=Nightly%20Hotel&city=Ghent&rooms=24&website=/.test(href)) throw new Error('hotel hand-off link: ' + href);
    if (!(await pg.evaluate(() => document.getElementById('impModal').classList.contains('on')))) throw new Error('modal closed on a hotel link');
    if (await pg.isVisible('#editor')) throw new Error('an apartment editor opened for a hotel');
    await pg.evaluate(() => { document.getElementById('impUrl').value = 'https://lofts-nightly.example/'; document.getElementById('impGo').click(); });
    await pg.waitForTimeout(600);
    if ((await pg.inputValue('#f_name')) !== 'Nightly Lofts') throw new Error('apartment draft not applied');
    if (!/serviced apartments/.test(await pg.textContent('#edMsg'))) throw new Error('detected type not noted');
    return 'hotel → sign-up · apartment → editor';
  }, { mobile: false, apiStub: b => b.action !== 'import_listing' ? null : /hotel-nightly/.test(b.url)
      ? { ok: true, kind: 'hotel', type: 'hotel', saved: false, draft: { vertical: 'hotel' }, hotel: { name: 'Nightly Hotel', city: 'Ghent', rooms: 24, website: 'https://hotel-nightly.example' } }
      : { ok: true, kind: 'apartment', type: 'serviced_apartments', fetched: true, fields: 1, proposal: { name: 'Nightly Lofts', area: 'Ghent', welcome: { checkout: 'By 10:00' } }, draft: { vertical: 'apartment' } } });
  // Apartment portfolios (backend portfolios, build#theshou/54, 2026-12-21): a host with several apartments switches
  // between them from the editor (pending edits saved first) and copies settings to the others with "Copy to…" —
  // unit ids are UUIDs and go to bulk_apply as they are. Units are a fixture; every write is stubbed.
  const PF_A = '3f2a9c1e-0b7d-4e2a-9c1e-0b7d4e2a9c1e', PF_B = 'b1c2d3e4-f5a6-4b7c-8d9e-0f1a2b3c4d5e', PF_C = '00000000-1111-4222-8333-444444444444';
  await page(browser, 'apartment dashboard: several places — switcher + Copy to… (stubbed)', '/apartments/dashboard.html', async pg => {
    const n0 = posted.length, mine = () => posted.slice(n0);
    await pg.evaluate(([a, b, c]) => {
      const u = (id, name, pub) => ({ id, name, slug: name.toLowerCase().replace(/ /g, '-'), published: pub, branding: { theme: 'warm' }, content: { welcome: { wifi: 'own-' + id.slice(0, 4) } } });
      document.getElementById('app').style.display = 'block';   // signed-in view (the fixture stands in for ?mine=1)
      renderUnits([u(a, 'Loft Antwerp', true), u(b, 'Flat Ghent', false), u(c, 'Studio Bruges', true)]);
      window.__pfUnits = lastUnits.slice(); openEditor(lastUnits[0]);
    }, [PF_A, PF_B, PF_C]);
    await pg.waitForTimeout(300);
    if (!(await pg.isVisible('#edSwitch'))) throw new Error('no place switcher with 3 apartments');
    const opts = await pg.$$eval('#edSwitch option', o => o.map(x => x.textContent));
    if (opts.join('|') !== 'Loft Antwerp|Flat Ghent|Studio Bruges') throw new Error('switcher lists ' + opts.join('|'));
    await pg.selectOption('#edSwitch', PF_B); await pg.waitForTimeout(300);
    if ((await pg.inputValue('#f_name')) !== 'Flat Ghent') throw new Error('switch did not open Flat Ghent');
    if ((await pg.inputValue('#w_wifi')) !== 'own-b1c2') throw new Error('switched apartment shows another Wi-Fi');
    if (mine().some(b => b.action === 'update')) throw new Error('a clean switch saved something');
    // Copy to…: theme + extras onto the two others, as strings (UUIDs).
    await pg.evaluate(() => openCopyModal());
    const tg = await pg.$$eval('#copyTargets input', i => i.map(x => x.value));
    if (tg.length !== 2 || tg.includes('b1c2d3e4-f5a6-4b7c-8d9e-0f1a2b3c4d5e')) throw new Error('copy targets: ' + tg.join(','));
    await pg.evaluate(() => { document.querySelectorAll('#copyTargets input').forEach(i => { i.checked = true; });
      document.querySelector('#copyWhat input[value="theme"]').checked = true; document.getElementById('copyGo').click(); });
    await pg.waitForTimeout(500);
    const bulk = mine().filter(b => b.action === 'bulk_apply').pop();
    if (!bulk) throw new Error('Copy to… sent nothing');
    if (bulk.sourceId !== PF_B || [...bulk.targetIds].sort().join(',') !== [PF_A, PF_C].sort().join(',')) throw new Error('bulk_apply ids: ' + JSON.stringify(bulk.targetIds));
    if (!bulk.branding || bulk.branding.theme !== 'warm' || Object.keys(bulk.content || {}).length) throw new Error('bulk_apply payload: ' + JSON.stringify(bulk));
    if (!/Copied to 2/.test(await pg.textContent('#copyMsg'))) throw new Error('no "Copied to 2" message');
    // An unsaved edit is saved (update of THIS apartment) before the switch.
    await pg.waitForTimeout(1600);
    await pg.evaluate(() => { document.getElementById('app').style.display = 'block'; renderUnits(window.__pfUnits);   // the real ?mine=1 (no session) signed the page out
      const f = document.getElementById('f_name'); f.value = 'Flat Ghent (river)'; f.dispatchEvent(new Event('input', { bubbles: true })); });
    await pg.selectOption('#edSwitch', PF_C); await pg.waitForTimeout(600);
    const up = mine().filter(b => b.action === 'update').pop();
    if (!up || up.id !== PF_B || up.name !== 'Flat Ghent (river)') throw new Error('pending edit not saved before the switch');
    if ((await pg.inputValue('#f_name')) !== 'Studio Bruges') throw new Error('did not switch after saving');
    return 'switch · copy to 2 (UUIDs) · save-then-switch';
  }, { mobile: false, apiStub: b => b.action === 'bulk_apply' ? { ok: true, updated: b.targetIds }
      : b.action === 'update' ? { ok: true, unit: { id: b.id, name: b.name, slug: 'flat-ghent', published: false, branding: {}, content: {} } } : null });
  // Instant hotel previews (backend hotel-instant-preview, 2026-12-18): a preview's guest page shows "Make it yours" (→ the
  // sign-up, pre-filled) instead of the marketing ribbon; past its 7 days (410) an "expired" screen links a new preview.
  const PV_APPLY = 'https://theshou.com/hotels/apply?name=Nightly%20Preview%20Hotel&city=Ghent&website=https%3A%2F%2Fnightly-preview.example';
  await page(browser, 'hotel guest page: instant preview + expired (stubbed)', '/hotels/sample.html?slug=try-nightly-preview-abc123', async pg => {
    await need(pg, '#pvBar', 'preview bar');
    if (!(await pg.isVisible('#pvBar'))) throw new Error('preview bar hidden');
    const href = await pg.$eval('#pvMine', a => a.getAttribute('href'));
    if (href !== PV_APPLY.replace('https://theshou.com', '')) throw new Error('Make it yours → ' + href);
    if ((await pg.textContent('.hname')) !== 'Nightly Preview Hotel') throw new Error('hotel name not applied');
    const robots = await pg.$eval('meta[name="robots"]', m => m.content);
    if (!/noindex/.test(robots)) throw new Error('robots ' + robots);
    if (await pg.$('#pausedOv')) throw new Error('a live preview shows the expired screen');
    return 'bar + Make it yours';
  }, { apiStub: b => b.action === 'public_content' ? { ok: true, hotel: { name: 'Nightly Preview Hotel', city: 'Ghent', lat: 51.05, lng: 3.72,
      country: 'BE', tz: 'Europe/Brussels', website: 'https://nightly-preview.example', picks: {}, branding: {}, services: [], extras: [], info: [], rooms: [],
      preview: { expiresAt: new Date(Date.now() + 5 * 864e5).toISOString(), apply: PV_APPLY } } } : null });
  await page(browser, 'hotel guest page: expired instant preview (410, stubbed)', '/hotels/sample.html?slug=try-nightly-gone-abc123', async pg => {
    await need(pg, '#pausedOv', 'expired screen');
    const t = await pg.textContent('#pausedOv');
    if (!/expired|expiré|verlopen|abgelaufen|caducado|scaduta|минув/.test(t)) throw new Error('not the expired text: ' + t.slice(0, 80));
    const again = await pg.$eval('#pvAgain', a => a.getAttribute('href'));
    if (again !== 'https://theshou.com/hotels#try') throw new Error('new preview link ' + again);
  }, { apiStub: b => b.action === 'public_content' ? { _status: 410, error: 'expired', expired: true, name: 'Nightly Gone Hotel' } : null });
  const signups0 = posted.filter(b => b.action === 'signup').length;
  await page(browser, 'hotel sign-up: pre-filled from a listing import', '/hotels/apply.html?name=Nightly%20Hotel&city=Ghent&rooms=24&website=https%3A%2F%2Fhotel-nightly.example', async pg => {
    const v = await pg.evaluate(() => ['hotelName', 'city', 'rooms', 'website'].map(id => document.getElementById(id).value).join('|'));
    if (v !== 'Nightly Hotel|Ghent|24|https://hotel-nightly.example') throw new Error('prefill: ' + v);
    if (posted.filter(b => b.action === 'signup').length !== signups0) throw new Error('a sign-up was sent');
  });
  // Sign-up first screen (build#theshou/83, 2026-12-24): /start "What do you manage?" → a link → try_preview → the preview on
  // the page + "Make it mine" (the sign-up with ?preview=, which claims the preview's content) → the dashboard's checklist.
  const ST_APPLY = 'https://theshou.com/hotels/apply?name=Nightly%20Start&city=Ghent&preview=try-nightly-start-abc123';
  await page(browser, 'start: a hotel link → preview + Make it mine (stubbed)', '/start.html', async pg => {
    await pg.fill('#stUrl', 'https://hotel-nightly-start.example');
    await pg.click('#stGo'); await pg.waitForTimeout(800);
    if (!(await pg.isVisible('#stPv'))) throw new Error('preview not shown: ' + (await pg.textContent('#stOut')).slice(0, 80));
    const mine = await pg.$eval('#stMine', a => a.getAttribute('href'));
    if (mine !== ST_APPLY.replace('https://theshou.com', '')) throw new Error('Make it mine → ' + mine);
    const src = await pg.$eval('#stFrame', f => f.getAttribute('src'));
    if (src !== '/hotels/sample?slug=try-nightly-start-abc123') throw new Error('preview frame ' + src);
    // The frame lays the page out at a real phone width (390 px) and scales it down (30 Dec 2026).
    const fw = await pg.$eval('#stFrame', f => f.getBoundingClientRect().width / (parseFloat(getComputedStyle(f.parentElement).getPropertyValue('--s')) || 1));
    if (Math.abs(fw - 390) > 2) throw new Error(`preview laid out at ${Math.round(fw)} px, not 390`);
    const sent = posted.filter(b => b.action === 'try_preview').pop();
    if (!sent || sent.url !== 'https://hotel-nightly-start.example') throw new Error('try_preview not sent right');
    return 'preview + Make it mine';
  }, { apiStub: b => b.action === 'try_preview' ? { ok: true, slug: 'try-nightly-start-abc123', name: 'Nightly Start',
      guestUrl: 'https://theshou.com/hotels/try-nightly-start-abc123', expiresAt: new Date(Date.now() + 7 * 864e5).toISOString(), apply: ST_APPLY } : null });
  await page(browser, 'start: a rental link → apartments, a bar / club / any other place → a tip page (stubbed)', '/start.html', async pg => {
    await pg.fill('#stUrl', 'https://www.airbnb.com/rooms/123');
    await pg.click('#stGo'); await pg.waitForTimeout(600);
    const apt = await pg.$eval('#stApt', a => a.getAttribute('href'));
    if (apt !== '/apartments/dashboard?import=' + encodeURIComponent('https://www.airbnb.com/rooms/123')) throw new Error('rental → ' + apt);
    await pg.fill('#stUrl', 'https://bar-nightly.example');
    await pg.click('#stGo'); await pg.waitForTimeout(600);
    const t = await pg.textContent('#stOut');
    if (!/tip page for your team/i.test(t) || (await pg.$eval('#stVenue', a => a.getAttribute('href'))) !== '/signin?add=' + encodeURIComponent('https://bar-nightly.example')) throw new Error('bar: ' + t.slice(0, 80));
    if (await pg.isVisible('#stPv')) throw new Error('a preview shown for a bar');
    await pg.fill('#stUrl', 'https://club-nightly.example'); await pg.click('#stGo'); await pg.waitForTimeout(600);
    if ((await pg.$eval('#stVenue', a => a.getAttribute('href'))) !== '/signin?add=' + encodeURIComponent('https://club-nightly.example')) throw new Error('club');
    await pg.fill('#stUrl', 'https://guide-nightly.example'); await pg.click('#stGo'); await pg.waitForTimeout(600);
    if (!/set up a tip page/.test(await pg.textContent('#stTip'))) throw new Error('no way on for an unclear page');
    await pg.click('[data-kind="other"]');
    if ((await pg.$eval('#stNoSiteGo', a => a.getAttribute('href'))) !== '/signin?add=other' || !/tip page/.test(await pg.textContent('#stGo')) || await pg.isVisible('.steps')) throw new Error('any other place without a link');
    await pg.click('[data-kind="restaurant"]');
    if ((await pg.$eval('#stNoSiteGo', a => a.getAttribute('href'))) !== '/signin?add=venue') throw new Error('restaurant without a link');
    await pg.fill('#stUrl', 'https://bistro-nightly.example'); await pg.click('#stGo'); await pg.waitForTimeout(300);
    if (!(await pg.isVisible('#stVenue'))) throw new Error('restaurant link');
    await pg.click('[data-kind="apartment"]');
    if ((await pg.$eval('#stNoSiteGo', a => a.getAttribute('href'))) !== '/apartments/dashboard') throw new Error('apartment without a link');
  }, { apiStub: b => b.action === 'try_preview' ? { _status: 422, error: 'This doesn’t look like a hotel.', code: 'not_hotel',
      type: /airbnb/.test(b.url) ? 'vacation_rental' : /club/.test(b.url) ? 'nightclub' : /guide/.test(b.url) ? 'other' : 'bar' } : null });
  await page(browser, 'hotel sign-up: from an instant preview sends its slug (stubbed)', '/hotels/apply.html?name=Nightly%20Start&city=Ghent&rooms=20&preview=try-nightly-start-abc123', async pg => {
    if (!(await pg.isVisible('#pvNote'))) throw new Error('"your preview comes with you" note hidden');
    await pg.fill('#contactName', 'Nightly Tester'); await pg.fill('#email', 'nightly@example.com');
    await pg.click('#submitBtn'); await pg.waitForTimeout(600);
    const sent = posted.filter(b => b.action === 'signup').pop();
    if (!sent || sent.preview !== 'try-nightly-start-abc123' || sent.hotelName !== 'Nightly Start') throw new Error('signup not sent with the preview');
    if (!/^[a-z]{2}$/.test(sent.lang || '')) throw new Error('signup sent without the page language: ' + sent.lang);   // #174
    if (!(await pg.isVisible('#donePv'))) throw new Error('done box without the preview line');
  }, { apiStub: b => b.action === 'signup' ? { ok: true, emailed: true, fromPreview: true } : null });
  await page(browser, 'hotel dashboard: go-live checklist (stubbed)', '/hotels/dashboard.html', async pg => {
    if (!(await pg.isVisible('#goLive'))) throw new Error('checklist hidden for a new self-service hotel');
    const done = await pg.$$eval('#glSteps li', x => x.map(e => e.getAttribute('data-step') + '=' + e.getAttribute('data-done')).join(','));
    if (done !== 'page=1,theme=0,billing=0,live=0,qr=0') throw new Error('steps ' + done);
    if (!/1 of 5 done/.test(await pg.textContent('#glCount'))) throw new Error('count');
    if (!(await pg.isVisible('#qrPrivate'))) throw new Error('QR card does not say the page is private');
    await pg.click('#glSteps a[data-to="billCard"]');
    await pg.evaluate(() => { qrDone(true); renderGoLive(); });
    if (!/2 of 5 done/.test(await pg.textContent('#glCount'))) throw new Error('QR step not counted');
    await pg.evaluate(() => { DATA.billing.page_live = true; DATA.hotel.branding = { theme: 'warm' }; renderGoLive(); });
    if (await pg.isVisible('#goLive')) throw new Error('checklist still shown when every step is done');
  }, { session: true, apiStub: b => b.action === 'me' ? { ok: true, admin: false,
      hotel: { id: 1, name: 'Nightly Start', portal_slug: 'nightly-start-ghent', website: 'https://hotel-nightly-start.example', contacts: [],
        content: { picks: { coffee: [{ n: 'Nightly Café', lat: 51.05, lng: 3.72 }] } }, branding: {} },
      billing: { status: 'none', rooms: 20, vat_rate: 21, self_signup: true, page_live: false }, legal: { complete: false }, invoices: [],
      questions: { total: 0, intents: [], langs: [] } } : null });
  // One place to subscribe (2026-12-27, unified billing step 5; backend billing-door.js): a NEW self-service hotel (door 'account')
  // starts its trial in the billing account at theshou.com/signin — no "Start free trial" here, the checklist links the account,
  // the per-hotel billing details card is hidden. A hotel on its own running subscription keeps its card + a "move" line.
  const DOOR_ME = (billing) => (b => b.action === 'me' ? { ok: true, admin: false,
    hotel: { id: 1, name: 'Nightly Door', portal_slug: 'nightly-door', website: 'https://hotel-nightly-door.example', contacts: [],
      content: { picks: { coffee: [{ n: 'Nightly Café', lat: 51.05, lng: 3.72 }] } }, branding: {} },
    billing: Object.assign({ rooms: 20, vat_rate: 21, self_signup: true, terms: { plan: 'r20', monthly_cents: 4900 }, account_url: 'https://theshou.com/signin#account' }, billing),
    legal: { complete: false }, invoices: [], questions: { total: 0, intents: [], langs: [] } } : null);
  await page(browser, 'hotel dashboard: a new hotel subscribes in its account (one place to subscribe, stubbed)', '/hotels/dashboard.html', async pg => {
    if (await pg.$('#startSub')) throw new Error('"Start free trial" still offered on the dashboard');
    const href = await pg.$eval('#acctLink', a => a.getAttribute('href')).catch(() => null);
    if (href !== 'https://theshou.com/signin#account') throw new Error('account link: ' + href);
    if (!/Not live yet/.test(await pg.textContent('#billStatus'))) throw new Error('status: ' + await pg.textContent('#billStatus'));
    if (await pg.isVisible('#legalCard')) throw new Error('per-hotel billing details still shown');
    const gl = await pg.$$eval('#glSteps li[data-step="live"] a, #glSteps li[data-step="billing"] a', x => x.map(a => a.getAttribute('href')).join(','));
    if (gl !== 'https://theshou.com/signin#account,https://theshou.com/signin#account') throw new Error('checklist links: ' + gl);
    await pg.evaluate(() => { DATA.billing.account = 'live'; renderBilling(); renderGoLive(); });
    if (!/Live — billed in your account/.test(await pg.textContent('#billStatus'))) throw new Error('live state not shown');
  }, { session: true, apiStub: DOOR_ME({ status: 'none', door: 'account', account: null, page_live: false }) });
  await page(browser, 'hotel dashboard: a running own subscription keeps its card + the move line (stubbed)', '/hotels/dashboard.html', async pg => {
    if (!/Free trial running/.test(await pg.textContent('#plans'))) throw new Error('own subscription card missing');
    if (!(await pg.isVisible('#moveLine'))) throw new Error('no "move to one bill" line');
    if (await pg.$('#acctLink')) throw new Error('account card shown to a hotel on its own subscription');
    if (!(await pg.isVisible('#legalCard'))) throw new Error('billing details hidden for an own subscription');
  }, { session: true, apiStub: DOOR_ME({ status: 'trialing', door: 'own', trial_ends_at: '2027-01-10T00:00:00Z', page_live: true }) });
  await page(browser, 'hotel dashboard: fill the page from the website (stubbed)', '/hotels/dashboard.html', async pg => {
    if (!(await pg.isVisible('#setupCard'))) throw new Error('quick-setup card hidden on an empty page');
    await pg.click('#su_go'); await pg.waitForTimeout(500);
    const ids = await pg.$$eval('#su_out input[type=checkbox]', x => x.map(e => e.id).join(','));
    if (ids !== 'su_photo,su_logo,su_info,su_pin') throw new Error('draft rows: ' + ids);
    await pg.click('#su_apply'); await pg.waitForTimeout(700);
    const info = await pg.evaluate(() => collectInfo());
    if (info.checkin !== 'From 15:00' || (await pg.inputValue('#f_photo')) !== 'https://example.com/hero.jpg') throw new Error('draft not applied to the editors');
    const picks = await pg.evaluate(() => collectPicks());
    if (!picks.dinner || !picks.dinner.length) throw new Error('nearby suggestions not added');
  }, { session: true, apiStub: b => b.action === 'me' ? { ok: true, admin: false,
      hotel: { id: 1, name: 'Nightly Hotel', portal_slug: 'nightly-hotel', website: 'https://example.com', contacts: [], content: {}, branding: {} },
      billing: { status: 'none', rooms: 45, vat_rate: 21 }, legal: {}, invoices: [], questions: { total: 0, intents: [], langs: [] } }
    : b.action === 'site_setup' ? { ok: true, source: 'schema.org', site: { name: 'Nightly Hotel' }, draft: { info: { checkin: 'From 15:00', checkout: 'Until 11:00' },
      photos: ['https://example.com/hero.jpg'], logos: ['https://example.com/logo.png'], lat: 50.85, lng: 4.35, address: 'Grand-Place 1, 1000 Brussels' } }
    : b.action === 'suggest_nearby' ? { ok: true, lat: 50.85, lng: 4.35, suggestions: { dinner: [{ n: 'Nightly Bistro', lat: 50.851, lng: 4.351, dist: '120 m' }] } }
    : null });
  await page(browser, 'hotel dashboard: your hotels — list, copy settings (stubbed)', '/hotels/dashboard.html', async pg => {
    pg.on('dialog', d => d.accept());
    const list = (await pg.textContent('#grpList')).replace(/\s+/g, ' ');
    if (!/Nightly Hotel A/.test(list) || !/Nightly Hotel B/.test(list) || !(await pg.$('[data-open="2"]'))) throw new Error('group list wrong: ' + list.slice(0, 120));
    await pg.evaluate(() => { document.querySelector('#grpParts input[value=look]').checked = true; document.querySelector('#grpTargets input[value="2"]').checked = true; document.getElementById('grpCopyBtn').click(); });
    await pg.waitForTimeout(500);
    const sent = posted.filter(b => b.action === 'copy_to').pop();
    if (!sent || sent.parts.join() !== 'look' || sent.targetIds.join() !== '2') throw new Error('copy_to not sent right');
    if (!(await pg.$('#ga_name'))) throw new Error('add-a-hotel form missing');
  }, { session: true, mobile: false, apiStub: b => b.action === 'me' ? { ok: true, admin: false,
      hotel: { id: 1, name: 'Nightly Hotel A', portal_slug: 'nightly-a', contacts: [], content: { picks: { dinner: [{ n: 'x' }] } }, branding: { photo: 'https://example.com/p.jpg' } },
      billing: { status: 'trialing' }, legal: {}, invoices: [], questions: { total: 0, intents: [], langs: [] } }
    : b.action === 'my_hotels' ? { ok: true, hotels: [{ id: 1, name: 'Nightly Hotel A', city: 'Ghent', billing_status: 'trialing', current: true }, { id: 2, name: 'Nightly Hotel B', city: 'Bruges', billing_status: 'none', current: false }] }
    : b.action === 'copy_to' ? { ok: true, updated: [2] } : null });
  // One sign-in for every place (/signin, shou-backend api/account.js, 2026-12-20). Every answer stubbed.
  const ACCT_PLACES = { ok: true, email: 'nightly@example.com', admin: true, hasApartmentAccount: true,
    places: [{ kind: 'hotel', id: 1, name: 'Nightly Hotel', city: 'Ghent', status: 'trialing', state: 'live', trialEnds: '2027-01-03', slug: 'nightly', access: 'edit',
        guestUrl: 'https://theshou.com/hotels/nightly', logo: 'https://theshou.com/apple-touch-icon.png', stats: { opens: 37, questions: 12, prevOpens: 20, prevQuestions: 15 },
        ai: { used: 690, limit: 800, pct: 86, level: 'warn', month: '2026-12', bar: true } },
      { kind: 'apartment', id: 'u1', name: 'Nightly Loft', city: 'Ghent', status: 'mandate_pending', state: 'draft', slug: 'nightly-loft', access: 'edit',
        guestUrl: 'https://theshou.com/apartments/u/nightly-loft', stats: { opens: 0, questions: 0, prevOpens: 0, prevQuestions: 0 },
        ai: { used: 12, limit: 1000, pct: 1, level: 'ok', month: '2026-12', bar: false } }],
    attention: [{ kind: 'hotel', id: 1, name: 'Nightly Hotel', text: '3 guest requests waiting' }, { kind: 'apartment', id: 'u1', name: 'Nightly Loft', text: 'Draft: not published yet' }],
    samplesOn: true,
    samples: [{ kind: 'hotel', id: 2, name: 'Sample Hotel London', city: 'London', country: 'GB', sample: true, sampleKind: 'public', state: 'sample', slug: 'sample-london', access: 'edit', guestUrl: 'https://theshou.com/hotels/sample-london', savedAt: '2026-12-20T10:00:00Z' },
      { kind: 'apartment', id: 'u5', name: 'Apartment 32', city: 'Brussels', country: 'BE', sample: true, sampleKind: 'public', state: 'sample', slug: 'shou-sample', access: 'edit', guestUrl: 'https://theshou.com/apartments/sample', savedAt: null }],
    demos: [{ kind: 'hotel', id: 4, name: 'The Dominican', city: 'Brussels', country: 'BE', sample: true, sampleKind: 'sales', state: 'sample', slug: 'the-dominican', access: 'edit', guestUrl: 'https://theshou.com/hotels/the-dominican' }],
    results: [{ kind: 'hotel', id: 3, name: 'Real Hotel', city: 'Brussels', state: 'live', access: 'view' }, { kind: 'apartment', id: 'u9', name: 'A Host Flat', access: 'guest', guestUrl: 'https://theshou.com/apartments/u/x' }] };
  const signedIn = async (pg) => { await pg.evaluate(() => { localStorage.setItem('shou_acct_sess', 'nightly-fixture'); localStorage.removeItem('shou_acct_recent'); }); await pg.reload({ waitUntil: 'domcontentloaded' }); await pg.waitForTimeout(1500); };
  // The home page sends hotels / hosts to /start, "What do you manage?" (owner, 24 Dec 2026: build#theshou/83).
  await page(browser, 'home page: "see your guest page in a minute" link to /start', '/index.html', async pg => {
    const a = await pg.$('#hosts a[href="/start"][data-start-link]');
    if (!a) throw new Error('no /start link in the hotels and apartments block');
    if (!/guest page in a minute/.test(await a.textContent())) throw new Error('link wording');
    return 'linked';
  });
  await page(browser, 'sign-in: email form + "check your inbox" (stubbed)', '/signin.html', async pg => {
    await need(pg, '#authForm', 'sign-in form');
    await pg.fill('#email', 'not-an-email'); await pg.click('#authGo');
    if (!/valid email/.test(await pg.textContent('#authMsg'))) throw new Error('no error for a bad email');
    const n0 = posted.filter(b => b.action === 'login').length;
    await pg.fill('#email', 'nightly@example.com'); await pg.click('#authGo'); await pg.waitForTimeout(600);
    if (posted.filter(b => b.action === 'login').length !== n0 + 1) throw new Error('login not sent');
    // The sign-in email comes in the page's language (theshou.com #174): the login carries it.
    const login = posted.filter(b => b.action === 'login').pop();
    if (!login || !/^[a-z]{2}$/.test(login.lang || '')) throw new Error('login sent without the page language: ' + (login && login.lang));
    if (!/Check your inbox/.test(await pg.textContent('#authMsg'))) throw new Error('no "check your inbox"');
  });
  const overviewCheck = async pg => {
    let logoAsked = false; pg.on('request', r => { if (r.url() === 'https://theshou.com/apple-touch-icon.png') logoAsked = true; });
    await signedIn(pg);
    if (await pg.isVisible('#auth')) throw new Error('still on the form');
    // 1. Needs attention
    if (!(await pg.isVisible('#attn')) || (await pg.$$('#attnList li')).length !== 2) throw new Error('needs-attention list missing');
    if (!/3 guest requests waiting/.test(await pg.textContent('#attnList'))) throw new Error('attention text');
    // 2–3. Numbers, state, trial end, plain words
    if ((await pg.$$('#mine .pl')).length !== 2) throw new Error('own places not listed');
    const mineTxt = await pg.textContent('#mine');
    if (!/Last 7 days: 37 openings/.test(mineTxt) || !/12 questions/.test(mineTxt)) throw new Error('7-day numbers missing');
    if (!/Free trial · ends 3 Jan/.test(mineTxt)) throw new Error('trial end missing');
    if (!/Live/.test(mineTxt) || !/Draft/.test(mineTxt)) throw new Error('state pills missing');
    if (/trialing|mandate_pending|none/.test(mineTxt)) throw new Error('raw status words shown');
    if (!logoAsked) throw new Error('logo not requested');
    // AI use this month: the hotel's bar (86 % = amber, "Close to…"), the apartment's count only (under 50 %).
    if (!/AI answers in December: 690 of 800/.test(mineTxt) || !(await pg.$('#mine .pl:first-child .ai.warn .barf'))) throw new Error('hotel AI usage bar missing');
    if (!/Close to this month’s allowance/.test(mineTxt)) throw new Error('hotel "close to" note missing');
    if (!/AI searches in December: 12/.test(mineTxt) || (await pg.$('#mine .pl:nth-child(2) .barf'))) throw new Error('apartment AI count wrong (no bar under 50 %)');
    if (!/for places/i.test(await pg.textContent('header .brand'))) throw new Error('header "shou for places" missing');
    if ((await pg.textContent('#mine .pl:nth-child(2) .lg')).trim() !== 'N') throw new Error('no letter badge without a logo');
    // 4. Quick actions
    if (!(await pg.$('#mine a[data-copy="https://theshou.com/hotels/nightly"][href="https://theshou.com/hotels/nightly"]'))) throw new Error('copy link missing or not the guest page address');
    if (!(await pg.$('#mine a[href="/hotels/flyer?slug=nightly&name=Nightly%20Hotel"]')) || !(await pg.$('#mine a[href="/apartments/flyer?slug=nightly-loft"]'))) throw new Error('QR & flyer links missing');
    // 5. Admin tabs: Samples, Every place (search), read-only real hotel, no dashboard for a host's flat
    if (!(await pg.isVisible('#tabs'))) throw new Error('admin tabs missing');
    if (await pg.isVisible('#samples')) throw new Error('samples shown before their tab');
    await pg.click('[data-tab="samples"]');
    if ((await pg.$$('#samples .pl')).length !== 2) throw new Error('samples missing');
    // Grouped by country, Belgium first; Save / Reset (only with a reference copy) / Duplicate / Move.
    const groups = await pg.$$eval('#samples [data-country] h3', hs => hs.map(h => h.textContent.replace(/\s+/g, ' ').trim()));
    if (groups.join('|') !== 'Belgium 1|United Kingdom 1') throw new Error('sample groups: ' + groups.join('|'));
    if (!(await pg.$('#samples [data-sample="reset"][data-id="u5"][disabled]'))) throw new Error('Reset without a reference copy is not disabled');
    if (!/Reset to 20 Dec/.test(await pg.textContent('#samples [data-sample="reset"][data-id="2"]'))) throw new Error('Reset date missing');
    pg.once('dialog', d => d.accept());
    await pg.click('#samples [data-sample="save"][data-id="2"]'); await pg.waitForTimeout(500);
    if (!posted.some(b => b.action === 'sample_save' && String(b.id) === '2' && b.kind === 'hotel')) throw new Error('save not sent');
    pg.once('dialog', d => d.accept('Sample Hotel Rome'));
    await pg.click('#samples [data-sample="duplicate"][data-id="2"]'); await pg.waitForTimeout(700);
    if (!posted.some(b => b.action === 'sample_duplicate' && b.name === 'Sample Hotel Rome')) throw new Error('duplicate not sent');
    await pg.click('[data-tab="demos"]');
    if ((await pg.$$('#demos .pl')).length !== 1 || !/sales demo/.test(await pg.textContent('#demos'))) throw new Error('sales demos tab wrong');
    if (!(await pg.$('#demos [data-sample="mark"][data-mark="public"]'))) throw new Error('move to samples missing');
    if (await pg.$('#samples .state')) throw new Error('a sample shows a second Sample pill');
    await pg.click('[data-tab="every"]');
    await pg.fill('#q', 'brussels'); await pg.click('#searchForm button'); await pg.waitForTimeout(700);
    if (!posted.some(b => b.action === 'places' && b.q === 'brussels')) throw new Error('search not sent');
    const res = await pg.textContent('#results');
    if (!/read-only/.test(res) || !/View dashboard/.test(res)) throw new Error('a real hotel is not read-only for the admin');
    if ((await pg.$$('#results [data-open="apartment"]')).length) throw new Error('a real host apartment offers its dashboard');
    // Open (refused by the stub) → message, and the refused place leaves "Recently opened"
    await pg.click('[data-tab="mine"]');
    await pg.click('#mine [data-open="hotel"]'); await pg.waitForTimeout(600);
    const o = posted.filter(b => b.action === 'open').pop();
    if (!o || o.kind !== 'hotel' || String(o.id) !== '1') throw new Error('open not sent right');
    if (!/stub refused/.test(await pg.textContent('#appMsg'))) throw new Error('open refusal not shown');
    if (/Nightly Hotel/.test(await pg.textContent('#recent'))) throw new Error('a place that failed to open stays in recently opened');
  };
  const acctStub = b => b.action === 'places' ? ACCT_PLACES : b.action === 'open' ? { _status: 403, error: 'stub refused' }
    : b.action === 'sample_duplicate' ? { ok: true, id: 99, slug: 'sample-hotel-rome' } : null;
  await page(browser, 'sign-in: overview — attention, numbers, links, tabs, recent (stubbed)', '/signin.html', overviewCheck, { apiStub: acctStub });
  // Recently opened belongs to the signed-in ACCOUNT (2026-12-30): another account's list and the old shared list never show,
  // and a non-admin sees only places on its own account.
  await page(browser, 'sign-in: recently opened is per account, own places only (stubbed)', '/signin.html', async pg => {
    await pg.evaluate(() => {
      localStorage.setItem('shou_acct_sess', 'nightly-fixture');
      localStorage.setItem('shou_acct_recent', JSON.stringify([{ kind: 'hotel', id: 2, name: 'Shared Old Hotel' }]));
      localStorage.setItem('shou_acct_recent:other@example.com', JSON.stringify([{ kind: 'hotel', id: 7, name: 'Other Account Hotel' }]));
      localStorage.setItem('shou_acct_recent:nightly@example.com', JSON.stringify([{ kind: 'hotel', id: 1, name: 'Nightly Hotel' }, { kind: 'hotel', id: 2, name: 'Sample Hotel London' }]));
    });
    await pg.reload({ waitUntil: 'domcontentloaded' }); await pg.waitForTimeout(1500);
    const t = await pg.textContent('#recent');
    if (!/Recently opened:\s*Nightly Hotel/.test(t)) throw new Error('own recent place missing: ' + t);
    if (/Shared Old Hotel|Other Account Hotel|Sample Hotel London/.test(t)) throw new Error('another account\'s place in recently opened: ' + t);
    if (await pg.evaluate(() => localStorage.getItem('shou_acct_recent'))) throw new Error('old shared list not cleared');
    return 'own places only';
  }, { apiStub: b => b.action === 'places' ? { ...ACCT_PLACES, admin: false, samples: [], demos: [], results: [] } : null });
  await page(browser, 'sign-in: overview at desktop width — one button row, no overflow (stubbed)', '/signin.html', async pg => {
    await signedIn(pg);
    const tops = await pg.$$eval('#mine .pl:first-child .lk a', as => as.map(a => Math.round(a.getBoundingClientRect().top)));
    if (tops.length !== 3 || new Set(tops).size !== 1) throw new Error('card links not on one line: ' + tops.join(','));
    const sw = await pg.evaluate(() => document.documentElement.scrollWidth);
    if (sw > 1280) throw new Error('overflow ' + sw);
  }, { apiStub: acctStub, mobile: false });
  await page(browser, 'sign-in: many places → grouped by type with a filter (stubbed)', '/signin.html', async pg => {
    await signedIn(pg);
    if (!(await pg.isVisible('#filterRow'))) throw new Error('no filter with 8 places');
    const groups = await pg.$$eval('#mine [data-grp] h3', hs => hs.map(h => h.textContent.replace(/\s+/g, ' ').trim()));
    if (groups.join('|') !== 'Hotels 3|Apartments 5') throw new Error('groups: ' + groups.join('|'));
    await pg.fill('#filter', 'antwerp'); await pg.waitForTimeout(200);
    const shown = await pg.$$eval('#mine .pl:not([hidden]) .n', ns => ns.map(n => n.textContent));
    if (shown.join('|') !== 'Loft Antwerp') throw new Error('filter shows ' + shown.join('|'));
    if (await pg.isVisible('#mine [data-grp]:first-child')) throw new Error('an empty group stays visible');
  }, { apiStub: b => b.action === 'places' ? { ok: true, email: 'group@example.com', admin: false,
    places: [...['Hotel C', 'Hotel A', 'Hotel B'].map((n, i) => ({ kind: 'hotel', id: 10 + i, name: n, city: 'Ghent', state: 'live', access: 'edit' })),
      ...['Loft Antwerp', 'Flat 1', 'Flat 2', 'Flat 3', 'Flat 4'].map((n, i) => ({ kind: 'apartment', id: 'g' + i, name: n, city: i ? 'Ghent' : 'Antwerp', state: 'live', access: 'edit' }))] } : null });
  await page(browser, 'sign-in: no place yet → add a hotel / apartments (stubbed)', '/signin.html', async pg => {
    await signedIn(pg);
    if (!(await pg.isVisible('#empty'))) throw new Error('no empty state');
    if (!/manage a place yet/.test(await pg.textContent('#empty'))) throw new Error('empty text');
    if (!(await pg.$('#empty a[href="/hotels/apply"]')) || !(await pg.$('#empty [data-new-apt]'))) throw new Error('add links missing');
    if (!(await pg.$('#empty a[href="/start"][data-start-link]'))) throw new Error('no "Add your first place" link to /start');
    if (await pg.isVisible('#tabs') || await pg.isVisible('#attn')) throw new Error('admin tabs or attention for a new account');
  }, { apiStub: b => b.action === 'places' ? { ok: true, email: 'new@example.com', admin: false, places: [], attention: [] } : null });
  await page(browser, 'sign-in: the emailed link (?t=) signs in once and leaves the address bar (stubbed)', '/signin.html?t=nightly-link', async pg => {
    if (/[?&]t=/.test(pg.url())) throw new Error('token left in the URL');
    if (!posted.some(b => b.action === 'session' && b.loginToken === 'nightly-link')) throw new Error('link not exchanged');
    if (await pg.isVisible('#auth')) throw new Error('not signed in');
  }, { apiStub: b => b.action === 'session' ? { ok: true, token: 'nightly-acct' } : b.action === 'places' ? ACCT_PLACES : null });
  // ?next= (the dashboards' "Sign in", the emailed link): the login carries it, then the right place opens (2027-01-02).
  await page(browser, 'sign-in: ?next=hotel is sent with the login and opens the one hotel (stubbed)', '/signin.html?next=hotel', async pg => {
    if (/[?&]next=/.test(pg.url())) throw new Error('next left in the URL');
    await pg.fill('#email', 'nightly@example.com'); await pg.click('#authGo'); await pg.waitForTimeout(600);
    const login = posted.filter(b => b.action === 'login').pop();
    if (!login || login.next !== 'hotel') throw new Error('login sent without next: ' + (login && login.next));
    await signedIn(pg);
    const o = posted.filter(b => b.action === 'open').pop();
    if (!o || o.kind !== 'hotel' || String(o.id) !== '5') throw new Error('hotel not opened: ' + JSON.stringify(o));
  }, { apiStub: b => b.action === 'places' ? { ok: true, email: 'nightly@example.com', admin: false, attention: [],
      places: [{ kind: 'hotel', id: 5, name: 'Only Hotel', city: 'Ghent', state: 'live', access: 'edit' },
        { kind: 'apartment', id: 'a1', name: 'Loft', city: 'Ghent', state: 'live', access: 'edit' }] }
    : b.action === 'open' ? { ok: true, url: 'about:blank' } : b.action === 'login' ? { ok: true, emailed: true } : null });
  await page(browser, 'sign-in: ?next=apartments&unit= opens that apartment, none → a new one (stubbed)', '/signin.html?next=apartments&unit=0a1b2c3d-0000-4000-8000-00000000abcd', async pg => {
    await signedIn(pg);
    const o = posted.filter(b => b.action === 'open').pop();
    if (!o || o.kind !== 'apartment' || o.id !== '0a1b2c3d-0000-4000-8000-00000000abcd') throw new Error('apartment not opened: ' + JSON.stringify(o));
  }, { apiStub: b => b.action === 'places' ? { ok: true, email: 'nightly@example.com', admin: false, attention: [],
      places: [{ kind: 'apartment', id: 'a-first', name: 'First', city: 'Ghent', state: 'live', access: 'edit' },
        { kind: 'apartment', id: '0a1b2c3d-0000-4000-8000-00000000abcd', name: 'Asked', city: 'Ghent', state: 'live', access: 'edit' }] }
    : b.action === 'open' ? { ok: true, url: 'about:blank' } : null });
  await page(browser, 'sign-in: ?next=apartments without an apartment → a new one (stubbed)', '/signin.html?next=apartments', async pg => {
    await signedIn(pg);
    const o = posted.filter(b => b.action === 'open').pop();
    if (!o || o.kind !== 'apartments-new') throw new Error('no new apartment: ' + JSON.stringify(o));
  }, { apiStub: b => b.action === 'places' ? { ok: true, email: 'new@example.com', admin: false, attention: [], places: [] }
    : b.action === 'open' ? { ok: true, url: 'about:blank' } : null });
  await page(browser, 'sign-in: "Finish the payment setup" → Open = the Account tab (stubbed)', '/signin.html', async pg => {
    await signedIn(pg);
    const btn = await pg.$('#attnList [data-tab="account"]');
    if (!btn) throw new Error('the payment line does not open the Account tab');
    await btn.click(); await pg.waitForTimeout(300);
    if (await pg.isHidden('[data-pane="account"]')) throw new Error('Account tab not shown');
  }, { apiStub: b => b.action === 'places' ? { ok: true, email: 'nightly@example.com', admin: false, hasApartmentAccount: true,
      places: [{ kind: 'apartment', id: 'a1', name: 'Apt 51', city: 'Evere', state: 'live', status: 'mandate_pending', access: 'edit' }],
      attention: [{ kind: 'apartment', id: 'a1', name: 'Your apartment account', text: 'Finish the payment setup', to: 'account' }] } : null });
  // "Your places" card actions + Account tab (shou-backend place-actions.js / account-billing.js, 2026-12-21). Every answer stubbed.
  const ACT_PLACES = { ok: true, email: 'owner@example.com', admin: false, hasApartmentAccount: true, attention: [],
    places: [
      { kind: 'hotel', id: 21, name: 'Draft Hotel', city: 'Ghent', status: 'none', state: 'paused', access: 'edit',
        actions: { del: true, close: null, closesOn: null, duplicate: 'product' } },
      { kind: 'hotel', id: 22, name: 'Paying Hotel', city: 'Bruges', status: 'active', state: 'live', access: 'edit', slug: 'paying',
        actions: { del: false, close: 'cancel', closesOn: null, duplicate: 'product' } },
      { kind: 'hotel', id: 23, name: 'Managed Hotel', city: 'Brussels', status: 'active', state: 'live', access: 'edit',
        actions: { del: false, close: 'contact', closesOn: null, duplicate: 'product' } },
      { kind: 'apartment', id: 'a1', name: 'Closing Loft', city: 'Ghent', status: 'canceled', state: 'live', access: 'edit',
        actions: { del: true, close: null, closesOn: '2027-01-15', duplicate: 'product' } }] };
  const ACT_ACCOUNT = { ok: true, email: 'owner@example.com',
    hotels: [{ kind: 'hotel', id: 22, name: 'Paying Hotel', status: 'active', plan: 'Up to 20 rooms', interval: 'month', nextInvoice: '2027-01-15',
      company: { name: 'Paying BV', address: 'Main street 1, 8000 Brugge', vat: 'BE0123456789', email: null, country: 'BE' },
      invoices: [{ id: 5, no: '2026-1001', date: '2026-12-15', gross_cents: 5929, status: 'paid', url: 'https://theshou.com/hotels/invoice?id=5#s=x' }] },
    { kind: 'hotel', id: 23, name: 'Managed Hotel', status: 'active', plan: null, company: null, invoices: { error: true } }],
    apartments: { kind: 'apartment', status: 'canceled', plan: 'Advanced', interval: 'year', closesOn: '2027-01-15', company: null, invoices: [] } };
  const actStub = b => b.action === 'places' ? ACT_PLACES : b.action === 'account' ? ACT_ACCOUNT
    : b.action === 'place_delete' ? { ok: true, deleted: true } : b.action === 'place_close' ? { ok: true, closesOn: '2027-01-15' }
    : b.action === 'place_duplicate' ? { ok: true, kind: b.kind, id: 99, name: 'Draft Hotel (copy)' } : null;
  const cardOf = (kind, id) => `#mine .pl[data-place="${kind}:${id}"]`;
  await page(browser, 'sign-in: delete asks for the typed name, then sends it (stubbed)', '/signin.html', async pg => {
    await signedIn(pg);
    if (!(await pg.$(`${cardOf('hotel', 21)} [data-act="delete"]`))) throw new Error('no Delete on a draft hotel');
    if (await pg.$(`${cardOf('hotel', 22)} [data-act="delete"]`)) throw new Error('Delete offered on a paying hotel');
    await pg.click(`${cardOf('hotel', 21)} [data-act="delete"]`);
    if (!(await pg.isVisible('#cf')) || !/Delete Draft Hotel\?/.test(await pg.textContent('#cfTitle'))) throw new Error('no confirmation box');
    if (!/Invoices are kept/.test(await pg.textContent('#cfText'))) throw new Error('invoices sentence missing');
    if (!(await pg.$('#cfGo[disabled]'))) throw new Error('delete enabled before the name is typed');
    await pg.fill('#cfInput', 'Draft Hote'); if (!(await pg.$('#cfGo[disabled]'))) throw new Error('delete enabled on a wrong name');
    await pg.click('#cfCancel'); if (await pg.isVisible('#cf')) throw new Error('cancel did not close the box');
    if (posted.some(b => b.action === 'place_delete')) throw new Error('delete sent after cancel');
    await pg.click(`${cardOf('hotel', 21)} [data-act="delete"]`);
    await pg.fill('#cfInput', 'draft hotel'); await pg.click('#cfGo'); await pg.waitForTimeout(600);
    const d = posted.filter(b => b.action === 'place_delete').pop();
    if (!d || d.kind !== 'hotel' || String(d.id) !== '21' || d.confirm !== 'draft hotel') throw new Error('delete not sent right');
    if (!/Draft Hotel was deleted/.test(await pg.textContent('#appMsg'))) throw new Error('no "deleted" message');
  }, { apiStub: actStub });
  await page(browser, 'sign-in + apartment dashboard: paid for once = pause, no delete (stubbed)', '/signin.html', async pg => {
    await signedIn(pg);
    if (await pg.$(`${cardOf('apartment', 'p1')} [data-act="delete"]`)) throw new Error('Delete offered on a paid apartment');
    if (!/pause it to take it offline/.test(await pg.textContent(`${cardOf('apartment', 'p1')} [data-keep]`))) throw new Error('not told to pause');
    if (await pg.$(`${cardOf('apartment', 'p2')} [data-keep]`)) throw new Error('told to pause a paused one');
    const sw = await pg.evaluate(() => document.documentElement.scrollWidth);
    if (sw > 400) throw new Error('overflow at phone width ' + sw);
    await pg.goto(pg.url().replace('/signin.html', '/apartments/dashboard.html'), { waitUntil: 'domcontentloaded' }); await pg.waitForTimeout(800);
    await pg.evaluate(() => { openDelModal({ id: 'p1', name: 'Paid Loft', slug: 'paid-loft' }); const i = document.getElementById('delInput'); i.value = 'Paid Loft'; i.oninput(); document.getElementById('delGo').click(); });
    await pg.waitForTimeout(500);
    if (!/has invoices.*Unpublish it/.test(await pg.textContent('#delMsg'))) throw new Error('dashboard refusal not shown: ' + await pg.textContent('#delMsg'));
  }, { apiStub: b => b.action === 'delete' ? { _status: 409, code: 'has_invoices', error: 'x' } : b.action === 'places' ? { ok: true, email: 'owner@example.com', admin: false, attention: [], places: [false, true].map((paused, i) => (
    { kind: 'apartment', id: 'p' + (i + 1), name: 'Paid Loft', city: 'Ghent', state: paused ? 'paused' : 'live', access: 'edit', billing: { pausable: true, state: paused ? 'paused' : 'live', paused, interval: 'month', status: 'active', plan: 'basic' },
      actions: { del: false, keep: true, close: null, duplicate: 'product', why: 'It has invoices, so it can’t be deleted: pause it to take it offline and stop paying.' } })) } : null });
  await page(browser, 'sign-in: close a paying place, "Closes on", "Contact us to close" (stubbed)', '/signin.html', async pg => {
    await signedIn(pg);
    if (!/Closes on 15 January 2027/.test(await pg.textContent(cardOf('apartment', 'a1')))) throw new Error('"Closes on" missing');
    if (await pg.$(`${cardOf('apartment', 'a1')} [data-act="close"]`)) throw new Error('Close offered on a place already closing');
    if (!(await pg.$(`${cardOf('hotel', 23)} a[data-contact-close][href^="mailto:hello@theshou.com"]`))) throw new Error('no "Contact us to close"');
    if (await pg.$(`${cardOf('hotel', 23)} [data-act="close"]`)) throw new Error('Close offered without a self-service path');
    await pg.click(`${cardOf('hotel', 22)} [data-act="close"]`);
    if (!/end of the period you have paid for/.test(await pg.textContent('#cfText')) || !/nothing is refunded/.test(await pg.textContent('#cfText'))) throw new Error('close wording');
    await pg.click('#cfGo'); await pg.waitForTimeout(600);
    const c = posted.filter(b => b.action === 'place_close').pop();
    if (!c || c.kind !== 'hotel' || String(c.id) !== '22') throw new Error('close not sent right');
    if (!/Paying Hotel closes on 15 January 2027/.test(await pg.textContent('#appMsg'))) throw new Error('no "closes on" message');
  }, { apiStub: actStub });
  await page(browser, 'sign-in: duplicate makes an unpublished copy (stubbed)', '/signin.html', async pg => {
    await signedIn(pg);
    await pg.click(`${cardOf('hotel', 21)} [data-act="duplicate"]`);
    if (!/starts unpublished/.test(await pg.textContent('#cfText'))) throw new Error('duplicate wording');
    await pg.click('#cfGo'); await pg.waitForTimeout(600);
    const d = posted.filter(b => b.action === 'place_duplicate').pop();
    if (!d || d.kind !== 'hotel' || String(d.id) !== '21') throw new Error('duplicate not sent right');
    if (!/Copy created: Draft Hotel \(copy\)/.test(await pg.textContent('#appMsg'))) throw new Error('no "copy created" message');
    if (!(await pg.isVisible('#tabs')) || await pg.isVisible('[data-tab="samples"]')) throw new Error('a host sees no Account tab, or sees admin tabs');
  }, { apiStub: actStub });
  // "Add a new place" (shou-backend api/account.js place_add + api/_shared/place-add.js, 2026-12-21). Every answer stubbed: the
  // server reads the link; the page only shows what it answers and opens the new place through `open`.
  const addStub = b => b.action === 'places' ? ACT_PLACES
    : b.action === 'open' ? { _status: 403, error: 'stub refused' }
    : b.action !== 'place_add' ? null
    : /hotel-nightly/.test(b.url || '') ? { ok: true, supported: true, kind: 'hotel', type: 'hotel', needs: ['rooms'],
        draft: { name: 'Nightly Link Hotel', city: 'Ghent', rooms: null, website: 'https://hotel-nightly.example', photo: '', info: { checkin: 'From 15:00' } } }
    : /airbnb/.test(b.url || '') ? { ok: true, created: true, kind: 'apartment', id: 'n31', name: 'Nightly Canal Loft', imported: true }
    : /club-nightly/.test(b.url || '') ? { ok: true, created: true, kind: 'venue', id: 42, name: 'Club Nightly' }
    : /guide-nightly/.test(b.url || '') ? { ok: true, supported: false, kind: 'other', message: "We couldn't tell what kind of place this is. Choose what it is below.", draft: { name: 'Anna Shows You Ghent', city: 'Ghent', venueKind: 'other' } }
    : /bar-nightly/.test(b.url || '') || b.kind === 'venue' ? { ok: true, created: true, kind: 'venue', id: 41, name: b.name || 'Nightly Bar' }
    : b.kind === 'hotel' && b.name && b.city && b.rooms ? { ok: true, created: true, kind: 'hotel', id: 31, name: b.name }
    : b.kind === 'apartment' ? { ok: true, created: true, kind: 'apartment', id: 'n32', name: b.name || 'Apartment' }
    : { _status: 400, error: 'stub: unexpected place_add' };
  const openAdd = async pg => { await signedIn(pg); await pg.click('#addOpen'); if (!(await pg.isVisible('#addPanel'))) throw new Error('add panel not shown'); return posted.length; };
  const since = n => posted.slice(n);
  await page(browser, 'sign-in: add a place from a hotel link — asks what\'s missing, creates, opens (stubbed)', '/signin.html', async pg => {
    const n0 = await openAdd(pg);
    if (!/Booking\.com, Airbnb or Google Maps link/.test(await pg.textContent('label[for="addUrl"]'))) throw new Error('link label');
    await pg.fill('#addUrl', 'https://hotel-nightly.example/'); await pg.click('#addGo'); await pg.waitForTimeout(600);
    if (!(await pg.isVisible('#addHotel'))) throw new Error('no form for the missing rooms');
    if ((await pg.inputValue('#ahName')) !== 'Nightly Link Hotel' || (await pg.inputValue('#ahCity')) !== 'Ghent') throw new Error('draft not pre-filled');
    if (since(n0).some(b => b.action === 'open')) throw new Error('opened before it was created');
    await pg.fill('#ahRooms', '24'); await pg.click('#ahGo'); await pg.waitForTimeout(700);
    const c = since(n0).filter(b => b.action === 'place_add').pop();
    if (!c || c.kind !== 'hotel' || c.rooms !== 24 || c.website !== 'https://hotel-nightly.example' || !c.info || c.url) throw new Error('create not sent with the draft: ' + JSON.stringify(c));
    const o = since(n0).filter(b => b.action === 'open').pop();
    if (!o || o.kind !== 'hotel' || String(o.id) !== '31') throw new Error('new hotel not opened');
    if (!/Nightly Link Hotel was created/.test(await pg.textContent('#addMsg'))) throw new Error('no "created" message');
  }, { apiStub: addStub });
  await page(browser, 'sign-in: add a place from an apartment link — created, opened (stubbed)', '/signin.html', async pg => {
    const n0 = await openAdd(pg);
    await pg.fill('#addUrl', 'https://www.airbnb.com/rooms/123'); await pg.click('#addGo'); await pg.waitForTimeout(700);
    const o = since(n0).filter(b => b.action === 'open').pop();
    if (!o || o.kind !== 'apartment' || o.id !== 'n31') throw new Error('new apartment not opened');
    if (await pg.isVisible('#addHotel')) throw new Error('hotel form shown for an apartment');
  }, { apiStub: addStub });
  await page(browser, 'sign-in: a club link → its tip page; an unclear link → "Any other place" with its name (stubbed)', '/signin.html', async pg => {
    const n0 = await openAdd(pg);
    await pg.fill('#addUrl', 'https://guide-nightly.example/'); await pg.click('#addGo'); await pg.waitForTimeout(600);
    if (!/Choose what it is/.test(await pg.textContent('#addMsg'))) throw new Error('not asked what it is');
    if (since(n0).some(b => b.action === 'open') || await pg.isVisible('#addHotel')) throw new Error('something was opened / asked');
    if (!(await pg.isVisible('[data-add-kind="hotel"]'))) throw new Error('no "No website yet?" choice');
    await pg.click('[data-add-kind="other"]');
    if ((await pg.inputValue('#avName')) !== 'Anna Shows You Ghent' || (await pg.inputValue('#avKind')) !== 'other') throw new Error('the page\'s name is lost');
    if ((await pg.$$eval('#avKind option', o => o.map(x => x.value).join())) !== 'restaurant,cafe,bar,club,salon,spa,other') throw new Error('kinds');
    await pg.fill('#addUrl', 'https://club-nightly.example/'); await pg.click('#addGo'); await pg.waitForTimeout(600);
    const o = since(n0).filter(b => b.action === 'open').pop();
    if (!o || o.kind !== 'venue' || String(o.id) !== '42') throw new Error('club: tip page not opened');
  }, { apiStub: addStub });
  await page(browser, 'sign-in: from /start with a bar\'s link → the panel opens with it; no website → name, then created (stubbed)', '/signin.html?add=' + encodeURIComponent('https://bar-nightly.example/'), async pg => {
    if (/add=/.test(pg.url()) || !/Sign in with your email first/.test(await pg.textContent('#authMsg'))) throw new Error('not told to sign in first');
    const n0 = posted.length; await signedIn(pg);
    if (!(await pg.isVisible('#addPanel')) || (await pg.inputValue('#addUrl')) !== 'https://bar-nightly.example/') throw new Error('panel not pre-filled');
    if (since(n0).some(b => b.action === 'place_add')) throw new Error('created without a tap');
    await pg.click('#addGo'); await pg.waitForTimeout(700);
    const o = since(n0).filter(b => b.action === 'open').pop();
    if (!o || o.kind !== 'venue' || String(o.id) !== '41') throw new Error('tip page not opened');
    await pg.click('[data-add-kind="venue"]'); await pg.click('#avGo'); await pg.waitForTimeout(200);
    if (since(n0).filter(b => b.action === 'place_add').length !== 1) throw new Error('sent without a name');
    await pg.fill('#avName', 'Chez Nightly'); await pg.fill('#avCity', 'Ghent'); await pg.selectOption('#avKind', 'bar'); await pg.click('#avGo'); await pg.waitForTimeout(500);
    const c = since(n0).filter(b => b.action === 'place_add').pop();
    if (c.kind !== 'venue' || c.name !== 'Chez Nightly' || c.city !== 'Ghent' || c.venueKind !== 'bar') throw new Error('sent wrong: ' + JSON.stringify(c));
  }, { apiStub: addStub });
  await page(browser, 'sign-in: no website yet → hotel form, then created (stubbed)', '/signin.html', async pg => {
    const n0 = await openAdd(pg);
    await pg.click('[data-add-kind="hotel"]');
    if (!(await pg.isVisible('#addHotel')) || (await pg.inputValue('#ahName'))) throw new Error('empty hotel form not shown');
    await pg.click('#ahGo'); await pg.waitForTimeout(300);
    if (since(n0).some(b => b.action === 'place_add')) throw new Error('sent without name / city / rooms');
    await pg.fill('#ahName', 'Nightly New Hotel'); await pg.fill('#ahCity', 'Bruges'); await pg.fill('#ahRooms', '9');
    await pg.click('#ahGo'); await pg.waitForTimeout(700);
    const c = since(n0).filter(b => b.action === 'place_add').pop();
    if (!c || c.kind !== 'hotel' || c.name !== 'Nightly New Hotel' || c.city !== 'Bruges' || c.rooms !== 9 || c.url) throw new Error('hotel create not sent right');
    if (!since(n0).some(b => b.action === 'open' && b.kind === 'hotel' && String(b.id) === '31')) throw new Error('not opened');
    await pg.click('[data-add-kind="apartment"]');
    if (!(await pg.isVisible('#addApt')) || await pg.isVisible('#addHotel')) throw new Error('apartment form not shown');
    const sw = await pg.evaluate(() => document.documentElement.scrollWidth);
    if (sw > 400) throw new Error('overflow at phone width ' + sw);
  }, { apiStub: addStub });
  await page(browser, 'sign-in: no place yet → "Add a new place" opens the panel (stubbed)', '/signin.html', async pg => {
    await signedIn(pg);
    await pg.click('#empty [data-add-open]');
    if (!(await pg.isVisible('#addPanel'))) throw new Error('panel not opened from the empty state');
  }, { apiStub: b => b.action === 'places' ? { ok: true, email: 'new@example.com', admin: false, places: [], attention: [] } : null });
  // ONE billing account for every place (shou-backend billing-flow.js, 2026-12-21; owner: "a new billing account for all
  // places"): the Account tab = the sign-in + one "Billing — all your places" card (form, Set up payment, invoice preview).
  const BILL_ACCT = { ok: true, email: 'owner@example.com', exists: true, billingOn: true,
    details: { company_name: 'Paying BV', address: 'Main street 1', postal_code: '8000', city: 'Brugge', country: 'BE', vat_number: 'BE0123456789', invoice_email: null, interval: 'month', apt_plan: 'advanced' },
    account: { status: 'none', paymentMethod: false, subscription: false, complete: true, trialEnds: null, nextInvoice: null },
    invoice: { interval: 'month', months: 1, net_cents: 7800, vat: { rate: 21, code: 'be', mention: null }, vat_cents: 1638, gross_cents: 9438, quote: [], billable: true,
      lines: [{ kind: 'hotel', place_id: '22', name: 'Paying Hotel', detail: 'Up to 20 rooms', monthly_cents: 4900, cents: 4900 },
        { kind: 'apartment', place_id: 'a1', name: 'Canal Loft', detail: 'Advanced · apartment 1', plan: 'advanced', monthly_cents: 2900, cents: 2900 }] },
    places: [{ kind: 'hotel', id: '22', name: 'Paying Hotel', onAccount: true, paused: false }, { kind: 'apartment', id: 'a1', name: 'Canal Loft', onAccount: true, paused: false },
      { kind: 'hotel', id: '21', name: 'Quiet Hotel', onAccount: true, state: 'paused', paused: true, billedUntil: '2027-01-15' },
      { kind: 'hotel', id: '31', name: 'New Draft Hotel', onAccount: false, state: 'draft', paused: false }],
    invoices: [{ date: '2026-12-21', number: 'INV-2026-0001', kind: 'subscription', period: { start: '2026-12-21', end: '2027-01-21' }, gross_cents: 9438, vat_rate: 21, pdf: 'https://www.mollie.com/invoices/nightly.pdf', state: 'issued' },
      { date: '2026-11-21', number: 'INV-2026-0000', kind: 'subscription', period: { start: '2026-11-21', end: '2026-12-21' }, gross_cents: 9438, vat_rate: 21, pdf: 'https://evil.invalid/x.pdf', state: 'issued' },
      { date: '2026-12-22', number: 'INV-2026-0002', kind: 'credit_note', of: { number: 'INV-2026-0001', date: '2026-12-21' }, gross_cents: -9438, vat_rate: 21, pdf: null, state: 'issued' },
      { date: '2026-10-21', number: null, kind: 'subscription', period: { start: '2026-10-21', end: '2026-11-21' }, gross_cents: 9438, vat_rate: 21, pdf: null, state: 'by_email' },
      { date: '2025-12-21', number: 'INV-2025-0009', kind: 'subscription', period: { start: '2025-12-21', end: '2026-01-21' }, gross_cents: 9438, vat_rate: 21, pdf: null, state: 'issued' }] };
  let PAY_STATUS = 'past_due';
  const billStub = b => b.action === 'places' ? ACT_PLACES : b.action === 'billing_account' ? BILL_ACCT
    : b.action === 'billing_save' ? { ok: true } : b.action === 'billing_setup' ? { _status: 503, error: 'stub: billing is not switched on' }
    : b.action === 'invoices_export' ? { ok: true, filename: 'shou-invoices-' + b.year + '.zip', count: 2, pdfs: 1, zip: 'UEsFBgAAAAAAAAAAAAAAAAAAAAAAAA==' } : null;
  await page(browser, 'sign-in: Account tab — ONE billing card for every place, form + Set up payment + invoice (stubbed)', '/signin.html', async pg => {
    await signedIn(pg);
    if (posted.some(b => b.action === 'billing_account')) throw new Error('billing read before its tab was opened');
    await pg.click('[data-tab="account"]'); await pg.waitForTimeout(700);
    if (!(await pg.isVisible('#account')) || await pg.isVisible('#mine')) throw new Error('account tab not shown');
    if (posted.some(b => b.action === 'account')) throw new Error('the old per-product billing is still read');
    const t = await pg.textContent('#account');
    if (!/owner@example\.com/.test(t)) throw new Error('sign-in email missing');
    const boxes = await pg.$$eval('#account .box h3', hs => hs.map(h => h.textContent.trim()));
    if (boxes.join('|') !== 'Sign-in|Billing — all your places|Next invoice|Invoices') throw new Error('cards: ' + boxes.join('|'));
    // Next invoice card (30 Dec 2026): when + the total incl. VAT.
    if (!/Estimate/.test(await pg.textContent('[data-next-invoice]')) || !/€94\.38/.test(await pg.textContent('[data-next-invoice]'))) throw new Error('next-invoice card');
    // History: newest year first, a status pill, Mollie's PDF only, credit note under its invoice, year chips, the accountant ZIP.
    const invs = await pg.textContent('#account ul[data-invoices]');
    if (!/INV-2026-0001/.test(invs) || !/€94\.38/.test(invs) || !/Sent by email/.test(invs) || !/Paid/.test(invs)) throw new Error('invoices list: ' + invs.replace(/\s+/g, ' ').slice(0, 160));
    if (!/Credit note for INV-2026-0001/.test(invs) || /INV-2025-0009/.test(invs)) throw new Error('credit note / year filter: ' + invs.replace(/\s+/g, ' ').slice(0, 200));
    if ((await pg.getAttribute('#account ul[data-invoices] a', 'href')) !== 'https://www.mollie.com/invoices/nightly.pdf') throw new Error('invoice PDF link');
    if (await pg.$('#account ul[data-invoices] a[href*="evil"]')) throw new Error('a non-Mollie PDF link is shown');
    await pg.click('[data-inv-year="2025"]'); await pg.waitForTimeout(300);
    if (!/INV-2025-0009/.test(await pg.textContent('#account ul[data-invoices]'))) throw new Error('year chip does not filter');
    await pg.click('#invZip'); await pg.waitForTimeout(500);
    const ex = posted.filter(b => b.action === 'invoices_export').pop();
    if (!ex || String(ex.year) !== '2025' || !/2 invoices, 1 PDF/.test(await pg.textContent('#invMsg'))) throw new Error('accountant download not sent right');
    await pg.click('[data-inv-year="2026"]'); await pg.waitForTimeout(300);
    if (/read-only|Edit billing in|one subscription for all your apartments/i.test(t) || await pg.$('#account [data-bill]')) throw new Error('old per-product billing shown');
    if ((await pg.inputValue('#bfCompany')) !== 'Paying BV' || (await pg.inputValue('#bfVat')) !== 'BE0123456789' || (await pg.inputValue('#bfCountry')) !== 'BE') throw new Error('form not filled');
    const inv = await pg.textContent('#account table[data-invoice]');
    if (!/Paying Hotel/.test(inv) || !/Canal Loft/.test(inv) || !/€94\.38/.test(inv) || !/Total per month/.test(inv)) throw new Error('invoice preview: ' + inv.replace(/\s+/g, ' ').slice(0, 160));
    if (!/Quiet Hotel\s*Paused · billed until 15 January 2027/.test(inv)) throw new Error('paused place not on the preview');
    if (!/New Draft Hotel\s*Draft — not billed/.test(inv)) throw new Error('draft not listed as "not billed"');
    if (!/refunded at once/.test(t)) throw new Error('the €1 check is not explained');
    await pg.fill('#bfCity', 'Bruges'); await pg.click('#account input[name="bfIv"][value="year"]'); await pg.click('#bfSave'); await pg.waitForTimeout(700);
    const sv = posted.filter(b => b.action === 'billing_save').pop();
    if (!sv || sv.city !== 'Bruges' || sv.interval !== 'year' || sv.company_name !== 'Paying BV' || 'apt_plan' in sv) throw new Error('save not sent right: ' + JSON.stringify(sv));
    if (!/Billing details saved/.test(await pg.textContent('#billMsg'))) throw new Error('no "saved" message');
    await pg.click('#bfSetup'); await pg.waitForTimeout(600);
    if (!posted.some(b => b.action === 'billing_setup')) throw new Error('set up payment not sent');
    if (!/billing is not switched on/.test(await pg.textContent('#billMsg'))) throw new Error('setup refusal not shown');
    const sw = await pg.evaluate(() => document.documentElement.scrollWidth);
    if (sw > 400) throw new Error('overflow at phone width ' + sw);
  }, { apiStub: billStub });
  // Shou's 2 % on tips and extras (31 Dec 2026): one list for every place; a restaurant-only account has no subscription parts.
  const FEE_INV = { date: '2027-01-03', number: 'INV-7', kind: 'service_fee', period: { start: '2026-12-01', end: '2026-12-31' }, gross_cents: 121, vat_rate: 21, pdf: null, state: 'issued' };
  const FEES = { ok: true, feePct: 2, month: '2026-12', months: ['2026-12', '2026-11'], places: { hotels: 1, venues: 1, apartments: 0 }, ready: true, reason: null, truncated: false,
    live: { lines: [{ kind: 'venue', place_id: '1', name: 'Bistro <b>x</b>', what: 'tips', currency: 'EUR', count: 3, amount_cents: 6050, fee_cents: 121 }],
      totals: [{ currency: 'EUR', fee_cents: 121, net_cents: 100, vat_cents: 21, vat_rate: 21, mention: null }] },
    test: { lines: [{ kind: 'hotel', place_id: '2', name: 'Paying Hotel', what: 'tips', currency: 'GBP', count: 1, amount_cents: 500, fee_cents: 10 }], totals: [{ currency: 'GBP', fee_cents: 10, net_cents: 8, vat_cents: 2, vat_rate: 21, mention: null }] } };
  await page(browser, 'sign-in: Account tab — service fees on tips and extras, per month (stubbed)', '/signin.html', async pg => {
    await signedIn(pg); await pg.click('[data-tab="account"]'); await pg.waitForSelector('#feeBox:not([hidden])');
    const live = (await pg.textContent('[data-fees="live"]')).replace(/\s+/g, ' ');
    if (!/Bistro <b>x<\/b>/.test(live) || !/3 tips · €60\.50/.test(live) || !/VAT 21%\s*€0\.21/.test(live) || !/Total fee\s*€1\.21/.test(live) || /£/.test(live)) throw new Error('fees: ' + live);
    if (!/£0\.10/.test(await pg.textContent('[data-fees="test"]')) || !/no fee is due/.test(await pg.textContent('#feeBox'))) throw new Error('test payments not kept apart');
    if (!(await pg.$('#bfSetup')) || await pg.$('[data-fee-details]')) throw new Error('billing card changed for a hotel account');
    const inv = (await pg.textContent('#account ul[data-invoices]')).replace(/\s+/g, ' ');
    if (!/Service fees on tips and extras, December 2026/.test(inv) || !/£3\.00/.test(inv)) throw new Error('fee invoice not listed: ' + inv);
    const n0 = posted.length; await pg.selectOption('#feeMonth', '2026-11'); await pg.waitForTimeout(400);
    if (!posted.slice(n0).some(b => b.action === 'service_fees' && b.month === '2026-11')) throw new Error('month not asked');
    const sw = await pg.evaluate(() => document.documentElement.scrollWidth); if (sw > 400) throw new Error('overflow at phone width ' + sw);
  }, { apiStub: b => b.action === 'service_fees' ? FEES : b.action === 'billing_account' ? { ...BILL_ACCT, invoices: [{ date: '2027-01-03', number: null, kind: 'service_fee', period: { start: '2026-12-01', end: '2026-12-31' }, gross_cents: 300, currency: 'GBP', vat_rate: 0, pdf: null, state: 'by_email' }] } : billStub(b) });
  await page(browser, 'sign-in: Account tab — a restaurant only: company details, no subscription (stubbed)', '/signin.html', async pg => {
    await signedIn(pg); await pg.click('[data-tab="account"]'); await pg.waitForSelector('#feeBox:not([hidden])');
    const t = await pg.textContent('#account');
    if (!/no subscription/.test(t) || /Next invoice|Set up payment|Yearly/.test(t) || await pg.$('#bfSetup') || !(await pg.$('#bfCompany'))) throw new Error('subscription parts shown: ' + t.replace(/\s+/g, ' ').slice(0, 200));
    if (!/Service fees on tips and extras, December 2026/.test(await pg.textContent('#account ul[data-invoices]'))) throw new Error('fee invoice not listed');
    if (!/Add your company and VAT details above/.test(await pg.textContent('[data-fee-details]')) || !(await pg.$('[data-fees-none]'))) throw new Error('details not asked');
    await pg.fill('#bfCompany', 'Bistro BV'); await pg.fill('#bfAddress', 'Kade 1'); await pg.fill('#bfCity', 'Gent');
    const n0 = posted.length; await pg.click('#bfSave'); await pg.waitForTimeout(400);
    if ((posted.slice(n0).find(b => b.action === 'billing_save') || {}).company_name !== 'Bistro BV') throw new Error('details not saved');
  }, { apiStub: b => b.action === 'places' ? { ok: true, email: 'chef@example.com', admin: false, attention: [], places: [{ kind: 'venue', id: '1', slug: 'bistro', name: 'Bistro', access: 'manager', state: 'live' }] }
    : b.action === 'billing_account' ? { ...BILL_ACCT, exists: false, account: null, places: [], invoices: [FEE_INV], details: { country: 'BE', interval: 'month' } }
    : b.action === 'service_fees' ? { ...FEES, months: [], places: { hotels: 0, venues: 1, apartments: 0 }, ready: false, reason: 'none', live: { lines: [], totals: [] }, test: { lines: [], totals: [] } }
    : b.action === 'billing_save' ? { ok: true } : null });
  await page(browser, 'sign-in: Account tab — first visit pre-filled, Set up payment only after saving (stubbed)', '/signin.html', async pg => {
    await signedIn(pg); await pg.click('[data-tab="account"]'); await pg.waitForTimeout(700);
    if ((await pg.inputValue('#bfCompany')) !== 'Old Apartments BV') throw new Error('no prefill from the earlier details');
    if (await pg.$('#bfSetup')) throw new Error('Set up payment before the details are saved');
    if (!/from your earlier billing details/.test(await pg.textContent('#account'))) throw new Error('prefill not explained');
    if (!/No invoices yet\./.test(await pg.textContent('#account [data-invoices]'))) throw new Error('no "No invoices yet."');
  }, { apiStub: b => b.action === 'places' ? ACT_PLACES : b.action === 'billing_account'
    ? { ...BILL_ACCT, exists: false, account: null, invoices: [], details: { ...BILL_ACCT.details, company_name: 'Old Apartments BV' } } : null });
  await page(browser, 'sign-in: Account tab — "Switches to yearly on …" + keep monthly (stubbed)', '/signin.html', async pg => {
    await signedIn(pg); await pg.click('[data-tab="account"]'); await pg.waitForTimeout(700);
    if (!/Switches to yearly on 15 January 2027/.test(await pg.textContent('#bfSwitch'))) throw new Error('no "Switches to yearly on"');
    if (!(await pg.isChecked('#account input[name="bfIv"][value="year"]'))) throw new Error('the pending interval is not the chosen one');
    await pg.click('#bfSwitchCancel'); await pg.waitForTimeout(600);
    if (!posted.some(b => b.action === 'billing_switch_cancel')) throw new Error('keep monthly not sent');
  }, { apiStub: b => b.action === 'places' ? ACT_PLACES : b.action === 'billing_switch_cancel' ? { ok: true }
    : b.action === 'billing_account' ? { ...BILL_ACCT, account: { ...BILL_ACCT.account, status: 'active', paymentMethod: true, subscription: true, interval: 'month', nextInterval: 'year', switchOn: '2027-01-15' } } : null });
  // Where the payment emails lead (shou-backend account-payment-emails, 2026-12-30).
  await page(browser, 'sign-in: Account tab — a failed payment: Pay now; a running account: Change payment method (stubbed)', '/signin.html', async pg => {
    await signedIn(pg); await pg.click('[data-tab="account"]'); await pg.waitForTimeout(700);
    if (!/online until 1 January 2099/.test(await pg.textContent('#overdue'))) throw new Error('offline day missing');
    if (!/Pay €94\.38 now/.test(await pg.textContent('#payNow'))) throw new Error('open amount missing on the button');
    if (await pg.$('#bfMethod')) throw new Error('two payment buttons on a past-due account');
    const sw = await pg.evaluate(() => document.documentElement.scrollWidth);
    if (sw > 400) throw new Error('overflow at phone width ' + sw);
    await pg.click('#payNow'); await pg.waitForTimeout(500);
    if (posted.filter(b => b.action === 'billing_setup').some(b => b.update)) throw new Error('Pay now sent as a method change');
    await pg.click('[data-tab="mine"]');
    PAY_STATUS = 'active'; await pg.reload(); await pg.waitForTimeout(700); await pg.click('[data-tab="account"]'); await pg.waitForTimeout(700);
    if (await pg.$('#overdue')) throw new Error('overdue box on a running account');
    await pg.click('#bfMethod'); await pg.waitForTimeout(500);
    if (!posted.some(b => b.action === 'billing_setup' && b.update === true)) throw new Error('method change not sent');
  }, { apiStub: b => b.action === 'billing_account' ? { ...BILL_ACCT, account: { ...BILL_ACCT.account, status: PAY_STATUS, paymentMethod: true, subscription: true, offlineOn: PAY_STATUS === 'past_due' ? '2099-01-01' : null } } : billStub(b) });
  // A plan per apartment (shou-backend apt-plan-per-place, 2026-12-30): the change is explained by the server's dry answer first.
  await page(browser, 'sign-in: Account tab — the plan of one apartment, dry → confirm → sent (stubbed)', '/signin.html', async pg => {
    await signedIn(pg); await pg.click('[data-tab="account"]'); await pg.waitForTimeout(700);
    if (await pg.$('#bfPlan')) throw new Error('one plan for all apartments still offered');
    const sel = '#account table[data-invoice] [data-plan-to]';
    if ((await pg.$$(sel)).length !== 1) throw new Error('exactly the apartment line should have a plan button');
    if (!/Advanced · Change to Basic/.test(await pg.textContent(sel))) throw new Error('plan button wording');
    await pg.click(sel); await pg.waitForTimeout(500);
    const t = await pg.textContent('#cfText');
    if (!/€9\.90 a month \+ VAT/.test(t) || !/keep every tab until then/.test(t) || !/15 January 2027/.test(t)) throw new Error('downgrade wording: ' + t);
    if (await pg.isVisible('#cfPlan')) throw new Error('plan choice shown outside Go live');
    const sw = await pg.evaluate(() => document.documentElement.scrollWidth);
    if (sw > 400) throw new Error('overflow at phone width ' + sw);
    await pg.click('#cfGo'); await pg.waitForTimeout(600);
    const sent = posted.filter(b => b.action === 'place_plan');
    if (!sent.some(b => b.dry) || !sent.some(b => !b.dry && b.plan === 'basic' && b.id === 'a1')) throw new Error('plan change not sent: ' + JSON.stringify(sent));
  }, { apiStub: b => b.action === 'place_plan' ? { ok: true, dry: !!b.dry, plan: b.plan, from: 'advanced', status: 'active', interval: 'month', price_cents: 990, nextInvoice: '2027-01-15', keepsUntil: '2027-01-15', charge: null } : billStub(b) });
  await page(browser, 'sign-in: an apartment goes live with the plan chosen there; its card shows the plan (stubbed)', '/signin.html', async pg => {
    await signedIn(pg);
    if (!/Basic · Change to Advanced/.test(await pg.textContent(`${cardOf('apartment', 'b1')} [data-plan-to]`))) throw new Error('no plan on the live card');
    if (!/Basic from 1 June 2027 · Advanced until then/.test(await pg.textContent(cardOf('apartment', 'b1')))) throw new Error('"Advanced until then" missing');
    await pg.click(`${cardOf('apartment', 'd2')} [data-bill-act="live"]`); await pg.waitForTimeout(500);
    if (!(await pg.isVisible('#cfPlanSel')) || !/€120\.00/.test(await pg.textContent('#cfText'))) throw new Error('plan choice at go live missing');
    await pg.selectOption('#cfPlanSel', 'basic'); await pg.waitForTimeout(500);
    if (!/€60\.00/.test(await pg.textContent('#cfText'))) throw new Error('the charge did not follow the plan');
    await pg.click('#cfGo'); await pg.waitForTimeout(500);
    const l = posted.filter(b => b.action === 'place_live' && !b.dry).pop();
    if (!l || l.id !== 'd2' || l.plan !== 'basic') throw new Error('go live sent without the plan: ' + JSON.stringify(l));
    posted.length = 0;   // the next check asserts that nothing goes live before confirming
  }, { apiStub: b => b.action === 'places' ? { ok: true, email: 'owner@example.com', admin: false, attention: [], places: [
      { kind: 'apartment', id: 'b1', name: 'Basic Loft', city: 'Ghent', state: 'live', access: 'edit', billing: { pausable: true, state: 'live', paused: false, interval: 'year', status: 'active', plan: 'basic', planUntil: '2027-06-01' } },
      { kind: 'apartment', id: 'd2', name: 'Next Loft', city: 'Ghent', state: 'draft', access: 'edit', billing: { pausable: true, state: 'draft', paused: false } }] }
    : b.action === 'place_live' ? { ok: true, live: true, interval: 'year', status: 'active', dry: !!b.dry, charge: { gross_cents: b.plan === 'basic' ? 6000 : 12000, net_cents: 1, vat_rate: 21, days: 100, until: '2027-06-01' } } : null });
  // Draft · Live · Paused per place (step 3): the server says what pausing / resuming means (dry), the box says it, then it is sent.
  const LP_PLACES = { ok: true, email: 'owner@example.com', admin: false, attention: [],
    places: [
      { kind: 'hotel', id: 41, name: 'Yearly Hotel', city: 'Ghent', state: 'live', access: 'edit', billing: { pausable: true, paused: false, interval: 'year', status: 'active' } },
      { kind: 'apartment', id: 'm1', name: 'Monthly Loft', city: 'Ghent', state: 'live', access: 'edit', billing: { pausable: true, paused: false, interval: 'month', status: 'active' } },
      { kind: 'hotel', id: 42, name: 'Resting Hotel', city: 'Bruges', state: 'paused', access: 'edit', billing: { pausable: true, paused: true, billedUntil: '2027-06-01', interval: 'year', status: 'active' } },
      { kind: 'hotel', id: 43, name: 'Co-run Hotel', city: 'Bruges', state: 'live', access: 'edit' },
      { kind: 'hotel', id: 44, name: 'Fresh Hotel', city: 'Ghent', state: 'draft', access: 'edit', billing: { pausable: true, state: 'draft', paused: false } },
      { kind: 'apartment', id: 'd1', name: 'Unset Loft', city: 'Ghent', state: 'draft', access: 'edit', billing: { pausable: true, state: 'draft', paused: false } }] };
  const lpStub = b => b.action === 'places' ? LP_PLACES
    : b.action === 'place_pause' ? (String(b.id) === '41' ? { ok: true, paused: true, billedUntil: '2027-06-01', interval: 'year', status: 'active', dry: !!b.dry }
      : { ok: true, paused: true, billedUntil: '2027-01-15', interval: 'month', status: 'active', dry: !!b.dry })
    : b.action === 'place_live' ? (String(b.id) === 'd1' ? { _status: 409, error: 'Set up payment in the Account tab first: a live place is billed (your free trial starts then).', need: 'billing' }
      : { ok: true, live: true, interval: 'year', status: 'active', dry: !!b.dry, charge: { gross_cents: 6050, net_cents: 5000, vat_rate: 21, days: 162, until: '2027-06-01' } })
    : b.action === 'billing_account' ? BILL_ACCT
    : b.action === 'place_resume' ? { ok: true, live: true, interval: 'year', status: 'active', paidUntil: null, dry: !!b.dry, charge: { gross_cents: 12100, net_cents: 10000, vat_rate: 21, days: 162, until: '2027-06-01' } } : null;
  await page(browser, 'sign-in: Draft · Live · Paused — Go live, yearly vs monthly "billed until", pro-rata (stubbed)', '/signin.html', async pg => {
    await signedIn(pg);
    if (!(await pg.$(`${cardOf('hotel', 41)} [data-bill-act="pause"]`)) || !(await pg.$(`${cardOf('hotel', 42)} [data-bill-act="resume"]`))) throw new Error('Live / Paused switch missing');
    if (await pg.$(`${cardOf('hotel', 43)} [data-bill-act]`)) throw new Error('a switch on a place another account pays for');
    if (!/Paused/.test(await pg.textContent(`${cardOf('hotel', 42)} .state`)) || !/billed until 1 June 2027/.test(await pg.textContent(cardOf('hotel', 42)))) throw new Error('paused card wording');
    await pg.click(`${cardOf('hotel', 41)} [data-bill-act="pause"]`); await pg.waitForTimeout(600);
    const y = await pg.textContent('#cfText');
    if (!/billed until 1 June 2027, the end of your paid year/.test(y) || !/Nothing is refunded/.test(y)) throw new Error('yearly pause wording: ' + y);
    if (posted.some(b => b.action === 'place_pause' && !b.dry)) throw new Error('paused before confirming');
    await pg.click('#cfGo'); await pg.waitForTimeout(600);
    const p = posted.filter(b => b.action === 'place_pause' && !b.dry).pop();
    if (!p || p.kind !== 'hotel' || String(p.id) !== '41') throw new Error('pause not sent right');
    if (!/not available right now/.test(await pg.textContent('#appMsg'))) throw new Error('no "paused" message');
    await pg.click(`${cardOf('apartment', 'm1')} [data-bill-act="pause"]`); await pg.waitForTimeout(600);
    const m = await pg.textContent('#cfText');
    if (!/billed until 15 January 2027 and leaves your invoice from the next month/.test(m)) throw new Error('monthly pause wording: ' + m);
    await pg.click('#cfCancel');
    await pg.click(`${cardOf('hotel', 42)} [data-bill-act="resume"]`); await pg.waitForTimeout(600);
    const r = await pg.textContent('#cfText');
    if (!/rest of your paid year \(162 days, until 1 June 2027\)/.test(r) || !/€121\.00 incl\. VAT once/.test(r)) throw new Error('resume wording: ' + r);
    if (!/Pay and go live/.test(await pg.textContent('#cfGo'))) throw new Error('resume button wording');
    await pg.click('#cfCancel');
    // Draft → Go live (a hotel on the account; pro rata on a yearly account mid-year)
    if (!/Draft/.test(await pg.textContent(`${cardOf('hotel', 44)} .state`))) throw new Error('no Draft pill');
    await pg.click(`${cardOf('hotel', 44)} [data-bill-act="live"]`); await pg.waitForTimeout(600);
    const g = await pg.textContent('#cfText');
    if (!/Fresh Hotel goes live now/.test(g) || !/joins your invoice/.test(g) || !/€60\.50 incl\. VAT once/.test(g)) throw new Error('go live wording: ' + g);
    // Only this hotel's own request counts: a late one from the check before (Next Loft) once failed the nightly (30 Dec 2026).
    if (posted.some(b => b.action === 'place_live' && !b.dry && String(b.id) === '44')) throw new Error('live before confirming');
    await pg.click('#cfGo'); await pg.waitForTimeout(600);
    const l = posted.filter(b => b.action === 'place_live' && !b.dry).pop();
    if (!l || l.kind !== 'hotel' || String(l.id) !== '44') throw new Error('go live not sent right');
    if (!/Fresh Hotel is live/.test(await pg.textContent('#appMsg'))) throw new Error('no "is live" message');
    // No payment method yet → the server's answer + the Account tab
    await pg.click(`${cardOf('apartment', 'd1')} [data-bill-act="live"]`); await pg.waitForTimeout(800);
    if (!/Set up payment in the Account tab first/.test(await pg.textContent('#appMsg')) || !(await pg.isVisible('#account'))) throw new Error('need-billing not shown');
  }, { apiStub: lpStub });
  // "Ask for a quote" on the pricing page (24 Dec 2026): the band links to the form, a bad email is refused in the page,
  // a good request posts quote_request (stubbed here) and shows the thank-you.
  await page(browser, 'hotel pricing: ask for a quote (stubbed)', '/hotels/pricing.html', async pg => {
    if (!(await pg.$('.band.q a[href="#quote"]'))) throw new Error('quote band does not link the form');
    await pg.fill('#quoteForm [name=name]', 'Nightly Group'); await pg.fill('#quoteForm [name=email]', 'nope');
    await pg.fill('#quoteForm [name=rooms]', '420');
    await pg.click('#quoteForm button[type=submit]'); await pg.waitForTimeout(300);
    if (!/valid work email/.test(await pg.textContent('#quoteMsg'))) throw new Error('bad email not refused in the page');
    const n = posted.length;
    await pg.fill('#quoteForm [name=email]', 'nightly@example.com'); await pg.fill('#quoteForm [name=hotels]', '6');
    await pg.click('#quoteForm button[type=submit]'); await pg.waitForTimeout(800);
    const sent = posted.slice(n).find(x => x.action === 'quote_request');
    if (!sent || sent.rooms !== '420' || sent.hotels !== '6' || sent.website !== '') throw new Error('quote_request not posted as expected: ' + JSON.stringify(sent));
    if (!/we’ll reply to nightly@example\.com/.test(await pg.textContent('#quoteMsg'))) throw new Error('no thank-you: ' + await pg.textContent('#quoteMsg'));
    if (await pg.$eval('#quoteForm .qhp', e => e.getBoundingClientRect().right > 0)) throw new Error('honeypot on screen');
  }, { apiStub: b => b.action === 'quote_request' ? { ok: true } : null });
  // Terms of service + data processing agreement (30 Dec 2026): both pages render with their sections and link each other;
  // sign-up and sign-in name the DPA.
  await page(browser, 'terms + data processing agreement', '/terms.html', async pg => {
    if ((await pg.$$('main section')).length < 20) throw new Error('terms: sections missing');
    if (!/Free Trial/.test(await pg.textContent('main')) || !(await pg.$('main a[href="/dpa"]'))) throw new Error('terms: no trial section or no DPA link');
    await pg.goto(pg.url().replace('/terms.html', '/dpa.html'), { waitUntil: 'domcontentloaded' });
    if ((await pg.$$('main section')).length < 15 || !/Sub-processors/.test(await pg.textContent('main'))) throw new Error('dpa: sections missing');
    await pg.goto(pg.url().replace('/dpa.html', '/signin.html'), { waitUntil: 'domcontentloaded' });
    if (!(await pg.$('a[href="/dpa"]'))) throw new Error('sign-in does not link the DPA');
  });
  // A long hotel name in the guest page header (30 Dec 2026: "Hotel Amigo, a Rocco Forte hotel" wrapped one word a line):
  // at most two lines beside the language menu, no page overflow.
  // A preview from a Maps link whose hotel site blocks us (30 Dec 2026): Google's photo through our proxy, with its credit.
  await page(browser, 'hotel guest page: Google photo carries its credit (stubbed)', '/hotels/sample.html?slug=try-nightly-credit', async pg => {
    await pg.waitForSelector('.hc-credit', { timeout: 6000 }).catch(() => {});
    const t = await pg.$eval('.hc-credit', e => e.textContent).catch(() => '');
    if (!/^Photo: Ann Lee · Google$/.test(t)) throw new Error('no photo credit: ' + t);
  }, { apiStub: b => b.action === 'public_content' ? { ok: true, hotel: { name: 'Nightly Credit Hotel', city: 'Brussels', lat: 50.85, lng: 4.35,
      branding: { photo: 'http://localhost:' + PORT + '/img/brussels-tonight.jpg', photoCredit: 'Ann Lee · Google', photoGoogle: true }, picks: {} } } : null });
  await page(browser, 'hotel guest page: a long hotel name fits the header (2 lines max)', '/hotels/sample.html', async pg => {
    await pg.setViewportSize({ width: 330, height: 700 });   // the preview frame on theshou.com/start is narrower than a phone
    await pg.evaluate(() => { document.querySelector('.hname').textContent = 'Hotel Amigo, a Rocco Forte hotel'; fitHeader(); });
    const r = await pg.evaluate(() => { const n = document.querySelector('.hname'); const lh = parseFloat(getComputedStyle(n).lineHeight) || 18;
      return { lines: Math.round(n.getBoundingClientRect().height / lh), w: n.getBoundingClientRect().width, sw: document.documentElement.scrollWidth, vw: innerWidth }; });
    if (r.lines > 2) throw new Error(`name on ${r.lines} lines`);
    if (r.w < 120) throw new Error(`name squeezed to ${Math.round(r.w)} px`);
    if (r.sw > r.vw) throw new Error('page overflows sideways');
  });
  await page(browser, 'hotels landing: every link stays on theshou.com', '/hotels.html', async pg => {
    const bad = await pg.$$eval('a[href]', as => as.map(a => a.getAttribute('href')).filter(h => /^https?:\/\/(www\.)?shou\.be(\/|$)/.test(h)));
    if (bad.length) throw new Error('shou.be links: ' + bad.slice(0, 3).join(', '));
  });
  // Calmer, more premium look (step 1, 24 Dec 2026): sample cards with photos, the preview box right after the film,
  // the hotels row + value statements (never quotes / testimonials), line icons instead of emoji.
  await page(browser, 'hotels landing: premium look (sample photos, preview box up, line icons, no fake quotes, no demo logos)', '/hotels.html', async pg => {
    await pg.evaluate(() => document.querySelectorAll('img[loading=lazy]').forEach(i => { i.loading = 'eager'; }));
    await pg.waitForFunction(() => [...document.querySelectorAll('.live-img img')].every(i => i.complete), null, { timeout: 8000 }).catch(() => {});
    const cards = await pg.$$eval('.live a.live-c', as => as.map(a => { const i = a.querySelector('.live-img img'); return { ok: !!i && i.naturalWidth > 0, go: a.textContent }; }));
    if (cards.length !== 2 || cards.some(c => !c.ok)) throw new Error('sample hotel cards: missing photo');
    if (!cards.every(c => /concierge →/.test(c.go))) throw new Error('sample hotel cards: CTA wording');
    const order = await pg.evaluate(() => { const t = document.querySelector('#try'), w = document.querySelector('#why-h'); return !!(t && w && (t.compareDocumentPosition(w) & Node.DOCUMENT_POSITION_FOLLOWING)); });
    if (!order) throw new Error('#try is not before "What your guests get"');
    // No customer logos / names (owner, 24 Dec 2026: the four hotels were demos).
    if (await pg.$('.logos') || /Already guiding guests at/i.test(await pg.textContent('body'))) throw new Error('the demo hotels row is back');
    if ((await pg.$$('.values .value')).length !== 3) throw new Error('value statements missing');
    if (await pg.$('[aria-labelledby="val-h"] blockquote, [itemtype*="Review"]')) throw new Error('a quote in the value statements / Review markup');
    // The owner's hotel testimonials (24 Dec 2026): five, each with a role and "<hotel type>, <city>", no rating markup.
    const said = await pg.$$eval('#said .said-c', fs => fs.map(f => ({ q: (f.querySelector('blockquote') || {}).textContent || '', b: (f.querySelector('figcaption b') || {}).textContent || '', c: (f.querySelector('figcaption') || {}).textContent || '' })));
    if (said.length !== 5 || said.some(x => x.q.length < 40 || !x.b || !/Hotel, [A-Z]/.test(x.c))) throw new Error('testimonials: ' + JSON.stringify(said.map(x => x.c)));
    if (await pg.$('#said [itemprop], script[type="application/ld+json"]:not(:empty)') && /"Review"|aggregateRating/.test(await pg.content())) throw new Error('Review / rating structured data appeared');
    const emoji = await pg.evaluate(() => [...document.querySelectorAll('.chips, .worth, .trust, .ico')].map(e => e.textContent).join(' '));
    if (/\p{Extended_Pictographic}/u.test(emoji)) throw new Error('emoji icons are back: ' + emoji.match(/\p{Extended_Pictographic}/u)[0]);
    // Step 2 (24 Dec 2026): four acts in order, the stay strip with its three photos, one merged "Why Shou" section.
    const acts = await pg.$$eval('p.act', ps => ps.map(p => p.id));
    if (acts.join() !== 'act-guests,act-stay,act-team,act-why') throw new Error('acts: ' + acts.join());
    await pg.waitForFunction(() => [...document.querySelectorAll('.journey img')].every(i => i.complete), null, { timeout: 8000 }).catch(() => {});
    const jr = await pg.$$eval('.journey li img', is => is.map(i => i.naturalWidth > 0 && i.alt.length > 10));
    if (jr.length !== 3 || jr.some(x => !x)) throw new Error('stay strip: photos missing');
    if ((await pg.$$('#stay .j-after .card')).length !== 2) throw new Error('after the stay / book direct cards missing');
    const why = await pg.$('#why-shou');
    if (!why || !(await why.$('table.cmp')) || !(await why.$('ul.worth')) || !(await why.$('ul.chips'))) throw new Error('Why Shou: chips / table / worth not together');
    for (const id of ['#fit-h', '#ba-h', '#gpt-h']) if (await pg.$(id)) throw new Error(id + ' is back (folded into Why Shou)');
  });
  // Testimonials as sliding cards (24 Dec 2026): › moves the rail one card, the dots follow, ‹ is off at the start.
  await page(browser, 'hotels landing: testimonials slide (buttons + dots)', '/hotels.html', async pg => {
    await pg.$eval('#said', e => e.scrollIntoView());
    if ((await pg.$$('#saidRail .said-c')).length !== 5 || (await pg.$$('.said-dots i')).length !== 5) throw new Error('5 cards / 5 dots expected');
    if (!(await pg.$eval('.said-b[data-dir="-1"]', b => b.disabled))) throw new Error('‹ not disabled at the start');
    await pg.click('.said-b[data-dir="1"]'); await pg.waitForTimeout(900);
    const x = await pg.$eval('#saidRail', r => r.scrollLeft);
    if (!(x > 100)) throw new Error('› did not move the rail (' + x + ')');
    if (await pg.$eval('.said-dots i', d => d.classList.contains('on'))) throw new Error('dots did not follow');
    if (await pg.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)) throw new Error('page scrolls sideways');
    return 'moved ' + x + ' px';
  }, { mobile: false });
  await page(browser, 'hotels landing: testimonials on a phone (swipe rail, no page overflow)', '/hotels.html', async pg => {
    const w = await pg.$eval('#saidRail .said-c', c => c.getBoundingClientRect().width);
    if (!(w > 250 && w < 340)) throw new Error('card width ' + w);
  });
  await page(browser, 'hotels landing: stay, team thanks, PMS and one sign-in are described', '/hotels.html', async pg => {
    for (const id of ['#stay', '#plan', '#thanks', '#pms']) if (!(await pg.isVisible(id))) throw new Error(id + ' missing');
    await pg.evaluate(() => document.querySelectorAll('img[loading=lazy]').forEach(i => { i.loading = 'eager'; }));
    await pg.waitForFunction(() => { const i = document.querySelector('#plan img'); return i && i.complete; }, null, { timeout: 8000 }).catch(() => {});
    const t = await pg.textContent('body');
    if (/tips for your team: coming soon/i.test(t)) throw new Error('old "tips coming soon" line is back');
    // "Report a problem" (built 24 Dec 2026) is described, and no city is named that has no page (Munich, until it has one).
    if (!/Something not working\?/.test(t) || !/report a problem in a tap/i.test(t)) throw new Error('"Report a problem" not described');
    if (!/The Hague, Utrecht/.test(t) || /Berlin, Munich, Warsaw, across/.test(t)) throw new Error('city list out of date');
    if (!/Early access/.test(await pg.textContent('#pms'))) throw new Error('Mews not worded as early access');
    // The Mews flow (2026-12-24): three steps, read-only, no automatic message — and no horizontal scroll on a phone.
    if ((await pg.$$('#pms .pms-flow .pms-box')).length !== 3) throw new Error('PMS flow: not three steps');
    const pt = await pg.textContent('#pms');
    if (!/never writes to Mews/.test(pt) || !/No message goes to a guest on its own/.test(pt)) throw new Error('PMS flow wording');
    if (await pg.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)) throw new Error('page scrolls sideways');
    if (!(await pg.$('a[href="/signin"]'))) throw new Error('no link to theshou.com/signin');
    // The example view mirrors the real dashboard's panels and labels (owner, 20 Dec 2026: "make sure it matches the real one").
    const all = await pg.textContent('[aria-labelledby="dash-h"]');
    for (const w of ['How guests use your page', 'page opens', 'questions asked', 'Questions from your guests', 'By language', 'Guest requests', 'Team thanks', 'Hotel system'])
      if (!all.includes(w)) throw new Error('dashboard example: "' + w + '" missing');
    if ((await pg.$$('.dash-more .dash')).length !== 3) throw new Error('dashboard example: requests / thanks / hotel system panels missing');
    // Plan my stay (20 Dec 2026): the section with its screenshot; tips paid on the page are worded as early access.
    const plan = await pg.$('#plan img[src="/img/hotels-planner.jpg"]');
    if (!plan || !(await plan.evaluate(i => i.naturalWidth > 0))) throw new Error('planner screenshot missing');
    const thx = await pg.textContent('#thanks');
    if (!/Tips paid on your page/.test(thx) || !/Early access/.test(thx) || !/2% service fee/.test(thx)) throw new Error('tips paid on the page not described as early access with the 2% fee');
    return 'stay · plan · thanks · pms · signin · dashboard example';
  });
  // Get your badge (shou-backend venue-badge, 2026-12-20): the section on add-your-events finds a venue in the backend's list
  // (STUBBED here: the formats are new, and names are invented) and shows the backend's snippet — a Belgian venue links
  // shou.be/v/<slug>, a venue abroad theshou.com/v/<slug>; a name is shown as text, never as HTML; the badge files are served here.
  await page(browser, 'add-your-events: "Get your badge" (stubbed list + snippet)', '/add-your-events.html', async pg => {
    await need(pg, '#badge #bdgQ', 'badge search box');
    const VENUES = [['nightly-roma-antwerpen', 'Nightly Roma <b>&</b>', 'Antwerpen', 'shoube', 40], ['nightly-koko-london', 'Nightly Koko', 'London', 'theshou', 22]];
    const LANGS = { shoube: ['en', 'fr', 'nl', 'de', 'es', 'it', 'uk'], theshou: ['en', 'fr', 'nl', 'de', 'es', 'it', 'uk', 'pl'] };
    const HOST = { shoube: 'https://shou.be', theshou: 'https://theshou.com' };
    await pg.route('**/api/this-week?format=venue-badges*', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ready: true, langs: LANGS, venues: VENUES }) }));
    await pg.route('**/api/this-week?format=venue-badge&*', r => {
      const u = new URL(r.request().url()), site = u.searchParams.get('site'), slug = u.searchParams.get('slug'), l = u.searchParams.get('lang'), t = u.searchParams.get('theme');
      const url = `${HOST[site]}/v/${slug}${l === 'en' ? '' : '?lang=' + l}`, img = `${HOST[site]}/badge/listed-${l}-${t}.svg`;
      return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, site, slug, url, img, html: `<a href="${url}" title="x"><img src="${img}" alt="Listed on" width="150" height="40" loading="lazy" style="border:0"></a>` }) });
    });
    const out = [];
    for (const [word, site] of [['roma', 'shoube'], ['koko', 'theshou']]) {
      await pg.fill('#bdgQ', word); await pg.waitForTimeout(500);
      const btn = await pg.$('#bdgList button[data-i]');
      if (!btn) throw new Error(`no match for "${word}"`);
      if (await pg.$('#bdgList b')) throw new Error('a venue name was rendered as HTML');
      await btn.click(); await pg.waitForTimeout(500);
      await pg.selectOption('#bdgTheme', 'dark'); await pg.waitForTimeout(500);
      const code = await pg.inputValue('#bdgCode');
      const slug = VENUES.find(v => v[3] === site)[0];
      if (!code.startsWith(`<a href="${HOST[site]}/v/${slug}"`) || !code.includes(`/badge/listed-en-dark.svg`)) throw new Error(`${site} snippet: ${code.slice(0, 120)}`);
      await need(pg, `#bdgPrev a[href^="${HOST[site]}/v/"] img`, 'badge preview');
      const n = await pg.$$eval('#bdgLang option', o => o.length);
      if (n !== LANGS[site].length) throw new Error(`${site}: ${n} languages offered`);
      out.push(`${site} → ${HOST[site]}/v/`);
    }
    // The badge images this site serves (made by shou-backend scripts/venue-badge-svgs.js).
    const files = await pg.evaluate(async () => { const r = await fetch('/badge/listed-en-light.svg'); return r.ok ? (await r.text()).slice(0, 5) : String(r.status); });
    if (files !== '<svg ') throw new Error(`/badge/listed-en-light.svg: ${files}`);
    const have = fs.readdirSync(path.join(ROOT, 'badge')).filter(f => /^listed-[a-z]{2}-(light|dark)\.svg$/.test(f)).length;
    if (have !== 16) throw new Error(`${have} badge files in badge/ (want 16)`);
    return out.join(' · ') + ` · ${have} badge files`;
  });
  // gtm-france (28 Dec 2026): theshou.com/france/hotels + /apartments, English and French (?lang=fr). Prices ONLY from the
  // pricing answers (stubbed: invented amounts), in euros; the EU VAT line only when the answer carries vat.eu; noindex.
  {
    const hp = vat => ({ pricing: { trial_days: 14, year_months: 10, vat_note: 'excl. VAT', quote: { min: 301, label: 'More than 300 rooms' },
      bands: [{ min: 1, max: 20, label: 'Up to 20 rooms', price_cents: 4900, year_cents: 49000 }, { min: 21, max: 60, label: '21–60 rooms', price_cents: 7900, year_cents: 79000 }] }, vat });
    const ap = { trial_days: 14, plans: [{ key: 'basic', label: 'Basic', bands: [{ from: 1, net_cents: 990 }, { from: 3, net_cents: 790 }, { from: 10, net_cents: 650 }] }] };
    const stub = vat => u => /hotel-portal\?pricing=1/.test(u) ? hp(vat) : /apt\?pricing=1/.test(u) ? ap : null;
    const EU = { be: '+ 21% VAT', eu: 'excl. VAT — reverse charge' };
    for (const [kind, sample] of [['hotels', '/hotels/sample-paris'], ['apartments', '/apartments/sample']]) {
      for (const [lang, h1, from, vatw] of [['en', /A local concierge|A digital welcome book/, 'From €', 'reverse charge'], ['fr', /Un concierge local|Un livret d’accueil/, 'À partir de ', 'autoliquidation']]) {
        await page(browser, `FR ${kind} page (${lang}): prices from the answer, EU VAT line, 112, noindex`, `/france/${kind}.html${lang === 'fr' ? '?lang=fr' : ''}`, async pg => {
          if (!await pg.$('meta[name="robots"][content^="noindex"]')) throw new Error('noindex missing');
          if (await pg.getAttribute('link[rel="canonical"]', 'href') !== `https://theshou.com/france/${kind}`) throw new Error('canonical');
          if (!await pg.$(`a[href="${sample}"]`)) throw new Error(`no link to ${sample}`);
          if (!await pg.$('footer a[href="https://discover.theshou.com"]')) throw new Error('footer News link missing');
          if (await pg.evaluate(() => document.documentElement.lang) !== lang) throw new Error('html lang');
          if (!h1.test(await pg.textContent('h1'))) throw new Error(`h1: ${await pg.textContent('h1')}`);
          if (await pg.$('#plansBox[hidden]') || !(await pg.textContent('#plansFrom')).startsWith(from)) throw new Error('prices not filled');
          if (await pg.$('#euVat[hidden]') || !(await pg.textContent('#plansVat')).includes(vatw)) throw new Error('EU VAT line missing');
          if (!/112/.test(await pg.textContent('#local'))) throw new Error('112 missing');
          if (/£/.test(await pg.textContent('#plans'))) throw new Error('a £ price');
          return (await pg.textContent('#plansFrom')).slice(0, 60);
        }, { getStub: stub(EU) });
      }
      await page(browser, `FR ${kind} page: no vat.eu → no EU VAT claim`, `/france/${kind}.html?lang=fr`, async pg => {
        if (!await pg.$('#euVat[hidden]') || /autoliquidation/.test(await pg.textContent('#plansVat'))) throw new Error('an EU VAT claim without vat.eu');
        return 'hidden';
      }, { getStub: stub({ be: '+ 21% VAT' }) });
    }
  }
  // gtm-uk (27 Dec 2026): theshou.com/uk/hotels + /uk/apartments — British English pages for UK managers. Prices come ONLY from
  // the pricing answers (stubbed here: invented amounts), in euros "billed in euros"; the card / "No Belgian VAT" lines appear
  // only when the answer carries vat.uk (the backend's vat_policy switch). Since 28 Dec 2026 (owner): prices in POUNDS at the
  // answer's ECB rate (`fx`, stubbed 0.8 here), "billed in euros"; no rate = euros as before; indexed; linked from /hotels + /apartments.
  const UK_VAT = 'excl. VAT — no Belgian VAT (outside Belgium)';   // the live answer's wording, 27 Dec 2026
  const FX = { currency: 'GBP', rate: 0.8, date: '2026-12-28', source: 'European Central Bank reference rate' };
  const hotelPricing = (vat, fx) => ({ fx, pricing: { trial_days: 14, year_months: 10, vat_note: 'excl. VAT', quote: { label: 'More than 300 rooms' },
    bands: [{ label: 'Up to 20 rooms', price_cents: 4900, year_cents: 49000 }, { label: '21 to 60 rooms', price_cents: 9900, year_cents: 99000 }] }, vat });
  const aptPricing = { currency: 'EUR', trial_days: 14, year_months: 10, plans: [
    { key: 'basic', label: 'Basic', bands: [{ from: 1, to: 2, net_cents: 990 }, { from: 3, to: 9, net_cents: 890 }, { from: 10, to: null, net_cents: 790 }] },
    { key: 'advanced', label: 'Advanced', bands: [{ from: 1, to: 2, net_cents: 1900 }, { from: 10, to: null, net_cents: 1500 }] }] };
  const ukStub = (vat, fx) => u => /hotel-portal\?pricing=1/.test(u) ? hotelPricing(vat, fx) : /apt\?pricing=1/.test(u) ? { ...aptPricing, fx } : null;
  async function ukCommon(pg, sample, pounds) {
    if (await pg.$('meta[name="robots"][content*="noindex"]')) throw new Error('still noindex (indexed since 28 Dec 2026)');
    if (!(await pg.getAttribute('link[rel="canonical"]', 'href') || '').startsWith('https://theshou.com/uk/')) throw new Error('canonical not on theshou.com/uk/');
    if (!await pg.$(`a[href="${sample}"]`)) throw new Error(`no link to ${sample}`);
    if (!await pg.$('footer a[href="https://discover.theshou.com"]')) throw new Error('footer News link missing');
    if (await pg.$('#plansBox[hidden]')) throw new Error('prices not filled from the pricing answer');
    const vatl = await pg.textContent('#plansVat');
    const plans = await pg.textContent('#plans');
    if (pounds ? !(/£/.test(plans) && /billed in euros/.test(vatl) && /European Central Bank rate of 2026-12-28/.test(vatl))
               : (!/billed in euros/.test(vatl) || /£/.test(plans))) throw new Error(`price wording (${pounds ? 'pounds' : 'euros'}): ${vatl}`);
    return vatl;
  }
  for (const [name, url, sample, first, gbp, from] of [['hotels', '/uk/hotels.html', '/hotels/sample-london', '€49', '£39.20', '/hotels.html'], ['apartments', '/uk/apartments.html', '/apartments/sample', '€9.90', '£7.92', '/apartments.html']]) {
    await page(browser, `UK ${name} page: prices in pounds from the answer's rate, UK VAT + card lines, indexed`, url, async pg => {
      const vatl = await ukCommon(pg, sample, true);
      const rows0 = await pg.textContent('#plansRows');
      if (!rows0.includes(gbp) || !rows0.includes('billed ' + first)) throw new Error(`pounds ${gbp} / billed ${first} missing: ${rows0.slice(0, 90)}`);
      const rows = rows0;
      if (await pg.$('#ukVat[hidden]') || await pg.$('#ukCard[hidden]')) throw new Error('UK VAT / card line hidden though the answer has vat.uk');
      if (!(await pg.textContent('#ukVatText')).includes(UK_VAT) || !vatl.includes(UK_VAT)) throw new Error('UK VAT wording missing');
      if (!/999/.test(await pg.textContent('#uk'))) throw new Error('999 missing');
      return rows.replace(/\s+/g, ' ').slice(0, 60);
    }, { getStub: ukStub({ be: '21% Belgian VAT', uk: UK_VAT }, FX) });
    await page(browser, `UK ${name} page: no vat.uk, no rate → euros, no card / VAT claim`, url, async pg => {
      await ukCommon(pg, sample, false);
      if (!(await pg.textContent('#plansRows')).includes(first)) throw new Error(`euro price ${first} missing without a rate`);
      if (!await pg.$('#ukVat[hidden]') || !await pg.$('#ukCard[hidden]')) throw new Error('a UK VAT / card claim shows without vat.uk');
      return 'hidden';
    }, { getStub: ukStub({ be: '21% Belgian VAT' }, null) });
    await page(browser, `${from} links the UK ${name} page`, from, async pg => {
      if (!await pg.$(`a[href="/uk/${name}"]`)) throw new Error(`no link to /uk/${name}`);
      return `/uk/${name}`;
    });
  }
  // gtm-netherlands (28 Dec 2026): theshou.com/netherlands/hotels + /apartments, English and Dutch (?lang=nl). Prices ONLY from the
  // pricing answers (stubbed: invented amounts), in euros; the EU VAT line only when the answer carries vat.eu; noindex.
  {
    const hp = vat => ({ pricing: { trial_days: 14, year_months: 10, vat_note: 'excl. VAT', quote: { min: 301, label: 'More than 300 rooms' },
      bands: [{ min: 1, max: 20, label: 'Up to 20 rooms', price_cents: 4900, year_cents: 49000 }, { min: 21, max: 60, label: '21–60 rooms', price_cents: 7900, year_cents: 79000 }] }, vat });
    const ap = { trial_days: 14, plans: [{ key: 'basic', label: 'Basic', bands: [{ from: 1, net_cents: 990 }, { from: 3, net_cents: 790 }, { from: 10, net_cents: 650 }] }] };
    const stub = vat => u => /hotel-portal\?pricing=1/.test(u) ? hp(vat) : /apt\?pricing=1/.test(u) ? ap : null;
    const EU = { be: '+ 21% VAT', eu: 'excl. VAT — reverse charge' };
    for (const [kind, sample] of [['hotels', '/hotels/sample-amsterdam'], ['apartments', '/apartments/sample']]) {
      for (const [lang, h1, from, vatw] of [['en', /A local concierge|A digital welcome book/, 'From €', 'reverse charge'], ['nl', /Een lokale conciërge|Een digitaal welkomstboek/, 'Vanaf €', 'btw verlegd']]) {
        await page(browser, `NL ${kind} page (${lang}): prices from the answer, EU VAT line, 112, noindex`, `/netherlands/${kind}.html${lang === 'nl' ? '?lang=nl' : ''}`, async pg => {
          if (!await pg.$('meta[name="robots"][content^="noindex"]')) throw new Error('noindex missing');
          if (await pg.getAttribute('link[rel="canonical"]', 'href') !== `https://theshou.com/netherlands/${kind}`) throw new Error('canonical');
          if (!await pg.$(`a[href="${sample}"]`)) throw new Error(`no link to ${sample}`);
          if (!await pg.$('footer a[href="https://discover.theshou.com"]')) throw new Error('footer News link missing');
          if (await pg.evaluate(() => document.documentElement.lang) !== lang) throw new Error('html lang');
          if (!h1.test(await pg.textContent('h1'))) throw new Error(`h1: ${await pg.textContent('h1')}`);
          if (await pg.$('#plansBox[hidden]') || !(await pg.textContent('#plansFrom')).startsWith(from)) throw new Error('prices not filled');
          if (await pg.$('#euVat[hidden]') || !(await pg.textContent('#plansVat')).includes(vatw)) throw new Error('EU VAT line missing');
          if (!/112/.test(await pg.textContent('#local'))) throw new Error('112 missing');
          if (/£/.test(await pg.textContent('#plans'))) throw new Error('a £ price');
          return (await pg.textContent('#plansFrom')).slice(0, 60);
        }, { getStub: stub(EU) });
      }
      await page(browser, `NL ${kind} page: no vat.eu → no EU VAT claim`, `/netherlands/${kind}.html?lang=nl`, async pg => {
        if (!await pg.$('#euVat[hidden]') || /verlegd/.test(await pg.textContent('#plansVat'))) throw new Error('an EU VAT claim without vat.eu');
        return 'hidden';
      }, { getStub: stub({ be: '+ 21% VAT' }) });
    }
  }
  // 16 languages for the service pages (owner, 1 Jan 2027; assets/i18n.js + .github/nightly/i18n/check.js). Every answer stubbed.
  {
    const TR = require('./i18n/check'), MK = require('../marketing/build'), base = `http://localhost:${PORT}`, list = {};
    const LANG_PAGES = [['/signin.html', async pg => { await signedIn(pg); await pg.click('[data-tab="account"]'); }], ['/tips/dashboard.html?s=nightly-fixture', async pg => { await pg.waitForSelector('#tipsCard .ts-kpis'); }], ['/start.html', async () => {}],
      ['/hotels/apply.html', async pg => { await pg.click('#submitBtn'); await pg.evaluate(() => { document.getElementById('doneBox').classList.add('show'); document.querySelectorAll('[hidden]').forEach(e => { e.hidden = false; }); }); }],
      ['/hotels/dashboard.html', async pg => { await pg.waitForSelector('#invBody table'); await pg.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true; })); }],
      ['/apartments/dashboard.html', async pg => { await pg.evaluate(() => localStorage.setItem('apt_sess', JSON.stringify({ token: 'nightly-fixture', owner: { email: 'ana@example.com' } }))); await pg.reload({ waitUntil: 'domcontentloaded' });
        await pg.waitForSelector('.unit'); await pg.waitForTimeout(300); await pg.evaluate(() => { openEditor(lastUnits[0]); setIssFilter('all'); document.querySelectorAll('.u-menu').forEach((m, i) => { m.hidden = i > 0; }); }); await pg.waitForTimeout(250); }]];
    // A host with three apartments (live, draft, live with edits), reports, arrivals, questions, an invoice; the first one filled in.
    const APT_UNIT = (id, name, o) => ({ id, name, slug: 'nightly-' + id, address: 'Nightly street 1', lat: 51.05, lng: 3.72, branding: { theme: 'warm', tone: 'host' }, content: { welcome: { wifi: 'nightly' }, picks: { dinner: [{ n: 'Nightly Bistro', dist: '200 m' }] },
      addons: [{ label: 'Nightly extra', price: '€25', pay: 'online' }], services: [{ label: 'Nightly service', url: 'https://nightly.example' }], videos: [{ title: 'Nightly video', url: 'https://youtu.be/x' }] }, ...o });
    const APT_UNITS = { units: [APT_UNIT('a', 'Nightly Loft', { published: true, dirty: true }), APT_UNIT('b', 'Nightly Flat', { published: false }), APT_UNIT('c', 'Nightly Studio', { published: true })] };
    const aptStub = b => ({
      billing_status: { ok: true, configured: true, account_ok: true, door: 'account', account_url: '/signin#account' }, connect_status: { ok: true, available: true, connected: true, ready: true, testmode: true, org: 'Nightly BV' },
      invoices: { ok: true, invoices: [{ id: 1, invoice_no: 'INV-1', paid_at: '2026-12-28T10:00:00Z', gross_cents: 2900 }] },
      list_issues: { ok: true, issues: ['open', 'in_progress', 'resolved'].map((status, i) => ({ id: i + 1, status, category: ['heating', 'noise', 'other'][i], urgency: i ? 'normal' : 'urgent', description: 'Nightly', guest_name: 'Mia', contact: i ? 'mia@example.com' : '', unit_name: 'Nightly Loft', created_at: '2026-12-28T10:00:00Z' })) },
      prearr_list: { ok: true, items: [{ id: 'p', unit_name: 'Nightly Loft', guest_name: 'Mia', guest_email: 'mia@example.com', guest_lang: 'en', status: 'sent', arrival_date: '2027-01-03', departure_date: '2027-01-05', details: { arrival_time: '15:00', guests: 2 }, feedback: { rating: 4 }, after_status: 'sent', review_clicked_at: 'x' }, { id: 'q', unit_name: 'Nightly Flat', guest_email: 'noah@example.com', guest_lang: 'fr', status: 'scheduled', send_on: '2027-01-08', arrival_date: '2027-01-09' }] },
      questions: { ok: true, units: [{ total: 9, intents: [{ intent: 'wifi', count: 5 }, { intent: 'events', count: 4 }], gaps: [{ intent: 'parking', count: 2 }], langs: [{ lang: 'en', count: 6 }, { lang: 'fr', count: 3 }] }] },
      usage: USAGE }[b.action] || null);
    // A hotel whose every card has something to show (tips, requests, thanks, arrivals, hotel system, questions, invoices).
    const AT = '2026-12-28T10:00:00Z', HD = { thanks: { on: true, tipOnly: true, online: true, teams: { reception: { tipUrl: 'https://tips.example/r' } }, people: [{ name: 'Ana', team: 'reception', photo: 'https://theshou.com/img/hero.jpg' }, { name: 'Mia', team: 'team' }] },
      services: { items: { late_checkout: { on: true, note: '€25' } } }, addons: [{ label: 'Nightly extra', price: '€35' }], info: { wifi: { network: 'Nightly' } }, rooms: [{ name: 'Nightly room' }], webhook: { url: 'https://nightly.example/h', secret: 'nightly' },
      picks: { dinner: [{ n: 'Nightly Bistro' }] }, videos: [{ url: 'https://youtu.be/x' }] };
    const hdStub = bill => b => ({
      me: { ok: true, admin: false, hotel: { id: 1, name: 'Nightly Hotel', city: 'Ghent', portal_slug: 'nightly', website: 'https://nightly.example', contacts: [{ name: 'Ana', email: 'ana@example.com' }], lat: 51.05, lng: 3.72, content: HD, branding: { theme: 'classic', tone: 'host' } },
        info_missing: [{ key: 'parking', label: 'Parking', count: 3 }], legal: { complete: false, country: 'BE' }, billing: { self_signup: true, page_live: false, rooms: 45, plan: 'r60', band_label: '21–60 rooms', year_months: 10, fair_use: 1200, answers_month: 1300, vat_rate: 21, terms: { monthly_cents: 7900 }, ...bill },
        invoices: [{ id: 1, status: 'paid', invoice_no: 'INV-1', paid_at: AT, kind: 'subscription', net_cents: 7900, vat_cents: 1659, gross_cents: 9559 }, { id: 2, status: 'paid', paid_at: AT, kind: 'setup', net_cents: 100, vat_cents: 21, gross_cents: 121 }],
        questions: { total: 9, intents: [{ intent: 'wifi', count: 5, unanswered: 2 }, { intent: 'events', count: 4, unanswered: 0 }], langs: [{ lang: 'en', count: 6 }, { lang: 'fr', count: 3 }] } },
      my_hotels: { ok: true, hotels: [{ id: 1, name: 'Nightly Hotel', city: 'Ghent', current: true, billing_status: 'trialing' }, { id: 2, name: 'Nightly Hotel B', city: 'Bruges', billing_status: 'active' }] },
      requests_list: { ok: true, requests: [{ id: 'a', kind: 'late_checkout', status: 'new', wanted: '14:00', guest_name: 'Mia', contact: 'mia@example.com', room: '12', lang: 'en', created_at: AT }, { id: 'b', kind: 'issue', status: 'confirmed', note: 'Problem: Heating / AC · URGENT\n-', room: '3', created_at: AT }, { id: 'c', kind: 'taxi', status: 'done', created_at: AT }, { id: 'd', kind: 'extras', status: 'declined', created_at: AT }] },
      thanks_summary: { ok: true, summary: { total: 3, taps: 2, months: [{ month: new Date().toISOString().slice(0, 7), total: 2, byTeam: { reception: 2 }, byName: { Ana: 1 }, taps: 2, tapsByTeam: { team: 2 }, tapsByName: {} }, { month: '2026-11', total: 1, byTeam: {}, byName: {} }], latest: [{ team: 'reception', name: 'Ana', at: AT, message: 'Merci' }, { team: 'team', at: AT }] } },
      tips_status: { ok: true, allowed: true, enabled: true, testmode: true, fee: { pct: 2 }, currency: 'EUR', online: true, connection: { org: 'Nightly Hotel BV', ready: true } },
      tips_list: { ok: true, month: '2026-12', months: ['2026-12'], year: { year: '2026', count: 7, tips: 4200, currency: 'EUR' }, summary: { count: 2, tips: 1500, fees: 30, currency: 'EUR', byPerson: [{ team: 'reception', name: 'Ana', count: 2, tips: 1500 }], byTeam: { team: { count: 2, tips: 1500 } } }, statement: { fees: 30, net: 25, vat: 5, rate: 21, testmode: true }, csv: 'a\n' },
      pms_status: { ok: true, enabled: true, connection: { enterprise_name: 'Nightly Hotel' } },
      pms_stays: { ok: true, arrivals: [{ first_name: 'Mia', arrival: '2027-01-03', nights: 2, guests: 1, lang: 'en' }], departures: [] },
      prearr_list: { ok: true, items: [{ id: 'p', guest_name: 'Mia', guest_email: 'mia@example.com', guest_lang: 'en', status: 'sent', arrival_date: '2027-01-03', details: { arrival_time: '15:00', guests: 2, departure: '2027-01-05' }, review_clicked_at: AT }, { id: 'q', guest_email: 'noah@example.com', guest_lang: 'fr', status: 'scheduled', send_on: '2027-01-08', arrival_date: '2027-01-09' }] },
      usage: USAGE }[b.action] || null);
    const HD_DOOR = hdStub({ door: 'account', account_url: '/signin#account' }), HD_TRIAL = hdStub({ status: 'none', trial_days: 14 }), HD_RUN = hdStub({ status: 'trialing', page_live: true, trial_ends_at: AT, interval: 'year', vat_rate: 0, vat_code: 'outside_eu_b2b' });
    let hdNow = HD_DOOR;
    const langGet = u => /\/apt\?mine=1/.test(u) ? APT_UNITS : null;
    const langStub = (b, u) => /hotel-portal/.test(u) ? hdNow(b) : /\/api\/apt$/.test(u) ? aptStub(b) : vdStub(vdMe({}, { online: true }))(b) || (b.action === 'service_fees' ? FEES : billStub(b));
    // The guest pages in the nine languages that load on demand (assets/guest-i18n.js).
    const GC = require('./i18n/guest-check'), TIP_STUB = b => (b.action === 'venue' ? TIPV({ mode: 'guest', shares: null }) : null);
    await page(browser, 'guest languages: every text of the guest pages in nine more languages, word lists, no table left out', '/tips/venue.html', async () => {
      const texts = await GC.texts(browser, base), bad = GC.problems(texts);
      if (bad.length) throw new Error(`${bad.length} problems: ${bad.slice(0, 5).join(' · ')}`);
      return `${texts.length} texts × ${GC.LANGS.length}`;
    }, { apiStub: TIP_STUB });
    for (const part of [0, 1, 2]) await page(browser, `guest languages: ${GC.LANGS.slice(part * 3, part * 3 + 3).join(' ')} — hotel, apartment and tip page on a phone (own words, direction, nothing too wide)`, '/tips/venue.html', async pg => {
      const wrong = [];
      for (const l of GC.LANGS.slice(part * 3, part * 3 + 3)) for (const [url, sel, key] of [['/hotels/sample.html', '[data-i=sub]', 'Thoughtful recommendations, local discoveries and everything you need during your stay.'], ['/apartments/sample.html', '#langSel', null], ['/tips/venue.html', '#tipH', 'Leave a tip']]) {
        await pg.goto(`${base}${url}?lang=${l}`, { waitUntil: 'domcontentloaded' }); await pg.waitForSelector(sel, { state: 'attached', timeout: 15000 });
        await pg.waitForFunction(x => document.documentElement.lang === x, l, { timeout: 15000 }); await pg.waitForTimeout(600);
        if (url === '/hotels/sample.html') {   // the concierge view (its Ask button once stuck out of the screen) and an event's pop-up (once blank right to left)
          await pg.evaluate(() => { setTab(false); evById.zz = { id: 'zz', name: 'Night of Jazz', venue: 'Test Hall', city: 'London', date: '2030-01-05' }; openModal('zz'); }); await pg.waitForTimeout(500);
          const x = await pg.evaluate(() => { const b = document.querySelector('#mvCur .mv-title').getBoundingClientRect(), a = document.getElementById('chatBtn').getBoundingClientRect(); closeModal(); return [b.left, b.right, a.left, a.right].map(Math.round); });
          if (Math.min(...x) < 0 || Math.max(...x) > 376) wrong.push(`${l} hotel: event pop-up / Ask button off the screen ${x}`);
        }
        const r = await pg.evaluate(s => ({ w: document.documentElement.scrollWidth, dir: document.documentElement.dir, v: document.getElementById('langSel').value, n: document.getElementById('langSel').options.length, t: document.querySelector(s).textContent.trim() }), sel);
        const want = key && GC.load(l).texts[key];
        if (r.w > 376) wrong.push(`${l} ${url}: ${r.w}px wide`);
        if (r.v !== l || r.n !== 16 || (r.dir === 'rtl') !== (l === 'ar') || (want && !r.t.includes(want))) wrong.push(`${l} ${url}: ${JSON.stringify(r).slice(0, 160)}`);
      }
      if (wrong.length) throw new Error(wrong.join(' · '));
    }, { apiStub: TIP_STUB });
    await page(browser, 'guest languages: a phone in Polish opens in Polish; a typed question finds its topic; the choice is kept', '/tips/venue.html', async pg => {
      await pg.addInitScript(() => { Object.defineProperty(navigator, 'languages', { get: () => ['pl-PL', 'en'] }); });
      await pg.goto(`${base}/hotels/sample.html`, { waitUntil: 'domcontentloaded' }); await pg.waitForFunction(() => document.documentElement.lang === 'pl', null, { timeout: 15000 });
      const t = await pg.evaluate(() => [qIntent('Jakie jest hasło do wifi?'), qIntent('O której jest śniadanie?'), hasTrouble('Prysznic nie działa'), hasTrouble('Gdzie zjeść kolację?')]);
      if (t.join() !== 'wifi,breakfast,true,false') throw new Error('topics: ' + t.join());
      await pg.selectOption('#langSel', 'ja'); await pg.waitForFunction(() => document.documentElement.lang === 'ja', null, { timeout: 15000 });
      const j = await pg.evaluate(() => [qIntent('Wi-Fiのパスワードは？'), qIntent('朝食は何時からですか')]); if (j.join() !== 'wifi,breakfast') throw new Error('Japanese topics: ' + j.join());
      await pg.reload({ waitUntil: 'domcontentloaded' }); await pg.waitForFunction(() => document.documentElement.lang === 'ja', null, { timeout: 15000 });
    }, { apiStub: TIP_STUB });
    // The sales pages in French, Dutch and German: written by .github/marketing/build.js from the English pages + its dictionaries.
    await page(browser, 'marketing languages: every page complete and up to date', '/hotels/pricing.html', async () => {
      const r = await MK.run(browser), old = Object.keys(r.out).filter(f => { const p = path.join(MK.ROOT, f); return !fs.existsSync(p) || fs.readFileSync(p, 'utf8') !== r.out[f]; });
      if (r.problems.length || old.length) throw new Error(`${r.problems.length} problems: ${r.problems.slice(0, 5).join(' · ')}${old.length ? ` · run node .github/marketing/build.js: ${old.join(', ')}` : ''}`);
      return `${r.used.length} texts, ${Object.keys(r.out).length} pages`;
    });
    for (const l of MK.LANGS) await page(browser, `marketing languages: ${l} on a phone (own address, links stay in the language, prices filled, nothing too wide)`, `/${l}/hotels.html`, async pg => {
      const wrong = [];
      for (const url of Object.keys(MK.PAGES)) {
        await pg.goto(`${base}/${l}${url}.html`, { waitUntil: 'load' }); await pg.waitForTimeout(900);
        const r = await pg.evaluate(() => ({ lang: document.documentElement.lang, w: document.documentElement.scrollWidth, canon: (document.querySelector('link[rel=canonical]') || {}).href, robots: (document.querySelector('meta[name=robots]') || {}).content || '', menu: document.querySelectorAll('[data-langs] a').length,
          hrefs: [...document.querySelectorAll('a[href]')].filter(a => !a.closest('[data-langs]')).map(a => a.getAttribute('href').replace('https://theshou.com', '')), prices: [...document.querySelectorAll('[data-p]')].filter(e => e.getClientRects().length).map(e => e.textContent), all: document.body.innerText, tip: !!document.querySelector('.lgtip') }));
        const bad = (t, x) => wrong.push(`${url}: ${t} ${x == null ? '' : x}`);
        if (r.lang !== l) bad('lang', r.lang);
        if (r.w > 376) bad('too wide', r.w);
        if (r.canon !== `https://theshou.com/${l}${url}`) bad('canonical', r.canon);
        if (/noindex/.test(r.robots) === MK.INDEXED.includes(l)) bad('robots', r.robots);
        if (r.menu !== 3 || r.tip) bad('language menu', r.menu);
        const en = r.hrefs.find(h => Object.keys(MK.PAGES).includes(h.split(/[?#]/)[0])), svc = r.hrefs.find(h => /^\/(start|signin|hotels\/(apply|dashboard)|apartments\/dashboard)(\?|#|$)/.test(h) && !h.includes('lang=' + l));
        if (en) bad('a link to the English page', en); if (svc) bad('a link without the language', svc);
        const pr = r.prices.find(x => /€/.test(x) && !(l === 'nl' ? /€\s\d/ : /\d\s€/).test(x)); if (pr) bad('price', pr);
        if (/undefined|\[object|NaN|\{\w+\}/.test(r.all)) bad('broken text', (r.all.match(/.{20}(undefined|\[object|NaN|\{\w+\})/) || [])[0]);
      }
      if (wrong.length) throw new Error(wrong.slice(0, 8).join(' · '));
    });
    await page(browser, 'marketing languages: the language menu closes (click elsewhere, the language already on, Escape, Back button)', '/hotels.html', async pg => {
      const wrong = [], isOpen = () => pg.evaluate(() => document.querySelector('[data-langs]').open);
      for (const url of ['/hotels.html', '/apartments.html', '/hotels/pricing.html', '/apartments/pricing.html', '/fr/hotels.html']) {
        await pg.goto(base + url, { waitUntil: 'load' });
        for (const [how, go] of [['click elsewhere', () => pg.mouse.click(5, 500)], ['the language already on', () => pg.click('[data-langs] div b')], ['Escape', () => pg.keyboard.press('Escape')]]) {
          await pg.click('[data-langs] summary'); if (!await isOpen()) wrong.push(`${url}: does not open`);
          await go(); if (await isOpen()) wrong.push(`${url}: stays open after ${how}`);
        }
      }
      await pg.evaluate(() => { document.querySelector('[data-langs]').open = true; dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); });
      if (await isOpen()) wrong.push('stays open after Back');
      if (wrong.length) throw new Error(wrong.join(' · '));
    });
    await page(browser, 'marketing languages: a French browser sees one line that the page exists in French, no redirect', '/hotels.html', async pg => {
      await pg.addInitScript(() => Object.defineProperty(navigator, 'language', { get: () => 'fr-BE' })); await pg.reload({ waitUntil: 'load' }); await pg.waitForTimeout(300);
      if (new URL(pg.url()).pathname !== '/hotels.html') throw new Error('redirected: ' + pg.url());
      if (await pg.getAttribute('.lgtip a', 'href') !== '/fr/hotels') throw new Error('no line');
      await pg.click('.lgtip button'); await pg.reload({ waitUntil: 'load' }); await pg.waitForTimeout(300);
      if (await pg.$('.lgtip')) throw new Error('the closed line came back');
    });
    await page(browser, 'languages: every text of the service pages in all 15 translations', '/start.html', async () => {
      for (const d of Object.keys(TR.DICTS)) list[d] = await TR.keys(d, TR.pageTexts(browser, base));
      const bad = Object.keys(list).flatMap(d => TR.LANGS.flatMap(l => TR.problems(d, l, list[d])));
      if (bad.length) throw new Error(`${bad.length} problems: ${bad.slice(0, 5).join(' · ')}`);
      return Object.keys(list).map(d => `${d}: ${list[d].length} texts`).join(', ');
    });
    for (const part of [0, 1, 2]) {
      const langs = TR.LANGS.slice(part * 5, part * 5 + 5);
      await page(browser, `languages: ${langs.join(' ')} — sign-in, tips, hotel and apartment dashboards, start on a phone: translated, nothing too wide (stubbed)`, '/start.html', async pg => {
        const wrong = [];
        for (const l of langs) for (const [url, ready] of LANG_PAGES) {
          await pg.goto(base + url + (url.includes('?') ? '&' : '?') + 'lang=' + l, { waitUntil: 'domcontentloaded' }); await ready(pg); await pg.waitForTimeout(250);
          const r = await pg.evaluate(() => ({ w: document.documentElement.scrollWidth, lang: document.documentElement.lang, dir: document.documentElement.dir, menu: (document.getElementById('langMenu') || {}).value, wait: getComputedStyle(document.body).visibility }));
          if (r.w > 380) wrong.push(`${l} ${url.slice(0, 12)} ${r.w}px wide`);
          if (await pg.evaluate(() => { const b = document.querySelector('#shou-consent .no'); return !!b && b.textContent === 'Decline'; })) wrong.push(`${l} cookie notice in English`);
          if (r.lang !== l || r.menu !== l || r.wait !== 'visible' || (r.dir === 'rtl') !== (l === 'ar')) wrong.push(`${l} ${url.slice(0, 12)} ${JSON.stringify(r)}`);
        }
        if (wrong.length) throw new Error(wrong.join(' · '));
      }, { apiStub: langStub, getStub: langGet, session: true });
    }
    await page(browser, 'languages: no English left outside the translations (made-up language, stubbed)', '/start.html', async pg => {
      await pg.route(/\/i18n\/\w+\.fr\.js/, r => r.fulfill({ contentType: 'text/javascript', body: TR.pseudo(list[r.request().url().match(/(\w+)\.fr\.js/)[1]] || []) }));
      const country = new Intl.DisplayNames(['fr'], { type: 'region' }), lands = new Set(['BE', 'NL', 'FR', 'DE', 'LU', 'GB', 'AT', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'MT', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE'].map(c => country.of(c)));
      const data = /^[A-Z]{2}$|cookies pour|^(Refuser|Accepter|Loft|Cookie consent)$|PDF ↓|^200 m$|^→?\\s*$|^(décembre|novembre)|^· \d+ \S+|X-Shou-Signature|guest_request|^(English|Français)$|^\S+ \d+ \S+$|^https?:|^\S+@\S+$|nightly|Canal Loft|Quiet Hotel|Nightly|Tip & Shou|Ghent|Bruges|Brussels|Ana|Mia|Noah|Sofia|Dining room|Draft Hotel|Paying Hotel|Managed Hotel|Closing Loft|Canal Loft|Quiet Hotel|Bistro|Merci|Noah|Ana|@example\.com|INV-|^PDF$|^\W*\d+ \S+ \d{4}/, left = [];
      for (const [url, ready, hd] of [...LANG_PAGES, [...LANG_PAGES.find(x => x[0] === '/hotels/dashboard.html'), HD_TRIAL], [...LANG_PAGES.find(x => x[0] === '/hotels/dashboard.html'), HD_RUN]]) {
        hdNow = hd || HD_DOOR;
        await pg.goto(base + url + (url.includes('?') ? '&' : '?') + 'lang=fr', { waitUntil: 'domcontentloaded' }); await ready(pg); await pg.waitForTimeout(300);
        left.push(...(await pg.evaluate(TR.leaks)).filter(x => !data.test(x) && !lands.has(x)));
      }
      if (left.length) throw new Error('English: ' + [...new Set(left)].slice(0, 40).join(' · '));
    }, { apiStub: langStub, getStub: langGet, session: true });
    let kept = 'en';
    await page(browser, 'languages: a choice in the menu is kept and goes to the account (stubbed)', '/signin.html', async pg => {
      await signedIn(pg); const n0 = posted.length;
      await Promise.all([pg.waitForNavigation({ waitUntil: 'domcontentloaded' }), pg.selectOption('#langMenu', 'ja')]); await pg.waitForTimeout(500);
      if (await pg.evaluate(() => document.documentElement.lang + localStorage.getItem('shou_lang')) !== 'jaja') throw new Error('not in Japanese after the choice');
      if (!posted.slice(n0).some(b => b.action === 'set_lang' && b.lang === 'ja')) throw new Error('choice not sent to the account');
      await pg.goto(base + '/tips/dashboard.html', { waitUntil: 'domcontentloaded' });
      if (await pg.evaluate(() => document.documentElement.lang) !== 'ja') throw new Error('the tips page forgot the choice');
    }, { apiStub: b => b.action === 'places' ? { ...ACT_PLACES, lang: kept } : b.action === 'set_lang' ? (kept = b.lang, { ok: true }) : null });
    await page(browser, 'languages: a new device opens in the account\'s language (stubbed)', '/signin.html', async pg => {
      await signedIn(pg); await pg.waitForTimeout(1200);
      if (await pg.evaluate(() => document.documentElement.lang) !== 'pl') throw new Error('not in Polish');
      if (posted.filter(b => b.action === 'set_lang' && b.lang !== 'ja').length) throw new Error('the account\'s own language sent back');
    }, { apiStub: b => b.action === 'places' ? { ...ACT_PLACES, lang: 'pl' } : null });
  }
  await browser.close(); srv.close();

  const failed = results.filter(r => !r.ok);
  const out = `### Page render smoke — ${failed.length ? failed.length + ' failed' : 'all passed'}\n\n| | Page | Time | Note |\n|---|---|---|---|\n` +
    results.map(r => `| ${r.ok ? '✅' : '❌'} | ${r.name} | ${r.ms} ms | ${String(r.note).replace(/\|/g, '/')} |`).join('\n') + '\n';
  console.log(out);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, out);
  process.exit(failed.length ? 1 : 0);
})();