import {liveStations} from '../../src/server.js'

const channel='UCxP03_yX4c3bls54jfCz-_w'
async function latestVideo(){
 const res=await fetch('https://www.youtube.com/feeds/videos.xml?channel_id='+channel,
  {headers:{'User-Agent':'Ridgecast-SB/1.0'},signal:AbortSignal.timeout(6000)})
 if(!res.ok)throw Error('YouTube unavailable')
 const feed=await res.text()
 const uploads=[]
 for(const item of feed.split('<entry>').slice(1)){
  const id=item.match(/<yt:videoId>([a-zA-Z0-9_-]{11})</)?.[1]
  const posted=item.match(/<published>(.*?)</)?.[1]
  if(!item.includes('<yt:channelId>'+channel+'</yt:channelId>')||!id||!Number.isFinite(Date.parse(posted))||Date.parse(posted)>Date.now())continue
  const title=(item.match(/<title>([\s\S]*?)<\/title>/)?.[1]||'California Weather Watch').replace(/&(amp|gt|lt|apos|quot|#39|#x27);/g,(_,key)=>({amp:'&',gt:'>',lt:'<',apos:"'",quot:'"','#39':"'",'#x27':"'"})[key])
  uploads.push({id,posted,title})
 }
 uploads.sort((a,b)=>Date.parse(b.posted)-Date.parse(a.posted))
 if(!uploads.length)throw Error('No uploads')
 return {...uploads[0],uploads:uploads.map(({id,posted})=>({id,posted})),generatedAt:Date.now()}
}

const pending=new Map()
async function load(path){
 if(path==='/video.json')return latestVideo()
 const data=await liveStations()
 if(!data.stations.some(s=>Number.isFinite(s.speed)))throw Error('No wind reports')
 return data
}

export async function liveFeed(req,ctx,cache=globalThis.caches?.default){
 const key=new Request(req.url)
 const saved=await cache?.match(key).catch(()=>null)
 if(saved)return saved
 const path=new URL(req.url).pathname
 if(!pending.has(path)){
  const task=load(path).finally(()=>pending.delete(path))
  pending.set(path,task)
 }
 const data=await pending.get(path)
 const response=Response.json(data,{headers:{
  'Access-Control-Allow-Origin':'https://cjessett.github.io',
  'Cache-Control':'public, max-age=90',
  'X-Content-Type-Options':'nosniff'
 }})
 if(cache)ctx.waitUntil(cache.put(key,response.clone()).catch(()=>{}))
 return response
}
