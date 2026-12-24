import {pad,hm,dur,parse,calc,onBreak,crossesMidnight as cross,isOpen as open,shift,planned as plan,historyDates,exportTable,readShift,applyShift,LEAVE,settle,signed,leaveDates,applyLeave,KIND,holiday,holidayPart} from './calc.js';
import {stacked,line,spans} from './charts.js';
const $=s=>document.querySelector(s),D=['Sön','Mån','Tis','Ons','Tor','Fre','Lör'];
const k=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()),dt=s=>{const[a,b,c]=s.split('-');return new Date(+a,b-1,+c)};
const add=(s,n)=>{const d=dt(s);d.setDate(d.getDate()+n);return k(d)},today=()=>k(new Date());
const monday=s=>add(s,-((dt(s).getDay()+6)%7)),cap=s=>s[0].toUpperCase()+s.slice(1);
const long=s=>cap(dt(s).toLocaleDateString('sv-SE',{weekday:'long',day:'numeric',month:'long'}));
const weekNo=s=>{const d=dt(add(monday(s),3)),j=new Date(d.getFullYear(),0,4);return 1+Math.round((d-dt(add(monday(k(j)),3)))/6048e5)};
const wide=matchMedia('(min-width:1000px)');
let tab=wide.matches?'oversikt':'idag',per='month',ref=today(),wk,mo,db,form=null,last='',undo=null,tid;
const now=()=>{const d=new Date();return d.getHours()*60+d.getMinutes()};

// Lagring: allt ritas direkt, köas i telefonen och skickas till servern. Kön överlever dålig täckning och omstart.
const store={get(k,f){try{return JSON.parse(localStorage.getItem('klockrent.'+k))??f}catch{return f}},set(k,v){try{localStorage.setItem('klockrent.'+k,JSON.stringify(v))}catch{}}};
let queue=store.get('queue',{}),busy=false;
const api=(m,p,b)=>fetch('api/'+p,{method:m,headers:b===undefined?{}:{'Content-Type':'application/json'},body:b===undefined?undefined:JSON.stringify(b),signal:AbortSignal.timeout(15000)});
const waiting=()=>Object.keys(queue).length;
function status(off){$('#sync').hidden=!(off&&waiting());$('#sync').textContent='Ingen kontakt med servern. Dina tider är sparade i telefonen och skickas senare.'}
function save(old){for(const q of new Set([...Object.keys(old.days),...Object.keys(db.days)]))if(JSON.stringify(old.days[q])!==JSON.stringify(db.days[q]))queue[q]=db.days[q]??null;
 if(JSON.stringify(old.tpl)!==JSON.stringify(db.tpl))queue.tpl=db.tpl;store.set('queue',queue);store.set('data',db);flush()}
async function flush(){if(busy)return;busy=true;try{
 while(waiting()){const q=Object.keys(queue)[0],v=queue[q],sent=JSON.stringify(v);
  const res=q==='tpl'?await api('PUT','templates',v):v===null?await api('DELETE','days/'+q):await api('PUT','days/'+q,v);
  if(res.status===401)return login();
  if(res.status===400)toast('Servern kunde inte spara '+(q==='tpl'?'schemat':long(q).toLowerCase())+'.');else if(!res.ok)throw 0;
  if(JSON.stringify(queue[q])===sent)delete queue[q];store.set('queue',queue)}
 status(false)}catch{status(true)}finally{busy=false}}
let loading=false,again=false;
async function load(){if(loading){again=true;return}loading=true;try{await fetchData()}finally{loading=false}if(again){again=false;load()}}
async function fetchData(){await flush();let res;try{res=await api('GET','data')}catch{return}
 if(res.status===401)return login();if(!res.ok)return;const x=await res.json();
 for(const[q,v]of Object.entries(queue))if(q==='tpl')x.tpl=v;else if(v===null)delete x.days[q];else x.days[q]=v;
 listen();if(db&&!$('nav').hidden&&JSON.stringify(db)===JSON.stringify(x))return;
 db=x;store.set('data',db);if($('nav').hidden||!form)render()}
// Servern säger till när något ändrats på en annan enhet
let events=null;
function listen(){if(events&&events.readyState!==2||document.hidden)return;events=new EventSource('api/events');events.onopen=live;events.onerror=live;events.onmessage=()=>load()}
function hush(){events?.close();events=null}
const live=()=>{const n=$('#live');if(n){const on=events?.readyState===1;n.textContent=on?'Uppdateras direkt':'Ingen kontakt med servern';n.className=on?'soft on':'soft'}};
// Enkel vy hämtas först när den används. Valet ligger kvar i telefonen, så att appen öppnas i samma vy nästa gång.
let simple=null;
const look=()=>{const v=tab==='enkel'?store.get('kontrast','svart'):null,c=v==='vit'?'#ffffff':'#000000';if(v)document.documentElement.dataset.enkel=v;else delete document.documentElement.dataset.enkel;
 document.querySelectorAll('meta[name=theme-color]').forEach(m=>{m.dataset.c??=m.content;m.content=v?c:m.dataset.c})};
const home=()=>{tab=wide.matches?'oversikt':'idag';drawn=null;look()};
async function drawSimple(){try{simple??=(await import('./enkel.js')).enkelVy({day,datum:q=>long(q)+(holiday(q)?'. '+holName(q):'')+(day(q).l?'. '+LEAVE[day(q).l]+'.':''),idag:cur,rast:()=>db.rast,kontrast:()=>store.get('kontrast','svart'),
  bytKontrast(){store.set('kontrast',store.get('kontrast','svart')==='svart'?'vit':'svart');look()},lämna:()=>A.vanlig(),
  spara(q,v,b){const old=structuredClone(db),was=old.days[q],d=applyShift(day(q),v),back=x=>{const o=structuredClone(db);if(x)db.days[q]=x;else delete db.days[q];save(o)};if(b)delete d.bq;put(q,d);save(old);return()=>back(was)}})}
 catch{if(tab==='enkel'){home();render();toast('Enkel vy kunde inte hämtas. Försök igen när du har täckning.')}return}
 if(tab==='enkel'&&db)simple.rita($('#app'))}
const simpleButton='<button type="button" class="simple" data-a="enkel">Enkel vy / Högkontrast</button>';
function login(msg){db=null;hush();$('#app').className='';$('#tip').hidden=true;if($('#dlg').open)close();$('nav').hidden=true;
 $('#app').innerHTML=`<form id="login"><img src="icon.svg" alt=""><h1>Klockrent</h1><p class="soft">Stämpla in, stämpla ut.</p><input type="text" name="username" value="klockrent" autocomplete="username" hidden><label for="pw">Lösenord<input id="pw" type="password" autocomplete="current-password" required></label><button class="main">Logga in</button><p id="lm" class="hotx" role="alert"></p>${tab==='enkel'?'<button type="button" class="simple" data-a="vanlig">Tillbaka till vanliga vyn</button>':simpleButton}</form>`}
async function doLogin(){let res;const m=$('#lm');m.textContent='';try{res=await api('POST','login',{password:$('#pw').value})}catch{m.textContent='Ingen kontakt med servern.';return}
 if(res.ok)return load();m.textContent=res.status===429?'För många försök. Vänta 15 minuter.':res.status===401?'Fel lösenord.':'Något gick fel på servern.'}
const day=q=>db.days[q]||{},put=(q,d)=>{if(d.s==null&&d.i==null&&!d.l&&!d.h)delete db.days[q];else db.days[q]=d};
// Räknar en dag med hänsyn till helgdagar
const C=(q,d=day(q),out)=>calc(d,out,holidayPart(q,d,db.aftnar));
const free=q=>holidayPart(q,day(q),db.aftnar);
// Namnet på helgdagen eller aftonen. Röda dagar och aftnar som räknas som lediga får stark färg.
const holName=(q,d=day(q))=>{const h=holiday(q);if(!h)return'';const f=holidayPart(q,d,db.aftnar);return h.name+(h.red?', röd dag':'')+(d.h==='vanlig'?', räknas som vanlig dag':f===.5?', halvdag':f&&!h.red?', ledig':'')};
const holTag=(q,br='<br>')=>holiday(q)?`${br}<small class="${holiday(q).red?'hotx':'soft'}">${holName(q)}</small>`:'';
function change(msg,fn){const old=JSON.stringify(db);fn();save(JSON.parse(old));render();toast(msg,old)}
function toast(msg,old){undo=old||null;const t=$('#toast');t.innerHTML=`<span>${msg}</span>${old?'<button data-a="undo">Ångra</button>':'<span></span>'}`;t.hidden=false;clearTimeout(tid);tid=setTimeout(()=>t.hidden=true,6000)}

function cur(){const y=add(today(),-1);return open(day(y))&&cross(day(y))&&day(today()).i==null?y:today()}
const span=d=>shift(d)||'Ingen tid';

function bar(d,out){const r=calc(d,out);let a=Math.min(r.s??1e9,r.i??1e9),z=Math.max(r.e??0,r.o??0);if(a>1e8)return'';z=Math.max(z,a+60);
 const p=x=>(x-a)/(z-a)*100,seg=(c,x,y)=>y>x?`<i class="${c}" style="left:${p(x)}%;width:${Math.max(.8,p(y)-p(x))}%"></i>`:'';
 let h=r.s!=null?seg('pl',r.s,r.e??z):'';
 if(r.i!=null){const end=r.e==null?r.o:Math.min(r.o,r.e);h+=seg(d.ce==='plus'?'p':'n',r.i,Math.min(r.o,r.from))+seg('w',r.from,end)+seg(d.c==='plus'?'p':'n',Math.max(r.e??1e9,r.i),r.o)+r.rs.map(([x,y])=>seg('b',x,y)).join('')}
 const lab=r.s!=null?[r.s,r.e]:[r.i,r.o>r.i?r.o:null];
 const tk=lab.map(x=>x==null?'':`<span class="${p(x)<12?'a':p(x)>88?'z':''}" style="left:${p(x)}%">${hm(x)}</span>`).join('');
 return`<div><div class="bar" aria-hidden="true">${h}</div><div class="ticks num">${tk}</div></div>`}
const chips=()=>db.tpl.map((t,i)=>`<button type="button" class="num" data-a="tpl" data-v="${i}">${hm(t[0])}–${hm(t[1])}</button>`).join('');

const earlyButton=(q,r)=>`<button class="hot" data-a="askin" data-v="${q}">Välj plustid: ${dur(r.ahead)} före starttid</button>`;
function vIdag(){const q=cur(),d=day(q),r=C(q,d,open(d)?now():null),nx=add(q,1),n=day(nx),y=add(today(),-1);let st='',l=[];
 if(d.i==null)st=d.l?`${LEAVE[d.l]}${r.leave?', '+dur(r.leave):''}. Dagen ger ingen minustid.`:free(q)===1?'Dagen ger ingen minustid. Stämplad tid räknas som plustid.':d.s==null?'Lägg in din starttid, eller stämpla in direkt.':'Du är inte instämplad.';
 else{l.push(['Instämplad',hm(d.i)]);
  if(r.early)l.push([d.ce==='plus'?'Före starttid, plustid':'Före starttid, räknas inte',dur(r.early),d.ce==='plus']);
  r.rs.forEach(([x,y],j)=>l.push([onBreak(d)&&j===r.rs.length-1?`På rast sedan ${hm(x)}`:`Rast ${hm(x)}–${hm(y)}`,dur(y-x)]));
  if(open(d)){l.push([r.early||d.s!=null?'Räknas från':'Räknas från stämplingen',hm(d.ce==='plus'?r.i:r.from)]);l.push(['Arbetad tid hittills',dur(r.tot)]);if(r.after)l.push(['Efter sluttid, välj vid utstämpling',dur(r.after)])}
  else{l.push(['Utstämplad',hm(d.o)]);if(r.after)l.push([d.c==='plus'?'Plustid':d.c?'Efter sluttid, räknas inte':'Efter sluttid, inte valt',dur(r.after),d.c==='plus']);if(!r.rs.length&&(d.b||d.bq))l.push([d.bq?'Rast, inte ifylld':'Rast',dur(d.b||0)]);if(r.extra)l.push(['Helgdag, räknas som plustid',dur(r.extra),true]);if(r.minus)l.push(['Minustid',dur(r.minus)]);if(d.l)l.push([LEAVE[d.l],dur(r.leave)]);l.push(['Räknad tid',dur(r.tot)])}}
 const done=d.o!=null;
 return`<header class="row"><h1>${long(q)}</h1><span class="num" style="font-size:22px">${hm(now())}</span></header>${holiday(q)?`<p class="${holiday(q).red?'hotx':'soft'}">${holName(q)}</p>`:''}${simpleButton}
 ${open(day(y))&&q!==y?`<div class="card"><p>Du stämplade aldrig ut i går.</p><button data-a="day" data-v="${y}">Fyll i sluttid för i går</button></div>`:''}
 <section class="card"><div class="row"><p class="soft">Dagens arbetstid</p><button data-a="day" data-v="${q}">${d.s==null?'Lägg in':'Ändra'}</button></div>
 ${d.s==null?`<h2>Ingen tid inlagd</h2><div class="chips">${db.tpl.map((t,i)=>`<button class="num" data-a="quick" data-d="${q}" data-v="${i}">${hm(t[0])}–${hm(t[1])}</button>`).join('')}</div>`:`<p class="num big">${span(d)}</p>`}
 ${bar(d,open(d)?now():null)}${st?`<p class="soft">${st}</p>`:''}
 ${l.length?`<div class="lines">${l.map(x=>`<div class="row"><span class="${x[2]?'hotx':'soft'}">${x[0]}</span><b class="num ${x[2]?'hotx':''}">${x[1]}</b></div>`).join('')}</div>`:''}
 ${open(d)&&r.askEarly?earlyButton(q,r):''}${done?d.bq||r.ask||r.askEarly?`<button class="hot" data-a="ask" data-v="${q}">Fyll i ${[d.bq?'rast':'',r.ask||r.askEarly?'plustid':''].filter(Boolean).join(' och ')}</button>`:(r.after||r.ahead||!d.r?.length?`<button data-a="ask" data-v="${q}">Ändra ${[d.r?.length?'':'rast',r.after||r.ahead?'plustid':''].filter(Boolean).join(' och ')}</button>`:'')+'<p class="soft">Klart för dagen.</p>':open(d)?`${onBreak(d)?'<p><b>Du är på rast.</b></p>':''}<button id="brk" class="${onBreak(d)?'main':''}" data-a="brk">${onBreak(d)?'Avsluta rast':'Börja rast'} ${hm(now())}</button><button id="stamp" class="${onBreak(d)?'':'main'}" data-a="stamp">Stämpla ut ${hm(now())}</button>`:`<button id="stamp" class="main" data-a="stamp">Stämpla in ${hm(now())}</button>`}</section>
 <section class="card"><div class="row"><div><p class="soft">${q===today()?'I morgon':'Nästa dag'}, ${long(nx).toLowerCase()}</p><h2 class="num" style="margin-top:4px">${n.s==null?n.l?LEAVE[n.l]:'Ingen tid inlagd':span(n)}</h2>${n.l&&n.s!=null?`<p class="soft">${LEAVE[n.l]}</p>`:''}${holTag(nx,'')}</div><button data-a="day" data-v="${nx}">${n.s==null?'Lägg in':'Ändra'}</button></div>
 ${n.s==null&&!n.l?`<div class="chips">${db.tpl.map((t,i)=>`<button class="num" data-a="quick" data-d="${nx}" data-v="${i}">${hm(t[0])}–${hm(t[1])}</button>`).join('')}</div>`:''}</section>`}
const sums=(qs,l)=>{const x=settle(qs.map(res)),all=settle(Object.keys(db.days).map(res)),row=(n,v,c='')=>`<div class="row"><span class="${c?'':'soft'}">${n}</span><b class="num ${c}">${v}</b></div>`,ty=Object.entries(x.types);
 return`<section class="card" aria-labelledby="avr"><h2 id="avr">Avräkning</h2><div class="lines">${row('Schemalagd tid',dur(x.plan))}${row('Godkänd arbetstid',dur(x.tot))}${ty.length?ty.map(([t,m])=>row(KIND[t],dur(m))).join(''):row('Ledighet',dur(0))}${x.open?row('Inte stämplat än',dur(x.open)):''}</div>
 <div class="lines part">${row('Plustid',signed(x.plus))}${row('Minustid',signed(-x.minus))}${row('Saldo '+l,signed(x.saldo),'tot')}${row('Kvarvarande övertid',dur(x.left))}</div><div class="lines part">${row('Saldo totalt',signed(all.saldo))}</div></section>`};
function vVecka(){wk=wk||monday(today());const qs=[...Array(7)].map((_,i)=>add(wk,i));
 return`<header class="row"><h1>Vecka ${weekNo(wk)}</h1><div class="chips"><button data-a="wk" data-v="-7" aria-label="Föregående vecka">‹</button><button data-a="wk" data-v="7" aria-label="Nästa vecka">›</button></div></header>
 <div class="act"><button class="main" data-a="week">Planera schemat</button><button data-a="leave" data-v="${wk<=today()&&today()<=add(wk,6)?today():wk}">Lägg in ledighet</button></div>
 <div class="days">${qs.map(q=>{const d=day(q),r=C(q),x=dt(q);return`<button data-a="day" data-v="${q}" class="${q===today()?'t':''}"><span><b>${D[x.getDay()]}</b><br><small class="soft">${x.getDate()}/${x.getMonth()+1}</small></span><span class="num ${d.s==null?'soft':''}">${span(d)}${d.i!=null?`<br><small class="soft">Stämplat ${hm(d.i)}–${hm(d.o)}</small>`:''}${d.l?`<br><small class="soft">${LEAVE[d.l]}</small>`:''}${holTag(q)}</span><span class="r num">${r.done?dur(r.tot):r.leave&&d.i==null?`<span class="soft">${dur(r.leave)}</span>`:onBreak(d)?'På rast':open(d)?'Pågår':''}${d.bq?'<br><small class="hotx">Fyll i rast</small>':r.ask?'<br><small class="hotx">Välj plustid</small>':r.plus?`<br><small class="hotx">varav +${dur(r.plus)}</small>`:''}${r.minus?`<br><small class="soft">${dur(r.minus)} minus</small>`:''}</span></button>`}).join('')}</div>${sums(qs,'för veckan')}
 <section class="card"><h2>Mina scheman</h2><p class="soft">Snabbval när du lägger in en dag. Du sparar nya från dagens formulär.</p><div class="chips">${db.tpl.map((t,i)=>`<button class="num" data-a="rmtpl" data-v="${i}" aria-label="Ta bort ${hm(t[0])} till ${hm(t[1])}">${hm(t[0])}–${hm(t[1])} &nbsp;×</button>`).join('')||'<span class="soft">Inga sparade.</span>'}</div></section>
 <section class="card"><h2>Helgdagar</h2><p class="soft">Röda dagar ger ingen minustid, och tid du stämplar då räknas som plustid. Du kan ändra en enskild dag genom att trycka på den.</p><p id="aft-l">Julafton, nyårsafton och midsommarafton räknas som</p><div class="chips" role="group" aria-labelledby="aft-l">${[['','Vanlig dag'],['halv','Halvdag'],['hel','Ledig']].map(([v,l])=>`<button data-a="eves" data-v="${v}" aria-pressed="${(db.aftnar||'')===v}">${l}</button>`).join('')}</div></section>`}
const moDays=()=>historyDates(db.days,mo,today());
function vRapport(){mo=mo||today().slice(0,7);const qs=moDays(),n=qs.filter(q=>C(q).ask||day(q).bq).length;
 return`<header class="row"><h1>${cap(dt(mo+'-01').toLocaleDateString('sv-SE',{month:'long',year:'numeric'}))}</h1><div class="chips"><button data-a="mo" data-v="-1" aria-label="Föregående månad">‹</button><button data-a="mo" data-v="1" aria-label="Nästa månad">›</button></div></header>${sums(qs,'för månaden')}
 ${n?`<p class="hotx">${n} ${n>1?'dagar':'dag'} saknar rast eller val av plustid.</p>`:''}
 ${qs.length?`<div class="days">${qs.map(q=>{const d=day(q),r=C(q),x=dt(q);return`<button data-a="day" data-v="${q}"><span><b>${D[x.getDay()]}</b><br><small class="soft">${x.getDate()}/${x.getMonth()+1}</small></span><span class="num ${d.i==null?'soft':''}">${d.i==null?d.l?LEAVE[d.l]:r.type?'Helgdag':'Inte stämplat':hm(d.i)+'–'+hm(d.o)+(d.l?'<br><small class="soft">'+LEAVE[d.l]+'</small>':'')}<br><small class="soft">${d.s==null?'Inget schema':'Schema '+shift(d)}</small>${holTag(q)}</span><span class="r num">${r.done?dur(r.tot):d.i!=null?'<small class="hotx">Fyll i sluttid</small>':r.leave?`<span class="soft">${dur(r.leave)}</span>`:''}${r.plus?`<br><small class="hotx">varav +${dur(r.plus)}</small>`:''}${r.minus?`<br><small class="soft">${dur(r.minus)} minus</small>`:''}</span></button>`}).join('')}</div><button class="main" data-a="file">Ladda ner till Excel</button><button data-a="copy">Kopiera rapporten</button>`:'<p class="soft">Ingen historik den här månaden.</p>'}<button class="link" data-a="logout">Logga ut</button>`}
const running=q=>open(day(q))&&q===cur(),res=q=>C(q,day(q),running(q)?now():null);
const planned=q=>plan(day(q));
const mname=(s,o)=>dt(s).toLocaleDateString('sv-SE',o).replace('.','');
function period(){const y=ref.slice(0,4),m=ref.slice(0,7);
 if(per==='week'){const a=monday(ref);return{title:'Vecka '+weekNo(ref)+', '+dt(add(a,3)).getFullYear(),days:[...Array(7)].map((_,i)=>add(a,i))}}
 if(per==='month')return{title:cap(mname(m+'-01',{month:'long',year:'numeric'})),days:[...Array(new Date(+y,+m.slice(5),0).getDate())].map((_,i)=>m+'-'+pad(i+1))};
 return{title:y,days:[...Array(366)].map((_,i)=>add(y+'-01-01',i)).filter(q=>q.startsWith(y))}}
// En stapel per dag, eller per månad när hela året visas
function slots(days){const t=today();let sum=0;const groups=per==='year'?[...Array(12)].map((_,i)=>days.filter(q=>+q.slice(5,7)===i+1)):days.map(q=>[q]);
 return groups.map(g=>{const a={work:0,plus:0,minus:0,leave:0,n:0,plan:0},f=[],sc=[];for(const q of g){const r=res(q),d=day(q);a.plan+=planned(q);a.leave+=r.leave;if(d.s!=null&&d.e!=null&&(per!=='year'||r.done))sc.push([r.s,r.e]);if(r.i==null||!(r.done||running(q)))continue;a.work+=r.work;a.plus+=r.plus;a.minus+=r.minus;a.n++;f.push([r.i,r.o])}
  sum+=a.plus-a.minus;const mean=(l,j)=>l.length?Math.round(l.reduce((n,x)=>n+x[j],0)/l.length):null,avg=j=>mean(f,j),q=g[0],x=dt(q);
  return{...a,from:avg(0),to:avg(1),s0:mean(sc,0),s1:mean(sc,1),shift:per==='year'?'':shift(day(g[0])),kind:per==='year'?'':LEAVE[day(g[0]).l]||'',hol:per==='year'?'':holName(g[0]),red:per!=='year'&&!!holiday(g[0])?.red,value:q>t?null:sum,now:g.includes(t),
   label:per==='year'?cap(mname(q,{month:'short'})).slice(0,3):per==='week'?D[x.getDay()]+' '+x.getDate():String(x.getDate()),title:per==='year'?cap(mname(q,{month:'long'})):long(q)}})}
const sumOf=qs=>settle(qs.map(res));
function vOversikt(){const q=cur(),d=day(q),on=open(d),r=res(q),t=today(),a=monday(t),week=[...Array(7)].map((_,i)=>add(a,i)),y=Object.keys(db.days).filter(x=>x.startsWith(t.slice(0,4))),m=y.filter(x=>x.startsWith(t.slice(0,7)));
 const w=sumOf(week),plan=week.reduce((n,x)=>n+planned(x),0),mt=sumOf(m),yt=sumOf(y),p=period(),sl=slots(p.days),any=sl.some(s=>s.n||s.plan||s.shift||s.kind),x=sumOf(p.days);
 const todo=Object.keys(db.days).filter(x=>db.days[x].bq||C(x).ask||(open(day(x))&&x<t&&x!==q)).sort();
 const state=onBreak(d)?'På rast':on?'Instämplad':d.o!=null?'Klart för dagen':d.l?'Ledig':free(q)===1?'Helgdag':'Inte instämplad',left=on&&r.e!=null?r.e-r.o:null;
 const tile=(l,v,sub,c)=>`<section class="card tile"><p class="soft">${l}</p><p class="num v">${v}</p><p class="soft"><small>${sub}</small></p></section>`;
 const stamp=d.o!=null?'':on?`${r.askEarly?`<button class="hot" data-a="askin" data-v="${q}">Välj plustid</button>`:''}<button data-a="brk">${onBreak(d)?'Avsluta rast':'Börja rast'}</button><button class="main" data-a="stamp">Stämpla ut</button>`:'<button class="main" data-a="stamp">Stämpla in</button>';
 return`<header class="row"><div><h1>${long(t)}</h1>${holiday(t)?`<p class="${holiday(t).red?'hotx':'soft'}" style="margin-top:6px">${holName(t)}</p>`:''}</div><p id="live" class="soft"></p></header>${simpleButton}
 <div class="top"><section class="card now ${on&&!onBreak(d)?'going':''}"><div class="row"><h2>${state}</h2><div class="chips">${stamp}<button data-a="day" data-v="${q}">${d.s==null&&d.i==null?'Lägg in tid':'Ändra'}</button></div></div>
 <p class="num clock" id="clock">${clock()}</p>${bar(d,on?now():null)}
 <p class="soft">${d.i==null?(d.l?LEAVE[d.l]+' i dag. Dagen ger ingen minustid.':free(q)===1?'Dagen ger ingen minustid. Stämplad tid räknas som plustid.':d.s==null?'Ingen tid inlagd i dag.':'Arbetstid '+span(d)+'.'):on?`Sedan ${hm(d.i)}. ${left==null?'':left>0?`Slutar ${hm(d.e)}, ${dur(left)} kvar.`:`${dur(r.after)} efter sluttid ${hm(d.e)}.`}`:`${hm(d.i)}–${hm(d.o)}, rast ${dur(r.br)}${r.plus?', plustid '+dur(r.plus):''}.`}</p></section>
 <div class="tiles">${tile('Den här veckan',dur(w.tot),plan?`av ${dur(plan)} inlagda`:'Inga tider inlagda')}${tile('Den här månaden',dur(mt.tot),mt.leave?dur(mt.leave)+' ledighet':'Ingen ledighet')}${tile('Saldo i månaden',signed(mt.saldo),`${dur(mt.plus)} plus, ${dur(mt.minus)} minus`)}${tile('Saldo i år',signed(yt.saldo),`${dur(yt.left)} kvarvarande övertid`)}</div></div>
 ${todo.length?`<section class="card todo"><h2>Att fylla i</h2><div class="chips">${todo.slice(-8).map(x=>`<button data-a="${open(day(x))?'day':'ask'}" data-v="${x}">${cap(mname(x,{weekday:'short',day:'numeric',month:'short'}))}: ${open(day(x))?'sluttid':[db.days[x].bq?'rast':'',C(x).ask?'plustid':''].filter(Boolean).join(' och ')}</button>`).join('')}</div></section>`:''}
 <div class="row filter"><h2>${p.title}</h2><div class="chips">${[['week','Vecka'],['month','Månad'],['year','År']].map(([v,l])=>`<button data-a="per" data-v="${v}" aria-pressed="${per===v}">${l}</button>`).join('')}<button data-a="ref" data-v="-1" aria-label="Föregående period">‹</button><button data-a="ref" data-v="0">Nu</button><button data-a="ref" data-v="1" aria-label="Nästa period">›</button></div></div>
 ${any?`<section class="card settle" aria-label="Avräkning">${[['Schemalagd tid',dur(x.plan),x.open?dur(x.open)+' inte stämplat än':''],['Godkänd arbetstid',dur(x.tot),''],['Ledighet',dur(x.leave),Object.keys(x.types).map(t=>KIND[t]).join(', ')],['Saldo efter kvittning',signed(x.saldo),`${dur(x.plus)} plus, ${dur(x.minus)} minus`],['Kvarvarande övertid',dur(x.left),'']].map(([l,v,t])=>`<div><p class="soft">${l}</p><p class="num v">${v}</p><p class="soft"><small>${t}</small></p></div>`).join('')}</section>
 <section class="card"><div class="row"><h3>Räknad tid per ${per==='year'?'månad':'dag'}</h3><div class="legend"><span class="key work">Arbetstid</span><span class="key leave">Ledighet</span><span class="key plus">Plustid</span><span class="key plan">Schemalagt</span></div></div><div id="c1" class="chart"></div></section>
 <div class="two"><section class="card"><h3>Saldo efter kvittning</h3><div id="c2" class="chart"></div></section><section class="card"><div class="row"><h3>${per==='year'?'In och ut, snitt per månad':'In och ut per dag'}</h3><div class="legend"><span class="key work">Stämplat</span><span class="key plan">Schemalagt</span></div></div><div id="c3" class="chart"></div></section></div>
 <details class="card"><summary>Visa siffrorna som tabell</summary><div class="scroll"><table><thead><tr><th>${per==='year'?'Månad':'Dag'}</th>${per==='year'?'':'<th>Schema</th>'}<th>Schemalagd tid</th><th>In</th><th>Ut</th><th>Arbetstid</th><th>Plustid</th><th>Minustid</th><th>Ledighet</th><th>Saldo</th></tr></thead><tbody>${sl.filter(s=>s.n||s.plan||s.shift||s.kind||s.hol).map(s=>`<tr><td>${s.title}</td>${per==='year'?'':`<td>${s.shift}</td>`}<td>${s.plan?dur(s.plan):''}</td><td>${hm(s.from)}</td><td>${hm(s.to)}</td>${s.n?`<td>${dur(s.work)}</td><td>${dur(s.plus)}</td><td>${dur(s.minus)}</td>`:'<td></td><td></td><td></td>'}<td>${[s.kind||s.hol,s.leave?dur(s.leave):''].filter(Boolean).join(', ')}</td><td>${s.n||s.leave||s.kind?signed(s.plus-s.minus):''}</td></tr>`).join('')}</tbody></table></div></details>`:'<section class="card"><p class="soft">Inga tider i perioden. Graferna fylls på när du stämplar.</p></section>'}
 <section><div class="row" style="margin-bottom:14px"><h2>Kommande sju dagar</h2><div class="chips"><button data-a="leave" data-v="${t}">Lägg in ledighet</button><button data-a="week">Planera schemat</button></div></div><div class="next">${[...Array(7)].map((_,i)=>add(t,i+1)).map(x=>`<button data-a="day" data-v="${x}"><span class="soft">${cap(mname(x,{weekday:'short',day:'numeric',month:'short'}))}</span><b class="num ${day(x).s==null?'soft':''}">${span(day(x))}</b>${day(x).l?`<small class="soft">${LEAVE[day(x).l]}</small>`:''}${holTag(x,'')}</button>`).join('')}</div></section>`}
// Sekunderna går bara när tiden räknas
function clock(){const q=cur(),d=day(q),r=res(q),n=now(),go=running(q)&&!onBreak(d)&&C(q,d,n+1).tot>r.tot;
 return Math.floor(r.tot/60)+':'+pad(r.tot%60)+(running(q)?`<small>:${pad(go?new Date().getSeconds():0)}</small>`:'')}
// Allt växer fram när sidan laddas eller perioden byts. Ändras en siffra rör sig bara de staplar som ändrats, och kurvan om saldot är nytt.
let drawn=null,began=0;
function draw(){if(!$('#c1'))return;const sl=slots(period().days),title=period().title,same=drawn?.title===title,plus=String(sl.map(s=>s.plus-s.minus)),t=performance.now();
 if(!same)began=t;const full=t-began<1500,ago=full?t-began:0,prev=full?null:drawn.sl,animate=full||plus!==drawn.plus;drawn={title,sl,plus};const h=v=>v&&Math.abs(v)<60?v+' min':String(v/60).replace('.',',')+' h',yr=per==='year';
 stacked($('#c1'),{slots:sl,fmt:h,label:'Stapeldiagram över räknad tid. Siffrorna finns i tabellen nedanför.',height:260,prev,ago,tip:s=>[...(s.n?[['Arbetstid',dur(s.work),'work'],['Plustid',dur(s.plus),'plus'],['Totalt',dur(s.work+s.plus)]]:s.plan||s.kind?[]:[['Ingen tid','']]),...(s.leave||s.kind?[[s.kind||(yr?'Ledighet':'Helgdag'),dur(s.leave),'leave']]:[]),...(s.hol?[[s.hol,'']]:[]),...(s.plan?[['Schemalagt',dur(s.plan),'plan']]:[])]});
 line($('#c2'),{slots:sl,fmt:h,end:signed,animate,ago,label:'Linjediagram över saldot, plustid minus minustid.',tip:s=>s.value==null?[['Inte än','']]:[['Saldo hittills',signed(s.value),'plus'],[yr?'Under månaden':'Den här dagen',signed(s.plus-s.minus)]]});
 spans($('#c3'),{slots:sl,fmt:hm,prev,ago,label:'Diagram över in- och utstämpling.',tip:s=>[...(s.n?[[yr?'In, snitt':'In',hm(s.from)],[yr?'Ut, snitt':'Ut',hm(s.to)]]:s.s0==null?[['Ingen tid','']]:[]),...(s.s0==null?[]:[[yr?'Schema, snitt':'Schema',hm(s.s0)+'–'+hm(s.s1),'plan']])]})}
function render(){if(!db)return;$('nav').hidden=false;if(tab==='enkel'){last=today()+hm(now());$('#tip').hidden=true;$('#app').className='';return drawSimple()}const dt0=$('#app details')?.open;$('#tip').hidden=true;$('#app').className=tab==='oversikt'?'wide':'';$('#app').innerHTML={oversikt:vOversikt,idag:vIdag,vecka:vVecka,rapport:vRapport}[tab]();
 if(tab==='oversikt'){if(dt0&&$('#app details'))$('#app details').open=true;draw();live()}
 document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===tab));
 last=today()+hm(now())}

const fld=(id,l,v,ph='')=>`<label for="${id}">${l}<input id="${id}" inputmode="numeric" autocomplete="off" maxlength="5" placeholder="${ph}" value="${v??''}"></label>`;
const brow=(x,j)=>`<div class="f two">${fld('ra'+j,'Rast började',hm(x[0]))}${fld('rb'+j,'Rast slutade',hm(x[1]))}</div>`;
function show(h){$('#dlg').innerHTML=h;if(!$('#dlg').open)$('#dlg').showModal()}
const leaveField=(v,none)=>`<label for="l">Ledighet<select id="l"><option value="">${none}</option>${Object.entries(LEAVE).map(([k,n])=>`<option value="${k}" ${k===v?'selected':''}>${n}${k==='betald'?' (t.ex. begravning)':''}</option>`).join('')}</select></label>`;
function sheetLeave(q){form={t:'leave'};show(`<form><h2 id="dt">Lägg in ledighet</h2>${leaveField('betald','Ta bort ledighet')}
 <div class="f two"><label for="from">Från och med<input id="from" type="date" value="${q}"></label><label for="to">Till och med<input id="to" type="date" value="${q}"></label></div>
 <p id="pre" aria-live="polite"></p><div class="act"><button type="button" data-a="close">Avbryt</button><button class="main">Spara</button></div></form>`);pre()}
function readLeave(){const l=$('#l').value,a=$('#from').value,b=$('#to').value;
 const err=!a||!b?'Välj första och sista dagen.':b<a?'Sista dagen är före den första.':add(a,366)<b?'Välj högst ett år.':'',qs=err?[]:leaveDates(db.days,a,b,db.aftnar).filter(q=>l||day(q).l);
 const red=!err&&l&&a!==b?[...Array(366)].map((_,i)=>add(a,i)).filter(q=>q<=b&&free(q)===1).length:0;return{l,qs,err,red}}
// Frågan om plustid, samma före starttid (ce) och efter sluttid (c)
const plusAsk=(k,title,big=true)=>`<div style="display:grid;gap:${big?12:8}px">${big?`<h2>${title}</h2>`:`<p>${title}</p>`}<div class="act"><button type="button" data-a="${k}" data-v="plus" aria-pressed="${form[k]==='plus'}">Plustid</button><button type="button" data-a="${k}" data-v="nej" aria-pressed="${form[k]==='nej'}">Räknas inte</button></div></div>`;
const earlyTitle=(d,r)=>`${dur(r.ahead)} före starttid ${hm(d.s)}`,afterTitle=(d,r)=>`${dur(r.after)} efter sluttid ${hm(d.e)}`;
// Visas direkt vid instämpling före starttid
function askIn(q){const d=day(q),r=C(q);form={t:'in',q,ce:d.ce};show(`<form><div><h2 id="dt">Instämplad ${hm(d.i)}</h2><p class="soft" style="margin-top:4px">${long(q)}</p></div>
 ${plusAsk('ce',earlyTitle(d,r))}<p id="pre" aria-live="polite"></p><div class="act"><button type="button" data-a="close">Fyll i senare</button><button class="main">Spara</button></div></form>`);pre()}
function sheetDay(q){const d=day(q);form={t:'day',q,c:d.c,ce:d.ce};
 show(`<form><h2 id="dt">${long(q)}</h2>${db.tpl.length?`<div class="chips">${chips()}</div>`:''}
 <div class="f">${fld('s','Starttid',hm(d.s),'0700')}${fld('e','Sluttid',hm(d.e),'1600')}${fld('b','Rast, min',d.b??db.rast)}</div>${leaveField(d.l,'Ingen')}${holiday(q)?`<label for="h">${holName(q,{})}<select id="h">${[['','Som förvalt: '+({1:'ledig',.5:'halvdag',0:'vanlig dag'})[holidayPart(q,{},db.aftnar)]],['hel','Ledig, allt arbete är plustid'],['halv','Halvdag'],['vanlig','Vanlig arbetsdag']].map(([v,l])=>`<option value="${v}" ${v===(d.h||'')?'selected':''}>${l}</option>`).join('')}</select></label>`:''}
 ${q<=today()?`<div class="f two">${fld('i','Stämplade in',hm(d.i))}${fld('o','Stämplade ut',hm(d.o))}</div><div id="rs" style="display:grid;gap:10px">${(d.r||[]).map(brow).join('')}</div><button type="button" class="link" style="justify-self:start" data-a="addr">Lägg till stämplad rast</button>`:''}
 <div id="aft"></div><p id="pre" aria-live="polite" class="soft"></p>
 <button type="button" data-a="savetpl" class="link" style="justify-self:start">Spara tiden som ett av mina scheman</button>
 <div class="act"><button type="button" data-a="close">Avbryt</button><button class="main">Spara</button></div>
 ${db.days[q]?`<button type="button" class="link" data-a="off" data-v="${q}">Ta bort dagens tider</button>`:''}</form>`);pre()}
function read(){const g=id=>$('#'+id)?parse($('#'+id).value):null,d={s:g('s'),e:g('e'),i:g('i'),o:g('o'),b:+$('#b').value||0};if(form.c)d.c=form.c;if(form.ce)d.ce=form.ce;if($('#l').value)d.l=$('#l').value;if($('#h')?.value)d.h=$('#h').value;
 const rs=[...document.querySelectorAll('#rs .f')].map((_,j)=>[g('ra'+j),g('rb'+j)]).filter(x=>x[0]!=null||x[1]!=null);if(rs.length)d.r=rs;
 let err='';if([d.s,d.e,d.i,d.o,...rs.flat()].some(Number.isNaN))err='Skriv tiden som 0700 eller 07:00.';else if(!/^\s*\d*\s*$/.test($('#b').value))err='Rasten anges i minuter.';else if(d.e!=null&&d.s==null)err='Fyll i starttid också.';else if(d.o!=null&&d.i==null)err='Fyll i när du stämplade in.';else if(rs.length&&d.i==null)err='Fyll i när du stämplade in.';else if(rs.some((x,j)=>x[0]==null||(x[1]==null&&(d.o!=null||j<rs.length-1))))err='Fyll i både början och slut på rasten.';else if(d.o!=null&&calc(d).rs.some(x=>x[1]>calc(d).o))err='Rasten ligger utanför den stämplade tiden.';
 return{d,err}}
const press=()=>document.querySelectorAll('#dlg [data-a=c],#dlg [data-a=ce]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===form[b.dataset.a]));
function pre(){if(form?.t==='in'){const d=day(form.q),r=C(form.q),p=$('#pre');press();p.className='soft';p.textContent=form.ce==='plus'?`${dur(r.ahead)} läggs till som plustid.`:form.ce?`Tiden räknas från ${hm(d.s)}.`:'';return}
 if(form?.t==='end'){const{d,err}=readEnd(),r=err?{}:C(form.q,d),p=$('#pre'),tm=$('#ra0')?.value||$('#rb0')?.value;p.className=err?'hotx':'';p.textContent=err||`Rast ${dur(r.br)}. Räknad tid ${dur(r.tot)}.`;
  document.querySelectorAll('#bc button').forEach(b=>b.setAttribute('aria-pressed',!tm&&b.dataset.v===String(+$('#bm').value||0)));press();return}
 if(form?.t==='leave'){const{l,qs,err,red}=readLeave(),x=settle(qs.map(q=>calc(applyLeave(day(q),l)))),no=qs.filter(q=>day(q).s==null).length,p=$('#pre');p.className=err?'hotx':'soft';
  p.textContent=err||(!l?`Ledigheten tas bort från ${qs.length} ${qs.length===1?'dag':'dagar'}. Schemat ligger kvar.`:`${qs.length} ${qs.length===1?'dag':'dagar'}, ${dur(x.leave)} ledighet och ingen minustid.${no?` ${no} ${no===1?'dag':'dagar'} saknar arbetstid och räknas som 0 min.`:''}${red?` ${red} ${red===1?'helgdag':'helgdagar'} hoppas över.`:''}`);return}
 if(form?.t!=='day')return;const{d,err}=read(),r=err?{}:C(form.q,d),p=$('#pre');p.className=err?'hotx':'soft';
 $('#aft').innerHTML=(r.ahead?plusAsk('ce',earlyTitle(d,r),false):'')+(r.done&&r.after?plusAsk('c',afterTitle(d,r),false):'');
 p.textContent=err||(r.done?`Räknad tid: ${dur(r.tot)}.${r.plus?` Plustid: ${dur(r.plus)}.`:''}${r.minus?` Minustid: ${dur(r.minus)}.`:''}${d.l?` ${LEAVE[d.l]}: ${dur(r.leave)}.`:''}`:d.l||r.leave===r.plan&&r.leave?`${KIND[r.type]}: ${dur(r.leave)}. Ingen minustid.`:d.s!=null&&d.e!=null?'Passet är '+dur(Math.max(0,r.e-r.s-d.b))+' efter rast'+(cross(d)?' och slutar dagen efter.':'.'):'Du kan spara med bara starttid.')}
// Veckoplaneraren. form.rows håller utkast per vecka tills man sparar, form.orig det som gällde när veckan öppnades.
// Dagar utan pass visas som lediga om veckan är planerad. hard = markerad som ledig nu, så att snabbvalen inte fyller den.
const weekRows=w=>{const ds=[...Array(7)].map((_,i)=>day(add(w,i))),any=ds.some(d=>d.s!=null);return ds.map(d=>({s:hm(d.s),e:hm(d.e),b:d.s==null?'':String(d.b??db.rast),off:any&&d.s==null,hard:false}))};
const rowKey=x=>{const v=readShift(x,db.rast);return v.err?'fel':[v.s,v.e,v.b].join()};
const changedDays=w=>form.rows[w].map((x,i)=>rowKey(x)===rowKey(form.orig[w][i])?-1:i).filter(i=>i>=0);
const dirtyWeeks=()=>Object.keys(form.rows).filter(w=>changedDays(w).length).sort();
const weekDates=w=>{const a=dt(w),b=dt(add(w,6)),m=x=>mname(k(x),{month:'short'});return a.getDate()+(a.getMonth()===b.getMonth()?'':' '+m(a))+'–'+b.getDate()+' '+m(b)+' '+dt(add(w,3)).getFullYear()};
function sheetWeek(){form={t:'week',w:wk||monday(today()),rows:{},orig:{},sure:false};drawWeek()}
function drawWeek(msg=''){const w=form.w;form.orig[w]??=weekRows(w);form.rows[w]??=structuredClone(form.orig[w]);
 show(`<form class="plan"><div class="row"><button type="button" data-a="pw" data-v="-7" aria-label="Föregående vecka">‹</button><div style="text-align:center"><h2 id="dt">Vecka ${weekNo(w)}</h2><small class="soft">${weekDates(w)}</small></div><button type="button" data-a="pw" data-v="7" aria-label="Nästa vecka">›</button></div>
 <div class="chips"><button type="button" data-a="prev">Kopiera från föregående vecka</button><button type="button" data-a="mon">Fyll mån–fre med måndagens tider</button></div>
 ${db.tpl.length?`<div><p class="soft" style="margin-bottom:8px"><small>Fyll tomma dagar mån–fre med</small></p><div class="chips">${chips()}</div></div>`:''}
 <div class="wrows"><div class="wk soft" aria-hidden="true"><small>Dag</small><small>Start</small><small>Slut</small><small>Rast</small><small>Ledig</small></div>
 ${form.rows[w].map((x,i)=>{const q=add(w,i),n=D[dt(q).getDay()],f=(id,l,m)=>`<input id="${id}${i}" aria-label="${n} ${l}" inputmode="numeric" autocomplete="off" maxlength="${m}" value="${x[id]}">`;
  return`<div class="wk ${q===today()?'t':''}"><span><b>${n}</b><br><small class="${holiday(q)?.red?'hotx':'soft'}">${dt(q).getDate()}/${dt(q).getMonth()+1}</small></span>${f('s','starttid',5)}${f('e','sluttid',5)}${f('b','rast i minuter',4)}<label class="off"><input type="checkbox" id="l${i}" aria-label="${n} ledig dag"></label></div>`}).join('')}</div>
 ${[...Array(7)].map((_,i)=>add(w,i)).filter(holiday).map(q=>`<p><small class="${holiday(q).red?'hotx':'soft'}">${dt(q).getDate()}/${dt(q).getMonth()+1} ${holName(q)}</small></p>`).join('')}
 <div class="foot"><p id="pre" aria-live="polite"></p><div class="act"><button type="button" data-a="close">Avbryt</button><button class="main" id="wsave">Spara</button></div></div></form>`);paintWeek(msg)}
// Skriver utkastet till fälten och räknar om summan. skip = fältet man skriver i.
function paintWeek(msg='',skip){const rows=form.rows[form.w];let n=0,sum=0,err='';
 rows.forEach((x,i)=>{for(const f of['s','e','b']){const el=$('#'+f+i);if(el!==skip)el.value=x[f]}$('#l'+i).checked=x.off;
  const v=readShift(x,db.rast);for(const f of['s','e','b'])$('#'+f+i).toggleAttribute('aria-invalid',!!v.err&&!skip);
  if(v.err)err||=D[(i+1)%7]+': '+v.err;else if(v.s!=null){n++;sum+=plan(v)}});
 const p=$('#pre'),dw=dirtyWeeks();p.className=msg||(err&&!skip)?'hotx':'soft';p.textContent=msg||(err&&!skip?err:`${n} pass, ${dur(sum)} efter rast.`);
 $('#wsave').textContent=dw.length>1?`Spara ${dw.length} veckor`:'Spara vecka '+weekNo(dw[0]||form.w);return err}
function typeWeek(el){const i=+el.id.slice(1),x=form.rows[form.w][i];form.sure=false;
 if(el.type==='checkbox'){Object.assign(x,el.checked?{s:'',e:'',b:'',off:true,hard:true}:{off:false,hard:false});paintWeek();if(!el.checked)$('#s'+i).focus();return}
 x[el.id[0]]=el.value;x.off=x.hard=false;paintWeek('',el)}
// Snabbvalen hoppar över dagar som redan är stämplade, så att historiken inte ändras av misstag
const stamped=i=>day(add(form.w,i)).i!=null;
function bulk(pick,none){let n=0,held=0;form.sure=false;form.rows[form.w].forEach((x,i)=>{const y=pick(x,i);if(!y)return;if(stamped(i)){held++;return}Object.assign(x,y);n++});
 paintWeek(n?'':held?'Dagarna är redan stämplade. Ändra dem en och en.':none)}
function saveWeeks(){const err=paintWeek();if(err)return;const list=dirtyWeeks().flatMap(w=>changedDays(w).map(i=>[add(w,i),readShift(form.rows[w][i],db.rast)])),n=dirtyWeeks().length;
 if(tab==='vecka')wk=form.w;close();if(!list.length){render();return toast('Inget var ändrat.')}
 change(n>1?n+' veckor är sparade.':'Veckan är sparad.',()=>list.forEach(([q,v])=>put(q,applyShift(day(q),v))))}
function ask(q){const d=day(q),r=calc(d),st=d.r?.length;form={t:'end',q,c:d.c,ce:d.ce};show(`<form><div><h2 id="dt">${hm(d.i)}–${hm(d.o)}</h2><p class="soft" style="margin-top:4px">${long(q)}</p></div>
 ${st?`<p>Rast ${d.r.map(x=>hm(x[0])+'–'+hm(x[1])).join(', ')}</p>`:`<div style="display:grid;gap:12px"><h2>Hur lång rast hade du?</h2><div class="chips" id="bc">${[0,30,45,60].map(m=>`<button type="button" data-a="bm" data-v="${m}">${m?m+' min':'Ingen'}</button>`).join('')}</div>
 <div class="f">${fld('bm','Minuter',d.b??db.rast)}${fld('ra0','Eller från','','1200')}${fld('rb0','Till','','1230')}</div></div>`}
 ${r.ahead?plusAsk('ce',earlyTitle(d,r)):''}${r.after?plusAsk('c',afterTitle(d,r)):''}
 <p id="pre" aria-live="polite"></p><div class="act"><button type="button" data-a="close">Fyll i senare</button><button class="main">Spara</button></div></form>`);pre()}
function readEnd(){const d={...day(form.q),c:form.c,ce:form.ce};let err='';delete d.bq;if($('#bm')){const a=parse($('#ra0').value),b=parse($('#rb0').value),m=$('#bm').value.trim();
  if(Number.isNaN(a)||Number.isNaN(b))err='Skriv tiden som 1200 eller 12:00.';else if((a==null)!==(b==null))err='Fyll i både från och till.';else if(!/^\d*$/.test(m))err='Rasten anges i minuter.';
  else if(a!=null){d.r=[[a,b]];const r=calc(d);if(r.rs[0][1]>r.o)err='Rasten ligger utanför den stämplade tiden.'}else{d.b=+m||0;const r=calc(d);if(d.b>r.o-r.i)err='Rasten är längre än passet.'}}
 return{d,err}}
const close=()=>{form=null;$('#dlg').close()};
// Osparade veckor kastas först när man bekräftat genom att avbryta igen
const mayClose=()=>{if(form?.t!=='week'||form.sure||!dirtyWeeks().length)return true;form.sure=true;paintWeek('Du har osparade tider. Avbryt en gång till för att kasta dem.');return false};
const A={
 tab(v){tab=v;drawn=null;wk=mo=null;render();scrollTo(0,0)},
 async enkel(){tab='enkel';store.set('enkel',true);look();$('#toast').hidden=true;if(!db){if($('#login'))login();return}await render();if(tab==='enkel')simple.fokus();scrollTo(0,0)},
 vanlig(){store.set('enkel',false);if(location.hash==='#enkel')history.replaceState(null,'',location.pathname);home();if(db)render();else if($('#login'))login();scrollTo(0,0)},
 per(v){per=v;render()},ref(v){if(v==='0')ref=today();else if(per==='week')ref=add(ref,7*v);else{const d=dt(ref.slice(0,7)+'-01');d.setMonth(d.getMonth()+(per==='year'?12:1)*v);ref=k(d)}render()},
 wk(v){wk=add(wk,+v);render()},mo(v){const d=dt(mo+'-01');d.setMonth(d.getMonth()+ +v);mo=k(d).slice(0,7);render()},
 day:sheetDay,week:sheetWeek,leave:sheetLeave,ask,close(){if(mayClose())close()},
 undo(){if(undo){const old=db;db=JSON.parse(undo);undo=null;save(old);render();$('#toast').hidden=true}},
 quick(v,b){const t=db.tpl[v],q=b.dataset.d;change(`${hm(t[0])}–${hm(t[1])} är inlagt.`,()=>put(q,{...day(q),s:t[0],e:t[1],b:t[2]}))},
 addr(){const n=document.querySelectorAll('#rs .f').length;$('#rs').insertAdjacentHTML('beforeend',brow([null,null],n));$('#ra'+n).focus()},
 brk(){const q=cur(),d={...day(q)},n=now(),rs=(d.r||[]).map(x=>[...x]),on=onBreak(d),l=on?rs.at(-1)[0]:rs.at(-1)?.[1]??d.i;
  if(n<l&&!cross(d))return toast('Klockan är före senaste stämplingen '+hm(l)+'.');
  if(on)rs.at(-1)[1]=n;else rs.push([n,null]);d.r=rs;change((on?'Rasten är slut ':'Rast från ')+hm(n)+'.',()=>put(q,d))},
 stamp(){const q=cur(),d={...day(q)},n=now();
  if(!open(d)){change('Instämplad '+hm(n)+(d.s!=null&&calc({...d,i:n}).i<d.s?'. Räknas från '+hm(d.s)+'.':'.'),()=>put(q,{...d,i:n,ce:undefined}));if(C(q).askEarly)askIn(q);return}
  const l=Math.max(d.i,...(d.r||[]).flat());if(n<l&&!cross(d))return toast('Klockan är före senaste stämplingen '+hm(l)+'.');
  if(onBreak(d))d.r=d.r.map(x=>[x[0],x[1]??n]);
  change('Utstämplad '+hm(n)+'.',()=>put(q,{...d,o:n,c:undefined,bq:!d.r?.length||undefined}));if(day(q).bq||calc(day(q)).after||C(q).askEarly)ask(q)},
 bm(v){$('#bm').value=v;$('#ra0').value=$('#rb0').value='';pre()},
 c(v){form.c=v;pre()},ce(v){form.ce=v;pre()},askin:askIn,
 tpl(v){const t=db.tpl[v];if(form.t==='day'){$('#s').value=hm(t[0]);$('#e').value=hm(t[1]);$('#b').value=t[2];pre()}
  else bulk((x,i)=>i<5&&!x.hard&&!x.s.trim()&&!x.e.trim()&&{s:hm(t[0]),e:hm(t[1]),b:String(t[2]),off:false},'Det finns inga tomma dagar mån–fre.')},
 pw(v){if(paintWeek())return;form.sure=false;form.w=add(form.w,+v);drawWeek();$(`[data-a=pw][data-v="${v}"]`).focus()},
 prev(){const w=add(form.w,-7),src=form.rows[w]||weekRows(w);if(src.every(x=>!x.s.trim()))return paintWeek('Föregående vecka har inga pass.');bulk((x,i)=>({...src[i],off:!src[i].s.trim(),hard:false}))},
 mon(){const m=form.rows[form.w][0],v=readShift(m,db.rast);if(v.err||v.s==null)return paintWeek(v.err?'Mån: '+v.err:'Fyll i måndagens tider först.');bulk((x,i)=>i>0&&i<5&&!x.hard&&{s:hm(v.s),e:hm(v.e),b:String(v.b),off:false},'Alla dagar är markerade som lediga.')},
 savetpl(){const{d,err}=read();if(err||d.s==null||d.e==null){$('#pre').className='hotx';$('#pre').textContent=err||'Fyll i start och slut först.';return}
  if(!db.tpl.some(t=>t[0]===d.s&&t[1]===d.e)){const old=structuredClone(db);db.tpl.push([d.s,d.e,d.b]);db.tpl.sort((a,b)=>a[0]-b[0]);save(old);render()}$('#pre').className='soft';$('#pre').textContent=`${hm(d.s)}–${hm(d.e)} finns bland dina scheman.`},
 rmtpl(v){change('Schemat är borttaget.',()=>db.tpl.splice(v,1))},off(v){close();change('Dagens tider är borttagna.',()=>delete db.days[v])},
 async eves(v){let ok;try{const x=await api('PUT','settings',{aftnar:v});if(x.status===401)return login();ok=x.ok}catch{}
  if(!ok)return toast('Inställningen kunde inte sparas. Försök igen när du har kontakt med servern.');db.aftnar=v;store.set('data',db);render();toast('Inställningen är sparad.')},
 async copy(){try{await navigator.clipboard.writeText(table('\t'));toast('Rapporten är kopierad. Klistra in den i Excel.')}catch{toast('Kopiering kräver https. Ladda ner filen i stället.')}},
 file(){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+table(';')],{type:'text/csv;charset=utf-8'}));a.download='klockrent-'+mo+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)},
 async logout(){await flush();if(waiting())return toast('Vänta med att logga ut. Allt är inte skickat till servern än.');try{await api('POST','logout',{})}catch{return toast('Ingen kontakt med servern.')}localStorage.removeItem('klockrent.data');login()}};
const table=sep=>exportTable(db.days,mo,today(),sep,db.aftnar);
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(b)A[b.dataset.a](b.dataset.v,b)});
$('#dlg').addEventListener('cancel',e=>{if(!mayClose())e.preventDefault()});
$('#dlg').addEventListener('input',e=>{if(form?.t==='week')return typeWeek(e.target);if(form?.t==='end'){if(e.target.id==='bm')$('#ra0').value=$('#rb0').value='';else $('#bm').value=''}pre()});
$('#dlg').addEventListener('close',()=>form=null);
$('#dlg').addEventListener('focusout',e=>{if(!form||!e.target.matches('input')||e.target.type==='checkbox')return;const m=e.target.id[0]==='b'?null:parse(e.target.value);if(m!=null&&!Number.isNaN(m))e.target.value=hm(m);if(form.t==='week'){form.rows[form.w][+e.target.id.slice(1)][e.target.id[0]]=e.target.value;if(!form.sure&&!e.relatedTarget?.closest('.wk'))paintWeek()}});
$('#dlg').addEventListener('submit',e=>{e.preventDefault();if(form.t==='end'){const{d,err}=readEnd(),q=form.q;if(err)return pre();const r=calc(d),miss=r.askEarly?'före':r.after&&!d.c?'efter':'';if(miss){$('#pre').className='hotx';$('#pre').textContent=`Välj om tiden ${miss} schemat är plustid.`;return}close();return change('Sparat.',()=>put(q,d))}
 if(form.t==='day'){const{d,err}=read(),q=form.q;if(err)return pre();const r=calc(d);if(!r.after)delete d.c;if(!r.ahead)delete d.ce;close();change('Sparat.',()=>put(q,d))}
 else if(form.t==='in'){const q=form.q,ce=form.ce;if(!ce){$('#pre').className='hotx';$('#pre').textContent='Välj om tiden före schemat är plustid.';return}close();change('Sparat.',()=>put(q,{...day(q),ce}))}
 else if(form.t==='leave'){const{l,qs,err}=readLeave();if(err)return pre();close();if(!qs.length)return toast('Det fanns ingen ledighet att ta bort.');change(l?`${LEAVE[l]} är inlagd.`:'Ledigheten är borttagen.',()=>qs.forEach(q=>put(q,applyLeave(day(q),l))))}
 else if(form.t==='week')saveWeeks()});
$('#app').addEventListener('submit',e=>{e.preventDefault();if(e.target.id==='login')doLogin()});
setInterval(()=>{if(db&&last!==today()+hm(now()))render();if(waiting()&&db)flush()},5000);
setInterval(()=>{if(db&&$('#clock'))$('#clock').innerHTML=clock()},1000);
let rt;addEventListener('resize',()=>{clearTimeout(rt);rt=setTimeout(draw,100)});
// Smalnar fönstret av byts översikten mot Idag, och tillbaka när det blir brett igen
let moved=false;wide.addEventListener('change',()=>{if(!wide.matches&&tab==='oversikt'){tab='idag';moved=true}else if(wide.matches&&moved){moved=false;if(tab==='idag')tab='oversikt'}else return;if(db)render()});
document.addEventListener('visibilitychange',()=>{if(document.hidden)hush();else if(db)load()});
addEventListener('online',()=>db&&flush());
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
addEventListener('hashchange',()=>{if(location.hash==='#enkel'&&tab!=='enkel')A.enkel()});
if(location.hash==='#enkel')store.set('enkel',true);if(store.get('enkel',false)){tab='enkel';look()}
db=store.get('data',null);render();load().then(()=>{if(!db&&$('nav').hidden&&!$('#login'))$('#app').innerHTML='<h1>Klockrent</h1><p>Ingen kontakt med servern. Kontrollera nätet och ladda om sidan.</p>'});
