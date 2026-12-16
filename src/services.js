import {ruleAudit} from './pakistan.js'
import {checkDoors} from './sweeps.js'
import {coordination,setPillar} from './engineering.js'
import {climateReview} from './climate.js'
import {along,pairs,projection,segmentDistance,rectPoints,overlaps} from './geometry.js'
import {floorMachines} from './programme.js'
import {floorOutline,supportedAreas} from './geometry.js'
import {planAccess} from './public-route.js'
import {openingsOnPlan,floorStacks,maintenanceBay,wallList} from './design.js'
import {assess} from './navigation.js'
import {bounds,distance,encloses,corridorSurfaces} from './geometry.js'

const centre=o=>[o.x+o.w/2,o.z+o.d/2]
function hits(p,q,o) {
  const b=bounds([p,q]),pad=.09
  return b.x<=o.x+o.w+pad && b.x+b.w>=o.x-pad && b.z<=o.z+o.d+pad && b.z+b.d>=o.z-pad
}
function connect(a,b,poly,obstacles){
  const paths=[[a,[a[0],b[1]],b],[a,[b[0],a[1]],b]]
  for(const o of obstacles){
    for(const x of [o.x-.35,o.x+o.w+.35])paths.push([a,[x,a[1]],[x,b[1]],b])
    for(const z of [o.z-.35,o.z+o.d+.35])paths.push([a,[a[0],z],[b[0],z],b])
  }
  const best=paths.filter(path=>path.slice(1).every((q,j)=>encloses(poly,[path[j],q])))
    .map(points=>({points,clashes:obstacles.filter(o=>points.slice(1).some((q,j)=>hits(points[j],q,o))).map(o=>o.name),
      length:points.slice(1).reduce((sum,q,j)=>sum+distance(points[j],q),0)}))
    .sort((a,b)=>a.clashes.length-b.clashes.length||a.length-b.length)[0]||{points:[],clashes:['outside the buildable footprint']}
  if(!best.clashes.length)return best
  // Search the visibility grid along obstacle faces when a two-bend run fails.
  const coordinates=(axis,offset,size)=>[...new Set([a[axis],b[axis],...obstacles.flatMap(o=>[o[offset]-.32,o[offset]+o[size]+.32]),...poly.map(p=>p[axis])])].sort((x,y)=>x-y)
  const xs=coordinates(0,'x','w'),zs=coordinates(1,'z','d'),key=(x,z)=>z*xs.length+x
  const start=key(xs.indexOf(a[0]),zs.indexOf(a[1])),end=key(xs.indexOf(b[0]),zs.indexOf(b[1]))
  const queue=new Set([start]),cost=new Map([[start,0]]),prev=new Map()
  const point=k=>[xs[k%xs.length],zs[Math.floor(k/xs.length)]]
  while(queue.size){
    let k
    for(const n of queue)if(k===undefined||cost.get(n)<cost.get(k))k=n
    if(k===end){
      const points=[]
      for(let n=k;n!==undefined;n=prev.get(n))points.unshift(point(n))
      return {points:points.filter((p,j)=>!j||j===points.length-1||!(points[j-1][0]===points[j+1][0]||points[j-1][1]===points[j+1][1])),length:cost.get(k),clashes:[]}
    }
    queue.delete(k);const x=k%xs.length,z=Math.floor(k/xs.length),p=point(k)
    for(const [nx,nz] of [[x-1,z],[x+1,z],[x,z-1],[x,z+1]]){
      if(nx<0||nx>=xs.length||nz<0||nz>=zs.length)continue
      const n=key(nx,nz),q=point(n),total=cost.get(k)+distance(p,q)
      if(total>=(cost.get(n)??Infinity)||obstacles.some(o=>hits(p,q,o))||!encloses(poly,[p,q]))continue
      cost.set(n,total);prev.set(n,k);queue.add(n)
    }
  }
  return best
}
function washroomExtract(m,i,shaft,rooms,obstacles){
  const terminals=rooms.filter(r=>r.role==='washroom'),nodes=[],links=[],routes=[]
  if(!shaft)return {nodes,links,routes:terminals.map(r=>({room:r.id,issues:['No extract shaft or discharge endpoint.']}))}
  const base=[shaft.x+shaft.w*.78,shaft.z+shaft.d*.75],roof=m.floors.length*3.8+.6
  const node=(id,kind,floor,elevation,point)=>{const n={id,kind,floor,elevation,point};nodes.push(n);return n}
  const outlet=node('EX-01','roof discharge',m.floors.length,roof,base)
  let above=outlet
  const vertical=[]
  for(let j=m.floors.length-1;j>=i;j--){
    const n=node('extract-riser-'+j,'extract riser',j,j*3.8+3.34,base)
    const link={id:'extract-up-'+j,from:n.id,to:above.id,points:[base,base],clashes:[]}
    links.push(link);vertical.unshift(link.id);above=n
  }
  for(const r of terminals){
    const t=node(r.id+'-extract','extract grille',i,i*3.8+3.34,[r.x+.7,r.z+r.d-.65])
    const duct=connect(t.point,base,floorOutline(m,i),obstacles)
    const l={id:t.id+'-branch',from:t.id,to:above.id,...duct};links.push(l)
    routes.push({id:t.id,room:r.id,chain:[l.id,...vertical],endpoint:outlet.id,points:duct.points})
  }
  return {nodes,links,routes}
}
function roomReturns(m,i,plant,shaft,rooms,obstacles){
  const graph={nodes:[],links:[],routes:[],purpose:'Return air to AHU'}
  if(!shaft||!plant)return graph
  const point=[shaft.x+.24*shaft.w,shaft.z+.25*shaft.d]
  const node=(id,kind,floor,pt)=>{const n={id,kind,floor,point:pt,elevation:floor*3.8+3.20};graph.nodes.push(n);return n}
  const add=(a,b,run)=>{const link={id:a.id+'-to-'+b.id,from:a.id,to:b.id,...run};graph.links.push(link);return link.id}
  const destination=node(plant.id,'AHU return inlet',0,centre(plant))
  let upper=node('return-riser-0','return riser',0,point)
  const downstream=[add(upper,destination,connect(point,destination.point,floorOutline(m,0),obstacles))]
  for(let j=1;j<=i;j++){const next=node('return-riser-'+j,'return riser',j,point);downstream.unshift(add(next,upper,{points:[point,point],clashes:[]}));upper=next}
  for(const r of rooms.filter(r=>['meeting','work','manager','lounge','classroom','reception','living','cafe'].includes(r.role))){
    const vent=node(r.id+'-return','return grille',i,[r.x+r.w*.72,r.z+r.d*.72])
    const run=connect(vent.point,point,floorOutline(m,i),obstacles)
    graph.routes.push({id:vent.id,room:r.id,endpoint:plant.id,chain:[add(vent,upper,run),...downstream],points:run.points})
  }
  return validateExtract(graph)
}
export function validateExtract(g){
  for(const r of g.routes){
    let id=r.id;const issues=[]
    for(const k of r.chain||[]){
      const l=g.links.find(l=>l.id===k),a=g.nodes.find(n=>n.id===l?.from),b=g.nodes.find(n=>n.id===l?.to)
      if(!a||!b||a.id!==id||!l.points.length||distance(a.point,l.points[0])>.01||distance(b.point,l.points.at(-1))>.01)break
      issues.push(...l.clashes);id=b.id
    }
    r.connected=!!r.endpoint&&id===r.endpoint
    if(!r.connected)issues.push(g.purpose==='Refrigerant'||g.purpose==='Condensate'?g.purpose+' connection unresolved.':g.purpose?'Return grille disconnected from AHU inlet.':'Extract terminal disconnected from roof discharge.')
    r.issues=issues
  }
  return g
}

// Each tenant gets its own refrigerant circuit. The outdoor unit is a
// reservation on the exterior face. Anchors, weights and pipe limits are unknown.
function splitRoutes(m,i,rooms,shaft,obstacles){
  const pipe={purpose:'Refrigerant',nodes:[],links:[],routes:[]}
  const drain={purpose:'Condensate',nodes:[],links:[],routes:[]}
  const outline=floorOutline(m,i),placed=[]
  const openings=openingsOnPlan(m,i).filter(o=>o.wallObject.exterior).map(o=>bounds(o.line))
  const node=(id,kind,point,y)=>({id,kind,point,floor:i,elevation:i*3.8+y})
  const branch=(graph,room,start,end)=>{
    graph.nodes.push(start)
    const route={id:start.id,room:room.id,chain:[],points:[]}
    graph.routes.push(route)
    if(!end)return
    const run=connect(start.point,end.point,outline,obstacles)
    graph.nodes.push(end)
    const link={id:start.id+'-branch',from:start.id,to:end.id,...run}
    graph.links.push(link)
    Object.assign(route,{chain:[link.id],endpoint:end.id,points:run.points})
  }
  for(const r of rooms.filter(o=>!['washroom','toilet','prep','storage','kitchen'].includes(o.role))){
    const start=[r.x+r.w*.35,r.z+r.d*.35]
    const options=pairs(outline).flatMap(([a,b])=>{
      const span=distance(a,b),points=[]
      for(let s=.8;s<span-.7;s+=1.5)points.push(along(a,b,s))
      return points
    }).filter(pt=>!placed.some(q=>distance(pt,q)<1.4)&&![...obstacles,...openings].some(o=>hits([pt[0]-.55,pt[1]-.55],[pt[0]+.55,pt[1]+.55],o)))
    const location=options.sort((a,b)=>distance(start,a)-distance(start,b))[0]
    if(location)placed.push(location)
    branch(pipe,r,node(r.id+'-coil','indoor unit',start,3.14),location&&node(r.id+'-outdoor','outdoor unit',location,3.14))
    branch(drain,r,node(r.id+'-pan','drain pan',start,3.05),shaft&&node(r.id+'-drain','drain riser reservation',[shaft.x+.7*shaft.w,shaft.z+.2*shaft.d],3.05))
  }
  return {pipe,drain}
}

export function network(m,i){
  const floor=m.floors[i],rooms=floor.items.filter(o=>o.zone),shaft=m.stacks.find(o=>o.type==='shaft'),plant=m.stacks.find(o=>o.type==='equipment')
  const preference=m.brief.technical?.HVAC,split=['Split cooling','Mixed'].includes(preference)
  const natural=preference==='Natural ventilation'
  const signature=JSON.stringify([10,preference,floor.access?.public,split?floor.openings:null,m.floors.length,m.stacks,m.core,floorOutline(m,i),rooms.map(r=>[r.id,r.name,r.x,r.z,r.w,r.d])])
  if(floor.hvac?.signature===signature)return verifyConnections(floor.hvac)
  const nodes=[],links=[],routes=[]
  const node=(id,kind,point,level)=>{const n={id,kind,point,floor:level,elevation:level*3.8+2.97,status:'Proposed'};nodes.push(n);return n}
  const obstacles=floorStacks(m,i).filter(o=>['column','lift'].includes(o.type))
  if(m.core)obstacles.push({...m.core,z:m.core.z+1,d:8,name:'stair opening'})
  function link(id,a,b,kind,vertical=false){
    const run=vertical?{points:[a.point,b.point],clashes:[]}:connect(a.point,b.point,floorOutline(m,a.floor),kind==='branch'?[...obstacles,shaft]:obstacles)
    links.push({id,from:a.id,to:b.id,kind,...run,status:run.clashes.length?'Unresolved':'Proposed'})
  }
  let header
  if(shaft&&plant){
    const source=node(plant.id,'equipment',centre(plant),0)
    let riser=node(shaft.id+'-0','riser',centre(shaft),0)
    link('plant-feed',source,riser,'feed')
    for(let j=1;j<=i;j++){const next=node(shaft.id+'-'+j,'riser',centre(shaft),j);link('vertical-'+j,riser,next,'riser',true);riser=next}
    const pt=centre(shaft),b=bounds(floorOutline(m,i))
    const candidates=[[1,0],[-1,0],[0,1],[0,-1]].map(([x,z])=>[pt[0]+x*1.6,pt[1]+z*1.6])
      .filter(q=>encloses(floorOutline(m,i),[pt,q])).sort((a,c)=>distance(a,centre(b))-distance(c,centre(b)))
    if(candidates.length){header=node(floor.id+'-header','distribution header',candidates[0],i);link(floor.id+'-main',riser,header,'main duct')}
  }
  for(const room of rooms){
    const terminal=node(room.zone.id+'-supply','supply terminal',centre(room),i)
    if(header)link(room.zone.id+'-branch',header,terminal,'branch')
    const chain=[],issues=[],seen=new Set();let current=terminal.id
    while(current!==plant?.id&&!seen.has(current)){
      seen.add(current);const edge=links.find(e=>e.to===current)
      if(!edge){issues.push(room.name+' terminal disconnected from equipment.');break}
      chain.push(edge.id);for(const clash of edge.clashes)issues.push(room.name+' supply route crosses '+clash+'.')
      current=edge.from
    }
    const points=chain.toReversed().flatMap(key=>{const e=links.find(l=>l.id===key);return nodes.find(n=>n.id===e.from).floor===i?e.points:[]})
    routes.push({id:terminal.id,room:room.id,floor:floor.id,name:room.name+' supply',target:terminal.point,points,chain,source:plant?.id,issues,status:issues.length?'Unresolved':'Proposed'})
  }
  const intake={nodes:[],links:[],routes:[]}
  if(plant&&shaft){
    const target=centre(plant)
    const points=pairs(m.footprint).map(([a,b])=>along(a,b,Math.max(0,Math.min(distance(a,b),projection(target,a,b)))))
    const mouth=points.sort((a,b)=>distance(a,target)-distance(b,target))[0]
    const run=connect(mouth,target,m.footprint,obstacles)
    intake.nodes=[{id:'OA',point:mouth,floor:0,elevation:3.09},{id:plant.id,point:target,floor:0,elevation:3.09}]
    intake.links=[{id:'outdoor-feed',from:'OA',to:plant.id,...run}]
    intake.routes=rooms.map(r=>({id:'OA',room:r.id,chain:['outdoor-feed'],points:run.points,issues:run.clashes}))
  }
  const local=split?splitRoutes(m,i,rooms,shaft,obstacles):{}
  const isolated=preference==='Split cooling'||natural||floor.access?.public==='independent'
  const returns=isolated?{nodes:[],links:[],routes:[]}:roomReturns(m,i,plant,shaft,rooms,obstacles)
  const system=natural?'Natural ventilation · mechanical backup shown for comparison':split?'Local split circuits and separate mechanical outside air':'Central mechanical supply'
  return verifyConnections({...local,intake,returnAir:returns,extract:validateExtract(washroomExtract(m,i,shaft,rooms,obstacles)),system,sizing:'Engineering review required',signature,nodes,links,routes,status:routes.some(r=>r.issues.length)?'Unresolved':'Proposed'})
}
// Validate the persisted topology too, so a missing connection cannot retain its old status.
function verifyConnections(graph){
  for(const extra of [graph.extract,graph.pipe,graph.drain])if(extra)validateExtract(extra)
  if(graph.returnAir)validateExtract(graph.returnAir)
  const nodes=new Map(graph.nodes.map(n=>[n.id,n])),links=new Map(graph.links.map(l=>[l.id,l]))
  for(const route of graph.routes){
    let end=route.id
    const issues=[]
    for(const id of route.chain){
      const link=links.get(id),a=nodes.get(link?.from),b=nodes.get(link?.to)
      if(!a||!b||link.to!==end||!link.points.length||distance(link.points[0],a.point)>.01||distance(link.points.at(-1),b.point)>.01)break
      for(const clash of link.clashes)issues.push(route.name+' route crosses '+clash+'.')
      end=link.from
    }
    if(end!==route.source||nodes.get(end)?.kind!=='equipment')issues.push(route.name+' is disconnected from its source.')
    route.connected=end===route.source&&nodes.get(end)?.kind==='equipment';route.clearance=issues.some(s=>s.includes('crosses'))?'Clash':'Checked against modelled obstacles';route.issues=issues;route.status=issues.length?'Unresolved':'Proposed'
  }
  graph.status=[...graph.routes,...(graph.pipe?.routes||[]),...(graph.drain?.routes||[]),...(graph.extract?.routes||[]),...(graph.returnAir?.routes||[])].some(r=>r.issues.length)?'Unresolved':'Proposed'
  return graph
}
export const services=(m,i)=>network(m,i).routes
function segmentHits(a,b,o){
  let min=0,max=1
  for(const [j,start,d] of [[0,o.x,o.w],[1,o.z,o.d]]){
    const delta=b[j]-a[j]
    if(Math.abs(delta)<1e-8){if(a[j]<start-.09||a[j]>start+d+.09)return false;continue}
    const u=(start-.09-a[j])/delta,v=(start+d+.09-a[j])/delta
    min=Math.max(min,Math.min(u,v));max=Math.min(max,Math.max(u,v))
  }
  return max>=min
}
function crossing(a,b){
  const side=(s,p)=>(s.q[0]-s.p[0])*(p[1]-s.p[1])-(s.q[1]-s.p[1])*(p[0]-s.p[0])
  return side(a,b.p)*side(a,b.q)<-1e-7&&side(b,a.p)*side(b,a.q)<-1e-7
}
function proposedBeams(m,i){
  const columns=floorStacks(m,i).filter(o=>o.type==='column'),openings=[m.core,...m.stacks.filter(o=>['lift','shaft'].includes(o.type))].filter(Boolean)
  const beams=[]
  for(const start of columns)for(const axis of [0,1]){
    const p=centre(start),other=1-axis
    const end=columns.map(o=>({o,q:centre(o)})).filter(({q})=>q[axis]>p[axis]+.2&&Math.abs(q[other]-p[other])<.12).sort((a,b)=>a.q[axis]-b.q[axis])[0]
    if(!end||!encloses(floorOutline(m,i),[p,end.q]))continue
    const conflict=openings.find(o=>hits(p,end.q,o))
    beams.push({from:start.id,to:end.o.id,p,q:end.q,span:distance(p,end.q),status:conflict?'Core opening conflict':'Span and section to be engineered',conflict:conflict?.name||null})
  }
  if(m.brief.guidedVersion){
    // Connect isolated lines using shortest unobstructed links in the same
    // slab. Keep primary axes intact. These are alternative span reservations.
    const group=new Map(columns.map(o=>[o.id,o.id]))
    function join(a,b){
      const to=group.get(a),from=group.get(b)
      for(const [key,value] of group)if(value===from)group.set(key,to)
    }
    for(const beam of beams)if(!beam.conflict)join(beam.from,beam.to)
    const options=[]
    for(const [j,start] of columns.entries())for(const end of columns.slice(j+1)){
      if(group.get(start.id)===group.get(end.id))continue
      const p=centre(start),q=centre(end),span=distance(p,q)
      if(span<.1||!encloses(floorOutline(m,i),[p,q]))continue
      if(openings.some(o=>segmentHits(p,q,o)))continue
      options.push({from:start.id,to:end.id,p,q,span,status:'Alternative link · detail joints and verify span'})
    }
    for(const b of options.sort((a,b)=>a.span-b.span)){
      if(group.get(b.from)===group.get(b.to))continue
      if(beams.some(o=>!o.conflict&&crossing(o,b)))continue
      beams.push(b);join(b.from,b.to)
    }
  }

  return beams
}
// A second, optional topology for an already generated building. Split actual
// long links, then rebuild the beam graph and independently check every storey.
// Spacing is a planning preference, never a material or code span limit.
export function shorterSpans(m){
  const target=Number(m.brief.technical?.['Planning bay target (m)'])||10
  const draft=structuredClone({...m,sheets:[]}),added=[]
  const ranked=()=>draft.floors.flatMap(f=>f.beams||[]).filter(b=>!b.conflict).sort((a,b)=>b.span-a.span)
  const before=ranked()[0]?.span||0
  if(before<=target)return null
  const blocked=draft.floors.flatMap((f,i)=>[
    ...openingsOnPlan(draft,i).map(o=>({line:o.line,margin:o.type==='door'?o.size+.24:.3})),
    ...[...f.circulation,...(f.liftRoutes||[])].flatMap(r=>r.points.slice(1).map((p,j)=>({line:[r.points[j],p],margin:.82})))
  ])
  const fixtures=draft.floors.flatMap(f=>f.items.filter(o=>o.type==='furniture'||o.equipment).map(o=>bounds(rectPoints(o))))
  const walls=draft.floors.map((_,i)=>wallList(draft,i))
  for(let step=0;step<6;step++){
    const worst=ranked()[0]
    if(!worst||worst.span<=target)break
    const {p,q,span}=worst,dx=(q[0]-p[0])/span,dz=(q[1]-p[1])/span
    const choices=[]
    for(const t of [.5,.4,.6,.3,.7])for(const offset of [0,-.7,.7,-1.6,1.6,-2.6,2.6,-3.6,3.6]){
      const point=[p[0]+t*span*dx-offset*dz,p[1]+t*span*dz+offset*dx]
      const box={x:point[0]-.19,z:point[1]-.19,w:.38,d:.38}
      if(draft.stacks.some(o=>distance(point,centre(o))<2.5)||fixtures.some(o=>overlaps(box,o,.6)))continue
      if(blocked.some(o=>segmentDistance(point,...o.line)<o.margin))continue
      if(!draft.floors.every((_,i)=>encloses(floorOutline(draft,i),rectPoints(box))))continue
      const onWall=walls.every(ws=>ws.some(w=>segmentDistance(point,w.p,w.q)<.2))
      choices.push({box,score:Math.max(distance(point,p),distance(point,q))-(onWall?.75:0)})
    }
    let accepted=false
    for(const {box} of choices.sort((a,b)=>a.score-b.score).slice(0,10)){
      const size=draft.stacks.length
      try{setPillar(draft,{...box,start:0,end:draft.floors.length-1},0)}
      catch{draft.stacks.length=size;continue}
      const graphs=draft.floors.map((_,i)=>proposedBeams(draft,i).filter(b=>!b.conflict))
      const col=draft.stacks.at(-1)
      if(graphs.every((g,i)=>g.length>=(draft.floors[i].beams?.length||0)&&
        g.some(b=>b.from===col.id||b.to===col.id)&&g.every(b=>b.span<span-.01))){
        col.basis='Preliminary span split · check all tributaries and foundations'
        added.push(col)
        draft.floors.forEach((f,i)=>{f.beams=graphs[i]})
        accepted=true
        break
      }
      draft.stacks.length=size
    }
    if(!accepted)break
  }
  if(!added.length)return null
  storeSystems(draft,m)
  for(const [i,f] of draft.floors.entries()){
    const old=m.floors[i]
    const hasNewIssue=(current,prior)=>current.some(o=>!prior?.some(x=>x.id===o.id&&x.other===o.other&&x.message===o.message))
    if(hasNewIssue(f.accessIssues,old.accessIssues)||hasNewIssue(f.doorIssues,old.doorIssues)||
      f.climate.issues.some(o=>!old.climate.issues.includes(o))||f.access?.issue&&!old.access?.issue||
      draft.analysis.levels[i].lines.some(o=>o.traceIssue&&!m.analysis.levels[i].lines.find(s=>s.column===o.column)?.traceIssue))return null
  }
  return {added,before,after:ranked()[0].span,target,designId:m.analysis.designId,beams:draft.floors.map(f=>f.beams)}
}

export function storeSystems(m,previous){
  for(const [i,f] of m.floors.entries()){
    const beams=m.brief.descriptions?.some(f=>f.text||f.structured)?proposedBeams(m,i):null
    if(beams){
      f.beams=m.concept?beams.filter(b=>!b.conflict):beams
      if(m.concept)f.rejectedSpans=beams.filter(b=>b.conflict).map(b=>({from:b.from,to:b.to,reason:b.conflict,action:'Engineer an alternative load path around this opening.'}))
    }
    const machines=floorMachines(m.brief,i)
    f.structuralBasis={unknownEquipment:machines.filter(o=>o.mass==null||o.count==null).map(o=>o.name||'Unnamed equipment'),use:f.brief,levels:m.floors.length,framing:'Proposed column and beam grid',maximumModelledSpanM:Math.max(0,...(f.beams||[]).map(b=>b.span)),openings:[m.core,...m.stacks.filter(o=>['lift','shaft'].includes(o.type))].filter(Boolean).map(o=>o.id),knownEquipmentDeadLoadKN:machines.reduce((v,o)=>v+(Number(o.count)||0)*(Number(o.mass)||0)*9.80665/1000,0),assumption:'Equipment mass in kg × entered count × 9.80665 m/s². Unknown masses excluded. Floor, occupant, lateral and foundation demands pending.',soil:m.brief.advanced?.['Soil report reference']||'Unknown',sectionCapacity:'Unverified',approval:'Engineering review required'}
    f.hvac=network(m,i)
    // Proposed centreline elevations fit separate supply, outdoor air, return
    // and extract bands below the 3.42 m beam soffit. Fittings, insulation
    // and installation tolerances still need actual equipment information.
    // Compare the proposed duct depths with the modelled ceiling and beam soffits.
    const clashes=[],ceiling=2.88,soffit=3.62
    for(const [graph,depth] of [[f.hvac,.14],[f.hvac.returnAir,.12],[f.hvac.extract,.14],[f.hvac.intake,.1],[f.hvac.pipe,.045],[f.hvac.drain,.04]]){
      if(!graph)continue
      for(const link of graph.links){
        const a=graph.nodes.find(n=>n.id===link.from),b=graph.nodes.find(n=>n.id===link.to)
        if(!a||!b||a.floor!==i||b.floor!==i)continue
        const y=a.elevation-i*3.8,top=y+depth/2,bottom=y-depth/2
        if(bottom<ceiling||top>soffit)clashes.push(link.id+' crosses the available ceiling zone.')
        if(top<=3.42)continue
        for(const beam of f.beams||[]){
          const box=bounds([beam.p,beam.q])
          if(link.points.slice(1).some((q,j)=>segmentHits(link.points[j],q,box)&&segmentHits(beam.p,beam.q,bounds([q,link.points[j]]))))clashes.push(link.id+' crosses beam '+beam.from+' → '+beam.to+'.')
        }
      }
    }
    f.hvac.ceilingCheck={clearHeightM:ceiling,soffitM:soffit,issues:[...new Set(clashes)],status:clashes.length?'Clash review':'Within modelled ceiling zone',scope:'Preliminary duct depths, modelled beams and local elevations only. Fittings and unmodelled services require coordination.'}
    if(f.requirements&&f.access)f.hvac.operation={tenant:f.brief,hours:f.requirements.hours?.value||null,preference:f.requirements.hvac?.value||null,afterHoursControl:f.access.public==='independent'?'Separate tenant time control proposed':null}
    const oldFloor=previous?.floors.find(level=>level.id===f.id)
    f.supports=floorStacks(m,i).filter(o=>o.type==='column').map(o=>{
      const oldColumn=previous?.stacks.find(c=>c.id===o.id&&c.type==='column')
      const support=oldFloor?.supports?.find(s=>s.column===o.id)
      const dx=support&&oldColumn?support.x-oldColumn.x:0,dz=support&&oldColumn?support.z-oldColumn.z:0
      return {id:support?.id||o.id+'-'+f.id,column:o.id,grid:o.grid||o.name,floor:f.id,x:o.x+dx,z:o.z+dz,status:'Proposed'}
    })
    if(i===m.floors.length-1){
      const removed=oldFloor?.roofLinks?oldFloor.supports.filter(s=>!oldFloor.roofLinks.includes(s.column)).map(s=>s.column):[]
      f.roofLinks=f.supports.map(s=>s.column).filter(id=>!removed.includes(id))
    }
    f.circulation=[]
    const technical=m.brief.technical||{}
    const footprintLoads=f.items.filter(o=>o.equipment).map(o=>{
      const nearest=[...f.supports].sort((a,b)=>distance(centre(o),[a.x,a.z])-distance(centre(o),[b.x,b.z]))[0]
      return {id:o.id,x:o.x,z:o.z,massKg:o.mass??null,footprintM:[o.w,o.d],nearestColumn:nearest?.column||null}
    })
    const walls=wallList(m,i),lower=m.floors[i-1]?.structuralBasis?.wallSupports||[]
    const wallSupports=(f.bearingWallIds||[]).map(id=>{
      const w=walls.find(o=>o.id===id)
      if(!w)return {id,status:'Wall no longer present · review transfer'}
      const below=lower.find(o=>o.p&&Math.min(distance(w.p,o.p)+distance(w.q,o.q),distance(w.p,o.q)+distance(w.q,o.p))<.05)
      return {id,p:w.p,q:w.q,below:below?.id??null,status:i?(below?'Proposed wall aligned below':'Transfer to framing below requires review'):'Foundation bearing requires review'}
    })
    const areas=supportedAreas(m,i,f.supports.map(s=>{
      const c=m.stacks.find(o=>o.id===s.column)
      return {...s,x:s.x+c.w/2,z:s.z+c.d/2}
    }))
    f.supports.forEach((o,j)=>{o.supportedAreaM2=areas[j];o.loadPath=[f.id+' slab','Proposed framing',o.column,'Foundation · unverified']})
    const priorLoads=previous?.floors[i]?.structuralBasis?.equipmentPositions
    Object.assign(f.structuralBasis,{wallSupports,equipmentPositions:footprintLoads,soil:technical['Report reference']||f.structuralBasis.soil,groundwaterM:technical['Groundwater depth (m)']==null||technical['Groundwater depth (m)']===''?null:Number(technical['Groundwater depth (m)']),
      futureFloors:technical['Future floors']??null,overheadTankLitres:technical['Overhead tank capacity (L)']??null,
      inputEquipment:machines.map(o=>({name:o.name,location:o.location||null,count:o.count??null,massKg:o.mass??null})),floorLoadSource:technical['Floor load assumptions and sources']||null,structuralSystem:technical['Structural system']||'Proposed frame',roofLoading:technical['Roof load assumptions and sources']||null,checkStatus:priorLoads&&JSON.stringify(footprintLoads)!==JSON.stringify(priorLoads)?'Equipment position or mass changed · load distribution requires review':'Proposed support areas · capacity requires review',
      missingChecks:['Framing stiffness and transfer analysis','Slab punching and local equipment bearing','Roof, tank and future-floor load combinations','Foundation bearing, settlement and lateral analysis']})
    if(m.brief.guidedVersion)f.climate=climateReview(m,i,f.hvac)
    f.doorIssues=checkDoors(m,i,(!previous||m.brief.planningVersion>=3&&m.retainedFloors&&!m.retainedFloors.includes(i))&&!f.manualEdits&&!!m.brief.guidedVersion)
    f.accessIssues=assess(m,i,f.circulation)
    const lift=m.stacks.find(o=>o.type==='lift')
    f.liftRoutes=[]
    if(lift)assess(m,i,f.liftRoutes,[lift.x+lift.w/2,lift.z+lift.d+.75])
    f.corridors=corridorSurfaces(floorOutline(m,i),[...f.circulation,...f.liftRoutes],[...f.items.filter(o=>o.type==='room'),...floorStacks(m,i),...floorStacks(m,i).map(maintenanceBay).filter(Boolean),...(m.core?[m.core]:[])])
  }
  planAccess(m)
  if(m.brief.guidedVersion)coordination(m,previous)
  m.ruleAudit=ruleAudit(m)
}

export function ventilationReview(floorUse){
  const notes={
    OPD:'Review waiting-room occupancy, outdoor air and separation of patient queues.',
    Diagnostics:'Review equipment heat rejection and manufacturer ventilation requirements.',
    Treatment:'Review procedure-specific pressure, exhaust and filtration requirements.',
    Wards:'Review bed occupancy, isolation needs and pressure relationships.',
    Administration:'Review office occupancy and operating hours.'
  }
  if(floorUse.includes(' + '))return floorUse.split(' + ').map(ventilationReview).join(' ')
  if(floorUse==='Diagnostics and treatment')return notes.Diagnostics+' '+notes.Treatment
  return notes[floorUse]||'Review zone occupancy, filtration and outdoor air.'
}
