import test from 'node:test'
import assert from 'node:assert/strict'
import {handler,estimates,permitted} from '../automation/soaring/derived.js'
const init='2026-12-20T06:00Z',now=Date.parse('2026-12-20T16:00Z')
const row={time:'2026-12-20T17:00Z',speed:4,direction:135,temp:293.15,townTemp:298.15,
 dew:283.15,profile:[[1500,3,0,288],[3000,3,0,280],[5500,3,0,270]]}
const file={format:'ridgecast-wn3-v1',mode:'profiles',init,sites:{sb:[row],ojai:[row],pine:[row]}}
test('estimates include only heights and timestamps, measured from launch in ft MSL',()=>{
 const result=estimates(file,now)
 assert.deepEqual(Object.keys(result),['init','sites'])
 assert.deepEqual(result.sites.sb,[{time:'2026-12-20T09:00',top:6700,cloudBase:8100}])
 assert.equal(result.sites.pine[0].cloudBase,11100)
 assert.equal(result.sites.ojai[0].cloudBase,5800)
 assert.throws(()=>estimates({...file,mode:'surface'},now))
 assert.throws(()=>estimates(file,Date.parse(init)+86400000))
 const missing=structuredClone(file)
 missing.sites.sb[0].dew=null
 assert.deepEqual(estimates(missing,now).sites.sb[0],{time:'2026-12-20T09:00',top:null,cloudBase:null})
})
test('restricted, unknown and malformed addresses fail closed',()=>{
 for(const code of ['JP','KR','CU','IR','ID','KP','UA','RU',null,undefined,'XX'])
  assert.equal(permitted('8.8.8.8',()=>code),false)
 assert.equal(permitted('8.8.8.8, 1.1.1.1',ip=>ip==='8.8.8.8'?'JP':'US'),false)
 assert.equal(permitted('bad',()=>'US'),false)
 assert.equal(permitted(undefined,()=>'US'),false)
})
test('endpoint rejects arbitrary paths and caches only the filtered output',async()=>{
 let calls=0,t=now
 const serve=handler(async()=>{calls++;return file},()=> 'US',()=>t)
 async function request(url='/forecast.json',address='8.8.8.8'){
  const res={statusCode:200,setHeader(){},end(body){this.body=JSON.parse(body)}}
  await serve({url,method:'GET',headers:{'x-forwarded-for':address}},res)
  return res
 }
 assert.equal((await request('/ridgecast-wn3.json')).statusCode,404)
 assert.equal((await request('/forecast.json','')).statusCode,403)
 assert.equal(calls,0)
 const a=await Promise.all([request(),request()])
 assert.equal(calls,1)
 assert.deepEqual(a[0].body,estimates(file,now))
 t+=86400000
 assert.equal((await request()).statusCode,503)
})
