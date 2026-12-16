// Explicit live test. The provided reference stays in memory in a disposable local browser.
import {chromium} from 'playwright'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {writeFileSync,mkdirSync} from 'node:fs'
if(!process.argv.includes('--live'))throw Error('Use --live only with an authorized Gemini account.')
const profile=JSON.parse(execFileSync('python3',['-c',`
import json,providers as p
profiles=[f for f in p.STORE.glob('*') if len(f.name)==48 and p.read_profile(f.name)['provider']=='Gemini']
assert profiles
ref=max(profiles,key=lambda f:f.stat().st_mtime).name
v=p.handle(dict(task='status',ref=ref))
assert v['base']==p.REGISTRY['Gemini']
print(json.dumps(dict(**v,ref=ref,persist=True,tested=True)))
`],{encoding:'utf8'}))
const b=await chromium.launch({channel:'chrome'})
const p=await b.newPage({viewport:{width:1366,height:760}}),events=[]
const url='http://127.0.0.1:8001/',click=s=>p.locator(s).first().click()
let ref
p.on('response',async r=>{
 if(!r.url().endsWith('/api/models'))return
 const {task}=r.request().postDataJSON(),q=await r.json().catch(()=>({}))
 if(task==='save')ref=q.ref
 const entry={task,http:r.status(),model:q.model,stage:q.diagnostic?.stage,code:q.code}
 events.push(entry);console.log(entry)
})
try{
 await p.addInitScript(profile=>{if(!sessionStorage.getItem('boot')){
 sessionStorage.setItem('boot','1');localStorage.setItem('cedar-profiles-v1',JSON.stringify([profile]));localStorage.setItem('cedar-active',profile.ref)}},profile)
 await p.goto(url)
 await click('#wizard [data-settings]');await click('#change-model')
 await p.check('#confirm-host')
 await p.fill('#budget','64000')
 if(process.argv.includes('--lite'))await p.fill('#model-id','gemini-3.1-flash-lite')
 await p.uncheck('#persist')
 await click('[data-task=test-design]')
 await p.waitForFunction(()=>document.querySelector('#cancel-api').hidden,null,{timeout:290000})
 console.log(await p.textContent('#models output'))
 assert.equal(await p.isEnabled('[data-task=save]'),true)
 await click('[data-task=save]');await p.waitForSelector('#change-model')
 await click('#dismiss');await p.reload()
 assert.equal(await p.textContent('#wizard [data-settings] small'),process.argv.includes('--lite')?'gemini-3.1-flash-lite':profile.model)
 if(process.argv.includes('--journey')){
 const next=()=>click('#wizard-next')
 await click('#exact');await p.fill('#rect-w','40');await p.fill('#rect-d','25');await click('#rectangle')
 await next();await p.selectOption('#edge-context','Road');await next()
 await click('[data-kind="Software House"]');await p.fill('[name=count]','2');await next();await click('[data-goto="0"]')
 await p.fill('[data-input=people]','35');await p.fill('[data-input=cabins]','2')
 await click('[data-suggest=desks]')
 await p.waitForSelector('[data-undo-suggestion=desks]',{timeout:100000})
 assert.equal(await p.inputValue('[data-input=desks]'),'35')
 await click('[data-goto="1"]')
 await p.selectOption('[data-floor-type]','Training Centre')
 await p.fill('[data-input=students]','20')
 await next();await p.selectOption('[data-tech="Roof use"]','Solar');await p.check('#confirm-boundary');await next()
 await p.waitForFunction(()=>document.querySelector('#design-choices,[data-retry]'),null,{timeout:260000})
 console.log('preview', (await p.textContent('#generation-note')).slice(0,200))
 assert.ok(await p.isVisible('#design-choices'))
 await next();await p.waitForSelector('#wizard',{state:'hidden'})
 await p.waitForSelector('#levels option:nth-child(2)',{state:'attached'})
 const read=()=>p.evaluate(()=>{const lib=JSON.parse(localStorage.getItem('cedar-sites-v3'));return lib.list[lib.active]})
 const saved=await read()
 const {ledger,attempts,recovered}=saved.brief.designTrace
 assert.equal(saved.floors[0].items.filter(o=>o.kind==='desk').length,35)
 assert.equal(saved.floors[1].items.filter(o=>o.name==='Training chair').length,20)
 for(const [i,f] of saved.floors.entries()){
   await p.selectOption('#levels',String(i))
   ledger[i].saved=f.items.filter(r=>r.type==='room').map(r=>r.id)
   ledger[i].rendered=await p.evaluate(ids=>ids.filter(id=>document.querySelector('#drawing [data-id="'+id+'"]')),ledger[i].saved)
   assert.deepEqual(ledger[i].saved,ledger[i].rendered)
   await p.screenshot({path:'checks/assist-review/live-'+i+'.png'})
 }
 await p.reload();await p.waitForSelector('#levels')
 assert.deepEqual((await read()).floors,saved.floors)
 writeFileSync('checks/assist-review/live.json',JSON.stringify({events,ledger,attempts,recovered},null,2))
 console.log('PASS Gemini',ledger.map(l=>l.rendered.length))
 }
}finally{
 if(ref)await p.request.post(url+'api/models',{headers:{Origin:url.slice(0,-1)},data:{task:'remove',ref}})
 await b.close()
}
