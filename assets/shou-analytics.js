/* shou-analytics.js — Vercel Web Analytics for the host-facing pages.
 *
 * Cookieless: Vercel's script sets no cookies, and this file stores nothing on
 * the visitor's device either, so it runs for EVERY visitor without consent —
 * unlike the Meta Pixel (assets/shou-consent.js), which only loads after Accept.
 *
 * Load it plainly (no defer) at the end of <body>, before page scripts that call
 * shouEvent(), so the helper exists by the time they run:
 *   <script src="/assets/shou-analytics.js"></script>
 *
 * - window.shouEvent(name, data) sends a custom event. The Pro plan allows at most
 *   2 data properties per event; values are strings/numbers/booleans only.
 * - window.shouAd is the ad/campaign this visit came from: utm_content (the ad),
 *   else utm_source, else src (carried by our own links), else 'meta' for a bare
 *   fbclid; '' for direct/organic visits.
 * - Clicks on "Start free" (→ /apartments/dashboard) and "live example"
 *   (→ /apartments/sample) links are tracked automatically.
 * - The ad tag is passed on to the dashboard as ?src= on those links (the URL,
 *   not storage), so the sign-in step can be attributed to the ad as well.
 */
(function () {
  window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
  var s = document.createElement('script');
  s.defer = true;
  s.src = '/_vercel/insights/script.js';
  document.head.appendChild(s);

  var q;
  try { q = new URLSearchParams(location.search); } catch (e) { q = { get: function () { return null; } }; }
  var ad = q.get('utm_content') || q.get('utm_source') || q.get('src') || (q.get('fbclid') ? 'meta' : '') || '';
  ad = String(ad).replace(/[^\w.\-]/g, '').slice(0, 60);   // tag names only; nothing else rides along
  window.shouAd = ad;

  window.shouEvent = function (name, data) {
    try { window.va('event', data ? { name: name, data: data } : { name: name }); } catch (e) {}
  };

  var onDashboard = /\/apartments\/dashboard/.test(location.pathname);
  var page = location.pathname.replace(/\.html$/, '') || '/';

  if (!onDashboard) {
    document.addEventListener('click', function (e) {
      var a = e.target && e.target.closest && e.target.closest('a[href]');
      if (!a) return;
      var h = a.getAttribute('href') || '';
      if (/\/apartments\/dashboard/.test(h)) window.shouEvent('Start free click', { page: page, ad: ad || 'none' });
      else if (/\/apartments\/sample/.test(h)) window.shouEvent('Live example open', { page: page, ad: ad || 'none' });
    }, true);
  }

  if (ad && !onDashboard) {
    var tag = function () {
      document.querySelectorAll('a[href*="/apartments/dashboard"]').forEach(function (a) {
        var h = a.getAttribute('href');
        if (/[?&]src=/.test(h)) return;
        var i = h.indexOf('#'), hash = i < 0 ? '' : h.slice(i), base = i < 0 ? h : h.slice(0, i);
        a.setAttribute('href', base + (base.indexOf('?') < 0 ? '?' : '&') + 'src=' + encodeURIComponent(ad) + hash);
      });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', tag); else tag();
  }
})();
