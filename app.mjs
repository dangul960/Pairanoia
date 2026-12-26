import {layouts,remaining,threshold} from './layouts.mjs'
import api from './config.mjs'
import {topics} from './words.mjs'
const $=q=>document.querySelector(q),main=$('main'),dialog=$('dialog'),invite=location.hash.slice(1).toUpperCase()
let code=invite||localStorage.pairanoiaRoom||'',key=localStorage['pairanoia-'+code],s,busy=null,offline=false,join=!!invite,reveal=false,partner,groups=[],pending=[],timer,settings={},delta=0
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const btn=(a,t,c='',disabled=false)=>`<button data-a="${a}" class="${c}" ${disabled?'disabled':''}>${t}</button>`
const pop=html=>{$('article').innerHTML=html;dialog.showModal()}
$('#dismiss').onclick=()=>dialog.close()
function notice(t){clearTimeout(timer);$('output').textContent=t;timer=setTimeout(()=>$('output').textContent='',3800)}
function home(){
 main.innerHTML=`<div class="home enter"><img class="logo" src="eyes.svg" alt=""><h1>Pairanoia</h1><p>Find your partner. Trust no one.</p>
 <label>Display name<input id="name" maxlength="18" placeholder="Your name" autocomplete="nickname" value="${esc(localStorage.pairanoiaName)}"></label>
 ${join?`<label>Lobby code<input id="code" maxlength="7" placeholder="7 characters" autocapitalize="characters" value="${esc(code)}"></label>${btn('join','Join Lobby','primary')+btn('back','Back')}`:btn('create','Create Lobby','primary')+btn('show','Join Lobby')}
 ${btn('rules','How to play','ghost')}</div>`
}
const player=id=>s.players.find(p=>p.id===id),name=id=>esc(player(id)?.name||'—'),names=g=>g.map(name).join(' + ')
function leave(){
 busy?.controller.abort();busy=null
 delete localStorage.pairanoiaRoom;code='';s=key=null;join=false;history.replaceState(null,'',location.pathname);dialog.close();home()
}
function reset(){partner=undefined;pending=[];groups=[];reveal=false}
async function send(op,data={}){
 if(!api){home();notice('Multiplayer server pending deployment.');return}
 if(busy){
  if(op==='sync')return
  if(busy.op!=='sync'){notice('Saving your last action…');return}
  busy.controller.abort()
 }
 const task={op,controller:new AbortController()}
 busy=task
 const timeout=setTimeout(()=>task.controller.abort(),12000)
 let action=main.querySelector('[data-a="'+op+'"]')
 if(action){action.disabled=true;action.setAttribute('aria-busy','true')}
 try{
  let res=await fetch(api,{method:'POST',body:JSON.stringify({v:2,key,code,op,rev:s?.rev,...data}),signal:task.controller.signal})
  let next=await res.json()
  if(busy!==task)return
  if(next.closed||next.error==='Session unavailable'){leave();notice('Session closed or expired.');return}
  if(next.error?.startsWith('Older room'))leave()
  if(next.error){notice(next.error);if(!s)home();return}
  if(!s||s.phase!==next.phase||s.round!==next.round){reset();dialog.close();scrollTo(0,0)}
  code=next.code;localStorage.pairanoiaRoom=code;localStorage['pairanoia-'+code]=key
  if(location.hash!=='#'+code)history.replaceState(null,'',location.pathname+'#'+code)
  delta=next.now-Date.now()
  if(offline)reveal=false
  let redraw=offline||!s||next.rev!==s.rev||JSON.stringify(next.players)!==JSON.stringify(s.players)
  s=next;offline=false
  if(redraw)render()
 }catch(e){if(busy!==task)return;offline=true;reveal=false;if(s)render();else home();notice('Connection lost. Check your network.')}
 finally{clearTimeout(timeout);if(busy===task)busy=null;if(action){action.disabled=false;action.removeAttribute('aria-busy')}}
}
function roster(stats=false){
 return s.players.slice().sort((a,b)=>b.points-a.points).map(p=>{
 let status=[p.id===s.me?'You':'',p.id===s.host?'Host':'',!p.online?'Away':'',s.phase==='Voting'&&p.submitted?'✓ Locked':'',['Discussion','Voting'].includes(s.phase)&&!s.ids.includes(p.id)?'Waiting':''].filter(Boolean).join(' · ')
 return `<div class="person"><span class="avatar">${esc(Array.from(p.name)[0].toUpperCase())}</span><b>${name(p.id)}<small>${status}</small></b><strong>${p.points} pt</strong>${!stats&&s.phase==='Lobby'&&s.host===s.me&&p.id!==s.me?btn('remove:'+p.id,'Remove','ghost'):''}</div>`+(stats?`<details><summary>${p.played} rounds · ${p.right}/${p.played} correct</summary>Correct guesses ${p.hits} · Invalid guesses ${p.voided} · Times exposed ${p.exposed} · Solo wins ${p.soloWins}/${p.solo}<p>${p.history.map(h=>esc(h.word)+' / '+esc(h.partner)).join('<br>')}</p></details>`:'')
 }).join('')
}
const select=(id,label,values,current)=>`<label>${label}<select id="${id}">${values.map(v=>`<option ${v==current?'selected':''}>${v}</option>`).join('')}</select></label>`
function lobby(host){
 let count=s.players.filter(p=>p.online).length
 let modes=count===3||count===4?['Random',...layouts(count)]:[]
 let preset=modes.includes(settings.mode)?settings.mode:'Random'
 let end=s.limit&&s.round>=s.limit
 return `<div class="card center"><div class="eyebrow">Lobby code</div><div class="code">${code}</div><div class="row">${btn('copy','Copy invite')+btn('qr','QR code')}</div></div>
 <div class="line"><h3>Players · ${s.players.length}</h3><small>Points</small></div>${roster()}
 ${host?end?btn('reset','New match','primary'):`<div class="card">${modes.length?select('mode','Team sizes · '+count+' players',modes,preset)+'<small>Random keeps the draw secret. Fixed sizes are public.</small>':''}
 ${select('topic','Topic or pack',['Random','Custom','Wild','Food','Travel',...Object.keys(topics).sort()],settings.topic)}
 <label id="customLabel" ${settings.topic==='Custom'?'':'style="display:none"'}>Words separated by commas<textarea id="custom" maxlength="1500">${esc(settings.custom)}</textarea></label>
 ${select('difficulty','Difficulty',['Easy','Standard','Challenging'],settings.difficulty||'Standard')}
 <div class="row">${select('seconds','Hint timer',['Off',60,120,180],settings.seconds)+select('limit','Rounds',s.round?[s.limit||'Unlimited']:['Unlimited',3,5,10],s.round?s.limit||'Unlimited':settings.limit||5)}</div>
 ${btn('start','Start round '+(s.round+1),'primary',s.players.filter(p=>p.online).length<3)}<small>At least 3 connected players. Away players sit out.</small></div>`:'<p class="center">Waiting for the host to start.</p>'}`
}
function ballot(){
 let others=s.ids.filter(id=>id!==s.me),n=s.ids.length
 let allowed=(size,list=[])=>remaining(n,s.mode,size,list)
 if(partner===undefined)return `<h2>Who’s your partner?</h2><p>Step 1 of 2 · Choose privately.</p>
 <div class="grid">${allowed(2).valid?others.map(id=>btn('pick:'+id,name(id))).join(''):''}</div>
 ${allowed(1).valid?btn('pick:'+s.me,'I have no partner'):''}${btn('abstain','Abstain (−2)','ghost')}`
 let used=groups.flat(),available=others.filter(id=>id!==partner&&!used.includes(id)&&!pending.includes(id))
 let {left,pair,solo}=allowed(partner===s.me?1:2,groups)
 let instruction=pair?(solo?'Select one name for a solo or two for a pair.':'Select two names to make a pair.'):'Tap a name to mark that player solo.'
 return `<h2>Spot the others</h2><div class="line">Your pick · ${partner===s.me?'Solo':name(partner)}${btn('change','Change','ghost')}</div>
 <p>Step 2 of 2 · ${s.mode==='Random'&&left?'Up to ':''}${left} ${left===1?'slot':'slots'} left · ${available.length} available</p>
 ${groups.map((g,i)=>`<div class="slot line">${names(g)}${g.length===1?' (solo)':''}${btn('undo:'+i,'Undo','ghost')}</div>`).join('')}
 ${left?'<p>'+instruction+'</p>':''}
 <div class="grid">${others.map(id=>btn('add:'+id,name(id)+(used.includes(id)||id===partner?' ✓':''),pending.includes(id)?'selected':'',!left||used.includes(id)||id===partner)).join('')}</div>
 ${pending.length&&solo?btn('solo','Mark '+name(pending[0])+' solo'):''}
 ${btn('submit','Lock ballot','primary',pending.length>0)}<small>Opposing guesses are optional. Locking is final.</small>`
}
const signed=x=>x>0?'+'+x:String(x)
function results(host){
 let r=s.result,end=s.limit&&s.round>=s.limit
 let entrants=s.players.filter(p=>p.played),top=Math.max(...entrants.map(p=>p.points))
 let leaders=entrants.filter(p=>p.points===top).map(p=>p.id)
 let mine=r.points[s.me]
 let title=end?(leaders.length>1?'Tie · ':'Winner · ')+names(leaders):mine===undefined?'Round results':signed(mine)+' points for you'
 return `<div class="center"><div class="eyebrow">${end?'Match complete':'Round '+s.round}</div><h2>${title}</h2><small>Teams · ${r.teams.map(t=>t.ids.length).join(' + ')}</small>${btn('skip','Skip reveal','ghost')}</div>`+
 r.teams.map((t,i)=>`<div class="card reveal ${r.points[t.ids[0]]===2?'win':''}" style="--delay:${i*.38}s"><div class="eyebrow">${esc(t.word)}</div><h3>${names(t.ids)}${t.ids.length===1?' · Solo':''}</h3>
 ${t.ids.map(id=>{let v=r.votes[id],ok=t.correct.includes(id),delta=r.points[id]
 let why=delta===-2?'Missed pick':delta===-1?'Exposed':delta===0?'Partner missed':'Hidden'
 return `<div class="line"><b>${name(id)} · ${why}</b><strong>${signed(delta)}</strong></div><p>${ok?'✓':'✕'} ${!v?'No ballot':!v.partner?'Abstained':v.partner===id?'Picked solo':'Picked '+name(v.partner)}<br><small>${v?.groups.length?(ok?'Guesses':'Invalidated')+' · '+v.groups.map(names).join(' / '):''}</small></p>`}).join('')}
 <b>${t.exposed?'Exposed by '+t.by.map(name).join(', '):t.by.length?'Still hidden · Only '+t.by.map(name).join(', ')+' guessed correctly':'No valid guesses against this team'}</b></div>`).join('')+
 '<h3>Leaderboard</h3>'+roster(true)+btn('share','Share scores')+(host?btn(end?'reset':'next',end?'New match':'Back to lobby','primary'):'')
}
function render(){
 let host=s.host===s.me,active=['Discussion','Voting'].includes(s.phase),playing=s.ids.includes(s.me)
 let body=s.phase==='Lobby'?lobby(host):s.phase==='Results'?results(host):`
 <div class="center"><div class="eyebrow">Round ${s.round+1} · ${s.phase}</div><h2>${esc(s.topic)}</h2><small>${s.ids.length<=4?(s.mode==='Random'?'Secret team sizes':'Teams · '+s.mode)+' · ':''}${threshold(s.ids.length)===2?'Two valid voters':'One valid voter'} to expose a team</small></div>
 ${!playing?'<p>You’ll play next round.</p>':s.phase==='Discussion'?`
 <button class="secret" data-a="reveal">${reveal?'<small>Your word</small><strong>'+esc(s.word)+'</strong><small>Tap to hide</small>':'<img src="eyes.svg" alt=""><small>Tap to reveal your word</small>'}</button>
 <p class="center">Trade hints out loud. Keep your word and your suspicions to yourself. <b id="clock"></b></p>`:player(s.me).submitted?'<h2>Ballot locked</h2><p>Waiting for the others.</p>':ballot()}
 ${host?(s.phase==='Discussion'?btn('open','Begin voting','primary'):btn('finish','Close voting')):''}
 <div class="card"><h3>${s.phase==='Voting'?s.players.filter(p=>p.submitted).length+' / '+s.ids.length+' locked':'At the table'}</h3>${roster()}</div>`
 main.innerHTML=`<header><img src="eyes.svg" alt="Pairanoia"><small class="${offline?'':'good'}">${offline?'Reconnecting…':'● Live · '+code}</small>${btn('rules','Rules','ghost')}${btn('menu','Room','ghost')}</header>${body}${host&&active?btn('cancel','Cancel round','danger'):''}`
}
main.oninput=e=>{
 let id=e.target.id
 if(id==='name')localStorage.pairanoiaName=e.target.value
 if(id==='code')code=e.target.value.toUpperCase().trim()
 if(['mode','topic','custom','difficulty','seconds','limit'].includes(id))settings[id]=e.target.value
 if(id==='topic')$('#customLabel').style.display=settings.topic==='Custom'?'':'none'
}
document.addEventListener('click',async e=>{
 let a=e.target.closest('[data-a]')?.dataset.a
 if(!a)return
 let [op,id]=a.split(':')
 switch(op){
 case 'rules':return pop('<h2>How to play</h2><p>Pairs share a word. Each solo has a unique word. With 3–4 players, the host can choose team sizes or draw them secretly. Larger groups have one solo if odd.</p><p>Give hints aloud without saying the word, announcing a pair or coordinating guesses. Pick your partner or claim solo, then guess other teams without reusing players.</p><h3>One score per round</h3><p><b>+2</b> · Both correct and hidden, or a correct hidden solo<br><b>0</b> · You were right and hidden, but your partner missed<br><b>−1</b> · You were right but exposed<br><b>−2</b> · Wrong, abstained or missing</p><p>Only correct personal picks validate opposing guesses. Exact matches expose a team with one voter at 3–5 players or two distinct voters at 6+. Exposure never cancels a valid guess.</p><p>Highest total wins. Tied leaders share the win.</p>')
 case 'show':join=true;home();return
 case 'back':if(busy)return;code='';join=false;home();return
 case 'join':case 'create':
  if(busy)return
  if(!$('#name').value.trim())return notice('Enter your name')
  key=(op==='join'&&localStorage['pairanoia-'+code])||crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-','')
  return send(op,{name:$('#name').value})
 case 'copy':case 'share':{
  let text=op==='copy'?location.href:'Pairanoia · '+s.round+' rounds\n'+s.players.slice().sort((a,b)=>b.points-a.points).map(p=>p.name+' · '+p.points).join('\n')
  try{await navigator.clipboard.writeText(text);notice('Copied')}catch{prompt('Copy',text)}return}
 case 'qr':pop('<h2>Scan to join</h2><canvas></canvas>');return window.qr.toCanvas($('canvas'),location.href,{width:254})
 case 'menu':return pop('<h2>Room</h2>'+roster(true)+(s.me===s.host?(!s.ids.length?btn('reset','Reset match'):'')+btn('close','Close lobby','danger'):'')+btn('leave','Leave room'))
 case 'leave':return leave()
 case 'start':return send(op,{mode:$('#mode')?.value,roster:s.players.filter(p=>p.online).length,topic:$('#topic').value,difficulty:$('#difficulty').value,seconds:+$('#seconds').value||0,limit:+$('#limit').value||0,custom:$('#custom').value})
 case 'reveal':if(offline)return notice('Reconnect to reveal');reveal=!reveal;break
 case 'pick':partner=id;break
 case 'change':reset();break
 case 'add':if(!remaining(s.ids.length,s.mode,partner===s.me?1:2,groups).pair)groups.push([id]);else if(pending.includes(id))pending=[];else if(pending.length){groups.push([...pending,id]);pending=[]}else pending=[id];break
 case 'solo':groups.push(pending);pending=[];break
 case 'undo':groups.splice(+id,1);break
 case 'abstain':if(confirm('Abstain for −2 points?'))send('vote',{partner:null,groups:[]});return
 case 'submit':if(confirm('Lock this ballot permanently?'))send('vote',{partner,groups});return
 case 'skip':document.getAnimations().forEach(a=>a.finish());return
 case 'remove':case 'close':case 'reset':case 'cancel':case 'finish':
  if(!confirm(({remove:'Remove this player and their score?',close:'Close the lobby for everyone?',reset:'Clear scores and statistics for a new match?',cancel:'Discard this round without scoring?',finish:'Close now? Missing ballots score −2.'})[op]))return
  dialog.close();return send(op,{id})
 default:return send(op)
 }
 render()
})
function hide(){if(reveal){reveal=false;render()}}
window.addEventListener('blur',hide)
document.addEventListener('visibilitychange',()=>{hide();if(!document.hidden&&s)send('sync')})
setInterval(()=>{if(s&&!document.hidden)send('sync')},3000)
setInterval(()=>{if(s?.until&&$('#clock'))$('#clock').textContent=Math.max(0,Math.ceil((s.until-Date.now()-delta)/1000))+'s'},300)
if(code&&key){main.textContent='Reconnecting…';send('sync')}else home()
