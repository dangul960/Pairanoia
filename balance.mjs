// Seeded, valid disjoint ballots. Each simulated player has a noisy read of
// the table. Missed reads are filled by random guesses, including solos.
import {score,validate} from './engine.mjs'
import {layouts} from './layouts.mjs'
let state=73819
function r(){state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296}
function shuffle(list){
 let a=list.slice()
 for(let i=a.length-1;i>0;i--){let j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}
 return a
}
function partition(ids,sizes){
 let bag=shuffle(ids)
 return sizes.split('+').map(n=>bag.splice(0,+n))
}
function round(n,skill,policy){
 let ids=Array.from({length:n},(_,i)=>i),opts=layouts(n),mode=n<=4?'Random':opts[0]
 const randomLayout=()=>opts[Math.floor(r()*opts.length)]
 let groups=partition(ids,randomLayout()),votes=[]
 for(let i of ids){
  let own=groups.find(g=>g.includes(i)),target=own.find(x=>x!==i)??i
  let guess
  if(i===0&&policy==='solo'&&n<=4)guess=ids.map(x=>[x])
  else if(r()<skill[i]){
   let known=groups.filter(g=>g!==own&&r()<.32*skill[i])
   let rest=groups.filter(g=>g!==own&&!known.includes(g))
   // In hidden layouts, avoid letting bots see the true number of remaining teams.
   let pool=rest.flat()
   let fill=pool.length?partition(pool,n<=4?layoutsForSmall(pool.length):rest.map(g=>g.length).join('+')):[]
   guess=[own,...known,...fill]
  }else guess=partition(ids,randomLayout())
  let pick=guess.find(g=>g.includes(i))
  let ballot={partner:pick.find(x=>x!==i)??i,groups:guess.filter(g=>g!==pick)}
  votes.push(validate(ids,i,ballot,mode))
 }
 return Object.values(score(groups.map(ids=>({ids})),votes).points)
}
function layoutsForSmall(m){return m===1?'1':m===2?(r()<.5?'2':'1+1'):r()<.5?'2+1':'1+1+1'}
function stats(){return {live:0,flip:0,tie:0,star:0,gap:0}}
function evaluate(stat,a,b,range){
 const lead=Math.max(...a),final=Math.max(...b)
 const winners=b.map((v,i)=>v===final?i:-1).filter(i=>i>=0)
 let sorted=a.slice().sort((a,b)=>b-a),end=b.slice().sort((a,b)=>b-a)
 stat.live+=+(lead-sorted[1]<range)
 stat.flip+=+winners.every(i=>a[i]<lead)
 stat.tie+=+(winners.length>1)
 stat.star+=winners.includes(0)?1/winners.length:0
 stat.gap+=end[0]-end[1]
}
const runs=Number(process.argv[2]||2500)
for(let n of [3,4,5,6,7,8,9,10,11,12,16,20]){
 let policies=n<=4?['normal','solo']:['normal']
 for(let policy of policies){
 const data={flat:stats(),boost:stats(),double:stats(),short:stats()}
 for(let k=0;k<runs;k++){
  let skill=Array(n).fill(.55);skill[0]=policy==='solo'?.55:.8
  let totals=Array(n).fill(0)
  for(let j=1;j<=5;j++){
   const pts=round(n,skill,policy)
   const sum=weight=>totals.map((x,i)=>x+weight*pts[i])
   if(j===3)evaluate(data.short,totals,sum(1),4)
   if(j===5)for(let [variant,w] of [['flat',1],['boost',1.5],['double',2]])evaluate(data[variant],totals,sum(w),4*w)
   totals=sum(1)
  }
 }
 for(let [rule,d] of Object.entries(data))console.log(n,policy,rule,...Object.values(d).map(v=>(v/runs).toFixed(4)))
 }
}
