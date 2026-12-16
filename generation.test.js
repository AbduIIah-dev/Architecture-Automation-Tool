import {test} from 'node:test'
import assert from 'node:assert/strict'
import {briefPatch,newArea,readMessage,keys,suggestDefaults} from './src/guided-brief.js'
import {modelTask,designProposal,validateLayouts} from './src/models.js'
import {loadProblem,loadTotal} from './src/owner-site.js'
import {occupancy} from './src/pakistan.js'
import {register,coordination} from './src/engineering.js'
import {readFileSync} from 'node:fs'
const office='Software House'

test('Ground scope, malformed optional entry and locked numeric values',async()=>{
 const a=newArea(office)
 await assert.rejects(modelTask({...a,text:'  '},null,{}),/Pehle/)
 assert.ok(!keys(office,0).includes('access')&&keys(office,0).includes('accessibility'))
 a.text='Ground par 25 staff hain, jin mein 2 managers hain. 20 desks aur 1 meeting room chahiye.'
 readMessage(a)
 assert.deepEqual(['people','managers','desks','meetings'].map(k=>a.fields[k].value),['25','2','20','1'])
 a.corrections.desks={value:'22'};a.policies.desks='locked'
 const patch={access:'bad',people:25,meetings:0,desks:20}
 assert.deepEqual(briefPatch(a,patch,0),{fields:{people:'25',meetings:'0'},review:[]})
 assert.deepEqual(briefPatch(a,patch,1).review,['access'])
 assert.equal(a.corrections.desks.value,'22')
})
test('Inter-floor entry aliases, no default access, Urdu and Roman Urdu',()=>{
 const a=newArea('House')
 for(const text of ['Upar wali family ke liye alag raasta.','Rental with separate entrance','کرایہ دار کے لیے الگ راستہ']){
   a.text=text;readMessage(a);assert.equal(a.fields.access.value,'independent')
 }
 for(const [key,expected] of [['Shared entry','shared'],['Separate','independent'],['Controlled access','controlled'],['Not sure',undefined]])assert.equal(briefPatch(a,{access:key},1).fields.access,expected)
 const b=newArea(office);suggestDefaults(b,0)
 assert.equal(b.fields.people,undefined);assert.match(b.fields.workPattern.source,/assumption/)
 b.text='۲۵ اسٹاف ۲ مینیجر ۲۰ ڈیسک ۱ میٹنگ روم';readMessage(b)
 assert.deepEqual(['people','managers','desks','meetings'].map(k=>b.fields[k].value),['25','2','20','1'])
})
test('Owner candidate use does not assign unrelated shared loads',()=>{
 assert.deepEqual(occupancy('Software House').choices,['Office work areas'])
 assert.equal(occupancy('Café').load,'Dining rooms and restaurants')
 assert.equal(occupancy('Training Centre').choices.length,0)
})
test('One physical entry, operating mass and recalculated roof load path',()=>{
 const m=JSON.parse(readFileSync('checks/engineering-review/Harbour-Cafe.json'))
 const item={id:'load-test',level:'Ground floor',type:'Battery bank',mass:750,count:2,x:15,z:12}
 m.brief.loads=[item]
 const get=i=>register(m,i).rows.filter(r=>r.id===item.id)
 assert.equal(get(0)[0].quantity,1500)
 assert.match(loadTotal(item),/1500 kg/)
 const prior=structuredClone(m)
 item.level='Roof'
 assert.equal(get(0).length,0)
 assert.equal(get(7).length,1)
 assert.equal(get(7)[0].caseId,'Roof')
 assert.ok(Math.abs(get(7)[0].kN-14.709975)<1e-7)
 coordination(m,prior)
 assert.equal(m.analysis.history.at(-1).state,'Outdated')
 item.mass=null;assert.equal(get(7)[0].kN,null)
 for(const mass of [0,-1,Infinity,NaN]){
   item.mass=mass;assert.ok(loadProblem([item],m.floors))
 }
 item.mass=750
 assert.ok(loadProblem([item,item],m.floors))
 assert.ok(loadProblem([{...item,count:.5}],m.floors))
})
const c={version:2,revision:2,options:['one','two'],rooms:[0,1].map(level=>({id:level+'-0',level,width:2,depth:3})),levels:[[],[]],floorBoundaries:[0,1].map(()=>[[0,0],[10,0],[10,10],[0,10]]),keepClear:[],compactReply:true}
const reply=(ctx=c)=>({version:2,units:'m',revision:2,options:ctx.options.map((optionId,i)=>({optionId,reason:'Example',zones:ctx.rooms.map(({id})=>({id,x:i+1,z:1,arrangement:'original'}))}))})
test('Complete compact proposal still rejects invalid IDs, revisions, positions and holes',()=>{
 const val=reply()
 assert.equal(validateLayouts(val,c).zones.length,2)
 for(const patch of [{x:NaN},{z:10},{id:'0-0'},{arrangement:'bad'},{door:[]}]){
   const invalid=reply();Object.assign(invalid.options[0].zones[1],patch)
   assert.throws(()=>validateLayouts(invalid,c))
 }
 assert.throws(()=>validateLayouts(val,{...c,revision:3}))
 assert.throws(()=>validateLayouts(val,{...c,holes:[[[[1,1],[2,1],[2,2],[1,2]]]]}))
})
test('Truncated job splits by floor once with shared boundary. No retries for blocked or denied requests',async t=>{
 const profile={tested:true,provider:'Gemini',ref:'fixture'}
 const previous=globalThis.fetch
 t.after(()=>{globalThis.fetch=previous})
 for(const [code,n] of [['TRUNCATED',3],['BLOCKED',1],['HTTP_403',1],['ROOT',2]]){
   let calls=0
   globalThis.fetch=async (url,req)=>{
     const ctx=JSON.parse(req.body).context
     calls++
     assert.deepEqual(ctx.floorBoundaries,c.floorBoundaries)
     return calls===1?Response.json({error:'Fixture rejection',code},{status:422}):Response.json({value:reply(ctx),model:'fixture',provider:'Gemini'})
   }
   if(n>1)assert.equal((await designProposal(c,profile)).proposal.zones.length,2)
   else await assert.rejects(designProposal(c,profile),/Fixture rejection/)
   assert.equal(calls,n)
 }
})

test('Mixed office and café classifications are scoped to stable area IDs, with a separate server check',async()=>{
 const {ruleAudit}=await import('./src/pakistan.js')
 const m=JSON.parse(readFileSync('checks/engineering-review/Harbour-Cafe.json'))
 m.floors=[{brief:'Workplace + Café',items:[{role:'work',department:'a'},{role:'server',department:'a'},{role:'seating',department:'b'}].map(r=>({...r,id:r.role,name:r.role,type:'room'}))}]
 const b=m.brief
 b.levels=[{areas:[{type:'Café',id:'b'},{type:'Software House',id:'a'}]}]
 b.zoneClasses={'a-Software House':'Office work areas','b-Café':'Dining rooms and restaurants'}
 Object.assign(b,{authority:'SBCA',scopeConfirmed:true,scheme:'Synthetic'})
 Object.assign(b.technical,{City:'Karachi','Land agency':'Synthetic','Project date':'2026-01-01','Scope evidence':'Synthetic',Exceptions:'Reviewed · none applicable','Imposed kN/m²':2.4,'Floor load assumptions and sources':'Synthetic'})
 const row=id=>ruleAudit(m).decisions.find(d=>d.element===id)
 assert.equal(row('work').status,'Applied')
 assert.equal(row('seating').status,'Failed')
 assert.equal(row('server').status,'Missing evidence')
 b.technical['Imposed kN/m²']=2.39
 assert.equal(row('work').status,'Failed')
 b.scopeConfirmed=false
 assert.equal(ruleAudit(m).evaluated,0)
})
