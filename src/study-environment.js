import {distance,contains,bounds,pairs,intersects,floorOutline,rectPoints} from './geometry.js'
import {wallPieces} from './design.js'
import {visitorRoute,siteEdges} from './public-route.js'
import {centre,rooms,clearRay} from './study-checks.js'
import {H} from './model.js'

export function dayRoute(m,i,{hour,people,officeClose,publicClose,destination,closed=[]}){
  const f=m.floors[i],targets=rooms(f)
  const target=targets.find(r=>r.id===destination)||targets.find(r=>(hour===13?['lounge','dining','cafe','refresh']:hour===21?['cafe','seating']:['work','retail']).includes(r.role))||targets[0]
  const blocked=reason=>({reason,points:[],waiting:people,target})
  if(!target)return blocked('No destination.')
  const publicUse=/caf[eé]|retail/i.test(f.brief)
  const leaving=hour===officeClose&&!publicUse
  if(hour>=(publicUse?publicClose:officeClose)&&!leaving)return blocked('Destination entrance closed at this hour.')
  const separate=i&&m.floors[0].openings.find(o=>o.tenantLevel===i)
  if(i&&hour>=officeClose&&/workplace|office|software/i.test(m.floors[0].brief)&&!separate)return blocked('Office closed · no separate public door to stairs.')
  if(closed.includes(separate?.id||'entrance'))return blocked('Scheduled street door closure.')
  const copy=structuredClone(m)
  for(const level of copy.floors)level.openings=level.openings.filter(o=>!closed.includes(o.id))
  const route=visitorRoute(copy,i,target)
  if(!route)return blocked('Door, furniture or stair blocks the connected route.')
  const points=[]
  for(const leg of route.legs)for(const [j,p] of leg.points.entries()){
    const pt=[p[0],p[1],leg.floor+(leg.kind==='stair'&&j?1:0)]
    if(!points.length||distance(pt,points.at(-1))>.001)points.push(pt)
  }
  if(leaving)points.reverse()
  const segments=points.slice(1).map((q,j)=>({a:points[j],b:q,len:Math.hypot(distance(points[j],q),(q[2]-points[j][2])*H)}))
  const length=segments.reduce((n,s)=>n+s.len,0)
  return {target,points,length,leaving,segments,people,waiting:Math.max(people-1,0)}
}
export function samplePath(path,d){
  for(const s of path.segments){
    if(d<=s.len)return s.a.map((v,i)=>v+(s.b[i]-v)*d/s.len)
    d-=s.len
  }
  return path.points.at(-1)
}
export function agents(path,seconds){
  if(!path.length)return []
  const result=[]
  for(let j=0;j<path.people;j++){
    const d=seconds*1.15-j*.95
    if(d<0||d>=path.length)continue
    const p=samplePath(path,d)
    if(!result.some(o=>Math.hypot(distance(o,p),H*(o[2]-p[2]))<.6))result.push(p)
  }
  return result
}

// NOAA fractional-year approximation. Inputs are local civil time and an
// explicit UTC offset for that date. Vector axes are plan east, south, up.
export function solarVector({lat,lon,utc,date,hour,north}){
  if(![lat,lon,utc,hour,north].every(Number.isFinite)||Math.abs(lat)>90||Math.abs(lon)>180||Math.abs(utc)>14||hour<0||hour>=24||!Number.isFinite(Date.parse(date)))return null
  const rad=Math.PI/180,year=+date.slice(0,4),start=Date.UTC(year,0,1)
  const g=2*Math.PI*((Date.parse(date)-start)/86400000+(hour-12)/24)/((Date.UTC(year+1,0,1)-start)/86400000)
  const c=Math.cos,s=Math.sin
  const eq=229.18*(.000075+.001868*c(g)-.032077*s(g)-.014615*c(2*g)-.040849*s(2*g))
  const dec=.006918-.399912*c(g)+.070257*s(g)-.006758*c(2*g)+.000907*s(2*g)-.002697*c(3*g)+.00148*s(3*g)
  const h=rad*((hour*60+eq+4*lon-60*utc)/4-180),phi=lat*rad
  const east=-c(dec)*s(h),south=s(phi)*c(dec)*c(h)-c(phi)*s(dec),up=s(phi)*s(dec)+c(phi)*c(dec)*c(h)
  return {x:east*c(north*rad)-south*s(north*rad),z:east*s(north*rad)+south*c(north*rad),up,elevation:Math.asin(up)/rad}
}
export function sunStudy(m,i,inputs){
  const sun=solarVector(inputs)
  if(!sun)return null
  const edges=siteEdges(m.plot).filter(e=>e.context==='Neighbouring building')
  const known=edges.filter(e=>e.height>0).map(e=>{
    const pt=(n,t)=>e.p.map((v,k)=>v+e.n[k]*n+(e.q[k]-v)*t)
    return {top:+e.height,poly:[pt(2.5,.1),pt(2.5,.9),pt(11.5,.9),pt(11.5,.1)]}
  })
  const obstacles=[...known,...m.floors.map((_,n)=>({poly:floorOutline(m,n),top:(n+1)*H}))]
  const lit=(p,y)=>{
    if(sun.up<=0)return false
    for(const {poly,top} of obstacles){
      if(top<=y)continue
      const to=[p[0]+sun.x*(top-y)/sun.up,p[1]+sun.z*(top-y)/sun.up]
      if(contains(poly,to)||pairs(poly).some(([a,b])=>intersects(p,to,a,b)))return false
    }
    return true
  }
  const walls=wallPieces(m,i)
  const windows=walls.filter(w=>w.exterior&&w.kind==='window').map(w=>{
    const mid=w.p.map((v,j)=>(v+w.q[j])/2)
    return {mid,lit:lit([mid[0]+sun.x*.04,mid[1]+sun.z*.04],i*H+1.6)}
  })
  const zones=rooms(m.floors[i]).map(r=>{
    const exposed=windows.filter(w=>w.lit&&clearRay(centre(r),w.mid,walls))
    return {id:r.id,name:r.name,count:exposed.length}
  })
  const roof=floorOutline(m,m.floors.length-1),box=bounds(roof)
  let total=0,exposed=0
  for(let x=0;x<12;x++)for(let z=0;z<12;z++){
    const p=[box.x+box.w*(x+.5)/12,box.z+box.d*(z+.5)/12]
    if(contains(roof,p)){total++;if(lit(p,m.floors.length*H))exposed++}
  }
  return {sun,windows,zones,unknown:edges.length-known.length,roof:total?100*exposed/total:null}
}
export function indoor(v){
  const names=['outdoor','ua','airflow','occupants','watts','gains']
  const missing=names.filter(k=>!Number.isFinite(v[k])||k!=='outdoor'&&v[k]<0)
  if(!v.source?.trim())missing.push('source')
  if(!missing.length&&v.ua+v.airflow<=0)missing.push('heat transfer')
  // Steady-state single-zone balance, ventilation conductance supplied in W/K.
  return missing.length?{missing}:{value:v.outdoor+(v.occupants*v.watts+v.gains)/(v.ua+v.airflow)}
}
