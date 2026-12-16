import fs from 'node:fs'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {example} from '../src/brief-assist.js'
const mode=process.argv[2]||'manual',b=await chromium.launch({channel:'chrome'})
const p=await b.newPage(),l=s=>p.locator(s),click=s=>l(s).click(),next=()=>click('#wizard-next')
const read=()=>p.evaluate(()=>{const a=JSON.parse(localStorage.getItem('cedar-sites-v3'));return a.list[a.active]})
const errors=[];p.on('pageerror',e=>errors.push(e.message))
try{
 if(mode!=='live')await p.route('**/api/brief/status',r=>r.fulfill({json:{available:mode==='race'}}))
 await p.goto('http://127.0.0.1:8001/');await click('#site-fields summary');await l('#rect-w').fill('45');await l('#rect-d').fill('22');await click('#rectangle');await next();await l('#edge-context').selectOption('Road');await next()
 await click('[data-kind="Hospital"]')
 const fields=(i,k)=>l('[data-input="'+k+'"][data-floor="'+i+'"]')
 if(mode==='shared-floor'){
  const text='Software house for 24 people including 2 managers and a café with 8 seats on the same floor.'
  await click('[data-kind="Mixed Use"]')
  await l('[data-text="0"]').fill(text)
  assert.equal(await fields(0,'people').inputValue(),'24')
  assert.equal(await fields(0,'managers').inputValue(),'2')
  assert.equal(await fields(0,'cafeSeats').inputValue(),'8')
  await l('#confirm-boundary').check();await next();await l('#wizard').waitFor({state:'hidden',timeout:120000})
  await p.reload();const project=await read()
  assert.equal(project.brief.descriptions[0].text,text)
  const items=project.floors[0].items
  assert.ok(items.some(o=>o.role==='work')&&items.some(o=>o.role==='cafe'))
  assert.equal(items.filter(o=>o.kind==='desk'&&items.some(r=>r.id===o.room&&['manager','work'].includes(r.role))).length,24)
 }else if(mode==='manual'){
  assert.ok(await fields(0,'clinicians').isVisible());assert.equal(await l('[data-text="0"]').inputValue(),'')
  for(const [kind,key] of [['Training Centre','classes'],['House','bedrooms'],['Bungalow','privacy'],['Software House','managers'],['Café','serviceModel'],['Retail','deliveries']]){await click('[data-kind="'+kind+'"]');assert.ok(await fields(0,key).isVisible())}
  await l('summary').filter({hasText:'Budget and style'}).click()
  await click('[data-fact="Style preferences"]')
  await l('[data-proposed-value]').fill('Washable finishes and muted colours');await click('[data-use-tech]')
  assert.equal(await l('[data-tech="Style preferences"]').inputValue(),'Washable finishes and muted colours')
  await l('summary').filter({hasText:'Ground and soil'}).click()
  await click('[data-fact="Groundwater depth (m)"]');assert.equal(await l('[data-tech="Groundwater depth (m)"]').inputValue(),'')
  await click('[data-kind="Hospital"]');await fields(0,'clinicians').fill('3');await fields(0,'waitingSeats').fill('0')
  await l('[name=count]').fill('2');await l('[name=count]').press('Tab')
  await l('[data-depts="1"]').selectOption(['OPD','Diagnostics']);await fields(1,'clinicians').fill('2')
  await l('summary').filter({hasText:'Heavy equipment by level'}).click();await click('[data-add-machine]')
  await l('[data-machine="name"]').fill('Imaging machine');await l('[data-machine="count"]').fill('2');await l('[data-machine="mass"]').fill('750');await l('[data-machine="floor"]').selectOption('1')
  await click('[data-save-draft]');await p.reload();await next();await next();assert.equal(await fields(0,'clinicians').inputValue(),'3')
  await l('#confirm-boundary').check();await next();await l('#wizard').waitFor({state:'hidden',timeout:120000});await p.reload();const m=await read();fs.writeFileSync('checks/opd-review/manual-equipment.json',JSON.stringify(m))
  assert.equal(m.floors[0].items.filter(o=>o.role==='consult').length,3);assert.equal(m.floors[0].items.filter(o=>o.role==='waiting').length,0);assert.equal(m.floors[1].structuralBasis.knownEquipmentDeadLoadKN,1500*9.80665/1000);assert.equal(m.floors[1].structuralBasis.groundwaterM,null)
 }else{
  if(mode==='race'){
   let release,responseSent;const blocked=new Promise(r=>release=r),called=new Promise(r=>responseSent=r)
   await p.route('**/api/form',async r=>{const body=r.request().postDataJSON();if(body.text==='Ground 8 doctors.'){responseSent();await blocked}await r.fulfill({json:{status:'Live request succeeded',floors:[],provider:'Delayed fixture'}})})
   await l('[name=buildingDescription]').fill('Ground 8 doctors.');await click('[data-fill]');await called
   await l('[name=buildingDescription]').fill(example);await click('[data-fill]');await p.waitForFunction(()=>document.querySelector('[data-input="clinicians"][data-floor="1"]')?.value==='2');release();await p.waitForTimeout(120)
  }else{
   await click('[data-check]');await p.waitForFunction(()=>document.querySelector('[data-provider]').textContent.includes('Live request succeeded'),null,{timeout:130000})
   await l('[name=buildingDescription]').fill(example);await click('[data-fill]')
  }
  await p.waitForFunction(()=>document.querySelector('[data-input="waitingSeats"][data-floor="1"]')?.value==='12',null,{timeout:130000})
  assert.equal(await fields(0,'clinicians').inputValue(),'3');assert.equal(await fields(1,'clinicians').inputValue(),'2')
  if(mode==='live'){
   assert.match(await l('[data-provider]').innerText(),/Live request succeeded/)
   await fields(1,'waitingSeats').fill('16');await click('[data-suggest="consultations"][data-floor="1"]')
   await l('[data-offer="1-consultations"] [data-accept]').waitFor({timeout:130000})
   assert.match(await l('[data-offer="1-consultations"]').innerText(),/Ollama|OpenAI/)
   await click('[data-offer="1-consultations"] [data-accept]');assert.equal(await fields(1,'waitingSeats').inputValue(),'16')
   await l('#confirm-boundary').check();await next();await l('#wizard').waitFor({state:'hidden',timeout:340000})
   const m=await read();assert.ok(m.brief.descriptions.some(f=>f.method==='ai'));fs.writeFileSync('checks/opd-review/live-programme.json',JSON.stringify(m))
  }
 }
 assert.deepEqual(errors,[]);console.log(mode,'PASS',await l('[data-provider]').allTextContents())
}finally{await b.close()}
