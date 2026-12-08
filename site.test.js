import test from 'node:test'
import assert from 'node:assert/strict'
import {createSite,edges,slabs,validate,advanceSite,siteFlight} from './src/site.js'
const site=()=>createSite({name:'Centre',use:'Retail',width:24,depth:20,shape:'L',road:'East',briefs:['Shop','Offices','Training']})
const room=(id,x,z)=>({id,type:'room',x,z,w:4,d:3,door:null})
const core={type:'stair',id:'stair',x:2,z:2,w:4,d:10}
test('L-shaped plot has exact area and road-facing opening on ground only',()=>{
 const m=site()
 assert.equal(slabs(m).reduce((sum,s)=>sum+s.w*s.d,0),360)
 assert.equal(edges(m,0).filter(s=>s.x===24&&s.a===24).length,2)
 assert.equal(edges(m,1).filter(s=>s.x===24&&s.a===24).length,1)
 assert.throws(()=>validate(m,0,room('a',16,12)))
})
test('shared room edge and walkthrough both use the door opening',()=>{
 const m=site(),a=room('a',1,1),b=room('b',5,1)
 a.door={side:'East',size:1,at:1.5}
 m.floors[0].items.push(a)
 validate(m,0,b);m.floors[0].items.push(b)
 const walk=z=>advanceSite(m,{x:4.68,z,y:0},.1,0).x
 assert.ok(Math.abs(walk(2.5)-4.78)<1e-8);assert.equal(walk(1.3),4.68)
 a.door=null;assert.equal(walk(2.5),4.68)
 assert.throws(()=>validate(m,0,room('c',4,2)))
})
test('moving the stair reserves its opening on every level and both flights are walkable',()=>{
 const m=site();validate(m,0,core);m.core=core
 assert.equal(slabs(m).reduce((sum,s)=>sum+s.w*s.d,0),328)
 for(const i of [0,1]){
 const s=siteFlight(m,i);let p={x:s.x+1,z:s.z,y:i*3.8}
 for(let n=0;n<80;n++)p=advanceSite(m,p,0,.1*s.dir)
 assert.ok(Math.abs(p.y-(i+1)*3.8)<.001)
 }
 m.floors[2].items.push(room('c',8,2))
 assert.throws(()=>validate(m,0,{...core,x:8}))
})
