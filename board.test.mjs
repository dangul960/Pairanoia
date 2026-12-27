import assert from 'node:assert/strict'
import {init,act,score,validate,packs} from './rounds.mjs'
import {topics} from './deck.mjs'
import {layouts} from './layouts.mjs'
const keys=Object.keys(topics)
assert.equal(keys.length,64)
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
  const opts={topic:keys[rounds%keys.length],mode,limit:3,seconds:0,multiplier:[2.25,1,0.75,3][Math.floor(k/3)],needed:Math.floor(k/3)%2+1}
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
  for(const t of s.teams)for(const id of t.ids)assert.equal(s.result.points[id],k%2&&n-t.ids.length>=opts.needed?0:s.round===3?2*opts.multiplier:2)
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
