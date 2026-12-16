import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {office} from './checks/study-sample.mjs'
import {assess} from './src/navigation.js'
import {checkDoors} from './src/sweeps.js'
import {openingsOnPlan} from './src/design.js'
import {chairFix,review,meetingChange,geometryKey,privacy,clearRay,editIntent,verifyChange} from './src/study-checks.js'
import {solarVector,indoor,agents,dayRoute,sunStudy} from './src/study-environment.js'
import {scenarioRequest,scenarioResult,compactPlan,quantities,price} from './src/study-options.js'
import {proposeTenantEntry} from './src/public-route.js'
import {portfolio} from './src/portfolio.js'
import {generate} from './src/generator.js'
import {distance} from './src/geometry.js'
const sample=office()
test('Review identifies a real chair in the door swing and clears it after relocation',()=>{
 const m=structuredClone(sample),f=m.floors[0],room=f.items.find(o=>o.role==='meeting'),chair=f.items.find(o=>o.kind==='chair'&&o.room===room.id)
 const door=openingsOnPlan(m,0).find(o=>o.wallObject.owner===room.id)
 const [x,z]=door.line[0].map((v,j)=>(v+door.line[1][j])/2)
 chair.x=Math.max(room.x+.05,Math.min(room.x+room.w-.7,x-.32))
 chair.z=Math.max(room.z+.05,Math.min(room.z+room.d-.7,z-.32))
 assert.ok(checkDoors(m,0).some(o=>o.other===chair.id))
 assert.ok(review(m,0).some(o=>o.id===chair.id))
 const fixed=chairFix(m,0,chair.id)
 assert.ok(fixed)
 assert.ok(!review(fixed,0).some(o=>o.id===chair.id))
 assert.equal(assess(fixed,0).length,0)
 chair.locked=true;assert.equal(chairFix(m,0,chair.id),null)
})
test('Scoped request keeps 24 workstations and all existing items. Locked geometry and tiny region rejected',()=>{
 const intent=editIntent('Yahan meeting room add karo, meri 24 seats kam na hon.')
 assert.equal(intent.minSeats,24)
 const p=meetingChange(sample,0,{x:1,z:1,w:34,d:19},intent)
 assert.deepEqual(p.next.floors[0].items.slice(0,sample.floors[0].items.length),sample.floors[0].items)
 assert.equal(p.next.floors[0].items.filter(o=>o.kind==='desk').length,24)
 assert.ok(p.routes.length&&p.after>=p.before)
 assert.notEqual(geometryKey(p.next),p.base)
 const locked=structuredClone(sample);locked.floors[0].items[0].locked=true
 assert.throws(()=>verifyChange(locked,p.next,0),/Locked/)
 assert.throws(()=>meetingChange(sample,0,{x:0,z:0,w:2,d:2},intent),/No fit/)
})
test('21:00 Harbour Café cannot cross a closed office. A separate real entry and route restore access',()=>{
 const m=JSON.parse(readFileSync('checks/engineering-review/Harbour-Cafe.json'))
 m.floors[0].brief='Workplace'
 const settings={hour:21,officeClose:18,publicClose:23,people:8}
 assert.match(dayRoute(m,1,settings).reason,/Office closed/)
 m.floors[1].access.public='independent';proposeTenantEntry(m)
 const path=dayRoute(m,1,settings)
 assert.ok(path.length>0,path.reason)
 assert.ok(path.points.some(p=>p[2]===1))
 for(const t of [1,3,5]){
   const group=agents(path,t)
   assert.ok(group.length>0)
   for(const [i,p] of group.entries())for(const q of group.slice(i+1))assert.ok(distance(p,q)>=.6)
 }
 const door=m.floors[0].openings.find(o=>o.tenantLevel===1)
 assert.match(dayRoute(m,1,{...settings,closed:[door.id]}).reason,/closure/)
 for(const hour of [9,13,18])assert.ok(dayRoute(sample,0,{...settings,hour}).length)
})
test('Guest view compares the same eye ray with an opaque screen, door and window',()=>{
 const m=structuredClone(sample),f=m.floors[0]
 const r=f.items.find(o=>o.open);r.role='bedroom'
 f.items=[r];f.openings=f.openings.filter(o=>o.entrance)
 const g=privacy(m,0),screen=privacy(m,0,true)
 assert.ok(g.visible.length)
 assert.equal(screen.visible.length,0)
 for(const kind of ['door','window','solid'])assert.equal(clearRay([0,0],[2,0],[{kind,p:[1,-1],q:[1,1]}]),kind!=='solid')
})
test('Karachi local time, north rotation, night and missing thermal inputs',()=>{
 const c={lat:24.86,lon:67.01,utc:5,date:'2026-06-21',hour:9,north:0}
 const am=solarVector(c),pm=solarVector({...c,hour:16}),rotated=solarVector({...c,north:90})
 assert.ok(am.x>0&&pm.x<0&&Math.abs(rotated.z-am.x)<.001)
 assert.ok(sunStudy(sample,0,c).roof>0)
 assert.equal(sunStudy(sample,0,{...c,hour:0}).roof,0)
 assert.ok(indoor({outdoor:25}).missing.includes('airflow'))
 assert.equal(indoor({source:'Synthetic',outdoor:25,ua:100,airflow:50,occupants:2,watts:75,gains:150}).value,27)
})
test('Expansion keeps baseline and names unmet requirements on a small footprint',()=>{
 const small=office(22,16),original=geometryKey(small)
 const {plot,brief,previous}=scenarioRequest(small,0,50)
 const result=scenarioResult(small,0,50,generate(plot,brief,previous))
 assert.ok(result.issues.length)
 assert.equal(original,geometryKey(small))
 assert.ok(!result.layout.studies)
})
test('Dated synthetic rates measure quantity changes, undo and incomplete pricing',()=>{
 const m=structuredClone(sample)
 const q=quantities(m),rates={source:'Synthetic',date:'2026-06-01',Economywall:10,Economywindow:12,Economyfloor:9,Economyfurniture:100}
 const total=price(q,rates,5000)[0].subtotal
 assert.ok(total>0&&price(q,rates)[1].missing.length)
 assert.ok(price(q,{...rates,source:''})[0].missing.length)
 const piece=m.floors[0].items.find(o=>o.kind==='chair')
 m.floors[0].items.push({...piece,id:'additional'})
 assert.ok(Math.abs(price(quantities(m),rates)[0].subtotal-total-100)<.001)
 m.floors[0].items.pop()
 assert.equal(price(quantities(m),rates)[0].subtotal,total)
})
test('Portfolio omits draft text and requires a baseline and captures',()=>{
 const m=structuredClone(sample)
 m.brief.levels[0].areas[0].text='Hidden draft text'
 m.brief.designTrace={model:'secret-model'}
 const baseline=compactPlan(m)
 const x=baseline.floors[0].items[0].x
 m.floors[0].items[0].x+=1
 assert.equal(baseline.floors[0].items[0].x,x)
 assert.throws(()=>portfolio(m,baseline,[]))
 const html=portfolio(m,baseline,['data:image/jpeg;base64,AA'],true)
 assert.ok(html.includes('.webm')&&!html.includes('Hidden draft text')&&!html.includes('secret-model'))
})
