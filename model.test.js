import test from 'node:test'
import assert from 'node:assert/strict'
import {advance,building,flight,H,editDoor,walls} from './src/model.js'
test('walk both flights up and down',()=>{
 for(let i=0;i<2;i++){
  const s=flight(i);let p={x:s.x+1,y:i*H,z:s.z-.1*s.dir}
  for(let j=0;j<83;j++)p=advance(building,p,0,s.dir*.1)
  assert.ok(Math.abs(p.y-(i+1)*H)<.001)
  for(let j=0;j<83;j++)p=advance(building,p,0,-s.dir*.1)
  assert.ok(Math.abs(p.y-i*H)<.001)
 }
})
test('edit closes old opening and opens new path on floor two',()=>{
 const m=structuredClone(building),r=m.floors[2].rooms[1]
 editDoor(r,1.15);const edges=walls(m.floors[2])
 assert.ok(edges.some(s=>s.z===5&&s.b===5&&s.x===7&&Math.abs(s.a-7.4)<.0001))
 for(const [x,pass] of [[8.15,true],[10.5,false]]){
 let p={x,y:2*H,z:5.55};for(let i=0;i<12;i++)p=advance(m,p,0,-.1)
 assert.equal(p.z<5,pass)
 }
})
test('invalid offsets bounded and other floors independent',()=>{
 const m=structuredClone(building);const r=m.floors[2].rooms[0];editDoor(r,-10);assert.equal(r.door,1.05)
 editDoor(r,NaN);assert.equal(r.door,1.05);assert.equal(m.floors[0].rooms[0].door,3.5)
})

import {splitRooms,newProject} from './src/model.js'
test('shared partition preserves floor area and changes wall geometry',()=>{
 const floor=newProject('training').floors[1]
 splitRooms(floor,1,8.25)
 assert.equal(floor.rooms[0].w,5.75)
 assert.equal(floor.rooms[1].x,5.75)
 assert.equal(floor.rooms[1].name,'Computer lab')
 assert.equal(floor.rooms[2].w,7)
})
