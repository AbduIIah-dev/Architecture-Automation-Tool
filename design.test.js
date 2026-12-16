import {storeSystems} from './src/services.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {floorAreas,along,boundaryError,contains,encloses,inset,pairs,rectPoints,signedArea,slabPaths} from './src/geometry.js'
import {wardCapacity,departmentList,programme,defaultBrief,defaults,loadBrief} from './src/programme.js'
import {generate} from './src/generator.js'
import {doorApproach,legacyProject,moveOpening,openingsOnPlan,shiftPartition,translateRoom,validateGeometry,wallList,wallPieces} from './src/design.js'
import {assess} from './src/navigation.js'
import {network,validateExtract,services} from './src/services.js'
import {advanceDesign} from './src/walk.js'
import {createSite,siteFlight} from './src/site.js'
import {readLibrary,snapshot} from './src/library.js'

const points=[[0,0],[32,0],[32,16],[21,16],[21,26],[0,26]]
const plot=(pts=points)=>({points:structuredClone(pts),closed:true,unit:'m',entrance:0,north:25,edges:pts.map((_,i)=>({id:'edge'+i,context:i<2?'Road':'Garden',width:i<2?9:null}))})
const design=(overrides={},p=plot())=>generate(p,{...defaultBrief(),setback:1,...overrides})
const countSeats=m=>m.floors[0].items.reduce((sum,o)=>sum+(o.seats||0),0)

test('boundary identifies open, repeated, zero, crossing and folded edges',()=>{
  assert.match(boundaryError(points,false),/close the boundary/)
  assert.match(boundaryError([[0,0],[3,0],[3,0],[0,4]]),/zero length/)
  assert.match(boundaryError([[0,0],[4,0],[4,4],[0,0],[0,4]]),/duplicate/)
  assert.match(boundaryError([[0,0],[3,3],[0,3],[3,0]]),/cross/)
  assert.ok(boundaryError([[0,0],[3,0],[1,0],[1,2],[0,2]]))
  assert.equal(boundaryError(points),'')
})
test('concavity is respected even when all four corners lie inside a U plot',()=>{
  const u=[[0,0],[12,0],[12,12],[8,12],[8,4],[4,4],[4,12],[0,12]]
  const shape=rectPoints({x:1,z:2,w:10,d:8})
  assert.ok(shape.every(p=>contains(u,p)));assert.equal(encloses(u,shape),false)
  assert.ok(encloses(u,rectPoints({x:1,z:1,w:10,d:2})))
})
test('arbitrary slanted site works in either winding and its selected frontage hosts the entry',()=>{
  const pts=[[-12,-7],[16,-2],[13,16],[0,20],[-12,10]]
  for(const ps of [pts,pts.toReversed()]){
    const p=plot(ps),m=design({type:'House',uses:['Residence'],bedrooms:1},p)
    assert.deepEqual(m.plot.points,ps);assert.ok(Math.abs(signedArea(m.footprint))<Math.abs(signedArea(ps)))
    const e=openingsOnPlan(m,0).find(o=>o.entrance);assert.ok(e)
    for(const v of e.line)assert.ok(contains(ps,v))
    validateGeometry(m,0);assert.deepEqual(assess(m,0),[])
  }
})
test('three floors meet clinic quantities, remain connected and preserve the setback and slab cutouts',()=>{
  const m=design({seats:18,consultations:4})
  assert.deepEqual(m.issues,[]);assert.equal(countSeats(m),18)
  assert.equal(m.floors[1].items.filter(o=>o.role==='consult').length,4)
  assert.deepEqual(m.floors.map(f=>f.items.find(o=>o.type==='room').role),['reception','consult','work'])
  for(const [i,f] of m.floors.entries()){
    validateGeometry(m,i);assert.deepEqual(assess(m,i),[])
    for(const o of f.items)assert.ok(encloses(m.footprint,rectPoints(o)))
    const parts=slabPaths(m.footprint,m.core,i)
    const area=parts.reduce((sum,p)=>sum+Math.abs(signedArea(p.outer))-p.holes.reduce((n,h)=>n+Math.abs(signedArea(h)),0),0)
    assert.equal(area,Math.abs(signedArea(m.footprint))-(i?32:0))
    assert.ok(!parts.some(p=>contains(p.outer,[29,23])))
  }
})
test('capacity, use and floor equipment change the appropriate parts of the design',()=>{
  const six=design(), eighteen=design({seats:18}), waiting=m=>m.floors[0].items.find(o=>o.role==='waiting')
  assert.equal(countSeats(six),6);assert.equal(countSeats(eighteen),18)
  assert.ok(waiting(six).w*waiting(six).d<waiting(eighteen).w*waiting(eighteen).d)
  const b=design({machines:[{floor:1,count:2,mass:750},{floor:2,count:1,mass:null}],floorPeople:[9,12,6]})
  assert.equal(loadBrief(b,1).knownMass,1500);assert.equal(loadBrief(b,1).occupancy,12);assert.ok(loadBrief(b,2).unknown)
  for(const [type,kind,n] of [['House','bed',3],['Software house','desk',12]]){
    const m=design({type,uses:defaults(type,1)})
    assert.equal(m.floors[0].items.filter(o=>o.kind===kind).length,n);assert.deepEqual(assess(m,0),[])
  }
})
test('overcrowding and a vanished setback preserve all brief inputs and identify missing spaces',()=>{
  const p=plot([[0,0],[8,0],[8,7],[0,7]]),b={uses:['Clinic','Consultation'],seats:80}
  const m=design(b,p);assert.ok(m.issues.some(e=>e.message.includes('stair')));assert.ok(m.issues.some(e=>e.message.includes('Public waiting')))
  assert.equal(m.brief.seats,80);assert.deepEqual(m.plot,p)
  assert.match(design({...b,setback:6},p).issues[0].message,/setback/)
})
test('moving a hosted door closes the old gap; windows remain solid to the walker',()=>{
  const m=design({seats:18}),f=m.floors[1],door=f.openings.find(o=>o.type==='door')
  const old=openingsOnPlan(m,1).find(o=>o.id===door.id)
  moveOpening(m,1,door,door.at-.95);const now=openingsOnPlan(m,1).find(o=>o.id===door.id)
  const cache=m.floors.map((_,i)=>wallPieces(m,i))
  function through(o){
    const p0=doorApproach(o.wallObject,o,-.55),p1=doorApproach(o.wallObject,o,.55)
    let p={x:p0[0],z:p0[1],y:3.8}
    for(let k=0;k<22;k++)p=advanceDesign(m,p,(p1[0]-p0[0])/22,(p1[1]-p0[1])/22,cache)
    return Math.hypot(p.x-p0[0],p.z-p0[1])
  }
  assert.ok(through(old)<.45);assert.ok(through(now)>1)
  const win=f.openings.find(o=>o.type==='window');moveOpening(m,1,win,-200)
  assert.ok(Math.abs(win.at-win.size/2-.15)<1e-6);assert.ok(wallPieces(m,1).some(s=>s.kind==='window'&&s.opening===win.id))
})
test('shared partition keeps hosted openings and updates both rooms; room moves carry furniture',()=>{
  const legacy=createSite({name:'Existing',use:'Retail',width:24,depth:20,shape:'rect',road:'North',briefs:['']})
  const a={id:'a',type:'room',name:'Desk room',x:2,z:2,w:5,d:4,door:{side:'East',at:2,size:1}}
  legacy.floors[0].items=[a,{...a,id:'b',name:'Second',x:7,door:null}]
  const m=legacyProject(legacy),f=m.floors[0],wall=wallList(m,0).find(w=>w.id==='a-East')
  shiftPartition(m,0,wall,1);validateGeometry(m,0)
  assert.equal(f.items[0].w,6);assert.equal(f.items[1].x,8);assert.equal(f.items[1].w,4)
  assert.equal(openingsOnPlan(m,0)[0].line[0][0],8)
  f.items.push({id:'chair',type:'furniture',kind:'chair',name:'Chair',room:'a',x:3,z:3,w:.6,d:.6})
  translateRoom(f,f.items[0],1,1);assert.equal(f.items.at(-1).x,2);validateGeometry(m,0)
})
test('floor conflicts identify blocking furniture, stair landings and routed services',()=>{
  const m=design(),door=openingsOnPlan(m,0).find(o=>o.name==='Public waiting door')
  const [x,z]=along(...door.line,door.size/2),sofa=m.floors[0].items.find(o=>o.kind==='sofa')
  sofa.x=x-sofa.w/2;sofa.z=z-sofa.d/2
  assert.ok(assess(m,0).some(e=>e.id===sofa.id && e.message.includes('blocks Public waiting door')))
  const column=m.stacks.find(o=>o.type==='column');Object.assign(column,{x:m.core.x+.3,z:m.core.z+.2})
  assert.ok(assess(m,1).some(e=>e.id===column.id && /stair/.test(e.message)))
  const zone=services(m,0)[0];column.x=zone.target[0]-.15;column.z=zone.target[1]-.15
  assert.ok(services(m,0)[0].issues.some(s=>s.includes(column.name)))
})
test('both generated flights connect their landings in the walkthrough collision model',()=>{
  const m=design(),cache=m.floors.map((_,i)=>wallPieces(m,i))
  for(const i of [0,1]){const s=siteFlight(m,i);let p={x:s.x+1,z:s.z,y:i*3.8}
    for(let step=0;step<80;step++)p=advanceDesign(m,p,0,.1*s.dir,cache)
    assert.ok(Math.abs(p.y-(i+1)*3.8)<.01)
  }
})
test('library migration keeps original records, v1 door edits, v2 geometry, snapshots and saved revisions',()=>{
  const legacy=createSite({name:'Mixed',use:'Retail',width:24,depth:18,shape:'L',road:'East',briefs:['Old requirements']})
  const raw=JSON.stringify({active:'old',list:{old:legacy}}),values=new Map([['cedar-sites-v2',raw],['cedar-v1-training',JSON.stringify([[{door:2,width:1.3,roomWidth:8}]])]])
  const store={getItem:k=>values.get(k)}
  const {archive}=readLibrary(store)
  assert.equal(archive.active,'old');assert.equal(values.get('cedar-sites-v2'),raw)
  assert.equal(Math.abs(signedArea(archive.list.old.plot.points)),324)
  const version1=archive.list['template-training'];assert.equal(version1.floors[0].openings.find(o=>o.id==='f0-r0-door').at,2)
  assert.equal(version1.floors[0].items.find(o=>o.id==='f0-r0').w,8)
  const old=archive.list.old;old.sheets=[{edition:1,model:snapshot(old)}];old.name='Revised'
  values.set('cedar-sites-v3',JSON.stringify(archive))
  const reopened=readLibrary(store).archive.list.old
  assert.equal(reopened.name,'Revised');assert.equal(reopened.sheets[0].model.name,'Mixed')
})

test('floor-specific requirements allocate remaining quantities and report unassigned rooms',()=>{
  const m=design({uses:['Clinic','Consultation','Consultation'],consultations:5,floorNeeds:[{consultations:1},{consultations:3},{}]})
  assert.deepEqual(m.floors.map(f=>f.items.filter(o=>o.role==='consult').length),[1,3,1])
  const unassigned=design({uses:['Public reception'],consultations:2})
  assert.ok(unassigned.issues.some(o=>o.message.includes('Consultation rooms requested')))
})

test('mixed clinic floors share a reception and training seats can differ from peak occupancy',()=>{
  const m=design({uses:['Clinic','Clinic','Administration / training'],floorPeople:[24,18,12],seats:18,consultations:5,
    floorNeeds:[{seats:12,consultations:2},{seats:6,consultations:3},{students:10}]},plot([[0,0],[42,0],[42,24],[0,24]]))
  assert.deepEqual(m.floors.map(f=>f.items.filter(o=>o.role==='reception').length),[1,0,0])
  assert.deepEqual(m.floors.map(f=>f.items.reduce((n,o)=>n+(o.seats||0),0)),[12,6,10])
  assert.equal(m.brief.floorPeople[2],12)
})

test('hospital capacity, aligned vertical cores and persisted supply paths survive a JSON round trip',()=>{
  const m=JSON.parse(JSON.stringify(design({type:'Hospital',uses:defaults('Hospital',3),floorPeople:[30,16,12],floorNeeds:[{doctors:4},{diagnostics:1,treatment:2},{beds:8}],machines:[{floor:1,name:'Imaging unit',count:2,mass:750}]},plot([[0,0],[42,0],[42,24],[0,24]]))))
  assert.equal(m.floors[0].items.filter(o=>o.role==='consult').length,4)
  assert.equal(m.floors[1].items.filter(o=>o.equipment).length,2)
  assert.equal(m.floors[2].items.filter(o=>o.kind==='bed').length,8)
  assert.ok(m.stacks.find(o=>o.type==='lift'))
  for(const [i,f] of m.floors.entries()){
    assert.deepEqual(f.accessIssues,[])
    assert.equal(f.circulation.length,f.items.filter(o=>o.type==='room').length)
    for(const r of services(m,i))assert.equal(r.chain.at(-1),'plant-feed')
  }
  m.floors[2].hvac.links=m.floors[2].hvac.links.filter(e=>e.kind!=='main duct')
  assert.ok(services(m,2).every(r=>r.status==='Unresolved'))
  m.floors[2].supports[0].x+=1
  const prior=structuredClone(m)
  storeSystems(m,prior)
  assert.equal(m.floors[2].supports[0].x,prior.floors[2].supports[0].x)
  assert.ok(assess(m,2).some(i=>i.message.includes('vertically aligned')))
})

test('combined departments share one occupancy and washroom and report actual capacity',()=>{
  const brief={...defaultBrief(),type:'Hospital',uses:['OPD + Treatment','Wards'],floorNeeds:[{doctors:2,treatment:3},{beds:7,bedsPerRoom:3}],floorPeople:[16,10]}
  const clinical=programme(brief,0),wards=programme(brief,1)
  assert.equal(clinical.filter(r=>r.role==='washroom').length,1)
  assert.equal(clinical.filter(r=>r.role==='consult').length,2)
  assert.equal(clinical.filter(r=>r.role==='treatment').length,3)
  assert.deepEqual(wards.filter(r=>r.role==='ward').map(r=>r.fixtures.filter(f=>f.kind==='bed').length),[3,3,1])
  assert.deepEqual(departmentList('Diagnostics and treatment'),['Diagnostics','Treatment'])
})
test('area allocation and extract endpoints round-trip and broken branches stay unresolved',()=>{
  const m=design({type:'Hospital',uses:['Treatment']})
  const a=floorAreas(m,0)
  assert.ok(Math.abs(a.buildable-a.core-a.rooms-a.circulation-a.unassigned)<.001)
  const g=structuredClone(network(m,0).extract),r=g.routes[0]
  assert.ok(r.connected);const link=g.links.find(l=>l.id===r.chain[0])
  link.to='absent';assert.equal(validateExtract(g).routes[0].connected,false)
})

test('ward units and rooms remain distinct from a bed count in the saved brief',()=>{
  const needs={wardBasis:'Ward units',wardUnits:2,roomsPerUnit:3,bedsPerRoom:2,beds:7}
  assert.equal(wardCapacity(needs),12)
  assert.equal(wardCapacity({...needs,wardBasis:'Ward rooms',wardRooms:3}),6)
  assert.equal(wardCapacity({...needs,wardBasis:'Patient beds'}),7)
})
