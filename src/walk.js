import {rectPoints,contains,segmentDistance} from './geometry.js'
import {streetApproach} from './public-route.js'
import {positionFree} from './design.js'
import {siteFlight} from './site.js'
import {H} from './model.js'
export function advanceDesign(m,p,dx,dz,cache) {
  const x=p.x+dx,z=p.z+dz,c=m.core
  if(p.y===0 && !contains(m.footprint,[x,z]) && !(m.courtyard&&contains(rectPoints(m.courtyard),[x,z]))){
    const approach=cache.street??=streetApproach(m)
    if(approach&&segmentDistance([x,z],approach.points[0],approach.points[2])<=approach.clearance-.26)return {x,z,y:0}
    return p
  }
  let y=Math.round(p.y/H)*H
  if(c&&x>c.x&&x<c.x+4&&z>c.z+1&&z<c.z+9){
    const heights=[]
    if(p.y<.22)heights.push(0)
    for(let i=0;i<m.floors.length-1;i++){
      const s=siteFlight(m,i)
      if(x>=s.x&&x<=s.x+2)heights.push((i+(z-s.z)*s.dir/8)*H)
    }
    // Prefer the rising flight at the bottom landing on the ground floor.
    const flight=heights.filter(h=>h>0 && Math.abs(h-p.y)<=.22).sort((a,b)=>Math.abs(a-p.y)-Math.abs(b-p.y))[0]
    y=flight??heights.sort((a,b)=>Math.abs(a-p.y)-Math.abs(b-p.y))[0]
  }
  if(!Number.isFinite(y)||Math.abs(y-p.y)>.22 || !positionFree(m,Math.round(y/H),[x,z],cache[Math.round(y/H)]))return p
  return {x,y,z}
}
