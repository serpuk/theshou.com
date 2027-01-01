/* shou — consent-gated Meta Pixel loader.
 *
 * GDPR-compliant: NOTHING is loaded from Meta until the visitor clicks Accept.
 * - On Accept  -> store consent, load fbevents.js, init the Pixel, fire PageView.
 * - On Decline -> store the choice, load nothing, ever.
 * - shouTrack(event, params) fires a standard event ONLY when consent is granted;
 *   it is a safe no-op otherwise, so callers never need to check.
 *
 * Automatic Advanced Matching is enabled in the Meta dashboard, so the plain base
 * code below picks it up — no extra parameters needed here.
 */
(function () {
  var PIXEL_ID = '920425754158693';
  var KEY = 'shou_consent';               // 'granted' | 'denied'
  var loaded = false;

  function stored() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function save(v) { try { localStorage.setItem(KEY, v); } catch (e) {} }

  // Delete Meta's first-party cookies (host-only and site-wide variants).
  function clearMeta() {
    var host = location.hostname, root = host.split('.').slice(-2).join('.');
    ['_fbp', '_fbc'].forEach(function (n) {
      document.cookie = n + '=; Max-Age=0; path=/';
      document.cookie = n + '=; Max-Age=0; path=/; domain=' + host;
      document.cookie = n + '=; Max-Age=0; path=/; domain=.' + root;
    });
  }

  // ---- Pixel ------------------------------------------------------------
  function loadPixel() {
    if (loaded) return;
    loaded = true;
    /* eslint-disable */
    !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
    n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
    n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
    t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}
    (window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
    /* eslint-enable */
    window.fbq('init', PIXEL_ID);
    window.fbq('track', 'PageView');
  }

  // Public: fire a standard event, but only with consent. Safe no-op otherwise.
  window.shouTrack = function (event, params) {
    if (stored() !== 'granted') return;
    loadPixel();
    try { window.fbq('track', event, params || {}); } catch (e) {}
  };

  // ---- Consent banner ---------------------------------------------------
  function lang() { if (window.I18N && window.I18N.lang) return window.I18N.lang; if (document.querySelector('[data-langs]')) return document.documentElement.lang; try { return localStorage.getItem('shou_lang') || 'en'; } catch (e) { return 'en'; } }
  var T = {
    en: { msg: 'We use cookies to measure our advertising. You choose.', ok: 'Accept', no: 'Decline', priv: 'Privacy' },
    fr: { msg: 'Nous utilisons des cookies pour mesurer notre publicité. À vous de choisir.', ok: 'Accepter', no: 'Refuser', priv: 'Confidentialité' },
    nl: { msg: 'We gebruiken cookies om onze advertenties te meten. Jij kiest.', ok: 'Accepteren', no: 'Weigeren', priv: 'Privacy' },
    // The languages of the service pages (assets/i18n.js, 1 Jan 2027).
    de: { msg: 'Wir verwenden Cookies, um unsere Werbung zu messen. Sie entscheiden.', ok: 'Akzeptieren', no: 'Ablehnen', priv: 'Datenschutz' },
    es: { msg: 'Usamos cookies para medir nuestra publicidad. Tú decides.', ok: 'Aceptar', no: 'Rechazar', priv: 'Privacidad' },
    it: { msg: 'Usiamo i cookie per misurare la nostra pubblicità. Scegli tu.', ok: 'Accetta', no: 'Rifiuta', priv: 'Privacy' },
    pt: { msg: 'Utilizamos cookies para medir a nossa publicidade. A escolha é sua.', ok: 'Aceitar', no: 'Recusar', priv: 'Privacidade' },
    pl: { msg: 'Używamy plików cookie, aby mierzyć skuteczność naszych reklam. Wybór należy do Ciebie.', ok: 'Akceptuj', no: 'Odrzuć', priv: 'Prywatność' },
    ro: { msg: 'Folosim cookie-uri pentru a ne măsura publicitatea. Dumneavoastră alegeți.', ok: 'Accept', no: 'Refuz', priv: 'Confidențialitate' },
    el: { msg: 'Χρησιμοποιούμε cookies για να μετράμε τις διαφημίσεις μας. Εσείς επιλέγετε.', ok: 'Αποδοχή', no: 'Απόρριψη', priv: 'Απόρρητο' },
    tr: { msg: 'Reklamlarımızı ölçmek için çerez kullanıyoruz. Seçim sizin.', ok: 'Kabul et', no: 'Reddet', priv: 'Gizlilik' },
    uk: { msg: 'Ми використовуємо файли cookie, щоб вимірювати нашу рекламу. Вибір за вами.', ok: 'Прийняти', no: 'Відхилити', priv: 'Конфіденційність' },
    ar: { msg: 'نستخدم ملفات تعريف الارتباط لقياس إعلاناتنا. الخيار لك.', ok: 'قبول', no: 'رفض', priv: 'الخصوصية' },
    zh: { msg: '我们使用 Cookie 来衡量广告效果。由您选择。', ok: '接受', no: '拒绝', priv: '隐私' },
    ja: { msg: '広告の効果測定のためにCookieを使用します。ご利用はお選びいただけます。', ok: '同意する', no: '拒否する', priv: 'プライバシー' },
    th: { msg: 'เราใช้คุกกี้เพื่อวัดผลโฆษณาของเรา คุณเลือกได้เอง', ok: 'ยอมรับ', no: 'ปฏิเสธ', priv: 'ความเป็นส่วนตัว' }
  };

  function banner() {
    var old = document.getElementById('shou-consent');
    if (old) old.remove();
    if (document.getElementById('shou-consent-css')) return build();
    var css = document.createElement('style');
    css.id = 'shou-consent-css';
    css.textContent =
      '#shou-consent{position:fixed;left:16px;right:16px;bottom:16px;z-index:2147483000;' +
      'max-width:560px;margin:0 auto;background:#fff;color:#1a1420;border:1px solid #eadfe6;' +
      'border-radius:14px;box-shadow:0 12px 40px -12px rgba(0,0,0,.35);padding:14px 16px;' +
      'display:flex;gap:12px;align-items:center;flex-wrap:wrap;' +
      'font:14px/1.4 Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif}' +
      '#shou-consent p{margin:0;flex:1 1 220px;min-width:200px}' +
      '#shou-consent a{color:#c2277a;text-decoration:underline}' +
      '#shou-consent .b{display:flex;gap:8px;flex:0 0 auto}' +
      '#shou-consent button{cursor:pointer;border-radius:999px;font-weight:700;font-size:13.5px;' +
      'padding:9px 16px;border:1px solid #d9cfd6;background:#f6f1f4;color:#1a1420}' +
      '#shou-consent button.ok{border:0;color:#fff;background:linear-gradient(135deg,#ff3d8b,#ff8a3d)}' +
      '@media(prefers-color-scheme:dark){#shou-consent{background:#241c22;color:#f4eef2;border-color:#3a2f37}' +
      '#shou-consent button{background:#33262e;color:#f4eef2;border-color:#4a3b44}}';
    document.head.appendChild(css);
    build();
  }

  function build() {
    var C = T[lang()] || T.en;   // re-read: the visitor may have switched language since load
    var el = document.createElement('div');
    el.id = 'shou-consent';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Cookie consent');
    el.innerHTML =
      '<p>' + C.msg + ' <a href="/privacy#cookies" target="_blank" rel="noopener">' + C.priv + '</a></p>' +
      '<div class="b"><button type="button" class="no">' + C.no + '</button>' +
      '<button type="button" class="ok">' + C.ok + '</button></div>';
    document.body.appendChild(el);

    el.querySelector('.ok').onclick = function () { save('granted'); el.remove(); loadPixel(); };
    el.querySelector('.no').onclick = function () {
      save('denied'); el.remove(); clearMeta();
      // Withdrawn after an earlier Accept: the Pixel is already running in this
      // page, and only a reload drops it.
      if (loaded) location.reload();
    };
  }

  // Public: reopen the banner so the visitor can change or withdraw their choice.
  // Footer links opt in with data-cookie-choice (they fall back to /privacy#cookies).
  window.shouCookieChoice = function () {
    try { localStorage.removeItem(KEY); } catch (e) {}
    clearMeta();
    banner();
  };
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('[data-cookie-choice]');
    if (!a) return;
    e.preventDefault();
    window.shouCookieChoice();
  });

  // ---- Boot -------------------------------------------------------------
  var choice = stored();
  if (choice === 'granted') { loadPixel(); }
  else if (choice === 'denied') { clearMeta(); /* respect it: load nothing, and drop any leftover cookies */ }
  else {
    if (document.body) banner();
    else document.addEventListener('DOMContentLoaded', banner);
  }
})();
