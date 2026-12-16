// Browser regression with an isolated library and a synthetic transport.
// The final draft must be produced by the explicitly chosen local solver.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const b=await chromium.launch({channel:'chrome'})
const p=await b.newPage({viewport:{width:1366,height:686},hasTouch:true,reducedMotion:'reduce'})
p.setDefaultTimeout(24000)
const errors=[],actions=[]
p.on('pageerror',e=>errors.push(e.message))
const click=s=>p.locator(s).first().click(),next=()=>click('#wizard-next'),field=k=>'[data-load="'+k+'"]'
const get=()=>p.evaluate(()=>{const a=JSON.parse(localStorage.getItem('cedar-sites-v3'));return a.list[a.active]})
const rows=m=>m.analysis.levels.flatMap(l=>l.rows).filter(r=>r.source==='Battery bank')
const url='http://127.0.0.1:8001/'
const brief='Ground par 25 staff hain, jin mein 2 managers hain. 20 desks aur 1 meeting room chahiye.'
let mode='normal',release
const gate=new Promise(r=>release=r)
const settings={ref:'synthetic',model:'example',provider:'Gemini',tested:true}
try {
 await p.route('**/api/models',async route=>{
   const {task,context:c}=route.request().postDataJSON()
   if(task==='status')return route.fulfill({json:settings})
   actions.push(task)
   if(task==='fields'){
     assert.ok(!c.requested.includes('access')&&!c.requested.includes('desks'))
     const value={version:1,revision:c.revision,floorId:c.floorId,areaId:c.areaId,use:c.use,fields:{people:25,managers:2,meetings:1,desks:20,access:'broken'},reason:'Synthetic'}
     if(mode==='old')value.revision--
     return route.fulfill({json:{value}})
   }
   if(mode==='delay'){await gate;return route.abort().catch(()=>{})}
   if(mode==='deny')return route.fulfill({status:422,json:{code:'HTTP_403',error:'Access denied'}})
   return route.fulfill({status:422,json:{code:'ROOT',error:'Expected one JSON object, received array'}})
 })
 await p.goto(url)
 await p.evaluate(q=>{sessionStorage.setItem('cedar-active',q.ref);sessionStorage.setItem('cedar-profiles-v1',JSON.stringify([q]))},settings)
 await click('#exact');await p.fill('#rect-w','30');await p.fill('#rect-d','19');await click('#rectangle')
 await next();await p.selectOption('#edge-context','Road');await next()
 await click('[data-kind="Software House"]');await p.fill('[name=name]','Regression office');await next();await click('[data-goto="0"]')
 assert.equal(await p.locator('#brief-form textarea,[data-input=access]').count(),0)
 await click('[data-suggest=desks]');assert.equal(actions.length,0)
 assert.match(await p.textContent('#brief-note'),/Pehle/)
 for(const [k,v] of Object.entries({people:25,managers:2,desks:22,peakStaff:22}))await p.fill('[data-input='+k+']',String(v))
 await p.selectOption('[data-input=workMode]','Hybrid')
 await click('details:has([data-input=meetings]) > summary')
 mode='old';await click('[data-suggest=meetings]')
 await p.waitForFunction(()=>document.querySelector('#brief-note').textContent.includes('Stale'))
 assert.equal(await p.inputValue('[data-input=meetings]'),'')
 mode='normal';await click('[data-suggest=meetings]');await p.waitForSelector('[data-undo-suggestion=meetings]')
 assert.equal(await p.locator('[data-pick=access],[data-pick=desks]').count(),0)
 assert.equal(await p.inputValue('[data-input=people]'),'25')
 assert.equal(await p.inputValue('[data-input=desks]'),'22')
 console.log('PASS blank, Ground, scoped patch, locked 22, bad access, stale response and retry')
 await next()
 assert.equal(await p.locator('[data-class] option').filter({hasText:/dining|family/i}).count(),0)
 assert.ok(!(await p.isVisible('[data-class]')))
 await p.fill('[data-tech=City]','Karachi');assert.equal(await p.inputValue('#water-depth'),'')
 await p.fill('#water-depth','0');await p.selectOption('#water-unit','ft');assert.equal(await p.inputValue('#water-depth'),'0')
 await p.setViewportSize({width:320,height:775})
 await p.locator('.add-items summary').tap()
 await p.locator('[data-add-load="Battery bank"]').tap()
 await p.fill(field('count'),'2');await p.fill(field('mass'),'750')
 await p.selectOption(field('massUnit'),'t');assert.equal(await p.inputValue(field('mass')),'0.75')
 await p.fill(field('x'),'7');await p.fill(field('z'),'6')
 await p.reload()
 assert.equal(await p.inputValue(field('mass')),'0.75')
 assert.match(await p.textContent('[data-total]'),/1500 kg/)
 assert.equal(await p.locator('.load-card').count(),1)
 assert.equal(await p.evaluate(()=>document.querySelector('#brief-form').scrollWidth<=innerWidth),true)
 await p.setViewportSize({width:1366,height:686})
 await p.check('#confirm-boundary')
 await p.fill(field('mass'),'0');await next();assert.match(await p.textContent('#generation-note'),/above zero/)
 await p.fill(field('mass'),'0.75')
 const design=()=>actions.filter(t=>t==='design').length
 mode='delay';const sent=p.waitForRequest(r=>r.url().endsWith('/api/models')&&r.postDataJSON().task==='design')
 await next();await sent;assert.ok(await p.isDisabled('#wizard-next'));await click('#wizard-back');release()
 assert.match(await p.textContent('#generation-note'),/cancelled/)
 mode='deny';await next();await p.waitForSelector('[data-retry]')
 assert.equal(design(),2);assert.match(await p.textContent('#generation-note'),/Access denied/)
 mode='wrong';await click('[data-retry]');await p.waitForFunction(()=>document.querySelector('#generation-note')?.textContent.includes('received array'))
 assert.equal(design(),4)
 assert.equal(await p.inputValue(field('mass')),'0.75')
 await click('[data-use-local]');await p.waitForFunction(()=>document.querySelector('#name').innerText==='Regression office')
 const m=await get();assert.equal(m.brief.planningVersion,3);assert.equal(m.generationSource,'Local planner')
 assert.equal(design(),4);assert.equal(rows(m).length,1);assert.equal(rows(m)[0].quantity,1500)
 assert.equal(rows(m)[0].caseId,'Equipment');assert.ok(Math.abs(rows(m)[0].kN-14.709975)<1e-8)
 console.log('PASS mobile draft persistence, zero, unit conversion, cancellation, denied, bounded retry and explicit local generation')
 await click('#guide-next')
 assert.ok(await p.isVisible('[data-report=simple]'))
 assert.equal(await p.locator('#frame-case').count(),0)
 const simple=await p.textContent('#guide-panel');assert.match(simple,/Battery bank/)
 if(await p.locator('[data-span]').count()){await click('[data-span]');assert.ok(await p.isVisible('#span-highlight'))}
 await click('[data-report=expert]');assert.match(await p.textContent('#guide-panel'),/Battery bank/)
 await click('[data-report=simple]')
 const edit=async act=>{
   await click('#editor-steps [data-step="5"]')
   await act()
   await p.check('#confirm-boundary')
   await next();await p.waitForSelector('#design-choices')
   await next();await p.waitForSelector('#wizard',{state:'hidden'})
 }
 await p.evaluate(()=>{sessionStorage.removeItem('cedar-active')})
 await edit(()=>p.selectOption(field('level'),'Roof'))
 const moved=await get()
 assert.equal(rows(moved).length,1);assert.equal(rows(moved)[0].caseId,'Roof');assert.equal(rows(moved)[0].quantity,1500)
 assert.equal(moved.analysis.history.at(-1).state,'Outdated')
 await edit(()=>click('[data-remove-load]'))
 assert.equal(rows(await get()).length,0)
 await click('#undo');assert.equal(rows(await get())[0].caseId,'Roof')
 await p.reload();assert.equal(rows(await get())[0].quantity,1500)
 await click('#editor-steps [data-step="8"]')
 await click('[data-reserve]');assert.match(await p.textContent('#guide-panel'),/Owner reserve/)
 await click('#undo');assert.equal((await get()).floors[0].expansionReserve,undefined)
 const downloaded=p.waitForEvent('download');await click('details:has(> [data-download=concept]) > summary');await click('[data-download=concept]')
 const exported=JSON.parse(readFileSync(await (await downloaded).path()))
 assert.equal(rows(exported)[0].caseId,'Roof')
 assert.deepEqual(errors,[])
 console.log('PASS simple and expert, actual span, ground to roof, obsolete result, deletion, undo, reload and export')
} catch(e){
 console.log('Actions',actions,'errors',errors,'current note',await p.locator('#generation-note').textContent({timeout:1000}).catch(()=>''))
 throw e
} finally{await b.close()}

