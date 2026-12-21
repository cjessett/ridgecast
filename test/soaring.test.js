import test from 'node:test'
import assert from 'node:assert/strict'
import {handler,estimates,permitted,usableLift} from '../automation/soaring/derived.js'
const init='2026-12-20T06:00Z',now=Date.parse('2026-12-20T16:00Z')
const row={time:'2026-12-20T17:00Z',speed:4,direction:135,temp:293.15,townTemp:298.15,
 solar:800,dew:283.15,profile:[[1500,3,0,284],[3000,3,0,280],[5500,3,0,270]]}
const file={format:'ridgecast-wn3-v1',mode:'profiles',init,sites:{sb:[row],ojai:[row],pine:[row]}}
test('public rows contain only time, usable altitude and gross strength',()=>{
 const result=estimates(file,now)
 assert.deepEqual(Object.keys(result),['init','sites'])
 for(const rows of Object.values(result.sites))assert.deepEqual(Object.keys(rows[0]),['time','tol','strength'])
 assert.deepEqual(result.sites.sb,[{time:'2026-12-20T09:00',tol:4800,strength:1.7}])
 assert.throws(()=>estimates({...file,mode:'surface'},now))
 assert.throws(()=>estimates(file,Date.parse(init)+86400000))
 for(const field of ['dew','solar','profile']){
  const missing=structuredClone(file)
  missing.sites.sb[0][field]=null
  assert.deepEqual(estimates(missing,now).sites.sb[0],{time:'2026-12-20T09:00',tol:null,strength:null})
 }
})
test('more sunlight raises the upper sink crossing within the dry layer',()=>{
 const lift=solar=>usableLift(2900,7500,293,solar)
 assert.deepEqual(lift(0),{tol:0,strength:0})
 assert.deepEqual(usableLift(2900,0,293,800),{tol:0,strength:0})
 assert.equal(lift(50).tol,0)
 assert.ok(lift(50).strength>0)
 assert.ok(lift(400).tol>2900&&lift(800).tol>lift(400).tol&&lift(800).tol<7500)
 assert.ok(lift(800).strength>lift(400).strength)
 assert.equal(lift(800).tol%100,0)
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
test('parcel endpoint filters private levels and tolerates pre-upgrade snapshots',async()=>{
 const data=structuredClone(file)
 const old=estimates(data,now,true)
 assert.equal(old.sites.sb[0].tol,null)
 data.sites.sb[0].profile[2][0]=4400
 data.sites.sb[0].humidity=[[850,.006],[700,.004],[600,.002]]
 const serve=handler(async()=>data,()=> 'US',()=>now)
 const get=async url=>{
  const res={setHeader(){},end(body){this.body=JSON.parse(body)}}
  await serve({url,method:'GET',headers:{'x-forwarded-for':'8.8.8.8'}},res)
  return res.body.sites.sb[0]
 }
 const parcel=await get('/parcel.json')
 assert.deepEqual(Object.keys(parcel),['time','tol','strength'])
 assert.ok(parcel.strength>0)
 assert.deepEqual(await get('/forecast.json'),estimates(file,now).sites.sb[0])
})
