import assert from 'node:assert/strict'
import worker,{Room} from './worker.mjs'
import {test} from 'node:test'

test('seat isolation, renewal, migration, expiry and traffic backpressure',async t=>{
 let state,writes=0,blocked
 t.mock.method(Date,'now',()=>now)
 let now=100000000
 const db={get:()=>structuredClone(state),put:(_,v)=>{writes++;state=structuredClone(v)},setAlarm(){},deleteAll(){state=null}}
 const room=new Room({storage:db,blockConcurrencyWhile:f=>f()})
 const env={ROOM:{getByName:()=>({fetch:(url,opts)=>room.fetch(new Request(url,opts))})}}
 for(const name of ['TRAFFIC','LIMIT','SEAT','MEDIA'])env[name]={limit:()=>({success:blocked!==name})}
 const origin='https://pairanoia.app'
 async function call(op,cookie='',extra={}){
  const body=JSON.stringify({v:3,op,code:state?.code,name:'Host',...extra})
  const res=await worker.fetch(new Request(origin+'/api',{method:'POST',headers:{origin,cookie,'Content-Length':String(Buffer.byteLength(body)),'Content-Type':'application/json'},body}),env)
  const header=res.headers.get('set-cookie')
  return {status:res.status,data:await res.json(),cookie:header?.split(';')[0],header}
 }
 const host=await call('create')
 assert.match(host.header,/^__Host-pa-.*; Path=\/; HttpOnly; Secure; SameSite=Strict; Max-Age=21600$/)
 assert(host.data.me)
 assert(!JSON.stringify(state).includes(host.cookie.split('=')[1]))
 const guest=await call('join','',{name:'Guest'})
 assert.notEqual(guest.data.me,host.data.me)
 assert.equal((await call('sync')).data.error,'Session unavailable')
 assert.equal((await call('watch')).header,null)
 assert.equal((await call('sync',host.cookie)).data.me,host.data.me)
 assert.equal(writes,2)
 for(blocked of ['LIMIT','TRAFFIC','SEAT'])assert.equal((await call('join',guest.cookie)).status,429)
 blocked='MEDIA'
 assert.equal((await worker.fetch(new Request(origin+'/demo.mp4'),env)).status,429)
 blocked=null
 const key='a'.repeat(64)
 state.players[1].key=key
 const migrated=await call('sync','',{key})
 assert.equal(migrated.data.me,guest.data.me)
 assert.equal((await call('sync','',{key})).data.error,'Session unavailable')
 now+=5*3600000
 assert.equal((await call('sync',migrated.cookie)).data.me,guest.data.me)
 now+=3600001
 assert.match((await call('sync',host.cookie)).header,/Max-Age=0$/)
 assert.equal((await call('sync',migrated.cookie)).data.me,guest.data.me)
})
