const $=selector=>document.querySelector(selector)
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const paths={
 flights:'M2 10Q12 0 22 10L19 12Q12 7 5 12ZM5 12l7 6 7-6M12 18v3',
 pin:'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 down:'m6 9 6 6 6-6',refresh:'M21 10A9 9 0 0 0 5 6L3 9m0-6v6h6M3 14a9 9 0 0 0 16 4l2-3m0 6v-6h-6',
 mountain:'M2 19 10 4l5 9 3-5 5 11ZM7 10l3 2 3-2',
 overview:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 hourly:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l4 2',
 live:'M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0M7 7a7 7 0 0 0 0 10m10 0a7 7 0 0 0 0-10M4 4a11 11 0 0 0 0 16m16 0a11 11 0 0 0 0-16',
 forecast:'M2 8h10a3 3 0 1 0-3-3M2 12h17a3 3 0 1 0-3-3M4 16h9a3 3 0 1 1-3 3',
 calendar:'M3 5h18v16H3zm0 5h18M8 3v4m8-4v4M7 14h2m3 0h2m-7 3h2m3 0h2',
 rain:'M12 2C9 7 5 11 5 15a7 7 0 0 0 14 0c0-4-4-8-7-13z',
 report:'M5 2h10l5 5v15H5zM14 2v6h6M9 12h7m-7 4h7',
 video:'M3 5h18v14H3zm7 4 5 3-5 3z',
 info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5m0-9v.5',
 camera:'M3 7h4l2-3h6l2 3h4v13H3ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 plane:'M21 3 3 10l8 3 3 8Z'
}
function icon(key,n=18){return `<svg width="${n}" height="${n}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="${paths[key]}"/></svg>`}
function wx(code,day=1,size=42){
 if(!valid(code))return ['','—']
 const label=code===0?(day?'Sunny':'Clear'):code===1?(day?'Mostly sunny':'Mostly clear'):code===2?'Partly cloudy':code===3?'Overcast':code<=48?'Fog':code<=57?'Drizzle':code<70?'Rain':code<80?'Snow':code<=82?'Showers':code<90?'Snow':'Storms'
 const sun=day?`<circle cx="24" cy="24" r="11" fill="#ffbf4c"/><path stroke="#ffc650" stroke-width="3" stroke-linecap="round" d="M24 4v4m0 32v4M4 24h4m32 0h4M10 10l3 3m22 22 3 3M10 38l3-3m22-22 3-3"/>`:'<path fill="#f8e1ac" d="M30 5a20 20 0 1 0 13 28A19 19 0 0 1 30 5"/>'
 const cloud='<path fill="#95b4d1" d="M12 38a9 9 0 0 1-1-18 13 13 0 0 1 25 3 8 8 0 1 1 2 16Z"/><path fill="#deebf8" d="M11 36a8 8 0 0 1 1-16 12 12 0 0 1 23 3 7 7 0 1 1 2 13Z"/>'
 const precip=code>=95?'<path fill="#ffbf4c" d="m24 27-8 12h7l-3 9 13-14h-7l5-7Z"/>':code>48?'<path d="m14 35-3 6m14-6-4 9m14-9-3 6" stroke="#63baf8" stroke-width="3.4" stroke-linecap="round"/>':code>=45?'<path d="M8 36h31M14 42h19" stroke="#bfcada" stroke-width="3" stroke-linecap="round"/>':''
 return [`<svg class="wx" width="${size}" height="${size}" viewBox="0 0 48 48" role="img" aria-label="${label}">${code<3?`<g transform="${code?'translate(1 0) scale(.72)':''}">${sun}</g>`:''}${code?`<g transform="${code===1?'translate(13 15) scale(.7)':code===2?'translate(6 8) scale(.88)':code>=45?'translate(0 -6)':''}">${cloud}</g>`:''}${precip}</svg>`,label]
}
const query=new URLSearchParams(location.search),key=Object.hasOwn(SITES,query.get('site'))?query.get('site'):'sb',site=SITES[key]
const previewHeight=Number(query.get('header'))
if(Number.isInteger(previewHeight)&&previewHeight>=220&&previewHeight<=900){
 const hero=$('.hero')
 hero.dataset.preview=previewHeight>420?'full':'panorama'
 hero.style.setProperty('--preview-height',previewHeight+'px')
}
const tabs=['Overview','Hourly','Live','Forecast','Flights']
let tab,day=0,hour=12,unit=localStorage.getItem('windUnit')==='kt'?'kt':'mph',revision=0,map,markers=[],timer
const localTime=(d=new Date())=>d.toLocaleTimeString('en-US',{timeZone:zone,hour:'numeric',minute:'2-digit'})
const displayDate=(s,long=false)=>{const d=new Date(s+'T12:00Z');return long?d.toLocaleDateString('en-US',{timeZone:zone,weekday:'short',month:'short',day:'numeric'}):d.toLocaleDateString('en-US',{timeZone:zone,weekday:'short'})+' '+d.getUTCDate()}
const displayStamp=iso=>new Date(typeof iso==='string'?iso.replace(/^(\d{4}-\d\d-\d\d) /,'$1T'):iso).toLocaleString('en-US',{timeZone:zone,month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
const clock=h=>(h%12||12)+(h<12?' AM':' PM')
const num=(n,s='')=>valid(n)?Math.round(n)+s:'—'
const speed=n=>num(unit==='mph'?n:n/1.15077945)
const ft=n=>n.toLocaleString('en-US')+' ft'
const labels=['Surface',...site.levels.map(ft)]
const severity=n=>n>=20?'strong':n>=12?'med':''
const bearing=d=>valid(d)?'N NNE NE ENE E ESE SE SSE S SSW SW WSW W WNW NW NNW'.split(' ')[Math.round(d/22.5)%16]:'VRB'
const pointer=d=>valid(d)?`<svg aria-hidden="true" width="17" height="17" viewBox="0 0 20 20" style="transform:rotate(${d+180}deg)"><path d="M10 1 18 18 10 14 2 18Z" fill="currentColor"/></svg>`:''
function wind(w){
 if(!w||!valid(w[0]))return '<small>—</small>'
 const [s,d]=w
 if(s<.5)return '<small>Calm</small>'
 return `<span class="wind ${severity(s)}" title="${speed(s)} ${unit} from ${bearing(d)} ${num(d,'°')}">${pointer(d)}<b>${speed(s)}</b><small>${bearing(d)}</small></span>`
}
const levelNote=()=>site.low?site.levels.filter(v=>v<site.feet).map(ft).join(' and ')+' winds sampled over '+site.valley+' because these heights are below launch elevation.':''
const legend=()=>`<div class="legend">${icon('info',16)}<span>Winds in ${unit} · Arrows point downwind · Letters show wind origin · Heights MSL. ${levelNote()}</span></div>`
const external=(href,name,cls='source')=>`<a class="${cls}" target="_blank" rel="noopener" href="${esc(href)}">${esc(name)}</a>`
const slofd='https://slofd.com/'
const flightsHeading='Recent flights '+external(slofd,'slofd ↗')
const titlebar=(ico,text,extra='')=>`<div class="bar"><h2>${icon(ico,21)}${text}</h2>${extra}</div>`
const loading=(text='forecast')=>`<div class="loading" role="status">Loading ${text}…</div>`
const failed=message=>`<div class="error">${message} <button data-action="refresh">Retry</button></div>`
const waitPanel=(id,title)=>`<section id="${id}" class="panel">${title}${loading()}</section>`
const sourceURL='https://www.youtube.com/@CaliforniaWeatherWatch/videos'
const memo=new Map()
async function json(url){
 const r=await fetch(url,{signal:AbortSignal.timeout(20000)})
 if(!r.ok)throw Error('Unavailable')
 return r.json()
}
// During deployment only the old Worker returns 404 for these paths.
async function liveResponse(path,ms){
 const options={credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(ms)}
 const response=await fetch('https://ridgecast-worker.cjessett.workers.dev/'+path,options)
 if(response.status!==404)return response
 return fetch('https://ridgecast-wind.adorableostrich32.chatgpt.site/'+path,options)
}
let lastVideo=null
async function loadVideo(){
 const saved=await (staticSite?snapshotJSON('video.json?v='+Math.floor(Date.now()/120000)):json('/api/video')).catch(()=>null)
 const current=await dailyVideo([saved,lastVideo],async()=>{
  const response=await liveResponse('video.json',8000)
  if(!response.ok)throw Error('Video feed unavailable')
  return response.json()
 })
 if(!lastVideo||Date.parse(current.posted)>=Date.parse(lastVideo.posted))lastVideo=current
 return lastVideo
}
const staticSite=document.documentElement.hasAttribute('data-pages')
// Data refreshes publish only JSON. The Pages build carries a last-known snapshot.
const dataRoot='https://raw.githubusercontent.com/cjessett/ridgecast/data/'
async function snapshotJSON(file){
 try{
  const response=await fetch(dataRoot+file,{signal:AbortSignal.timeout(8000)})
  if(!response.ok)throw Error('Data branch unavailable')
  return await response.json()
 }catch{
  return json('./data/'+file)
 }
}
// An older Worker or a cold edge failure must not take down the Pages site.
async function sharedWeather(path,convert,direct){
 if(staticSite)try{
  const res=await fetch('https://ridgecast-worker.cjessett.workers.dev/weather/'+path,{
   credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)})
  if(res.ok){
   const {data,at}=await res.json()
   if(valid(at)&&Date.now()-at<10800000){
    return {value:convert(data),at,stale:res.headers.get('X-Ridgecast-Cache')==='STALE'}
   }
  }
 }catch{}
 return {value:await direct(),at:Date.now(),stale:false}
}
function cachedReading(id,read){
 if(!memo.has(id)){
  const task=read()
  memo.set(id,task)
  const forget=()=>{if(memo.get(id)===task)memo.delete(id)}
  task.then(r=>{
   const ttl=/\/(ECMWF|GFS)$/.test(id)?3600000:900000
   setTimeout(forget,r.stale?30000:Math.max(1000,r.at+ttl-Date.now()))
  },forget)
 }
 return memo.get(id)
}
async function loadSnapshot(kind,model){
 const file=kind==='wind'?'wind-'+key:kind
 const snapshot=snapshotJSON(file+'.json?v='+Math.floor(Date.now()/120000))
 if(kind==='wind'){
  const [saved,local,regional]=await Promise.all([
   snapshot.catch(()=>null),
   liveResponse('stations.json',11000)
    .then(r=>r.ok?r.json():null).then(d=>Array.isArray(d?.stations)?d.stations:[]).catch(()=>[]),
   fetch(iemURL,{cache:'no-cache',signal:AbortSignal.timeout(6500)})
    .then(r=>r.json()).then(data=>iemReadings(data,site)).catch(()=>[])
  ])
  const stations=mergeStations([local,saved?.stations||[],regional,windData])
  if(!stations.some(s=>valid(s.speed)))throw Error('No recent readings')
  return {stations,generatedAt:saved?.generatedAt}
 }
 return snapshot
}
function load(kind,model='blend'){
 if(kind==='video')return loadVideo()
 const route='/api/'+kind+(kind==='report'?'':'/'+key+'/'+model)+(kind==='weather'?'?v=3':'')
 if(staticSite&&kind==='weather')return cachedReading(route,async()=>{
  const r=await sharedWeather('forecast/'+key+'/'+model,data=>normalize(data,site),()=>getWeather(site,model,json))
  return {...r.value,at:r.at,stale:r.stale}
 })
 if(staticSite&&kind==='report')return cachedReading(route,async()=>{
  try{
   const r=await sharedWeather('report',data=>data,()=>getReport(json))
   return {...r.value,at:r.at,stale:r.stale}
  }catch{
   const r=await loadSnapshot('report')
   return {...r,at:r.generatedAt,stale:true}
  }
 })
 if(!memo.has(route)){
   const req=(staticSite?loadSnapshot(kind,model):json(route)).catch(async err=>{
     if(kind==='weather'&&!staticSite)return getWeather(site,model,json)
     if(kind==='report')return getReport(json)
     throw err
   }).catch(e=>{memo.delete(route);throw e})
   memo.set(route,req)
 }
 return memo.get(route)
}
function dated(value,short=false){
 if(!value)return ''
 const d=new Date(value),ms=+d
 if(!valid(ms))return ''
 return '<time datetime="'+d.toISOString()+'">'+(short&&dateKey(d)===dateKey()?localTime(d):displayStamp(ms))+' PT · <span data-age="'+ms+'">'+age(ms)+'</span></time>'
}
setInterval(()=>document.querySelectorAll('[data-age]').forEach(node=>node.textContent=age(+node.dataset.age)),30000)
function stamp(at,stale=false){
 $('#stamp').innerHTML=at?(tab==='live'?'Latest observation ':tab==='flights'?'XContest checked ':stale?'Cached · fetched ':'Fetched ')+dated(at,true):''
 $('#refresh').classList.remove('busy')
}
function currentDates(){
 const now=new Date(dateKey()+'T12:00Z')
 return Array.from({length:comparisonDays},(_,i)=>dateKey(new Date(+now+i*86400000)))
}
const dayButtons=dates=>`<div class="days">${dates.map((d,i)=>`<button class="${day===i?'active':''}" data-day="${i}" aria-pressed="${day===i}">${d===dateKey()?'Today':displayDate(d)}</button>`).join('')}</div>`
const atTime=(r,d,h)=>r?.rows?.find(x=>x.time===d+'T'+String(h).padStart(2,'0')+':00')
let allHours=false
const arrows=id=>`<div class="paging">${[-1,1].map(step=>`<button class="pill" aria-label="${step===1?'Next':'Previous'} day" aria-controls="${id}" data-step="${step}" ${step===-1?'disabled':''}>${icon('down',18)}</button>`).join('')}</div>`
function bindSlider(id,offset=0){
 const el=$('#'+id)
 if(!el)return
 const [back,next]=document.querySelectorAll('button[aria-controls="'+id+'"]')
 const sync=()=>{
  back.disabled=el.scrollLeft<1
  next.disabled=el.scrollLeft>=el.scrollWidth-el.clientWidth-1
 }
 el.scrollLeft=offset
 el.addEventListener('scroll',sync,{passive:true})
 sync()
}
function slide(button){
 const el=$('#'+button.getAttribute('aria-controls'))
 const step=el.querySelector('th:nth-child(2)').getBoundingClientRect().width
 const target=(Math.round(el.scrollLeft/step)+Number(button.dataset.step))*step
 el.scrollTo({left:target,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
}
let xcFeed=null
async function loadXC(rev){
 if(key!=='sb')return
 try{
  const response=await fetch('https://ridgecast-worker.cjessett.workers.dev/xc.json',
   {credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)})
  if(!response.ok)throw Error()
  const data=await response.json()
  if(rev!==revision)return
  xcFeed=data
 }catch{if(rev!==revision)return;xcFeed=null}
 const section=$('#xcDays')
 if(section)section.outerHTML=xcRows(section.dataset.dates.split(','),Number(section.dataset.span))
}
function xcRows(dates,span){
 if(key!=='sb')return ''
 const fresh=Number.isSafeInteger(xcFeed?.init)&&xcFeed.init<=Date.now()&&Date.now()-xcFeed.init<108000000
 const days=dates.map(d=>fresh?xcFeed.days?.[d]:null)
 const pct=n=>Number.isInteger(n)&&n>=0&&n<=100?'<strong class="'+(n>=90?'xc-high':'')+'">'+n+'<small>'+([11,12,13].includes(n%100)?'th':({1:'st',2:'nd',3:'rd'}[n%10]||'th'))+'</small></strong>':'—'
 const time=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')
 const row=(label,show)=>'<tr class="xc-row"><th scope="row">'+label+'</th>'+days.map((r,i)=>'<td '+(r&&label==="XC rating"?'data-xc-lead="'+i+'" ':"")+'colspan="'+span+'">'+(r?show(r):'—')+'</td>').join('')+'</tr>'
 const header=`<tr class="xc-band"><th colspan="${1+dates.length*span}"><div class="xc-title">XC potential · ${days.some(r=>Number.isInteger(r?.hybrid))?"WN3 + HRRR":"WN3"} · Experimental<button popovertarget="xc-help" aria-label="How to read XC potential">${icon('info',18)}</button></div></th></tr>`
 const best=r=>r.triangle100>r.free100?'Triangle':r.free100>r.triangle100?'Free flight':
  r.route==='triangle'?'Triangle':r.route==='free'?'Free flight':'—'
 const type=r=>best(r)==='Free flight'&&['E','W'].includes(r.downwind)?'Free · '+r.downwind:best(r)
 let rows=row('XC rating',r=>['Poor','Marginal','Good','Excellent'][[50,75,90].filter(v=>(r.hybrid??Math.max(r.triangle100,r.free100))>=v).length])+
  row('Percentile',r=>pct((r.hybrid??Math.max(r.triangle100,r.free100))))
 if(span>1)rows+=row('Best type',type)+
  row('Earliest<br>launch · PT',r=>Number.isInteger(r.hrrrLaunch)?time(r.hrrrLaunch):Array.isArray(r.launch)&&r.launch.length===2&&r.launch.every(n=>Number.isInteger(n)&&n>=0&&n<1440)?time(r.launch[0]):'—')
 return '<tbody id="xcDays" data-span="'+span+'" data-dates="'+dates.join(',')+'">'+(days.some(Boolean)?header+rows:'')+'</tbody>'
}

function week(data){
 const {days}=data
 const times=days.map(d=>atTime(data,d.date,hour))
 const row=(name,f)=>'<tr><td>'+name+'</td>'+days.map((d,i)=>'<td>'+f(d,i)+'</td>').join('')+'</tr>'
 const controls=`<div><span class="muted">Winds at</span><select class="pill" aria-label="Daily wind time" id="hour">${[8,9,10,11,12,13,14,15,16,17,18].map(h=>`<option value="${h}" ${h===hour?'selected':''}>${clock(h)}</option>`).join('')}</select>${arrows("weekDays")}</div>`
 const header=days.map((d,i)=>{
  const [image,desc]=wx(daytimeCode(d,data.rows))
  return `<th><button data-lead="${i}" data-detail="${i}" title="View hourly forecast">${'<strong>'+(d.date===dateKey()?'Today':new Date(d.date+'T12:00Z').toLocaleDateString('en-US',{weekday:'short',timeZone:zone}))+'</strong>'}<small>${new Date(d.date+'T12:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:zone})}</small>${image}<small>${desc}</small></button></th>`
 }).join('')
 return titlebar('calendar','7-day forecast',controls)+`<div class="scroll day-scroll" id="weekDays" tabindex="0" role="region" aria-label="Daily forecast"><table class="week" aria-label="Seven-day forecast including winds in ${unit}"><tbody><tr><th>Conditions</th>${header}</tr>${row(site.town.name+'<br>High / Low',d=>`<span class="temp">${num(d.townHi,'°')}<span class="lo">${num(d.townLo,'°')}</span></span>`)}${row('Rain chance',d=>`<span class="rain">${icon('rain',15)}${num(d.rain,'%')}</span>`)}${labels.map((name,j)=>row(name,(_,i)=>wind(times[i]?.winds[j]))).join('')}</tbody>${xcRows(days.map(d=>d.date),1)}</table></div>`+legend()
}
function loadSkyport(rev,rows){
 const url=skyportURL()
 cachedReading('skyport',()=>sharedWeather('skyport',d=>skyportClouds(d.hourly),
  async()=>skyportClouds((await json(url)).hourly))).then(({value:profiles,at,stale})=>{
  if(revision!==rev)return
  const bands=['High','Mid','Low'].map((label,i)=>'<tr><td>'+label+'</td>'+rows.map(r=>{
   const cover=profiles.get(r.time)?.bands[i]
   if(!valid(cover))return '<td>—</td>'
   return `<td style="background:rgba(124,188,239,${cover*.005})">${Math.round(cover)}%</td>`
  }).join('')+'</tr>').join('')
  const heights=rows.map(r=>{
   const height=profiles.get(r.time)?.lowest
   return '<td>'+(valid(height)?'~'+(Math.round(height/100)*100).toLocaleString('en-US'):'—')+'</td>'
  }).join('')
  $('#skyport').innerHTML=(stale?'<tr><td colspan="'+(rows.length+1)+'">Cached Skyport profile · '+dated(at,true)+'</td></tr>':'')+bands+'<tr><td>Lowest ≥50%</td>'+heights+'</tr>'
 }).catch(()=>{if(revision===rev)$('#skyport').innerHTML='<tr><td>Skyport</td><td colspan="'+rows.length+'">Cloud profile unavailable</td></tr>'})
}
function hourly(data){
 const dates=data.days.map(d=>d.date)
 const rows=hoursForDay(data.rows,dates[day],allHours)
 const range=`<div class="switch" role="group" aria-label="Hourly range"><button data-hours="day" aria-pressed="${!allHours}">8 AM–6 PM</button><button data-hours="all" aria-pressed="${allHours}">24 hours</button></div>`
 const now=new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',hourCycle:'h23'}).format(new Date())
 const hourOf=r=>r.time.split('T')[1].slice(0,2)
 const current=r=>dates[day]===dateKey()&&hourOf(r)===now?'current':''
 const row=(name,fn)=>`<tr><td>${name}</td>${rows.map(r=>`<td class="${current(r)}">${fn(r)}</td>`).join('')}</tr>`
 const d=data.days[day]
 return titlebar('hourly','Hourly forecast',`<div><small>${displayDate(d.date,true)} · Launch ${num(d.hi,'°')} / ${num(d.lo,'°')} · ${unit}</small>${range}</div>`)+dayButtons(dates)+`<div class="scroll" id="hours"><table class="hourly"><tr><th>Time · PT</th>${rows.map(r=>`<th class="${current(r)}">${clock(+hourOf(r))}${wx(r.code,r.day,32)[0]}</th>`).join('')}</tr>${row(site.town.name+' · °F',r=>num(r.townTemp,'°'))}${row('Launch · °F',r=>'<b>'+num(r.temp,'°')+'</b>')}${row('Rain',r=>'<span class="rain">'+num(r.rain,'%')+'</span>')}${row('Cloud cover',r=>num(r.cloud,'%'))}${row('Gusts',r=>valid(r.gust)?speed(r.gust):'—')}${labels.map((l,i)=>row(l,r=>wind(r.winds[i]))).reverse().join('')}${key==='sb'?`<tbody class="sky-cloud"><tr><td>Skyport</td>${rows.map(r=>`<th class="${current(r)}">${clock(+hourOf(r))}</th>`).join('')}</tr></tbody><tbody id="skyport"><tr><td>Cloud layers</td><td colspan="${rows.length}">Loading…</td></tr></tbody>`:''}</table></div>`+legend()+`
 ${key==='sb'?'<div class="hint">Skyport clouds · High ≥20,000 ft · Mid 6,500–20,000 ft · Low 2,900–6,500 ft MSL. Darker cells mean less cloud cover. Lowest ≥50% shows the lowest sampled height with at least half coverage, in ft MSL.</div>':''}
 <div class="hint"><details class="method"><summary>About this forecast · Open-Meteo Best Match</summary>
 <p>${external('https://open-meteo.com/en/docs','Open-Meteo')} selects the forecast models for this location and forecast period. Hourly and Overview use the same Best Match forecast. The Forecast tab lets you compare individual models and their median.</p>
 ${key==='sb'?'<p>Skyport shows the maximum cloud cover sampled in each altitude band. Open-Meteo estimates cloud cover from humidity at pressure levels. The lowest qualifying sample is not a measured ceiling. Gaps between levels can hide thin clouds. A dash means no qualifying sample or missing data. The total cloud cover row above is for La Cumbre Peak.</p>':''}
 <p>Surface wind and gusts are forecast at 10 m above ground and temperatures at 2 m. Ridgecast estimates winds aloft by interpolating wind vectors between forecast levels.</p></details></div>`
}
function showReport(r){
 const list=r.items.length?r.items.flatMap(s=>r.label==='Synopsis'?s.split(/(?<=[.!?]) +(?=[A-Z])/):[s]):[r.body.split(/\n\s*\n/).find(s=>s.length>125)||'See the full discussion below.']
 const sections=discussionSections(r.body)
 const names=['Key Messages','Synopsis','Short Term','Long Term','Marine','Beaches','Aviation']
 const keys=(r.label==='Synopsis'?'<p class="muted">From the NWS synopsis</p>':'')+'<ul>'+list.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ul>'
 const pills=names.map((name,i)=>'<button data-section="'+i+'" aria-controls="discussion-'+i+'" aria-pressed="'+(i===0)+'" '+(i&&!sections[name]?'disabled title="Absent from this bulletin"':'')+'>'+name+'</button>').join('')
 const panels=names.map((name,i)=>'<div id="discussion-'+i+'" role="region" tabindex="0" aria-label="'+name+'" '+(i?'hidden':'')+'>'+(i?esc(sections[name]).split(/\n\s*\n/).map(p=>'<p>'+p+'</p>').join(''):keys)+'</div>').join('')
 return '<div class="pad"><small>Los Angeles / Oxnard · '+(dated(r.issued||bulletinTime(r.stamp))||esc(r.stamp||'AFDLOX'))+'</small><div class="report-pills" role="group" aria-label="Discussion sections">'+pills+'</div></div>'+panels
}
const frame=(url,title)=>`<iframe class="frame" loading="lazy" allow="fullscreen; autoplay; picture-in-picture" allowfullscreen title="${esc(title)}" src="${esc(url)}"></iframe>`
function showVideo(v){
 const name=esc(v.title)
 return `<div class="pad"><button class="poster" aria-label="Play ${name}" data-video="${v.id}" style="background-image:url(https://i.ytimg.com/vi/${v.id}/hqdefault.jpg)"><span><svg width="24" height="25" viewBox="0 0 24 25"><path fill="white" d="M3 1v23L23 12Z"/></svg></span></button><div class="caption">${external('https://www.youtube.com/watch?v='+v.id,v.title,'')}</div>${v.posted?'<small>'+dated(v.posted)+'</small>':''}</div>`
}
function overview(rev){
 const isWeek=tab==='overview'
 $('#view').innerHTML=(isWeek?'<div class="overview-row">':'')+waitPanel('main',titlebar(isWeek?'calendar':'hourly',isWeek?'7-day forecast':'Hourly forecast'))+(isWeek?`<section class="panel discussion">${titlebar('report','Forecast discussion',external(afdPage,'NWS Los Angeles'))}<div id="report">${loading('discussion')}</div></section></div><section class="panel">${titlebar('video','California Weather Watch',external(sourceURL,'YouTube'))}<div id="video">${loading('latest video')}</div></section>`:'')
 load('weather').then(d=>{
  if(revision!==rev)return
  $('#main').innerHTML=isWeek?week(d):hourly(d)
  stamp(d.at,d.stale)
  if(!isWeek&&key==='sb')loadSkyport(rev,hoursForDay(d.rows,d.days[day].date,allHours))
  if(isWeek){bindSlider("weekDays");loadXC(rev)}
  if(!isWeek&&allHours){
    const active=$('#hours th.current')||$('#hours th:nth-child(10)')
    if(active)$('#hours').scrollLeft=active.offsetLeft-$('#hours th').offsetLeft-$('#hours th').offsetWidth-90
  }
 }).catch(()=>{if(revision===rev){stamp();$('#main').innerHTML=titlebar('calendar',isWeek?'7-day forecast':'Hourly forecast')+failed('Weather data unavailable. '+external('https://forecast.weather.gov/MapClick.php?lat='+site.loc[0]+'&lon='+site.loc[1],'Check NWS'))}})
 if(!isWeek)return
 load('report').then(r=>{if(rev===revision){$('#report').innerHTML=(r.stale?'<div class="hint">Saved discussion · '+dated(r.at)+'</div>':'')+showReport(r);if(location.hash==='#report')$('#report').scrollIntoView()}}).catch(()=>{if(rev===revision)$('#report').innerHTML=failed(external(afdPage,'Read the discussion at NWS'))})
 load('video').then(v=>{if(rev===revision)$('#video').innerHTML=showVideo(v)}).catch(()=>{if(rev===revision)$('#video').innerHTML='<div class="pad">'+frame('https://www.youtube-nocookie.com/embed/videoseries?list=UUxP03_yX4c3bls54jfCz-_w','California Weather Watch uploads')+'<div class="caption">'+external(sourceURL,'Latest uploads on YouTube')+'</div></div>'})
}
let altitude=1,modelView='Median'
const periods=[9,12,15],modelNames=Object.keys(MODELS).slice(1)
let forecasts={},forecastDates=[]
function metricValue(k,m){
 const v=m[k]
 if(k==='direction'&&valid(m.speed))return m.speed<.5?'Calm':`<span class="center">${pointer(v)}${bearing(v)}</span>`
 if(!valid(v))return '—'
 if(k==='temp'||k==='townTemp')return num(v,'°')
 return speed(v)
}
function tint(k,m){
 const v=k==='direction'?m.speed:m[k]
 if(!valid(v))return ''
 if(k==='top')return v===0||v===site.feet?'':v<site.feet+2000?'low-lift':'high-lift'
 if(k==='temp'||k==='townTemp')return v<50?'cool':v<70?'mild':'warm'
 return v<5?'light':v<12?'breeze':v<20?'brisk':'fast'
}
let liftProfiles={},wnLoading=false
async function loadLiftProfiles(model,rev){
 const profiles=await Promise.all(regionalPoints(key).map(async id=>{
  const feet=extraLiftSites[id]?.feet??site.lift?.feet??site.feet
  const url=localLiftURL(id,parcelFields.filter(k=>!k.startsWith('wind_')),model)
  const path='lift/'+id+'/'+model
  const result=await cachedReading(path,()=>sharedWeather(path,d=>parcelRows(d,feet),
   async()=>parcelRows(await json(url),feet))).catch(()=>null)
  return {feet,profile:result?.value??null,stale:result?.stale,at:result?.at}
 }))
 if(rev!==revision)return
 liftProfiles[model]=profiles
 compareRows()
}
let soaring=null,soaringStatus=''
async function loadSoaring(rev){
 soaring=null
 wnLoading=true
 soaringStatus='Loading WeatherNext 3 estimates…'
 try{
  const response=await fetch('https://ridgecast-worker.cjessett.workers.dev/forecast.json',
   {credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(15000)})
  if(rev!==revision)return
  if(response.status===403){soaringStatus='WeatherNext 3 estimates are unavailable in this region.';return}
  if(!response.ok)throw Error()
  const data=await response.json()
  if(rev!==revision)return
  const ageMs=Date.now()-data.init,rows=data.sites?.[key]
  if(!valid(data.init)||ageMs<0||ageMs>=86400000||!Array.isArray(rows)||!rows.length||rows.length>21)throw Error()
  if(rows.every(r=>'top' in r&&!('tol' in r))){
   soaringStatus='WeatherNext 3 · Lift estimates are pending the forecast service upgrade.'
   return
  }
  if(!rows.every(r=>typeof r.time==='string'&&[r.tol,r.strength].every(v=>v===null||valid(v)&&v>=0)))throw Error()
  soaring={init:data.init,rows}
  soaringStatus=''
 }catch{
  if(revision===rev)soaringStatus='WeatherNext 3 estimates are unavailable. Try refreshing later.'
 }finally{
  if(revision===rev){wnLoading=false;compareRows()}
 }
}
const wnExpired=()=>soaring&&Date.now()-soaring.init>=86400000
setInterval(()=>{if(tab==='forecast'&&wnExpired())compareRows()},30000)
function comparisonPoints(n){
 const isMedian=n==='Median'
 return forecastDates.flatMap(d=>periods.map(h=>{
   const rows=(isMedian?modelNames:[n]).map(name=>atTime(forecasts[name],d,h))
   return forecastMetrics(rows,altitude,site.feet)
  }))
}
function comparisonCells(n,k,points){
 const isMedian=n==='Median'
 return points.map(m=>{
    const count=m.counts[k]
    const tip=isMedian&&count?' · '+count+' model'+(count===1?'':'s'):''
    const degrees=k==='direction'&&valid(m.direction)?' · from '+num(m.direction,'°'):''
    return `<td class="${tint(k,m)}" title="${n}${tip}${degrees}">${metricValue(k,m)}</td>`
  }).join('')
}
function updateWindRows(){
 for(const body of document.querySelectorAll('#matrix tbody[data-model-name]')){
  if(body.querySelector('.forecast-pending'))continue
  const n=body.dataset.modelName
  const points=comparisonPoints(n)
  for(const row of body.querySelectorAll('tr[data-wind]')){
   row.innerHTML=row.firstElementChild.outerHTML+comparisonCells(n,row.dataset.wind,points)
  }
 }
}
function compareRows(){
 if(wnExpired()){
  soaring=null
  soaringStatus='Run expired. Refresh for the latest estimates.'
 }
 $('#wnPublic').innerHTML=soaring?'<strong>WeatherNext 3</strong> · Run '+dated(soaring.init):esc(soaringStatus)
 $('#wnNotes').hidden=false
 const source=site.lift?.name??site.peak,feet=site.lift?.feet??site.feet
 const slots=forecastDates.flatMap(d=>periods.map(h=>[d,h]))
 const pointsByModel={}
 for(const model of modelNames){
  if(!liftProfiles[model])continue
  pointsByModel[model]=slots.map(([d,h])=>aggregateLift(liftProfiles[model].map(({feet,profile})=>({
   ...atTime(profile,d,h),feet
  }))))
 }
 const wnPoints=wnLoading?null:slots.map(([d,h])=>({...atTime(soaring,d,h),feet}))
 const medianPoints=wnPoints&&modelNames.every(m=>pointsByModel[m])?
  wnPoints.map((wn,i)=>aggregateLift([wn,...modelNames.map(m=>pointsByModel[m][i])],true)):null
 const liftRows=(data,name)=>[['tol','Top of usable lift','ft MSL'],['strength','Thermal strength','Peak · m/s gross']].map(([k,label,unit])=>{
  const top=k==='tol'
  const cells=slots.map((_,i)=>{
   if(!data)return '<td aria-label="Loading">…</td>'
   const m=data[i]
   if(!valid(m[k]))return '<td>—</td>'
   const value=top?(m.tol===0?'Weak':(Math.floor(m.tol/100)*100).toLocaleString('en-US')):m.strength.toFixed(1)
   const count=m.counts?.[k]
   const detail=count?count+(name==='Median'?' model':' point')+(count===1?'':'s'):source
   const tip=name+' · '+detail+' · '+(top?'Top of usable lift':'Thermal strength')+' · '+value+' '+unit
   const color=m.tol>0?(top&&m.tol>=m.feet+2000?'high-lift':'low-lift'):''
   return `<td class="${color}" title="${tip}" aria-label="${tip}">${value}</td>`
  }).join('')
  return `<tr class="${top?'wn-top':'wn-strength'}"><th scope="row">${label}<small>${unit}</small></th>${cells}</tr>`
 }).join('')
 const wnRows=`<tr class="wn-header"><th colspan="${slots.length+1}"><span>WeatherNext 3 · Up to 7 days</span></th></tr>`+liftRows(wnPoints,'WeatherNext 3')
 const ready=modelNames.every(n=>n in forecasts)
 const metrics=[['speed','Speed',unit],['direction','Direction',''],['gust','Gust', 'surface'],['townTemp',site.town.name,'temp °F'],['temp','Launch','temp °F']]
 const groups=modelView==='All models'?['Median',...modelNames]:[modelView]
 // Replacing the day headers can reset horizontal scroll snapping.
 const slider=$('#forecastDays'),left=slider.scrollLeft
 $('#matrix').innerHTML=groups.map(n=>{
  const isMedian=n==='Median'
  const thermalRow=liftRows(isMedian?medianPoints:pointsByModel[n],n)
  const showXC=isMedian||groups.length===1
  const showWN=key==='sb'?showXC:isMedian||n==='ECMWF'||n==='GFS'
  const pending=isMedian?!ready:!(n in forecasts)
  const points=pending?[]:comparisonPoints(n)
  const days=forecastDates.map((date,i)=>{
   const day=new Date(date+'T12:00Z')
   const title=i===0?'Today':i===1?'Tomorrow':day.toLocaleDateString('en-US',{weekday:'long',timeZone:zone})+' '+day.getUTCDate()
   return `<th data-lead="${i}" colspan="3" scope="colgroup">${title}${i===0?'<i aria-hidden="true"></i>':''}</th>`
  }).join('')
  const hours=forecastDates.map(()=>periods.map(h=>'<th scope="col">'+clock(h)+'</th>').join('')).join('')
  const loader=pending?`<td class="forecast-pending" rowspan="${metrics.length}" colspan="${forecastDates.length*periods.length}"><div role="status">Loading ${isMedian?'forecast':n}…</div></td>`:''
  const info=metrics.map(([k,name,detail],index)=>{
   const wind=k==='speed'||k==='direction'?` data-wind="${k}"`:''
   return `<tr${wind}><th scope="row">${name} <small>${detail}</small></th>${index===0?loader:''}${comparisonCells(n,k,points)}</tr>`
  }).join('')
  return `<tbody data-model-name="${n}"><tr class="date-strip"><th scope="rowgroup">${n}</th>${days}</tr><tr class="times"><th>Time · PT</th>${hours}</tr>${info}${thermalRow}</tbody>${showXC?xcRows(forecastDates,periods.length):''}${showWN?'<tbody>'+wnRows+'</tbody>':''}`
 }).join('')
 if(left)slider.scrollTo({left,behavior:'instant'})
 const missing=modelNames.filter(n=>forecasts[n]===null)
 $('#missing').innerHTML=missing.length?failed(missing.join(', ')+' unavailable.'):''
 const times=Object.values(forecasts).map(f=>f?.at).filter(valid)
 const older=modelNames.filter(n=>forecasts[n]?.stale)
 const profiles=Object.values(liftProfiles).flat().filter(p=>p.stale)
 if(older.length||profiles.length){
  const labels=[...older,...(profiles.length?['lift profiles']:[])]
  const earliest=Math.min(...profiles.map(p=>p.at),...older.map(n=>forecasts[n].at))
  $('#missing').innerHTML+='<div class="hint">Cached '+labels.join(', ')+' · oldest fetched '+dated(earliest,true)+'</div>'
 }
 if(ready)stamp(times.length?Math.min(...times):null,older.length>0)
}
function models(rev){
 forecasts={}
 liftProfiles={}
 forecastDates=currentDates()
 const select=`<label class="group muted">Wind altitude <select id="altitude" class="pill">${labels.map((l,i)=>`<option value="${i}" ${altitude===i?'selected':''}>${l}</option>`).join('')}</select></label>`
 const options=['Median',...modelNames,'All models'].map(n=>`<button data-model="${n}" aria-pressed="${modelView===n}">${n}</button>`).join('')
 $('#view').innerHTML=`<section class="panel">${titlebar('forecast','Model comparison',select)}
 <div class="model-tools"><div class="switch" role="group" aria-label="Forecast model">${options}</div>${arrows('forecastDays')}</div>
 <div class="scroll day-scroll" id="forecastDays" tabindex="0" role="region" aria-label="${comparisonDays}-day model forecast"><table id="matrix" style="--days:${forecastDates.length}" aria-label="Forecast by day and time"></table></div>${legend()}
 <div id="wnPublic" class="hint" role="status"></div>
 <div id="wnNotes" class="hint" hidden>
 Each model averages available points separately for each measurement. The lift median uses HRRR, RRFS, ECMWF, GFS and WeatherNext 3 once each where available. Weak counts as zero rise above the source. Weak means the estimated updraft never exceeds 1.2 m/s sink. Strength is peak rising air before sink.
 <details class="method"><summary>Lift calculation and attribution</summary>
 <p>HRRR, RRFS, ECMWF and GFS each follow rising air through the temperature and moisture profile. Each model mixes in surrounding air and carries momentum through thin stable layers. Dry lift stops at saturation or the first loss of usable climb. Each estimate uses the model’s own slope-adjusted sunlight. When boundary-layer height is unavailable, as with ECMWF, the calculation uses a 1,000 m depth for initial heating and omits enhanced mixing at the boundary. Coarse profiles can miss inversions. Treat longer-range estimates as experimental.</p>
 <p>Top of usable lift is where the modeled thermal core weakens to 1.2 m/s. We apply that threshold before rounding. WN3 uses the lower of neutral buoyancy and estimated condensation. We assume 25% of the previous hour’s incoming sunlight becomes sensible heat and use a simplified ${external('https://ntrs.nasa.gov/citations/20060004052','Allen updraft profile')}. These estimates are uncalibrated.</p>
 ${key==='sb'?'<p>Each of the four Open-Meteo models averages available lift estimates from Skyport, EJ Bowl and La Cumbre. WeatherNext 3 uses Skyport. Nearby points can share a model grid cell. The model cannot resolve individual sunny slopes or the marine layer at launch.</p>':''}
 <p>Source · Google Cloud Storage · © 2024-6 Google LLC. Ridgecast uses Google’s experimental machine-learning forecasts under the ${external('https://storage.googleapis.com/weathernext-public/terms-of-use.pdf','WeatherNext licence terms')}. This data is intended for experimental modelling only and is not intended, validated, or approved for real world use.</p>
 <p>Cloudflare checks country availability before serving cached estimates.</p></details></div>
 <div id="missing"></div><div class="hint">A dash means no forecast at that time or level.
 <details class="method"><summary>Data sources and calculations</summary>
 <p>${external('https://open-meteo.com/en/docs','Open-Meteo')} provides the best-match forecast for Overview and Hourly. This view compares NOAA RRFS and HRRR over the continental US, ECMWF IFS 0.25° and global GFS. ECMWF and GFS cover up to 15 days. WeatherNext 3 lift estimates cover up to seven days. HRRR and RRFS have shorter forecast windows.</p>
 <p>WeatherNext 3 uses the latest complete 15-day cycle available at the scheduled update. Hourly surface data uses 0.1° ensemble means at the nearest grid points, without a launch elevation correction. The 0.25° upper-air forecast averages 64 members and interpolates six-hour profiles to local times. The WN3 estimates use that mean profile. The terrain and vertical resolution limit local accuracy. Check observations and official forecasts.</p>
 <p>Wind altitude controls speed and direction. Surface winds and gusts are at 10 m above ground. Gusts cover the preceding hour. Temperature is at 2 m above ground. Winds aloft use interpolated pressure-level wind vectors and heights.</p>
 <p>Each median uses the available models for that time and measurement. Directions account for north wraparound. VRB indicates no common directional semicircle or missing direction.</p>
 <p>Unavailable profiles are excluded. Top of usable lift is rounded down to the nearest 100 ft. Local heating, moisture, wind and terrain can change actual lift.</p></details></div></section>
 <section class="panel">${titlebar('plane','Forecast tools')}<div class="tool-links">${external('https://getupdraft.app/overview','Updraft')}${external('https://www.windy.com/?'+site.loc.join(',')+',10','Windy')}${external('https://ai-weather-guy.com/','AI Weather Guy')}</div></section>`
 for(const model of modelNames)loadLiftProfiles(model,rev)
 loadSoaring(rev)
 loadXC(rev)
 compareRows()
 bindSlider('forecastDays')
 for(const n of modelNames)load('weather',n).catch(()=>null).then(data=>{
  if(revision!==rev)return
  forecasts[n]=data
  compareRows()
 })
}
let library
let refreshLive
const loadLeaflet=()=>{
 if(window.L)return Promise.resolve(window.L)
 if(library)return library
 library=new Promise((resolve,reject)=>{
  const css=document.createElement('link')
  css.rel='stylesheet';css.href='https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'
  document.head.append(css)
  const script=document.createElement('script')
  script.src='https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'
  script.onload=()=>resolve(window.L);script.onerror=()=>{library=null;reject(Error())}
  document.head.append(script)
 })
 return library
}
const cameraConsole='https://ops.alertcalifornia.org/cam-console/2749'
const distance=s=>Math.hypot((s.lon-site.loc[1])*.83,s.lat-site.loc[0])
const windAlert='https://windalert.com/spot/635097'
const stationTemp=s=>valid(s?.temp)?num(s.temp,'°F'):'—'
let showFoothills=localStorage.getItem('showFoothills')==='yes'
let currentCam='Axis-TVHillMontecito1',camMarkers=[],camData=[],windData=[]
function tempWithTime(s){
 return stationTemp(s)+(s.tempAt&&Date.parse(s.tempAt)!==Date.parse(s.at)?'<small>Temp · '+dated(s.tempAt,true)+'</small>':'')
}
function windFlag(s,stale,main){
 const d=valid(s.deg)&&s.speed>=.5?s.deg+180:null
 const arrow=d===null?'<circle cx="20" cy="20" r="7"/>':'<path transform="rotate('+d+' 20 20)" d="M20 2 34 35 20 28 6 35Z"/>'
 return `<span class="flag ${s.id==='782SE'?'west':''} ${stale?'old':''} ${main?'primary':''}">${s.lapse||s.spot?'<em>'+esc(s.name)+'</em>':''}<svg width="40" height="40" viewBox="0 0 40 40" fill="white" stroke="#06090d" stroke-width="2.5" stroke-linejoin="round">${arrow}</svg><b>${valid(s.speed)?speed(s.speed):'—'}</b><small>${stationTemp(s)}</small></span>`
}
function stations(data){
 windData=data.stations
 const rows=visibleWind(windData,showFoothills).sort((a,b)=>Number(b.id==='783SE')-Number(a.id==='783SE')||Number(!!b.spot)-Number(!!a.spot)||Number(!!b.lapse)-Number(!!a.lapse)||distance(a)-distance(b))
 const lc=rows.find(s=>s.id==='783SE'&&valid(s.speed))
 $('#featured').innerHTML=`<button data-focus="783SE" class="focus" ${lc?'':'disabled'}><span><strong>La Cumbre</strong><small>783SE · SCE-3456</small></span>${lc?`<span>${wind([lc.speed,lc.deg])}<small>${valid(lc.gust)?'Gust '+speed(lc.gust)+' '+unit:'Wind · '+unit}</small></span><b>${tempWithTime(lc)}</b><small>${dated(lc.at,true)}</small>`:'<small>Observation unavailable</small>'}</button>${external(windAlert,'WindAlert','pill')}`
 const times=rows.filter(s=>valid(s.speed)).map(s=>Date.parse(s.at)).filter(valid)
 const latest=Math.max(...times)
 stamp(valid(latest)?latest:null)
 const delayed=times.filter(at=>Date.now()-at>1800000).length
 $('#windStatus').textContent=delayed?delayed+' of '+times.length+' wind reports over 30 minutes old. Faded markers show older or missing reports.':''
 if(!map)return
 markers.forEach(m=>m.remove())
 markers=rows.map(s=>{
  const stale=!s.at||Date.now()-Date.parse(s.at)>1800000
  const main=s.id==='783SE'
  const pin=windFlag(s,stale,main)
  const icon=L.divIcon({className:'mapicon',html:pin,iconSize:[62,48],iconAnchor:[20,20]})
  return L.marker([s.lat,s.lon],{icon,stationId:s.id,title:s.alias?s.name+' · '+s.alias:s.name,alt:s.name,riseOnHover:true,zIndexOffset:main?2000:s.spot?1400:s.lapse?1000:0}).addTo(map).bindPopup(`<strong>${esc(s.name)}</strong> · ${esc(s.id)}${Object.hasOwn(extraTalkers,s.id)?' · '+ft(extraTalkers[s.id][3])+' MSL':''}<br>${valid(s.speed)?(s.speed<.5?'Calm':bearing(s.deg)+' '+speed(s.speed)+' '+unit):'Wind unavailable'} ${valid(s.gust)?'gusting '+speed(s.gust):''} · ${tempWithTime(s)}<br>${dated(s.at)||'Time unavailable'}<br>${esc(s.source)}${s.spot?'<br>'+external('https://windalert.com/spot/'+s.spot,'WindAlert · '+s.alias):''}`)
 })
}
function loadCameraFrame(panel,primary,backup){
 const photo=panel.querySelector('.photo'),img=photo.querySelector('img')
 const status=panel.querySelector('[role=status]')
 function show(cam){
  photo.href=cam.url
  img.alt=cam.name+' · latest camera frame'
  img.onload=()=>{img.dataset.cameraView=cam.name}
  img.onerror=()=>{
   if(!photo.isConnected)return
   img.onerror=()=>{
    if(!photo.isConnected)return
    img.onerror=null
    if(cam===primary&&backup){
     status.innerHTML='TV Hill 1 snapshot unavailable · '+external(cameraConsole,'Open TV Hill 1 on ALERTCalifornia')+'<br><strong>Showing TV Hill 2 instead</strong>'
     panel.querySelector('small').innerHTML=backup.at?'TV Hill 2 metadata '+dated(backup.at):''
     show(backup)
    }else if(primary.name==='TV Hill 1'){
     status.textContent=''
     panel.querySelector('small').textContent=''
     photo.href=cameraConsole
     photo.textContent='Snapshot unavailable · Open TV Hill 1 on ALERTCalifornia'
    }else photo.textContent='Frame unavailable · Open camera image'
   }
   img.src=cam.url
  }
  img.src=cam.url+'?v='+((!staticSite&&Number(cam.at))||Math.floor(Date.now()/60000))
 }
 show(primary)
}
function cameraPanel(id,scroll=false,automatic=false){
 const c=camData.find(c=>c.id===id)||camData.find(c=>c.name==='TV Hill 1')||camData[0]
 if(!c)return
 currentCam=c.id
 if(!automatic)window.ridgeMetrics?.send("camera_select",{camera:c.name})
 const panel=$('#cameras')
 const menu='<select id="camSelect" aria-label="Select camera" class="pill">'+camData.map(cam=>'<option value="'+esc(cam.id)+'" '+(cam.id===c.id?'selected':'')+'>'+esc(cam.name)+'</option>').join('')+'</select>'
 const beside=camData.filter(x=>x.id!==c.id&&Math.hypot(x.lat-c.lat,x.lon-c.lon)<.001)
 panel.innerHTML=`<div class="bar">${menu}<div class="group">${beside.map(v=>'<button class="pill" data-camera="'+esc(v.id)+'">'+esc(v.name)+'</button>').join('')}<small>${(staticSite?'Camera metadata '+dated(c.at):dated(c.at))||'Frame time unavailable'}</small></div></div>
 <div role="status"></div><a href="${esc(c.url)}" target="_blank" rel="noopener" class="photo"><img></a>`
 const backup=c.name==='TV Hill 1'?camData.find(v=>v.name==='TV Hill 2'):null
 loadCameraFrame(panel,c,backup)
 for(const pin of camMarkers)pin.getElement()?.classList.toggle('selected',pin.camId===currentCam)
 if(scroll)$('#camPanel').scrollIntoView({behavior:'smooth',block:'start'})
}
function camerasOnMap(data){
 camData=data.cams.sort((a,b)=>a.name.localeCompare(b.name))
 camMarkers.forEach(m=>m.remove());camMarkers=[]
 if(map)for(const c of camData){
   if(!valid(c.lat)||!valid(c.lon))continue
   const pair=camData.filter(p=>Math.hypot(c.lat-p.lat,c.lon-p.lon)<.001)
   const dx=(pair.length>1?(pair.indexOf(c)-(pair.length-1)/2)*33:0)+(c.name.startsWith('Gibraltar ')?45:c.name.startsWith('TV Hill ')?-30:0)
   const dy=c.name.startsWith('Gibraltar ')?43:4
   const pin=L.marker([c.lat,c.lon],{icon:L.divIcon({className:'camera-pin',html:icon('camera',18)+(pair.length>1?'<b>'+(pair.indexOf(c)+1)+'</b>':''),iconSize:[30,29],iconAnchor:[15-dx,-dy]}),title:c.name,alt:c.name,riseOnHover:true,zIndexOffset:500}).addTo(map)
   pin.camId=c.id
   pin.bindTooltip(esc(c.name),{direction:'bottom',offset:[dx,dy+28]})
   pin.on('click',()=>cameraPanel(c.id,true))
   camMarkers.push(pin)
 }
 cameraPanel(currentCam,false,true)
}
async function live(rev){
 $('#view').innerHTML=`<section class="panel">${titlebar('live','Wind stations',`<div class="links">${external('https://sb-live-lapse.com/','SB Live Lapse')}${external('https://windalert.com/search','WindAlert map')}</div>`)}
 <div id="featured">${loading('La Cumbre')}</div>
 <div id="windStatus" class="muted" role="status" style="padding:0 1rem;line-height:2;font-size:.82rem"></div>
 <div id="map"></div><div class="mapbar">
 <div class="group"><label><input type="checkbox" id="showWind" checked> Wind · ${unit}</label><label><input type="checkbox" id="showFoothills" ${showFoothills?'checked':''}> Extra foothills</label><label><input type="checkbox" id="showCams" checked> Cameras</label></div></div>
 </section>
 <section class="panel" id="camPanel">${titlebar('camera','Mountain cameras',external(cameraConsole,'ALERTCalifornia | UC San Diego'))}<div id="cameras">${loading('cameras')}</div></section>
 <section class="panel">${titlebar('flights','SLOFD',external(slofd,'Open slofd ↗','pill'))}</section>
 <section class="panel">${titlebar('plane','Live pilot tracking',external('https://flyxc.app/','Open flyXC','pill'))}<div class="pad">${frame('https://flyxc.app/','flyXC live tracking')}</div></section>`
 const mapReady=loadLeaflet().then(L=>{
  if(revision!==rev)return
  map=L.map('map',{scrollWheelZoom:true,touchZoom:true,zoomSnap:.25,zoomDelta:.5,wheelPxPerZoomLevel:100}).setView(site.loc,12)
  const updateScale=()=>map.getContainer().classList.toggle('wide-area',map.getZoom()<10.75)
  map.on('zoomend',updateScale)
  map.on('popupopen',e=>{
   const station=e.popup._source?.options
   if(station?.stationId)window.ridgeMetrics?.send('station_view',{station_id:station.stationId,station:station.title})
  })
  let movement
  map.on('moveend',()=>{
   const instance=map
   clearTimeout(movement)
   movement=setTimeout(()=>{
    if(map!==instance||!window.ridgeMetrics)return
    const center=map.getCenter()
    const nearest=Object.entries(SITES).map(([name,s])=>[name,map.distance(center,s.loc)]).sort((a,b)=>a[1]-b[1])[0]
    window.ridgeMetrics.send('map_explore',{area:nearest[1]<25000?nearest[0]:'other',zoom:Math.round(map.getZoom())})
   },850)
  })
  updateScale()
  const tiles=L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',{maxZoom:17,attribution:'© <a href="https://openstreetmap.org/copyright">OpenStreetMap</a>, SRTM · <a href="https://opentopomap.org">OpenTopoMap</a> (CC BY-SA)'}).addTo(map)
  tiles.on('tileerror',event=>{
    if(event.tile.dataset.fallback)return
    event.tile.dataset.fallback='1'
    const {z,x,y}=event.coords
    event.tile.src='https://tile.openstreetmap.org/'+z+'/'+x+'/'+y+'.png'
  })
  L.circleMarker(site.loc,{radius:7,color:'#fff',weight:2,fillColor:'#5942cd',fillOpacity:1}).addTo(map).bindTooltip(esc(site.peak))
 }).catch(()=>{if(rev===revision)$('#map').outerHTML=failed('Map could not load.')})
 let syncing=false
 async function sync(){
  if(rev!==revision||syncing)return
  clearTimeout(timer)
  syncing=true
  const requests=['wind','cams'].map(async k=>{
   memo.delete('/api/'+k+'/'+key+'/blend')
   const data=await load(k).catch(()=>null)
   await mapReady
   if(revision!==rev)return
   if(k==='wind'){
     if(data)stations(data)
     else{
       stamp()
       $('#windStatus').textContent='No recent wind reports available.'
       $('#featured').innerHTML=external(windAlert,'La Cumbre · WindAlert SCE-3456','pill')
       markers.forEach(m=>m.remove());markers=[];windData=[]
     }
   }else if(data)camerasOnMap(data)
   else if(!camData.length){
    camerasOnMap({cams:[{id:'Axis-TVHillMontecito1',name:'TV Hill 1',url:'https://cameras.alertcalifornia.org/public-camera-data/Axis-TVHillMontecito1/latest-frame.jpg',lat:null,lon:null}]})
   }
  })
  await Promise.allSettled(requests)
  syncing=false
  if(rev===revision)timer=setTimeout(sync,120000)
 }
 refreshLive=sync
 sync()
}
let launchFilter='All',flightRange='week',flightDate=dateKey(),flightData
const flightIcons={
 FREE_FLIGHT:'data:image/gif;base64,R0lGODlhEgASAPe5ANJZAtZeBdZdBNZdA9diC9RbAtRaAtdfB9dgCNVbAsDAwOrq6thmEeHh4fzz7fb29v36+dhlENdfBtx0KKWlpcdPAvvw6NNZArQ/AQ8PD9ZgCI2NjddhCt13LKAtAa45AdhiDO/Bn9eJWPDw8OacZdFYAtyERtjY2J+fn9twIfbcyeONTs5VAvTTutdgCfjl1tlpFs5yOslQAqk9EPz07deBSdJYArROH/nr4qQxAfbaxvTWwMtaEfLVw+3Mt/z49//+/f/+/uWUWuGyme/Jrt14LduXbaMwAeijca05AeOPUOaaY/XYwuG1oL9xU6EuAdGKZ/LJq9GIYdaOZ61EGcBKBKo3BP79/bVAAfDEo9BXAttyJNloFfTUvOeofMxUAvz49tdhCfTTu/PPtdptHffcyspSAt57M8tTAvbdyrVQIuCDP71aKKU4EN+3puKNTr1hN7M+BOW1mdtwIr1GAf/9/LtEAffo37M+Afzy69xzJt56MuzKt7ZXLr1pRtOIXuu5mM1UAtqwotpvHt12K+mndvbbx+uvhKg0AcJ6Yfv08LNULt17MeKKSstSAt16MNp7OOWZYdlpF9hkD9txI8FKAe+/nN5+ONlmEuOlfN+FQ8t/W/jp3uvTyb5HAe22jqEtAfLQt9x1Kac6EMVOAspRAsJLAeikct2ddu6+ms9WArpIB913LdhkDubKwLZHEOKJSclRAt+CPeWWXdloFLU/AdZcAgAAAP///////wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACH5BAEAALkALAAAAAASABIAAAj/AHPlUrGEERdaCBNiorQilMBcqbZIIhDAli0WpmINEGDggiojucoQimDRYgEMfoYoATHAFgBPTSJNKpWgoi0DM37gqnPJ5pdFg9hAEaEBga0Co67gwgWLg0lQmsA0GCGGgYALT+4wyUMiQktbHnZQuJVhwSwXjqg4EAXJwiOnYNNsuHXrBIlWdDa10EMKlQ4NgRIcQfIAhQILewh8kHOITAk7PgBNEWFlgokQlhysOZCD0xsGtvA4CTKVTwcAB2xlMhTmBo0iqT+4GluWlcUSVXp4+TNmgkUMnebW7VDSjBpFOLKkaFlBSmEFL87YBNAGAi4gsioCkHH5Ew8hIEy+PLKOq5HRmwCM9ulCS4LFCjWinJrjviQaRIJyFUoggKMNAjAQUJIWlSSRyENExLAKFrU06GAtccDhhkABAQA7',
 FREE_TRIANGLE:'data:image/gif;base64,R0lGODlhEgASAPexAAF/FgStKAKsJgGnIwOtJwmvLP7//hazNwGoJAAAAAGhIQGfIQBeCgGqJP3+/WDLdwWtKA2wLyy6Shq0Og6wMCS3Q8DoyAqvLQGVHUObURGxMw5+HwauKZq+ngGlIwGpJA6xMAB0EgByESO3Qiq6SAGdIIezjAGiIiK3Qenv6/P79VnJcKXisqfis6Lhrx21PR+2P8DBwPn8+QGLGr7qx/r9+2LLednu3RmFKUbCX7Dlu97y4g+xMcDaxD+MSAiuK0uNUje9Uzq/Vg9rGdfy3eL25vr6+gNvEwBfCxgYGDs7OwF5FD/AW/T09G7QggBcCgBpDgahJQGZHhu0O0+xYfH6806cWtPr1xazNgGKGTq+VgBwEYjIkwGNGgGTHQqvLCu6STC7Tie4RS26SgywLrLmvZbdpQGmIyCBLoPFjwBhC+z571PHazG8TgwMDKfVr8bszgBmDfX69onYmsnt0U3FZ8zu0+Xl5fD38fL79AxsFyq5SAGUHQeuKsLCwsrizhizOUOjU7fnwcPZxgGCFwSGG2LMeP7+/hiFKAaFHBSyNdTU1ABfCgF9FYDVkoLWlFWiYe/68dz04ZfInxGhLULBXIzZnJzfqwGOG8TgyHh4eAGBFia4RdTx2hmRLkzFZRezOFXHbZbMn5rNowGgIQGRHB62PgNiDuDz5D+BREOtVmnJfCi5R0qiWBOyNAGsJf///////wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACH5BAEAALEALAAAAAASABIAAAj/AGPFomMjjCJXCBNqEMPGgsBYlyocuBDglcUGChYgeNWAFJdYdsbwsEjylZcNGVS56uOhUCZDE0qSDNEBFiwdLwJI8SGkgMwFhJ7YtPmgwIAhEgiQHJBFBCQ8Q2E9iPAKCZiMCDAsQXPFQJk5NltI+PGKAQyUgRC9MUCk0oQvrWAxOSCgLIWasBxUcVIBUIASpxw4KhBAAIMAUQW1wVCKTyIgMiI9AsWBEYVDQ9cYqHFD1KQ/dxalMHNADYo0Nl2MiFCHBSpYTRIkUJInR5w9UUho4aShwRkCXeQYcZMgiYpQUIIQEMABQl2LM0bt8KMpBg1WelaQkWnxBKVVkop0MPo0IBUcLBC4vxrgAYSpKReODIpl6cOr5dwRKMC0xcRDC1R4sgkABBbYCA5W9CBQQAA7',
 FAI_TRIANGLE:'data:image/gif;base64,R0lGODlhEgASAPeaAAKPuAFyngSSuwF0oAWSuwyVvRCXvgKLtQFum/7///r9/gKQuReawAKFrwFtmgaTuxOYvwKIsgeTuwAAAPX7/B+ewhucwRWZv/b7/AJ7prjg7Mbm7wqUvAuVvIexx/D1+AKDrgiUvAFmk0CAowKFsAFkkjioyAF5pEGtyxl7pAF1oUCIq7rb5szp8RycwTSmyCyjxcHBwcTY4yGewgFbiTqMr5vU5AORuhaZwMDZ5L7Y477j7aTS4e33+i+kxozN3wR4o57V5TWgwYjB1eLi4tft9J6engKKtO/3+t7q8MPg6mK71AFciwKOt9zw9UyiwVCzzwKNtgcHByWgw0+Xtlq30p3U5G/A1xKYvn2uxQKMtQ2WvRGXvjupyc/j6wUFBQFolZWVlQFrmAJ+qcro8DqHqmS71SihxAKOuMDi7Oz1+FCkwkaaujGlx9Hr8wKMtv3+/k2yzl240xBokvX6+wKHsfz+/oiyyAdij7vh7QKErgFxnQqVvRmErCmTt8Dj7dHR0Vu20WSduWO71FS10QFgjqioqESLrcTd6AKEr/j8/SSgwxmbwA1hjT+rygRkkdXr8pzU5PL5+3HB2AKJswFbihSZvy2kxv///wKRuv///wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACH5BAEAAJoALAAAAAASABIAAAj/ADVpIjOozQVLCBNiOUPoj0BNVqYw6EDgQJ0FAjJlWgAADaUhmlpcMqARhIMaT/iE0KhRCxBESyywROABE6YNODKy1LOiCweWJT7YxARFAstMTeZc0pmpUBKbCVAUOJqJySWWiWio6VEkwRUuVCtd3Yggi4IXEnhgcLGSpdhMBzLgwRBp0ZsBSDQ0aCCAQCaxJsvokOSD5IlDCSApCcSBgFiaNp0UGDBAjCBMRsJgMrNFrAihNhVRoEAHTowJEwzlsVAJhgovNhU4ugABAAsiUr4A0lChkokjfna4mTTDbwM2dmLLMdCoSoEDmRgw6qARAAkhNoLEqTBmxAYGD6hWJo/ywBKECI9kaPoBIJOAG+IBRMgA5s7DNGv6DAjAv/+eFFTkIFBAADs='
}
function flightType(type){
 if(!type)return '—'
 const code=type==='FLAT_TRIANGLE'?'FREE_TRIANGLE':type
 const label=code==='FREE_TRIANGLE'?'Flat triangle':type.toLowerCase().replace(/[_-]+/g,' ').replace(/\bfai\b/g,'FAI').replace(/^./,c=>c.toUpperCase())
 return Object.hasOwn(flightIcons,code)?`<img src="${flightIcons[code]}" width="18" height="18" alt="${esc(label)}" title="${esc(label)}">`:esc(label)
}
function takeoffTime(at){
 if(!at||!valid(Date.parse(at)))return '—'
 return `<time datetime="${esc(at)}">${localTime(new Date(at))}</time>`
}
function flightResults(records){
 if(!records?.length)return ''
 const metric=(value,unit='')=>valid(value)?value.toFixed(2)+unit:'—'
 const head='<div class="flight-grid flight-head" aria-hidden="true"><span>Pilot</span><span>Takeoff</span><span>Flight type</span><span>Distance</span><span>Points</span><span>Speed</span></div>'
 return head+records.map(f=>`<a class="flight-grid flight-result" href="${esc(f.link)}" target="_blank" rel="noopener">
  <span class="flight-pilot"><b>${esc(f.pilot)}</b><small>${esc(f.launch)}${f.glider?' · '+esc(f.glider):''}</small></span>
  <span class="flight-time">${takeoffTime(f.at)}</span>
  <span class="flight-type">${flightType(f.routeType)}</span>
  <b aria-label="Distance ${metric(f.km,' km')}">${metric(f.km,' km')}</b>
  <span aria-label="Points ${metric(f.points)}">${metric(f.points,' pts')}</span>
  <span aria-label="Average speed ${metric(f.avgSpeedKph,' km/h')}">${metric(f.avgSpeedKph,' km/h')}</span>
 </a>`).join('')
}
let watchDays={}
function weatherWatchLink(date,archive){
 const video=weatherWatchSource(watchDays,date,archive)
 return video?external(video.url,video.label+' ↗','flight-link'):''
}
function sharedFlightDate(date){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<'2006-10-01'||date>dateKey())return ''
 const noon=Date.parse(date+'T12:00Z')
 return Number.isFinite(noon)&&dateKey(new Date(noon))===date?date:''
}
let sharedDay=location.hash==='#flights'?sharedFlightDate(query.get('date')):''
async function shareFlightDay(button){
 const url=new URL(location.pathname,location.origin)
 if(key!=='sb')url.searchParams.set('site',key)
 url.searchParams.set('date',button.dataset.shareDay)
 if(launchFilter!=='All')url.searchParams.set('launch',launchFilter)
 url.hash='flights'
 try{
  await navigator.clipboard.writeText(url.href)
  button.textContent='Copied!'
  setTimeout(()=>{button.textContent='Share'},2000)
 }catch{
  window.prompt('Copy this flight day link',url.href)
 }
}
// Match Historic Weather's height map and the ERA5 dates in its About panel.
let historicWeatherLast=''
function historicWeatherLink(date){
 if(date<'2016-01-01'||date>historicWeatherLast)return ''
 return external('https://cjessett.github.io/historic-weather/?t='+date+'T00%3A00Z&layer=height&x=-119.383&y=37.116&z=1.77&units=us','Historic weather ↗','flight-link historic-weather')
}
async function refreshHistoricWeather(rev){
 const url='https://storage.googleapis.com/storage/v1/b/gcp-public-data-arco-era5/o/ar%2Ffull_37-1h-0p25deg-chunk-1.zarr-v3%2F.zmetadata?alt=media'
 const attrs=(await json(url).catch(()=>null))?.metadata?.['.zattrs']
 const last=attrs?.valid_time_stop_era5t||attrs?.valid_time_stop
 if(rev!==revision||!/^\d{4}-\d\d-\d\d$/.test(last)||last===historicWeatherLast)return
 const stop=Date.parse(last)
 if(!Number.isFinite(stop)||stop>Date.now()||new Date(stop).toISOString().slice(0,10)!==last)return
 historicWeatherLast=last
 // Flights may have rendered before the metadata arrived.
 for(const button of document.querySelectorAll('[data-share-day]')){
  const link=historicWeatherLink(button.dataset.shareDay)
  const existing=button.parentElement.querySelector('.historic-weather')
  if(!link)existing?.remove()
  else if(!existing)button.insertAdjacentHTML('afterend',link)
 }
}
function flightDay(date,dayData,dates,archive=false,status='Not synced'){
  const sites=launchFilter==='All'?Object.keys(launchCodes):[launchFilter]
  const records=dayData?.flights.filter(f=>sites.includes(f.launch))
    .sort((a,b)=>(b.points??-Infinity)-(a.points??-Infinity)||b.km-a.km)
  const historicWeather=historicWeatherLink(date)
  const forecast=external('https://getupdraft.app/overview?valid_date='+date+'&view=map','Updraft forecast ↗','flight-link')
  const count=records?records.length+' flight'+(records.length===1?'':'s'):status
  const dayLabel=(date===dates[0]?'Today · ':date===dates[1]?'Yesterday · ':'')+displayDate(date,true)+(archive?', '+date.slice(0,4):'')
  const heading='<strong>'+dayLabel+'</strong><span class="flight-count">'+count+'</span>'
  const checked=dayData?'<small>Checked '+dated(dayData.checked,true)+'</small>':''
  const detail='<div class="flight-sources">'+checked+'<div class="group"><button type="button" class="flight-link" data-share-day="'+date+'" aria-live="polite" title="Copy link to '+date+'">Share</button>'+historicWeather+forecast+external(slofd+'#/'+date,'slofd flights ↗','flight-link')+weatherWatchLink(date,archive)+'</div></div>'+flightResults(records)
  return {heading,detail}
}
let archiveDate='',archiveRequest=0
const archiveYears=new Map()
function historyPanel(){
 const first=flightData.archive?.first
 const coverage=first?'Archive starts '+displayDate(first,true)+', '+first.slice(0,4):'Older dates are being added'
 const picker='<div class="history-picker"><button class="pill" data-history="-1" aria-label="Previous flight day">‹</button><input class="pill" type="date" id="historyDate" aria-label="Flight date" min="2006-10-01" max="'+dateKey()+'" value="'+archiveDate+'"><button class="pill" data-history="1" aria-label="Next flight day">›</button></div>'
 return '<section class="panel history">'+titlebar('calendar','Flight history',picker)+'<div class="hint">'+coverage+' · '+(launchFilter==='All'?'All launches':esc(launchFilter))+'</div><div id="historyResults" aria-live="polite"></div></section>'
}
async function selectHistory(date){
 const picker=$('#historyDate'),box=$('#historyResults')
 if(!picker||!box)return
 const seq=++archiveRequest
 if(!/^\d{4}-\d\d-\d\d$/.test(date)||date<picker.min||date>picker.max){
  box.innerHTML='<div class="pad muted">Choose a date through today.</div>'
  return
 }
 picker.value=archiveDate=date
 $('[data-history="-1"]').disabled=date<=picker.min
 $('[data-history="1"]').disabled=date>=picker.max
 const today=dateKey(),dates=[today,shiftFlightDate(today,-1)]
 const year=date.slice(0,4)
 const draw=(data,status)=>{
  if(seq!==archiveRequest||!box.isConnected)return
  const {heading,detail}=flightDay(date,data,dates,true,status)
  box.innerHTML='<div class="flight-day">'+heading+'</div>'+detail
 }
 if(flightData.days[date])return draw(flightData.days[date])
 if(!flightData.archive?.years?.includes(year))return draw(null,'Not archived yet')
 draw(null,'Loading…')
 try{
  const days=await archiveYear(year)
  draw(days[date],'Not archived yet')
 }catch{draw(null,'Archive unavailable · try refresh')}
}
function archiveYear(year){
 if(!flightData.archive?.years?.includes(year))return Promise.resolve({})
 const version=flightData.archive.versions?.[year]||Math.floor(Date.now()/300000)
 const url='history-'+year+'.json?v='+encodeURIComponent(version)
 if(!archiveYears.has(url))archiveYears.set(url,snapshotJSON(url).catch(error=>{archiveYears.delete(url);throw error}))
 return archiveYears.get(url)
}

const heatMetrics={p90:'90th percentile',median:'Median points',mean:'Average points',best:'Highest score',sum:'Total points',count:'Flight count'}
let heatMonth=dateKey().slice(0,7),heatMetric='p90',heatRevision=0
function moveMonth(month,n){
 const d=new Date(month+'-01T12:00Z')
 d.setUTCMonth(d.getUTCMonth()+n)
 return d.toISOString().slice(0,7)
}
function heatPanel(){
 const last=dateKey().slice(0,7)
 const first=(flightData.archive?.first||shiftFlightDate(dateKey(),-6)).slice(0,7)
 if(heatMonth<first||heatMonth>last)heatMonth=last
 const options=[]
 for(let m=last;m>=first;m=moveMonth(m,-1)){
  const label=new Date(m+'-01T12:00Z').toLocaleDateString('en-US',{month:'long',year:'numeric',timeZone:zone})
  options.push('<option value="'+m+'" '+(m===heatMonth?'selected':'')+'>'+label+'</option>')
 }
 const choices=Object.entries(heatMetrics).map(([id,label])=>'<option value="'+id+'" '+(id===heatMetric?'selected':'')+'>'+label+'</option>').join('')
 const filters='<div><small>'+esc(launchFilter==='All'?'All launches':launchFilter)+'</small><select class="pill" id="heatMetric" aria-label="Heatmap metric">'+choices+'</select></div>'
 return '<section class="panel heat" id="heatmap" tabindex="-1" aria-label="Flight heatmap">'+titlebar('calendar','Flight heatmap',filters)+
  '<div class="heat-body"><div class="heat-month"><div class="heat-nav"><button aria-label="Previous month" data-month-step="-1">‹</button><select id="heatMonth" aria-label="Flight month">'+options.join('')+'</select><button aria-label="Next month" data-month-step="1">›</button></div>'+
  '<div class="heat-grid" id="heatGrid"></div></div><div class="heat-detail" id="heatDetail"></div></div></section>'
}
async function paintHeat(){
 const grid=$('#heatGrid'),detail=$('#heatDetail'),select=$('#heatMonth')
 if(!grid)return
 const rev=++heatRevision
 $('[data-month-step="-1"]').disabled=select.selectedIndex===select.options.length-1
 $('[data-month-step="1"]').disabled=select.selectedIndex===0
 grid.innerHTML=''
 detail.textContent='Loading flight days…'
 let archive={},failed=false
 try{archive=await archiveYear(heatMonth.slice(0,4))}catch{failed=true}
 if(rev!==heatRevision||!grid.isConnected)return
 const start=heatMonth+'-01',today=dateKey(),end=moveMonth(heatMonth,1)+'-01'
 const cuts=heatMetric==='count'?[2,5,10,20]:heatMetric==='sum'?[50,150,350,750]:[25,50,75,100]
 const unit=heatMetric==='count'?'flights':'pts'
 const ranked=[]
 let html=['Su','Mo','Tu','We','Th','Fr','Sa'].map(d=>'<small>'+d+'</small>').join('')
 html+='<span></span>'.repeat(new Date(start+'T12:00Z').getUTCDay())
 for(let date=start;date<end;date=shiftFlightDate(date,1)){
  const data=flightData.days[date]||archive[date]
  const flights=data?.flights.filter(f=>launchFilter==='All'||f.launch===launchFilter)||[]
  const n=flights.length,value=dayScore(flights,heatMetric)
  const level=!data?'unknown':!n?'empty':!valid(value)?'unknown':'c'+cuts.filter(c=>value>=c).length
  const label=displayDate(date,true)
  const score=valid(value)?(heatMetric==='count'?value:value.toFixed(1))+' '+unit:'No score'
  const count=n+' flight'+(n===1?'':'s')
  const tip=label+' · '+(!data?'No data':!n||heatMetric==='count'?count:score+' · '+count)
  if(n&&valid(value))ranked.push({date,label,score,value,count,level})
  html+=date>today?'<span class="heat-tile future"></span>':'<button class="heat-tile '+level+'" data-heat-day="'+date+'" title="'+tip+'" aria-label="'+tip+'"></button>'
 }
 grid.innerHTML=html
 ranked.sort((a,b)=>b.value-a.value||b.date.localeCompare(a.date))
 const legend=['empty','c0','c1','c2','c3','c4'].map(level=>'<i aria-hidden="true" class="heat-tile '+level+'"></i>').join('')
 const best=ranked.slice(0,3).map(d=>'<button data-heat-day="'+d.date+'"><i class="heat-tile '+d.level+'"></i><strong>'+d.label+'</strong><small>'+(heatMetric==='count'?'':d.count)+'</small><b>'+d.score+'</b></button>').join('')
 const help=heatMetric==='p90'?'90th percentile of flight points. A single flight sets the score on a one-flight day.':'Select a square to see that day’s flights.'
 detail.innerHTML='<div class="heat-scale">Less'+legend+'More</div>'+
  '<small>'+help+'</small><div class="heat-best">'+(failed?'<small>Archive unavailable. Refresh to retry.</small>':'')+(best?'<h3>Top days</h3>'+best:'<small>No matching scores this month.</small>')+'</div>'
}
async function openHeatDay(date){
 const rev=revision
 archiveDate=date
 if(flightRange==='day'){
  flightRange='week'
  await showFlights(new Set())
 }else await selectHistory(date)
 if(rev===revision&&archiveDate===date){
  const section=$('.history')
  section.tabIndex=-1
  section.focus({preventScroll:true})
  section.scrollIntoView({block:'start'})
 }
}
function showFlights(expanded=null){
 const all=Object.keys(launchCodes),sites=launchFilter==='All'?all:[launchFilter]
 const start=Date.parse(dateKey()+'T12:00Z')
 const dates=Array.from({length:7},(_,i)=>dateKey(new Date(start-i*86400000)))
 if(!dates.includes(flightDate))flightDate=dates[0]
 const visible=flightRange==='week'?dates:[flightDate]
 const controls='<div class="switch" role="group" aria-label="Flight period">'+[['week','Last 7 days'],['day','Daily']].map(([id,label])=>'<button data-period="'+id+'" aria-pressed="'+(flightRange===id)+'">'+label+'</button>').join('')+'</div>'
 const selector=all.length>1?'<select id="launchFilter" class="pill" aria-label="Launch">'+['All',...all].map(l=>'<option value="'+l+'" '+(launchFilter===l?'selected':'')+'>'+(l==='All'?'All launches':l)+'</option>').join('')+'</select>':''
 const days=flightRange==='day'?'<div class="days">'+dates.map((d,i)=>'<button data-flightday="'+d+'" class="'+(flightDate===d?'active':'')+'">'+(i?displayDate(d):'Today')+'</button>').join('')+'</div>':''
 const note=flightData.status==='links'?'XContest flights have not synced yet.':flightData.status==='unavailable'?'XContest refresh unavailable. Saved flights show their last check time.':'Public XContest paragliding flights · Sorted by points within each day'
 const newest=visible.find(date=>flightData.days[date]?.flights.some(f=>sites.includes(f.launch)))
 const rows=visible.map(date=>{
  const dayData=flightData.days[date]
  const {heading,detail}=flightDay(date,dayData,dates)
  if(flightRange==='day')return '<div class="flight-day">'+heading+'</div>'+detail
  const open=expanded?expanded.has(date):date===newest
  return '<details class="flight-group" data-date="'+date+'"'+(open?' open':'')+'><summary class="flight-day">'+heading+icon('down',18)+'</summary>'+detail+'</details>'
 }).join('')
 $('#view').innerHTML='<section class="panel">'+titlebar('flights',flightsHeading,'<div>'+selector+controls+'</div>')+days+'<div class="hint">'+note+'</div>'+rows+'</section>'+heatPanel()+(flightRange==='week'?historyPanel():'')
 paintHeat()
 const checked=Math.max(...Object.values(flightData.days).map(d=>d.checked).filter(valid))
 stamp(valid(checked)?checked:null)
 if(flightRange==='week')return selectHistory(archiveDate||shiftFlightDate(dates[0],-7))
}
async function flights(rev,background=false){
 refreshHistoricWeather(rev)
 if(!background)$('#view').innerHTML=waitPanel('flightResults',titlebar('flights',flightsHeading))
 const [data,videoFeed]=await Promise.all([
  staticSite?snapshotJSON('flights.json?v='+Math.floor(Date.now()/300000)).catch(()=>null):null,
  load('video').catch(()=>null)
 ])
 if(rev!==revision)return
 const expanded=background?new Set([...document.querySelectorAll('.flight-group[open]')].map(d=>d.dataset.date)):null
 const oldDay=flightData?.days[dateKey()]
 flightData=data||(flightData?{...flightData,status:'unavailable'}:{days:{},status:'links'})
 archiveYears.clear()
 watchDays=firstWeatherVideos(flightData.archive?.videos,videoFeed?.uploads||[videoFeed])
 const matches=d=>d?.flights.some(f=>launchFilter==='All'||launchFilter===f.launch)
 const newFlightDay=!matches(oldDay)&&matches(flightData.days[dateKey()])
 if(!background&&location.hash==='#heatmap'){
  sharedDay=''
  showFlights()
  const heatmap=$('#heatmap')
  heatmap.focus({preventScroll:true})
  heatmap.scrollIntoView({block:'start'})
 }else if(sharedDay){
  const date=sharedDay
  sharedDay=''
  const launch=query.get('launch')
  if(Object.hasOwn(launchCodes,launch))launchFilter=launch
  heatMonth=date.slice(0,7)
  const recent=date>=shiftFlightDate(dateKey(),-6)
  if(recent)flightDate=date
  else archiveDate=date
  flightRange=recent?'day':'week'
  await showFlights(new Set())
  if(rev!==revision)return
  $(recent?'#view .panel':'.history')?.scrollIntoView({block:'start'})
 }else showFlights(newFlightDay?null:expanded)
 if(staticSite)timer=setTimeout(()=>flights(rev,true),300000)
}
function render(){
 refreshLive=null
 const rev=++revision
 clearTimeout(timer)
 if(map){map.remove();map=null;markers=[]}
 camMarkers=[];camData=[];windData=[]
 tab=location.hash.slice(1).toLowerCase()
 if(tab==='heatmap')tab='flights'
 if(!['hourly','live','forecast','flights'].includes(tab))tab=tab==='models'?'forecast':'overview'
 window.ridgeMetrics?.route(tab)
 $('nav').innerHTML=tabs.map(n=>`<a href="#${n.toLowerCase()}" ${tab===n.toLowerCase()?'class="active" aria-current="page"':''}>${icon(n.toLowerCase())}${n}</a>`).join('')
 $('#choices').innerHTML=Object.entries(SITES).map(([id,s])=>`<a href="?site=${id}${previewHeight>=220&&previewHeight<=900?'&amp;header='+previewHeight:''}#${tab}" class="${key===id?'active':''}">${s.name}<small>${s.peak} · ${ft(s.feet)}</small></a>`).join('')
 $('#units').textContent=unit
 $('#stamp').textContent=''
 $('#refresh').classList.add('busy')
 if(tab==='live')live(rev)
 else if(tab==='forecast')models(rev)
 else if(tab==='flights')flights(rev)
 else overview(rev)
}
document.title=site.name+' · Ridgecast'
$('h1').textContent=site.name
$('#sites').innerHTML=icon('pin',16)+site.name+icon('down',15)
$('#meta').innerHTML='<span>'+icon('mountain',20)+site.peak+'</span><span>'+ft(site.feet)+' MSL</span>'
$('#refresh').innerHTML=icon('refresh')
const guide=$('#guide')
document.body.insertAdjacentHTML('beforeend',`<div id="xc-help" popover role="dialog" aria-labelledby="xc-help-title">
 <div class="xc-help-head"><strong id="xc-help-title">How to read XC potential</strong><button popovertarget="xc-help" popovertargetaction="hide" aria-label="Close XC help">×</button></div>
 <p><b>XC rating</b> describes potential for cross-country flying. Below the 50th percentile is Poor, 50th–74th is Marginal, 75th–89th is Good, and 90th or higher is Excellent. The rating does not assess launch safety.</p>
 <p><b>Percentile</b> compares the score with past Santa Barbara forecasts. Today and tomorrow can use an equal blend of WN3 and HRRR scores ranked against 380 historical forecasts. When the blend is unavailable and on later days, the rating uses the higher WN3 flight type percentile. A 90th percentile day ranks in the top 10%. It does not mean a 90% chance of flying 100 km.</p>
 <p><b>Best type</b> shows which flight type ranks higher for the day. Triangle includes out-and-returns, free triangles and FAI triangles. Free flight means one-way. E or W is the estimated downwind direction along the ridge. It appears only when at least 65% of ensemble members agree at 925 and 850 hPa at 11, 12 and 15 Pacific. If ranks tie, the top flights on similar days break the tie when there’s a clear preference.</p>
 <p><b>Earliest launch</b> is an early estimate in Pacific time. It estimates the early end of recorded takeoff times on similar days. Pilots may have launched earlier or later. This time cannot tell you when lift starts or when it’s safe to launch.</p>
 <p><b>How it works</b> We compare WeatherNext 3 forecasts with October–May days in 2024–2026. We score conditions using how often similar days had a recorded flight worth at least 60 XC points. Where a dedicated model is unavailable, two adjacent models score the same day’s weather.</p>
 <p>A dash means the estimate is unavailable or there’s no clear preference. Check local conditions before flying.</p></div>`)
$('#about').innerHTML=icon('info',20)
$('#about').addEventListener('click',()=>guide.showModal())
$('#guide-windy').href='https://www.windy.com/?'+site.loc.join(',')+',10'
guide.addEventListener('click',e=>{
 if(e.target.closest('a[href^="#"]'))guide.close()
 if(e.target===guide){
  const box=guide.getBoundingClientRect()
  if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)guide.close()
 }
})
function menu(open){$('#choices').hidden=!open;$('#sites').setAttribute('aria-expanded',String(open))}
function refresh(){
 memo.clear()
 if(tab==='live'&&map&&refreshLive)return refreshLive()
 render()
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button')
 menu(b?.id==='sites'&&$('#choices').hidden)
 if(!b)return
 if(b.id==='refresh'||b.dataset.action==='refresh')refresh()
 if(b.id==='units'){unit=unit==='mph'?'kt':'mph';localStorage.setItem('windUnit',unit);render()}
 if(b.hasAttribute('data-detail')){day=+b.dataset.detail;location.hash='hourly'}
 if(b.hasAttribute('data-day')){day=+b.dataset.day;render();requestAnimationFrame(()=>$('.days .active')?.scrollIntoView({block:'nearest',inline:'nearest'}))}
 if(b.dataset.section){
  document.querySelectorAll('[data-section]').forEach(button=>{
   const selected=button===b
   button.setAttribute('aria-pressed',selected)
   const panel=document.getElementById(button.getAttribute('aria-controls'))
   panel.hidden=!selected
   if(selected)panel.scrollTop=0
  })
 }
 if(b.dataset.shareDay)return shareFlightDay(b)
 if(b.dataset.heatDay)return openHeatDay(b.dataset.heatDay)
 if(b.dataset.monthStep){
  const select=$('#heatMonth')
  select.selectedIndex-=Number(b.dataset.monthStep)
  heatMonth=select.value
  paintHeat()
 }
 if(b.dataset.history){
  const date=shiftFlightDate(archiveDate,Number(b.dataset.history))
  window.ridgeMetrics?.send('flight_date',{date,via:'arrow'})
  selectHistory(date)
 }
 if(b.dataset.period){flightRange=b.dataset.period;showFlights()}
 if(b.dataset.flightday){flightDate=b.dataset.flightday;showFlights();$('.days .active')?.scrollIntoView({block:'nearest',inline:'nearest'})}
 if(b.dataset.step)slide(b)
 if(b.dataset.hours){allHours=b.dataset.hours==='all';render()}
 if(b.dataset.model){
  modelView=b.dataset.model
  document.querySelectorAll('[data-model]').forEach(el=>el.setAttribute('aria-pressed',el===b))
  compareRows()
 }
 if(b.dataset.video)b.outerHTML=frame('https://www.youtube-nocookie.com/embed/'+b.dataset.video+'?autoplay=1','California Weather Watch')
 if(b.dataset.camera)cameraPanel(b.dataset.camera)
 if(b.dataset.focus==='783SE'&&map){
  const m=markers.find(m=>m.options.stationId==='783SE')
  if(m){$('#showWind').checked=true;$('#map').classList.remove('hidewind');map.setView(m.getLatLng(),13);m.openPopup()}
 }
 if(b.dataset.station&&map){
  $('#showWind').checked=true;$('#map').classList.remove('hidewind')
  const m=markers[+b.dataset.station]
  map.setView(m.getLatLng(),Math.max(map.getZoom(),11))
  m.openPopup();$('#map').scrollIntoView({block:'center',behavior:'smooth'})
 }
})
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#choices').hidden){menu(false);$('#sites').focus()}})
document.addEventListener('change',e=>{
 if(e.target.id==='heatMetric'){heatMetric=e.target.value;paintHeat()}
 if(e.target.id==='heatMonth'){heatMonth=e.target.value;paintHeat()}
 if(e.target.id==='historyDate'){window.ridgeMetrics?.send('flight_date',{date:e.target.value,via:'picker'});selectHistory(e.target.value)}
 if(e.target.id==='launchFilter'){launchFilter=e.target.value;showFlights()}
 if(e.target.id==='camSelect')cameraPanel(e.target.value)
 if(e.target.id==='showFoothills'){
  showFoothills=e.target.checked
  localStorage.setItem('showFoothills',showFoothills?'yes':'no')
  if(showFoothills){
   $('#showWind').checked=true
   $('#map')?.classList.remove('hidewind')
  }
  if(windData.length)stations({stations:windData})
 }
 if(e.target.id==='showWind')$('#map')?.classList.toggle('hidewind',!e.target.checked)
 if(e.target.id==='showCams')$('#map')?.classList.toggle('hidecams',!e.target.checked)
 if(e.target.id==='altitude'){altitude=+e.target.value;updateWindRows()}if(e.target.id==='hour'){hour=+e.target.value;load('weather').then(d=>{if(tab==='overview'){const x=$('#weekDays').scrollLeft;$('#main').innerHTML=week(d);bindSlider('weekDays',x)}})}})
window.addEventListener('hashchange',()=>{window.scrollTo(0,0);render()})
let last=Date.now()
setInterval(()=>{if(!document.hidden&&Date.now()-last>1200000&&tab!=='live'&&tab!=='flights'){last=Date.now();refresh()}},60000)
render()


