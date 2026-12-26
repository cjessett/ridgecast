import {test} from 'node:test'
import assert from 'node:assert/strict'
import {SITES, MODELS, messages, weatherURL, normalize, windAt, daytimeCode} from '../src/weather.js'
test('direction crosses north without reversing wind',()=>{
 const [speed,dir]=windAt([[800,12,350],[1200,12,10]],1000/.3048)
 assert.ok(speed>11&&speed<12)
 assert.ok(dir<.01||dir>359.99)
})
test('opposing winds can cancel, missing levels stay unavailable',()=>{
 const [s,d]=windAt([[0,11,0],[2000,11,180]],1000/.3048)
 assert.ok(s<.001)
 assert.equal(d,null)
 assert.equal(windAt([[900,11,0],[1500,null,0]],5000),null)
 assert.equal(windAt([[1000,6,50],[1200,7,40]],3000),null)
})
test('Pine separates foothill and ridge winds',()=>{
 function sample(speed,elevation){
  const hourly={time:['2026-12-17T12:00'],wind_speed_10m:[speed],wind_direction_10m:[180]}
  for(const [p,z] of [[850,1400],[700,3000]]){
   hourly['geopotential_height_'+p+'hPa']=[z]
   hourly['wind_speed_'+p+'hPa']=[speed]
   hourly['wind_direction_'+p+'hPa']=[180]
  }
  return {hourly,elevation}
 }
 const ridge=sample(10,2134),low=sample(4,936)
 assert.deepEqual(normalize([ridge,low],SITES.pine).rows[0].winds.map(x=>Math.round(x[0])),[10,4,4,10])
 assert.equal(normalize(ridge,SITES.pine).rows[0].winds[1],null)
})
test('each site and model requests the intended points, units, timezone',()=>{
 for(const site of Object.values(SITES))for(const [key,name] of Object.entries(MODELS)){
  const q=new URL(weatherURL(site,key)).searchParams
  assert.equal(q.get('models'),name)
  assert.equal(q.get('timezone'),'America/Los_Angeles')
  assert.equal(q.get('wind_speed_unit'),'mph')
  assert.equal(q.get('latitude').split(',').length,site.low?3:2)
  assert.equal(q.has('daily'),key==='blend')
 }
})
test('bulletin parser keeps multiline items and stops before aviation',()=>{
 assert.deepEqual(messages('AFDLOX\r\n.KEY MESSAGES...\r\n\r\n- Strong wind\r\n  today.\r\n- Rain Friday.\r\n&&\n.AVIATION...\nTest'),{label:'Key messages',items:['Strong wind today.','Rain Friday.']})
 assert.deepEqual(messages('.SYNOPSIS...17/631 PM.\n\nDry\nweather.\n\n.SHORT TERM...\nHot.'),{label:'Synopsis',items:['Dry weather.']})
})
import {age,bulletinTime,median,medianWind,thermalTop} from '../src/weather.js'
test('wind medians exclude missing data and handle the compass seam',()=>{
 assert.deepEqual(medianWind([[10,350],[14,10],null]),[12,0])
 assert.deepEqual(medianWind([[3,180],[4,0]]),[3.5,null])
 assert.equal(medianWind([null]),null)
 assert.equal(median([null,1,5,7,NaN]),5)
 assert.equal(median([1,4,null]),2.5)
})
test('lift estimate distinguishes a stable profile from missing data',()=>{
 assert.equal(thermalTop(0,68,50,[[500,65]]),0)
 assert.equal(thermalTop(0,68,50,[[500,null]]),null)
 assert.equal(thermalTop(0,68,null,[[500,65]]),null)
 const top=thermalTop(0,68,32,[[502,57.38],[1502,43.34]])
 assert.equal(top,Math.round(1002/.3048))
 assert.equal(thermalTop(0,68,64.4,[[502,57.38]]),Math.round(252/.3048))
})
test('NWS Pacific stamps and minute/hour ages parse in any local zone',()=>{
 assert.equal(bulletinTime('854 PM PST Thu Dec 17 2026'),Date.parse('2026-12-18T04:54:00Z'))
 assert.equal(bulletinTime('1201 AM PDT Mon Jun 1 2026'),Date.parse('2026-06-01T07:01:00Z'))
 assert.equal(age(0,60000),'1 minute ago')
 assert.equal(age(0,120000),'2 minutes ago')
 assert.equal(age(0,3600000),'1 hour ago')
 assert.equal(age(0,7200000),'2 hours ago')
})
import {hoursForDay,forecastMetrics} from '../src/weather.js'
test('hourly opens 8 through 18 inclusive and full day stays on the selected date',()=>{
 const day='2026-12-17'
 const rows=[day,'2026-12-18'].flatMap(d=>Array.from({length:24},(_,h)=>({time:d+'T'+String(h).padStart(2,'0')+':00'})))
 assert.deepEqual(hoursForDay(rows,day),rows.slice(8,19))
 assert.deepEqual(hoursForDay(rows,'2026-12-18',true),rows.slice(24))
})
test('changing altitude preserves surface values and estimated tops despite gaps',()=>{
 const samples=[{winds:[[2,90],[9,350]],top:0,gust:12,townTemp:72,temp:57},{winds:[null,[13,10]],top:6500,gust:20,townTemp:76,temp:65},undefined]
 const aloft=forecastMetrics(samples,1,4000)
 assert.deepEqual(aloft,{speed:11,direction:0,gust:16,temp:61,townTemp:74,top:5250,counts:{speed:2,direction:2,gust:2,temp:2,townTemp:2,top:2}})
 const surface=forecastMetrics(samples,0,4000)
 assert.equal(surface.speed,2)
 assert.equal(surface.direction,90)
 for(const k of ['gust','temp','top'])assert.equal(surface[k],aloft[k])
 assert.equal(forecastMetrics([undefined],2,4000).gust,null)
})
test('all models request surface gusts and temperature including fallback requests',()=>{
 for(const model of Object.keys(MODELS))for(const basic of [true,false]){
  const fields=new URL(weatherURL(SITES.sb,model,basic)).searchParams.get('hourly').split(',')
  for(const field of ['temperature_2m','wind_gusts_10m'])assert.ok(fields.includes(field))
 }
})
import {discussionSections} from '../src/weather.js'
test('split adjacent outlooks and exclude alerts and footer text',()=>{
 assert.deepEqual(discussionSections('AFDLOX\r\n.SHORT TERM (THU-SUN)...17/845 PM.\r\nWarm.\r\n.LONG TERM (MON-THU)...\nCold.\n&&\n.AVIATION...\nClear.\n&&\n.LOX WATCHES/WARNINGS/ADVISORIES...\nAlerts\n$$\nFooter'),{'Short Term':'Warm.','Long Term':'Cold.',Aviation:'Clear.'})
})

test('town temperatures stay separate from launch and wind samples',()=>{
 const point=t=>({hourly:{time:['2026-12-17T12:00'],temperature_2m:[t]},daily:{time:['2026-12-17'],temperature_2m_max:[t],temperature_2m_min:[t-10],weather_code:[0]}})
 for(const site of Object.values(SITES)){
  const points=site.low?[point(55),point(60)]:[point(55)]
  assert.equal(normalize(points,site).rows[0].townTemp,null)
  const {days:[d],rows:[r]}=normalize([...points,point(71)],site)
  assert.deepEqual([d.hi,d.townHi,d.townLo,r.temp,r.townTemp],[55,71,61,55,71])
 }
})

test('Pine LZ uses 4000 ft independently of the valley wind point',()=>{
 for(const basic of [true,false]){
  const q=new URL(weatherURL(SITES.pine,'blend',basic)).searchParams
  assert.equal(q.get('elevation'),'2134,936,1219.2')
 }
})

test('HRRR depth uses AGL feet, preserves zero and leaves missing levels blank',()=>{
 for(const model of ['HRRR','ECMWF','RRFS','GFS']){
  assert.equal(weatherURL(SITES.sb,model).includes('boundary_layer_height'),model==='HRRR')
 }
 const base={elevation:1200,hourly:{time:['a','b','c','d'],boundary_layer_height:[609.6,0,null,-9999]}}
 assert.deepEqual(normalize(base,SITES.sb).rows.map(r=>r.blDepth),[2000,0,null,null])
})

test('global comparison models request 15 days including fallback requests',()=>{
 for(const [model,days] of Object.entries({ECMWF:15,GFS:15,HRRR:3,RRFS:5,blend:7})){
  for(const args of [[],[false,false],[true]]){
   assert.equal(new URL(weatherURL(SITES.sb,model,...args)).searchParams.get('forecast_days'),String(days))
  }
 }
})

import {skyportClouds,skyportURL} from '../src/weather.js'
test('Skyport bands ignore terrain, separate high clouds and preserve missing levels',()=>{
 const q=new URL(skyportURL()).searchParams
 assert.equal(q.get('latitude'),'34.4809')
 const h={time:['a','b','c']}
 for(const [p,z,v] of [[925,800,[100,100,100]],[900,990,[10,null,0]],[850,1450,[50,0,20]],[700,3000,[70,null,0]],[300,9000,[100,85,30]]]){
  h['geopotential_height_'+p+'hPa']=[z,z,z]
  h['cloud_cover_'+p+'hPa']=v
 }
 const data=skyportClouds(h)
 assert.deepEqual(data.get('a'),{bands:[100,70,50],lowest:1450/.3048})
 assert.deepEqual(data.get('b'),{bands:[85,null,0],lowest:9000/.3048})
 assert.equal(data.get('c').lowest,null)
})

test('Overview ignores fog after sunset and before sunrise, even when daily code is fog',()=>{
 const date='2026-12-26'
 const d={date,rise:date+'T07:03',set:date+'T16:55',code:45}
 const rows=Array.from({length:24},(_,h)=>({time:date+'T'+String(h).padStart(2,'0')+':00',
  code:h===8||h===17?2:h>=9&&h<=16?0:45}))
 assert.equal(daytimeCode(d,rows),0)
 assert.equal(daytimeCode(d,rows.slice(17)),null)
 assert.equal(daytimeCode(d,[...rows,{time:'2026-12-27T12:00',code:95}]),0)
})
test('Daylight flags, grouped fog, noon ties and daytime thunderstorms',()=>{
 const date='2026-12-26'
 const hourly=(...codes)=>codes.map((code,i)=>({time:date+'T'+(10+i)+':00',code,day:1}))
 assert.equal(daytimeCode({date},hourly(45,48,0)),45)
 assert.equal(daytimeCode({date},hourly(2,2,0,0)),0)
 assert.equal(daytimeCode({date},hourly(0,0,95)),95)
 assert.equal(daytimeCode({date},[{time:date+'T18:00',day:0,code:95},...hourly(null,0)]),0)
})
