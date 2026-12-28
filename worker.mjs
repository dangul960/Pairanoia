import {act as legacyAct} from './legacy.mjs'
import {act as v2} from './engine.mjs'
import {init,act,random,watch} from './rounds.mjs'
const cors={'Cache-Control':'no-store'}
const limited=()=>Response.json({error:'Busy network. Please try again shortly.'},{status:429,headers:{...cors,'Retry-After':'15'}})
const valid=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)
const hex=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join('')
const digest=async token=>'seat:'+hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))))
const reply=data=>Response.json(data,{headers:cors})
// Serve the local clip with single byte ranges for iOS playback and scrubbing.
async function demo(req,env,url){
 const mp4=url.pathname==='/demo.mp4'
 const asset=await env.ASSETS.fetch(new URL(mp4?'/round-demo.mp4':'/round-demo.webm',url).href)
 if(!asset.ok)return asset
 const headers=new Headers({'Content-Type':mp4?'video/mp4':'video/webm','Accept-Ranges':'bytes','Cache-Control':'public, max-age=86400'})
 const size=Number(asset.headers.get('content-length'))
 if(size)headers.set('Content-Length',String(size))
 if(req.method==='HEAD')return new Response(null,{headers})
 const range=/^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range')||'')
 if(!range||(!range[1]&&!range[2]))return new Response(asset.body,{headers})
 const data=await asset.arrayBuffer(),n=data.byteLength
 const start=range[1]?Number(range[1]):Math.max(0,n-Number(range[2]))
 const end=range[1]&&range[2]?Math.min(n-1,Number(range[2])):n-1
 if(start>end||start>=n)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+n}})
 headers.set('Content-Range','bytes '+start+'-'+end+'/'+n)
 headers.set('Content-Length',String(end-start+1))
 return new Response(data.slice(start,end+1),{status:206,headers})
}
export default {async fetch(req,env){
 const url=new URL(req.url),ip=req.headers.get('CF-Connecting-IP')||'local'
 if(req.method==='GET'||req.method==='HEAD'){
  if(['/demo.mp4','/demo.webm'].includes(url.pathname)){
   if(!(await env.MEDIA.limit({key:ip})).success)return limited()
   return demo(req,env,url)
  }
  if(['/Pairanoia','/Pairanoia/','/Pairanoia/index.html'].includes(url.pathname))return Response.redirect('https://pairanoia.app/'+url.search,302)
 }
 if(url.pathname!='/api'||req.method!=='POST'||req.headers.get('Origin')!==url.origin||
    !['application/json','text/plain'].includes(req.headers.get('Content-Type')?.split(';')[0])||!req.headers.has('Content-Length')||
    !(Number(req.headers.get('Content-Length'))<=8192))return reply({error:'Invalid request'})
 if(!(await env.TRAFFIC.limit({key:ip})).success)return limited()
 let m=await req.json().catch(()=>null)
 if(m?.v!==3||typeof m.op!=='string')return reply({error:'Refresh to update Pairanoia'})
 const entering=['create','join'].includes(m.op)
 if(entering&&!(await env.LIMIT.limit({key:ip})).success)return limited()
 if(m.op==='create')m.code=Array.from({length:7},()=> 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[random(32)]).join('')
 if(typeof m.code!=='string'||!/^[A-Z2-9]{7}$/.test(m.code))return reply({error:'Enter a seven-character code'})
 const name='__Host-pa-'+m.code+'='
 let token=(req.headers.get('Cookie')||'').split(/; */).find(x=>x.startsWith(name))?.slice(name.length)
 const fresh=!valid(token)||m.op==='create'
 // Accept a previous browser key only to upgrade an existing seat once.
 m.legacy=fresh&&['sync','join'].includes(m.op)&&valid(m.key)?m.key:null
 if(fresh&&!entering&&!m.legacy&&m.op!=='watch')return reply({error:'Session unavailable'})
 if(fresh)token=hex(crypto.getRandomValues(new Uint8Array(32)))
 m.key=await digest(token)
 if(!fresh&&m.op!=='watch'&&!(await env.SEAT.limit({key:m.key})).success)return limited()
 const res=await env.ROOM.getByName(m.code).fetch('https://room/',{method:'POST',body:JSON.stringify(m)})
 if(m.op==='watch'||!res.ok)return res
 const data=await res.json(),out=reply(data)
 const clear=data.closed||data.error==='Session unavailable'||data.error==='Room unavailable'
 if(clear||data.me)out.headers.set('Set-Cookie',name+(clear?'':token)+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+(clear?0:ttl/1000))
 return out
}}
const ttl=6*3600000
export class Room {
 constructor(ctx){this.ctx=ctx;this.db=ctx.storage}
 async alarm(){await this.ctx.blockConcurrencyWhile(async()=>{
  let s=await this.db.get('state')
  if(!s||s.active+ttl<=Date.now())await this.db.deleteAll()
  else await this.db.setAlarm(s.active+ttl)
 })}
 async fetch(req){
 let m=await req.json()
 return this.ctx.blockConcurrencyWhile(async()=>{
  let s=await this.db.get('state'),now=Date.now()
  if(s&&s.active+ttl<=now){await this.db.deleteAll();s=null}
  if(m.op==='create'){
   if(s)return reply({error:'Try again'})
   s=init(m.code);m.op='join'
  }
  if(!s)return reply({error:m.op==='join'?'Room unavailable':'Session unavailable'})
  if((s.version||1)!==m.v)return reply({error:m.v===1?'Refresh to update Pairanoia':'Older room. Start a new lobby for the new rules.'})
  if(m.op==='watch'&&s.version===3)return reply(watch(s,now))
  let seat=s.players.find(p=>p.key===m.key)
  if(!seat&&m.legacy){
   seat=s.players.find(p=>p.key===m.legacy)
   if(seat)seat.key=m.key
  }
  if(seat&&now-seat.seen>=ttl)return reply({error:'Session unavailable'})
  const seen=seat?.seen,rev=s.rev,reroll=s.canReroll
  let data
  try{data=(m.v===1?legacyAct:m.v===2?v2:act)(s,m,now)}catch(e){return reply({error:e.message})}
  if(s.closed){await this.db.deleteAll();return reply({closed:true})}
  if(data.left&&m.op==='sync')return reply(data)
  // Coalesce heartbeats without skipping host changes and round timers.
  if(m.op==='sync'&&!m.legacy&&now-seen<5000&&rev===s.rev&&reroll===s.canReroll)return reply(data)
  if(!s.active)await this.db.setAlarm(now+ttl)
  s.active=now
  await this.db.put('state',s)
  return reply(data)
 })
 }}
