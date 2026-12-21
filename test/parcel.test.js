import test from 'node:test'
import assert from 'node:assert/strict'
import {parcelLift,parcelLevels,slopeSun,parcelRows} from '../src/parcel.js'
import {localLiftURL,terrain} from '../src/weather.js'
const input={feet:0,temp:293,dew:280,pressure:1000,solar:600}
const column=warm=>[100,300,400,500,800,1200,1600,2100,2500,3000].map(z=>
 ({z,p:1000*Math.exp(-z/8500),q:.006,u:z/100,v:0,t:293-.01*z+(z===400?warm:0)+(z>1200?6:0)}))
test('momentum crosses a thin warm layer and stops in a stronger inversion',()=>{
 const mild=parcelLift({...input,levels:column(2)})
 const strong=parcelLift({...input,levels:column(5)})
 assert.ok(mild.tol>4000&&strong.tol<1500&&strong.tol>0)
 assert.ok(mild.strength>strong.strength)
 assert.ok(mild.ccl>1500&&mild.tcon>293)
 assert.equal(mild.shear,10)
})
test('saturation caps usable lift and missing data differs from weak lift',()=>{
 const a={...input,levels:column(0)}
 assert.equal(parcelLift({...a,solar:0}).tol,0)
 assert.equal(parcelLift({...a,dew:293}).tol,0)
 assert.equal(parcelLift({...a,solar:null}).tol,null)
 assert.equal(parcelLift({...a,levels:column(0).slice(0,3)}).tol,null)
 assert.equal(parcelLift({...a,levels:parcelLevels([],null)}).tol,null)
 assert.deepEqual(parcelRows({},2900).rows,[])
})
test('south slope gains direct winter sun, no direct beam at night',()=>{
 const at=t=>slopeSun(500,400,t,34.48,-119.68,21,0)
 assert.ok(at('2026-12-06T20:00Z')>500)
 assert.equal(at('2026-12-06T07:00Z'),0)
 assert.equal(terrain('ej').latitude,34.49403)
 assert.equal(new URL(localLiftURL('front')).searchParams.get('elevation'),'617')
})
test('RRFS uses its own five-day request and the same terrain as HRRR',()=>{
 for(const site of ['sb','ojai','pine','ej','front','peak']){
  const h=new URL(localLiftURL(site,['surface_pressure'])).searchParams
  const r=new URL(localLiftURL(site,['surface_pressure'],'RRFS')).searchParams
  assert.equal(r.get('models'),'ncep_rrfs_conus')
  assert.equal(r.get('forecast_days'),'5')
  assert.equal(h.get('forecast_days'),'3')
  assert.equal(h.get('models'),'ncep_hrrr_conus')
  for(const field of ['latitude','longitude','tilt','azimuth','hourly','elevation'])assert.equal(h.get(field),r.get(field))
 }
})

test('global lift profiles request 15 days of model-specific slope radiation and sounding data',()=>{
 for(const [name,model] of Object.entries({ECMWF:'ecmwf_ifs025',GFS:'ncep_gfs_global'})){
  const q=new URL(localLiftURL('sb',['surface_pressure'],name)).searchParams
  assert.equal(q.get('models'),model)
  assert.equal(q.get('forecast_days'),'15')
  assert.match(q.get('hourly'),/global_tilted_irradiance/)
  assert.equal(q.get('elevation'),'884')
 }
})
