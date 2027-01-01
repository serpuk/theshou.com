/* "Tips and payments" — ONE section for every kind of place (tips-fees step 3, 1 Jan 2027, owner: "a unified experience for all types of
   places"). Hotels (hotels/dashboard.html) and every other place, holiday apartments too (tips/dashboard.html), draw the same steps in the same order with it:
   company details → Mollie → guests can tip → what the team gets. Each page only translates its own API answer into `st` / `rep` and
   passes what a button does; nothing here calls an API or knows a place type. Every text is escaped.

   ShouTips.render(el, st, rep, on)
     st   { word: 'hotel' | 'place', allowed, enabled, testmode, feePct, online, uk, ro, details: { ready, reason, mine } | null,
            connection: { org, ready } | null,
            page: 'my page' (the words after "on"), soon: tips not open here yet, extras: { open, testmode } (apartments: paid extras, same Mollie account) }
     rep  null (loading / none) | { periodWord, period, periods: [{ v, label }], currency, tips, count, fees, testmode, extra: [cents, label],
            lines: [{ person, label, count, cents }], messages: [{ message, from }], places: [{ name, count, cents }], extras: [{ when, label, place, cents, currency, testmode, guest, contact, note }], statement, csv, tipsCsv, file, note }
     on   { connect(signup), disconnect(), online(bool), period(v) } → each may return a promise of an error text ('' = fine) */
(function(){
  var CSS='.ts-step{display:grid;grid-template-columns:30px 1fr;gap:0 12px;padding:14px 0;border-top:1px solid var(--line)}.ts-step:first-of-type{border-top:0;padding-top:4px}'
    +'.ts-step>div{min-width:0}.ts-n{width:28px;height:28px;border-radius:50%;border:1.5px solid var(--line);display:grid;place-items:center;font-weight:700;font-size:13.5px;color:var(--soft);background:#fff}.ts-step.done .ts-n{background:#def3ea;border-color:#def3ea;color:#0a5c42}'
    +'.ts-step h3{font-size:15.5px;margin:3px 0 4px;font-family:inherit;font-weight:700;letter-spacing:0;color:var(--ink)}.ts-step p{font-size:13.5px;margin:0 0 8px;color:var(--soft)}.ts-step p b{color:var(--ink)}.ts-step p:last-child{margin-bottom:0}'
    +'.ts-step a{color:inherit;text-decoration:underline}.ts-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:8px 0}.ts-btn{font:inherit;font-weight:700;font-size:14px;min-height:42px;padding:9px 15px;border-radius:11px;border:1px solid var(--line);background:#fff;color:var(--ink);cursor:pointer}.ts-btn.go{background:var(--ink);color:#fff;border-color:var(--ink)}.ts-btn:disabled{opacity:.5;cursor:default}'
    +'.ts-chk{display:flex;gap:9px;align-items:center;font-size:14.5px;min-height:40px;cursor:pointer}.ts-chk input{width:18px;height:18px;flex:none;margin:0}.ts-test{display:inline-block;font-size:12px;font-weight:700;padding:3px 10px;border-radius:999px;background:#fff0dc;color:#8a4a06}'
    +'.ts-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(96px,1fr));gap:8px;margin:10px 0}.ts-kpis div{border:1px solid var(--line);border-radius:12px;padding:10px;font-size:12.5px;color:var(--soft);background:#fff}.ts-kpis b{display:block;font-size:18px;color:var(--ink);font-variant-numeric:tabular-nums}'
    +'.ts-tbl{width:100%;border-collapse:collapse;font-size:14px;margin:0 0 10px}.ts-tbl td,.ts-tbl th{padding:8px 4px;border-top:1px solid var(--line);text-align:left}.ts-tbl th{font-size:12.5px;color:var(--soft);font-weight:600;border-top:0}.ts-tbl .n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}.ts-tbl small{color:var(--soft);font-size:inherit}'
    +'.ts-sel{font:inherit;font-size:15px;padding:9px 11px;border:1px solid var(--line);border-radius:11px;background:#fff;min-height:42px;max-width:100%;width:auto;margin:0}.ts-say{border-left:3px solid var(--line);padding:2px 0 2px 12px;margin:0 0 10px;font-size:14px;overflow-wrap:anywhere;white-space:pre-line}.ts-say small{display:block;color:var(--soft)}'
    +'.ts-msg{font-size:13.5px;margin:8px 0 0;color:#0b7268}.ts-msg.err{color:#b91c3c}.ts-msg:empty{display:none}';
  function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function money(c,cur){ try{ return new Intl.NumberFormat('en-GB',{style:'currency',currency:cur||'EUR'}).format((c||0)/100); }catch(e){ return ((c||0)/100).toFixed(2)+' '+(cur||''); } }
  function step(n,done,title,body){ return '<div class="ts-step'+(done?' done':'')+'" data-step="'+n+'"><span class="ts-n" aria-hidden="true">'+(done?'✓':n)+'</span><div><h3 class="ts-h">'+title+(done?'<span style="position:absolute;clip-path:inset(50%)"> (done)</span>':'')+'</h3>'+body+'</div></div>'; }
  function download(text,name){ var a=document.createElement('a'); a.href=URL.createObjectURL(new Blob(['\ufeff'+(text||'')],{type:'text/csv;charset=utf-8'})); a.download=name; document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); },500); }

  function details(st){ var d=st.details;
    if(d.ready) return '<p>Your company and VAT details are complete. <a href="/signin#account">See or change them</a></p>';
    if(!d.mine) return '<p id="tsDetails"><b>Company and VAT details are missing.</b> Guests can only pay real tips once the person who added this '+esc(st.word)+' to Shou has filled them in.</p>';
    return '<p id="tsDetails"><b>'+(d.reason==='vat'?'Your VAT number still has to be confirmed.':'Add your company and VAT details.')+'</b> Guests can only pay real tips once they are complete. <a href="/signin#account">Open your account</a></p>'; }
  function mollie(st){ var c=st.connection;
    if(!c) return '<p>Guests pay by card, Bancontact or Apple Pay. The money goes straight to <b>your own Mollie account</b>: Shou never holds it.'+(st.extras?' One account for tips and for the extras guests pay online.':'')+'</p>'
      +(st.ro?'<p>Admin view is read-only.</p>':'<div class="ts-row"><button type="button" class="ts-btn go" id="tsConnect">Connect Mollie</button><button type="button" class="ts-btn" id="tsSignup">No Mollie account? Create one</button></div>');
    return '<p>Connected'+(c.org?' to <b>'+esc(c.org)+'</b>':'')+'. Tips '+(st.extras?'and paid extras ':'')+'go straight to this account: Shou never holds the money.'+(c.ready?'':' <b>Mollie still has to finish checking your account, or it has no website profile yet.</b> Tips start once that’s done.')+'</p>'
      +(st.ro?'':'<button type="button" class="ts-btn" id="tsDisc">Disconnect Mollie</button>'); }
  function toggle(st){ if(st.soon) return '<p id="tsSoonTips">Online tips open for new places soon. You can set up who receives them now.</p>';
    var need=!st.testmode&&st.details&&!st.details.ready, off=st.ro||!st.connection||(need&&!st.online);
    return '<label class="ts-chk"><input type="checkbox" id="tsOnline"'+(st.online?' checked':'')+(off?' disabled':'')+'> Guests can leave a tip '+esc(st.page||'on my page')+'</label>'
      +'<p>Guests pay a '+esc(st.feePct)+'% Shou service fee on top and see it before they pay, so your team gets the whole tip. Mollie’s own payment fee is charged to your Mollie account.</p>'
      +(off&&!st.ro?'<p>'+(!st.connection?'Connect Mollie first.':'Complete your company details first.')+'</p>':'')
      +(st.uk?'<p id="tsUk">🇬🇧 UK Tips Act: every tip must reach your workers in full by the end of the following month. Mollie’s payment fee is your cost: don’t take it from staff tips. Keep a written tipping policy, and these tip records for 3 years.</p>':''); }
  function report(r){ if(!r) return '<p>Your tips show here once guests start tipping.</p>';
    var cur=r.currency||'EUR', s=r.statement, h='<div class="ts-row"><label for="tsPeriod" style="font-size:13.5px">'+esc(r.periodWord)+'</label><select class="ts-sel" id="tsPeriod">'+r.periods.map(function(p){ return '<option value="'+esc(p.v)+'"'+(p.v===r.period?' selected':'')+'>'+esc(p.label)+'</option>'; }).join('')+'</select>'+(r.testmode?'<span class="ts-test">Test payments</span>':'')+'</div>'
      +'<div class="ts-kpis"><div><b>'+esc(money(r.tips,cur))+'</b>for your team</div><div><b>'+(r.count||0)+'</b>tip'+(r.count===1?'':'s')+'</div><div><b>'+esc(money(r.fees,cur))+'</b>Shou service fee</div>'+(r.extra?'<div><b>'+esc(money(r.extra[0],cur))+'</b>'+esc(r.extra[1])+'</div>':'')+'</div>';
    if(r.lines.length) h+='<table class="ts-tbl"><thead><tr><th>Who</th><th class="n">Tips</th><th class="n">Amount</th></tr></thead><tbody>'+r.lines.map(function(l){ return '<tr><td>'+(l.person?esc(l.person)+' <small>· '+esc(l.label)+'</small>':'<b>'+esc(l.label)+'</b>'+(l.total?' <small>(team total)</small>':''))+'</td><td class="n">'+l.count+'</td><td class="n">'+esc(money(l.cents,cur))+'</td></tr>'; }).join('')+'</tbody></table>'
      +'<div class="ts-row"><button type="button" class="ts-btn" id="tsCsv">Download for payroll (CSV)</button>'+(r.tipsCsv?'<button type="button" class="ts-btn" id="tsAll">Every tip (CSV)</button>':'')+'</div><p>Pass the tips to your staff through payroll. “Every tip” lists each one with its date, amount, fee and Mollie reference, for your cash register and records.</p>';
    else h+='<p>No tips in this '+esc(r.periodWord.toLowerCase())+'.</p>';
    if(r.places&&r.places.length>1) h+='<table class="ts-tbl" id="tsPlaces"><thead><tr><th>Apartment</th><th class="n">Tips</th><th class="n">Amount</th></tr></thead><tbody>'+r.places.map(function(p){ return '<tr><td>'+esc(p.name)+'</td><td class="n">'+p.count+'</td><td class="n">'+esc(money(p.cents,cur))+'</td></tr>'; }).join('')+'</tbody></table>';
    if(s&&s.fees) h+='<p id="tsFees">Shou’s service fee: '+esc(money(s.fees,cur))+(s.net==null?'':s.rate?' (net '+esc(money(s.net,cur))+' + VAT '+esc(s.rate)+'% '+esc(money(s.vat,cur))+')':' (0% VAT'+(s.mention?', '+esc(s.mention):'')+')')+', already collected by Mollie.'+(s.testmode?' Test payments: no money moved.':' The monthly invoice is in <a href="/signin#account">your account</a>.')+'</p>';
    if(r.messages&&r.messages.length) h+='<h3 style="margin-top:12px">What guests wrote</h3>'+r.messages.map(function(m){ return '<div class="ts-say">'+esc(m.message||'')+'<small>'+esc(m.from||'')+'</small></div>'; }).join('');
    if(r.note) h+='<p>'+esc(r.note)+'</p>';
    return h; }

  // Apartments: the extras guests paid online, every apartment, latest first.
  function extras(st,rep){ var l=(rep&&rep.extras)||[], h='<p>In each apartment, under Extras, choose which ones guests can pay online. Shou’s '+esc(st.feePct)+'% service fee comes out of the price.</p>';
    if(!st.extras.open) return h+'<p>Paying online opens for new places soon. Until then guests send you a request.</p>';
    if(!l.length) return h+'<p>Nothing paid online yet.</p>';
    return h+'<table class="ts-tbl"><thead><tr><th>Extra</th><th class="n">Paid</th></tr></thead><tbody>'+l.map(function(x){ var d=new Date(x.when), who=[x.place,x.guest,x.contact].filter(Boolean).join(' · ');
      return '<tr><td style="overflow-wrap:anywhere"><b>'+esc(x.label)+'</b>'+(x.testmode?' <span class="ts-test">Test</span>':'')+'<br><small>'+esc((isNaN(d)?'':d.toLocaleDateString('en-GB',{day:'numeric',month:'short'})+' · ')+who)+(x.note?'<br>'+esc(x.note):'')+'</small></td><td class="n">'+esc(money(x.cents,x.currency))+'</td></tr>'; }).join('')+'</tbody></table>'; }

  function render(el,st,rep,on){
    if(!document.getElementById('tsCss')){ var c=document.createElement('style'); c.id='tsCss'; c.textContent=CSS; document.head.appendChild(c); }
    if(!st.allowed||!st.enabled){ el.innerHTML='<p id="tsSoon" style="font-size:14px;color:var(--soft);margin:0">'+(st.allowed?'Online tips aren’t available here yet.':'Online tips open for new places soon. You can set up your team now; we write to you when it’s your turn.')+'</p>'; return; }
    var n=0, h=st.testmode?'<p style="font-size:13.5px;margin:0 0 6px;color:var(--soft)"><span class="ts-test">Test mode</span> You can try everything, but no real money moves.</p>':'';
    if(st.details) h+=step(++n,st.details.ready,'Your company details',details(st));
    h+=step(++n,!!(st.connection&&st.connection.ready),'Your Mollie account',mollie(st));
    h+=step(++n,!!(st.online&&st.connection&&st.connection.ready),'Let guests tip',toggle(st));
    h+=step(++n,false,'Tips for your team',report(rep));
    if(st.extras) h+=step(++n,false,'Extras paid online',extras(st,rep));
    el.innerHTML=h+'<p class="ts-msg" id="tsMsg" role="status"></p>';
    var q=function(id){ return el.querySelector('#'+id); };
    function run(b,p){ if(b) b.disabled=true; Promise.resolve(p).then(function(err){ if(err){ if(b) b.disabled=false; say(err,true); } }); }
    if(q('tsConnect')) q('tsConnect').onclick=function(){ run(this,on.connect(false)); };
    if(q('tsSignup')) q('tsSignup').onclick=function(){ run(this,on.connect(true)); };
    if(q('tsDisc')) q('tsDisc').onclick=function(){ if(confirm('Disconnect Mollie? Guests can’t leave tips'+(st.extras?' or pay extras online':'')+' until you connect it again.')) run(this,on.disconnect()); };
    if(q('tsOnline')) q('tsOnline').onchange=function(){ var c=this, want=c.checked; c.disabled=true;
      Promise.resolve(on.online(want)).then(function(err){ c.disabled=false; if(err){ c.checked=!want; say(err,true); } else say(want?'Guests can leave a tip.':'Tips are switched off.'); }); };
    if(q('tsPeriod')) q('tsPeriod').onchange=function(){ on.period(this.value); };
    if(q('tsCsv')) q('tsCsv').onclick=function(){ download(rep.csv,rep.file+'.csv'); };
    if(q('tsAll')) q('tsAll').onclick=function(){ download(rep.tipsCsv,rep.file+'-every-tip.csv'); };
  }
  function say(t,err){ var m=document.getElementById('tsMsg'); if(m){ m.textContent=t||''; m.className='ts-msg'+(err?' err':''); } }
  // Back from Mollie's sign-in (?tips=ok|noprofile|denied|error|expired): the words, the address bar cleaned. → '' when not.
  function back(){ var u=new URL(location.href), v=u.searchParams.get('tips'); if(!v) return null; u.searchParams.delete('tips'); history.replaceState({},'',u.pathname+u.search+u.hash);
    return { ok:v==='ok', text:{ok:'Mollie is connected. Now tick “Guests can leave a tip”.',noprofile:'Mollie is connected, but your account has no website profile yet. Add one in Mollie, then connect again.',denied:'Nothing was connected.'}[v]||'The Mollie connection didn’t complete. Please try again.' }; }
  function mollieUrl(u){ return /^https:\/\/([a-z]+\.)?mollie\.com\//.test(u||''); }
  window.ShouTips={ render:render, say:say, back:back, mollieUrl:mollieUrl };
})();
