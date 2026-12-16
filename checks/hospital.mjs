import {chromium} from 'playwright'
import {spawnDesign,openingsOnPlan} from '../src/design.js'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import {execFileSync} from 'node:child_process'
const out='checks/hospital',url='http://127.0.0.1:8000/',profile=process.env.CEDAR_HOSPITAL_PROFILE||os.homedir()+'/.local/share/cedar-hospital-preview'
const ctx=await chromium.launchPersistentContext(profile,{channel:'chrome',headless:true,viewport:{width:1260,height:840},args:['--use-angle=swiftshader','--enable-unsafe-swiftshader'],recordVideo:{dir:'/tmp/cedar-hospital-film',size:{width:1000,height:668}}})
const p=ctx.pages()[0],L=s=>p.locator(s),click=s=>L(s).click(),next=()=>click('#wizard-next'),fill=(s,n)=>L(s).fill(String(n)),model=()=>p.evaluate(()=>{const a=JSON.parse(localStorage.getItem('cedar-sites-v3'));return a.list[a.active]})
const shot=async(name,selector='#board')=>L(selector).screenshot({path:out+'/'+name+'.png'})
const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
try{
await p.goto(url);if(!await L('#wizard').evaluate(e=>e.open))await click('#new')
await click('#site-fields summary');await fill('#rect-w',42);await fill('#rect-d',24);await click('#rectangle');await next()
for(const [i,context,w] of [[0,'Road',12],[2,'Lane',5]]){await L('#edge-list').selectOption(String(i));await L('#edge-context').selectOption(context);await fill('#road-width',w);await L('#road-width').press('Tab')}
await fill('#north',45);await L('#north').press('Tab');await shot('plot','#wizard');await next()
await L('[name=type]').selectOption('Hospital');await fill('#brief-form [name=name]','Cedar Community Hospital')
for(const [i,n] of [30,16,12].entries())await fill('[data-occupancy="'+i+'"]',n)
for(const [k,n] of [['doctors',4],['diagnostics',1],['treatment',2],['beds',8]])await fill('[data-quantity='+k+']',n)
await L('.floor-equipment summary').nth(1).click();await L('.floor-equipment').nth(1).getByRole('button',{name:'Is floor par equipment add karein'}).click()
await fill('[data-machine] [data-key=name]','Imaging unit');await fill('[data-machine] [data-key=count]',2);await fill('[data-machine] [data-key=mass]',750)
await shot('brief','#wizard');await next();await L('#wizard').waitFor({state:'hidden',timeout:60000});await p.waitForFunction(()=>document.querySelector('#name').textContent==='Cedar Community Hospital')
let m=await model();console.log('baseline',JSON.stringify(m.floors.map(f=>({use:f.brief,rooms:f.items.filter(o=>o.type==='room').map(o=>o.name),access:f.accessIssues}))),m.issues)
assert.equal(m.floors[0].items.filter(o=>o.role==='consult').length,4);assert.equal(m.floors[2].items.filter(o=>o.kind==='bed').length,8)
assert.ok(m.floors.every(f=>!f.accessIssues.length));assert.ok(m.stacks.some(o=>o.type==='lift'))
for(const [i,f] of m.floors.entries()){
 await L('#levels button').nth(i).click();await shot('plan-'+i)
 assert.ok(f.supports.every(s=>m.floors[0].supports.some(a=>a.column===s.column&&a.x===s.x&&a.z===s.z)))
}
await L('[data-layer=structure]').check();await shot('aligned-columns')
await L('[data-layer=services]').check();const r=m.floors[2].items.find(o=>o.role==='ward')
// Use the object's accessible library control to inspect its terminal.
await L('#objects').evaluate(e=>{for(let t=e;t;t=t.parentElement)if(t.tagName==='DETAILS')t.open=true})
await L('#objects').getByRole('button',{name:r.name,exact:true}).click()
await p.screenshot({path:out+'/terminal-path.png'})
assert.ok(await L('#details').innerText().then(t=>t.includes('plant-feed')))
await L('[data-layer=structure]').uncheck();await L('[data-layer=services]').uncheck()
await click('#edit-brief');await next();await next();await fill('[data-quantity=beds]',12);await next();await L('#wizard').waitFor({state:'hidden'})
assert.equal((await model()).floors[2].items.filter(o=>o.kind==='bed').length,12);await click('#undo');await p.reload()
m=await model();assert.equal(m.floors[2].items.filter(o=>o.kind==='bed').length,8)
await click('#finalize');await L('#sheet-dialog[open]').waitFor();await p.pdf({path:out+'/hospital.pdf',preferCSSPageSize:true,printBackground:true});await click('#close-sheets')
console.log('capacity 8 → 12 → restored 8, printable sheets OK')
await click('[data-mode=orbit]');await L('#world canvas').waitFor();assert.equal(await L('#drawing').isVisible(),false);await click('#whole');await shot('building')
const box=await L('#world canvas').boundingBox();await p.mouse.move(box.x+130,box.y+100);await p.mouse.down();await p.mouse.move(box.x+260,box.y+128,{steps:12});await p.mouse.up();await click('#whole')
for(let i=0;i<3;i++){await L('#levels button').nth(i).click();await shot('orbit-'+i)}
await click('[data-mode=walk]');await click('#eye')
for(let i=0;i<3;i++){
 await L('#levels button').nth(i).click()
 const room=m.floors[i].items.find(o=>o.type==='room');await L('#jump-room').selectOption(room.id);await click('#jump')
 const spawn=spawnDesign(m,i,room.id);await p.waitForFunction(a=>{const d=document.querySelector('#world').dataset;return Math.hypot(+d.walkX-a[0],+d.walkZ-a[1])<.05},spawn,{timeout:20000})
 const read=()=>L('#world').evaluate(e=>[+e.dataset.walkX,+e.dataset.walkZ]);const before=await read()
 await p.keyboard.down('w');try{await p.waitForFunction(a=>{const d=document.querySelector('#world').dataset;return Math.hypot(+d.walkX-a[0],+d.walkZ-a[1])>.7},before,{timeout:25000})}finally{await p.keyboard.up('w')}
 console.log('walk',i,before,await read());await p.mouse.move(box.x+155,box.y+121);await p.mouse.down();await p.mouse.move(box.x+235,box.y+121,{steps:12});await p.mouse.up()
}
assert.deepEqual(errors,[]);fs.writeFileSync(out+'/verification.json',JSON.stringify({brief:m.brief,entrance:openingsOnPlan(m,0).find(o=>o.entrance).line,core:m.core,structureReview:m.structureReview,stacks:m.stacks,floors:m.floors.map(f=>({name:f.name,accessIssues:f.accessIssues,rooms:f.items.filter(o=>o.type==='room').map(o=>o.name),terminals:f.hvac.routes.map(r=>({name:r.name,chain:r.chain,status:r.status,issues:r.issues}))})),issues:m.issues},null,2))
}finally{const video=p.video();await ctx.close();const raw=await video.path();execFileSync('ffmpeg',['-loglevel','error','-y','-i',raw,'-vf','setpts=0.55*PTS','-r','18','-pix_fmt','yuv420p','-preset','ultrafast',out+'/hospital-tour.mp4'])}
