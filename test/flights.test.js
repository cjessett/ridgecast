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
