// Run on local Wrangler. Fresh clients, parallel submissions and a full room.
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
const keys=Array.from({length:21},()=>randomBytes(32).toString('hex'))
let code
async function request(i,op='sync',args={}){
 const r=await fetch('http://localhost:8787/api',{method:'POST',body:JSON.stringify({v:3,code,op,key:keys[i],name:'Player '+i,...args})})
 return r.json()
}
let h=await request(0,'create')
code=h.code
const all=Array.from({length:20},(_,i)=>i)
let seats=[h,...await Promise.all(all.slice(1).map(i=>request(i,'join')))]
assert.deepEqual(seats.filter(x=>x.error).map(x=>x.error),[])
assert.equal(new Set(seats.map(p=>p.me)).size,20)
assert.match((await request(20,'join')).error,/full/)
for(let j=0;j<3;j++){
 h=await request(0)
 let v=await request(0,'start',{topic:'Random',limit:3,boost:true,seconds:0,needed:2,roster:20,rev:h.rev})
 assert.equal(v.ids.length,20)
 const views=await Promise.all(all.map(i=>request(i)))
 assert.equal(new Set(views.map(p=>p.word)).size,10)
 for(let x of views)assert(!x.votes&&!x.teams&&!x.result&&!x.players.some(p=>p.key))
 const {rev,dealId}=await request(0,'open',{rev:v.rev})
 const teams=[...new Set(views.map(p=>p.word))].map(w=>views.filter(p=>p.word===w).map(p=>p.me))
 function vote(i){
  let id=views[i].me
  let t=teams.find(t=>t.includes(id))
  const groups=teams.filter(x=>x!==t)
  const words=groups.map(g=>views.find(x=>x.me===g[0]).word)
  if(j===1)words.push(words.shift())
  return request(i,'vote',{partner:t.find(p=>p!==id),groups,words,rev,dealId})
 }
 let res=await Promise.all([...all,...all].map(vote))
 assert.equal(res.filter(x=>x.error).length,20)
 assert.equal(res.filter(x=>x.result).length,1)
 let end=await request(0)
 assert.equal(end.round,j+1)
 assert(end.players.every(p=>p.points===[0,2,2][j]))
 assert((await request(0,'finish',{rev})).error)
 if(j<2)await request(0,'next',{rev:end.rev})
 else{
  assert.equal(end.result.leaders.length,20)
  assert((await request(0,'close',{rev:end.rev})).closed)
 }
}
console.log('20 players, 120 simultaneous/retried submissions over three rounds, exactly 60 accepted')
