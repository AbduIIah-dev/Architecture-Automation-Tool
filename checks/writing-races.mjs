import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {office} from './study-sample.mjs'
const b=await chromium.launch({channel:'chrome'})
const p=await b.newPage(),url='http://127.0.0.1:8001/'
p.setDefaultTimeout(15000)
const pending=[],click=s=>p.locator(s).first().click()
const wait=async n=>{for(let j=0;j<100&&pending.length<n;j++)await p.waitForTimeout(80);assert.equal(pending.length,n)}
const answer=(n,reason)=>{
 const {version,revision,floorId,areaId,use}=pending[n].q.context
 return pending[n].respond({version,revision,floorId,areaId,use,reason,fields:{leads:2}})
}
const ask=()=>click('[data-suggest=leads]'),people=n=>p.fill('[data-input=people]',String(n))
try{
 await p.route('**/api/models',async r=>{
   const q=r.request().postDataJSON()
   if(q.task==='status')return r.fulfill({json:{provider:'Gemini',model:'fixture'}})
   pending.push({q,respond:value=>r.fulfill({json:{value,model:'fixture'}}).catch(()=>{})})
 })
 await p.goto(url)
 await p.evaluate(()=>{localStorage.setItem('cedar-active','mocked');localStorage.setItem('cedar-profiles-v1',JSON.stringify([{ref:'mocked',model:'fixture',provider:'Gemini',persist:true,tested:true}]))})
 await p.reload()
 await click('#exact');await click('#rectangle');await click('#wizard-next');await p.selectOption('#edge-context','Road');await click('#wizard-next')
 await click('[data-kind="Software House"]');await p.fill('[name=count]','2');await click('#wizard-next');await click('[data-goto="0"]')
 await people(10);await ask();await wait(1);await people(12);await ask();await wait(2)
 await answer(1,'New estimate');await p.waitForSelector('[data-undo-suggestion=leads]');await answer(0,'Obsolete')
 assert.match(await p.innerText('[data-reason=leads]'),/New estimate/)
 await click('[data-goto="1"]');await people(8);await ask();await wait(3)
 assert.equal(pending[2].q.context.projectContext.floors[0].uses[0].fields.people,12)
 await click('[data-goto="0"]');await people(35);await click('[data-goto="1"]')
 await answer(2,'Phantom');assert.equal(await p.inputValue('[data-input=leads]'),'')
 await ask();await wait(4)
 assert.equal(pending[3].q.context.projectContext.floors[0].uses[0].fields.people,35)
 await click('[data-add-use]');await click('[data-choose="Café"]');await answer(3,'Obsolete office')
 assert.equal(await p.inputValue('[data-input=cafeSeats]'),'')
 await click('[data-goto="0"]');await ask();await wait(5)
 await p.fill('[data-input=leads]','4');await answer(4,'Late response')
 assert.equal(await p.inputValue('[data-input=leads]'),'4')
 await click('[data-reset=leads]');await ask();await wait(6)
 await click('#close-wizard');await answer(5,'Wrong project')
 assert.ok(!await p.evaluate(()=>JSON.stringify([localStorage,sessionStorage]).includes('Wrong project')))
 const sample=office()
 await p.evaluate(m=>{
   const next=structuredClone(m)
   next.name='Other office'
   localStorage.setItem('cedar-sites-v3',JSON.stringify({active:'one',list:{one:m,two:next}}))
 },sample)
 await p.reload()
 await click('#editor-steps [data-step="4"]')
 await people(71);await ask();await wait(7)
 await click('#open-library')
 await p.selectOption('#projects','two')
 await p.waitForFunction(()=>document.querySelector('#name').textContent==='Other office')
 await click('#editor-steps [data-step="4"]')
 await answer(6,'First office only')
 await ask();await wait(8)
 assert.ok(!JSON.stringify(pending[7].q.context).includes('71 staff'))
 assert.equal(pending[7].q.context.projectContext.current.fields.people,24)
 await answer(7,'Second office only')
 await p.waitForSelector('[data-undo-suggestion=leads]')
 assert.doesNotMatch(await p.textContent('[data-reason=leads]'),/First office|71 staff/)
 assert.match(await p.textContent('[data-reason=leads]'),/Second office only/)
 console.log('PASS project switch while waiting for a suggestion')
 console.log('PASS reversed requests, upstream changes, department switch, locked field, closed project')
}finally{await b.close()}
