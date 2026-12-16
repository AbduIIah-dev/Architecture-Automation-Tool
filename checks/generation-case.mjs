import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {generate} from '../src/generator.js'
import {floorAreas} from '../src/geometry.js'
const before=JSON.parse(readFileSync('checks/engineering-review/Harbour-Cafe.json'))
const brief=structuredClone(before.brief)
brief.planningVersion=3
brief.mode='saved'
const after=generate(before.plot,brief,before)
after.generationSource='Local planner'
const metrics=m=>{
 const f=m.floors[1],a=floorAreas(m,1,true)
 const {largestRegion,residualRegions,labelPoint,...ledger}=a
 return {...ledger,seats:f.items.filter(o=>o.name==='Café seat').length,roomCount:f.items.filter(r=>r.type==='room').length,
 paths:new Set(f.circulation.map(r=>r.room)).size,doorIssues:f.doorIssues,accessIssues:f.accessIssues,
 activities:f.activityChecks,problems:m.issues.filter(r=>r.floor===1)}
}
const evidence={before:metrics(before),after:metrics(after),source:'Harbour-Cafe.json · same saved boundary · local planner'}
writeFileSync('checks/generation-review/Harbour-Cafe.json',JSON.stringify(after))
writeFileSync('checks/generation-review/areas.json',JSON.stringify(evidence,null,2))
console.log(after.concept,after.floors[1].items.filter(o=>o.type==='room').map(o=>[o.name,o.x,o.z]))
console.log({...evidence.after,activities:evidence.after.activities.flags})
console.log(after.concepts.map(o=>[o.key,o.flags.length,o.flags.slice(0,4)]))
assert.deepEqual(after.core,before.core)
assert.deepEqual(after.floors.map(f=>f.outline),before.floors.map(f=>f.outline))
assert.deepEqual(after.stacks,before.stacks)
assert.equal(evidence.after.seats,12)
assert.deepEqual(evidence.after.activities.flags,[])
assert.equal(after.concepts.find(c=>c.key===after.concept).flags.length,0)
for(const a of [evidence.before,evidence.after]){
 assert.ok(Math.abs(a.enclosed-a.core-a.walls-a.rooms-a.openZones-a.circulation-a.unassigned)<.001)
 assert.ok(Math.abs(a.rooms+a.openZones-a.interior.furniture-a.interior.activity-a.interior.approach-a.blankInterior)<.001)
}
assert.equal(evidence.after.paths,evidence.after.roomCount)
assert.equal(evidence.after.doorIssues.length+evidence.after.accessIssues.length,0)
assert.ok(evidence.after.unassigned<.5*evidence.after.enclosed)
assert.ok(evidence.after.largestUnassigned<.65*evidence.before.largestUnassigned)

