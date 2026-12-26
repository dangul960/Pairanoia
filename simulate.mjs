import {score} from './engine.mjs'
import {layouts} from './layouts.mjs'
let seed=42
function rand(n){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return Math.floor(seed/2**32*n)}
function draw(ids,pattern){
 let pool=ids.slice()
 return pattern.split('+').map(x=>({ids:Array.from({length:+x},()=>pool.splice(rand(pool.length),1)[0])}))
}
for(let n=3;n<=12;n++){
 let ids=Array.from({length:n},(_,i)=>i),patterns=layouts(n)
 let counts={'-2':0,'-1':0,'0':0,'2':0}
 for(let k=0;k<10000;k++){
 let teams=draw(ids,patterns[rand(patterns.length)])
 let votes=ids.map(id=>{
 let guess=draw(ids,patterns[rand(patterns.length)])
 let own=guess.find(t=>t.ids.includes(id))
 return {partner:own.ids.find(x=>x!==id)??id,groups:guess.filter(t=>t!==own).map(t=>t.ids)}
 })
 for(let point of Object.values(score(teams,votes).points))counts[point]++
 }
 console.log(n,counts)
}
