# theshou.com

The global home of **Shou** (AI local host for places). Today a static holding page; it will become
the global marketing site (home, channel pages per country, GTM pages), like shou-landing is for shou.be.

This repository is **public**: never commit secrets, strategy, pricing drafts or customer data.
The plan lives in the private repo shou-backend: `docs/theshou-global-plan.md`; tasks are in the
Strybai Build workspace "theshou.com" (pillar build#28).

## Working from Claude Code in the cloud (claude.ai/code)

- **No local memory there.** Project knowledge lives in the CLAUDE.md files of shou-backend, shou-frontend,
  shou-landing and theshou.com, plus shou-backend `docs/project-notes.md` (product state, open follow-ups,
  how-tos) and `docs/theshou-global-plan.md`. Put new durable facts there, not in a session.
- **Pull requests:** the cloud GitHub proxy blocks `gh pr …` / `gh issue …` (GraphQL). Open the PR with the
  session's **Create PR** button, or REST:
  `gh api repos/serpuk/theshou.com/pulls -f title='…' -f head=<branch> -f base=main -f body='…'`.
  Merge (only when the user asks): `gh api -X PUT repos/serpuk/theshou.com/pulls/<n>/merge -f merge_method=merge`.
  Branch deletion and tags are refused by the proxy; leave merged branches.
- **No production access:** no Fly login, no database keys, no Vercel / Supabase dashboards. Write dry-run
  scripts and ask the user to run them; read public data through `https://shou-backend.vercel.app/api/…`.
  Never put a secret in the environment's plain variables (the model can read them).
- **Pages:** shou.be and app.shou.be challenge cloud-server traffic (Vercel Firewall), so checks from the cloud
  may get a 429 challenge; use `shou-backend.vercel.app` URLs or headless Chrome and say when a page could not
  be checked.
- **Strybai Build:** this repo syncs into the workspace "theshou.com": `build#N` starts its task N and
  `closes build#N` in the PR closes it (`build#theshou/N` works too). From shou-backend / shou-frontend /
  shou-landing, which sync into "shou Apartments", always write `build#theshou/N` for these tasks.
  Editing the board itself needs the user's login.

## llms.txt (2026-12-16, LLM / SEO fixes)
- `/llms.txt` is a REWRITE to `shou-backend.vercel.app/api/this-week?format=llms&site=theshou` (shou-backend
  `api/_shared/llms-txt.js`: the old file's text verbatim + a dated "Today" section of live numbers). No static `llms.txt` here
  any more (a static file would win over the rewrite): every "llms.txt here" below now means a line in that backend module.
  The backend's nightly SEO check reads it there. index.html's Organization JSON-LD: logo /apple-touch-icon.png,
  parentOrganization ABSS Analytics, sameAs Instagram + shou.be + discover.theshou.com (the backend's `seo-entity.js` says the same).

## City pages (2026-12-03)
- `/london`, `/london/this-weekend`, `/london/tonight` (same for `/paris`, `/berlin` since 2026-12-08, `/warsaw` since 2026-12-09 and `/the-hague` since 2026-12-13 — Den Haag; `/amsterdam` since 2026-12-18, photos already here; its photos `img/the-hague[-weekend|-tonight].jpg` + `img/cards/` since 2026-12-14) are REWRITES (`vercel.json`) to the backend
  (`shou-backend.vercel.app/api/global-city`): since 2026-12-04 the same page as shou.be's city pages (the backend's
  this-week.js), from the venues' own listings; photos from `img/<city>[-tonight|-weekend].jpg` + `img/cards/` here.
  A city with too few listings answers 404 "coming soon" (noindex). A new city = a row in the backend's
  `api/_shared/global-cities.js` + its three rewrites + its photos + its sitemap lines + llms.txt here.

## Event pages (2026-12-04)
- `/e/:id` is a REWRITE to `shou-backend.vercel.app/api/share?id=:id&site=theshou` (shou.be's own event page, for events
  outside Belgium only; a Belgian event is a 404 here). The city pages' cards link to it; it links back to the city page
  and to this home ("All cities"). Same shape as shou-landing's `/e/:id` rewrite. Merge the backend first.

## City photos (2026-12-04)
- `img/<city>[-tonight|-weekend].jpg` (1200×800, banner + share image) and `img/cards/…` (720×480) for the city
  pages, AI-generated in shou.be's photo style (bright, warm, smiling people at landmarks, no text, no legible venue
  names) by the backend's "Generate city photos (Fly)" workflow. Same file name = every page using it updates.
  The backend shows them only once its `CITIES[city].photos` is true — add the files here first.

## City JSON feeds (2026-12-19, shou-backend city-json-feeds)
- `/<city>.json`, `/<city>/this-weekend.json`, `/<city>/tonight.json` are REWRITES to the backend (`global-city.js ?format=feed`): the
  city window page's own list as JSON for agents (CORS *, noindex; unknown / "coming soon" → 404 JSON). The page's head links it and
  llms.txt (backend) lists it. A new city = these three rewrites too.

## Interest pages (2026-12-04)
- `/<city>/<interest>` (concerts, theatre, exhibitions, cinema, kids, guided-tours, workshops, talks, markets, musicals — the last
  since 2026-12-12, musicals-pages; theatre photo until `img/interest-musicals.jpg` + `img/cards/` are added here) is a
  REWRITE to the backend (`global-city.js ?interest=`): shou.be's interest page for the city. A new interest = the
  backend's `GC.INTERESTS` + this rewrite's list. Thin ones are noindex / 404 "coming soon" and stay out of the sitemap.
- Holiday pages (2026-12-14, holiday-pages-abroad): `/<city>/christmas`, `/new-years-eve`, `/valentines`, `/easter` — ONE
  rewrite for every city (`/:city([a-z-]+)/:interest(christmas|new-years-eve|valentines|easter)`, so a new city needs no edit
  here; an unknown city is the backend's 404 "coming soon"). In season only (shou.be's holiday windows, from ~6 weeks before),
  else 404 "coming soon"; llms.txt names them with that rule. Photos: `img/interest-easter.jpg` (+ cards/) is shou.be's
  (a generic garden egg hunt); Christmas / NYE / Valentine's use the theatre / concerts photos until `img/interest-christmas.jpg`,
  `-nye`, `-valentine` (+ cards/) are made with the backend's photo workflow (option interest-holidays). Merge THIS repo first.
- More interests (2026-12-15, interests-abroad-more): `/<city>/date-night`, `/in-english`, `/outdoor`, `/sports`, `/lgbtq`,
  `/christmas-markets` are in the interest rewrite's list above. No "In English" page in London (its own language: the backend
  answers 404 "coming soon"); Christmas markets only 1 Nov – 6 Jan (else 404). Photos: `img/interest-english.jpg` and
  `img/interest-xmas.jpg` (+ cards/) are copies of shou.be's (a pub comedy night, an invented Christmas market: nothing Belgian);
  date night / outdoor / sports / LGBTQ+ borrow valentine / easter / easter / concerts until the backend's photo workflow
  (option interest-more) makes `img/interest-datenight|outdoor|sports|lgbtq.jpg`. Merge THIS repo first.
- Local holidays + nightlife (2026-12-16, interests-abroad-local): `/<city>/halloween`, `/sinterklaas`, `/carnival` are in the ONE
  holiday rewrite's list; the backend offers them only in their countries (Halloween UK, Sinterklaas NL, Carnival NL + Köln) and in
  season, else 404 "coming soon". `/<city>/nightlife` (club nights) is in the interest rewrite's list. llms.txt names all four (the
  backend's nightly SEO check needs every interest path there). Photos borrow theatre / kids / concerts for now. Merge THIS repo first.

## Add your events (2026-12-06)
- `/add-your-events` (`add-your-events.html`, served by `cleanUrls`) = shou.be's form (shou-landing `add-your-events.html`)
  with theshou.com's brand and URLs, posting to the same backend (`shou-backend.vercel.app/api/add-your-events`, which allows
  the theshou.com origin and tells the owner which site a submission came from). Privacy = theshou.com/privacy (since 2026-12-07). Keep the two forms in step. Linked from the home footer and llms.txt.

## Hotel instant preview (2026-12-18)
- `hotels.html` section `#try` ("See your own guest page in 30 seconds", its own CSS + script inside the section): a link to a hotel
  (own site, Booking.com, Tripadvisor, Google Maps…) → shou-backend `hotel-portal` `try_preview` (CORS for theshou.com on that action
  only) → a 7-day preview guest page on shou.be/hotels/try-… with "Make it yours" (the sign-up, pre-filled). Errors show the backend's
  message + "Sign up instead". Checked nightly by the backend's smoke ("hotel instant preview…": the box is on the page). Merge the
  backend first; until its schema-hotel-previews.sql runs the box answers "not switched on yet".

## News link (2026-12-10)
- The footers of the home, /hotels, /add-your-events and /privacy link "News" → https://discover.theshou.com (Shou's
  Knowledge catalog; posts are drafted in Strybai and published by the owner), and llms.txt has a line for it. Not on the
  city / event pages (those are the backend's). shou.be's home footer links it as "News (theshou.com)".

## Venue pages (2026-12-15)
- `/v/:slug` is a REWRITE to the backend (`this-week.js ?format=venue&site=theshou`): one page per venue abroad (a Belgian venue is a
  404 here; Belgium is shou.be/v/), indexed from 5 upcoming events in 60 days, else noindex. `/sitemap-venues.xml` (+ `-N.xml`) lists the
  indexed ones (robots.txt names it); llms.txt has a line under "Pages". 404 until the backend's `schema-venue-slugs.sql` runs. Merge the backend first.

## All cities hub (2026-12-04)
- `/cities` is a REWRITE to the backend (`this-week.js ?format=place&gtopic=cities`): shou.be's hub layout for the
  theshou.com cities; every "‹ All cities" link on the city and event pages points there.

## Country pages (2026-12-08)
- `/uk`, `/uk/this-week`, `/netherlands`, `/netherlands/this-week` are REWRITES to the backend (`global-city.js
  ?country=<path>[&window=week]`): the country hub (shou.be's /belgium-events hub for the country) and its week page. They
  exist only while the backend's country-coverage says READY (else 404 "coming soon", noindex); the backend lists them in
  the sitemap and the /cities "Countries" row only then. Hub photo: the UK uses London's, the Netherlands `img/netherlands.jpg`
  (+ `img/cards/`). A new country = the backend's `global-countries.js` row (`wired: true`) + its two rewrites + llms.txt
  lines here (the backend's nightly SEO guard checks llms.txt names them). Merge the backend first.
- `/germany`, `/germany/this-week` (2026-12-11, country-germany): the same for Germany; hub photo = Berlin's (`img/berlin.jpg`).
  Until Germany is READY both answer 404 "coming soon".

## Polish pages (2026-12-11)
- Poland's pages also speak Polish at `?lang=pl`: `/warsaw` (+ `/this-weekend`, `/tonight`, `/warsaw/<interest>`) and `/e/<id>` of
  an event in Poland. The rewrites pass the query string through, so nothing changes in `vercel.json`. Every other page keeps the
  7 languages (its `?lang=pl` is the English page). Decided by the backend (`api/_shared/page-langs.js`); llms.txt has a line
  for the Polish pages. A future Polish city page gets Polish by itself (its country is PL). Merge the backend first.

## Sitemaps (2026-12-04)
- `/sitemap.xml`, `/sitemap-events.xml`, `/sitemap-events-N.xml` are REWRITES to the backend
  (`this-week.js ?format=sitemap|sitemap-events&site=theshou`), like shou.be's: pages (home, every city window and
  language) and the events abroad (`/e/<slug>`). The static sitemap.xml file is gone; add a new page in the backend's
  `theshouPageUrls`. robots.txt lists both.

## Hotels + apartments live here (2026-12-20, owner: "all pages should be on theshou.com")
Every page of Shou for hotels and Shou for apartments moved from shou-landing (shou.be) to this repo; shou.be redirects
(301, path + query kept) `/hotels/*` (except the internal sales CRM `/hotels/crm`), `/apartments/*` and `/hosts` here.
- Hotels: `hotels.html` (/hotels, the landing; shou.be's old /hotels/offer → here), `hotels/apply|pricing|dashboard|thanks|invoice|flyer|flyer-sample|sample.html`;
  a guest page = `/hotels/<slug>` → `hotels/sample.html?slug=` (vercel.json rewrite; samples, instant previews, every real hotel).
- Apartments: `apartments.html` (/apartments = the old shou.be/hosts; /hosts and /apartments/offer redirect to it), `apartments/*.html`
  (dashboard, pricing, examples, start, preview, demo-generator, flyer, invoice, billing-test, sample, u = `/apartments/u/<slug>`), `apartments/img|video`.
- Shared: `assets/stay-planner.js|css` (planner of BOTH guest pages), `assets/shou-analytics.js` (Vercel Web Analytics — needs Web Analytics
  switched on for this Vercel project, else it loads nothing), `assets/shou-consent.js` (Meta Pixel, ONLY after Accept, apartment pages),
  `img/` stock photos of the dashboards' theme pickers, `terms.html`, `privacy-guests.html` (the services' privacy notice, from shou.be's;
  `privacy.html` points to it). The hit counter is on the public ones (not dashboards / invoices / flyers).
- X-Frame-Options is SAMEORIGIN (+ CSP frame-ancestors 'self'): the apartment preview and the dashboards frame their own guest pages.
- **Never link a shou.be page from these pages** (Belgian events on the guest pages come from the API, not shou.be links). Email addresses
  (hotels@ / apartments@shou.be) stay. Nightly (`.github/workflows/nightly-pages.yml`, 01:52 UTC): `check-pages.js` (inline scripts, JSON-LD,
  apartments u.html / sample.html drift, no shou.be link on a hotel / apartment page) + `render-smoke.js` (the hotel / apartment checks moved
  from shou-landing: guest pages, dashboards, sign-up, pricing, invoices — reads from production, every write stubbed).
- Sign-ins are per site: a manager signed in on shou.be signs in once more here (the old dashboard URL redirects).

## Rules
- Static HTML, no build step. Vercel project serves the repo root (`vercel.json`: clean URLs,
  www → apex redirect, security headers).
- Same brand as shou.be: violet near-black ground `#0b0810`, pink→orange gradient
  (`#ff3d8b` → `#ff9b3d`), Fraunces (display) + Inter (text), the gradient-bars icon.
- Only claim what is live: city pages for London, Paris, Berlin (2026-12-08), Warsaw (2026-12-09), The Hague (2026-12-13) and Amsterdam (2026-12-18), Belgium on shou.be, the hotel / apartment concierge live in
  Belgium. No prices on the home page, no invented testimonials or customer logos.
- No third-party analytics and no cookies. `privacy.html` (/privacy, 2026-12-07) is theshou.com's own notice: keep it in step with any
  change (tracking, a new form, a new partner).
- **Visitor counter (2026-12-14, traffic-counter):** the home, /hotels and /add-your-events end with a small inline script — an exact
  copy of shou-backend `api/_shared/hit-script.js` `hitScript('theshou.com')` — that posts `{ site, path, ref }` to
  `shou-backend.vercel.app/api/hit` once the page was visible 4 s or the visitor scrolled / tapped (cookieless; the backend keeps
  daily counts per page and referrer host only, 120 days; admin "Traffic"). The backend's city / event / hub pages carry it
  themselves. A new static page: paste the same script before `</body>`. Privacy: "Visitor count" line in privacy.html.

## Hotels page (2026-12-08, draft for the owner)
- `hotels.html` (/hotels): Shou for hotels in English for visitors abroad: plans and sign-up link to shou.be
  (/hotels/pricing, /hotels/apply). Prices (2026-12-17, hotels-page-pricing): the "Plans" section (#plans) and the hero note are
  filled AT LOAD from `shou-backend.vercel.app/api/hotel-portal?pricing=1&site=theshou` (the backend's hotel-pricing.js is the only
  place prices live; its `vat` lines come from vat.js) — never type a price here; without the answer the page keeps "priced by the
  number of rooms". Says only what is live (Belgium; events abroad from theshou.com's listings). Add it to
  the backend's `theshouPageUrls` to list it in the sitemap.
- Sections added 2026-12-17 (hotels-page-revenue, copy only): "Weather-aware" + "Tours and tickets nearby" cards, "Turn questions
  into revenue" (#revenue: the hotel's Extras — guest requests in a tap, the hotel charges its own way, no commission; Viator /
  Tiqets), a "Brochure, hotel app or Shou?" table (.cmp), a trust row (built in Belgium, data in the EU = Supabase Frankfurt, no
  app, no guest accounts, cancel anytime) and one Tip & Shou line ("coming soon" → tipshou.com; tipping is NOT built — never say it
  works). Every claim there must stay true of shou-landing hotels/sample.html + the backend's hotel-portal.js.

## Home page (2026-12-07, owner: events first)
- `index.html`: events-first hero (London / Paris tonight), city cards with photos (`img/cards/<city>.jpg`, Tonight · This
  weekend · This week + interest links), Belgium cards linking shou.be, "Coming next" (countries whose feeds are read), the
  email list, then hotels / apartments and venues. A new city page = a card here too.
- The list form (`#tw-form`: email, optional city, required consent box, honeypot `website`) posts to
  `shou-backend.vercel.app/api/waitlist`; a theshou.com origin is stored in the backend's OWN table `theshou_waitlist`
  (never shou.be's What's New list). Nothing is emailed yet: SPF / DKIM / DMARC for a theshou.com sender first.
- Email from theshou.com needs SPF, DKIM and DMARC first (DNS at Combell, like shou.be).
- Every indexable page: canonical, `<title>` ≤ ~60 characters, meta description ≤ ~160.
- Commit / push / deploy only when the user asks.
  **Nightly build exception (owner, 2026-12-05):** the scheduled task "shou nightly build" may create, push and open
  PRs for `claude/build-*` branches here, as described in shou-backend CLAUDE.md (Workflow) and `docs/BUILD_QUEUE.md`;
  it never merges or pushes to `main`.

- **IndexNow key** (2026-12-05): `/bb87039fa490c35b1942055ca83a6d48.txt` at the root holds the key the backend's ingest uses (shou-backend `api/_shared/indexnow.js`) to tell Bing about new / changed event pages. Don't delete or rename it; if the key changes, change it in all three places.

## Home page live numbers (2026-12-16, home-stats)
- `index.html` reads `shou-backend.vercel.app/api/this-week?format=home-stats` (edge-cached 1 h) and fills: the KPI strip under the
  hero (events this week in every country, countries, city pages, venue pages, average weekend events per city page), each city
  card's counts (`article.city[data-city]` → `.cnt`) and interest chips (only live interest pages), the country cards
  (`#countries-grid`: Belgium is one of the countries, linked to shou.be/belgium-events) and "Coming next" (`#next`). Without the
  answer the page stays as written (the strip is hidden). Brussels, Antwerp and Ghent are city cards linking shou.be's own pages.
