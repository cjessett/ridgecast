// Local only. Compare identical WeatherNext inputs with two depth assumptions.
import {readFileSync} from 'node:fs'
import {thermalTop,SITES} from '../src/weather.js'
import {usableLift} from '../automation/soaring/derived.js'
const feet=SITES.sb.lift.feet
const F=k=>Number.isFinite(k)?(k-273.15)*1.8+32:null
const rows=JSON.parse(readFileSync(0,'utf8'))
console.log(JSON.stringify(rows.map(({temp,dew,solar,profile,depth})=>{
 const cap=thermalTop(feet*.3048,F(temp),F(dew),profile.map(([z,t])=>[z,F(t)]))
 const current=usableLift(feet,cap,temp,solar)
 // Test an alternative depth rather than averaging incompatible heights.
 const candidate=usableLift(feet,feet+(depth+2)/.3048,temp,solar)
 return {hrrrDepth:depth,wnTop:current.tol,hybridTop:candidate.tol,
  wnStrength:current.strength,hybridStrength:candidate.strength}
})))
