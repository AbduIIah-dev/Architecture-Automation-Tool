import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {siteEdges} from '../src/public-route.js'
const out=process.env.CEDAR_EVIDENCE||'checks/floor-briefs',url='http://127.0.0.1:8001/'
const exact=!!process.env.CEDAR_EXACT
fs.mkdirSync(out,{recursive:true})
const ground=exact?'Ground floor par 40 students ka IT training centre hai, do classes ek saath chalengi.':'Ground floor par 40 students ka IT training centre hai, do classes ek saath chalengi aur ek office chahiye.'
const upper=exact?'First floor par 30-seat public café hai jo shaam ko alag khula rahega. North par main road hai aur East par open ground.':'A 30-seat public café that stays open in the evening with independent public access.'
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const p=await browser.newPage({viewport:{width:1160,height:800}})
const l=s=>p.locator(s),click=s=>l(s).click(),next=()=>click('#wizard-next'),fill=(s,v)=>l(s).fill(String(v)),shot=(name,sel)=>l(sel).screenshot({path:out+'/'+name+'.png'})
const model=()=>p.evaluate(()=>{const a=JSON.parse(localStorage.getItem('cedar-sites-v3'));return a.list[a.active]})
const edit=async()=>{await click('#edit-brief');await next();await next()}
const issue=[];p.on('pageerror',e=>issue.push(e.message))
await p.addInitScript(()=>{window.__THREE_DEVTOOLS__=new EventTarget();window.__THREE_DEVTOOLS__.addEventListener('observe',e=>{if(e.detail.isScene)window.briefScene=e.detail})})
async function frontage(){
 await click('[data-mode=orbit]');await l('#world canvas').waitFor()
 if(exact){
   await p.waitForFunction(()=>{let found=false;window.briefScene.traverse(o=>{if(o.userData.asset==='lounge-sofa')found=true});return found})
   const contexts=await p.evaluate(()=>{const result={};window.briefScene.traverse(o=>{if(o.userData.siteEdge&&!result[o.userData.context])result[o.userData.context]=[o.position.x,o.position.z]});return result})
   assert.ok(contexts['Open Ground'][0]>44);assert.ok(contexts['Neighbouring building'][1]>30)
 }
 const strip=await p.evaluate(()=>{let road;window.briefScene.traverse(o=>{if(o.userData.context==='Road'&&o.scale.z>1)road={x:o.position.x,z:o.position.z,width:o.scale.z}});return road})
 await click('[data-mode=plan]');return strip
}
try {
await p.goto(url);await click('#site-fields summary');await fill('#rect-w',44);await fill('#rect-d',30);await click('#rectangle');await next()
for(const [i,c,w] of [[0,'Road',12],[1,'Open Ground'],[2,'Neighbouring building'],[3,'Lane',5]]){
 await l('#edge-list').selectOption(String(i));await l('#edge-context').selectOption(c)
 if(w){await fill('#road-width',w);await l('#road-width').press('Tab')}
}
await next();await fill('[name=count]',2);await l('[name=count]').press('Tab');await fill('[name=name]','Training centre and evening café')
await fill('[data-text="0"]',ground);await fill('[data-text="1"]',upper);if(exact)assert.equal(await l('[data-access="1"]').inputValue(),'independent');else await l('[data-access="1"]').selectOption('independent');await next();await l('#wizard').waitFor({state:'hidden',timeout:60000})
const m=await model(),[g,u]=m.floors;fs.writeFileSync(out+'/project.json',JSON.stringify(m))
assert.equal(g.items.filter(o=>o.name.startsWith('Workstation ')&&o.room&&g.items.some(r=>r.id===o.room&&r.role==='classroom')).length,40)
assert.equal(u.items.filter(o=>o.name==='Café seat').length,30);assert.ok(u.publicRoute);assert.equal(u.access.issue,null);if(exact){assert.ok(g.programme.enquirySightline);assert.equal(g.programme.assumptions.split.value,'20, 20');assert.deepEqual(m.issues,[])}
await click('#print-draft');await l('#sheet-dialog[open]').waitFor();await p.pdf({path:out+'/plans.pdf',preferCSSPageSize:true,printBackground:true});await click('#close-sheets');const northRoad=await frontage();assert.equal(northRoad.width,12);assert.ok(northRoad.z<0);await shot('ground-plan','#board');await l('#levels button').nth(1).click();await shot('cafe-plan','#board');await l('#levels button').first().click()
await l('#objects').evaluate(e=>{for(let t=e;t;t=t.parentElement)if(t.tagName==='DETAILS')t.open=true})
await l('#objects').getByRole('button',{name:exact?'Teaching materials':'Admin office 1',exact:true}).click();await l('#details summary').filter({hasText:'Exact properties'}).click()
await fill('#props [name=name]','Admissions office');await click('#props button');const before=await model()
await edit();await fill('[data-text="1"]',upper+' Café ke saath chhoti bookstore bhi chahiye.');await next();await l('#wizard-next').filter({hasText:'Apply preview'}).waitFor()
assert.match(await l('[data-preview]').innerText(),/retained.*Bookstore/i);await shot('bookstore-preview','[data-preview]');await next();await l('#wizard').waitFor({state:'hidden'})
const changed=await model();assert.deepEqual(changed.floors[0].items,before.floors[0].items);assert.deepEqual(changed.brief.descriptions[0],before.brief.descriptions[0]);assert.ok(changed.floors[1].items.some(r=>r.role==='bookstore'))
await edit();await fill('[data-text="1"]','Instrument restoration atelier');await next();await l('#wizard-next').filter({hasText:'Apply preview'}).waitFor();await next();await l('#wizard').waitFor({state:'hidden'})
assert.ok((await model()).floors[1].items.some(o=>o.name==='Instrument restoration atelier'));await click('#undo')
await click('#edit-brief');await next();await l('#edge-list').selectOption('0');await l('#edge-context').selectOption('Lane');await l('#edge-list').selectOption('3');await l('#edge-context').selectOption('Road');await click('#entry-side');await next();await next();await l('#wizard-next').filter({hasText:'Apply preview'}).waitFor();await next();await l('#wizard').waitFor({state:'hidden'})
const swapped=await model();assert.equal(swapped.plot.entrance,3);assert.ok(swapped.floors[1].publicRoute.legs[0].points[0][0]<0);const westRoad=await frontage();assert.ok(westRoad.x<0);assert.ok(westRoad.z>0)
await l('#project-file').setInputFiles('checks/revision/Hospital 1.json');await p.waitForFunction(()=>document.querySelector('#name').textContent.includes('Hospital'))
await edit();assert.equal(await l('[data-text="0"]').inputValue(),'');assert.match(await l('[data-summary="0"]').innerText(),/saved settings/);await click('#close-wizard')
await click('#print-draft');await l('#sheet-dialog[open]').waitFor();await click('#close-sheets')
assert.deepEqual(issue,[]);fs.writeFileSync(out+'/checks.json',JSON.stringify({ground,upper,site:siteEdges(m.plot),rooms:m.floors.map(f=>f.items.filter(o=>o.type==='room').map(o=>o.name)),decisions:m.floors.map(f=>f.decisions),access:u.publicRoute,retained:changed.retainedFloors,bookstore:true,unfamiliarUse:true,northRoad,westRoad,swappedEntrance:swapped.plot.entrance,legacy:true,printPreview:true,pageErrors:issue},null,2))
} catch(e){console.error(await l('#site-error').textContent(),await l('#wizard-title').textContent());throw e} finally{await browser.close()}
