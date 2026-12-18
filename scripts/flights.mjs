import {history} from './history.mjs'
import {launchCodes} from '../src/weather.js'
import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs'
import {setTimeout as delay} from 'node:timers/promises'
import {pathToFileURL} from 'node:url'

export function flightURL(date,start,key){
 const year=+date.slice(0,4)+(date.slice(5,7)>='10'?1:0)
 return 'https://www.xcontest.org/api/data/?flights/world/'+year+'=&lng=en&key='+encodeURIComponent(key)+
  '&list[start]='+start+'&list[num]=500&list[sort]=sum_points&list[dir]=down&filter[date]='+date+'&filter[country]=US&filter[catg]=FAI3'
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
 const cache='.flights/week.json'
 const key=process.env.XCONTEST_KEY
 const request=async url=>{
   await delay(1200)
   const res=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(16000)})
   if(!res.ok)throw Error('HTTP '+res.status)
   return res.json()
 }
 const readDay=date=>dayFlights(date,async(d,start)=>{
  const page=await request(flightURL(d,start,key))
  if(date==='2026-12-05'&&page.items?.length){
   console.log('Daily fields',Object.keys(page.items[0].pointStart||{}).join(','),Object.keys(page.items[0].takeoff||{}).join(','),Object.keys(page.list||{}).join(','))
  }
  return page
 })
 const readSeason=(year,id,start)=>request(flightURL(year+'-01-01',start,key).replace('filter[date]='+year+'-01-01','filter[site]='+id))
 const previous=key&&existsSync(cache)?JSON.parse(readFileSync(cache,'utf8')):{}
 const dateKey=d=>d.toLocaleDateString('sv-SE',{timeZone:'America/Los_Angeles'})
 const noon=Date.parse(dateKey(new Date())+'T12:00:00Z')
 const days=Array.from({length:7},(_,i)=>dateKey(new Date(noon-i*86400000)))
 const out={days:{},status:key?'ready':'links',retryAfter:previous.retryAfter||0}
 for(const date of days)if(previous.days?.[date])out.days[date]=previous.days[date]
 if(key&&Date.now()>=out.retryAfter){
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
 if(key){
  mkdirSync('.flights',{recursive:true})
  try{await history(out,previous,readDay,readSeason,normalizeFlight,async()=>{
    const base=flightURL('2026-12-05',0,key).split('&filter[date]')[0]
    const filters='&filter[country]=US&filter[catg]=FAI3'
    const area='&filter[point]=-119.7028%2034.494317&filter[radius]=5000&filter[mode]=START'
    const month='&filter[date_mode]=period&filter[date]=2026-12&filter[date_to]=2026-12'
    for(const [label,q] of [['area day',area+'&filter[date]=2026-12-05'],['area month',area+month],['EJ month','&filter[site]='+launchCodes['EJ Bowl']+month],['EJ year','&filter[site]='+launchCodes['EJ Bowl']]]){
     const data=await request(base+filters+q)
     if(data.error)throw Error('API rejected the request')
     const rows=data.items||[]
     const local=rows.map(normalizeFlight).filter(Boolean)
     const fifth=local.filter(f=>/\/0?5\.12\.2026\//.test(f.link))
     console.log('Compare',label,JSON.stringify({total:data.list?.numberItems,returned:rows.length,local:local.length,fifth:fifth.length,days:new Set(local.map(f=>f.at?.slice(0,10))).size,first:local[0]?.points,last:local.at(-1)?.points}))
    }
  })}
  catch{console.warn('History unavailable, preserving weekly data')}
 }
 if(key&&JSON.stringify(previous)!==JSON.stringify(out)){
  mkdirSync('.flights',{recursive:true})
  writeFileSync(cache,JSON.stringify(out))
  if(process.env.GITHUB_OUTPUT)writeFileSync(process.env.GITHUB_OUTPUT,'changed=true\n',{flag:'a'})
 }
 writeFileSync('public/data/flights.json',JSON.stringify(out))
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await update()
