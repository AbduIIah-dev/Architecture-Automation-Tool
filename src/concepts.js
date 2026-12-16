import {floorOutline} from './geometry.js'
import {bounds,contains,distance,encloses,pairs,rectPoints,segmentDistance,signedArea,slabPaths} from './geometry.js'
import {programme} from './programme.js'
import {doorApproach,doorLeaf,openingsOnPlan,wallPieces} from './design.js'
import {floorRoute} from './public-route.js'
import {WalkGrid} from './navigation.js'

export const conceptNames={clinicalArrival:'Reception and consultation groups',clinicalSpine:'Central clinical route',arrival:'Visitor-facing workplace',neighbourhood:'Team neighbourhoods',park:'Park-facing workplace',courtyard:'Courtyard workplace',compact:'Compact building'}
export function outlineFor(allowed,plot,brief,concept,scale=1){
  const b=bounds(allowed)
  if(!allowed.length)return allowed
  const demand=Math.max(...brief.uses.map((_,i)=>programme(brief,i).reduce((n,r)=>n+r.w*r.d,0)))
  const target=Math.max(100,scale*demand*(concept==='courtyard'?1.50:1.65)+(brief.uses.length>1?65:16))
  if(Math.abs(signedArea(allowed))<target*1.08)return allowed
  const road=pairs(plot.points)[plot.entrance],parkIndex=plot.edges.findIndex(e=>e.context==='Park')
  const amenity=parkIndex<0?road:pairs(plot.points)[parkIndex]
  const horizontal=Math.abs(road[0][0]-road[1][0])>=Math.abs(road[0][1]-road[1][1])
  const ratio=concept==='park'?1.85:1.18
  let w=Math.min(b.w,Math.ceil(Math.sqrt(target*(horizontal?ratio:1/ratio))))
  let d=Math.min(b.d,Math.ceil(target/w))
  w=Math.min(b.w,Math.ceil(target/d))
  let best=null,cost=Infinity
  for(let ix=0;ix<=12;ix++)for(let iz=0;iz<=12;iz++){
    const r={x:b.x+(b.w-w)*ix/12,z:b.z+(b.d-d)*iz/12,w,d},ps=rectPoints(r)
    if(!encloses(allowed,ps))continue
    const roadDistance=Math.min(...ps.map(p=>segmentDistance(p,...road)))
    const parkDistance=Math.min(...ps.map(p=>segmentDistance(p,...amenity)))
    const score=roadDistance*8+(concept==='park'?parkDistance:distance([r.x+w/2,r.z+d/2],[(road[0][0]+road[1][0])/2,(road[0][1]+road[1][1])/2])*.3)
    if(score<cost){cost=score;best=ps}
  }
  // A sloping rear edge can exclude every full-depth rectangle. Trade
  // depth for frontage in 0.5 m steps while retaining the target floor area.
  if(!best&&brief.guidedVersion&&concept==='courtyard'){
    const depth=horizontal?b.d:b.w,width=horizontal?b.w:b.d
    for(let span=Math.floor(depth*2)/2;span>=6&&!best;span-=.5){
      const cross=Math.ceil(target/span)
      if(cross>width)break
      const w=horizontal?cross:span,d=horizontal?span:cross
      for(let ix=0;ix<=12;ix++)for(let iz=0;iz<=12;iz++){
        const x=b.x+(b.w-w)*ix/12,z=b.z+(b.d-d)*iz/12,ps=rectPoints({x,z,w,d})
        if(!encloses(allowed,ps))continue
        const score=8*Math.min(...ps.map(p=>segmentDistance(p,...road)))+distance([x+w/2,z+d/2],road[0])*.15
        if(score<cost){best=ps;cost=score}
      }
    }
  }
  return best||allowed
}
export function amenityEdge(m,outline=m.footprint){
  const edges=pairs(outline),b=bounds(outline)
  if(m.concept==='courtyard'){
    // Use a facade with enough land beyond it for the entire outdoor room.
    for(const i of [1,3,2,0]){
      const area=courtBox(b,i,0)
      if(encloses(m.buildable,rectPoints(area)))return i
    }
  }
  const idx=m.plot.edges.findIndex(e=>e.context==='Park'),site=pairs(m.plot.points)[idx]
  if(!site)return 1
  return edges.map(([a,b],i)=>({i,d:segmentDistance([(a[0]+b[0])/2,(a[1]+b[1])/2],...site)})).sort((a,b)=>a.d-b.d)[0].i
}
function courtBox(b,edge,offset){
  if(edge%2)return {x:edge===1?b.x+b.w:b.x-5,z:b.z+offset,w:5,d:4.8}
  return {x:b.x+offset,z:edge===2?b.z+b.d:b.z-5,w:6,d:5}
}
export function addCourtyard(m){
  if(m.concept!=='courtyard'||m.footprint.length!==4||!pairs(m.footprint).every(([p,q])=>p[0]===q[0]||p[1]===q[1]))return
  const f=m.floors[0],l=f.items.find(r=>r.role==='lounge')
  if(!l)return
  const edge=amenityEdge(m),b=bounds(m.footprint),pair=pairs(m.footprint)[edge]
  const mid=[l.x+l.w/2,l.z+l.d/2];mid[edge%2?0:1]=pair[0][edge%2?0:1]
  if(!contains(rectPoints(l),mid))return
  const r=courtBox(b,edge,edge%2?l.z-b.z:l.x-b.x)
  if(!encloses(m.buildable,rectPoints(r)))return
  const door={id:'court-door',wall:'f0-outer-'+edge,at:distance(pair[0],mid),size:1.4,type:'door',name:'Project lounge to courtyard',hinge:'Left'}
  // Keep the lounge seating group clear of the threshold.
  if(edge%2)mid[1]=l.z+l.d-1.05
  else mid[0]=l.x+l.w-1.05
  door.at=distance(pair[0],mid)
  f.openings=f.openings.filter(o=>o.id!==door.id&&(o.wall!==door.wall||o.type!=='window'||Math.abs(o.at-door.at)>(o.size+door.size)/2+.2))
  f.openings.push(door)
  m.courtyard={...r,name:'Break courtyard',door:door.id,items:[
    {kind:'chair',name:'Courtyard chair',x:r.x+r.w/2-.35,z:r.z+1,w:.65,d:.65,h:.5,rotation:180},
    {kind:'table',name:'Outdoor table',x:r.x+r.w/2-.46,z:r.z+2,w:.92,d:.62,h:.73,rotation:0},
    {kind:'chair',name:'Courtyard chair',x:r.x+r.w/2-.35,z:r.z+3,w:.65,d:.65,h:.5,rotation:0}]}
}
export function checkActivities(m,i){
  const f=m.floors[i],objects=f.items.filter(o=>o.type==='furniture')
  const flags=[],routes=[]
  const grid=new WalkGrid(floorOutline(m,i),.25)
  for(const w of wallPieces(m,i))if(w.kind!=='door')grid.wall(w.p,w.q,.23)
  for(const o of [...objects,...m.stacks.filter(o=>o.type!=='equipment'||!i)])grid.block(bounds(rectPoints(o)),.23)
  if(m.core)grid.block({...m.core,z:m.core.z+1,d:8},0)
  const start=f.circulation[0]?.points[0]
  if(start)grid.flood(start)
  for(const o of objects.filter(o=>['chair','desk','counter','basin','couch','sofa','shelf'].includes(o.kind))){
    const b=bounds(rectPoints(o)),points=[[b.x-.4,b.z+b.d/2],[b.x+b.w+.4,b.z+b.d/2],[b.x+b.w/2,b.z-.4],[b.x+b.w/2,b.z+b.d+.4]]
    if(!points.some(p=>grid.near(p,2,.36)>=0))flags.push(o.name+' has no reachable approach.')
  }
  for(const o of objects.filter(o=>o.name==='Task chair'||o.name==='Café seat')){
    const a=(o.rotation||0)*Math.PI/180
    const back=[o.x+o.w/2-Math.sin(a)*(o.d/2+.38),o.z+o.d/2+Math.cos(a)*(o.d/2+.38)]
    if(grid.near(back,2,.28)<0)flags.push(o.name+' pull-out is blocked.')
  }
  for(const door of openingsOnPlan(m,i).filter(o=>o.leaf)){
    const {a,b0,end}=doorLeaf(m,door),sweep=bounds([a,b0,end])
    for(const o of objects){const b=bounds(rectPoints(o)),x=Math.max(b.x,sweep.x,a[0]-door.size),z=Math.max(b.z,sweep.z,a[1]-door.size)
      if(x<Math.min(b.x+b.w,sweep.x+sweep.w)&&z<Math.min(b.z+b.d,sweep.z+sweep.d)){
        const nearest=[Math.min(b.x+b.w,Math.max(b.x,a[0])),Math.min(b.z+b.d,Math.max(b.z,a[1]))]
        if(distance(a,nearest)<door.size-.02)flags.push(door.name+' swing crosses '+o.name+'.')
      }
    }
  }
  const room=role=>f.items.find(r=>r.role===role)
  const stop=(r,kind)=>{if(!r||!start)return null;const o=objects.find(o=>o.room===r.id&&o.kind===kind);if(!o)return null
    for(const [x,z] of [[o.x+o.w/2,o.z+o.d+.5],[o.x+o.w+.5,o.z+o.d/2],[o.x-.5,o.z+o.d/2],[o.x+o.w/2,o.z-.5],...[.35,.65,.8].flatMap(d=>[[o.x+o.w/2,o.z+o.d+d],[o.x+o.w+d,o.z+o.d/2]])])if(contains(rectPoints(r),[x,z])&&grid.near([x,z],2,.32)>=0&&floorRoute(m,i,start,[x,z],r.id))return [x,z]
  }
  const trace=(name,stops,permitted)=>{
    if(stops.some(p=>!p)){flags.push(name+' is missing a reachable activity stop.');return}
    const points=[]
    for(let j=1;j<stops.length;j++){const leg=floorRoute(m,i,stops[j-1],stops[j],...permitted);if(!leg){flags.push(name+' has a disconnected leg.');return}points.push(...leg)}
    routes.push({name,stops,points})
  }
  if(room('lounge')&&room('reception')){
    const r=room('reception'),l=room('lounge')
    trace('Road entry → reception → project lounge',[start,stop(r,'counter'),stop(l,'sofa')],[r.id,l.id])
    if(m.courtyard&&!i){
      const door=openingsOnPlan(m,0).find(o=>o.id===m.courtyard.door)
      if(!door)flags.push('Courtyard door is missing.')
      else{
        const inside=doorApproach(door.wallObject,door,.65),outside=doorApproach(door.wallObject,door,-.65)
        trace('Lounge → courtyard door',[stop(l,'sofa'),inside],[l.id])
        if(!contains(rectPoints(m.courtyard),outside))flags.push('Court threshold misses the outdoor floor.')
      }
    }
  }
  if(room('dining')&&room('kitchen')){
    const k=room('kitchen'),d=room('dining')
    trace('Cooking → family dining',[stop(k,'counter'),stop(d,'chair')],[k.id,d.id])
    if(room('living'))trace('Guest arrival → living room',[start,stop(room('living'),'sofa')],[room('living').id])
  }
  if(room('cafe')){
    const c=room('cafe'),p=room('prep'),s=room('storage'),counter=objects.find(o=>o.room===c.id&&o.kind==='counter')
    if(!counter)flags.push('Order and pickup counter is missing.')
    else trace('Entry → order → pickup → seat',[start,[counter.x+.35,counter.z+counter.d+.6],[counter.x+counter.w-.35,counter.z+counter.d+.6],stop(c,'chair')],[c.id])
    if(m.brief.planningVersion>=3&&counter){
      const pickup=objects.find(o=>o.room===c.id&&o.name==='Pickup')||counter
      const pick=[pickup.x+pickup.w/2,pickup.z+pickup.d+.6]
      for(const seat of f.items.filter(o=>o.role==='seating'))trace('Pickup → '+seat.name,[pick,stop(seat,'chair')],[c.id,seat.id])
      if(room('waste')&&room('washup'))trace('Wash-up → waste',[stop(room('washup'),'basin'),stop(room('waste'),'basin')],[room('washup').id,room('waste').id])
      if(room('receiving')&&s)trace('Delivery → stock',[stop(room('receiving'),'counter'),stop(s,'shelf')],[room('receiving').id,s.id])
    }
    if(s&&p&&counter)trace('Stock → prep → counter',[stop(s,'shelf'),stop(p,'counter'),[counter.x+counter.w/2,counter.z-.5]],[s.id,p.id,c.id])
  }
  if(room('consult')&&room('waiting')&&room('reception')){
    const rs=['reception','waiting','consult'].map(room)
    trace('Patient check-in → waiting → consultation',[start,stop(rs[0],'counter'),stop(rs[1],'sofa')||stop(rs[1],'chair'),stop(rs[2],'couch')],rs.map(r=>r.id))
    trace('Clinician handwash → examination',[stop(rs[2],'basin'),stop(rs[2],'couch')],[rs[2].id])
  }
  f.activityChecks={flags,routes}
  f.slab=slabPaths(floorOutline(m,i),m.core,i,m.stacks.find(o=>o.type==='lift'))
}
