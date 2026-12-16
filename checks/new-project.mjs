import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {createSite} from '../src/site.js'
import {legacyProject} from '../src/design.js'

const browser=await chromium.launch({channel:'chrome'})
const url=process.env.CEDAR_URL||'http://127.0.0.1:8001/'
const saved=legacyProject(createSite({name:'Saved shop',use:'Retail',width:24,depth:18,shape:'rect',road:'North',briefs:['Shop']}))
const library=JSON.stringify({active:'shop',list:{shop:saved}})
try{
 for(const mobile of [false,true]){
  const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1366,height:720},isMobile:mobile,hasTouch:mobile})
  const p=await context.newPage(),errors=[]
  p.setDefaultTimeout(12000)
  p.on('pageerror',e=>errors.push(e.message))
  const click=s=>mobile?p.tap(s):p.click(s)
  const draft=()=>p.evaluate(()=>JSON.parse(sessionStorage.getItem('cedar-setup-'+sessionStorage.getItem('cedar-editing'))))
  const blank=async()=>{
   await p.waitForSelector('#wizard[open][data-step="1"] #site-canvas')
   assert.equal(await p.innerText('#site-size'),'No corners placed')
   assert.equal(await p.locator('#site-canvas [data-point],#site-canvas polygon,#site-canvas [data-road]').count(),0)
   assert.equal(await p.locator('#brief-form input,#brief-form textarea').count(),0)
   for(const s of ['#plot-undo','#plot-redo','#wizard-next'])assert.ok(await p.isDisabled(s))
   const {plot,brief}=await draft()
   assert.deepEqual(plot.points,[])
   assert.deepEqual(plot.edges,[])
   assert.equal(plot.entrance,null)
   assert.equal(brief.buildingKind,'')
   assert.equal(brief.name,'Untitled building')
   assert.equal(brief.levels.length,1)
   return brief.projectId
  }
  await p.addInitScript(raw=>{if(!localStorage.getItem('cedar-sites-v3'))localStorage.setItem('cedar-sites-v3',raw)},library)
  await p.goto(url)
  await click('#project-menu summary');await click('#new')
  const originalId=await blank()
  await click('#exact');await p.fill('#rect-w','33');await click('#rectangle')
  await click('#wizard-next');await p.selectOption('#edge-context','Road');await click('#wizard-next')
  await click('[data-kind=House]');await p.fill('[name=name]','Unfinished house')
  await click('#wizard-next');await click('[data-goto="0"]');await p.fill('[data-input=bedrooms]','3')
  await click('#open-library');await click('#new')
  const nextId=await blank()
  assert.notEqual(nextId,originalId)
  await click('#exact');await p.fill('#rect-w','26');await click('#rectangle')
  await p.reload()
  assert.equal((await draft()).brief.projectId,nextId)
  assert.equal((await draft()).brief.buildingKind,'')
  assert.match(await p.innerText('#site-size'),/26 × 24/)
  await click('#close-wizard');await click('#project-menu summary');await click('#new')
  const third=await blank()
  assert.ok(![originalId,nextId].includes(third))
  await click('#open-library')
  await p.waitForSelector('#resume-draft')
  assert.equal(await p.locator('#resume-draft option').count(),3)
  await p.selectOption('#resume-draft','new')
  await p.waitForSelector('#wizard[data-step="4"] [data-input=bedrooms]')
  assert.equal(await p.inputValue('[data-input=bedrooms]'),'3')
  assert.equal((await draft()).brief.projectId,originalId)
  assert.equal((await draft()).plot.points[1][0],33)
  await click('#close-wizard');await p.waitForSelector('#wizard',{state:'hidden'})
  assert.equal(await p.innerText('#name'),'Saved shop')
  assert.equal(await p.evaluate(()=>localStorage.getItem('cedar-sites-v3')),library)
  assert.deepEqual(errors,[])
  console.log('PASS',mobile?'touch':'desktop','fresh plot, independent drafts, reload, resume, original project intact')
  await context.close()
 }
}finally{await browser.close()}
