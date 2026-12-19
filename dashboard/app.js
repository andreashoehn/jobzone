// Dashboard client logic — extracted from inline <script> blocks 2026-12-18 (CSP hardening).
const $ = s => document.querySelector(s);
const esc = s => String(s==null?'':s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const TODAY = new Date(); TODAY.setHours(12,0,0,0);
const fmtDate = iso => { if(!iso) return '—'; const d = new Date(iso+'T12:00:00'); return d.toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}); };
const daysTo = iso => { if(!iso) return null; const d = new Date(iso+'T12:00:00'); return Math.round((d-TODAY)/86400000); };
const eur = n => '€' + Number(n||0).toLocaleString('en-GB');
function toast(msg){ const t=$('#toast'); t.textContent=msg; t.classList.add('on'); clearTimeout(t._h); t._h=setTimeout(()=>t.classList.remove('on'),2600); }

let LEDGER = {slots:[],transactions:[]}, JOBS = null, OVERLAY = {slots:[],transactions:[]};
try{ OVERLAY = JSON.parse(localStorage.getItem('jz_ledger_overlay')||'{}'); }catch(e){ OVERLAY={}; }
if(!OVERLAY || typeof OVERLAY!=='object' || Array.isArray(OVERLAY)) OVERLAY={};
if(!Array.isArray(OVERLAY.slots)) OVERLAY.slots=[];
if(!Array.isArray(OVERLAY.transactions)) OVERLAY.transactions=[];

/* Stripe test-mode config (owner settings, this browser) */
let SCFG={week:'',block:''};
try{ Object.assign(SCFG, JSON.parse(localStorage.getItem('jz_stripe')||'{}')); }catch(e){}
function saveStripe(){ SCFG.week=($('#plWeek').value||'').trim(); SCFG.block=($('#plBlock').value||'').trim(); localStorage.setItem('jz_stripe',JSON.stringify(SCFG)); toast('✓ Stripe test links saved (this browser)'); }
try{ $('#plWeek').value=SCFG.week||''; $('#plBlock').value=SCFG.block||''; $('#plSaveW').addEventListener('click',saveStripe); $('#plSaveB').addEventListener('click',saveStripe); }catch(e){}
/* read-only status: which payment links are actually configured in the repo (data/monetization.json) */
try{ fetch('/data/monetization.json',{cache:'no-store'}).then(r=>r.ok?r.json():{}).then(m=>{ const s=(m&&m.stripe)||{}, el=$('#plStatus'); if(el) el.innerHTML='Repo links (live on site): ' + [['week','featuredWeekLink'],['block','blockLink'],['city excl.','cityExclusiveLink'],['sub','featuredSubLink']].map(p=>p[0]+' '+(s[p[1]]?'✓':'—')).join(' · '); }).catch(()=>{}); }catch(e){}

async function load(){
  // read a data file as JSON; if the server answered HTML (SPA fallback / file:// preview), say so clearly instead of a parse error
  const readJson = async (r, name) => {
    const t = await r.text();
    if(/^\s*<!doctype|^\s*<html/i.test(t)) throw new Error(name+' answered with HTML (page fallback, not the JSON file) — open the site via http(s) with the data/ folder deployed');
    try{ return JSON.parse(t); }catch(e){ throw new Error(name+' is not valid JSON ('+e.message+')'); }
  };
  try{
    const [lr, jr] = await Promise.all([fetch('/data/ledger.json',{cache:'no-store'}), fetch('/data/jobs.json',{cache:'no-store'})]);
    LEDGER = await readJson(lr,'data/ledger.json'); JOBS = await readJson(jr,'data/jobs.json');
    let normalized = false;
    if(!LEDGER || !Array.isArray(LEDGER.slots) || !Array.isArray(LEDGER.transactions)){ LEDGER = {version:(LEDGER&&LEDGER.version)||'?', currency:'EUR', rateModel:'flat', slots:[], transactions:[]}; normalized = true; }
    if(!JOBS || !Array.isArray(JOBS.jobs)){ JOBS = {jobs:[]}; normalized = true; }
    if(normalized) toast('⚠ data file(s) malformed — showing empty; check data/ledger.json + data/jobs.json');
  }catch(e){ $('#kpis').innerHTML = '<div class="kpi warn"><div class="l">Error</div><div class="v">⚠</div><div class="s">'+esc(e.message)+'</div></div>'; return; }
  renderAll();
}

function merged(){
  const slots = [...(Array.isArray(LEDGER.slots)?LEDGER.slots:[])]; const tx = [...(Array.isArray(LEDGER.transactions)?LEDGER.transactions:[])];
  (Array.isArray(OVERLAY.slots)?OVERLAY.slots:[]).forEach(s=>{ const i=slots.findIndex(x=>x.id===s.id); if(i>=0) slots[i]=Object.assign(slots[i],s); else slots.push(s); });
  (Array.isArray(OVERLAY.transactions)?OVERLAY.transactions:[]).forEach(t=>{ const i=tx.findIndex(x=>x.id===t.id); if(i>=0) tx[i]=Object.assign(tx[i],t); else tx.push(t); });
  return {slots, tx};
}

function renderKpis(M){
  const tx = M.tx;
  const paid = tx.filter(t=>t.status==='paid');
  const pending = tx.filter(t=>t.status==='invoice-pending');
  const refunded = tx.filter(t=>t.status==='refunded');
  const billed = paid.concat(pending).reduce((a,t)=>a+Number(t.amount||0),0);
  const got = paid.reduce((a,t)=>a+Number(t.amount||0),0);
  const sold = M.slots.filter(s=>s.status==='sold');
  const open = M.slots.filter(s=>s.status!=='sold');
  const active = sold.filter(s=>(daysTo(s.end)??-999)>=0);
  const runRate = active.reduce((a,s)=>a+Number(s.rateWeek||29),0);
  const soon = sold.map(s=>({s,d:daysTo(s.end)})).filter(x=>x.d!==null&&x.d>=0&&x.d<=14).sort((a,b)=>a.d-b.d)[0];
  const jobs = (JOBS&&Array.isArray(JOBS.jobs))?JOBS.jobs:[];
  const featured = jobs.filter(j=>j&&j.promoted).length;
  const applies = jobs.reduce((a,j)=>a+(j.applies||0),0);
  const thisMonth = paid.filter(t=>t.date&&t.date.slice(0,7)===TODAY.toISOString().slice(0,7)).reduce((a,t)=>a+Number(t.amount||0),0);
  $('#asOf').textContent = 'as of ' + TODAY.toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'});
  $('#kpis').innerHTML = [
    ['Billed (all-time)', eur(billed), paid.length+' paid · '+pending.length+' pending · '+(refunded.length?refunded.length+' refunded':'no refunds'), billed>0?'good':''],
    ['Received', eur(got), 'this month: '+eur(thisMonth), ''],
    ['Weekly run rate', eur(runRate), active.length+' active featured slots', runRate>0?'good':''],
    ['Slots', sold.length+' sold / '+open.length+' open', M.slots.length+' total in inventory', ''],
    ['Next renewal', soon?soon.d+' days':'—', soon?esc(soon.s.advertiser)+' · '+esc(soon.s.target):'nothing in 14 days', soon&&soon.d<=3?'warn':''],
    ['Jobs live', jobs.length+' listings', featured+' promoted · '+applies+' applications (seed)', ''],
  ].map(([l,v,s,cls])=>'<div class="kpi '+cls+'"><div class="l">'+esc(l)+'</div><div class="v">'+esc(v)+'</div><div class="s">'+esc(s)+'</div></div>').join('');
}

function renderSlots(M){
  const sold = M.slots.filter(s=>s.status==='sold');
  const soonCount = sold.filter(s=>{const d=daysTo(s.end);return d!==null&&d>=0&&d<=14;}).length;
  $('#slotCount').textContent = M.slots.length+' slots · '+sold.length+' sold · '+soonCount+' renewals due ≤14d';
  $('#slots').innerHTML = M.slots.map(s=>{
    const d = daysTo(s.end);
    const isSold = s.status==='sold';
    const cls = !isSold?'open':(d!==null&&d>=0&&d<=14?'soon':'sold');
    const daysTxt = !isSold?'available now':(d===null?'':(d<0?'expired '+(-d)+'d ago':(d===0?'ends today':d+'d left')));
    return '<div class="slot '+cls+'"><div class="st">'+(isSold?'SOLD':'OPEN')+'</div>'+
      '<div class="ad">'+esc(s.advertiser||'(open slot)')+'</div>'+
      '<div class="meta">'+esc(s.type||'featured')+' · '+esc(s.target||'')+(s.linkedJobId?' · job '+esc(s.linkedJobId):'')+'</div>'+
      '<div class="meta">'+(isSold?fmtDate(s.start)+' → '+fmtDate(s.end):'from '+eur(s.rateWeek||29)+'/week · '+eur((s.rateWeek||29)*(s.blockWeeks||4))+' per block')+'</div>'+
      '<div class="days '+(isSold&&d!==null&&d>=0&&d<=3?'urgent':'')+'">'+daysTxt+(s.renewals?' · renewed ×'+s.renewals:'')+'</div></div>';
  }).join('');
  const targets = new Set();
  ((JOBS&&Array.isArray(JOBS.jobs)?JOBS.jobs:[])).forEach(j=>{ if(j&&j.city) targets.add(j.city); });
  const sel = $('#sTarget');
  sel.innerHTML = '<option value="">target (city / page)</option>'+[...targets].sort().map(c=>'<option>'+esc(c)+' feed</option>').join('');
}

function renderMarket(){
  const jobs = (JOBS&&Array.isArray(JOBS.jobs))?JOBS.jobs:[];
  if(!jobs.length){ $('#market').innerHTML='<p class="mut">no job data</p>'; return; }
  const byCat={}, byCity={}, byType={};
  jobs.forEach(j=>{ byCat[j.cat]=(byCat[j.cat]||0)+1; byCity[j.city]=(byCity[j.city]||0)+1; byType[j.type]=(byType[j.type]||0)+1; });
  const max = Math.max(...Object.values(byCat));
  const topCities = Object.entries(byCity).sort((a,b)=>b[1]-a[1]).slice(0,10);
  $('#market').innerHTML =
    Object.entries(byCat).sort((a,b)=>b[1]-a[1]).map(([c,n])=>'<div class="bar"><span class="bl">'+esc(c)+'</span><span class="bt"><span class="bf" data-style="width:'+Math.round(n/max*100)+'%"></span></span><span class="bn">'+n+'</span></div>').join('')+
    '<p class="small mut m-10-0-4"><b>Top cities</b></p>'+
    '<div class="frow small">'+topCities.map(([c,n])=>'<span class="tag open">'+esc(c)+' · '+n+'</span>').join(' ')+
    '<p class="small mut m-10-0-4"><b>Work modes</b></p>'+
    Object.entries(byType).map(([t,n])=>'<span class="tag open">'+esc(t)+' · '+n+'</span>').join(' ')+'</div>';
  styleify($('#market'));
}

const styleify = root => (root || document).querySelectorAll('[data-style]').forEach(el => { el.style.cssText = el.getAttribute('data-style'); el.removeAttribute('data-style'); });
function tag(status){ const m={paid:'paid',pending:'invoice-pending',refunded:'refunded',open:'open'}; return '<span class="tag '+esc(m[status]||status)+'">'+esc(status)+'</span>'; }

function renderTx(M){
  const fS=$('#fStatus').value, fA=($('#fAdv').value||'').toLowerCase(), fM=$('#fMonth').value;
  let rows=[...M.tx].sort((a,b)=>(b.date||'').localeCompare(a.date||''));
  const months=[...new Set(rows.map(t=>(t.date||'').slice(0,7)).filter(Boolean))].sort().reverse();
  const mSel=$('#fMonth'); const cur=mSel.value;
  mSel.innerHTML='<option value="">all months</option>'+months.map(m=>'<option value="'+esc(m)+'">'+esc(m)+'</option>').join(''); if(cur&&months.includes(cur))mSel.value=cur;
  rows=rows.filter(t=>(!fS||t.status===fS)&&(!fA||(t.advertiser||'').toLowerCase().includes(fA))&&(!fM||((t.date||'').slice(0,7)===fM)));
  $('#txCount').textContent = rows.length+' of '+M.tx.length+' transactions';
  const head='<tr><th>Date</th><th>Slot</th><th>Advertiser</th><th>Amount</th><th>Period</th><th>Status</th><th>Method</th><th>Note</th></tr>';
  $('#txTable').innerHTML = head + (rows.length?rows.map(t=>'<tr><td>'+esc(fmtDate(t.date))+'</td><td class="small">'+esc(t.slotId||'—')+'</td><td><b>'+esc(t.advertiser||'—')+'</b></td><td class="fw-700">'+eur(t.amount)+'</td><td class="small">'+esc(fmtDate(t.periodStart))+' → '+esc(fmtDate(t.periodEnd))+'<br><span class="mut">'+(t.periodWeeks||'?')+' wk</span></td><td>'+tag(t.status)+'</td><td class="small">'+esc(t.method||'—')+'</td><td class="small mut">'+esc(t.note||'')+'</td></tr>').join(''):'<tr><td colspan="8" class="mut ta-center p-18">no transactions match</td></tr>');
  const paid=rows.filter(t=>t.status==='paid').reduce((a,t)=>a+Number(t.amount||0),0);
  const pend=rows.filter(t=>t.status==='invoice-pending').reduce((a,t)=>a+Number(t.amount||0),0);
  $('#txTotals').textContent='Shown: '+eur(paid)+' received · '+eur(pend)+' pending'+(rows.length?'':' · (filtered view)');
}

function renderEvents(){
  let ev=[]; try{ ev=JSON.parse(localStorage.getItem('jz_events')||'[]'); }catch(e){}
  if(!Array.isArray(ev))ev=[];
  $('#evtCount').textContent=ev.length+' events';
  const ago=ts=>{const m=Math.round((Date.now()-ts)/60000);if(m<1)return'now';if(m<60)return m+'m';const h=Math.round(m/60);if(h<24)return h+'h';return Math.round(h/24)+'d';};
  $('#events').innerHTML = ev.length? [...ev].reverse().slice(0,60).map(e=>'<div class="evt"><span class="et">'+esc(e.t)+'</span><span class="ed">'+esc(JSON.stringify(e.d||{}))+'</span><span class="ee">'+ago(e.ts)+'</span></div>').join('') : '<p class="mut small">No events yet. Click around the live site (job cards, tabs, ad slots) in this browser and they show up here.</p>';
}

function renderAll(){ const M=merged(); renderKpis(M); renderSlots(M); renderTx(M); renderMarket(); renderEvents(); }

/* filters */
$('#fStatus').addEventListener('change',()=>renderTx(merged()));
$('#fAdv').addEventListener('input',()=>renderTx(merged()));
$('#fMonth').addEventListener('change',()=>renderTx(merged()));

/* CSV + exports */
function download(name,text,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:type||'text/csv'}));a.download=name;a.click();URL.revokeObjectURL(a.href);}
$('#csvBtn').addEventListener('click',()=>{
  const M=merged();
  const head='date,slotId,advertiser,amount,periodWeeks,periodStart,periodEnd,status,method,note\n';
  const rows=M.tx.map(t=>[t.date,t.slotId,t.advertiser,t.amount,t.periodWeeks,t.periodStart,t.periodEnd,t.status,t.method,(t.note||'').replace(/,/g,' ')].map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\n');
  download('jobzone-transactions.csv',head+rows); toast('CSV downloaded');
});
$('#expBtn').addEventListener('click',()=>{
  const M=merged();
  download('ledger-merged.json',JSON.stringify({version:LEDGER.version,updated:new Date().toISOString().slice(0,10),currency:LEDGER.currency||'EUR',rateModel:LEDGER.rateModel,slots:M.slots,transactions:M.tx},null,2),'application/json');
  toast('Merged ledger exported — send to your agent to commit');
});
$('#clearOv').addEventListener('click',()=>{
  if(confirm('Clear local overlay edits? (committed ledger.json is untouched)')){ localStorage.removeItem('jz_ledger_overlay'); OVERLAY={slots:[],transactions:[]}; renderAll(); toast('Overlay cleared'); }
});

/* record sale */
$('#saleForm').addEventListener('submit',e=>{
  e.preventDefault();
  const start=$('#sStart').value,end=$('#sEnd').value;
  if(end<start){toast('end date must be after start');return;}
  const weeks=Math.max(1,parseInt($('#sWeeks').value)||4);
  const amount=Math.max(1,Number($('#sAmount').value)||0);
  const slotId=$('#sSlot').value.trim();
  const t={id:'T-LOCAL-'+Date.now(),date:TODAY.toISOString().slice(0,10),slotId,advertiser:$('#sAdv').value.trim(),amount,periodWeeks:weeks,periodStart:start,periodEnd:end,status:$('#sStatus').value,method:$('#sMethod').value,note:$('#sNote').value.trim(),local:true};
  let s=(OVERLAY.slots||[]).find(x=>x.id===slotId);
  if(!s){ s={id:slotId,type:$('#sType').value,target:$('#sTarget').value||$('#sAdv').value.trim()+' feed',advertiser:$('#sAdv').value.trim(),rateWeek:Math.round(amount/weeks),status:'sold',soldDate:t.date,start,end,renewals:0,local:true}; OVERLAY.slots.push(s); }
  else { Object.assign(s,{status:'sold',advertiser:t.advertiser,start,end,soldDate:t.date}); }
  OVERLAY.transactions.push(t);
  localStorage.setItem('jz_ledger_overlay',JSON.stringify(OVERLAY));
  renderAll(); e.target.reset(); $('#sWeeks').value=4;
  toast('Sale recorded locally — export & send to commit');
});

load();


(function(){
 fetch('/data/jobs.json').then(function(r){return r.json()}).then(function(d){
  var jobs=Array.isArray(d)?d:(d.jobs||d.items||[]),bySrc={},newest=null;
  jobs.forEach(function(j){var k=j.source||j.src||j.site||j.origin||'other';bySrc[k]=(bySrc[k]||0)+1;
   var dd=(typeof j.days==='number')?j.days:null;if(dd===null&&j.datePosted){dd=Math.max(0,Math.round((Date.now()-new Date(j.datePosted))/864e5));}if(dd===null&&j.postedDate){dd=Math.max(0,Math.round((Date.now()-new Date(j.postedDate))/864e5));}if(dd!==null&&(newest===null||dd<newest))newest=dd;});
  var keys=Object.keys(bySrc).sort(function(a,b){return bySrc[b]-bySrc[a]});
  document.getElementById('jzmStats').innerHTML='<b>'+jobs.length+' jobs live</b><span>newest: '+(newest===null?'?':(newest===0?'today':newest+' d ago'))+'</span><span>sources: '+keys.length+'</span>';
  document.getElementById('jzmSources').innerHTML=keys.map(function(k){return '<span class="jzmSrc">'+esc(k)+': <b>'+bySrc[k]+'</b></span>'}).join('');
 }).catch(function(e){document.getElementById('jzmStats').textContent='metrics unavailable: '+e.message});
 var btn=document.getElementById('jzRunBtn'),msg=document.getElementById('jzRunMsg');
 btn.onclick=function(){
  var key=localStorage.getItem('jz_run_key');
  if(!key){key=prompt('Run key (the RUN_KEY secret you set in Cloudflare Pages):');if(!key)return;localStorage.setItem('jz_run_key',key);}
  btn.disabled=true;msg.textContent='triggering…';
  fetch('/api/run',{method:'POST',headers:{'content-type':'application/json','x-run-key':key},body:JSON.stringify({smoke:true})})
  .then(function(r){return r.text().then(function(t){var j={};try{j=JSON.parse(t)}catch(e){}return{ok:r.ok,st:r.status,j:j}})})
  .then(function(x){if(x.ok){msg.innerHTML='✅ test pass triggered — <a href="https://github.com/andreashoehn/jobzone/actions" target="_blank" rel="noopener">view run</a> (data lands in ~10 min)';}else if(x.st===405||x.st===404){msg.innerHTML='⏳ function not deployed yet (HTTP '+x.st+') — Cloudflare → jobzone → Deployments → latest → Retry deployment, then try again.';}else{msg.innerHTML='❌ '+esc((x.j&&x.j.error)||('HTTP '+x.st));}})
  .catch(function(e){msg.textContent='❌ '+e.message})
  .then(function(){btn.disabled=false;});
 };
})();

/* D2 — render the client-error ring buffer written by /vendor/errs.js.
 * Same-origin localStorage, so this shows what broke in THIS browser. */
(function(){
  var box=document.getElementById('errBox'),cnt=document.getElementById('errCount'),clr=document.getElementById('errClear');
  if(!box) return;
  function render(){
    var list=[];
    try{list=JSON.parse(localStorage.getItem('jz_errs')||'[]');}catch(e){}
    if(!Array.isArray(list))list=[];
    cnt.textContent=list.length?(list.length+' captured · max '+(window.JZ_ERRS?window.JZ_ERRS.max:50)):'clean';
    if(!list.length){box.innerHTML='<span class="small mut">no errors captured in this browser</span>';return;}
    box.innerHTML='<table><tr><th>when</th><th>kind</th><th>×</th><th>message</th><th>where</th></tr>'+
      list.map(function(e){
        var t=String(e.t||'').replace('T',' ').slice(0,16);
        var wh=esc((e.s||'')+(e.l?(':'+e.l):''));
        return '<tr><td class="nowrap">'+esc(t)+'</td><td>'+esc(e.k||'')+'</td><td>'+(e.n>1?('<b>'+e.n+'</b>'):'')+'</td><td>'+esc(e.m||'')+'</td><td class="small mut">'+(wh||'—')+'</td></tr>';
      }).join('')+'</table>';
  }
  if(clr)clr.onclick=function(){try{localStorage.removeItem('jz_errs');}catch(e){}if(window.JZ_ERRS)window.JZ_ERRS.clear();render();toast('✓ error buffer cleared');};
  render();
  window.addEventListener('storage',function(ev){if(ev.key==='jz_errs')render();});
})();

