import {fillVideoDates} from './videos.mjs'
import {history} from './history.mjs'
import {launchCodes} from '../src/weather.js'
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {setTimeout as delay} from 'node:timers/promises'
import {pathToFileURL} from 'node:url'

export function flightURL(date,start,key,siteId){
 const year=+date.slice(0,4)+(date.slice(5,7)>='10'?1:0)
 // Without an explicit period, XContest can return just the top 50 for a site.
 const filter=siteId
  ?'&filter[site]='+encodeURIComponent(siteId)+'&filter[date_mode]=period&filter[date]='+date+'&filter[date_to]='+date
  :'&filter[date]='+date
 return 'https://www.xcontest.org/api/data/?flights/world/'+year+'=&lng=en&key='+encodeURIComponent(key)+
  '&list[start]='+start+'&list[num]=500&list[sort]=sum_points&list[dir]=down'+filter+'&filter[country]=US&filter[catg]=FAI3'
}
export function normalizeFlight(item){
 if(item.league?.flight?.isPublic===false||item.league?.flight?.isActive===false)return null
 const launch=String(item.takeoff?.name||'').trim()
 const siteId=decodeURIComponent(item.takeoff?.link||'').match(/filter\[site\]=([^@&#]+)/)?.[1]
 const name=Object.keys(launchCodes).find(n=>siteId?siteId===launchCodes[n]:launch.toLowerCase()===n.toLowerCase())
 if(!name||item.takeoff?.countryIso!=='US')return null
 const link=item.league?.flight?.link
 if(!/^https:\/\/www\.xcontest\.org\/(?:\d{4}\/)?world\/en\/flights\/detail:[^\s]+$/.test(link))return null
 const route=item.league?.route||{}
 const number=value=>Number.isFinite(value)?value:null
 return {launch:name,pilot:item.pilot?.name||item.pilot?.username||'Pilot',at:item.pointStart?.time||null,
   km:number(route.distance),avgSpeedKph:number(route.avgSpeed),points:number(route.points),
   routeType:typeof route.type==='string'?route.type:null,
   glider:item.glider?.name||item.glider?.nameCompact||'',link}
}
export async function dayFlights(date,read){
 const rows=new Map()
 for(let start=0;start<5000;){
  const data=await read(date,start)
  if(data.error)throw Error('API rejected the request')
  if(!Array.isArray(data.items)||!Number.isInteger(data.list?.numberItems)||data.list.numberItems<0)throw Error('Unavailable')
  for(const item of data.items){
   const f=normalizeFlight(item)
   if(f)rows.set(f.link,f)
  }
  start+=data.items.length
  if(start>=data.list.numberItems)return [...rows.values()].sort((a,b)=>b.km-a.km)
  if(!data.items.length)break
 }
 throw Error('Incomplete day')
}
async function update(){
 const cache='public/data/flights.json'
 const archiveOnly=process.argv.includes('--archive')
 const key=process.env.XCONTEST_KEY
 if(!key)throw Error('Missing XCONTEST_KEY')
 const request=async url=>{
   await delay(archiveOnly?3000:1200)
   const res=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(16000)})
   if(!res.ok)throw Error('HTTP '+res.status)
   return res.json()
 }
 const readDay=date=>dayFlights(date,(d,start)=>request(flightURL(d,start,key)))
 const readMonth=(month,id,start)=>request(flightURL(month,start,key,id))
 const previous=key&&existsSync(cache)?JSON.parse(readFileSync(cache,'utf8')):{}
 const dateKey=d=>d.toLocaleDateString('sv-SE',{timeZone:'America/Los_Angeles'})
 const noon=Date.parse(dateKey(new Date())+'T12:00:00Z')
 const days=Array.from({length:7},(_,i)=>dateKey(new Date(noon-i*86400000)))
 const out={days:{},status:key?'ready':'links',retryAfter:previous.retryAfter||0}
 for(const date of days)if(previous.days?.[date])out.days[date]=previous.days[date]
 if(archiveOnly){
  out.days=previous.days||{}
  out.status=previous.status||'ready'
 }
 if(!archiveOnly&&Date.now()>=out.retryAfter){
  out.retryAfter=0
  for(const date of days){
   try{
    const flights=await readDay(date)
    out.days[date]={version:2,flights,checked:Date.now()}
    console.log('Flights',date,flights.length)
   }catch(error){
    const reason=/^(HTTP [0-9]{3}|API rejected the request|Unavailable|Incomplete day)$/.test(error.message)?error.message:error.name
    console.warn('XContest unavailable',reason,'Retaining previous results and stopping requests.')

    // A transient timeout may recover on the next run. Respect refusals and rate limits.
    if(/^(HTTP (401|403|429)|API rejected the request)$/.test(reason))out.retryAfter=Date.now()+12*3600000
    out.status='unavailable'
    break
   }
  }
 }
 if(out.retryAfter>Date.now())out.status='unavailable'
 await history(out,previous,readDay,readMonth,normalizeFlight,archiveOnly)
 if(archiveOnly)out.archive.videoQueue=previous.archive?.videoQueue
 else await fillVideoDates(out.archive,previous.archive?.videoQueue)
 writeFileSync(cache,JSON.stringify(out))
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await update()
