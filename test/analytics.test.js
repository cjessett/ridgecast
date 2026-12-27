import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const source=readFileSync(new URL('../src/analytics.js',import.meta.url),'utf8')

function fixture(navigator={},hostname='cjessett.github.io'){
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
 runInNewContext(source,{window,document,navigator,tab:'overview',
  location:{hostname,pathname:'/ridgecast/',origin:'https://'+hostname,search:'?site=ojai&private=1'},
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
 assert.equal(f.config.disable_persistence,true)
 assert.equal(f.config.autocapture,false)
 const heat=f.config.before_send({properties:{$heatmap_data:{'https://example.org/?private=1#live':[{x:1}]}}})
 assert.equal(JSON.stringify([f.events,heat]).includes('private'),false)
 assert.equal(Object.keys(heat.properties.$heatmap_data)[0],'https://cjessett.github.io/ridgecast/#live')
})
