import {allowed} from './worker.mjs'
const worker='https://ridgecast-worker.cjessett.workers.dev'
const origin='https://ridgecast-soaring-674737654808.us-east1.run.app'
const pages='https://cjessett.github.io'
const mode=process.argv[2]
const get=url=>fetch(url,{redirect:'error',signal:AbortSignal.timeout(15000),headers:{Origin:pages}})
const pair=base=>Promise.all(['forecast','parcel'].map(name=>get(base+'/'+name+'.json')))
async function verify(){
 if(mode==='private'){
  const statuses=(await pair(origin)).map(r=>r.status)
  if(!statuses.every(s=>s===401||s===403))throw Error('Google still reachable: '+statuses)
  return
 }
 if(mode==='pages'){
  const response=await get(pages+'/ridgecast/?check='+Date.now())
  const html=await response.text()
  if(!response.ok||html.includes(origin)||!['forecast','parcel'].every(n=>html.includes(worker+'/'+n+'.json')))
   throw Error('Waiting for GitHub Pages')
  return
 }
 const responses=await pair(worker)
 if(!responses.every(r=>r.ok&&r.headers.get('access-control-allow-origin')===pages))
  throw Error('Worker access or CORS: '+responses.map(r=>r.status))
 const [forecast,parcel]=await Promise.all(responses.map(r=>r.json()))
 if(!allowed({forecast,parcel},Date.now()))throw Error('Invalid or stale Cloudflare forecasts')
 for(const id of ['sb','ojai','pine']){
  const a=forecast.sites[id],b=parcel.sites[id]
  if(a.length!==b.length||a.some((v,i)=>v.time!==b[i].time)||
    ![a,b].every(rows=>rows.some(r=>r.strength!==null&&r.tol!==null)))
   throw Error('Incomplete forecast for '+id)
 }
 console.log('Both Cloudflare feeds verified for all sites:',new Date(forecast.init).toISOString())
}
const attempts=mode==='pages'?40:mode==='private'?10:14
for(let i=1;i<=attempts;i++){
 try{await verify();break}
 catch(e){
  console.error(e.message)
  if(i===attempts)process.exit(1)
  await new Promise(resolve=>setTimeout(resolve,10000))
 }
}
