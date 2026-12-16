import {floorStacks} from './design.js'
import {exteriorDrawing,siteExtent,frontages} from './frontage.js'
import {technicalSummary} from './technical-form.js'
import {along,bounds,contains,distance,overlaps,floorAreas,floorOutline,pairs,rectPoints,signedArea,subtractPolygons,terraceSurfaces} from './geometry.js'
import {doorLeaf,maintenanceBay,openingsOnPlan,wallList,wallPieces} from './design.js'
import {network,services,ventilationReview} from './services.js'
import {esc,format} from './ui.js'
const ink='#294d49', amber='#a76a34'
const path=(points)=>points.map(p=>p.join(',')).join(' ')
const line=(p,q,attr)=>'<line x1="'+p[0]+'" y1="'+p[1]+'" x2="'+q[0]+'" y2="'+q[1]+'" '+attr+'/>'
const label=(x,z,value,size=.39,more='')=>'<text x="'+x+'" y="'+z+'" text-anchor="middle" dominant-baseline="central" font-size="'+size+'" fill="'+ink+'" font-family="Arial,sans-serif" pointer-events="none" '+more+'>'+esc(value)+'</text>'
const rect=(x,z,w,d,attr)=>'<rect x="'+x+'" y="'+z+'" width="'+w+'" height="'+d+'" '+attr+'/>'
const roomColor={waiting:'#dee9de',reception:'#e8e6d4',consult:'#dfe9e7',training:'#e4e3ee',living:'#eae2d5',bedroom:'#e1e8da',washroom:'#d8e6eb',work:'#dde9dd'}
// Fit labels to a free horizontal interval through all rings, including
// holes. A bounding-box centre can otherwise lie inside another room.
function residualTag(region,reserve){
  const box=bounds(region.rings[0])
  let best=null
  const rows=Array.from({length:25},(_,j)=>box.z+box.d*(j+.5)/25)
  for(const z of rows){
    const crosses=[]
    for(const ring of region.rings)for(const [a,b] of pairs(ring)){
      if((a[1]>z)!==(b[1]>z))crosses.push(a[0]+(z-a[1])*(b[0]-a[0])/(b[1]-a[1]))
    }
    crosses.sort((a,b)=>a-b)
    for(let i=1;i<crosses.length;i+=2){
      const x=(crosses[i-1]+crosses[i])/2
      const width=crosses[i]-crosses[i-1]
      const h=Math.min(.67,width/7,box.d/4)
      if(h<.28)continue
      const fits=[z-h,z+h].every(v=>[x-3*h,x,x+3*h].every(u=>region.rings.filter(r=>contains(r,[u,v])).length%2))
      const score=h-.2*Math.abs((z-box.z)/box.d-.5)
      if(fits&&(!best||score>best.score))best={score,x,z,h}
    }
  }
  if(!best)return ''
  const {x,z,h}=best
  return label(x,z-h*.55,reserve?'Reserved':'Unassigned',h)+label(x,z+h*.64,format(region.area)+' m²',h*.86)
}
function fixture(o) {
  const {x,z,w,d,kind}=o,fill=['sofa','chair','couch','bed'].includes(kind)?'#a7c4b2':['wc','basin'].includes(kind)?'#f7fbf6':'#d7bf99'
  if(kind==='plant'){
    const leaves=Array.from({length:7},(_,i)=>'<ellipse cy="-.24" rx=".145" ry=".32" fill="'+(i%2?'#94b894':'#6f9d7e')+'" transform="rotate('+i*360/7+')"/>').join('')
    return '<g transform="translate('+(x+w/2)+' '+(z+d/2)+') scale('+w+' '+d+')" stroke="#34594c" stroke-width=".045">'+leaves+'<circle r=".12" fill="#d9e6c3"/></g>'
  }
  if(o.shape==='round')return '<ellipse cx="'+(x+w/2)+'" cy="'+(z+d/2)+'" rx="'+w/2+'" ry="'+d/2+'" fill="'+fill+'" stroke="'+ink+'" stroke-width=".055"/>'
  let s=rect(x,z,w,d,'fill="'+fill+'" stroke="'+ink+'" stroke-width=".055" rx=".09"')
  if(['sofa','chair','bed','couch'].includes(kind)){
    s+=rect(x+.045,z+d*.7,w-.09,d*.23,'fill="'+(kind==='sofa'?'#81aa96':'#cadbca')+'" rx=".055" stroke="'+ink+'" stroke-width=".035"')
    if(kind==='sofa')for(let j=1;j<3;j++)s+=line([x+w*j/3,z+.05],[x+w*j/3,z+d*.7],'stroke="'+ink+'" stroke-width=".035"')
  }else if(kind==='desk')s+=rect(x+w*.2,z+.09,w*.6,.14,'fill="#4c6462"')
  else if(['wc','basin','stove'].includes(kind))s+='<ellipse cx="'+(x+w/2)+'" cy="'+(z+d/2)+'" rx="'+w*.31+'" ry="'+d*.31+'" fill="none" stroke="'+ink+'" stroke-width=".045"/>'
  else if(['rack','shelf','cabinet'].includes(kind))for(let j=1;j<4;j++)s+=line([x+.07,z+d*j/4],[x+w-.07,z+d*j/4],'stroke="'+ink+'" stroke-width=".04"')
  return s
}
export function planView(m,building=false,level=0){const b=bounds(building&&m.footprint.length?floorOutline(m,level):siteExtent(m.plot));const pad=Math.max(2.6,Math.max(b.w,b.d)*.063);return [b.x-pad,b.z-pad,b.w+2*pad,b.d+2*pad]}
export function planMarkup(m,i,{layers,selected=null,alertIds=[],printing=false,invalid=false,architect=false}){
  const poly=m.plot.points,foot=floorOutline(m,i),b=bounds(poly),floor=m.floors[i],walls=wallList(m,i)
  const unit=m.plot.unit||'m',factor=unit==='ft'?1/.3048:1,fmt=n=>format(n*factor),nameSize=Math.max(.48,Math.min(1.2,Math.max(b.w,b.d)*.023))
  const group=(o,body,extra='')=>'<g '+(printing?'':'data-id="'+esc(o.id)+'"')+' '+extra+'><title>'+esc(o.name||o.id)+'</title>'+body+'</g>'
  const mark=(o)=>selected===o.id||alertIds.includes(o.id)
  const highlight=(o)=>mark(o)?rect(o.x-.1,o.z-.1,o.w+.2,o.d+.2,'fill="none" stroke="'+(invalid||alertIds.includes(o.id)?'#bf4d30':'#007f76')+'" stroke-width=".13" stroke-dasharray=".32 .12" pointer-events="none"'):''
  let s=(layers.surroundings===false?'':exteriorDrawing(m.plot,nameSize/15).shapes)+'<polygon points="'+path(poly)+'" fill="#e4ebe0" stroke="#688276" stroke-width=".065" stroke-dasharray=".32 .16"/>'
  if(i&&floorOutline(m,i)!==m.footprint)s+='<polygon points="'+path(m.footprint)+'" fill="#d5cec2" stroke="#918f85" stroke-width=".1"/>'
  if(foot.length)s+='<polygon points="'+path(foot)+'" fill="#fafaf1" stroke="#a3b3a2" stroke-width=".07"/>'
  if(m.concept&&foot.length){
    if(m.brief.target){
      const a=floorAreas(m,i,true)
      for(const region of a.residualRegions||[]){
        const path=region.rings.map(r=>'M'+r.map(p=>p.join(',')).join('L')+'Z').join(' ')
        s+='<path d="'+path+'" fill="#c5bd9b" fill-opacity=".16" fill-rule="evenodd" pointer-events="none"/>'+residualTag(region,a.reserve&&JSON.stringify(a.largestRegion)===JSON.stringify(region.rings))
      }
    }
    for(const terrace of terraceSurfaces(m,i)){
      const shape=[terrace.outer,...terrace.holes].map(p=>'M'+p.join(' L')+'Z').join(' ')
      s+='<path d="'+shape+'" fill="#d0d8bc" fill-rule="evenodd" stroke="#899b77" stroke-width=".055"><title>Open terrace · access requires review</title></path>'
    }
    if(i&&floor.outline&&!m.brief.terraceLevels?.[i]){const roof=subtractPolygons(m.footprint,[foot]).sort((a,b)=>Math.abs(signedArea(b.outer))-Math.abs(signedArea(a.outer)))[0];if(roof){const r=bounds(roof.outer);s+=label(r.x+r.w/2,r.z+r.d*.65,'Roof below',.55)}}
    const env=bounds(m.footprint),right=b.x+b.w-env.x-env.w,left=env.x-b.x,bottom=b.z+b.d-env.z-env.d
    if(Math.max(right,left,bottom)>4){const x=right>=left&&right>=bottom?env.x+env.w+right/2:left>=bottom?b.x+left/2:b.x+b.w/2
      s+=label(x,bottom>right&&bottom>left?env.z+env.d+bottom/2:b.z+b.d*.78,i?'Open to ground':'Open land',.72)}
    if(!i&&m.courtyard){const c=m.courtyard;s+=rect(c.x,c.z,c.w,c.d,'fill="#cad5ad" stroke="#809266" stroke-width=".09"')
      if(layers.furniture)for(const o of c.items)s+=fixture(o)
      s+=label(c.x+c.w/2,c.z+c.d-.38,'Break courtyard',.48)
    }
  }
  const orientation=Math.sign(signedArea(poly))
  for(const [j,[p,q]] of pairs(poly).entries()){
    const len=distance(p,q),mid=along(p,q,len/2),n=[(q[1]-p[1])/len*orientation,(p[0]-q[0])/len*orientation],road=m.plot.edges[j]
    const offset=(p,d)=>[p[0]+n[0]*d,p[1]+n[1]*d]

    const pos=offset(mid,.84),angle=Math.atan2(q[1]-p[1],q[0]-p[0])*180/Math.PI
    s+=label(...pos,fmt(len)+' '+unit+(road.context&&road.context!=='Unspecified'?' · '+road.context:''),nameSize*.9,'transform="rotate('+(angle>90||angle< -90?angle+180:angle)+' '+pos.join(' ')+')"')
  }
  const rooms=floor.items.filter(o=>o.type==='room')
  if(layers.architecture||layers.services)for(const r of rooms){
    let fill=layers.architecture?(roomColor[r.role]||'#e6eadc'):'transparent'
    let body=rect(r.x,r.z,r.w,r.d,'fill="'+fill+'"')
    if(layers.services&&r.zone)body+=rect(r.x+.14,r.z+.14,r.w-.28,r.d-.28,'fill="#bcd7e2" fill-opacity=".22" stroke="#55869a" stroke-width=".07" stroke-dasharray=".24 .16"')
    s+=group(r,body+highlight(r))
  }
  if(layers.architecture)for(const area of floor.corridors||[]){
    const outline=[area.outer,...area.holes].map(ps=>'M'+ps.join(' L')+'Z').join(' ')
    s+='<path d="'+outline+'" fill="#d9e5d8" fill-rule="evenodd" pointer-events="none"/>'
  }
  if(layers.architecture)for(const route of floor.circulation||[])s+='<polyline points="'+path(route.points)+'" fill="none" stroke="#96ae99" stroke-width=".12" stroke-dasharray=".3 .22" pointer-events="none"/>'
  const visitor=m.floors.find(f=>f.publicRoute?.level>0&&f.access?.public==='independent')?.publicRoute
  if(visitor&&layers.architecture)for(const leg of visitor.legs.filter(l=>l.floor===i)){
    s+='<polyline points="'+path(leg.points)+'" fill="none" stroke="#12675f" stroke-width=".19" stroke-dasharray=".42 .14" pointer-events="none"/>'
  }
  const approach=floor.liftRoutes?.find(r=>r.room===selected)
  if(approach&&layers.architecture&&!layers.services)s+='<polyline points="'+path(approach.points)+'" fill="none" stroke="#078471" stroke-width=".2" pointer-events="none"/>'
  if(layers.architecture && m.core){
    const c=m.core;let stairs=rect(c.x,c.z,4,10,'fill="#dbd5c3" stroke="'+ink+'" stroke-width=".08"')
    const flights=[i-1,i].filter(n=>n>=0&&n<m.floors.length-1)
    stairs+=rect(c.x,c.z+1,4,8,'fill="'+(i?'#f5f4ec':'#e3ddcd')+'" stroke="'+ink+'" stroke-dasharray=".2 .12" stroke-width=".055"')
    for(const n of flights){
      const x=c.x+(n%2)*2,direction=n%2?-1:1,tip=c.z+5+direction*2
      stairs+=rect(x,c.z+1,2,8,'fill="#ddd4bd"')
      for(let j=0;j<=24;j++)stairs+=line([x,c.z+1+j/3],[x+2,c.z+1+j/3],'stroke="#887b65" stroke-width=".045"')
      stairs+=line([x+1,c.z+5-direction*2],[x+1,tip],'stroke="'+ink+'" stroke-width=".08"')+
        '<path d="M'+(x+.75)+' '+(tip-direction*.46)+' L'+(x+1)+' '+tip+' L'+(x+1.25)+' '+(tip-direction*.46)+'" fill="none" stroke="'+ink+'" stroke-width=".09"/>'
    }
    if(i&&m.concept)stairs+=label(c.x+3,c.z+5,'Void',.43)
    s+=group(c,stairs+label(c.x+2,c.z+.48,'Stair',.39)+highlight(c))
  }
  if(layers.architecture){
    for(const w of wallPieces(m,i))if(w.kind==='solid')s+=line(w.p,w.q,'stroke="'+ink+'" stroke-linecap="square" stroke-width="'+(w.exterior?.27:.17)+'" pointer-events="none"')
    if(!printing)for(const w of walls.filter(w=>w.owner && (architect||!w.side)))s+=line(w.p,w.q,'data-wall="'+esc(w.id)+'" stroke="'+(selected===w.id?'#008e83':'transparent')+'" stroke-width="12" vector-effect="non-scaling-stroke"')
  }
  if(layers.furniture)for(const o of floor.items.filter(o=>o.type==='furniture')){
    const offset=o.rotation?'transform="rotate('+o.rotation+' '+(o.x+o.w/2)+' '+(o.z+o.d/2)+')"':''
    s+=group(o,fixture(o)+highlight(o),offset)
  }
  if(layers.architecture)for(const o of openingsOnPlan(m,i,walls)){
    const {a,b0,dir,end}=doorLeaf(m,o),host=o.wallObject,color=mark(o)?(invalid?'#b04d31':'#007b70'):o.type==='door'?amber:'#3c829c'
    let symbol=o.type==='window'?line(a,b0,'stroke="'+color+'" stroke-width=".22"')+line(a,b0,'stroke="#e1f5f7" stroke-width=".09"'):
      line(a,end,'stroke="'+color+'" stroke-width=".09"')+'<path d="M'+b0+' A '+o.size+' '+o.size+' 0 0 '+(dir>0?1:0)+' '+end+'" fill="none" stroke="'+color+'" stroke-width=".055"/>'
    if(selected===o.id)symbol=line(host.p,host.q,'stroke="#16857c" stroke-opacity=".48" stroke-width=".15" pointer-events="none"')+symbol
    if(mark(o))symbol+=line(a,b0,'stroke="'+color+'" stroke-width=".18"')
    if(!printing)symbol+=line(a,b0,'stroke="transparent" stroke-width="16" vector-effect="non-scaling-stroke"')
    s+=group(o,symbol)
  }
  if(layers.structure||layers.services)for(const o of m.brief.loads||[]){
    if((o.level===floor.name||o.level==='Roof'&&i===m.floors.length-1)&&[o.x,o.z].every(Number.isFinite)){
      if(o.w&&o.d)s+=rect(o.x-o.w/2,o.z-o.d/2,o.w,o.d,'fill="#98bfbc" stroke="#147974" stroke-width=".08"')
      s+='<circle cx="'+o.x+'" cy="'+o.z+'" r=".18" fill="#008675"/>'+label(o.x,o.z-.42,o.type,.42)
    }
  }
  if(layers.structure)for(const beam of floor.beams||[])s+=line(beam.p,beam.q,'stroke="'+(beam.conflict?'#aa5747':'#97745b')+'" stroke-width=".12" stroke-dasharray=".5 .16" pointer-events="none"')
  if(layers.structure)for(const issue of m.structureReview||[]){
    s+=label(issue.x,issue.z,'× '+issue.grid,.46,'stroke="#fff" stroke-width=".12" paint-order="stroke"')
  }
  if(layers.services)for(const route of services(m,i)){
    if(route.points.length)s+='<polyline points="'+path(route.points)+'" fill="none" stroke="'+(route.issues.length?'#ad5034':'#56859b')+'" stroke-width="'+(selected===route.room?'.22':'.09')+'" stroke-dasharray=".28 .12" pointer-events="none"/>'
    if(selected===route.room)for(const [j,a] of route.points.slice(0,-1).entries()){
      const b=route.points[j+1],len=distance(a,b)
      if(len<.4)continue
      const mid=along(a,b,len/2),angle=Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI
      s+='<path d="M-.3 -.18 L.23 0 L-.3 .18" transform="translate('+mid.join(' ')+') rotate('+angle+')" fill="none" stroke="#005a8a" stroke-width=".13"/>'
    }
    s+=rect(route.target[0]-.16,route.target[1]-.16,.32,.32,'fill="#c3d9e0" stroke="#3e7184" stroke-width=".06" pointer-events="none"')
  }
  if(layers.services){
    const air=network(m,i)
    if(!i)for(const link of air.intake?.links||[])s+='<polyline points="'+path(link.points)+'" stroke="#178f74" fill="none" stroke-width=".14"/>'+label(...link.points[0],'OA',.44)
    
    for(const r of air.returnAir?.routes||[])if(r.room===selected&&r.points?.length)s+='<polyline points="'+path(r.points)+'" fill="none" stroke="#775596" stroke-width=".15" stroke-dasharray=".45 .18"/>'+label(...r.points[0],'RA',.38)
    for(const [graph,color,tag] of [[air.pipe,'#a34c83','AC'],[air.drain,'#358576','CD']]){
      for(const r of graph?.routes||[])if(r.points?.length){
        s+='<polyline points="'+path(r.points)+'" fill="none" stroke="'+(r.issues.length?'#ad5034':color)+'" stroke-width="'+(r.room===selected?.16:.075)+'" stroke-dasharray=".3 .14"/>'
        s+=label(...r.points.at(-1),tag,.36)
      }
    }
    const extract=air.extract
    for(const r of extract?.routes||[])if(r.points?.length){
      s+='<polyline points="'+path(r.points)+'" fill="none" stroke="'+(r.issues.length?'#bd4436':'#a55d37')+'" stroke-dasharray=".55 .18" stroke-width=".12"/>'
      s+=label(...r.points[0],'EX',.38)
      const end=r.points.at(-1);s+=label(end[0],end[1]+.36,'EX ↑ roof',.4)
    }
  }
  for(const o of [...floorStacks(m,i),...floor.items.filter(r=>r.type==='equipment')]){
    if(o.id==='plant'&&i>0)continue
    if(o.id==='plant'&&layers.services&&o.maintenance){
      const b=maintenanceBay(o)
      s+=rect(b.x,b.z,b.w,b.d,'fill="#f5e5bd" stroke="#947345" stroke-width=".05" stroke-dasharray=".16 .1"')+label(b.x+b.w/2,b.z+b.d/2,'Access',.28)
    }
    if(o.type==='column'?!layers.structure:o.type==='lift'?!layers.architecture:!layers.services)continue
    s+=group(o,rect(o.x,o.z,o.w,o.d,'fill="'+(o.type==='column'?'#a56c52':'#7498a4')+'" stroke="#394f52" stroke-width=".06"')+
      (o.type==='lift'?line([o.x+.25,o.z+o.d],[o.x+o.w-.25,o.z+o.d],'stroke="#f4efe2" stroke-width=".18"')+label(o.x+o.w/2,o.z+o.d/2,'Lift',.52):o.type==='column'?label(o.x+.25,o.z-.25,o.grid||o.name,.35):'')+(o.id==='plant'?label(o.x+o.w/2,o.z-.4,'AHU-01',.52):'')+(o.type==='shaft'?line([o.x,o.z],[o.x+o.w,o.z+o.d],'stroke="white" stroke-width=".07"'):'')+highlight(o))
  }
  const doorRects=openingsOnPlan(m,i).filter(o=>o.type==='door').map(o=>{
    const {a,b0,end}=doorLeaf(m,o)
    return bounds([a,b0,end,[end[0]+b0[0]-a[0],end[1]+b0[1]-a[1]]])
  })
  if(layers.architecture)for(const r of rooms){
    const sz=Math.min(nameSize,r.w*1.78/Math.max(1,r.name.length)),x=r.x+r.w/2,z=r.z+r.d-.43
    const halo='stroke="#f6f7ef" stroke-width=".11" paint-order="stroke"'
    if(m.brief.target){
      if(r.role==='seating'&&!floor.manualEdits?.items&&!r.designIntent){
        s+=label(x,r.z+.48,r.name,Math.min(.52,r.w*1.65/r.name.length),halo)
        s+=label(x,r.z+r.d-.48,fmt(r.w)+' × '+fmt(r.d)+' '+unit,Math.min(.4,r.w/9),halo)
        continue
      }
      const font=Math.min(.76,nameSize,r.d*.16),words=r.name.split(' '),lines=['']
      for(const word of words){
        const last=lines.length-1,next=[lines[last],word].filter(Boolean).join(' ')
        if(lines[last]&&next.length*font*.53>r.w-.24)lines.push(word)
        else lines[last]=next
      }
      const dim=fmt(r.w)+' × '+fmt(r.d)+' '+unit
      const fontDim=Math.min(.53,(r.w-.2)/(dim.length*.54))
      // Fit the caption within one unobstructed portion of its room.
      // Never print a room label across a hinge or a furnishing.
      const occupied=[...doorRects,...floor.items.filter(o=>o.room===r.id).map(o=>bounds(rectPoints(o)))]
      let caption
      for(const scale of [1,.88,.76,.65,.55]){
        const h=(lines.length*font+fontDim+.18)*scale
        const w=Math.min(r.w-.22,Math.max(...lines.map(t=>t.length*font*.55),dim.length*fontDim*.54)*scale)
        for(let z=r.z+r.d-h-.14;z>=r.z+.12&&!caption;z-=.16){
          for(const u of [.5,.75,.25,1,0]){
            const left=r.x+.1+(r.w-w-.2)*u
            if(!occupied.some(o=>overlaps(o,{x:left,z,w,d:h},.055))){caption={x:left+w/2,base:z+h-.5*fontDim*scale,scale};break}
          }
        }
        if(caption)break
      }
      const c=caption||{x,base:r.z+r.d*.62,scale:.57}
      s+=label(c.x,c.base,dim,fontDim*c.scale,halo)
      lines.forEach((txt,n)=>{const size=Math.min(font,(r.w-.16)/(txt.length*.54))
        s+=label(c.x,c.base-(fontDim*.68+(lines.length-n-.45)*font)*c.scale,txt,size*c.scale,halo)})
      continue
    }
    const titleSize=m.concept?Math.min(sz,.72):sz
    s+=label(x,z-(m.concept?.51:.2),r.name,titleSize,halo)+label(x,z+.12,(m.concept?fmt(r.w)+' × '+fmt(r.d)+' '+unit+' · ':'')+format(r.w*r.d)+' m²',Math.min(sz,.42,r.w/(m.concept?9.5:4)),halo)
  }
  const north=[b.x+b.w+1.45,b.z+.1],scale=b.w<12?2:5,scaleMetres=scale/factor
  s+='<g transform="translate('+north.join(' ')+') rotate('+m.plot.north+')"><path d="M0 -1.3L-.25 -.4 0 -.57 .25 -.4Z" fill="'+ink+'"/>'+label(0,-1.55,'N',.45)+'</g>'
  const z=b.z+b.d+1.75
  s+=line([b.x,z],[b.x+scaleMetres,z],'stroke="'+ink+'" stroke-width=".12"')+label(b.x+scaleMetres/2,z+.4,'0 – '+scale+' '+unit,.35)
  return s
}
export function blueprint(m,i,layers){
  if(m.floors[i].hvac)layers={...layers,structure:true,services:true}
  const unit=m.plot.unit||'m',fmt=n=>format(n*(unit==='ft'?1/.3048:1))
  const f=m.floors[i],names=f.items.filter(o=>o.type==='room'),v=planView(m)
  const roads=frontages(m.plot).filter(r=>r.road).map(r=>'Side '+(r.i+1)+' · '+r.e.context+' ['+fmt(r.s0)+', '+fmt(r.s1)+'] '+unit+' · width '+(r.depth?fmt(r.depth)+' '+unit:'unknown')+(m.plot.entrance===r.i?' · Entry':'')).join(' / ')
  const symbols=[
    ['architecture','Walls','<path d="M1 9H27" stroke="#294d49" stroke-width="3"/>'],
    ['architecture','Door swing','<path d="M5 15V2 M5 2a13 13 0 0 1 13 13" stroke="#a76a34" fill="none"/>'],
    ['architecture','Window','<path d="M1 7H27M1 10H27" stroke="#3c829c" stroke-width="1.5"/>'],
    ['architecture','Stair ascent','<path d="M2 9H25l-5-4m5 4-5 4" stroke="#294d49" fill="none"/>'],
    ['furniture','Furniture','<rect x="3" y="4" width="21" height="10" rx="2" fill="#a7c4b2" stroke="#294d49"/>'],
    ['structure','Proposed column','<rect x="8" y="2" width="13" height="13" fill="#a56c52"/>'],
    ['services','Proposed HVAC zone / supply','<path d="M1 12H14V4H26" stroke="#56859b" stroke-dasharray="3 2" fill="none"/>'],
    ['services','Washroom extract to roof','<path d="M1 12H24" stroke="#a55d37" stroke-dasharray="4 2"/>'],
    ['services','Proposed service space','<rect x="6" y="2" width="16" height="13" fill="#7498a4"/>']
  ]
  const legend=symbols.filter(([k])=>layers[k]).map(([,name,icon])=>'<span><svg aria-hidden="true" viewBox="0 0 28 18">'+icon+'</svg>'+name+'</span>').join('')
  const conflicts=[...(m.ruleAudit?.decisions||[]).filter(d=>d.level===i&&d.status==='Failed').map(d=>d.id+' · '+d.reason),...(f.doorIssues||[]).map(d=>d.message),...technicalSummary(m.brief?.technical),...(m.use==='Hospital'?[ventilationReview(f.brief)]:[]),...(layers.services?services(m,i).flatMap(r=>r.issues):[]),...(layers.structure?(m.structureReview||[]).map(o=>o.message):[])]
  return '<section class="sheet"><div class="sheet-head"><strong>Cedar Studio</strong><span>Concept only · Engineering checks pending</span></div><h2>'+esc(m.name)+' / '+esc(f.name)+'</h2><p>'+esc(f.brief)+' · '+esc(m.status)+' · Revision '+(m.analysis?.revision||1)+' · '+(m.ruleAudit?.evaluated?'Rule checks '+m.ruleAudit.evaluated:'No verified rules applied')+' · Sheet '+(i+1)+' of '+m.floors.length+'</p><svg class="sheet-plan" xmlns="http://www.w3.org/2000/svg" viewBox="'+v.join(' ')+'">'+planMarkup(m,i,{layers,printing:true})+'</svg><div class="legend">'+legend+'</div><p>'+esc(roads)+'</p><p>'+names.map(r=>esc(r.name)+' '+(m.concept?fmt(r.w)+' × '+fmt(r.d)+' '+unit+' · ':'')+format(r.w*r.d)+' m²').join(' &nbsp; • &nbsp; ')+'</p>'+(conflicts.length?'<p>Engineering review: '+conflicts.map(esc).join(' ')+'</p>':'')+'</section>'
}
