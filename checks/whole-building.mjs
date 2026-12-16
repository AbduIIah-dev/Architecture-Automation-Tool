// Chrome journeys in isolated, disposable libraries. No provider credentials needed.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const url=process.env.CEDAR_URL||'http://127.0.0.1:8001/'
const browser=await chromium.launch({channel:'chrome'})
const errors=[]
async function start(phone=false){
  const p=await browser.newPage({viewport:phone?{width:390,height:840}:{width:1366,height:690},hasTouch:phone,isMobile:phone,reducedMotion:'reduce'})
  p.on('pageerror',e=>errors.push(e.message))
  const click=s=>p.locator(s).first().click(),next=()=>click('#wizard-next')
  const draft=()=>p.evaluate(()=>JSON.parse(sessionStorage.getItem('cedar-setup-'+sessionStorage.getItem('cedar-editing'))).brief)
  p.setDefaultTimeout(45000)
  await p.goto(url)
  await click('#exact');await p.fill('#rect-w',phone?'40':'25');await p.fill('#rect-d',phone?'25':'15.152');await click('#rectangle')
  await next();await p.selectOption('#edge-list','1');await p.selectOption('#edge-context','Road');await next()
  await click('[data-kind="Software House"]');await p.fill('[name=count]','2')
  await p.fill('[data-tech=City]','Karachi')
  await p.selectOption('[name=authority]','SBCA')
  if(phone){
    await p.fill('[data-tech="Project date"]','2026-06-01')
    await p.fill('[data-tech="Society or cantonment"]','PrivateScheme')
    await click('.jurisdiction summary')
    await p.fill('[data-tech="Land agency"]','PrivateAgency')
    await p.fill('[data-tech="Scope evidence"]','PrivateRecord')
    await p.selectOption('[data-tech=Exceptions]',{index:1})
    for(const c of await p.locator('[data-class]').all())await c.selectOption('Office work areas')
    await p.check('[name=scopeConfirmed]')
  }
  await next();await p.waitForSelector('[data-input=people]')
  return {p,click,next,draft}
}
try{
  {
    const {p,click,next}=await start()
    assert.equal(await p.locator('#brief-form textarea,[data-whole],[data-analyze]').count(),0)
    await p.fill('[data-input=people]','50')
    await p.fill('[data-input=managers]','1');await p.fill('[data-input=leads]','1')
    await p.selectOption('[data-scope]','building')
    assert.equal(await p.inputValue('[data-total-people]'),'50')
    for(const i of [0,1])assert.equal(await p.inputValue('[data-allocation="'+i+'"]'),'25')
    await click('[data-suggest=desks]')
    assert.equal(await p.inputValue('[data-input=desks]'),'25')
    await p.reload()
    await click('[data-undo-suggestion=desks]')
    assert.equal(await p.inputValue('[data-input=desks]'),'')
    assert.equal(await p.inputValue('[data-input=managers]'),'1')
    await next()
    assert.equal(await p.inputValue('[data-tech=City]'),'Karachi')
    await p.check('#confirm-boundary');await next()
    await p.waitForSelector('#levels option:nth-child(2),[data-retry]',{state:'attached',timeout:120000})
    if(await p.isVisible('#wizard'))throw Error(await p.innerText('#generation-note'))
    const saved=await p.evaluate(()=>{const l=JSON.parse(localStorage.getItem('cedar-sites-v3'));return l.list[l.active]})
    assert.equal(saved.generationSource,'Local planner')
    for(const f of saved.floors){
      assert.equal(f.items.filter(o=>o.kind==='desk').length,25)
      assert.equal(f.items.filter(o=>o.name==='Task chair').length,25)
      assert.equal(f.doorIssues.length+f.accessIssues.length,0)
    }
    console.log('PASS 378.8 m², manual roles, 25+25 workstations, paired chairs, Undo and reload')
    await p.close()
  }
  {
    const {p,click,draft}=await start(true)
    const profile={ref:'fixture',provider:'Gemini',model:'mock',tested:true}
    let calls=0,release
    const gate=new Promise(r=>release=r)
    await p.route('**/api/models',async route=>{
      const {task,context:c}=route.request().postDataJSON()
      if(task==='status')return route.fulfill({json:profile})
      if(task!=='fields')return route.fulfill({json:{value:{}}})
      const n=++calls
      const {projectContext:ctx,version,areaId,use,revision,floorId}=c
      assert.equal(c.mode,'recommend')
      assert.equal(ctx.regulations.constraints.length,2)
      assert.ok(ctx.regulations.constraints.every(v=>v.id==='BCP-1607.1-23'))
      assert.doesNotMatch(JSON.stringify(c),/Private/)
      assert.equal(ctx.site.entrance,1)
      assert.equal(ctx.allFloors.length,2)
      if(n===1)await gate
      if(n===2)return route.fulfill({status:422,json:{code:'HTTP_429',error:'Quota'}})
      return route.fulfill({json:{model:'mock',value:{version,areaId,revision,use,floorId,reason:'Peak staff',fields:{desks:ctx.peoplePlan.levels[0].total}}}}).catch(()=>{})
    })
    await p.evaluate(q=>{sessionStorage.setItem('cedar-active',q.ref);sessionStorage.setItem('cedar-profiles-v1',JSON.stringify([q]))},profile)
    await p.reload()
    await p.fill('[data-input=people]','20')
    const sent=p.waitForRequest(r=>r.url().endsWith('/api/models')&&r.postDataJSON().task==='fields')
    await click('[data-suggest=desks]');await sent
    await p.fill('[data-input=people]','28')
    release()
    await click('[data-suggest=desks]')
    await p.waitForSelector('[data-local-suggest=desks]')
    assert.match(await p.textContent('#brief-note'),/Rate limited/)
    assert.equal(await p.inputValue('[data-input=desks]'),'')
    await click('[data-suggest=desks]');await p.waitForSelector('[data-undo-suggestion=desks]')
    assert.equal(calls,3)
    assert.equal(await p.inputValue('[data-input=desks]'),'28')
    await p.selectOption('[data-scope]','building')
    await p.fill('[data-total-people]','250')
    await click('[data-goto="1"]')
    await p.selectOption('[data-floor-type]','Training Centre')
    await p.fill('[data-allocation="0"]','180')
    assert.equal(await p.inputValue('[data-allocation="1"]'),'70')
    await p.fill('[data-input=batches]','2')
    await p.fill('[data-input=batchSize]','35')
    await p.fill('[data-input=classes]','2')
    p.once('dialog',d=>d.accept('Focus studio'))
    await click('[data-custom]')
    await p.selectOption('[data-custom-kind]','room')
    assert.equal(await p.inputValue('[data-custom-value]'),'1')
    await p.reload()
    assert.equal(await p.inputValue('[data-floor-type]'),'Training Centre')
    assert.equal((await draft()).levels[1].areas[0].custom[0].name,'Focus studio')
    await click('[data-goto="0"]')
    assert.equal(await p.inputValue('[data-input=desks]'),'180')
    assert.ok(await p.evaluate(()=>document.querySelector('#brief-form').scrollWidth<=innerWidth))
    await p.selectOption('[data-scope]','1')
    await p.fill('[data-input=students]','60')
    await click('[data-goto="0"]')
    assert.equal(await p.inputValue('[data-input=people]'),'180')
    console.log('PASS mobile, scoped rules, private data, stale response, visible failure, retry, 250 split and independent edits')
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
