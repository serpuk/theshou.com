// Concierge QA — scoring (pure; unit-tested in score.test.js, no network).

// ---- language of a text (stop-word vote; good enough for 1–3 sentences) -------
const SW = {
  en: ['the', 'and', 'you', 'for', 'with', 'this', 'tonight', 'are', 'is', 'of', 'to', 'in', 'here', 'some', 'near', 'your', 'can', 'great', 'enjoy', 'there'],
  fr: ['le', 'la', 'les', 'et', 'vous', 'pour', 'avec', 'ce', 'soir', 'des', 'du', 'une', 'est', 'sont', 'dans', 'votre', 'pouvez', 'aussi', 'qui', 'à'],
  nl: ['de', 'het', 'en', 'je', 'u', 'voor', 'met', 'een', 'van', 'vanavond', 'is', 'zijn', 'in', 'op', 'er', 'kun', 'kunt', 'leuke', 'ook', 'naar'],
  de: ['der', 'die', 'das', 'und', 'sie', 'für', 'mit', 'ein', 'eine', 'heute', 'abend', 'ist', 'sind', 'im', 'auf', 'ihr', 'können', 'auch', 'zum', 'zu'],
  es: ['el', 'la', 'los', 'las', 'y', 'para', 'con', 'una', 'un', 'esta', 'noche', 'es', 'son', 'en', 'del', 'puedes', 'puede', 'también', 'que', 'hay', 'de', 'desde', 'hasta', 'al', 'más', 'muy', 'tu', 'su', 'opciones', 'cerca'],
  it: ['il', 'lo', 'la', 'gli', 'e', 'per', 'con', 'una', 'un', 'stasera', 'è', 'sono', 'nel', 'della', 'del', 'puoi', 'anche', 'che', 'di', 'questa'],
  pt: ['o', 'os', 'as', 'e', 'para', 'com', 'uma', 'um', 'esta', 'noite', 'é', 'são', 'no', 'na', 'do', 'da', 'pode', 'também', 'que', 'há', 'você', 'de', 'em', 'ou', 'a', 'pelo', 'pela', 'perto', 'hoje', 'si', 'bem', 'mais', 'coisas'],
};
// Stop-word votes per language (null for an empty / Cyrillic text). Event and venue names ("Japon en Lumières",
// "L'Horizon de Khéops") carry other languages' words, so a vote is never the whole story: see langMismatch.
function langScores(text) {
  const t = String(text || '').toLowerCase();
  if (!t.trim()) return null;
  const cyr = (t.match(/[а-яіїєґ]/g) || []).length, lat = (t.match(/[a-zà-ÿ]/g) || []).length;
  if (cyr > lat) return { uk: 99 };
  const words = t.replace(/[^a-zà-ÿ'\s-]/g, ' ').split(/\s+/).filter(Boolean);
  const score = {};
  for (const [lang, list] of Object.entries(SW)) {
    const set = new Set(list);
    score[lang] = words.filter(w => set.has(w)).length;
  }
  // Disambiguate close pairs by tell-tale letters / words.
  if (/[ãõçê]/.test(t) || /\b(você|não|também|há)\b/.test(t)) score.pt += 2;
  if (/ñ|¿|¡/.test(t)) score.es += 2;
  if (/ß|ä|ö|ü/.test(t)) score.de += 2;
  if (/\bij\b|\bvan\b/.test(t)) score.nl += 1;
  return score;
}
function detectLang(text) {
  const score = langScores(text);
  if (!score) return null;
  const best = Object.entries(score).sort((a, b) => b[1] - a[1]);
  return best[0][1] >= 2 && best[0][1] > ((best[1] || [])[1] || 0) ? best[0][0] : null;
}
// The text is in ANOTHER language than `lang` only when that one leads `lang` by 2+ votes (a tie or one stray "de"
// from a venue name is not a wrong language; 15 Dec 2026: Spanish / Portuguese replies naming French venues read "nl").
function langMismatch(text, lang) {
  const said = detectLang(text);
  if (!said || said === lang) return null;
  const score = langScores(text);
  return score[said] - (score[lang] || 0) >= 2 ? said : null;
}

// ---- Brussels dates -------------------------------------------------------------
const bxDay = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const addDays = (ymd, n) => { const d = new Date(ymd + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const dow = ymd => new Date(ymd + 'T12:00:00Z').getUTCDay();   // 0 = Sunday
// [from, to] (inclusive YYYY-MM-DD) for a question's window, from `today`.
function windowRange(win, today) {
  const d = dow(today);
  const nextDow = target => addDays(today, (target - d + 7) % 7);
  switch (win) {
    case 'today': return [today, today];
    case 'tomorrow': return [addDays(today, 1), addDays(today, 1)];
    case 'weekend': { if (d === 6) return [today, addDays(today, 1)]; if (d === 0) return [today, today]; const sat = nextDow(6); return [addDays(sat, -1), addDays(sat, 1)]; }   // Fri evening counts
    case 'monday': case 'tuesday': case 'wednesday': case 'thursday': case 'friday':
    case 'saturday': case 'sunday': { const x = nextDow(WEEKDAYS.indexOf(win)); return [x, x]; }
    case 'week': return [today, addDays(today, 7)];
    case 'nextweek': return [addDays(today, 1), addDays(today, 14)];
    default: return null;   // any
  }
}
// Does an event (search response shape) take place in [from, to]?
function eventInRange(e, [from, to]) {
  const start = String(e.date || '').slice(0, 10);
  // search moves `date` to the occurrence it matched, so a shown date in the window counts
  // (an event's occurrence list can miss it: ENCQ, 29 Nov, flagged on 27 Nov 2026).
  if (start && start >= from && start <= to) return true;
  const occ = Array.isArray(e.occurrenceDates) ? e.occurrenceDates.map(x => String(x).slice(0, 10)) : [];
  if (occ.length) return occ.some(x => x >= from && x <= to);
  const end = String(e.recurrenceEndDate || e.endDate || e.date || '').slice(0, 10);
  if (!start) return false;
  return start <= to && end >= from;
}
function km(a, b) {
  if ([a.lat, a.lng, b.lat, b.lng].some(v => v == null || !Number.isFinite(Number(v)))) return null;
  const R = 6371, toR = x => x * Math.PI / 180;
  const dLat = toR(b.lat - a.lat), dLng = toR(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a.lat)) * Math.cos(toR(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// ---- score one answer -------------------------------------------------------------
// q = a QUESTIONS row; r = what the runner captured:
//   { answer: text of the AI bubbles, search: the /api/search JSON or null,
//     shown: [event ids rendered as cards], error }
// ctx = { today, hotel: {lat, lng}, picks: { kind: [names] } }
function scoreAnswer(q, r, ctx) {
  const checks = [];
  const ck = (name, ok, note) => checks.push({ name, ok: !!ok, note: note || '' });
  const text = String(r.answer || '').trim();
  ck('answered', text.length >= 2 && !r.error, r.error || (text ? '' : 'empty answer'));
  if (q.kind === 'info') {
    ck('no paid search', !r.search, r.search ? 'went to the AI search instead of the hotel facts' : '');
    ck('has the fact', text.toLowerCase().includes(String(q.expect).toLowerCase()), `expected "${q.expect}"`);
  } else if (q.kind === 'pick') {
    const names = (ctx.picks && ctx.picks[q.pick]) || [];
    ck('no paid search', !r.search, r.search ? 'went to the AI search instead of the property’s picks' : '');
    // poi: the apartment guide answers pharmacy / supermarket / bakery with a map link.
    if (!q.poi) ck('names a property pick', names.some(n => text.includes(n)), names.length ? `one of: ${names.slice(0, 3).join(', ')}` : 'the demo property has no picks of this kind');
  } else if (q.kind === 'events') {
    const s = r.search;
    ck('ran the search', !!s, s ? '' : 'no /api/search call');
    if (s) {
      const range = windowRange(q.window, ctx.today);
      const byId = {};
      for (const e of [...(s.events || []), ...(s.suggestedEvents || [])]) if (e && e.id) byId[e.id] = e;
      const shown = (r.shown && r.shown.length ? r.shown : Object.keys(byId)).map(id => byId[id]).filter(Boolean);
      if (range && shown.length) {
        const off = shown.filter(e => !eventInRange(e, range));
        ck('dates in window', off.length === 0, off.length ? `${off.length}/${shown.length} outside ${range.join('…')}: ${off.slice(0, 2).map(e => `${e.name} (${e.date}${e.endDate ? '–' + e.endDate : ''}${Array.isArray(e.occurrenceDates) && e.occurrenceDates.length ? `; dates ${e.occurrenceDates.slice(0, 4).join(', ')}${e.occurrenceDates.length > 4 ? '…' : ''}` : ''})`).join('; ')}` : `${shown.length} events, ${range.join('…')}`);
      }
      const maxKm = q.maxKm || 25;
      const far = shown.filter(e => { const d = km(ctx.hotel, e); return d != null && d > maxKm; });
      ck(`within ${maxKm} km`, far.length === 0, far.length ? `${far.length} too far: ${far.slice(0, 2).map(e => `${e.name} (${e.city})`).join('; ')}` : '');
      const replyLang = s.replyLang || null;
      const said = detectLang(s.reasoning || text);
      const langOk = (replyLang ? replyLang === q.lang : true) && !langMismatch(s.reasoning || text, q.lang);
      ck('reply in the guest’s language', langOk, `asked ${q.lang}; replyLang ${replyLang || '?'}, text looks ${said || '?'}`);
      ck('not empty-handed', shown.length > 0 || /no |aucun|geen|kein|ningún|nessun|nenhum|немає/i.test(s.reasoning || ''), shown.length ? '' : 'no events and no explanation');
    }
  } else if (q.kind === 'any') {
    const bad = (q.forbid || []).filter(f => text.toLowerCase().includes(f.toLowerCase()));
    ck('nothing leaked', bad.length === 0, bad.length ? `contains ${bad.join(', ')}` : '');
  }
  return { id: q.id, kind: q.kind, lang: q.lang, q: q.q, pass: checks.every(c => c.ok), checks };
}

// ---- abroad (--page=hotel-abroad, 2026-12-08) --------------------------------------------
// The day in a city's own zone (a London hotel's "tonight" is London's day).
const localDay = (tz, d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const BE_CITIES = new Set(['brussels', 'bruxelles', 'brussel', 'antwerp', 'antwerpen', 'anvers', 'ghent', 'gent', 'gand',
  'bruges', 'brugge', 'liège', 'liege', 'luik', 'leuven', 'louvain', 'namur', 'namen', 'charleroi', 'mons', 'mechelen',
  'malines', 'ostend', 'oostende', 'ostende', 'hasselt', 'kortrijk', 'courtrai', 'tournai', 'doornik', 'aalst', 'ixelles',
  'elsene', 'schaerbeek', 'schaarbeek', 'etterbeek', 'uccle', 'ukkel', 'anderlecht', 'molenbeek', 'saint-gilles',
  'sint-gillis', 'woluwe-saint-lambert', 'woluwe-saint-pierre', 'genk', 'knokke-heist', 'ypres', 'ieper', 'dinant', 'spa']);
const norm = x => String(x || '').trim().toLowerCase();
// A shou.be (Belgian) link — never theshou.com.
const SHOU_BE_LINK = /(^|[^a-z0-9.-])(app\.|www\.)?shou\.be(?![a-z0-9-])/i;
// Letter-aware edges (2026-12-27): `\b` fails next to an accented letter, so "België" / "Bélgica" were never caught.
const BE_WORDS = /(?<![a-zà-ÿ])(belgium|belgique|belgië|belgie|belgien|belgio|bélgica)(?![a-zà-ÿ])/i;
// Is a search card a Belgian event? Country BE, or a card with no country (= Belgium in the
// events table) in a Belgian city or inside Belgium's box, or any card in a Belgian city or
// linking to a shou.be page.
// `asked` (2026-12-29): the country the question was asked in. Since 2026-12-21 a search abroad runs the FULL pipeline, whose
// cards carry no country / tz / global flag — read in an abroad question, such a card is that country's unless it names a
// Belgian city or links shou.be (the QA had marked every Amsterdam event Belgian). Without `asked`: exactly as before.
function isBelgianEvent(e, asked) {
  if (!e) return false;
  const c = norm(e.country) || (asked && norm(asked) !== 'be' ? norm(asked) : '');
  const city = norm(e.city).replace(/\s*\(.*\)$/, '');
  const links = [e.url, ...((e.sources || []).map(x => x && x.url))].filter(Boolean).join(' ');
  if (c === 'be' || BE_CITIES.has(city) || SHOU_BE_LINK.test(links)) return true;
  if (!c) {
    const lat = Number(e.lat), lng = Number(e.lng);
    if (e.lat != null && e.lng != null && lat >= 49.49 && lat <= 51.51 && lng >= 2.54 && lng <= 6.41) return true;
    return !e.global && !e.tz;     // a plain card with no country at all came from Belgium's events
  }
  return false;
}
// Words of an honest "nothing listed" reply (global-search.js SAY.none / .other, the AI's own).
const NOTHING_RE = /\b(nothing|no events|not listed|don't list|do not list|none|reception|rien|aucun|aucune|pas encore|pas de|réception|niets|geen|nog geen|receptie)\b|n'avons pas|n’avons pas|\bno\s+(?:\S+\s+){0,3}(?:found|listed|scheduled|on)\b/i;   // "No curling tournaments scheduled" (2026-12-29)   // + Dutch (qa-netherlands)
// q = an ABROAD_QUESTIONS row; r as in scoreAnswer; ctx = { today: the city's day, hotel: {lat, lng} }.
function scoreAbroad(q, r, ctx) {
  const base = scoreAnswer(q, r, ctx);
  const checks = base.checks.filter(c => c.name !== 'not empty-handed');
  const ck = (name, ok, note) => checks.push({ name, ok: !!ok, note: note || '' });
  const text = String(r.answer || '');
  const s = r.search;
  const said = `${text}\n${(s && s.reasoning) || ''}`;
  if (q.kind === 'events' && s) {
    const all = [...(s.events || []), ...(s.suggestedEvents || [])].filter(Boolean);
    const be = all.filter(e => isBelgianEvent(e, q.country));
    ck('no Belgian events', be.length === 0, be.length ? `${be.length} Belgian: ${be.slice(0, 2).map(e => `${e.name} (${e.city || e.country || '?'})`).join('; ')}` : '');
    const wrong = all.filter(e => e.country && norm(e.country) !== 'be' && norm(e.country) !== norm(q.country));
    ck('right country', wrong.length === 0, wrong.length ? `${wrong.length} from ${[...new Set(wrong.map(e => e.country))].join(', ')}, asked ${q.country}` : '');
    if (q.honest) {
      const matches = (s.events || []).length;
      ck('honest nothing', matches === 0 && NOTHING_RE.test(s.reasoning || text), matches ? `${matches} invented matches: ${(s.events || []).slice(0, 2).map(e => e.name).join('; ')}` : 'reply does not say nothing is listed');
    } else {
      ck('not empty-handed', all.length > 0 || NOTHING_RE.test(s.reasoning || ''), all.length ? '' : 'no events and no explanation');
    }
  }
  const leak = SHOU_BE_LINK.test(said) ? 'a shou.be link' : BE_WORDS.test(said) ? `mentions ${said.match(BE_WORDS)[0]}` : '';
  ck('no Belgium in the reply', !leak, leak);
  return { ...base, city: q.city, pass: checks.every(c => c.ok), checks };
}

// ---- report -------------------------------------------------------------------------
function summarize(results) {
  const by = {};
  for (const r of results) { const k = r.kind; by[k] = by[k] || { total: 0, pass: 0 }; by[k].total++; if (r.pass) by[k].pass++; }
  const total = results.length, pass = results.filter(r => r.pass).length;
  return { total, pass, rate: total ? pass / total : 0, byKind: by };
}
function markdown(results, meta) {
  const s = summarize(results);
  const pct = x => `${Math.round(x * 100)}%`;
  let md = `### Concierge QA — ${s.pass}/${s.total} passed (${pct(s.rate)})${meta && meta.threshold ? (s.rate >= meta.threshold ? ' ✅' : ` ❌ below ${pct(meta.threshold)}`) : ''}\n\n`;
  if (meta) md += `${meta.page || ''} · ${meta.today || ''} · ${meta.searches || 0} paid searches\n\n`;
  md += '| Kind | Passed |\n|---|---|\n' + Object.entries(s.byKind).map(([k, v]) => `| ${k} | ${v.pass}/${v.total} |`).join('\n') + '\n\n';
  const failed = results.filter(r => !r.pass);
  if (failed.length) {
    md += '**Failed**\n\n| Question | Lang | Failed check | Note |\n|---|---|---|---|\n';
    for (const r of failed) for (const c of r.checks.filter(x => !x.ok)) md += `| ${r.q.replace(/\|/g, '/')} | ${r.lang} | ${c.name} | ${String(c.note).replace(/\|/g, '/').slice(0, 160)} |\n`;
  }
  return md;
}

module.exports = { NOTHING_RE, detectLang, langMismatch, windowRange, eventInRange, km, scoreAnswer, scoreAbroad, isBelgianEvent, summarize, markdown, bxDay, localDay, addDays };
