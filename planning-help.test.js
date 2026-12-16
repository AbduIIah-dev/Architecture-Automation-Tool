import {test} from 'node:test'
import assert from 'node:assert/strict'
import {generate} from './src/generator.js'
import {newLevel,readMessage,compileLevels} from './src/guided-brief.js'
import {proposeTarget} from './src/floor-target.js'
import {defaultBrief,programme} from './src/programme.js'
import {checkBuilt,layoutFindings,repairContext} from './src/plan-contract.js'
import {designRequest,coordinateLayouts,compactContext} from './src/models.js'
import {roomProblem,splitCandidate,failureMessage,correctSuggestion} from './src/planning-help.js'

function training(text='30 students 2 classes',count=1){
  const plot={points:count===1?[[0,0],[27,0],[27,16],[0,16]]:[[0,0],[35,0],[35,17],[0,16.5]],north:0,entrance:1,unit:'m',closed:true,
    edges:['Neighbouring building','Road','Park','Open space'].map((context,i)=>({id:'e'+i,context,width:null}))}
  const b={...defaultBrief(),buildingKind:'Training Centre',technical:{},revision:1,levels:Array.from({length:count},()=>newLevel('Training Centre')),loads:[]}
  for(const {areas:[a]} of b.levels){a.text=text;readMessage(a)}
  compileLevels(b);b.target=proposeTarget(plot,b,'proposed')
  return {plot,b}
}

test('Actual reception dimensions persist across seed, compact proposal, geometry and furniture validation',()=>{
  const {plot,b}=training(),seeds=generate(plot,b,null,true)
  const c={...designRequest(plot,b),fitSeeds:seeds,keepClear:seeds[0].core,compactReply:true}
  assert.equal(c.rooms[0].role,'reception')
  const value={version:2,revision:1,units:'m',options:seeds.map((s,i)=>({optionId:s.optionId,reason:'Fixture',
    zones:s.zones.map(({id,x,z})=>({id,x,z,arrangement:i?'mirror-x':'original'}))}))}
  const proposal=coordinateLayouts(value,c,[])
  const result=generate(plot,{...b,proposal})
  const room=result.floors[0].items.find(o=>o.role==='reception')
  assert.deepEqual([room.w,room.d],[6.6,4.8])
  assert.deepEqual(layoutFindings(result),[])
  assert.equal(checkBuilt(result,b)[0].validated.length,programme(b,0).length)
  assert.match(failureMessage(Error('0-0 outside floor 0'),b,0,'0-0'),/had se bahar/)
  assert.match(failureMessage(Error('Missing geometry for 0-0'),b,0,'0-0'),/position nahi/)
})

test('Two sloped training floors keep their stair access and teaching seats after supports are proposed',()=>{
  const {plot,b}=training('35 students 2 classes',2)
  const model=generate(plot,b)
  assert.deepEqual(layoutFindings(model),[])
  assert.equal(checkBuilt(model,b).length,2)
  for(const f of model.floors)assert.equal(f.items.filter(o=>o.name==='Training chair').length,35)
})

test('Automatic class split is a trial only, with matching student counts and no override of a lock or explicit brief',()=>{
  const {b}=training('40 students')
  const a=b.levels[0].areas[0],err=roomProblem(b)
  assert.equal(err.role,'classroom')
  const split=splitCandidate(b,err)
  assert.equal(split.field.value,'2')
  assert.equal(roomProblem(split.trial),undefined)
  assert.equal(a.fields.classes,undefined)
  a.policies.classes='locked'
  assert.equal(splitCandidate(b,err),undefined)
  const explicit=training('40 students 1 class').b
  assert.equal(splitCandidate(explicit,roomProblem(explicit)),undefined)
})

test('Conflicting estimates yield to owner input and automatic repairs use only scoped geometry',()=>{
  const a=newLevel('Software House').areas[0]
  a.fields.managers={value:'8',source:'AI · test'}
  a.corrections.people={value:'4',source:'manual'}
  assert.equal(correctSuggestion(a).key,'managers')
  assert.equal(a.corrections.people.value,'4')
  a.fields.managers={value:'8',source:'explicit'}
  assert.equal(correctSuggestion(a),undefined)
  const issues=layoutFindings({floors:[{items:[],doorIssues:[{id:'entrance',other:'f0-r0-South',message:'private'}]}]})
  const {plot,b}=training(),c=designRequest(plot,b)
  const problem=repairContext(c,issues).problems[0]
  assert.equal(problem.role,'reception')
  assert.equal(problem.opening,'entrance')
  assert.equal(JSON.stringify(problem).includes('private'),false)
  c.existing=[{locked:[{id:'f0-r0',x:4,z:0}]}]
  assert.deepEqual(compactContext(compactContext(c)).locked,[c.existing[0].locked])
})

test('A bad model count gets one context-aware correction without replacing the explicit headcount',async t=>{
  const {modelTask}=await import('./src/models.js')
  const a=newLevel('Software House').areas[0],messages=[]
  a.text='5 people in a software house';readMessage(a)
  a.corrections.desks={value:'4',source:'manual'}
  const old=globalThis.fetch
  t.after(()=>{globalThis.fetch=old})
  globalThis.fetch=async (url,req)=>{
    const {context}=JSON.parse(req.body)
    messages.push(context)
    const {version,revision,floorId,areaId,use}=context
    return Response.json({value:{version,revision,floorId,areaId,use,fields:{managers:messages.length===1?12:2,people:40,desks:50}}})
  }
  const patch=await modelTask(a,null,{ref:'fixture'},new AbortController().signal)
  assert.deepEqual(patch.fields,{managers:'2'})
  assert.deepEqual(messages[1].repair.fields,['managers'])
  assert.equal(messages[1].facts.people.value,'5')
  assert.equal(messages[1].requested.includes('desks'),false)
  assert.equal(patch.repaired,true)
})

test('Planning respects a busy provider delay, then stops, and cancellation interrupts the wait',async t=>{
  const {designProposal}=await import('./src/models.js')
  const old=globalThis.fetch
  t.after(()=>{globalThis.fetch=old})
  const controller=new AbortController(),profile={ref:'fixture',provider:'Gemini',tested:true}
  let count=0
  globalThis.fetch=async ()=>{
    count++
    return Response.json({error:'Busy',code:'HTTP_503',diagnostic:{retryAfterSeconds:1}},{status:422})
  }
  await assert.rejects(designProposal({},profile,controller.signal),/503/)
  assert.equal(count,2)
  const task=designProposal({},profile,controller.signal,{retries:1,attempts:[],onBusy:()=>setTimeout(()=>controller.abort(),20)})
  await assert.rejects(task,/abort/i)
  assert.equal(count,3)
})

test('Tight training floor keeps both classes and a full reception by turning classroom doors towards the aisle',()=>{
  const {plot,b}=training('24 students 2 classes')
  plot.points=[[0,0],[24,0],[24,15],[0,15]]
  b.target=proposeTarget(plot,b,'proposed')
  const model=generate(plot,b)
  const f=model.floors[0]
  assert.deepEqual(layoutFindings(model),[])
  assert.equal(checkBuilt(model,b)[0].validated.length,programme(b,0).length)
  assert.equal(f.items.find(o=>o.role==='reception').w,6.6)
  assert.equal(f.items.filter(o=>o.role==='classroom').length,2)
  assert.equal(f.items.filter(o=>o.name==='Training chair').length,24)
})

test('Deep classrooms and ancillary rooms can share the training floor without dropping storage',()=>{
  const {plot,b}=training('50 students 2 classes')
  plot.points=[[0,0],[30,0],[30,16],[0,16]]
  b.target=proposeTarget(plot,b,'proposed')
  const model=generate(plot,b),f=model.floors[0]
  assert.deepEqual(layoutFindings(model),[])
  assert.equal(checkBuilt(model,b)[0].validated.length,programme(b,0).length)
  assert.equal(f.items.filter(o=>o.name==='Training chair').length,50)
  assert.ok(f.items.find(o=>o.role==='storage'))
  assert.equal(f.items.find(o=>o.role==='reception').w,6.6)
})

test('Training centre fit works with an unfinished storey and retains the shared stair and all bootcamp seats',async()=>{
  const {classGrids,verifiedFit}=await import('./src/planning-help.js')
  const {plot,b}=training('40 student hoa ga or mujha gorund floor par bpotcamp setup banna ha rproper',2)
  plot.points[3][1]=17
  b.levels[1].areas=[]
  compileLevels(b);b.target=proposeTarget(plot,b,'proposed')
  const problem=roomProblem(b)
  assert.match(problem.message,/9.15 × 18 m.*35 × 17 m/)
  const split=splitCandidate(b,problem)
  const seeds=generate(plot,split.trial,null,true)
  assert.equal(verifiedFit(seeds,split.trial,0),true)
  for(const missing of ['stair','classroom','route']){
    const broken=structuredClone(seeds)
    for(const s of broken){
      if(missing==='stair')s.core=[]
      if(missing==='classroom')s.zones=s.zones.filter(z=>z.id!=='0-2')
      if(missing==='route')s.conflicts.push({level:0,issue:'obstructed approach'})
    }
    assert.equal(verifiedFit(broken,split.trial,0),false)
  }
  const options=classGrids(split.trial,0)
  const {trial,layout}=options.find(o=>o.layout.columns===8)
  assert.deepEqual(layout.sizes,[[13.2,13.2]])
  assert.deepEqual(layout.rows,[5])
  assert.deepEqual(layout.groups,[40])
  assert.deepEqual(trial.target.floors,b.target.floors)
  assert.equal(b.levels[0].areas[0].fields.classes,undefined)
  assert.equal(split.trial.levels[0].areas[0].fields.classes.value,'2')
  trial.levels[1]=newLevel('Training Centre')
  const second=trial.levels[1].areas[0]
  second.text='20 students';readMessage(second);compileLevels(trial)
  const model=generate(plot,trial)
  assert.equal(checkBuilt(model,trial).length,2)
  assert.deepEqual(layoutFindings(model),[])
  assert.deepEqual(model.floors.map(f=>f.items.filter(o=>o.name==='Training chair').length),[40,20])
})

test('Seat grid choices respect locked groups, IT workstations, edits and impossible floors',async()=>{
  const {classGrids,clearClassFit}=await import('./src/planning-help.js')
  const {b}=training('40 students')
  const a=b.levels[0].areas[0]
  a.corrections.classes={value:'1',source:'manual'};a.policies.classes='locked'
  a.corrections.teaching={value:'Computer lab',source:'manual'}
  compileLevels(b)
  const candidates=classGrids(b,0)
  assert.ok(candidates.length)
  for(const {layout,trial} of candidates){
    assert.deepEqual(layout.groups,[40])
    const lab=programme(trial,0).find(o=>o.role==='classroom')
    assert.equal(lab.fixtures.filter(o=>o.name==='Task chair').length,40)
    assert.equal(lab.fixtures.filter(o=>o.name.startsWith('Workstation ')).length,40)
    assert.deepEqual(trial.levels[0].areas[0].corrections,a.corrections)
  }
  a.classFit={columns:10}
  clearClassFit(a)
  assert.equal(a.classFit,undefined)
  assert.equal(a.corrections.classes.value,'1')
  b.target.floors[0]=[[0,0],[6,0],[6,6],[0,6]]
  assert.deepEqual(classGrids(b,0),[])
})
