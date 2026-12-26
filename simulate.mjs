import {score} from './engine.mjs'
let seed=42
function rand(n){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return Math.floor(seed/2**32*n)}
for(let n of [3,4,5,6,7,8,9,10,11,12]){
 let ids=Array.from({length:n},(_,i)=>i)
 let teams=ids.filter(i=>!(i%2)).map(i=>({ids:ids.slice(i,i+2)}))
 let none=0,solo=0
 for(let k=0;k<10000;k++){
 let votes=ids.map(id=>{
 let rest=ids.filter(p=>p!==id)
 let partner=n%2&&rand(n)===0?id:rest.splice(rand(rest.length),1)[0]
 let groups=[]
 while(rest.length){let g=[rest.splice(rand(rest.length),1)[0]];if(rest.length)g.push(rest.splice(rand(rest.length),1)[0]);groups.push(g)}
 return {partner,groups}
 })
 let r=score(teams,votes)
 none+=+(r.winners.length===0);solo+=+(r.winners.length===1)
 }
 console.log(n,none/100,solo/100)
}
