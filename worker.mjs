import {act as legacyAct} from './legacy.mjs'
import {act as v2} from './engine.mjs'
import {init,act,random,watch} from './rounds.mjs'
const cors={'Access-Control-Allow-Origin':'https://dangul960.github.io','Cache-Control':'no-store','Access-Control-Allow-Headers':'content-type','Access-Control-Allow-Methods':'POST, OPTIONS'}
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
 if(req.method==='GET'||req.method==='HEAD'){
  const url=new URL(req.url)
  if(['/demo.mp4','/demo.webm'].includes(url.pathname))return demo(req,env,url)
  if(['/Pairanoia','/Pairanoia/','/Pairanoia/index.html'].includes(url.pathname))return Response.redirect('https://pairanoia.app/'+url.search,302)
 }
 if(req.method==='OPTIONS')return new Response(null,{headers:cors})
 if(req.method!=='POST'||!(+req.headers.get('content-length')<=8192))return reply({error:'Invalid request'})
 let m=await req.json().catch(()=>null)
 if(![1,2,3].includes(m?.v)||(m.v!==3&&m.op==='create'))return reply({error:'Refresh to update Pairanoia'})
 if(!/^[a-f0-9]{64}$/.test(m.key)||typeof m.key!=='string')return reply({error:'Invalid session'})
 if(['create','join'].includes(m.op)&&!(await env.LIMIT.limit({key:req.headers.get('CF-Connecting-IP')||'local'})).success)return reply({error:'Please wait a minute before joining again'})
 if(m.op==='create')m.code=Array.from({length:7},()=> 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[random(32)]).join('')
 if(typeof m.code!=='string'||!/^[A-Z2-9]{7}$/.test(m.code))return reply({error:'Enter a seven-character code'})
 return env.ROOM.getByName(m.code).fetch('https://room/',{method:'POST',body:JSON.stringify(m)})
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
  let data
  try{data=(m.v===1?legacyAct:m.v===2?v2:act)(s,m,now)}catch(e){return reply({error:e.message})}
  if(s.closed){await this.db.deleteAll();return reply({closed:true})}
  if(!s.active)await this.db.setAlarm(now+ttl)
  s.active=now
  await this.db.put('state',s)
  return reply(data)
 })
 }}
