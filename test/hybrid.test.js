import test from 'node:test'
import assert from 'node:assert/strict'
import {localLiftURL,localLift,combineLift} from '../src/weather.js'
const wn={time:'2026-12-21T12:00',tol:5500,strength:1.7}
const local={time:wn.time,tol:3500,strength:1.3}
test('matches exact time, keeps WN3 in extended range and never substitutes HRRR alone',()=>{
 assert.equal(combineLift(null,local),null)
 assert.equal(combineLift(wn,null).tol,5500)
 assert.equal(combineLift(wn,{...local,time:'later'}).method,'WN3')
 const result=combineLift(wn,local)
 assert.equal(result.tol,4500)
 assert.equal(result.strength,1.5)
 assert.equal(result.method,'WN3 + HRRR')
})
test('disagreement shows both models without averaging weak as sea level',()=>{
 const weak={...local,tol:0,strength:1}
 for(const r of [combineLift(weak,wn),combineLift(wn,weak)]){
  assert.equal(r.split,true)
  assert.equal(r.tol,null)
  assert.equal(r.strength,null)
 }
 assert.equal(combineLift(weak,weak).tol,0)
})
test('sloped HRRR solar input, condensation cap, null gaps and zero sunlight',()=>{
 const q=new URL(localLiftURL('sb')).searchParams
 assert.equal(q.get('latitude'),'34.4809')
 assert.equal(q.get('tilt'),'21.4')
 const hourly={time:['a','b','c','d'],temperature_2m:[20,20,20,20],dew_point_2m:[6,20,6,6],
  boundary_layer_height:[1300,1300,1300,1300],global_tilted_irradiance:[900,900,null,0]}
 const rows=localLift({hourly},'sb').rows
 assert.deepEqual(rows.map(r=>r.time),['a','b','d'])
 assert.ok(rows[0].tol>2900)
 assert.equal(rows[1].tol,0)
 assert.equal(rows[2].strength,0)
})
