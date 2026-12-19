/* JobZone share — Web Share API with clipboard fallback.
 * Event delegation: one listener; any [data-share] element works
 * (static job pages + dynamically rendered cards).
 * Optional attrs: data-title, data-text, data-url, data-ref (appends ?ref=CODE for referral attribution later). */
(function(){
  'use strict';
  function payload(el){
    var u = el.getAttribute('data-url') || location.href.split('#')[0];
    var ref = el.getAttribute('data-ref');
    if(ref && u.indexOf('ref=') < 0) u += (u.indexOf('?') < 0 ? '?' : '&') + 'ref=' + encodeURIComponent(ref);
    return {
      title: el.getAttribute('data-title') || document.title,
      text: el.getAttribute('data-text') || '',
      url: u
    };
  }
  function flash(el, msg){
    if(el.dataset.jzOld === undefined) el.dataset.jzOld = el.innerHTML;
    el.innerHTML = msg;
    el.setAttribute('disabled', '');
    clearTimeout(el._jzt);
    el._jzt = setTimeout(function(){
      el.innerHTML = el.dataset.jzOld;
      delete el.dataset.jzOld;
      el.removeAttribute('disabled');
    }, 1600);
  }
  function copyThen(d, el){
    var s = d.title ? d.title + ' \u2014 ' + d.url : d.url;
    if(navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(s).then(
        function(){ flash(el, '\u2713 Copied'); },
        function(){ flash(el, '\u26a0'); });
    } else {
      try{
        var ta = document.createElement('textarea');
        ta.value = s; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        flash(el, '\u2713 Copied');
      }catch(e){ flash(el, '\u26a0'); }
    }
  }
  document.addEventListener('click', function(ev){
    var el = ev.target && ev.target.closest ? ev.target.closest('[data-share]') : null;
    if(!el) return;
    ev.preventDefault();
    var d = payload(el);
    if(navigator.share){
      navigator.share(d).then(
        function(){ flash(el, '\u2713 Shared'); },
        function(e){
          if(e && e.name === 'AbortError') return;
          copyThen(d, el);
        });
    } else {
      copyThen(d, el);
    }
  });
})();
