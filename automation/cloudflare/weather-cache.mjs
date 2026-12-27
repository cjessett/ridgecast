// Public, fixed upstream requests only. Keep these independent of the private WN3 feeds.
import {SITES,weatherURL,localLiftURL,skyportURL,getReport,dateKey} from '../../src/weather.js'
import {parcelFields} from '../../src/parcel.js'

const maxAge=3*60*60
const pending=new Map()
const fields=parcelFields.filter(k=>!k.startsWith('wind_'))

export function forecastSource(path){
 if(path==='/weather/report')return {ttl:900,report:true}
 if(path==='/weather/skyport')return {ttl:900,url:skyportURL()}
 const match=/^\/weather\/(forecast|lift)\/(sb|ojai|pine|ej|peak)\/(blend|HRRR|RRFS|ECMWF|GFS)$/.exec(path)
 if(!match)return null
 const [,kind,id,model]=match
 const ttl=['ECMWF','GFS'].includes(model)?3600:900
 if(kind==='lift')return model==='blend'?null:{ttl,url:localLiftURL(id,fields,model)}
 if(!SITES[id])return null
 return {ttl,url:weatherURL(SITES[id],model),locations:SITES[id].low?3:2,daily:model==='blend'}
}

async function read(url){
 const response=await fetch(url,{signal:AbortSignal.timeout(8000),headers:{'User-Agent':'Ridgecast weather (https://cjessett.github.io/ridgecast/)'}})
 if(!response.ok)throw Error('Weather upstream unavailable')
 return response.json()
}

function validate(data,source,day){
 if(source.report){
  if(!data?.body?.trim())throw Error('Empty discussion')
  return
 }
 const points=source.locations?data:[data]
 if(!Array.isArray(points)||points.length!==(source.locations||1))throw Error('Incomplete response')
 for(const {hourly:h,daily:d} of points){
  if(!Array.isArray(h?.time)||!h.time[0]?.startsWith(day+'T')||h.time.length<24||
     Object.values(h).some(a=>!Array.isArray(a)||a.length!==h.time.length))throw Error('Incomplete hours')
  if(source.locations&&(!h.temperature_2m?.some(Number.isFinite)||!h.wind_speed_10m?.some(Number.isFinite)))throw Error('Missing weather')
  if(source.daily&&(d?.time?.[0]!==day||d.time.length!==7||!d.temperature_2m_max||!d.temperature_2m_min||!d.weather_code))throw Error('Incomplete days')
  if(!source.locations&&!Object.keys(h).some(k=>k.startsWith('geopotential_height_')&&h[k].some(Number.isFinite)))throw Error('Missing profile')
 }
}
export async function cachedForecast(request,source,ctx,cache=caches.default){
 // The Cache API shares successful responses within a Cloudflare location.
 // Rotate keys at Pacific midnight to avoid serving yesterday as Today.
 const day=dateKey()
 const key=request.url+'?cache=v1-'+(source.report?'afd':day)
 const hit=await cache.match(key).catch(()=>null)
 const at=Number(hit?.headers.get('X-Fetched'))
 const age=(Date.now()-at)/1000
 const usable=hit&&at>0&&age>=0&&age<maxAge
 function refresh(){
  if(!pending.has(key)){
   const task=(async()=>{
    const data=source.report?await getReport(read):await read(source.url)
    validate(data,source,day)
    const at=Date.now()
    const body=JSON.stringify({data,at})
    const response=new Response(body,{headers:{'Cache-Control':'public, max-age='+maxAge,'X-Fetched':String(at)}})
    await cache.put(key,response).catch(()=>{})
    return body
   })().finally(()=>pending.delete(key))
   pending.set(key,task)
  }
  return pending.get(key)
 }
 const status=!usable?'MISS':age<source.ttl?'HIT':'STALE'
 if(status==='STALE')ctx.waitUntil(refresh().catch(()=>console.warn('Weather refresh failed',new URL(request.url).pathname)))
 const body=usable?hit.body:await refresh()
 return new Response(body,{headers:{'Content-Type':'application/json','Cache-Control':'no-store',
  'Access-Control-Allow-Origin':'https://cjessett.github.io','Access-Control-Expose-Headers':'X-Ridgecast-Cache',
  'X-Ridgecast-Cache':status,'X-Content-Type-Options':'nosniff'}})
}
