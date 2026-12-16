import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {chromium} from 'playwright'
import {assess} from '../src/navigation.js'
import {openingsOnPlan,validateGeometry} from '../src/design.js'
import {along,contains,distance,rectPoints} from '../src/geometry.js'
import {generate as generateLegacy} from '../src/generator.js'
import {defaultBrief} from '../src/programme.js'
import {createSite} from '../src/site.js'

const url=process.env.CEDAR_URL||'http://127.0.0.1:8001'
const output=process.env.CEDAR_OUTPUT||'/tmp/cedar-browser'
mkdirSync(output,{recursive:true})
const graphics=process.env.CEDAR_NATIVE_GL==='1'?['--enable-gpu','--use-gl=angle','--use-angle=gl','--ozone-platform=x11']:['--use-angle=swiftshader','--enable-unsafe-swiftshader']
const browser=await chromium.launch({channel:process.env.CEDAR_BROWSER||'chrome',args:[...graphics,'--disable-dev-shm-usage','--num-raster-threads=2']})
const errors=[]
const page=await browser.newPage({viewport:{width:1440,height:960},acceptDownloads:true})
page.on('pageerror',e=>errors.push(e.message))
if(process.env.CEDAR_BROWSER_OFFLINE==='1')await page.route('**/api/brief/status',route=>route.fulfill({json:{available:false}}))
await page.addInitScript(()=>{
  window.__THREE_DEVTOOLS__=new EventTarget()
  window.__THREE_DEVTOOLS__.addEventListener('observe',e=>{if(e.detail.isScene)window.cedarTestScene=e.detail})
})
const model=page=>page.evaluate(()=>{const a=JSON.parse(localStorage.getItem('cedar-sites-v3'));return a.list[a.active]})
async function canvasPixel(page,selector,point){
  return page.locator(selector).evaluate((svg,p)=>{const v=new DOMPoint(...p).matrixTransform(svg.getScreenCTM());return [v.x,v.y]},point)
}
async function tap(page,selector,point,touch=false){
  const xy=await canvasPixel(page,selector,point)
  if(touch)await page.touchscreen.tap(...xy);else await page.mouse.click(...xy)
}
async function drag(page,selector,p,q) {
  const a=await canvasPixel(page,selector,p),b=await canvasPixel(page,selector,q)
  await page.mouse.move(...a);await page.mouse.down();await page.mouse.move(...b,{steps:5});await page.mouse.up()
}
const points=[[0,0],[32,0],[32,16],[21,16],[21,26],[0,26]]
async function sketch(page,points,touch=false) {
  for(const p of [...points,points[0]])await tap(page,'#site-canvas',p,touch)
  assert.equal(await page.locator('#wizard-next').isEnabled(),true)
}
async function roads(page,two=false) {
  await page.locator('#wizard-next').click()
  await page.locator('#edge-list').selectOption('0');await page.locator('#edge-context').selectOption('Road')
  await page.locator('#road-width').fill('9');await page.locator('#road-width').press('Tab')
  if(two){await tap(page,'#site-canvas',along(points[1],points[2],8));await page.locator('#edge-context').selectOption('Lane')}
  await page.locator('#north').fill('25');await page.locator('#north').press('Tab')
  await page.locator('#wizard-next').click()
}
async function generate(page,name){
  await page.locator('#wizard-next').click()
  await page.locator('#confirm-boundary').check()
  await page.locator('#wizard-next').click()
  await page.waitForFunction(()=>!document.querySelector('#wizard').open||!document.querySelector('#wizard-next').disabled,null,{timeout:300000})
  if(await page.locator('#wizard').evaluate(el=>el.open))throw Error(name+' failed: '+await page.locator('#site-error').innerText()+' '+(await page.locator('#generation-note').textContent())+' '+await page.locator('#brief-form :invalid').evaluateAll(es=>es.map(e=>e.name||e.id).join(', ')))
  assert.equal(await page.locator('#name').textContent(),name)
  return model(page)
}
async function level(page,i){await page.locator('#levels').selectOption(String(i))}
async function waitWorld(page){await page.waitForFunction(()=>!!document.querySelector('#world')?.dataset.walkX,null,{timeout:20000})}
async function walkUntil(page,key,expression,args) {
  await page.keyboard.down(key)
  try{await page.waitForFunction(expression,args,{timeout:20000,polling:'raf'})}finally{await page.keyboard.up(key)}
}
try{
  await page.goto(url);await page.locator('#wizard[open]').waitFor()
  await sketch(page,points)
  const metrics=await page.locator('#site-size').innerText()
  await page.locator('#site-unit').selectOption('ft');assert.match(await page.locator('#site-size').innerText(),/ft²/)
  await page.locator('#site-unit').selectOption('m');assert.equal(await page.locator('#site-size').innerText(),metrics)
  await roads(page,true)
  // Exercise previously saved checkbox data through the editor's normal import entry point.
  const plot=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('cedar-setup-new')).plot)
  const oldBrief={...defaultBrief(),name:'Courtyard clinic',seats:18,consultations:3,setback:1,machines:[{floor:1,name:'Scanner',count:2,mass:750}]}
  const saved=generateLegacy(plot,oldBrief)
  await page.locator('#close-wizard').click()
  await page.locator('#project-file').setInputFiles({name:'Courtyard clinic.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(saved))})
  await page.waitForFunction(()=>document.querySelector('#name').textContent==='Courtyard clinic')
  // Keep the unfinished setup so a new project has to start independently.
  let m=await model(page)
  assert.deepEqual(m.plot.points,points);assert.equal(m.plot.edges.filter(o=>['Road','Lane'].includes(o.context)).length,2)
  assert.equal(m.plot.north,25);assert.equal(m.issues.length,0)
  for(const [i,f] of m.floors.entries()){validateGeometry(m,i);assert.deepEqual(assess(m,i),[]);assert.ok(f.items.every(o=>rectPoints(o).every(p=>contains(m.footprint,p))))}
  assert.equal(m.floors[0].items.reduce((sum,o)=>sum+(o.seats||0),0),18)
  assert.equal(m.floors[1].items.filter(o=>o.role==='consult').length,3)
  assert.ok(m.floors[2].items.some(o=>o.role==='training'))
  console.log('PASS drawn L plot, units, two road edges, three distinct furnished floors, matching clinic counts and model routes')
  const sofa=m.floors[0].items.find(o=>o.kind==='sofa')
  await tap(page,'#drawing',[sofa.x+sofa.w/2,sofa.z+sofa.d/2])
  await page.locator('#rotate').click()
  assert.equal((await model(page)).floors[0].items.find(o=>o.id===sofa.id).rotation,90)
  await page.locator('#undo').click();assert.equal((await model(page)).floors[0].items.find(o=>o.id===sofa.id).rotation,0)
  await page.locator('#redo').click()
  const centre=[sofa.x+sofa.w/2,sofa.z+sofa.d/2]
  await drag(page,'#drawing',centre,[centre[0]+.28,centre[1]])
  const movedSofa=(await model(page)).floors[0].items.find(o=>o.id===sofa.id)
  assert.ok(movedSofa.x>sofa.x+.15,'sofa dragged directly on the floor')
  await level(page,1);assert.match(await page.locator('#review-body').innerHTML(),/1,500 kg/)
  const door=openingsOnPlan(m,1).find(o=>o.type==='door')
  const mid=along(...door.line,door.size/2), want=along(door.wallObject.p,door.wallObject.q,door.at-.95)
  await drag(page,'#drawing',mid,want)
  let edited=await model(page),editedDoor=edited.floors[1].openings.find(o=>o.id===door.id)
  assert.ok(Math.abs(editedDoor.at-door.at+.95)<.1,'door slid on wall')
  const win=openingsOnPlan(m,1).find(o=>o.type==='window')
  const start=along(...win.line,win.size/2),end=along(win.wallObject.p,win.wallObject.q,win.at+.65)
  await drag(page,'#drawing',start,end)
  edited=await model(page)
  const newWin=edited.floors[1].openings.find(o=>o.id===win.id)
  assert.ok(Math.abs(newWin.at-win.at-.65)<.1,'window slid on facade')
  await page.locator('#undo').click();assert.equal((await model(page)).floors[1].openings.find(o=>o.id===win.id).at,win.at)
  await page.locator('#redo').click()
  await level(page,2);await level(page,1);await page.reload();await page.locator('#levels').waitFor();await level(page,1)
  assert.deepEqual((await model(page)).floors,edited.floors)
  await page.screenshot({path:output+'/plan.png',fullPage:true})
  console.log('PASS direct door/window drag, sofa rotate, undo/redo, floor switching and browser reload')
  await page.setViewportSize({width:1060,height:720});await page.locator('[data-mode=walk]').click();await waitWorld(page)
  assert.equal(await page.locator('#drawing').isVisible(),false,'the 2D SVG must release the board in walkthrough mode')
  const canvasBounds=await page.locator('#world canvas').boundingBox(), boardBounds=await page.locator('#board').boundingBox()
  assert.ok(Math.abs(canvasBounds.y-boardBounds.y)<3,'WebGL canvas must occupy the visible board')
  console.log('WebGL scene ready')
  await page.locator('#jump-room').selectOption(door.wallObject.owner);await page.locator('#jump').click();await page.locator('#eye').click()
  const wallX=door.wallObject.p[0];console.log('Walking across edited doorway')
  await walkUntil(page,'w',x=>+document.querySelector('#world').dataset.walkX<x,wallX-.44)
  // The jump faces west. A moves toward increasing plan Y along the outer side of this wall.
  console.log('Crossed edited doorway');await walkUntil(page,'a',z=>+document.querySelector('#world').dataset.walkZ>z,mid[1]-.03)
  await page.keyboard.down('s');await page.waitForTimeout(1700);await page.keyboard.up('s')
  assert.ok(await page.locator('#world').evaluate((e,x)=>+e.dataset.walkX<x-.18,wallX),'former opening stops the avatar')
  const physical=await page.evaluate(ids=>{
    const results={}
    window.cedarTestScene.traverse(o=>{if(ids.includes(o.userData.id))results[o.userData.id]={angle:o.rotation.y,x:o.position.x,z:o.position.z}})
    return results
  },[sofa.id,win.id])
  assert.ok(Math.abs(physical[sofa.id].angle+Math.PI/2)<1e-6)
  const windowCentre=along(win.wallObject.p,win.wallObject.q,newWin.at)
  assert.ok(distance([physical[win.id].x,physical[win.id].z],windowCentre)<.02)
  await page.screenshot({path:output+'/walk.png'})
  console.log('PASS WebGL walkthrough through moved door; previous opening blocked; actual 3D sofa angle and window position')
  await page.locator('[data-mode=plan]').click()
  await page.click('#toggle-tools');await page.locator('input[data-layer=structure]').check();await page.locator('input[data-layer=services]').check()
  await page.click('#close-tools');await page.click('#more summary');await page.click('#print-draft');await page.locator('#finalize').click()
  await page.locator('#sheet-dialog[open]').waitFor()
  assert.equal(await page.locator('#sheet-preview .sheet').count(),3)
  // The native dialog and CDP PDF engine cannot own the same print job.
  await page.evaluate(()=>{window.print=()=>{document.body.dataset.printRequested='yes'}})
  await page.locator('#print-sheets').click()
  assert.equal(await page.locator('body').getAttribute('data-print-requested'),'yes')
  await page.emulateMedia({media:'print'})
  await page.pdf({path:output+'/clinic.pdf',preferCSSPageSize:true,printBackground:true})
  await page.emulateMedia({media:'screen'});await page.locator('#close-sheets').click()
  await level(page,0);await tap(page,'#drawing',[sofa.x+sofa.w/2,sofa.z+sofa.d/2]);await page.locator('#rotate').click()
  const revised=await model(page)
  assert.equal(revised.status,'Revised draft');assert.equal(revised.sheets[0].model.floors[0].items.find(o=>o.id===sofa.id).rotation,90)
  console.log('PASS explicit finalize, three sheets printed to PDF, old edition preserved after edit')
  for(const [name,type] of [['Family house','House'],['Product office','Software House']]){
    await page.click('#project-menu summary');await page.locator('#new').click()
    assert.equal(await page.innerText('#site-size'),'No corners placed')
    await sketch(page,points);await roads(page)
    await page.locator('[data-kind="'+type+'"]').click()
    await page.locator('#brief-form [name=name]').fill(name)
    await page.locator('#wizard-next').click()
    await page.click('[data-goto="0"]')
    await page.locator(type==='House'?'[data-input=bedrooms]':'[data-input=desks]').fill(type==='House'?'3':'8')
    const design=await generate(page,name)
    assert.ok(design.floors[0].items.some(o=>o.kind===(type==='House'?'bed':'desk')))
    assert.deepEqual(assess(design,0),[])
  }
  const originalOffice=await model(page)
  await page.click('#project-menu summary');await page.locator('#edit-brief').click();await page.locator('#wizard-next').click();await page.locator('#wizard-next').click()
  await page.locator('#wizard-next').click()
  await page.locator('[data-input=desks]').fill('4');await page.locator('#wizard-next').click();await page.locator('#confirm-boundary').check();await page.locator('#wizard-next').click();await page.getByRole('button',{name:'Apply preview'}).click();await page.locator('#wizard').waitFor({state:'hidden'})
  assert.equal((await model(page)).brief.descriptions[0].corrections.desks.value,'4')
  await page.locator('#undo').click();assert.deepEqual((await model(page)).floors,originalOffice.floors)
  // A failed local plan must retain the draft without replacing any saved design.
  const previousLibrary=await page.evaluate(()=>localStorage.getItem('cedar-sites-v3'))
  await page.click('#project-menu summary');await page.click('#new')
  await sketch(page,[[0,0],[8,0],[8,7],[0,7]]);await roads(page)
  await page.click('[data-kind="Clinic"]')
  await page.fill('#brief-form [name=name]','Pocket clinic')
  await page.click('#wizard-next')
  await page.click('[data-goto="0"]')
  await page.click('details:has([data-input=waitingSeats]) > summary')
  await page.fill('[data-input=waitingSeats]','80')
  await page.click('#wizard-next');await page.check('#confirm-boundary')
  await page.click('#wizard-next')
  await page.waitForSelector('#generation-note [data-return-brief]')
  assert.match(await page.innerText('#generation-note'),/Ground floor · Raaston se pehle bhi \d+\.\d m² chahiye\. Is floor par 56\.0 m² hain/)
  const storedDraft=await page.evaluate(()=>JSON.parse(localStorage.getItem('cedar-setup-'+sessionStorage.getItem('cedar-editing'))))
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('cedar-setup-new')).plot),plot)
  assert.equal(storedDraft.brief.descriptions[0].corrections.waitingSeats.value,'80')
  await page.click('[data-return-brief]')
  assert.equal(await page.inputValue('[data-input=waitingSeats]'),'80')
  assert.equal(await page.evaluate(()=>localStorage.getItem('cedar-sites-v3')),previousLibrary)
  console.log('PASS infeasible brief retained; house and software house generated; regeneration undo restored original floors')
  const legacyPage=await browser.newPage()
  const legacy=createSite({name:'Original study',use:'Retail',width:24,depth:18,shape:'L',road:'North',briefs:['Existing floor']})
  legacy.floors[0].items.push({id:'retained',name:'Original room',type:'room',x:2,z:2,w:4,d:3,door:{side:'South',at:2,size:1.1}})
  const original=JSON.stringify({active:'original',list:{original:legacy}})
  await legacyPage.addInitScript(raw=>localStorage.setItem('cedar-sites-v2',raw),original);await legacyPage.goto(url)
  assert.equal(await legacyPage.locator('#name').innerText(),'Original study')
  assert.ok(await legacyPage.locator('[data-id=retained]').count());assert.equal(await legacyPage.evaluate(()=>localStorage.getItem('cedar-sites-v2')),original)
  console.log('PASS original v2 project opened in same editor, source archive retained')
  const phone=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true})
  if(process.env.CEDAR_BROWSER_OFFLINE==='1')await phone.route('**/api/brief/status',r=>r.fulfill({json:{available:false}}))
  const mobile=await phone.newPage();await mobile.goto(url);await mobile.locator('#wizard[open]').waitFor()
  const mobilePoints=[[0,0],[24,0],[24,18],[0,18]]
  await sketch(mobile,mobilePoints,true)
  const c=await canvasPixel(mobile,'#site-canvas',[24,18]),q=await canvasPixel(mobile,'#site-canvas',[23,19])
  const cdp=await phone.newCDPSession(mobile)
  for(const [type,pos] of [['touchStart',c],['touchMove',q],['touchEnd',null]])await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pos?[{x:pos[0],y:pos[1],radiusX:4,radiusY:4}]:[]})
  await roads(mobile);await mobile.click('[data-kind=Clinic]');await mobile.fill('[name=name]','Touch clinic');await mobile.locator('[name=count]').fill('2');await mobile.locator('[name=count]').press('Tab');await mobile.click('#wizard-next');await mobile.click('[data-goto="0"]');await mobile.click('details:has([data-input=waitingSeats]) > summary');await mobile.locator('[data-input=waitingSeats]').fill('3');await mobile.click('[data-goto="1"]');await mobile.locator('[data-input=consultations]').fill('1');await generate(mobile,'Touch clinic')
  assert.ok((await model(mobile)).plot.points.some(([x,z])=>x===23&&z===19))
  await mobile.locator('#levels').selectOption('1');assert.match(await mobile.locator('#plan-caption').innerText(),/Level 1/)
  assert.ok((await mobile.locator('#levels').boundingBox()).height>=44)
  assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await mobile.locator('#open-inspector').tap();assert.ok(await mobile.locator('#inspector').isVisible())
  await mobile.locator('#close-inspector').tap();assert.ok(!(await mobile.locator('#inspector').isVisible()))
  assert.ok((await mobile.locator('#plan-zoom-in').boundingBox()).width>=44)
  await mobile.screenshot({path:output+'/mobile.png',fullPage:true})
  console.log('PASS mobile viewport touch plot, corner drag, floor selection, target size and page width')
  assert.deepEqual(errors,[])
  console.log('Browser checks passed. Artifacts in '+output)
}catch(e){
  await page.screenshot({path:output+'/failure.png'}).catch(()=>{})
  console.error('Page errors',errors,'Current hint',await page.locator('#hint').textContent().catch(()=>''));throw e
}finally{await browser.close()}
