// JobZone app bundle — extracted from inline <script> blocks 2026-12-18 (optimisation pass).
// Order preserved: 1) map+coords  2) job board + i18n  3) local analytics  4) PWA/install+SW
// Shared helper — script top level on purpose: both the map IIFE and the jobs IIFE call it
const styleify = root => (root || document).querySelectorAll('[data-style]').forEach(el => { el.style.cssText = el.getAttribute('data-style'); el.removeAttribute('data-style'); });
// LRU cache for Nominatim lookups — 50 entries, 5-min TTL
(function(){ let cache = new Map(); const SIZE = 50; const TTL = 300000; function evict(){ if(cache.size > SIZE){ const first = cache.keys().next().value; cache.delete(first); } } function get(key){ const now = Date.now(); for(const [k, v] of cache){ if(k === key && v.ts + TTL > now) return v.val; cache.delete(k); } return null; } function set(key, val){ evict(); cache.set(key, {val, ts: Date.now()}); } window.__nominatimCache = {get,set,evict}; })();
// Debounce utility — delays function call until after `wait` ms have passed since last invocation
function debounce(fn, wait){ let t; return function(...args){ clearTimeout(t); t = setTimeout(() => fn.apply(this, args), wait); }; }
// Error beacon — best-effort runtime error report to /api/error (throttled client-side, size-capped server-side)
(function(){ let last = 0; window.addEventListener('error', function(e){ try{ if(!e || !e.message) return; const now = Date.now(); if(now - last < 2000) return; last = now; fetch('/api/error', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ m:String(e.message).slice(0,200), s:String(e.filename||'').slice(0,120), l:e.lineno||0, u:location.pathname.slice(0,80) }), keepalive:true }).catch(function(){}); }catch(_){} }); })();

(function(){
  const CITY_COORDS = {
    // Germany
    'berlin':[52.520,13.405],'cologne':[50.938,6.961],'koeln':[50.938,6.961],'hamburg':[53.551,9.994],
    'munich':[48.137,11.580],'muenchen':[48.137,11.580],'frankfurt':[50.111,8.681],'stuttgart':[48.776,9.182],
    'dusseldorf':[51.228,6.773],'düsseldorf':[51.227,6.960],'leipzig':[51.340,12.375],'dresden':[51.051,13.737],
    'hannover':[52.376,9.733],'bremen':[53.079,8.802],'nuernberg':[49.452,11.077],'nuremberg':[49.452,11.077],
    'potzdam':[52.434,13.106],'dortmund':[51.466,7.208],'essen':[51.441,7.009],'kiel':[54.321,10.130],
    'bonn':[50.735,7.103],'mainz':[49.993,8.270],'bielefeld':[52.021,8.518],'erfurt':[50.975,11.028],
    // UK & Ireland
    'london':[51.507,-0.128],'manchester':[53.479,-2.245],'birmingham':[52.486,-1.890],'bristol':[51.455,-2.590],
    'leeds':[53.800,-1.549],'glasgow':[55.862,-4.251],'edinburgh':[55.953,-3.188],'liverpool':[53.408,-2.983],
    'belfast':[54.597,-5.930],'cardiff':[51.481,-3.178],'newcastle':[54.978,-1.611],'dublin':[53.349,-6.260],
    // France
    'paris':[48.857,2.352],'lyon':[45.764,4.836],'marseille':[43.297,5.370],'nice':[43.710,7.265],
    'toulouse':[43.605,1.444],'bordeaux':[44.837,-0.579],'nantes':[47.218,-1.554],'strasbourg':[48.573,7.752],
    'lille':[50.629,3.057],'rennes':[48.117,-1.678],'montpellier':[43.611,3.877],'grenoble':[45.188,5.725],
    // Spain & Portugal
    'barcelona':[41.390,2.165],'madrid':[40.417,-3.703],'valencia':[39.470,-0.376],'sevilla':[37.390,-5.984],
    'zaragoza':[41.649,-0.888],'bilbao':[43.263,-2.934],'alicante':[38.345,-0.480],'murcia':[37.992,-1.125],
    'granada':[37.177,-3.599],'malaga':[36.721,-4.421],'palma de mallorca':[39.570,2.650],'palma':[39.570,2.650],
    'ibiza':[38.909,1.433],'eivissa':[38.909,1.433],'vigo':[42.241,-8.720],'coruna':[43.362,-8.411],
    'pamplona':[42.818,-1.644],'san sebastian':[43.318,-1.982],
    'lisbon':[38.722,-9.140],'lisboa':[38.722,-9.140],'porto':[41.158,-8.629],'braga':[41.546,-8.428],
    'coimbra':[40.203,-8.415],'faro':[37.019,-7.933],
    // Italy
    'rome':[41.902,12.496],'roma':[41.902,12.496],'milan':[45.464,9.190],'mailand':[45.464,9.190],
    'naples':[40.836,14.269],'napoli':[40.836,14.269],'turin':[45.069,7.689],'torino':[45.069,7.689],
    'bologna':[44.495,11.343],'florence':[43.770,11.277],'firenze':[43.770,11.277],'venice':[45.441,12.334],
    'venezia':[45.441,12.334],'verona':[45.437,10.993],'pisa':[43.723,10.396],'genoa':[44.406,8.946],
    'genova':[44.406,8.946],'palermo':[38.116,13.362],'catania':[37.502,15.087],'bari':[41.117,16.871],
    'trieste':[45.649,13.777],
    // Benelux & DACH
    'amsterdam':[52.370,4.895],'rotterdam':[51.924,4.478],'the hague':[52.071,4.300],'den haag':[52.071,4.300],
    'antwerp':[51.219,4.403],'gent':[51.054,3.722],'eindhoven':[51.439,5.478],'luxembourg':[49.611,6.130],
    'brussels':[50.851,4.352],
    'vienna':[48.208,16.373],'wien':[48.208,16.373],'salzburg':[47.809,13.050],'graz':[47.071,15.439],
    'innsbruck':[47.270,11.404],'zurich':[47.377,8.545],'zuerich':[47.377,8.545],'geneva':[46.204,6.143],
    'basel':[47.555,7.587],'bern':[46.948,7.447],'lausanne':[46.520,6.633],
    // Nordics & Baltics
    'copenhagen':[55.676,12.568],'aarhus':[56.163,10.208],'gothenburg':[57.709,11.974],'malmo':[55.583,13.004],
    'oslo':[59.914,10.750],'bergen':[60.391,5.325],'stockholm':[59.329,18.065],'uppsala':[59.859,17.638],
    'helsinki':[60.170,24.935],'tallinn':[59.437,24.753],'riga':[56.949,24.106],'vilnius':[54.687,25.270],
    'reykjavik':[64.147,-21.942],
    // Central & Eastern Europe
    'prague':[50.076,14.438],'praha':[50.076,14.438],'brno':[49.195,16.578],
    'bratislava':[48.146,17.107],'budapest':[47.498,19.041],
    'warsha':[52.230,21.011],'warsaw':[52.230,21.011],'krakow':[50.065,19.941],'cracow':[50.065,19.941],
    'wroclaw':[51.108,17.038],'poznan':[52.406,16.925],'gdansk':[54.352,18.646],'lodz':[51.746,19.454],
    'bucharest':[44.432,26.103],'cluj':[46.771,23.624],'timisoara':[45.749,21.249],'constanta':[43.962,28.609],
    'sofia':[42.698,23.321],'plovdiv':[42.136,24.744],'varna':[43.214,27.915],
    'belgrade':[44.818,20.457],'beograd':[44.818,20.457],'zagreb':[45.815,15.982],'split':[43.508,16.440],
    'dubrovnik':[42.650,18.090],'ljubljana':[46.056,14.505],'sarajevo':[43.856,18.413],'skopje':[41.998,21.427],
    'podgorica':[42.441,19.263],'tirana':[41.328,19.819],
    // South & SE Europe + islands
    'athens':[37.984,23.728],'thessaloniki':[40.843,22.879],'nicosia':[35.173,33.368],'limassol':[34.917,33.386],
    'valletta':[35.898,14.514],'malta':[35.898,14.514],
    // East + Turkey
    'kyiv':[50.450,30.523],'kiev':[50.450,30.523],'odessa':[46.482,30.727],'lviv':[49.842,24.030],
    'kharkiv':[49.994,36.227],'chisinau':[47.011,28.864],
    'istanbul':[41.008,28.978],'ankara':[39.933,32.859],'izmir':[38.423,27.143],
    'moscow':[55.756,37.617],'saint petersburg':[59.939,30.316],'spb':[59.939,30.316]
  };
  let map=null, userMarker=null, markerLayer=null, markerById={};
  // Instant focus: no polling, no timers — initialize the map synchronously if needed,
  // jump without animation, re-render markers in the same tick, then open the popup.
  window.__mapFocus = function(id){
    const p = (((window.__JOBS ? window.__JOBS() : []) || []).find(x=>x.id===id)); if(!p) return false;
    if(!map){ if(window.__initMapNow) window.__initMapNow(); if(!map) return false; }
    const ll = L.latLng(profileCoords(p));
    map.setView(ll, Math.max(map.getZoom(), 14), {animate:false}); // instant jump
    renderMarkers(); // synchronous: avatar/pin mode is correct for the new zoom right away
    const m = markerById[id];
    if(m){ m.openPopup(); }
    return true;
  };
  const AVATAR_ZOOM = 12; // >= this zoom: photo avatars; below: pins + clusters
  const statusOf = id => ['online','active','off'][hash('st'+id)%3];
  const STATUS_COLOR = {online:'#22c55e', active:'#f59e0b', off:'#64748b'};
  let filters = {cats:new Set(), types:new Set()};
  const hash = s => { let h=0; for(let i=0;i<s.length;i++){ h=(h*31+s.charCodeAt(i))>>>0; } return h; };
  const jitter = (name) => { const h=hash(name); return [ (h%100)/5000 - 0.01 + 0.02*((h>>7)%50)/50, ((h>>13)%100)/5000 - 0.01 + 0.02*((h>>19)%50)/50 ]; };
  // Known cities first, then a persistent Nominatim geocode cache (su_geo_cache),
  // then async geocoding for anything unknown — previously every unknown city
  // (e.g. Palma de Mallorca) silently fell back to Berlin.
  const GEO_CACHE = (()=>{ try{ const g = JSON.parse(localStorage.getItem('su_geo_cache')||'{}'); return (g && typeof g==='object' && !Array.isArray(g)) ? g : {}; }catch(e){ return {}; } })();
  const GEO_PENDING = new Set();
  function cityCoords(city){
    const key = (city||'').toLowerCase().trim();
    const first = key.split(/[-,]/)[0].trim();
    return CITY_COORDS[key] || CITY_COORDS[first] || GEO_CACHE[key] || GEO_CACHE[first] || null;
  }
  async function geocodeCity(name){
    const key = (name||'').toLowerCase().trim();
    if(!key || GEO_CACHE[key] || GEO_PENDING.has(key)) return;
    GEO_PENDING.add(key);
    try{
      const r = await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&featuretype=city&q='+encodeURIComponent(name));
      const j = await r.json();
      if(j && j.length){
        GEO_CACHE[key] = [+j[0].lat, +j[0].lon];
        try{ localStorage.setItem('su_geo_cache', JSON.stringify(GEO_CACHE)); }catch(e){}
        if(map) renderMarkers();
        if(window.__board && window.__board.renderJobs) try{ window.__board.renderJobs(); }catch(e){}
      }
    }catch(e){}
    GEO_PENDING.delete(key);
  }
  function profileCoords(p){
    const base = cityCoords(p.city);
    if(base){ const j=jitter(p.title||p.name||'x'); return [base[0]+j[0], base[1]+j[1]]; }
    geocodeCity(p.city); // async: real coordinates arrive and the map re-renders
    const h=hash(p.name||'anon'); return [52.520 + ((h%200)-100)/2000, 13.405 + (((h>>9)%200)-100)/2000];
  }
  // exposed for the job board: distance between two city names (null if unknown)
  window.__cityKm = (fromCity, toCity) => {
    const a = cityCoords(fromCity), b = cityCoords(toCity);
    if(!a || !b) return null;
    return Math.round(haversine(a, b));
  };
  function haversine(a,b){ const R=6371, d2r=Math.PI/180; const dLat=(a[0]-b[0])*d2r, dLon=(a[1]-b[1])*d2r;
    const h=Math.sin(dLat/2)**2+Math.cos(a[0]*d2r)*Math.cos(b[0]*d2r)*Math.sin(dLon/2)**2; return 2*R*Math.asin(Math.sqrt(h)); }
  let tileLayer=null;
  // The CARTO key no longer lives in client code — on deployed origins (http/https)
  // tiles go through /tiles/*, a Cloudflare Pages Function that injects the key
  // server-side from the CARTO_KEY environment variable.
  const tileUrl = provider => {
    const deployed = location.protocol === 'https:' || location.protocol === 'http:';
    if(provider==='voyager') return deployed ? '/tiles/rastertiles/voyager/{z}/{x}/{y}.png' : 'https://basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png';
    if(provider==='osm') return 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
    if(provider==='light' && deployed) return '/tiles/light_all/{z}/{x}/{y}.png';
    return 'https://basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png';
  };
  function setTiles(provider){
    if(!map) return;
    if(tileLayer) map.removeLayer(tileLayer);
    const carto = provider!=='osm';
    tileLayer = L.tileLayer(tileUrl(provider), {
      maxZoom:19, subdomains:provider==='light'?'abcd':'', detectRetile:false,
      attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' + (carto?' &copy; <a href="https://carto.com/attributions">CARTO</a>':'')
    }).addTo(map);
    tileLayer.on('tileerror', ()=>{ document.getElementById('mapNote').textContent='Tiles blocked by this provider (referer/rate-limit policy) or offline — markers and search still work. Try the other provider.'; });
  }
  function escapeHtml(s){ return String(s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  function __scopeOK(j){ const el=document.getElementById('jobScope'); const sv=(el&&el.value)||'any'; if(sv==='country'||sv==='europe'||sv==='any') return true; const n=+sv; return n?((j.km||0)<=n):true; }
  function visibleJobs(){
    const list = (window.__JOBS ? window.__JOBS() : []) || [];
    return (Array.isArray(list) ? list : []).filter(p => {
      if(!__scopeOK(p)) return false;
      if(filters.cats.size && p.cat && !filters.cats.has(p.cat)) return false;
      if(filters.types.size && p.type && !filters.types.has(p.type)) return false;
      return true;
    });
  }
  function avatarSrc(p){
    const pi = window.__photoIdx ? window.__photoIdx(p.id) : 0;
    return window.__photoSVG ? window.__photoSVG(p, pi) : '';
  }
  function statusLabel(st){ return st==='online' ? 'online now' : st==='active' ? 'active recently' : 'offline'; }
  const CAT_COLORS = {Hospitality:'#e11d48',Logistics:'#0891b2',Care:'#7c3aed',Cleaning:'#059669',Security:'#475569',Retail:'#f59e0b',Office:'#2563eb',Tech:'#9333ea',Trades:'#ea580c','Customer service':'#db2777'};
  const catColor = p => CAT_COLORS[p.cat] || '#64748b';
  const escInitial = p => String(p.title||p.name||'?').trim().charAt(0).toUpperCase();
  const escSal = p => (p.salMin>0 && p.salMax>0) ? ('€'+p.salMin+'–'+p.salMax+' '+p.unit) : (p.salNeg ? 'Negotiable' : '');
  function popupHTML(p, km){
    const sal = escSal(p);
    return '<div class="suPop jzCard" data-jid="' + p.id + '">'
      + '<div class="jzHead" data-jz-toggle>'
      + '<div class="jAvatar" data-style="background:' + catColor(p) + '">' + escInitial(p) + '</div>'
      + '<div class="jzHeadTxt"><b>' + escapeHtml(p.title||p.name||'Job') + '</b>'
      + '<div class="mut">' + escapeHtml(p.company||'') + (p.verified ? ' · <span class="jzVer">✓ verified</span>' : '') + '</div>'
      + '<div class="mut">' + escapeHtml(p.city||'') + ' · ~' + km + ' km' + (sal ? ' · <b class="jzSal">' + sal + '</b>' : '') + '</div>'
      + '<div class="jzChips">' + (p.type ? '<span class="intent">' + escapeHtml(p.type) + '</span>' : '') + '<span class="intent">' + escapeHtml(p.cat||'') + '</span></div>'
      + '</div></div>'
      + '<div class="jzHint">👆 tap for full details</div>'
      + '<div class="jzMore">'
      + '<div class="jzChips mt-9">'
      + (sal ? '<span class="intent jzSalChip">' + sal + '</span>' : '')
      + '<span class="intent">📍 ' + escapeHtml(p.city||'') + ' · ~' + km + ' km</span>'
      + '<span class="intent">🕐 ' + (p.posted||0) + ' d ago</span>'
      + '<span class="intent">👥 ' + (p.applies||0) + ' applied</span>'
      + (p.remote ? '<span class="intent">🏠 remote</span>' : '')
      + '<span class="intent">' + escapeHtml(p.cat||'') + '</span>'
      + (p.langs||[]).map(i => '<span class="intent">🗣 ' + escapeHtml(i) + '</span>').join('')
      + '</div>'
      + '<div class="jzSec">About this job</div>'
      + '<div class="jzDesc">' + escapeHtml(p.desc||'') + '</div>'
      + ((p.reqs && p.reqs.length) ? '<div class="jzSec">Requirements</div><ul class="jzReqs">' + p.reqs.map(r => '<li>' + escapeHtml(r) + '</li>').join('') + '</ul>' : '')
      + '<div class="jzFoot">'
      + '<button class="primary flex-1 m-0" data-open-job="' + escapeHtml(p.id) + '">Open full job · apply →</button>'
      + '<button class="ghost w-auto m-0 p-9-12" title="Collapse" data-jz-toggle>▲ collapse</button>'
      + '</div></div></div>';
  }
  function jzResetOnOpen(m){
    const pop = m.getPopup();
    if(!pop) return;
    pop.on('open', function(){
      try{
        const c = pop._container;
        const cd = c && c.querySelector('.suPop.open');
        if(cd){ cd.classList.remove('open'); const mo = cd.querySelector('.jzMore'); if(mo) mo.style.maxHeight = '0px'; }
      }catch(e){}
    });
  }
  window.__jzCard = function(card, open){
    if(!card) return;
    const more = card.querySelector('.jzMore');
    if(open){
      card.classList.add('open');
      if(more) more.style.maxHeight = more.scrollHeight + 'px';
    }else{
      card.classList.remove('open');
      if(more) more.style.maxHeight = '0px';
    }
  };
  window.__jzEl = function(el, ev){
    if(ev && ev.stopPropagation) ev.stopPropagation();
    const card = el && el.closest ? el.closest('.suPop') : null;
    if(!card) return;
    window.__jzCard(card, !card.classList.contains('open'));
  };
  document.addEventListener('click', function(e){
    const t = e.target;
    if(!t || !t.closest) return;
    const el = t.closest('.suPop[data-jid]');
    if(el && !el.classList.contains('open') && !t.closest('[data-jz-toggle]')) window.__jzCard(el, true);
  });
  // CSP hardening 2026-12-18: delegated handlers replace inline onclick= attributes
  document.addEventListener('click', function(e){
    const t = e.target;
    if(!t || !t.closest) return;
    const tg = t.closest('[data-jz-toggle]');
    if(tg){ window.__jzEl(tg, e); return; }
    const ob = t.closest('[data-open-job]');
    if(ob){ window.__openJob(ob.getAttribute('data-open-job')); return; }
    if(t.closest('[data-book-demo]')) window.__bookDemo();
  });
  window.__bookDemo = function(){ alert('Slot booked (demo) — featured ads go live in Phase 1.'); };
  function addAvatar(p, ll, center){
    const km = haversine([ll.lat, ll.lng], [center.lat, center.lng]).toFixed(1);
    const html = '<div class="avWrap st-' + (p.remote==='onsite'?'active':'online') + '" title="' + escapeHtml(p.title||p.name||'') + '"><div class="jAvatar" data-style="background:' + catColor(p) + '">' + escInitial(p) + '</div></div>' + (p.verified?'<span class="avCheck">✓</span>':'');
    const m = L.marker(ll, {icon: L.divIcon({className:'su-marker', html, iconSize:[50,50], iconAnchor:[25,25]}), title: p.title||p.name});
    m.bindPopup(popupHTML(p, km), {maxWidth:300, autoPanPadding:[18,18]});
    jzResetOnOpen(m);
    markerById[p.id] = m;
    markerLayer.addLayer(m);
  }
  function addPin(p, ll, center){
    const km = haversine([ll.lat, ll.lng], [center.lat, center.lng]).toFixed(1);
    const col = catColor(p);
    const html = '<svg width="24" height="32" viewBox="0 0 24 32"><path d="M12 31C12 31 3.5 20.8 3.5 12.5 3.5 7.2 7.3 3 12 3s8.5 4.2 8.5 9.5C20.5 20.8 12 31 12 31z" fill="' + col + '" stroke="#fff" stroke-width="1.5"/><circle cx="12" cy="12.5" r="3.5" fill="#fff"/></svg>';
    const m = L.marker(ll, {icon: L.divIcon({className:'su-marker', html, iconSize:[24,32], iconAnchor:[12,31]}), title: p.name});
    m.bindPopup(popupHTML(p, km), {maxWidth:300, autoPanPadding:[18,18]});
    jzResetOnOpen(m);
    markerById[p.id] = m;
    markerLayer.addLayer(m);
  }
  function renderMarkers(){
    if(!map) return;
    markerLayer.clearLayers();
    for(const k in markerById) delete markerById[k];
    const zoom = map.getZoom();
    const list = visibleJobs();
    const center = userMarker ? userMarker.getLatLng() : [52.520, 13.405];
    if(zoom >= AVATAR_ZOOM){
      list.forEach(p => { const ll = L.latLng(profileCoords(p)); addAvatar(p, ll, center); });
    } else {
      // city view: pins, grouped into cluster bubbles when within 44px
      const pts = list.map(p => ({p, ll: profileCoords(p), pt: map.latLngToLayerPoint(L.latLng(profileCoords(p)))}));
      const clusters = []; const R = 44;
      pts.forEach(q => {
        let hit = null;
        for(const c of clusters){ if(Math.hypot(q.pt.x - c.cx, q.pt.y - c.cy) < R){ hit = c; break; } }
        if(hit){ hit.items.push(q);
          hit.cx = hit.items.reduce((s,x)=>s+x.pt.x,0)/hit.items.length;
          hit.cy = hit.items.reduce((s,x)=>s+x.pt.y,0)/hit.items.length;
        } else clusters.push({items:[q], cx:q.pt.x, cy:q.pt.y});
      });
      clusters.forEach(cl => {
        if(cl.items.length === 1){ addPin(cl.items[0].p, L.latLng(cl.items[0].ll), center); return; }
        let lat = 0, lng = 0; cl.items.forEach(q => { lat += q.ll[0]; lng += q.ll[1]; });
        lat /= cl.items.length; lng /= cl.items.length;
        const m = L.marker([lat,lng], {icon: L.divIcon({className:'su-marker', html:'<div class="cluster">' + cl.items.length + '</div>', iconSize:[38,38], iconAnchor:[19,19]}), title: cl.items.length + ' jobs nearby'});
        m.on('click', () => map.flyTo([lat,lng], Math.min(AVATAR_ZOOM+1, Math.max(map.getZoom()+2, 13)), {duration:0.5}));
        markerLayer.addLayer(m);
      });
    }
    const note = document.getElementById('mapNote');
    if(note) note.textContent = list.length + ' jobs · zoom in for employer avatars · pin + cluster view at city zoom · approximate areas only — never exact addresses';
    updatePosBubble();
  }
  function updatePosBubble(){
    const b = document.getElementById('posBubble');
    if(!b || !map) return;
    if(!userMarker){ b.style.display = 'none'; return; }
    const pt = map.latLngToContainerPoint(userMarker.getLatLng());
    const s = map.getSize();
    if(pt.x < 40 || pt.x > s.x - 40 || pt.y < 70 || pt.y > s.y - 10){ b.style.display = 'none'; return; }
    b.style.display = 'block';
    b.style.left = pt.x + 'px';
    b.style.top = (pt.y - 22) + 'px';
  }
  function buildFilterPanel(){
    const panel = document.getElementById('mapFilterPanel');
    if(!panel || panel.dataset.built) return;
    panel.dataset.built = '1';
    const CATS = ['Hospitality','Logistics','Care','Cleaning','Security','Retail','Office','Tech','Trades','Customer service'];
    const TYPES = ['Full-time','Part-time','Freelance','Agency'];
    panel.innerHTML = '<b class="fs-13">Job filters</b>'
      + '<div class="chips mt-10" id="fCats">' + CATS.map(i => '<button type="button" class="chip" data-v="' + i + '">' + i + '</button>').join('') + '</div>'
      + '<div class="chips mt-10" id="fTypes">' + TYPES.map(i => '<button type="button" class="chip" data-v="' + i + '">' + i + '</button>').join('') + '</div>';
    const apply = () => {
      document.querySelectorAll('#fCats .chip').forEach(c => c.classList.toggle('sel', filters.cats.has(c.dataset.v)));
      document.querySelectorAll('#fTypes .chip').forEach(c => c.classList.toggle('sel', filters.types.has(c.dataset.v)));
      renderMarkers();
    };
    [['#fCats','cats'],['#fTypes','types']].forEach(([sel,key]) => document.querySelectorAll(sel + ' .chip').forEach(c => c.addEventListener('click', () => {
      const v = c.dataset.v;
      filters[key].has(v) ? filters[key].delete(v) : filters[key].add(v);
      apply();
    })));
  }
  function initMap(){
    if(map) return;
    window.__initMapNow = initMap; // lets the profile modal initialize the map synchronously
    map = L.map('leafletMap', {zoomControl: false}).setView([52.520, 13.405], 11);
    L.control.zoom({position: 'bottomleft'}).addTo(map);
    setTiles((document.getElementById('tileProvider')||{}).value || 'voyager');
    markerLayer = L.layerGroup().addTo(map);
    buildFilterPanel();
    renderMarkers();
    map.on('zoomend', renderMarkers);
    map.on('moveend', updatePosBubble);
  }
  async function searchCity(q){
    q = (q||'').trim(); if(!q) return;
    const key = q.toLowerCase();
    for(const ck of Object.keys(CITY_COORDS)){ if(ck.startsWith(key)){ map.setView(CITY_COORDS[ck], 12); renderMarkers(); document.getElementById('mapNote').textContent = 'Centered on ' + q + '. ' + visibleJobs().length + ' jobs ' + (SCOPE==='elsewhere'?'listed in this area.':SCOPE==='nearby'?'nearby.':'in this area.'); return; } }
    const cached = window.__nominatimCache && window.__nominatimCache.get(key);
    if(cached){ map.setView([+cached.lat, +cached.lon], 13); renderMarkers(); document.getElementById('mapNote').textContent = 'Found: '+cached.name; return; }
    try{
      const r = await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&q='+encodeURIComponent(q));
      const j = await r.json();
      if(j.length){ const n = j[0].display_name || 'Location'; window.__nominatimCache && window.__nominatimCache.set(key, {lat:+j[0].lon, lon:+j[0].lat, name:n}); map.setView([+j[0].lat, +j[0].lon], 13); renderMarkers(); document.getElementById('mapNote').textContent = 'Found: '+n; return; }
    }catch(e){}
    document.getElementById('mapNote').textContent = 'No match for "'+q+'" — try a city name (Berlin, Cologne, London…).';
  }
  function locate(){
    if(!navigator.geolocation){ document.getElementById('mapNote').textContent = 'Geolocation not available in this browser.'; return; }
    navigator.geolocation.getCurrentPosition(pos=>{
      const c=[pos.coords.latitude,pos.coords.longitude];
      if(!userMarker){
        userMarker = L.marker(c, {icon: L.divIcon({className:'su-marker', html:'<div class="mePin" title="You (approximate)"></div>', iconSize:[16,16], iconAnchor:[8,8]}), title:'You (approximate)'}).addTo(map);
      } else userMarker.setLatLng(c);
      map.setView(c, 13);
      renderMarkers();
      document.getElementById('mapNote').textContent = 'Your location is set — the bubble above your pin shows the approximate area employers would see. Never your exact address.';
    }, err=>{ document.getElementById('mapNote').textContent = 'Location denied or unavailable ('+err.code+'). Map stays centered on Berlin.'; });
  }
  document.getElementById('mapSearch').addEventListener('keydown', e=>{ if(e.key==='Enter') searchCity(e.target.value); });

  // ---- scope: Nearby vs Elsewhere ----
  let SCOPE = 'nearby', nearbyView = null;
  function setScope(s){
    if(!map) return;
    SCOPE = s;
    document.querySelectorAll('#mapScope button').forEach(b => b.classList.toggle('on', b.dataset.s === s));
    const inp = document.getElementById('mapSearch');
    if(s === 'elsewhere'){
      nearbyView = { c: map.getCenter(), z: map.getZoom() };
      map.setView([51.2, 8.6], 5);
      inp.placeholder = 'Search anywhere — city or country, e.g. Warsaw, Milan…';
      document.getElementById('mapNote').textContent = 'Elsewhere mode: listings across Europe — search a city, or pan the map. Distances are from each job’s own location.';
    } else {
      inp.placeholder = 'Search by city — e.g. Berlin';
      if(nearbyView) map.setView(nearbyView.c, nearbyView.z);
      document.getElementById('mapNote').textContent = 'Nearby mode: distances measured from your position.';
    }
    renderMarkers();
  }
    const dSetScope = debounce(setScope, 250);
  document.querySelectorAll('#mapScope button').forEach(b => { b.addEventListener('click', () => dSetScope(b.dataset.s)); });
  document.getElementById('mapFilterBtn').addEventListener('click', ()=>{
    const p = document.getElementById('mapFilterPanel');
    p.style.display = p.style.display === 'none' ? 'block' : 'none';
  });
    let dLocateTimer = null;
    document.getElementById('mapLocateBtn').addEventListener('click', () => { clearTimeout(dLocateTimer); dLocateTimer = setTimeout(locate, 400); });
    const dSetTiles = debounce(setTiles, 250);
    document.getElementById('tileProvider').addEventListener('change', e=>{ dSetTiles(e.target.value); });
  function ensureLeaflet(then){ // Leaflet is an external preloaded script; load-then-run keeps the map safe even if the tab is clicked before it lands
  if(window.L) return then();
  if(!window.__lzLoading){
    window.__lzLoading = true;
    const s = document.createElement('script');
    s.src = '/vendor/leaflet.js';
    s.onload = () => { try{ then(); }catch(e){} };
    document.head.appendChild(s);
  } else {
    const iv = setInterval(() => { if(window.L){ clearInterval(iv); try{ then(); }catch(e){} } }, 40);
    setTimeout(() => clearInterval(iv), 15000);
  }
}
document.querySelectorAll('.tab').forEach(t=>{ if(t.dataset.p==='map') t.addEventListener('click', ()=>setTimeout(()=>ensureLeaflet(initMap),60)); });
  window.__refreshMap = () => { try{ if(map) renderMarkers(); }catch(e){} };
})();


// ================= JOB BOARD + LANGUAGE/TRANSLATOR =================
(function(){
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const hash = s => { let h=0; for(let i=0;i<s.length;i++){ h=(h*31+s.charCodeAt(i))>>>0; } return h; };

  // ---------- languages ----------
  const LANGS = {en:'English',de:'Deutsch',es:'Español',fr:'Français',it:'Italiano',pt:'Português',nl:'Nederlands',pl:'Polski',ro:'Română',bg:'Български',el:'Ελληνικά',tr:'Türkçe',ru:'Русский',uk:'Українська',ar:'العربية',hr:'Hrvatski',sr:'Srpski',sv:'Svenska',cs:'Čeština'};
  let LANG = 'en'; try{ LANG = localStorage.getItem('su_lang') || 'en'; }catch(e){}
  const langSel = $('#langSel');
  Object.keys(LANGS).forEach(k => { const o = document.createElement('option'); o.value=k; o.textContent=LANGS[k]; langSel.appendChild(o); });
  langSel.value = LANGS[LANG] ? LANG : 'en';

  // ---------- translation cache (MyMemory, free tier; localStorage-backed) ----------
  let TR = {}; try{ const t = JSON.parse(localStorage.getItem('su_tr')||'{}'); TR = (t && typeof t==='object' && !Array.isArray(t)) ? t : {}; }catch(e){ TR={}; }
  const saveTR = () => { try{ localStorage.setItem('su_tr', JSON.stringify(TR)); }catch(e){} };
  let trPending = 0;
  async function trText(text, from, to){
    if(!text || !text.trim() || from===to) return {ok:true, text, cached:false};
    const key = 't:'+hash(text)+'|'+from+'|'+to;
    if(TR[key]) return {ok:true, text:TR[key], cached:true};
    try{
      const url = 'https://api.mymemory.translated.net/get?q=' + encodeURIComponent(String(text).slice(0,2000)) + '&langpair=' + from.toUpperCase() + '|' + to.toUpperCase();
      const r = await fetch(url);
      const j = await r.json();
      const out = j && j.responseData && j.responseData.translatedText;
      if(out && j.responseStatus===200 && !/MYMEMORY WARNING|QUERY LENGTH/i.test(out)){
        TR[key] = out; saveTR();
        return {ok:true, text:out, cached:false};
      }
      return {ok:false, reason:(j && j.responseDetails) || 'quota/limit'};
    }catch(e){ return {ok:false, reason:'offline'}; }
  }

  // ---------- UI strings ----------
  const EN = {
    'tabs.jobs':'Jobs','tabs.apps':'Applications','tabs.me':'Me & account','tabs.map':'Job map',
    'tabs.favs':'⭐ Favorites','favs.head':'Your favorites.','favs.sub':'Jobs you starred — saved in this browser only.','favs.empty':'Nothing here yet — tap ☆ on any job card to add it.',
    'apps.headline':'Your applications.','apps.sub':'Each message is translated into the employer’s language before it is sent.','apps.empty':'No applications yet — apply from any job card.','apps.follow':'Follow up with the employer…','apps.send':'Send','apps.replied':'Employer replied','me.posted':'My posted jobs','me.unpost':'Remove','me.unposted':'deleted from this device','me.none':'— no posted jobs yet —','map.headline':'Jobs near you.','map.sub':'Employer postings shown as approximate areas — never exact addresses.',
    'jobs.headline':'Find work nearby — or anywhere.','jobs.sub':'Verified employers · transparent salaries · apply in your language.',
    'jobs.post':'+ Post a job','jobs.searchPh':'Search title, company, keyword…',
    'jobs.apply':'Apply','jobs.applied':'✓ Applied','jobs.details':'Details','jobs.save':'Add to favorites','jobs.unsave':'Remove from favorites',
    'jobs.empty':'No jobs match your filters. Widen the search — or post the job yourself.',
    'jobs.note':'Sandbox build: listings stay in this browser. With a signed-in identity + relay, applications, replies and favourites sync over nostr — nothing else leaves this device.',
    'jobs.featured':'FEATURED','jobs.showingOf':'Showing','jobs.catAll':'All categories','jobs.pageNav':'Job pages','jobs.prev':'Previous page','jobs.next':'Next page','jobs.page':'Page',
    'jobs.negotiable':'Negotiable','jobs.salAny':'Any salary','jobs.salRange':'With salary range','jobs.salNegOnly':'Negotiable only',
    'sh.appShare':'📤 Share JobZone','sh.copied':'✓ Link copied — thanks for sharing!','sh.congrats':'Congrats!','sh.featDay':'You earned +1 day FEATURED','sh.rewShare':'You shared JobZone. Your next posted job gets top-of-feed placement with the FEATURED badge — free for 24 hours.','sh.rewInstall':'You installed the JobZone app. Your next posted job gets top-of-feed placement with the FEATURED badge — free for 24 hours.','sh.daysLeft':'Featured days left: ','sh.nice':'Nice!','sh.useCredit':'🎉 Use my free FEATURED day — top of feed for 24 h','sh.applied':'⭐ FEATURED applied — top of the feed for 24 h','jobs.new':'New','jobs.newTip':'New — posted within the last 72 hours',
    'ads.slot':'Featured slot','ads.slotSub':'Top of the feed, badge, city targeting. From €29/week (demo pricing).',
    'ads.book':'Book slot','ads.max':'Max 3 labeled ad slots per page. No pop-ups, no interstitials.',
    'jd.about':'About this job','jd.reqs':'Requirements','jd.company':'Employer','jd.langs':'Languages',
    'jd.tr':'🌐 Translate','jd.trTo':'Translate to','jd.trBusy':'Translating…','jd.trDone':'translated','jd.trFail':'Translation unavailable (quota/offline) — showing original.',
    'jd.close':'Close','jd.applyNow':'Apply now','jd.showOnMap':'📍 Show on map',
    'ap.title':'Apply','ap.name':'Your name','ap.contact':'Email or phone','ap.msg':'Short message (why you, what you can do)','ap.lang':'Write in','ap.send':'Send application','ap.sent':'✓ Application sent — employer notified (sandbox).','ap.err':'Write a short message first.','ap.translated':'message translated to %s before sending',
    'pj.title':'Post a job','pj.firm':'Company / employer','pj.t1':'Job title','pj.cat':'Category','pj.city':'City','pj.type':'Contract type','pj.salMin':'Min','pj.salMax':'Max','pj.unit':'Unit (€/h or €/mo)','pj.desc':'Description','pj.langs':'Languages you write in','pj.pub':'Publish job','pj.close':'Close','pj.err':'Fill in at least title, company, city and description.',
    'common.close':'Close',
    'app.title':'Get the JobZone app','app.sub':'Install JobZone like a native app — free, instant, works offline. No app store needed.',
    'app.installed':'✓ JobZone is already installed as an app on this device. Open it from your home screen or app launcher.',
    'app.install':'⬇️ Install app now','app.installOr':'or browser menu ⋮ → “Install app” / “Add to Home screen”.',
    'app.ios':'iPhone / iPad — add to Home screen','app.ios1':'1. Open this page in <b>Safari</b>','app.ios2':'2. Tap the <b>Share</b> button (square with ↑)','app.ios3':'3. Tap <b>“Add to Home Screen”</b> → <b>Add</b>','app.ios4':'JobZone then opens fullscreen from your home screen — just like a native app.',
    'app.desktop':'Desktop — Chrome / Edge','app.desktopNote':'Click the install icon in the address bar (or menu ⋮ → “Install JobZone”).',
    'app.stores':'Native app stores are on the roadmap (Google Play & Apple App Store). Until then, this install gives you the same app experience — offline, fullscreen, auto-updating.',
    'st.new':'Received','st.screening':'Screening','st.interview':'Interview','st.offer':'Offer','st.hired':'Hired','st.rejected':'Rejected','st.withdrawn':'Withdrawn',
    'ib.advance':'Move to','ib.hist':'Timeline','ib.closed':'Closed — no further action','apps.withdraw':'Withdraw','rd.match':'Relocation match',
    'tabs.inbox':'Inbox','ib.headline':'Employer inbox.','ib.sub':'Applications land here — in your job’s language. Review, shortlist, reject, reply.','ib.empty':'No applications received yet — apply to a job, or post one and apply as a demo candidate.','ib.cvTooBig':'file too large to attach (> 800 KB)','ib.short':'✓ Shortlist','ib.rej':'✗ Reject','ib.new':'new','ib.shortlisted':'shortlisted','ib.rejected':'rejected','ib.replyTo':'Reply to candidate…','ib.yours':'✓ your company','me.employer':'Employer profile','me.empSub':'Shown to candidates on applications you receive.','me.firmPh':'Company name','me.mailPh':'Contact email','me.empSave':'Save employer profile','me.empSaved':'✓ saved','me.yourPosted':'Your posted jobs','ap.cv':'CV / resume (optional, max 800 KB)','ap.cvTooBig':'File too large to attach (max 800 KB)'
  };
  function t(key){
    const en = EN[key] || key;
    if(LANG==='en') return en;
    const c = TR['u:'+key+'|'+LANG];
    return c || en;
  }
  window.jzT = t;
  async function ensureUiLang(){
    if(LANG==='en') return;
    let dirty = false;
    for(const key of Object.keys(EN)){
      const ck = 'u:'+key+'|'+LANG;
      if(TR[ck]) continue;
      const r = await trText(EN[key], 'en', LANG);
      if(r.ok && r.text !== EN[key]){ TR[ck] = r.text; dirty = true; }
    }
    if(dirty){ saveTR(); }
    applyI18n();
    renderJobs();
    renderFavs();
    renderApps();
    renderMyPosted();
    renderInbox();
  }
  function applyI18n(){
    document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
    document.querySelectorAll('[data-i18n-ph]').forEach(el => { el.placeholder = t(el.dataset.i18nPh); });
    document.documentElement.dir = (LANG==='ar') ? 'rtl' : 'ltr';
  }
  langSel.addEventListener('change', () => { LANG = langSel.value; try{ localStorage.setItem('su_lang', LANG); }catch(e){} ensureUiLang(); });

  // ---------- seed jobs ----------
  // Dynamic categories and types extracted from actual job feed
  function extractCategoriesAndTypes(){
    const jobs = allJobs();
    const cats = new Set(); // fillSelects() prepends the empty 'All categories' option — a literal 'All' here would become a phantom category that filters to zero jobs
    const types = new Set(); // same: fillSelects() prepends 'Any type'
    for(const j of jobs){
      if(j && typeof j === 'object'){
        const cat = String(j.cat||'other').trim();
        const typ = String(j.type||'onsite').trim();
        if(cat && !cats.has(cat)) cats.add(cat);
        if(typ && !types.has(typ)) types.add(typ);
      }
    }
    return {
      CATS: Array.from(cats).sort(),
      TYPES: Array.from(types).sort()
    };
  }
  /* GUARD (fix 2026-12-18, regression from 5b97975): do NOT call extractCategoriesAndTypes()
     eagerly here — it calls allJobs(), a const defined BELOW this point. An eager call throws a
     TDZ ReferenceError at script-eval time and kills the entire app: empty filter selects, empty
     feed, no live count. CATS/TYPES are filled by refreshDynSelects() once data loads. */
  let CATS = [], TYPES = [];
  // Re-extract dynamic categories/types after real job data loads and refill the two selects
  // in place (preserving the user's current choice when still valid). Options-only refresh —
  // fillSelects()'s input listeners live on the <select> elements and survive.
  function refreshDynSelects(){
    const r = extractCategoriesAndTypes(); CATS = r.CATS; TYPES = r.TYPES;
    const refill = (sel, opts, first) => {
      if(!sel) return; const keep = sel.value; sel.innerHTML = '';
      if(first != null){ const o = document.createElement('option'); o.value=''; o.textContent=first; sel.appendChild(o); }
      opts.forEach(v => { const o = document.createElement('option'); o.value=v; o.textContent=v; sel.appendChild(o); });
      if(keep && Array.prototype.some.call(sel.options, o => o.value===keep)) sel.value = keep;
    };
    const catFirst = (typeof t==='function' && t('jobs.catAll')!=='jobs.catAll') ? t('jobs.catAll') : 'All categories';
    refill(document.getElementById('jobCat'), CATS, catFirst);
    refill(document.getElementById('jobType'), TYPES, 'Any type');
  }
  const seedJobs = []; // dummy seed listings removed 2026-12-18 — feed runs on real scraped data (data/scraped.json)
  const _lsA = k => { try{ const v = JSON.parse(localStorage.getItem(k)||'[]'); return Array.isArray(v)?v:[]; }catch(e){ return []; } };
  const _lsO = k => { try{ const v = JSON.parse(localStorage.getItem(k)||'{}'); return (v && typeof v==='object' && !Array.isArray(v)) ? v : {}; }catch(e){ return {}; } };
  const _lsJobs = k => _lsA(k).filter(j => j && typeof j==='object');
  let EXTRA = _lsJobs('su_jobs_extra');
  let REMOTE = _lsJobs('su_jobs_remote');
  let SCRAPED = [];
  const allJobs = () => seedJobs.concat(EXTRA, REMOTE, SCRAPED);
  // live banner counter — current online listings + added today; clamped, never negative
  function updateLiveCount(){
    try{
      const jobs = allJobs();
      const total = Math.max(0, jobs.length);
      if(!total) return; // nothing loaded yet — stay hidden rather than show 0
      const todayStr = new Date().toISOString().slice(0,10);
      let n = 0;
      for(const j of jobs){ if(typeof j.scrapedAt === 'string' && j.scrapedAt.slice(0,10) === todayStr) n++; }
      n = Math.max(0, n);
      const num = total.toLocaleString('en-US');
      const pill = document.getElementById('hdCount');
      if(!pill) return;
      const f = pill.querySelector('.lcFull'), s = pill.querySelector('.lcShort');
      if(f) f.textContent = '🟢 ' + num + ' ads online' + (n > 0 ? ' · +' + n + ' today' : '');
      if(s) s.textContent = '🟢 ' + num + (n > 0 ? ' · +' + n : '');
      pill.classList.remove('d-none'); pill.style.display = '';
    }catch(e){}
  }
  // scraped-jobs feed: /data/scraped.json (git-backed, free) — seed listings in data/jobs.json stay the offline fallback
  (function(){
    function normalizeJob(j){
      return {
        id:String(j.id), title:String(j.title||''), company:String(j.company||''),
        cat:String(j.cat||'other'), city:String(j.city||''), km:(typeof j.km==='number')?j.km:null,
        type:String(j.type||'onsite'), remote:String(j.remote||'onsite'),
        salMin:(typeof j.salMin==='number'&&j.salMin>0)?j.salMin:null,
        salMax:(typeof j.salMax==='number'&&j.salMax>0)?j.salMax:null,
        salNeg:!!j.salNeg, unit:String(j.unit||'€'),
        posted:(typeof j.scrapedAt==='string'&&j.scrapedAt)?Math.max(0,Math.floor((Date.now()-Date.parse(j.scrapedAt))/864e5)):(typeof j.posted==='number'?j.posted:0), applies:+j.applies||0,
        verified:!!j.verified, reloc:!!j.reloc,
        langs:Array.isArray(j.langs)?j.langs:[], desc:String(j.desc||''),
        reqs:Array.isArray(j.reqs)?j.reqs:[], stub:false,
        url:j.url||null, source:String(j.source||''), scrapedAt:j.scrapedAt||null,
        promoted:false
      };
    }
    fetch('/data/scraped.json', {cache:'no-store'}).then(function(r){ return r.ok ? r.json() : null; }).then(function(d){
      if(!d || !Array.isArray(d.jobs)) return;
      const seen = new Set(allJobs().map(function(j){ return j.id; }));
      const seenUrl = new Set(allJobs().map(function(j){ return j.url||''; }).filter(Boolean));
      let added = 0;
      for(const raw of d.jobs){
        if(added >= 800) break; // client render cap — keep above scraper MAX_FEED (500)
        try{
          if(!raw || !raw.id) continue;
          const j = normalizeJob(raw);
          if(seen.has(j.id)) continue;
          if(j.url && seenUrl.has(j.url)) continue;
          seen.add(j.id); if(j.url) seenUrl.add(j.url);
          SCRAPED.push(j); added++;
        }catch(e){}
      }
      if(added){ try{ renderJobs(); }catch(e){} }
      try{ refreshDynSelects(); }catch(e){}
      try{ updateLiveCount(); }catch(e){}
    }).catch(function(){});
  })();
  const jobById = id => allJobs().find(j => j.id===id);
  let SAVED = _lsA('su_saved');
  let APPLIED = _lsO('su_applied');
  const saveSets = () => { try{ localStorage.setItem('su_saved', JSON.stringify(SAVED)); localStorage.setItem('su_applied', JSON.stringify(APPLIED)); }catch(e){} };
  // ---------- state machine (helpers live in the deferred relay module) ----------
  // Local defaults keep the UI alive before/without the module; the wrappers upgrade
  // to the module versions once it has loaded, so there is one source of truth.
  const STATES = ['new', 'screening', 'interview', 'offer', 'hired'];
  const nextOf = s => { const f = window.__flow; if(f && f.nextOf) return f.nextOf(s); const i = STATES.indexOf(s); return (i >= 0 && i < STATES.length - 1) ? STATES[i + 1] : null; };
  const TERMINAL = ['hired', 'rejected', 'withdrawn'];
  const stChip = s => { const f = window.__flow; if(f && f.stChip) return f.stChip(s); return '<span class="vbadge bg-h8a8a96 c-hfff">' + String(s || 'new') + '</span>'; };
  const migrateStates = () => { const f = window.__flow; if(f && f.migrateStates) f.migrateStates(); };

  // ---------- feed ----------
  const fmtSal = j => (j.salNeg || !(j.salMin > 0) || !(j.salMax > 0))
    ? (typeof t === 'function' ? t('jobs.negotiable') : 'Negotiable')
    : '€' + j.salMin.toLocaleString('en-US') + '–' + j.salMax.toLocaleString('en-US') + ' ' + (j.unit || '');
  const remoteChip = r => r==='remote' ? '<span class="jchip hi">Remote</span>' : r==='hybrid' ? '<span class="jchip hi">Hybrid</span>' : r==='mobile' ? '<span class="jchip">Mobile</span>' : '';
  /* ---- Ad slots (mobile-first, ZH pattern): static containers in the feed flow,
     never overlays. Mobile cap = 3/page: 2 in-feed slots + 1 sticky bottom bar.
     Desktop (≥1024px) adds a right rail; rails are hidden on mobile.
     Real networks (GPT/prebid) plug into observeAdSlots() later. ---- */
  const AD_DEMOS = []; // demo ad content removed 2026-12-18 — slots stay wired for real campaigns
  function adSlotHTML(n){ return ''; } // no campaign connected yet; infrastructure kept (observeAdSlots etc.)
  const __adIO = ('IntersectionObserver' in window) ? new IntersectionObserver(function(es){ es.forEach(function(e){ if(e.isIntersecting) e.target.classList.add('inview'); }); }, {rootMargin:'400px'}) : null;
  function observeAdSlots(root){ if(!__adIO) return; root.querySelectorAll('.ad-slot:not(.inview)').forEach(function(el){ __adIO.observe(el); }); }

  const PAGE_SIZE = 12; let PAGE = 1; let __fSig = null; let LAST_PAGES = 1;
  function renderJobs(){
    const feed = $('#jobFeed'); if(!feed) return;
    const q = ($('#jobSearch').value||'').toLowerCase().trim();
    const PR0 = (()=>{ try{ return JSON.parse(localStorage.getItem('su_profile')||'{}'); }catch(e){ return {}; } })();
    // remote jobs arrive without km — fill from known city coords when possible
    if(window.__cityKm && (PR0.city||'').trim()){ const myC = PR0.city.trim(); REMOTE.forEach(j => { if(j.remote && j.km == null){ const k = window.__cityKm(myC, j.city || ''); if(k != null) j.km = k; } }); }
    const cat = $('#jobCat').value, type = $('#jobType').value, rem = $('#jobRemote').value, city = $('#jobCity').value, sort = $('#jobSort').value;
    const salF = ($('#jobSal') || {}).value || '';
    let list = allJobs().filter(j => {
      if(q && !((j.title+' '+j.company+' '+j.desc+' '+j.cat).toLowerCase().includes(q))) return false;
      if(cat && j.cat!==cat) return false;
      if(type && j.type!==type) return false;
      if(salF==='range' && !(j.salMin>0)) return false;
      if(salF==='neg' && (j.salNeg || j.salMin>0)) return false;
      if(rem==='remote' && !(j.remote==='remote'||j.remote==='hybrid')) return false;
      if(city && j.city!==city) return false;
      const scF = ($('#jobScope')||{}).value || 'any';
      if(scF!=='country' && scF!=='europe' && scF!=='any' && (j.km||0) > (+scF)) return false;
      return true;
    });
    const isFeat = j => (j.promoted && (!j.featuredUntil || j.featuredUntil > Date.now())) ? 1 : 0;
    const scv = ($('#jobScope')||{}).value || 'any';
    const elsewhere = scv==='country'||scv==='europe'||scv==='any';
    const myC = (PR0.city||'').trim();
    const cityBoost = (a,b) => myC ? ((b.city===myC)?1:0)-((a.city===myC)?1:0) : 0;
    const sig = [q,cat,type,rem,city,sort,scv,salF,myC].join('|');
    if(sig !== __fSig){ __fSig = sig; PAGE = 1; }
    if(elsewhere && sort!=='km' && sort!=='sal') list.sort((a,b)=>isFeat(b)-isFeat(a)||cityBoost(a,b)||(b.reloc?1:0)-(a.reloc?1:0)||a.km-b.km);
    else if(sort==='sal') list.sort((a,b)=>isFeat(b)-isFeat(a)||(b.salMax||0)-(a.salMax||0));
    else if(sort==='km') list.sort((a,b)=>isFeat(b)-isFeat(a)||a.km-b.km);
    else list.sort((a,b)=>isFeat(b)-isFeat(a)||cityBoost(a,b)||a.posted-b.posted);
    const total = list.length;
    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    if(PAGE > totalPages) PAGE = totalPages;
    LAST_PAGES = totalPages;
    const start = (PAGE - 1) * PAGE_SIZE;
    const shown = list.slice(start, start + PAGE_SIZE);
    $('#jobNote').textContent = t('jobs.note') + (totalPages > 1 ? ' · ' + t('jobs.showingOf') + ' ' + (start + 1) + '–' + Math.min(start + PAGE_SIZE, total) + ' / ' + total : '');
    const cards = shown.map(jobCardHTML);
    if(cards.length >= 5) cards.splice(4, 0, adSlotHTML(1));   // after 4th card
    if(cards.length >= 10) cards.splice(10, 0, adSlotHTML(2)); // after 9th card
    if(totalPages > 1) cards.push(pagerHTML(PAGE, totalPages));
    feed.innerHTML = cards.length ? cards.join('') : `<div class="card">${esc(t('jobs.empty'))}</div>`; styleify(feed);
    bindJobCards(feed);
    observeAdSlots(feed);
    feed.querySelectorAll('.pager [data-pg]').forEach(function(b){ b.addEventListener('click', function(){ var n = +b.dataset.pg; if(n >= 1 && n <= LAST_PAGES && n !== PAGE){ PAGE = n; renderJobs(); scrollFeedTop(); } }); });
    if(!feed.__pagerSwipe){ feed.__pagerSwipe = 1;
      let __tx = 0, __ty = 0;
      feed.addEventListener('touchstart', function(e){ var t0 = e.changedTouches[0]; __tx = t0.clientX; __ty = t0.clientY; }, {passive:true});
      feed.addEventListener('touchend', function(e){ var t1 = e.changedTouches[0]; var dx = t1.clientX - __tx, dy = t1.clientY - __ty;
        if(Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5){ var n = dx < 0 ? PAGE + 1 : PAGE - 1; if(n >= 1 && n <= LAST_PAGES && n !== PAGE){ PAGE = n; renderJobs(); scrollFeedTop(); } } }, {passive:true});
    }
  }
  function pageWindow(cur, tot){
    const out = [];
    if(tot <= 7){ for(let i = 1; i <= tot; i++) out.push(i); return out; }
    out.push(1);
    let s = Math.max(2, cur - 1), e = Math.min(tot - 1, cur + 1);
    if(cur <= 3){ s = 2; e = 4; } else if(cur >= tot - 2){ s = tot - 3; e = tot - 1; }
    if(s > 2) out.push('…');
    for(let i = s; i <= e; i++) out.push(i);
    if(e < tot - 1) out.push('…');
    out.push(tot);
    return out;
  }
  function pagerHTML(cur, tot){
    const nums = pageWindow(cur, tot).map(function(p){
      return p === '…' ? '<span class="pgEll" aria-hidden="true">…</span>'
        : `<button class="pgBtn${p === cur ? ' on' : ''}" data-pg="${p}" ${p === cur ? 'aria-current="page"' : ''} aria-label="${esc(t('jobs.page') || 'Page')} ${p}">${p}</button>`;
    }).join('');
    return `<nav class="card p-10-22 pager" aria-label="${esc(t('jobs.pageNav'))}">
      <button class="pgBtn nav" data-pg="${cur - 1}" ${cur <= 1 ? 'disabled' : ''} aria-label="${esc(t('jobs.prev'))}">‹</button>
      ${nums}
      <button class="pgBtn nav" data-pg="${cur + 1}" ${cur >= tot ? 'disabled' : ''} aria-label="${esc(t('jobs.next'))}">›</button>
    </nav>`;
  }
  function scrollFeedTop(){
    const feed = $('#jobFeed'); if(!feed) return;
    const y = feed.getBoundingClientRect().top + window.scrollY - 70;
    if(window.scrollY > y) window.scrollTo({top: y, behavior: 'smooth'});
  }
  function jobCardHTML(j){
    const PR0=(()=>{ try{ return JSON.parse(localStorage.getItem('su_profile')||'{}'); }catch(e){ return {}; } })();
    const isFav=SAVED.includes(j.id);
    return `
      <div class="jcard ${j.promoted?'featured':''}" data-id="${esc(j.id)}">
        ${(j.promoted&&(!j.featuredUntil||j.featuredUntil>Date.now()))?`<span class="featTag">${t('jobs.featured')}</span>`:''}
        <button class="jbk ${isFav?'on':''}" data-save="${esc(j.id)}" title="${t(isFav?'jobs.unsave':'jobs.save')}" aria-label="${t(isFav?'jobs.unsave':'jobs.save')}">${isFav?'★':'☆'}</button>
        <div class="jtitle">${(j.posted!=null&&j.posted<3&&!j.promoted)?`<span class="newIco" role="img" aria-label="${esc(t('jobs.new'))}" title="${esc(t('jobs.newTip'))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 0l2.6 9.4L24 12l-9.4 2.6L12 24l-2.6-9.4L0 12l9.4-2.6z"/></svg></span>`:''}${esc(j.title)}</div>
        ${(j.reloc && PR0.reloc && PR0.reloc!=='none')?`<div class="relocBadge">🎯 ${esc(t('rd.match')||'Relocation match')}</div>`:''}
        <div class="mut fs-13">${esc(j.company)} ${j.verified?'· <span class="vbadge">✓ verified</span>':''}${j.source?` · via ${esc(j.source)}`:''}</div>
        <div class="jmeta">
          <span class="jsal">${fmtSal(j)}</span>
          <span>${esc(j.city)}${(j.km == null) ? '' : ' · ' + j.km + ' km'}</span>
          <span>${esc(j.type)}</span>
          <span>${j.posted}d ago</span>
        </div>
        <div class="mt-6">${remoteChip(j.remote)}<span class="jchip">${esc(j.cat)}</span>${j.langs.map(l=>`<span class="jchip">${LANGS[l]?LANGS[l].slice(0,7):l}</span>`).join('')}</div>
        ${APPLIED[j.id]?`<div class="mt-8">${stChip(APPLIED[j.id].status||'new')}</div>`:''}
      </div>`;
  }
  function bindJobCards(scope){
    scope.querySelectorAll('.jcard').forEach(c => {
      c.addEventListener('click', e => {
        const sv = e.target.closest('[data-save]');
        if(sv){ const id=sv.dataset.save; SAVED = SAVED.includes(id) ? SAVED.filter(x=>x!==id) : SAVED.concat([id]); saveSets(); renderJobs(); renderFavs(); try{ const R=window.__relay; if(R && R.publishFavs && R.getID && R.getID()) R.publishFavs(SAVED); }catch(e){} return; }
        openJob(c.dataset.id);
      });
    });
  }
  function renderFavs(){
    const feed = $('#favFeed'); if(!feed) return;
    const list = allJobs().filter(j => SAVED.includes(j.id));
    const cnt = $('#favCount'); if(cnt) cnt.textContent = list.length ? '('+list.length+')' : '';
    feed.innerHTML = list.length ? list.map(jobCardHTML).join('') : `<div class="card">${esc(t('favs.empty'))}</div>`; styleify(feed);
    bindJobCards(feed);
  }
  function fillSelects(){
    const cities = [...new Set(allJobs().map(j=>j.city))];
    const mk = (sel, opts, first) => { sel.innerHTML=''; if(first!==null){ const o=document.createElement('option'); o.value=''; o.textContent=first; sel.appendChild(o); } opts.forEach(v=>{ const o=document.createElement('option'); o.value=v; o.textContent=v; sel.appendChild(o); }); };
    mk($('#jobCat'), CATS, t('jobs.catAll')==='jobs.catAll'?'All categories':t('jobs.catAll'));
    mk($('#jobType'), TYPES, 'Any type');
    mk($('#jobRemote'), ['Remote/hybrid','Remote'], 'Any location');
    const salSel = $('#jobSal'); if(salSel) salSel.innerHTML = '<option value="">Any salary</option><option value="range">With salary range</option><option value="neg">Negotiable only</option>';
    mk($('#jobCity'), cities, 'Any city');
    mk($('#jobSort'), [['new','Newest first'],['sal','Highest salary'],['km','Closest first']], 'Sort by');
    $('#jobSort').innerHTML = '<option value="new">Newest first</option><option value="sal">Highest salary</option><option value="km">Closest first</option>';
    // location-based default on open: local radius (≤200 km) when the profile has a city and jobs match it
    try{ const pr=JSON.parse(localStorage.getItem('su_profile')||'{}'); const sel=$('#jobScope');
      if(sel && (pr.city||'').trim() && allJobs().some(j => j.remote || (j.km||0) <= 200)) sel.value='200';
    }catch(e){}
    ['jobSearch','jobCat','jobType','jobRemote','jobSal','jobCity','jobSort'].forEach(id => { const el=$('#'+id); if(el) el.addEventListener('input', renderJobs); });
    const scSel = $('#jobScope'); if(scSel) scSel.addEventListener('change', renderJobs);
  }

  // ---------- job detail + translate ----------
  let curJob = null, jdTrLang = null, jdTrText = null;
  function openJob(id){
    curJob = jobById(id); if(!curJob) return;
    jdTrLang = null; jdTrText = null;
    renderJobDetail();
    $('#jobModal').classList.add('on');
  }
  function renderJobDetail(){
    const j = curJob;
    const body = jdTrText || j.desc;
    $('#jdBody').innerHTML = `
      <div class="row ju-space-between al-flex-start gap-10">
        <div>
          <div class="fs-20 fw-800">${esc(j.title)}</div>
          <div class="mut mt-2">${esc(j.company)} ${j.verified?'· <span class="vbadge">✓ verified employer</span>':''}${j.source?` · via ${esc(j.source)}`:''}</div>
        </div>
        <button  class="ghost w-auto" id="jdClose"  title="${esc(t('jd.close'))}">✕</button>
      </div>
      <div class="jmeta mt-8">
        <span class="jsal fs-16">${fmtSal(j)}</span>
        <span>${esc(j.city)}${(j.km == null) ? '' : ' · ~' + j.km + ' km'}</span><span>${esc(j.type)}</span>
        <span>posted ${j.posted} d ago</span>${j.applies>0?`<span>${j.applies} applicants</span>`:''}
      </div>
      <div class="mt-6">${remoteChip(j.remote)}<span class="jchip">${esc(j.cat)}</span></div>
      ${(()=>{const pr=JSON.parse(localStorage.getItem('su_profile')||'null')||{};if(!pr.reloc||pr.reloc==='none')return '';
        const open={'50km':'within 50 km','country':'within country','abroad':'abroad'}[pr.reloc]||pr.reloc;
        let out=j.reloc
          ? `<div  class="mt-8 relocBadge" >🌍 Match: you are open to relocate (${esc(open)}) — this employer offers relocation.</div>`
          : `<div class="mt-8 c-ha16207 fs-12.5">⚠ You are open to relocate (${esc(open)}), but this employer does not advertise relocation support — ask directly.</div>`;
        if(pr.visa) out += j.reloc
          ? `<div class="mt-4 c-var(--ok) fs-12.5">✓ You need visa sponsorship — this employer accepts applications from abroad.</div>`
          : `<div class="mt-4 c-ha16207 fs-12.5">⚠ You need visa sponsorship and this employer does not flag abroad applicants.</div>`;
        return out;})()}
      ${APPLIED[j.id]?'<div class="mt-10">'+stChip(APPLIED[j.id].status||'new')+'</div>':''}
      <div class="jdsec"><h4>${esc(t('jd.about'))}</h4>
        <div class="wh-pre-wrap">${esc(body)}</div>
        ${jdTrText?`<div class="mt-6"><span class="trBadge trDone">${esc(t('jd.trDone'))} · ${esc(LANGS[jdTrLang]||jdTrLang)}</span></div>`:''}
      </div>
      <div class="jdsec"><h4>${esc(t('jd.reqs'))}</h4><ul class="m-0 pa-20">${j.reqs.map(r=>`<li>${esc(r)}</li>`).join('')}</ul></div>
      <div class="jdsec"><h4>${esc(t('jd.langs'))}</h4>${j.langs.map(l=>`<span class="jchip">${esc(LANGS[l]||l)}</span>`).join('')}</div>
      <div class="row mt-14-gap-8-fl-wrap">
        <select id="jdTrSel" class="flex-1 mw-150">${Object.keys(LANGS).filter(k=>k!=='en').map(k=>`<option value="${k}" ${k===(LANG!=='en'?LANG:'de')?'selected':''}>${esc(t('jd.trTo'))}: ${esc(LANGS[k])}</option>`).join('')}</select>
        <button  class="ghost w-auto" id="jdTrBtn"  title="${esc(t('jd.tr'))}">${esc(t('jd.tr'))}</button>
        ${j.url?`<a class="primary w-auto flex-1 ta-center te-none" href="${esc(j.url)}" target="_blank" rel="noopener">Apply on ${esc(j.source||'original listing')} \u2197</a>`:`<button  class="primary w-auto flex-1" id="jdApply" >${APPLIED[j.id]?esc(t('jobs.applied')):esc(t('jd.applyNow'))}</button>`}
        <button  class="ghost w-auto" id="jdMap" >${esc(t('jd.showOnMap'))}</button>
      </div>
      <div id="jdTrMsg" class="mut mt-8 fs-12.5"></div>`;
    $('#jdClose').onclick = () => $('#jobModal').classList.remove('on');
    if($('#jdApply')) $('#jdApply').onclick = () => { $('#jobModal').classList.remove('on'); openApply(j.id); };
    $('#jdMap').onclick = () => {
      $('#jobModal').classList.remove('on');
      switchTab('map');
      setTimeout(() => {
        if(window.__mapFocus && window.__mapFocus(j.id)) return; // instant job-focused jump
        const s = $('#mapSearch'); if(s){ s.value = j.city; s.dispatchEvent(new Event('input',{bubbles:true})); s.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})); }
      }, 60);
    };
    $('#jdTrBtn').onclick = async () => {
      const to = $('#jdTrSel').value;
      const msg = $('#jdTrMsg'); msg.textContent = t('jd.trBusy');
      const r = await trText(j.desc, 'en', to);
      if(r.ok){ jdTrLang = to; jdTrText = r.text; renderJobDetail(); $('#jdTrMsg').textContent=''; }
      else { $('#jdTrMsg').textContent = t('jd.trFail'); }
    };
  }

  // ---------- apply ----------
  function openApply(id){
    const j = jobById(id); if(!j) return;
    curJob = j;
    let pname = ''; try{ pname = (JSON.parse(localStorage.getItem('su_profile')||'{}')).name || ''; }catch(e){}
    $('#amBody').innerHTML = `
      <div class="fs-17 fw-800">${esc(t('ap.title'))} — ${esc(j.title)}</div>
      <div class="mut mb-10">${esc(j.company)} · ${esc(j.city)} · ${fmtSal(j)}</div>
      <label>${esc(t('ap.name'))}<input id="apName" value="${esc(pname)}" placeholder="e.g. Alex"></label>
      <label class="mt-10">${esc(t('ap.contact'))}<input id="apContact" placeholder="you@mail.com"></label>
      <label class="mt-10">${esc(t('ap.msg'))}<textarea id="apMsg" rows="4" placeholder="2–3 sentences: experience, availability, why this job"></textarea></label>
      <label class="mt-10">${esc(t('ap.lang'))}<select id="apLang">${Object.keys(LANGS).map(k=>`<option value="${k}" ${k===(LANG!=='en'?LANG:'en')?'selected':''}>${esc(LANGS[k])}</option>`).join('')}</select></label>
      <label class="mt-10">${esc(t('ap.cv'))}<input type="file" id="apCv" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg" class="mt-4 w-100%"></label>
      <div class="row mt-12 gap-8">
        <button  class="primary flex-1" id="apSend" >${esc(t('ap.send'))}</button>
        <button  class="ghost w-auto" id="apClose" >${esc(t('common.close'))}</button>
      </div>
      <div id="apMsgBox" class="mut mt-8 fs-12.5"></div>`;
    $('#applyModal').classList.add('on');
    $('#apClose').onclick = () => $('#applyModal').classList.remove('on');
    $('#apSend').onclick = async () => {
      const name=$('#apName').value.trim(), msg=$('#apMsg').value.trim();
      if(!msg){ $('#apMsgBox').textContent = t('ap.err'); return; }
      const from = $('#apLang').value;
      const jobLang = (j.langs && j.langs[0]) || 'en';
      let finalMsg = msg, note = '';
      if(from !== jobLang){
        const r = await trText(msg, from, jobLang);
        if(r.ok){ finalMsg = r.text; note = t('ap.translated').replace('%s', LANGS[jobLang]||jobLang); }
        else note = '⚠ translation unavailable — original text sent.';
      }
      let cv = null;
      const cvEl = document.getElementById('apCv');
      if(cvEl && cvEl.files && cvEl.files[0]){
        const f0 = cvEl.files[0];
        if(f0.size > 800*1024){ $('#apMsgBox').textContent = '⚠ ' + t('ap.cvTooBig'); }
        else { cv = await new Promise(res => { const fr = new FileReader(); fr.onload = () => res({name:f0.name, data:fr.result}); fr.readAsDataURL(f0); }); }
      }
      APPLIED[j.id] = {name, contact:$('#apContact').value.trim(), msg, lang:from, sentAt:Date.now(), cv, status:'new', replies:[]};
      saveSets();
      const R4 = window.__relay;
      if(R4 && R4.getID()){ APPLIED[j.id].replyPub = R4.hexOf(R4.getID().bytes); try{ R4.publishApp(j, APPLIED[j.id]); }catch(e){} }
      const log = (R4 && R4.logRelay) ? R4.logRelay : (()=>{});
      log('[job] application → ' + j.company + ' · ' + j.title + (note? ' · '+note : ''));
      $('#apMsgBox').textContent = t('ap.sent') + (note? ' '+note : '');
      renderJobs();
      setTimeout(() => $('#applyModal').classList.remove('on'), 1400);
      // sandbox employer auto-reply
      setTimeout(() => { log('[relay] ← reply from ' + j.company + ': "We received your application — interview this week."'); }, 2600);
      renderApps();
    };
  }

  // ---------- post a job ----------
  $('#postJobBtn').addEventListener('click', () => {
    const prof = (()=>{ try{ return JSON.parse(localStorage.getItem('su_profile')||'{}'); }catch(e){ return {}; } })();
    $('#pjBody').innerHTML = `
      <div class="fs-17 fw-800">${esc(t('pj.title'))}</div>
      <div class="mut mb-10">Published jobs sync to your other devices via the relay — offline posts queue and flush on reconnect.</div>
      <label>${esc(t('pj.firm'))}<input id="pjFirm" value="${esc(prof.name?prof.name+' GmbH':'' || '')}" placeholder="Company name"></label>
      <label class="mt-10">${esc(t('pj.t1'))}<input id="pjT1" placeholder="e.g. Barista"></label>
      <div class="row mt-10 gap-8">
        <label class="flex-1">${esc(t('pj.cat'))}<select id="pjCat">${CATS.map(c=>`<option>${c}</option>`).join('')}</select></label>
        <label class="flex-1">${esc(t('pj.city'))}<input id="pjCity" value="${esc(prof.city||'Berlin')}" placeholder="City"></label>
      </div>
      <div class="row mt-10 gap-8">
        <label class="flex-1">${esc(t('pj.type'))}<select id="pjType">${TYPES.map(x=>`<option>${x}</option>`).join('')}</select></label>
        <label class="flex-1">${esc(t('pj.salMin'))}<input id="pjMin" type="number" placeholder="15"></label>
        <label class="flex-1">${esc(t('pj.salMax'))}<input id="pjMax" type="number" placeholder="20"></label>
        <label class="flex-1">${esc(t('pj.unit'))}<select id="pjUnit"><option>€/h</option><option>€/mo</option></select></label>
      </div>
      <label class="mt-10">${esc(t('pj.desc'))}<textarea id="pjDesc" rows="4" placeholder="What the job is, hours, team, perks"></textarea></label>
      <label class="mt-10">${esc(t('pj.langs'))}<input id="pjLangs" value="${esc(LANG)}" placeholder="comma-separated: de, en, tr"></label>
      ${(()=>{ try{ return (+localStorage.getItem('jz_feat_days')||0)>0 ? '<label class="row mt-10 gap-8 fw-600 fs-13.5"><input type="checkbox" id="pjFeat" checked class="w-auto flex-0-0-auto"> '+esc(t('sh.useCredit'))+'</label>' : ''; }catch(e){ return ''; } })()}
      <div class="row mt-12 gap-8">
        <button  class="primary flex-1" id="pjPub" >${esc(t('pj.pub'))}</button>
        <button  class="ghost w-auto" id="pjClose" >${esc(t('pj.close'))}</button>
      </div>
      <div id="pjMsg" class="mut mt-8 fs-12.5"></div>`;
    $('#postModal').classList.add('on');
    $('#pjClose').onclick = () => $('#postModal').classList.remove('on');
    $('#pjPub').onclick = () => {
      const title=$('#pjT1').value.trim(), firm=$('#pjFirm').value.trim(), city=$('#pjCity').value.trim(), desc=$('#pjDesc').value.trim();
      if(!title || !firm || !city || !desc){ $('#pjMsg').textContent = t('pj.err'); return; }
      const min=+$('#pjMin').value||0, max=+$('#pjMax').value||min;
      const langs = ($('#pjLangs').value||'en').split(',').map(s=>s.trim()).filter(Boolean);
      EXTRA.push({id:'u'+Date.now(), title, company:firm, cat:$('#pjCat').value, city, km:0, type:$('#pjType').value,
        salMin:min, salMax:max||min, unit:$('#pjUnit').value, remote:'onsite', posted:0, applies:0, verified:false, reloc:($('#pjReloc')||{}).checked||false, langs,
        desc, reqs:[]});
      try{ const _pf = document.getElementById('pjFeat'); if(_pf && _pf.checked){ const _d = +(localStorage.getItem('jz_feat_days')||0); if(_d>0){ const _last = EXTRA[EXTRA.length-1]; if(_last){ _last.promoted = true; _last.featuredUntil = Date.now() + 86400000; localStorage.setItem('jz_feat_days', String(_d-1)); if(window.jzToast) window.jzToast(t('sh.applied')); } } } }catch(e){}
      try{ localStorage.setItem('su_jobs_extra', JSON.stringify(EXTRA)); }catch(e){}
      const R5 = window.__relay;
      if(R5 && R5.logRelay) R5.logRelay('[job] published: ' + title + ' @ ' + firm + (R5.RELAY && R5.RELAY.on ? ' → relay ✓ syncing to other devices' : ' (offline — queued, flushes on reconnect)'));
      try{ if(R5 && R5.publishJob) R5.publishJob(EXTRA[EXTRA.length - 1]); }catch(e){}
      $('#postModal').classList.remove('on');
      renderJobs();
      renderMyPosted();
    };
  });

  // ---------- applications inbox (upgraded from old Chats pane) ----------
  function renderApps(){
    const box = document.getElementById('appsList'); if(!box) return;
    const ids = Object.keys(APPLIED);
    if(!ids.length){ box.innerHTML = '<div class="card">' + esc(t('apps.empty')) + '</div>'; return; }
    migrateStates();
    box.innerHTML = ids.map(id => { const j = jobById(id), a = APPLIED[id]; if(!j) return '';
      return '<div class="card ta-left">'
        + '<div class="row ju-space-between al-flex-start"><div><b>' + esc(j.title) + '</b><div class="mut">' + esc(j.company) + ' · ' + esc(j.city) + ' · sent ' + new Date(a.sentAt).toLocaleString() + (a.cv ? ' · <a download="' + esc(a.cv.name) + '" href="' + a.cv.data + '" class="c-var(--acc)">📎 CV</a>' : '') + '</div></div>'
        + '<div class="mt-6 d-flex gap-8 al-center">' + stChip(a.status || 'new') + ((TERMINAL.indexOf(a.status || 'new') >= 0) ? '' : '<button  class="ghost ibWd w-auto fs-11.5 p-3-9" data-id="' + id + '" >↩ ' + esc(t('apps.withdraw')) + '</button>') + '</div>'
        + '<div class="mt-10 bo-3-solid-var(--line) pl-10">'
        + '<div class="mut fs-12">You' + (a.lang ? ' · ' + esc(LANGS[a.lang]||a.lang) : '') + '</div><div>' + esc(a.msg) + '</div>'
        + ((a.replies && a.replies.length ? a.replies : [{who:'employer', text:'We received your application — interview this week. Please bring your certificates.'}]).map(r => '<div class="mut fs-12 mt-8">' + (r.who==='you' ? 'You' : esc(j.company)) + ' · ' + (r.at ? new Date(r.at).toLocaleString() : esc(t('apps.replied'))) + '</div><div>' + esc(r.text) + '</div>').join(''))
        + '<div class="row mt-8 gap-6"><input  class="fuIn flex-1" data-id="' + id + '" placeholder="' + esc(t('apps.follow')) + '" ><button  class="ghost fuBtn w-auto" data-id="' + id + '" >' + esc(t('apps.send')) + '</button></div>'
        + '<div  class="fuOut mut fs-13" data-id="' + id + '" ></div></div></div>';
    }).join('');
    box.querySelectorAll('.ibWd').forEach(b => b.addEventListener('click', () => {
      const a = APPLIED[b.dataset.id]; if(!a || TERMINAL.indexOf(a.status || 'new') >= 0) return;
      a.status = 'withdrawn'; a.timeline = a.timeline || []; a.timeline.push({ s: 'withdrawn', at: Date.now() });
      saveSets(); renderApps(); renderInbox();
    }));
    box.querySelectorAll('.fuBtn').forEach(b => b.addEventListener('click', () => {
      const jj = jobById(b.dataset.id); if(!jj) return;
      const inp = box.querySelector('.fuIn[data-id="' + b.dataset.id + '"]');
      const txt = ((inp && inp.value) || '').trim(); if(!txt) return;
      inp.value = '';
      const aa2 = APPLIED[b.dataset.id]; if(aa2){ aa2.replies = aa2.replies||[]; aa2.replies.push({who:'you', text:txt, at:Date.now()}); saveSets(); }
      const out = box.querySelector('.fuOut[data-id="' + b.dataset.id + '"]');
      out.innerHTML = '<div class="mt-6">' + esc(txt) + '</div><div class="mut fs-12 mt-6">' + esc(jj.company) + ': Thanks — noted. We will get back to you shortly.</div>';
      log('[job] follow-up → ' + jj.company + ': ' + txt.slice(0, 60));
    }));
  }

  // ---------- my posted jobs (p-me card) ----------
  function renderMyPosted(){
    const box = document.getElementById('myPostedJobs'); if(!box) return;
    const rows = EXTRA.map(j => ({j:j, tag:''})).concat(REMOTE.map(j => ({j:j, tag:' · 📱 synced'})));
    if(!rows.length){ box.textContent = t('me.none'); return; }
    box.innerHTML = rows.map(r => '<div class="row ju-space-between gap-8 mt-6"><span class="mw-0-ov-anywhere">' + esc(r.j.title) + ' · ' + esc(r.j.company) + ' · ' + esc(r.j.city) + r.tag + '</span><button  class="ghost unpost w-auto flex-0-0-auto" data-id="' + esc(r.j.id) + '" >' + esc(t('me.unpost')) + '</button></div>').join('');
    box.querySelectorAll('.unpost').forEach(b => b.addEventListener('click', () => {
      const id = b.dataset.id;
      const job = EXTRA.find(x => x.id === id) || REMOTE.find(x => x.id === id);
      let i = EXTRA.findIndex(x => x.id === b.dataset.id);
      let removed = i > -1;
      if(removed){ EXTRA.splice(i, 1); try{ localStorage.setItem('su_jobs_extra', JSON.stringify(EXTRA)); }catch(e){} }
      i = REMOTE.findIndex(x => x.id === id);
      if(i > -1){ removed = true; REMOTE.splice(i, 1); try{ localStorage.setItem('su_jobs_remote', JSON.stringify(REMOTE.slice(-200))); }catch(e){} try{ if(window.__refreshMap) window.__refreshMap(); }catch(e){} }
      renderJobs(); renderMyPosted();
      if(removed){ const bx = document.getElementById('myPostedJobs'); if(bx) bx.insertAdjacentHTML('afterbegin', '<div class="c-var(--ok) fw-600 m-2-0-6">✓ "' + esc(job ? job.title : '') + '" ' + esc(t('me.unposted')) + '</div>'); }
    }));
  }

  // ---------- employer inbox ----------
  // ---------- employer inbox (state machine) ----------
  function renderInbox(){
    const box = document.getElementById('inboxList'); if(!box) return;
    const ids = Object.keys(APPLIED);
    if(!ids.length){ box.innerHTML = '<div class="card">' + esc(t('ib.empty')) + '</div>'; return; }
    migrateStates();
    box.innerHTML = ids.map(id => { const j = jobById(id), a = APPLIED[id]; if(!j) return '';
      if(!a.replies) a.replies = [];
      const st = a.status || 'new';
      const nx = nextOf(st);
      const closed = TERMINAL.indexOf(st) >= 0;
      const hist = (a.timeline && a.timeline.length)
        ? a.timeline.map(e => esc(t('st.' + e.s) || e.s)).join(' → ')
        : esc(t('st.new'));
      return '<div class="card ta-left">'
        + '<div class="row ju-space-between al-flex-start"><div><b>' + esc(a.name || 'Candidate') + '</b><div class="mut">' + esc(j.title) + ' · ' + esc(j.company) + '</div></div><div>' + stChip(st) + '</div></div>'
        + '<div class="mut mt-6 fs-11.5">' + esc(t('ib.hist')) + ': ' + hist + '</div>'
        + '<div class="mt-10 bo-3-solid-var(--line) pl-10">'
        + (a.cv ? '<div class="mb-6">📎 <a download="' + esc(a.cv.name) + '" href="' + a.cv.data + '" class="c-var(--acc)">' + esc(a.cv.name) + '</a></div>' : '')
        + '<div>' + esc(a.msg) + '</div>'
        + a.replies.map(r => '<div class="mut fs-12 mt-8">' + (r.who === 'you' ? 'You' : 'Employer') + (r.at ? ' · ' + new Date(r.at).toLocaleDateString() : '') + ': ' + esc(r.text) + '</div>').join('')
        + '</div>'
        + (closed
          ? '<div class="mut mt-10 fs-12.5">🔒 ' + esc(t('ib.closed')) + '</div>'
          : '<div class="row mt-10 gap-6">'
            + (nx ? '<button  class="primary ibAdv w-auto flex-1" data-id="' + id + '" data-to="' + nx + '" >' + esc(t('ib.advance')) + ' — ' + esc(t('st.' + nx)) + ' →</button>' : '')
            + '<button  class="ibRj w-auto" data-id="' + id + '" >✗ ' + esc(t('ib.rejected')) + '</button>'
            + '</div>'
            + '<div class="row mt-8 gap-6"><input  class="ibIn flex-1" data-id="' + id + '" placeholder="' + esc(t('ib.replyTo')) + '" ><button  class="ibSend w-auto" data-id="' + id + '" >➤</button></div>')
        + '</div>';
    }).join('');
    const setStatus = (a, s, note) => {
      a.status = s; a.timeline = a.timeline || []; a.timeline.push({ s: s, at: Date.now() });
      saveSets();
      try{ const R6 = window.__relay; const jj = jobById(Object.keys(APPLIED).find(k => APPLIED[k] === a)); if(jj && R6 && R6.publishReply) R6.publishReply(jj, a, s, note || ''); }catch(e){}
    };
    box.querySelectorAll('.ibAdv').forEach(b => b.addEventListener('click', () => { const a = APPLIED[b.dataset.id]; if(a) setStatus(a, b.dataset.to, ''); renderInbox(); renderApps(); }));
    box.querySelectorAll('.ibRj').forEach(b => b.addEventListener('click', () => { const a = APPLIED[b.dataset.id]; if(a) setStatus(a, 'rejected', ''); renderInbox(); renderApps(); }));
    box.querySelectorAll('.ibSend').forEach(b => b.addEventListener('click', () => {
      const a = APPLIED[b.dataset.id]; if(!a) return;
      const inp = box.querySelector('.ibIn[data-id="' + b.dataset.id + '"]');
      const txt = ((inp && inp.value) || '').trim(); if(!txt) return;
      a.replies = a.replies || [];
      a.replies.push({ who: 'employer', text: txt, at: Date.now() });
      inp.value = ''; saveSets();
      try{ const R7 = window.__relay; const jj = jobById(b.dataset.id); if(jj && R7 && R7.publishReply) R7.publishReply(jj, a, a.status, txt); }catch(e){}
      renderInbox(); renderApps();
    }));
  }

  function initEmployerProfile(){
    const btn = document.getElementById('empSave');
    if(btn) btn.addEventListener('click', () => {
      const firm = (document.getElementById('empFirm').value||'').trim(), mail = (document.getElementById('empMail').value||'').trim();
      try{ localStorage.setItem('su_employer', JSON.stringify({firm, mail})); }catch(e){}
      const m = document.getElementById('empMsg'); if(m) m.textContent = t('me.empSaved');
      renderInbox();
    });
    try{ const emp = JSON.parse(localStorage.getItem('su_employer')||'null'); if(emp){ const f=document.getElementById('empFirm'); if(f&&emp.firm) f.value=emp.firm; const ml=document.getElementById('empMail'); if(ml&&emp.mail) ml.value=emp.mail; } }catch(e){}
  }

  // ---------- boot ----------
  fillSelects();
  renderJobs();
  renderApps();
  renderMyPosted();
  renderInbox();
  initEmployerProfile();
  window.__JOBS = allJobs;      // map script reads jobs instead of profiles
  window.__openJob = openJob;   // map popup "View job →"
  // bridge: the relay module (type=module) delivers remote events here
  window.__board = {
    jobById, allJobs, renderJobs, renderApps, renderInbox, saveSets,
    mergeFavs(ids, ts){
      try{
        if(ts != null && ts <= (window.__lastFavTs || 0)) return; // stale event
        window.__lastFavTs = ts || Date.now();
        const list = Array.isArray(ids) ? ids.map(String).slice(0, 500) : [];
        if(list.length === SAVED.length && list.every(x => SAVED.includes(x))) return; // no change
        SAVED = list; saveSets();
        try{ renderJobs(); }catch(e){}
        try{ renderFavs(); }catch(e){}
      }catch(e){}
    },
    get APPLIED(){ return APPLIED; },
    addRemoteJob(c){
      REMOTE.push(Object.assign({}, c, { id: c.slug, remote: true, applies: 0 }));
      try{ localStorage.setItem('su_jobs_remote', JSON.stringify(REMOTE.slice(-200))); }catch(e){}
      try{ renderJobs(); }catch(e){}
      try{ if(window.__refreshMap) window.__refreshMap(); }catch(e){}
    },
    addStubJob(c){
      EXTRA.push({ id: c.slug, title: c.title || 'Posted job', company: c.company || '', city: c.city || '', cat: 'other', type: 'onsite', salMin: 0, salMax: 0, unit: '€', remote: 'onsite', posted: 0, applies: 0, verified: false, langs: [], desc: '', reqs: [], stub: true });
      try{ localStorage.setItem('su_jobs_extra', JSON.stringify(EXTRA)); }catch(e){}
      try{ renderMyPosted(); }catch(e){}
      try{ if(window.__refreshMap) window.__refreshMap(); }catch(e){}
    },
    addApplication(slug, app){
      APPLIED[slug] = app;
      saveSets();
      try{ renderInbox(); }catch(e){}
      try{ renderApps(); }catch(e){}
    },
    addEmployerReply(slug, status, text, at){
      const a = APPLIED[slug]; if(!a) return false;
      a.replies = a.replies || [];
      a.replies.push({ who: 'employer', text: text || '', at: at || Date.now() });
      a.timeline = a.timeline || [];
      if(status && status !== a.status){ a.status = status; a.timeline.push({ s: status, at: at || Date.now() }); }
      saveSets();
      try{ renderInbox(); }catch(e){}
      try{ renderApps(); }catch(e){}
      return true;
    }
  };
  const appsTab = document.querySelector('.tab[data-p="apps"]'); if(appsTab) appsTab.addEventListener('click', renderApps);
  const inboxTab = document.querySelector('.tab[data-p="inbox"]'); if(inboxTab) inboxTab.addEventListener('click', renderInbox);
  const meTab = document.querySelector('.tab[data-p="me"]'); if(meTab) meTab.addEventListener('click', renderMyPosted);
  const favsTab = document.querySelector('.tab[data-p="favs"]'); if(favsTab) favsTab.addEventListener('click', renderFavs);
  if(LANG !== 'en') ensureUiLang();
})();


/* JobZone local analytics (sandbox): events stay in this browser only. Read by /dashboard/. */
(function(){
  function track(name, data){
    try{
      var ev = {t:name, d:data||{}, ts:Date.now()};
      var a; try{ a = JSON.parse(localStorage.getItem('jz_events')||'[]'); }catch(e){ a=[]; }
      if(!Array.isArray(a)) a=[];
      a.push(ev); if(a.length>300) a=a.slice(-300);
      localStorage.setItem('jz_events', JSON.stringify(a));
    }catch(e){}
  }
  window.jzTrack = track;
  document.addEventListener('click', function(e){
    var t = e.target; if(!t || !t.closest) return;
    var jbk = t.closest('.jbk'); if(jbk){ track('save_toggle'); return; }
    var jc = t.closest('.jcard'); if(jc){ track('job_view', {id:jc.dataset.id||'', title:((jc.querySelector('.jtitle')||{}).textContent||'').trim()}); return; }
    var tab = t.closest('.tab'); if(tab){ track('tab_switch', {pane:tab.dataset.p||''}); return; }
    var rep = t.closest('.report'); if(rep){ track('ad_slot_click', {label:((rep.textContent)||'').trim().slice(0,40)}); return; }
    if(t.closest('#apSend')){ track('apply_send'); }
  }, true);
  document.addEventListener('change', function(e){
    var s = e.target; if(s && s.id === 'jdTrSel') track('job_translate', {to:s.value});
  }, true);
})();


/* ---------- PWA: install + service worker ---------- */
(function(){
  var t = window.jzT || function(k){ return k; };
  if('serviceWorker' in navigator){
    function showUpdateToast(){ try{ var d=document.createElement('div'); d.setAttribute('role','status'); d.style.cssText='position:fixed;left:50%;bottom:18px;transform:translateX(-50%);background:#1c1e21;color:#fff;padding:10px 14px;border-radius:12px;font-size:13px;z-index:9999;box-shadow:0 6px 18px rgba(0,0,0,.35);display:flex;align-items:center;gap:10px;white-space:nowrap'; d.appendChild(document.createTextNode('New version available')); var b=document.createElement('button'); b.textContent='Reload'; b.style.cssText='background:#0d9e6e;color:#fff;border:0;border-radius:8px;padding:5px 12px;font-weight:700;cursor:pointer'; b.addEventListener('click',function(){ location.reload(); }); d.appendChild(b); document.body.appendChild(d); setTimeout(function(){ d.remove(); }, 15000); }catch(e){ try{ fetch('/api/error', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({m:'SW update toast failed',s:location.pathname,l:Date.now(),u:''}), keepalive:true}).catch(function(){});}catch(_){}} }
    /* TEMP debug aid: fills #swVer with the ACTIVE SW version; shows "vActive→vDeployed" if the deployed sw.js is newer (stale SW). Remove with the pill in index.html + message handler in sw.js. */
    function showSwVer(reg){
      var el = document.getElementById('swVer'); if(!el) return;
      function fmt(v){ return v ? String(v).replace('jobzone-v','v') : ''; }
      function render(act, dep){
        if(act && dep && act !== dep){ el.textContent = fmt(act)+'→'+fmt(dep); el.title = 'Active '+act+', deployed '+dep+' — reload to update'; }
        else if(act || dep){ el.textContent = fmt(act||dep); el.title = act ? 'Active service worker version' : 'Deployed version (activates on next load)'; }
        else el.textContent = 'v?';
      }
      fetch('/sw.js',{cache:'no-store'}).then(function(r){ return r.text(); }).catch(function(){ return ''; }).then(function(t){
        var dep = (String(t).match(/jobzone-v\d+/)||[''])[0];
        var w = reg && reg.active;
        if(w && w.postMessage){
          try{
            var ch = new MessageChannel();
            ch.port1.onmessage = function(ev){ render((ev.data && ev.data.v) || '', dep); };
            w.postMessage('jz-sw-version', [ch.port2]);
            setTimeout(function(){ if(el.textContent === 'v–') render('', dep); }, 1500);
            return;
          }catch(e){}
        }
        render('', dep);
      });
    }
    window.addEventListener('load', function(){ if(!navigator.serviceWorker) return; navigator.serviceWorker.register('/sw.js').then(function(reg){ showSwVer(reg); reg.addEventListener('updatefound', function(){ var nw = reg.installing; if(!nw) return; nw.addEventListener('statechange', function(){ if(nw.state === 'installed' && navigator.serviceWorker.controller) showUpdateToast(); }); }); }).catch(function(){}); });
  }
  var deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', function(e){ e.preventDefault(); deferredPrompt = e; });
  window.addEventListener('appinstalled', function(){ deferredPrompt = null; });
  function isStandalone(){
    return (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  }
  function platform(){
    var ua = navigator.userAgent || '';
    if(/android/i.test(ua)) return 'android';
    if(/iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1)) return 'ios';
    return 'desktop';
  }
  function esc(s){ return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
  function openAppModal(){
    var p = platform(), html = '';
    html += '<div class="d-flex al-center gap-10 mb-6"><img src="/apple-touch-icon.png" width="44" height="44" class="br-10" alt="JobZone"><b class="fs-18">' + t('app.title') + '</b></div>';
    html += '<div class="mut mb-12">' + t('app.sub') + '</div>';
    if(isStandalone()){
      html += '<div class="p-12-14 bd-1-solid-var(--line) br-12 bg-rgba(13,158,110,.08) c-var(--ok) fw-600">' + t('app.installed') + '</div>';
    } else if(p === 'ios'){
      html += '<div class="fw-700 mb-6">' + t('app.ios') + '</div>';
      html += '<ol class="m-0-0-8-18 p-0 fs-14.5"><li>' + t('app.ios1') + '</li><li>' + t('app.ios2') + '</li><li>' + t('app.ios3') + '</li></ol>';
      html += '<div class="mut fs-13.5 mb-12">' + t('app.ios4') + '</div>';
    } else if(p === 'android' && deferredPrompt){
      html += '<button  class="primary w-100% mb-8" id="appInstallBtn" >' + t('app.install') + '</button>';
      html += '<div class="mut fs-13.5 mb-12">' + t('app.installOr') + '</div>';
    } else {
      html += '<div class="fw-700 mb-4">' + t('app.desktop') + '</div>';
      html += '<div class="mut fs-14 mb-12">' + t('app.desktopNote') + (p === 'android' ? '<br>' + t('app.installOr') : '') + '</div>';
    }
    html += '<button  class="ghost w-100% mb-8" id="appShareBtn" >📤 ' + t('sh.appShare') + '</button>';
    html += '<div class="mut fs-12.5 bo-1-solid-var(--line) pt-10 mb-12">' + t('app.stores') + '</div>';
    html += '<button id="appClose" class="w-100%">' + t('common.close') + '</button>';
    var body = document.getElementById('appBody');
    body.innerHTML = html; styleify(body);
    var _ab = document.getElementById('appShareBtn'); if(_ab) _ab.addEventListener('click', function(){ try{ window.jzDoShare && window.jzDoShare(); }catch(e){} });
    document.getElementById('appModal').classList.add('on');
    document.getElementById('appClose').onclick = function(){ document.getElementById('appModal').classList.remove('on'); };
    var ib = document.getElementById('appInstallBtn');
    if(ib) ib.onclick = function(){
      if(!deferredPrompt) return;
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then(function(c){ deferredPrompt = null; document.getElementById('appModal').classList.remove('on'); if(c && c.outcome === 'accepted'){ try{ window.__jzGrant && window.__jzGrant('install'); }catch(e){} } });
    };
  }
  var ab = document.getElementById('appBtn');
  if(ab) ab.addEventListener('click', openAppModal);
  // mobile FAB: hide over the map pane (its bottom-right controls would collide)
  var mapPane = document.getElementById('p-map');
  var mobMQ = window.matchMedia('(max-width:600px)');
  function applyFab(){
    var b = document.getElementById('postJobBtn'); if(!b) return;
    var onMap = mapPane && mapPane.classList.contains('on');
    b.style.display = (mobMQ.matches && onMap) ? 'none' : '';
  }
  if(mapPane) new MutationObserver(applyFab).observe(mapPane, {attributes:true, attributeFilter:['class']});
  if(mobMQ.addEventListener) mobMQ.addEventListener('change', applyFab);
  applyFab();
  document.getElementById('appModal').addEventListener('click', function(e){ if(e.target === this) this.classList.remove('on'); });
  window.jzOpenAppModal = openAppModal;
  window.jzTrack && window.jzTrack('app_install_open', {platform: platform()});
})();
/* ---- share + 1-day-featured reward (18 Dec) ---- */
(function(){
  if(window.__jzShareInit) return; window.__jzShareInit = true;
  var LS_D = 'jz_feat_days', LS_R = 'jz_rewards';
  function days(){ try{ return Math.max(0, +(localStorage.getItem(LS_D)||0)); }catch(e){ return 0; } }
  function setDays(n){ try{ localStorage.setItem(LS_D, String(Math.max(0, n|0))); }catch(e){} }
  function rewards(){ try{ return JSON.parse(localStorage.getItem(LS_R)||'{}'); }catch(e){ return {}; } }
  function toast(msg){ var d=document.createElement('div'); d.className='jzToast'; d.textContent=msg; document.body.appendChild(d); setTimeout(function(){ try{ d.remove(); }catch(e){} }, 2600); }
  window.jzToast = toast;
  function confetti(){
    if(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var box=document.createElement('div'); box.className='confettiBox';
    var cols=['#e0483e','#f59e0b','#10b981','#3b82f6','#a855f7','#ffffff'];
    for(var i=0;i<70;i++){ var p=document.createElement('i');
      p.style.left=(Math.random()*100)+'%'; p.style.background=cols[i%cols.length];
      p.style.animationDuration=(2.2+Math.random()*1.4)+'s'; p.style.animationDelay=(Math.random()*0.7)+'s';
      box.appendChild(p); }
    document.body.appendChild(box); setTimeout(function(){ try{ box.remove(); }catch(e){} }, 4300);
  }
  function celebrate(kind){
    confetti();
    var m=document.createElement('div'); m.className='modal on';
    m.innerHTML='<div class="card celebCard ta-left mxw-420 w-100%">'
      +'<div class="fs-44 ta-center lh-1.1">🎉</div>'
      +'<h3 class="m-8-0-4 ta-center">'+esc(t('sh.congrats'))+'</h3>'
      +'<p class="m-0-0-4 fw-700 ta-center c-var(--acc)">'+esc(t('sh.featDay'))+'</p>'
      +'<p class="mut m-0-0-10 ta-center fs-13.5">'+esc(kind==='install'?t('sh.rewInstall'):t('sh.rewShare'))+'</p>'
      +'<p class="mut m-0-0-14 ta-center fs-12.5">'+esc(t('sh.daysLeft'))+days()+'</p>'
      +'<div class="row gap-8"><button  class="primary flex-1" id="celOk" >'+esc(t('sh.nice'))+'</button></div></div>';
    document.body.appendChild(m);
    m.addEventListener('click', function(e){ if(e.target===m || (e.target.id||'')==='celOk'){ try{ m.remove(); }catch(_){} } });
  }
  function grant(kind){
    var r = rewards(); if(r[kind]) return false;
    r[kind] = Date.now(); try{ localStorage.setItem(LS_R, JSON.stringify(r)); }catch(e){}
    setDays(days()+1); celebrate(kind);
    try{ window.jzTrack && window.jzTrack('share_reward', {kind:kind, days:days()}); }catch(e){}
    return true;
  }
  window.__jzGrant = grant;
  function doShare(){
    var url='https://jobzone.pages.dev/';
    var text='JobZone — free job board: verified employers, transparent salaries, apply in your language.';
    var shared=false, via='copy';
    if(navigator.share){
      navigator.share({title:'JobZone', text:text, url:url}).then(function(){
        grant('share'); try{ window.jzTrack && window.jzTrack('app_share', {via:'native'}); }catch(_){}
      }).catch(function(e){
        if(e && e.name==='AbortError') return;
        copyFallback();
      });
      return;
    }
    copyFallback();
    function copyFallback(){
      var done=function(){ shared=true; toast(t('sh.copied')); grant('share'); try{ window.jzTrack && window.jzTrack('app_share', {via:'copy'}); }catch(_){} };
      if(navigator.clipboard && navigator.clipboard.writeText){
        navigator.clipboard.writeText(text+' '+url).then(done, function(){ toast(url); shared=true; });
      } else {
        try{ var ta=document.createElement('textarea'); ta.value=text+' '+url; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); done(); }catch(e){ toast(url); shared=true; }
      }
    }
  }
  window.jzDoShare = doShare;
  var sb=document.getElementById('shareBtn'); if(sb) sb.addEventListener('click', doShare);
  window.addEventListener('appinstalled', function(){ grant('install'); });
})();

