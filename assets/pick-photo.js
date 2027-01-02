/* The photo of a recommendation ("pick") in the hotel and apartment dashboards (owner, 2 Jan 2027): a click on its square opens a
   small chooser — our own 3 photos of that category (img/picks/<kind>-<n>.jpg, the ones the guest pages show when a pick has no
   photo), "Paste a link to a photo" (the backend's photo_from_link copies it ONCE into
   our storage, so guest pages never load another site's image) and, when it has one, "Remove this photo". The choice is the pick's
   `img`, saved with the page; removing sets its = -1, so the backend never fills it again from the place's website.
   ONE copy for both dashboards: PickPhoto.wire(container, { fromLink(url) → Promise<{ url } | { error }> }). No upload of
   our own photos of places nearby (owner, 2 Jan 2027). */
(function () {
  var KINDS = { dinner: 1, coffee: 1, bar: 1, supermarket: 1, bakery: 1, pharmacy: 1, transport: 1, other: 1 };
  var N = 3, SITE = 'https://theshou.com';
  var T = function (s) { return window.T ? window.T(s) : s; };   // the page's translations (assets/i18n.js)
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  function stock(kind) {
    var k = kind === 'breakfast' ? 'coffee' : KINDS[kind] ? kind : 'other', out = [];
    for (var i = 1; i <= N; i++) out.push(SITE + '/img/picks/' + k + '-' + i + '.jpg');
    return out;
  }
  function thumb(url) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'pk-thumb';
    b.title = T('Change or remove this photo'); b.style.backgroundImage = "url('" + String(url).replace(/'/g, '%27') + "')";
    return b;
  }
  function empty() {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'pk-nothumb'; b.title = T('Choose a photo');
    return b;
  }
  var box = null, OPT = {};
  function close() { if (box) { box.remove(); box = null; } }
  function open(el) {
    close();
    var row = el.closest('.pick-row'), grp = el.closest('.pick-grp'); if (!row) return;
    var kind = (grp && grp.getAttribute('data-k')) || 'other', cur = row.getAttribute('data-img') || '';
    box = document.createElement('div'); box.className = 'pk-choose'; box.setAttribute('role', 'dialog');
    box.innerHTML = '<div class="pk-ch-t">' + esc(T('Choose a photo')) + '</div><div class="pk-ch-g"></div>'
      + (OPT.fromLink ? '<form class="pk-ch-ln"><input type="url" placeholder="' + esc(T('Or paste a link to a photo')) + '" maxlength="500">'
        + '<button type="submit">' + esc(T('Use')) + '</button></form>' : '')
      + '<div class="pk-ch-msg" aria-live="polite"></div>'
      + (cur ? '<button type="button" class="pk-ch-rm">' + esc(T('Remove this photo')) + '</button>' : '');
    var g = box.querySelector('.pk-ch-g'), msgEl = box.querySelector('.pk-ch-msg');
    stock(kind).forEach(function (u) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'pk-ch-i' + (u === cur ? ' on' : '');
      b.style.backgroundImage = "url('" + u + "')"; b.setAttribute('data-url', u); g.appendChild(b);
    });
    function set(url) {
      var sq = row.querySelector('.pk-thumb, .pk-nothumb');
      if (url) { row.setAttribute('data-img', url); row.removeAttribute('data-its'); if (sq) sq.parentNode.replaceChild(thumb(url), sq); }
      else { row.setAttribute('data-img', ''); row.setAttribute('data-its', '-1'); if (sq) sq.parentNode.replaceChild(empty(), sq); }
      close();
    }
    function wait(p) {
      msgEl.textContent = T('Loading…'); msgEl.className = 'pk-ch-msg';
      p.then(function (r) { if (r && r.url) set(r.url); else { msgEl.textContent = (r && r.error) || T('That did not work. Please try again.'); msgEl.className = 'pk-ch-msg err'; } },
        function () { msgEl.textContent = T('That did not work. Please try again.'); msgEl.className = 'pk-ch-msg err'; });
    }
    box.addEventListener('click', function (e) {
      var i = e.target.closest('.pk-ch-i'), rm = e.target.closest('.pk-ch-rm');
      if (i) set(i.getAttribute('data-url')); else if (rm) set('');
    });
    var fm = box.querySelector('.pk-ch-ln');
    if (fm) fm.onsubmit = function (e) {
      e.preventDefault(); var v = fm.querySelector('input').value.trim();
      if (!/^https?:\/\/\S+$/i.test(v)) { msgEl.textContent = T('Paste the address of the photo itself (JPEG, PNG or WebP).'); msgEl.className = 'pk-ch-msg err'; return; }
      wait(OPT.fromLink(v));
    };
    document.body.appendChild(box);
    var rc = el.getBoundingClientRect(), w = box.offsetWidth;
    box.style.top = (window.scrollY + rc.bottom + 6) + 'px';
    box.style.left = Math.max(8, Math.min(window.scrollX + rc.left, window.scrollX + document.documentElement.clientWidth - w - 8)) + 'px';
  }
  var css = '.pk-nothumb{cursor:pointer;background:transparent;padding:0}.pk-nothumb:hover{opacity:1;border-color:currentColor}'
    + '.pk-thumb::after{content:"✎"!important}'
    + '.pk-choose{position:absolute;z-index:60;background:#fff;color:#1a1a1a;border:1px solid rgba(0,0,0,.14);border-radius:12px;'
    + 'box-shadow:0 10px 30px rgba(0,0,0,.18);padding:10px;width:288px;max-width:calc(100vw - 16px);font-size:13px;text-align:start}'
    + '.pk-ch-t{font-weight:600;font-size:14px;margin:0 2px 8px}.pk-ch-g{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}'
    + '.pk-ch-i{aspect-ratio:3/2;border-radius:8px;border:2px solid transparent;background-size:cover;background-position:center;cursor:pointer;padding:0}'
    + '.pk-ch-i.on,.pk-ch-i:hover{border-color:#ff3d8b}'
    + '.pk-ch-rm{display:block;margin-top:8px;width:100%;box-sizing:border-box;background:none;border:1px solid rgba(0,0,0,.14);border-radius:8px;'
    + 'padding:7px;font:inherit;text-align:center;cursor:pointer;color:inherit}'
    + '.pk-ch-ln{display:flex;gap:6px;margin-top:8px}.pk-ch-ln input{flex:1;min-width:0;border:1px solid rgba(0,0,0,.14);border-radius:8px;padding:7px;font:inherit}'
    + '.pk-ch-ln button{border:0;border-radius:8px;padding:7px 11px;background:#1a1a1a;color:#fff;font:inherit;cursor:pointer}'
    + '.pk-ch-msg{margin-top:6px;min-height:0}.pk-ch-msg:empty{display:none}.pk-ch-msg.err{color:#c0163f}';
  window.PickPhoto = {
    stock: stock,
    wire: function (root, opt) {
      if (opt) OPT = opt;
      if (!root || root._pickPhoto) return; root._pickPhoto = true;
      var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
      root.addEventListener('click', function (e) {
        var sq = e.target.closest && e.target.closest('.pk-thumb, .pk-nothumb'); if (!sq || !root.contains(sq)) return;
        e.preventDefault(); e.stopPropagation(); open(sq);
      }, true);
      document.addEventListener('click', function (e) { if (box && !box.contains(e.target) && !(e.target.closest && e.target.closest('.pk-thumb, .pk-nothumb'))) close(); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    }
  };
})();
