/* D2 — client error ring buffer.
 * Captures window errors + unhandled rejections into localStorage (key jz_errs,
 * max 50 entries, repeat messages collapse with a counter). The dashboard
 * (/dashboard/) renders the buffer so breakage is visible without devtools.
 * Nothing is sent to any server — this browser only. */
(function () {
  var KEY = 'jz_errs', MAX = 50;

  // noise we never want to store: browser-extension scripts and the benign
  // ResizeObserver loop warning
  function skip(msg, src) {
    var m = String(msg || ''), s = String(src || '');
    if (/^(chrome|moz|safari-web|edge)-extension:/.test(s) || /^extension:/.test(s)) return true;
    if (/ResizeObserver loop/i.test(m)) return true;
    return false;
  }

  function load() {
    try { var a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a : []; }
    catch (e) { return []; }
  }
  function save(list) {
    try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) {}
  }
  function push(kind, msg, src, line, col) {
    try {
      if (skip(msg, src)) return;
      var list = load();
      var m = String(msg == null ? 'unknown' : msg).slice(0, 300);
      var s = String(src || '').slice(0, 200);
      var last = list[0];
      if (last && last.m === m && last.s === s) {
        last.n = (last.n || 1) + 1;           // repeat → count, keep newest time
        last.t = new Date().toISOString();
      } else {
        list.unshift({ t: new Date().toISOString(), k: kind, m: m, s: s, l: line || 0, c: col || 0, n: 1 });
        if (list.length > MAX) list.length = MAX;
      }
      save(list);
    } catch (e) {}
  }

  window.addEventListener('error', function (e) {
    // resource load failures surface as error events on the element, not window
    if (e && e.target && e.target !== window && (e.target.src || e.target.href)) {
      push('resource', 'failed to load ' + (e.target.src || e.target.href), '', 0, 0);
      return;
    }
    push('error', e && e.message, e && e.filename, e && e.lineno, e && e.colno);
  }, true);

  // nostr.js also listens for rejections (containment); preventDefault there
  // does not stop this listener.
  window.addEventListener('unhandledrejection', function (e) {
    var r = e && e.reason;
    push('rejection', (r && r.message) || String(r == null ? 'unknown' : r).slice(0, 300), '', 0, 0);
  });

  // tiny public surface for the dashboard / console debugging
  window.JZ_ERRS = { list: load, clear: function () { save([]); }, max: MAX };
})();
