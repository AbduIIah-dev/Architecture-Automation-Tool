import fs from 'node:fs'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {chromium} from 'playwright'
import {floorAreas,distance} from '../src/geometry.js'
import {assess} from '../src/navigation.js'
import {services} from '../src/services.js'
const out='checks/revision',ctx=await chromium.launchPersistentContext(process.env.CEDAR_REVISION_PROFILE||'/tmp/cedar-revision-demo',{channel:'chrome',deviceScaleFactor:.8,viewport:{width:1440,height:960},args:['--use-angle=swiftshader','--enable-unsafe-swiftshader'],recordVideo:{dir:'/tmp/cedar-revision-film',size:{width:1060,height:706}}})
const p=ctx.pages()[0],L=s=>p.locator(s),click=s=>L(s).click(),model=()=>p.evaluate(()=>{const a=JSON.parse(localStorage.getItem('cedar-sites-v3'));return a.list[a.active]}),level=i=>L('#levels button').nth(i).click()
const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error(e)})
const rec={},save=()=>fs.writeFileSync(out+'/verification.json',JSON.stringify(rec,null,2))
const shot=n=>L('#board').screenshot({path:out+'/'+n+'.png'})
const brief=async()=>{await click('#edit-brief');await click('#wizard-next');await click('#wizard-next')}
const generate=async()=>{await click('#wizard-next');await L('#wizard').waitFor({state:'hidden',timeout:120000})}
const pick=async name=>{await L('#objects').evaluate(e=>{for(let n=e;n;n=n.parentElement)if(n.tagName==='DETAILS')n.open=true});await L('#objects').getByRole('button',{name,exact:true}).click()}
function summary(m){
 const lift=m.stacks.find(o=>o.type==='lift'),routes=[]
 assess(m,1,routes,[lift.x+lift.w/2,lift.z+lift.d+.75])
 const f=m.floors[1]
 return {areas:floorAreas(m,1),routes:routes.filter(r=>f.items.find(o=>o.id===r.room)?.role==='treatment').map(r=>({name:f.items.find(o=>o.id===r.room).name,length:r.points.slice(1).reduce((s,p,j)=>s+distance(p,r.points[j]),0),points:r.points})),issues:m.issues}
}
try{
await p.goto('http://127.0.0.1:8000/');if(await L('#wizard').evaluate(e=>e.open))await click('#open-library')
console.log('opening project copy');const original=JSON.parse(fs.readFileSync(process.env.CEDAR_ORIGINAL||out+'/original.json'))
await L('#project-file').setInputFiles({name:'hospital.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(original))});await p.waitForFunction(()=>document.querySelector('#name').textContent==='Hospital 1')
await level(1);rec.before=summary(await model());await shot('before')
await brief();await L('[name=name]').fill('Hospital 1 · planning review');await generate();await level(1)
let m=await model();rec.after=summary(m);await shot('after');await pick('Treatment 1');await shot('lift-route');fs.writeFileSync(out+'/Hospital 1.json',JSON.stringify(m));save()
const saved=JSON.stringify(m.floors[1].items)
await click('#plan-zoom-in');await L('#drawing').scrollIntoViewIfNeeded();const svg=L('#drawing'),v=await svg.getAttribute('viewBox'),box=await svg.boundingBox()
await p.keyboard.down('Space');await p.mouse.move(box.x+box.width*.7,box.y+box.height*.55);await p.mouse.down();await p.mouse.move(box.x+box.width*.35,box.y+box.height*.55,{steps:8});await p.mouse.up();await p.keyboard.up('Space')
assert.notEqual(v,await svg.getAttribute('viewBox'));await click('#plan-fit')
const wc=m.floors[1].items.find(r=>r.kind==='wc');await L('[data-id="'+wc.id+'"] rect').first().click();assert.match(await L('#details').innerText(),/WC/);assert.equal(saved,JSON.stringify((await model()).floors[1].items));console.log('pan / fit / WC OK')
await brief();await L('[data-department="1"][value=OPD]').check()
await L('[data-quantity=doctors][data-floor="1"]').fill('2')
let threshold=0
for(const n of [40,48,56,64,72,80,90,100,120]){
 await L('[data-quantity=beds]').fill(String(n));if((await L('[data-estimate="2"]').innerText()).includes('Shortfall')){threshold=n;break}
}
rec.warning={testedBeds:threshold,text:await L('[data-estimate="2"]').innerText()};await generate();const high=await model()
rec.warning.feasibleBeds=high.floors[2].items.filter(o=>o.kind==='bed').length
assert.ok(high.floors[1].items.some(o=>o.role==='consult')&&high.floors[1].items.some(o=>o.role==='treatment'))
await click('#undo');await level(2);await pick('Ward 2');await click('#trace-room');await shot('trace');assert.match(await L('#details').innerText(),/plant-feed/)
const g=m.floors[2].hvac,ward=g.routes.find(r=>r.name.startsWith('Ward 2 ')),idx=g.links.findIndex(l=>l.id===ward.chain[0]),removed=g.links.splice(idx,1)
rec.broken=services(m,2).filter(r=>r.issues.some(s=>s.includes('disconnected'))).map(r=>r.name)
assert.deepEqual(rec.broken,[ward.name]);g.links.splice(idx,0,...removed);assert.ok(!services(m,2).find(r=>r.id===ward.id).issues.some(s=>s.includes('disconnected')))
console.log('mixed programme, capacity and trace OK',rec.warning);save()
await click('[data-mode=walk]')
for(const [i,name] of [[0,'Reception'],[0,'Consultation 1'],[2,'Ward 2']]){
 await level(i);await L('#jump-room').selectOption({label:name});await click('#approach');await p.waitForTimeout(450)
 await shot('door-'+name);const coords=()=>L('#world').evaluate(e=>[e.dataset.walkX,e.dataset.walkZ]);const a=await coords()
 const room=m.floors[i].items.find(r=>r.name===name)
 await p.keyboard.down('w')
 try{await p.waitForFunction(r=>{const e=document.querySelector('#world'),x=+e.dataset.walkX,z=+e.dataset.walkZ;return x>r.x+.12&&x<r.x+r.w-.12&&z>r.z+.12&&z<r.z+r.d-.12},room,{timeout:45000})}finally{await p.keyboard.up('w')}
 assert.notDeepEqual(await coords(),a);await shot('inside-'+name);console.log('Entered '+name)
}
await level(1);await click('[data-mode=orbit]');await pick('Treatment 1');await click('#dimensions');await click('#dimensions');await click('#dimensions');await click('#layout-mode');await L('[data-grip=Width]').waitFor();await shot('dimensions');const roomClearText=await L('.layout-overlay text').first().textContent();assert.ok((await L('#details').innerText()).includes(roomClearText.replace(' clear','')))
const drag=async(action,dx,dy)=>{const b=await L('[data-grip='+action+']').boundingBox();await p.mouse.move(b.x+b.width/2,b.y+b.height/2);await p.mouse.down();await p.mouse.move(b.x+b.width/2+dx,b.y+b.height/2+dy,{steps:2});await p.mouse.up()}
await drag('Move',260,-145);assert.ok(await L('#apply-layout').isDisabled());rec.conflict=await L('#hint').innerText();await shot('conflict');await click('#cancel-layout')
let success=false
for(const [x,y] of [[3,1],[-3,-1],[5,2],[-6,-2],[2,-2],[1,-1],[-1,1]]){
 await drag('Width',x,y);if(await L('#apply-layout').isEnabled()){await click('#apply-layout');success=true;break}
 await click('#cancel-layout')
}
assert.ok(success);const width=(await model()).floors[1].items.find(o=>o.name==='Treatment 1').w
await click('#undo');const old=(await model()).floors[1].items.find(o=>o.name==='Treatment 1').w;assert.notEqual(old,width)
await click('#redo');await p.reload();assert.equal((await model()).floors[1].items.find(o=>o.name==='Treatment 1').w,width)
rec.width={old,width};await level(1);await pick('Treatment 1');rec.detail=await L('#details').innerText();save()
assert.deepEqual(errors,[]);console.log('PASS',rec.conflict,rec.width)
await click('[data-mode=orbit]');await click('#dimensions')
assert.ok((await L('.layout-overlay text').first().textContent()).includes((width-.15).toFixed(2)))
await click('#layout-mode');await pick('Clinical store')
const store=(await model()).floors[1].items.find(o=>o.name==='Clinical store')
let moved=false
for(const [dx,dy] of [[2,1],[-2,-1],[3,-2],[-4,3],[1,2],[4,-1]]){
 await drag('Move',dx,dy)
 if(await L('#apply-layout').isEnabled()){
   await click('#apply-layout')
   const next=(await model()).floors[1].items.find(o=>o.id===store.id)
   moved=next.x!==store.x||next.z!==store.z
   if(moved){rec.move={from:[store.x,store.z],to:[next.x,next.z]};break}
 }else await click('#cancel-layout')
}
console.log('store move',moved);save()
await click('[data-mode=plan]');await click('#print-draft');await L('#sheet-dialog[open]').waitFor()
await p.pdf({path:out+'/revised-sheets.pdf',preferCSSPageSize:true,printBackground:true});await click('#close-sheets')

}finally{save();const video=p.video();await ctx.close();execFileSync('ffmpeg',['-loglevel','error','-y','-i',await video.path(),'-vf','setpts=.5*PTS','-r','18','-pix_fmt','yuv420p','-preset','ultrafast',out+'/review.mp4'])}
