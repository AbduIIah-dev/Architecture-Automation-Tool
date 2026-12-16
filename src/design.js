import {floorOutline} from './geometry.js'
import {along,bounds,contains,distance,encloses,EPS,overlaps,pairs,projection,rectPoints,round,segmentDistance,signedArea} from './geometry.js'
import {outline as legacyOutline} from './site.js'

export const sides=['North','East','South','West']
export const id=()=>crypto.randomUUID()
export const emptyLayers=()=>({architecture:true,furniture:true,structure:false,services:false})
export function floorName(i){return i?'Level '+i:'Ground floor'}
export function shell(plot,brief) {
  const b=bounds(plot.points)
  return {version:3,name:brief.name,use:brief.type,plot,brief,width:b.w,depth:b.d,footprint:[],core:null,stacks:[],issues:[],
    floors:brief.uses.map((use,i)=>({id:'f'+i,name:floorName(i),brief:use,items:[],openings:[]})),status:'Draft',sheets:[]}
}
export function wallList(m,i) {
  const floor=m.floors[i], walls=pairs(floorOutline(m,i)).map(([p,q],n)=>({id:floor.id+'-outer-'+n,p,q,exterior:true}))
  for(const r of floor.items) {
    const {x,z,w,d}=r
    if(r.type==='wall'){walls.push({id:r.id,p:[x,z],q:[x+w,z+d],owner:r.id});continue}
    if(r.type!=='room'||r.open) continue
    const a=[x,z],b=[x+w,z],c=[x+w,z+d],d0=[x,z+d]
    for(const [n,[p,q]] of [[a,b],[b,c],[d0,c],[a,d0]].entries())
      walls.push({id:r.id+'-'+sides[n],p,q,owner:r.id,side:sides[n]})
  }
  return walls
}
export function openingLine(w,o) {
  return [along(w.p,w.q,o.at-o.size/2),along(w.p,w.q,o.at+o.size/2)]
}
export function openingsOnPlan(m,i,walls=wallList(m,i)) {
  const hosts=new Map(walls.map(w=>[w.id,w]))
  return m.floors[i].openings.flatMap(o=>{
    const wall=hosts.get(o.wall)
    return wall?[{...o,wallObject:wall,line:openingLine(wall,o)}]:[]
  })
}
// Resolve collinear shared faces only once. A hosted aperture cuts both coincident faces.
export function wallPieces(m,i) {
  const walls=wallList(m,i),lines=new Map(),openings=m.floors[i].openings
  for(const w of walls) {
    const len=distance(w.p,w.q)
    if(len<EPS) continue
    let dx=(w.q[0]-w.p[0])/len,dz=(w.q[1]-w.p[1])/len
    if(dx< -EPS || (Math.abs(dx)<EPS && dz<0)){dx=-dx;dz=-dz}
    const normal=-dz*w.p[0]+dx*w.p[1],key=[dx,dz,normal].map(round).join('/')
    if(!lines.has(key)) lines.set(key,{dx,dz,normal,spans:[],holes:[]})
    const l=lines.get(key), offset=p=>p[0]*dx+p[1]*dz
    const interval=(p,q)=>[Math.min(offset(p),offset(q)),Math.max(offset(p),offset(q))]
    l.spans.push([...interval(w.p,w.q),w])
    for(const o of openings) if(o.wall===w.id) l.holes.push([...interval(...openingLine(w,o)),o])
  }
  const out=[]
  for(const {dx,dz,normal,spans,holes} of lines.values()) {
    const stops=[...new Set([...spans,...holes].flatMap(([a,b])=>[round(a),round(b)]))].sort((a,b)=>a-b)
    for(let n=1;n<stops.length;n++){
      const a=stops[n-1],b=stops[n],mid=(a+b)/2,match=([lo,hi])=>mid>=lo && mid<=hi
      const covers=spans.filter(match)
      if(!covers.length) continue
      const hole=holes.find(match)?.[2],point=t=>[dx*t-dz*normal,dz*t+dx*normal]
      out.push({p:point(a),q:point(b),kind:hole?.type||'solid',opening:hole?.id,wall:covers[0][2].id,exterior:covers.some(s=>s[2].exterior)})
    }
  }
  for(const o of openingsOnPlan(m,i,walls).filter(o=>o.type==='door'&&o.leaf)){
    const {a,end}=doorLeaf(m,o);out.push({p:a,q:end,kind:'leaf',opening:o.id,wall:o.wall})
  }
  return out
}
export function doorLeaf(m,o){
  let [a,b0]=o.line
  if(o.hinge==='Right')[a,b0]=[b0,a]
  const host=o.wallObject
  let dir=host.exterior?Math.sign(signedArea(m.footprint)):['South','West'].includes(host.side)?-1:1
  if(o.hinge==='Right')dir*=-1
  if(o.swing==='Reverse')dir*=-1
  return {a,b0,dir,end:[a[0]-(b0[1]-a[1])*dir,a[1]+(b0[0]-a[0])*dir]}
}
export function doorApproach(w,o,offset) {
  const len=distance(w.p,w.q),p=along(w.p,w.q,o.at)
  return [p[0]-(w.q[1]-w.p[1])*offset/len,p[1]+(w.q[0]-w.p[0])*offset/len]
}
export function entrancePoint(m) {
  const o=openingsOnPlan(m,0).find(o=>o.entrance)
  return o?doorApproach(o.wallObject,o,signedArea(m.footprint)>0?.7:-.7):null
}
export function stairLanding(m,i) {
  if(!m.core) return null
  const c=m.core
  return [c.x+(i%2?1:3),c.z+(i%2?9.55:.45)]
}
export function moveOpening(m,i,o,at) {
  const wall=wallList(m,i).find(w=>w.id===o.wall)
  const margin=o.size/2+.15,len=distance(wall.p,wall.q)
  if(len<2*margin) throw Error('This opening is wider than its host wall.')
  o.at=round(Math.min(len-margin,Math.max(margin,at)))
}
export function openingError(m,i) {
  const walls=wallList(m,i),openings=openingsOnPlan(m,i,walls)
  if(openings.length!==m.floors[i].openings.length) return 'An opening has lost its host wall.'
  for(const o of openings) {
    if(!Number.isFinite(o.at)||!Number.isFinite(o.size)||o.size<.6||o.at-o.size/2<-.001||o.at+o.size/2>distance(o.wallObject.p,o.wallObject.q)+.001) return o.name+' must fit on its host wall.'
    for(const b of openings) {
      if(b.id===o.id) continue
      const mid=along(...o.line,o.size/2)
      if(segmentDistance(mid,...b.line)<o.size/2-.01 && Math.abs((o.line[1][0]-o.line[0][0])*(b.line[1][1]-b.line[0][1])-(o.line[1][1]-o.line[0][1])*(b.line[1][0]-b.line[0][0]))<.001)
        return o.name+' overlaps '+b.name+'. Slide them apart.'
    }
  }
  return ''
}
export function legacyProject(old) {
  const points=legacyOutline(old), env=pairs(points)
  const road=env.findIndex(([a,b])=>old.road==='North'?a[1]===0&&b[1]===0:old.road==='East'?a[0]===old.width&&b[0]===old.width:old.road==='South'?a[1]===old.depth&&b[1]===old.depth:a[0]===0&&b[0]===0)
  const plot={points,edges:points.map((_,i)=>({id:'side-'+i,context:i===road?'Road':'Open space',width:null})),entrance:road,north:0,unit:'m'}
  const m=shell(plot,{name:old.name,type:old.use,uses:old.floors.map(f=>f.brief),setback:0,machines:[]})
  m.footprint=structuredClone(points);m.core=structuredClone(old.core);m.legacy=true
  old.floors.forEach((f,i)=>{
    const dest=m.floors[i];dest.name=f.name
    dest.items=f.items.map(r=>{
      const {door,...rest}=r
      if(door) dest.openings.push({id:r.id+'-door',type:'door',name:r.name+' door',wall:r.type==='wall'?r.id:r.id+'-'+door.side,at:door.at,size:door.size,hinge:'Left'})
      return rest
    })
  })
  if(road>=0)m.floors[0].openings.push({id:'entrance',name:'Main entrance',type:'door',entrance:true,wall:'f0-outer-'+road,at:distance(...env[road])/2,size:1.8,hinge:'Left'})
  return m
}
export const floorStacks=(m,i)=>m.stacks.filter(o=>i>=(o.start??0)&&i<=(o.end??Infinity)&&(o.type!=='equipment'||i===(o.floor??0)))
export function maintenanceBay(plant){
  return plant?.maintenance?{x:plant.x,z:plant.z+plant.d,w:plant.w,d:plant.maintenance}:null
}
export function objectById(m,i,key) {
  return [...m.floors[i].items,...m.floors[i].openings,...m.stacks,m.core].find(o=>o?.id===key)
}
export const objectBounds = o=>bounds(rectPoints(o))
export function validateGeometry(m,i) {
  const f=m.floors[i], rooms=f.items.filter(o=>o.type==='room')
  for(const o of [...f.items,...floorStacks(m,i),...(m.core?[m.core]:[])]) {
    if(![o.x,o.z,o.w,o.d].every(Number.isFinite)||o.w<0||o.d<0) throw Error(o.name+' needs valid measurements.')
    if(!encloses(floorOutline(m,i),rectPoints(o))) throw Error(o.name+' crosses the building boundary or setback.')
    if(o.type==='wall'&&(Math.max(o.w,o.d)<2 || Math.min(o.w,o.d)!==0))throw Error('Standalone walls must be horizontal or vertical and at least 2 m long.')
    if(o.type==='room'){
      if(Math.min(o.w,o.d)<2) throw Error('Room sides must be at least 2 m.')
      const other=rooms.find(r=>r.id!==o.id && overlaps(r,o))
      if(other) throw Error(o.name+' overlaps '+other.name+'.')
    }
    if(o.type==='furniture') {
      const room=rooms.find(r=>r.id===o.room)
      if(!room || !encloses(rectPoints(room),rectPoints(o))) throw Error(o.name+' crosses its room wall.')
    }
    if(m.core && ['room','wall','furniture'].includes(o.type) && overlaps(objectBounds(o),m.core)) throw Error(o.name+' enters the stair core.')
  }
  const error=openingError(m,i)
  if(error) throw Error(error)
}
export function translateRoom(f,r,x,z) {
  const dx=x-r.x,dz=z-r.z
  for(const o of f.items) if(o.room===r.id){o.x=round(o.x+dx);o.z=round(o.z+dz)}
  Object.assign(r,{x,z})
}
export function shiftPartition(m,i,wall,delta) {
  const rooms=m.floors[i].items.filter(o=>o.type==='room')
  const vertical=['East','West'].includes(wall.side),axis=vertical?'x':'z',size=vertical?'w':'d',perp=vertical?'z':'x',span=vertical?'d':'w'
  const owner=rooms.find(r=>r.id===wall.owner), at=wall.p[vertical?0:1]
  const touching=rooms.filter(r=>r[perp]<owner[perp]+owner[span]-EPS && r[perp]+r[span]>owner[perp]+EPS &&
    (Math.abs(r[axis]-at)<EPS || Math.abs(r[axis]+r[size]-at)<EPS))
  for(const r of touching) {
    if(Math.abs(r[axis]-at)<EPS){r[axis]=round(r[axis]+delta);r[size]=round(r[size]-delta)}
    else r[size]=round(r[size]+delta)
  }
}
export function positionFree(m,i,p,pieces,radius=.26) {
  if(!contains(floorOutline(m,i),p)&&!(i===0&&m.courtyard&&contains(rectPoints(m.courtyard),p))) return false
  for(const s of pieces) if(s.kind!=='door' && segmentDistance(p,s.p,s.q)<radius) return false
  for(const o of [...m.floors[i].items,...floorStacks(m,i),...(!i&&m.courtyard?m.courtyard.items.map(o=>({...o,type:'furniture'})):[])]) {
    if(!['column','shaft','lift','furniture','equipment'].includes(o.type)) continue
    const b=objectBounds(o)
    if(p[0]>b.x-radius && p[0]<b.x+b.w+radius && p[1]>b.z-radius && p[1]<b.z+b.d+radius) return false
  }
  return true
}
export function spawnDesign(m,i,roomId) {
  const pieces=wallPieces(m,i),r=m.floors[i].items.find(o=>o.id===roomId && o.type==='room')
  if(r) {
    const opening=openingsOnPlan(m,i).find(o=>o.wallObject.owner===r.id && o.type==='door')
    if(opening) for(const sign of [1,-1]){
      const p=doorApproach(opening.wallObject,opening,.55*sign)
      if(contains(rectPoints(r),p)&&positionFree(m,i,p,pieces)) return p
    }
  }
  const first=i?stairLanding(m,i):entrancePoint(m)
  if(!r && first && positionFree(m,i,first,pieces)) return first
  const b=r||bounds(floorOutline(m,i))
  for(let z=b.z+.5;z<b.z+b.d;z+=.5) for(let x=b.x+.5;x<b.x+b.w;x+=.5)
    if(positionFree(m,i,[x,z],pieces)) return [x,z]
  return first || [b.x,b.z]
}

export function roomClear(room){
  // Walls are 150 mm deep, centred on the four parametric room edges.
  return [room.w,room.d].map(v=>Math.max(0,v-.15).toFixed(2)).join(' × ')+' m'
}
