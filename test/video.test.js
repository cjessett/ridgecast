import {test} from 'node:test'
import assert from 'node:assert/strict'
import {dailyVideo} from '../src/weather.js'

const now=Date.parse('2026-12-20T04:00:00Z') // December 19, 8 pm Pacific
const today={id:'ZDiVCzErtcs',title:'Today',posted:'2026-12-19T19:46:04Z'}
const yesterday={id:'NsVo9aWTILo',title:'Yesterday',posted:'2026-12-18T15:48:51Z',generatedAt:now}

test('a current Pacific upload avoids the server request across UTC midnight',async()=>{
 let calls=0
 const result=await dailyVideo([yesterday,today],()=>{calls++},now)
 assert.equal(result,today)
 assert.equal(calls,0)
})
test('a recently generated snapshot with an old upload asks for today’s video',async()=>{
 assert.equal(await dailyVideo([yesterday],async()=>today,now),today)
 assert.equal(await dailyVideo([null],async()=>today,now),today)
 assert.equal(await dailyVideo([{...yesterday,posted:'2026-12-19T07:59:00Z'}],async()=>today,now),today)
})
test('older, invalid, future, and failed responses cannot replace an available video',async()=>{
 for(const value of [null,{...today,id:'bad'},{...today,posted:'2026-12-21T00:00Z'},{...today,posted:'2026-12-01T00:00Z'}]){
  assert.equal(await dailyVideo([yesterday],async()=>value,now),yesterday)
 }
 assert.equal(await dailyVideo([yesterday],async()=>{throw Error()},now),yesterday)
 await assert.rejects(dailyVideo([],async()=>null,now),/No dated upload/)
})