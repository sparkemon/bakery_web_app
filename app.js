'use strict';
const $=s=>document.querySelector(s), app=$('#app'), box=$('#alert');
const RAW='https://raw.githubusercontent.com/sparkemon/bakery_web_app/main/recipes.json';
const MIN=60000, VERSION='v3 · recipe editing';
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const load=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}};
const save=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
let recipes=load('bakery.recipes',null), sessions=load('bakery.sessions',[]);
const saveS=()=>save('bakery.sessions',sessions);
const saveR=()=>save('bakery.recipes',recipes);
const getR=id=>recipes.find(r=>r.id===id);
const getS=id=>sessions.find(s=>s.id===id);

function fmt(ms){
  const neg=ms<0, t=Math.ceil(Math.abs(ms)/1000), h=Math.floor(t/3600), m=Math.floor(t%3600/60), s=t%60;
  const p=n=>String(n).padStart(2,'0');
  return (neg?'-':'')+(h?h+':'+p(m)+':'+p(s):p(m)+':'+p(s));
}
function short(ms){ // "40 min left"
  const m=Math.ceil(ms/MIN);
  if(m>=60)return Math.floor(m/60)+' h'+(m%60?' '+m%60+' min':'');
  return m+' min';
}
const mins=v=>{const n=parseFloat(String(v).replace(',','.'));return isFinite(n)?n:NaN};

function updateBanner(){
  if($('#upd'))return;
  const d=document.createElement('div');d.id='upd';
  d.innerHTML='New version ready <button>Reload</button>';
  d.querySelector('button').onclick=()=>location.reload();
  document.body.appendChild(d);
}
// ---------- data ----------
async function init(){
  if(!recipes){
    try{recipes=(await (await fetch('recipes.json')).json()).recipes;saveR()}
    catch{recipes=[]}
  }
  route();setInterval(tick,1000);
  const f=document.createElement('footer');f.className='ver';f.textContent='Bakery '+VERSION;document.body.appendChild(f);
  if('serviceWorker'in navigator){
    const had=!!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange',()=>{if(had)updateBanner()});
    navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(r=>{
      r.update();document.addEventListener('visibilitychange',()=>{if(!document.hidden)r.update()});
    }).catch(()=>{});
  }
}

// ---------- sessions ----------
function totalMs(r,from=0){return r.steps.slice(from).reduce((a,s)=>a+(s.minutes||0)*MIN,0)}
function startSession(rid){
  unlockAudio();
  if('Notification'in window&&Notification.permission==='default')Notification.requestPermission();
  const r=getR(rid), now=Date.now(), st=r.steps[0];
  const s={id:'s'+now,recipeId:r.id,name:r.name,start:now,step:0,
    steps:JSON.parse(JSON.stringify(r.steps)), // snapshot for this run
    totalEnd:now+totalMs(r),stepEnd:st.minutes?now+st.minutes*MIN:null,alerted:null,finished:false};
  sessions.push(s);saveS();location.hash='#/session/'+s.id;
}
function doneStep(s,realMin){
  const st=s.steps[s.step];
  if(realMin!=null&&isFinite(realMin)&&realMin>0&&st.minutes){
    const r=getR(s.recipeId);
    if(r&&r.steps[s.step]&&r.steps[s.step].name===st.name){r.steps[s.step].minutes=realMin;saveR()}
  }
  s.step++;
  if(s.step>=s.steps.length){s.finished=true;s.stepEnd=null}
  else{const n=s.steps[s.step];s.stepEnd=n.minutes?Date.now()+n.minutes*MIN:null}
  s.alerted=null;saveS();hideAlert();route();
}
function askDone(s){
  const st=s.steps[s.step];
  if(!st.minutes){doneStep(s,null);return}
  const html=`<h1>${esc(st.name)} done</h1><p style="text-align:center">How long did it really take? (minutes)<br>This will be saved in your recipe.</p>
  <input id="real" inputmode="decimal" value="${st.minutes}">
  <button id="sv">Save time and next step</button><button id="kp">Next step, keep old time</button><button id="cx">Back</button>`;
  showAlert(html,false);
  $('#sv').onclick=()=>{const v=mins($('#real').value);doneStep(s,isNaN(v)?null:v)};
  $('#kp').onclick=()=>doneStep(s,null);
  $('#cx').onclick=()=>{hideAlert();route()};
}
function adjust(s,dm){ // change current step timer
  const now=Date.now(), base=s.stepEnd&&s.stepEnd>now?s.stepEnd:now;
  s.stepEnd=base+dm*MIN;s.alerted=null;saveS();hideAlert();route();
}
function postpone(s,m){ // from now
  if(isNaN(m)||m<=0)return;
  s.stepEnd=Date.now()+m*MIN;s.alerted=null;saveS();hideAlert();route();
}

// ---------- alert ----------
let actx=null,beepT=null;
function unlockAudio(){try{actx=actx||new(window.AudioContext||window.webkitAudioContext)();actx.resume()}catch{}}
document.addEventListener('click',unlockAudio);
function beep(){
  if(!actx)return;
  try{const o=actx.createOscillator(),g=actx.createGain();o.frequency.value=880;o.connect(g);g.connect(actx.destination);
    g.gain.setValueAtTime(.3,actx.currentTime);g.gain.exponentialRampToValueAtTime(.001,actx.currentTime+.4);o.start();o.stop(actx.currentTime+.4)}catch{}
  if(navigator.vibrate)navigator.vibrate([300,150,300]);
}
function showAlert(html,sound=true){
  box.innerHTML=html;box.hidden=false;clearInterval(beepT);
  if(sound){beep();beepT=setInterval(beep,1500)}
}
function hideAlert(){box.hidden=true;box.innerHTML='';clearInterval(beepT);beepT=null}
function ring(s){
  const st=s.steps[s.step];
  s.alerted=s.stepEnd;saveS();
  if('Notification'in window&&Notification.permission==='granted'&&document.hidden){
    navigator.serviceWorker?.ready.then(r=>r.showNotification(s.name+': '+st.name+' is done',{body:st.note||'',vibrate:[300,150,300],tag:s.id,requireInteraction:true})).catch(()=>{});
  }
  showAlert(`<h1>⏰ ${esc(s.name)}<br>${esc(st.name)}</h1>
   <p style="text-align:center;font-size:18px">${esc(st.note)}</p>
   <div class="photo">📷 Photo here later</div>
   <button id="ad">✅ Done</button>
   <div class="row"><button id="p5">+5 min</button><button id="p10">+10 min</button><button id="p30">+30 min</button></div>
   <div class="row"><input id="pp" inputmode="decimal" placeholder="Postpone by ___ min"><button id="pg">Postpone</button></div>`);
  $('#ad').onclick=()=>askDone(s);
  $('#p5').onclick=()=>postpone(s,5);$('#p10').onclick=()=>postpone(s,10);$('#p30').onclick=()=>postpone(s,30);
  $('#pg').onclick=()=>postpone(s,mins($('#pp').value));
}

// ---------- tick ----------
function tick(){
  const now=Date.now();
  if(box.hidden){
    const due=sessions.find(s=>!s.finished&&s.stepEnd&&s.stepEnd<=now&&s.alerted!==s.stepEnd);
    if(due)ring(due);
  }
  document.querySelectorAll('[data-end]').forEach(e=>{
    const ms=+e.dataset.end-now;
    e.textContent=e.dataset.mode==='short'?(ms>0?short(ms)+' left':'time is up'):fmt(ms);
    e.classList.toggle('over',ms<0);
  });
}

// ---------- views ----------
function route(){
  const [_,p,id]=location.hash.split('/');
  if(!box.hidden&&!box.querySelector('#ad,#sv'))hideAlert();
  if(p==='recipe')viewRecipe(id);
  else if(p==='edit')viewEdit(id);
  else if(p==='session')viewSession(id);
  else if(p==='compare')viewCompare();
  else viewHome();
  tick();
}
window.addEventListener('hashchange',route);

function viewHome(){
  const act=sessions.filter(s=>!s.finished);
  app.innerHTML=(act.length?`<h2>Running</h2>`+act.map(s=>{
    const st=s.steps[s.step];
    return `<a class="card running" href="#/session/${s.id}"><b>${esc(s.name)}</b> · ${esc(st.name)} · ${st.minutes&&s.stepEnd?`<span data-end="${s.stepEnd}" data-mode="short"></span>`:'no timer'}</a>`}).join(''):'')
  +`<h2>Recipes</h2>`+recipes.map(r=>`<a class="card" href="#/recipe/${r.id}"><b>${esc(r.emoji||'🍞')} ${esc(r.name)}</b><br><span class="muted">${r.steps.length} steps · ${short(totalMs(r))}</span></a>`).join('')
  +(recipes.length?'':'<p class="muted">No recipes yet.</p>')+`<a class="card" href="#/edit/new" style="text-align:center">+ Add my own recipe</a>`;
}

function viewRecipe(id){
  const r=getR(id);if(!r){location.hash='#/';return}
  app.innerHTML=`<a href="#/" class="small">← Back</a><h1>${esc(r.emoji||'')} ${esc(r.name)}</h1>
  <p class="muted">Total: ${short(totalMs(r))}</p>
  <button class="primary" id="go" style="width:100%">▶ Start cooking</button>
  <div class="row"><button id="ed">✏️ Edit</button><button class="danger" id="del">🗑 Delete</button></div>
  <h2>Ingredients</h2><ul>${(r.ingredients||[]).map(i=>`<li>${esc(i)}</li>`).join('')}</ul>
  <h2>Steps</h2><ol>${r.steps.map(s=>`<li><b>${esc(s.name)}</b>${s.minutes?` · ${short(s.minutes*MIN)}`:''}<br><span class="muted">${esc(s.note)}</span></li>`).join('')}</ol>`;
  $('#go').onclick=()=>startSession(r.id);
  $('#ed').onclick=()=>{location.hash='#/edit/'+r.id};
  $('#del').onclick=()=>{if(confirm('Delete '+r.name+'? Running sessions are not affected.')){recipes=recipes.filter(x=>x.id!==r.id);saveR();location.hash='#/'}};
}

function viewEdit(id){
  const isNew=id==='new';
  const r=isNew?{id:'',name:'',emoji:'🍞',ingredients:[],steps:[{name:'',minutes:null,note:''}]}:JSON.parse(JSON.stringify(getR(id)||null));
  if(!r){location.hash='#/';return}
  const stepHtml=(x,i)=>`<div class="card stp"><input class="sn" placeholder="Step name" value="${esc(x.name)}">
   <div class="row"><input class="sm" inputmode="decimal" placeholder="Minutes (optional)" value="${x.minutes??''}"><button class="up">↑</button><button class="dw">↓</button><button class="danger rs">✕</button></div>
   <input class="sx" placeholder="Note (optional)" value="${esc(x.note)}"></div>`;
  app.innerHTML=`<a href="#/" class="small">← Cancel</a><h1>${isNew?'New recipe':'Edit recipe'}</h1>
  <input id="rn" placeholder="Recipe name" value="${esc(r.name)}">
  <h2>Ingredients (one per line)</h2><textarea id="ri" rows="6">${esc((r.ingredients||[]).join('\n'))}</textarea>
  <h2>Steps</h2><div id="steps">${r.steps.map(stepHtml).join('')}</div>
  <button id="addst" style="width:100%">+ Add step</button>
  <button class="primary" id="sv" style="width:100%;margin-top:12px">Save</button>`;
  const L=$('#steps');
  const bind=()=>L.querySelectorAll('.stp').forEach(c=>{
    c.querySelector('.rs').onclick=()=>c.remove();
    c.querySelector('.up').onclick=()=>c.previousElementSibling&&c.parentNode.insertBefore(c,c.previousElementSibling);
    c.querySelector('.dw').onclick=()=>c.nextElementSibling&&c.parentNode.insertBefore(c.nextElementSibling,c);
  });
  bind();
  $('#addst').onclick=()=>{L.insertAdjacentHTML('beforeend',stepHtml({name:'',minutes:null,note:''}));bind()};
  $('#sv').onclick=()=>{
    const name=$('#rn').value.trim();
    if(!name){alert('Please write a recipe name.');return}
    const steps=[...L.querySelectorAll('.stp')].map(c=>{
      const m=mins(c.querySelector('.sm').value);
      return {name:c.querySelector('.sn').value.trim(),minutes:m>0?m:null,note:c.querySelector('.sx').value.trim()};
    }).filter(x=>x.name);
    if(!steps.length){alert('Add at least one step with a name.');return}
    steps.forEach(x=>{if(x.minutes==null)delete x.minutes});
    r.name=name;r.steps=steps;
    r.ingredients=$('#ri').value.split('\n').map(x=>x.trim()).filter(Boolean);
    if(isNew){let b=name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'recipe',n=b,i=2;
      while(getR(n))n=b+'-'+i++;r.id=n;recipes.push(r)}
    else recipes[recipes.findIndex(x=>x.id===r.id)]=r;
    saveR();location.hash='#/recipe/'+r.id;
  };
}

function viewSession(id){
  const s=getS(id);if(!s){location.hash='#/';return}
  if(s.finished){
    app.innerHTML=`<a href="#/" class="small">← Back</a><h1>🎉 ${esc(s.name)} finished</h1><p class="muted">Started ${new Date(s.start).toLocaleString()}</p><button class="danger" id="rm">Remove session</button>`;
    $('#rm').onclick=()=>{sessions=sessions.filter(x=>x.id!==s.id);saveS();location.hash='#/'};return;
  }
  const st=s.steps[s.step], last=s.step===s.steps.length-1;
  app.innerHTML=`<a href="#/" class="small">← Back</a><h1>${esc(s.name)}</h1>
  <p class="muted">Started ${new Date(s.start).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</p>
  <h2>Total (whole bake)</h2>
  <div class="mid" data-end="${s.totalEnd}"></div>
  <div class="row"><button data-t="-10">−10</button><button data-t="10">+10</button><input id="tset" inputmode="decimal" placeholder="set min left"><button id="tgo">Set</button></div>
  <h2>Step ${s.step+1}/${s.steps.length}: ${esc(st.name)}</h2>
  ${st.minutes&&s.stepEnd?`<div class="big" data-end="${s.stepEnd}"></div>`:'<div class="mid muted">No timer for this step</div>'}
  <p>${esc(st.note)}</p>
  <div class="row"><button data-c="-5">−5</button><button data-c="5">+5</button><button data-c="10">+10</button><button data-c="30">+30</button></div>
  <div class="row"><input id="cset" inputmode="decimal" placeholder="set step min left"><button id="cgo">Set</button></div>
  <button class="primary" id="dn" style="width:100%;margin-top:8px">✅ Done${last?' (finish)':''}</button>
  <h2>All steps</h2><ol>${s.steps.map((x,i)=>`<li class="${i<s.step?'done':i===s.step?'cur':''}">${esc(x.name)}${x.minutes?' · '+short(x.minutes*MIN):''}</li>`).join('')}</ol>
  <button class="danger" id="cx">Cancel this session</button>`;
  document.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{s.totalEnd+=+b.dataset.t*MIN;saveS();route()});
  $('#tgo').onclick=()=>{const m=mins($('#tset').value);if(m>=0){s.totalEnd=Date.now()+m*MIN;saveS();route()}};
  document.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{
    if(!s.stepEnd)s.stepEnd=Date.now();adjust(s,+b.dataset.c)});
  $('#cgo').onclick=()=>{const m=mins($('#cset').value);if(m>=0){s.stepEnd=Date.now()+m*MIN;s.alerted=null;saveS();route()}};
  $('#dn').onclick=()=>askDone(s);
  $('#cx').onclick=()=>{if(confirm('Cancel this session?')){sessions=sessions.filter(x=>x.id!==s.id);saveS();location.hash='#/'}};
}

// ---------- compare ----------
function diff(mine,gh){
  const out=[];const m=Object.fromEntries(mine.map(r=>[r.id,r])),g=Object.fromEntries(gh.map(r=>[r.id,r]));
  for(const id in g){
    if(!m[id]){out.push(`<li class="add">+ New on GitHub: ${esc(g[id].name)}</li>`);continue}
    const a=m[id],b=g[id],ch=[];
    if(a.name!==b.name)ch.push(`name: ${esc(a.name)} → ${esc(b.name)}`);
    if(JSON.stringify(a.ingredients)!==JSON.stringify(b.ingredients))ch.push('ingredients differ');
    const n=Math.max(a.steps.length,b.steps.length);
    for(let i=0;i<n;i++){
      const x=a.steps[i],y=b.steps[i];
      if(!x)ch.push(`step ${i+1} only on GitHub: ${esc(y.name)}`);
      else if(!y)ch.push(`step ${i+1} only on your device: ${esc(x.name)}`);
      else{
        if(x.name!==y.name)ch.push(`step ${i+1} name: ${esc(x.name)} → ${esc(y.name)}`);
        if(x.minutes!==y.minutes)ch.push(`${esc(x.name)} time: yours ${x.minutes??'-'} min, GitHub ${y.minutes??'-'} min`);
        if(x.note!==y.note)ch.push(`${esc(x.name)} note differs`);
      }
    }
    if(ch.length)out.push(`<li><b>${esc(a.name)}</b><ul>${ch.map(c=>`<li>${c}</li>`).join('')}</ul></li>`);
  }
  for(const id in m)if(!g[id])out.push(`<li class="rem">− Only on your device: ${esc(m[id].name)}</li>`);
  return out;
}
async function viewCompare(){
  app.innerHTML=`<a href="#/" class="small">← Back</a><h1>Compare with GitHub</h1><p class="muted" id="st">Loading…</p><div id="res"></div>
  <div class="row"><button id="cp">📋 Copy my JSON</button></div>`;
  $('#cp').onclick=async()=>{
    const t=JSON.stringify({recipes},null,2);
    try{await navigator.clipboard.writeText(t);$('#st').textContent='Copied.'}
    catch{$('#res').insertAdjacentHTML('afterbegin',`<pre>${esc(t)}</pre>`);$('#st').textContent='Copy the text below.'}
  };
  let gh;
  try{const r=await fetch(RAW+'?t='+Date.now(),{cache:'no-store'});if(!r.ok)throw 0;gh=(await r.json()).recipes}
  catch{$('#st').textContent='Cannot load GitHub version. Are you offline?';return}
  if(location.hash!=='#/compare')return;
  const d=diff(recipes,gh);
  $('#st').textContent=d.length?`${d.length} difference(s):`:'No differences. Your recipes match GitHub.';
  $('#res').innerHTML=(d.length?`<ul>${d.join('')}</ul>`:'')+`<div class="row"><button id="keep">Keep mine</button><button class="primary" id="use">Use GitHub version</button></div>`;
  $('#keep').onclick=()=>{location.hash='#/'};
  $('#use').onclick=()=>{if(confirm('Replace your recipes with the GitHub version? Your changed times are lost.')){recipes=gh;saveR();location.hash='#/'}};
}

init();
