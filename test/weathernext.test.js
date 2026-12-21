import test from 'node:test'
import assert from 'node:assert/strict'
import {forecastMetrics, weatherNext, SITES} from '../src/weather.js'

const now=Date.parse('2026-12-20T16:00Z')
const init='2026-12-20T06:00Z'
const base={time:'2026-12-20T17:00Z',speed:4,direction:360,temp:293.15,townTemp:298.15}
const file=(row=base,mode='surface')=>({format:'ridgecast-wn3-v1',init,mode,sites:{sb:[row],ojai:[row],pine:[row]}})

test('surface forecast contributes once per available metric, with calm distinct from north',()=>{
 const row=weatherNext(file(),'sb',now).rows[0]
 assert.equal(row.time,'2026-12-20T09:00')
 assert.equal(row.temp,68)
 assert.equal(row.townTemp,77)
 assert.deepEqual(row.winds,[[4*2.236936292,360],null,null])
 assert.equal(row.gust,null)
 assert.equal(row.top,null)
 const model={winds:[[5,20],[7,180]],temp:64,townTemp:75,gust:14,top:5000}
 const m=forecastMetrics([row,model],0,3997)
 assert.deepEqual(m.counts,{speed:2,direction:2,temp:2,townTemp:2,gust:1,top:1})
 assert.equal(m.direction,10)
 assert.equal(m.temp,66)
 assert.equal(forecastMetrics([row,model],1,3997).speed,7)
 assert.equal(weatherNext(file({...base,direction:0}),'sb',now).rows[0].winds[0][1],null)
})

test('profile winds use the right column and MSL heights for all three launches',()=>{
 const profile=[[600,3,0,291],[1500,3,0,289],[3000,3,0,280],[5500,3,0,270]]
 const low=profile.map(([z,,,t])=>[z,0,-6,t])
 const data=file({...base,dew:280,profile,low},'profiles')
 for(const [id,site] of Object.entries(SITES)){
  const row=weatherNext(data,id,now).rows[0]
  assert.equal(row.winds.length,site.levels.length+1)
  site.levels.forEach((ft,i)=>{
   const [speed,dir]=row.winds[i+1]
   assert.equal(dir,ft<site.feet?0:270)
   assert.ok(Math.abs(speed-(ft<site.feet?6:3)*2.236936292)<1e-6)
  })
  assert.ok(Number.isFinite(row.top))
 }
 assert.ok(weatherNext(data,'sb',now).rows[0].top>3997)
 const noLow=file({...base,profile},'profiles')
 assert.equal(weatherNext(noLow,'sb',now).rows[0].winds[1],null)
})

test('rejects stale, future, duplicate and invalid files. Pacific hours follow DST',()=>{
 assert.throws(()=>weatherNext({},'sb',now))
 assert.throws(()=>weatherNext(file(),'sb',Date.parse(init)+86400000),/24 hours/)
 assert.throws(()=>weatherNext(file(),'sb',Date.parse(init)-1))
 assert.throws(()=>weatherNext(file({...base,time:'2026-12-20T19:00Z'}),'sb',now),/Unexpected/)
 const data=file()
 data.sites.sb.push(base)
 assert.throws(()=>weatherNext(data,'sb',now),/duplicate/)
 const summer={...file({...base,time:'2026-07-20T16:00Z'}),init:'2026-07-20T00:00Z'}
 assert.equal(weatherNext(summer,'sb',Date.parse('2026-07-20T11:00Z')).rows[0].time,'2026-07-20T09:00')
})
