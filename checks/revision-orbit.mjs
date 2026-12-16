import assert from 'node:assert/strict'
import {chromium} from 'playwright'
const ctx=await chromium.launch({channel:'chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']}),p=await ctx.newPage({viewport:{width:1150,height:800},deviceScaleFactor:.8})
const L=s=>p.locator(s),click=s=>L(s).click(),items=()=>p.evaluate(()=>{const a=JSON.parse(localStorage.getItem('cedar-sites-v3'));return a.list[a.active].floors[1].items})
const pick=async name=>{await L('#objects').evaluate(e=>{for(let n=e;n;n=n.parentElement)if(n.tagName==='DETAILS')n.open=true});await L('#objects').getByRole('button',{name,exact:true}).click()}
async function drag(key,dx,dy){
 await L('#board').scrollIntoViewIfNeeded()
 const b=await L('[data-grip="'+key+'"]').boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2
 await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+dx,y+dy,{steps:2});await p.mouse.up()
}
try{
await p.goto('http://127.0.0.1:8000');await click('#open-library');await L('#project-file').setInputFiles('checks/revision/Hospital 1.json')
await p.waitForFunction(()=>document.querySelector('#name').textContent==='Hospital 1 · planning review')
await L('#levels button').nth(1).click();await click('[data-mode=orbit]');await L('#world canvas').waitFor()
await pick('Treatment 1');await click('#dimensions');await click('#layout-mode');await L('[data-grip=Move]').waitFor()
await L('#board').screenshot({path:'checks/revision/dimensions.png'})
assert.match(await L('.layout-overlay text').first().textContent(),/5.35 × 4.85/)
await drag('Move',15,5);assert.ok(await L('#apply-layout').isDisabled());await L('#board').screenshot({path:'checks/revision/conflict.png'});await p.keyboard.press('Escape')
assert.ok(await L('#apply-layout').isHidden())
await pick('Clinical store');const original=(await items()).find(o=>o.name==='Clinical store')
let moved=false
for(const [x,y] of [[3,1],[-3,-1],[2,-1],[0,3],[-2,2]]){
 await drag('Move',x,y)
 if(await L('#apply-layout').isEnabled()){
   await click('#apply-layout');const next=(await items()).find(o=>o.name===original.name);moved=next.x!==original.x||next.z!==original.z
   if(moved){console.log('store moved',original.x,original.z,'→',next.x,next.z);break}
 }else await click('#cancel-layout')
}
assert.ok(moved)
await click('#undo');assert.equal((await items()).find(o=>o.name===original.name).x,original.x)
await click('#redo');await p.reload();await L('#levels button').nth(1).click();await click('#print-draft')
await L('#sheet-dialog[open]').waitFor();assert.equal(await L('#sheet-preview .sheet').count(),3)
console.log('PASS final Orbit dimensions, shared-wall conflict, Escape, move, undo, redo and draft sheets')
}finally{await ctx.close()}
