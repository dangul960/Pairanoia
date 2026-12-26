import test from 'node:test'
import a from 'node:assert/strict'
import {act,init,score,validate} from './engine.mjs'
import {topics} from './words.mjs'
const start={topic:'Random',difficulty:'Standard',seconds:0,limit:0}
function setup(n){
 let s=init('ABCDEFG')
 let doIt=(key,op,m={},now=1)=>act(s,{key,op,rev:s.rev,name:'P'+key,...m},now)
 for(let i=0;i<n;i++)doIt(i,'join')
 return [s,doIt]
}
test('51 topics, 2040 distinct within topic',()=>{
 a.equal(Object.keys(topics).length,51)
 for(let w of Object.values(topics))a.equal(new Set(w.map(x=>x.toLowerCase())).size,40)
})
test('all sizes, private views, duplicate names, custom validation',()=>{
 for(let n=3;n<=20;n++){
 let [s,d]=setup(n)
 a.throws(()=>d(99,'join',{name:'p0'}))
 a.throws(()=>d(0,'start',{...start,topic:'Custom',custom:'cat,Cat'}))
 a.throws(()=>d(0,'start',{...start,topic:'Custom',custom:'cat'}))
 let v=d(0,'start',start)
 a(!v.teams&&!v.votes&&v.word)
 a.equal(new Set(s.teams.map(t=>t.word)).size,Math.ceil(n/2))
 a.equal(new Set(s.teams.flatMap(t=>t.ids)).size,n)
 a.equal(s.teams.filter(t=>t.ids.length===1).length,n%2)
 d(0,'cancel');a.equal(s.round,0)
 }
})
test('invalid ballots',()=>{
 for(let [n,partner,groups] of [[4,0,[]],[4,1,[[2]]],[5,0,[[1]]],[5,1,[[2],[3]]],[6,1,[[2,3],[3,4]]],[4,1,[[0,2]]],[4,1,[[2,1]]],[4,1,[[2,9]]],[4,null,[[2,3]]],[3,1,[[2],[2]]]]){
 a.throws(()=>validate(Array.from({length:n},(_,i)=>i),0,{partner,groups}))
 }
 validate([0,1,2,3,4],0,{partner:1,groups:[[2],[3,4]]})
})
test('exhaustive full/partial/abstained ballots for 3 and 4 by symmetry',()=>{
 for(let n of [3,4]){
 let ids=Array.from({length:n},(_,i)=>i),teams=[{ids:[0,1]},{ids:ids.slice(2)}]
 let options=ids.map(id=>[null,...ids.filter(p=>p!==id||n%2)].flatMap(partner=>{
 let rest=ids.filter(x=>x!==id&&x!==partner)
 return (partner===null?[[]]:[[],[rest]]).map(groups=>validate(ids,id,{partner,groups}))
 }))
 let votes={}
 function visit(i){
 if(i<n){for(let v of options[i]){votes[i]=v;visit(i+1)}return}
 let good=ids.map(id=>votes[id].partner===(n===3&&id===2?2:id^1))
 let eligible=teams.map(t=>t.ids.every(id=>good[id])&&!ids.some(x=>!t.ids.includes(x)&&good[x]&&votes[x].groups.length))
 let expected=eligible[1]&&(n===3||!eligible[0])?teams[1].ids:eligible[0]&&!eligible[1]?[0,1]:[]
 a.deepEqual(score(teams,votes).winners,expected)
 }
 visit(0)
 }
})
test('exposure survives elimination, wrong self voids guesses',()=>{
 let ts=[[1,2],[3,4],[5,6]].map(ids=>({ids}))
 let r=score(ts,{1:{partner:2,groups:[[3,4]]},3:{partner:4,groups:[[1,2]]},4:{partner:5,groups:[[1,2]]}})
 a.deepEqual(r.teams.map(t=>t.by),[[3],[1],[]])
})
test('rejoin, timed voting, host loss, early close and stale writes',()=>{
 let [s,d]=setup(5)
 let v=d(0,'start',{...start,seconds:60})
 a.equal(v.word,d(0,'sync').word)
 let q=d(1,'sync',{},61002)
 a.equal(q.host,q.me);a.equal(q.phase,'Voting')
 a.throws(()=>d(0,'finish',{},61003))
 d(1,'finish',{},61003);a.equal(s.round,1)
 a.throws(()=>d(1,'finish',{rev:q.rev},61004))
})
test('two rounds, exactly once, reset',()=>{
 let [s,d]=setup(5)
 for(let i=1;i<=2;i++){
 d(0,'start',start);d(0,'open')
 for(let p of s.players)d(p.key,'vote',{partner:s.teams.find(t=>t.ids.includes(p.id)).ids.find(id=>id!==p.id)||p.id,groups:[]})
 a.equal(s.players.reduce((a,p)=>a+p.wins,0),i)
 a.throws(()=>d(0,'finish'));d(0,'next')
 }
 d(0,'reset');a.equal(s.round,0);a(s.players.every(p=>!p.wins))
})
test('expired rooms become unavailable',async()=>{
 const {Room}=await import('./worker.mjs')
 let saved={active:Date.now()-21600001}
 let room=new Room({blockConcurrencyWhile:f=>f(),storage:{get:()=>saved,deleteAll:()=>{saved=null}}})
 let response=await room.fetch({json:()=>({op:'sync'})})
 a.equal(saved,null);a.equal((await response.json()).error,'Session unavailable')
})
