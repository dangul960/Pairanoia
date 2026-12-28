import {layouts,options,remaining} from './layouts.mjs'
import {topics,packs} from './deck.mjs'
export function check(ok,msg='Invalid move'){if(!ok)throw Error(msg)}
export function random(n){
 let x
 do{x=crypto.getRandomValues(new Uint32Array(1))[0]}while(x>=2**32-2**32%n)
 return x%n
}
export function shuffle(a){
 let b=a.slice()
 for(let i=b.length-1;i>0;i--){let j=random(i+1);[b[i],b[j]]=[b[j],b[i]]}
 return b
}
export function validate(ids,id,{partner,groups,words},mode,board,own){
 const used=new Set([id])
 function take(p){check(ids.includes(p)&&!used.has(p),'Use each player once.');used.add(p)}
 check(ids.includes(id)&&Array.isArray(groups)&&groups.length<ids.length)
 if(partner!==id)take(partner)
 for(const g of groups){
  check(Array.isArray(g)&&[1,2].includes(g.length))
  g.forEach(take)
 }
 check(used.size===ids.length&&remaining(ids.length,mode,partner===id?1:2,groups).valid,'Group all players into valid teams.')
 check(Array.isArray(words)&&words.length===groups.length&&new Set(words).size===groups.length&&words.every(w=>board.includes(w)&&w!==own),'Pick a different board word for each other team.')
 return {partner,groups,words}
}
export function score(teams,votes,needed=2){
 const outcomes=teams.map(t=>({...t,by:[],correct:t.ids.filter(id=>votes[id]?.partner===(t.ids.find(p=>p!==id)??id))}))
 for(const t of outcomes)for(const id of t.correct){
  const {groups,words}=votes[id]
  groups.forEach((g,i)=>{
   const target=outcomes.find(o=>o!==t&&o.word===words[i]&&o.ids.length===g.length&&g.every(x=>o.ids.includes(x)))
   if(target&&!target.by.includes(id))target.by.push(id)
  })
 }
 const points={}
 for(const t of outcomes){
  t.exposed=t.by.length>=needed
  for(const id of t.ids)points[id]=t.exposed||!t.correct.includes(id)?0:t.correct.length===t.ids.length?2:1
 }
 return {teams:outcomes,votes,points,needed}
}
export {packs}
export const SEMI=1.5,FINAL=2
const validFactor=x=>typeof x==='number'&&x>0&&Number.isSafeInteger(Math.round(x*200))&&Number(x.toFixed(2))===x
// Points first, then the number of teams you helped expose. Equal on both is a tie.
export const rank=(a,b)=>b.points-a.points||b.hits-a.hits
function deal(s,m,ids){
 let {topic,custom,seconds,limit}=m
 check(typeof topic==="string")
 check(!s.round||limit===s.limit,"Reset to change match length")
 check([0,60,120,180].includes(seconds)&&[0,3,5,10].includes(limit))
 const needed=m.needed??(s.round?s.needed:2)
 check([1,2].includes(needed)&&(!s.round||needed===s.needed),'Exposure settings are locked until reset.')
 // Matches already under way keep the values they started with.
 const locked=s.multiplier??(s.boost?1.5:1),lockedSemi=s.semi??1
 const multiplier=m.multiplier??(s.round?locked:limit?FINAL:1)
 const semi=m.semi??(s.round?lockedSemi:limit?SEMI:1)
 check(validFactor(multiplier)&&validFactor(semi),'Use a positive multiplier with up to two decimals.')
 check(limit||multiplier===1&&semi===1,'Round multipliers need a fixed match.')
 check(!s.round||multiplier===locked&&semi===lockedSemi,'Multiplier settings are locked until reset.')
 let pool=topic==='Random'?Object.keys(topics):Object.hasOwn(packs,topic)?packs[topic]:null
 const excluded=m.excluded??[]
 check(Array.isArray(excluded)&&excluded.length<=Object.keys(topics).length&&excluded.every(t=>Object.hasOwn(topics,t)),'Invalid exclusions.')
 if(pool)pool=pool.filter(t=>!excluded.includes(t))
 check(!pool||pool.length,'No topics available. Adjust exclusions.')
 check(pool||!excluded.includes(topic),'This topic is excluded.')
 if(pool)topic=shuffle(pool).find(k=>k!==s.topic)||pool[0]
 let words
 if(topic==='Custom'){
  check(typeof custom==='string'&&custom.length<=1500)
  words=custom.split(',').map(x=>x.trim().normalize().replace(/ +/g,' ').toLowerCase())
  check(words.length===24&&words.every(x=>/^[\p{L}\p{N}][\p{L}\p{N} '-]{0,27}$/u.test(x))&&new Set(words).size===words.length,'Use exactly 24 distinct words of 1–28 characters.')
 }else{check(Object.hasOwn(topics,topic));words=topics[topic]}
 let n=ids.length
 check(m.roster===undefined||m.roster===n,'Player count changed. Review teams and start again.')
 let mode=m.mode??(n<=4?'Random':layouts(n)[0])
 let choices=options(n,mode)
 check(choices.length,'Select a valid team layout.')
 check(words.length===24)
 const sizes=choices[random(choices.length)].split('+').map(Number)
 s.board=shuffle(words).slice(0,16)
 const deck=shuffle(s.board).sort((a,b)=>Number(s.recent.includes(a))-Number(s.recent.includes(b)))
 let players=shuffle(ids)
 s.teams=sizes.map((size,i)=>({ids:players.splice(0,size),word:deck[i]}))
 s.settings={mode,topic:m.topic,seconds,limit,multiplier,semi,needed,excluded,...(m.topic==='Custom'?{custom}: {})}
 s.canReroll=!!m.guard&&m.topic!=='Custom'&&(pool??Object.keys(topics).filter(t=>!excluded.includes(t))).length>1
 s.mode=mode;s.dealId=crypto.randomUUID()
 Object.assign(s,{multiplier,semi,boost:false,ids,topic,needed,limit,seconds,phase:'Discussion',votes:{},result:null})
}
function stats(){return {points:0,wins:0,played:0,right:0,hits:0,voided:0,exposed:0,solo:0,soloWins:0,history:[]}}
function finish(s){
 check(s.phase==='Voting')
 let r=score(s.teams,s.votes,s.needed)
 r.weight=!s.limit?1:s.round+1===s.limit?(s.multiplier??(s.boost?1.5:1)):s.round+2===s.limit?s.semi??1:1
 if(r.weight!==1)for(let id of s.ids)r.points[id]*=r.weight
 for(let t of r.teams){
  s.recent=[t.word,...s.recent].slice(0,24)
  for(let id of t.ids){
   let p=s.players.find(x=>x.id===id),solo=t.ids.length===1,won=r.points[id]>0
   p.points=Number((p.points+r.points[id]).toFixed(2));p.played++;p.wins+=+won;p.solo+=+solo;p.soloWins+=+(solo&&won)
   p.right+=+t.correct.includes(id);p.exposed+=+t.exposed
   p.hits+=r.teams.filter(o=>o.exposed&&o.by.includes(id)).length
   if(!t.correct.includes(id))p.voided+=s.votes[id]?.groups.length||0
   p.history=[{word:t.word,partner:s.players.find(x=>x.id!==id&&t.ids.includes(x.id))?.name||'Solo'},...p.history].slice(0,5)
  }
 }
 if(s.limit&&s.round+1===s.limit){
  const ranked=s.players.filter(p=>p.played===s.limit)
  const best=ranked.slice().sort(rank)[0]
  r.leaders=ranked.filter(p=>!rank(p,best)).map(p=>p.id)
 }
 s.result=r;s.round++;s.phase='Results'
}
export function init(code){return {version:3,code,players:[],phase:'Lobby',rev:0,round:0,ids:[],recent:[],votes:{},limit:0}}
export function tick(s,now){
 let alive=s.players.filter(p=>!p.left&&now-p.seen<30000)
 if(alive.length&&!alive.some(p=>p.id===s.host)){s.host=alive[0].id;s.rev++}
 if(s.until&&now>=s.until){s.phase='Voting';s.until=0;s.rev++;complete(s)}
}
function complete(s){
 if(s.phase!=='Voting')return
 const active=s.ids.filter(id=>!s.players.find(p=>p.id===id).left)
 if(!active.length)clearRound(s)
 else if(active.every(id=>s.votes[id]))finish(s)
 else return
 s.rev++
}
// The display has no seat, cannot advance the room and never receives private votes.
export function watch(s,now){
 const {phase,round,limit,topic,until,board,code}=s
 const players=s.players.filter(p=>!p.left).map(p=>({name:p.name,points:p.points,hits:p.hits,played:p.played}))
 const active=s.players.filter(p=>s.ids.includes(p.id)&&(!p.left||s.votes[p.id]))
 const teams=phase==='Results'?s.result.teams.map(t=>({word:t.word,exposed:t.exposed,
  members:t.ids.map(id=>({name:s.players.find(p=>p.id===id).name,score:s.result.points[id]}))})):undefined
 return {phase,round,limit,code,players,teams,now,until,topic:phase==='Lobby'?null:topic,board:phase==='Lobby'?null:board,
  total:active.length,voted:active.filter(p=>s.votes[p.id]).length}
}
function rerollPool(s){
 if(!['Discussion','Voting'].includes(s.phase)||!s.settings||s.settings.topic==='Custom')return []
 const {topic,excluded}=s.settings
 return (packs[topic]??Object.keys(topics)).filter(t=>t!==s.topic&&!excluded.includes(t))
}
// Before the first reveal anyone can see, the host rerolls freely. Afterwards it
// takes force (Room settings), which redeals the round and discards its votes.
function reroll(s,{force,guard},now){
 check(force||s.phase==='Discussion'&&s.canReroll,'A card is already open or the topic is locked.')
 const pool=rerollPool(s)
 check(pool.length,'No other topics available.')
 s.topic=pool[random(pool.length)]
 s.board=shuffle(topics[s.topic]).slice(0,16)
 const deck=shuffle(s.board).sort((a,b)=>Number(s.recent.includes(a))-Number(s.recent.includes(b)))
 s.teams.forEach((team,i)=>team.word=deck[i])
 s.dealId=crypto.randomUUID()
 s.canReroll=!!guard
 s.phase='Discussion';s.votes={}
 s.until=s.seconds?now+s.seconds*1000:0
}
export function act(s,m,now){
 // Migrate saved filters without disturbing cards already dealt.
 if(s.settings){
  const cfg=s.settings
  cfg.excluded=cfg.excluded.filter(t=>Object.hasOwn(topics,t))
  if(cfg.topic!=='Custom'&&!Object.hasOwn(topics,cfg.topic)&&!Object.hasOwn(packs,cfg.topic))cfg.topic='Random'
  if(packs[cfg.topic]?.every(t=>cfg.excluded.includes(t)))cfg.topic='Random'
  if(cfg.excluded.length===Object.keys(topics).length)cfg.excluded=[]
 }
 let p=s.players.find(x=>x.key===m.key),op=m.op
 if(op==='join'&&!p){
  check(s.players.length<20,'Room full')
  let name=m.name?.normalize('NFKC').trim().replace(/ +/g,' ')
  check(/^[\p{L}\p{N}][\p{L}\p{N} ._'-]{0,17}$/u.test(name),'Use a name of 1–18 letters or numbers.')
  check(!s.players.some(q=>q.name.toUpperCase()===name.toUpperCase()),'Name already taken')
  p={id:crypto.randomUUID(),key:m.key,name,seen:now,...stats()}
  s.players.push(p);s.host??=p.id
 }
 check(p,'Session unavailable')
 if(p.left&&op!=='join')return {left:true}
 p.seen=now;p.left=false
 tick(s,now)
 let active=['Discussion','Voting'].includes(s.phase)
 if(op==='reveal'){
  check(active&&s.ids.includes(p.id)&&s.dealId===m.dealId,'Round changed. Tap again.')
  if(s.canReroll){s.canReroll=false;s.rev++}
 }else if(!['sync','join'].includes(op)){
  // A host handoff or another player leaving must not discard a ballot.
  // A deal ID cannot be reused after a cancellation, rematch or new round.
  if(op==='vote'&&m.dealId!==undefined){
   check(s.phase==='Voting'&&!!s.dealId&&s.dealId===m.dealId,'Voting has ended for that round.')
  }else check(m.rev===s.rev,'State changed. Please retry.')
  if(op==='leave'){
   p.left=true;complete(s)
   if(s.host===p.id)s.host=s.players.filter(q=>!q.left).sort((a,b)=>b.seen-a.seen)[0]?.id
   s.rev++
   return {left:true}
  }
  if(op==='vote'){
   check(s.phase==='Voting'&&!s.votes[p.id])
   s.votes[p.id]=validate(s.ids,p.id,m,s.mode,s.board,s.teams.find(t=>t.ids.includes(p.id))?.word)
   complete(s)
  }else{
   check(p.id===s.host,'Host only')
   switch(op){
    case 'start':
     check(s.phase==='Lobby'&&(!s.limit||s.round<s.limit))
     let ids=s.players.filter(q=>!q.left).map(q=>q.id)
     check(ids.length>=3,'Need three players')
     deal(s,m,ids);s.until=s.seconds?now+s.seconds*1000:0;break
    case 'reroll':reroll(s,m,now);break
    case 'rematch':{
     check(s.phase==='Results'&&s.limit&&s.round===s.limit&&s.settings,'Return to the lobby first.')
     const ids=s.players.filter(q=>!q.left).map(q=>q.id)
     check(ids.length>=3,'Need at least three players.')
     const opts={...s.settings}
     if(!options(ids.length,opts.mode).length)opts.mode=ids.length<=4?'Random':layouts(ids.length)[0]
     const fresh={...s,round:0}
     deal(fresh,{...opts,guard:m.guard},ids)
     Object.assign(s,fresh)
     s.players.forEach(q=>Object.assign(q,stats()))
     s.until=s.seconds?now+s.seconds*1000:0
     break
    }
    case 'open':check(s.phase==='Discussion');s.phase='Voting';s.until=0;complete(s);break
    
    case 'cancel':check(active);clearRound(s);break
    case 'next':check(s.phase==='Results'&&(!s.limit||s.round<s.limit));clearRound(s);break
    case 'reset':check(!active);s.settings=null;clearRound(s);s.round=0;s.limit=0;s.boost=false;s.multiplier=1;s.semi=1;s.players.forEach(q=>Object.assign(q,stats()));break
    case 'remove':check(!active&&s.phase==='Lobby'&&m.id!==p.id&&s.players.some(q=>q.id===m.id));s.players=s.players.filter(q=>q.id!==m.id);break
    case 'close':s.closed=true;break
    default:check(false)
   }
   s.rev++
  }
 }
 const hasCard=s.ids.includes(p.id)&&['Discussion','Voting'].includes(s.phase)
 if(hasCard&&s.canReroll&&(!m.guard||s.phase==='Voting')){s.canReroll=false;s.rev++}
 let {code,phase,round,topic,host,rev,ids,result,until,needed,limit,seconds}=s
 return {semi:s.semi??1,redeal:s.host===p.id&&!!rerollPool(s).length,canReroll:phase==='Discussion'&&!!s.canReroll,settings:s.host===p.id?s.settings:undefined,multiplier:s.multiplier??(s.boost?1.5:1),board:s.board,boost:!!s.boost,dealId:s.dealId,mode:s.mode,code,phase,round,topic,host,rev,ids,result,until,needed,limit,seconds,now,me:p.id,
 word:hasCard&&!s.canReroll?s.teams.find(t=>t.ids.includes(p.id))?.word:undefined,
 players:s.players.map(({key,seen,...q})=>({...q,online:!q.left&&now-seen<15000,submitted:!!s.votes[q.id]}))}
}
function clearRound(s){Object.assign(s,{phase:'Lobby',dealId:null,board:null,mode:null,teams:[],ids:[],votes:{},result:null,until:0})}
