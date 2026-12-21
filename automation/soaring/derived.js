import {parcelLift,parcelLevels,slopeSun} from '../../src/parcel.js'
import {terrain,SITES,weatherNext,usableLift} from '../../src/weather.js'
import {isIP} from 'node:net'

export {usableLift}

// Only two rounded, launch-specific estimates may leave the service.
// Never return the original file, model input fields or validation errors.
export function estimates(data,now=Date.now(),parcel=false){
 if(data?.mode!=='profiles')throw Error('Pressure profiles missing')
 const sites={}
 for(const id of Object.keys(SITES)){
  const feet=SITES[id].lift?.feet??SITES[id].feet
  const {rows}=weatherNext(data,id,now,feet)
  sites[id]=rows.map(({time,top},i)=>{
   const item=data.sites[id][i]
   const {temp,solar}=item
   if(parcel){
    const {latitude,longitude,tilt,azimuth}=terrain(id)
    const adjusted=slopeSun(solar,item.direct,item.time,latitude,longitude,tilt,azimuth)
    const {tol,strength}=parcelLift({feet,temp,dew:item.dew,solar:adjusted??solar,levels:parcelLevels(item.profile,item.humidity)})
    return {time,tol,strength}
   }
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
  if(req.method!=='GET'||!['/forecast.json','/parcel.json'].includes(req.url))return fail(404)
  try{
   if(!permitted(req.headers['x-forwarded-for'],country))return fail(403)
   const t=now()
   if(!pending||t>=until){
    until=t+300000
    pending=read().then(data=>{
     const standard=estimates(data,now())
     let parcel=null
     try{parcel=estimates(data,now(),true)}catch{}
     return {standard,parcel}
    }).catch(()=>{until=now()+30000;return null})
   }
   const value=(await pending)?.[req.url==='/parcel.json'?'parcel':'standard']
   if(!value||now()-value.init>=86400000)return fail(503)
   res.end(JSON.stringify(value))
  }catch{fail(503)}
 }
}
