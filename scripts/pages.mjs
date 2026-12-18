import { mkdirSync, writeFileSync, copyFileSync } from 'node:fs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { SITES } from '../src/weather.js'
import worker, { lapseLocations } from '../worker/index.js'

const ids=Object.keys(lapseLocations)
const keys=Object.keys(SITES)
mkdirSync('public/data',{recursive:true})
const template=await (await worker.fetch(new Request('https://localhost/'))).text()
const html=template.replace('<html lang="en">','<html lang="en" data-pages>').replace('src="/coast.webp"','src="./coast.webp"')
if(!html.includes('data-pages>')||!html.includes('./coast.webp'))throw Error('Static page not configured')
writeFileSync('public/index.html',html)
copyFileSync('src/coast.webp','public/coast.webp')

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
 promisify(execFile)('python3',['scripts/madis.py',...ids],{timeout:180000})
   .then(r=>JSON.parse(r.stdout)).catch(e=>{console.warn(e.message);return []}),
 Promise.all(keys.map(k=>snapshot('wind/'+k))),
 Promise.all(['cams','video','report'].map(snapshot))
])
const byId=new Map(direct.map(s=>[s.id,s]))
const generatedAt=Date.now()
function save(name,data){
 writeFileSync('public/data/'+name+'.json',JSON.stringify({...data,generatedAt}))
}
for(const [i,name] of ['cams','video','report'].entries()){
 if(extras[i])save(name,extras[i])
}
if(!extras[0])throw Error('No camera metadata. Keep previous deployment.')
for(const [i,site] of keys.entries()){
 const rows=new Map((regional[i]?.stations||[]).map(s=>[s.id,s]))
 for(const id of ids){
  const [lat,lon,name]=lapseLocations[id]
  const s=rows.get(id)||{id,lat,lon,name,source:'No current observation'}
  const obs=byId.get(id)
  if(obs&&(!Number.isFinite(s.speed)||!s.at||Date.parse(obs.at)>=Date.parse(s.at))){
   const tempAt=obs.temp!=null?obs.at:s.tempAt||s.at
   rows.set(id,{...s,...obs,temp:obs.temp??s.temp,tempAt})
  }else rows.set(id,s)
 }
 const stations=[...rows.values()]
 const measured=stations.filter(s=>Number.isFinite(s.speed))
 console.log('SNAPSHOT',site,measured.length,'reporting',direct.length,'MADIS')
 if(!i)for(const id of ids){
  const s=rows.get(id)
  console.log('STATUS',id,s.source,s.at,'mph',s.speed,'deg',s.deg,'F',s.temp)
 }
 if(!measured.length||!ids.some(id=>Number.isFinite(rows.get(id).speed)))throw Error('Insufficient observations')
 save('wind-'+site,{stations})
}
