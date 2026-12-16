import {test} from 'node:test'
import assert from 'node:assert/strict'
import {example,splitDescription,extractedFields} from './src/brief-assist.js'
import {migrateDecisions,fieldStates} from './src/floor-fields.js'
import {technicalIssues} from './src/technical-form.js'
import {floorAreas} from './src/geometry.js'
import {storeSystems} from './src/services.js'
import {generate} from './src/generator.js'
import fs from 'node:fs'
const before=JSON.parse(fs.readFileSync(new URL('./checks/opd-review/before.json',import.meta.url)))
test('floor references, empty intermediate levels and multi-department extraction',()=>{
 const clauses=splitDescription(example)
 assert.equal(extractedFields(clauses[0],'Hospital').clinicians.value,'3')
 const upper=extractedFields(clauses[1],'Hospital')
 assert.equal(upper.uses.value,'OPD, Treatment');assert.equal(upper.clinicians.value,'2')
 assert.equal(upper.waitingSeats.value,'12');assert.equal(upper.treatmentStations.value,'1')
 assert.deepEqual(Object.keys(splitDescription('Ground reception. Level 2 office.')),['0','2'])
})
test('legacy per-field policies, explicit zero and report datum checks',()=>{
 const f={fields:{uses:{value:'OPD'},waitingSeats:{value:'0',source:'explicit'}},policies:{clinicians:true,waitingSeats:false},locked:{people:true}}
 migrateDecisions(f);let v=fieldStates(f,'Hospital');assert.equal(v.waitingSeats.value,'0');assert.equal(v.waitingSeats.state,'specified');assert.equal(v.clinicians.policy,'delegate');assert.equal(f.policies.people,'locked')
 assert.equal(technicalIssues({}).length,0);assert.ok(technicalIssues({'Groundwater depth (m)':'0'}).length)
 assert.ok(technicalIssues({'Soil layers (from m, to m, material per line)':'0,3,sand\n2,5,clay'}).length)
})
test('clinical candidates use the same polygon and geometry accounts for distributed waiting',()=>{
 const b=structuredClone(before.brief);b.concept='clinicalSpine'
 const m=generate(before.plot,b),valid=m.concepts.find(c=>c.key==='clinicalSpine')
 assert.ok(valid);assert.equal(m.concepts.length,2)
 const f=m.floors[0],bays=f.items.filter(o=>o.role==='waiting')
 assert.ok(bays.length>1);assert.equal(valid.measures[0].waitingSeats,75)
 assert.deepEqual(m.footprint,before.footprint)
 const a=floorAreas(m,0);assert.ok(a.largestUnassigned>0&&a.largestUnassigned<=a.unassigned+.001)
 assert.ok(Math.abs(a.enclosed-a.rooms-a.openZones-a.circulation-a.core-a.walls-a.unassigned)<.01)
})
test('equipment positions re-evaluate with mass on the specified floor and unknown groundwater',()=>{
 const b=structuredClone(before.brief);b.machines=[{floor:1,name:'Bench machine',mass:750,count:2}];const m=generate(before.plot,b)
 const f=m.floors[1],items=f.items.filter(o=>o.equipment&&o.name==='Bench machine')
 assert.equal(items.length,2);assert.equal(m.floors[0].structuralBasis.knownEquipmentDeadLoadKN,0)
 assert.equal(f.structuralBasis.knownEquipmentDeadLoadKN,1500*9.80665/1000);assert.equal(f.structuralBasis.groundwaterM,null)
 const old=structuredClone(m);items[0].x+=.2;storeSystems(m,old)
 assert.match(f.structuralBasis.checkStatus,/position or mass changed/);assert.ok(f.supports.every(o=>o.supportedAreaM2>=0))
})
