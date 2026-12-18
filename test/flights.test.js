import {test} from 'node:test'
import assert from 'node:assert/strict'
import {dayFlights,flightURL} from '../scripts/flights.mjs'
test('XContest season rollover preserves the slash-delimited query',()=>{
 assert.match(flightURL('2026-09-30',0,'test'),/flights\/world\/2026=/)
 assert.match(flightURL('2026-10-01',0,'test'),/flights\/world\/2027=/)
})
test('only complete public local flights appear once across pages',async()=>{
 const flight={takeoff:{countryIso:'US',name:'EJ Bowl'},league:{flight:{link:'https://www.xcontest.org/world/en/flights/detail:test/16.12.2026/10:00'},route:{distance:25}}}
 const rows=await dayFlights('2026-12-16',async(_,start)=>({list:{numberItems:4},items:start?[flight,{...flight,takeoff:{name:'Somewhere else'}}]:[flight,{...flight,league:{flight:{...flight.league.flight,isPublic:false}}}]}))
 assert.equal(rows.length,1)
 assert.equal(rows[0].km,25)
 await assert.rejects(dayFlights('2026-12-16',async()=>({error:{}})))
 assert.deepEqual(await dayFlights('2026-12-16',async()=>({items:[],list:{numberItems:0}})),[])
})
import {normalizeFlight} from '../scripts/flights.mjs'
import {launchCodes} from '../src/weather.js'
test('each hotspot ID resolves to the requested name and takes precedence over ambiguous names',()=>{
 assert.deepEqual(Object.keys(launchCodes),['EJ Bowl','VOR','Skyport','Nuthouse'])
 const row={league:{flight:{link:'https://www.xcontest.org/world/en/flights/detail:test/16.12.2026/19:00'}}}
 for(const [name,id] of Object.entries(launchCodes)){
  row.takeoff={countryIso:'US',link:'https://www.xcontest.org/world/en/hotspots?detail#filter[date]=2026-12-16@filter[site]='+id+'@filter[catg]=FAI3'}
  assert.equal(normalizeFlight(row).launch,name)
 }
 row.takeoff={countryIso:'US',name:'VOR',link:'https://www.xcontest.org/world/en/hotspots?detail#filter[site]=other'}
 assert.equal(normalizeFlight(row),null)
})
test('preserve original XContest scoring fields, including zero and missing values',()=>{
 const row={takeoff:{name:'EJ Bowl',countryIso:'US'},league:{flight:{link:'https://www.xcontest.org/world/en/flights/detail:test/16.12.2026/19:00'},route:{distance:90.664,avgSpeed:25.0242,points:108.8,type:'FREE_TRIANGLE'}}}
 const f=normalizeFlight(row)
 assert.deepEqual([f.km,f.avgSpeedKph,f.points,f.routeType],[90.664,25.0242,108.8,'FREE_TRIANGLE'])
 row.league.route={points:0,type:'FREE_FLIGHT'}
 const other=normalizeFlight(row)
 assert.deepEqual([other.km,other.avgSpeedKph,other.points,other.routeType],[null,null,0,'FREE_FLIGHT'])
})

import {collectMonth,flightDate} from '../scripts/history.mjs'
test('archive keeps local flight dates and only completes after all four launches',async()=>{
 const seen=new Set()
 const days=await collectMonth('2026-10-02',async(month,id,start)=>{
  assert.equal(month,'2026-10')
  seen.add(id)
  const launch=Object.keys(launchCodes).find(k=>launchCodes[k]===id)
  return {list:{numberItems:2},items:[{launch,link:'x/'+launch+'/01.10.2026/'+start}]}
 },x=>x)
 assert.equal(seen.size,4)
 assert.equal(days['2026-10-01'].flights.length,8)
 assert.equal(days['2026-10-02'].flights.length,0)
 assert.equal(flightDate({link:'x',at:'2026-10-02T01:00:00Z'}),'2026-10-01')
 await assert.rejects(collectMonth('2026-10-02',async()=>({list:{numberItems:1},items:[]}),x=>x))
})

test('historical site queries use explicit month bounds and the correct season',()=>{
 const url=new URL(flightURL('2026-12',50,'test',launchCodes['EJ Bowl']))
 const q=url.searchParams
 assert.ok(q.has('flights/world/2027'))
 assert.equal(q.get('filter[date_mode]'),'period')
 assert.equal(q.get('filter[date]'),'2026-12')
 assert.equal(q.get('filter[date_to]'),'2026-12')
 assert.equal(q.get('filter[site]'),launchCodes['EJ Bowl'])
 assert.equal(q.get('list[start]'),'50')
 assert.equal(flightDate({link:'x/5.12.2026/20:10'}),'2026-12-05')
})
test('monthly archive keeps flights after the top 50 and rejects out-of-month results',async()=>{
 const flights=Array.from({length:54},(_,i)=>({launch:'EJ Bowl',link:'x/'+i+'/'+(i<50?'6':'5')+'.12.2026/19:30',points:100-i}))
 const days=await collectMonth('2026-12-11',async(_,id,start)=>id===launchCodes['EJ Bowl']
  ?{items:flights.slice(start,start+50),list:{numberItems:54}}
  :{items:[],list:{numberItems:0}},x=>x)
 assert.equal(days['2026-12-05'].flights.length,4)
 assert.equal(days['2026-12-06'].flights.length,50)
 await assert.rejects(collectMonth('2026-11-30',async()=>({items:flights,list:{numberItems:54}}),x=>x),/Unexpected month/)
})


import {dayScore} from '../src/weather.js'
test('calendar metrics keep zero scores and exclude unscored flights from point statistics',()=>{
 const rows=[100,null,0,10].map(points=>({points}))
 assert.equal(dayScore(rows,'p90'),82)
 assert.equal(dayScore(rows,'sum'),110)
 assert.equal(dayScore(rows,'mean'),110/3)
 assert.equal(dayScore(rows,'best'),100)
 assert.equal(dayScore(rows,'median'),10)
 assert.equal(dayScore(rows,'count'),4)
 assert.equal(dayScore([{points:25}],'p90'),25)
 assert.equal(dayScore([{points:null}],'p90'),null)
 assert.equal(dayScore([],'p90'),null)
})
