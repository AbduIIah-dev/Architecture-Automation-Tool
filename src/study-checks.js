import {bounds,contains,distance,encloses,floorAreas,floorOutline,intersects,overlaps,pairs,rectPoints,segmentDistance} from './geometry.js'
import {entrancePoint,floorStacks,objectBounds,stairLanding,validateGeometry,wallPieces} from './design.js'
import {assess} from './navigation.js'
import {checkDoors} from './sweeps.js'
import {visitorRoute} from './public-route.js'
import {programme} from './programme.js'
import {defaultBrief} from './programme.js'
import {newLevel,compileLevels,readMessage} from './guided-brief.js'

export const centre=r=>[r.x+r.w/2,r.z+r.d/2]
const middle=w=>w.p.map((x,i)=>(x+w.q[i])/2)
export const rooms=f=>f.items.filter(r=>r.type==='room')
export const seats=f=>f.items.filter(r=>r.kind==='chair'||r.kind==='sofa').reduce((n,o)=>n+(o.seats||1),0)
export const desks=f=>f.items.filter(o=>o.kind==='desk').length
export function geometryKey(m){
  const body=JSON.stringify([m.brief.revision,m.plot,m.footprint,m.core,m.stacks,m.floors.map(f=>[f.outline,f.items,f.openings,f.manualEdits])])
  let hash=2166136261
  for(let j=0;j<body.length;j++)hash=Math.imul(hash^body.charCodeAt(j),16777619)
  return (hash>>>0).toString(36)
}
export function clearRay(a,b,segments){
  return !segments.some(w=>!['window','door'].includes(w.kind)&&intersects(a,b,w.p,w.q))
}
export function privacy(m,i,screen=false,neighbour=null){
  const f=m.floors[i],walls=wallPieces(m,i),entry=i?stairLanding(m,i):entrancePoint(m)
  const privateRooms=rooms(f).filter(r=>['bedroom','family','living','ward','consult'].includes(r.role))
  const guest=rooms(f).find(o=>/guest|waiting|reception|lounge|living|cafe/.test(o.role))
  const route=guest&&visitorRoute(m,i,guest)
  const points=route?.legs.filter(l=>l.floor===i&&l.kind==='walk').flatMap(l=>l.points)||[]
  const outside=Array.isArray(neighbour)&&neighbour.length===2&&neighbour.every(Number.isFinite)&&!contains(m.plot.points,neighbour)
  const origins=[entry,...points,...(outside?[neighbour]:[])].filter(Boolean)
  const solids=[...walls,...f.items.filter(o=>o.type==='furniture'&&o.h>=1.6).flatMap(o=>pairs(rectPoints(o)).map(([p,q])=>({p,q})))]
  const rays=[]
  for(const room of privateRooms){
    const targets=[centre(room),...f.items.filter(o=>o.room===room.id&&o.kind==='bed').map(centre)]
    for(const a of origins){
      if(contains(rectPoints(room),a))continue
      const b=targets.find(pt=>clearRay(a,pt,solids))
      if(b)rays.push({a,b,id:room.id,length:distance(a,b)})
    }
  }
  const first=rays[0]
  let divider
  if(first&&screen){
    const {a,b,length}=first
    const dx=(b[0]-a[0])/length,dz=(b[1]-a[1])/length
    const edge=t=>[a[0]+dx*length*.55+t*dz,a[1]+dz*length*.55-t*dx]
    divider={p:edge(-.8),q:edge(.8)}
    if(!encloses(floorOutline(m,i),[divider.p,divider.q]))divider=null
  }
  const visible=divider?rays.filter(r=>clearRay(r.a,r.b,[divider])):rays
  return {outside,assessed:!!origins.length&&!!privateRooms.length,route:!!route,origins,visible,rays,divider,
    tenant:i?!!(m.floors[0].openings.some(o=>o.tenantLevel===i)&&route):null}
}
export function review(m,i){
  const f=m.floors[i],a=floorAreas(m,i,true),issues=[]
  const add=(kind,id,reason,fix)=>issues.push({kind,id,reason,fix})
  if(a.unassigned>.02)add('Unused',f.id,a.unassigned.toFixed(1)+' m² unused · largest connected area '+(a.largestUnassigned||0).toFixed(1)+' m²','reserve')
  for(const issue of [...assess(m,i),...checkDoors(m,i)]){
    const object=f.items.find(o=>o.id===issue.other||o.id===issue.id)
    add(issue.other?'Door sweep':'Access',object?.id||issue.id,issue.message,object?.kind==='chair'?'chair':null)
  }
  const windows=wallPieces(m,i).filter(w=>w.kind==='window'&&w.exterior)
  for(const r of rooms(f)){
    const light=windows.filter(w=>clearRay(centre(r),middle(w),wallPieces(m,i)))
    if(!light.length)add('Daylight',r.id,'0 visible exterior window centres · daylight unassessed')
    for(const o of f.items.filter(o=>o.room===r.id&&o.kind==='chair')){
      const gap=Math.min(...pairs(rectPoints(r)).map(([p,q])=>Math.min(...rectPoints(o).map(x=>segmentDistance(x,p,q)))))
      if(gap<.1&&!r.open)add('Chair clearance',o.id,gap.toFixed(2)+' m to wall · under 0.10 m study threshold','chair')
    }
  }
  const guest=privacy(m,i)
  if(!guest.assessed)add('Privacy',f.id,'Unassessed · no mapped private zone or entry')
  for(const id of new Set(guest.visible.map(r=>r.id)))add('Guest view',id,guest.visible.find(r=>r.id===id).length.toFixed(1)+' m direct sightline at eye level','screen')
  return issues
}
const conflicts=(m,i)=>[...assess(m,i),...checkDoors(m,i)].map(o=>o.id+':'+o.message)
export function verifyChange(m,next,i){
  const old=new Set(conflicts(m,i))
  validateGeometry(next,i)
  const trouble=conflicts(next,i).find(s=>!old.has(s))
  if(trouble)throw Error(trouble)
  const f=m.floors[i],after=next.floors[i]
  for(const key of ['items','openings'])for(const o of f[key]){
    if((o.locked||f.manualEdits?.[key]?.[o.id])&&JSON.stringify(after[key].find(v=>v.id===o.id))!==JSON.stringify(o))throw Error('Locked · '+o.name)
  }
  for(const [j,l] of m.floors.entries()){
    if(j>=i&&l.access?.entrance&&l.publicRoute){
      const target=next.floors[j].items.find(o=>o.id===l.publicRoute.room)
      if(!visitorRoute(next,j,target))throw Error('Separate public route affected on '+l.name)
    }
  }
}
export function chairFix(m,i,id){
  const next=structuredClone(m),f=next.floors[i],o=f.items.find(o=>o.id===id),r=rooms(f).find(v=>v.id===o?.room)
  if(!r||o.kind!=='chair'||o.locked||f.manualEdits?.items?.[id])return null
  const options=[]
  for(let x=r.x+.2;x<=r.x+r.w-o.w-.2;x+=.25)for(let z=r.z+.2;z<=r.z+r.d-o.d-.2;z+=.25)
    options.push({x,z,d:distance([x,z],[o.x,o.z])})
  for(const {x,z} of options.sort((a,b)=>a.d-b.d).slice(0,100)){
    Object.assign(o,{x,z})
    if(f.items.some(ob=>ob.type==='furniture'&&ob!==o&&overlaps(objectBounds(ob),objectBounds(o),.04)))continue
    if(checkDoors(next,i).some(v=>v.other===id))continue
    try{verifyChange(m,next,i);if(!review(next,i).some(v=>v.id===id))return next}catch{}
  }
  return null
}
function meetingTemplate(){
  const brief={...defaultBrief(),levels:[newLevel('Software House')]}
  const a=brief.levels[0].areas[0];a.text='1 meeting room';readMessage(a);compileLevels(brief)
  return programme(brief,0).find(r=>r.role==='meeting')
}
export function editIntent(text){
  return {action:/meeting|ijlas/i.test(text)?'meeting':'unsupported',minSeats:Number(text.match(/(\d+)\s*(?:seats?|chairs?|desks?)/i)?.[1]||0)}
}
export function meetingChange(m,i,scope,intent){
  if(intent.action!=='meeting')throw Error('Is version mein meeting room add kar sakte hain.')
  const f=m.floors[i],template=meetingTemplate(),r=typeof scope==='string'?rooms(f).find(r=>r.id===scope):null
  if(!scope||typeof scope==='string'&&!r)throw Error('Select a room or draw the permitted area.')
  if(r&&!r.open)throw Error('Enclosed room ki walls change hongi. Draw a wider clear region to allow a new room.')
  const box=r||scope
  if(box.w<template.w||box.d<template.d)throw Error('No fit · allow a clear '+template.w+' × '+template.d+' m region plus door access.')
  if(seats(f)<intent.minSeats)throw Error('Current floor has only '+seats(f)+' seats. Confirm a larger scope.')
  const next=structuredClone(m),dest=next.floors[i],id=crypto.randomUUID()
  const room={type:'room',id,name:'New meeting room',role:'meeting',floor:f.id,w:template.w,d:template.d}
  const door={id:id+'-door',type:'door',leaf:true,name:'Meeting room door',size:1.2,at:2.5,hinge:'Left',swing:'In'}
  const pieces=template.fixtures.map((o,j)=>({...o,id:id+'-p'+j,room:id}))
  const fixed=[...rooms(f),...floorStacks(m,i),m.core,...f.items.filter(o=>o.type==='furniture')].filter(Boolean)
  // A named open zone can be subdivided only if every prior item stays in its retained rectangle.
  if(r){
    const retained=dest.items.find(o=>o.id===r.id)
    retained.w=r.w-room.w-.3
    if(retained.w<2||f.items.some(o=>o.room===r.id&&!encloses(rectPoints(retained),rectPoints(o))))throw Error('Existing seats or walls need more space. Draw a clear region outside this room.')
    fixed.splice(fixed.indexOf(r),1,retained)
  }
  dest.items.push(room,...pieces);dest.openings.push(door)
  let tries=0
  const step=Math.max(.6,Math.max(box.w,box.d)/32)
  for(let x=r?r.x+r.w-room.w:box.x;x<=box.x+box.w-room.w+.001;x+=step)
    for(let z=box.z;z<=box.z+box.d-room.d+.001;z+=step){
      Object.assign(room,{x,z})
      if(!encloses(floorOutline(m,i),rectPoints(room))||fixed.some(o=>overlaps(objectBounds(o),room,.14)))continue
      if(wallPieces(m,i).some(w=>pairs(rectPoints(room)).some(([p,q])=>intersects(p,q,w.p,w.q))||contains(rectPoints(room),w.p)))continue
      pieces.forEach((o,j)=>Object.assign(o,{x:x+template.fixtures[j].x,z:z+template.fixtures[j].z}))
      for(const side of ['North','South','West','East']){
        door.wall=id+'-'+side;door.at=(['North','South'].includes(side)?room.w:room.d)/2
        if(checkDoors(next,i).some(v=>v.id===door.id||v.other===door.id))continue
        if(++tries>36)throw Error('No verified fit in sampled positions. Draw a wider clear region.')
        try{verifyChange(m,next,i)}catch{continue}
        const routes=[];assess(next,i,routes)
        return {next,room,door,routes,base:geometryKey(m),before:seats(f),after:seats(dest)}
      }
    }
  throw Error('No fit without moving walls, seats or access. Draw a wider clear region.')
}
