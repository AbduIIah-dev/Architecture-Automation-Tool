import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {buildStreet} from './src/site-scene.js'
import {readLibrary,libraryKey} from './src/library.js'
import {frontages,reversePlot,dragStreet,migratePlot,resizeStreet,reverseStreet} from './src/frontage.js'
import {suggestionError,compileLevels,newArea,readMessage} from './src/guided-brief.js'
import {assess} from './src/navigation.js'
import {generate} from './src/generator.js'
import {defaultBrief,programme} from './src/programme.js'
import {proposeTarget} from './src/floor-target.js'
import {floorAreas,rectPoints} from './src/geometry.js'
import {solveFrame,projectFrame} from './src/frame.js'
import {beamCase,wallFit,checkSchedule,register} from './src/engineering.js'
import {heatBalance,climateReview} from './src/climate.js'
import {designProposal,designRequest,validateProposal} from './src/models.js'
import {network,storeSystems} from './src/services.js'
import {blueprint} from './src/plan.js'
import {applicableSources} from './src/pakistan.js'
const fixture=JSON.parse(readFileSync('checks/cedar-acceptance.json'))
const near=(v,expected)=>assert.ok(Math.abs(v-expected)<1e-7,v+' vs '+expected)
const plotFor=(w,d)=>({points:[[0,0],[w,0],[w,d],[0,d]],north:0,entrance:0,unit:'m',closed:true,edges:['Road','Park','Open Ground','Unspecified'].map((context,i)=>({id:'e'+i,context,width:i===0?7:null}))})
function create(type,plot,floors){
  const b={...defaultBrief(),buildingKind:type,technical:{},revision:1,levels:[],loads:[]}
  b.levels=floors.map(([type,text],i)=>{
    const a=newArea(type)
    a.text=text;readMessage(a)
    return {id:'level-'+i,areas:[a],index:0}
  })
  compileLevels(b);b.target=proposeTarget(plot,b,'proposed')
  return b
}
test('Road fixture · signed, pinned, directed endpoints, legacy migration and world transforms',()=>{
  const p=plotFor(60,42),e=p.edges[0]
  e.width=24
  migratePlot(p)
  const check=i=>assert.deepEqual([e.s0,e.s1],fixture.road.edits[i].expected)
  Object.assign(e,resizeStreet(e,35));check(0)
  Object.assign(e,dragStreet(frontages(p)[0],'start',5,0));check(1)
  e.pin='end';Object.assign(e,resizeStreet(e,20));check(2)
  Object.assign(e,reverseStreet(e,60));check(3)
  assert.equal(e.pin,'start')
  Object.assign(e,dragStreet(frontages(p)[0],'body',-5,7));check(4);assert.equal(e.width,24)
  const old=plotFor(60,42);old.edges[0].length=95;old.edges[0].offset=0
  migratePlot(old);migratePlot(old)
  assert.deepEqual([old.edges[0].s0,old.edges[0].s1],fixture.home.site.northRoad.sFt)
  for(const pts of [[[0,0],[3,4],[-1,7],[-4,3]],[[3,4],[0,0],[-4,3],[-1,7]]]){
    const f=frontages({...plotFor(3,4),points:pts})[0]
    near(dragStreet(f,'end',1.2,1.6).s1,pts[0][0]?3:7)
    near(f.depth,7)
  }
})
test('Independent beam benchmarks and SI thermal balance',()=>{
  const result=beamCase(6,10,[],30000)
  near(result.leftKN,30);near(result.rightKN,30);near(result.peakKNm,45);near(result.midspanM,.005625)
  const centred=beamCase(4,0,[{x:2,kN:12}],20000)
  near(centred.midspanM,.0008);near(centred.peakKNm,12)
  const load=beamCase(5,0,[{x:1,kN:10}]);near(load.leftKN,8);near(load.rightKN,2)
  assert.ok(heatBalance({}).missing.includes('solarW'))
  const thermal=heatBalance({shellWK:50,summerC:34,winterC:0,coolC:24,heatC:20,solarW:150,lightingW:100,equipmentW:50,peopleSensibleW:0,peopleLatentW:10,outsideLs:0,infiltrationLs:0,humidityDelta:0,exhaustLs:0})
  near(thermal.heatingW,1000);near(thermal.sensibleW,800);near(thermal.latentW,10)
})
test('Home, rental and roof changes leave unknown evidence visible',()=>{
  const plot=plotFor(60*.3048,42*.3048)
  Object.assign(plot.edges[0],{width:24*.3048,roadLength:95*.3048,offset:0})
  migratePlot(plot)
  const b=create('House',plot,fixture.home.floors.map(o=>['House',o.message]))
  const a=b.levels[0].areas[0];a.corrections.bedrooms={value:'3',source:'manual'};a.policies.bedrooms='locked'
  a.text+=' Pantry bhi chahiye.';readMessage(a);compileLevels(b)
  b.loads=[{id:'tank',type:'Water tank',count:1,mass:null,level:'Roof',x:4.8768,z:4.2672}]
  assert.equal(programme(b,0).filter(r=>r.role==='bedroom').length,3)
  assert.ok(programme(b,0).some(r=>r.name==='Pantry'))
  const m=generate(plot,b)
  assert.equal(m.floors[0].items.filter(o=>o.role==='bedroom').length,3)
  assert.ok(m.floors[0].items.some(r=>r.name==='Pantry'))
  assert.deepEqual(m.issues,[])
  assert.equal(m.floors[1].access.public,'independent')
  assert.ok(m.floors[1].publicRoute)
  assert.ok(m.analysis.levels[1].issues.some(s=>s.includes('mass')))
  const previous=structuredClone(m)
  m.brief.loads[0].x=12.192;m.brief.technical['Future floors']=1;m.brief.floorPeople[0]=1
  storeSystems(m,previous)
  assert.equal(m.analysis.history[0].state,'Outdated')
  assert.ok(m.analysis.changed.length>=2)
  assert.equal(m.analysis.levels[0].designBasis,previous.analysis.levels[0].designBasis)
  const sheet=blueprint(m,0,{architecture:true})
  assert.match(sheet,/Road /)
  m.plot.unit='ft'
  assert.match(blueprint(m,0,{architecture:true}),/Road \[-17.5, 77.5\] ft/)
  m.schedule={origin:'plot',units:'m',rows:[]}
  m.reviewRecord={revision:m.analysis.revision,scope:'Structure',status:'Pending'}
  const prior=structuredClone(m)
  m.brief.loads[0].mass=1000
  m.brief.technical['Slab kN/m²']='1.5'
  storeSystems(m,prior)
  near(m.analysis.levels[1].rows.find(o=>o.id==='tank').kN,9.80665)
  near(m.analysis.levels[0].balance.residualKN,0)
  assert.equal(m.reviewRecord.status,'Outdated')
  assert.equal(m.scheduleStatus,'Outdated')
  const upper=m.floors[1]
  upper.beams.push({from:'missing',to:'missing',span:6})
  assert.ok(register(m,1).issues.some(s=>s.includes('unsupported span')))
  assert.ok(register(m,1).issues.some(s=>s.includes('soil report')))

})
test('Office and independent café · scoped capacity and physical route',()=>{
  const plot=plotFor(40,32),b=create('Other',plot,[['Software House',fixture.mixed.floors[0].message],['Café','40 seats, independent entrance']])
  assert.equal(b.floorPeople[0],25)
  const m=generate(plot,b)
  assert.equal(m.floors[0].items.filter(o=>o.kind==='desk').length,20)
  assert.equal(m.floors[1].items.filter(o=>o.name==='Café seat').length,40)
  assert.ok(m.floors[1].publicRoute?.legs.some(l=>l.kind==='stair'))
  assert.ok(m.floors[1].access.entrance)
  assert.ok(m.floors[0].openings.some(o=>o.tenantLevel===1))
  const f=m.floors[1],g=structuredClone(f.hvac)
  g.links=[];f.hvac=g
  assert.ok(network(m,1).routes.some(o=>!o.connected))
  assert.ok(climateReview(m,1,g).issues.some(s=>s.includes('unserved')))
  assert.ok(f.climate.zones.every(z=>z.control==='Independent tenant control'))
  const schedule={origin:'plot',units:'m',case:'A',rows:Array(2).fill({id:'X',level:1,x:-1,z:5,demandKN:2,capacityKN:1})}
  const errors=checkSchedule(m,schedule).join(' ')
  for(const key of ['duplicate','outside','case','exceeds','below','count'])assert.match(errors,new RegExp(key))
  f.supports[0].x+=.8
  assert.ok(register(m,1).issues.some(x=>x.includes('offset')))
  assert.equal(wallFit({x:0,z:0,w:.38,d:.38},[{kind:'solid',p:[0,0],q:[10,0]}]).fit,'Partly projecting')
})
test('OPD 1105 m² alternatives and polygon ledger conserve each level',()=>{
  const p=plotFor(...fixture.opd.syntheticRectangleM)
  const b=create('Hospital',p,fixture.opd.floors.map(f=>['OPD',f.consultations+' consultations, '+f.waitingSeats+' waiting seats']))
  const m=generate(p,b)
  assert.equal(m.concepts.length,2)
  for(const [i,f] of m.floors.entries()){
    const a=floorAreas(m,i,true)
    assert.match(blueprint(m,i,{architecture:true}),/Unassigned/)
    near(a.enclosed,1105);near(a.core+a.rooms+a.openZones+a.walls+a.circulation+a.unassigned,1105)
    assert.equal(m.concepts.find(c=>c.key===m.concept).measures[i].waitingSeats,fixture.opd.floors[i].waitingSeats)
    assert.equal(f.items.filter(o=>o.role==='consult').length,fixture.opd.floors[i].consultations)
  }
  console.log('OPD surplus and largest pockets',m.concepts.map(c=>[c.key,c.floors.map(f=>[f.unassigned,f.largestUnassigned])]).flat(3))
})
test('Model geometry influences placement, rejects invented IDs, and omits raw private text',()=>{
  const plot=plotFor(33,27),b=create('House',plot,[['House','2 bedrooms. Private occupant Foo.']])
  b.technical.City='Karachi';b.authority='SBCA'
  const request=designRequest(plot,b)
  assert.ok(!JSON.stringify(request).includes('Foo'))
  assert.ok(!applicableSources(b).some(r=>r.id.includes('LDA')))
  const room=request.rooms[0]
  const p={...Object.fromEntries("adjacency circulation openings furniture facade services support tradeoffs assumptions questions".split(" ").map(k=>[k,"synthetic"])),version:1,revision:1,units:'m',optionId:'arrival',ruleIds:[],zones:[{id:room.id,polygon:rectPoints({x:20,z:14,w:room.width,d:room.depth})}]}
  assert.throws(()=>validateProposal({...p,ruleIds:['FAKE']},request))
  assert.throws(()=>validateProposal({...p,revision:2},request))
  b.concept=p.optionId
  const original=generate(plot,b)
  b.proposal=validateProposal(p,request)
  const next=generate(plot,b)
  const position=m=>m.floors[0].items.filter(r=>r.role===room.role).map(r=>[r.x,r.z])
  console.log('Simulated proposal',room.id,position(original),position(next))
  assert.notDeepEqual(position(original),position(next))
})

test('Asphalt transforms, reversible side direction, corner lot and v3 migration rollback',()=>{
  const plot=plotFor(60,42)
  Object.assign(plot.edges[0],{roadLength:20,offset:-5,width:7})
  Object.assign(plot.edges[1],{context:'Lane',width:4})
  const raw=JSON.stringify({active:'original',list:{original:{plot}}})
  const store=new Map([[libraryKey,raw]])
  const loaded=readLibrary({getItem:k=>store.get(k)}).archive.list.original.plot
  assert.equal(store.get(libraryKey),raw)
  for(let i=0;i<2;i++){
    const meshes=[]
    buildStreet(null,{plot:loaded,footprint:loaded.points,floors:[{id:'one',items:[],openings:[]}]},
      (_,x,y,z,w,h,d,color)=>{
        const mesh={x,y,z,w,h,d,color,rotation:{},userData:{},scale:{set(){}}}
        meshes.push(mesh);return mesh
      })
    const asphalt=meshes.filter(o=>o.color==='#555b5b')
    assert.equal(asphalt.length,2)
    const road=asphalt.find(o=>o.userData.siteEdge==='e0')
    near(road.x-road.w/2,15);near(road.x+road.w/2,35);near(road.z,-3.5)
    assert.equal(loaded.edges[loaded.entrance].id,'e0')
    reversePlot(loaded)
  }
  const concave={...plot,points:[[0,0],[12,0],[12,4],[5,4],[5,12],[0,12]],edges:Array.from({length:6},()=>({context:'Road',width:4}))}
  const r=frontages(concave)[2]
  assert.deepEqual(r.point(2,4),[10,8])
  near(dragStreet(r,'width',4,2).width,6)
})
test('Split circuit and drainage failure, recovery, blocked grille and clash',()=>{
  const plot=plotFor(26,19),b=create('House',plot,[['House','4 people and 2 bedrooms']])
  b.technical.HVAC='Split cooling'
  const m=generate(plot,b),f=m.floors[0],g=f.hvac
  assert.ok(g.pipe.links.length&&g.drain.links.length)
  const links=g.pipe.links
  g.pipe.links=[]
  assert.ok(network(m,0).pipe.routes.every(r=>!r.connected))
  g.pipe.links=links
  assert.ok(network(m,0).pipe.routes.some(r=>r.connected))
  const [x,z]=g.routes[0].target
  f.items.push({type:'furniture',x:x-.2,z:z-.2,w:.4,d:.4,h:3})
  assert.ok(climateReview(m,0,g).issues.some(s=>s.includes('blocked grille')))
  f.items.pop()
  assert.ok(!climateReview(m,0,g).issues.some(s=>s.includes('blocked grille')))
  g.nodes.forEach(n=>n.elevation=3.9)
  storeSystems(m,structuredClone(m))
  assert.ok(f.hvac.ceilingCheck.issues.some(s=>s.includes('ceiling zone')))
})
test('Scoped suggestions reject locks, impossible counts and contradictory staffing',()=>{
  const a=newArea('Software House')
  a.corrections.desks={value:'8',source:'manual'}
  assert.ok(suggestionError(a,{desks:'1'},0))
  assert.ok(suggestionError(a,{managers:'12'},0))
  assert.ok(suggestionError(a,{managers:'NaN'},0))
  assert.ok(suggestionError(a,{bedrooms:'1'},0))
  assert.equal(suggestionError(a,{meetings:'0'},0),undefined)
})
test('Context partition retains constraints, performs coordination and stops on provider cancellation',async t=>{
  const plot=plotFor(33,27),b=create('House',plot,[['House','2 bedrooms'],['House','3 bedrooms']])
  const ctx=designRequest(plot,b)
  const calls=[]
  t.mock.method(globalThis,'fetch',async (_,opts)=>{
    if(opts.signal.aborted)throw opts.signal.reason
    const {context:c}=JSON.parse(opts.body)
    calls.push(c)
    if(!c.stage)return Response.json({error:'Context too long'},{status:422})
    const zones=c.floorProposals||c.rooms.slice(0,1).map(r=>({id:r.id,polygon:rectPoints({x:1,z:1,w:r.width,d:r.depth})}))
    return Response.json({model:'synthetic',provider:'fixture',value:{...Object.fromEntries('adjacency circulation openings furniture facade services support tradeoffs assumptions questions'.split(' ').map(k=>[k,'synthetic'])),version:1,units:'m',revision:c.revision,optionId:'arrival',ruleIds:[],zones}})
  })
  const result=await designProposal(ctx,{ref:'fake'},new AbortController().signal)
  assert.equal(calls.length,4)
  for(const c of calls)assert.deepEqual(c.floorBoundaries,ctx.floorBoundaries)
  assert.equal(result.trace.perFloor.length,2)
  await assert.rejects(designProposal(ctx,{ref:'fake'},AbortSignal.abort()),/abort/i)
})

test('One-metre bedroom doors on the L-shaped plot retain a physical route',()=>{
  const points=[[0,0],[32,0],[32,16],[21,16],[21,26],[0,26]]
  const plot={points,entrance:0,north:25,unit:'m',edges:points.map((_,i)=>({id:'e'+i,context:i?'Unspecified':'Road',width:i?null:9}))}
  const b=create('House',plot,[['House','House with 3 bedrooms']])
  const m=generate(plot,b)
  assert.equal(m.floors[0].items.filter(o=>o.role==='bedroom').length,3)
  assert.deepEqual(assess(m,0),[])
})

test('Narrow lot, more than sixteen rooms, and an infeasible brief keep the full request',()=>{
  const large=plotFor(43,30)
  const a=create('Hospital',large,[['OPD','17 consultations and 6 waiting seats']])
  assert.equal(programme(a,0).filter(r=>r.role==='consult').length,17)
  const m=generate(large,a)
  assert.equal(m.floors[0].items.filter(r=>r.role==='consult').length+m.issues.filter(o=>/^Consultation [0-9]+ /.test(o.message)).length,17)
  const narrow=plotFor(5,14)
  const small=create('House',narrow,[['House','8 bedrooms, 3 bathrooms']])
  const n=generate(narrow,small)
  assert.ok(n.issues.length)
  assert.equal(n.brief.levels[0].areas[0].fields.bedrooms.value,'8')
  assert.deepEqual(n.footprint,narrow.points)
})
test('SBCA evidence is date and location scoped, no Lahore findings for Karachi',()=>{
  const brief={authority:'SBCA',scopeConfirmed:true,scheme:'Synthetic',technical:{City:'Karachi','Land agency':'Example','Project date':'2025-08-06'}}
  const active=()=>applicableSources(brief).filter(s=>s.applicable)
  assert.equal(active().length,0)
  brief.technical['Project date']='2025-08-08'
  assert.ok(active().some(r=>r.id==='SBCA-2025-100'&&r.sha256.length===64))
  assert.ok(active().every(s=>!s.id.includes('LDA')))
  brief.technical.City='Islamabad'
  assert.equal(active().length,0)
})

test('Plane frame · cantilever, pin-roller UDL, reactions and unstable mechanism',()=>{
  const base={id:'base',x:0,y:0,fixed:[true,true,true],load:[0,0,0]}
  const end={id:'end',x:0,y:4,load:[12,-20,0]}
  const member={id:'bar',from:'base',to:'end',EA:200000,EI:20000}
  const cantilever=solveFrame([base,end],[member])
  const [support,tip]=cantilever.joints
  near(tip.dxM,12*4**3/(3*20000));near(tip.dyM,-20*4/200000)
  near(support.reactionXKN,-12);near(support.reactionYKN,20);near(support.reactionKNm,48)
  const beam=solveFrame([{...base,fixed:[true,true,false]},{...end,x:6,y:0,fixed:[false,true,false],load:[0,0,0]}],[{...member,q:-10}])
  near(beam.joints[0].reactionYKN,30);near(beam.joints[1].reactionYKN,30);near(beam.ends[0].localEndActions[2],0)
  assert.throws(()=>solveFrame([{...base,fixed:[]},end],[member]),/Unrestrained/)
})
test('Frame uses actual level connections and rejects unsupported spans after a change',()=>{
  const stacks=[0,6].map((x,i)=>({id:'P'+i,grid:'P'+i,type:'column',x,z:0,w:.3,d:.3}))
  const levels=[0,1].map(()=>({lines:stacks.map(o=>({...o,column:o.id})),beams:[{from:'P0',to:'P1'}],issues:[]}))
  const v={column:'P0',columnEA:200000,columnEI:30000,beamEA:250000,beamEI:40000,caseId:'synthetic',axis:'x',base:'fixed',lineLoad:10,lateral:'3,5'}
  const r=projectFrame({stacks},levels,v)
  near(r.joints.reduce((sum,n)=>sum+n.reactionYKN,0),120)
  near(r.joints.reduce((sum,n)=>sum+n.reactionXKN,0),-8)
  for(const residual of r.balance)near(residual,0)
  assert.equal(r.drift.length,4)
  levels[1].beams=[]
  assert.throws(()=>projectFrame({stacks},levels,v),/No connected span/)
})
