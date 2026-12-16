import {doorLeaf,openingsOnPlan,wallPieces,floorStacks} from './design.js'
import {distance,rectPoints,pairs,segmentDistance,contains} from './geometry.js'

// Rotate into the door's hinge basis. Clip a segment to the positive
// quadrant, then test the entire clipped interval against the swing disc.
function sector(m,o){
  const {a,b0,end}=doorLeaf(m,o),v=[b0,end].map(p=>p.map((x,i)=>(x-a[i])/o.size))
  const local=p=>v.map(([x,z])=>x*(p[0]-a[0])+z*(p[1]-a[1]))
  function hits(p,q,passage=false){
    const l=local(p),r=local(q)
    let lo=0,hi=1
    for(const [axis,sign,offset] of passage?[[0,1,.015],[0,-1,.015-o.size],[1,1,-.55],[1,-1,-.55]]:[[0,1,.005],[1,1,.005]]){
      const d=sign*(r[axis]-l[axis]),start=sign*l[axis]-offset
      if(Math.abs(d)<1e-9){if(start<0)return false;continue}
      if(d>0)lo=Math.max(lo,-start/d)
      else hi=Math.min(hi,-start/d)
      if(lo>hi)return false
    }
    const at=t=>l.map((x,i)=>x+t*(r[i]-x))
    return passage||Math.min(Math.hypot(...at(lo)),Math.hypot(...at(hi)),segmentDistance([0,0],at(lo),at(hi)))<o.size-.005
  }
  return {a,r:o.size,inside:p=>local(p).every(n=>n>=0)&&distance(p,a)<=o.size,edges:[[a,b0],[a,end]],hits}
}
function intersect(a,b){
  if(a.edges.some(e=>b.hits(...e))||b.edges.some(e=>a.hits(...e)))return true
  const d=distance(a.a,b.a)
  if(!d||d>=a.r+b.r||d<=Math.abs(a.r-b.r))return false
  const [x,z]=b.a.map((n,i)=>(n-a.a[i])/d)
  const l=(a.r*a.r-b.r*b.r+d*d)/(2*d),h=Math.sqrt(a.r*a.r-l*l)
  return [h,-h].some(k=>{
    const p=[a.a[0]+l*x-k*z,a.a[1]+l*z+k*x]
    return a.inside(p)&&b.inside(p)
  })
}
export function checkDoors(m,i,repair=false){
  const f=m.floors[i],doors=openingsOnPlan(m,i).filter(o=>o.type==='door')
  const obstacles=[...floorStacks(m,i),m.core,...f.items.filter(o=>o.type==='furniture')].filter(Boolean)
    .map(o=>({id:o.id,points:rectPoints(o)}))
  const walls=wallPieces(m,i).filter(w=>w.kind==='solid'),issues=[]
  for(const o of doors){
    function conflicts(door){
      const arc=sector(m,door)
      const hit=(a,b)=>arc.hits(a,b)||arc.hits(a,b,true)
      return [...obstacles.filter(t=>contains(t.points,arc.a)||pairs(t.points).some(seg=>hit(...seg))).map(t=>t.id),
        ...walls.filter(w=>w.wall!==o.wall&&hit(w.p,w.q)).map(w=>w.wall),
        ...doors.filter(d=>d.id!==o.id&&intersect(arc,sector(m,d))).map(d=>d.id)]
    }
    let ids=conflicts(o)
    if(repair&&ids.length){
      const hinge=o.hinge==='Right'?'Left':'Right'
      if(!conflicts({...o,hinge}).length){
        o.hinge=hinge;f.openings.find(d=>d.id===o.id).hinge=hinge;ids=[]
      }
    }
    for(const other of new Set(ids))issues.push({id:o.id,other,message:o.id+' · swing or passage blocked by '+other})
  }
  return issues
}
