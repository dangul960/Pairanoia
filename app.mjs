import {layouts,remaining,threshold} from './layouts.mjs'
import api from './config.mjs'
import {topics} from './words.mjs'
const $=q=>document.querySelector(q),main=$('main'),dialog=$('dialog'),invite=location.hash.slice(1).toUpperCase()
let code=invite||localStorage.pairanoiaRoom||'',key=localStorage['pairanoia-'+code],s,busy=null,offline=false,join=!!invite,reveal=false,partner,groups=[],pending=[],timer,settings={},delta=0
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const btn=(a,t,c='',disabled=false)=>`<button data-a="${a}" class="${c}" ${disabled?'disabled':''}>${t}</button>`
const pop=html=>{
 const content=$('article')
 content.innerHTML=html
 content.tabIndex=-1
 content.autofocus=true
 dialog.setAttribute('aria-label',content.querySelector('h2').textContent)
 dialog.showModal()
 content.focus({preventScroll:true})
 dialog.scrollTop=0
}
$('#dismiss').setAttribute('aria-label','Close')
$('#dismiss').textContent='×'
dialog.addEventListener('click',e=>{
 if(e.target!==dialog)return
 const r=dialog.getBoundingClientRect()
 if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()
})
$('#dismiss').onclick=()=>dialog.close()
function notice(t){clearTimeout(timer);$('output').textContent=t;timer=setTimeout(()=>$('output').textContent='',3800)}
function home(){
 main.className='';lastScreen=''
 main.innerHTML=`<div class="home enter"><img class="logo" src="eyes.svg" alt=""><h1>Pairanoia</h1><p>Find your partner. Trust no one.</p>
 <label>Display name<input id="name" maxlength="18" placeholder="Your name" autocomplete="nickname" value="${esc(localStorage.pairanoiaName)}"></label>
 ${join?`<label>Lobby code<input id="code" maxlength="7" placeholder="7 characters" autocapitalize="characters" value="${esc(code)}"></label>${btn('join','Join Lobby','primary')+btn('back','Back')}`:btn('create','Create Lobby','primary')+btn('show','Join Lobby')}
 ${btn('rules','How to play','ghost')}</div>`
}
const player=id=>s.players.find(p=>p.id===id),name=id=>esc(player(id)?.name||'—'),names=g=>g.map(name).join(' + ')
const draftID=()=>s?.dealId?'pairanoia-draft-'+s.code+'-'+s.me:null
function saveDraft(){
 const id=draftID()
 if(id)try{localStorage.setItem(id,JSON.stringify({deal:s.dealId,partner,groups,pending}))}catch{}
}
function restoreDraft(){
 const id=draftID()
 if(!id)return
 try{
  if(s.phase!=='Voting'||player(s.me)?.submitted){localStorage.removeItem(id);return}
  const d=JSON.parse(localStorage.getItem(id))
  if(d?.deal!==s.dealId||!s.ids.includes(d.partner))return
  const all=[s.me,...(d.partner===s.me?[]:[d.partner]),...d.groups.flat(),...d.pending]
  if(all.every(i=>s.ids.includes(i))&&new Set(all).size===all.length&&d.pending.length<=1&&remaining(s.ids.length,s.mode,d.partner===s.me?1:2,d.groups).valid){
   partner=d.partner;groups=d.groups;pending=d.pending
  }
 }catch{}
}
function leave(){
 if(draftID())try{localStorage.removeItem(draftID())}catch{}
 reset();settings={};offline=false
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
  let res=await fetch(api,{method:'POST',body:JSON.stringify({v:2,key,code,op,rev:s?.rev,dealId:s?.dealId,...data}),signal:task.controller.signal})
  let next=await res.json()
  if(busy!==task)return
  if(next.left||next.error==='Session unavailable'&&op==='sync'&&!s){
   const previous=code
   if(!next.left)delete localStorage['pairanoia-'+previous]
   leave()
   if(op==='sync'){
    code=previous;join=true;home()
    notice(next.left?'You left this room. Join again to return.':'Seat unavailable. Try joining again.')
   }
   return
  }
  if(next.closed||next.error==='Session unavailable'){delete localStorage['pairanoia-'+code];leave();notice('Session closed or expired.');return}
  if(next.error?.startsWith('Older room'))leave()
  if(next.error){notice(next.error);if(!s)home();return}
  const transition=!s||s.phase!==next.phase||s.round!==next.round||s.dealId!==next.dealId
  if(op==='reset')settings={}
  if(transition){lastScreen='';reset();dialog.close();scrollTo(0,0)}
  code=next.code;localStorage.pairanoiaRoom=code;localStorage['pairanoia-'+code]=key
  if(location.hash!=='#'+code)history.replaceState(null,'',location.pathname+'#'+code)
  delta=next.now-Date.now()
  if(offline)reveal=false
  let redraw=offline||transition||next.rev!==s.rev||JSON.stringify(next.players)!==JSON.stringify(s.players)
  s=next;offline=false
  if(transition||player(s.me)?.submitted)restoreDraft()
  if(redraw)render()
 }catch(e){if(busy!==task)return;offline=true;reveal=false;if(s)render();else if(op==='sync'){main.innerHTML='<p>Reconnecting…</p>'+btn('disconnect','Return home')}else home();notice('Connection lost. Check your network.')}
 finally{clearTimeout(timeout);if(busy===task)busy=null;if(action){action.disabled=false;action.removeAttribute('aria-busy')}}
}
const guest=p=>!!s.limit&&p.played<s.round
const standings=()=>s.players.slice().sort((a,b)=>Number(guest(a))-Number(guest(b))||b.points-a.points)
const roundLabel=()=>s.limit===s.round+1?'Final round'+(s.boost?' · 1.5×':''):'Round '+(s.round+1)+(s.limit?' / '+s.limit:'')
function race(){
 if(!s.limit||!s.round||s.round>=s.limit)return ''
 let ranked=standings().filter(p=>!guest(p)),me=player(s.me)
 if(guest(me))return '<p class="center">Playing as a guest · Ranked next match</p>'
 const gap=ranked[0].points-me.points,lead=ranked.length>1?me.points-ranked[1].points:0
 const status=ranked.length===1?'Only ranked player':gap?gap+' behind first':lead?'Leading by '+lead:'Tied for first'
 return '<p class="center">'+status+' · '+(s.limit===s.round+1?roundLabel()+' next':(s.limit-s.round)+' rounds left')+'</p>'
}
function roster(stats=false,manage=false){
 return standings().map(p=>{
 let status=[guest(p)?'Guest':'',p.id===s.me?'You':'',p.id===s.host?'Host':'',p.left?'Left':!p.online?'Away · seat saved':'',s.phase==='Voting'&&p.submitted?'✓ Locked':'',['Discussion','Voting'].includes(s.phase)&&!s.ids.includes(p.id)?'Waiting':''].filter(Boolean).join(' · ')
 return `<div class="person"><span class="avatar">${esc(Array.from(p.name)[0].toUpperCase())}</span><b>${name(p.id)}<small>${status}</small></b>${s.round||stats?'<strong>'+p.points+' pt</strong>':''}${manage&&s.phase==='Lobby'&&s.host===s.me&&p.id!==s.me?btn('remove:'+p.id,'Remove','ghost'):''}</div>`+(stats?`<details><summary>${p.played} rounds · ${p.right}/${p.played} correct</summary>Correct guesses ${p.hits} · Invalid guesses ${p.voided} · Times exposed ${p.exposed} · Solo wins ${p.soloWins}/${p.solo}<p>${p.history.map(h=>esc(h.word)+' / '+esc(h.partner)).join('<br>')}</p></details>`:'')
 }).join('')
}
const select=(id,label,values,current)=>`<label>${label}<select id="${id}">${values.map(v=>`<option ${v==current?'selected':''}>${v}</option>`).join('')}</select></label>`
function summaryText(){
 const rounds=s.round?s.limit:settings.limit||5
 const boosted=s.round?s.boost:settings.boost!=='Standard'
 return [!+rounds?'Unlimited':rounds+' rounds',settings.topic||'Random topic',+rounds&&boosted?'1.5× final':''].filter(Boolean).join(' · ')
}
function lobby(host){
 let count=s.players.filter(p=>!p.left).length
 let modes=count===3||count===4?['Random',...layouts(count)]:[]
 let preset=modes.includes(settings.mode)?settings.mode:'Random'
 let end=s.limit&&s.round>=s.limit
 return `<div class="card center"><div class="eyebrow">Lobby code</div><div class="code">${code}</div><div class="row">${btn('copy','Copy invite')+btn('qr','QR code')}</div></div>
 ${race()}
 ${host?end?btn('reset','New match','primary'):`<details class="setup" ${$('.setup')?.open?'open':''}><summary>Game settings<small id="summaryText">${esc(summaryText())}</small></summary>${modes.length?select('mode','Team sizes · '+count+' players',modes,preset)+'<small>Random keeps team sizes secret.</small>':''}
 ${select('topic','Topic',['Random','Custom','Wild','Food','Travel',...Object.keys(topics).sort()],settings.topic)}
 <label id="customLabel" ${settings.topic==='Custom'?'':'style="display:none"'}>Words separated by commas<textarea id="custom" maxlength="1500">${esc(settings.custom)}</textarea></label>
 ${select('difficulty','Difficulty',['Easy','Standard','Challenging'],settings.difficulty||'Standard')}
 <div class="row">${select('seconds','Timer (sec)',['Off',60,120,180],settings.seconds)+select('limit','Rounds',s.round?[s.limit||'Unlimited']:['Unlimited',3,5,10],s.round?s.limit||'Unlimited':settings.limit||5)}</div>
 ${s.round?(s.boost?'<p>Final round · 1.5× points</p>':''):'<div id="boostRow" '+(settings.limit==='Unlimited'?'hidden':'')+'>'+select('boost','Final round',['Standard','1.5× points'],settings.boost||'1.5× points')+'<small>1.5× applies to final-round points and penalties only.</small></div>'}
 </details>
 ${btn('start',count<3?'Waiting for '+(3-count)+' more '+(count===2?'player':'players'):'Start round '+(s.round+1),'primary',count<3)}`:'<p class="center">Waiting for the host to start.</p>'}
 <div class="line players"><h3>Players · ${count}</h3><small>${s.round?'Points':'Locking your phone saves your seat'}</small></div>${roster()}`
}
function ballot(){
 const n=s.ids.length,first=partner===undefined,canPair=remaining(n,s.mode,2,[]).valid
 const limits=remaining(n,s.mode,partner===s.me?1:2,groups)
 const used=groups.flat(),soloOK=remaining(n,s.mode,1,[]).valid
 const label=id=>id===s.me?'You':name(id)
 const chip=id=>`<span class="chip"><i>${esc(Array.from(player(id).name)[0].toUpperCase())}</i><b>${label(id)}</b></span>`
 const team=(g,open=false)=>chip(g[0])+(g[1]?'<em>+</em>'+chip(g[1]):open?'<em>+</em><span class="empty">Choose</span>':'<span class="alone">Solo</span>')
 const slot=(g,i)=>`<div class="slot team" data-team="${i}"><small>${i+1}</small>${team(g)}<button aria-label="Remove team ${i+1}" data-a="undo:${i}">×</button></div>`
 const prompt=first?(canPair?'Choose your partner':'Confirm you’re solo'):!limits.left?'Ready to submit':pending.length?'Tap their partner':limits.pair?'Tap two names to pair':'Pick a solo player'
 const dock=s.ids.map(id=>{
  const mine=id===s.me,blocked=first?(mine||!canPair):(mine||id===partner||used.includes(id)||!limits.left)
  const state=mine?'You':id===partner?'Partner':used.includes(id)?'Team '+(groups.findIndex(g=>g.includes(id))+1):pending.includes(id)?'Selected':''
  return `<button data-a="${first?'pick':'add'}:${id}" aria-label="${name(id)}" class="${pending.includes(id)?'selected':''}" ${blocked?'disabled':''}><span>${name(id)}</span>${state?'<small>'+state+'</small>':''}</button>`
 }).join('')
 return `<div class="board">
 <div class="line"><span class="eyebrow">Your team</span>${first?'':btn('change','Change','ghost')}</div>
 <div class="team own">${team(first||partner===s.me?[s.me]:[s.me,partner],first&&canPair)}</div>
 ${first?'':`<div class="line"><span class="eyebrow">Other teams · optional</span><small>${(s.mode==='Random'&&limits.left?'Up to ':'')+limits.left+' left'}</small></div>`}
 ${groups.map(slot).join('')}
 ${pending.length?`<div class="team next">${team(pending,true)}</div>`:''}
 </div><section class="picker">
 <div class="line"><b aria-live="polite">${prompt}</b>${!first&&pending.length&&limits.solo?btn('solo','Mark solo','solo'):''}</div>
 <div class="grid">${dock}</div>
 <div class="actions">${first?(soloOK?btn('pick:'+s.me,'I have no partner','primary'):'')+btn('abstain',s.boost&&s.round+1===s.limit?'Abstain (−3)':'Abstain (−2)','ghost'):btn('submit','Submit vote','primary',!!pending.length||offline)}</div>
 </section>`
}
const signed=x=>x>0?'+'+x:String(x)
function results(host){
 let r=s.result,end=s.limit&&s.round>=s.limit
 let entrants=s.players.filter(p=>p.played&&!guest(p)),top=Math.max(...entrants.map(p=>p.points))
 let leaders=r.leaders??entrants.filter(p=>p.points===top).map(p=>p.id)
 let mine=r.points[s.me]
 let title=end?(!leaders.length?'No full-match players':(leaders.length>1?'Tie · ':'Winner · ')+names(leaders)):mine===undefined?'Round results':signed(mine)+(Math.abs(mine)===1?' point':' points')+' for you'
 return `<div class="center"><div class="eyebrow">${end?'Match complete':'Round '+s.round}</div><h2>${title}</h2>${end&&mine!==undefined?'<p>Final round · '+signed(mine)+(r.weight===1.5?' (1.5×)':'')+'</p>':race()}<small>Teams · ${r.teams.map(t=>t.ids.length).join(' + ')}</small>${btn('skip','Skip reveal','ghost')}</div>`+
 r.teams.map((t,i)=>`<div class="card reveal ${r.points[t.ids[0]]>0?'win':''}" ><div class="eyebrow">${esc(t.word)}</div><h3>${names(t.ids)}${t.ids.length===1?' · Solo':''}</h3>
 ${t.ids.map(id=>{let v=r.votes[id],ok=t.correct.includes(id),delta=r.points[id]
 let why=!ok?'Missed pick':delta<0?'Exposed':delta===0?'Partner missed':'Hidden'
 return `<div class="line"><b>${name(id)} · ${why}</b><strong>${signed(delta)}</strong></div><p>${ok?'✓':'✕'} ${!v?'No ballot':!v.partner?'Abstained':v.partner===id?'Picked solo':'Picked '+name(v.partner)}<br><small>${v?.groups.length?(ok?'Guesses':'Invalidated')+' · '+v.groups.map(names).join(' / '):''}</small></p>`}).join('')}
 <b>${t.exposed?'Exposed by '+t.by.map(name).join(', '):t.by.length?'Still hidden · Only '+t.by.map(name).join(', ')+' guessed correctly':'No valid guesses against this team'}</b></div>`).join('')+
 '<h3>Leaderboard</h3>'+roster(true)+btn('share','Share scores')+(host?btn(end?'reset':'next',end?'New match':'Back to lobby','primary'):'')
}
let lastScreen='',lastWord=false
function render(action=''){
 let host=s.host===s.me,playing=s.ids.includes(s.me)
 const choosing=s.phase==='Voting'&&playing&&!player(s.me).submitted
 const screen=s.phase+(choosing?'Pick':'')+s.round
 const changed=screen!==lastScreen,board=$('.board')?.scrollTop||0,grid=$('.picker .grid')?.scrollTop||0
 const focus=document.activeElement?.dataset?.a
 const field=document.activeElement
 const caret=field?.id==='custom'?[field.selectionStart,field.selectionEnd]:null
 const locked=s.players.filter(p=>p.submitted).length+' / '+s.ids.length+' voted'
 let body=choosing?`<div class="line voteTitle"><b>${esc(s.topic)} · ${roundLabel()}</b><small>${locked}</small></div>${ballot()}`:s.phase==='Lobby'?lobby(host):s.phase==='Results'?results(host):`
 <div class="center"><div class="eyebrow">${roundLabel()} · ${s.phase}</div><h2>${esc(s.topic)}</h2><small>${s.ids.length<=4?(s.mode==='Random'?'Secret team sizes':'Teams · '+s.mode)+' · ':''}${threshold(s.ids.length)===2?'Two valid voters':'One valid voter'} to expose a team</small></div>
 ${!playing?'<p>You’ll play next round.</p>':s.phase==='Discussion'?`
 <button class="secret" data-a="reveal">${reveal?'<small>Your word</small><strong>'+esc(s.word)+'</strong><small>Tap to hide</small>':'<img src="eyes.svg" alt=""><small>Tap to reveal your word</small>'}</button>
 <p class="center">Trade hints out loud. Keep your word and your suspicions to yourself. <b id="clock"></b></p>`:player(s.me).submitted?'<h2>Vote submitted</h2><p>Waiting for the others.</p>':ballot()}
 ${host?(s.phase==='Discussion'?btn('open','Begin voting','primary'):btn('finish','Close voting')):''}
 <div class="card"><h3>${s.phase==='Voting'?locked:'At the table'}</h3>${roster()}</div>`
 main.className=choosing?'voting':''
 main.innerHTML=`<header><img src="eyes.svg" alt="Pairanoia"><small class="${offline?'':'good'}">${offline?'Reconnecting…':s.phase==='Lobby'?'● Live':code}</small>${btn('rules','Rules','ghost')}${btn('menu','Room','ghost')}</header>${body}`
 if(choosing){
  const b=$('.board')
  b.scrollTop=['add','solo'].includes(action)?b.scrollHeight:action==='change'?0:board
  $('.picker .grid').scrollTop=grid
  if(action)saveDraft()
 }
 if(!changed&&caret&&$('#custom')){
  $('#custom').focus({preventScroll:true})
  $('#custom').setSelectionRange(...caret)
 }
 if(!changed&&focus)main.querySelector('[data-a="'+CSS.escape(focus)+'"]')?.focus({preventScroll:true})
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
  const ease={duration:210,easing:'cubic-bezier(.2,.8,.2,1)'}
  if(changed)main.animate([{opacity:.55,transform:'translateY(5px)'},{opacity:1,transform:'none'}],ease)
  const target=action==='pick'?$('.own'):action==='add'||action==='solo'?(pending.length?$('.next'):[...document.querySelectorAll('.slot')].at(-1)):null
  target?.animate([{opacity:.6,transform:'scale(.97)'},{opacity:1,transform:'none'}],ease)
  if(reveal!==lastWord)$('.secret')?.animate([{transform:'perspective(700px) rotateY(-10deg)',opacity:.7},{transform:'none',opacity:1}],ease)
  if(changed)document.querySelectorAll('.reveal').forEach((el,i)=>el.animate([{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{...ease,delay:i*105,fill:'backwards'}))
 }
 lastScreen=screen;lastWord=reveal
}
main.oninput=e=>{
 let id=e.target.id
 if(id==='name')localStorage.pairanoiaName=e.target.value
 if(id==='code')code=e.target.value.toUpperCase().trim()
 if(id==='limit'&&$('#boostRow'))$('#boostRow').hidden=e.target.value==='Unlimited'
 if(['boost','mode','topic','custom','difficulty','seconds','limit'].includes(id))settings[id]=e.target.value
 if($('#summaryText'))$('#summaryText').textContent=summaryText()
 if(id==='topic')$('#customLabel').style.display=settings.topic==='Custom'?'':'none'
}
document.addEventListener('click',async e=>{
 let a=e.target.closest('[data-a]')?.dataset.a
 if(!a||busy?.op==='vote')return
 let [op,id]=a.split(':')
 switch(op){
 case 'rules':return pop(`<h2>How to play</h2>
 <p><b>1. Check your word.</b> A partner has the same word. If nobody shares it, you’re solo.</p>
 <p><b>2. Give a hint.</b> Speak out loud. Help your partner recognize you without giving your pair away. Keep the word and your guesses secret.</p>
 <p><b>3. Vote.</b> Pick your partner or choose solo. Then you can group other players. Use each name once. Those guesses count only if your own pick is right.</p>
 <details><summary>Scoring and exposure</summary>
 <p>+2 · Hidden and both right, or hidden and correctly solo<br>0 · Hidden and right, but your partner missed<br>−1 · Right but exposed<br>−2 · Wrong, skipped or missing</p>
 <p>One correct voter can expose your team at 3–5 players. With 6 or more, two different voters must identify your exact team.</p>
 <p>A 1.5× finale increases rewards and penalties equally. Highest total wins. Tied leaders share the win. In fixed matches, guests score but only players dealt into every round can win.</p></details>
 <details><summary>Team sizes</summary><p>With 3–4 players, the host can choose team sizes or draw them secretly. Larger groups play in pairs with one solo if the count is odd.</p></details>`)

 case 'show':join=true;home();return
 case 'back':if(busy)return;code='';join=false;home();return
 case 'join':case 'create':
  if(busy)return
  if(!$('#name').value.trim())return notice('Enter your name')
  if(op==='join'&&!/^[A-Z2-9]{7}$/.test(code))return notice('Enter a seven-character lobby code')
  key=(op==='join'&&localStorage['pairanoia-'+code])||crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-','')
  return send(op,{name:$('#name').value})
 case 'copy':case 'share':{
  let text=op==='copy'?location.href:'Pairanoia · '+s.round+' rounds\n'+standings().map(p=>p.name+(guest(p)?' (guest)':'')+' · '+p.points).join('\n')
  try{await navigator.clipboard.writeText(text);notice('Copied')}catch{prompt('Copy',text)}return}
 case 'qr':pop('<h2>Scan to join</h2><canvas></canvas>');return window.qr.toCanvas($('canvas'),location.href,{width:254})
 case 'menu':return pop('<h2>Room</h2>'+(s.host===s.me&&['Discussion','Voting'].includes(s.phase)?(s.phase==='Voting'?btn('finish','Close voting'):'')+btn('cancel','Cancel round','danger'):'')+roster(true,true)+(s.me===s.host?(!s.ids.length?btn('reset','Reset match'):'')+btn('close','Close lobby','danger'):'')+btn('leave','Leave room'))
 case 'disconnect':offline=false;return leave()
 case 'leave':dialog.close();return send('leave')
 case 'start':return send(op,{boost:s.round?!!s.boost:($('#limit').value!=='Unlimited'&&$('#boost')?.value==='1.5× points'),mode:$('#mode')?.value,roster:s.players.filter(p=>!p.left).length,topic:$('#topic').value,difficulty:$('#difficulty').value,seconds:+$('#seconds').value||0,limit:+$('#limit').value||0,custom:$('#custom').value})
 case 'reveal':if(offline)return notice('Reconnect to reveal');reveal=!reveal;break
 case 'pick':partner=id;break
 case 'change':reset();break
 case 'add':if(!remaining(s.ids.length,s.mode,partner===s.me?1:2,groups).pair)groups.push([id]);else if(pending.includes(id))pending=[];else if(pending.length){groups.push([...pending,id]);pending=[]}else pending=[id];break
 case 'solo':groups.push(pending);pending=[];break
 case 'undo':groups.splice(+id,1);break
 case 'abstain':if(confirm('Abstain and take the missed-pick penalty?'))send('vote',{partner:null,groups:[]});return
 case 'submit':if(confirm('Submit your vote? You can’t change it afterwards.'))send('vote',{partner,groups});return
 case 'skip':document.getAnimations().forEach(a=>a.finish());return
 case 'remove':case 'close':case 'reset':case 'cancel':case 'finish':
  if(!confirm(({remove:'Remove this player and their score?',close:'Close the lobby for everyone?',reset:'Clear scores and statistics for a new match?',cancel:'Discard this round without scoring?',finish:'Close now? Missing ballots take the missed-pick penalty.'})[op]))return
  dialog.close();return send(op,{id})
 default:return send(op)
 }
 render(op)
})
function hide(){if(reveal){reveal=false;render()}}
window.addEventListener('blur',hide)
function wake(){
 if(document.hidden)return
 main.style.visibility=''
 if(busy?.op==='sync'){busy.controller.abort();busy=null}
 if(s||code&&key&&!$('#name'))send('sync')
}
function suspend(){
 hide()
 if(main.classList.contains('voting'))main.style.visibility='hidden'
}
window.addEventListener('pagehide',suspend)
window.addEventListener('pageshow',e=>{if(e.persisted)wake()})
window.addEventListener('online',wake)
document.addEventListener('visibilitychange',()=>document.hidden?suspend():wake())
setInterval(()=>{if((s||offline&&code&&key&&!$('#name'))&&!document.hidden)send('sync')},3000)
setInterval(()=>{if(s?.until&&$('#clock'))$('#clock').textContent=Math.max(0,Math.ceil((s.until-Date.now()-delta)/1000))+'s'},300)
if(code&&key){main.textContent='Reconnecting…';send('sync')}else home()
