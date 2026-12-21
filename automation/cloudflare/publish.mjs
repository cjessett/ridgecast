import {readFileSync} from 'node:fs'
import {createHmac} from 'node:crypto'
import {estimates} from '../soaring/derived.js'
const saved=JSON.parse(readFileSync(0,'utf8'))
const now=Date.now()
const body=JSON.stringify({forecast:estimates(saved,now),parcel:estimates(saved,now,true)})
const secret=readFileSync(process.env.CF_PUBLISH_KEY,'utf8').trim()
if(!/^[a-f0-9]{64}$/.test(secret))throw Error('Invalid publisher configuration')
for(const delay of [0,3000,10000]){
 if(delay)await new Promise(resolve=>setTimeout(resolve,delay))
 const stamp=String(Math.floor(Date.now()/1000))
 const signature=createHmac('sha256',secret).update(stamp+'.'+body).digest('hex')
 const res=await fetch('https://ridgecast-worker.cjessett.workers.dev/publish',{
  method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),
  headers:{'Content-Type':'application/json','X-Time':stamp,'X-Signature':signature},body
 }).catch(()=>null)
 if(res?.ok&&(await res.json()).init===Date.parse(saved.init)){
  console.log('Published derived forecasts to Cloudflare',saved.init)
  process.exit(0)
 }
 if(res&&res.status<500&&res.status!==429)throw Error('Publisher rejected: HTTP '+res.status)
}
throw Error('Cloudflare upload unavailable')
