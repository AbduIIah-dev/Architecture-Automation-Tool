import assert from 'node:assert/strict'
import fs from 'node:fs'
import {chromium} from 'playwright'
const browser=await chromium.launch({channel:'chrome'}),ctx=await browser.newContext({viewport:{width:1380,height:930},hasTouch:true}),p=await ctx.newPage()
const L=s=>p.locator(s),click=s=>L(s).click()
const output='checks/revision',m=JSON.parse(fs.readFileSync(output+'/Hospital 1.json'))
async function importCopy(copy){
  const old=await L('#projects').inputValue()
  await L('#project-file').setInputFiles({name:'project.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(copy))})
  await p.waitForFunction(k=>document.querySelector('#projects').value!==k&&document.querySelector('#projects').value,old)
}
try{
await p.goto('http://127.0.0.1:8000');await click('#open-library')
await importCopy(m);await L('#levels button').nth(1).click()
const stage=L('#drawing'),vb=async()=> (await stage.getAttribute('viewBox')).split(' ').map(Number)
await stage.scrollIntoViewIfNeeded()
const point={x:0,y:0}
Object.assign(point,await stage.evaluate(el=>{const b=el.getBoundingClientRect();for(let y=b.top+10;y<b.bottom-10;y+=18)for(let x=b.left+10;x<b.right-10;x+=18){const t=document.elementFromPoint(x,y);if(t&&el.contains(t)&&!t.closest('[data-id],[data-wall]'))return {x,y}}throw Error('No empty plot area visible')}))
const initial=await vb();await p.mouse.move(point.x,point.y);await p.mouse.down();await p.mouse.move(point.x+45,point.y+24,{steps:4});await p.mouse.up();assert.notEqual(initial[0],(await vb())[0])
await click('#plan-fit')
const screen=await stage.boundingBox(),x=Math.round(screen.x+screen.width*.6),y=Math.round(screen.y+screen.height*.5)
const local=()=>stage.evaluate((el,e)=>{const p=new DOMPoint(e.x,e.y).matrixTransform(el.getScreenCTM().inverse());return [p.x,p.y]},{x,y})
const before=await local();await p.mouse.move(x,y);await p.mouse.wheel(0,-150);await p.waitForTimeout(300)
const after=await local();assert.ok(Math.hypot(before[0]-after[0],before[1]-after[1])<.02)
const cdp=await ctx.newCDPSession(p)
async function touch(type,points){await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([x,y],id)=>({x,y,id}))})}
const old=await vb();await touch('touchStart',[[x-25,y],[x+25,y]]);await touch('touchMove',[[x-60,y+12],[x+65,y+12]]);await touch('touchEnd',[])
assert.ok((await vb())[2]<old[2]);await click('#plan-fit')
const sofa=m.floors[1].items.find(o=>o.kind==='sofa'),target=L('[data-id="'+sofa.id+'"] rect').first()
await target.click({position:{x:2,y:2}});assert.ok((await L('#details').innerText()).includes(sofa.name))
const copy=structuredClone(m),g=copy.floors[2].hvac,ward=g.routes.find(r=>r.name==='Ward 2 supply')
g.links=g.links.filter(l=>l.id!==ward.chain[0]);await importCopy(copy);await L('#levels button').nth(2).click()
assert.ok((await L('#review-body').innerText()).includes('Ward 2 supply is disconnected'))
assert.ok(!(await L('#review-body').innerText()).includes('Ward 1 supply is disconnected'))
await importCopy(m);await L('#levels button').nth(2).click()
assert.ok(!(await L('#review-body').innerText()).includes('Ward 2 supply is disconnected'))
await click('#edit-brief');await click('#wizard-next');await click('#wizard-next')
await L('[data-ward-basis="2"]').selectOption('Ward units')
for(const [k,v] of [['wardUnits',2],['roomsPerUnit',3],['bedsPerRoom',2]])await L('[data-quantity="'+k+'"]').fill(String(v))
assert.ok((await L('[data-estimate="2"]').innerText()).includes('12 beds across 6 rooms'))
await click('#wizard-next');await L('#wizard').waitFor({state:'hidden',timeout:120000})
const wards=await p.evaluate(()=>{const a=JSON.parse(localStorage.getItem('cedar-sites-v3'));return a.list[a.active].floors[2].items.filter(r=>r.role==='ward').map(r=>r.name)})
assert.equal(wards.length,6);assert.ok(wards.some(n=>n.startsWith('Unit 2')))
console.log('PASS ward units × rooms × beds in normal form and generated plan')
console.log('PASS blank left drag, cursor-anchored wheel, CDP two-finger pinch/pan, sofa picking, Ward 2 disconnected / restored in imported copies')
}finally{await browser.close()}
