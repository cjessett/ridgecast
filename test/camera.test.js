import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const src=readFileSync('src/client.js','utf8')
const load=Function('cameraConsole','external','staticSite','dated',src.slice(src.indexOf('function loadCameraFrame'),src.indexOf('function cameraPanel'))+';return loadCameraFrame')('console',url=>url,true,ms=>'<time><span data-age="'+ms+'">now</span></time>')
const first={name:'TV Hill 1',url:'one'},second={name:'TV Hill 2',url:'two',at:42}
function setup(backup){
 const img={dataset:{}},photo={isConnected:true,querySelector:()=>img},status={},time={}
 load({querySelector:key=>key==='.photo'?photo:key==='small'?time:status},first,backup)
 return {img,photo,status,time}
}
test('retry primary, then clearly label the alternate camera',()=>{
 const {img,photo,status,time}=setup(second)
 img.onerror()
 assert.equal(img.src,'one')
 img.onerror()
 assert.match(status.innerHTML,/console.*Showing TV Hill 2/)
 assert.equal(time.innerHTML,'TV Hill 2 metadata <time><span data-age="42">now</span></time>')
 assert.equal(photo.href,'two')
 img.onload()
 assert.equal(img.dataset.cameraView,'TV Hill 2')
})
test('console remains accessible with no usable JPEG',()=>{
 for(const backup of [null,second]){
  const {img,photo}=setup(backup)
  for(let i=0;i<(backup?4:2);i++)img.onerror()
  assert.equal(photo.href,'console')
  assert.equal(img.onerror,null)
 }
})
