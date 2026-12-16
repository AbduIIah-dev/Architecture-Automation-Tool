import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {checkBuilt} from './src/plan-contract.js'
import {checkActivities} from './src/concepts.js'
import {checkDoors} from './src/sweeps.js'
import {coordinateLayouts,detectProvider,validateLayouts} from './src/models.js'
import {programme} from './src/programme.js'

const project=()=>JSON.parse(readFileSync(new URL('./public/projects/juniper.json',import.meta.url)))

test('Juniper has one shared reception, a dedicated server room upstairs and 35 working positions',()=>{
  const m=project()
  const ledger=checkBuilt(m,m.brief)
  assert.equal(ledger.length,2)
  assert.deepEqual(m.floors.map(f=>f.items.filter(o=>o.laptop&&o.kind==='desk').length),[15,20])
  for(const [role,counts] of Object.entries({reception:[1,0],manager:[2,0],meeting:[1,0],booth:[0,2],server:[0,1]})){
    assert.deepEqual(m.floors.map((_,i)=>programme(m.brief,i).filter(o=>o.role===role).length),counts)
  }
  for(const [i,f] of m.floors.entries()){
    checkActivities(m,i)
    assert.deepEqual(f.activityChecks.flags,[])
    assert.deepEqual(checkDoors(m,i),[])
    assert.equal(ledger[i].area.overlap,0)
    assert.equal(ledger[i].area.confirmed,460)
    assert.ok(ledger[i].area.unused<.15*ledger[i].area.confirmed)
  }
  m.brief.descriptions[1].text='Engineering team with a separate reception.'
  assert.equal(programme(m.brief,1).filter(r=>r.role==='reception').length,1)
  assert.equal(programme(m.brief,1).filter(r=>r.role==='server').length,0)
})

test('Gemini compact fits repair the conflicting alternative and still reject duplicate IDs',()=>{
  assert.equal(detectProvider('AQ.example'),'Gemini')
  const options=['arrival','neighbourhood']
  const rooms=[0,1].map(n=>({id:'0-'+n,level:0,width:3,depth:4,role:'work'}))
  const value={version:2,revision:1,units:'m',options:options.map((optionId,i)=>({optionId,reason:'Access',
    zones:rooms.map(({id},j)=>({id,x:j*4,z:i*5,arrangement:'mirror-x'}))}))}
  const c={revision:1,options,rooms,compactReply:true,keepClear:[],floorBoundaries:[[[0,0],[10,0],[10,10],[0,10]]],fitSeeds:structuredClone(value.options)}
  value.options[0].zones[1].x=1
  value.options[1].zones[1].x=5
  assert.throws(()=>validateLayouts(value,c),/overlaps/)
  const recovered=[],p=coordinateLayouts(value,c,recovered)
  assert.deepEqual(recovered,[{option:'arrival',id:'0-1',reason:'Coordinated fit'}])
  assert.equal(p.options[0].zones[1].arrangement,'mirror-x')
  assert.equal(p.options[1].zones[1].x,5)
  value.options[0].zones[1].id='0-0'
  assert.throws(()=>coordinateLayouts(value,c,[]),/duplicate/)
})
