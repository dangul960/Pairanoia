// Long matches through the real state machine and a separate scoring oracle.
import assert from 'node:assert/strict'
import {init,act} from './engine.mjs'
import {layouts} from './layouts.mjs'
let seed=557,rounds=0,ballots=0
const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
function shuffle(ids){
 let a=ids.slice()
 for(let i=a.length-1;i>0;i--){let j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}
 return a
}
for(let n=3;n<=20;n++){
 let s=init('ABCDEFG')
 let now=100
 function run(key,op,fields={}){return act(s,{key,name:'P'+key,op,rev:s.rev,...fields},now)}
 const keys=Array.from({length:n},(_,k)=>k)
 const ids=keys.map(k=>run(k,'join').me)
 for(let trial=0;trial<12;trial++){
  const limit=[3,5,10][trial%3]
  let totals=Array(n).fill(0)
  for(let j=0;j<limit;j++){
   rounds++
   let options=layouts(n)
   if(n<5)options.push('Random')
   let mode=options[(trial+j)%options.length]
   const config={boost:trial>=6,topic:'Random',seconds:0,difficulty:['Easy','Standard','Challenging'][trial%3],mode,limit,roster:n}
   run(0,'start',config)
   let words=keys.map(k=>{
    let v=run(k,'sync')
    assert(v.word&&!v.teams&&!v.votes&&!v.result)
    return v.word
   })
   let teams=[...new Set(words)].map(w=>keys.filter(k=>words[k]===w))
   assert.equal(teams.length,s.teams.length)
   let mate=keys.map(k=>keys.find(i=>i!==k&&words[i]===words[k])??k)
   let v=run(0,'open'),rev=v.rev
   const order=shuffle(keys),all=[]
   if(j%4===1)order.pop()
   for(let k of order){
    let pick=mate[k],rest=teams.filter(t=>!t.includes(k))
    if(random()<.35){
     let perm=shuffle(keys)
     let guessed=teams.map(t=>perm.splice(0,t.length))
     pick=guessed.find(t=>t.includes(k)).find(i=>i!==k)??k
     rest=guessed.filter(t=>!t.includes(k))
    }
    let guesses=rest.filter(()=>random()<.45)
    if(random()<.05){pick=null;guesses=[]}
    let ballot={partner:pick===null?null:ids[pick],groups:guesses.map(t=>shuffle(t).map(i=>ids[i]))}
    let state=run(k,'vote',ballot);ballots++
    if(state.phase==='Voting')assert(!state.word&&!state.votes&&!state.result)
    assert.throws(()=>run(k,'vote',ballot))
    all[k]={correct:pick===mate[k],guesses}
   }
   if(order.length<n)run(0,'finish')
   assert.equal(s.round,j+1)
   for(let t of teams){
    const count=all.filter((vote,k)=>vote?.correct&&!t.includes(k)&&vote.guesses.some(g=>t.length===g.length&&t.every(x=>g.includes(x)))).length
    for(let k of t){
     let delta=!all[k]?.correct?-2:count>=(n>=6?2:1)?-1:t.every(x=>all[x]?.correct)?2:0
     if(trial>=6&&j===limit-1)delta*=1.5
     totals[k]+=delta
     assert.equal(s.result.points[ids[k]],delta)
     assert.equal(s.players[k].points,totals[k])
    }
   }
   assert.throws(()=>run(0,'finish',{rev}));assert.throws(()=>run(0,'finish'))
   if(j<limit-1)run(0,'next')
  }
  run(0,'reset');assert(s.players.every(p=>p.played===0&&p.points===0))
 }
}
console.log({rounds,ballots,players:'3–20',matches:216})
