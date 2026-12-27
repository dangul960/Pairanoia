import {layouts,options,remaining,threshold} from './layouts.mjs'
import {topics} from './words.mjs'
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
export function validate(ids,id,{partner,groups},mode=layouts(ids.length)[0]){
 let used=new Set([id])
 function take(p){check(ids.includes(p)&&!used.has(p));used.add(p)}
 check(ids.includes(id)&&Array.isArray(groups)&&groups.length<ids.length)
 if(partner===null)check(!groups.length)
 else if(partner!==id)take(partner)
 for(let g of groups){
  check(Array.isArray(g)&&[1,2].includes(g.length))
  g.forEach(take)
 }
 if(partner!==null)check(remaining(ids.length,mode,partner===id?1:2,groups).valid)
 return {partner,groups}
}
export function score(teams,votes){
 let outcomes=teams.map(t=>({...t,by:[],correct:t.ids.filter(id=>votes[id]?.partner===(t.ids.find(p=>p!==id)??id))}))
 for(let t of outcomes)for(let id of t.correct)for(let g of votes[id].groups){
  let target=outcomes.find(o=>o!==t&&o.ids.length===g.length&&g.every(i=>o.ids.includes(i)))
  if(target)target.by.push(id)
 }
 let needed=threshold(teams.reduce((n,t)=>n+t.ids.length,0))
 let points={}
 for(let t of outcomes){
  t.by=[...new Set(t.by)]
  t.exposed=t.by.length>=needed
  for(let id of t.ids){
   points[id]=!t.correct.includes(id)?-2:t.exposed?-1:t.correct.length===t.ids.length?2:0
  }
 }
 return {teams:outcomes,votes,points,needed}
}
export const packs={Wild:['Animals','Ocean','Birds','Plants','Small creatures'],Travel:['Cities','Countries','Landscapes','At the airport','Transportation'],Food:['Meals','Kitchen','Breakfast','Fruit','Snacks','Desserts','Drinks','Produce','Bakery','Restaurant']}
function deal(s,m,ids){
 let {topic,difficulty,custom,seconds,limit}=m
 check(typeof topic==="string")
 check(!s.round||limit===s.limit,"Reset to change match length")
 check(['Easy','Standard','Challenging'].includes(difficulty)&&[0,60,120,180].includes(seconds)&&[0,3,5,10].includes(limit))
 const boost=m.boost??(s.round?!!s.boost:false)
 check(typeof boost==='boolean'&&(!boost||limit>0),'A boosted final needs a fixed match.')
 check(!s.round||boost===!!s.boost,'Final round settings are locked until reset.')
 let pool=topic==='Random'?Object.keys(topics):Object.hasOwn(packs,topic)?packs[topic]:null
 if(pool)topic=shuffle(pool).find(k=>k!==s.topic)||pool[0]
 let words
 if(topic==='Custom'){
  check(typeof custom==='string'&&custom.length<=1500)
  words=custom.split(',').map(x=>x.trim().normalize().replace(/ +/g,' ').toLowerCase())
  check(words.every(x=>/^[\p{L}\p{N}][\p{L}\p{N} '-]{0,27}$/u.test(x))&&new Set(words).size===words.length,'Use distinct words of 1–28 characters.')
 }else{check(Object.hasOwn(topics,topic));words=topics[topic]}
 let n=ids.length
 check(m.roster===undefined||m.roster===n,'Player count changed. Review teams and start again.')
 let mode=m.mode??(n<=4?'Random':layouts(n)[0])
 let choices=options(n,mode)
 check(choices.length,'Select a valid team layout.')
 // Check capacity against every possible layout, never just the hidden draw.
 let required=Math.max(...choices.map(x=>x.split('+').length))
 check(words.length>=required,'Add at least '+required+' distinct words.')
 let sizes=choices[random(choices.length)].split('+').map(Number)
 let count=sizes.length
 if(difficulty==='Easy')words=words.slice(0,Math.max(count,20))
 let recent=w=>s.recent.includes(w)
 if(difficulty==='Challenging'){
  let blocks=[]
  for(let i=0;i+count<=words.length;i+=Math.max(1,count>>1))blocks.push(words.slice(i,i+count))
  words=shuffle(blocks).sort((a,b)=>a.filter(recent).length-b.filter(recent).length)[0]
 }
 let deck=shuffle(words).sort((a,b)=>recent(a)-recent(b))
 let players=shuffle(ids)
 s.teams=sizes.map((size,i)=>({ids:players.splice(0,size),word:deck[i]}))
 s.mode=mode;s.dealId=crypto.randomUUID()
 Object.assign(s,{boost,ids,topic,difficulty,limit,seconds,phase:'Discussion',votes:{},result:null})
}
function stats(){return {points:0,wins:0,played:0,right:0,hits:0,voided:0,exposed:0,solo:0,soloWins:0,history:[]}}
function finish(s){
 check(s.phase==='Voting')
 let r=score(s.teams,s.votes)
 r.weight=s.boost&&s.round+1===s.limit?1.5:1
 if(r.weight!==1)for(let id of s.ids)r.points[id]*=r.weight
 for(let t of r.teams){
  s.recent=[t.word,...s.recent].slice(0,24)
  for(let id of t.ids){
   let p=s.players.find(x=>x.id===id),solo=t.ids.length===1,won=r.points[id]>0
   p.points+=r.points[id];p.played++;p.wins+=+won;p.solo+=+solo;p.soloWins+=+(solo&&won)
   p.right+=+t.correct.includes(id);p.exposed+=+t.exposed
   p.hits+=r.teams.filter(o=>o.by.includes(id)).length
   if(!t.correct.includes(id))p.voided+=s.votes[id]?.groups.length||0
   p.history=[{word:t.word,partner:s.players.find(x=>x.id!==id&&t.ids.includes(x.id))?.name||'Solo'},...p.history].slice(0,5)
  }
 }
 if(s.limit&&s.round+1===s.limit){
  const ranked=s.players.filter(p=>p.played===s.limit)
  const best=Math.max(...ranked.map(p=>p.points))
  r.leaders=ranked.filter(p=>p.points===best).map(p=>p.id)
 }
 s.result=r;s.round++;s.phase='Results'
}
export function init(code){return {version:2,code,players:[],phase:'Lobby',rev:0,round:0,ids:[],recent:[],votes:{},limit:0}}
export function tick(s,now){
 let alive=s.players.filter(p=>!p.left&&now-p.seen<30000)
 if(alive.length&&!alive.some(p=>p.id===s.host)){s.host=alive[0].id;s.rev++}
 if(s.until&&now>=s.until){s.phase='Voting';s.until=0;s.rev++}
}
export function act(s,m,now){
 let p=s.players.find(x=>x.key===m.key),op=m.op
 if(op==='join'&&!p){
  check(s.players.length<20,'Room full')
  let name=m.name?.trim().normalize().replace(/ +/g,' ')
  check(/^[\p{L}\p{N}][\p{L}\p{N} ._'-]{0,17}$/u.test(name),'Use a name of 1–18 letters or numbers.')
  check(!s.players.some(q=>q.name.toLowerCase()===name.toLowerCase()),'Name already taken')
  p={id:crypto.randomUUID(),key:m.key,name,seen:now,...stats()}
  s.players.push(p);s.host??=p.id
 }
 check(p,'Session unavailable')
 if(p.left&&op!=='join')return {left:true}
 p.seen=now;p.left=false
 tick(s,now)
 let active=['Discussion','Voting'].includes(s.phase)
 if(!['sync','join'].includes(op)){
  // A host handoff or another player leaving must not discard a ballot.
  // A deal ID cannot be reused after a cancellation, rematch or new round.
  if(op==='vote'&&m.dealId!==undefined){
   check(s.phase==='Voting'&&!!s.dealId&&s.dealId===m.dealId,'Voting has ended for that round.')
  }else check(m.rev===s.rev,'State changed. Please retry.')
  if(op==='leave'){
   p.left=true
   if(s.host===p.id)s.host=s.players.filter(q=>!q.left).sort((a,b)=>b.seen-a.seen)[0]?.id
   s.rev++
   return {left:true}
  }
  if(op==='vote'){
   check(s.phase==='Voting'&&!s.votes[p.id])
   s.votes[p.id]=validate(s.ids,p.id,m,s.mode)
   if(s.ids.every(id=>s.votes[id])){finish(s);s.rev++}
  }else{
   check(p.id===s.host,'Host only')
   switch(op){
    case 'start':
     check(s.phase==='Lobby'&&(!s.limit||s.round<s.limit))
     let ids=s.players.filter(q=>!q.left).map(q=>q.id)
     check(ids.length>=3,'Need three players')
     deal(s,m,ids);s.until=s.seconds?now+s.seconds*1000:0;break
    case 'open':check(s.phase==='Discussion');s.phase='Voting';s.until=0;break
    case 'finish':finish(s);break
    case 'cancel':check(active);clearRound(s);break
    case 'next':check(s.phase==='Results'&&(!s.limit||s.round<s.limit));clearRound(s);break
    case 'reset':check(!active);clearRound(s);s.round=0;s.limit=0;s.boost=false;s.players.forEach(q=>Object.assign(q,stats()));break
    case 'remove':check(!active&&s.phase==='Lobby'&&m.id!==p.id&&s.players.some(q=>q.id===m.id));s.players=s.players.filter(q=>q.id!==m.id);break
    case 'close':s.closed=true;break
    default:check(false)
   }
   s.rev++
  }
 }
 let {code,phase,round,topic,host,rev,ids,result,until,difficulty,limit,seconds}=s
 return {boost:!!s.boost,dealId:s.dealId,mode:s.mode,code,phase,round,topic,host,rev,ids,result,until,difficulty,limit,seconds,now,me:p.id,
 word:phase==='Discussion'?s.teams.find(t=>t.ids.includes(p.id))?.word:undefined,
 players:s.players.map(({key,seen,...q})=>({...q,online:!q.left&&now-seen<15000,submitted:!!s.votes[q.id]}))}
}
function clearRound(s){Object.assign(s,{phase:'Lobby',mode:null,teams:[],ids:[],votes:{},result:null,until:0})}
