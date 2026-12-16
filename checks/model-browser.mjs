// Never contact an external model. Only opaque session profile operations
// reach the application backend. All model replies here are synthetic.
import {strict as assert} from 'node:assert'
import {chromium} from 'playwright'
import {readFileSync} from 'node:fs'
const browser=await chromium.launch({channel:'chrome'})
try{
  const ctx=await browser.newContext({reducedMotion:'reduce'});const p=await ctx.newPage();p.setDefaultTimeout(90000)
  const canary='synthetic-credential-do-not-export'
  const errors=[],calls=[],access=[]
  let seed,release,delayed=true,invalid=true,transient=true
  const wait=new Promise(r=>{release=r})
  p.on('pageerror',e=>errors.push(e.message))
  const press=async selector=>{
    await p.focus(selector)
    await p.keyboard.press('Enter')
  }
  const waitForStatus=word=>p.waitForFunction(word=>document.querySelector('#models output')?.textContent.includes(word),word)
  await p.route('**/api/models',async route=>{
    const data=route.request().postDataJSON()
    if(data.task==='test-access')access.push(data.model)
    if(['save','remove','test-design','test-access','test-fields','status','discover','prepare'].includes(data.task)){
      if(data.task==='test-access'&&data.model.startsWith('limited-')){
        return route.fulfill({status:422,json:{error:'Rate limited',code:'HTTP_429',diagnostic:{http:429,retryAfterSeconds:60}}})
      }
      if(data.task==='test-fields'&&data.model==='fixture'&&transient){
        transient=false
        return route.fulfill({status:422,json:{error:'Provider temporarily unavailable',code:'HTTP_503',diagnostic:{http:503,retryableStep:true,retryAfterSeconds:3}}})
      }
      if(data.task==='test-access')return route.fulfill({json:{ticket:'one',value:{suffix:'test'}}})
      if(data.task==='test-fields')return route.fulfill({json:{ticket:'two',value:{fields:{people:7}}}})
      assert.ok(route.request().url().startsWith('http://127.0.0.1:8001/'))
      if(data.task==='discover'&&delayed){
        delayed=false
        await wait
        return route.fulfill({json:{models:['stale']}}).catch(()=>{})
      }
      if(data.task==='test-design'&&invalid&&data.model==='bad'){
        invalid=false
        return route.fulfill({status:422,json:{error:'Unsupported model'}})
      }
      if(data.task==='discover'&&!invalid){
        return route.fulfill({json:{models:['limited-one','limited-two','limited-three','fixture']}})
      }
      if(data.task!=='test-design')return route.fulfill({json:{ref:'mock',ticket:'mock',status:'Tested for design',models:['bad','fixture','fixture','extra'],provider:'OpenAI',base:'https://api.openai.com/v1',model:'fixture'}})
    }
    const ctx=data.context
    assert.ok(!JSON.stringify(ctx).includes(canary))
    assert.ok(!JSON.stringify(ctx).includes('ExamplePerson'))
    if(data.task!=='test-design')calls.push(data.task)
    if(data.task==='fields')return route.fulfill({json:{value:{version:1,revision:ctx.revision,floorId:ctx.floorId,areaId:ctx.areaId,use:ctx.use,fields:{bathrooms:2},reason:'Example only'}}})
    if(data.task==='design'||data.task==='test-design'){
      seed=ctx.fitSeeds
      const value={version:2,revision:ctx.revision,units:'m',options:seed.map(({optionId,zones},j)=>({
        optionId,reason:'Synthetic hypothesis',
        zones:zones.map(({id,x,z,side})=>({id,x,z,arrangement:j?'mirror-x':'original',door:[side||'North','Left','In'],near:[],window:'None',wet:false})),
        routes:ctx.levels.map((_,level)=>({level,area:ctx.rooms.filter(r=>r.level===level).reduce((s,r)=>s+r.width*r.depth,0),walk:[[2,2],[3,3]],services:[[2,2],[2,3]],stairs:[],lifts:[],supports:[]}))
      }))}
      return route.fulfill({json:{value,ticket:'proof',provider:'OpenAI',model:'fixture'}})
    }
    return route.abort()
  })
  await p.goto('http://127.0.0.1:8001/')
  await press('#exact');await press('#rectangle');await press('#wizard-next')
  await p.selectOption('#edge-context','Road')
  await press('#wizard-next');await press('[data-kind=House]');await press('#wizard-next');await press('[data-goto="0"]')
  await p.fill('[data-input=bedrooms]','2');await p.fill('[data-input=people]','4')
  await press('.manage-use summary');p.once('dialog',d=>d.accept('ExamplePerson'));await press('[data-rename]')
  await press('#wizard [data-settings]')
  await p.fill('#secret',canary)
  assert.equal(await p.inputValue('#vendor'),'')
  assert.equal(await p.isDisabled('[data-task=discover]'),true)
  await p.selectOption('#vendor','OpenAI')
  const arrived=p.waitForRequest(r=>r.url().endsWith('/api/models')&&r.postDataJSON().task==='discover')
  await p.check('#confirm-host');await press('[data-task=discover]');await arrived
  assert.ok(await p.isVisible('#key-loaded'))
  assert.equal(await p.inputValue('#secret'),'')
  assert.ok(await p.isDisabled('[data-task=save]'))
  await p.fill('#secret',canary+'1');release()
  await p.check('#confirm-host');await press('[data-task=discover]')
  await waitForStatus('Retrying step 2')
  assert.equal(await p.locator('#check-progress li[data-status=running]').innerText(),'Form')
  assert.equal(await p.locator('#check-progress li[data-status=passed]').count(),1)
  assert.ok(await p.isVisible('#key-loaded'))
  assert.ok(await p.isDisabled('#discovered'))
  assert.ok(await p.isDisabled('[data-task=save]'))
  await p.check('#persist')
  await p.uncheck('#persist')
  await waitForStatus('listed');await p.selectOption('#discovered','fixture')
  assert.equal(await p.locator('#discovered option[value=stale]').count(),0)
  assert.equal(await p.locator('#discovered option[value=bad]').count(),0)
  assert.equal(await p.locator('#check-progress li[data-status=passed]').count(),3)
  assert.ok(await p.isEnabled('[data-task=save]'))
  await press('[data-task=test-design]');await waitForStatus('Planner ready')
  assert.deepEqual(access,['bad','fixture'])
  assert.equal(await p.locator('#discovered option').count(),2)
  assert.ok(await p.isVisible('#more-models'))
  await p.evaluate(()=>{const now=Date.now;Date.now=()=>now()+300000})
  await press('[data-task=test-design]');await waitForStatus('Planner ready')
  assert.deepEqual(access,['bad','fixture','fixture'])
  await press('#replace-key')
  assert.ok(await p.isHidden('#key-loaded'))
  assert.equal(await p.locator('#discovered option').count(),1)
  assert.ok(await p.isDisabled('[data-task=discover]'))
  await p.fill('#secret',canary+'2')
  assert.ok(await p.isDisabled('[data-task=save]'))
  await p.check('#confirm-host');await press('[data-task=discover]');await waitForStatus('Check more')
  assert.deepEqual(access.slice(3),['limited-one','limited-two'])
  assert.match(await p.innerText('#models output'),/Rate limited.*60s/)
  assert.equal(await p.locator('#discovered option').count(),1)
  assert.ok(await p.isDisabled('[data-task=save]'))
  await press('#more-models');await waitForStatus('listed')
  assert.deepEqual(access.slice(3),['limited-one','limited-two','limited-three','fixture'])
  assert.equal(await p.inputValue('#discovered'),'fixture')
  assert.equal(await p.locator('#discovered option').count(),2)
  await press('#more-models');await waitForStatus('Retry after')
  assert.equal(access.length,7)
  await press('[data-task=test-design]');await waitForStatus('Planner ready')
  await p.check('#persist')
  assert.ok(await p.isEnabled('[data-task=save]'))
  await press('[data-task=test-design]');await waitForStatus('Planner ready')
  await press('[data-task=save]');await waitForStatus('Active')
  assert.equal(await p.locator('#secret').count(),0)
  await press('#dismiss')
  await press('[data-suggest=bathrooms]');await p.waitForSelector('[data-undo-suggestion=bathrooms]')
  assert.equal(await p.locator('[data-pick]').count(),0)
  assert.equal(await p.inputValue('[data-input=bathrooms]'),'2')
  await press('#wizard-next');await p.focus('#confirm-boundary');await p.keyboard.press('Space')
  await press('#wizard-next');await p.waitForSelector('#design-choices,[data-retry]');if(await p.locator('[data-retry]').count())throw Error(await p.textContent('#generation-note'));await press('#wizard-next');await p.waitForSelector('#wizard',{state:'hidden',timeout:90000})
  const saved=await p.evaluate(()=>JSON.stringify([localStorage,sessionStorage]))
  assert.ok(!saved.includes(canary))
  const project=await p.evaluate(()=>{const a=JSON.parse(localStorage.getItem('cedar-sites-v3'));return a.list[a.active]})
  const first=seed.find(o=>o.optionId===project.concept).zones[0]
  assert.deepEqual(project.brief.designTrace.placement[0].intent,[first.x,first.z])
  assert.ok(project.brief.designTrace.placement[0].usedAsPreference)
  await press('#editor-steps [data-step="8"]')
  const download=p.waitForEvent('download')
  await press('details:has(> [data-download=concept]) > summary');await press('[data-download=concept]')
  const content=readFileSync(await (await download).path(),'utf8')
  assert.ok(!content.includes(canary))
  await p.reload()
  await p.waitForSelector('#editor-steps')
  assert.match(await p.innerText('header [data-settings]'),/fixture/)
  const other=await p.context().newPage()
  await other.route('**/api/models',r=>r.fulfill({status:422,json:{error:'Session expired'}}))
  await other.goto('http://127.0.0.1:8001/')
  await other.waitForFunction(()=>document.querySelector('header [data-settings]')?.textContent.includes('Reconnect'))
  assert.match(await other.innerText('header [data-settings]'),/fixture/)
  await other.close()
  await press('header [data-settings]')
  await press('#manage summary');await press('[data-remove]');await waitForStatus('Removed')
  assert.match(await p.innerText('header [data-settings]'),/offline/)
  assert.deepEqual(calls,['fields','design'])
  assert.deepEqual(errors,[])
  console.log('PASS keyboard flow, explicit suggestions, simulated design, credential absent from model context, browser storage and export')
}finally{await browser.close()}
