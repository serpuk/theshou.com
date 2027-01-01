/* ---------- "Plan my stay": the discovery layer (itinerary) -----------------
   ONE planner for the shou guest pages (hotel-stay-planner, 2026-12-18): the
   apartments guide (apartments/u.html + its mirror sample.html) and the hotel
   guest page (hotels/sample.html) load this file and hand it what it needs
   (StayPlanner.create(ctx): the unit / hotel, its picks, extras, events,
   weather, card + map helpers and the AI summary call). Moved here verbatim
   from apartments/u.html; the page's own globals became ctx calls.
   Overview (weather + day summary) + a per-day timeline of slots (café,
   activity, dinner, tonight), each shuffle-able through the alternatives in that
   category so a guest curates their own day. Host add-ons are surfaced as
   optional Extras at the bottom of the arrival / checkout day. Each card carries
   an action today (event link or a Request that emails the host); a future
   paid/affiliate 'book' action drops into the same slot. ------------------- */
(function(){
var STR={
  en:{"tab": "Plan my stay", "lead": "A day-by-day plan from what’s on, the weather and the host’s picks. Tap what you’re into.", "howlong": "How long?", "dayN": "Day", "morning": "Morning", "afternoon": "Afternoon", "evening": "Dinner", "settle": "Settle in", "before": "Before you go", "walkCap": "A stroll around the neighbourhood", "wetTip": "Rain likely — indoor picks first.", "fairTip": "Fair weather — a good day to be out.", "freeDay": "Nothing dated this day — ask the concierge for ideas.", "iFood": "Food", "iCult": "Culture", "iNight": "Nightlife", "iOut": "Outdoors", "iFam": "Kids", "overview": "Overview", "weather": "Weather", "yourDays": "Your days", "ideas": "ideas", "interests": "I’m into", "tonight": "In the evening", "prev": "Previous", "next": "Next", "options": "options", "another": "Choose another", "ask": "Tell me what you’re into and I’ll plan your days.", "whoQ": "Who's travelling?", "wCouple": "Couple", "wFamily": "Family", "wFriends": "Friends", "wBusiness": "Business", "wSolo": "Solo", "openPlan": "Open planner ↗", "printLbl": "Print", "adjust": "Adjust", "done": "Done", "tune": "Fine-tune what you’re into", "nDay": "1 day", "nDays": "{n} days", "share": "Share", "copied": "Link copied", "reqX": "Request"},
  fr:{"tab": "Organiser mon séjour", "lead": "Un programme jour par jour selon l’agenda, la météo et les adresses de l’hôte. Touchez ce qui vous plaît.", "howlong": "Combien de temps ?", "dayN": "Jour", "morning": "Matin", "afternoon": "Après-midi", "evening": "Dîner", "settle": "À l’arrivée", "before": "Avant de partir", "walkCap": "Une balade dans le quartier", "wetTip": "Pluie probable — d’abord des idées en intérieur.", "fairTip": "Beau temps — une bonne journée pour sortir.", "freeDay": "Rien de daté ce jour — demandez des idées au concierge.", "iFood": "Cuisine", "iCult": "Culture", "iNight": "Sorties", "iOut": "Plein air", "iFam": "Enfants", "overview": "Aperçu", "weather": "Météo", "yourDays": "Vos journées", "ideas": "idées", "interests": "Vos envies", "tonight": "En soirée", "prev": "Précédent", "next": "Suivant", "options": "options", "another": "En choisir une autre", "ask": "Dites-moi ce qui vous plaît et j’organise vos journées.", "whoQ": "Qui voyage ?", "wCouple": "En couple", "wFamily": "En famille", "wFriends": "Entre amis", "wBusiness": "Affaires", "wSolo": "Solo", "openPlan": "Ouvrir le planificateur ↗", "printLbl": "Imprimer", "adjust": "Modifier", "done": "Terminé", "tune": "Affiner vos envies", "nDay": "1 jour", "nDays": "{n} jours", "share": "Partager", "copied": "Lien copié", "reqX": "Demander"},
  nl:{"tab": "Plan mijn verblijf", "lead": "Een dagplan op basis van wat er te doen is, het weer en de tips van je host. Tik aan wat je leuk vindt.", "howlong": "Hoe lang?", "dayN": "Dag", "morning": "Ochtend", "afternoon": "Middag", "evening": "Diner", "settle": "Bij aankomst", "before": "Voor vertrek", "walkCap": "Een wandeling door de buurt", "wetTip": "Kans op regen — eerst plekken binnen.", "fairTip": "Mooi weer — een goede dag om op pad te gaan.", "freeDay": "Niets gepland deze dag — vraag de concierge om ideeën.", "iFood": "Eten", "iCult": "Cultuur", "iNight": "Uitgaan", "iOut": "Buiten", "iFam": "Kinderen", "overview": "Overzicht", "weather": "Weer", "yourDays": "Je dagen", "ideas": "ideeën", "interests": "Ik hou van", "tonight": "’s Avonds", "prev": "Vorige", "next": "Volgende", "options": "opties", "another": "Kies een andere", "ask": "Vertel me wat je leuk vindt en ik plan je dagen.", "whoQ": "Wie reist er?", "wCouple": "Koppel", "wFamily": "Gezin", "wFriends": "Vrienden", "wBusiness": "Zakelijk", "wSolo": "Alleen", "openPlan": "Planner openen ↗", "printLbl": "Afdrukken", "adjust": "Aanpassen", "done": "Klaar", "tune": "Verfijn je interesses", "nDay": "1 dag", "nDays": "{n} dagen", "share": "Delen", "copied": "Link gekopieerd", "reqX": "Aanvragen"},
  de:{"tab": "Aufenthalt planen", "lead": "Ein Tagesplan aus dem Programm, dem Wetter und den Tipps des Gastgebers. Tippen Sie an, was Sie mögen.", "howlong": "Wie lange?", "dayN": "Tag", "morning": "Vormittag", "afternoon": "Nachmittag", "evening": "Abendessen", "settle": "Ankommen", "before": "Vor der Abreise", "walkCap": "Ein Spaziergang durchs Viertel", "wetTip": "Regen möglich — zuerst Ideen für drinnen.", "fairTip": "Schönes Wetter — ein guter Tag für draußen.", "freeDay": "Nichts Datiertes an diesem Tag — fragen Sie den Concierge nach Ideen.", "iFood": "Essen", "iCult": "Kultur", "iNight": "Ausgehen", "iOut": "Draußen", "iFam": "Kinder", "overview": "Überblick", "weather": "Wetter", "yourDays": "Ihre Tage", "ideas": "Ideen", "interests": "Interessen", "tonight": "Am Abend", "prev": "Zurück", "next": "Weiter", "options": "Optionen", "another": "Andere wählen", "ask": "Sagen Sie mir, was Sie mögen, und ich plane Ihre Tage.", "whoQ": "Wer reist?", "wCouple": "Paar", "wFamily": "Familie", "wFriends": "Freunde", "wBusiness": "Geschäftlich", "wSolo": "Solo", "openPlan": "Planer öffnen ↗", "printLbl": "Drucken", "adjust": "Ändern", "done": "Fertig", "tune": "Interessen anpassen", "nDay": "1 Tag", "nDays": "{n} Tage", "share": "Teilen", "copied": "Link kopiert", "reqX": "Anfragen"},
  es:{"tab": "Planifica mi estancia", "lead": "Un plan día a día a partir de la agenda, el tiempo y las recomendaciones del anfitrión. Toca lo que te gusta.", "howlong": "¿Cuánto tiempo?", "dayN": "Día", "morning": "Mañana", "afternoon": "Tarde", "evening": "Cena", "settle": "Al llegar", "before": "Antes de irte", "walkCap": "Un paseo por el barrio", "wetTip": "Posible lluvia — primero planes de interior.", "fairTip": "Buen tiempo — un buen día para salir.", "freeDay": "Nada con fecha este día — pide ideas al conserje.", "iFood": "Comida", "iCult": "Cultura", "iNight": "Ocio nocturno", "iOut": "Aire libre", "iFam": "Niños", "overview": "Resumen", "weather": "Tiempo", "yourDays": "Tus días", "ideas": "ideas", "interests": "Me interesa", "tonight": "Por la noche", "prev": "Anterior", "next": "Siguiente", "options": "opciones", "another": "Elegir otra", "ask": "Dime qué te gusta y planifico tus días.", "whoQ": "¿Quién viaja?", "wCouple": "Pareja", "wFamily": "Familia", "wFriends": "Amigos", "wBusiness": "Negocios", "wSolo": "Solo", "openPlan": "Abrir el planificador ↗", "printLbl": "Imprimir", "adjust": "Ajustar", "done": "Listo", "tune": "Afina tus intereses", "nDay": "1 día", "nDays": "{n} días", "share": "Compartir", "copied": "Enlace copiado", "reqX": "Solicitar"},
  it:{"tab": "Organizza il soggiorno", "lead": "Un programma giorno per giorno da eventi, meteo e consigli dell’host. Tocca ciò che ti piace.", "howlong": "Quanto tempo?", "dayN": "Giorno", "morning": "Mattina", "afternoon": "Pomeriggio", "evening": "Cena", "settle": "All’arrivo", "before": "Prima di partire", "walkCap": "Una passeggiata nel quartiere", "wetTip": "Pioggia probabile — prima idee al coperto.", "fairTip": "Bel tempo — una buona giornata per uscire.", "freeDay": "Niente in programma questo giorno — chiedi idee al concierge.", "iFood": "Cibo", "iCult": "Cultura", "iNight": "Vita notturna", "iOut": "All’aperto", "iFam": "Bambini", "overview": "Panoramica", "weather": "Meteo", "yourDays": "Le tue giornate", "ideas": "idee", "interests": "Mi interessa", "tonight": "In serata", "prev": "Precedente", "next": "Successivo", "options": "opzioni", "another": "Scegli un altro", "ask": "Dimmi cosa ti piace e organizzo le tue giornate.", "whoQ": "Chi viaggia?", "wCouple": "Coppia", "wFamily": "Famiglia", "wFriends": "Amici", "wBusiness": "Lavoro", "wSolo": "Da solo", "openPlan": "Apri il pianificatore ↗", "printLbl": "Stampa", "adjust": "Modifica", "done": "Fatto", "tune": "Affina i tuoi interessi", "nDay": "1 giorno", "nDays": "{n} giorni", "share": "Condividi", "copied": "Link copiato", "reqX": "Richiedi"},
  uk:{"tab": "Спланувати перебування", "lead": "План на кожен день на основі подій, погоди та порад господаря. Торкніться того, що вам до вподоби.", "howlong": "Наскільки довго?", "dayN": "День", "morning": "Ранок", "afternoon": "Пообіддя", "evening": "Вечеря", "settle": "Після заїзду", "before": "Перед від’їздом", "walkCap": "Прогулянка районом", "wetTip": "Можливий дощ — спершу заняття в приміщенні.", "fairTip": "Гарна погода — чудовий день для прогулянок.", "freeDay": "Нічого запланованого цього дня — запитайте консьєржа про ідеї.", "iFood": "Їжа", "iCult": "Культура", "iNight": "Розваги", "iOut": "Надворі", "iFam": "Діти", "overview": "Огляд", "weather": "Погода", "yourDays": "Ваші дні", "ideas": "ідей", "interests": "Мене цікавить", "tonight": "Увечері", "prev": "Назад", "next": "Далі", "options": "варіантів", "another": "Обрати інше", "ask": "Скажіть, що вам до вподоби, і я спланую ваші дні.", "whoQ": "Хто подорожує?", "wCouple": "Пара", "wFamily": "Родина", "wFriends": "Друзі", "wBusiness": "Робота", "wSolo": "Наодинці", "openPlan": "Відкрити планер ↗", "printLbl": "Друк", "adjust": "Змінити", "done": "Готово", "tune": "Уточнити вподобання", "nDay": "1 день", "nDays": "{n} дн.", "share": "Поділитися", "copied": "Скопійовано", "reqX": "Замовити"}
};
var LANGS=['en','fr','nl','de','es','it','uk'];
function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
function maps(q){return 'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(q);}
var fold=function(s){return String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');};
function str(lang,k){var p=STR[lang]||STR.en;return (p&&p[k])||STR.en[k]||k;}

/* ctx (every member a function unless noted):
   storeKey (string, localStorage key) · hostId (string, default 'plan') · lang() · locale(lang) · today()
   unit() → { name, lat, lng, address, building, content:{ picks, addons, hood }, branding:{ tone } }
   events() → the page's event catalog · occursOn(e, iso) · km(e) · weather() → open-meteo answer or null
   wxWet(code) · wxIcon(code) · wxLabel(code) · str(k) → the page's own wxToday / extrasSec / ask strings
   pickCard(p, kind, addr) · evCard(e, iso) · pickPoint(p, kind) · eventPoint(e) · drawMap(id, points, zoom)
   addonChip(addon) → html · goAsk() · fetchSummary(payload) → Promise<{ summary }>
   cleanTitle(s) · catLabel(slug) · distLabel(e) · pickKindLabel(p, kind)
   optional: tours() → tour offers for the afternoon (hotels: Viator) · tourCard(x) · tourLabel(x) → { name, meta }
   optional: plannerBar (boolean) → Share + Print in the standalone planner (?view=plan) */
function create(ctx){
var U={},catalog=[],WX=null,curLang='en';
function sync(){U=ctx.unit()||{};catalog=ctx.events()||[];WX=ctx.weather();curLang=ctx.lang()||'en';}
try{sync();}catch(e){}
function todayISO(){return ctx.today();}
function chr(k){return ctx.str(k);}
function occursOn(e,iso){return ctx.occursOn(e,iso);}
function km(e){return ctx.km(e);}
function wxWet(c){return ctx.wxWet(c);}
function wxIcon(c){return ctx.wxIcon(c);}
function wxLabel(c){return ctx.wxLabel(c);}
var HOST_ID=ctx.hostId||'plan';
var PLAN={days:3,view:'overview',sel:{},who:'',cfgOpen:false,intOpen:false,interests:{food:true,cult:true,night:true,out:true,fam:false}};
// Each traveller type presets the interest chips (the guest can still fine-tune).
var PLAN_WHO_MAP={couple:{food:true,cult:true,night:true,out:false,fam:false},family:{food:true,cult:false,night:false,out:true,fam:true},friends:{food:true,cult:false,night:true,out:true,fam:false},business:{food:true,cult:true,night:false,out:false,fam:false},solo:{food:true,cult:true,night:false,out:true,fam:false}};
// The guest's choices persist on their own device (per unit), so re-scanning the
// QR mid-stay brings back the agenda they curated.
try{var _ps=JSON.parse(localStorage.getItem(ctx.storeKey)||'null');if(_ps&&typeof _ps==='object'){if(_ps.interests)PLAN.interests=_ps.interests;if(_ps.days)PLAN.days=_ps.days;if(_ps.sel)PLAN.sel=_ps.sel;if(_ps.view!=null)PLAN.view=_ps.view;if(_ps.who)PLAN.who=_ps.who;if(_ps.cfgOpen!=null)PLAN.cfgOpen=!!_ps.cfgOpen;if(_ps.intOpen!=null)PLAN.intOpen=!!_ps.intOpen;}}catch(e){}
try{var _pt=todayISO();for(var _pk in PLAN.sel){var _pd=String(_pk).split(':')[0];if(/^\d{4}-\d{2}-\d{2}$/.test(_pd)&&_pd<_pt)delete PLAN.sel[_pk];}}catch(e){}
// Standalone planner mode (?view=plan): the same page with only Plan-my-stay
// shown. A shared/bookmarked link also carries the plan config + the per-day
// selections so it reproduces anywhere (localStorage is per-device). URL wins.
var PLANNER=(function(){try{return new URLSearchParams(location.search).get('view')==='plan';}catch(e){return false;}})();
(function(){try{var _q=new URLSearchParams(location.search);
  if(_q.get('who'))PLAN.who=_q.get('who');
  var _dd=parseInt(_q.get('days'),10); if(_dd)PLAN.days=Math.min(Math.max(_dd,1),7);
  var _ii=_q.get('int'); if(_ii!=null){var st={};_ii.split(',').forEach(function(k){if(k)st[k]=1;});['food','cult','night','out','fam'].forEach(function(k){PLAN.interests[k]=!!st[k];});}
  var _ss=_q.get('sel'); if(_ss){var sm={a:'am',p:'pm',d:'dn',n:'nt'},_tt=todayISO();_ss.split('.').forEach(function(tok){var m=/^(\d+)([apdn])(\d+)$/.exec(tok);if(m)PLAN.sel[addDaysISO(_tt,+m[1])+':'+sm[m[2]]]=+m[3];});}
}catch(e){}})();
function planSave(){try{localStorage.setItem(ctx.storeKey,JSON.stringify({days:PLAN.days,view:PLAN.view,sel:PLAN.sel,who:PLAN.who,cfgOpen:PLAN.cfgOpen,intOpen:PLAN.intOpen,interests:PLAN.interests}));}catch(e){}}
function daysBetween(a,b){try{return Math.round((new Date(b+'T12:00:00')-new Date(a+'T12:00:00'))/864e5);}catch(e){return -1;}}
// Per-slot picks, keyed by DAY-INDEX (not absolute date) so a link opened on a
// later day still lands its selections on the right day.
function planEncodeSel(){var t=todayISO(),out=[];for(var k in PLAN.sel){var p=k.split(':'),di=daysBetween(t,p[0]),v=PLAN.sel[k];if(di>=0&&di<14&&v)out.push(di+String(p[1]||'').charAt(0)+v);}return out.join('.');}
function plannerUrl(){var u=new URL(location.href);u.searchParams.set('view','plan');
  if(PLAN.who)u.searchParams.set('who',PLAN.who);else u.searchParams.delete('who');
  u.searchParams.set('int',['food','cult','night','out','fam'].filter(function(k){return PLAN.interests[k];}).join(','));
  u.searchParams.set('days',PLAN.days);
  var s=planEncodeSel();if(s)u.searchParams.set('sel',s);else u.searchParams.delete('sel');
  u.searchParams.delete('pv');   // never leak the owner's preview token into a shared link
  return u.toString();}
// Native share sheet (send the planner anywhere: WhatsApp, Messages, email…);
// desktop browsers without it fall back to copy-link, then a last-resort prompt.
function doSharePlan(b){
  sync();
  var url=plannerUrl(), title=((U&&U.name)?U.name+' — ':'')+plt('tab');
  if(navigator.share){navigator.share({title:title,url:url}).catch(function(){});return;}
  if(navigator.clipboard&&navigator.clipboard.writeText){
    navigator.clipboard.writeText(url).then(function(){
      if(b){var o=b.innerHTML;b.textContent=plt('copied');setTimeout(function(){b.innerHTML=o;},1600);}
    }).catch(function(){try{window.prompt('',url);}catch(e){}});
  }else{try{window.prompt('',url);}catch(e){}}
}
var ARW_L='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>';
var ARW_R='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
var SHARE_IC='<svg class="pl-shico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2v13"/><path d="M8 6l4-4 4 4"/><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7"/></svg>';
var PRINT_IC='<svg class="pl-shico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8" rx="1"/></svg>';
// No address: Brussels for a Belgian place (as before), the place's own pin abroad (apartments-any-country, 2026-12-22).
function planArea(){var cc=String(U.country||'').toUpperCase();if(!cc||cc==='BE')return 'Brussels';return (U.lat!=null&&U.lng!=null)?U.lat+','+U.lng:'';}
function plt(k){return str(ctx.lang()||'en',k);}
function planLoc(){return ctx.locale(curLang)||'en-GB';}
function planHasN(p){return p&&p.n;}
function addDaysISO(iso,n){var d=new Date(iso+'T12:00:00');d.setDate(d.getDate()+n);
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function wxForDate(iso){if(!WX||!WX.daily||!WX.daily.time)return null;var i=WX.daily.time.indexOf(iso);
  if(i<0)return null;return {code:WX.daily.weather_code[i],hi:Math.round(WX.daily.temperature_2m_max[i]),lo:Math.round(WX.daily.temperature_2m_min[i])};}
var PLAN_OUTDOOR_RX=/open.?air|open.?lucht|plein.?air|festival|kermis|\bfoire\b|\bpark\b|parc\b|parco\b|jardin|tuin|garden|\bbeach\b|plage|strand|\bmarket\b|markt|marché|\bzoo\b|botani|terras|terrace|rooftop|\bquai\b|\bkaai\b|promenade|waterfront/i;
function planIsOutdoor(e){return !!e&&(e.categorySlug==='festival'||PLAN_OUTDOOR_RX.test((e.name||'')+' '+(e.venue||'')));}
function planMatchInterest(e){if(!e)return false;var I=PLAN.interests,c=e.categorySlug;if(I.cult&&(c==='exhibition'||c==='theatre'))return true;if(I.night&&c==='music')return true;if(I.fam&&c==='family')return true;if(I.out&&planIsOutdoor(e))return true;return false;}
function planAnyInterest(){var I=PLAN.interests;return !!(I.cult||I.night||I.fam||I.out);}
var PLAN_ARRIVE=/early|check.?in|arriv|luggage|bag|storage|welcome|basket|grocer|course|einkauf|boodschap|spesa|compra|linen|towel|serviett|handdoek|handtuch|toalla|asciugam/;
var PLAN_LEAVE=/late|check.?out|depart|luggage|bag|storage|airport|aeroport|luchthaven|flughafen|aeropuerto|aeroporto|transfer|navette|taxi|clean|menage|schoonmaak|reinig|limpiez|puliz/;
function planStageAddons(re){var ads=((U.content&&U.content.addons)||[]).filter(function(a){return a&&a.label&&re.test(fold(a.label));});
  return ads.length?ads.map(function(a){return ctx.addonChip(a);}).join(''):'';}
function planIdea(text,href){return '<a class="pl-idea" href="'+esc(href)+'" target="_blank" rel="noopener"><span class="pl-ii">🌳</span><span>'+esc(text)+'</span><span class="pl-go">↗</span></a>';}
// Tours (hotels: the Viator rail's offers) join the afternoon after the day's events,
// rotated per day so each day leads with a different one. No tours = the apartments' day.
function planTours(i){var t=(ctx.tours&&(PLAN.interests.cult||PLAN.interests.out))?(ctx.tours()||[]):[];if(!t.length)return [];var k=i%t.length;return t.slice(k).concat(t.slice(0,k)).slice(0,12);}
function planDay(i,days){
  var iso=addDaysISO(todayISO(),i),wx=wxForDate(iso),wet=wx&&wxWet(wx.code);
  var picks=(U.content&&U.content.picks)||{};
  var coffee=(picks.coffee||[]).filter(planHasN),dinner=(picks.dinner||[]).filter(planHasN);
  var slots=[];
  if(PLAN.interests.food&&coffee.length)slots.push({key:iso+':am',emoji:'☕',label:plt('morning'),pool:coffee.map(function(p){return {t:'pick',p:p,kind:'coffee'};})});
  // Combined event pool split by TIME (not category): a 20:00 show -> Tonight,
  // a 12:15 concert -> Afternoon. planMatchInterest() decides what qualifies per
  // the "I'm into" chips; Outdoors spans categories via planIsOutdoor (keyword +
  // festival), and on a wet day outdoor picks sink so an indoor card leads.
  var dayEv=planAnyInterest()?catalog.filter(function(e){return e&&e.id&&planMatchInterest(e)&&occursOn(e,iso);}):[];
  dayEv.sort(function(a,b){if(wet){var ra=planIsOutdoor(a)?1:0,rb=planIsOutdoor(b)?1:0;if(ra!==rb)return ra-rb;}return km(a)-km(b);});
  var aftEv=dayEv.filter(function(e){return !planIsEvening(e);}).slice(0,12),eveEv=dayEv.filter(planIsEvening).slice(0,12);
  var tours=planTours(i);
  if(aftEv.length||tours.length)slots.push({key:iso+':pm',emoji:'📍',label:plt('afternoon'),pool:aftEv.map(function(e){return {t:'ev',e:e,iso:iso};}).concat(tours.map(function(x){return {t:'tour',x:x};}))});
  else if(PLAN.interests.out)slots.push({key:iso+':pm',emoji:'🌳',label:plt('afternoon'),pool:[{t:'idea',text:plt('walkCap'),href:maps('parks near '+(U.address||U.building||planArea()))}]});
  if(PLAN.interests.food&&dinner.length)slots.push({key:iso+':dn',emoji:'🍽️',label:plt('evening'),pool:dinner.map(function(p){return {t:'pick',p:p,kind:'dinner'};})});
  if(eveEv.length)slots.push({key:iso+':nt',emoji:'🎟️',label:plt('tonight'),pool:eveEv.map(function(e){return {t:'ev',e:e,iso:iso};})});
  var extras='';
  if(i===0)extras+=planStageAddons(PLAN_ARRIVE);
  if(i===days-1)extras+=planStageAddons(PLAN_LEAVE);
  return {iso:iso,wx:wx,wet:wet,slots:slots,extras:extras};
}
function planIsEvening(e){var m=/^(\d{1,2}):(\d{2})/.exec(String(e&&e.time||''));return !!m&&+m[1]>=18;}
function planAllDays(){var arr=[];for(var i=0;i<PLAN.days;i++)arr.push(planDay(i,PLAN.days));return arr;}
function planCard(c){if(!c)return '';if(c.t==='pick')return ctx.pickCard(c.p,c.kind,U.address||'');if(c.t==='ev')return ctx.evCard(c.e,c.iso);if(c.t==='idea')return planIdea(c.text,c.href);if(c.t==='tour'&&ctx.tourCard)return ctx.tourCard(c.x);return '';}
function planWxStrip(){
  if(!WX||!WX.daily||!WX.daily.time)return '';
  var d=WX.daily,cells='';
  for(var i=0;i<PLAN.days;i++){var iso=addDaysISO(todayISO(),i),idx=d.time.indexOf(iso);if(idx<0)continue;
    var wd=i===0?chr('wxToday'):new Date(iso+'T12:00:00').toLocaleDateString(planLoc(),{weekday:'short'});
    cells+='<div class="pw-cell"><span class="pw-wd">'+esc(wd)+'</span><span class="pw-ic">'+wxIcon(d.weather_code[idx])+'</span><span class="pw-hi">'+Math.round(d.temperature_2m_max[idx])+'°</span><span class="pw-lo">'+Math.round(d.temperature_2m_min[idx])+'°</span></div>';}
  return cells?'<div class="pw-strip">'+cells+'</div>':'';
}
function planSummaryCard(day,i){
  var dt=new Date(day.iso+'T12:00:00');
  var wd=dt.toLocaleDateString(planLoc(),{weekday:'long'}),dm=dt.toLocaleDateString(planLoc(),{day:'numeric',month:'long'});
  var n=day.slots.length;
  return '<button type="button" class="ps-card" data-view="'+i+'"><span class="ps-l"><span class="ps-wd">'+esc(wd)+'</span><span class="ps-dm">'+esc(dm)+'</span></span><span class="ps-r"><span class="ps-n">'+n+' '+esc(plt('ideas'))+'</span>'+(day.wx?'<span class="ps-wx">'+wxIcon(day.wx.code)+' '+day.wx.hi+'°</span>':'')+'<span class="ps-go">›</span></span></button>';
}
function planOverviewHtml(all){
  var strip=planWxStrip(),cards='';
  for(var i=0;i<all.length;i++)cards+=planSummaryCard(all[i],i);
  return '<div class="pt-narrow">'+(strip?'<div class="pt-sec">'+esc(plt('weather'))+'</div>'+strip:'')
    +'<div class="pt-sec">'+esc(plt('yourDays'))+'</div><div class="ps-list">'+cards+'</div></div>';
}
function planSlotPick(slot,i){var len=slot.pool.length;return slot.pool[(((PLAN.sel[slot.key]||0))%len+len)%len];}
function planDayPoints(day,i){
  var pts=[];
  day.slots.forEach(function(slot,idx){
    var c=planSlotPick(slot,i),pt=null;
    if(c.t==='ev'&&isFinite(c.e.lat)&&isFinite(c.e.lng))pt=ctx.eventPoint(c.e);
    else if(c.t==='pick'&&isFinite(c.p.lat)&&isFinite(c.p.lng))pt=ctx.pickPoint(c.p,c.kind);
    if(pt){pt.icon='<span class="pt-pin">'+(idx+1)+'</span>';pts.push(pt);}
  });
  return pts;
}
function planSlotHtml(slot,i,num){
  var len=slot.pool.length,cur=(((PLAN.sel[slot.key]||0))%len+len)%len;
  var nav=len>1?'<div class="pt-nav"><span class="pt-hint">'+esc(plt('another'))+'</span><button type="button" class="pt-arw" data-k="'+slot.key+'" data-d="-1" aria-label="'+esc(plt('prev'))+'">'+ARW_L+'</button><button type="button" class="pt-pos" data-pick="'+slot.key+'" title="'+esc(plt('another'))+'">'+(cur+1)+' / '+len+'</button><button type="button" class="pt-arw" data-k="'+slot.key+'" data-d="1" aria-label="'+esc(plt('next'))+'">'+ARW_R+'</button></div>':'';
  return '<div class="pt-node"><div class="pt-marker">'+num+'</div><div class="pt-body"><div class="pt-slot"><span class="pt-slabel">'+slot.emoji+' '+esc(slot.label)+'</span>'+nav+'</div><div class="pt-items">'+planCard(slot.pool[cur])+'</div></div></div>';
}
function planTimelineHtml(day,i){
  var dt=new Date(day.iso+'T12:00:00');
  var dtitle=dt.toLocaleDateString(planLoc(),{weekday:'long'}),dsub=dt.toLocaleDateString(planLoc(),{day:'numeric',month:'long'});
  var head='<div class="pt-dhead"><div><div class="pt-dtitle">'+esc(dtitle)+'</div><div class="pt-dsub">'+esc(dsub)+'</div></div>'+(day.wx?'<span class="pt-dwx">'+wxIcon(day.wx.code)+'<b>'+day.wx.hi+'°</b></span>':'')+'</div>';
  var tip='<div class="pt-tip" id="planSummary" data-sig="">'+esc(day.wx?(day.wet?plt('wetTip'):plt('fairTip')):'')+'</div>';
  var body=day.slots.length?day.slots.map(function(s,idx){return planSlotHtml(s,i,idx+1);}).join(''):'<div class="pl-free">'+esc(plt('freeDay'))+'</div><button type="button" class="pl-asklink" data-goask="1">'+esc(chr('ask'))+' '+(window.GUEST?GUEST.go():'→')+'</button>';
  // The standalone planner (?view=plan) is a clean, shareable/printable itinerary,
  // so the stay-stage add-on upsell is dropped there — it stays in the in-app Plan tab.
  var extras=(day.extras&&!PLANNER)?'<div class="pt-extras"><div class="pt-sec">'+esc(chr('extrasSec'))+'</div><div class="xtras">'+day.extras+'</div></div>':'';
  var main='<div class="pt-daymain"><div class="pt-timeline">'+body+'</div>'+extras+'</div>';
  var mapcol=day.slots.length?'<div class="pt-mapcol"><div class="pt-map" id="planDayMap"></div></div>':'';
  return head+tip+'<div class="pt-daywrap">'+main+mapcol+'</div>';
}
function planTabsHtml(){
  var t='<button type="button" class="pt-tab'+(PLAN.view==='overview'?' on':'')+'" data-view="overview">'+esc(plt('overview'))+'</button>';
  for(var i=0;i<PLAN.days;i++){var wd=new Date(addDaysISO(todayISO(),i)+'T12:00:00').toLocaleDateString(planLoc(),{weekday:'short'});
    t+='<button type="button" class="pt-tab'+(String(PLAN.view)===String(i)?' on':'')+'" data-view="'+i+'">'+esc(wd)+'</button>';}
  return '<div class="pt-tabs">'+t+'</div>';
}
// Compact controls: a one-line summary that expands on tap. Interests sit behind
// a "fine-tune" toggle since the traveller type already presets them.
function planSummaryLine(){
  var parts=[];
  if(PLAN.who)parts.push(plt('w'+PLAN.who.charAt(0).toUpperCase()+PLAN.who.slice(1)));
  var ints=[['food','iFood'],['cult','iCult'],['night','iNight'],['out','iOut'],['fam','iFam']].filter(function(o){return PLAN.interests[o[0]];}).map(function(o){return plt(o[1]);});
  if(ints.length)parts.push(ints.join(', '));
  parts.push(PLAN.days===1?plt('nDay'):plt('nDays').replace('{n}',PLAN.days));
  return esc(parts.join('  ·  '));
}
function planControls(){
  var order=[['food','🍽️','iFood'],['cult','🎨','iCult'],['night','🎶','iNight'],['out','🌳','iOut'],['fam','🧸','iFam']];
  var chips=order.map(function(o){return '<button type="button" class="pl-chip'+(PLAN.interests[o[0]]?' on':'')+'" data-int="'+o[0]+'"><span class="pl-emo">'+o[1]+'</span><span class="pl-lab">'+esc(plt(o[2]))+'</span><span class="pl-ck">✓</span></button>';}).join('');
  var whoOrder=[['couple','💑'],['family','👪'],['friends','🎉'],['business','💼'],['solo','🧭']];
  var whoChips=whoOrder.map(function(o){return '<button type="button" class="pl-who'+(PLAN.who===o[0]?' on':'')+'" data-who="'+o[0]+'"><span class="pl-emo">'+o[1]+'</span><span class="pl-lab">'+esc(plt('w'+o[0].charAt(0).toUpperCase()+o[0].slice(1)))+'</span></button>';}).join('');
  var stepper='<div class="pl-step"><button type="button" data-dstep="-1" aria-label="'+esc(plt('prev'))+'"'+(PLAN.days<=1?' disabled':'')+'>−</button><span class="pl-stepn">'+esc(PLAN.days===1?plt('nDay'):plt('nDays').replace('{n}',PLAN.days))+'</span><button type="button" data-dstep="1" aria-label="'+esc(plt('next'))+'"'+(PLAN.days>=7?' disabled':'')+'>+</button></div>';
  // A page without its own header buttons for the standalone planner (hotels) asks for a Share + Print bar there.
  var openBtn=(PLANNER?(ctx.plannerBar?'<div class="pl-actions"><button type="button" class="pl-share">'+SHARE_IC+esc(plt('share'))+'</button><button type="button" class="pl-share pl-doprint">'+PRINT_IC+esc(plt('printLbl'))+'</button></div>':''):'<div class="pl-actions"><button type="button" class="pl-openplan">'+esc(plt('openPlan'))+'</button><button type="button" class="pl-share">'+SHARE_IC+esc(plt('share'))+'</button></div>');
  var caret='<span class="pl-caret">▾</span>';
  var head='<button type="button" class="pl-cfghead'+(PLAN.cfgOpen?' open':'')+'" data-cfg="1"><span class="pl-cfgsum">'+planSummaryLine()+'</span><span class="pl-cfgtog">'+esc(plt(PLAN.cfgOpen?'done':'adjust'))+caret+'</span></button>';
  var body=PLAN.cfgOpen?('<div class="pl-cfgbody"><div class="pt-plabel">'+esc(plt('whoQ'))+'</div><div class="pt-prow">'+whoChips+'</div><div class="pt-plabel">'+esc(plt('interests'))+'</div><div class="pt-prow">'+chips+'</div><div class="pt-plabel">'+esc(plt('howlong'))+'</div><div class="pt-prow">'+stepper+'</div></div>'):'';
  return openBtn+'<div class="pt-prefs pl-cfg">'+head+body+'</div>';
}
function wirePlan(host){
  host.querySelectorAll('.pl-chip').forEach(function(b){b.onclick=function(){var k=b.getAttribute('data-int');PLAN.interests[k]=!PLAN.interests[k];renderPlan();};});
  host.querySelectorAll('.pl-who').forEach(function(b){b.onclick=function(){var wsel=b.getAttribute('data-who');PLAN.who=(PLAN.who===wsel)?'':wsel;var pre=PLAN_WHO_MAP[PLAN.who];if(pre)PLAN.interests=Object.assign({},pre);renderPlan();};});
  host.querySelectorAll('.pl-openplan').forEach(function(b){b.onclick=function(){try{window.open(plannerUrl(),'_blank','noopener');}catch(e){}};});
  host.querySelectorAll('.pl-share').forEach(function(b){b.onclick=function(){if(b.classList.contains('pl-doprint')){try{window.print();}catch(e){}return;}doSharePlan(b);};});
  host.querySelectorAll('.pl-cfghead').forEach(function(b){b.onclick=function(){PLAN.cfgOpen=!PLAN.cfgOpen;planSave();renderPlan();};});
  host.querySelectorAll('.pl-step button[data-dstep]').forEach(function(b){b.onclick=function(){var d=+b.getAttribute('data-dstep');PLAN.days=Math.min(Math.max(PLAN.days+d,1),7);if(PLAN.view!=='overview'&&+PLAN.view>=PLAN.days)PLAN.view=PLAN.days-1;renderPlan();};});
  host.querySelectorAll('[data-goask]').forEach(function(b){b.onclick=function(){ctx.goAsk();};});
  host.querySelectorAll('.pt-arw').forEach(function(b){b.onclick=function(e){e.preventDefault();e.stopPropagation();var k=b.getAttribute('data-k'),d=+b.getAttribute('data-d');PLAN.sel[k]=(PLAN.sel[k]||0)+d;renderPlan();};});
  host.querySelectorAll('.pt-pos[data-pick]').forEach(function(b){b.onclick=function(e){e.preventDefault();e.stopPropagation();openSlotPicker(b.getAttribute('data-pick'));};});
  host.querySelectorAll('[data-view]').forEach(function(b){b.onclick=function(){var v=b.getAttribute('data-view');PLAN.view=(v==='overview')?'overview':(+v);renderPlan();try{host.scrollIntoView({behavior:'smooth',block:'nearest'});}catch(e){}};});
}
var planSummaryCache={},planSummaryT=null;
function planFetchSummary(day,i){
  var el=document.getElementById('planSummary');if(!el)return;
  var iso=day.iso;
  function catCount(cats){return catalog.filter(function(e){return e&&e.id&&cats.indexOf(e.categorySlug)>=0&&occursOn(e,iso);}).length;}
  var counts={},has=false;
  if(PLAN.interests.night)counts.music=catCount(['music']);
  if(PLAN.interests.cult)counts.culture=catCount(['exhibition','theatre']);
  if(PLAN.interests.out)counts.outdoors=catalog.filter(function(e){return e&&e.id&&planIsOutdoor(e)&&occursOn(e,iso);}).length;
  if(PLAN.interests.fam)counts.family=catCount(['family']);
  if(PLAN.interests.food){var pk=(U.content&&U.content.picks)||{};counts.food=((pk.coffee||[]).length+(pk.dinner||[]).length+(pk.bar||[]).length);}
  for(var kk in counts){if(counts[kk]>0)has=true;}
  if(!has)return;
  var sig=curLang+'|'+((U.branding&&U.branding.tone)||'')+'|'+PLAN.who+'|'+day.iso+'|'+['food','cult','night','out','fam'].filter(function(k){return PLAN.interests[k];}).join('');
  el.setAttribute('data-sig',sig);
  if(planSummaryCache[sig]!==undefined){if(planSummaryCache[sig]){el.textContent=planSummaryCache[sig];el.classList.add('ready');}return;}
  clearTimeout(planSummaryT);
  planSummaryT=setTimeout(function(){
    sync();
    var dow=new Date(day.iso+'T12:00:00').toLocaleDateString(planLoc(),{weekday:'long'});
    var wx=day.wx?(wxLabel(day.wx.code)+' '+day.wx.hi+'°'):'';
    var area=(U.content&&U.content.hood)||U.building||'';
    var tally={},city='',bn=0;catalog.forEach(function(e){if(e&&e.city&&occursOn(e,iso)){tally[e.city]=(tally[e.city]||0)+1;if(tally[e.city]>bn){bn=tally[e.city];city=e.city;}}});
    Promise.resolve(ctx.fetchSummary({lang:curLang,tone:((U.branding&&U.branding.tone)||null),who:PLAN.who||null,day:dow,area:area,city:city,weather:wx,counts:counts}))
    .then(function(d){
      var sum=(d&&d.summary)||'';planSummaryCache[sig]=sum;
      var cur=document.getElementById('planSummary');
      if(sum&&cur&&cur.getAttribute('data-sig')===sig){cur.textContent=sum;cur.classList.add('ready');}
    }).catch(function(){});
  },400);
}
function planOptLabel(c){
  if(!c)return {name:'',meta:''};
  if(c.t==='ev')return {name:ctx.cleanTitle(c.e.name),meta:[c.e.seg||ctx.catLabel(c.e.categorySlug),ctx.distLabel(c.e)].filter(Boolean).join(' · ')};
  if(c.t==='pick')return {name:c.p.n||'',meta:[ctx.pickKindLabel(c.p,c.kind),(c.p.dist||'')].filter(Boolean).join(' · ')};
  if(c.t==='idea')return {name:c.text||'',meta:''};
  if(c.t==='tour'&&ctx.tourLabel)return ctx.tourLabel(c.x);
  return {name:'',meta:''};
}
function openSlotPicker(slotKey){
  var day=PLAN._curDay,i=PLAN._curI;if(!day)return;
  var slot=null,ss=day.slots;for(var k=0;k<ss.length;k++){if(ss[k].key===slotKey)slot=ss[k];}
  if(!slot||slot.pool.length<2)return;
  var len=slot.pool.length,cur=(((PLAN.sel[slotKey]||0))%len+len)%len;
  var rows=slot.pool.map(function(c,idx){var l=planOptLabel(c);
    return '<button type="button" class="pk-opt'+(idx===cur?' on':'')+'" data-idx="'+idx+'"><span class="pk-rad"></span><span class="pk-num">'+(idx+1)+'</span><span class="pk-b"><span class="pk-n">'+esc(l.name)+'</span>'+(l.meta?'<span class="pk-m">'+esc(l.meta)+'</span>':'')+'</span></button>';
  }).join('');
  var ov=document.createElement('div');ov.className='pk-ov';
  ov.innerHTML='<div class="pk-sheet"><div class="pk-hd"><span>'+slot.emoji+' '+esc(slot.label)+'</span><button type="button" class="pk-x" aria-label="close">✕</button></div><div class="pk-list">'+rows+'</div></div>';
  document.body.appendChild(ov);
  function close(){ov.remove();document.removeEventListener('keydown',onkey);}
  function onkey(e){if(e.key==='Escape')close();}
  document.addEventListener('keydown',onkey);
  ov.addEventListener('click',function(e){if(e.target===ov)close();});
  ov.querySelector('.pk-x').onclick=close;
  ov.querySelectorAll('.pk-opt').forEach(function(b){b.onclick=function(){var target=+b.getAttribute('data-idx');PLAN.sel[slotKey]=target;renderPlan();close();};});
  var onEl=ov.querySelector('.pk-opt.on');if(onEl)try{onEl.scrollIntoView({block:'center'});}catch(e){}
}
function renderPlan(){
  var host=document.getElementById(HOST_ID);if(!host)return;
  sync();
  if(!(U.lat&&U.lng)){host.innerHTML='';return;}
  var all=planAllDays();
  var idx=(PLAN.view==='overview')?-1:Math.min(+PLAN.view,all.length-1);
  var content=idx<0?planOverviewHtml(all):planTimelineHtml(all[idx],idx);
  PLAN._curDay=(idx<0?null:all[idx]);PLAN._curI=idx;
  host.innerHTML=planControls()+planTabsHtml()+'<div class="pt-content">'+content+'</div>';
  wirePlan(host);if(idx>=0&&typeof ctx.drawMap==='function')ctx.drawMap('planDayMap',planDayPoints(all[idx],idx),17);if(idx>=0)planFetchSummary(all[idx],idx);planSave();
}
return {PLAN:PLAN,PLANNER:PLANNER,render:renderPlan,save:planSave,share:doSharePlan,plannerUrl:plannerUrl,str:plt,SHARE_IC:SHARE_IC,PRINT_IC:PRINT_IC,_day:function(i){sync();return planDay(i,PLAN.days);}};
}
if(window.GUEST)GUEST.tables('planner',function(){return {STR:STR};});   // the other nine languages (/assets/guest-i18n.js)
window.StayPlanner={create:create,STR:STR,LANGS:LANGS};
})();
