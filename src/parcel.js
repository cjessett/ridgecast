// Experimental unsaturated plume. SI inputs except pressure (hPa) and source
// elevation (ft MSL). Avoid exposing raw WeatherNext fields to the client.
const parcelEs=t=>6.112*Math.exp(17.67*(t-273.15)/(t-29.65))
const parcelQ=(e,p)=>.622*e/(p-.378*e)
const parcelVapor=(q,p)=>q*p/(.622+.378*q)
const parcelTheta=(t,p)=>t*(1000/p)**.2854

export function parcelLift({feet,temp,dew,solar,pressure,levels,depth=null}){
 const z0=feet*.3048+2
 const p0=pressure??1013.25*(1-2.25577e-5*z0)**5.25588
 const missing={tol:null,strength:null}
 if(![feet,temp,dew,solar,p0].every(Number.isFinite)||temp<215||temp>335||
    dew<180||dew>temp+1||solar<0||solar>1600||p0<500||p0>1100||!Array.isArray(levels))return missing
 const q0=parcelQ(parcelEs(Math.min(temp,dew)),p0)
 const col=levels.filter(({z,t,q,p})=>[z,t,q,p].every(Number.isFinite)&&z>z0+10&&z<9000&&
  t>175&&t<340&&p<p0&&p>250&&q>=0&&q<.05).sort((a,b)=>a.z-b.z)
 if(col.length<2||col[0].z-z0>1600||col.some((l,i)=>i&&(l.z<=col[i-1].z||l.p>=col[i-1].p||l.z-col[i-1].z>2100)))return missing
 const base={z:z0,t:temp,p:p0,q:q0}
 // Find the environmental intersection with the surface mixing ratio line.
 // CCL/Tcon diagnose possible cumulus. Actual parcel saturation ends dry lift.
 let ccl=null,tcon=null,shear=null,prev=base
 for(const l of col){
  const a=parcelEs(prev.t)-parcelVapor(q0,prev.p),b=parcelEs(l.t)-parcelVapor(q0,l.p)
  if(ccl===null&&a>=0&&b<=0){
   const f=a===b?0:a/(a-b)
   ccl=prev.z+f*(l.z-prev.z)
   tcon=(prev.t+f*(l.t-prev.t))*(p0/(prev.p*(l.p/prev.p)**f))**.2854
  }
  prev=l
 }
 const winds=col.filter(l=>l.z<=z0+2000&&[l.u,l.v].every(Number.isFinite))
 if(winds.length>1){
  const a=winds[0],b=winds.at(-1)
  shear=Math.hypot(b.u-a.u,b.v-a.v)*1000/(b.z-a.z)
 }
 const diag={ccl,tcon,shear}
 if(solar===0||dew>=temp)return {...diag,tol:0,strength:0}
 // Bulk heat transport H = rho cp a w* deltaT. Source area fraction,
 // entrainment and drag are hypotheses to test, not fitted constants.
 const flux=.25*solar/(p0*100/(287.05*temp)*1004)
 const scale=Math.cbrt(9.81*flux*Math.max(50,depth??1000)/temp)
 const excess=Math.min(3,flux/(.1*Math.max(.25,scale)))
 let theta=parcelTheta(temp+excess,p0),q=q0,energy=0,peakSpeed=0,top=null
 const finish=()=>({...diag,tol:top===null?0:Math.round(top/30.48)*100,strength:Math.round(peakSpeed*10)/10})
 prev=base
 for(const l of col){
  const steps=Math.ceil((l.z-prev.z)/10),dz=(l.z-prev.z)/steps
  for(let i=0;i<steps;i++){
   const f=(i+.5)/steps,z=prev.z+i*dz
   const p=prev.p*(l.p/prev.p)**f
   const envT=prev.t+f*(l.t-prev.t),envQ=prev.q+f*(l.q-prev.q)
   // Mixing with free air accelerates near the diagnosed boundary.
   // A soft transition lets energetic thermals overshoot shallow caps.
   const edge=Number.isFinite(depth)?Math.min(1,Math.max(0,(z-z0-.8*depth)/200)):0
   const mix=1-Math.exp(-(.0008+.004*edge)*dz)
   theta+=mix*(parcelTheta(envT,p)-theta)
   q+=mix*(envQ-q)
   const t=theta*(p/1000)**.2854
   if(parcelVapor(q,p)>=parcelEs(t))return finish()
   const envTv=envT*(1+.608*envQ)
   const buoyancy=9.81*(t*(1+.608*q)/envTv-1)
   // Integrate specific kinetic energy. Negative buoyancy consumes
   // momentum. Never restart a stopped plume in an elevated layer.
   const next=energy+dz*(buoyancy-(.003+.008*edge)*energy)
   const speed=Math.sqrt(2*Math.max(0,next))
   peakSpeed=Math.max(speed,peakSpeed)
   if(speed>1.2)top=z+dz
   else if(top!==null){
    top=z+dz*(energy-.72)/(energy-next)
    return finish()
   }
   if(next<=0)return finish()
   energy=next
  }
  prev=l
 }
 // No observed upper crossing in this profile.
 return {...diag,...missing}
}

export function parcelLevels(profile,humidity){
 if(!Array.isArray(profile)||!Array.isArray(humidity))return []
 return profile.flatMap((r,i)=>Array.isArray(r)&&Array.isArray(humidity[i])?
  [{z:r[0],t:r[3],u:r[1],v:r[2],p:humidity[i][0],q:humidity[i][1]}]:[])
}

export const parcelPressures=[925,900,875,850,825,800,775,750,725,700,650,600,550,500]
export function parcelHourly(h,i,feet){
 const get=k=>h[k]?.[i]
 const kelvin=k=>Number.isFinite(get(k))?get(k)+273.15:null
 const levels=parcelPressures.map(p=>{
  const key=k=>k+'_'+p+'hPa',t=kelvin(key('temperature')),rh=get(key('relative_humidity'))
  const speed=get(key('wind_speed')),angle=get(key('wind_direction'))
  const wind=Number.isFinite(speed)&&Number.isFinite(angle)
  return {p,t,z:get(key('geopotential_height')),
   q:Number.isFinite(rh)&&rh>=0&&rh<=105&&t?parcelQ(rh*.01*parcelEs(t),p):null,
   u:wind?-speed*Math.sin(angle*Math.PI/180):null,v:wind?-speed*Math.cos(angle*Math.PI/180):null}
 })
 return parcelLift({feet,temp:kelvin('temperature_2m'),dew:kelvin('dew_point_2m'),levels,
  solar:get('global_tilted_irradiance'),pressure:get('surface_pressure'),depth:get('boundary_layer_height')})
}

// Direct horizontal irradiance projected on local terrain at mid-hour,
// plus isotropic diffuse sky. Positive aspect is west of south.
export function slopeSun(ghi,direct,time,lat,lon,tilt,aspect){
 if(![ghi,direct,lat,lon,tilt,aspect].every(Number.isFinite)||ghi<0||direct<0)return null
 const d=new Date(Date.parse(time)-1800000)
 if(!Number.isFinite(+d))return null
 const rad=Math.PI/180,day=(d-Date.UTC(d.getUTCFullYear(),0,0))/86400000
 const b=(day-81)*2*Math.PI/365,dec=23.45*rad*Math.sin(b)
 const minutes=9.87*Math.sin(2*b)-7.53*Math.cos(b)-1.5*Math.sin(b)
 const ha=(15*(d.getUTCHours()+d.getUTCMinutes()/60-12)+lon+minutes/4)*rad
 const up=Math.sin(lat*rad)*Math.sin(dec)+Math.cos(lat*rad)*Math.cos(dec)*Math.cos(ha)
 if(up<=0)return 0
 const south=Math.sin(lat*rad)*Math.cos(dec)*Math.cos(ha)-Math.cos(lat*rad)*Math.sin(dec)
 const west=Math.cos(dec)*Math.sin(ha)
 const normal=up*Math.cos(tilt*rad)+(south*Math.cos(aspect*rad)+west*Math.sin(aspect*rad))*Math.sin(tilt*rad)
 const beam=Math.min(ghi,direct)
 return Math.min(beam/up,1361)*Math.max(0,normal)+(ghi-beam)*(1+Math.cos(tilt*rad))/2
}

export const parcelFields=['surface_pressure',...parcelPressures.flatMap(p=>
 ['temperature','relative_humidity','geopotential_height','wind_speed','wind_direction'].map(k=>k+'_'+p+'hPa'))]
export function parcelRows(data,feet){
 const h=data?.hourly
 if(!Array.isArray(h?.time))return {rows:[]}
 return {rows:h.time.flatMap((time,i)=>{
  if(!/T(09|12|15):00$/.test(time))return []
  const r=parcelHourly(h,i,feet)
  return r.tol===null?[]:[{time,...r}]
 })}
}
