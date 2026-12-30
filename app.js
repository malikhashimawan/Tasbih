const $=id=>document.getElementById(id), LS=localStorage;
const key=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const shift=(k,n)=>{const d=new Date(k+'T12:00');d.setDate(d.getDate()+n);return key(d)};
const uid=()=>crypto.randomUUID();
const events=new Map(), items=new Map(), sums={}, live={};
let db, cur=LS.zikr||'subhan', session=+LS.session||0, audio;

const info={
subhan:{category:'Anytime',arabic:'سُبْحَانَ اللَّهِ',meaning:'Glory be to Allah',virtue:'SubhanAllah and Alhamdulillah fill what is between the heavens and the earth (Muslim 223).'},
hamd:{category:'Anytime',arabic:'الْحَمْدُ لِلَّهِ',meaning:'All praise is for Allah',virtue:'Alhamdulillah fills the Scale (Muslim 223).'},
akbar:{category:'Anytime',arabic:'اللَّهُ أَكْبَرُ',meaning:'Allah is the Greatest',virtue:'Part of the tasbih taught to Fatimah for bedtime: 33, 33 and 34 (Bukhari 5361, Muslim 2727).'},
istighfar:{category:'Morning',arabic:'أَسْتَغْفِرُ اللَّهَ',meaning:'I seek forgiveness from Allah',virtue:'The Prophet ﷺ sought forgiveness a hundred times a day (Muslim 2702).'},
durood:{category:'Evening',arabic:'اللَّهُمَّ صَلِّ عَلَىٰ مُحَمَّدٍ وَعَلَىٰ آلِ مُحَمَّدٍ',meaning:'O Allah, send blessings on Muhammad and his family',virtue:'Whoever sends one blessing on the Prophet ﷺ, Allah sends ten on them (Muslim 408).'}};
const meta=z=>{const m={category:'Anytime',...info[z.id]};for(const k in z)if(z[k])m[k]=z[k];return m};
const bucket=()=>{const h=new Date().getHours();return h>=4&&h<12?'Morning':h>=15&&h<22?'Evening':'All'};
let filt=bucket(),seen=filt,wait=false,lock=null,asking=false;
const open=()=>new Promise((ok,no)=>{const r=indexedDB.open('tasbih',1);
  r.onupgradeneeded=()=>{r.result.createObjectStore('events',{keyPath:'id'});r.result.createObjectStore('items',{keyPath:'id'})};
  r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const all=s=>new Promise(ok=>{db.transaction(s).objectStore(s).getAll().onsuccess=e=>ok(e.target.result)});
function put(store,rows){return new Promise((ok,no)=>{const t=db.transaction(store,'readwrite');rows.forEach(r=>t.objectStore(store).put(r));t.oncomplete=ok;t.onerror=t.onabort=()=>{alert('Could not save. Check device storage.');no(t.error)}})}
function index(e){events.set(e.id,e);if(e.deleted)return;
  (sums[e.zikr]??={})[e.day]=(sums[e.zikr][e.day]||0)+e.n;
  if(!e.manual&&e.n>0&&!(live[e.zikr]<=e.day))live[e.zikr]=e.day}
function reindex(){for(const o of [sums,live])for(const k in o)delete o[k];[...events.values()].forEach(index)}
function log(zikr,day,n,manual){const e={id:uid(),zikr,day,n,ts:Date.now(),manual,deleted:false,updated:Date.now(),synced:false};index(e);put('events',[e]);later()}

const list=()=>[...items.values()].filter(i=>!i.deleted);
const inCat=c=>list().filter(z=>c==='All'||meta(z).category===c);
const complete=z=>got(z.id,key(new Date()))>=z.target;
const got=(z,d)=>Math.max(0,sums[z]?.[d]||0);

/* Deficits are paid oldest first by any count above a later day's target. */
function compute(){
  const today=key(new Date()), days={}, queue=[];let paid=0;
  for(const z of list()){
    const start=live[z.id]; if(!start)continue;
    const owed=[];
    for(let d=start;d<=today;d=shift(d,1)){
      const c=got(z.id,d); let extra=c-z.target;
      while(extra>0&&owed.length){const o=owed[0],use=Math.min(extra,o.left);o.left-=use;extra-=use;if(d===today)paid+=use;
        if(!o.left){o.rec.done=true;o.rec.grace=d<=shift(o.day,2);owed.shift()}}
      const rec={c,t:z.target,done:c>=z.target,onDay:c>=z.target,grace:false};
      (days[d]??=[]).push(rec);
      if(!rec.done&&d<today)owed.push({day:d,left:z.target-c,rec,name:z.name,id:z.id});
    }
    queue.push(...owed);
  }
  const state=d=>{const r=days[d];
    if(!r)return Object.keys(sums).some(z=>got(z,d))?'partial':'none';
    if(r.every(x=>x.onDay))return'completed';
    if(r.every(x=>x.done))return'recovered';
    return r.some(x=>x.c)?'partial':'missed'};
  let run=0,best=0,n30=0,ok30=0;
  const first=Object.keys(days).sort()[0];
  if(first)for(let d=first;d<=today;d=shift(d,1)){
    const r=days[d]||[], good=r.length&&r.every(x=>x.onDay||x.grace);
    if(good)best=Math.max(best,++run); else if(d<shift(today,-2))run=0;
    const done=r.length&&r.every(x=>x.done);
    if(d>shift(today,-30)&&(d<today||done)){n30++;if(done)ok30++}
  }
  return{paid,today,state,queue,run,best,rate:n30?Math.round(ok30/n30*100):0,pending:queue.reduce((s,o)=>s+o.left,0)}
}

function tabs(){document.querySelectorAll('.tabs').forEach(el=>el.replaceChildren(...['All','Morning','Evening','Anytime'].map(c=>btn(c,()=>{filt=c;render()},c===filt?'on':''))))}
function btn(text,fn,cls=''){const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=fn;b.className=cls;return b}
function line(text,...els){const d=document.createElement('div'),t=document.createElement('span');d.className='line';t.textContent=text;d.append(t,...els);return d}
function render(){
  const shown=inCat(filt),s=compute();
  if(!shown.some(z=>z.id===cur)){cur=(shown.find(z=>!complete(z))||shown[0])?.id;session=cur?got(cur,s.today):0;LS.session=session}
  const z=items.get(cur);tabs();
  $('prog').textContent=['Morning','Evening','Anytime'].map(c=>`${c}: ${inCat(c).filter(complete).length}/${inCat(c).length} done`).join(', ');
  $('zikr').replaceChildren(...shown.map(i=>new Option(`${i.name} (${i.target})`,i.id)));$('zikr').value=cur||'';
  const m=z&&shown.length?meta(z):{};
  $('ar').textContent=m.arabic||'';$('mean').textContent=LS.hideMean?'':m.meaning||'';
  $('info').hidden=!m.virtue;$('virtue').textContent=m.virtue||'';
  const all=shown.length&&shown.every(complete);
  $('done').hidden=!all;$('done').textContent=`✓ ${filt==='All'?'All':filt} adhkar complete for today.`;
  $('auto').textContent=LS.auto?'Routine mode on':'Routine mode off';$('tm').textContent=LS.hideMean?'Show meaning':'Hide meaning';
  $('snd').textContent=LS.sound?'Sound on':'Sound off';
  if(!shown.length){$('status').textContent='No zikr in this category.';$('num').textContent=$('pn').textContent='';$('arc').style.strokeDashoffset=578.05}
  else{
    const part=session&&(session%z.target||z.target);
    $('arc').style.strokeDashoffset=578.05*(1-part/z.target);
    $('num').innerHTML=`${session}<small class="mute">of ${z.target}</small>`;$('pn').textContent=all?`✓ ${session}`:session;
    const pace=+LS.pace||0,share=Math.max(0,Math.min(pace,s.pending+s.paid)-s.paid);
    $('status').textContent=`Today: ${got(cur,s.today)}/${z.target} | Catch-Up Pending: ${s.pending}`+(pace&&s.pending?` | Gentle extra left today: ${share}`:'');
  }
  if(!$('stats').hidden)renderStats(s);
  if(!$('presets').hidden)$('plist').replaceChildren(...inCat(filt).map(i=>line(`${i.name} (${i.target}, ${meta(i).category})`,btn('Edit',()=>form(i)),btn('Delete',()=>remove(i)))));
  $('banner').hidden=!events.size||Date.now()-(+LS.backup||0)<6048e5;
}
function bars(el,rows){const max=Math.max(1,...rows.map(r=>r[1]));
  el.replaceChildren(...rows.map(([name,n])=>{const d=document.createElement('div'),b=document.createElement('div');d.textContent=`${name}: ${n}`;b.className='bar';b.style.width=Math.max(0,n)/max*100+'%';d.append(b);return d}))}
function renderStats(s){
  const total=[...events.values()].reduce((a,e)=>a+(e.deleted?0:e.n),0);
  $('cards').innerHTML=[['Lifetime count',total],['Current streak',s.run],['Longest streak',s.best],['Pending catch-up',s.pending],['30-day completion',s.rate+'%']].map(([a,b])=>`<div>${a}<b>${b}</b></div>`).join('');
  const n=+$('range').value;let d=shift(s.today,1-n);
  const cells=Array.from({length:new Date(d+'T12:00').getDay()},()=>document.createElement('span'));
  for(;d<=s.today;d=shift(d,1)){const b=document.createElement('button'),day=d;b.className=s.state(d);b.title=b.ariaLabel=`${d}: ${b.className}`;b.onclick=()=>openLog(day);cells.push(b)}
  $('heat').replaceChildren(...cells);$('heat').scrollLeft=1e5;
  const rec=[];for(const z in sums)for(const d in sums[z])rec.push([d,z]);
  $('recent').replaceChildren(...rec.sort().reverse().slice(0,20).map(([d,z])=>line(`${d}: ${items.get(z)?.name||'Removed zikr'}, ${sums[z][d]}`,btn('Edit',()=>openLog(d,z)))));
  $('queue').textContent=s.queue.length?'':'Nothing pending.';
  s.queue.slice(0,30).forEach(o=>{const b=document.createElement('button');b.textContent=`${o.day}: ${o.name}, ${o.left} left`;b.onclick=()=>openLog(o.day,o.id);$('queue').append(b,' ')});
  bars($('per'),list().map(z=>[z.name,Object.values(sums[z.id]||{}).reduce((a,b)=>a+b,0)]));
  const t=[0,0,0,0];for(const e of events.values())if(!e.manual&&!e.deleted){const h=new Date(e.ts).getHours();t[h>=5&&h<12?0:h>=12&&h<17?1:h>=17&&h<21?2:3]+=e.n}
  bars($('tod'),['Morning (5–12)','Afternoon (12–17)','Evening (17–21)','Night (21–5)'].map((x,i)=>[x,t[i]]));
}

function tap(){
  const z=items.get(cur);if(wait||!inCat(filt).includes(z))return;wake();
  session++;LS.session=session;log(cur,key(new Date()),1,false);
  const mile=[33,99,100].includes(session)||session%z.target===0;
  const hit=got(cur,key(new Date()))===z.target;
  navigator.vibrate?.(hit?[200,80,400]:mile?[250]:25);
  if(LS.sound){audio??=new AudioContext();audio.resume();const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;o.frequency.value=mile?660:1100;g.gain.setValueAtTime(.15,t);g.gain.exponentialRampToValueAtTime(.001,t+(mile?.3:.04));o.connect(g).connect(audio.destination);o.start(t);o.stop(t+.3)}
  render();
  if(hit&&LS.auto){wait=true;setTimeout(()=>{wait=false;const l=inCat(filt),i=l.findIndex(x=>x.id===cur),next=[...l.slice(i+1),...l.slice(0,i+1)].find(x=>!complete(x));
    if(next){cur=LS.zikr=next.id;session=got(cur,key(new Date()));LS.session=session}render()},1000)}
}
function undo(){if(!session||!got(cur,key(new Date())))return;session--;LS.session=session;log(cur,key(new Date()),-1,false);render()}
function reset(){if(confirm('Reset this session to 0? Your saved history stays.')){LS.session=session=0;render()}}
function pocket(){$('pocket').hidden=!$('pocket').hidden;document.activeElement.blur();wake()}
async function wake(){const want=()=>!document.hidden&&(!$('count').hidden||!$('pocket').hidden);
  if(!want()){lock?.release();lock=null;return}
  if(lock||asking||!navigator.wakeLock)return;asking=true;
  try{const l=await navigator.wakeLock.request('screen');if(want()){lock=l;l.onrelease=()=>{if(lock===l)lock=null}}else l.release()}catch{}
  asking=false}
function entries(){const d=$('ld').value;
  $('ent').replaceChildren(...Object.keys(sums).filter(z=>d in sums[z]).map(z=>{const i=document.createElement('input'),name=items.get(z)?.name||'Removed zikr';i.type='number';i.min=0;i.value=sums[z][d];i.ariaLabel=name+' count';
    return line(name,i,btn('Save',()=>{const n=Math.floor(+i.value),delta=n-sums[z][d];if(i.value===''||n<0||!delta)return;log(z,d,delta,true);after(z,d)}),
      btn('Delete',()=>{if(!confirm(`Delete ${name} on ${d}?`))return;
        const gone=[...events.values()].filter(e=>e.zikr===z&&e.day===d&&!e.deleted).map(e=>({...e,deleted:true,updated:Date.now(),synced:false}));
        gone.forEach(e=>events.set(e.id,e));put('events',gone);reindex();later();after(z,d)}))}))}
function after(z,d){if(z===cur&&d===key(new Date())){session=Math.min(session,got(z,d));LS.session=session}entries();render()}
function openLog(day,z=cur){$('lz').replaceChildren(...list().map(i=>new Option(i.name,i.id)));$('lz').value=z;$('ld').max=key(new Date());$('ld').value=day;$('ln').value='';entries();$('dlg').returnValue='';$('dlg').showModal()}
$('dlg').onclose=()=>{const a=$('dlg').returnValue,z=items.get($('lz').value),d=$('ld').value;if(!z||!d||d>key(new Date()))return;
  const n=a==='done'?z.target-got(z.id,d):a==='add'?Math.floor(+$('ln').value):0;if(n>0){log(z.id,d,n,true);render()}};

function saveItem(i){i.updated=Date.now();i.synced=false;items.set(i.id,i);put('items',[i]);render();later()}
let editing;
function form(old){editing=old;const m=old?meta(old):{category:filt==='All'?'Anytime':filt};
  $('fn').value=old?.name||'';$('fa').value=m.arabic||'';$('fm').value=m.meaning||'';$('ft').value=old?.target||33;$('fc').value=m.category;$('zd').returnValue='';$('zd').showModal()}
$('zd').onclose=()=>{const name=$('fn').value.trim(),target=Math.floor(+$('ft').value);if($('zd').returnValue!=='ok'||!name||!(target>0))return;
  if(editing&&!confirm(`Save changes to ${editing.name}? A new target also applies to past days.`))return;
  saveItem({id:editing?.id||uid(),name,target,category:$('fc').value,arabic:$('fa').value.trim(),meaning:$('fm').value.trim(),deleted:false})};
function remove(z){if(confirm(`Delete ${z.name}? Its history stays in your lifetime total.`))saveItem({...z,deleted:true})}

/* Sync */
let busy=false,again=false,timer;
const later=()=>{clearTimeout(timer);timer=setTimeout(sync,3000)};
async function api(path,opt={}){const k=LS.key,h={apikey:k,'x-sync-key':LS.code,'Content-Type':'application/json',...opt.headers};if(k.startsWith('eyJ'))h.Authorization='Bearer '+k;
  const r=await fetch(LS.url+'/rest/v1/'+path,{...opt,headers:h});if(!r.ok)throw Error(`${r.status} ${await r.text()}`);return opt.method?null:r.json()}
async function push(store,map,table,mode,row){const todo=[...map.values()].filter(x=>!x.synced);
  for(let i=0;i<todo.length;i+=500){const part=todo.slice(i,i+500),sent=part.map(row);
    await api(`${table}?on_conflict=owner,id`,{method:'POST',headers:{Prefer:`resolution=${mode}-duplicates,return=minimal`},body:JSON.stringify(sent)});
    const done=part.filter(x=>map.get(x.id)===x);done.forEach(x=>x.synced=true);await put(store,done)}}
async function sync(){
  if(busy){again=true;return}
  if(!LS.url||!LS.key||!LS.code||!navigator.onLine){$('sync').textContent=navigator.onLine?'Sync is not set up.':'Offline. Taps are saved on this device.';return}
  busy=true;$('sync').textContent='Syncing…';
  try{
    for(const r of await api('tasbih_zikr?select=id,name,target,deleted,updated,category,arabic,meaning')){if(!(items.get(r.id)?.updated>=r.updated)){r.synced=true;items.set(r.id,r);await put('items',[r])}}
    const since=new Date((Date.parse(LS.cursor||0)||3e5)-3e5).toISOString();let last=LS.cursor;
    for(let off=0;;off+=1000){const rows=await api(`tasbih_events?select=*&inserted_at=gt.${since}&order=inserted_at,id&limit=1000&offset=${off}`);
      const fresh=rows.filter(r=>!events.has(r.id)||r.updated>(events.get(r.id).updated||0)).map(({owner,inserted_at,...r})=>({...r,synced:true}));
      await put('events',fresh);fresh.forEach(e=>events.set(e.id,e));reindex();if(rows.length)last=rows.at(-1).inserted_at;if(rows.length<1000)break}
    if(last)LS.cursor=last;
    await push('items',items,'tasbih_zikr','merge',r=>({id:r.id,name:r.name,target:r.target,deleted:!!r.deleted,updated:r.updated,category:meta(r).category,arabic:r.arabic||'',meaning:r.meaning||''}));
    await push('events',events,'tasbih_events','merge',r=>({id:r.id,zikr:r.zikr,day:r.day,n:r.n,ts:r.ts,manual:r.manual,deleted:!!r.deleted,updated:r.updated||0}));
    $('sync').textContent='Synced at '+new Date().toLocaleTimeString();render();
  }catch(e){$('sync').textContent='Sync failed: '+e.message}
  busy=false;if(again){again=false;later()}
}

$('tap').onclick=tap;$('undo').onclick=undo;$('reset').onclick=reset;$('pm').onclick=pocket;
$('pocket').onpointerdown=e=>{if(e.target.id!=='exit')tap()};$('exit').onclick=pocket;
$('snd').onclick=()=>{LS.sound=LS.sound?'':'1';render()};
$('zikr').onchange=e=>{cur=LS.zikr=e.target.value;LS.session=session=LS.auto?got(cur,key(new Date())):0;e.target.blur();render()};
$('add').onclick=()=>form();
$('info').onclick=()=>$('virtue').hidden=!$('virtue').hidden;
$('auto').onclick=()=>{LS.auto=LS.auto?'':'1';if(LS.auto&&cur){session=got(cur,key(new Date()));LS.session=session}render()};
$('tm').onclick=()=>{LS.hideMean=LS.hideMean?'':'1';render()};
$('pace').value=LS.pace||'0';$('pace').onchange=e=>{LS.pace=e.target.value;render()};
$('ld').onchange=entries;
$('log').onclick=()=>openLog(shift(key(new Date()),-1));$('range').onchange=render;
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>{document.querySelectorAll('nav button').forEach(x=>{x.classList.toggle('on',x===b);$(x.dataset.v).hidden=x!==b});render();wake();b.blur()});
document.onkeydown=e=>{
  if(document.querySelector('dialog[open]')||e.ctrlKey||e.metaKey||e.altKey||/INPUT|SELECT|TEXTAREA|SUMMARY/.test(e.target.tagName)||$('count').hidden&&$('pocket').hidden)return;
  const k=e.key.toLowerCase(),f={' ':tap,enter:tap,backspace:undo,r:reset,m:pocket,escape:()=>$('pocket').hidden||pocket()}[k];
  if(f){e.preventDefault();if(!e.repeat)f()}};
for(const [id,k] of [['url','url'],['key','key'],['code','code']])$(id).value=LS[k]||'';
$('gen').onclick=()=>{$('code').value=uid();$('code').type='text'};
$('save').onclick=async()=>{const code=$('code').value.trim();if(code&&code.length<16)return alert('Use at least 16 characters for the sync code.');
  LS.url=$('url').value.trim().replace(/\/+$/,'');LS.key=$('key').value.trim();LS.code=code;delete LS.cursor;
  for(const x of [...events.values(),...items.values()])if(x.updated!==0)x.synced=false;
  await put('events',[...events.values()]);await put('items',[...items.values()]);sync()};
$('exp').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({app:'tasbih',version:1,events:[...events.values()],items:[...items.values()]})],{type:'application/json'}));a.download=`tasbih-backup-${key(new Date())}.json`;a.click();LS.backup=Date.now();render()};
$('imp').onclick=()=>$('file').click();
$('file').onchange=async e=>{try{const d=JSON.parse(await e.target.files[0].text());
  if(d.app!=='tasbih'||!d.events.every(x=>x.id&&x.zikr&&/^\d{4}-\d\d-\d\d$/.test(x.day)&&Number.isInteger(x.n))||!d.items.every(x=>x.id&&x.name&&x.target>0))throw 0;
  const ev=d.events.filter(x=>!events.has(x.id)||(x.updated||0)>(events.get(x.id).updated||0)).map(x=>({...x,synced:false})),it=d.items.filter(x=>!(items.get(x.id)?.updated>=x.updated)).map(x=>({...x,synced:false}));
  await put('events',ev);await put('items',it);ev.forEach(e=>events.set(e.id,e));reindex();it.forEach(x=>items.set(x.id,x));render();later();alert(`Imported ${ev.length} records.`)
}catch{alert('That file is not a valid Tasbih backup.')}e.target.value=''};
addEventListener('online',sync);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){if(bucket()!==seen)filt=seen=bucket();render();sync()}wake()});

(async()=>{db=await open();(await all('events')).forEach(index);(await all('items')).forEach(i=>items.set(i.id,i));
  const seed=[['subhan','SubhanAllah',33],['hamd','Alhamdulillah',33],['akbar','Allahu Akbar',34],['istighfar','Istighfar',100],['durood','Durood',100]].filter(p=>!items.has(p[0])).map(([id,name,target])=>({id,name,target,deleted:false,updated:0,synced:true}));
  await put('items',seed);seed.forEach(i=>items.set(i.id,i));
  $('sql').textContent=await fetch('schema.sql').then(r=>r.text()).catch(()=>'Open schema.sql from the app files.');
  render();wake();sync();if(navigator.serviceWorker?.controller)navigator.serviceWorker.oncontrollerchange=()=>location.reload();navigator.storage?.persist?.();navigator.serviceWorker?.register('sw.js')})();
