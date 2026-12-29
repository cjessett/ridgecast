import test from 'node:test'
import assert from 'node:assert/strict'
import worker from '../automation/cloudflare/worker.mjs'

function call(path,method='GET',success=true){
 const req=new Request('https://example.com/'+path,{method,headers:{'CF-Connecting-IP':'192.0.2.1'}})
 const env={WEATHER_LIMIT:{limit:async()=>({success})}}
 return worker.fetch(req,env,{waitUntil(){}})
}

test('live endpoints restrict methods, IP rate and paths before fetching',async t=>{
 const upstream=t.mock.method(globalThis,'fetch',async()=>{throw Error('unexpected')})
 assert.equal((await call('video.json?url=bad')).status,404)
 assert.equal((await call('stations.json','POST')).status,405)
 assert.equal((await call('video.json','GET',false)).status,429)
 assert.equal(upstream.mock.callCount(),0)
})

test('wind survives MesoWest errors, enriches La Cumbre and limits stations',async t=>{
 const wind_ob_time=new Date().toISOString(),reading={wind_ob_time,wind_spd_mps:2,temp_c:10}
 t.mock.method(globalThis,'fetch',async url=>{
  if(!url.includes('sb-live-lapse.com'))throw Error('offline')
  return Response.json({stations:{'783SE':reading,other:{...reading,lat:34,lon:-119}}})
 })
 const r=await call('stations.json')
 assert.equal(r.status,200)
 assert.equal(r.headers.get('Access-Control-Allow-Origin'),'https://cjessett.github.io')
 const {stations}=await r.json()
 assert.equal(stations.length,1)
 assert.equal(stations[0].spot,635097)
 assert.equal(stations[0].speed,4.473872)
 assert.equal(stations[0].temp,50)
})

test('only valid uploads from the requested channel enter the 90s cache',async t=>{
 const entry=(id,date,channel='UCxP03_yX4c3bls54jfCz-_w')=>
  '<entry><yt:channelId>'+channel+'</yt:channelId><yt:videoId>'+id+'</yt:videoId><published>'+date+'</published><title>A &amp; B</title></entry>'
 const upstream=t.mock.method(globalThis,'fetch',async()=>new Response(
  entry('12345678901','2021-01-01')+entry('12345678902','2022-01-01')+
  entry('12345678903','2023-01-01','other')+entry('12345678904','2999-01-01')))
 const cache=new Map()
 const old=globalThis.caches
 globalThis.caches={default:{match:async k=>cache.get(k.url)?.clone(),put:async(k,r)=>cache.set(k.url,r)}}
 t.after(()=>{globalThis.caches=old})
 const r=await call('video.json')
 assert.equal(r.headers.get('cache-control'),'public, max-age=90')
 const video=await r.json()
 assert.equal(video.title,'A & B')
 assert.equal(video.id,'12345678902')
 assert.equal(video.uploads.length,2)
 assert.equal((await call('video.json','HEAD')).body,null)
 assert.equal(upstream.mock.callCount(),1)
})

test('upstream failures leave snapshots available and do not cache errors',async t=>{
 t.mock.method(globalThis,'fetch',async()=>new Response('',{status:503}))
 for(const path of ['stations.json','video.json']){
  const r=await call(path)
  assert.equal(r.status,503)
  assert.match(r.headers.get('cache-control'),/no-store/)
 }
})
