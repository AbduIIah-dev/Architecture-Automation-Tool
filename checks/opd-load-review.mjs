import {chromium} from 'playwright'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const out='checks/opd-review/',m=JSON.parse(fs.readFileSync(out+'manual-equipment.json'))
const browser=await chromium.launch({channel:'chrome'}),p=await browser.newPage({viewport:{width:1440,height:900}}),l=s=>p.locator(s)
const state=()=>p.evaluate(()=>{const a=JSON.parse(localStorage.getItem('cedar-sites-v3'));return a.list[a.active]})
const select=async name=>{await l('#objects').evaluate(el=>{for(let e=el;e;e=e.parentElement)if(e.tagName==='DETAILS')e.open=true});await l('#objects').getByRole('button',{name,exact:true}).first().click()}
const load=async obj=>{await l('#project-file').setInputFiles({name:'review.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(obj))});await p.waitForFunction(n=>document.querySelector('#name')?.textContent===n,obj.name)}
try{
 await p.goto('http://127.0.0.1:8001/');await l('#open-library').click();m.name='OPD equipment inspection copy';await load(m)
 await l('#levels button').nth(1).click();await select('Imaging machine')
 await l('#details summary').filter({hasText:'Exact properties'}).click();const x=Number(await l('#props [name=x]').inputValue())
 await l('#props [name=x]').fill(String(x+.1));await l('#props button').click()
 const moved=await state(),basis=moved.floors[1].structuralBasis
 assert.match(basis.checkStatus,/position or mass changed/);assert.equal(basis.knownEquipmentDeadLoadKN,1500*9.80665/1000)
 const f=moved.floors[0],room=f.items.find(o=>o.role==='consult'),route=f.hvac.routes.find(r=>r.room===room.id)
 const cut=route.chain[0];f.hvac.links=f.hvac.links.filter(link=>link.id!==cut);moved.floors[1].supports[0].x+=.8;moved.name+=' · damaged';await load(moved)
 await l('#levels button').first().click();await select(room.name);assert.match(await l('#details').innerText(),/disconnected from its source/)
 await l('[data-layer=structure]').check();await l('#levels button').nth(1).click();assert.match(await l('#review').innerText(),/not vertically aligned/)
 fs.writeFileSync(out+'load-review.json',JSON.stringify({floor:1,count:2,unitMassKg:750,movedX:[x,x+.1],basis,cut,offsetM:.8,findings:['Room terminal disconnected from its source','Upper support not vertically aligned']},null,2));console.log('equipment edit and damaged copy PASS')
}finally{await browser.close()}
