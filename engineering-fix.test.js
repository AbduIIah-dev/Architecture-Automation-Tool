import test from 'node:test'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {cafeCase} from './checks/engineering-case.mjs'
import {floorAreas,rectPoints} from './src/geometry.js'
import {doorLeaf,floorStacks,openingsOnPlan} from './src/design.js'
import {generate} from './src/generator.js'
import {network,storeSystems} from './src/services.js'
import {climateReview} from './src/climate.js'
import {checkDoors} from './src/sweeps.js'
import {checkCase} from './src/case-checks.js'
import {combineLoads,supportTrace,checkSchedule,pillarSize,setPillar,coordination} from './src/engineering.js'
import {ruleAudit} from './src/pakistan.js'
import {designRequest,detectProvider,validateLayouts} from './src/models.js'
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,a+' vs '+b)
let fixture
const sample=()=>structuredClone(fixture??=cafeCase(2))
test('Irregular café keeps all seats and reconciles disjoint areas. Compact is opt-in',()=>{
  const m=sample(),compact=cafeCase(2,'compact')
  for(const project of [m,compact]){
    const a=floorAreas(project,1,true),f=project.floors[1]
    near(a.plot,703)
    near(a.enclosed,a.unassigned+a.rooms+a.openZones+a.circulation+a.walls+a.core)
    assert.equal(f.items.filter(o=>o.name==='Café seat').length,12)
    for(const role of ['cafe','prep','washup','storage','washroom'])assert.ok(f.items.some(o=>o.role===role))
    assert.deepEqual(f.doorIssues,[])
    assert.deepEqual(f.accessIssues,[])
    assert.ok(a.largestUnassigned<347.82)
  }
  near(floorAreas(m,1).enclosed,703)
  assert.ok(floorAreas(compact,1).unassigned<150)
  assert.deepEqual(m.plot.points,compact.plot.points)
})
test('Mid-sweep obstacle away from open and closed leaf, stairs and doors checked',()=>{
  const m=sample(),o=openingsOnPlan(m,1).find(d=>d.type==='door'),{a,b0,end}=doorLeaf(m,o)
  const [x,z]=a.map((n,i)=>n+.58*(b0[i]+end[i]-2*n))
  m.floors[1].items.push({id:'block',type:'furniture',x:x-.02,z:z-.02,w:.04,d:.04})
  assert.ok(checkDoors(m,1).some(d=>d.id===o.id&&d.other==='block'))
})
test('Upper offset and missing segment break path. Removing the roof link invalidates through force',()=>{
  const m=sample(),s=m.floors[1].supports[0],id=s.column
  m.brief.technical['Slab kN/m²']=1.5
  s.x+=.4
  near(supportTrace(m,id).levels[1].offset,.4)
  coordination(m,structuredClone(m))
  assert.equal(m.analysis.levels[0].lines[0].knownThroughKN,null)
  assert.ok(m.analysis.levels[1].issues.some(s=>s.includes('offset')))
  assert.ok(m.analysis.levels[0].issues.some(s=>s.includes('soil report')))
  s.x-=.4
  m.floors[1].roofLinks=[]
  coordination(m,structuredClone(m))
  assert.match(supportTrace(m,id).roof,/Missing/)
  assert.equal(m.analysis.levels[0].lines[0].knownThroughKN,null)
  m.floors[0].supports.shift()
  assert.match(supportTrace(m,id).levels[1].issue,/below/)
})
test('Pillar range, density, authored geometry and schedule mismatch',()=>{
  const m=sample(),old=structuredClone(m)
  assert.equal(m.analysis.levels[0].knownKN,null)
  const id=setPillar(m,{start:0,end:0,w:.3,d:.4,x:44,z:16,density:2500},0)
  assert.ok(!floorStacks(m,1).some(o=>o.id===id))
  const c=m.stacks.at(-1)
  near(pillarSize(c).mass,1140);near(pillarSize(c).weight,11.179581)
  storeSystems(m,old)
  near(m.analysis.levels[0].balance.residualKN,0)
  near(m.analysis.levels[0].balance.includedKN,11.179581)
  near(m.analysis.levels[0].lines.find(l=>l.column===id).knownLocalKN,11.179581)
  assert.ok(m.floors[0].supports.some(o=>o.column===id))
  assert.ok(!m.floors[1].supports.some(o=>o.column===id))
  const row={id:m.floors[0].supports.at(-1).id,level:0,x:44,z:16,w:.3,d:.4,case:'A',demandKN:101,capacityKN:100}
  const issues=checkSchedule(m,{origin:'plot',units:'m',rows:[row,row],case:'A'}).join(' ')
  assert.match(issues,/duplicate/);assert.match(issues,/exceeds/);assert.match(issues,/axes/);assert.match(issues,/Outdated/)
  c.locked=true
  assert.throws(()=>setPillar(m,{id},0),/locked/)
})
test('Referenced combination and independent SI checks for the named case only',()=>{
  const factors={'Combination ID':'synthetic','Combination source':'fixture','D factor':1.2,'L factor':1.6}
  const rows=[{caseId:'D',kN:100},{caseId:'L',kN:50}]
  near(combineLoads(rows,factors).kN,200)
  assert.equal(combineLoads([...rows,{caseId:'Roof',kN:null}],factors),null)
  const verification={source:'test',case:'A',effectiveLength:2,minEI:1000,momentKNm:35,compressionBranch:[[0,50],[200,10]],
    footing:{width:2,depth:3,serviceKN:600,serviceMomentKNm:60,allowableKPa:140,soilReference:'test'}}
  const r={level:0,demandKN:100,capacityKN:200,case:'A',verification}
  const checks=checkCase(r)
  near(checks[1].limit,2467.401100272)
  near(checks[2].limit,30);assert.equal(checks[2].status,'Needs attention')
  near(checks[3].action,130)
  verification.footing.serviceMomentKNm=201
  assert.equal(checkCase(r).at(-1).status,'Needs attention')
  verification.case='B';assert.equal(checkCase(r).length,1)
})
test('Route disconnect, outside air, clashing grille and stale reviews on moving tank',()=>{
  const m=sample(),f=m.floors[1]
  f.hvac.intake.links=[]
  const r=f.hvac.routes[0]
  f.hvac.links=f.hvac.links.filter(l=>!r.chain.includes(l.id))
  const [x,z]=r.target
  f.items.push({type:'furniture',id:'tall',h:3,x:x-.15,z:z-.15,w:.3,d:.3})
  const c=climateReview(m,1,network(m,1))
  assert.equal(c.zones.find(z=>z.id===r.room).connected,false)
  for(const key of ['missing outside air','blocked grille'])assert.ok(c.issues.some(s=>s.includes(key)))
  m.brief.loads=[{id:'tank',level:'Roof',type:'Water tank',x:5,z:8,count:1,mass:1800}]
  coordination(m,structuredClone(m));m.reviewRecord={revision:m.analysis.revision}
  const old=structuredClone(m)
  m.brief.loads[0].x=42;coordination(m,old)
  assert.ok(m.analysis.changed.some(o=>o.includes('Water tank')))
  assert.equal(m.reviewRecord.status,'Outdated')
})
test('Actual clause boundaries are gated and traced in candidate generation and editing',()=>{
  const m=sample(),b=m.brief,t=b.technical
  assert.equal(m.ruleAudit.evaluated,0)
  Object.assign(b,{scopeConfirmed:true,scheme:'Synthetic scope'})
  Object.assign(t,{'Land agency':'Synthetic','Project date':'2026-01-01','Scope evidence':'Synthetic review',Exceptions:'Reviewed · none applicable','Occupancy class':'Dining rooms and restaurants','Imposed kN/m²':4.78,'Floor load assumptions and sources':'test'})
  const rejected=generate(m.plot,b)
  assert.ok(rejected.concepts.every(o=>o.flags.some(s=>s.includes('BCP-1607.1-9'))))
  const old=structuredClone(rejected)
  rejected.brief.technical['Imposed kN/m²']=4.79;storeSystems(rejected,old)
  const diningIds=rejected.floors.flatMap(f=>f.items.filter(r=>['cafe','seating'].includes(r.role)).map(o=>o.id))
  assert.ok(diningIds.length>=2)
  assert.deepEqual(rejected.ruleAudit.decisions.filter(x=>x.status==='Applied').map(d=>d.element).sort(),diningIds.sort())
  assert.equal(rejected.ruleAudit.revision,rejected.analysis.revision)
  t['Project date']='2025-08-06';assert.equal(ruleAudit(m).evaluated,0)
  b.authority='LDA';t.City='Lahore'
  m.floors=[{brief:'Residence',items:[{id:'B',type:'room',role:'bedroom',name:'Room',w:.15+8*.3048,d:.15+12.51*.3048}]}]
  assert.equal(ruleAudit(m).decisions.find(r=>r.element==='B').status,'Applied')
  m.floors[0].items[0].d=.15+12.49*.3048
  assert.equal(ruleAudit(m).decisions.find(r=>r.element==='B').status,'Failed')
  t.Exceptions='Special conditions';assert.equal(ruleAudit(m).evaluated,0)
})
test('Provider suggestion is local. Design rejects stale, overlapping and duplicate options',()=>{
  assert.equal(detectProvider('sk-distinction-unknown'),'')
  assert.equal(detectProvider('sk-ant-fixture'),'Claude')
  assert.equal(detectProvider('AIzaFixture'),'Gemini')
  const m=sample(),c=designRequest(m.plot,m.brief)
  assert.throws(()=>validateLayouts({version:2,revision:0},c))
  const options=c.options.map(optionId=>({optionId,reason:'Test',zones:c.rooms.map(r=>({id:r.id,x:5,z:3,arrangement:'original',near:[],door:['East','Left','In'],window:'None',wet:false}))}))
  assert.throws(()=>validateLayouts({version:2,revision:c.revision,units:'m',options},c),/overlaps/)
})

test('Two coordinate options control accepted room locations and a mirrored interior',()=>{
  const {plot,brief:b}=cafeCase(1)
  // This archived proposal uses the v2 room IDs and dimensions.
  b.planningVersion=2
  const c=designRequest(plot,b)
  // Replay the two anonymous options, varying only the second dining arrangement.
  const input=JSON.parse(readFileSync(new URL('./checks/cafe-options.json',import.meta.url)))
  const {options}=input
  options[1].zones[0].arrangement='mirror-x'
  const proposal=validateLayouts(input,c)
  const plans=c.options.map(concept=>generate(plot,{...b,proposal,concept,designTrace:{}}))
  const cafes=plans.map(m=>m.floors[0].items.find(o=>o.role==='cafe'))
  assert.deepEqual(plans.map(m=>m.concept),c.options)
  assert.notEqual(cafes[0].x,cafes[1].x)
  const firstSeat=plans.map(m=>m.floors[0].items.find(o=>o.name==='Café seat'))
  near(firstSeat[0].x-cafes[0].x+firstSeat[1].x-cafes[1].x+firstSeat[0].w,cafes[0].w)
  const duplicate=structuredClone(input)
  duplicate.options[1].zones=structuredClone(options[0].zones)
  assert.throws(()=>validateLayouts(duplicate,c),/Duplicate/)
  const wrong=structuredClone(input)
  wrong.options[1].routes[0].area+=1
  assert.throws(()=>validateLayouts(wrong,c),/area/)
})
