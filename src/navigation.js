import {floorOutline} from './geometry.js'
import {bounds,contains,distance,overlaps,rectPoints,segmentDistance} from './geometry.js'
import {maintenanceBay,floorStacks,doorApproach,entrancePoint,objectBounds,openingsOnPlan,stairLanding,wallPieces} from './design.js'

// Flood the clear floor at pedestrian scale. Inflated obstacles account for body width.
export class WalkGrid {
  constructor(poly, step=.4) {
    this.step=step
    const b=bounds(poly)
    this.x=b.x+step/2;this.z=b.z+step/2
    this.cols=Math.ceil(b.w/step);this.rows=Math.ceil(b.d/step)
    this.mask=new Uint8Array(this.cols*this.rows)
    for(let i=0;i<this.mask.length;i++) this.mask[i]=contains(poly,this.point(i))?1:0
  }
  copy(){const grid=Object.assign(Object.create(WalkGrid.prototype),this);grid.mask=this.mask.slice();return grid}
  point(i){return [this.x+i%this.cols*this.step,this.z+Math.floor(i/this.cols)*this.step]}
  mark(x,z,a,b,test) {
    const x0=Math.max(0,Math.ceil((x-this.x)/this.step)), x1=Math.min(this.cols-1,Math.floor((a-this.x)/this.step))
    const z0=Math.max(0,Math.ceil((z-this.z)/this.step)), z1=Math.min(this.rows-1,Math.floor((b-this.z)/this.step))
    for(let j=z0;j<=z1;j++) for(let k=x0;k<=x1;k++){
      const i=j*this.cols+k
      if(!test||test(this.point(i))) this.mask[i]=0
    }
  }
  block(r,pad=.31){this.mark(r.x-pad,r.z-pad,r.x+r.w+pad,r.z+r.d+pad)}
  wall(p,q,pad=.31) {
    const b=bounds([p,q])
    this.mark(b.x-pad,b.z-pad,b.x+b.w+pad,b.z+b.d+pad,v=>segmentDistance(v,p,q)<=pad)
  }
  near(p,value=1,limit=this.step*.85) {
    if(!p) return -1
    const x=Math.round((p[0]-this.x)/this.step),z=Math.round((p[1]-this.z)/this.step)
    let best=-1,min=limit
    for(let j=Math.max(0,z-1);j<=Math.min(this.rows-1,z+1);j++)for(let k=Math.max(0,x-1);k<=Math.min(this.cols-1,x+1);k++){
      const i=j*this.cols+k,dist=distance(p,this.point(i))
      if(this.mask[i]===value&&dist<=min){min=dist;best=i}
    }
    return best
  }
  flood(p,parents) {
    const start=this.near(p)
    if(start<0)return
    const q=new Int32Array(this.mask.length), cols=this.cols;let head=0,tail=0
    let previous=-1
    const add=i=>{if(this.mask[i]===1){if(parents)parents[i]=previous;this.mask[i]=2;q[tail++]=i}}
    add(start)
    while(head<tail){const i=q[head++];previous=i;if(i%cols)add(i-1);if(i%cols<cols-1)add(i+1);if(i>=cols)add(i-cols);if(i+cols<this.mask.length)add(i+cols)}
  }
}
export function assess(m,i,routes,origin,inspect) {
  if(!m.footprint.length) return []
  const floor=m.floors[i], openings=openingsOnPlan(m,i), rooms=floor.items.filter(o=>o.type==='room'), issues=[]
  const flag=(id,message)=>issues.push({id,message})
  // With two 310 mm wall clearances a 1 m doorway leaves a 380 mm
  // centre band. A 400 mm lattice can skip that band entirely.
  const narrow=openings.some(o=>o.type==='door'&&o.size<1.1)
  const grid=new WalkGrid(floorOutline(m,i),narrow?.2:.4), core=m.core
  for(const s of wallPieces(m,i)) if(s.kind!=='door')grid.wall(s.p,s.q)
  if(core) grid.block({x:core.x,z:core.z+1,w:4,d:8},0)
  const objects=[...floor.items.filter(o=>o.type==='furniture'),...floorStacks(m,i),...floor.items.filter(o=>o.type==='equipment')]
  const boxes=objects.map(objectBounds)
  objects.forEach((item,k)=>{
    const b=boxes[k];grid.block(b,.26)
    for(let j=0;j<k;j++) if(overlaps(b,boxes[j]))flag(item.id,item.name+' overlaps '+objects[j].name+'.')
    for(const o of openings.filter(o=>o.type==='door')){
      const clearance=bounds([...o.line,...o.line.flatMap(p=>[[p[0]-.45,p[1]-.45],[p[0]+.45,p[1]+.45]])])
      if(overlaps(b,clearance))flag(item.id,item.name+' blocks '+o.name+'.')
    }
    if(core && overlaps(b,core,.1))flag(item.id,item.name+' obstructs the stair or its landing.')
  })
  for(const support of floor.supports||[]){
    const col=m.stacks.find(o=>o.id===support.column)
    if(!col||Math.hypot(col.x-support.x,col.z-support.z)>.01)flag(support.column,'Column '+support.grid+' is not vertically aligned on '+floor.name+'.')
  }
  const lift=m.stacks.find(o=>o.type==='lift')
  if(lift)for(const col of floorStacks(m,i).filter(o=>o.type==='column')){
    if(overlaps(col,{x:lift.x,z:lift.z,w:lift.w,d:lift.d+1.4}))flag(col.id,col.name+' obstructs the lift opening or approach.')
  }
  const start=origin||(i?stairLanding(m,i):entrancePoint(m))
  const parents=routes?new Int32Array(grid.mask.length):null
  grid.flood(start,parents)
  inspect?.(grid)
  const reaches=p=>grid.near(p,2)>=0
  const plant=floorStacks(m,i).find(o=>o.type==='equipment'),bay=maintenanceBay(plant)
  if(bay&&(!reaches([bay.x+bay.w/2,bay.z+bay.d/2])||rooms.some(r=>overlaps(bay,r))))flag(plant.id,'AHU maintenance access is obstructed.')
  if(lift&&!reaches([lift.x+lift.w/2,lift.z+lift.d+.75]))flag(lift.id,"Lift entrance has no clear route.")
  for(const r of rooms) {
    const doors=openings.filter(o=>o.type==='door' && (o.wallObject.owner===r.id || o.line.every(p=>rectPoints(r).some((a,j,ps)=>segmentDistance(p,a,ps[(j+1)%4])<.01))))
    const zoneTargets=r.open?[r.approach,[r.x+.55,r.z+r.d/2],[r.x+r.w-.55,r.z+r.d/2],[r.x+r.w/2,r.z+r.d-.55],[r.x+r.w/2,r.z+.55]].filter(p=>p&&contains(rectPoints(r),p)):[]
    const destination=zoneTargets.find(reaches)||doors.flatMap(o=>[.55,-.55].map(offset=>doorApproach(o.wallObject,o,offset))).find(p=>contains(rectPoints(r),p)&&reaches(p))
    if(routes&&destination){
      const points=[];let previous=null,lastDir=null
      for(let cell=grid.near(destination,2);cell>=0;cell=parents[cell]){
        const dir=previous===null?null:cell-previous
        if(previous!==null&&dir===lastDir)points.pop()
        points.push(grid.point(cell));previous=cell;lastDir=dir
      }
      routes.push({id:r.id+'-access',room:r.id,points:points.reverse(),status:'Pedestrian route'})
    }
    if(!destination)
      flag(r.id,r.name+' has no clear route from '+(i?'the stair landing.':'the entrance.'))
  }
  if(core){
    const landings=[[core.x+1,core.z+.45],[core.x+1,core.z+9.55]]
    if(!landings.every(reaches))flag(core.id,'The route to a stair landing is obstructed.')
  }
  return issues
}
