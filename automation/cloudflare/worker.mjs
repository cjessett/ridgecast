const blocked=new Set(['JP','KR','ID','CU','IR','KP','UA','RU','XX','ZZ','EU','AP','T1'])
const headers={'Access-Control-Allow-Origin':'https://cjessett.github.io','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}
const reply=(status,value={})=>Response.json(value,{status,headers})
const key='soaring-v1'
const cached=new WeakMap()
const exact=(obj,names)=>obj&&typeof obj==='object'&&Object.keys(obj).sort().join('|')===names
const number=(x,max)=>x===null||Number.isFinite(x)&&x>=0&&x<=max
const fresh=(init,now)=>Number.isSafeInteger(init)&&init<=now&&now-init<86400000
// Strict output allowlist on both write and read. No private snapshot fields.
export function allowed(bundle,now){
 if(!exact(bundle,'forecast|parcel')||!fresh(bundle.forecast?.init,now)||bundle.forecast.init!==bundle.parcel?.init)return false
 return Object.values(bundle).every(feed=>exact(feed,'init|sites')&&exact(feed.sites,'ojai|pine|sb')&&
  Object.values(feed.sites).every(rows=>Array.isArray(rows)&&rows.length>0&&rows.length<=21&&
   rows.every(r=>exact(r,'strength|time|tol')&&typeof r.time==='string'&&/^\d{4}-\d\d-\d\dT(09|12|15):00$/.test(r.time)&&number(r.tol,50000)&&number(r.strength,100))))
}
async function publish(req,env,now){
 const stamp=req.headers.get('X-Time'),sig=req.headers.get('X-Signature')
 if(!env.PUBLISH_KEY||!/^\d{10}$/.test(stamp)||Math.abs(now-Number(stamp)*1000)>120000||
    !/^[0-9a-f]{64}$/.test(sig))return reply(401)
 const size=Number(req.headers.get('Content-Length'))
 if(!size||size>20000)return reply(413)
 const body=await req.text(),enc=new TextEncoder()
 const secret=await crypto.subtle.importKey('raw',enc.encode(env.PUBLISH_KEY),{name:'HMAC',hash:'SHA-256'},false,['verify'])
 const mac=Uint8Array.from(sig.match(/../g),x=>parseInt(x,16))
 if(!await crypto.subtle.verify('HMAC',secret,mac,enc.encode(stamp+'.'+body)))return reply(401)
 const data=JSON.parse(body)
 if(!allowed(data,now))return reply(422)
 const last=await env.FORECASTS.get(key,{type:'json',cacheTtl:60})
 if(last?.forecast?.init>data.forecast.init)return reply(409)
 await env.FORECASTS.put(key,body,{expiration:Math.ceil(data.forecast.init/1000)+86400})
 cached.delete(env.FORECASTS)
 return reply(200,{init:data.forecast.init})
}
export default {
 async fetch(req,env){
  try{
   const {pathname,search}=new URL(req.url)
   if(search)return reply(404)
   const ip=req.headers.get('CF-Connecting-IP')
   if(!ip)return reply(403)
   if(!(await env.LIMIT.limit({key:ip})).success)return reply(429)
   if(pathname==='/publish'&&req.method==='POST')return await publish(req,env,Date.now())
   if(req.method!=='GET'||!['/forecast.json','/parcel.json'].includes(pathname))return reply(404)
   const country=req.cf?.country
   if(!/^[A-Z]{2}$/.test(country)||blocked.has(country))return reply(403)
   // KV edge cache is behind both checks. Never proxy a cache miss to Google.
   const now=Date.now(),entry=cached.get(env.FORECASTS)
   let data=entry?.data
   if(!entry||entry.until<=now||!fresh(data.forecast.init,now)){
    data=await env.FORECASTS.get(key,{type:'json',cacheTtl:60})
    if(!allowed(data,now))return reply(503)
    cached.set(env.FORECASTS,{data,until:now+1800000})
   }
   return reply(200,pathname==='/forecast.json'?data.forecast:data.parcel)
  }catch{return reply(503)}
 }
}
