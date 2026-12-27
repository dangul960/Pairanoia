import {layouts} from './layouts.mjs'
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
 let v=d(0,'start',{...start,mode:layouts(n)[0]})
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
test('every fixed layout and hidden draws, custom capacity, duplicate-safe ballots',()=>{
 for(let n of [3,4]){
 let [s,d]=setup(n)
 for(let mode of [...layouts(n),'Random']){
 for(let i=0;i<(mode==='Random'?25:1);i++){
 let v=d(0,'start',{...start,mode})
 let draw=s.teams.map(t=>t.ids.length).join('+')
 a(layouts(n).includes(draw));a.equal(v.mode,mode)
 if(mode!=='Random')a.equal(draw,mode)
 a.equal(new Set(s.teams.map(t=>t.word)).size,s.teams.length)
 a(!v.teams&&!v.result&&!v.votes)
 d(0,'open')
 for(let p of s.players){
 let t=s.teams.find(t=>t.ids.includes(p.id))
 d(p.key,'vote',{partner:t.ids.find(id=>id!==p.id)||p.id,groups:s.teams.filter(g=>g!==t).map(g=>g.ids)})
 }
 a(Object.values(s.result.points).every(x=>x===-1));d(0,'next')
 }}
 a.throws(()=>d(0,'start',{...start,topic:'Custom',custom:'A,B',mode:'Random'}))
 a.throws(()=>d(0,'start',{...start,mode:'2+3'}))
 }
 let ids=[0,1,2,3]
 validate(ids,0,{partner:0,groups:[[1],[2,3]]},'1+2+1')
 validate(ids,0,{partner:1,groups:[[2],[3]]},'Random')
 validate(ids,0,{partner:0,groups:[[1],[2],[3]]},'Random')
 for(let groups of [[[1],[2],[3]],[[1],[1]],[[0,2]],[[1,2],[2]]])
 a.throws(()=>validate(ids,0,{partner:0,groups},'1+2+1'))
})
test('all small layouts and legal partial guesses, scored independently by exhaustive ballot combinations',()=>{
 for(let n of [3,4])for(let mode of layouts(n)){
 let ids=Array.from({length:n},(_,i)=>i),pool=ids.slice()
 let teams=mode.split('+').map(x=>({ids:pool.splice(0,+x)}))
 let choices=ids.map(id=>{
  let list=[{partner:null,groups:[]}]
  for(let partner of ids){
   let rest=ids.filter(x=>x!==id&&x!==partner)
   function add(left,groups){
    if(!left.length){
     try{list.push(validate(ids,id,{partner,groups},mode))}catch{}
     return
    }
    let [x,...r]=left
    add(r,groups);add(r,[...groups,[x]])
    for(let y of r)add(r.filter(z=>z!==y),[...groups,[x,y]])
   }
   add(rest,[])
  }
  return list
 })
 let votes={}
 function visit(i){
  if(i<n){for(let v of choices[i]){votes[i]=v;visit(i+1)}return}
  const r=score(teams,votes)
  const ok=ids.map(x=>votes[x].partner===(teams.find(t=>t.ids.includes(x)).ids.find(y=>y!==x)??x))
  for(let t of teams){
   let hit=ids.some(j=>ok[j]&&!t.ids.includes(j)&&votes[j].groups.some(g=>g.join()==t.ids.join()))
   for(let id of t.ids)a.equal(r.points[id],!ok[id]?-2:hit?-1:t.ids.every(x=>ok[x])?2:0)
  }
 }
 visit(0)
 }
})
test('two distinct valid voters from six, no stacking or retroactive disqualification',()=>{
 let teams=[[1,2],[3,4],[5,6]].map(ids=>({ids}))
 let vote=(partner,...groups)=>({partner,groups})
 let votes={1:vote(2,[3,4]),2:vote(1,[3,4]),3:vote(4,[1,2]),4:vote(5,[1,2]),5:vote(6)}
 let r=score(teams,votes)
 a.deepEqual(r.points,{1:2,2:2,3:-1,4:-2,5:0,6:-2})
 a.deepEqual(r.teams[0].by,[3])
 votes[4]=vote(3,[2,1])
 a.deepEqual(score(teams,votes).points,{1:-1,2:-1,3:-1,4:-1,5:0,6:-2})
 let solo=[...teams,{ids:[7]}]
 votes[7]=vote(7);votes[1].groups.push([7])
 a.equal(score(solo,votes).points[7],2)
 votes[2].groups.push([7]);a.equal(score(solo,votes).points[7],-1)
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
 a.equal(s.players.reduce((a,p)=>a+p.points,0),10*i)
 a.throws(()=>d(0,'finish'));d(0,'next')
 }
 d(0,'reset');a.equal(s.round,0);a(s.players.every(p=>!p.points))
})
test('expired rooms become unavailable',async()=>{
 const {Room}=await import('./worker.mjs')
 let saved={active:Date.now()-21600001}
 let room=new Room({blockConcurrencyWhile:f=>f(),storage:{get:()=>saved,deleteAll:()=>{saved=null}}})
 let response=await room.fetch({json:()=>({op:'sync'})})
 a.equal(saved,null);a.equal((await response.json()).error,'Session unavailable')
})
test('locked phones keep their seats, words and votes across rounds until explicit exit',()=>{
 let [s,d]=setup(4)
 let go=(key,op,m={})=>d(key,op,m,180001)
 let v=go(0,'start',{...start,mode:'2+2',roster:4})
 a.equal(v.ids.length,4)
 a(!v.players[1].online)
 let first=go(1,'sync')
 a(first.word);a.equal(first.word,go(1,'sync').word)
 go(0,'open')
 go(1,'vote',{partner:first.ids[0],groups:[]})
 a(go(1,'sync').players[1].submitted)
 go(0,'finish');go(0,'next')
 go(2,'leave')
 let next=go(0,'start',{...start,mode:'2+1',roster:3})
 a.equal(next.ids.length,3);a(!next.ids.includes(first.ids[2]))
 a(next.ids.includes(first.ids[3]));a.notEqual(first.dealId,next.dealId)
})
test('handoff while locking a vote accepts the same deal once, rejects a canceled deal',()=>{
 const [s,d]=setup(6)
 d(0,'start',start)
 const {dealId,rev}=d(0,'open')
 const ballot={dealId,rev,partner:s.ids[0],groups:[]}
 const r=d(1,'vote',ballot,40000)
 a.equal(r.host,r.me);a(r.players[1].submitted)
 a.throws(()=>d(1,'vote',ballot,40001))
 d(1,'cancel',{},40002)
 d(1,'start',start,40003);d(1,'open',{},40004)
 a.throws(()=>d(1,'vote',{...ballot,rev:s.rev},40005))
 a.equal(Object.keys(s.votes).length,0)
})
test('explicit departure survives stale tabs, rejoin restores the same identity',()=>{
 const [s,d]=setup(4)
 const p=d(2,'sync')
 d(2,'leave')
 a(d(2,'sync').left)
 a(!d(0,'start',{...start,roster:3}).ids.includes(p.me))
 a.equal(d(2,'join').me,p.me)
 a(!d(2,'sync').word)
})
test('a last-round entrant with the top score cannot win by skipping rounds',()=>{
 const [s,d]=setup(4)
 const opts={...start,limit:3}
 for(let i=0;i<2;i++){d(0,'start',opts);d(0,'open');d(0,'finish');d(0,'next')}
 const guest=d(4,'join')
 d(0,'start',opts);d(0,'open')
 const mate=s.teams.find(t=>t.ids.includes(guest.me)).ids.find(x=>x!==guest.me)??guest.me
 d(4,'vote',{partner:mate,groups:[]})
 const result=d(0,'finish').result
 a(s.players[4].points>s.players[0].points)
 a.deepEqual(result.leaders,s.ids.slice(0,4))
 a.throws(()=>d(0,'next'))
 d(0,'reset');a(s.players.every(p=>!p.points&&!p.played))
})
test('optional finale locks at match start and applies only once, including fractional penalties',()=>{
 const [s,d]=setup(3)
 const opts={...start,limit:3,mode:'1+1+1',boost:true}
 a.throws(()=>d(0,'start',{...opts,limit:0}))
 for(let i=0;i<3;i++){
  if(i)a.throws(()=>d(0,'start',{...opts,boost:false}))
  d(0,'start',opts);d(0,'open')
  d(0,'vote',{partner:s.ids[0],groups:[[s.ids[1]]]})
  d(1,'vote',{partner:s.ids[1],groups:[]})
  let r=d(0,'finish').result
  a.deepEqual(s.ids.map(id=>r.points[id]),i===2?[3,-1.5,-3]:[2,-1,-2])
  a.throws(()=>d(0,'finish'))
  if(i!==2)d(0,'next')
 }
 a.deepEqual(s.players.map(p=>p.points),[7,-3.5,-7])
 a.deepEqual(s.result.leaders,[s.ids[0]])
 d(0,'reset');a(!s.boost)
})
