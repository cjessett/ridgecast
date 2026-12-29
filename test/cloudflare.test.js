import test from 'node:test'
import assert from 'node:assert/strict'
import {createHmac} from 'node:crypto'
import worker from '../automation/cloudflare/worker.mjs'
const row={time:'2026-12-21T09:00',tol:4500,strength:1.8}
const feed={init:Date.now()-3600000,sites:{sb:[row],ojai:[row],pine:[row]}}
const bundle={forecast:feed,parcel:feed}
function fixture(){
 let saved=null,reads=0
 const env={PUBLISH_KEY:'test',LIMIT:{limit:async()=>({success:true})},
  FORECASTS:{get:async()=>{reads++;return saved},put:async(k,v)=>{saved=JSON.parse(v)}}}
 function send(path,country='US',body=null,secret='test',age=0){
  const headers={'CF-Connecting-IP':'192.0.2.11'}
  if(body){
   const stamp=String(Math.floor(Date.now()/1000)-age)
   headers['X-Time']=stamp
   headers['X-Signature']=createHmac('sha256',secret).update(stamp+'.'+body).digest('hex')
   headers['Content-Length']=String(body.length)
  }
  const req=new Request('https://worker.example'+path,{method:body?'POST':'GET',headers,body})
  return worker.fetch(Object.assign(req,{cf:{country}}),env)
 }
 return {send,env,count:()=>reads}
}
test('valid signed publication atomically serves both public paths',async()=>{
 const {send}=fixture()
 assert.equal((await send('/publish','US',JSON.stringify(bundle))).status,200)
 for(const path of ['/forecast.json','/parcel.json']){
  const r=await send(path)
  assert.deepEqual(await r.json(),feed)
  assert.equal(r.headers.get('Access-Control-Allow-Origin'),'https://cjessett.github.io')
  assert.match(r.headers.get('Cache-Control'),/no-store/)
 }
})
test('invalid, stale and private uploads fail before KV',async()=>{
 const {send,count}=fixture(),body=JSON.stringify(bundle)
 assert.equal((await send('/publish','US',body,'wrong')).status,401)
 assert.equal((await send('/publish','US',body,'test',300)).status,401)
 assert.equal((await send('/publish','US',body.replace('"tol"', '"profile":[],"tol"'))).status,422)
 assert.equal((await send('/publish','US',body.replaceAll(String(feed.init),'0'))).status,422)
 assert.equal(count(),0)
})
test('rate and geographic checks precede reads and cache misses never proxy',async()=>{
 const {send,env,count}=fixture()
 for(const c of ['RU','UA','JP','KR','CU','ID','IR','KP','XX','T1',null])assert.equal((await send('/forecast.json',c)).status,403)
 assert.equal((await send('/other')).status,404)
 assert.equal(count(),0)
 assert.equal((await send('/forecast.json')).status,503)
 env.LIMIT.limit=async()=>({success:false})
 assert.equal((await send('/parcel.json')).status,429)
 assert.equal(count(),1)
})
test('XC feed accepts only fresh signed daily summaries for supported leads',async()=>{
 const {send}=fixture()
 const init=Date.now()-3600000,date=new Date(init).toISOString().slice(0,10)
 const values={free100:80,triangle100:91,route:'mixed',launch:[625,715]}
 const bundle={init,days:{[date]:values}}
 const post=()=>send('/publish-xc','US',JSON.stringify(bundle))
 assert.equal((await post()).status,200)
 assert.deepEqual(await (await send('/xc.json')).json(),bundle)
 assert.equal((await send('/xc.json','JP')).status,403)
 values.inputs=[1,2]
 assert.equal((await post()).status,422)
 delete values.inputs
 values.launch=[720,610]
 assert.equal((await post()).status,422)
 values.launch=null
 values.free100=101
 assert.equal((await post()).status,422)
})
test('XC covers today plus seven days and rejects an eighth lead',async()=>{
 const {send}=fixture()
 const init=Date.now()-3600000
 const date=o=>new Date(init+o*86400000).toISOString().slice(0,10)
 const row={triangle100:90,free100:88,route:'mixed',launch:null}
 const days=Object.fromEntries(Array.from({length:8},(_,i)=>[date(i),row]))
 const post=()=>send('/publish-xc','US',JSON.stringify({init,days}))
 assert.equal((await post()).status,200)
 assert.deepEqual((await (await send('/xc.json')).json()).days,days)
 delete days[date(0)]
 days[date(8)]=row
 assert.equal((await post()).status,422)
})
test('XC accepts only east or west for the optional downwind estimate',async()=>{
 const {send}=fixture()
 const init=Date.now()-3600000
 const value={free100:92,triangle100:66,route:'free',launch:null,downwind:'E'}
 const post=()=>send('/publish-xc','US',JSON.stringify({init,days:{[new Date(init).toISOString().slice(0,10)]:value}}))
 assert.equal((await post()).status,200)
 value.downwind='N'
 assert.equal((await post()).status,422)
})
test('HRRR fields have restricted leads and ranges',async()=>{
 const {send}=fixture()
 const init=Date.now()-3600000
 const post=(lead,extra)=>send('/publish-xc','US',JSON.stringify({init,days:{
  [new Date(init+lead*86400000).toISOString().slice(0,10)]:{triangle100:90,free100:88,route:'mixed',launch:null,...extra}
 }}))
 assert.equal((await post(0,{hybrid:75,hrrrLaunch:610})).status,200)
 assert.equal((await post(1,{hybrid:90,hrrrLaunch:640})).status,200)
 for(const [lead,extra] of [[2,{hybrid:75}],[2,{hrrrLaunch:640}],[0,{hybrid:101}],[0,{hrrrLaunch:-1}],[0,{hybrid:50,raw:1}]])
  assert.equal((await post(lead,extra)).status,422)
})
