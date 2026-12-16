import {chromium} from 'playwright'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {floorAreas} from '../src/geometry.js'
import {example} from '../src/brief-assist.js'
const dir='checks/opd-review/',run=process.argv[2]||'clinicalArrival'
const b=await chromium.launch({channel:'chrome'}),p=await b.newPage({viewport:{width:1366,height:768}})
const l=s=>p.locator(s),next=()=>l('#wizard-next').click(),model=()=>p.evaluate(()=>{const a=JSON.parse(localStorage.getItem('cedar-sites-v3'));return a.list[a.active]})
const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
try{
 await p.route('**/api/brief/status',r=>r.fulfill({json:{available:false}}))
 await p.goto('http://127.0.0.1:8001/'); await l('#open-library').click()
 const before=JSON.parse(fs.readFileSync(dir+'before.json'));await l('#project-file').setInputFiles(dir+'before.json')
 await p.waitForFunction(n=>document.querySelector('#name').textContent===n,before.name)
 await l('#edit-brief').click();await next();await next()
 await l('[data-kind="Hospital"]').click()
 if(run.startsWith('clinical')){
  await l('[name=concept]').selectOption(run)
 }else{
  await l('[name=buildingDescription]').fill(example);await l('[data-fill]').click();await p.waitForFunction(()=>document.querySelector('[data-input="waitingSeats"][data-floor="1"]')?.value==='12')
  assert.equal(await l('[data-input="clinicians"][data-floor="0"]').inputValue(),'3');assert.equal(await l('[data-input="clinicians"][data-floor="1"]').inputValue(),'2')
  await l('[data-input="waitingSeats"][data-floor="1"]').fill('16')
  await l('[data-suggest="consultations"][data-floor="1"]').click();await l('[data-offer="1-consultations"] [data-accept]').click()
  assert.equal(await l('[data-input="waitingSeats"][data-floor="1"]').inputValue(),'16')
  await l('[name=concept]').selectOption('clinicalSpine')
 }
 await l('#confirm-boundary').check();await next()
 await l('#wizard-next').filter({hasText:'Apply preview'}).waitFor({timeout:240000});await next()
 await l('#wizard').waitFor({state:'hidden'});const m=await model();fs.writeFileSync(dir+run+'.json',JSON.stringify(m))
 for(let i=0;i<2;i++){await l('#levels button').nth(i).click();await l('#fit-building').click();await l('#board').screenshot({path:dir+run+'-'+i+'.png'})}
 assert.deepEqual(m.footprint,before.footprint)
 console.log(run,m.concept,m.floors.map((f,i)=>({seats:f.items.filter(o=>o.seats&&f.items.some(r=>r.id===o.room&&r.role==='waiting')).reduce((a,o)=>a+o.seats,0),rooms:f.items.filter(o=>o.type==='room').length,unassigned:floorAreas(m,i).unassigned,routes:f.accessIssues})))
 if(run==='example'){
  await p.reload();assert.equal((await model()).brief.descriptions[1].corrections.waitingSeats.value,'16')
  await l('#print-draft').click();await l('#sheet-dialog[open]').waitFor();assert.equal(await l('#sheet-preview .sheet').count(),2);await p.pdf({path:dir+'example.pdf',printBackground:true})
 }
 assert.deepEqual(errors,[])
}finally{await b.close()}
