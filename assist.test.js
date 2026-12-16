import {test} from 'node:test'
import assert from 'node:assert/strict'
import {newLevel,compileLevels,readMessage} from './src/guided-brief.js'
import {localWriting,snapshotContext} from './src/writing.js'
import {programme,defaultBrief} from './src/programme.js'
import {recoverMissing,checkBuilt} from './src/plan-contract.js'
import {generate} from './src/generator.js'
import {designRequest,validateLayouts} from './src/models.js'
import {example} from './src/model-check.js'

test('Ground draft, scope and manual counts precede cross-floor suggestions',()=>{
 const b={...defaultBrief(),buildingKind:'Software House',levels:[newLevel('Software House'),newLevel('Software House')]}
 const [a,u]=b.levels.map(l=>l.areas[0])
 a.text='35 member 1 meeting room 2 manager room ExamplePerson'
 readMessage(a)
 assert.deepEqual([a.fields.people.value,a.fields.meetings.value,a.fields.cabins.value,a.fields.managers,a.fields.desks],['35','1','2',undefined,undefined])
 const c=snapshotContext(b,1)
 assert.ok(!JSON.stringify(c).includes('ExamplePerson'))
 assert.match(localWriting(c).suffix,/manager rooms/)
 a.corrections.meetings={value:'0',source:'manual'}
 assert.doesNotMatch(localWriting(snapshotContext(b,1)).suffix,/meeting room/)
 u.text='Upar bhi software house ka hissa hai, samajh nahi aa raha kya banaun.'
 readMessage(u);compileLevels(b)
 assert.equal(programme(b,1).filter(r=>['reception','meeting','manager','work'].includes(r.role)).length,0)
 u.text='Upar ek aur meeting room';readMessage(u);compileLevels(b)
 assert.equal(programme(b,1).filter(r=>r.role==='meeting').length,1)
 a.scope='building';u.text='10 staff';readMessage(u);compileLevels(b)
 assert.deepEqual(b.floorPeople,[25,10])
 b.levels[1]=newLevel('Café')
 assert.match(localWriting(snapshotContext(b,1)).suffix,/Customers/)
})
test('Both actual floors retain scoped rooms and attachments after deterministic repair',()=>{
 const {plot,brief}=example()
 const c={...designRequest(plot,brief),compactReply:true,fitSeeds:generate(plot,brief,null,true)}
 const v={version:2,revision:c.revision,units:'m',options:c.fitSeeds.map(({optionId,zones},i)=>({optionId,reason:'Fixture',zones:zones.map(({id,x,z})=>({id,x,z,arrangement:i?'mirror-x':'original'}))}))}
 const missing=v.options[0].zones.pop().id
 assert.throws(()=>validateLayouts(v,c),/Missing/)
 assert.equal(recoverMissing(v,c)[0].id,missing)
 brief.proposal=validateLayouts(v,c)
 const model=generate(plot,brief),ledger=checkBuilt(model,brief)
 assert.equal(ledger.length,2)
 for(const f of ledger)assert.deepEqual(f.expected,f.validated)
 model.floors[1].items=model.floors[1].items.filter(r=>r.type!=='room')
 assert.throws(()=>checkBuilt(model,brief),e=>e.level===1)
})
