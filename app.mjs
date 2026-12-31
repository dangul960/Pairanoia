import {layouts,remaining} from './layouts.mjs'
import api,{homeURL} from './config.mjs?v=home16'
import {topics,packs} from './deck.mjs?v=topics18'
import {animate,enter,pop as popIn,flipIn,countUp,confetti,morph,positions,glide,still} from './fx.mjs?v=fx1'
const $=q=>document.querySelector(q),main=$('main'),dialog=$('dialog'),invite=location.hash.slice(1).toUpperCase()
let code=invite||localStorage.pairanoiaRoom||'',key=!!(localStorage['pairanoia-'+code]||localStorage['seat-'+code]||code&&code===localStorage.pairanoiaRoom),s,busy=null,offline=false,join=!!invite,reveal=false,partner,groups=[],pending=[],timer,settings={},delta=0,finale=false
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const btn=(a,t,c='',disabled=false)=>`<button data-a="${a}" class="${c}" ${disabled?'disabled':''}>${t}</button>`
// Only a moving mouse should highlight a button. Touch browsers can retain
// :hover, and a new screen can put a different button under a parked cursor.
let hoverTarget=null
function clearHover(){
 hoverTarget?.removeAttribute('data-hover')
 hoverTarget=null
}
document.addEventListener('pointermove',e=>{
 const button=e.pointerType==='mouse'&&!e.buttons?e.target.closest('button:enabled'):null
 if(button===hoverTarget)return
 clearHover()
 if(button){hoverTarget=button;button.setAttribute('data-hover','')}
})
for(const event of ['pointerdown','pointercancel','keydown','scroll'])document.addEventListener(event,clearHover,true)
window.addEventListener('blur',clearHover)
function setupDemo(video){
 const play=$('#demoPlay'),seek=$('#demoSeek'),clock=$('#demoTime')
 const replay=$('#demoReplay')
 const time=n=>'0:'+String(Math.floor(n)).padStart(2,'0')
 // Safari loads little before the first play, so a seek made then has to wait.
 let pending=null,scrubbing=false
 function sync(){
  play.setAttribute('aria-label',video.paused?'Play':'Pause')
  play.disabled=video.ended
  replay.classList.toggle('ended',video.ended)
  const at=pending??video.currentTime
  if(!scrubbing)seek.value=at
  clock.textContent=time(scrubbing?Number(seek.value):at)+' / 0:53'
 }
 let closed=false
 function start(){
  video.play().catch(error=>{
   if(!closed&&error.name!=='AbortError')video.controls=true
  })
 }
 const toggle=()=>{
  if(!video.paused){video.pause();return}
  if(video.ended)video.currentTime=0
  start()
 }
 video.addEventListener('loadedmetadata',()=>{
  if(pending===null)return
  video.currentTime=pending;pending=null
 })
 replay.onclick=()=>{
  pending=null
  video.currentTime=0
  start()
 }
 video.onclick=play.onclick=toggle
 sync()
 for(const event of ['timeupdate','play','pause','ended','seeked'])video.addEventListener(event,sync)
 // Only fall back to a full local copy if the host cannot seek.
 let localURL,copy,target
 const controller=new AbortController()
 seek.oninput=async()=>{
  target=Number(seek.value)
  if(!video.readyState){
   pending=target;sync()
   if(video.networkState===video.NETWORK_IDLE)video.load()
   return
  }
  if(localURL||(video.seekable.length&&video.seekable.end(0)>0)){
   video.currentTime=target
   return
  }
  if(copy)return
  try{
   copy=fetch(video.currentSrc,{signal:controller.signal})
   const response=await copy
   if(!response.ok)throw Error()
   const blob=await response.blob()
   if(closed)return
   const resume=!video.paused
   localURL=URL.createObjectURL(blob)
   video.src=localURL
   video.currentTime=target
   if(resume)start()
  }catch{
   copy=null
   if(!closed)video.currentTime=target
  }
 }
 // iOS Safari only drags a range input by its thumb and can scroll the dialog
 // instead, so a press or drag anywhere on the bar is handled here.
 const scrub=e=>{
  const box=seek.getBoundingClientRect(),thumb=16
  seek.value=Math.max(0,Math.min(1,(e.clientX-box.left-thumb/2)/(box.width-thumb)))*seek.max
  seek.dispatchEvent(new Event('input'))
  sync()
 }
 seek.onpointerdown=e=>{
  if(e.button)return
  e.preventDefault();scrubbing=true
  seek.setPointerCapture(e.pointerId);scrub(e)
 }
 seek.onpointermove=e=>{if(scrubbing)scrub(e)}
 seek.onpointerup=seek.onpointercancel=()=>{scrubbing=false;sync()}
 video.onerror=()=>{if(!closed){$('#demoBar').hidden=true;video.controls=true}}
 dialog.addEventListener('close',()=>{
  closed=true
  controller.abort()
  if(localURL)URL.revokeObjectURL(localURL)
  video.pause()
  video.replaceChildren()
  video.load()
 },{once:true})
}
const pop=html=>{
 const content=$('article')
 content.innerHTML=html
 content.tabIndex=-1
 content.autofocus=true
 dialog.setAttribute('aria-label',content.querySelector('h2').textContent)
 dialog.showModal()
 if($('#demo'))setupDemo($('#demo'))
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
function notice(t){clearTimeout(timer);$('output').textContent=t;animate($('output'),[{opacity:0,translate:'0 24px'},{opacity:1,translate:'0 0'}]);timer=setTimeout(()=>$('output').textContent='',3800)}
const topicList=Object.keys(topics).sort()
const excluded=()=>settings.excluded||[]
function filters(){
 pop('<h2>Topics</h2><p>Unchecked topics stay out of draws, packs and rerolls.</p><input id="findTopic" type="search" placeholder="Find a topic" aria-label="Find a topic"><div class="row">'+btn('allTopics','Include all','ghost')+btn('noTopics','Clear all','ghost')+'</div><div class="topicList">'+topicList.map(t=>'<label><input type="checkbox" value="'+esc(t)+'" '+(excluded().includes(t)?'':'checked')+'>'+esc(t)+'</label>').join('')+'</div>'+btn('applyTopics','Apply topics','primary'))
 $('#findTopic').oninput=e=>document.querySelectorAll('.topicList label').forEach(l=>l.hidden=!l.textContent.toLowerCase().includes(e.target.value.trim().toLowerCase()))
}
function awards(){
 const pool=s.players.filter(p=>p.played&&!guest(p))
 const items=[['🔍','Best Detective','teams exposed',p=>p.hits],['🎭','Best Disguise','hidden wins in a pair',p=>p.wins-p.soloWins],['🎯','Most Exposed','rounds exposed',p=>p.exposed],['🐺','Lone Wolf','solo wins',p=>p.soloWins]]
 const rows=items.map(([icon,label,unit,get])=>{
  const max=Math.max(0,...pool.map(get))
  if(!max)return ''
  return '<div class="award"><span class="medal" aria-hidden="true">'+icon+'</span><b>'+label+'</b><strong>'+names(pool.filter(p=>get(p)===max).map(p=>p.id))+'</strong><small>'+unit+' · '+max+'</small></div>'
 }).join('')
 return rows?'<h3 class="awardsTitle">Match awards</h3><div class="awards">'+rows+'</div>':''
}
const fullButton=()=>document.fullscreenEnabled?btn('full',document.fullscreenElement?'Exit full screen':'Full screen','ghost'):''
document.addEventListener('fullscreenchange',()=>document.querySelectorAll('[data-a=full]').forEach(b=>b.textContent=document.fullscreenElement?'Exit full screen':'Full screen'))
let installPrompt
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e})
const installButton=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone?'':btn('install','Add to Home Screen','ghost')
const inviteURL=id=>homeURL+'#'+encodeURIComponent(id)
const displayURL=()=>homeURL+'?tv='+encodeURIComponent(code)
async function shareText(text,title='Pairanoia'){
 if(navigator.share){
  try{await navigator.share({title,...(text.startsWith('https://')?{url:text}:{text})});return}
  catch(e){if(e.name==='AbortError')return}
 }
 try{await navigator.clipboard.writeText(text);notice('Copied')}catch{prompt('Copy',text)}
}
function displaySetup(){
 pop('<h2>Table display</h2><p>Open this link on a shared screen for the board, voting progress and results. No seat required.</p><p class="tvUrl">'+esc(displayURL())+'</p>'+btn('sendTV',navigator.share?'Share display link':'Copy display link','primary')+btn('openTV','Open on this device','ghost'))
}
const tv=new URLSearchParams(location.search).get('tv')?.trim().toUpperCase()
function startTV(){
 main.className='tv'
 main.innerHTML='<header><b>Pairanoia · Table display</b>'+fullButton()+btn('exitTV','Exit','ghost')+'</header><section id="broadcast">Connecting…</section>'
 let last='',until=0,offset=0,scene='',ended=0
 let delay=3000
 async function poll(){
  if(document.hidden){setTimeout(poll,3000);return}
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),12000)
  try{
   const r=await fetch(api,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'watch',code:tv,v:3}),signal:controller.signal})
   if(!r.ok){if(r.status===429)delay=8000;throw Error()}
   delay=3000
   const {now,...view}=await r.json()
   if(view.error){$('#broadcast').textContent='Display unavailable. Check the lobby code or ask the host for a new link.';return}
   offset=now-Date.now();until=view.until
   const {phase,topic,board,players,round,limit,teams,voted,total}=view
   const complete=phase==='Results'&&limit&&round===limit
   if(!complete)ended=0;else ended||=Date.now()
   // The last round's cards stay up for a moment before the final standings.
   const final=complete&&Date.now()-ended>12000
   const fingerprint=JSON.stringify([view,final])
   if(last!==fingerprint){
    const ranked=players.filter(p=>!limit||p.played>=round)
    const sorted=players.slice().sort((a,b)=>b.points-a.points||b.hits-a.hits)
    const header=phase==='Lobby'?'Join the game':phase==='Results'?(final?'Final standings':round===limit?'Last round':'Round '+round+' results'):esc(topic)
    const grid=board&&phase!=='Results'?'<div class="tiles">'+board.map(w=>'<span>'+esc(w)+'</span>').join('')+'</div>':''
    const results=teams?'<div class="tvTeams">'+teams.map(t=>'<div class="card"><b>'+esc(t.word)+'</b> · '+(t.exposed?'Exposed':'Hidden')+t.members.map(m=>'<div>'+esc(m.name)+' · '+signed(m.score)+'</div>').join('')+'</div>').join('')+'</div>':''
    const scores='<div class="tvScores">'+sorted.map(q=>'<span data-k="'+esc(q.name)+'">'+esc(q.name)+' · '+q.points+(limit&&q.played<round?' (guest)':'')+'</span>').join('')+'</div>'
    const next=[phase,round,topic,final].join()
    const fresh=next!==scene
    const before=positions($('#broadcast'))
    $('#broadcast').innerHTML='<div class="eyebrow">'+esc(tv)+' · '+phase+(phase==='Voting'?' · '+voted+' / '+total+' voted':'')+' <b id="tvTimer"></b></div><h2>'+header+'</h2>'+(final?podium(ranked)+scores:grid+results+(phase==='Lobby'?'<canvas></canvas>':'')+scores)
    if(phase==='Lobby')window.qr.toCanvas($('#broadcast canvas'),inviteURL(tv),{width:200})
    if(!fresh)glide($('#broadcast'),before)
    else if(final){playPodium($('#broadcast'));enter($('#broadcast').querySelectorAll('.tvScores span'),{delay:1500})}
    else{
     popIn($('#broadcast h2'))
     enter($('#broadcast').querySelectorAll('.tiles span'),{step:35,scale:.8})
     $('#broadcast').querySelectorAll('.tvTeams .card').forEach((el,i)=>flipIn(el,i*160))
    }
    scene=next
    last=fingerprint
   }
  }catch{delay=Math.min(delay*2,60000);last='';$('#broadcast').textContent='Reconnecting…'}
  finally{clearTimeout(timeout)}
  setTimeout(poll,delay)
 }
 setInterval(()=>{if(until&&$('#tvTimer'))$('#tvTimer').textContent=Math.max(0,Math.ceil((until-Date.now()-offset)/1000))+'s'},300)
 poll()
}

function home(){
 main.className='';lastScreen=''
 main.innerHTML=`<div class="home enter"><img class="logo" src="eyes.svg" alt=""><h1>Pairanoia</h1><p>Find your partner. Trust no one.</p>
 <label>Display name<input id="name" maxlength="18" placeholder="Your name" autocomplete="nickname" value="${esc(localStorage.pairanoiaName)}"></label>
 ${join?`<label>Lobby code<input id="code" maxlength="7" placeholder="7 characters" autocapitalize="characters" value="${esc(code)}"></label>${btn('join','Join Lobby','primary')+btn('back','Back')}`:btn('create','Create Lobby','primary')+btn('show','Join Lobby')}
 ${btn('rules','How to play','ghost')}<div class="extras">${installButton()}${fullButton()}</div></div>`
}
const player=id=>s.players.find(p=>p.id===id),name=id=>esc(player(id)?.name||'—'),names=g=>g.map(name).join(' + ')
let words=[],pickWord='',solo=false
const flipped=new Set(), expanded=new Set()
const draftID=()=>s?.dealId?'pairanoia-draft-'+s.code+'-'+s.me:null
function saveDraft(){
 const id=draftID()
 if(id)try{localStorage.setItem(id,JSON.stringify({deal:s.dealId,partner,groups,pending,words,pickWord,solo}))}catch{}
}
function restoreDraft(){
 const id=draftID()
 if(!id)return
 try{
  if(s.phase!=='Voting'||player(s.me)?.submitted){localStorage.removeItem(id);return}
  const d=JSON.parse(localStorage.getItem(id))
  if(d?.deal!==s.dealId||!s.ids.includes(d.partner))return
  const all=[s.me,...(d.partner===s.me?[]:[d.partner]),...d.groups.flat(),...d.pending]
  if(all.every(i=>s.ids.includes(i))&&new Set(all).size===all.length&&d.pending.length<=2&&d.words?.length===d.groups.length&&d.words.every(w=>s.board.includes(w))&&remaining(s.ids.length,s.mode,d.partner===s.me?1:2,d.groups).valid){
   partner=d.partner;groups=d.groups;pending=d.pending;words=d.words;pickWord=d.pickWord;solo=d.solo
  }
 }catch{}
}
function leave(){
 if(draftID())try{localStorage.removeItem(draftID())}catch{}
 reset();settings={};offline=false
 busy?.controller.abort();busy=null
 delete localStorage.pairanoiaRoom;code='';s=key=null;join=false;history.replaceState(null,'',location.pathname);dialog.close();home()
}
function reset(){finale=false;expanded.clear();flipped.clear();words=[];pickWord="";solo=false;partner=undefined;pending=[];groups=[];reveal=false}
let retryAt=0,backoff=0
async function send(op,data={}){
 if(Date.now()<retryAt&&op==='sync')return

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
  let res=await fetch(api,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({v:3,key:op==='create'?undefined:localStorage['pairanoia-'+code],code,op,guard:true,rev:s?.rev,dealId:s?.dealId,...data}),signal:task.controller.signal})
  if(busy!==task)return
  if(res.status===429){
   backoff=Math.min(60000,Math.max(15000,backoff*2))
   retryAt=Date.now()+backoff+Math.random()*2000
   if(!s&&op!=='sync')home();else if(!s)offline=true
   notice('Busy network. Try again in '+Math.ceil(backoff/1000)+' seconds.')
   return
  }
  if(!res.ok)throw Error()
  let next=await res.json()
  backoff=retryAt=0
  if(busy!==task)return
  if(op==='join'&&next.error)sessionStorage.removeItem('joining-'+code)
  if(next.left||next.error==='Session unavailable'&&op==='sync'&&!s){
   const previous=code
   delete localStorage['pairanoia-'+previous];delete localStorage['seat-'+previous]
   leave()
   if(op==='sync'){
    code=previous;join=true;home()
    notice(next.left?'You left this room. Join again to return.':'Seat unavailable. Try joining again.')
   }
   return
  }
  if(next.closed||next.error==='Session unavailable'){delete localStorage['pairanoia-'+code];delete localStorage['seat-'+code];leave();notice('Session closed or expired.');return}
  if(next.error?.startsWith('Older room'))leave()
  if(next.error){notice(next.error);if(!s)home();return}
  const transition=!s||s.phase!==next.phase||s.round!==next.round||s.dealId!==next.dealId
  if(op==='reset')settings={}
  if(s&&s.round===next.round&&s.dealId&&next.dealId&&s.dealId!==next.dealId&&next.phase==='Discussion')notice('Topic rerolled · New words dealt')
  if(transition&&s&&!document.hidden&&navigator.vibrate){
   const finale=next.limit&&next.round===next.limit
   try{
    if(next.phase==='Discussion')navigator.vibrate(next.round?12:[14,45,14])
    if(next.phase==='Results')navigator.vibrate(finale?[15,55,15,55,20]:[12,45,12])
   }catch{}
  }
  if(transition&&s?.phase==='Voting'&&next.phase==='Results')notice('Voting complete · Results are in')
  if(next.settings&&(!s||next.host!==s.host||op==='start'||op==='rematch')){
   const cfg=next.settings
   settings={...cfg,limit:cfg.limit||'Unlimited',seconds:cfg.seconds||'Off'}
  }
  if(transition){lastScreen='';reset();dialog.close();scrollTo(0,0)}
  code=next.code;localStorage.pairanoiaRoom=code;key=true;delete localStorage['pairanoia-'+code];localStorage['seat-'+code]='1'
  if(op==='join')sessionStorage.removeItem('joining-'+code)
  if(location.hash!=='#'+code||location.search)history.replaceState(null,'',location.pathname+'#'+code)
  delta=next.now-Date.now()
  if(offline)reveal=false
  let redraw=offline||transition||next.rev!==s.rev||JSON.stringify(next.players)!==JSON.stringify(s.players)
  s=next;offline=false
  if(transition||player(s.me)?.submitted)restoreDraft()
  if(op==='reveal'&&s.word&&!document.hidden&&s.phase==='Discussion')reveal=true
  if(redraw||op==='reveal')render(op==='reveal'?'reveal':'')
 }catch(e){if(busy!==task)return;backoff=Math.min(60000,backoff*2||3000);retryAt=Date.now()+backoff;offline=true;reveal=false;if(s)render();else if(op==='sync'){main.innerHTML='<p>Reconnecting…</p>'+btn('disconnect','Return home')}else home();notice('Connection lost. Check your network.')}
 finally{clearTimeout(timeout);if(busy===task)busy=null;if(action?.hasAttribute('aria-busy')){action.disabled=false;action.removeAttribute('aria-busy')}}
}
const guest=p=>!!s.limit&&p.played<s.round
const byRank=(a,b)=>b.points-a.points||b.hits-a.hits
const standings=()=>s.players.slice().sort((a,b)=>Number(guest(a))-Number(guest(b))||byRank(a,b))
const factor=()=>s.multiplier??(s.boost?1.5:1)
const exposure=n=>+n===1?'1 valid vote':'2+ valid votes'
const parseFactor=(value,fallback)=>Number(String(value??fallback).trim().replace(',','.'))
const validFactor=n=>n>0&&Number.isSafeInteger(Math.round(n*200))&&Number(n.toFixed(2))===n
const weightFor=number=>!s.limit?1:number===s.limit?factor():number===s.limit-1?s.semi??1:1
const boosted=w=>w===1?'':' · '+w+'×'
const roundLabel=()=>(s.limit===s.round+1?'Final round':'Round '+(s.round+1)+(s.limit?' / '+s.limit:''))+boosted(weightFor(s.round+1))
function race(){
 if(!s.limit||!s.round||s.round>=s.limit)return ''
 let ranked=standings().filter(p=>!guest(p)),me=player(s.me)
 if(guest(me))return '<p class="center">Playing as a guest · Ranked next match</p>'
 const round2=n=>Math.round(n*100)/100
 const gap=round2(ranked[0].points-me.points),lead=ranked.length>1?round2(me.points-ranked[1].points):0
 const status=ranked.length===1?'Only ranked player':gap?gap+' behind first':byRank(me,ranked[0])?'Behind on the tiebreak':lead?'Leading by '+lead:byRank(me,ranked[1])?'Ahead on the tiebreak':'Tied for first'
 const soon=weightFor(s.round+1)!==1||s.limit===s.round+1
 return '<p class="center">'+status+' · '+(soon?roundLabel()+' next':(s.limit-s.round)+' rounds left')+'</p>'
}
function roster(stats=false,manage=false){
 const list=standings()
 return list.map(p=>{
 const tied=(s.round||stats)&&list.some(q=>q!==p&&q.points===p.points&&(p.points||p.hits||q.hits))
 let status=[guest(p)?'Guest':'',p.id===s.me?'You':'',p.id===s.host?'Host':'',p.left?'Left':!p.online?'Away · seat saved':'',s.phase==='Voting'&&p.submitted?'✓ Locked':'',['Discussion','Voting'].includes(s.phase)&&!s.ids.includes(p.id)?'Waiting':''].filter(Boolean).join(' · ')
 const key=(manage?'room-':'list-')+p.id,open=expanded.has(key)
 const label=name(p.id)+(status?'<small>'+status+'</small>':'')
 const person=p.played?`<button class="personName" data-a="history:${key}" aria-expanded="${open}" aria-controls="${key}">${label}</button>`:'<b>'+label+'</b>'
 return `<div class="person" data-k="${key}"><span class="avatar">${esc(Array.from(p.name)[0].toUpperCase())}</span>${person}${s.round||stats?'<strong class="score"><span data-count="'+p.points+'" data-unit=" pt">'+p.points+' pt</span>'+(tied?'<small>'+p.hits+' exposed</small>':'')+'</strong>':''}${manage&&s.phase==='Lobby'&&s.host===s.me&&p.id!==s.me?btn('remove:'+p.id,'Remove','ghost'):''}</div>`+
 (p.played?`<div class="history" id="${key}" ${open?'':'hidden'}>
 <div class="line"><span>Guessed own team correctly:</span><b>${p.right}</b></div>
 <div class="line"><span>Got exposed:</span><b>${p.exposed}</b></div>
 <div class="line"><span>Exposed others:</span><b>${p.hits}</b></div>
 <div class="line"><span>Solo wins:</span><b>${p.soloWins}/${p.solo}</b></div>
 ${manage?'<small>Recent rounds · newest first</small>'+p.history.map(h=>'<div class="line"><b>'+esc(h.word)+'</b><span>'+esc(h.partner)+'</span></div>').join(''):''}</div>`:'')
 }).join('')
}
const select=(id,label,values,current)=>`<label>${label}<select id="${id}">${values.map(v=>`<option ${v==current?'selected':''}>${v}</option>`).join('')}</select></label>`
function summaryText(){
 const rounds=s.round?s.limit:settings.limit||5
 const semi=s.round?s.semi??1:parseFactor(settings.semi,1.5),multiplier=s.round?factor():parseFactor(settings.multiplier,2)
 return [!+rounds?'Unlimited':rounds+' rounds',settings.topic||'Random topic',+rounds&&semi>0&&multiplier>0?semi+'× then '+multiplier+'× finish':''].filter(Boolean).join(' · ')
}
const factorInput=(id,label,value)=>`<label>${label}<span class="factor"><input id="${id}" inputmode="decimal" autocomplete="off" value="${esc(value)}"><span aria-hidden="true">×</span></span></label>`
function lobby(host){
 let count=s.players.filter(p=>!p.left).length
 let modes=count===3||count===4?['Random',...layouts(count)]:[]
 let preset=modes.includes(settings.mode)?settings.mode:'Random'
 let end=s.limit&&s.round>=s.limit
 return `<div class="card center"><div class="eyebrow">Lobby code</div><div class="code">${code}</div><div class="row">${btn('copy','Copy invite')+btn('qr','QR code')+(navigator.share?btn('invite','Share'):'')}</div></div>
 ${race()}
 ${host?end?btn('reset','New match','primary'):`<details class="setup" ${$('.setup')?.open?'open':''} data-k="setup"><summary>Game settings<small id="summaryText">${esc(summaryText())}</small></summary>${modes.length?select('mode','Team sizes · '+count+' players',modes,preset)+'<small>Random keeps team sizes secret.</small>':''}
 ${select('topic','Topic',['Random','Custom',...Object.keys(packs).filter(k=>packs[k].some(t=>!excluded().includes(t))),...topicList.filter(t=>!excluded().includes(t))],settings.topic)}
 ${btn('filters','Included topics · '+(topicList.length-excluded().length)+' / '+topicList.length,'ghost')}
 <label id="customLabel" ${settings.topic==='Custom'?'':'style="display:none"'}>24 distinct words separated by commas<textarea id="custom" maxlength="1500">${esc(settings.custom)}</textarea></label>
 ${s.round?'<p>Exposure · '+exposure(s.needed)+'</p>':`<fieldset class="exposure"><legend>Expose a team with</legend><div class="row">${[1,2].map(n=>`<label><input type="radio" name="needed" value="${n}" ${+(settings.needed||2)===n?'checked':''}><span>${exposure(n)}</span></label>`).join('')}</div></fieldset>`}
 ${count===3?'<small>With three players, only one outsider can expose a pair. Choose “1 valid vote” to allow it.</small>':''}
 <div class="row">${select('seconds','Timer (sec)',['Off',60,120,180],settings.seconds)+select('limit','Rounds',s.round?[s.limit||'Unlimited']:['Unlimited',3,5,10],s.round?s.limit||'Unlimited':settings.limit||5)}</div>
 ${s.round?(s.limit?'<p>Second-to-last round · '+(s.semi??1)+'× · Final round · '+factor()+'×</p>':''):`<div id="boostRow" class="row" ${settings.limit==='Unlimited'?'hidden':''}>${factorInput('semi','2nd-to-last round',settings.semi??1.5)}${factorInput('multiplier','Final round',settings.multiplier??2)}</div>`}
 </details>
 ${btn('start',count<3?'Waiting for '+(3-count)+' more '+(count===2?'player':'players'):'Start round '+(s.round+1),'primary',count<3)}`:'<p class="center">Waiting for the host to start.</p>'}
 <div class="line players"><h3>Players · ${count}</h3><small>${s.round?'Points':'Locking your phone saves your seat'}</small></div>${roster()}`
}
function tiles(voting=false,enabled=false){
 return '<div class="tiles">'+s.board.map((w,i)=>{
  const long=w.split(' ').some(part=>part.length>=10)?'long':''
  const assigned=words.indexOf(w)
  if(voting&&assigned>=0)return btn('word:'+i,'<span>'+esc(w)+'</span><small>✓ Team '+(assigned+1)+'</small>',long+' assigned',true)
  return voting?
  btn('word:'+i,esc(w),long+(pickWord===w?' selected':''),!enabled||s.word===w||words.includes(w)):
  '<span class="'+long+'">'+esc(w)+'</span>'}).join('')+'</div>'
}
const limits=()=>remaining(s.ids.length,s.mode,partner===s.me?1:2,groups)
function commitTeam(){
 if(!pickWord||!(pending.length===2||solo&&pending.length===1))return
 groups.push(pending);words.push(pickWord);pending=[];solo=false;pickWord=''
}
function ballot(){
 const first=partner===undefined,n=s.ids.length
 const left=limits(),used=groups.flat(),done=!first&&!left.left
 const canPair=remaining(n,s.mode,2,[]).valid,canSolo=remaining(n,s.mode,1,[]).valid
 const full=pending.length===2||solo
 const prompt=first?(canPair?'Who shares your word?':'Confirm you’re solo'):done?'All players grouped':full?'Tap their word above':pending.length?'Choose their partner':left.pair?'Pick the next team':'Pick a solo player'
 const dock=s.ids.map(id=>{
  const mine=id===s.me,sel=pending.includes(id)
  const blocked=first?mine||!canPair:mine||id===partner||used.includes(id)||done||full&&!sel
  const state=mine?'You':id===partner?'Partner':used.includes(id)?'Team '+(groups.findIndex(g=>g.includes(id))+1):sel?'Selected':''
  return `<button data-a="${first?'pick':'add'}:${id}" aria-label="${name(id)}" class="${sel?'selected':''}" ${blocked?'disabled':''}><span>${name(id)}</span>${state?'<small>'+state+'</small>':''}</button>`
 }).join('')
 return `<div class="board">
 ${tiles(true,!first&&!done)}
 ${first?'<p class="center">Choose your team first. Then match every other team to a word.</p>':
 `<div class="line own"><b>You · ${partner===s.me?'Solo':name(partner)}</b>${btn('change','Change','ghost')}</div>
 ${pending.length||pickWord?`<div class="draft">${pending.length?names(pending):'Choose players'}${solo?' · Solo':''} · ${esc(pickWord)||'Choose word'}</div>`:''}
 ${groups.map((g,i)=>`<div class="slot team"><small>${i+1}</small><b>${names(g)}${g.length===1?' · Solo':''}</b><span>${esc(words[i])}</span><button aria-label="Remove team ${i+1}" data-a="undo:${i}">×</button></div>`).join('')}`}
 </div><section class="picker">
 <div class="line"><b aria-live="polite">${prompt}</b>${!first&&pending.length===1&&left.solo&&left.pair?btn('solo',solo?'Pair instead':'Mark solo','solo'):''}</div>
 <div class="grid">${dock}</div>
 <div class="actions">${first?(canSolo?btn('pick:'+s.me,'I have no partner','primary'):''):btn('submit','Submit vote','primary',!done||offline)}</div>
 </section>`
}
const signed=x=>x>=0?'+'+x:String(x)
const matchOver=()=>!!s.limit&&s.round>=s.limit
function leadersNow(){
 const entrants=s.players.filter(p=>p.played&&!guest(p)),best=entrants.slice().sort(byRank)[0]
 return s.result.leaders??entrants.filter(p=>!byRank(p,best)).map(p=>p.id)
}
const controls=host=>host?(matchOver()?(s.settings?btn('rematch','Rematch','primary',s.players.filter(q=>!q.left).length<3):'')+btn('reset','Change settings','ghost'):btn('next','Back to lobby','primary')):''
function results(host){
 let r=s.result,end=matchOver()
 let mine=r.points[s.me]
 let title=mine===undefined?'Round results':'<span data-count="'+mine+'" data-sign="1">'+signed(mine)+'</span>'+(Math.abs(mine)===1?' point':' points')+' for you'
 return `<div class="center" data-k="head"><div class="eyebrow">${end?'Final round':'Round '+s.round}${boosted(r.weight)}</div><h2>${title}</h2>${end?'':race()}<p class="flipHint">Tap any card to see each player’s partner pick and team guesses.</p></div>`+
 r.teams.map((t,i)=>{
  const back=flipped.has(i)
  const front=t.ids.map(id=>`<span class="line"><b>${name(id)}</b><strong class="gain">${signed(r.points[id])}</strong></span>`).join('')+
   `<small>${t.exposed?'Exposed by '+t.by.map(name).join(', '):'Hidden · '+t.by.length+' of '+r.needed+' exact votes'}</small>`
  const guesses=t.ids.map(id=>{
   const v=r.votes[id],valid=t.correct.includes(id)
   return `<span class="ballotBack"><b>${name(id)}</b>
    ${!v?'<small>Left before voting</small>':`<span class="pickLine">Partner pick · ${v.partner===id?'Solo':name(v.partner)} ${valid?'✓':'✕'}</span>
    <small>${valid?'Other team guesses':'Other team guesses · excluded'}</small>
    ${v.groups.map((g,j)=>`<span class="guessLine"><span>${names(g)}${g.length===1?' (solo)':''}</span><b>${esc(v.words[j])}</b></span>`).join('')}`}</span>`
  }).join('')
  return `<button data-a="flip:${i}" aria-pressed="${back}" class="card reveal flip ${t.exposed?'caught':'win'}"><span class="line eyebrow">${esc(t.word)}${t.ids.length===1?' · Solo':''}<span aria-hidden="true">↻</span></span>${back?guesses:front}</button>`
 }).join('')+
 (end?`<div class="finaleGate" data-k="gate">${btn('finale','See final standings 🏆','primary')}</div>`:
 '<h3>Leaderboard</h3><div class="board-list">'+roster(true)+'</div>'+btn('share','Share scores')+controls(host))
}
// Competition ranking: tied players share a step and the next step is skipped.
function podium(players){
 const sorted=players.slice().sort(byRank),steps=[]
 sorted.forEach((p,i)=>{
  if(steps.length&&!byRank(steps.at(-1).players[0],p))steps.at(-1).players.push(p)
  else if(i<3)steps.push({place:i+1,players:[p]})
 })
 const medal=['🥇','🥈','🥉']
 // Second on the left, champion in the middle, third on the right.
 const order=steps.length>2?[steps[1],steps[0],steps[2]]:steps.slice().reverse()
 return '<div class="podium">'+order.map(step=>`<div class="step place${step.place}" data-k="place${step.place}"><div class="who">${step.players.slice(0,4).map(p=>'<b>'+esc(p.name)+'</b>').join('')}${step.players.length>4?'<small>+'+(step.players.length-4)+' more</small>':''}</div><div class="block"><span aria-hidden="true">${medal[step.place-1]}</span><strong data-count="${step.players[0].points}">${step.players[0].points}</strong><small>${step.players[0].hits} exposed</small></div></div>`).join('')+'</div>'
}
function playPodium(root){
 // Third rises first and the champion lands last.
 const delay={3:150,2:650,1:1250}
 for(const step of root.querySelectorAll('.step')){
  const wait=delay[step.className.match(/place(\d)/)[1]]
  animate(step.querySelector('.block'),[{transform:'scaleY(0)'},{transform:'scaleY(1)'}],{duration:650,delay:wait,easing:'cubic-bezier(.2,.85,.25,1.15)'})
  popIn(step.querySelector('.who'),wait+420)
  countUp(step.querySelectorAll('[data-count]'),{delay:wait,duration:700})
 }
 setTimeout(()=>{if(root.querySelector('.podium'))confetti()},still()?0:1750)
}
function finalScreen(host){
 const leaders=leadersNow(),entrants=s.players.filter(p=>p.played&&!guest(p))
 return `<div class="center finaleHead"><div class="eyebrow">Match complete</div>${leaders.length?'':'<h2>No full-match players</h2>'}</div>
 ${podium(entrants)}
 <h3>Final leaderboard</h3><div class="board-list">${roster(true)}</div>
 ${awards()}
 <div class="finaleActions">${btn('share','Share scores')+controls(host)}${btn('recap','Back to last round','ghost')}</div>`
}
function playFinale(){
 popIn($('.finaleHead .eyebrow'),200)
 playPodium(main)
 const rows=main.querySelectorAll('.board-list .person')
 enter(rows,{delay:1700,step:90,y:22})
 countUp(main.querySelectorAll('.board-list [data-count]'),{delay:1800,step:90})
 const after=1900+Math.min(rows.length*90,900)
 enter(main.querySelectorAll('.awardsTitle'),{delay:after})
 main.querySelectorAll('.award').forEach((el,i)=>{flipIn(el,after+150+i*220);popIn(el.querySelector('.medal'),after+450+i*220)})
 enter(main.querySelectorAll('.finaleActions>*'),{delay:after+300})
}
let lastScreen='',lastWord=false,lastDeal='',lastVoted=0
function render(action=''){
 let host=s.host===s.me,playing=s.ids.includes(s.me)
 const choosing=s.phase==='Voting'&&playing&&!player(s.me).submitted
 if(s.phase!=='Results'||!matchOver())finale=false
 const screen=s.phase+(choosing?'Pick':'')+s.round+(finale?'Finale':'')
 const changed=screen!==lastScreen,board=$('.board')?.scrollTop||0,grid=$('.picker .grid')?.scrollTop||0
 const focus=main.contains(document.activeElement)&&document.activeElement.matches('button:focus-visible')?document.activeElement.dataset.a:null
 const field=document.activeElement
 const caret=['custom','semi','multiplier'].includes(field?.id)?[field.selectionStart,field.selectionEnd]:null
 const voted=s.players.filter(p=>p.submitted).length,voters=s.players.filter(p=>s.ids.includes(p.id)&&(!p.left||p.submitted)).length
 const locked=voted+' / '+voters+' voted'
 const meter='<div class="meter" role="presentation"><i style="width:'+(voters?100*voted/voters:0)+'%"></i></div>'
 let body=choosing?`<div class="line voteTitle"><b>${esc(s.topic)} · ${roundLabel()}</b><small>${locked}</small></div>${meter}${ballot()}`:s.phase==='Lobby'?lobby(host):s.phase==='Results'?(finale?finalScreen(host):results(host)):`
 <div class="center"><div class="eyebrow">${roundLabel()} · ${s.phase}</div><h2>${esc(s.topic)}</h2>${tiles()}<small>${s.ids.length<=4?(s.mode==='Random'?'Secret team sizes':'Teams · '+s.mode)+' · ':''}${exposure(s.needed)} to expose a team</small></div>
 ${!playing?'<p>You’ll play next round.</p>':s.phase==='Discussion'?`
 <button class="secret" data-a="reveal">${reveal?'<small>Your word</small><strong>'+esc(s.word)+'</strong><small>Tap to hide</small>':'<img src="eyes.svg" alt=""><small>Tap to reveal your word</small>'}</button>
 <p class="center">Trade hints out loud. Keep your word and your suspicions to yourself. <b id="clock"></b></p>`:player(s.me).submitted?'<h2>Vote submitted</h2><p>Waiting for the others.</p>':ballot()}
 ${host&&s.canReroll?btn('reroll','Reroll topic','ghost')+'<small>Available until anyone reveals a card.</small>':''}
 ${host&&s.phase==='Discussion'?btn('open','Begin voting','primary'):''}
 <div class="card" data-k="table"><h3>${s.phase==='Voting'?locked:'At the table'}</h3>${s.phase==='Voting'?meter:''}<div class="table">${roster()}</div></div>`
 main.className=choosing?'voting':''
 const html=`<header><img src="eyes.svg" alt="Pairanoia"><small class="${offline?'offline':'good'}">${offline?'Reconnecting…':s.phase==='Lobby'?'● Live':code}</small>${btn('rules','Rules','ghost')}${btn('menu','Room','ghost')}</header>${body}`
 // Same screen: patch it and let rows glide. New screen: replace and animate in.
 const before=positions(main)
 if(changed)main.innerHTML=html
 else morph(main,html)
 if(choosing){
  const b=$('.board')
  b.scrollTop=action?(limits().left?0:b.scrollHeight):board
  $('.picker .grid').scrollTop=grid
  if(action)saveDraft()
 }
 if(!changed&&caret&&$('#'+field.id)){
  $('#'+field.id).focus({preventScroll:true})
  $('#'+field.id).setSelectionRange(...caret)
 }
 if(!changed&&focus)main.querySelector('[data-a="'+CSS.escape(focus)+'"]')?.focus({preventScroll:true})
 const ease={duration:240}
 const newDeal=!!s.dealId&&s.dealId!==lastDeal&&s.phase==='Discussion'
 if(finale){if(changed)playFinale()}
 else if(changed){
  enter([...main.children].filter(el=>el.tagName!=='HEADER'&&!el.matches('.picker,.board,.flip')),{step:55})
  if(choosing)enter(main.querySelectorAll('.board,.picker'),{y:24})
  if(s.phase==='Results'){
   main.querySelectorAll('.flip').forEach((el,i)=>{
    flipIn(el,180+i*220)
    el.querySelectorAll('.gain').forEach(x=>popIn(x,480+i*220))
    if(el.classList.contains('caught'))animate(el,[{translate:'0'},{translate:'-7px'},{translate:'6px'},{translate:'-3px'},{translate:'0'}],{duration:380,delay:660+i*220,fill:'none'})
   })
   countUp(main.querySelectorAll('h2 [data-count]'),{delay:200})
   if(!matchOver())climb()
  }
 }else glide(main,before)
 if(newDeal){
  popIn($('main h2'))
  enter(main.querySelectorAll('.tiles>*'),{delay:80,step:35,scale:.75,y:8})
 }
 const target=action==='pick'?$('.own'):action==='word'||action==='add'||action==='solo'?$('.draft')||[...document.querySelectorAll('.slot')].at(-1):null
 animate(target,[{opacity:.4,scale:.94},{opacity:1,scale:1}],ease)
 if(reveal!==lastWord)animate($('.secret'),[{transform:'perspective(700px) rotateY(-85deg)',opacity:.4},{transform:'perspective(700px) rotateY(0)',opacity:1}],{duration:380})
 const share=voters?voted/voters:0
 if(!changed&&share!==lastVoted)animate($('.meter'),[{filter:'brightness(1.8)'},{filter:'brightness(1)'}],{duration:500})
 lastVoted=share
 lastScreen=screen;lastWord=reveal;if(s.dealId)lastDeal=s.dealId
}
// Start the leaderboard in last round's order, then let everyone move to their new place.
function climb(){
 const rows=[...main.querySelectorAll('.board-list .person')],r=s.result
 const was=id=>player(id).points-(r.points[id]??0)
 const ids=standings().map(p=>p.id)
 const old=ids.slice().sort((a,b)=>Number(guest(player(a)))-Number(guest(player(b)))||was(b)-was(a))
 const tops=rows.map(el=>el.offsetTop)
 rows.forEach((el,i)=>{
  const move=tops[old.indexOf(ids[i])]-tops[i]
  const score=el.querySelector('[data-count]')
  if(score)score.dataset.from=was(ids[i])
  animate(el,[{translate:`0 ${move}px`},{translate:'0 0'}],{duration:700,delay:900})
 })
 countUp(main.querySelectorAll('.board-list [data-count]'),{delay:700})
}
main.oninput=e=>{
 let id=e.target.name||e.target.id
 if(id==='name')localStorage.pairanoiaName=e.target.value
 if(id==='code'&&busy){e.target.value=code;return}
 if(id==='code')code=e.target.value.toUpperCase().trim()
 if(id==='limit'&&$('#boostRow'))$('#boostRow').hidden=e.target.value==='Unlimited'
 if(['semi','multiplier','mode','topic','custom','needed','seconds','limit'].includes(id))settings[id]=e.target.value
 if($('#summaryText'))$('#summaryText').textContent=summaryText()
 if(id==='topic')$('#customLabel').style.display=settings.topic==='Custom'?'':'none'
}
document.addEventListener('click',async e=>{
 let a=e.target.closest('[data-a]')?.dataset.a
 if(!a||busy?.op==='vote')return
 let [op,id]=a.split(':')
 switch(op){
 case 'filters':return filters()
 case 'allTopics':case 'noTopics':document.querySelectorAll('.topicList input').forEach(x=>x.checked=op==='allTopics');return
 case 'applyTopics':{
  const off=[...document.querySelectorAll('.topicList input:not(:checked)')].map(x=>x.value)
  if(off.length===topicList.length)return notice('Include at least one topic.')
  settings.excluded=off
  if(off.includes(settings.topic)||packs[settings.topic]?.every(t=>off.includes(t)))settings.topic='Random'
  dialog.close();render();return
 }
 case 'install':
  if(installPrompt){await installPrompt.prompt();installPrompt=null;return}
  return pop('<h2>Add to Home Screen</h2><p>On iPhone or iPad, open Pairanoia in Safari. Tap Share, then Add to Home Screen and Add.</p><p>On Android, open the browser menu and choose Install app or Add to Home screen.</p><p>Games need an internet connection. Install before joining a room.</p>')
 case 'full':
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{notice('Full screen unavailable on this device.')}
  return
 case 'display':return displaySetup()
 case 'sendTV':return shareText(displayURL(),'Pairanoia table display')
 case 'openTV':return window.open(displayURL(),'_blank','noopener')
 case 'exitTV':return location.replace(location.pathname)
 case 'invite':return shareText(inviteURL(code),'Join Pairanoia')
 case 'reroll':return send('reroll')
 case 'redeal':
  if(!confirm('Reroll the topic? Everyone gets a new word and votes this round are cleared.'))return
  dialog.close();return send('reroll',{force:true})
 case 'finale':finale=true;scrollTo(0,0);break
 case 'recap':finale=false;scrollTo(0,0);break
 case 'rematch':
  if(confirm('Start a rematch with the same settings? Scores will reset.'))return send('rematch')
  return

 case 'rules':return pop(`<h2>How to play</h2>
 <div class="demoPlayer">
 <video id="demo" aria-label="A five-player example round with on-screen instructions" playsinline muted preload="auto" poster="round-preview.jpg?v=cast10" width="800" height="940">
 <source src="demo.mp4?v=home16" type="video/mp4">
 <source src="demo.webm?v=home16" type="video/webm">
 <source src="round-demo.mp4?v=cast10" type="video/mp4">
 <source src="round-demo.webm?v=cast10" type="video/webm">
 </video>
 <div id="demoBar"><button id="demoPlay" type="button" aria-controls="demo" aria-label="Play"><svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path class="start" d="M6 3L21 12 6 21Z"/><path class="pause" d="M5 4h5v16H5zM14 4h5v16h-5z"/></svg></button>
 <button id="demoReplay" type="button" aria-controls="demo" aria-label="Replay"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10a8.2 8.2 0 1 1 1 7M4 4v6h6"/></svg></button><input type="range" id="demoSeek" min="0" max="53" value="0" step="0.1" aria-label="Demo playback position in seconds"><small id="demoTime">0:00 / 0:53</small></div>
 </div>
 <p><b>1. Find your word.</b> Everyone sees the same 16 choices from a pool of 24. Tap to see your secret word. One person may share it with you.</p>
 <p><b>2. Give a hint out loud.</b> Help your partner recognize you without giving away your word or naming your team.</p>
 <p><b>3. Vote privately.</b> Pick your partner or claim solo. Group everyone else into pairs or solos and give each group a different word from the board. Use every player once. Everyone still playing must vote.</p>
 <h3>Scoring</h3><p><b>+2</b> Both partners correct, or correctly solo<br><b>+1</b> Only you found your partner<br><b>+0</b> Wrong pick or exposed</p>
 <p>Only a correct personal pick makes your other guesses count. Outsiders must match the entire team and its word to expose it. Exposure gives everyone on that team +0, even with correct picks.</p>
 <p>${s?.ids.length||s?.round?'Exposure requires '+exposure(s.needed)+'.':'The host chooses 1 valid vote or 2+ valid votes to expose a team.'} In fixed matches the second-to-last round defaults to 1.5× and the final round to 2×. The host can change both before the match starts. Highest total wins. A tie on points goes to whoever helped expose more teams. Players still level share the win. Only players dealt into every round qualify in fixed matches.</p>
 <details><summary>Hosting and rematches</summary><p>Choose which topics to include in Game settings. Reroll before the first reveal to change the topic without changing teams. After that, Room → Reroll topic redeals the round and clears any votes. Custom topics stay fixed. Room → Table display shares the board and scores without revealing private cards. After a fixed match, Rematch starts a fresh game with the same settings.</p></details>
 <details><summary>Match awards</summary><p>Best Detective counts successful exposures you helped cause. Best Disguise counts paired rounds where you scored. Most Exposed counts rounds exposed. Lone Wolf counts solo wins. Full-match players can share awards. Awards add no points.</p></details>
 <details><summary>Team sizes</summary><p>With 3–4 players the host can set team sizes or keep them random. Larger groups play in pairs with one solo if odd. If someone leaves mid-round, include them in your guesses.</p></details>`)
 case 'show':join=true;home();return
 case 'back':if(busy)return;code='';key=null;join=false;history.replaceState(null,'',location.pathname);home();return
 case 'join':case 'create':
  if(busy)return
  if(!$('#name').value.trim())return notice('Enter your name')
  if(op==='join'&&!/^[A-Z2-9]{7}$/.test(code))return notice('Enter a seven-character lobby code')
  return send(op,{name:$('#name').value})
 case 'copy':case 'share':{
  let text=op==='copy'?inviteURL(code):'Pairanoia · '+s.round+' rounds\n'+standings().map(p=>p.name+(guest(p)?' (guest)':'')+' · '+p.points).join('\n')
  if(op==='share')return shareText(text)
  try{await navigator.clipboard.writeText(text);notice('Copied')}catch{prompt('Copy',text)}return}
 case 'qr':pop('<h2>Scan to join</h2><canvas></canvas>');return window.qr.toCanvas($('canvas'),inviteURL(code),{width:254})
 case 'menu':for(const key of expanded)if(key.startsWith('room-'))expanded.delete(key);return pop('<h2>Room</h2>'+(s.redeal?btn('redeal','🎲 Reroll topic','primary')+'<p class="hint">Same teams, new words. Votes this round are cleared.</p>':'')+btn('display','Table display','ghost')+fullButton()+(s.host===s.me&&['Discussion','Voting'].includes(s.phase)?btn('cancel','Cancel round','danger'):'')+roster(true,true)+(s.me===s.host?(!s.ids.length?btn('reset','Reset match'):'')+btn('close','Close lobby','danger'):'')+btn('leave','Leave room'))
 case 'disconnect':offline=false;return leave()
 case 'leave':dialog.close();return send('leave')
 case 'start':{
  const unlimited=!s.round&&$('#limit').value==='Unlimited'
  const semi=s.round?s.semi??1:unlimited?1:parseFactor($('#semi').value)
  const multiplier=s.round?factor():unlimited?1:parseFactor($('#multiplier').value)
  if(!validFactor(semi)||!validFactor(multiplier)){
   $('.setup').open=true
   $(validFactor(semi)?'#multiplier':'#semi').focus()
   return notice('Enter a positive multiplier with up to two decimals.')
  }
  return send(op,{excluded:excluded(),semi,multiplier,mode:$('#mode')?.value,roster:s.players.filter(p=>!p.left).length,topic:$('#topic').value,needed:s.round?s.needed:+$('input[name=needed]:checked').value,seconds:+$('#seconds').value||0,limit:+$('#limit').value||0,custom:$('#custom').value})
 }
 case 'reveal':if(offline)return notice('Reconnect to reveal');if(!s.word){if(!busy||busy.op==='sync')return send('reveal');return}reveal=!reveal;break
 case 'pick':partner=id;break
 case 'change':reset();break
 case 'word':pickWord=pickWord===s.board[+id]?'':s.board[+id];commitTeam();break
 case 'add':
  if(pending.includes(id)){pending=pending.filter(x=>x!==id);solo=false}
  else {pending.push(id);solo=!limits().pair}
  commitTeam();break
 case 'solo':solo=!solo;commitTeam();break
 case 'undo':groups.splice(+id,1);words.splice(+id,1);pending=[];pickWord='';solo=false;break
 case 'submit':if(confirm('Submit your vote? You can’t change it afterwards.'))send('vote',{partner,groups,words});return
 case 'history':{
  const control=e.target.closest('button')
  const panel=document.getElementById(id)
  if(!panel)return
  const open=panel.hidden
  open?expanded.add(id):expanded.delete(id)
  panel.hidden=!open
  control.setAttribute('aria-expanded',String(open))
  return
 }
 case 'flip':{
  const i=+id
  flipped.has(i)?flipped.delete(i):flipped.add(i)
  const prev=e.target.closest('button').getBoundingClientRect().top
  render('flip')
  const card=$('[data-a="flip:'+i+'"]')
  scrollBy(0,card.getBoundingClientRect().top-prev)
  flipIn(card)
  return
 }
 case 'remove':case 'close':case 'reset':case 'cancel':
  if(!confirm(({remove:'Remove this player and their score?',close:'Close the lobby for everyone?',reset:'Clear scores and statistics for a new match?',cancel:'Discard this round without scoring?'})[op]))return
  dialog.close();return send(op,{id})
 default:return send(op)
 }
 render(op)
})
function hide(){if(reveal){reveal=false;render('hide')}}
window.addEventListener('blur',hide)
function wake(){
 if(tv||document.hidden)return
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
// Same-tab invite links change only the fragment and do not reload the app.
window.addEventListener('hashchange',()=>{
 if(!tv&&location.hash.slice(1).toUpperCase()!==code)location.reload()
})
window.addEventListener('online',wake)
document.addEventListener('visibilitychange',()=>document.hidden?suspend():wake())
setInterval(()=>{if(!tv&&(s||offline&&code&&key&&!$('#name'))&&!document.hidden)send('sync')},3000)
setInterval(()=>{
 const clock=$('#clock')
 if(!s?.until||!clock)return
 const left=Math.max(0,Math.ceil((s.until-Date.now()-delta)/1000))
 clock.textContent=left+'s';clock.classList.toggle('urgent',left<=10)
},300)
if(tv)startTV()
else if(code&&key){main.textContent='Reconnecting…';send('sync')}else home()
