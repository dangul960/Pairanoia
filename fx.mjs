// Motion helpers. Everything here is decoration: the screen is already correct
// before an animation starts, and reduced-motion users skip all of it.
const query=matchMedia('(prefers-reduced-motion: reduce)')
export const still=()=>query.matches
const spring='cubic-bezier(.2,.85,.25,1.15)',out='cubic-bezier(.2,.8,.2,1)'

export function animate(el,frames,options={}){
 if(!el||still())return
 return el.animate(frames,{duration:320,easing:out,fill:'backwards',...options})
}
export function enter(list,{delay=0,step=45,y=14,scale=1,duration=360}={}){
 ;[...list].forEach((el,i)=>animate(el,[{opacity:0,translate:`0 ${y}px`,scale},{opacity:1,translate:'0 0',scale:1}],{duration,delay:delay+Math.min(i*step,900)}))
}
export function pop(el,delay=0){
 animate(el,[{opacity:0,scale:.6},{opacity:1,scale:1}],{duration:420,delay,easing:spring})
}
export function flipIn(el,delay=0){
 animate(el,[{opacity:0,transform:'perspective(900px) rotateY(-80deg)'},{opacity:1,transform:'perspective(900px) rotateY(0)'}],{duration:480,delay})
}
const format=n=>String(Math.round(n*100)/100)
// Counts to data-count, starting at data-from (default 0).
export function countUp(list,{delay=0,step=0,duration=900}={}){
 ;[...list].forEach((el,i)=>{
  const to=Number(el.dataset.count),from=Number(el.dataset.from||0),sign=el.dataset.sign&&to>=0?'+':''
  const show=n=>el.textContent=sign+format(n)+(el.dataset.unit||'')
  if(still()||from===to)return show(to)
  show(from)
  const begin=performance.now()+delay+i*step
  const frame=now=>{
   if(!el.isConnected)return
   const t=Math.max(0,Math.min(1,(now-begin)/duration))
   show(t<1?Math.round(from+(to-from)*(1-(1-t)**3)):to)
   if(t<1)requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
 })
}
export function confetti(count=110){
 if(still())return
 const layer=document.createElement('div')
 layer.className='confetti'
 layer.setAttribute('aria-hidden','true')
 const colors=['#ceb0ff','#9de9c8','#ffd479','#ffb8c6','#8fd3ff','#fff']
 let last
 for(let i=0;i<count;i++){
  const bit=layer.appendChild(document.createElement('i'))
  bit.style.cssText=`left:${Math.random()*100}%;background:${colors[i%colors.length]}`
  const drift=(Math.random()-.5)*240,spin=(Math.random()-.5)*1400
  const run=bit.animate([{transform:'translate3d(0,-12vh,0) rotate(0)'},{transform:`translate3d(${drift}px,112vh,0) rotate(${spin}deg)`}],
   {duration:2200+Math.random()*2000,delay:Math.random()*900,easing:'cubic-bezier(.25,.4,.55,1)',fill:'both'})
  if(!last||run.effect.getComputedTiming().endTime>last.effect.getComputedTiming().endTime)last=run
 }
 document.body.append(layer)
 last.onfinish=()=>layer.remove()
}
// Positions of keyed rows, so a redraw or re-sort can glide instead of jumping.
export const positions=root=>new Map([...root.querySelectorAll('[data-k]')].map(el=>[el.dataset.k,el.getBoundingClientRect().top+scrollY]))
export function glide(root,before){
 for(const el of root.querySelectorAll('[data-k]')){
  const was=before.get(el.dataset.k)
  if(was===undefined){enter([el]);continue}
  const move=was-(el.getBoundingClientRect().top+scrollY)
  if(Math.abs(move)>1)animate(el,[{translate:`0 ${move}px`},{translate:'0 0'}],{duration:450})
 }
}
// Update the current screen in place. Kept nodes keep focus, scroll position,
// open menus and running transitions when another player joins or votes.
const keyOf=n=>n.nodeType===1?n.tagName+'|'+(n.id||n.getAttribute('data-k')||n.getAttribute('data-a')||n.querySelector('input,select,textarea')?.id||n.classList[0]||''):'#'+n.nodeType
function patch(from,to){
 if(from.nodeType!==1){if(from.nodeValue!==to.nodeValue)from.nodeValue=to.nodeValue;return}
 for(const {name} of [...from.attributes])if(!to.hasAttribute(name)&&name!=='data-hover'&&!(name==='open'&&from.tagName==='DETAILS'))from.removeAttribute(name)
 for(const {name,value} of to.attributes)if(from.getAttribute(name)!==value)from.setAttribute(name,value)
 // Leave what someone is typing or choosing alone.
 if(from===document.activeElement&&from.matches('input,select,textarea'))return
 // Read the value first: reconciling moves new children out of the source node.
 const value=from.matches('input,select,textarea')?to.value:null
 reconcile(from,to)
 if(from.matches('input[type=radio],input[type=checkbox]'))from.checked=to.hasAttribute('checked')
 else if(value!==null)from.value=value
}
function reconcile(from,to){
 let at=from.firstChild
 for(const next of [...to.childNodes]){
  const key=keyOf(next)
  let match=at
  while(match&&keyOf(match)!==key)match=match.nextSibling
  if(!match){from.insertBefore(next,at);continue}
  if(match===at)at=at.nextSibling
  // Moving a focused field would blur it, so move what's in front of it instead.
  else if(match.contains(document.activeElement)){
   while(at!==match){const skipped=at;at=at.nextSibling;from.append(skipped)}
   at=match.nextSibling
  }else from.insertBefore(match,at)
  patch(match,next)
 }
 while(at){const gone=at;at=at.nextSibling;gone.remove()}
}
export function morph(root,html){
 const next=root.cloneNode(false)
 next.innerHTML=html
 reconcile(root,next)
}
