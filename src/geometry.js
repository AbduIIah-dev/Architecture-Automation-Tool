import {assess} from './navigation.js'
import {floorStacks} from './design.js'
import {wallPieces} from './design.js'
import ClipperLib from 'clipper-lib'

export const EPS = 1e-6
export const round = n => Math.round(n * 10000) / 10000
export const distance = (p, q) => Math.hypot(q[0] - p[0], q[1] - p[1])
export const pairs = points => points.map((p, i) => [p, points[(i + 1) % points.length]])
export const signedArea = points => pairs(points).reduce((sum, [p,q]) => sum + p[0]*q[1] - q[0]*p[1], 0) / 2
export function bounds(points) {
  if (!points.length) return {x:0,z:0,w:0,d:0}
  const xs = points.map(p=>p[0]), zs = points.map(p=>p[1])
  const x = Math.min(...xs), z = Math.min(...zs)
  return {x,z,w:Math.max(...xs)-x,d:Math.max(...zs)-z}
}
export function along(p, q, offset) {
  const t = offset / (distance(p,q) || 1)
  return [p[0]+(q[0]-p[0])*t, p[1]+(q[1]-p[1])*t]
}
export function projection(p, a, b) {
  return ((p[0]-a[0])*(b[0]-a[0])+(p[1]-a[1])*(b[1]-a[1])) / (distance(a,b)||1)
}
export function segmentDistance(p, a, b) {
  return distance(p,along(a,b,Math.min(distance(a,b),Math.max(0,projection(p,a,b)))))
}
function cross(a,b,c) {return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])}
function sign(n) {return Math.abs(n)<EPS?0:Math.sign(n)}
export function intersects(a,b,c,d,strict=false) {
  const s=sign(cross(a,b,c)), t=sign(cross(a,b,d)), u=sign(cross(c,d,a)), v=sign(cross(c,d,b))
  if(s*t<0 && u*v<0) return true
  if(strict) return false
  return (!s&&segmentDistance(c,a,b)<EPS)||(!t&&segmentDistance(d,a,b)<EPS)||
    (!u&&segmentDistance(a,c,d)<EPS)||(!v&&segmentDistance(b,c,d)<EPS)
}
export function boundaryError(points, closed=true) {
  if(points.some(p=>p.length!==2 || !p.every(Number.isFinite))) return 'Enter finite corner coordinates.'
  for(let i=0;i<points.length;i++) for(let j=0;j<i;j++) {
    if(distance(points[i],points[j])<.01) return i===j+1 || (i===points.length-1 && j===0)
      ? 'This side has zero length. Move or remove the repeated corner.' : 'Two corners share a position. Move or remove a duplicate corner.'
  }
  const lines=pairs(points).slice(0,closed?points.length:Math.max(0,points.length-1))
  for(let i=0;i<lines.length;i++) for(let j=i+1;j<lines.length;j++) {
    if(j===i+1 || (closed && i===0 && j===lines.length-1)) continue
    if(intersects(...lines[i],...lines[j])) return 'Sides '+(i+1)+' and '+(j+1)+' cross. Move a corner to untangle them.'
  }
  if(!closed || points.length<3) return 'Place at least three corners and tap the first corner to close the boundary.'
  if(Math.abs(signedArea(points))<1) return 'The boundary needs at least 1 m² of area.'
  for(let i=0;i<points.length;i++){
    const prev=points[(i+points.length-1)%points.length],p=points[i],next=points[(i+1)%points.length]
    if(Math.abs(cross(prev,p,next))<EPS && projection(next,p,prev)>EPS) return 'Two neighbouring sides fold back over each other. Move the middle corner.'
  }
  return ''
}
export function contains(poly,p) {
  let yes=false
  for(let i=0,j=poly.length-1;i<poly.length;j=i++) {
    const a=poly[j],b=poly[i]
    if(Math.abs(cross(a,b,p))<EPS && p[0]>=Math.min(a[0],b[0])-EPS && p[0]<=Math.max(a[0],b[0])+EPS && p[1]>=Math.min(a[1],b[1])-EPS && p[1]<=Math.max(a[1],b[1])+EPS) return true
    if((a[1]>p[1])!==(b[1]>p[1]) && p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0]) yes=!yes
  }
  return yes
}
export function rectPoints({x,z,w,d,rotation=0}) {
  const cx=x+w/2, cz=z+d/2, a=rotation*Math.PI/180, c=Math.cos(a), s=Math.sin(a)
  return [[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]].map(([u,v])=>[round(cx+u*c-v*s),round(cz+u*s+v*c)])
}
export function encloses(poly,shape) {
  if(!poly.length || !shape.every(p=>contains(poly,p))) return false
  const edges=pairs(poly)
  for(const [a,b] of pairs(shape)){
    // A concavity can cut through an edge even when all four corners are inside.
    const stops=[0,distance(a,b)]
    for(const [c,d] of edges) {
      if(intersects(a,b,c,d,true)) return false
      if(segmentDistance(c,a,b)<EPS) stops.push(projection(c,a,b))
    }
    stops.sort((u,v)=>u-v)
    for(let i=1;i<stops.length;i++) if(!contains(poly,along(a,b,(stops[i-1]+stops[i])/2))) return false
  }
  return true
}
export const overlaps = (a,b,pad=0) => a.x<b.x+b.w+pad-EPS && a.x+a.w>b.x-pad+EPS && a.z<b.z+b.d+pad-EPS && a.z+a.d>b.z-pad+EPS
export function inset(points,metres) {
  if(!metres) return structuredClone(points)
  const scale=10000, path=points.map(([x,z])=>({X:Math.round(x*scale),Y:Math.round(z*scale)}))
  if(!ClipperLib.Clipper.Orientation(path)) path.reverse()
  const offset=new ClipperLib.ClipperOffset(3)
  offset.AddPath(path,ClipperLib.JoinType.jtMiter,ClipperLib.EndType.etClosedPolygon)
  const out=[]
  offset.Execute(out,-metres*scale)
  return out.length===1?out[0].map(p=>[p.X/scale,p.Y/scale]):[]
}
export function entranceWall(footprint,points,index) {
  if(!footprint.length) return null
  const a=points[index], b=points[(index+1)%points.length], mid=along(a,b,distance(a,b)/2)
  let best=null
  for(const [i,[p,q]] of pairs(footprint).entries()) {
    const len=distance(p,q)
    const parallel=Math.abs((b[0]-a[0])*(q[1]-p[1])-(b[1]-a[1])*(q[0]-p[0]))/(distance(a,b)*len)
    if(parallel>.002 || len<2.2) continue
    const at=Math.max(1.05,Math.min(len-1.05,projection(mid,p,q))), point=along(p,q,at), dist=distance(point,mid)
    if(!best||dist<best.dist) best={index:i,at,dist,point}
  }
  return best
}

export function slabPaths(footprint,core,level,lift) {
  if(!footprint.length)return []
  if((!core&&!lift)||!level)return [{outer:footprint,holes:[]}]
  const holes=[]
  if(lift)holes.push(rectPoints(lift))
  if(core)holes.push(rectPoints({x:core.x,z:core.z+1,w:4,d:8}))
  return subtractPolygons(footprint,holes)
}
export function subtractPolygons(footprint,holes){
  const clip=new ClipperLib.Clipper(),tree=new ClipperLib.PolyTree()
  const scale=10000,toPath=points=>points.map(([x,z])=>({X:Math.round(x*scale),Y:Math.round(z*scale)}))
  clip.AddPath(toPath(footprint),ClipperLib.PolyType.ptSubject,true)
  for(const hole of holes)clip.AddPath(toPath(hole),ClipperLib.PolyType.ptClip,true)
  clip.Execute(ClipperLib.ClipType.ctDifference,tree,ClipperLib.PolyFillType.pftNonZero,ClipperLib.PolyFillType.pftNonZero)
  const pts=node=>node.Contour().map(p=>[p.X/scale,p.Y/scale])
  return tree.Childs().map(node=>({outer:pts(node),holes:node.Childs().map(pts)}))
}

// Convert pedestrian centrelines into proposed common circulation floor areas.
// Clip the nominal band to the envelope and keep rooms, shafts and stairs reserved.
export function corridorSurfaces(footprint,routes,reserved,width=1.4){
  const scale=1000, path=ps=>ps.map(([x,z])=>({X:Math.round(x*scale),Y:Math.round(z*scale)}))
  const offset=new ClipperLib.ClipperOffset(2)
  for(const route of routes)if(route.points.length>1)offset.AddPath(path(route.points),ClipperLib.JoinType.jtMiter,ClipperLib.EndType.etOpenSquare)
  const bands=[];offset.Execute(bands,width*scale/2)
  if(!bands.length)return []
  const clip=new ClipperLib.Clipper(),inside=[]
  clip.AddPaths(bands,ClipperLib.PolyType.ptSubject,true);clip.AddPath(path(footprint),ClipperLib.PolyType.ptClip,true)
  clip.Execute(ClipperLib.ClipType.ctIntersection,inside,ClipperLib.PolyFillType.pftNonZero,ClipperLib.PolyFillType.pftNonZero)
  clip.Clear();clip.AddPaths(inside,ClipperLib.PolyType.ptSubject,true)
  for(const o of reserved)clip.AddPath(path(rectPoints(o)),ClipperLib.PolyType.ptClip,true)
  const tree=new ClipperLib.PolyTree()
  clip.Execute(ClipperLib.ClipType.ctDifference,tree,ClipperLib.PolyFillType.pftNonZero,ClipperLib.PolyFillType.pftNonZero)
  const coords=n=>n.Contour().map(p=>[p.X/scale,p.Y/scale])
  return tree.Childs().map(n=>({outer:coords(n),holes:n.Childs().map(coords)}))
}

// Allocate the clipped floor once, giving cores precedence over room outlines.
export const floorOutline=(m,i)=>m.floors[i]?.outline||m.footprint
export function terraceSurfaces(m,i){
  if(!i||!m.brief?.terraceLevels?.[i])return []
  return subtractPolygons(floorOutline(m,i-1),[floorOutline(m,i)])
}
export function floorAreas(m,i,locateSurplus=false){
  const path=ps=>ps.map(([x,z])=>({X:Math.round(x*1000),Y:Math.round(z*1000)}))
  let remaining=[path(floorOutline(m,i))]
  const area=paths=>Math.abs(paths.reduce((s,p)=>s+ClipperLib.Clipper.Area(p),0))/1e6
  const take=paths=>{
    const before=area(remaining),clip=new ClipperLib.Clipper(),out=[]
    clip.AddPaths(remaining,ClipperLib.PolyType.ptSubject,true)
    clip.AddPaths(paths,ClipperLib.PolyType.ptClip,true)
    clip.Execute(ClipperLib.ClipType.ctDifference,out,ClipperLib.PolyFillType.pftNonZero,ClipperLib.PolyFillType.pftNonZero)
    remaining=out;return before-area(out)
  }
  const f=m.floors[i],buildable=area(remaining)
  const reservations=floorStacks(m,i)
  const services=take(reservations.filter(o=>['equipment','shaft'].includes(o.type)).map(o=>path(rectPoints(o.maintenance?{...o,d:o.d+o.maintenance}:o))))
  const core=services+take([...reservations,...(m.core?[m.core]:[])].map(o=>path(rectPoints(o))))
  const plot=Math.abs(signedArea(m.plot.points)),allowed=Math.abs(signedArea(m.buildable||m.footprint))
  const walls=m.concept?take(wallPieces(m,i).filter(w=>['solid','window'].includes(w.kind)).map(w=>{
    const len=distance(w.p,w.q),n=[(w.q[1]-w.p[1])*.075/len,(w.p[0]-w.q[0])*.075/len]
    return path([w.p.map((v,k)=>v+n[k]),w.q.map((v,k)=>v+n[k]),w.q.map((v,k)=>v-n[k]),w.p.map((v,k)=>v-n[k])])
  })):0
  const preRooms=remaining
  const rooms=take(f.items.filter(o=>o.type==='room'&&!o.open).map(o=>path(rectPoints(o))))
  const openZones=take(f.items.filter(o=>o.open&&f.items.some(item=>item.room===o.id)).map(o=>path(rectPoints(o))))
  // Activity clearance is an estimate within the measured rooms. It must
  // never be deducted again from the exterior residual or the room ledger.
  const afterRooms=remaining
  let blankInterior=0,unreachableM2=0,interior
  if(m.concept&&(locateSurplus||m.brief.planningVersion>=3)){
    const cut=new ClipperLib.Clipper()
    cut.AddPaths(preRooms,ClipperLib.PolyType.ptSubject,true)
    cut.AddPaths(afterRooms,ClipperLib.PolyType.ptClip,true)
    remaining=[]
    cut.Execute(ClipperLib.ClipType.ctDifference,remaining,ClipperLib.PolyFillType.pftNonZero,ClipperLib.PolyFillType.pftNonZero)
    const pieces=f.items.filter(o=>o.room&&o.w&&o.d)
    const furniture=take(pieces.map(o=>path(rectPoints(o))))
    const bands=(f.circulation||[]).flatMap(({points})=>points.slice(1).map((b,j)=>{
      const a=points[j],w=distance(a,b)
      if(!w)return []
      const n=[(b[1]-a[1])*.45/w,(a[0]-b[0])*.45/w]
      return path([a.map((v,k)=>v+n[k]),b.map((v,k)=>v+n[k]),b.map((v,k)=>v-n[k]),a.map((v,k)=>v-n[k])])
    })).filter(r=>r.length).map(r=>ClipperLib.Clipper.Orientation(r)?r:r.reverse())
    const approach=take(bands)
    const activity=take(pieces.map(o=>{
      const b=bounds(rectPoints(o)),pad=.8
      return path(rectPoints({x:b.x-pad,z:b.z-pad,w:b.w+pad*2,d:b.d+pad*2}))
    }))
    blankInterior=area(remaining)
    interior={furniture,approach,activity,blankInterior,clearanceEstimateM:.8,routeBandM:.9}
    remaining=afterRooms
  }
  const circulation=take((f.corridors||[]).flatMap(c=>[c.outer,...c.holes].map(path)))
  const unassigned=area(remaining)
  if(locateSurplus)assess(m,i,null,null,grid=>{
    const rings=remaining.map(r=>r.map(p=>[p.X/1000,p.Y/1000]))
    for(const [j,value] of grid.mask.entries())if(value===1&&rings.filter(r=>contains(r,grid.point(j))).length%2)unreachableM2+=grid.step**2
  })
  const shape=new ClipperLib.Clipper(),tree=new ClipperLib.PolyTree()
  shape.AddPaths(remaining,ClipperLib.PolyType.ptSubject,true)
  shape.Execute(ClipperLib.ClipType.ctUnion,tree,ClipperLib.PolyFillType.pftNonZero,ClipperLib.PolyFillType.pftNonZero)
  let largestUnassigned=0,largestRegion=[],residualRegions=[]
  for(let node=tree.GetFirst();node;node=node.GetNext())if(!node.IsHole()){
    const rings=[node.Contour(),...node.Childs().map(h=>h.Contour())],size=area(rings)
    if(locateSurplus&&size>8)residualRegions.push({area:size,rings:rings.map(r=>r.map(p=>[p.X/1000,p.Y/1000]))})
    if(size>largestUnassigned){largestUnassigned=size;largestRegion=rings}
  }
  if(!m.concept)return {buildable,core,rooms,circulation,unassigned}
  const slab=slabPaths(floorOutline(m,i),m.core,i,m.stacks.find(o=>o.type==='lift')).reduce((n,s)=>n+Math.abs(signedArea(s.outer))-s.holes.reduce((a,h)=>a+Math.abs(signedArea(h)),0),0)
  const terrace=terraceSurfaces(m,i).reduce((a,s)=>a+Math.abs(signedArea(s.outer))-s.holes.reduce((v,h)=>v+Math.abs(signedArea(h)),0),0)
  const courtyard=m.courtyard?Math.abs(signedArea(rectPoints(m.courtyard))):0
  let labelPoint
  if(locateSurplus && unassigned>35){
    const rings=largestRegion.map(r=>r.map(p=>[p.X/1000,p.Y/1000]))
    const segments=rings.flatMap(pairs),b=bounds(floorOutline(m,i)),step=Math.max(.6,Math.max(b.w,b.d)/26)
    let clearance=0
    for(let x=b.x+step/2;x<b.x+b.w;x+=step)for(let z=b.z+step/2;z<b.z+b.d;z+=step){
      const pt=[x,z]
      if(rings.filter(r=>contains(r,pt)).length%2!==1)continue
      const d=Math.min(...segments.map(([a,c])=>segmentDistance(pt,a,c)))
      if(d>clearance){labelPoint=pt;clearance=d}
    }
  }
  const largest=largestRegion.map(r=>r.map(p=>[p.X/1000,p.Y/1000]))
  // A reserve is an explicit designation of this exact pocket. Changing its
  // shape invalidates the choice. Keep the raw unassigned area comparable.
  const reserve=f.expansionReserve&&JSON.stringify(f.expansionReserve.rings)===JSON.stringify(largest)?largestUnassigned:0
  return {reserve,remainingUnallocated:unassigned-reserve,residualPercent:100*unassigned/buildable,services,solidCore:core-services-(buildable-slab),
    ...(interior?{interior,blankInterior}:{}),...(locateSurplus?{unreachableM2,residualRegions,largestRegion:largest}:{}),...(labelPoint?{labelPoint}:{}),plot,buildable:allowed,enclosed:buildable,slab,void:buildable-slab,rooms,openZones,circulation,walls,core,unassigned,largestUnassigned,courtyard,terrace,roofBelow:i?Math.max(0,Math.abs(signedArea(m.footprint))-buildable-terrace):0,openLand:plot-Math.abs(signedArea(m.footprint))-courtyard}

}

// Partition a slab by the nearest proposed support. This is a geometric
// tributary-area estimate only; beam stiffness and transfer actions are unknown.
export function supportedAreas(model,level,supports){
  const outline=floorOutline(model,level),b=bounds(outline)
  const slabs=slabPaths(outline,model.core,level,model.stacks.find(o=>o.type==='lift'))
  const path=pts=>pts.map(([x,z])=>({X:Math.round(x*1000),Y:Math.round(z*1000)}))
  const slab=slabs.flatMap(s=>[path(s.outer),...s.holes.map(path)])
  return supports.map((s,i)=>{
    let cell=rectPoints(b)
    for(const [j,t] of supports.entries()){
      if(i===j)continue
      const nx=t.x-s.x,nz=t.z-s.z,mx=(t.x+s.x)/2,mz=(t.z+s.z)/2
      const side=p=>(p[0]-mx)*nx+(p[1]-mz)*nz
      cell=pairs(cell).flatMap(([p,q])=>{
        const a=side(p),d=side(q),inside=a<=0
        if(inside===(d<=0))return inside?[p]:[]
        const crossing=p.map((v,k)=>v+(q[k]-v)*a/(a-d))
        return inside?[p,crossing]:[crossing]
      })
    }
    const clip=new ClipperLib.Clipper(),out=[]
    clip.AddPaths(slab,ClipperLib.PolyType.ptSubject,true);clip.AddPath(path(cell),ClipperLib.PolyType.ptClip,true)
    clip.Execute(ClipperLib.ClipType.ctIntersection,out,ClipperLib.PolyFillType.pftNonZero,ClipperLib.PolyFillType.pftNonZero)
    return Math.abs(out.reduce((n,p)=>n+ClipperLib.Clipper.Area(p),0))/1e6
  })
}

export function siteEnvelope(plot,brief){
  const values=plot.edges.map((_,i)=>brief.technical?.['Side '+(i+1)+' Setback (m)'])
  if(values.every(v=>v==null||v===''))return inset(plot.points,brief.setback||0)
  const strips=pairs(plot.points).flatMap(([a,b],i)=>{
    const setback=Number(values[i]==null||values[i]===''?brief.setback:values[i])
    if(!(setback>0))return []
    const length=distance(a,b),dx=(b[0]-a[0])/length,dz=(b[1]-a[1])/length
    const corner=(p,along,side)=>[p[0]+setback*(along*dx-side*dz),p[1]+setback*(along*dz+side*dx)]
    return [[corner(a,-1,-1),corner(b,1,-1),corner(b,1,1),corner(a,-1,1)]]
  })
  const regions=subtractPolygons(plot.points,strips)
  return regions.length===1&&!regions[0].holes.length?regions[0].outer:[]
}
