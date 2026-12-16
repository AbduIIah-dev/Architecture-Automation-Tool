// Independent, synthetic wire omission on a real floor programme. No network provider.
import {chromium} from 'playwright'
import {writeFileSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {example} from '../src/model-check.js'
import {newLevel,compileLevels,readMessage} from '../src/guided-brief.js'
import {proposeTarget} from '../src/floor-target.js'
import {generate} from '../src/generator.js'
import {designRequest,designProposal,validateLayouts} from '../src/models.js'
import {checkBuilt} from '../src/plan-contract.js'
import {floorAreas} from '../src/geometry.js'
import {programme} from '../src/programme.js'

const dir='checks/assist-review/'
mkdirSync(dir,{recursive:true})
const {plot,brief}=example()
plot.points=[[0,0],[40,0],[40,25],[0,25]]
brief.technical['Roof use']='Solar'
brief.buildingKind='Software House'
brief.levels=[newLevel(brief.buildingKind),newLevel(brief.buildingKind)]
const [a,u]=brief.levels.map(l=>l.areas[0])
a.text='mujha 35 member par mushtami; software osue banna ha jis ma 1 meeting room or 2 manager room or bakis ab cez ehoa gi jo software hosue ma hoti ha'
u.text='Upar bhi software house ka hissa hai, samajh nahi aa raha kya banaun.'
for(const area of [a,u])readMessage(area)
compileLevels(brief);brief.target=proposeTarget(plot,brief,'proposed')
const c={...designRequest(plot,brief),fitSeeds:generate(plot,brief,null,true),compactReply:true}
c.keepClear=c.fitSeeds[0].core
const missing=c.rooms.filter(r=>r.level===0).slice(-2).map(o=>o.id)
const wire={version:2,units:'m',revision:c.revision,options:c.fitSeeds.map((s,n)=>({optionId:s.optionId,reason:'Synthetic response for regression',zones:s.zones.filter(z=>!missing.includes(z.id)).map(({id,x,z})=>({id,x,z,arrangement:n?'mirror-x':'original'}))}))}
assert.throws(()=>validateLayouts(wire,c),/Missing/)
const initial=global.fetch
global.fetch=async()=>Response.json({provider:'Gemini',model:'synthetic',value:wire})
const {proposal,trace}=await designProposal(c,{provider:'Gemini',tested:true,ref:'mock'})
global.fetch=initial
const current=generate(plot,{...brief,proposal,designTrace:trace})
current.generationSource='Synthetic omission · deterministic repair'
const ledger=checkBuilt(current,brief)
for(const [i,f] of ledger.entries())f.received=wire.options[0].zones.filter(z=>z.id.startsWith(i+'-')).map(z=>z.id)
const legacy=structuredClone(brief)
// Replay only the fields observed from the unpatched parser on this text.
const old=legacy.levels[0].areas[0]
delete old.fields.people;delete old.fields.cabins
old.fields.managers={value:'2',source:'explicit'}
compileLevels(legacy)
legacy.descriptions[1].sharedTeam=false
const prior=generate(plot,legacy)
prior.generationSource='Synthetic baseline · previous parser fields'
const b=await chromium.launch({channel:'chrome'})
try{
 const p=await b.newPage({viewport:{width:1366,height:760},reducedMotion:'reduce'})
 await p.addInitScript(list=>{if(!localStorage.getItem('cedar-sites-v3'))localStorage.setItem('cedar-sites-v3',JSON.stringify({list,active:'before'}))},{before:prior,after:current})
 await p.goto('http://127.0.0.1:8001/')
 let view
 for(const id of ['before','after']){
   if(id==='after'){
     await p.click('#project-menu summary');await p.selectOption('#projects',id)
     await p.waitForFunction(()=>document.querySelector('#projects').value==='after')
     await p.reload()
   }
   const saved=await p.evaluate(()=>{const a=JSON.parse(localStorage.getItem('cedar-sites-v3'));return a.list[a.active]})
   for(const [i,f] of saved.floors.entries()){
     await p.selectOption('#levels',String(i))
     const currentView=await p.getAttribute('#drawing','viewBox')
     view??=currentView;assert.equal(view,currentView)
     if(id==='after'){
       ledger[i].saved=f.items.filter(r=>r.type==='room').map(o=>o.id)
       ledger[i].rendered=await p.evaluate(ids=>ids.filter(k=>document.querySelector('#drawing [data-id="'+k+'"]')),ledger[i].mapped)
       assert.deepEqual(ledger[i].rendered,ledger[i].mapped)
       assert.deepEqual(ledger[i].saved.sort(),ledger[i].mapped.slice().sort())
     }
     await p.screenshot({path:dir+id+'-'+i+'.png'})
   }
 }
 const source=programme(brief,0)
 const report={scope:'Synthetic replay. Pre-fix fields captured separately. No original request body.',view,missing:missing.map(id=>({id,name:source[+id.split('-')[1]].name})),firstDivergence:'Response option zones',repaired:trace.recovered,ledger,before:prior.floors.map((f,i)=>({count:f.items.filter(o=>o.type==='room').length,desks:f.items.filter(o=>o.kind==='desk').length,unused:floorAreas(prior,i).unassigned}))}
 writeFileSync(dir+'recovery.json',JSON.stringify(report,null,2))
 console.log('PASS recovered and saved',report.missing,report.before)
}finally{await b.close()}
