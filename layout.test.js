import test from 'node:test'
import assert from 'node:assert/strict'
import {localFields,briefError} from './src/brief-text.js'
import {defaultBrief,programme} from './src/programme.js'
import {generate} from './src/generator.js'
import {floorAreas} from './src/geometry.js'
import {wallList,validateGeometry} from './src/design.js'
const plot={points:[[0,0],[55,0],[55,25],[0,25]],edges:['Road','Open Ground','Open Ground','Park'].map((context,i)=>({id:'side-'+i,context})),entrance:0,unit:'m',north:0}
const description=text=>({text,fields:localFields(text),method:'local'})
function brief(...texts){const descriptions=texts.map(description);return {...defaultBrief(),type:'Mixed-use',uses:descriptions.map(f=>f.fields.uses.value),descriptions}}
test('manager desks are included in total, private cabins require an explicit request',()=>{
  for(const [text,cabins,total] of [['24 logon ka software house, 2 managers',0,24],['Office for 24 people including two private manager rooms',2,24],['2 managers',0,2]]){
    const rooms=programme(brief(text),0),manager=rooms.filter(r=>r.role==='manager')
    assert.equal(manager.filter(r=>!r.open).length,cabins);assert.equal(manager.flatMap(r=>r.fixtures).filter(o=>o.kind==='desk').length,2)
    assert.equal(rooms.flatMap(r=>r.fixtures).filter(o=>o.kind==='desk').length,total)
  }
  assert.ok(briefError(description('Office with exactly two enclosed rooms and 2 private manager rooms')))
})
test('an exact room limit retains furnished open teams and a reachable lounge',()=>{
  const m=generate(plot,brief('Software house for 24 people including 2 managers. Exactly two enclosed rooms.'))
  const f=m.floors[0]
  assert.equal(f.items.filter(r=>r.type==='room'&&!r.open).length,2)
  for(const r of f.items.filter(o=>o.open)){assert.ok(f.items.some(o=>o.room===r.id));assert.ok(!wallList(m,0).some(w=>w.owner===r.id))}
  assert.deepEqual(f.activityChecks.flags,[]);assert.ok(f.activityChecks.routes.some(r=>r.name.includes('project lounge')))
})
test('both site concepts reconcile net areas, support their upper slab and verify independent café routes',()=>{
  const b=brief('24 logon ka software house hai, jin mein 2 managers hain.','12-seat café with separate evening access.')
  for(const key of ['park','courtyard']){
    const m=generate(plot,{...b,concept:key});assert.equal(m.concept,key);assert.ok(m.concepts.every(c=>c.feasible))
    for(const [i] of m.floors.entries()){validateGeometry(m,i);const a=floorAreas(m,i)
      assert.ok(Math.abs(a.enclosed-a.rooms-a.openZones-a.core-a.walls-a.unassigned-a.circulation)<.01)
      assert.ok(Math.abs(a.plot-a.enclosed-a.roofBelow-a.openLand-a.courtyard)<.01)
    }
    assert.equal(m.floors[1].activityChecks.routes.length,2);assert.ok(m.floors[1].publicRoute)
    assert.ok(floorAreas(m,1).slab<floorAreas(m,0).slab)
    if(key==='courtyard'){assert.equal(m.courtyard.items.length,3);assert.ok(m.floors[0].openings.some(o=>o.id===m.courtyard.door))}
  }
})

test('confirmed irregular floor keeps its boundary and disjoint interior categories',async()=>{
  const {proposeTarget,targetError}=await import('./src/floor-target.js')
  const {ruleChecks}=await import('./src/pakistan.js')
  const {fieldStates}=await import('./src/floor-fields.js')
  const site={...plot,points:[[0,0],[32,0],[32,13],[23,13],[23,22],[0,22]]}
  site.edges=site.points.map((_,i)=>({id:'side-'+i,context:i?'Open Ground':'Road'}))
  const b=brief('Office for 8 people including 2 managers')
  b.concept='arrival';b.descriptions[0].policies={managers:'locked'};b.descriptions[0].corrections={managers:{value:'2',source:'locked'}}
  b.target=proposeTarget(site,b,'existing')
  assert.equal(targetError(b.target),'')
  const m=generate(site,b),a=floorAreas(m,0)
  assert.deepEqual(m.footprint,site.points);assert.equal(a.openLand,0)
  assert.ok(Math.abs(a.rooms+a.openZones+a.walls+a.circulation+a.unassigned+a.core-a.enclosed)<.01)
  assert.equal(fieldStates(b.descriptions[0],'Software House').managers.state,'locked')
  assert.equal(ruleChecks(m,0)[0].status,'Review')
  const changed=structuredClone(b.target);changed.floors[0][0]=[-5,-5];assert.ok(targetError(changed))
})

test('supplied floor coordinates inside an independent site keep upper levels and outdoor land separate',async()=>{
  const {proposeTarget,targetError}=await import('./src/floor-target.js')
  const b=brief('Office for 12 people','Café with 8 seats')
  b.drawnFloors=['5,5; 35,5; 35,20; 5,20','8,8; 28,8; 28,18; 8,18']
  const t=proposeTarget(plot,b,'existing')
  assert.equal(targetError(t),'');assert.deepEqual(t.allowed,plot.points);assert.equal(t.floors[1][0][0],8)
  b.drawnFloors[1]='1,1; 28,8; 28,18';assert.match(targetError(proposeTarget(plot,b,'existing')),/supporting floor/)
})

test('mixed use decisions follow the floor, including locked counts and residential guests',async()=>{
  const {fieldStates}=await import('./src/floor-fields.js')
  const b=brief('Office for 12 people including 2 managers. Pair programming.','Bungalow for a family of 4 with 2 bedrooms, overnight guests and family privacy.')
  b.descriptions[0].corrections={managers:{value:'2',source:'locked'}};b.descriptions[0].policies={managers:'locked'}
  const office=fieldStates(b.descriptions[0],'Mixed Use'),home=fieldStates(b.descriptions[1],'Mixed Use')
  assert.equal(office.managers.state,'locked');assert.equal(home.guestNeeds.value,'overnight guests');assert.equal(home.people.value,'4')
  assert.equal(home.managers,undefined)
  const team=programme(b,0).filter(r=>r.role==='work')
  assert.equal(team.length,5);assert.ok(team.every(r=>r.fixtures.filter(o=>o.kind==='desk').length===2))
  const rooms=programme(b,1);assert.equal(rooms.filter(r=>r.role==='bedroom').length,2)
  assert.ok(rooms.some(r=>r.guestRoom));assert.equal(rooms.find(r=>r.role==='dining').fixtures.filter(o=>o.kind==='chair').length,4)
  assert.equal(localFields('Retail shop for 5 customers').uses.value,'Retail')
  assert.equal(localFields('House with 2 beds').uses.value,'Residence')
  const limited=programme(brief('House with 3 bedrooms and exactly two enclosed rooms'),0)
  assert.equal(limited.filter(r=>r.role==='bedroom'&&!r.open).length,3)
})

test('clinical equipment retains unknown weights and transfers specified masses into the floor load',async()=>{
  const {floorMachines,loadBrief}=await import('./src/programme.js')
  const b=brief('Diagnostics with 2 CT scanners @ 1200 kg each and an ultrasound machine.')
  const equipment=floorMachines(b,0)
  assert.deepEqual(equipment.map(o=>[o.count,o.mass]),[[2,1200],[null,null]])
  assert.equal(loadBrief({brief:b},0).knownMass,2400)
  assert.equal(loadBrief({brief:b},0).unknown,true)
  assert.equal(programme(b,0).flatMap(r=>r.fixtures).filter(o=>o.equipment).length,3)
})

test('a setback upper storey gets a connected stair when the street entrance is outside its polygon',async()=>{
  const {proposeTarget}=await import('./src/floor-target.js')
  const b=brief('Office for 6 people','Small office for 4 people')
  const site={...plot,points:[[0,0],[32,0],[32,22],[0,22]]}
  b.drawnFloors=['3,2;28,2;28,18;3,18','4,3;23,3;23,17;4,17']
  b.target=proposeTarget(site,b,'existing')
  const m=generate(site,b)
  assert.ok(m.core)
  assert.deepEqual(m.floors.map(f=>f.items.filter(o=>o.kind==='desk').length),[6,4])
  assert.ok(m.floors[1].publicRoute?.legs.some(l=>l.kind==='stair'))
  validateGeometry(m,1)
})

test('existing floor uses its supplied boundary and reports the separately measured setback envelope',async()=>{
  const {proposeTarget}=await import('./src/floor-target.js')
  const b=brief('Office for 4 people')
  b.setback=2;b.drawnFloors=['1,1; 31,1; 31,18; 1,18'];b.target=proposeTarget(plot,b,'existing')
  const m=generate(plot,b),areas=floorAreas(m,0)
  assert.equal(areas.enclosed,510)
  assert.equal(areas.buildable,51*21)
  assert.ok(m.issues.some(e=>e.message.includes('entered setback envelope')))
})
