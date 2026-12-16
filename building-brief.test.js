import test from 'node:test'
import assert from 'node:assert/strict'
import {defaultBrief,programme} from './src/programme.js'
import {applyAllocation,prepareBuilding} from './src/building-brief.js'
import {fitBuilding} from './src/brief-fit.js'
import {newLevel,compileLevels,readMessage} from './src/guided-brief.js'
import {planningRules} from './src/pakistan.js'
import {fieldValue} from './src/brief-text.js'
import {buildingTotalProblem} from './src/planning-help.js'
import {compactContext,designRequest} from './src/models.js'
import {snapshotContext} from './src/writing.js'

const message='ground floor par software house bane ga jis ma 50 working peopwel hoa ga include 1 manager 1 lead of team .'
const text='Poori building mein 50 employees including 1 manager and 1 team lead. Ground floor par 1 meeting room.'
const plot=(w=25,d=378.8/w)=>({points:[[0,0],[w,0],[w,d],[0,d]],entrance:1,north:0,closed:true,unit:'m',
  edges:['Neighbouring building','Road','Park','Open space'].map((context,i)=>({id:'e'+i,context,width:null}))})
const brief=(kind='Software House')=>({...defaultBrief(),buildingKind:kind,technical:{},mode:'proposed',
  revision:2,levels:[newLevel(kind),newLevel(kind)],loads:[]})
const proposal=(p,rows)=>({version:1,revision:p.context.revision,reason:'Quiet desks away from the entrance.',
  ruleIds:[],allocations:rows.map((row,i)=>({id:i+'-0',fields:Object.entries(row).map(([key,v])=>({key,value:String(v)}))}))})

test('screenshot draft with building scope counts staff once and preserves its original form until acceptance',()=>{
  const b=brief(),a=b.levels[0].areas[0]
  a.text=message;readMessage(a);a.scope='building'
  compileLevels(b)
  assert.deepEqual(b.floorPeople,[25,25])
  assert.equal(fieldValue(a,'people'),'50')
  const original=structuredClone(b)
  const p=prepareBuilding(plot(),b,message)
  const result=fitBuilding(plot(),p)
  assert.deepEqual(result.buildingPlan.totals,{people:50,managers:1,leads:1,desks:50,meetings:1})
  assert.deepEqual(result.buildingPlan.metrics.map(m=>[m.people,m.desks,m.taskChairs,m.meetings]),[[25,25,25,1],[25,25,25,0]])
  assert.deepEqual(original,b)
  assert.match(result.summary,/meeting chairs/)
})
test('real solver reallocates a difficult 378.8 m² shape without shrinking rooms or changing boundaries',()=>{
  const site=plot(20),p=prepareBuilding(site,brief(),text)
  const r=fitBuilding(site,p)
  assert.ok(r.buildingPlan.adjusted)
  const [a,b]=r.buildingPlan.metrics
  assert.equal(a.desks+b.desks,50)
  assert.equal(a.meetings,1)
  assert.equal(b.meetings,0)
  for(const m of [a,b]){
    assert.equal(m.taskChairs,m.desks)
    assert.ok(Math.abs(m.area.confirmed-378.8)<.01)
    assert.equal(m.area.overlap,0)
  }
  assert.deepEqual(p.brief.target.floors,[site.points,site.points])
})
test('AI counts, meeting chairs and custom rooms influence real geometry with manual edits protected',()=>{
  const b=brief(),a=b.levels[1].areas[0]
  a.corrections.people={value:'20',source:'manual'};a.policies.people='locked'
  a.custom.push({name:'Focus studio',kind:'room',value:'1'})
  const p=prepareBuilding(plot(40,25),b,text)
  const ai=proposal(p,[{people:25,meetingSeats:8},{people:25,meetings:3,managers:5}])
  const r=applyAllocation(p,ai)
  assert.deepEqual(r.floorPeople,[30,20])
  assert.equal(programme(r,0).find(o=>o.role==='meeting').fixtures.filter(o=>o.kind==='chair').length,8)
  assert.ok(programme(r,1).some(o=>o.name==='Focus studio'))
  assert.ok(!programme(r,1).some(o=>['meeting','manager'].includes(o.role)))
  assert.equal(buildingTotalProblem(r),undefined)
  r.levels[1].areas[0].corrections.people.value='30'
  assert.match(buildingTotalProblem(r),/50.*60/)
  assert.throws(()=>applyAllocation(p,{...ai,revision:0}))
  assert.throws(()=>applyAllocation(p,{...ai,ruleIds:['unknown']}))
  assert.throws(()=>applyAllocation(p,proposal(p,[{access:'invalid'},{}])))
})
test('scope and evidence travel with full, compact and writing requests, without raw PII',()=>{
  const b=brief()
  b.scheme='PrivateScheme';b.scopeConfirmed=true;b.authority='SBCA'
  b.technical={City:'Karachi','Society or cantonment':b.scheme,'Land agency':'PrivateAgency','Scope evidence':'PrivateReference',
    'Project date':'2026-06-01',Exceptions:'Reviewed · none applicable','Occupancy class':'Office work areas'}
  const p=prepareBuilding(plot(),b,text+' PrivateIdentity person@example.com')
  assert.equal(p.context.regulations.constraints.length,2)
  const applied=applyAllocation(p),design=designRequest(plot(),applied)
  const contexts=[p.context,snapshotContext(applied,0),design.projectContext,compactContext(design).projectContext]
  for(const c of contexts){
    assert.ok(c.regulations.constraints.every(row=>row.id==='BCP-1607.1-23'&&row.minimumKNm2>0))
    assert.doesNotMatch(JSON.stringify(c),/PrivateScheme|PrivateAgency|PrivateIdentity|PrivateReference|example\.com/)
  }
  b.scopeConfirmed=false
  assert.deepEqual(planningRules(b).constraints,[])
  const home=brief('House')
  Object.assign(home,{authority:'LDA',scheme:'sample',scopeConfirmed:true,technical:{...b.technical,City:'Lahore'}})
  assert.ok(planningRules(home).constraints.some(row=>row.role==='bedroom'&&row.clearAreaFt2===100))
  home.technical.Exceptions='Special conditions'
  assert.deepEqual(planningRules(home).constraints,[])
})
test('explicit floor totals, whole desks, student allocation and contradictions',()=>{
  const p=prepareBuilding(plot(),brief(),'50 employees, 40 desks. Ground floor par 20 employees. First floor par 1 meeting room.')
  const r=applyAllocation(p)
  assert.deepEqual(r.floorPeople,[20,30])
  assert.deepEqual(r.levels.map(l=>+fieldValue(l.areas[0],'desks')),[16,24])
  assert.deepEqual(r.levels.map(l=>+fieldValue(l.areas[0],'meetings')),[0,1])
  const training=applyAllocation(prepareBuilding(plot(),brief('Training Centre'),'40 students'))
  assert.deepEqual(training.levels.map(l=>fieldValue(l.areas[0],'students')),['20','20'])
  assert.throws(()=>prepareBuilding(plot(),brief(),'50 floors and 25 people'),/50/)
  assert.throws(()=>prepareBuilding(plot(),brief(),'1 employee and 2 managers'),/Manager/)
  assert.throws(()=>applyAllocation(prepareBuilding(plot(),brief(),'20 employees. Ground floor 25 employees.')),/match/)
})

test('shallow 35 × 17 m café keeps all 32 customer seats and the requested boundary',()=>{
  const b=brief('Café');b.levels.pop()
  const site=plot(35,17)
  const {buildingPlan}=fitBuilding(site,prepareBuilding(site,b,'Café with 32 seats'))
  assert.equal(buildingPlan.metrics[0].covers,32)
  assert.equal(buildingPlan.metrics[0].area.confirmed,595)
})
test('a declared office rate below the scoped row cannot become an accepted suggestion',()=>{
  const b=brief()
  b.scheme='Synthetic';b.scopeConfirmed=true;b.authority='SBCA'
  b.technical={City:'Karachi','Land agency':'Synthetic','Scope evidence':'Synthetic',
    'Project date':'2026-06-01',Exceptions:'Reviewed · none applicable','Occupancy class':'Office work areas',
    'Imposed kN/m²':'0.5','Floor load assumptions and sources':'Fixture'}
  assert.throws(()=>fitBuilding(plot(),prepareBuilding(plot(),b,text)),/BCP-1607\.1-23/)
})
test('a whole-company desk count is split once with a visible occupancy assumption',()=>{
  const p=prepareBuilding(plot(),brief(),'Software house, 30 workstations')
  assert.equal(p.deskBasis,true)
  assert.deepEqual(applyAllocation(p).floorPeople,[15,15])
})
