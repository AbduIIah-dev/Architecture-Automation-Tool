import {test} from 'node:test'
import assert from 'node:assert/strict'
import {newLevel,compileLevels,floorProblem,keys,definition} from './src/guided-brief.js'
import {peopleKey,headcount,levelCount,totalCount,setCount,migratePeople,allocationError,distributePeople,peopleContext} from './src/people.js'
import {advice,applySuggestion,undoSuggestion,refreshEstimates,fieldOptions} from './src/floor-advice.js'
import {defaultBrief,programme} from './src/programme.js'
import {fieldValue,attendance} from './src/brief-text.js'
import {types} from './src/building-icons.js'
const office='Software House',training='Training Centre'
const polygon=w=>[[0,0],[w,0],[w,17],[0,17]]
function project(...uses){
  const b={...defaultBrief(),levels:uses.map(newLevel),buildingKind:uses[0],target:{floors:uses.map(()=>polygon(35))}}
  migratePeople(b)
  return b
}
const fill=(a,fields)=>{a.manual=true;for(const [k,v] of Object.entries(fields))a.corrections[k]={value:String(v),source:'manual'}}
const suggest=(a,k)=>{
  const item=advice(a,k,0)
  applySuggestion(a,k,{value:item.value,reason:item.reason,source:'Cedar local',basis:item.value,basisReason:item.reason})
}
test('Every use has numeric inputs or bounded choices, no free-form requirements',()=>{
  for(const t of [...types.slice(0,-2),'OPD','Wards','Diagnostics','Treatment','Pharmacy','Emergency','Custom']){
    const a=newLevel(t).areas[0]
    setCount(a,'30')
    for(const k of keys(t,1)){
      if(k===peopleKey(a))continue
      const q=advice(a,k,1)
      assert.ok(q?.value&&q.reason,t+' '+k)
      if(definition(k).type==='string')assert.ok(fieldOptions(a,k).includes(q.value),t+' '+k)
      else assert.ok(Number.isSafeInteger(+q.value)&&+q.value>=q.min&&+q.value<=q.max,t+' '+k)
    }
  }
})
test('250 people across unlike floors, edit 180 -> 70, pin conflicts, unpin and reload',()=>{
  const b=project(office,training)
  b.peoplePlan={total:'250'}
  const [one,two]=b.levels.map(l=>l.areas[0])
  const recalc=()=>distributePeople(b,b.target)
  recalc()
  assert.equal(totalCount(b),250)
  assert.ok(headcount(two)>headcount(one))
  setCount(one,'180');recalc()
  assert.deepEqual(b.levels.map(levelCount),[180,70])
  assert.equal(allocationError(b),'')
  setCount(two,'80');recalc()
  assert.match(allocationError(b),/260/)
  setCount(one,'');recalc()
  assert.deepEqual(b.levels.map(levelCount),[170,80])
  const copy=JSON.parse(JSON.stringify(b))
  migratePeople(copy)
  compileLevels(copy)
  assert.deepEqual(copy.floorPeople,[170,80])
  assert.equal(peopleContext(copy).levels[1].uses[0].category,'students')
  assert.equal(fieldValue(two,'people'),'')
})
test('Floor area, manual minima and shifts affect distribution without changing outlines',()=>{
  const b=project(office,office,office)
  b.target.floors[2]=polygon(18)
  const snapshot=structuredClone(b.target)
  b.peoplePlan={total:'250'}
  const [one,two,three]=b.levels.map(l=>l.areas[0])
  fill(two,{shifts:2});fill(three,{managers:50,leads:5})
  distributePeople(b,b.target)
  assert.equal(totalCount(b),250)
  assert.ok(headcount(two)>headcount(one))
  assert.ok(headcount(three)>=55)
  assert.deepEqual(b.target,snapshot)
})
test('Actual seat pairs follow attendance, visitors and meeting chairs stay separate, manual overrides survive',()=>{
  const b=project(office),a=b.levels[0].areas[0]
  setCount(a,'150')
  fill(a,{managers:3,leads:4,meetings:1,meetingSeats:6,waitingSeats:5,conference:1,conferenceSeats:10,cafeteria:5,prayer:'Yes',recreation:'Yes',washrooms:4})
  suggest(a,'peakStaff');suggest(a,'desks');compileLevels(b)
  const rooms=programme(b,0),work=rooms.filter(r=>['work','manager'].includes(r.role)).flatMap(r=>r.fixtures)
  assert.equal(work.filter(o=>o.kind==='desk').length,150)
  assert.equal(work.filter(o=>o.name==='Task chair').length,150)
  assert.equal(work.filter(o=>o.name==='Team lead workstation').length,4)
  for(const [role,n] of [['meeting',6],['conference',10],['dining',5]])assert.equal(rooms.filter(r=>r.role===role).flatMap(r=>r.fixtures).filter(o=>o.kind==='chair').length,n)
  assert.equal(rooms.flatMap(r=>r.fixtures).filter(o=>o.kind==='wc').length,4)
  fill(a,{shifts:2});refreshEstimates(b)
  assert.equal(attendance(a),75);assert.equal(fieldValue(a,'desks'),'75')
  undoSuggestion(a,'desks');assert.equal(fieldValue(a,'desks'),'')
  fill(a,{desks:80});setCount(a,'120');refreshEstimates(b)
  assert.equal(fieldValue(a,'desks'),'80')
  assert.throws(()=>suggest(a,'desks'),/Manual/)
  fill(a,{desks:40});assert.match(floorProblem(b.levels[0]),/desks/)
})
test('Training batches affect real classrooms, computers, projectors and chairs',()=>{
  const b=project(training),a=b.levels[0].areas[0]
  setCount(a,'80');fill(a,{batches:2,classes:2,labs:1,computers:18,projectors:2,instructors:2,storage:'No'})
  suggest(a,'batchSize');compileLevels(b)
  assert.equal(b.floorPeople[0],40)
  const rooms=programme(b,0).filter(r=>r.role==='classroom'),items=rooms.flatMap(r=>r.fixtures)
  assert.equal(rooms.length,2)
  assert.equal(items.filter(o=>o.kind==='chair').length,40)
  assert.equal(items.filter(o=>o.laptop&&!o.name.startsWith('Instructor')).length,18)
  assert.equal(items.filter(o=>o.projector).length,2)
  assert.equal(items.filter(o=>o.noDevice).length,2)
  assert.equal(items.filter(o=>o.name==='Instructor workstation').length,2)
})
test('Legacy building count is migrated once with manual floor data preserved',()=>{
  const b=project(office,office)
  delete b.formVersion
  const [a,c]=b.levels.map(l=>l.areas[0])
  a.scope='building';a.fields.people={value:'50',source:'explicit'}
  setCount(c,'20')
  migratePeople(b);migratePeople(b);compileLevels(b)
  assert.deepEqual(b.floorPeople,[30,20])
  assert.equal(c.corrections.people.value,'20')
})
