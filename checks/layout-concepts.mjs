import fs from 'node:fs'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {floorAreas} from '../src/geometry.js'
const out='checks/layout-concepts'
fs.mkdirSync(out,{recursive:true})
const cases={
  office:['24 logon ka software house hai, jin mein 2 managers hain. Visitor reception, meeting aur park-facing project lounge chahiye.','12-seat café with separate evening access.'],
  hospital:['Hospital OPD with reception, waiting, private patient consultation and a clinical handwash basin.'],
  specialist:['Ceramic conservation laboratory'],
  limit:['24 people in a software house including 2 managers. Exactly two enclosed rooms.']
}
const run=process.argv[2]||'baseline',which=process.argv[3]||'office'
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--use-gl=angle','--use-angle=gl','--ozone-platform=x11']})
try {
const p=await browser.newPage({viewport:{width:1366,height:768}}),l=s=>p.locator(s),next=()=>l('#wizard-next').click()
await p.goto('http://127.0.0.1:8001');await l('#site-fields summary').click()
await l('#rect-w').fill('55');await l('#rect-d').fill('25');await l('#rectangle').click();await next()
for(const [i,c] of ['Road','Open Ground','Open Ground','Park'].entries()){await l('#edge-list').selectOption(String(i));await l('#edge-context').selectOption(c)}
await next();await l('[name=count]').fill(String(cases[which].length));await l('[name=count]').press('Tab')
await l('[name=name]').fill(which+' · '+run)
for(const [i,t] of cases[which].entries())await l('[data-text="'+i+'"]').fill(t)
if(which==='office')await l('[data-access="1"]').selectOption('independent')
if(['park','courtyard'].includes(run))await l('[name=concept]').selectOption(run)
await next();await l('#wizard').waitFor({state:'hidden',timeout:120000})
const m=await p.evaluate(()=>{const a=JSON.parse(localStorage.getItem('cedar-sites-v3'));return a.list[a.active]})
if(run!=='baseline'){
 const concept=m.concepts.find(c=>c.key===m.concept)
 assert.deepEqual(concept.flags,[])
 if(which==='office'){assert.equal(m.concept,run);assert.equal(m.floors[1].activityChecks.routes.length,2);assert.ok(m.floors[1].publicRoute)}
 if(which==='specialist'){assert.ok(m.floors[0].items.some(o=>o.name==='Padded handling bench'));assert.ok(m.brief.descriptions[0].research.some(r=>r.status==='Source retrieved'))}
 if(which==='hospital')assert.equal(m.floors[0].activityChecks.routes.length,2)
 if(which==='limit')assert.equal(m.floors[0].items.filter(o=>o.type==='room'&&!o.open).length,2)
}
const prefix=out+'/'+which+'-'+run
fs.writeFileSync(prefix+'.json',JSON.stringify(m))
for(const [i,f] of m.floors.entries()){
 await l('#levels button').nth(i).click();if(run!=='baseline')await l('#plan-fit').click()
 await l('#board').screenshot({path:prefix+'-'+i+'.png'})
 if(run!=='baseline'){await l('#fit-building').click();await l('#board').screenshot({path:prefix+'-'+i+'-building.png'})}
}
console.log(JSON.stringify(m.floors.map((f,i)=>({floor:f.name,areas:floorAreas(m,i),rooms:f.items.filter(o=>o.type==='room').map(o=>o.name),method:m.brief.descriptions[i].method,issues:m.issues}))))
if(run!=='baseline'&&which==='office'){
 await l('#levels button').first().click();await l('[data-mode=walk]').click();await l('#world canvas').waitFor();await p.waitForTimeout(1800);await l('#board').screenshot({path:prefix+'-eye.png'})
}
}finally{await browser.close()}
