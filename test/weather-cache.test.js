import {test} from 'node:test'
import assert from 'node:assert/strict'
import {forecastSource,cachedForecast} from '../automation/cloudflare/weather-cache.mjs'
import worker from '../automation/cloudflare/worker.mjs'
import {dateKey} from '../src/weather.js'

function setup(t,path='/weather/forecast/sb/HRRR'){
 const day=dateKey()
 let time=Date.now(),calls=0,cached=null
 t.mock.method(Date,'now',()=>time)
 const wait=[]
 const request=new Request('https://worker.example'+path)
 const ctx={waitUntil:p=>wait.push(p)}
 const cache={match:async()=>cached?.clone(),put:async(k,v)=>{cached=v}}
 const source=forecastSource(path)
 const run=()=>cachedForecast(request,source,ctx,cache)
 const values=Array(24).fill(2)
 const hourly={time:values.map((_,i)=>day+'T'+String(i).padStart(2,'0')+':00'),temperature_2m:values,wind_speed_10m:values}
 const sample=Array(3).fill({hourly})
 t.mock.method(globalThis,'fetch',async()=>{calls++;return Response.json(sample)})
 return {run,wait,calls:()=>calls,tick:s=>time+=s*1000,request,ctx,cache,sample}
}
test('routes are fixed and TTLs follow the model',()=>{
 for(const model of ['HRRR','RRFS','blend','GFS','ECMWF']){
  const age=['GFS','ECMWF'].includes(model)?3600:900
  for(const id of ['sb','pine','ojai'])assert.equal(forecastSource('/weather/forecast/'+id+'/'+model).ttl,age)
  if(model!=='blend')assert.equal(forecastSource('/weather/lift/peak/'+model).ttl,age)
 }
 for(const path of ['report','skyport'])assert.equal(forecastSource('/weather/'+path).ttl,900)
 for(const path of ['lift/sb/blend','forecast/ej/HRRR','forecast/sb/other','https://example.org'])assert.equal(forecastSource('/weather/'+path),null)
})
test('concurrent visitors share a fetch and stale hits refresh in the background',async t=>{
 const f=setup(t)
 const [a,b]=await Promise.all([f.run(),f.run()])
 assert.equal(f.calls(),1)
 assert.deepEqual(await a.clone().json(),await b.json())
 assert.equal(a.headers.get('X-Ridgecast-Cache'),'MISS')
 f.tick(899)
 assert.equal((await f.run()).headers.get('X-Ridgecast-Cache'),'HIT')
 f.tick(1)
 const prior=await f.run()
 assert.equal(prior.headers.get('X-Ridgecast-Cache'),'STALE')
 assert.equal((await prior.json()).at,(await a.json()).at)
 await Promise.all(f.wait)
 assert.equal((await (await f.run()).json()).at,Date.now())
 assert.equal(f.calls(),2)
})
test('failed and incomplete refreshes retain good data for at most three hours',async t=>{
 const f=setup(t,'/weather/forecast/sb/GFS')
 const first=await (await f.run()).json()
 f.tick(3599)
 assert.equal((await f.run()).headers.get('X-Ridgecast-Cache'),'HIT')
 for(const result of [()=>new Response('',{status:429}),()=>Response.json([{}])]){
  f.tick(1)
  fetch.mock.mockImplementation(async()=>result())
  assert.deepEqual(await (await f.run()).json(),first)
  await Promise.all(f.wait)
 }
 f.tick(7199)
 await assert.rejects(f.run())
})
test('weather endpoints have their own limiter and permit no arbitrary queries',async t=>{
 const f=setup(t)
 const env={WEATHER_LIMIT:{limit:async()=>({success:false})}}
 const send=path=>worker.fetch(new Request('https://worker.example/weather/'+path,{headers:{'CF-Connecting-IP':'192.0.2.1'}}),env,f.ctx)
 assert.equal((await send('report?url=external')).status,404)
 assert.equal((await send('report')).status,429)
 assert.equal(f.calls(),0)
})
test('NWS list and product share one cached discussion',async t=>{
 const f=setup(t,'/weather/report')
 fetch.mock.mockImplementation(async url=>Response.json(url.endsWith('LOX')?{'@graph':[{id:'abc'}]}:{productText:'Discussion'}))
 assert.equal((await (await f.run()).json()).data.body,'Discussion')
 await f.run()
 assert.equal(fetch.mock.callCount(),2)
})
