// Explicit live test. The provided reference stays in memory in a disposable local browser.
import {chromium} from 'playwright'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {writeFileSync,mkdirSync} from 'node:fs'
if(!process.argv.includes('--live'))throw Error('Use --live only with an authorized Gemini account.')
if(process.argv.includes('--lite')){
 if(!process.argv.includes('--journey'))process.argv.push('--journey')
 await import('./assist-live.mjs')
 process.exit(0)
}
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
const p=await b.newPage({viewport:{width:1366,height:686},reducedMotion:'reduce'})
const attempts=[],errors=[]
p.setDefaultTimeout(16000)
p.on('pageerror',e=>{errors.push(e.message);console.log('Error',e.message.slice(0,100))})
p.on('response',async r=>{
 if(!r.url().endsWith('/api/models'))return
 const data=await r.json().catch(()=>null)
 if(data?.diagnostic){
   attempts.push(data.diagnostic)
   console.log(data.diagnostic)
 }
})
const click=s=>p.locator(s).first().click(),next=()=>click('#wizard-next')
const destination='checks/generation-review/'+(process.argv.includes('--lite')?'':'selected-model/')
mkdirSync(destination,{recursive:true})
try{
 await p.addInitScript(q=>{sessionStorage.setItem('cedar-profiles-v1',JSON.stringify([q]));sessionStorage.setItem('cedar-active',q.ref)},profile)
 await p.goto('http://127.0.0.1:8001/')
 await click('#exact');await p.fill('#rect-w','36');await p.fill('#rect-d','22')
 await click('#rectangle');await next();await p.selectOption('#edge-context','Road');await next()
 await click('[data-kind="Software House"]');await p.fill('[name=count]','2');await next();await click('[data-goto="0"]')
 await click('[data-suggest=desks]');assert.match(await p.textContent('#brief-note'),/Pehle/)
 await p.fill('[data-input=people]','25');await p.fill('[data-input=managers]','2')
 await p.selectOption('[data-input=workMode]','Hybrid');await p.fill('[data-input=peakStaff]','20')
 await click('[data-suggest=desks]')
 await p.waitForSelector('[data-undo-suggestion=desks]',{timeout:105000})
 assert.equal(await p.inputValue('[data-input=desks]'),'20')
 await click('[data-goto="1"]');await p.fill('[data-input=people]','10');await p.fill('[data-input=managers]','1')
 await next();await p.fill('[data-tech=City]','Karachi')
 await p.check('#confirm-boundary')
 await next()
 await p.waitForFunction(()=>document.querySelector('#design-choices,[data-retry]'),null,{timeout:245000})
 console.log('preview', (await p.textContent('#generation-note')).slice(0,200))
 assert.equal(await p.locator('#design-choices').count(),1)
 await p.locator('#design-choices').scrollIntoViewIfNeeded()
 await p.screenshot({path:destination+'ai-preview.png'})
 await next();await p.waitForSelector('#wizard',{state:'hidden'})
 await p.waitForFunction(()=>document.querySelector('#name').textContent==='Untitled building'&&document.querySelector('#levels option:nth-child(2)'))
 const m=await p.evaluate(()=>{const a=JSON.parse(localStorage.getItem('cedar-sites-v3'));return a.list[a.active]})
 assert.equal(m.brief.planningVersion,3)
 const trace=m.brief.designTrace
 assert.ok(trace?.model&&trace.provider==='Gemini'&&attempts.some(o=>o.operation==='design'&&o.stage==='accepted'))
 for(const [i,f] of m.floors.entries()){
   await p.selectOption('#levels',''+i)
   assert.ok(f.items.some(r=>r.type==='room')&&!f.doorIssues.length&&!f.accessIssues.length)
   for(const room of f.items.filter(r=>r.type==='room')){
     const rendered=p.locator('#drawing [data-id="'+room.id+'"] > rect').first()
     const bounds=await rendered.evaluate(el=>['x','y','width','height'].map(k=>Number(el.getAttribute(k))))
     assert.deepEqual(bounds,[room.x,room.z,room.w,room.d])
     const pos=trace.placement.find(o=>o.id===room.id.replace(/^f/,'').replace('-r','-'))
     assert.deepEqual([room.x,room.z],pos.actual)
   }
   await p.screenshot({path:destination+'gemini-'+i+'.png'})
 }
 assert.deepEqual(errors,[])
 writeFileSync(destination+'live.json',JSON.stringify({scope:'Synthetic two-floor office · metres',attempts,model:trace.model,selected:trace.selected,positions:trace.placement.map(({id,intent,actual,repair,arrangement})=>({id,intent,actual,repair,arrangement})),floors:m.floors.map(f=>({id:f.id,doors:f.doorIssues.length,access:f.accessIssues.length,desks:f.items.filter(r=>r.kind==='desk').length}))},null,2))
 console.log('PASS live brief, plan, explicit commit and SVG geometry')
}finally{
 if(profile.persist===false)await p.request.post('http://127.0.0.1:8001/api/models',{headers:{Origin:'http://127.0.0.1:8001'},data:{task:'remove',ref:profile.ref}}).catch(()=>{})
 await b.close()
}
