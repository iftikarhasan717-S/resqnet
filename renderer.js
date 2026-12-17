/* ResQNet - renderer process: wires up UI events and starts the app. */
(function(){
"use strict";
var R=window.ResQNet;
var $=R.$, db=R.db, save=R.save, toast=R.toast, render=R.render,
    extractText=R.extractText, needType=R.needType, needLabel=R.needLabel;

document.addEventListener('click',function(e){
  var t=e.target; if(!t.closest) return;
  var rb=t.closest('[data-role]'); if(rb){db.role=rb.dataset.role;save();render();return}
  if(t.closest('#lg-go')){
    var nm=$('#lg-name').value.trim()||'Guest', rl=$('#lg-role').value;
    db.user={name:nm,role:rl}; db.role=rl; save(); render(); toast('Signed in as '+nm+'.'); return;
  }
  if(t.id==='logout'){ db.user=null; save(); render(); return; }
  if(t.closest('#c-fill')){
    var ex=extractText($('#c-note').value);
    if(ex.type) $('#c-type').value=ex.type;
    if(ex.n) {$('#c-n').value=Math.min(20,ex.n); $('#c-nv').textContent=$('#c-n').value}
    if(ex.kid) $('#c-kid').checked=true;
    if(ex.inj) $('#c-inj').checked=true;
    if(ex.sup) $('#c-sup').checked=true;
    if(ex.ris) $('#c-ris').checked=true;
    toast('Form autofilled — check it before submitting.');
    return;
  }
  if(t.closest('#c-go')){
    var r={id:'r'+Date.now(),mine:true,type:$('#c-type').value,n:+$('#c-n').value,zone:$('#c-zone').value,kid:$('#c-kid').checked,inj:$('#c-inj').checked,sup:$('#c-sup').checked,ris:$('#c-ris').checked,status:'pending',createdAt:Date.now()};
    db.requests.push(r); save(); render(); toast('SOS submitted — a coordinator will triage it.'); return;
  }
  var ap=t.closest('[data-approve]');
  if(ap){
    var r=db.requests.find(function(x){return x.id===ap.dataset.approve});
    var need=needType(r), hub=db.hubs.find(function(h){return h[need]>0});
    if(!hub){toast('No hub currently has stock for '+needLabel(need)+'.');return}
    hub[need]--; r.status='dispatched'; r.hub=hub.name; r.receiptAt=Date.now();
    save(); render(); toast('Approved · sent to '+hub.name+' · stock updated.'); return;
  }
  var cl=t.closest('[data-claim]');
  if(cl){var r=db.requests.find(function(x){return x.id===cl.dataset.claim});r.status='assigned';r.volunteer='Field volunteer';save();render();toast('Task claimed.');return}
  var en=t.closest('[data-enroute]');
  if(en){var r=db.requests.find(function(x){return x.id===en.dataset.enroute});r.status='enroute';save();render();toast('Marked en route.');return}
  var dl=t.closest('[data-deliver]');
  if(dl){var r=db.requests.find(function(x){return x.id===dl.dataset.deliver});r.status='delivered';save();render();toast('Delivered — thank you!');return}
});
document.addEventListener('input',function(e){ if(e.target.id==='c-n') $('#c-nv').textContent=e.target.value; });
document.addEventListener('change',function(e){ if(e.target.id==='eq-on'){ db.eq=e.target.checked; save(); render(); } });

render();
setInterval(function(){ if(db.role==='coordinator') render(); },15000);
})();
