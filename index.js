/* ResQNet - app logic: data, AI triage scoring, text extraction and views.
   Exposes everything the UI layer needs on window.ResQNet. */
(function(){
"use strict";
var $=function(s,c){return (c||document).querySelector(s)}, $$=function(s,c){return Array.prototype.slice.call((c||document).querySelectorAll(s))};
var KEY='resqnet_v1';
function load(){
  try{var r=JSON.parse(localStorage.getItem(KEY)); if(r&&r.hubs) return r;}catch(e){}
  return {role:'citizen',user:null,requests:[],hubs:[
    {id:'h1',name:'Central Relief Hub',food:18,water:16,medicine:9,shelter:7,x:300,y:190},
    {id:'h2',name:'Riverside Hub',food:6,water:5,medicine:3,shelter:4,x:430,y:130},
    {id:'h3',name:'North Ward Hub',food:10,water:12,medicine:2,shelter:6,x:160,y:110}
  ]};
}
var db=load();
if(db.user===undefined) db.user=null;
var ZONES=[
  {id:'z1',name:'Dense ward',isolation:2,vulnerability:5,x:130,y:90},
  {id:'z2',name:'Riverside block',isolation:4,vulnerability:6,x:440,y:150},
  {id:'z3',name:'Char village',isolation:9,vulnerability:8,x:170,y:280},
  {id:'z4',name:'Haor union',isolation:10,vulnerability:7,x:470,y:300}
];
function zone(id){return ZONES.find(function(z){return z.id===id})||ZONES[0]}
function jitter(id){var h=0,s=String(id);for(var i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))>>>0;return [((h%100)/100-0.5)*36,((Math.floor(h/100)%100)/100-0.5)*36]}
function save(){try{localStorage.setItem(KEY,JSON.stringify(db))}catch(e){}}
function toast(m){var t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(t._h);t._h=setTimeout(function(){t.classList.remove('on')},2600)}

var BASE={'Flood':30,'Cyclone':34,'Urban fire':30,'Earthquake':40};
function tier(s){return s>=75?['Critical','var(--bad)']:s>=55?['High','var(--mid)']:s>=35?['Medium','#2F6FB3']:['Low','var(--low)']}
function waitH(r){return Math.min(12,(Date.now()-r.createdAt)/3600000)}
function factors(r){
  var w=waitH(r),f=[['Disaster type: '+r.type,BASE[r.type]||25],['Headcount ('+r.n+')',Math.min(12,Math.round(r.n*0.6))]];
  if(r.kid) f.push(['Children or elderly present',18]);
  if(r.inj) f.push(['Injury reported',22]);
  if(r.sup) f.push(['No safe food or water',14]);
  if(r.ris) f.push(['Hazard still rising',16]);
  var wp=Math.min(15,Math.round(w*1.25));
  if(w>0.05) f.push(['Waiting '+w.toFixed(1)+'h, escalated',wp]);
  return f;
}
function score(r){var f=factors(r);return Math.min(100,f.reduce(function(a,x){return a+x[1]},0))}
function needType(r){ if(r.sup) return r.kid||r.inj?'water':'food'; if(r.inj) return 'medicine'; if(r.type==='Urban fire') return 'shelter'; return 'food'; }
function needLabel(k){return {food:'Food',water:'Drinking water',medicine:'Medical kit',shelter:'Shelter kit'}[k]}

function bn(s){return s.replace(/[০-৯]/g,function(d){return '০১২৩৪৫৬৭৮৯'.indexOf(d)})}
var RULES=[[/বন্যা|flood/i,'Flood'],[/ঘূর্ণিঝড়|cyclone/i,'Cyclone'],[/আগুন|fire/i,'Urban fire'],[/ভূমিকম্প|earthquake/i,'Earthquake']];
function extractText(raw){
  var txt=bn(raw||''),out={};
  RULES.forEach(function(r){if(r[0].test(txt))out.type=r[1]});
  if(/শিশু|বাচ্চা|child|kid|baby/i.test(txt)) out.kid=true;
  if(/বৃদ্ধ|বয়স্ক|elder/i.test(txt)) out.kid=true;
  if(/আহত|injur|hurt|bleed/i.test(txt)) out.inj=true;
  if(/খাবার|পানি|food|water|hungry|thirsty/i.test(txt)) out.sup=true;
  if(/বাড়ছে|rising|worsening|spreading/i.test(txt)) out.ris=true;
  var nums=(txt.match(/\d+/g)||[]).map(Number);
  if(nums.length) out.n=Math.max.apply(null,nums);
  return out;
}

function fmtTime(ts){return new Date(ts).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}

// ---------- CITIZEN ----------
function renderCitizen(){
  var mine=db.requests.filter(function(r){return r.mine}).sort(function(a,b){return b.createdAt-a.createdAt});
  return '<div class="card">'
  +'<p class="sub">Report an emergency</p><h2 class="h" style="margin:0 0 4px;font-size:22px">Submit an SOS request</h2>'
  +'<p class="muted" style="margin:0 0 6px">Write in Bangla or English, or fill the fields directly.</p>'
  +'<label for="c-note">Describe the situation (optional, auto-fills the form)</label>'
  +'<textarea id="c-note" class="fld" placeholder="বন্যায় আমাদের এলাকা ডুবে গেছে। ৫ জন আছি, ২ জন শিশু। খাবার পানি নেই।">'+''+'</textarea>'
  +'<div class="actions"><button class="btn" id="c-fill" type="button">Autofill from text</button></div>'
  +'<div class="grid" style="margin-top:6px">'
    +'<div><label for="c-type">Disaster type</label><select id="c-type" class="fld"><option>Flood</option><option>Cyclone</option><option>Urban fire</option><option>Earthquake</option></select></div>'
    +'<div><label for="c-n">People affected: <b id="c-nv">4</b></label><input id="c-n" type="range" min="1" max="20" value="4"></div>'
  +'</div>'
  +'<label for="c-zone">Area</label><select id="c-zone" class="fld">'+ZONES.map(function(z){return '<option value="'+z.id+'">'+z.name+'</option>'}).join('')+'</select>'
  +'<label class="chk"><input id="c-kid" type="checkbox"> Children or elderly present</label>'
  +'<label class="chk"><input id="c-inj" type="checkbox"> Injury reported</label>'
  +'<label class="chk"><input id="c-sup" type="checkbox"> No safe food or drinking water</label>'
  +'<label class="chk"><input id="c-ris" type="checkbox"> Hazard still rising</label>'
  +'<div class="actions"><button class="btn btn-a" id="c-go" type="button">Submit SOS</button></div>'
  +'</div>'
  +'<div class="card"><p class="sub">My requests</p>'
  +(mine.length?mine.map(citizenCard).join(''):'<div class="empty">Nothing submitted yet.</div>')
  +'</div>';
}
function citizenCard(r){
  var s=score(r),t=tier(s);
  return '<div class="qcard"><div class="qhead"><div><b>'+r.type+' · '+r.n+' people</b><div class="muted">'+zone(r.zone).name+' · '+fmtTime(r.createdAt)+' · '+needLabel(needType(r))+'</div></div>'
  +'<span class="tag"><span class="dot" style="background:'+t[1]+'"></span>'+t[0]+' · '+s+'</span></div>'
  +'<div class="pill" style="margin-top:8px">'+statusLabel(r.status)+(r.hub?' · '+r.hub:'')+(r.volunteer?' · '+r.volunteer:'')+'</div></div>';
}
function statusLabel(s){return {pending:'Pending review',dispatched:'Approved · awaiting pickup',assigned:'Volunteer assigned',enroute:'En route',delivered:'Delivered'}[s]||s}

// ---------- COORDINATOR ----------
function renderCoordinator(){
  var q=db.requests.filter(function(r){return r.status==='pending'}).map(function(r){return [r,score(r)]}).sort(function(a,b){return b[1]-a[1]});
  var dispatched=db.requests.filter(function(r){return r.status!=='pending'});
  return '<div class="card"><p class="sub">Priority queue</p><h2 class="h" style="margin:0 0 4px;font-size:22px">AI-ranked SOS requests</h2>'
  +'<p class="muted" style="margin:0">Score recalculates live; requests waiting without dispatch climb the queue.</p>'
  +(q.length?q.map(function(x){return coordCard(x[0],x[1])}).join(''):'<div class="empty">Queue is empty — submit one as Citizen to see it here.</div>')
  +'</div>'
  +'<div class="card"><p class="sub">Relief hub stock</p>'+db.hubs.map(hubRow).join('')+'</div>'
  +renderEquity()
  +'<div class="card"><p class="sub">Dispatch log</p>'
  +(dispatched.length?dispatched.slice().reverse().slice(0,6).map(function(r){return '<div class="receipt"><b>'+r.type+' · '+r.n+' people</b> — '+statusLabel(r.status)+' · hub: '+(r.hub||'—')+(r.receiptAt?' · approved '+fmtTime(r.receiptAt):'')+'</div>'}).join(''):'<div class="empty">No dispatches approved yet.</div>')
  +'</div>';
}
function coordCard(r,s){
  var t=tier(s),f=factors(r),need=needType(r),hub=db.hubs.find(function(h){return h[need]>0});
  return '<div class="qcard"><div class="qhead"><div><b>'+r.type+' · '+r.n+' people</b><div class="muted">'+zone(r.zone).name+' · '+fmtTime(r.createdAt)+' · needs '+needLabel(need)+'</div></div>'
  +'<span class="tag"><span class="dot" style="background:'+t[1]+'"></span>'+t[0]+' · '+s+'</span></div>'
  +f.map(function(x){return '<div class="fx"><span>'+x[0]+'</span><div class="bar"><i style="width:'+Math.min(100,x[1]/40*100)+'%"></i></div><b>+'+x[1]+'</b></div>'}).join('')
  +'<div class="actions"><button class="btn btn-a" data-approve="'+r.id+'" type="button">'+(hub?'Approve · send to '+hub.name:'No hub has stock')+'</button></div></div>';
}
function hubRow(h){
  return '<div class="sub" style="margin-top:10px">'+h.name+'</div>'
  +['food','water','medicine','shelter'].map(function(k){return '<div class="stock"><span>'+needLabel(k)+'</span><div class="bar"><i style="width:'+Math.min(100,h[k]*5)+'%"></i></div><b class="'+(h[k]<=2?'low':'')+'">'+h[k]+'</b></div>'}).join('');
}

function renderEquity(){
  var on=!!db.eq;
  var rows=ZONES.map(function(z){
    var n=db.requests.filter(function(r){return r.zone===z.id}).length;
    var adj=on?n*2+z.isolation*z.vulnerability/2:n;
    var silent=n<=1&&z.isolation>=8;
    return {z:z,n:n,adj:adj,silent:silent};
  }).sort(function(a,b){return b.adj-a.adj});
  var max=Math.max.apply(null,rows.map(function(r){return r.adj}))||1;
  return '<div class="card"><p class="sub">Silent-zone fairness guard</p>'
  +'<label class="chk"><input type="checkbox" id="eq-on" '+(on?'checked':'')+'> Blend isolation and vulnerability into zone priority</label>'
  +rows.map(function(r,k){return '<div class="stock" style="align-items:center"><span style="flex:0 0 150px">'+(k+1)+'. '+r.z.name+(on&&r.silent?' <b style="color:var(--bad)">· silent</b>':'')+'</span><div class="bar"><i style="width:'+Math.round(r.adj/max*100)+'%"></i></div><b>'+r.n+'</b></div>'}).join('')
  +'<p class="muted" style="margin-top:6px">'+(on?'Report count blended with isolation × vulnerability — quiet, cut-off zones rise even with few reports.':'Showing raw SOS report counts only.')+'</p></div>';
}

function renderMap(){
  var pins=db.requests.filter(function(r){return r.status!=='delivered'}).map(function(r){
    var z=zone(r.zone),j=jitter(r.id),s=score(r),t=tier(s),col=t[1].replace('var(--','').replace(')','');
    var cx=z.x+j[0],cy=z.y+j[1],rad=6+Math.round(s/14);
    return '<circle cx="'+cx+'" cy="'+cy+'" r="'+rad+'" fill="'+t[1]+'" fill-opacity=".88" stroke="'+'var(--panel)'+'" stroke-width="1.5"><title>'+r.type+' · '+r.n+' people · '+t[0]+' ('+s+')</title></circle>';
  }).join('');
  var zones=ZONES.map(function(z){return '<circle cx="'+z.x+'" cy="'+z.y+'" r="46" class="mapzone"/><text x="'+z.x+'" y="'+(z.y+60)+'" class="maplabel" text-anchor="middle">'+z.name+'</text>';}).join('');
  var hubs=db.hubs.map(function(h){return '<rect x="'+(h.x-6)+'" y="'+(h.y-6)+'" width="12" height="12" rx="2" fill="var(--ink)"/><text x="'+h.x+'" y="'+(h.y-12)+'" class="maplabel" text-anchor="middle">'+h.name+'</text>';}).join('');
  return '<div class="card"><p class="sub">Disaster and shelter map</p><p class="muted" style="margin:0 0 6px">Schematic layout by zone, not live GPS. Tap a dot for details.</p>'
  +'<svg viewBox="0 0 600 360" style="width:100%;height:auto;display:block" xmlns="http://www.w3.org/2000/svg">'+zones+hubs+pins+'</svg>'
  +'<div class="legend"><span><span class="dot" style="background:var(--bad)"></span>Critical</span><span><span class="dot" style="background:var(--mid)"></span>High</span><span><span class="dot" style="background:#2F6FB3"></span>Medium</span><span><span class="dot" style="background:var(--low)"></span>Low</span><span><span class="dot" style="background:var(--ink)"></span>Relief hub</span></div></div>';
}

function csv(){
  var rows=[['id','type','people','zone','status','score','submitted']];
  db.requests.forEach(function(r){rows.push([r.id,r.type,r.n,zone(r.zone).name,statusLabel(r.status),score(r),new Date(r.createdAt).toISOString()])});
  return rows.map(function(r){return r.map(function(c){return '"'+String(c).replace(/"/g,'""')+'"'}).join(',')}).join('\n');
}
function renderReports(){
  var tot=db.requests.length, pend=db.requests.filter(function(r){return r.status==='pending'}).length, done=db.requests.filter(function(r){return r.status==='delivered'}).length, active=tot-pend-done;
  return '<div class="card"><p class="sub">Overview</p><div style="display:flex;gap:12px;flex-wrap:wrap">'
  +'<div class="stat"><b>'+tot+'</b>Total SOS</div><div class="stat"><b>'+pend+'</b>Pending</div><div class="stat"><b>'+active+'</b>In progress</div><div class="stat"><b>'+done+'</b>Delivered</div>'
  +'</div></div>'
  +'<div class="card"><p class="sub">Exportable report (CSV)</p><p class="muted" style="margin:0 0 8px">Tap the box, select all, and copy — paste into Excel or Sheets.</p>'
  +'<textarea id="rep-csv" readonly>'+csv()+'</textarea></div>';
}

// ---------- VOLUNTEER ----------
function renderVolunteer(){
  var open=db.requests.filter(function(r){return r.status==='dispatched'});
  var mine=db.requests.filter(function(r){return r.status==='assigned'||r.status==='enroute'});
  var done=db.requests.filter(function(r){return r.status==='delivered'});
  return '<div class="card"><p class="sub">Available to claim</p>'
  +(open.length?open.map(function(r){return '<div class="qcard"><b>'+r.type+' · '+r.n+' people</b><div class="muted">hub: '+r.hub+' · needs '+needLabel(needType(r))+'</div>'
    +'<div class="actions"><button class="btn btn-a" data-claim="'+r.id+'" type="button">Claim task</button></div></div>'}).join(''):'<div class="empty">Nothing waiting for pickup.</div>')
  +'</div>'
  +'<div class="card"><p class="sub">My deliveries</p>'
  +(mine.length?mine.map(function(r){return '<div class="qcard"><b>'+r.type+' · '+r.n+' people</b><div class="muted">hub: '+r.hub+'</div><span class="pill">'+statusLabel(r.status)+'</span>'
    +'<div class="actions">'+(r.status==='assigned'?'<button class="btn" data-enroute="'+r.id+'" type="button">Mark en route</button>':'<button class="btn btn-a" data-deliver="'+r.id+'" type="button">Mark delivered</button>')+'</div></div>'}).join(''):'<div class="empty">No active deliveries.</div>')
  +'</div>'
  +(done.length?'<div class="card"><p class="sub">Delivered ('+done.length+')</p>'+done.slice(-4).map(function(r){return '<div class="muted" style="padding:4px 0">'+r.type+' · '+r.n+' people — delivered</div>'}).join('')+'</div>':'');
}

function renderLogin(){
  return '<div class="card"><p class="sub">Welcome</p><h2 class="h" style="margin:0 0 4px;font-size:22px">Sign in to ResQNet</h2>'
  +'<p class="muted" style="margin:0 0 10px">Demo login for the coursework showcase — any name works.</p>'
  +'<label for="lg-name">Your name</label><input id="lg-name" class="fld" placeholder="e.g. Rafi Ahmed">'
  +'<label for="lg-role">I am a</label><select id="lg-role" class="fld"><option value="citizen">Citizen</option><option value="coordinator">Coordinator</option><option value="volunteer">Volunteer</option></select>'
  +'<div class="actions"><button class="btn btn-a" id="lg-go" type="button">Continue</button></div></div>';
}
function render(){
  var who=$('#who');
  if(!db.user){
    if(who) who.textContent='';
    $$('#roles .rb').forEach(function(b){b.classList.remove('on')});
    $('#app').innerHTML=renderLogin();
    return;
  }
  if(who) who.innerHTML='Hi, <b>'+db.user.name+'</b> · <a id="logout">switch user</a>';
  $$('#roles .rb').forEach(function(b){b.classList.toggle('on',b.dataset.role===db.role)});
  var app=$('#app');
  app.innerHTML = db.role==='citizen'?renderCitizen():db.role==='coordinator'?renderCoordinator():db.role==='volunteer'?renderVolunteer():db.role==='map'?renderMap():renderReports();
  var n=$('#c-n'); if(n){$('#c-nv').textContent=n.value}
}

window.ResQNet={$:$,$$:$$,db:db,save:save,toast:toast,render:render,
  extractText:extractText,needType:needType,needLabel:needLabel};
})();
