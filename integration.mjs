import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
let code,keys=Array.from({length:15},()=>randomBytes(32).toString('hex'))
async function call(i,op,rev=0,extra={}){
 return (await fetch('http://localhost:8787/api',{method:'POST',body:JSON.stringify({v:2,key:keys[i],name:'p'+i,code,op,rev,...extra})})).json()
}
code=(await call(0,'create')).code
let ids=Array.from({length:12},(_,i)=>i)
for(let i of ids.slice(1))assert((await call(i,'join')).me)
let settings={topic:'Animals',difficulty:'Standard',seconds:0,limit:0}
assert((await call(1,'start',0,settings)).error)
assert((await call(0,'start',0,settings)).word)
let all=await Promise.all(ids.map(i=>call(i,'sync')))
assert.equal(new Set(all.map(x=>x.word)).size,6)
for(let x of all){assert(!x.teams&&!x.votes&&!x.result&&!x.players.some(p=>p.key))}
assert(!(await call(12,'join')).word)
assert((await call(14,'sync')).error)
assert((await call(0,'sync',1,{v:0})).error)
assert.equal((await call(0,'open',1)).phase,'Voting')
let vote=i=>call(i,'vote',2,{partner:all.find(y=>y.word===all[i].word&&y.me!==all[i].me).me,groups:[],wins:100})
assert((await call(12,'vote',2,{partner:null,groups:[]})).error)
assert((await call(0,'vote',2,{partner:all[1].me,groups:[[all[1].me,all[3].me]]})).error)
await vote(0);assert((await vote(0)).error)
let view=await call(1,'sync')
assert(!view.votes&&!view.result&&!view.word)
await Promise.all(ids.slice(1).map(vote))
let result=await call(0,'sync')
assert(result.players.slice(0,12).every(p=>p.points===2)&&result.players[12].points===0)
assert((await call(0,'finish',2)).error)
await call(0,'next',3);await call(0,'start',4,settings);await call(0,'open',5)
await Promise.all([call(0,'finish',6),call(0,'finish',6)])
assert.equal((await call(0,'sync')).round,2)
console.log('12 + spectator passed')
