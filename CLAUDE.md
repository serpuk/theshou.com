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
- `/london`, `/london/this-weekend`, `/london/tonight` (same for `/paris`, `/berlin` since 2026-12-08, `/warsaw` since 2026-12-09 and `/the-hague` since 2026-12-13 — Den Haag; `/amsterdam` since 2026-12-18, photos already here; `/utrecht` since 2026-12-23, only `img/utrecht.jpg` + `img/cards/utrecht.jpg` here so far — the backend shows that photo on all three windows (`photos: 'week'`) until `img/utrecht-weekend|-tonight.jpg` + cards/ are added from the photo workflow (option utrecht-city); its photos `img/the-hague[-weekend|-tonight].jpg` + `img/cards/` since 2026-12-14) are REWRITES (`vercel.json`) to the backend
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
  date night, outdoor and LGBTQ+ have their own since 2026-12-25 (`img/interest-datenight|outdoor|lgbtq.jpg` + cards/,
  the photo workflow's option interest-more, owner's picks); sports has its own since 2026-12-26 (park football, owner's pick). Merge THIS repo first.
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

## Sign-up first screen (2026-12-24, build#theshou/83; shou-backend docs/signup-flow-83.md)
- `start.html` (/start, noindex; /hotels "Get started" opens `/start?kind=hotel`): "What do you manage?" Hotel · Holiday apartments ·
  Something else + one link box → backend `try_preview` → the preview in a phone frame (/hotels/sample?slug=) + "Make it mine" (the
  answer's `apply`, which now carries `preview=<slug>`); 422 `not_hotel` routes by its `type`: rental → /apartments/dashboard?import=,
  bar / restaurant / … → "Shou isn't available for … yet" (words mirror backend place-add.js KIND_WORDS).
- `hotels/apply.html` takes `?preview=` (a try-… slug only), shows "Your preview comes with you" and sends it with `signup` (the
  backend starts the hotel with the preview's photo, picks and facts).
- `hotels/dashboard.html`: "Go live in 5 steps" (`#goLive`, `goLiveSteps` / `renderGoLive`: page · theme · billing details · free
  trial = live · QR printed on this device, localStorage `shou_hotel_qr_done:<slug>`) for a self-service hotel until all are done;
  the QR card says the page is private before the trial (`#qrPrivate`). Render checks "start: …", "hotel sign-up: from an instant
  preview…", "hotel dashboard: go-live checklist".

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
  a guest page = `/hotels/<slug>` → `/hotels/sample?slug=` (vercel.json rewrite; samples, instant previews, every real hotel).
  **cleanUrls trap (2026-12-20):** a rewrite destination must be the CLEAN name (`/hotels/sample`, `/apartments/u`), never `….html` —
  that answered 404 for every guest page; and no regex lookahead in a `:param(...)` pattern (also never matched).
- Apartments: `apartments.html` (/apartments = the old shou.be/hosts; /hosts and /apartments/offer redirect to it), `apartments/*.html`
  (dashboard, pricing, examples, start, preview, demo-generator, flyer, invoice, sample, u = `/apartments/u/<slug>`), `apartments/img|video`.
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

## One sign-in for every place (2026-12-20, owner; shou-backend docs/places-account-plan.md)
`signin.html` (/signin, noindex) + shou-backend `api/account.js`: email → single-use link → "Your places" (hotels where the email
is a contact, apartments of its apartment account), each with Open dashboard (the product's own dashboard, already signed in)
and Guest page. Unknown email = an account with "You don't manage a place yet" + Add a hotel / apartments. Admin (Vercel env
`ADMIN_EMAILS` on shou-backend): Samples + a search over every place; a real hotel opens read-only. Session: localStorage
`shou_acct_sess`. The hotels / apartments pages and both dashboards' sign-in boxes link /signin; the old per-product
sign-ins are GONE (2027-01-02, owner: "remove the old ones now"): both dashboards' sign-in box is one "Sign in" link to
`/signin?next=hotel` / `/signin?next=apartments[&unit=]`, which opens that place after signing in (the one hotel; the asked apartment, else the
first, else a new one; several hotels = the list); apartments/start.html asks the account's link. A "Needs attention" payment line opens the
Account tab (`to: 'account'`). Render checks "sign-in: …" in render-smoke.js (all stubbed).
Card actions (2026-12-21): Duplicate · Close (or "Contact us to close") · Delete (typed name in a confirmation box) — shown only
as the backend's `actions` per place says (shou-backend place-actions.js, re-checked server-side); a closing place shows "Closes on
<date>". Account tab (Mine · Account for anyone with a place; the admin tabs stay admin-only): read-only billing per product
(backend `account`), hotel invoices open `/hotels/invoice?id=…#s=<1 h session>` (the page takes `#s=` and drops it from the bar).
"Add a new place" (2026-12-21, Mine tab + the empty state): one link field (website / Booking.com / Airbnb / Google Maps) → backend
`place_add` (shou-backend place-add.js reads it once): a hotel is created (or the page asks for its missing name / city / rooms and
sends the draft back with `kind: 'hotel'`), a rental becomes a draft apartment, anything else (bar, club, salon, restaurant…) shows
the server's "Shou isn't available for … yet" (`message`); "No website yet?" Hotel / Apartment = the same call without a link. A
created place opens through `open`. Render checks "sign-in: add a place …" / "a bar link …" / "no website yet …".
**Paid once = paused, never deleted (2026-12-30; shou-backend paid-places.js):** no Delete on such a card, the reason under its buttons (`[data-keep]`);
the apartment dashboard's delete box shows the backend's 409 `has_invoices` in en / fr / nl.
**Failed payment / new payment method (2026-12-30; shou-backend account-payment-emails, whose emails link here):** a past-due account shows `#overdue`
with "Pay €N now" (`billing_setup` = the open amount); a running one has "Change payment method" (`billing_setup` + `update: true`, €1 refunded).
**A plan per apartment (2026-12-30, owner; shou-backend `place_plan`):** the Account tab has no "Apartment plan" select any more; each live
apartment has its plan button ("Advanced · Change to Basic") on its Mine card and its invoice line (`planChip`, `[data-plan-to]`): dry answer →
confirmation in words (`planText`) → sent. "Go live" of an apartment asks the plan (`#cfPlanSel`). The apartment dashboard marks the tabs
guests don't see from `unit_plans`, and shows only the account card (`acctBillHtml`): its
own trial / plan / billing-details UI and `apartments/billing-test` are gone (2026-12-30; paid invoices stay listed).
One billing account for every place (2026-12-21, shou-backend docs/unified-billing-plan.md steps 2 + 3): the Account tab = the
Sign-in card + ONE "Billing — all your places" card (backend `billing_account`: form pre-filled before the first save, Save →
`billing_save`, Set up payment → `billing_setup` → Mollie (back to /signin#account, which opens the tab), invoice preview, one line
per place). The old per-product billing cards are gone from it (the dashboards keep theirs until step 5). Mine cards: "Live · Pause"
/ "Paused · Make live" where `billing.pausable`; a click asks the server with `dry: true` and the confirmation box words its answer
(yearly "billed until <date>, the end of your paid year", monthly "… from the next month", pro-rata amount to resume). Hotels and
apartments alike are Draft (never billed; "Draft · Go live" → `place_live`, 409 `need: 'billing'` opens the Account tab) · Live ·
Paused; the invoice preview lists drafts as "Draft — not billed". A monthly ↔ yearly change while a subscription runs shows
"Switches to yearly on <date>" + "Keep monthly" (`billing_switch_cancel`). Render checks "sign-in: Account tab — ONE billing card …",
"… first visit pre-filled …", "… Switches to yearly on …", "sign-in: Draft · Live · Paused …".

One place to subscribe (2026-12-27, unified billing step 5; shou-backend billing-door.js): a hotel / apartment with no billing of
its own (`door: 'account'`) shows "One bill for all your places" → /signin#account in its dashboard instead of the trial buttons (hotel:
Subscription card, go-live checklist steps billing + live link the account, Billing details card hidden; apartment: #billing card, the
publish prompt says to start the trial in the account). A place on its own running subscription keeps its card + a "move to one bill"
line (`#moveLine`). Render checks "… one place to subscribe" / "… keeps its card + the move line".

## Hotel + apartment page notes (moved from shou-landing CLAUDE.md, 2026-12-20)
Paths below are now in THIS repo (`hosts.html` = `apartments.html`, `/hosts` = `/apartments`; "verify on shou.be" = verify on theshou.com).

### Map (pages moved from shou-landing)
- `apartments/` — `u.html` (guest guide, `/apartments/u/<slug>`), `sample.html`
  (**byte-for-byte mirror of u.html** on the sample unit — change both identically),
  `dashboard.html` (host editor, draft/publish, billing), `pricing.html`,
  `examples.html`, `flyer.html` (printable guest card), `preview.html`, `start.html`.
- `hotels/` — `sample.html` (guest page for every `/hotels/<slug>`), `dashboard.html`,
  `offer.html`, `pricing.html`, `apply.html`, `flyer.html`.
- `assets/stay-planner.js` + `assets/stay-planner.css` — **"Plan my stay"** (hotel-stay-planner, 2026-12-18): ONE day-by-day
  planner (what's on + forecast + picks, who's travelling, shareable / printable `?view=plan`, 7-language strings in
  `StayPlanner.STR`) moved verbatim out of apartments/u.html; `StayPlanner.create(ctx)` takes the page's unit / picks / extras /
  events / weather and its card / map helpers. The apartments guide (u.html + sample.html: the `SPL` shim where the code was,
  behaviour checked identical before / after) and the hotel guest page (`SPH`: third tab "Plan my stay", the hotel's picks +
  Viator tours in the afternoon, its extras on the arrival / departure day open the request form) load it. Hotel AI day summary
  = backend hotel-portal `plan_summary` (counted in the hotel's AI fair use); a hotel hides the tab with the dashboard switch
  (public_content `planner: false`). Render checks: the "Plan my stay" planner (shared script) on both pages, the
  standalone planner and the dashboard switch; check-pages.js compiles every `assets/*.js`.
- **Apartments in any country** (2026-12-22, shou-backend apartments-any-country): u.html + sample.html read the unit's `country` /
  `tz` (helpers after `var U=null`: `aptAbroad`, `placeParts`, `emgText`, `placeArea`, `placeCurQ`, `curSign`): abroad, "today" /
  "now" are the apartment's own clock, "Report a problem" names the place's emergency number (`PLACE_EMG`, mirror of the backend's
  country.js), map searches without an address use the pin (never "Brussels"), Viator / Tiqets are asked in the country's currency
  and event prices use the event's `cur`. dashboard.html: the emergency example = the apartment's prefix + number (`emgPh`,
  `PLACE_DIAL`). stay-planner.js `planArea` (same rule, both guest pages). A Belgian apartment renders exactly as before. Render
  checks: "apartment guide: a Paris / London apartment renders complete (any country, stubbed)" (fixtures via `getStub`, phone
  clock in Los Angeles) and "apartment dashboard: emergency example follows the apartment's country".
- `assets/shou-analytics.js` — cookieless Vercel Web Analytics + `shouEvent(name, data)`
  (max 2 properties per event). `assets/shou-consent.js` — consent-gated Meta Pixel.
  Analytics before 2026-11-09 is mostly bots (Tencent Cloud "Singapore", 96% Windows desktop);
  judge real traffic by Belgium + referrers. Since 2026-11-09 backend `/e/` event pages don't load it.
  Since 2026-12-14 (traffic-counter) they carry the backend's own cookieless counter instead (shou-backend `api/hit.js`, a
  < 1 kB script in share.js; daily counts per page + referrer host in Redis, admin "Traffic"); privacy.html Section 9 says so.

### Conventions (moved from shou-landing)
- Guest pages speak 16 languages (see "Guest pages in 16 languages"); marketing pages use
  `data-i` keys with `[fr, nl]` dictionaries. Add strings for every language.
- Never hard-code apartment prices: read `GET /api/apt?pricing=1` (with the page's
  `PRICING_FALLBACK`); prices live in the backend's `apt-pricing.js`.
- Hotel prices are room bands (one plan, priced by rooms; 2026-11-24): read `GET /api/hotel-portal?pricing=1`
  (`hotels/pricing.html`, `offer.html`, `dashboard.html`, `crm.html` keep only fallbacks); they live in the backend's
  `hotel-pricing.js`. The old Lite / Pro / Enterprise tiers and "first month free" are gone (14-day trial now).
- **Hotels are self-service (2026-11-24, no human validation):** `hotels/apply.html` is the SIGN-UP form (backend
  `hotel-portal` `signup` → account + sign-in link); the dashboard's Subscription card starts the 14-day free trial
  (monthly or yearly; €1 Bancontact check, refunded), shows trial dates, changes the room count and cancels. A
  self-service hotel's guest page (`sample.html`) shows a neutral "not available" overlay (`showPaused`) until the
  trial runs; its own manager (dashboard session in localStorage) can preview it.
  **Instant previews (2026-12-18, hotel-instant-preview):** theshou.com/hotels' "Paste your hotel's website" box makes a 7-day
  preview hotel (backend hotel-portal `try_preview`, slug `try-…`); `sample.html` shows it like any hotel, with the ribbon
  turned into "Preview of your guest page — disappears on <date> · Make it yours →" (`#pvBar`, from public_content `preview`;
  the link = hotels/apply pre-filled) and, past its 7 days (410), the paused overlay with "This preview has expired" + a link
  to make a new one (`PV_GONE`). Render checks "hotel guest page: instant preview + expired (stubbed)" and "…(410, stubbed)"
  (a fixture's `_status` sets its HTTP status in render-smoke.js).
  **Outside Belgium (2026-12-09, uk-eur-billing):** the backend says `checkout_method` ('creditcard' outside Belgium
  with its `vat_policy` switch on) and the VAT treatment (`vat_code` / `vat.code`): both dashboards then say the €1
  check is paid by card in euros (EUR), and a UK company (country "United Kingdom" in the hotel select, VAT number
  optional) reads "no Belgian VAT (outside Belgium)" — never "reverse charge". Belgium keeps the Bancontact text.
  Render checks: "hotel dashboard: UK company…" and "apartment dashboard: card checkout…".
- Copy features between apartments and hotels **verbatim** and rebind names
  ("port, don't adapt"), so the two pages stay alike.
- The printed guest card only promises features every plan has.

### Concierge QA (moved from shou-landing with .github/qa)
- **Concierge QA** (2026-11-27, `.github/qa/`, Actions → "Concierge QA", by hand only, never nightly): asks the guest
  pages questions in 8 languages and scores them (`score.js`): facts / picks answered without the paid search, events
  in the asked window and ≤ 25 km, reply in the guest's language (a Portuguese question on an English page →
  Portuguese), no prompt leak. Hotel set: `hotels/sample.html` (sample-hotel, facts from `FIXTURE`), 101 questions,
  ~60 searches. Apartment set (`--page=apartment`): `apartments/sample.html` (shou-sample, welcome book from
  `APT_FIXTURE`), 49 questions, ~16 searches. ≈ €0.40–0.65 for both (`x-shou-caller: qa` → `search_src:qa`);
  `--only=info|pick` is free, `--id=<id>` re-asks one question. Fails below 90%. First runs 2026-11-27: hotel 100/100,
  apartment 49/49 after fixing the intent routers (German "auschecken" / "parken", "where can I park", a hotel bakery
  intent, "leave my luggage" ≠ check-out). Add a question when a guest-page intent changes; the pure scoring tests
  run in the nightly static job.
  **Abroad set** (2026-12-08, `--page=hotel-abroad`, theshou plan I6): 32 London / Paris questions in EN + FR (`ABROAD_QUESTIONS`:
  tonight / weekend / week / a weekday, kids, rain, "open now", and 4 `honest` ones where nothing should match), scored by
  `scoreAbroad`: the usual window / 25 km / language checks in the CITY's own day (`localDay`), plus no Belgian event
  (`isBelgianEvent`: country BE, a Belgian city, a shou.be link), the asked country, no "Belgium" / shou.be link in the reply,
  and an honest "nothing listed" for `honest` questions. `ABROAD_HOTELS` = `sample-london` / `sample-paris`
  (owner's picks 2026-12-08: invented "Sample Hotel London" / "Sample Hotel Paris", created by shou-backend
  `seed-sample-hotels-abroad.js --write`); the runner first reads each one's `public_content` and refuses (nothing asked) unless it
  loads with its city's country (~30 paid searches a run).

### Hotel "Book direct next time" (2026-12-17, hotel-book-direct)
- `hotels/dashboard.html` (Before arrival → After the stay): booking link (https), code, note → sent with `save_after` as `bookDirect`;
  "Book-direct link" in the group copy options (`GRP_PARTS` `bookdirect`). `hotels/sample.html`: `#fbBook` in the after-stay form
  ("Loved your stay? Book direct next time" + code + button) and `#bdFoot` small in the footer, only when public_content has
  `bookDirect` (`BOOKD`, `BD_L` 7 languages); new tab, rel noopener. Render checks in render-smoke.js.

- **Concierge answers "book direct next time" (2026-12-22, during-stay-parity part 1):** `hotels/sample.html` ask() answers a
  book-direct question (`BOOKD_KW` / `isBookDirectQ`, verbatim from apartments/u.html) on the page — lead + code + the hotel's own
  link (`bookDirectReply`) — only when public_content has `bookDirect`; never sent to the search. Parity table + next gaps: shou-backend
  `docs/during-stay-parity.md`. Render check "hotel guest page: concierge answers "book direct next time"…".
- **"Report a problem" (2026-12-24, during-stay-parity part 3):** `hotels/sample.html` has the apartment guide's card (`#issCard`, in
  "How can we help you today?") + modal (`#issueModal`: 10 categories, urgent box, the hotel's country's emergency number via
  `PLACE_EMG` / `emgText`, room or name, optional contact) and its chat detection (`hasTrouble` / `guessIssueCat` / `TROUBLE…`, 7
  languages) verbatim; "your host" → reception (`ISS_H`). Sends backend hotel-portal `guest_request` kind `issue`. Only on a real
  hotel's page (`ISS_OK`; not the bare demo, not an instant preview). No AI fallback (the apartment's classify_issue). The dashboard
  inbox shows it as "Problem: <category>" + an URGENT chip (`rqIssue`, a copy of the backend's ISSUE_HEAD_RE). Render checks
  "hotel guest page: "Report a problem"…" and "hotel dashboard: reported problems in the guest requests inbox".

- **Quick fixes from the page review (2026-12-26, owner "go"):** `hotels/sample.html` — weak Google picks are hidden at load
  (`weakPick` / `cleanPicks`: a pick with `gpid` and < 5 reviews, or no photo and < 10; the hotel's own picks always stay; the
  backend's picker skips them for new suggestions too); quick tiles under the ask box (`#qTiles`, `renderQuick`: the hotel's Wi-Fi /
  breakfast / check-out lines open the info card, "Report a problem" its modal; only with ≥ 2 tiles); on phones a shorter hero
  without the repeated hotel name, no inner tab row where the bottom bar shows (`body.has-gnav .tabs`), picks as swipeable rails
  (no "Show all" under 520 px); event cards drop "No description available" (`NO_DESC_RE`) and calm ALL-CAPS titles (`calmCaps`);
  one language flag at every width (plain option labels). Render check "hotel guest page: quick fixes …".

### Hotel "Thank the team" (2026-12-17, hotel-thank-team)
- `hotels/sample.html`: a "Thank the team" card (`#thxCard`) + form (`#thxModal`: team chips, optional first name, ≤ 280
  characters) shown only when public_content has `thanks` (the hotel switched it on); also a link in the after-stay feedback form
  (`#fbThx`). Posts `guest_request` kind `thanks` (backend api/_shared/hotel-thanks.js). 7 languages (`THX_L`, `THX_TEAM`).
  No "tip" wording or amount on the guest page, except "Leave a tip" where the hotel set a tip link (below).
  **Hearts (2026-12-30, owner):** `heart(text, full)` = a line heart in the page's colour before the words: outline = thanks, filled =
  a tip (card, "Leave a tip", "Choose an amount"); never on the Pay button, no emoji, no currency sign.
- `hotels/dashboard.html`: "Team thanks" card (`#thxCard` there): on/off, team names / hide, this month's counts per team / name,
  latest messages (escaped), and one line "Digital tips for your team — coming soon · Join the Tip & Shou list" (tipshou.com).
  Saved with the global Save (`saveThanks` in the chain). Render checks in `.github/nightly/render-smoke.js`.
- **Tips through the hotel's own provider (2026-12-18, step 1):** the dashboard's Team thanks card takes a tip link per team
  (`data-thu`) and up to 30 people (first name, team, own tip link, hide; `thPeopleRender` / `thPeopleRead`), saved in `save_thanks`,
  and shows "Taps on Leave a tip" per team / name. The guest page's thanks form shows person chips for the picked team and
  "Leave a tip" (`#thxTip`, the person's link else the team's, new tab, noopener, the provider's host named in `#thxVia`, `THX_TIP`
  7 languages); a tap posts `guest_request` kind `tip_tap`. Card title "Thank & tip the team" only when a link exists. Shou never
  handles the money; never an amount on the guest page. Render checks: "Leave a tip" + the Team thanks panel.

- **Tips PAID on the page (2026-12-20, owner "go"; backend api/_shared/hotel-tips.js):** when public_content carries
  `thanks.online` (the hotel switched it on, may offer it — test / sample hotels until TIPS_ONLINE=all — and connected Mollie), the
  modal shows amounts (presets + Other) after a team is picked, the breakdown "Tip €5.00 + service fee €0.10 = €5.10" BEFORE paying,
  and "Pay €5.10" → `tip_pay` (team, person, amount — no guest data) → Mollie checkout; back with `?tip=<id>` → `tip_status` → a
  thank-you note. The provider link (step 1) is hidden while online tips are on. Dashboard (Team thanks card, `#tpDash`, only when
  `tips_status.allowed`): Connect Mollie / create an account, "Offer tips paid on my guest page" (content.thanks.online, saved with
  Save), the month's tips per person / team, "Download for payroll (CSV)", Shou's fee statement; TEST MODE badge. Render checks:
  "hotel guest page: tip paid online…", "hotel dashboard: tips paid online…".
## UK pages (2026-12-27 gtm-uk; owner 2026-12-28: pounds + indexed)
- `uk/hotels.html` (/uk/hotels) and `uk/apartments.html` (/uk/apartments), British English. Prices from the backend's pricing answers
  with `&fx=GBP`: shown in POUNDS at the European Central Bank rate the answer carries ("about", the rate's date named; shou-backend
  `api/_shared/fx-rate.js`), each with "billed €X" — billing stays in euros. No rate = the euro prices as before. Indexed (no noindex),
  in the backend's theshou.com sitemap, linked from /hotels (Plans) and /apartments (pricing teaser, en / fr / nl). Render checks
  "UK hotels / apartments page: …" + "/hotels.html links the UK hotels page" (and apartments).

## Rules
- Static HTML, no build step. Vercel project serves the repo root (`vercel.json`: clean URLs,
  www → apex redirect, security headers).
- Same brand as shou.be: violet near-black ground `#0b0810`, pink→orange gradient
  (`#ff3d8b` → `#ff9b3d`), Fraunces (display) + Inter (text), the gradient-bars icon.
- Only claim what is live: city pages for London, Paris, Berlin (2026-12-08), Warsaw (2026-12-09), The Hague (2026-12-13) and Amsterdam (2026-12-18), Belgium on shou.be, the hotel / apartment concierge live in
  Belgium. No prices on the home page, no invented testimonials or customer logos.
- No cookies, and no third-party analytics besides Vercel Web Analytics (owner, 2026-12-27: cookieless, on the home, /hotels,
  /add-your-events, /privacy and 404 via `/_vercel/insights/script.js`; the apartment pages load it through `assets/shou-analytics.js`;
  privacy.html "Visit statistics" names it). `privacy.html` (/privacy, 2026-12-07) is theshou.com's own notice: keep it in step with any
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

## Pick photos chosen by the manager (2027-01-02, owner)
- Both dashboards: a click on a recommendation's photo square opens `/assets/pick-photo.js` (ONE copy): our 3 photos of the category
  (`img/picks/<kind>-<n>.jpg`), "Or paste a link to a photo" (backend `photo_from_link` copies it into our storage) and Remove (its = -1).
  No upload for places nearby (owner). Render checks "… dashboard: pick photo chooser …".

## Tip & Shou venue pages (2026-12-30, tips-venue-page)
- **Every kind of place (2027-01-01, owner: "restaurants, bars, clubs, hair salons, massage centers, etc."):** kinds, their first teams and
  "people first" live in shou-backend tip-venues.js `KIND_INFO`; the dashboard gets `kinds`, `teams` (fitting + in use + own) and `ownTeams`
  (t1 … t8, "+ Add a team", a name is a must) from it; signin.html `#avKind` MIRRORS the kinds (render check). Team names in 7 languages: tips/venue.html
  AND tips/cards.html (a new team = both). `peopleFirst` (salon, spa, other) = names and photos before the teams. /start has "Any other place"
  (`?kind=other|club|salon|spa` → `/signin?add=other`); an unclear link asks what it is and keeps the page's name.
- **Apartments (2027-01-01, owner; backend apt-tips.js):** one setup per HOST. apartments/dashboard.html's Extras panel only opens it (`openTips` → apt.js
  `tips_open` → `/tips/dashboard?s=`); tips/dashboard.html in apartment mode (`isApt()`) hides what the apartments dashboard owns (live, place, delete,
  QR cards) and the shared section adds "Extras paid online" + tips per apartment (`st.extras`, `rep.extras`, `rep.places`). The guide (u.html AND
  sample.html) shows "Leave a tip" only with `unit.tipUrl` → `/tips/venue?apt=<slug>`, which links back to the guide. English dashboard, 7-language guest pages.
- `tips/venue.html` = the guest page of a place, `/tips/<slug>` → `/tips/venue` (vercel.json, CLEAN name), noindex, 16 languages (`L` + guest-i18n.js).
  Three areas: Tip (split mode guest = pick a team / person · fixed = shares shown · suggest = − / + steppers, always 100 %), Review on Google
  (only with a review link), What's on nearby (≤ 6 events, today + 3 days, ≤ 1.6 km, /api/events like the hotel page; never a shou.be link).
- Data: shou-backend `api/tip-venue.js` (venue / tip_pay / tip_status). `splitInt` and `quote` MIRROR the backend's tip-allocation.js / tip-core.js;
  the backend recomputes both. Back from Mollie = `?tip=<id>` (then removed from the URL). `?team=` / `?p=` preselect (QR cards).
- **"Tips and payments" = ONE section for every kind of place (2027-01-01, owner, tips-fees step 3):** `/assets/tips-section.js` (`ShouTips.render(el,
  st, rep, on)`) draws company details → Mollie → guests can tip → tips for the team; hotels/dashboard.html (`renderTips` / `tipsRep`) and
  tips/dashboard.html (`drawTips` / `repView`) only translate their API answer. Change words / steps THERE, never in a page. The switch is saved at
  once (hotel: `tips_online`, which also switches Thank the team on; restaurant: `set_online`), not with the page's Save. render-smoke "tips and
  payments" fails when the two differ. Apartments joined the same day.
- **Shou's 2 % through the account (2026-12-31, tips-fees-account step 1):** /signin's Account tab has a "Service fees on tips and extras" card
  (backend account.js `service_fees`, every place per month, test payments apart); an account with ONLY tip pages shows no plan / payment method /
  next invoice (`tipsOnly`). Hotel, restaurant and apartment dashboards ask for the company + VAT details (`details` from the backend, link
  /signin#account): no real payment before. Tipping-service links: fields only for a hotel that already saved one, no new ones.
  Since 2027-01-01 the monthly fee invoice is in the same Invoices list (kind `service_fee`, "Service fees on tips and extras, <month>", own
  currency when not euros); such invoices alone never bring the subscription parts back for a tips-only account.
- **Dashboard + QR cards + sign-up (2026-12-31, tips-venue-dashboard):** `tips/dashboard.html` (opened from /signin with `?s=` = a 12 h
  session, kept in localStorage `shou_venue_sess`; every save is checked again by the backend): go live / pause, tips by week + payroll CSVs,
  team + photos (agreement tick), how tips are shared (must be exactly 100 %), Mollie, place + Google review link, delete. `tips/cards.html`
  (`?slug=`) = A4 sheets of 4 cards: place / team / person, or one card ×4 when tips are shared; codes drawn by `assets/qr.js` (our own maker;
  after ANY change read codes back with a QR reader, then update the pinned hash in the render check). A draft page opens only in its manager's browser ("Only you
  can see this page"). `/start` "A restaurant or bar" / "Any other place" → `/signin?add=<link>|venue|other` (kept a day in localStorage until signed in) → "Add a new place".
- Render checks "tips dashboard: …", "tip cards: …", "tip page: …" (everything stubbed, no payment). Look and event cards ported from hotels/sample.html.

## Sales pages in French, Dutch, German (2027-01-02, owner; `.github/marketing/build.js`)
- **One page per LANGUAGE, not per country** (owner): /hotels, /hotels/pricing, /apartments, /apartments/pricing = the global English pages and the ONLY source; /fr/…, /nl/…, /de/… are
  WRITTEN by `node .github/marketing/build.js` from them + `.github/marketing/<lang>.json` (English text = the key, HTML of a sentence included). **Never edit fr/ nl/ de/ by hand.** A changed
  English sentence = its three translations + a build in the SAME PR (the nightly "marketing languages: …" fails otherwise; `--check`, `--keys`). In a page's script: `/*t*/'text'` is translated at
  build time, `/*tmap*/[…]` = the backend's sentences; `data-no-i18n`, `data-translated-only`, `data-en-only`. Prices: `Intl` with `document.documentElement.lang`.
- A country page (/uk/…, /france/…, /netherlands/…) only where we really sell with something local (currency, VAT, references).
- New languages are public but `noindex` until a native speaker has read them: then add the language to `INDEXED` and build (noindex goes, hreflang comes on every version).
- An old link with a language (/apartments?lang=fr: the pages switched in the browser until 2 Jan 2027) → that language's page (vercel.json).
- No redirect by country or browser: a language menu, and one closable line on the English page for a French / Dutch / German browser. Links from a translated page carry `?lang=` to
  the service pages (sign-up form `hotels/apply.html` = 16 languages, dictionary `places`).

## Guest pages in 16 languages (2027-01-02, owner; `assets/guest-i18n.js`)
- `hotels/sample.html`, `apartments/u.html` + `sample.html`, `tips/venue.html`, `assets/stay-planner.js` keep their OWN seven languages in their tables
  (en fr nl de es it uk); pt pl ro el tr ar zh ja th come from `assets/i18n/guest.<lang>.js`, loaded only when chosen and laid into the same tables.
  **The English text is the key** (`Open@ML.open` = only in that table). A new or changed English text = its nine translations in the same PR; a NEW table
  must be listed in that page's `GUEST.tables(…)`. Check: `node .github/nightly/i18n/guest-check.js`, render checks "guest languages: …".
- Words guests type (wifi, breakfast, "doesn't work") = the second part of each dictionary (`ask`, `fault`, `broken`, `fine`); `'bar$'` or a trailing space =
  the whole word; zh / ja / th / ar match anywhere.
- Language a page opens in (`GUEST.first`): `?lang=` → the guest's kept choice → the phone's languages → the place's base language → English.
- Arabic: `dir=rtl` + the small style in `GUEST.page`. Arrows in code: `GUEST.go()`, never a typed "→"; scroll / swipe code must allow for right to left.
- Events' own texts stay in the seven languages the backend has (else English). No native speaker has read the nine yet.

## 16 languages for the service pages (2027-01-01, owner; `assets/i18n.js`)
- en, fr, nl, de, es, it, pt, pl, ro, el, tr, uk, ar (right to left), zh, ja, th. Step 1 = signin, start, tips/dashboard, tips/cards + tips-section.js.
  Step 2 (2 Jan 2027) = hotels/dashboard.html (`data-dict="places hotel"`: a dictionary's `base` in check.js = texts it shares, never translated twice).
  Step 3 = apartments/dashboard.html (`data-dict="places apartments"`): its `t('key')` reads `TX` = key → `T('English text')`, one list, no fr / nl tables in the page any
  more; `data-i` / `data-i-ph` / `data-i-title` elements are filled from it (I18N.page() leaves them alone). Two meanings = two English texts (“Unresolved” for a report, not
  “Open”: a base dictionary's word wins). The backend's sentences: `said()` keeps the English in `raw` for code that tests it.
  Next: emails, guest pages; marketing pages (own URL per language). Texts a manager copies for GUESTS (`SH_TX`) keep their own 7
  languages. The dashboard quotes guest-page names (“Plan my stay”, “At the hotel”, “Leave a tip”…): when the guest pages get more languages, use the SAME words
  as in `assets/i18n/hotel.<lang>.js`. Terms, privacy, DPA,
  the admin tabs of /signin and the sales pages stay English.
- **The English text IS the key**: `T('Hello {name}',{name:esc(x)})`, `T.n('{n} tip|{n} tips',n)`, `T.s(server sentence)`, `T.date`, `T.money`, `T.country`;
  static HTML is translated by `I18N.page()` (called before the page's script; `data-no-i18n` = leave alone). Dictionaries: `assets/i18n/places.<lang>.js`.
  **Any new or changed English text = the key + its 15 translations in the SAME PR**; the backend's sentences are listed in `.github/nightly/i18n/server-messages.js`.
  Whole sentences only, never glued pieces; `text-align:start`, `margin-inline-*` (Arabic).
- `node .github/nightly/i18n/check.js` (missing / unused texts, lost {names} or tags, plural forms; `--keys` = the list). Nightly render checks "languages: …": complete,
  every language fits a phone, no English left (a made-up language), the choice is kept on the account (`set_lang`; the latest choice wins on every device).
- Language: `?lang=` → this browser's choice → the browser's language → English. No native speaker has read the translations yet: ask one before promoting a language.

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

## "Listed on Shou" badge (2026-12-20, shou-backend venue-badge)
- `add-your-events.html` has a "Get your badge" section (#badge; the same block as shou.be's — keep the two in step): a venue with
  an INDEXED venue page picks itself (backend `this-week.js ?format=venue-badges`, filtered in the browser) and copies the snippet
  (`?format=venue-badge`) linking its own page — theshou.com/v/<slug> abroad, shou.be/v/<slug> in Belgium. Badge images =
  `badge/listed-<lang>-<light|dark>.svg` here (8 languages incl. pl), generated by shou-backend
  `scripts/venue-badge-svgs.js theshou <this repo>/badge` — never edit them by hand; venue sites hotlink them, so never move them.
  render-smoke "Get your badge".
