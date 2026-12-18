import test from 'node:test'
import assert from 'node:assert/strict'
import {backfill} from '../scripts/backfill.mjs'
import {combine} from '../scripts/reconcile.mjs'

const index=()=>({days:{},archive:{years:['2023'],first:'2023-10-01',next:'2023-09-30'}})
test('continuous backfill publishes each checkpoint and stops when complete',async()=>{
 const db=index(),events=[]
 await backfill({state:()=>db,collect(){
  events.push('fetch')
  if(events.length===1)db.archive.next='2023-06-30'
  else db.archive.complete=true
 },publish(){events.push('push')}})
 assert.deepEqual(events,['fetch','push','fetch','push'])
})
test('cooldowns are published before stopping and prevent additional requests',async()=>{
 const db=index()
 let requests=0,published=0
 const run=()=>backfill({state:()=>db,collect(){requests++;db.retryAfter=Date.now()+60000},publish(){published++}})
 await assert.rejects(run(),/paused/)
 await assert.rejects(run(),/paused/)
 assert.deepEqual([requests,published],[1,1])
})
test('a stalled import fails instead of spinning',async()=>{
 const db=index()
 await assert.rejects(backfill({state:()=>db,collect(){},publish(){}}),/no progress/)
})
test('concurrent publication keeps recent flights, older dates and rate limits',()=>{
 const live=index(),archive=index(),written={}
 live.days.today={flights:['new']}
 live.archive.years.push('2024')
 live.archive.videos={today:'vid'}
 archive.archive.years.unshift('2022')
 archive.retryAfter=Date.now()+60000
 archive.archive.next='2022-11-30'
 const result=combine(live,archive,y=>({[y+'-12-01']:1}),y=>({[y+'-12-02']:2}),(y,s)=>written[y]=JSON.parse(s))
 assert.equal(result.archive.first,'2022-12-02')
 assert.deepEqual(written['2023'],{'2023-12-01':1,'2023-12-02':2})
 assert.deepEqual(result.days,live.days)
 assert.equal(result.archive.next,'2022-11-30')
 assert.equal(result.archive.videos.today,'vid')
 assert.equal(result.status,'unavailable')
 assert.equal(result.retryAfter,archive.retryAfter)
})