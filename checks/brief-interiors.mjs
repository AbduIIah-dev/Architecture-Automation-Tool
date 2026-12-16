import {chromium} from 'playwright'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const out=process.env.CEDAR_EVIDENCE||'checks/floor-briefs',m=JSON.parse(fs.readFileSync(out+'/project.json'))
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
for(const [prefix,url] of [['before',process.env.CEDAR_BEFORE_URL||'http://127.0.0.1:8101/'],['after','http://127.0.0.1:8001/']]){
 if(process.env.CEDAR_CAFE_ONLY&&prefix==='before')continue
 const p=await browser.newPage({viewport:{width:1240,height:840}})
 // Override only the camera on the last render call for a reproducible, matched eye-level comparison.
 await p.route('**/assets/world-*.js',async route=>{
   const response=await route.fetch(),js=await response.text(),matches=[...js.matchAll(/([\w$]+)\.render\(([\w$]+),([\w$]+)\)/g)],match=matches.at(-1)
   assert.ok(match);const cam=match[3],override='(window.comparePose&&('+cam+'.position.set(...window.comparePose.eye),'+cam+'.lookAt(...window.comparePose.target)),'+match[0]+')'
   await route.fulfill({response,body:js.slice(0,match.index)+override+js.slice(match.index+match[0].length)})
 })
 await p.goto(url);await p.locator('#open-library').click();await p.locator('#project-file').setInputFiles(out+'/project.json')
 await p.waitForFunction(()=>document.querySelector('#name').textContent.includes('evening'));await p.locator('[data-mode=walk]').click();await p.locator('#world canvas').waitFor();await p.locator('#eye').click()
 if(prefix==='after')await p.waitForFunction(()=>performance.getEntriesByType('resource').some(e=>e.name.endsWith('/models/lounge-sofa.glb')&&e.responseEnd>0))
 for(const [role,name] of [['reception','reception'],['classroom','classroom']]){
   if(process.env.CEDAR_CAFE_ONLY)continue
   const r=m.floors[0].items.find(o=>o.role===role),pose=role==='reception'?{eye:[r.x+3.2,1.60,r.z+r.d-.38],target:[r.x+3.3,.78,r.z+.7]}:{eye:[r.x+r.w*.59,1.60,r.z+7.75],target:[r.x+r.w*.49,1.04,r.z+.5]}
   await p.evaluate(pose=>window.comparePose=pose,pose);await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
   await p.locator('#world canvas').screenshot({path:out+'/'+prefix+'-'+name+'.png'});console.log(prefix,name,pose)
 }
 if(prefix==='after'){
   await p.locator('#levels button').nth(1).click()
   const r=m.floors[1].items.find(o=>o.role==='cafe')
   await p.evaluate(pose=>window.comparePose=pose,{eye:[r.x+r.w-.8,5.4,r.z+1.8],target:[r.x+2,4.75,r.z+7]})
   await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
   await p.locator('#world canvas').screenshot({path:out+'/cafe-seating.png'})
 }
 await p.close()
}
}finally{await browser.close()}
