import {SITES,MODELS,getWeather,messages} from './weather.js'
const valid=Number.isFinite
const cameraRoot='https://cameras.alertcalifornia.org/public-camera-data/'
const requestText=async(url,ms=9000)=>{
 const res=await fetch(url,{headers:{'User-Agent':'Ridgecast-SB/1.0 (Santa Barbara paragliding weather)'},signal:AbortSignal.timeout(ms)})
 if(!res.ok)throw Error('Source returned '+res.status)
 return res.text()
}
const readJSON=async url=>JSON.parse(await requestText(url))
function decode(s){return s.replace(/&(?:amp|gt|lt|apos|quot|#39|#x27);/g,x=>({'&amp;':'&','&gt;':'>','&lt;':'<','&apos;':"'",'&quot;':'"','&#39;':"'",'&#x27;':"'"}[x]))}
async function video(){
 const endpoint='https://www.youtube.com/feeds/videos.xml?channel_id=UCxP03_yX4c3bls54jfCz-_w'
 const feed=await requestText(endpoint,10000).catch(()=>requestText(endpoint,5500))
 const uploads=[]
 for(const item of feed.split('<entry>').slice(1)){
  const id=item.match(/<yt:videoId>([a-zA-Z0-9_-]{11})</)?.[1]
  const posted=item.match(/<published>(.*?)</)?.[1]
  if(id&&Number.isFinite(Date.parse(posted)))uploads.push({id,posted})
 }
 const entry=feed.split('<entry>')[1]||''
 const id=entry.match(/<yt:videoId>([a-zA-Z0-9_-]{11})</)?.[1]
 if(!id)throw Error('Feed unavailable')
 return {uploads,id,title:decode(entry.match(/<title>(.*?)<\/title>/s)?.[1]||'California Weather Watch'),posted:entry.match(/<published>(.*?)</)?.[1]}
}
async function report(){
 try{
  const src='https://mesonet.agron.iastate.edu/cgi-bin/afos/retrieve.py?pil=AFDLOX&fmt=text&limit=1'
  const raw=await requestText(src,9200).catch(()=>requestText(src,4200))
  const body=raw.replace(/[\x01\x03\r]/g,'').trim()
  if(!/^AFDLOX\s*$/m.test(body)||!body.includes('Area Forecast Discussion'))throw Error('No bulletin')
  return {body,...messages(body),stamp:body.match(/^.*\bP[SD]T\b.*$/m)?.[0]}
 }catch{}
 try{return await getReport(readJSON)}
 catch{
  const body=decode((await requestText(afdPage)).match(/<pre[^>]*>([\s\S]*?)<\/pre>/i)?.[1]?.replace(/<[^>]*>/g,'')||'').trim()
  if(!body.includes('AFDLOX'))throw Error('No discussion')
  return {body,...messages(body),stamp:body.match(/^.*\bP[SD]T\b.*$/m)?.[0]}
 }
}
async function cameras(site){
 const data=await readJSON(cameraRoot+'all_cameras-v3.json')
 const cams=[]
 for(const f of data.features){
   const a=f.properties,[lon,lat]=f.geometry.coordinates
   const label=a.stream_ids?.[0]
   if(!label||lat<34.3||lat>34.9||lon< -120.1||lon> -119)continue
   const url=cameraRoot+encodeURIComponent(label)+'/latest-frame.jpg'
   cams.push({name:a.name,lat,lon,url,id:label,at:a.last_frame_ts?a.last_frame_ts*1000:null})
 }
 if(!cams.length)throw Error('No cameras')
 return {cams}
}
export const lapseLocations={
 '782SE':[34.51856,-119.79175,'Santa Ynez Crest'],
 SE425:[34.47038,-119.76220,'Via Gaitero'],
 '783SE':[34.50136,-119.72547,'La Cumbre'],
 SE068:[34.51048,-119.77265,'VOR'],
 SE234:[34.47121,-119.67688,'AntFarm'],
 MTIC1:[34.46140,-119.64901,'Montecito'],
 MPWC1:[34.49133,-119.79639,'SM Pass'],
 '421SE':[34.45609,-119.68439,'Parma'],
 KSBA:[34.42611,-119.84361,'Airport'],
 SE053:[34.45209,-119.59072,'SE053']
}
const utcTime=value=>{
 if(!value)return null
 const at=Date.parse(/(Z|[+-]\d\d:\d\d)$/i.test(value)?value:value+'Z')
 return valid(at)?new Date(at).toISOString():null
}
const fahrenheit=c=>valid(c)?c*1.8+32:null
const fromMs=n=>valid(n)&&n>=0?n*2.236936:null
async function lapseStations(){
 const data=await readJSON('https://sb-live-lapse.com/station_state.json')
 const out=[]
 for(const [id,s] of Object.entries(data.stations)){
   const pos=lapseLocations[id]||[s.lat??s.latitude,s.lon??s.longitude,id]
   if(!valid(pos[0])||!valid(pos[1]))continue
   const at=utcTime(s.wind_ob_time||data.feeds?.stations?.[id]?.ob_time_utc)
   const tempAt=utcTime(s.temp_ob_time||at)
   const recent=iso=>iso&&Date.now()-Date.parse(iso)<10800000
   out.push({id,name:s.name||pos[2],lat:pos[0],lon:pos[1],at:at||tempAt,tempAt,
     speed:recent(at)?fromMs(s.wind_spd_mps):null,deg:s.wind_dir,gust:recent(at)?fromMs(s.wind_gust_mps):null,
     temp:recent(tempAt)?fahrenheit(s.temp_c):null,source:'SB Live Lapse',lapse:true})
 }
 return out
}
// WindAlert spot numbers and corresponding MesoWest IDs, matched by station coordinates.
const talkers={
 '783SE':[635097,'La Cumbre','SCE-3456'],
 '421SE':[552206,'Parma','SCE Cielito'],
 SE425:[187768,'Via Gaitero','SCE Via Gaitero'],
 SE234:[185348,'AntFarm','SCE Gibraltar Rd'],
 SE068:[180600,'VOR','SCEdison 068'],
 '782SE':[635096,'Santa Ynez Crest','SCE-3491']
}
function mesoObservation(id,html){
 const match=html.match(/Most Recent Weather Conditions at:\s*(\d+)\/(\d+)\/(\d{4}) (\d+):(\d+) GMT/i)
 if(!match||!html.includes('Weather Conditions for '+id))return null
 const [,mo,day,year,hr,mi]=match
 const at=Date.UTC(+year,mo-1,+day,+hr,+mi)
 if(Date.now()-at>10800000||at>Date.now()+600000)return null
 const fields={}
 for(const row of html.split('Tabular Listing')[0].split(/<tr\b[^>]*>/i)){
   const cells=Array.from(row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi),m=>m[1].replace(/<[^>]+>/g,'').replace(/&nbsp;/g,' ').trim())
   if(cells.length>1)fields[cells[0]]=cells[1]
 }
 const value=(k,units)=>fields[k]?.includes(units)?parseFloat(fields[k]):null
 const dir='N NNE NE ENE E ESE SE SSE S SSW SW WSW W WNW NW NNW'.split(' ').indexOf(fields['Wind Direction'])
 const [lat,lon,name]=lapseLocations[id]
 return {id,lat,lon,name,source:'MesoWest',at:new Date(at).toISOString(),speed:fromMs(value('Wind Speed','m/s')),gust:fromMs(value('Wind Gust','m/s')),deg:dir>=0?dir*22.5:null,temp:fahrenheit(value('Temperature','C'))}
}
async function directTalker(id){
 const url='https://mesowest.utah.edu/cgi-bin/droman/meso_table_mesodyn.cgi?stn='+id+'&unit=1&time=GMT&past=0&order=1'
 return mesoObservation(id,await requestText(url,8500))
}
async function observations(site,env){
 const supplemental=['782SE','SE425']
 const extras=supplemental.map(id=>directTalker(id).catch(()=>null))
 const [regional,local]=await Promise.all([regionalStations(site,env).catch(()=>null),lapseStations().catch(()=>[])])
 const all=new Map((regional?.stations||[]).map(s=>[s.id,{...s,source:regional.source}]))
 for(const s of local){
   const other=all.get(s.id)
   if(other&&valid(other.speed)&&(!valid(s.speed)||Date.parse(other.at)>Date.parse(s.at))){
     all.set(s.id,{...other,name:s.name,lapse:true,lat:s.lat,lon:s.lon,temp:other.temp??s.temp,tempAt:valid(other.temp)?other.at:s.tempAt})
   }else{
     if(!valid(s.temp)&&valid(other?.temp)){s.temp=other.temp;s.tempAt=other.at}
     all.set(s.id,s)
   }
 }
 const direct=await Promise.all(extras)
 const missing=Object.keys(talkers).filter(id=>!supplemental.includes(id)&&!valid(all.get(id)?.speed))
 direct.push(...await Promise.all(missing.map(id=>directTalker(id).catch(()=>null))))
 for(const s of direct)if(s)all.set(s.id,{...s,lapse:!!all.get(s.id)?.lapse})
 for(const [id,[spot,name,alias]] of Object.entries(talkers)){
   const [lat,lon]=lapseLocations[id]
   const s=all.get(id)||{id,lat,lon,source:'No current observation'}
   all.set(id,{...s,name,spot,alias})
 }
 return {stations:[...all.values()],localCount:local.length,regional:regional?.source}
}
async function regionalStations(site,env){
 const [lat,lon]=site.loc
 const out=[]
 if(env?.SYNOPTIC_TOKEN){
  try{
  const q=new URLSearchParams({token:env.SYNOPTIC_TOKEN,radius:[lat,lon,25].join(','),vars:'wind_speed,wind_direction,wind_gust,air_temp',within:'90',units:'speed|mph,temp|F',status:'active'})
  const data=await readJSON('https://api.synopticdata.com/v2/stations/latest?'+q)
  for(const s of data.STATION){
   const obs=s.OBSERVATIONS,w=obs.wind_speed_value_1
   if(valid(w?.value))out.push({id:s.STID,lat:+s.LATITUDE,lon:+s.LONGITUDE,name:s.NAME,at:w.date_time,speed:w.value,temp:obs.air_temp_value_1?.value,tempAt:obs.air_temp_value_1?.date_time,deg:obs.wind_direction_value_1?.value,gust:obs.wind_gust_value_1?.value})
  }
  if(out.length)return {stations:out,source:'Synoptic Data'}
  }catch{}
 }
 const nearby=s=>valid(s.lat)&&valid(s.lon)&&Math.hypot((s.lon-lon)*.83,s.lat-lat)<.51
 const recent=at=>Date.now()-Date.parse(at)<10800000&&Date.now()-Date.parse(at)>-600000
 const fromKt=n=>valid(n)&&n>=0?n*1.15077945:null
 try{
   const {data}=await readJSON('https://mesonet.agron.iastate.edu/api/1/currents.json?wfo=LOX&minutes=180')
   for(const s of data){
    if(!nearby(s)||!recent(s.utc_valid)||fromKt(s.sknt)===null)continue
    out.push({id:s.network==='CA_ASOS'?'K'+s.station:s.station,name:s.name,lat:s.lat,lon:s.lon,temp:s.tmpf,speed:fromKt(s.sknt),deg:s.drct,gust:fromKt(s.gust),at:s.utc_valid})
   }
   if(out.length)return {stations:out,source:'Iowa Environmental Mesonet'}
 }catch{}
 const metars=await readJSON('https://aviationweather.gov/api/data/metar?bbox=34,-120.2,35,-118.7&format=json')
 for(const s of metars){
   const at=new Date(s.obsTime*1000).toISOString()
   if(!nearby(s)||!recent(at)||fromKt(s.wspd)===null)continue
   out.push({id:s.icaoId,name:s.name,lat:s.lat,lon:s.lon,temp:fahrenheit(s.temp),speed:fromKt(s.wspd),deg:s.wdir,gust:fromKt(s.wgst),at})
 }
 if(!out.length)throw Error('No observations')
 return {stations:out,source:'NOAA Aviation Weather Center'}
}
const hot=new Map()
export default {async fetch(request,env,ctx){
 const u=new URL(request.url)
 if(u.pathname==='/coast.webp')return new Response(Uint8Array.from(atob(coastWebp),c=>c.charCodeAt(0)),{headers:{'content-type':'image/webp','cache-control':'public,max-age=86400'}})
 if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405})
 if(u.pathname==='/'||u.pathname==='/index.html')return new Response(html,{headers:{'content-type':'text/html;charset=UTF-8','cache-control':'no-cache','referrer-policy':'strict-origin-when-cross-origin'}})
 const [,prefix,type,key='sb',model='blend']=u.pathname.split('/')
 const site=Object.hasOwn(SITES,key)&&SITES[key]
 const tasks={weather:[1200,()=>getWeather(site,model,readJSON)],report:[600,report],video:[1800,video],cams:[60,()=>cameras(site)],wind:[120,()=>observations(site,env)]}
 if(prefix!=='api'||!Object.hasOwn(tasks,type)||!site||!Object.hasOwn(MODELS,model))return new Response(null,{status:404})
 const [ttl,run]=tasks[type]
 const path='/api/'+type+'/'+key+'/'+model+(type==='weather'?'?v=3':'')
 const cache=globalThis.caches?.default
 const id=new Request(new URL(path,u.origin))
 try{
  const old=await cache?.match(id)
  if(old)return old
 }catch{}
 try{
  let entry=hot.get(path)
  if(!entry||entry.expires<Date.now()){
    const stale=entry
    entry={expires:Date.now()+ttl*1000,promise:run().catch(async e=>{
      if(stale&&['video','report'].includes(type)&&Date.now()-stale.created<3600000){
       entry.expires=Date.now()+60000
       entry.created=stale.created
       return stale.promise
      }
      throw e
    }),created:Date.now()}
    hot.set(path,entry)
  }
  const data=await entry.promise
  const resp=Response.json(data,{headers:{'cache-control':'public,max-age='+Math.max(1,Math.round((entry.expires-Date.now())/1000))}})
  if(cache&&ctx)ctx.waitUntil(cache.put(id,resp.clone()).catch(()=>{}))
  return resp
 }catch(err){
  hot.delete(path)
  console.warn(type,key,model,err.message?.slice(0,85))
  return Response.json({error:'Source unavailable'},{status:503,headers:{'cache-control':'no-store'}})
 }
}}
