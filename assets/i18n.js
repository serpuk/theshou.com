/* Languages of the service pages (owner, 1 Jan 2027: every service page in 16 languages, chosen by the person). Loaded in <head>:
     <script src="/assets/i18n.js" data-dict="places"></script>   (data-dict = the dictionaries of this page; data-fixed="en" = English only)
   The ENGLISH TEXT IS THE KEY. assets/i18n/<dict>.<lang>.js calls I18N.add({ 'English text': 'translation', … }). A missing one shows English;
   the render check "translations complete" fails on it (and on lost {names}, tags, or a wrong number of plural forms).
     T('Hello {name}', { name: x })          → text; values are put in as they are: the CALLER escapes what goes into HTML
     T.n('{n} tip|{n} tips', n, { … })       → plural; a translation has one form per FORMS entry of its language, split by |
     T.s(text)                               → a sentence from the server: looked up as it is, or through a key with {names}
     T.date(ymdOrDate, options) · T.money(cents, currency) · T.country('BE')
   Static text: I18N.page() (called just before the page's own script) translates every element's text, title, aria-label and placeholder
   whose English is in the dictionary. data-no-i18n = leave alone. <span data-lang-menu></span> becomes the language menu.
   Language: ?lang= → the choice kept in this browser (shou_lang) → the browser's → English. The sign-in page keeps the choice on the account:
   the LATEST choice wins on every device (pending / kept below). */
(function(){
  var NAMES={en:'English',fr:'Français',nl:'Nederlands',de:'Deutsch',es:'Español',it:'Italiano',pt:'Português',pl:'Polski',ro:'Română',el:'Ελληνικά',tr:'Türkçe',uk:'Українська',ar:'العربية',zh:'中文',ja:'日本語',th:'ไทย'};
  // Plural forms, in the order a translation lists them. Languages not named here: one|other.
  var FORMS={pl:['one','few','many'],uk:['one','few','many'],ro:['one','few','other'],ar:['zero','one','two','few','many','other'],zh:['other'],ja:['other'],th:['other']};
  var LOC={en:'en-GB',fr:'fr-BE',nl:'nl-BE',de:'de-DE',es:'es-ES',it:'it-IT',pt:'pt-PT',pl:'pl-PL',ro:'ro-RO',el:'el-GR',tr:'tr-TR',uk:'uk-UA',ar:'ar-u-nu-latn-ca-gregory',zh:'zh-CN',ja:'ja-JP',th:'th-TH-u-ca-gregory-nu-latn'};
  var KEY='shou_lang', me=document.currentScript, D={}, PAT=null, seen=null;
  function known(l){ l=String(l||'').toLowerCase().slice(0,2); return Object.prototype.hasOwnProperty.call(NAMES,l)?l:''; }
  function stored(){ try{ return known(localStorage.getItem(KEY)); }catch(e){ return ''; } }
  var asked=''; try{ asked=known(new URLSearchParams(location.search).get('lang')); if(asked&&asked!==stored()){ localStorage.setItem(KEY,asked); localStorage.setItem(KEY+'_new','1'); } }catch(e){}
  var fixed=me&&me.getAttribute('data-fixed'), lang=fixed||asked||stored();
  if(!lang){ var nav=navigator.languages||[navigator.language]; for(var i=0;i<nav.length&&!lang;i++) lang=known(nav[i]); }
  lang=lang||'en';
  function fill(s,v){ return v?s.replace(/\{(\w+)\}/g,function(m,k){ return v[k]==null?m:String(v[k]); }):s; }
  function has(k){ return Object.prototype.hasOwnProperty.call(D,k); }
  function T(k,v){ return fill(has(k)?D[k]:k,v); }
  T.n=function(k,n,v){
    var f=(has(k)?D[k]:k).split('|'), cat='other', names=has(k)?(FORMS[lang]||['one','other']):['one','other'];
    try{ cat=new Intl.PluralRules(has(k)?lang:'en').select(n); }catch(e){ cat=n===1?'one':'other'; }
    var i=names.indexOf(cat); if(i<0||i>=f.length) i=f.length-1;
    return fill(f[i],Object.assign({n:n},v||{}));
  };
  T.s=function(s){
    if(!s||lang==='en'||typeof s!=='string') return s;
    if(has(s)) return D[s];
    if(!PAT) PAT=Object.keys(D).filter(function(k){ return /\{\w+\}/.test(k)&&k.indexOf('|')<0&&k.replace(/\{\w+\}/g,'').trim().length>7; }).sort(function(a,b){ return b.replace(/\{\w+\}/g,'').length-a.replace(/\{\w+\}/g,'').length; })
      .map(function(k){ var names=[]; return { k:k, names:names, re:new RegExp('^'+k.split(/(\{\w+\})/).map(function(p){ var m=/^\{(\w+)\}$/.exec(p); if(m){ names.push(m[1]); return '(.+?)'; } return p.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'); }).join('')+'$') }; });
    for(var i=0;i<PAT.length;i++){ var m=PAT[i].re.exec(s); if(m){ var v={}; PAT[i].names.forEach(function(n,x){ v[n]=m[x+1]; }); return fill(D[PAT[i].k],v); } }
    return s;
  };
  T.date=function(d,o){ var x=d instanceof Date?d:new Date(/^\d{4}-\d{2}-\d{2}$/.test(d||'')?d+'T12:00:00':d); if(isNaN(x)) return ''; try{ return x.toLocaleDateString(LOC[lang],o); }catch(e){ return x.toLocaleDateString('en-GB',o); } };
  T.money=function(c,cur){ try{ return new Intl.NumberFormat(LOC[lang],{style:'currency',currency:cur||'EUR',currencyDisplay:'narrowSymbol'}).format((c||0)/100); }catch(e){ return ((c||0)/100).toFixed(2)+' '+(cur||'EUR'); } };
  T.country=function(cc){ cc=String(cc||'BE').toUpperCase(); try{ return new Intl.DisplayNames([lang],{type:'region'}).of(cc)||cc; }catch(e){ return cc; } };
  T.lang=lang; T.locale=LOC[lang];

  // ---- static text -----------------------------------------------------------------------------------------
  var squash=function(s){ return String(s).replace(/\s+/g,' ').trim(); }, letters=/[A-Za-z]{2}/, ATTRS=['placeholder','title','aria-label','alt'];
  function note(k){ if(seen&&letters.test(k)) seen[k]=1; }
  function walk(el){
    if(el.nodeType!==1||/^(SCRIPT|STYLE|IFRAME|SVG|svg)$/.test(el.tagName)||el.hasAttribute('data-no-i18n')) return;
    var keyed=el.hasAttribute('data-i');   // the apartments dashboard fills data-i / data-i-ph / data-i-title itself, from its own list
    ATTRS.forEach(function(a){ var v=el.getAttribute(a); if(!v||el.hasAttribute(a==='placeholder'?'data-i-ph':'data-i-'+a)) return; v=squash(v); note(v); if(has(v)) el.setAttribute(a,D[v]); });
    if(keyed) return;
    var own=false; for(var c=el.firstChild;c;c=c.nextSibling) if(c.nodeType===3&&letters.test(c.nodeValue)) own=true;
    // A sentence with only inline marks inside (bold, a link, a line break) is ONE text; anything with controls in it is taken piece by piece.
    if(own&&!el.querySelector('button,input,select,textarea,label,p,div,ul,li,[data-no-i18n],[id]')){ var h=squash(el.innerHTML); note(h); if(has(h)) el.innerHTML=D[h]; return; }
    for(var n=el.firstChild,next;n;n=next){ next=n.nextSibling;
      if(n.nodeType===1) walk(n);
      else if(n.nodeType===3&&letters.test(n.nodeValue)){ var k=squash(n.nodeValue); note(k); if(has(k)) n.nodeValue=n.nodeValue.replace(/^(\s*)[\s\S]*?(\s*)$/,function(m,a,b){ return a+D[k]+b; }); } }
  }
  // Long hints end in "…"; Latin names and addresses keep their own order inside Arabic fields.
  document.head.insertAdjacentHTML('beforeend','<style>input:placeholder-shown{text-overflow:ellipsis}[dir=rtl] input,[dir=rtl] textarea{unicode-bidi:plaintext;text-align:right}</style>');
  function menu(host){
    var s=document.createElement('select'); s.id='langMenu'; s.setAttribute('aria-label','Language'); s.setAttribute('data-no-i18n','');
    s.style.cssText='font:inherit;font-size:14px;min-height:38px;max-width:132px;padding:6px 8px;border-radius:10px;border:1px solid rgba(128,128,128,.45);background:#fff;color:#1a1622';
    Object.keys(NAMES).forEach(function(l){ var o=document.createElement('option'); o.value=l; o.textContent=NAMES[l]; o.lang=l; if(l===lang) o.selected=true; s.appendChild(o); });
    s.onchange=function(){ I18N.choose(s.value); };
    host.textContent=''; host.appendChild(s);
  }
  var I18N=window.I18N={ names:NAMES, forms:FORMS, lang:lang, dict:D, stored:stored,
    // A choice the account doesn't have yet (made signed out, or on a page without the account). kept() = the account has it now.
    pending:function(){ try{ return localStorage.getItem(KEY+'_new')?stored():''; }catch(e){ return ''; } }, kept:function(){ try{ localStorage.removeItem(KEY+'_new'); }catch(e){} },
    add:function(o){ for(var k in o) if(Object.prototype.hasOwnProperty.call(o,k)) D[k]=o[k]; PAT=null; },
    // A choice: kept in this browser, told to the page (the sign-in page keeps it on the account), then the page opens again in it.
    choose:function(l,quiet){ l=known(l); if(!l||l===lang) return; try{ localStorage.setItem(KEY,l); if(quiet) localStorage.removeItem(KEY+'_new'); else localStorage.setItem(KEY+'_new','1'); }catch(e){}
      var go=function(){ var u=new URL(location.href); if(u.searchParams.has('lang')){ u.searchParams.delete('lang'); history.replaceState({},'',u.pathname+u.search+u.hash); } location.reload(); };
      var p=!quiet&&I18N.onchoose?I18N.onchoose(l):null; if(p&&p.then) Promise.race([p,new Promise(function(r){ setTimeout(r,1500); })]).then(go,go); else go(); },
    page:function(){ document.querySelectorAll('[data-lang-menu]').forEach(menu); walk(document.body); var t=squash(document.title); note(t); if(has(t)) document.title=D[t]; document.documentElement.classList.remove('i18n-wait'); },
    // The checks: every static English text of this page.
    collect:function(){ seen={}; walk(document.body); note(squash(document.title)); var k=Object.keys(seen); seen=null; return k; } };
  window.T=T;
  var root=document.documentElement; root.lang=lang; if(lang==='ar') root.dir='rtl';
  if(lang!=='en'&&me){ root.classList.add('i18n-wait');   // no flash of English: shown by page(), or after 3 s whatever happens
    document.write('<style>.i18n-wait body{visibility:hidden}</style>'+String(me.getAttribute('data-dict')||'').split(/\s+/).filter(Boolean).map(function(d){ return '<script src="/assets/i18n/'+d+'.'+lang+'.js"><\/script>'; }).join(''));
    setTimeout(function(){ root.classList.remove('i18n-wait'); },3000); }
})();
