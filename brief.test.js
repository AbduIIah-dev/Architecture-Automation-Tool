import test from 'node:test'
import assert from 'node:assert/strict'
import {localFields,effective,briefError} from './src/brief-text.js'
import {programme,defaultBrief} from './src/programme.js'
import {siteEdges} from './src/public-route.js'

const description=text=>({text,fields:localFields(text),corrections:{},method:'local'})
test('a corrected enrolment recalculates the proposed split and an explicit split must balance',()=>{
  const f=description('IT training for 40 students in do classes')
  assert.equal(effective(f).split.value,'20, 20')
  f.corrections.students={value:'39',source:'confirmed'}
  assert.deepEqual(effective(f).split,{value:'20, 19',source:'suggested'})
  f.corrections.split={value:'17, 22',source:'confirmed'}
  assert.equal(briefError(f),'')
  f.corrections.split.value='20, 20';assert.ok(briefError(f))
})
test('negation, mixed specialist uses and an unresolved ward quantity survive interpretation',()=>{
  assert.equal(localFields('Mujhe café nahi chahiye.').uses,undefined)
  assert.equal(localFields('A café and an instrument restoration atelier').uses.value,'Café, instrument restoration atelier')
  assert.ok(briefError(description('20 wards')))
  assert.equal(briefError(description('20 beds')),'')
})
test('per-floor room counts reach the selected programme',()=>{
  for(const [text,kind,expected] of [['House with 2 bedrooms','bed',2],['Clinic with 4 consultation rooms','couch',4],['Upper floor with 20 beds','bed',20],['A 7-seat café','chair',7]]){
    const f=description(text),brief={...defaultBrief(),uses:[f.fields.uses.value],descriptions:[f]}
    assert.equal(programme(brief,0).flatMap(r=>r.fixtures).filter(o=>o.kind===kind).length,expected)
  }
})
test('irregular boundary edits move the assigned context with its endpoints',()=>{
  const plot={north:0,points:[[0,0],[16,0],[12,8],[0,10]],edges:['Road','Open Ground','Lane','Garden'].map((context,id)=>({context,id}))}
  const a=siteEdges(plot);plot.points[1]=[18,2];const b=siteEdges(plot)
  assert.deepEqual(a.map(e=>e.id),b.map(e=>e.id));assert.equal(b[1].context,'Open Ground')
  assert.deepEqual(b[1].p,[18,2]);assert.notEqual(a[1].bearing,b[1].bearing)
})

test('the activity programme keeps optional fittings and proposed quantities separate from the brief',async()=>{
  const {spatialProgramme}=await import('./src/spatial-programme.js')
  for(const [text,role] of [['House with 3 bedrooms','bedroom'],['Office with 4 workstations','work'],['Clinic with 2 consultation rooms','consult'],['A 30-seat café','cafe'],['IT training for 40 students in 2 classes','classroom']]){
    const f=description(text),rooms=programme({...defaultBrief(),uses:[f.fields.uses.value],descriptions:[f]},0)
    const plan=spatialProgramme(f,rooms)
    assert.ok(plan.journeys[0].sequence.includes(role));assert.ok(plan.actors.length>=2)
    if(role==='classroom'){assert.ok(plan.assumptions.split);assert.equal(plan.explicit.split,undefined);assert.equal(plan.optional.length,1);assert.equal(rooms.flatMap(r=>r.fixtures).filter(p=>p.kind==='wc').length,2)}
  }
  const small=description('Training centre with 8 students')
  const suite=programme({...defaultBrief(),uses:['Training'],descriptions:[small]},0)
  assert.equal(suite.some(r=>r.role==='waiting'),false);assert.ok(suite.find(r=>r.role==='reception').fixtures.some(o=>o.kind==='sofa'))
})
test('site strips are clipped around a reentrant boundary',async()=>{
  const {subtractPolygons,signedArea}=await import('./src/geometry.js')
  const plot=[[0,0],[12,0],[12,5],[6,5],[6,7],[12,7],[12,12],[0,12]]
  const strip=[[6,5],[12,5],[12,11],[6,11]],outside=subtractPolygons(strip,[plot])
  assert.equal(outside.length,1);assert.equal(Math.abs(signedArea(outside[0].outer)),12)
})
