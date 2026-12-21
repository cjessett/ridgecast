import {SITES,weatherNext} from '../../src/weather.js'
import {isIP} from 'node:net'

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

// Only two rounded, launch-specific estimates may leave the service.
// Never return the original file, model input fields or validation errors.
export function estimates(data,now=Date.now()){
 if(data?.mode!=='profiles')throw Error('Pressure profiles missing')
 const sites={}
 for(const id of Object.keys(SITES)){
  const feet=SITES[id].lift?.feet??SITES[id].feet
  const {rows}=weatherNext(data,id,now,feet)
  sites[id]=rows.map(({time,top},i)=>{
   const {temp,solar}=data.sites[id][i]
   return {time,...usableLift(feet,top,temp,solar)}
  })
 }
 return {init:Date.parse(data.init),sites}
}

// Country-level lookup cannot distinguish restricted Ukrainian territories.
// Require every hop to resolve, including the address appended by Cloud Run.
const blocked=new Set(['JP','KR','ID','CU','IR','KP','UA','RU','XX','ZZ','EU','AP'])
export function permitted(header,country){
 if(typeof header!=='string'||!header||header.length>512)return false
 return header.split(',').every(part=>{
  const ip=part.trim()
  if(!isIP(ip))return false
  const code=country(ip)
  return /^[A-Z]{2}$/.test(code)&&!blocked.has(code)
 })
}

export function handler(read,country,now=Date.now){
 let pending,until=0
 return async(req,res)=>{
  res.setHeader('Access-Control-Allow-Origin','https://cjessett.github.io')
  res.setHeader('Cache-Control','private, no-store')
  res.setHeader('Content-Type','application/json')
  res.setHeader('X-Content-Type-Options','nosniff')
  const fail=code=>{res.statusCode=code;res.end('{}')}
  if(req.method!=='GET'||req.url!=='/forecast.json')return fail(404)
  try{
   if(!permitted(req.headers['x-forwarded-for'],country))return fail(403)
   const t=now()
   if(!pending||t>=until){
    until=t+300000
    pending=read().then(data=>estimates(data,now())).catch(()=>{until=now()+30000;return null})
   }
   const value=await pending
   if(!value||now()-value.init>=86400000)return fail(503)
   res.end(JSON.stringify(value))
  }catch{fail(503)}
 }
}
