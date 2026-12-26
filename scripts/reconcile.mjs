// Only one live writer and one archive writer run at a time. On a race,
// retain the live writer's feeds/week and the backfill's older dates.
import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {firstWeatherVideos} from '../src/weather.js'

export function combine(live,archive,readLive,readArchive,write){
 const videos=firstWeatherVideos({...archive.archive.videos,...live.archive.videos},Object.values(archive.archive.videos||{}))
 const meta={...archive.archive,videos,versions:{}}
 meta.videoQueue=live.archive.videoQueue
 meta.claimRecheckFrom=[live.archive.claimRecheckFrom,archive.archive.claimRecheckFrom].filter(Boolean).sort()[0]
 meta.claimRetryAfter=live.archive.claimRetryAfter
 meta.claimMonthRetry=live.archive.claimMonthRetry
 meta.years=[...new Set([...live.archive.years,...archive.archive.years])].sort()
 const dates=[]
 for(const year of meta.years){
  if(!/^\d{4}$/.test(year))throw Error('Invalid archive year')
  const days={...archive.archive.years.includes(year)?readArchive(year):{}}
  for(const [date,row] of Object.entries(live.archive.years.includes(year)?readLive(year):{})){
   const prior=days[date]
   if(!prior||(row.claimFinalized&&!prior.claimFinalized)||
      (!!row.claimFinalized===!!prior.claimFinalized&&row.checked>=prior.checked))days[date]=row
  }
  dates.push(...Object.keys(days))
  const content=JSON.stringify(days)
  write(year,content)
  meta.versions[year]=createHash('sha256').update(content).digest('hex').slice(0,16)
 }
 meta.first=dates.sort()[0]
 const retryAfter=Math.max(live.retryAfter||0,archive.retryAfter||0)
 return {...live,archive:meta,retryAfter,status:retryAfter>Date.now()?'unavailable':live.status}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [mode,sha]=process.argv.slice(2)
 if(!['live','archive'].includes(mode)||!/^\w{40}$/.test(sha))throw Error('Invalid arguments')
 const local=file=>JSON.parse(execFileSync('git',['show',sha+':'+file],{maxBuffer:50*1024*1024}))
 const remote=file=>JSON.parse(readFileSync(file,'utf8'))
 const [live,archive]=mode==='live'?[local,remote]:[remote,local]
 const filename=y=>'history-'+y+'.json'
 const week=combine(live('flights.json'),archive('flights.json'),y=>live(filename(y)),y=>archive(filename(y)),
  (year,content)=>writeFileSync(filename(year),content))
 writeFileSync('flights.json',JSON.stringify(week))
}
