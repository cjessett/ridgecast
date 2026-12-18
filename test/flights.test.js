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
