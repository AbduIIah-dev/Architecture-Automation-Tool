import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {objectBounds,wallPieces,positionFree} from '../src/design.js'

const out=process.env.CEDAR_EVIDENCE||'checks/spatial-review',project=JSON.parse(fs.readFileSync(out+'/project.json'))
const sofa=project.floors[0].items.find(o=>o.asset==='lounge-sofa'),bounds=objectBounds(sofa)
assert.equal(positionFree(project,0,[sofa.x+sofa.w/2,sofa.z+sofa.d/2],wallPieces(project,0)),false)
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const result={}
try{
  for(const blocked of [false,true]){
    const p=await browser.newPage({viewport:{width:840,height:620}}),errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    await p.addInitScript(()=>{window.__THREE_DEVTOOLS__=new EventTarget();window.__THREE_DEVTOOLS__.addEventListener('observe',e=>{if(e.detail.isScene)window.cedarScene=e.detail})})
    let requested=false
    if(blocked)await p.route('**/models/lounge-sofa.glb',route=>{requested=true;return route.abort()})
    await p.goto('http://127.0.0.1:8001/');await p.locator('#open-library').click();await p.locator('#project-file').setInputFiles(out+'/project.json')
    await p.waitForFunction(()=>document.querySelector('#name').textContent.includes('evening'));await p.locator('[data-mode=walk]').click()
    await p.waitForFunction(blocked=>{let found=false;window.cedarScene?.traverse(o=>{if(o.userData.detailedSofa&&o.children.length&&(blocked||o.userData.asset))found=true});return found},blocked)
    const box=await p.evaluate(()=>{
      let group;window.cedarScene.traverse(o=>{if(o.userData.detailedSofa)group=o})
      group.updateWorldMatrix(true,true)
      let box;group.traverse(o=>{if(o.isMesh){o.geometry.computeBoundingBox();const b=o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);box=box?box.union(b):b}})
      return {x:box.min.x,z:box.min.z,w:box.max.x-box.min.x,d:box.max.z-box.min.z,h:box.max.y-box.min.y,asset:group.userData.asset||'local furniture'}
    })
    if(!blocked){for(const key of ['x','z','w','d'])assert.ok(Math.abs(box[key]-bounds[key])<.002);assert.ok(Math.abs(box.h-.788)<.01)}
    else{assert.ok(requested);assert.equal(box.asset,'local furniture');assert.ok(box.w>1.5&&box.h>.65)}
    assert.deepEqual(errors,[]);result[blocked?'offlineFallback':'loaded']=box;await p.close()
  }
  fs.writeFileSync(out+'/asset-check.json',JSON.stringify({...result,sofaCollision:'blocked',metres:true},null,2))
}finally{await browser.close()}
