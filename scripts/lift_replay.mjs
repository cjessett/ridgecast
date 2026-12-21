// Local only. Compare identical WeatherNext inputs with two depth assumptions.
import {readFileSync} from 'node:fs'
import {parcelLift,parcelLevels,slopeSun} from '../src/parcel.js'
import {terrain,thermalTop,SITES} from '../src/weather.js'
import {usableLift} from '../automation/soaring/derived.js'
const feet=SITES.sb.lift.feet
const F=k=>Number.isFinite(k)?(k-273.15)*1.8+32:null
const rows=JSON.parse(readFileSync(0,'utf8'))
console.log(JSON.stringify(rows.map(({temp,dew,solar,profile,depth,time,direct,humidity})=>{
 const cap=thermalTop(feet*.3048,F(temp),F(dew),profile.map(([z,t])=>[z,F(t)]))
 const current=usableLift(feet,cap,temp,solar)
 // Test an alternative depth rather than averaging incompatible heights.
 const candidate=usableLift(feet,feet+(depth+2)/.3048,temp,solar)
 const {latitude,longitude,tilt,azimuth}=terrain('sb')
 const adjusted=slopeSun(solar,direct,time,latitude,longitude,tilt,azimuth)
 const levels=parcelLevels(profile.map(([z,t])=>[z,null,null,t]),humidity)
 const parcel=parcelLift({feet,temp,dew,solar:adjusted??solar,levels})
 return {parcelTop:parcel.tol,parcelStrength:parcel.strength,hrrrDepth:depth,wnTop:current.tol,hybridTop:candidate.tol,
  wnStrength:current.strength,hybridStrength:candidate.strength}
})))
