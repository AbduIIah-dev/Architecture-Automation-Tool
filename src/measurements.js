import {bounds,contains,distance} from './geometry.js'
import {openingsOnPlan,roomClear} from './design.js'
import {network} from './services.js'

// Endpoints in floor coordinates. Duct sections match the proposed 3D geometry.
export function measurements(m,i){
  const f=m.floors[i],result=[],b=bounds(m.footprint)
  const box=(id,name,b,text)=>result.push({id,name,points:[[b.x,b.z],[b.x+b.w,b.z],[b.x+b.w,b.z+b.d]],text})
  box('floor','Floor extent',b,b.w.toFixed(2)+' × '+b.d.toFixed(2)+' m extent')
  for(const r of f.items.filter(o=>o.type==='room'))box(r.id,r.name,{x:r.x+.075,z:r.z+.075,w:r.w-.15,d:r.d-.15},roomClear(r)+' clear')
  for(const o of openingsOnPlan(m,i))result.push({id:o.id,name:o.name,points:o.line,text:o.size.toFixed(2)+' m opening'})
  const plant=m.stacks.find(s=>s.type==='equipment')
  if(plant&&i===0)box(plant.id,plant.name,plant,[plant.w,plant.d,plant.h||3.8].map(n=>n.toFixed(2)).join(' × ')+' m proposed')
  const g=network(m,i)
  for(const l of [...g.links,...(g.extract?.links||[])]){
    if(l.kind==='riser'||!l.points||!(g.nodes.concat(g.extract?.nodes||[]).find(n=>n.id===l.from)?.floor===i))continue
    for(let j=1;j<l.points.length;j++){
      const a=l.points[j-1],b=l.points[j],len=distance(a,b);if(len<.01)continue
      result.push({id:l.id+'-'+j,name:l.id+' / '+j,points:[a,b],text:len.toFixed(2)+' m · 180 × 140 mm proposed duct'})
    }
  }
  for(const route of f.circulation||[]){
    const index=route.points.findIndex((p,j)=>j&&distance(p,route.points[j-1])>1)
    if(index<1)continue
    const a=route.points[index-1],b=route.points[index],d=distance(a,b)
    const mid=[(a[0]+b[0])/2,(a[1]+b[1])/2],normal=[(a[1]-b[1])/d,(b[0]-a[0])/d]
    const surface=(f.corridors||[]).find(c=>containsArea(c,mid))
    if(!surface)continue
    const limits=[]
    for(const sign of [-1,1]){
      let width=0
      while(width<10&&containsArea(surface,[mid[0]+normal[0]*(width+.02)*sign,mid[1]+normal[1]*(width+.02)*sign]))width+=.02
      limits.push([mid[0]+normal[0]*width*sign,mid[1]+normal[1]*width*sign])
    }
    result.push({id:route.id,name:'Aisle · '+(f.items.find(o=>o.id===route.room)?.name||route.room),points:limits,text:'≈ '+distance(...limits).toFixed(2)+' m circulation band'})
  }
  return result
}
function containsArea(surface,p){return contains(surface.outer,p)&&!surface.holes.some(h=>contains(h,p))}
