/* JobZone booking wiring — Stripe Payment Links (Phase 1, link-only, no backend).
   Payment links live in /data/monetization.json -> stripe.featuredWeekLink / blockLink / cityExclusiveLink.
   Every [data-book="<key>"] control opens the configured link in a new tab; empty link -> demo alert.
   Only https:// URLs are opened (never javascript: or relative paths).
   NOTE: browser cache on /vendor/* is 1 week — bump the ?v=N on the script tag when this file changes. */
(function () {
  var pending = null;
  function links() {
    if (!pending) {
      pending = fetch('/data/monetization.json', { cache: 'no-store' })
        .then(function (r) { return r.ok ? r.json() : {}; })
        .catch(function () { return {}; });
    }
    return pending;
  }
  window.__jzBook = function (kind) {
    links().then(function (m) {
      var url = (m && m.stripe && m.stripe[kind]) || '';
      if (url.indexOf('https://') === 0) {
        window.open(url, '_blank', 'noopener');
      } else {
        if (url) console.warn('booking: ignored non-https link for', kind);
        alert('Featured slots open with Stripe checkout — payment link not configured yet (demo).');
      }
    });
  };
  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest ? e.target.closest('[data-book]') : null;
    if (el) { e.preventDefault(); window.__jzBook(el.getAttribute('data-book')); }
  });
})();
