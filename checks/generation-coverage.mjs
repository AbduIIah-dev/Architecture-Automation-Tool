import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {newLevel,readMessage,compileLevels} from '../src/guided-brief.js'
import {generate} from '../src/generator.js'
import {defaultBrief} from '../src/programme.js'
import {proposeTarget} from '../src/floor-target.js'
import {floorAreas} from '../src/geometry.js'
const compare={}
for(const [type,text,w,d] of [
 ['Software House','25 staff including 2 managers. 20 desks and 1 meeting room.',30,19],
 ['House','3 bedrooms, 2 bathrooms, open kitchen and 5 people',19,15],
 ['Training Centre','24 students, 2 classrooms, 1 office',29,17]]){
 const plot={points:[[0,0],[w,0],[w,d],[0,d]],north:0,entrance:0,unit:'m',closed:true,edges:['Road','Park','Open Ground','Unspecified'].map((context,i)=>({id:'e'+i,context,width:i===0?7:null}))}
 const b={...defaultBrief(),buildingKind:type,technical:{},revision:1,levels:[newLevel(type)],loads:[]}
 const a=b.levels[0].areas[0];a.text=text;readMessage(a);compileLevels(b)
 b.target=proposeTarget(plot,b,'proposed')
 compare[type]=[2,3].map(planningVersion=>{
  const m=generate(plot,{...b,planningVersion}),f=m.floors[0]
  const {enclosed,rooms,openZones,unassigned,largestUnassigned,residualPercent,blankInterior,unreachableM2,circulation}=floorAreas(m,0,true)
  const r={planningVersion,enclosed,rooms,openZones,unassigned,largestUnassigned,residualPercent,blankInterior,unreachableM2,circulation,
   count:f.items.filter(o=>o.type==='room').length,paths:f.circulation.length,issues:[...f.doorIssues,...f.accessIssues,...m.issues,...f.activityChecks.flags],alternatives:m.concepts.map(c=>c.flags.length)}
  console.log(type,r)
  return r
 })
}
writeFileSync('checks/generation-review/coverage.json',JSON.stringify(compare,null,2))
for(const pair of Object.values(compare)){
 const [old,next]=pair
 assert.equal(old.enclosed,next.enclosed)
 assert.equal(next.count,next.paths)
 assert.deepEqual(next.issues,[])
 assert.ok(next.residualPercent<50)
 assert.ok(next.largestUnassigned<old.largestUnassigned)
}

