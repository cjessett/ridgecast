// Loaded only on the configured Pages site. Do not persist visitor identity across page loads.
;(() => {
 const {token,region}=document.currentScript.dataset
 if(location.hostname!=='cjessett.github.io'||!location.pathname.startsWith('/ridgecast/')||
    navigator.globalPrivacyControl||navigator.doNotTrack==='1')return
 const flag='ridgecast.internal'
 const params=new URLSearchParams(location.search)
 const value=params.get('internal')
 if(value==='true'||value==='false'){
  try{
   if(value==='true')localStorage.setItem(flag,'1')
   else localStorage.removeItem(flag)
  }catch{}
  // Keep the marker out of copied links without losing date, site or active tab.
  params.delete('internal')
  history.replaceState(history.state,'',location.pathname+(params.size?'?'+params:'')+location.hash)
 }
 start()
 function start(){
  if(window.ridgeMetrics)return
  const script=document.createElement('script')
  script.src='https://'+region+'-assets.i.posthog.com/static/array.js'
  script.referrerPolicy='no-referrer'
  script.onload=()=>{
   const ph=window.posthog
   if(!ph?.init)return
   const root=location.origin+location.pathname
   function sanitize(event){
    const p=event.properties
    for(const k of Object.keys(p)){
     if(k.includes('url')||k.startsWith('$session_entry')||k.includes('referrer')||k.includes('initial_')||k.startsWith('utm_')||k==='$set'||k==='$set_once')delete p[k]
    }
    // Omit the property on public events so historical traffic matches "is not set".
    try{if(localStorage.getItem(flag)==='1')p.internal_user=true}catch{}
    p.$geoip_disable=true
    p.$current_url=root+'#'+(p.tab||current)
    p.$pathname=location.pathname
    if(p.$heatmap_data){
     const clean={}
     for(const [url,points] of Object.entries(p.$heatmap_data)){
      const hash=url.split('#')[1]
      const id=['overview','live','forecast','flights','hourly'].includes(hash)?hash:current
      const path=root+'#'+id
      clean[path]=(clean[path]||[]).concat(points)
     }
     p.$heatmap_data=clean
    }
    return event
   }
   ph.init(token,{api_host:'https://'+region+'.i.posthog.com',persistence:'memory',disable_persistence:true,
    autocapture:false,capture_pageview:false,capture_pageleave:false,disable_session_recording:true,
    capture_heatmaps:true,person_profiles:'never',disable_surveys:true,disable_external_dependency_loading:true,
    advanced_disable_flags:true,save_referrer:false,save_campaign_params:false,before_send:sanitize})
   ready=true
   for(const [name,props] of queue)send(name,props)
   queue.length=0
  }
  let visit=0
  let current='',ready=false,queue=[],seen=new Set(),last=performance.now(),active=document.hidden?-Infinity:last
  const seconds=new Map(),visible=new Set()
  const site=['ojai','pine'].includes(new URLSearchParams(location.search).get('site'))?new URLSearchParams(location.search).get('site'):'sb'
  const ref=document.referrer?new URL(document.referrer).hostname:'direct'
  function send(name,props={}){
   if(!current)return
   const data={site,tab:current,tab_visit:visit,...props}
   if(!ready){if(queue.length<100)queue.push([name,data]);return}
   try{window.posthog.capture(name,data)}catch{}
  }
  function tick(){
   const now=performance.now()
   const elapsed=Math.max(0,Math.min(active+30000,now)-last)
   last=now
   if(!current||!elapsed)return
   for(const part of new Set(['tab',...visible])){
    seconds.set(part,(seconds.get(part)||0)+elapsed/1000)
   }
  }
  function flush(){
   tick()
   for(const [section,duration] of seconds)if(duration>=1)send('engaged_time',{section,seconds:Math.round(duration)})
   seconds.clear()
  }
  function once(name,props){
   const id=name+JSON.stringify(props)
   if(!seen.has(id)){seen.add(id);send(name,props)}
  }
  const sections={weekDays:'week',report:'discussion',video:'video',hours:'hourly',forecastDays:'models',
   map:'map',cameras:'cameras',heatmap:'flight_heatmap',historyResults:'history',xcDays:'xc_potential'}
  const watched=new Set()
  function updateVisible(){
   visible.clear()
   for(const el of watched)if(el.isConnected&&sections[el.id])visible.add(sections[el.id])
  }
  const observer=new IntersectionObserver(entries=>{
   tick()
   for(const {target:el,isIntersecting,intersectionRect:r} of entries){
    if(!el.isConnected||!isIntersecting||!r.width||!r.height){watched.delete(el);continue}
    watched.add(el)
    if(document.hidden)continue
    if(sections[el.id])once('section_view',{section:sections[el.id]})
    if(el.dataset.lead)once('forecast_day_view',{lead:Number(el.dataset.lead)})
    if(el.dataset.xcLead)once('xc_day_view',{lead:Number(el.dataset.xcLead),rating:el.textContent.trim()})
    if(el.dataset.cameraView)once('camera_view',{camera:el.dataset.cameraView})
   }
   updateVisible()
  },{threshold:[0,0.1]})
  const selector=[...Object.keys(sections).map(id=>'#'+id),'[data-lead]','[data-xc-lead]','[data-camera-view]'].join(',')
  const view=document.querySelector('#view')
  function scan(){
   tick()
   for(const el of watched)if(!el.isConnected)watched.delete(el)
   updateVisible()
   view.querySelectorAll(selector).forEach(el=>observer.observe(el))
  }
  new MutationObserver(scan).observe(view,{childList:true,subtree:true,attributes:true,attributeFilter:['data-camera-view']})
  function route(tab){
   if(tab===current)return
   flush()
   observer.disconnect()
   watched.clear();visible.clear();seen.clear()
   const previous=current||'entry'
   current=tab
   visit++
   send('$pageview',{previous,source:previous==='entry'?ref:'internal'})
   // The client replaces the old tab synchronously.
   queueMicrotask(scan)
  }
  const enter=()=>{if(!document.hidden){tick();active=last}}
  for(const event of ['pointerdown','keydown','scroll','wheel','touchstart','pointermove']){
   document.addEventListener(event,enter,{passive:true,capture:true})
  }
  function pause(){flush();active=-Infinity}
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();else{active=last=performance.now();observer.disconnect();scan()}})
  window.addEventListener('pagehide',pause)
  window.addEventListener('pageshow',()=>{active=last=performance.now()})
  setInterval(flush,60000)
  document.addEventListener('click',e=>{
   const link=e.target.closest('a[href]')
   if(link?.closest('#choices'))send('site_select',{destination:new URL(link.href).searchParams.get('site')})
   if(link&&link.protocol==='https:'&&(link.origin!==location.origin||link.pathname!==location.pathname))
    send('external_link',{destination:link.pathname.startsWith('/historic-weather/')?'historic-weather':link.hostname})
   const summary=e.target.closest('details.flight-group:not([open]) summary')
   if(summary)send('flight_date',{date:summary.parentElement.dataset.date,via:'list'})
   const b=e.target.closest('button')
   if(!b)return
   const d=b.dataset
   if(d.model)send('model_select',{model:d.model})
   if(d.day||d.detail)send('day_select',{lead:Number(d.day||d.detail)})
   if(d.hours)send('hourly_range',{range:d.hours})
   if(d.section)send('discussion_select',{topic:b.textContent.trim()})
   if(d.heatDay||d.flightday)send('flight_date',{date:d.heatDay||d.flightday,via:d.heatDay?'heatmap':'daily'})
   if(d.period)send('flight_period',{period:d.period})
   if(d.shareDay)send('flight_share_click')
   if(d.monthStep)send('heatmap_month')
   if(d.step)send('forecast_scroll',{direction:Number(d.step)})
   if(d.video)send('video_play')
   if(b.getAttribute('popovertarget')==='xc-help'&&b.getAttribute('popovertargetaction')!=='hide')send('xc_help')
   if(b.id==='refresh'||d.action==='refresh')send('manual_refresh')
   if(['units','about'].includes(b.id))send(b.id+'_click')
  },true)
  document.addEventListener('change',({target:t})=>{
   if(t.id==='altitude')send('altitude_select',{altitude:t.selectedOptions[0].textContent})
   if(t.id==='hour')send('wind_hour',{hour:Number(t.value)})
   if(['showWind','showCams','showFoothills'].includes(t.id))send('map_layer',{layer:t.id,enabled:t.checked})
   if(['launchFilter','heatMetric','heatMonth'].includes(t.id))send('flight_filter',{filter:t.id,choice:t.value})
  },true)
  window.ridgeMetrics={send,route}
  if(typeof tab==='string'&&tab)route(tab)
  document.head.append(script)
 }
})()
