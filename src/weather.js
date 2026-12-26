export const launchCodes={'EJ Bowl':'MzA3MA.i-Dv49EdvLvP',VOR:'NTM3Ng.MUwwVm8qOWcG',Skyport:'MjAxMw.NLNIO60jT8y_',Nuthouse:'Mzk3NA.nyJCEVt1_2_F'}
const ojaiTown={name:'Ojai',loc:[34.4488,-119.2429],meters:228}
export const SITES={
 sb:{lift:{name:'Skyport',feet:2900},town:{name:'Santa Barbara',loc:[34.4208,-119.6982],meters:15},name:'Santa Barbara',peak:'La Cumbre Peak',feet:3997,loc:[34.4944,-119.7125],low:[34.450,-119.714],valley:'Santa Barbara foothills',levels:[3000,5000]},
 ojai:{town:ojaiTown,name:'Ojai',peak:'Nuthouse',feet:1719,loc:[34.486,-119.291],levels:[3000,5000]},
 pine:{town:{name:'LZ · 4,000 ft',loc:[34.561,-119.167],meters:1219.2},name:'Pine Mountain',peak:'South launch',feet:7000,loc:[34.636,-119.306],low:[34.561,-119.167],valley:'Piedra Blanca',levels:[5000,6500,8000]}
}
export const comparisonDays=15
export const MODELS={blend:'best_match',RRFS:'ncep_rrfs_conus',HRRR:'ncep_hrrr_conus',ECMWF:'ecmwf_ifs025',GFS:'ncep_gfs_global'}
const zone='America/Los_Angeles'
export const dateKey=(d=new Date())=>d.toLocaleDateString('sv-SE',{timeZone:zone})

// YouTube feeds are newest first and older entries eventually drop off the feed.
// Keep the first publication time so later snapshots cannot replace it.
export function firstWeatherVideos(archive={},uploads=[],now=Date.now()){
 const days={...archive}
 for(const video of uploads){
  const at=Date.parse(video?.posted)
  if(!Number.isFinite(at)||at>now||typeof video.id!=='string'||!/^[\w-]{11}$/.test(video.id))continue
  const day=dateKey(new Date(at))
  if(Date.parse(days[day]?.posted)<=at)continue
  days[day]={id:video.id,posted:video.posted}
 }
 return days
}

export const shiftFlightDate=(date,n)=>new Date(Date.parse(date+'T12:00Z')+n*86400000).toISOString().slice(0,10)
export function weatherWatchSource(watchDays,date,archive){
 const videoId=day=>{
  const video=watchDays[day]
  const id=video?.id??video // Older snapshots stored just the ID.
  return typeof id==='string'&&/^[\w-]{11}$/.test(id)?id:null
 }
 const today=videoId(date)
 const id=today||(!archive&&videoId(shiftFlightDate(date,-1)))
 if(id)return {url:'https://www.youtube.com/watch?v='+id,label:'California Weather Watch'+(today?'':' (previous day)')}
 if(!archive)return null
 const range='after:'+shiftFlightDate(date,-1)+' before:'+shiftFlightDate(date,1)
 return {url:'https://www.youtube.com/@CaliforniaWeatherWatch/search?query='+encodeURIComponent(range),label:'Search California Weather Watch'}
}

// Compare publication dates in Pacific time, never the snapshot generation time.
export async function dailyVideo(candidates,readFeed,now=Date.now()){
 const usable=v=>typeof v?.id==='string'&&/^[\w-]{11}$/.test(v.id)&&typeof v.title==='string'&&Date.parse(v.posted)<=now
 const best=candidates.filter(usable).sort((a,b)=>Date.parse(b.posted)-Date.parse(a.posted))[0]
 if(best&&dateKey(new Date(best.posted))===dateKey(new Date(now)))return best
 try{
  const fresh=await readFeed()
  if(usable(fresh)&&(!best||Date.parse(fresh.posted)>Date.parse(best.posted)))return fresh
 }catch{}
 if(best)return best
 throw Error('No dated upload available')
}
const valid=Number.isFinite
const levels=[1000,925,900,850,800,750,700]
export function weatherURL(site,model,basic=false,thermal=true){
 const points=[site.loc,...(site.low?[site.low]:[]),site.town.loc]
 const extra=['weather_code','precipitation_probability','cloud_cover','is_day']
 const aloft=levels.flatMap(p=>['wind_speed','wind_direction','geopotential_height'].map(k=>k+'_'+p+'hPa'))
 const sounding=thermal&&model!=='blend'&&!basic?['dew_point_2m',...profileLevels.flatMap(p=>['temperature_'+p+'hPa',...(!levels.includes(p)?['geopotential_height_'+p+'hPa']:[])])]:[]
 const hourly=[...(model==='HRRR'&&thermal&&!basic?['boundary_layer_height']:[]),'temperature_2m','wind_gusts_10m',...sounding,'wind_speed_10m','wind_direction_10m',...(model==='blend'?extra:[]),...(!basic?aloft:[])]
 const q=new URLSearchParams({latitude:points.map(p=>p[0]).join(','),longitude:points.map(p=>p[1]).join(','),elevation:points.map((p,i)=>p===site.town.loc?site.town.meters:i?(site.feet>6000?936:100):Math.round(site.feet*.3048)).join(','),timezone:zone,temperature_unit:'fahrenheit',wind_speed_unit:'mph',forecast_days:({RRFS:5,HRRR:3,ECMWF:comparisonDays,GFS:comparisonDays})[model]||7,models:MODELS[model],hourly:hourly.join(',')})
 if(model==='blend')q.set('daily','temperature_2m_max,temperature_2m_min,weather_code,precipitation_probability_max,sunrise,sunset')
 return 'https://api.open-meteo.com/v1/forecast?'+q
}
export function windAt(column,ft){
 const z=ft*.3048
 const v=column.filter(p=>p.every(valid)&&p[1]>=0).sort((a,b)=>a[0]-b[0])
 const ix=v.findIndex(p=>p[0]>=z)
 if(ix<0)return null
 if(v[ix][0]===z)return v[ix].slice(1)
 if(!ix)return null
 const [a,b]=[v[ix-1],v[ix]],f=(z-a[0])/(b[0]-a[0])
 const part=fn=>(1-f)*a[1]*fn(a[2]*Math.PI/180)+f*b[1]*fn(b[2]*Math.PI/180)
 const x=part(Math.sin),y=part(Math.cos),s=Math.hypot(x,y)
 return [s,s<.5?null:(Math.atan2(x,y)*180/Math.PI+360)%360]
}
export function normalize(data,site){
 const [base,low]=Array.isArray(data)?data:[data]
 const town=data[site.low?2:1]
 const th=town?.hourly,td=town?.daily
 const h=base.hourly,d=base.daily
 if(!h?.time?.length)throw Error('No forecast')
 const rows=h.time.map((time,i)=>{
   const v=k=>h[k]?.[i]
   const winds=site.levels.map(ft=>{
     const point=ft<site.feet?low:base
     if(!point?.hourly||point.hourly.time[i]!==time||point.elevation>=ft*.3048)return null
     const column=levels.map(p=>['geopotential_height','wind_speed','wind_direction'].map(k=>point.hourly[k+'_'+p+'hPa']?.[i]))
     const floor=point.elevation
     if(valid(floor)){
       const above=column.filter(p=>p[0]>floor+10)
       above.push([floor+10,point.hourly.wind_speed_10m?.[i],point.hourly.wind_direction_10m?.[i]])
       return windAt(above,ft)
     }
     return windAt(column,ft)
   })
   const top=h.dew_point_2m?thermalTop(base.elevation,v('temperature_2m'),v('dew_point_2m'),profileLevels.map(p=>[v('geopotential_height_'+p+'hPa'),v('temperature_'+p+'hPa')])):null
   const depth=v('boundary_layer_height')
   return {time,top,blDepth:valid(depth)&&depth>=0?Math.round(depth/.3048):null,winds:[valid(v('wind_speed_10m'))?[v('wind_speed_10m'),v('wind_direction_10m')]:null,...winds],temp:v('temperature_2m'),townTemp:th?.time[i]===time?th.temperature_2m?.[i]:null,code:v('weather_code'),rain:v('precipitation_probability'),cloud:v('cloud_cover'),gust:v('wind_gusts_10m'),day:v('is_day')}
 })
 const days=d?.time.map((date,i)=>({date,townHi:td?.time[i]===date?td.temperature_2m_max?.[i]:null,townLo:td?.time[i]===date?td.temperature_2m_min?.[i]:null,hi:d.temperature_2m_max[i],lo:d.temperature_2m_min[i],code:d.weather_code[i],rain:d.precipitation_probability_max?.[i],rise:d.sunrise?.[i],set:d.sunset?.[i]}))
 return {days,rows,at:Date.now()}
}
export async function getWeather(site,model,read){
 try{return normalize(await read(weatherURL(site,model)),site)}
 catch{
   if(model!=='blend')try{return normalize(await read(weatherURL(site,model,false,false)),site)}catch{}
   return normalize(await read(weatherURL(site,model,true)),site)
 }
}
export function messages(body){
 const cleaned=body.replace(/\r/g,'')
 const part=cleaned.match(/^\s*\.?KEY MESSAGES?\b[^\n]*\n([\s\S]*?)(?=\n\s*(?:&&|\.[A-Z]|\$\$)|(?![\s\S]))/im)
 const synopsis=cleaned.match(/^\s*\.?SYNOPSIS\b[^\n]*\n([\s\S]*?)(?=\n\s*(?:&&|\.[A-Z]|\$\$)|(?![\s\S]))/im)
 const text=(part?.[1]?.trim()||synopsis?.[1]||'').trim()
 return {label:part?.[1]?.trim()?'Key messages':'Synopsis',items:text.split(/\n\s*(?:[-*•]|\d+\.)\s+|\n\s*\n/).map(x=>x.replace(/^\s*(?:[-*•]|\d+\.)\s+/,'').replace(/\s+/g,' ').trim()).filter(Boolean)}
}
const afdPage='https://forecast.weather.gov/product.php?site=LOX&issuedby=LOX&product=AFD&format=CI&version=1&glossary=0'
export async function getReport(read){
 const root='https://api.weather.gov/products/'
 const list=await read(root+'types/AFD/locations/LOX')
 const id=list['@graph'][0].id
 if(!/^[a-f0-9-]+$/i.test(id))throw Error()
 const p=await read(root+id)
 if(!p.productText)throw Error()
 return {body:p.productText,issued:p.issuanceTime,...messages(p.productText)}
}

// Estimate the top of dry surface-based lift, in ft MSL. Temperatures are °F.
const profileLevels=[1000,975,950,925,900,875,850,825,800,775,750,725,700,650,600,550,500,450,400]
export function thermalTop(elevation,temp,dew,profile){
 if(![elevation,temp,dew].every(valid))return null
 const lcl=Math.max(0,(temp-dew)*5/9*125)
 const column=profile.filter(([z,t])=>valid(z)&&valid(t)&&z>elevation+10).sort((a,b)=>a[0]-b[0])
 let last
 for(const [z,t] of column){
   const h=z-elevation-2
   const lift=(temp-t)*5/9-.0098*h
   if(lift<=0&&!last)return 0
   if(lift<=0||h>=lcl){
     const neutral=lift<=0?last.h+(h-last.h)*last.lift/(last.lift-lift):h
     const depth=Math.min(neutral,lcl)
     return depth<1?0:Math.round((elevation+2+depth)/.3048)
   }
   last={h,lift}
 }
 return null
}
export function median(values){
 const sorted=values.filter(valid).sort((a,b)=>a-b)
 const n=sorted.length
 return n?(sorted[(n-1)>>1]+sorted[n>>1])/2:null
}
export function medianWind(samples){
 const winds=samples.filter(w=>valid(w?.[0]))
 const speed=median(winds.map(w=>w[0]))
 if(speed===null)return null
 const dirs=winds.filter(w=>w[0]>=.5&&valid(w[1])).map(w=>(w[1]+360)%360).sort((a,b)=>a-b)
 // Unwrap across the empty semicircle. Opposing or widely dispersed winds have no consensus.
 const start=dirs.find(d=>dirs.every(x=>(x-d+360)%360<180))
 const dir=start===undefined?null:(start+median(dirs.map(d=>(d-start+360)%360)))%360
 return [speed,dir]
}
export function age(ms,now=Date.now()){
 if(!valid(ms))return ''
 const mins=Math.floor((now-ms)/60000)
 if(mins<0)return 'just now'
 if(mins===0)return 'less than a minute ago'
 const n=mins<60?mins:Math.floor(mins/60)
 return n+' '+(mins<60?'minute':'hour')+(n===1?'':'s')+' ago'
}
export function bulletinTime(text){
 const m=text?.match(/(\d{1,2})(\d\d)\s*(AM|PM)\s+P([SD])T\s+\w+\s+(\w+)\s+(\d{1,2})\s+(\d{4})/i)
 if(!m)return null
 const hr=+m[1]%12+(m[3].toUpperCase()==='PM'?12:0)
 const mon='jan feb mar apr may jun jul aug sep oct nov dec'.split(' ').indexOf(m[5].slice(0,3).toLowerCase())
 return mon<0?null:Date.UTC(+m[7],mon,+m[6],hr+(m[4].toUpperCase()==='S'?8:7),+m[2])
}

export function hoursForDay(rows,date,allHours=false){
 return rows.filter(r=>{
  const h=Number(r.time.slice(11,13))
  return r.time.startsWith(date)&&(allHours||(h>=8&&h<=18))
 })
}
export function forecastMetrics(rows,altitude,feet){
 const winds=rows.map(r=>r?.winds[altitude]).filter(w=>valid(w?.[0]))
 const [speed,direction]=medianWind(winds)||[null,null]
 const values=k=>rows.map(r=>r?.[k]).filter(valid)
 const gust=values('gust'),temp=values('temp'),townTemp=values('townTemp'),top=values('top').map(t=>t||feet)
 return {speed,direction,gust:median(gust),temp:median(temp),townTemp:median(townTemp),top:median(top),
  counts:{speed:winds.length,direction:winds.filter(([s,d])=>s>=.5&&valid(d)).length,gust:gust.length,temp:temp.length,townTemp:townTemp.length,top:top.length}}
}

export function discussionSections(body){
 const sections={}
 const parts=body.replace(/\r/g,'').split(/^(?=\.[A-Z]|&&|\$\$)/gm)
 for(const part of parts){
  const match=part.match(/^\.(SYNOPSIS|SHORT TERM|LONG TERM|MARINE|BEACHES|AVIATION)\b[^\n]*\n([\s\S]*)/i)
  if(!match)continue
  const name=match[1].toLowerCase().replace(/\b\w/g,c=>c.toUpperCase())
  const content=match[2].trim()
  if(content)sections[name]=[sections[name],content].filter(Boolean).join('\n\n')
 }
 return sections
}


// Use linear interpolation between ranked flights, excluding missing points.
export function dayScore(flights,metric){
 if(metric==='count')return flights.length
 const scores=flights.map(f=>f.points).filter(valid).sort((a,b)=>a-b)
 if(!scores.length)return null
 if(metric==='best')return scores.at(-1)
 if(metric==='median')return median(scores)
 if(metric==='sum'||metric==='mean'){
  const sum=scores.reduce((a,b)=>a+b,0)
  return metric==='sum'?sum:sum/scores.length
 }
 const i=(scores.length-1)*.9,lo=Math.floor(i)
 return scores[lo]+(scores[Math.ceil(i)]-scores[lo])*(i-lo)
}


// Private point extracts from scripts/weathernext.py. Only normalized values enter
// the comparison table. All measurements in the exchange file use SI units.
export const wnModel='WeatherNext 3'
export function weatherNext(data,siteKey,now=Date.now(),sourceFeet=SITES[siteKey]?.feet){
 const init=Date.parse(data?.init)
 const site=SITES[siteKey],items=data?.sites?.[siteKey]
 if(data?.format!=='ridgecast-wn3-v1'||!['surface','profiles'].includes(data.mode)||
    !site||!Array.isArray(items)||!items.length||items.length>21||!valid(init)||init>now||
    init%21600000!==0)throw Error('Choose a Ridgecast WeatherNext 3 forecast file.')
 if(now-init>=86400000)throw Error('This model run is over 24 hours old. Load a newer forecast.')
 const bounded=(v,min,max)=>valid(v)&&v>=min&&v<=max?v:null
 const fahrenheit=k=>bounded(k,150,360)===null?null:(k-273.15)*1.8+32
 const mph=2.236936292
 const hours=new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',hourCycle:'h23'})
 const times=new Set()
 const rows=items.map(item=>{
  const ms=Date.parse(item?.time)
  if(!valid(ms)||ms<=init||ms-init>360*3600000||ms%3600000!==0)throw Error('Invalid WeatherNext forecast time.')
  const date=new Date(ms),hour=hours.format(date),time=dateKey(date)+'T'+hour+':00'
  if(!['09','12','15'].includes(hour)||times.has(time))throw Error('Unexpected or duplicate WeatherNext time.')
  times.add(time)
  const temp=fahrenheit(item.temp),townTemp=fahrenheit(item.townTemp)
  const speed=bounded(item.speed,0,150),direction=bounded(item.direction,0,360)
  const surface=speed===null?null:[speed*mph,direction||null]
  const profile=data.mode==='profiles'
  const levels=column=>profile&&Array.isArray(column)?column.filter(p=>Array.isArray(p)&&p.length===4&&
    bounded(p[0],-500,20000)!==null):[]
  const launch=levels(item.profile)
  const winds=site.levels.map(ft=>{
   const source=ft<site.feet?levels(item.low):launch
   return windAt(source.filter(([,u,v])=>bounded(u,-200,200)!==null&&bounded(v,-200,200)!==null)
    .map(([z,u,v])=>[z,Math.hypot(u,v)*mph,(Math.atan2(-u,-v)*180/Math.PI+360)%360]),ft)
  })
  const dew=profile?fahrenheit(item.dew):null
  const cloudBase=valid(temp)&&valid(dew)?sourceFeet+(2+Math.max(0,temp-dew)*5/9*125)/.3048:null
  const top=thermalTop(sourceFeet*.3048,temp,dew,launch.map(([z,,,t])=>[z,fahrenheit(t)]))
  return {time,temp,townTemp,top,cloudBase,winds:[surface,...winds],gust:null}
 })
 if(!rows.some(r=>r.winds[0]&&valid(r.temp)&&r.time.slice(0,10)>=dateKey(new Date(now))))
  throw Error('No current WeatherNext 3 forecast for this launch.')
 return {rows,init,mode:data.mode}
}

// Allen (NASA 20060004052), simplified with fixed core/outer radius ratio.
const sink=1.2, coreRatio=.36, peak=1/4.4
const shape=r=>3/(1+coreRatio+coreRatio**2)*Math.cbrt(r)*(1-1.1*r)
export function usableLift(feet,cap,tempK,solar){
 if(![feet,cap,tempK,solar].every(Number.isFinite)||solar<0||solar>1600||tempK<150||tempK>360)
  return {tol:null,strength:null}
 const height=feet*.3048
 const depth=Math.max(0,(cap-feet)*.3048-2)
 // Standard-atmosphere pressure and ideal gas density. Heat flux is
 // a proxy, not a WeatherNext prediction of slope sensible heat.
 const density=101325*(1-2.25577e-5*height)**5.25588/(287.05*tempK)
 const scale=Math.cbrt(9.81*(.25*solar)*depth/(density*1004*tempK))
 const gross=scale*shape(peak)
 const strength=Math.round(gross*10)/10
 if(gross<=sink)return {tol:0,strength}
 // Solve the descending branch for zero net climb before rounding.
 let lo=peak,hi=1/1.1
 for(let i=0;i<24;i++){
  const mid=(lo+hi)/2
  if(scale*shape(mid)>sink)lo=mid
  else hi=mid
 }
 return {tol:Math.round((height+2+depth*lo)/30.48)*100,strength}
}

// Central differences from Copernicus GLO-90 samples about 220 m
// north, south, east and west. Open-Meteo aspect is west of south.
export const extraLiftSites={
 ej:{name:'EJ Bowl',feet:3747},peak:{name:'La Cumbre',feet:3997},front:{name:'Lower slopes',feet:2024}
}
const slopeSamples={
 ej:[[34.49403,-119.70265],1051,1060,1085,1130],
 peak:[[34.4944,-119.7125],1073,1071,1170,1169],
 front:[[34.4709,-119.6848],583,496,623,550],
 sb:[[34.4809,-119.6848],954,788,862,809],
 ojai:[SITES.ojai.loc,576,378,534,404],
 pine:[SITES.pine.loc,2144,2054,2156,2207]
}
export function terrain(id){
 const [[latitude,longitude],n,s,e,w]=slopeSamples[id]
 const dy=(n-s)/444.8,dx=(e-w)/(533.76*Math.cos(latitude*Math.PI/180))
 const tilt=Math.atan(Math.hypot(dx,dy))*180/Math.PI
 const azimuth=Math.atan2(dx,dy)*180/Math.PI
 return {latitude,longitude,tilt,azimuth}
}
export function localLiftURL(id,fields=[],model='HRRR'){
 if(!['HRRR','RRFS','ECMWF','GFS'].includes(model))throw Error('Unknown parcel model')
 const {latitude,longitude,tilt,azimuth}=terrain(id)
 const site=SITES[id]??extraLiftSites[id]
 return 'https://api.open-meteo.com/v1/forecast?'+new URLSearchParams({
  latitude,longitude,timezone:zone,forecast_days:({RRFS:5,HRRR:3})[model]??comparisonDays,models:MODELS[model],
  elevation:Math.round((site.lift?.feet??site.feet)*.3048),
  tilt:tilt.toFixed(1),azimuth:azimuth.toFixed(1),
  hourly:['temperature_2m,dew_point_2m,boundary_layer_height,global_tilted_irradiance',...fields].join(','),wind_speed_unit:'ms'
 })
}
export function localLift(data,id){
 const h=data?.hourly,site=SITES[id],feet=site.lift?.feet??site.feet
 if(!Array.isArray(h?.time))return {rows:[]}
 return {rows:h.time.flatMap((time,i)=>{
  const t=h.temperature_2m?.[i],dew=h.dew_point_2m?.[i]
  const depth=h.boundary_layer_height?.[i],sun=h.global_tilted_irradiance?.[i]
  if(![t,dew,depth,sun].every(valid)||depth<0||depth>10000||dew< -100||dew>60)return []
  const dryDepth=Math.min(Math.max(0,depth-2),125*Math.max(0,t-dew))
  const result=usableLift(feet,feet+(dryDepth+2)/.3048,t+273.15,sun)
  return result.tol===null?[]:[{time,...result}]
 })}
}
export function combineLift(wn,local){
 if(!valid(wn?.tol)||!valid(wn?.strength))return null
 if(!valid(local?.tol)||!valid(local?.strength)||local.time!==wn.time)return {...wn,method:'WN3'}
 const split=(wn.tol===0)!==(local.tol===0)
 return {time:wn.time,method:'WN3 + HRRR',wn,local,split,
  tol:split?null:Math.round((wn.tol+local.tol)/200)*100,
  strength:split?null:Math.round((wn.strength+local.strength)*5)/10}
}

// Aggregate points within a model first so each model gets one vote.
// Weak means zero rise above the source, never an altitude of sea level.
export const regionalPoints=id=>id==='sb'?['sb','ej','peak']:[id]
export function aggregateLift(samples,acrossModels=false){
 const tops=samples.filter(s=>valid(s?.tol))
 const speeds=samples.map(s=>s?.strength).filter(valid)
 const reduce=values=>acrossModels?median(values):values.length?values.reduce((a,b)=>a+b,0)/values.length:null
 const feet=reduce(tops.map(s=>s.feet))
 const tol=reduce(tops.map(s=>s.tol||s.feet))
 return {feet,tol:tol!==null&&tol<=feet?0:tol,strength:reduce(speeds),
  counts:{tol:tops.length,strength:speeds.length}}
}

const skyportLevels=[925,900,875,850,825,800,775,750,725,700,675,650,625,600,550,500,450,400,350,300,250,200,150,100]
export function skyportURL(){
 const {latitude,longitude}=terrain('sb')
 return 'https://api.open-meteo.com/v1/forecast?'+new URLSearchParams({
  latitude,longitude,elevation:Math.round(SITES.sb.lift.feet*.3048),timezone:zone,forecast_days:7,
  hourly:skyportLevels.flatMap(p=>['cloud_cover','geopotential_height'].map(k=>k+'_'+p+'hPa')).join(',')
 })
}

export function skyportClouds(hourly){
 if(!Array.isArray(hourly?.time))throw Error('No Skyport forecast')
 return new Map(hourly.time.map((time,i)=>{
  const bands=[null,null,null]
  let lowest=null
  for(const p of skyportLevels){
   const z=hourly['geopotential_height_'+p+'hPa']?.[i]
   const cover=hourly['cloud_cover_'+p+'hPa']?.[i]
   if(!valid(z)||!valid(cover)||cover<0||cover>100)continue
   const feet=z/.3048
   if(feet<SITES.sb.lift.feet)continue
   const band=feet>=20000?0:feet>=6500?1:2
   bands[band]=Math.max(bands[band]??0,cover)
   if(cover>=50&&(lowest===null||feet<lowest))lowest=feet
  }
  return [time,{bands,lowest}]
 }))
}

// Overview uses the same local hourly observations as the Hourly tab.
// Group intensities that share an icon. Break frequency ties near noon.
export function daytimeCode({date,rise,set},rows){
 const counts=new Map()
 for(const {time,day,code} of rows){
  if(!time.startsWith(date+'T')||!valid(code))continue
  if(!(rise&&set ? time>=rise&&time<set : day===1))continue
  if(code>=95)return code
  const group=code<45?code:code<=48?45:code<=57?51:code<70?61:code>=80&&code<=82?80:71
  const entry=counts.get(group)??{count:0,distance:Infinity}
  entry.count++
  entry.distance=Math.min(entry.distance,Math.abs(Number(time.slice(11,13))-12))
  counts.set(group,entry)
 }
 return [...counts].sort(([,a],[,b])=>b.count-a.count||a.distance-b.distance)[0]?.[0]??null
}
