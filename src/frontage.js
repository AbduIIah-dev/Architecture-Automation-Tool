import {distance,pairs,signedArea,subtractPolygons} from './geometry.js'
import {esc,format} from './ui.js'

export const street=e=>['Road','Lane'].includes(e?.context)
export function anchors(edge,span){
  if(Number.isFinite(edge.s0)&&Number.isFinite(edge.s1)&&edge.s1>edge.s0)
    return {s0:edge.s0,s1:edge.s1,pin:edge.pin||'start'}
  // Older Cedar edges also stored their *site* length in length beside p and q.
  const length=edge.roadLength??edge.extent??(!edge.p&&edge.length||span)
  const legacy=edge.roadLength!=null||edge.offset!=null||edge.extent!=null||(!edge.p&&edge.length!=null)
  const start=legacy?(span-length)/2+(edge.offset||0):0
  return {s0:start,s1:start+length,pin:legacy?'centre':'start'}
}
export function migratePlot(plot){
  if(!plot || plot.roadVersion===2)return plot
  pairs(plot.points).forEach(([p,q],i)=>{
    const e=plot.edges[i]
    if(street(e))Object.assign(e,anchors(e,distance(p,q)))
  })
  plot.roadVersion=2
  return plot
}
export function resizeStreet({s0,s1,pin},length){
  if(pin==='end')return {s0:s1-length,s1,pin}
  if(pin==='centre')return {s0:(s0+s1-length)/2,s1:(s0+s1+length)/2,pin}
  return {s0,s1:s0+length,pin:'start'}
}
export function reverseStreet({s0,s1,pin},span){
  return {s0:span-s1,s1:span-s0,pin:({start:'end',end:'start',centre:'centre'})[pin]}
}
// Reverse traversal while retaining the first vertex and every physical side ID.
export function reversePlot(plot){
  const before=frontages(plot).reverse()
  plot.points=[plot.points[0],...plot.points.slice(1).reverse()]
  plot.edges=before.map(r=>{
    const {p,q,n,bearing,length,...e}=r.e
    return r.road?Object.assign(e,reverseStreet(r,r.span)):e
  })
  if(plot.entrance!=null&&plot.entrance>=0)plot.entrance=before.length-1-plot.entrance
}
export function dragStreet(road,part,dx,dz){
  const {s0,s1,u,n}=road
  const ds=u[0]*dx+u[1]*dz
  if(part==='width')return {width:Math.max(.1,road.depth+n[0]*dx+n[1]*dz)}
  if(part==='start')return {s0:Math.min(s1-.05,s0+ds)}
  if(part==='end')return {s1:Math.max(s0+.05,s1+ds)}
  return {s0:s0+ds,s1:s1+ds}
}
export function frontages(plot){
  const sign=Math.sign(signedArea(plot.points))
  return pairs(plot.points).map(([p,q],i)=>{
    const e=plot.edges[i]||{},span=distance(p,q)||1
    const u=q.map((v,k)=>(v-p[k])/span),n=[sign*u[1],-sign*u[0]]
    const road=street(e)
    const {s0,s1,pin}=road?anchors(e,span):{s0:0,s1:span}
    const depth=road?(e.width||0):e.context==='Unspecified'?0:6
    const point=(s,d=0)=>p.map((v,k)=>v+u[k]*s+n[k]*d)
    const corners=[point(s0),point(s1),point(s1,depth),point(s0,depth)]
    return {i,e,road,s0,s1,pin,span,depth,point,corners,u,n}
  })
}
export const siteExtent=plot=>[...plot.points,...frontages(plot).flatMap(r=>r.corners)]
export function exteriorDrawing(plot,px,selected=-1){
  const unit=plot.unit||'m',fmt=n=>format(n/(unit==='ft'?.3048:1))
  let shapes='',grips=''
  for(const r of frontages(plot)){
    const {e,i,road,depth,point,s0,s1,pin,corners,u}=r
    if(!depth&&!road)continue
    const length=s1-s0,mid=(s0+s1)/2
    const green=['Garden','Park'].includes(e.context)
    const fill=road?'#697779':green?'#d8e9d7':e.context==='Neighbouring building'?'#d7dcdc':'#ece9d9'
    const paths=depth?subtractPolygons(corners,[plot.points]):[]
    const body=paths.map(a=>[a.outer,...a.holes].map(ring=>'M'+ring.join(' L')+'Z').join(' ')).join(' ')
    shapes+='<g data-edge="'+i+'"><path d="'+body+'" fill="'+fill+'" stroke="#b0bfbd" stroke-width=".09" fill-rule="evenodd" '+(road?'data-road="body"':'')+'/>'
    if(road){
      const angle=Math.atan2(u[1],u[0])*180/Math.PI
      const bearing=(Math.atan2(r.n[0],-r.n[1])*180/Math.PI-(plot.north||0)+360)%360
      const direction=['North','NE','East','SE','South','SW','West','NW'][Math.round(bearing/45)%8]
      if(depth){
        const clip='road-mask-'+(selected<0?'plan':'edit')+'-'+i
        shapes+='<clipPath id="'+clip+'"><path d="'+body+'" clip-rule="evenodd"/></clipPath><g clip-path="url(#'+clip+')">'
        for(const d of [.06,depth-.06])shapes+='<path d="M'+point(s0,d)+' L'+point(s1,d)+'" stroke="#bcc5c2" stroke-width=".12" pointer-events="none"/>'
      }
      const label=fmt(depth||0)+' × '+fmt(length)+' '+unit
      if(depth>0&&length>6&&e.markings!==false)shapes+='<path d="M'+point(s0,depth/2)+' L'+point(s1,depth/2)+'" stroke="#e3e5dc" stroke-dasharray="1.6 1.1" stroke-width=".09" pointer-events="none"/>'
      if(depth)shapes+='</g>'
      if(plot.entrance===i&&s0<r.span&&s1>0){
        const centre=(Math.max(0,s0)+Math.min(r.span,s1))/2
        shapes+='<path d="M'+point(centre-.52,.75)+' L'+point(centre,0)+' '+point(centre+.52,.75)+' Z" stroke="white" stroke-width=".05" fill="#e6a333" pointer-events="none"><title>Main entry frontage</title></path>'
      }
      const at=point(mid,depth?depth*.54:1.25)
      shapes+='<text transform="translate('+at.join(' ')+') rotate('+(Math.abs(angle)>90?angle+180:angle)+')" text-anchor="middle" fill="white" stroke="#546365" paint-order="stroke" stroke-width="'+px*3+'" font-size="'+Math.min(13*px,length/17)+'" pointer-events="none">'+direction+' '+esc(e.context.toLowerCase())+' · '+(depth?label:fmt(length)+' '+unit+' long')+'</text>'
      if(selected===i){
        const grip=(name,s,d)=>'<g data-road="'+name+'" data-edge="'+i+'"><circle cx="'+point(s,d)[0]+'" cy="'+point(s,d)[1]+'" r="'+px*17+'" fill="transparent"/><circle cx="'+point(s,d)[0]+'" cy="'+point(s,d)[1]+'" r="'+px*7+'" stroke="white" stroke-width="'+px*2+'" fill="#007c70"/></g>'
        if(!depth)grips='<path data-edge="'+i+'" data-road="body" d="M'+point(s0)+' L'+point(s1)+'" stroke="#476460" stroke-width="'+px*6+'" stroke-dasharray="'+px*5+' '+px*3+'" />'
        grips+=grip('start' ,s0,depth/2)+grip('end',s1,depth/2)+grip('width',mid,depth)
        const anchor=point(pin==='start'?s0:pin==='end'?s1:mid)
        grips+='<circle cx="'+anchor[0]+'" cy="'+anchor[1]+'" r="'+px*4+'" fill="#d38b24" stroke="white" stroke-width="'+px+'" pointer-events="none"/>'
      }
    }else if(green){
      for(let s=1.5;s<length-1;s+=3.5)shapes+='<circle cx="'+point(s,3)[0]+'" cy="'+point(s,3)[1]+'" r="1.2" fill="#a1c89b" stroke="#88b183" stroke-width=".08"/>'
    }
    shapes+='</g>'
  }
  return {shapes,grips}
}
