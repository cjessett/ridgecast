import {setTimeout as delay} from 'node:timers/promises'
import {firstWeatherVideos} from '../src/weather.js'

const channel='UCxP03_yX4c3bls54jfCz-_w'
export function publication(html,id){
 if(!/^[\w-]{11}$/.test(id)||!html.includes('"videoId":"'+id+'"'))return
 const owner=html.indexOf('"videoOwnerRenderer":')
 if(owner<0||!html.slice(owner,owner+5000).includes('"browseId":"'+channel+'"'))return
 const posted=html.match(/"publishDate":"([^"]+)"/)?.[1]
 if(Number.isFinite(Date.parse(posted))&&/T.*(?:Z|[+-]\d\d:\d\d)$/.test(posted))return {id,posted}
 // Public descriptions can have just a calendar date. Never invent a time.
 const text=html.match(/"dateText":\{"simpleText":"(?:Streamed live on |Premiered )?([A-Z][a-z]{2} \d{1,2}, \d{4})"/)?.[1]
 if(text&&Number.isFinite(Date.parse(text+' UTC')))return {id,date:new Date(text+' UTC').toISOString().slice(0,10)}
}

// Optional one-time imports are ordered oldest first. Only public video IDs
// from the uploads playlist are queued. Regular updates use the Atom feed.
export async function fillVideoDates(archive,queue){
 if(!queue?.ids?.length)return
 const ids=[...queue.ids]
 archive.videoQueue={...queue,ids}
 if(Date.now()<queue.retryAfter)return
 try{
  for(let i=0;ids.length&&i<12;i++){
   const id=ids[0]
   if(!/^[\w-]{11}$/.test(id))throw Error('Invalid queued ID')
   if(i)await delay(1500)
   const response=await fetch('https://www.youtube.com/watch?v='+id,{
    headers:{'Accept-Language':'en-US'},signal:AbortSignal.timeout(9000)
   })
   if(!response.ok)throw Error('HTTP '+response.status)
   const video=publication(await response.text(),id)
   if(!video)throw Error('No verified publication date')
   if(video.posted)archive.videos=firstWeatherVideos(archive.videos,[video])
   else archive.videos[video.date]??={id}
   ids.shift()
   console.log('Weather Watch',id,video.posted||video.date)
  }
 }catch(e){
  console.warn('Paused video import:',e.message)
  archive.videoQueue.retryAfter=Date.now()+86400000
 }
 if(!ids.length)delete archive.videoQueue
}
