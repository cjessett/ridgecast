import {test} from 'node:test'
import assert from 'node:assert/strict'
import {dailyVideo,firstWeatherVideos,weatherWatchSource} from '../src/weather.js'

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

const nov14={id:'7qs-u9hC6Co',posted:'2026-11-14T18:52:54-08:00'}
const late={id:'ABCDEFGHIJK',posted:'2026-11-15T07:59:00Z'}
const next={id:'LMNOPQRSTUV',posted:'2026-11-15T08:00:00Z'}
test('video dates use Pacific midnight and retain the first upload across refreshes',()=>{
 const expected={'2026-11-14':nov14,'2026-11-15':next}
 assert.deepEqual(firstWeatherVideos({},[late,next,nov14],now),expected)
 assert.deepEqual(firstWeatherVideos(expected,[late],now),expected)
 assert.deepEqual(firstWeatherVideos({'2026-11-14':late},[nov14,next],now),expected)
 assert.deepEqual(firstWeatherVideos({},[null,{id:'bad',posted:late.posted},{...late,posted:'bad'},{...late,posted:'2026-12-21T00:00Z'}],now),{})
})
test('the repeated 1 AM hour at the end of daylight saving uses actual elapsed time',()=>{
 const first={id:nov14.id,posted:'2026-11-01T01:59:00-07:00'}
 const second={id:late.id,posted:'2026-11-01T01:01:00-08:00'}
 assert.deepEqual(firstWeatherVideos({},[second,first],now),{'2026-11-01':first})
})
test('history links only to same-day videos while the recent view can use yesterday',()=>{
 const days={'2026-11-14':nov14,'2026-11-10':late.id}
 const link=(date,archive)=>weatherWatchSource(days,date,archive)
 assert.equal(link('2026-11-14',true).url,'https://www.youtube.com/watch?v=7qs-u9hC6Co')
 assert.equal(link('2026-11-10',true).url,'https://www.youtube.com/watch?v='+late.id)
 assert.match(link('2026-11-15',true).label,/Search California Weather Watch/)
 assert.match(link('2026-11-15',false).label,/previous day/)
})

test('concurrent updates keep the earlier video regardless of which job publishes first',async()=>{
 const {combine}=await import('../scripts/reconcile.mjs')
 const index=video=>({archive:{years:[],videos:{'2026-11-14':video}}})
 for(const [a,b] of [[late,nov14],[nov14,late]]){
  const combined=combine(index(a),index(b))
  assert.deepEqual(combined.archive.videos['2026-11-14'],nov14)
 }
})

test('video imports require the requested video and channel, and handle date-only pages',async()=>{
 const {publication}=await import('../scripts/videos.mjs')
 const owner='"videoOwnerRenderer":{"browseId":"UCxP03_yX4c3bls54jfCz-_w"}'
 const html='"videoId":"'+nov14.id+'","dateText":{"simpleText":"Nov 14, 2026"},'+owner
 assert.deepEqual(publication(html,nov14.id),{id:nov14.id,date:'2026-11-14'})
 assert.deepEqual(publication(html+',"publishDate":"'+nov14.posted+'"',nov14.id),nov14)
 assert.equal(publication(html,late.id),undefined)
 assert.equal(publication(html.replace(owner,''),nov14.id),undefined)
})
