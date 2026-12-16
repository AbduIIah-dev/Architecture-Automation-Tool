import fs from 'node:fs'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {spawnDesign} from '../src/design.js'
import {ruleChecks} from '../src/pakistan.js'
import {floorAreas} from '../src/geometry.js'
const scenario=process.argv[2],out='checks/floor-review/',url='http://127.0.0.1:8001/'
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--use-gl=angle','--use-angle=gl','--ozone-platform=x11']})
const p=await browser.newPage({viewport:{width:1366,height:768}}),l=s=>p.locator(s),click=s=>l(s).click(),next=()=>click('#wizard-next')
p.setDefaultTimeout(15000)
const errors=[];p.on('pageerror',e=>errors.push(e.message))
const write=(name,data)=>fs.writeFileSync(out+name+'.json',JSON.stringify(data,null,2))
const model=()=>p.evaluate(()=>{const a=JSON.parse(localStorage.getItem('cedar-sites-v3'));return a.list[a.active]})
const shot=(name,s='#board')=>l(s).screenshot({path:out+name+'.png'})
const read=name=>JSON.parse(fs.readFileSync(out+name+'.json'))
const selectObj=async(name)=>{await l('#objects').evaluate(e=>{for(let t=e;t;t=t.parentElement)if(t.tagName==='DETAILS')t.open=true});await l('#objects').getByRole('button',{name,exact:true}).first().click()}
const imp=async(file,name)=>{await l('#project-file').setInputFiles(file);await p.waitForFunction(n=>document.getElementById('name')?.textContent===n,name,{timeout:30000})}
const workplace='24 people in total, including 2 managers. Design the entire confirmed floor. Clients visit the office. Let Cedar decide the furniture arrangement.'
async function create(kind,texts,pilot=false){
  await click('#site-fields summary');await l('#rect-w').fill('45');await l('#rect-d').fill('29');await click('#rectangle');await next()
  await l('#edge-list').selectOption('0');await l('#edge-context').selectOption('Road');await next()
  await l('[name=buildingKind]').selectOption(kind);await l('[name=count]').fill(String(texts.length));await l('[name=count]').press('Tab')
  await l('[name=name]').fill('Floor review '+scenario)
  for(const [i,t] of texts.entries())await l('[data-text="'+i+'"]').fill(t)
  if(kind==='Software House'){await l('.field-controls summary').first().click();await l('[data-policy=managers]').first().selectOption('locked');await l('[name=concept]').selectOption('arrival')}
  if(pilot){await l('summary').filter({hasText:'Pakistan jurisdiction and scheme'}).click();await l('[name=authority]').selectOption('LDA');await l('[name=scheme]').fill('LDA jurisdiction, test plot under the selected general building regulations');await l('[name=scopeConfirmed]').check()}
  await l('#confirm-boundary').check();await next()
  await p.waitForFunction(()=>!document.querySelector('#wizard').open||!document.querySelector('#wizard-next').disabled,null,{timeout:300000})
  if(await l('#wizard').evaluate(d=>d.open))throw Error('Setup stopped: '+await l('#site-error').innerText()+' · '+await p.locator('#brief-form :invalid').evaluateAll(es=>es.map(e=>e.name||e.id||e.tagName).join(', ')))
  const m=await model();write(scenario,m);return m
}
async function journey(m,roles){
  await click('[data-mode=walk]');await l('#world canvas').waitFor();await click('#street-arrival')
  const seen=[]
  for(const role of roles){const r=m.floors[0].items.find(o=>o.role===role);assert.ok(r,role);await l('#jump-room').selectOption(r.id);await click('#visitor-walk');await p.waitForFunction(()=>['blocked','arrived'].includes(document.querySelector('#world').dataset.tour),null,{timeout:110000});const status=await l('#world').getAttribute('data-tour');seen.push({room:r.name,status});assert.equal(status,'arrived',r.name)}
  await shot(scenario+'-journey','#world');return seen
}
try{
  await p.goto(url)
  if(scenario==='specialist'){
    await p.route('**/api/brief/status',r=>r.fulfill({json:{available:false}}))
    const m=await create('Other',['Ceramic conservation laboratory. Staff inspect ceramics and pack them for storage.'])
    const f=m.floors[0],d=m.brief.descriptions[0],source=d.research.find(s=>s.action==='padded-handling')
    assert.ok(source,'Expected retrieved conservation guidance');assert.ok(source.activityTerms.includes('inspection'))
    assert.ok(f.items.some(o=>o.name==='Padded handling bench'));assert.ok(f.items.some(o=>o.name==='Padded transport box storage'))
    write('specialist-result',{brief:d.text,use:f.brief,references:d.research,fixtures:f.items.filter(o=>/padded/i.test(o.name)).map(o=>o.name),errors})
  }else if(scenario==='equipment'){
    await p.route('**/api/brief/status',r=>r.fulfill({json:{available:false}}))
    const m=await create('Hospital/Clinic',['Diagnostics with 2 CT scanners @ 1200 kg each and an ultrasound machine.'])
    const f=m.floors[0],devices=f.items.filter(o=>o.equipment)
    assert.equal(devices.length,3);assert.equal(f.structuralBasis.unknownEquipment.length,1)
    assert.ok(Math.abs(f.structuralBasis.knownEquipmentDeadLoadKN-23.53596)<.0001)
    assert.deepEqual(devices.map(o=>o.mass),[1200,1200,null])
    write('equipment-result',{brief:m.brief.descriptions[0].text,proposed:devices.map(o=>({name:o.name,mass:o.mass,quantityConfirmed:o.quantityConfirmed,dimensions:o.dimensionStatus})),engineering:f.structuralBasis,errors})
  }else if(scenario==='mixed-decisions'){
    // Explicitly exercise unavailable-provider handling with two different floor uses.
    await p.route('**/api/brief/status',r=>r.fulfill({json:{available:false}}))
    const m=await create('Mixed Use',[
      'Office for 12 people including 2 managers. Pair programming.',
      'Bungalow for a family of 4, 2 bedrooms, overnight guests and family privacy.'
    ])
    const [a,b]=m.brief.descriptions
    assert.equal(a.method,'local');assert.equal(b.method,'local')
    assert.equal(a.fieldStates.managers.value,'2');assert.equal(b.fieldStates.bedrooms.value,'2');assert.equal(b.fieldStates.managers,undefined)
    const rooms=m.floors[1].items,guest=rooms.find(o=>o.name==='Guest bedroom')
    assert.ok(guest&&!guest.open);assert.equal(rooms.filter(o=>o.name==='Dining chair').length,4)
    assert.deepEqual(m.floors[1].activityChecks.flags,[])
    assert.ok(m.floors[1].activityChecks.routes.some(r=>r.name==='Cooking → family dining'))
    await l('#levels button').nth(1).click();await shot('family-floor')
    await click('#edit-brief');await next();await next()
    assert.equal(await l('[data-policy="managers"][data-floor="0"]').count(),1)
    assert.equal(await l('[data-policy="bedrooms"][data-floor="1"]').count(),1)
    assert.equal(await l('[data-policy="managers"][data-floor="1"]').count(),0)
    write('mixed-decisions-result',{briefs:m.brief.descriptions.map(d=>d.text),workPattern:a.fieldStates.workPattern,managers:a.fieldStates.managers,guestRoom:guest.name,privateBedrooms:rooms.filter(o=>o.role==='bedroom'&&!o.open).length,diningSeats:rooms.filter(o=>o.name==='Dining chair').length,routes:m.floors[1].activityChecks.routes.map(r=>r.name),errors})
  }else if(scenario==='air-trace'){
    await p.addInitScript(()=>{window.__THREE_DEVTOOLS__=new EventTarget();window.__THREE_DEVTOOLS__.addEventListener('observe',e=>{if(e.detail.isScene)window.cedarScene=e.detail})})
    await p.reload();await click('#open-library');const m=read('retention');await imp(out+'retention.json',m.name)
    const room=m.floors[1].items.find(o=>o.role==='cafe');await l('#levels button').nth(1).click();await selectObj(room.name);await click('#trace-room')
    await click('[data-mode=orbit]');await l('#world canvas').waitFor();await p.waitForFunction(()=>!!window.cedarScene)
    const highlighted=await p.evaluate(()=>{const ids=[];window.cedarScene.traverse(o=>{if(o.userData.airLink&&o.children.some(m=>m.userData.originalMaterial))ids.push(o.userData.airLink)});return ids})
    const chain=m.floors[1].hvac.routes.find(r=>r.room===room.id).chain
    for(const link of chain)assert.ok(highlighted.includes('supply/'+link),link)
    await shot('upper-air-trace','#world');write('air-trace-result',{room:room.name,chain,highlighted,errors})
  }else if(scenario==='existing'){
    await click('#site-fields summary');await l('#rect-w').fill('32');await l('#rect-d').fill('22');await click('#rectangle');await next();await l('#edge-context').selectOption('Road');await next()
    await l('[name=count]').fill('2');await l('[name=count]').press('Tab');await l('[name=name]').fill('Existing floor and roof terrace')
    await l('[data-text="0"]').fill('Office for 6 people');await l('[data-text="1"]').fill('Small office for 4 people')
    await l('[name=boundaryMode]').selectOption('existing');await l('[data-outline="0"]').fill('3,2;28,2;28,18;3,18');await l('[data-outline="1"]').fill('4,3;23,3;23,17;4,17');await l('[data-terrace="1"]').check()
    assert.equal(await l('#confirm-boundary').isChecked(),false);await l('#confirm-boundary').check();await next();await l('#wizard').waitFor({state:'hidden',timeout:300000})
    const m=await model(),areas=m.floors.map((_,i)=>floorAreas(m,i));assert.equal(areas[0].enclosed,400);assert.equal(areas[1].enclosed,266);assert.equal(areas[1].terrace,134);assert.equal(areas[1].roofBelow,0);assert.equal(areas[0].openLand,304);assert.ok(m.floors[0].hvac.ceilingCheck)
    const desks=m.floors.map(f=>f.items.filter(o=>o.kind==='desk').length)
    assert.ok(m.core);assert.deepEqual(desks,[6,4])
    assert.ok(m.floors[1].publicRoute.legs.some(leg=>leg.kind==='stair'))
    await l('#levels button').nth(1).click();await shot('supplied-upper-floor')
    write('existing-result',{desks,stair:m.core,upperRoute:m.floors[1].publicRoute.legs.map(leg=>leg.kind),areas,confirmed:m.brief.target,engineering:m.floors.map(f=>f.hvac.ceilingCheck),errors})
  }else if(scenario==='training'||scenario==='hospital'){
    const m=scenario==='training'?await create('Training Centre',['Ground floor par 20 students ka IT training centre hai. Do classes ek saath chalengi.']):await create('Hospital/Clinic',['Hospital OPD with 2 clinicians and 8 waiting seats. Patients visit the reception, wait and then see a clinician.'])
    const rooms=m.floors[0].items.filter(o=>o.type==='room');console.log(rooms.map(r=>[r.role,r.name]))
    await shot(scenario+'-plan');const seen=await journey(m,scenario==='training'?['reception','classroom']:['waiting','consult'])
    write(scenario+'-result',{seen,research:m.brief.descriptions[0].research,referenceFixtures:m.floors[0].items.filter(o=>o.reference),unknownRules:ruleChecks(m,0),errors})
  }else if(scenario==='pilot'){
    let m
    if(process.argv.includes('--resume')){
      m=read('pilot');await click('#open-library');await imp(out+'pilot.json',m.name);m=await model()
    }else m=await create('House',['House for 4 people with 2 bedrooms. Guests enter the living room.'],true)
    const checks=ruleChecks(m,0)
    const applied=checks.find(c=>c.clause&&c.status==='Pass')
    assert.ok(applied,'Expected a verified numerical room rule to pass')
    const rules=l('#review details').filter({has:p.getByText('Pakistan planning checks',{exact:true})}).last()
    await rules.locator('summary').first().click()
    assert.ok((await rules.innerText()).includes(applied.message))
    await shot('pilot-review','#review');write('pilot-result',{checks,displayedRule:applied.message,errors})
  }else if(scenario==='retention'){
    let m
    if(process.argv.includes('--resume')){
      m=read('retention');await click('#open-library');await imp(out+'retention.json',m.name)
    }else m=await create('Software House',[workplace,'First floor par 12-seat public café hai. Shaam ko alag khula rahega.'])
    const counter=m.floors[0].items.find(o=>o.kind==='counter')
    await selectObj(counter.name);await l('#details summary').filter({hasText:'Exact properties'}).click();await l('#props [name=name]').fill('Front counter edited by user');await click('#props button')
    const edited=await model();assert.ok(edited.floors[0].items.some(o=>o.name==='Front counter edited by user'))
    await click('#edit-brief');await next();await next();await click('[data-meeting]');await next();await l('#wizard-next').filter({hasText:'Apply preview'}).waitFor({timeout:300000});await next();await l('#wizard').waitFor({state:'hidden'});await p.reload()
    const after=await model(),meeting=f=>f.items.find(o=>o.kind==='table'&&f.items.some(r=>r.id===o.room&&r.role==='meeting'))
    assert.equal(after.brief.descriptions[0].corrections.managers.value,'2');assert.deepEqual(after.floors[1].items,edited.floors[1].items);assert.deepEqual(after.floors[1].openings,edited.floors[1].openings);assert.deepEqual(after.floors[0].items.find(o=>o.id===counter.id),edited.floors[0].items.find(o=>o.id===counter.id));write('retention-debug',{before:meeting(edited.floors[0]),after:meeting(after.floors[0]),prior:edited.brief.descriptions[0].meetingRevision,revision:after.brief.descriptions[0].meetingRevision});assert.notEqual(meeting(after.floors[0]).shape||'rectangle',meeting(edited.floors[0]).shape||'rectangle')
    write('retention-result',{manager:after.brief.descriptions[0].corrections.managers,manual:after.floors[0].items.find(o=>o.id===counter.id),otherFloorObjects:after.floors[1].items.length,oldMeeting:meeting(edited.floors[0]),newMeeting:meeting(after.floors[0]),areas:floorAreas(after,0),errors})
  }else{
    await click('#open-library')
    if(scenario==='same-camera'){
      const m=read('before');await imp(out+'before.json',m.name);await click('[data-mode=walk]');await l('#world canvas').waitFor();await click('#street-arrival');await p.waitForTimeout(2000);await shot('after-same-street','#world');await l('#jump-room').selectOption(m.floors[0].items.find(r=>r.role==='reception').id);await click('#jump');await shot('after-same-reception','#world')
    }else{
      const m=read('retention'),f=m.floors[0],room=f.items.find(o=>o.role==='meeting'),col=m.stacks.find(o=>o.type==='column')
      await imp(out+'retention.json',m.name);await p.reload();assert.deepEqual((await model()).floors,m.floors)
      await click('[data-mode=walk]');await l('#world canvas').waitFor();await l('#jump-room').selectOption(room.id);await click('#jump')
      const expected=spawnDesign(m,0,room.id)
      await p.waitForFunction(q=>{const v=document.getElementById('world').dataset;return Math.hypot(+v.walkX-q[0],+v.walkZ-q[1])<.05},expected)
      await shot('reopened-walk','#world');await click('[data-mode=plan]')

      await selectObj(room.name);await click('#trace-room');assert.match(await l('#details').innerText(),/connected/);await shot('airflow-plan');const supply=f.hvac.routes.find(t=>t.room===room.id)
      await l('[data-layer=structure]').check();await selectObj(col.name);await l('#details summary').filter({hasText:'Related floors'}).click();const aligned=await l('#details').innerText();await shot('support-path','#details')
      await click('#print-draft');await l('#sheet-dialog[open]').waitFor();assert.equal(await l('#sheet-preview .sheet').count(),m.floors.length);await p.pdf({path:out+'concept-sheets.pdf',printBackground:true,preferCSSPageSize:true});await click('#close-sheets')
      const damaged=structuredClone(m);damaged.name+=' — test copy';const route=damaged.floors[0].hvac.routes.find(t=>t.room===room.id),cut=route.chain[0];damaged.floors[0].hvac.links=damaged.floors[0].hvac.links.filter(e=>e.id!==cut);damaged.floors[1].supports[0].x+=.8;write('disconnected-offset-copy',damaged)
      await imp(out+'disconnected-offset-copy.json',damaged.name);await selectObj(room.name);const disconnected=await l('#details').innerText();assert.match(disconnected,/disconnected from its source/);await shot('disconnected','#details');await l('#levels button').nth(1).click();const offset=await l('#review').innerText();assert.match(offset,/not vertically aligned/);await shot('misaligned','#review')
      const old='checks/revision/Hospital 1.json',legacy=JSON.parse(fs.readFileSync(old));await imp(old,legacy.name);await click('#print-draft');await l('#sheet-dialog[open]').waitFor();const legacySheets=await l('#sheet-preview .sheet').count();assert.equal(legacySheets,legacy.floors.length)
      write('coordination-result',{reopenedWalk:{room:room.id,position:expected},supply,returnAir:f.hvac.returnAir.routes.find(t=>t.room===room.id),aligned,cut,disconnected,offset:offset.match(/Column [^\n]*not vertically aligned[^\n]*/)?.[0],legacy:legacy.name,legacySheets,errors})
    }
  }
  assert.deepEqual(errors,[]);console.log(scenario,'PASS')
}catch(e){console.error(scenario,e.message,await l('#site-error').textContent().catch(()=>''),errors);process.exitCode=1}finally{await browser.close()}
