/* The guest pages in 16 languages (owner, 2 Jan 2027): hotels/sample.html, apartments/u.html + sample.html, tips/venue.html, assets/stay-planner.js.
   Seven languages (en fr nl de es it uk) are written in the pages' own tables ({en:…,fr:…}). The other nine are assets/i18n/guest.<lang>.js, loaded only
   when a guest uses one: GUEST.add({ 'English text': 'translation' }, word lists); the ENGLISH TEXT of a table is the key ('Open@ML.open' = only in that table: one
   English word, two meanings). Loading fills every registered table with that language, so the pages keep reading TABLE[lang].
     GUEST.tables('page',function(){return {L:L,…};})   every {en:…} table of a page, by name (the nightly check finds a table that isn't listed)
     GUEST.use(lang,cb)      the language's texts, then cb() (at once for the seven; a failed load: cb() too, the texts stay English)
     GUEST.intent(lang,q) · .fault(lang,q) · .broken(lang,q)   what a typed question is about, from the nine languages' own word lists (the pages have the seven's)
     GUEST.first(saved,base) the language to open in: kept choice → ?lang= → the phone's languages → base → English */
(function(){
  var OWN=['en','fr','nl','de','es','it','uk'];
  var NAMES={en:'English',fr:'Français',nl:'Nederlands',de:'Deutsch',es:'Español',it:'Italiano',pt:'Português',pl:'Polski',ro:'Română',el:'Ελληνικά',tr:'Türkçe',uk:'Українська',ar:'العربية',zh:'中文',ja:'日本語',th:'ไทย'};
  var LOC={en:'en-GB',fr:'fr-BE',nl:'nl-BE',de:'de-DE',es:'es-ES',it:'it-IT',uk:'uk-UA',pt:'pt-PT',pl:'pl-PL',ro:'ro-RO',el:'el-GR',tr:'tr-TR',ar:'ar-u-nu-latn-ca-gregory',zh:'zh-CN',ja:'ja-JP',th:'th-TH-u-ca-gregory-nu-latn'};
  var v3=function(a,b,c){return '<svg viewBox="0 0 3 2" preserveAspectRatio="none"><rect width="1" height="2" fill="'+a+'"/><rect width="1" height="2" x="1" fill="'+b+'"/><rect width="1" height="2" x="2" fill="'+c+'"/></svg>';};
  var box=function(s){return '<svg viewBox="0 0 30 20" preserveAspectRatio="none">'+s+'</svg>';};
  var FLAGS={pl:box('<rect width="30" height="10" fill="#fff"/><rect width="30" height="10" y="10" fill="#DC143C"/>'),ro:v3('#002B7F','#FCD116','#CE1126'),
    pt:box('<rect width="12" height="20" fill="#060"/><rect width="18" height="20" x="12" fill="#F00"/><circle cx="12" cy="10" r="4" fill="#FF0"/><circle cx="12" cy="10" r="2.2" fill="#fff"/>'),
    el:box('<rect width="30" height="20" fill="#0D5EAF"/><path d="M0 3.3h30M0 7.8h30M0 12.2h30M0 16.7h30" stroke="#fff" stroke-width="2.2"/><rect width="11" height="11" fill="#0D5EAF"/><path d="M5.5 0v11M0 5.5h11" stroke="#fff" stroke-width="2.2"/>'),
    tr:box('<rect width="30" height="20" fill="#E30A17"/><circle cx="11" cy="10" r="5" fill="#fff"/><circle cx="12.3" cy="10" r="4" fill="#E30A17"/><path d="M18.6 7.6l-.1 1.9-1.8.5 1.8.6.1 1.8 1.1-1.5 1.8.6-1.1-1.5 1.1-1.5-1.8.6z" fill="#fff"/>'),
    zh:box('<rect width="30" height="20" fill="#EE1C25"/><path d="M5 2.5l.9 2.7h2.8L6.4 6.9l.9 2.6L5 7.9 2.7 9.5l.9-2.6-2.3-1.7h2.8z" fill="#FF0"/>'),
    ja:box('<rect width="30" height="20" fill="#fff"/><circle cx="15" cy="10" r="6" fill="#BC002D"/>'),
    th:box('<rect width="30" height="20" fill="#A51931"/><rect width="30" height="13.4" y="3.3" fill="#F4F5F8"/><rect width="30" height="6.8" y="6.6" fill="#2D2A4A"/>'),
    ar:box('<rect width="30" height="20" fill="#0E9A8D"/><text x="15" y="15" font-size="13" font-weight="700" text-anchor="middle" fill="#fff">ع</text>')};
  // Word lists: { ask:{wifi:[…]}, fault:{heating:[…]}, broken:[…], fine:[…] }. Chinese, Japanese, Thai and Arabic match anywhere; the others at the start of a word ('bar$' = the whole word).
  var W={},W_={},ANY=/^(zh|ja|th|ar)$/;
  var plain=function(s){ return String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u064b-\u0652\u0640]/g,'').normalize('NFC').replace(/ł/g,'l').replace(/ı/g,'i').replace(/ς/g,'σ').replace(/[إأآ]/g,'ا').replace(/['’ʼ‘]/g,''); };
  function said(l,q,list){ var s=plain(q); if(!ANY.test(l)) s=' '+s.replace(/[^\p{L}\p{N}]+/gu,' ').trim()+' '; for(var i=0;i<(list||[]).length;i++){ var k=plain(list[i]); if(k&&s.indexOf(ANY.test(l)?k:' '+k.replace(/\$$/,' '))>=0) return true; } return false; }
  function which(l,q,o){ for(var k in o||{}) if(said(l,q,o[k])) return k; return ''; }
  var D={},done={},waiting={},tables=[],has=function(o,k){return Object.prototype.hasOwnProperty.call(o,k);};
  function known(l){ l=String(l||'').toLowerCase().slice(0,2); return has(NAMES,l)?l:''; }
  function tr(d,s,at){ return has(d,s+'@'+at)?d[s+'@'+at]:has(d,s)?d[s]:s; }
  function copy(d,v,at){ if(typeof v==='string') return tr(d,v,at); if(Array.isArray(v)) return v.map(function(x,i){ return copy(d,x,at+'.'+i); });
    if(v&&typeof v==='object'&&!(v instanceof RegExp)){ var o={}; for(var k in v) o[k]=copy(d,v[k],at+'.'+k); return o; } return v; }
  // A table = an object with `en` and `fr`; it may sit inside another (INFO_K.wifi).
  function each(o,at,f){ if(!o||typeof o!=='object') return; if(has(o,'en')&&has(o,'fr')) f(o,at); else for(var k in o) each(o[k],at+'.'+k,f); }
  function fill(l){ var d=D[l]; if(!d) return; tables.forEach(function(t){ var o=t(); for(var n in o) each(o[n],n,function(x,at){ x[l]=copy(d,x.en,at); }); }); }
  var G=window.GUEST={ OWN:OWN, NAMES:NAMES, LOC:LOC, FLAGS:FLAGS, known:known,
    add:function(o,w){ G._got=o; W_.got=w||{}; },
    tables:function(name,f){ tables.push(f); G.list=G.list||{}; G.list[name]=f; Object.keys(done).forEach(fill); },
    use:function(l,cb){ l=known(l)||'en'; if(OWN.indexOf(l)>=0||done[l]) return cb();
      if(waiting[l]) return waiting[l].push(cb); waiting[l]=[cb];
      var s=document.createElement('script'), end=function(ok){ if(ok&&G._got){ D[l]=G._got; W[l]=W_.got; done[l]=1; fill(l); } G._got=null; var w=waiting[l]; delete waiting[l]; w.forEach(function(f){ f(); }); };
      s.src='/assets/i18n/guest.'+l+'.js'; s.onload=function(){ end(true); }; s.onerror=function(){ end(false); }; document.head.appendChild(s); },
    intent:function(l,q){ return which(l,q,(W[l]||{}).ask); }, fault:function(l,q){ return which(l,q,(W[l]||{}).fault); },
    // true = something is broken, false = the guest says all is well, null = no word for it
    broken:function(l,q){ var w=W[l]; return !w?null:said(l,q,w.fine)?false:said(l,q,w.broken)?true:null; },
    first:function(saved,base){ var q=''; try{ q=known(new URLSearchParams(location.search).get('lang')); }catch(e){} if(q) return q; if(known(saved)) return known(saved);
      var nav=navigator.languages&&navigator.languages.length?navigator.languages:[navigator.language]; for(var i=0;i<nav.length;i++) if(known(nav[i])) return known(nav[i]); return known(base)||'en'; },
    options:function(l){ return Object.keys(NAMES).map(function(k){ return '<option value="'+k+'" lang="'+k+'"'+(k===l?' selected':'')+'>'+NAMES[k]+'</option>'; }).join(''); },
    // Arabic runs right to left: arrows turn round, and its letters are joined, so never spaced out.
    rtl:function(){ return document.documentElement.dir==='rtl'; }, go:function(){ return G.rtl()?'←':'→'; },
    page:function(l){ var e=document.documentElement; e.lang=l; e.dir=l==='ar'?'rtl':'ltr';
      if(l==='ar'&&!document.getElementById('guestRtl')){ var s=document.createElement('style'); s.id='guestRtl';
        s.textContent='[dir=rtl] :not(.hname){letter-spacing:0!important}[dir=rtl] .mv-clip{direction:ltr}[dir=rtl] .mv-pane{direction:rtl}[dir=rtl] .svc-go{display:inline-block;transform:scaleX(-1)}[dir=rtl] .mv-nav{direction:ltr}[dir=rtl] :is(.wk-h,.wb-sec)::after{left:auto;right:0}[dir=rtl] :is(.hname,.wb-v,.depart,.pick-n,.pick-note,.pick-m .d,.bd-m,.vid-t,.t,.a,.qdesc,.venue,.exp-t,.exp-m,.xt-l,.xt-p,.qt-v,.inf-v,.msg,.mv-title,.mv-tx .v,.mv-desc){unicode-bidi:plaintext;text-align:right}'; document.head.appendChild(s); } },
    // The nightly checks: every English text of this page's tables → where it stands.
    texts:function(){ var out={}; tables.forEach(function(t){ var o=t(); for(var n in o) each(o[n],n,function(x,at){ (function go(v,p){ if(typeof v==='string') (out[v]=out[v]||[]).push(p); else if(v&&typeof v==='object'&&!(v instanceof RegExp)) for(var k in v) go(v[k],p+'.'+k); })(x.en,at); }); }); return out; } };
})();
