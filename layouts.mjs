// Only public choices go into this module. Random draws stay on the server.
export function layouts(n){
 if(n===3)return ['2+1','1+1+1']
 if(n===4)return ['2+2','1+2+1','1+1+1+1']
 return [Array(Math.floor(n/2)).fill(2).concat(n%2?[1]:[]).join('+')]
}
export function options(n,mode){
 let choices=layouts(n)
 if(mode==='Random'&&n<=4)return choices
 return choices.filter(x=>x===mode)
}
export function remaining(n,mode,ownSize,groups){
 const sizes=[ownSize,...groups.map(g=>g.length)]
 let pairs=sizes.filter(x=>x===2).length,solos=sizes.length-pairs
 let choices=options(n,mode).map(x=>{
  const parts=x.split('+')
  let p=parts.filter(i=>i==='2').length
  return {pairs:p-pairs,solos:parts.length-p-solos}
 }).filter(x=>x.pairs>=0&&x.solos>=0)
 return {
  valid:!!choices.length,
  pair:choices.some(x=>x.pairs>0),
  solo:choices.some(x=>x.solos>0),
  left:Math.max(0,...choices.map(x=>x.pairs+x.solos))
 }
}
export const threshold=n=>n>=6?2:1
