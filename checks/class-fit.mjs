import {chromium} from 'playwright'
import assert from 'node:assert/strict'

const url=process.env.CEDAR_URL||'http://127.0.0.1:8001/'
const browser=await chromium.launch({channel:'chrome'})
const status={tested:true,model:'fixture',provider:'Gemini',ref:'synthetic'}
try{
  const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
  p.setDefaultTimeout(90000)
  const errors=[],requests=[]
  let mode='busy',release
  const wait=new Promise(r=>release=r)
  p.on('pageerror',e=>errors.push(e.message))
  const click=s=>p.tap(s),next=()=>click('#wizard-next')
  const draft=()=>p.evaluate(()=>JSON.parse(sessionStorage.getItem('cedar-setup-'+sessionStorage.getItem('cedar-editing'))).brief.levels)
  const first=async()=>(await draft())[0].areas[0]
  await p.route('**/api/models',async r=>{
    const {task,context}=r.request().postDataJSON()
    if(task==='status')return r.fulfill({json:status})
    if(task==='complete')return r.fulfill({json:{value:{suffix:'',reason:''}}})
    assert.equal(task,'fields')
    assert.deepEqual(context.requested,['layout'])
    requests.push(context)
    if(mode==='busy'){
      mode='normal'
      return r.fulfill({status:422,json:{code:'HTTP_503',diagnostic:{retryAfterSeconds:1}}})
    }
    const id=mode==='invalid'?'fabricated':context.facts.candidates[0].id
    if(mode==='wait')await wait
    return r.fulfill({json:{...status,value:{fields:{layout:id},reason:'Fixture'}}})
  })
  await p.goto(url)
  await p.evaluate(q=>{sessionStorage.setItem('cedar-active',q.ref);sessionStorage.setItem('cedar-profiles-v1',JSON.stringify([q]))},status)
  await click('#exact');await p.fill('#rect-w','35');await p.fill('#rect-d','17');await click('#rectangle')
  await next();await p.selectOption('#edge-list','1');await p.selectOption('#edge-context','Road');await next()
  await click('[data-kind="Training Centre"]');await p.fill('[name=count]','2');await next();await click('[data-goto="0"]')
  await p.selectOption('[data-input=teaching]','Bootcamp');await p.fill('[data-input=students]','40')
  await p.waitForSelector('[data-undo-grid]')
  assert.equal(requests.length,2)
  assert.equal(requests[0].facts.purpose,'bootcamp')
  assert.equal(requests[0].facts.provisional,true)
  assert.equal(requests[0].facts.students,40)
  assert.ok(requests[0].facts.candidates.every(r=>r.groups.join()==='40'))
  assert.equal((await first()).classFit.columns,8)
  assert.equal((await first()).corrections.teaching.value,'Bootcamp')
  assert.equal((await draft())[1].areas[0].text,'')
  assert.equal(await p.inputValue('[data-input=classes]'),'1')
  assert.ok(await p.evaluate(()=>document.querySelector('#brief-form').scrollWidth<=innerWidth))
  await p.reload()
  await click('[data-undo-grid]')
  assert.equal(await p.inputValue('[data-input=classes]'),'2')
  await click('[data-undo-split]')
  await p.waitForSelector('[data-fix-ai]')
  assert.equal(await p.inputValue('[data-input=classes]'),'')
  console.log('PASS automatic AI after provisional split, 503 retry, draft reload, both Undo actions and empty upper storey')

  await p.fill('[data-input=classes]','1')
  await click('[data-fix-ai]')
  await click('[data-stop-fit]')
  await p.waitForSelector('[data-fix-ai]')
  assert.equal(requests.length,2)
  assert.equal((await first()).classFit,undefined)
  assert.match(await p.innerText('#fit-note'),/fit nahi/)
  mode='invalid'
  await click('[data-fix-ai]')
  await p.waitForSelector('#fit-note small')
  assert.match(await p.innerText('#fit-note'),/AI fix apply nahi hua/)
  assert.equal((await first()).classFit,undefined)
  assert.equal((await first()).corrections.classes.value,'1')
  assert.equal(requests.at(-1).projectContext.current.locks.includes('classes'),true)
  mode='wait'
  const inflight=p.waitForRequest(r=>r.url().endsWith('/api/models')&&r.postDataJSON().task==='fields')
  await click('[data-fix-ai]')
  await inflight
  await p.fill('[data-input=students]','18')
  release()
  await p.waitForTimeout(1000)
  assert.equal((await first()).classFit,undefined)
  assert.equal((await first()).corrections.students.value,'18')
  assert.equal(await p.innerText('#fit-note'),'')
  console.log('PASS cancellation, invalid option rejected, no stale reply applied over an edit')

  mode='normal'
  await p.fill('[data-input=students]','40')
  await click('[data-fix-ai]')
  await p.waitForSelector('[data-undo-grid]')
  assert.equal((await first()).corrections.classes.value,'1')
  assert.equal((await first()).classFit.columns,8)
  await click('[data-goto="1"]');await p.fill('[data-input=students]','20')
  await next();await click('details:has(#local-only) > summary');await p.check('#local-only');await p.check('#confirm-boundary');await next()
  await p.waitForSelector('#wizard',{state:'hidden'})
  const m=await p.evaluate(()=>{const s=JSON.parse(localStorage.getItem('cedar-sites-v3'));return s.list[s.active]})
  assert.equal(m.generationSource,'Local planner')
  const classroom=m.floors[0].items.find(o=>o.role==='classroom')
  assert.deepEqual([+classroom.w.toFixed(2),+classroom.d.toFixed(2)],[13.2,13.2])
  assert.deepEqual(m.floors.map(f=>f.items.filter(o=>o.name==='Training chair').length),[40,20])
  assert.ok(m.floors.every(f=>!f.accessIssues.length&&!f.doorIssues.length&&!f.activityChecks.flags.length))
  assert.deepEqual(errors,[])
  console.log('PASS manual Fix by AI, locked count preserved, local two-level rendering, 40 + 20 real seats and door checks')
}finally{await browser.close()}
