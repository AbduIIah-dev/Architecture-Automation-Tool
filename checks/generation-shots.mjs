import {chromium} from 'playwright'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const [stage,file]=process.argv.slice(2),m=JSON.parse(fs.readFileSync(file))
const b=await chromium.launch({channel:'chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
 const p=await b.newPage({viewport:{width:1363,height:691},reducedMotion:'reduce'})
 const errors=[];p.on('pageerror',e=>errors.push(e.message))
 await p.addInitScript(model=>{
   window.__THREE_DEVTOOLS__=new EventTarget()
   window.__THREE_DEVTOOLS__.addEventListener('observe',e=>{if(e.detail.isScene)window.scene=e.detail})
   localStorage.setItem('cedar-sites-v3',JSON.stringify({active:'case',list:{case:model}}))
   sessionStorage.setItem('cedar-view-case',JSON.stringify({stage:6,level:1}))
 },m)
 await p.goto('http://127.0.0.1:8001/')
 const snap=async key=>{await p.waitForTimeout(350);await p.screenshot({path:'checks/generation-review/'+stage+'-'+key+'.png'})}
 if(stage==='after'){
   await p.click('#editor-steps [data-step="5"]')
   await p.check('#confirm-boundary')
   await p.click('#wizard-next')
   await p.waitForSelector('#design-choices, [data-retry]',{timeout:180000})
   assert.equal(await p.locator('#design-choices').count(),1)
   await p.click('#wizard-next')
   await p.waitForSelector('#wizard',{state:'hidden'})
   const project=await p.evaluate(()=>JSON.parse(localStorage.getItem('cedar-sites-v3')).list.case)
   const reference=JSON.parse(fs.readFileSync('checks/generation-review/Harbour-Cafe.json'))
   assert.deepEqual(project.core,m.core)
   assert.deepEqual(project.floors[1].outline,m.floors[1].outline)
   assert.deepEqual(project.floors[1].items.map(o=>[o.id,o.x,o.z]),reference.floors[1].items.map(o=>[o.id,o.x,o.z]))
   assert.deepEqual(project.floors[1].doorIssues,[])
   assert.deepEqual(project.floors[1].accessIssues,[])
   Object.assign(m,project)
   console.log('PASS saved revision regenerated in browser, exact geometry matches measured copy')
 }
 await p.click('#fit-building')
 console.log('viewport',await p.getAttribute('#drawing','viewBox'))
 await snap('cafe')
 await p.click('[data-mode=orbit]')
 await p.waitForSelector('#world canvas',{timeout:45000})
 await p.waitForTimeout(2200)
 await snap('orbit')
 if(stage==='after'){
   assert.ok(!await p.isVisible('#walkcontrols'))
   await p.click('#toggle-tools')
   await p.check('[data-layer=structure]')
   await p.keyboard.press('Escape')
   await p.waitForFunction(()=>{let beams=0;window.scene?.traverseVisible(o=>{if(o.userData?.beam&&o.material.transparent)beams++});return beams>0})
   await snap('structure-orbit')
   await p.click('[data-mode=walk]')
   await p.waitForSelector('#walkcontrols')
   assert.ok(await p.isVisible('#approach'))
   assert.ok(await p.isVisible('#camera-actions'))
   assert.equal(await p.evaluate(()=>{let n=0;window.scene?.traverseVisible(o=>{if(o.userData?.beam)n++});return n}),0)
   await p.selectOption('#jump-room',m.floors[1].items.find(o=>o.role==='seating').id)
   await p.click('#jump')
   await p.click('#eye')
   await snap('walk')
 }
 await p.click('[data-mode=plan]')
 await p.click('#guide-next')
 await snap('structure')
 if(stage!=='before'){
   await p.click('[data-report="expert"]')
   await snap('expert')
 }
 await p.click('#editor-steps [data-step="5"]')
 await snap('site')
 for(const width of [390,320]){
  await p.setViewportSize({width,height:775})
  await snap('site-'+width)
  if(stage!=='before')assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.querySelector('#brief-form').scrollWidth<=innerWidth))
 }
 if(stage==='after'){
   const end=await p.locator('#wizard-next').boundingBox()
   assert.ok(end.y+end.height<=775)
 }
 assert.deepEqual(errors,[])
 console.log('PASS 2D, orbit, walk, Structure, 320 and 390 Site')
}finally{await b.close()}
