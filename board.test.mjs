import assert from 'node:assert/strict'
import {init,act,score,validate,packs,watch} from './rounds.mjs'
import {topics} from './deck.mjs'
import {layouts} from './layouts.mjs'
const keys=Object.keys(topics)
assert.equal(keys.length,102)
for(const gone of ['Space','Hotel','Outerwear and uniforms'])assert(!keys.includes(gone),gone)
for(const [title,words] of Object.entries(topics)){
 assert.equal(words.length,24,title)
 assert.equal(new Set(words.map(w=>w.normalize('NFKC').trim().toLowerCase())).size,24,title)
 assert(words.every(w=>w.trim()===w&&w.length>0&&w.length<=28))
}
for(const title of Object.values(packs).flat())assert(topics[title],title)
const teams=[{ids:['a','b'],word:'one'},{ids:['c','d'],word:'two'},{ids:['e'],word:'three'}]
const votes={a:{partner:'b',groups:[['c','d'],['e']],words:['two','three']},b:{partner:'c',groups:[['a','d'],['e']],words:['four','three']},c:{partner:'d',groups:[['a','b'],['e']],words:['four','five']},d:{partner:'c',groups:[['a','b'],['e']],words:['five','four']},e:{partner:'e',groups:[['a','b'],['c','d']],words:['four','five']}}
assert.deepEqual(score(teams,votes,2).points,{a:1,b:0,c:2,d:2,e:2})
assert.deepEqual(score(teams,votes,1).points,{a:1,b:0,c:0,d:0,e:0})
votes.b.partner='a';votes.b.groups[0]=['c','d']
assert.deepEqual(score(teams,votes,2).points,{a:2,b:2,c:2,d:2,e:0})
votes.b.words[0]='two'
assert.deepEqual(score(teams,votes,2).points,{a:2,b:2,c:0,d:0,e:0})
const ids=['a','b','c','d','e']
for(const bad of [{partner:null,groups:[],words:[]},{partner:'b',groups:[],words:[]},{...votes.a,groups:[['b','c'],['e']]},{...votes.a,words:['two']},{...votes.a,words:['two','two']},{...votes.a,words:['one','two']},{...votes.a,words:['two','invalid']}]){
 assert.throws(()=>validate(ids,'a',bad,'2+2+1',['one','two','three'],'one'))
}
let rounds=0,ballots=0
for(let n=3;n<=20;n++){
 const s=init('ABCDEFG')
 const go=(i,op,data={})=>act(s,{op,key:'seat'+i,rev:s.rev,...data},500)
 const people=Array.from({length:n},(_,i)=>go(i,'join',{name:'P '+i}).me)
 if(n<20)assert.throws(()=>go(99,'join',{name:'  ｐ  0  '}),/taken/)
 for(let k=0;k<12;k++){
  const mode=n<=4?[...layouts(n),'Random'][k%(layouts(n).length+1)]:layouts(n)[0]
  const opts={topic:keys[rounds%keys.length],mode,limit:3,seconds:0,multiplier:[2.25,1,0.75,3][Math.floor(k/3)],semi:[1.5,1,2,1.25][Math.floor(k/3)],needed:Math.floor(k/3)%2+1}
  if(!k)for(const multiplier of [0,-1,1.234,Infinity])assert.throws(()=>go(0,"start",{...opts,multiplier}))
  const start=go(0,'start',opts)
  assert.equal(new Set(start.board).size,16)
  assert(start.board.every(w=>topics[opts.topic].includes(w)))
  assert(s.teams.every(t=>start.board.includes(t.word)))
  assert.equal(new Set(s.teams.map(t=>t.word)).size,s.teams.length)
  assert(!start.teams&&!start.votes&&!start.result)
  go(0,'open')
  assert.throws(()=>go(0,'finish'))
  for(const [i,id] of people.entries()){
   const mine=s.teams.find(t=>t.ids.includes(id)),others=s.teams.filter(t=>t!==mine)
   const wrong=s.board.filter(w=>w!==mine.word)
   const ballot={dealId:start.dealId,partner:mine.ids.find(x=>x!==id)??id,groups:others.map(t=>t.ids),words:others.map(t=>k%2?t.word:wrong.splice(wrong.findIndex(w=>w!==t.word),1)[0])}
   if(i===0)assert.throws(()=>go(i,'vote',{...ballot,dealId:'old'}))
   go(i,'vote',ballot);ballots++
   assert.throws(()=>go(i,'vote',ballot))
  }
  assert.equal(s.phase,'Results')
  for(const t of s.teams)for(const id of t.ids)assert.equal(s.result.points[id],k%2&&n-t.ids.length>=opts.needed?0:2*[1,opts.semi,opts.multiplier][s.round-1])
  const end=s.round===3
  go(0,end?'reset':'next')
  if(!end)assert.throws(()=>go(0,'start',{...opts,multiplier:7}))
  if(!end)assert.throws(()=>go(0,'start',{...opts,needed:3-opts.needed}))
  rounds++
 }
}
console.log({rounds,ballots,topics:keys.length})
{
 const s=init('ABCDEFG')
 const go=(key,op,args={})=>act(s,{key,name:key,op,rev:s.rev,...args},100)
 const [a,b,c]=['A','B','C'].map(k=>go(k,'join').me)
 go('A','start',{limit:5,mode:'1+1+1',topic:'Songs',seconds:0})
 go('A','open')
 const [x,y,z]=[a,b,c].map(i=>s.teams.find(t=>t.ids.includes(i)).word)
 go('A','vote',{partner:a,groups:[[b],[c]],words:[y,z]})
 go('B','vote',{partner:b,groups:[[a],[c]],words:[x,z]})
 assert.equal(s.phase,'Voting')
 assert.throws(()=>go('A','finish'))
 go('C','leave')
 assert.equal(s.phase,'Results')
 assert.deepEqual(s.result.points,{[a]:2,[b]:2,[c]:0})
 assert.deepEqual(s.players.map(p=>[p.right,p.exposed,p.hits,p.soloWins,p.solo]),[[1,0,1,1,1],[1,0,1,1,1],[0,1,0,0,1]])
 assert.equal(go('C','sync').left,true)
}
{
 const s=init('ABCDE23')
 const go=(key,op,data={})=>act(s,{key,op,name:key,guard:true,rev:s.rev,dealId:s.dealId,...data},100)
 for(const k of ['X','Y','Z'])go(k,'join')
 const excluded=keys.filter(t=>!['Science','History'].includes(t))
 const cfg={mode:'2+1',topic:'Random',excluded,limit:3,seconds:120,multiplier:1.75,semi:1.25,needed:1}
 assert.throws(()=>go('X','start',{...cfg,topic:'Food'}))
 assert.throws(()=>go('X','start',{...cfg,excluded:keys}))
 const start=go('X','start',cfg)
 assert(!start.word&&start.canReroll)
 const members=s.teams.map(t=>t.ids.slice())
 assert.throws(()=>go('Y','reroll'))
 const next=go('X','reroll')
 assert.notEqual(next.topic,start.topic)
 assert.deepEqual(new Set([next.topic,start.topic]),new Set(['Science','History']))
 assert.deepEqual(s.teams.map(t=>t.ids),members)
 assert.throws(()=>go('Z','reveal',{dealId:start.dealId}))
 const card=go('Y','reveal')
 assert(card.board.includes(card.word)&&!card.canReroll)
 assert.throws(()=>go('X','reroll'))
 const screen=JSON.parse(JSON.stringify(watch(s,100)))
 for(const k of ['teams','votes','word','me','settings','result'])assert(!(k in screen))
 assert.deepEqual(Object.keys(screen.players[0]).sort(),['hits','name','played','points'])
 for(let j=0;j<3;j++){
  if(j){go('X','next');go('X','start',cfg)}
  go('X','open')
  for(const p of s.players){
   const mine=s.teams.find(t=>t.ids.includes(p.id)),other=s.teams.find(t=>t!==mine)
   go(p.key,'vote',{partner:mine.ids.find(id=>id!==p.id)??p.id,groups:[other.ids],words:[other.word]})
  }
  assert.equal(watch(s,100).teams.length,2)
 }
 const again=go('X','rematch')
 assert.equal(again.round,0)
 assert.equal(again.phase,'Discussion')
 assert.deepEqual(again.settings,cfg)
 assert(again.players.every(p=>!p.points&&!p.played&&!p.history.length))
 console.log('Exclusions, display privacy, reroll locks and rematch passed')
}
{
 // Defaults: 1×, 1.5×, 2×. Ties on points break on teams exposed.
 const s=init('ABCDE45')
 const go=(key,op,data={})=>act(s,{key,op,name:key,guard:true,rev:s.rev,dealId:s.dealId,...data},100)
 for(const k of ['P','Q','R'])go(k,'join')
 const cfg={mode:'2+1',topic:'Random',limit:3,seconds:0,needed:1}
 const vote=(key,right)=>{
  const id=s.players.find(p=>p.key===key).id,mine=s.teams.find(t=>t.ids.includes(id)),other=s.teams.find(t=>t!==mine)
  go(key,'vote',{partner:mine.ids.find(x=>x!==id)??id,groups:[other.ids],words:[right?other.word:s.board.find(w=>w!==mine.word&&w!==other.word)]})
 }
 for(const weight of [1,1.5,2]){
  go('P','start',cfg);go('P','open')
  for(const k of ['P','Q','R'])vote(k,false)
  assert.equal(s.result.weight,weight)
  for(const p of s.players)assert.equal(s.result.points[p.id],2*weight)
  if(s.round<3)go('P','next')
 }
 assert.equal(s.result.leaders.length,3)
 go('P','rematch')
 assert.deepEqual([s.settings.semi,s.settings.multiplier],[1.5,2])
 for(let j=0;j<3;j++){
  if(j){go('P','next');go('P','start',cfg)}
  go('P','open')
  for(const k of ['P','Q','R'])vote(k,false)
 }
 s.phase='Voting';s.round=2;s.votes={}
 s.players.forEach(p=>Object.assign(p,{points:5,played:2,hits:0}))
 s.players[1].hits=2
 for(const k of ['P','Q','R'])vote(k,false)
 assert.deepEqual(s.result.leaders,[s.players[1].id])
 // Room-settings reroll works after cards are open and mid-vote.
 go('P','reset');go('P','start',cfg);go('P','reveal')
 assert.throws(()=>go('P','reroll'),/already open/)
 go('P','open');vote('Q',true)
 assert.throws(()=>go('Q','reroll',{force:true}),/Host only/)
 const before=s.dealId,teams=s.teams.map(t=>t.ids.slice()),topic=s.topic
 const next=go('P','reroll',{force:true})
 assert(next.redeal&&next.phase==='Discussion'&&next.round===0&&next.topic!==topic)
 assert.notEqual(s.dealId,before)
 assert.deepEqual(s.teams.map(t=>t.ids),teams)
 assert.deepEqual(s.votes,{})
 assert.throws(()=>go('Q','vote',{dealId:before,partner:s.ids[0],groups:[],words:[]}),/ended/)
 console.log('Default multipliers, tiebreak and mid-round reroll passed')
}
