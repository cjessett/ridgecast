import {setTimeout as wait} from 'node:timers/promises'
const origin='https://cjessett.github.io'
async function check(path){
 const url='https://ridgecast-worker.cjessett.workers.dev/'+path
 for(let attempt=1;attempt<=4;attempt++){
  try{
   const r=await fetch(url,{headers:{Origin:origin},redirect:'error',signal:AbortSignal.timeout(16000)})
   if(!r.ok)throw Error('HTTP '+r.status)
   if(r.headers.get('access-control-allow-origin')!==origin)throw Error('Unexpected CORS origin')
   const data=await r.json()
   if(!Number.isFinite(data.generatedAt)||Math.abs(Date.now()-data.generatedAt)>180000)throw Error('Invalid cache age')
   if(path==='stations.json'){
    const reporting=data.stations.filter(s=>Number.isFinite(s.speed)&&Date.parse(s.at)>Date.now()-10800000)
    if(!reporting.length)throw Error('No current wind observations')
    console.log('Verified',url,reporting.length,'reporting stations')
   }else{
    if(!/^[\w-]{11}$/.test(data.id)||!Number.isFinite(Date.parse(data.posted)))throw Error('Missing upload')
    console.log('Verified',url,data.posted)
   }
   return
  }catch(e){
   console.warn(path,attempt,e.message)
   if(attempt===4)throw Error('Could not verify '+url)
   await wait(4000)
  }
 }
}
await Promise.all(['stations.json','video.json'].map(check))
