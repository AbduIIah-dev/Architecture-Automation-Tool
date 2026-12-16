import {checkDoors} from './sweeps.js'
import {frontages} from './frontage.js'
import {floorOutline} from './geometry.js'
import {WalkGrid} from './navigation.js'
import {openingError,entrancePoint,openingsOnPlan,wallPieces,objectBounds,floorStacks,doorApproach,spawnDesign,positionFree} from './design.js'
import {along,projection,distance,segmentDistance,contains,rectPoints,signedArea,pairs} from './geometry.js'
import {siteFlight} from './site.js'
export function siteEdges(plot){
  const sign=Math.sign(signedArea(plot.points))
  return pairs(plot.points).map(([p,q],i)=>{
    const length=distance(p,q)||1,n=[sign*(q[1]-p[1])/length,sign*(p[0]-q[0])/length]
    const bearing=(Math.atan2(n[0],-n[1])*180/Math.PI-plot.north+360)%360
    return {...plot.edges[i],p,q,n,length,bearing}
  })
}
export function floorRoute(m,i,start,end,...permitted){
  const grid=new WalkGrid(floorOutline(m,i),.3),f=m.floors[i]
  for(const w of wallPieces(m,i))if(w.kind!=='door')grid.wall(w.p,w.q,.31)
  for(const o of [...floorStacks(m,i),...f.items.filter(o=>o.type==='furniture'||o.type==='equipment')])grid.block(objectBounds(o),.3)
  for(const r of f.items.filter(o=>o.type==='room'&&(!o.open||permitted.includes(null))&&!permitted.includes(o.id)))grid.block(r,.05)
  if(m.core)grid.block({...m.core,z:m.core.z+1,d:8},.02)
  const parents=new Int32Array(grid.mask.length);grid.flood(start,parents)
  let cell=grid.near(end,2);if(cell<0)return null
  const points=[];let lastDir=null,last=null
  while(cell>=0){const dir=last===null?null:cell-last;if(last!==null&&dir===lastDir)points.pop();points.push(grid.point(cell));lastDir=dir;last=cell;cell=parents[cell]}
  return [start,...points.reverse(),end]
}
// Test an additional opening against the ground tenant, access to the
// first landing and clear frontage. Do not move existing openings to force it.
export function proposeTenantEntry(m){
  const ground=m.floors[0],road=frontages(m.plot)[m.plot.entrance]
  ground.openings=ground.openings.filter(o=>!o.tenantLevel||ground.manualEdits?.openings?.[o.id]||['independent','controlled'].includes(m.floors[o.tenantLevel]?.access?.public))
  if(!m.core||!road?.road)return
  const main=openingsOnPlan(m,0).find(o=>o.entrance)
  if(!main)return
  const wall=main.wallObject,span=distance(wall.p,wall.q),stair=siteFlight(m,0)
  const landing=[stair.x+1,stair.z-.55*stair.dir],side=signedArea(m.footprint)>0?1:-1
  const reserved=ground.items.filter(o=>o.type==='room')
  const candidates=[]
  for(let at=.85;at<=span-.85;at+=.25){
    const mid=along(wall.p,wall.q,at),s=projection(mid,road.point(0),road.point(road.span))
    if(s<road.s0+.7||s>road.s1-.7||ground.openings.some(o=>o.wall===wall.id&&Math.abs(at-o.at)<o.size/2+.85))continue
    candidates.push({at,cost:distance(mid,landing)})
  }
  for(const [i,f] of m.floors.entries()){
    if(!i||!['independent','controlled'].includes(f.access?.public))continue
    const id='tenant-entry-'+f.id
    if(ground.openings.some(o=>o.id===id)||ground.manualEdits?.openings?.[id])continue
    for(const {at} of candidates.sort((a,b)=>a.cost-b.cost)){
      const door={id,wall:wall.id,at,size:1.3,type:'door',name:f.name+' tenant entrance',tenantLevel:i,hinge:'Left'}
      const entry=doorApproach(wall,door,side*.7)
      if(reserved.some(r=>contains(rectPoints(r),entry)))continue
      ground.openings.push(door)
      const mid=along(wall.p,wall.q,at)
      if(!openingError(m,0)&&positionFree(m,0,mid,wallPieces(m,0),.38)&&positionFree(m,0,entry,wallPieces(m,0),.38)&&floorRoute(m,0,entry,landing,null)){
        // A clear threshold can still have a leaf that strikes the stair.
        // Test this door only. No existing hinge or lock may be changed.
        const clashes=()=>checkDoors(m,0).some(v=>v.id===id||v.other===id)
        if(!clashes())break
        door.hinge='Right'
        if(!clashes())break
      }
      ground.openings.pop()
    }
  }
}
export function streetApproach(m,level=0){
  const all=openingsOnPlan(m,0),door=all.find(o=>o.tenantLevel===level)||all.find(o=>o.entrance)
  const entry=door?.tenantLevel?doorApproach(door.wallObject,door,signedArea(m.footprint)>0?.7:-.7):entrancePoint(m)
  if(!door||!entry)return null
  const edge=siteEdges(m.plot)[m.plot.entrance],mid=door.line[0].map((v,k)=>(v+door.line[1][k])/2)
  const depth=segmentDistance(mid,edge.p,edge.q)+Math.min((edge.width||6)/2,5)
  const street=mid.map((v,k)=>v+edge.n[k]*depth)
  return {points:[street,mid,entry],clearance:door.size/2}
}
export function visitorRoute(m,level,room){
  const approach=streetApproach(m,level)
  if(!room||!approach)return null
  const legs=[{floor:0,kind:'street',points:approach.points}]
  let start=approach.points.at(-1)
  for(let i=0;i<=level;i++){
    let end
    if(i===level)end=spawnDesign(m,i,room.id)
    else{if(!m.core)return null;const stair=siteFlight(m,i);end=[stair.x+1,stair.z-.55*stair.dir]}
    const points=floorRoute(m,i,start,end,i===level?room.id:null)
    if(!points)return null
    legs.push({floor:i,kind:'walk',points})
    if(i<level){const flight=siteFlight(m,i);start=[end[0],flight.z+8.55*flight.dir];legs.push({floor:i,kind:'stair',points:[end,start]})}
  }
  return {room:room.id,name:room.name,level,legs}
}
// Continue past the threshold to a clear viewing position beside the activity.
export function visitorStop(m,i,r,route){
  const furniture=m.floors[i].items.filter(o=>o.room===r.id)
  const target=furniture.find(o=>['waiting','lounge'].includes(r.role)?o.kind==='sofa':r.role==='classroom'?o.name==='Teaching display':r.role==='reception'?o.kind==='counter':r.role==='work'?o.kind==='desk':r.role==='consult'?o.kind==='couch':r.role==='cafe'?o.name==='Order and pickup':false)
  if(!target)return
  const look=[target.x+target.w/2,target.z+target.d/2]
  const near=r.role==='classroom'?[r.x+r.w*.59,r.z+Math.min(7.75,r.d*.7)]:r.role==='cafe'?[r.x+r.w*.55,r.z+2.35]:[look[0],look[1]+1.8]
  const pieces=wallPieces(m,i),start=route.legs.at(-1).points.at(-1)
  for(const [dx,dz] of [[0,0],[-.6,0],[.6,0],[0,.6],[-1.2,0],[1.2,0]]){
    const end=[near[0]+dx,near[1]+dz]
    if(!contains(rectPoints(r),end)||!positionFree(m,i,end,pieces))continue
    const points=floorRoute(m,i,start,end,r.id)
    if(points){route.legs.push({floor:i,kind:'walk',points});route.look=look;return}
  }
}
export function planAccess(m){
  for(const [i,f] of m.floors.entries()){
    if(!f.access)continue
    const target=f.items.find(o=>o.role==='cafe')||f.items.find(o=>o.type==='room')
    f.publicRoute=visitorRoute(m,i,target)
    f.access.issue=f.publicRoute?null:'Street route could not be verified with other tenant rooms closed.'
    if(i&&m.brief.guidedVersion&&['independent','controlled'].includes(f.access.public)){
      const door=m.floors[0].openings.find(o=>o.tenantLevel===i)
      f.access.entrance=door?.id||null
      if(!door)f.access.issue='Separate frontage door unresolved. Check the shared approach, stairs and tenant access.'
      if(f.access.public==='controlled')f.access.controlReview='Confirm entry control and emergency release with fire reviewer.'
    }
    f.access.sharedCore=m.core?.id??null;f.access.staffOnly=f.items.filter(r=>['prep','storage'].includes(r.role)).map(o=>o.id)
  }
}
