import test from 'node:test'
import assert from 'node:assert/strict'
import {mergeStations,iemReadings} from '../src/wind.js'
const now=Date.parse('2026-12-18T17:30Z')
const old={name:'La Cumbre',id:'783SE',spot:635097,lat:34.50,lon:-119.72,at:'2026-12-18T16:20Z',speed:4,deg:90,gust:12,temp:63}
const fresh={id:'783SE',at:'2026-12-18T17:20Z',speed:0,source:'MesoWest'}
test('newest wind wins in either order without mixing direction or gust',()=>{
 for(const groups of [[[old],[fresh]],[[fresh],[old]]]){
  const [s]=mergeStations(groups,now)
  assert.deepEqual([s.at,s.speed,s.gust,s.deg,s.spot,s.temp,s.tempAt,s.source],[fresh.at,0,null,null,635097,63,old.at,'MesoWest'])
 }
})
test('missing wind, expired and future records cannot replace a valid report',()=>{
 const [s]=mergeStations([[old,{...fresh,speed:null,temp:70},{...fresh,at:'2026-12-18T18:20Z'}]],now)
 assert.equal(s.speed,4)
 assert.equal(s.temp,70)
 assert.equal(s.tempAt,fresh.at)
 assert.equal(mergeStations([[old]],now+10800000)[0].speed,null)
})
test('regional updates match airport ID and convert knots to mph',()=>{
 const obs={network:'CA_ASOS',station:'SBA',sknt:10,utc_valid:fresh.at,lat:34.42,lon:-119.84}
 const result=iemReadings({data:[obs,{...obs,lat:36},{...obs,sknt:null}]},{loc:[34.49,-119.71]})
 assert.equal(result.length,1)
 assert.equal(result[0].id,'KSBA')
 assert.equal(Math.round(result[0].speed*10),115)
})

import {extraTalkers,visibleWind} from '../src/wind.js'
test('foothill visibility preserves all reports across updates',()=>{
 const rows=Object.entries(extraTalkers).map(([id,[lat,lon,name]])=>({id,lat,lon,name,at:old.at,speed:1,lapse:true}))
 const reports=mergeStations([[old,...rows],[{id:'SE505',speed:7,at:fresh.at}]],now)
 assert.deepEqual(visibleWind(reports,false).map(s=>s.id),['783SE','AV377','784SE','762SE','895SE','422SE','SE422','686SE','SE244'])
 assert.equal(visibleWind(reports,true).length,16)
 assert.equal(visibleWind(reports,true).find(s=>s.id==='SE505').speed,7)
})