import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {launchCodes} from '../src/weather.js'

const pacific=d=>d.toLocaleDateString('sv-SE',{timeZone:'America/Los_Angeles'})
const shift=(date,n)=>new Date(Date.parse(date+'T12:00Z')+n*86400000).toISOString().slice(0,10)
const earliest='2006-10-01'
export function flightDate(f){
 const match=f.link.match(/\/(\d{1,2})\.(\d{1,2})\.(\d{4})\//)
 if(match)return match[3]+'-'+match[2].padStart(2,'0')+'-'+match[1].padStart(2,'0')
 if(!f.at||!Number.isFinite(Date.parse(f.at)))throw Error('Missing flight date')
 return pacific(new Date(f.at))
}

// Only mark dates covered after all four sites and all pages succeed.
export async function collectMonth(through,read,normalize){
 const month=through.slice(0,7)
 const rows=new Map()
 for(const [name,id] of Object.entries(launchCodes)){
  let start=0,total
  do{
   if(start>=10000)throw Error('Month too large')
   const data=await read(month,id,start)
   if(data.error)throw Error('API rejected the request')
   const count=data.list?.numberItems
   if(!Array.isArray(data.items)||!Number.isInteger(count)||count<0||
      (start&&count!==total)||start+data.items.length>count||(!data.items.length&&start<count))throw Error('Incomplete month')
   total=count
   for(const item of data.items){
    const f=normalize(item)
    if(!f){
     if(item.league?.flight?.isActive===false||item.league?.flight?.isPublic===false)continue
     throw Error('Unexpected site records')
    }
    const date=flightDate(f)
    if(f.launch!==name||date.slice(0,7)!==month||rows.has(f.link))throw Error('Unexpected month records')
    rows.set(f.link,{date,f})
   }
   start+=data.items.length
  }while(start<total)
 }
 const result={},checked=Date.now()
 for(let d=month+'-01';d<=through;d=shift(d,1))result[d]={checked,flights:[]}
 for(const {date,f} of rows.values())result[date]?.flights.push(f)
 return result
}

export async function history(week,previous,readDay,readMonth,normalize,archiveOnly){
 const meta=previous.archive
 const db={days:{},videos:meta?.videos||{},version:3,retryAfter:meta?.retryAfter||0,dailyMonth:meta?.dailyMonth}
 for(const year of meta?.years||[]){
  if(!/^\d{4}$/.test(year))throw Error('Invalid archive year')
  Object.assign(db.days,JSON.parse(readFileSync('public/data/history-'+year+'.json','utf8')))
 }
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
 const seek=()=>{while(cursor>=earliest&&db.days[cursor])cursor=shift(cursor,-1)}
 seek()
 if(archiveOnly&&cursor>=earliest&&Date.now()>=Math.max(week.retryAfter||0,db.retryAfter||0)){
  // Bound historical requests independently of the live refresh.
  const deadline=Date.now()+150000
  try{
   if(db.dailyMonth===cursor.slice(0,7)){
    for(let i=0;i<8&&cursor>=earliest&&cursor.slice(0,7)===db.dailyMonth;i++){
     db.days[cursor]={flights:await readDay(cursor),checked:Date.now()}
     seek()
    }
   }else{
    for(let i=0;i<3&&cursor>=earliest&&Date.now()<deadline;i++){
     const result=await collectMonth(cursor,readMonth,normalize)
     const count=Object.values(result).reduce((n,d)=>n+d.flights.length,0)
     console.log('Historical month through',cursor,count,'flights')
     for(const [date,day] of Object.entries(result)){
      if(day.flights.length)console.log('Archived',date,day.flights.length)
      db.days[date]??=day
     }
     seek()
    }
   }
  }catch(e){
   const denied=/^(HTTP (401|403|429)|API rejected the request)$/.test(e.message)
   const reason=/^(HTTP \d{3}|API rejected the request|Unexpected site records|Unexpected month records|Incomplete month|Missing flight date|Month too large)$/.test(e.message)?e.message:e.name
   console.warn('Archive paused',cursor,reason)
   if(denied)week.retryAfter=Date.now()+12*3600000
   else if(/^(Unexpected |Incomplete month|Missing flight date|Month too large)/.test(reason))db.dailyMonth=cursor.slice(0,7)
   else db.retryAfter=Date.now()+3600000
  }
 }
 if(process.env.GITHUB_STEP_SUMMARY){
  const dates=Object.keys(db.days).sort()
  const next=cursor<earliest?'Complete':'Next date to check: '+cursor
  const summary=['### Flight archive',dates.length+' days from '+dates[0]+' through '+dates.at(-1),next]
  if(week.retryAfter>Date.now()||db.retryAfter>Date.now())summary.push('Historical requests paused until '+new Date(Math.max(week.retryAfter||0,db.retryAfter||0)).toISOString())
  writeFileSync(process.env.GITHUB_STEP_SUMMARY,summary.join('\n\n')+'\n',{flag:'a'})
 }
 const years={}
 for(const [date,day] of Object.entries(db.days)){
  const year=date.slice(0,4)
  ;(years[year]??={})[date]=day
 }
 const versions={}
 for(const [year,days] of Object.entries(years)){
  const content=JSON.stringify(days)
  versions[year]=createHash('sha256').update(content).digest('hex').slice(0,16)
  writeFileSync('public/data/history-'+year+'.json',content)
 }
 const dates=Object.keys(db.days).sort()
 week.archive={first:dates[0],next:cursor<earliest?null:cursor,years:Object.keys(years),versions,videos:db.videos,retryAfter:db.retryAfter,dailyMonth:db.dailyMonth,complete:cursor<earliest}
 console.log('Archive coverage',dates.length,'days',dates[0],dates.at(-1),Object.keys(db.videos).length,'videos')

}