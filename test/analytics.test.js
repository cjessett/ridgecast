import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const source=readFileSync(new URL('../src/analytics.js',import.meta.url),'utf8')

function fixture(navigator={},hostname='cjessett.github.io',extra='',storage=new Map()){
 const events=[],scripts=[],handlers={}
 let time=0,config
 const window={addEventListener(){}}
 window.posthog={
  init(_,options){config=options},
  capture(event,props){events.push(config.before_send({event,properties:{...props,$session_entry_url:'?private=1'}}))}
 }
 const document={currentScript:{dataset:{region:'us',token:'test'}},referrer:'',
  createElement:()=>({}),head:{append(s){scripts.push(s);s.onload()}},
  querySelector:()=>({querySelectorAll:()=>[]}),addEventListener(k,f){handlers[k]=f}}
 runInNewContext(source,{localStorage:{setItem:(k,v)=>storage.set(k,v),getItem:k=>storage.get(k),removeItem:k=>storage.delete(k)},
  history:{replaceState:(_,unused,path)=>window.cleaned=path},window,document,navigator,tab:'overview',
  location:{hostname,pathname:'/ridgecast/',origin:'https://'+hostname,hash:'#live',search:'?site=ojai&private=1'+extra},
  performance:{now:()=>time},URLSearchParams,queueMicrotask, setInterval(){},
  MutationObserver:class{observe(){}}, IntersectionObserver:class{disconnect(){}}})
 return {window,events,scripts,config,handlers,advance(ms){time+=ms}}
}

test('local development and browser privacy signals prevent SDK loading',()=>{
 for(const f of [fixture({},'localhost'),fixture({globalPrivacyControl:true}),fixture({doNotTrack:'1'})])
  assert.equal(f.scripts.length,0)
})

test('redraws are not tab changes, idle time is capped and query strings are removed',()=>{
 const f=fixture()
 f.advance(60000)
 f.window.ridgeMetrics.route('overview')
 f.window.ridgeMetrics.route('forecast')
 assert.deepEqual(f.events.map(e=>e.event),['$pageview','engaged_time','$pageview'])
 assert.equal(f.events[1].properties.seconds,30)
 assert.equal(f.events[2].properties.previous,'overview')
 assert.equal(f.events[2].properties.site,'ojai')
 assert.equal(f.config.disable_session_recording,true)
 assert.equal(f.config.disable_persistence,false)
 assert.equal(f.config.persistence,'localStorage+cookie')
 assert.equal(f.config.cross_subdomain_cookie,false)
 assert.equal(f.config.person_profiles,'identified_only')
 assert.equal(f.config.autocapture,false)
 const heat=f.config.before_send({properties:{$heatmap_data:{'https://example.org/?private=1#live':[{x:1}]}}})
 assert.equal(JSON.stringify([f.events,heat]).includes('private'),false)
 assert.equal(Object.keys(heat.properties.$heatmap_data)[0],'https://cjessett.github.io/ridgecast/#live')
})

test('retired link cannot create a tag and existing tags remain reversible',()=>{
 const store=new Map()
 const load=(query='')=>fixture({},undefined,query,store)
 const first=load('&internal=true')
 assert.equal(first.window.cleaned,'/ridgecast/?site=ojai&private=1#live')
 assert.equal('internal_user' in first.events[0].properties,false)
 assert.equal(store.size,0)
 store.set('ridgecast.internal','1')
 const second=load()
 assert.equal(second.events[0].properties.internal_user,true)
 assert.equal(second.config.before_send({properties:{}}).properties.internal_user,true)
 assert.equal('internal_user' in fixture().events[0].properties,false)
 assert.equal('internal_user' in load('&internal=false').events[0].properties,false)
 assert.equal('internal_user' in load().events[0].properties,false)
})
