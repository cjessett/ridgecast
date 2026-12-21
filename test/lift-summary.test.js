import test from 'node:test'
import assert from 'node:assert/strict'
import {aggregateLift,regionalPoints} from '../src/weather.js'

test('each model contributes once after averaging available launch points',()=>{
 assert.deepEqual(regionalPoints('sb'),['sb','ej','peak'])
 for(const site of ['ojai','pine'])assert.deepEqual(regionalPoints(site),[site])
 const regional=aggregateLift([{tol:5000,strength:1,feet:2900},{tol:7000,strength:3,feet:3747},{tol:6000,strength:5,feet:3997}])
 assert.equal(regional.tol,6000)
 assert.equal(regional.strength,3)
 const result=aggregateLift([regional,{tol:4000,strength:null,feet:2900},{tol:null,strength:1}],true)
 assert.equal(result.tol,5000)
 assert.equal(result.strength,2)
 assert.deepEqual(result.counts,{tol:2,strength:2})
 assert.equal(aggregateLift([regional,{tol:4000,feet:2900},{tol:4700,feet:2900}],true).tol,4700)
})
test('weak lift represents zero rise and missing data stays missing',()=>{
 const weak={tol:0,strength:0,feet:3000}
 assert.equal(aggregateLift([weak,null]).tol,0)
 assert.equal(aggregateLift([weak,{tol:5000,feet:4000}],true).tol,4000)
 assert.equal(aggregateLift([weak,null],true).strength,0)
 assert.equal(aggregateLift([],true).tol,null)
 assert.equal(aggregateLift([],true).strength,null)
})
