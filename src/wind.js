export const extraTalkers={
 'AV377':[34.49450,-119.71267,'Summit AV377',3973],
 '784SE':[34.50062,-119.84216,'Los Padres',2636],
 '762SE':[34.51060,-119.87838,'Ellwood Ridge',2553],
 '895SE':[34.49747,-119.82062,'San Pedro Creek',2144],
 '422SE':[34.49604,-119.78945,'Painted Cave',2085],
 'SE422':[34.54395,-119.84160,'Paradise Rd',1054],
 '686SE':[34.45644,-119.66813,'N Coyote Rd',995],
 'SE244':[34.46434,-119.71270,'Mission Creek',980],
 'SE054':[34.47607,-119.79747,'San Marcos Rd',795],
 'SE505':[34.44555,-119.69512,'Mountain Dr',664],
 'SE686':[34.46965,-119.77397,'San Marcos Pass Rd',561],
 'SE504':[34.44908,-119.64988,'E Mountain Dr',549],
 '351SE':[34.46336,-119.74741,'Barger Canyon',491],
 'SE493':[34.44154,-119.67319,'Canon View',391],
 'SE499':[34.45496,-119.76119,'San Marcos Foothills',271],
}
export const foothillIds=new Set(['SE054','SE505','SE686','SE504','351SE','SE493','SE499'])
export function visibleWind(rows,showFoothills){
 return rows.filter(s=>showFoothills||!foothillIds.has(s.id))
}
export const iemURL='https://mesonet.agron.iastate.edu/api/1/currents.json?wfo=LOX&minutes=180'

export function iemReadings({data},site){
 const [lat,lon]=site.loc
 const mph=k=>Number.isFinite(k)&&k>=0?k*1.15077945:null
 const rows=[]
 for(const s of data){
  if(!Number.isFinite(s.lat)||!Number.isFinite(s.lon)||Math.hypot((s.lon-lon)*.83,s.lat-lat)>=.51||mph(s.sknt)==null)continue
  rows.push({id:s.network==='CA_ASOS'?'K'+s.station:s.station,name:s.name,lat:s.lat,lon:s.lon,temp:s.tmpf,
   speed:mph(s.sknt),deg:s.drct,gust:mph(s.gust),at:s.utc_valid,source:'Iowa Environmental Mesonet'})
 }
 return rows
}

// Keep a wind report intact. Temperature may come from another observation.
export function mergeStations(groups,now=Date.now()){
 const stations=new Map()
 const recent=t=>t<=now+600000&&t>now-10800000
 for(const group of groups)for(const s of group){
  if(!s.id)continue
  let row=stations.get(s.id)
  if(!row){
   row={id:s.id,name:s.name,lat:s.lat,lon:s.lon,source:'No current observation',at:null,speed:null,deg:null,gust:null,temp:null}
   stations.set(s.id,row)
  }
  if(s.lapse||s.spot){
   if(s.lapse)row.lapse=true
   if(s.spot){row.spot=s.spot;row.alias=s.alias}
   row.name=s.name;row.lat=s.lat;row.lon=s.lon
  }
  const at=Date.parse(s.at),tempAt=s.tempAt||s.at
  if(recent(at)&&Number.isFinite(s.speed)&&s.speed>=0&&(!row.at||at>Date.parse(row.at))){
   Object.assign(row,{at:s.at,speed:s.speed,deg:s.deg??null,gust:s.gust??null,source:s.source})
  }
  if(Number.isFinite(s.temp)&&recent(Date.parse(tempAt))&&(!row.tempAt||Date.parse(tempAt)>Date.parse(row.tempAt))){
   row.temp=s.temp;row.tempAt=tempAt
  }
 }
 return [...stations.values()].filter(s=>Number.isFinite(s.lat)&&Number.isFinite(s.lon)&&(s.at||s.spot||s.lapse||s.tempAt))
}