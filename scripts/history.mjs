import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {launchCodes} from '../src/weather.js'

const pacific=d=>d.toLocaleDateString('sv-SE',{timeZone:'America/Los_Angeles'})
const shift=(date,n)=>new Date(Date.parse(date+'T12:00Z')+n*86400000).toISOString().slice(0,10)
const season=d=>Number(d.slice(0,4))+(d.slice(5,7)>='10'?1:0)
const cache='.flights/history.json'
export function flightDate(f){
 const match=f.link.match(/\/(\d{2})\.(\d{2})\.(\d{4})\//)
 if(match)return match[3]+'-'+match[2]+'-'+match[1]
 if(!f.at||!Number.isFinite(Date.parse(f.at)))throw Error('Missing flight date')
 return pacific(new Date(f.at))
}

// Only mark dates covered after all four sites and all pages succeed.
export async function collectSeason(year,through,read,normalize){
 const rows=new Map()
 for(const [name,id] of Object.entries(launchCodes)){
  let start=0,total
  do{
   if(start>=10000)throw Error('Season too large')
   const data=await read(year,id,start)
   if(data.error)throw Error('API rejected the request')
   const count=data.list?.numberItems
   if(!Array.isArray(data.items)||!Number.isInteger(count)||count<0||
      (start&&count!==total)||(!data.items.length&&start<count))throw Error('Incomplete season')
   total=count
   for(const item of data.items){
    const f=normalize(item)
    if(!f){
     if(item.league?.flight?.isActive===false||item.league?.flight?.isPublic===false)continue
     throw Error('Unexpected site records')
    }
    const date=flightDate(f)
    if(f.launch!==name||season(date)!==year||rows.has(f.link))throw Error('Unexpected season records')
    rows.set(f.link,{date,f})
   }
   start+=data.items.length
  }while(start<total)
 }
 const result={},checked=Date.now()
 for(let d=(year-1)+'-10-01';d<=through;d=shift(d,1))result[d]={checked,flights:[]}
 for(const {date,f} of rows.values())result[date]?.flights.push(f)
 return result
}

export async function history(week,previous,readDay,readSeason,normalize,compare){
 const db=existsSync(cache)?JSON.parse(readFileSync(cache,'utf8')):{days:{},videos:{}}
 const today=pacific(new Date()),end=shift(today,-7)
 for(const [date,day] of Object.entries(previous.days||{})){
  if(date<=end&&day.version===2)db.days[date]=day
 }
 if(existsSync('public/data/video.json')){
  const feed=JSON.parse(readFileSync('public/data/video.json','utf8'))
  for(const v of [...(feed.uploads||[feed])].reverse()){
   if(Number.isFinite(Date.parse(v.posted))&&/^[\w-]{11}$/.test(v.id))db.videos[pacific(new Date(v.posted))]=v.id
  }
 }
 let cursor=end
 while(cursor>='2006-10-01'&&db.days[cursor])cursor=shift(cursor,-1)
 const enabled=week.status==='ready'&&cursor>='2006-10-01'&&Date.now()>=(db.retryAfter||0)
 if(enabled){
  const batch=!db.byDay
  try{
   if(!db.checkedDec5){
    const date='2026-12-05'
    const flights=await readDay(date)
    console.log('Compare daily',date,db.days[date]?.flights.length,flights.length)
    db.days[date]={flights,checked:Date.now()}
    db.checkedDec5=true
    await compare()
   }else if(batch){
    const year=season(cursor)
    const result=await collectSeason(year,cursor,readSeason,normalize)
    const count=Object.values(result).reduce((n,d)=>n+d.flights.length,0)
    if(!count&&year===season(end)&&cursor.slice(5,7)!=='10')throw Error('Empty current season')
    db.days={...result,...db.days}
    console.log('Historical season through',cursor,count,'flights')
   }else{
    for(let i=0;i<8&&cursor>='2006-10-01';i++,cursor=shift(cursor,-1)){
     if(!db.days[cursor])db.days[cursor]={flights:await readDay(cursor),checked:Date.now()}
    }
   }
  }catch(e){
   const denied=/^(HTTP (401|403|429)|API rejected the request)$/.test(e.message)
   const reason=/^(HTTP \d{3}|API rejected the request|Unexpected site records|Unexpected season records|Incomplete season|Empty current season|Missing flight date|Season too large)$/.test(e.message)?e.message:e.name
   console.warn('Archive paused',reason)
   if(denied)week.retryAfter=Date.now()+12*3600000
   else if(batch&&!/^(HTTP 5|TimeoutError|TypeError)/.test(reason))db.byDay=true
   else db.retryAfter=Date.now()+3600000
  }
 }
 const years={}
 for(const [date,day] of Object.entries(db.days)){
  const year=date.slice(0,4)
  ;(years[year]??={})[date]=day
 }
 for(const [year,days] of Object.entries(years))writeFileSync('public/data/history-'+year+'.json',JSON.stringify(days))
 const dates=Object.keys(db.days).sort()
 week.archive={first:dates[0],years:Object.keys(years),videos:db.videos}
 console.log('Archive coverage',dates.length,'days',dates[0],dates.at(-1),Object.keys(db.videos).length,'videos')
 writeFileSync(cache,JSON.stringify(db))
}
