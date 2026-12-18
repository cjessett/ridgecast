import { mkdirSync, writeFileSync } from 'node:fs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { extraTalkers, mergeStations } from '../src/wind.js'
import { SITES } from '../src/weather.js'
import worker, { lapseLocations } from '../src/server.js'

const ids=Object.keys(lapseLocations)
const madisIds=ids.filter(id=>!Object.hasOwn(extraTalkers,id))
const keys=Object.keys(SITES)
mkdirSync('public/data',{recursive:true})
// Cache shared upstream responses once per build across all three sites.
const http=globalThis.fetch, pending=new Map()
globalThis.fetch=async (url,options)=>{
 if(!pending.has(url))pending.set(url,http(url,options).catch(e=>{pending.delete(url);throw e}))
 return (await pending.get(url)).clone()
}
async function snapshot(path){
 const res=await worker.fetch(new Request('https://localhost/api/'+path))
 if(!res.ok){console.warn('Unavailable feed',path);return null}
 return res.json()
}
const [direct,regional,extras]=await Promise.all([
 promisify(execFile)('python3',['scripts/madis.py',...madisIds],{timeout:180000})
   .then(r=>JSON.parse(r.stdout)).catch(e=>{console.warn(e.message);return []}),
 Promise.all(keys.map(k=>snapshot('wind/'+k))),
 Promise.all(['cams','video','report'].map(snapshot))
])
const generatedAt=Date.now()
function save(name,data){
 writeFileSync('public/data/'+name+'.json',JSON.stringify({...data,generatedAt}))
}
for(const [i,name] of ['cams','video','report'].entries()){
 if(extras[i])save(name,extras[i])
}
if(!extras[0])console.warn('Keeping previous camera metadata')
for(const [i,site] of keys.entries()){
 const known=ids.map(id=>{
  const [lat,lon,name]=lapseLocations[id]
  return {id,lat,lon,name,lapse:true}
 })
 const stations=mergeStations([known,regional[i]?.stations||[],direct])
 const rows=new Map(stations.map(s=>[s.id,s]))
 const measured=stations.filter(s=>Number.isFinite(s.speed))
 console.log('SNAPSHOT',site,measured.length,'reporting',direct.length,'MADIS')
 if(!i)for(const id of ids){
  const s=rows.get(id)
  console.log('STATUS',id,s.source,s.at,'mph',s.speed,'deg',s.deg,'F',s.temp)
 }
 if(!measured.length||!ids.some(id=>Number.isFinite(rows.get(id).speed))){console.warn('Keeping previous observations',site);continue}
 save('wind-'+site,{stations})
}