// One-time import from the old Pages cache. Only publish the same dated JSON as before.
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
const read=path=>JSON.parse(readFileSync(path,'utf8'))
const save=(name,value)=>writeFileSync('public/data/'+name+'.json',JSON.stringify(value))
if(existsSync('.flights/history.json')&&existsSync('.flights/week.json')){
 const history=read('.flights/history.json'),week=read('.flights/week.json')
 if(history.version!==3||!week.archive?.years?.length)throw Error('Missing verified history')
 for(const year of week.archive.years){
  if(!/^\d{4}$/.test(year))throw Error('Invalid year')
  save('history-'+year,Object.fromEntries(Object.entries(history.days).filter(([date])=>date.startsWith(year+'-'))))
 }
 save('flights',week)
}else{
 const get=async name=>{
  const res=await fetch('https://cjessett.github.io/ridgecast/data/'+name+'.json',{signal:AbortSignal.timeout(20000)})
  if(!res.ok)throw Error('Missing Pages backup')
  return res.json()
 }
 const week=await get('flights')
 for(const year of week.archive.years){
  if(!/^\d{4}$/.test(year))throw Error('Invalid year')
  save('history-'+year,await get('history-'+year))
 }
 save('flights',week)
}