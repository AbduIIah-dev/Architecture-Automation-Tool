import {proposeWallSupports} from './engineering.js'
import {frontages} from './frontage.js'
import {projection,intersects} from './geometry.js'
import {doorLeaf,validateGeometry} from './design.js'
import {checkDoors} from './sweeps.js'
import {layoutFindings} from './plan-contract.js'
import {restoreEdits} from './revisions.js'
import {targetError} from './floor-target.js'
import {floorOutline,siteEnvelope} from './geometry.js'
import {outlineFor,amenityEdge,addCourtyard,checkActivities,conceptNames} from './concepts.js'
import {floorAreas} from './geometry.js'
import {spatialProgramme} from './spatial-programme.js'
import {effective,fieldValue,classSplit} from './brief-text.js'
import {siteEdges,proposeTenantEntry} from './public-route.js'
import {storeSystems} from './services.js'
import {along,boundaryError,bounds,distance,encloses,entranceWall,inset,overlaps,pairs,rectPoints,segmentDistance,signedArea,contains} from './geometry.js'
import {floorStacks,maintenanceBay,entrancePoint,openingError,openingsOnPlan,shell,sides,wallList} from './design.js'
import {assess,WalkGrid} from './navigation.js'
import {departmentList,allocations,programme} from './programme.js'

function positions(min,max,size,fine=false) {
  if(max-min<size) return []
  const values=[min,max-size],step=fine&&max-min<=40 ? .5 : Math.max(1,Math.ceil((max-min)/55))
  if(step<1&&max-min-size>=.5)values.push(min+.5,max-size-.5)
  for(let n=Math.ceil(min);n<=max-size;n+=step)values.push(n)
  return [...new Set(values)]
}
function candidates(poly,w,d,obstacles,score,fine=false) {
  const b=bounds(poly),xs=positions(b.x,b.x+b.w,w,fine),zs=positions(b.z,b.z+b.d,d,fine),list=[]
  for(const x of xs)for(const z of zs) {
    const r={x,z,w,d}
    if(obstacles.some(o=>overlaps(r,o)) || !encloses(poly,rectPoints(r)))continue
    list.push({r,score:score(r)})
  }
  return list.sort((a,b)=>a.score-b.score).map(a=>a.r)
}
const center=r=>[r.x+r.w/2,r.z+r.d/2]
const pointBox=(p,size)=>({x:p[0]-size/2,z:p[1]-size/2,w:size,d:size})
function facadeDistance(poly,r) {
  return Math.min(...rectPoints(r).map(p=>Math.min(...pairs(poly).map(([a,b])=>segmentDistance(p,a,b)))))
}
function stairCore(m,origin) {
  // Confirmed storeys are nested. The common core must fit the smallest plate.
  const poly=floorOutline(m,m.floors.length-1)
  const baseGrid=outline=>{
    const grid=new WalkGrid(outline)
    for(const [p,q] of pairs(outline))grid.wall(p,q)
    return grid
  }
  const ground=baseGrid(m.footprint),upper=baseGrid(poly)
  const options=candidates(poly,4,10,[pointBox(origin,2.2)],r=>distance(center(r),origin)*.16+facadeDistance(poly,r))
  for(const r of options){
    const landings=[[r.x+1,r.z+.5],[r.x+1,r.z+9.5],[r.x+3,r.z+.5],[r.x+3,r.z+9.5]]
    const reachesLandings=(base,start)=>{
      const grid=base.copy()
      grid.block({x:r.x,z:r.z+1,w:4,d:8},0);grid.flood(start)
      return landings.every(p=>grid.near(p,2)>=0)
    }
    if(reachesLandings(ground,origin)&&reachesLandings(upper,landings[0]))return {id:'stair',type:'stair',name:'Stair core',...r}
  }
  return null
}
function doorChoices(r,fixtures,source,size) {
  const p=rectPoints(r),walls=[[p[0],p[1]],[p[1],p[2]],[p[3],p[2]],[p[0],p[3]]]
  const choices=[]
  walls.forEach(([a,b],i)=>{
    const len=distance(a,b)
    const vector=[[0,-1],[1,0],[0,1],[-1,0]][i]
    for(const at of [len/2,Math.min(1.05,len/2),Math.max(len-1.05,len/2)]){
      const mid=along(a,b,at),inside=[mid[0]-vector[0]*.65,mid[1]-vector[1]*.65],outside=[mid[0]+vector[0]*.7,mid[1]+vector[1]*.7]
      const clearance=i%2?{x:mid[0]-.45,z:mid[1]-size/2-.45,w:.9,d:size+.9}:{x:mid[0]-size/2-.45,z:mid[1]-.45,w:size+.9,d:.9}
      const hinge=along(a,b,at-size/2),swing={x:i===1?hinge[0]-size:hinge[0],z:i===2?hinge[1]-size:hinge[1],w:size,d:size}
      if(size&&fixtures.some(f=>{const box=bounds(rectPoints({...f,x:r.x+f.x,z:r.z+f.z}));return overlaps(swing,box)&&distance(hinge,[Math.min(box.x+box.w,Math.max(box.x,hinge[0])),Math.min(box.z+box.d,Math.max(box.z,hinge[1]))])<size}))continue
      if(size&&fixtures.some(f=>overlaps(clearance,{...f,x:f.x+r.x,z:f.z+r.z})))continue
      if(fixtures.some(f=>overlaps(pointBox(inside,size?1.05:.58),{...f,x:f.x+r.x,z:f.z+r.z}))) continue
      const passage=i%2?{x:mid[0]-.56,z:mid[1]-size/2,w:1.12,d:size}:{x:mid[0]-size/2,z:mid[1]-.56,w:size,d:1.12}
      choices.push({side:sides[i],at,outside,passage,clearance,score:distance(outside,source)})
    }
  })
  return choices.sort((a,b)=>a.score-b.score)
}
function placeFloor(m,i,bases,required,facadeWeight=.18,patientFirst=false,homeOrder=null,packing=null) {
  const f=m.floors[i],core=m.core,entry=entrancePoint(m)
  const clinicalFloor=m.brief.target?/OPD|ward|diagnostics|treatment|consultation|clinic/i.test(f.brief):m.use==='Hospital'
  const lift=m.stacks.find(s=>s.type==='lift')
  const source=patientFirst&&i&&lift?[lift.x+lift.w/2,lift.z+lift.d+.75]:i&&core?[core.x+1,core.z+(i%2?9.5:.5)]:entry
  const targets=core?[[core.x+1,core.z+.5],[core.x+1,core.z+9.5],[core.x+3,core.z+.5],[core.x+3,core.z+9.5]]:[]
  const stacks=floorStacks(m,i),bay=maintenanceBay(stacks.find(o=>o.type==='equipment'))
  // Keep the whole swept doorway clear, including the two jambs. A box
  // centred only on the arrival point can let a room cut across the leaf.
  const door=!i&&m.brief.target&&openingsOnPlan(m,0).find(o=>o.entrance)
  const entryZone=door?bounds([...door.line,doorLeaf(m,door).end]):pointBox(source,1.25)
  const obstacles=[...stacks,...(bay?[bay]:[]),...(core?[core]:[]),entryZone]
  if(lift){const landing=[lift.x+lift.w/2,lift.z+lift.d+.75];targets.push(landing);obstacles.push(pointBox(landing,1.3))}
  const placed=[],poly=floorOutline(m,i),base=bases.copy()
  const amenity=m.concept?pairs(poly)[amenityEdge(m,poly)]:null
  for(const r of stacks)base.block(r)
  if(bay)targets.push(center(bay))
  if(core)base.block({x:core.x,z:core.z+1,w:core.w,d:8},.05)
  const entries=required.map((r,j)=>[r.slot??j,r])
  if(m.concept)entries.sort(([,a],[,b])=>Number(b.role==='lounge')-Number(a.role==='lounge'))
  if(patientFirst)entries.sort(([,a],[,b])=>Number(b.role==='treatment')-Number(a.role==='treatment'))
  if(homeOrder)entries.sort(([,a],[,b])=>homeOrder.indexOf(a.role)-homeOrder.indexOf(b.role))
  if(m.concept==='clinicalSpine'){
    const order={reception:0,washroom:1,consult:2,treatment:2,diagnostics:2,waiting:3}
    entries.sort(([,a],[,b])=>(order[a.role]??4)-(order[b.role]??4))
  }
  const extent=bounds(poly),vertical=extent.d>extent.w,alternate=m.concept==='neighbourhood'
  const demand=required.reduce((s,r)=>s+r.w*r.d,0)
  const reserved=obstacles.reduce((s,r)=>s+r.w*r.d,0)
  // Allow the constrained packer to work first on deep cores and tight plots.
  const spare=m.brief.planningVersion>=3&&m.brief.target?.mode!=='compact'&&Math.abs(signedArea(poly))>reserved+Math.max(1.5*demand,demand+105)
  const end=(vertical?source[1]-extent.z:source[0]-extent.x)>(vertical?extent.d:extent.w)/2
  function target(u,v){
    if(end)u=1-u
    if(alternate)v=1-v
    return [extent.x+extent.w*(vertical?v:u),extent.z+extent.d*(vertical?u:v)]
  }
  function anchorFor(req,index){
    const k=required.slice(0,index).filter(o=>o.role===req.role).length
    const peers=required.filter(o=>o.role===req.role).length
    const band=alternate?.76:.59
    const along=band+(1-band)*(.2+.65*(Math.floor(k/2)+.5)/Math.ceil(peers/2))
    if(req.role==='seating')return target(along,k%2?.82:.18)
    if(req.role==='bedroom'){
      if(req.guestRoom)return target(.23,.23)
      // Put bedrooms along the quiet side, spaced along its usable depth.
      return alternate?target(.83,(k+.5)/peers):target(.32+.62*(k+.5)/peers,.82)
    }
    if(['work','classroom','consult','ward','shop'].includes(req.role))
      return target(alternate?.8-.48*(k+.5)/peers:.35+.57*(k+.5)/peers,k%2?.78:.22)
    const zones={cafe:[alternate?.58:.47,.59],prep:[.36,.18],drinks:[.52,.16],cold:[.25,.14],
      utility:[.75,.5],entry:[.16,.3],resources:[.64,.82],print:[.62,.5],refresh:[.74,.76],review:[.43,.54],service:[.11,.82],receiving:[.13,.23],washup:[.19,.45],storage:[.24,.28],waste:[.1,.6],
      washroom:[.28,.84],lounge:[.86,.75],kitchen:[.42,.2],dining:[.5,.56],living:[.31,.7],manager:[.87,.28]}
    if(zones[req.role])return target(...zones[req.role])
    if(['reception','meeting','waiting'].includes(req.role))return source
    return target(.28+.57*((index*.618)%1),k%2?.22:.78)
  }
  const adaptable=['utility','resources','review','seating','lounge','dining','work','classroom'].find(role=>required.some(r=>r.role===role))
  for(const [index,template] of entries){
    const req={...template}
    const preferred=spare?anchorFor(req,index):null
    const counter=preferred&&f.items.find(o=>o.name==='Order & payment')
    const sight=counter&&[counter.x+counter.w/2,counter.z+counter.d]
    const crossesSight=r=>sight&&pairs(rectPoints(r)).some(([a,b])=>intersects(a,b,source,sight))
    const ai=m.brief.proposal
    const intent=(ai?.options?.find(o=>o.optionId===m.concept)||(ai?.optionId===m.concept?ai:null))?.zones.find(z=>z.id===i+'-'+index)
    if(intent?.arrangement?.startsWith('mirror')&&!m.floors[i].manualEdits?.items){
      const x=intent.arrangement==='mirror-x'
      req.fixtures=req.fixtures.map(o=>({...o,x:x?req.w-o.w-o.x:o.x,z:x?o.z:req.d-o.d-o.z,rotation:((x?360:540)-o.rotation)%360}))
    }
    const reserve=(grid,r)=>{
      if(req.open){for(const piece of req.fixtures)grid.block(bounds(rectPoints({...piece,x:r.x+piece.x,z:r.z+piece.z})),.30)}
      else grid.block(r,.38)
    }
    const doorWidth=req.role==='diagnostics'?1.8:homeOrder?1:1.4
    let result,checked=0
    const options=candidates(poly,req.w,req.d,obstacles,r=>{
      const dist=distance(center(r),source)
      const zone=intent
      if(packing){
        // Start deep rooms at the far end of a tight floor. Align them
        // along one facade to release a continuous aisle on the other.
        const deep=Math.max(req.w,req.d)>.5*Math.min(extent.w,extent.d)
        const edge=vertical?r.x-extent.x:r.z-extent.z
        const reverseGap=(vertical?extent.w-r.w:extent.d-r.d)-edge
        const gap=packing.reverse?reverseGap:edge
        if(deep)return gap*.35-dist
        const near=['reception','waiting','entry','cafe'].includes(req.role)
        if(packing.perimeter)return Math.min(edge,reverseGap)*2+(near?dist:-dist*.3)
        return (near?dist:-dist*.28)+facadeDistance(poly,r)*.9
      }
      if(zone){
        const anchor=center(bounds(zone.polygon))
        const neighbors=(intent.near||[]).map(id=>placed.find(o=>o.id===f.id+'-r'+id.split('-')[1])).filter(Boolean)
        const adjacent=neighbors.reduce((n,o)=>n+distance(center(r),center(o)),0)
        const facing={North:0,East:1,South:2,West:3}[intent.window]
        const exterior=facing==null?0:segmentDistance(center(r),...pairs(rectPoints(bounds(poly)))[facing])
        return distance(center(r),anchor)*4+dist*.2+adjacent*.5+exterior*.4
      }
      if(preferred&&!clinicalFloor){
        const near=f.programme?.journeys.find(j=>j.use===req.tenant)?.near[req.role]
        const anchor=placed.find(p=>p.role===near&&p.tenant===req.tenant)
        const window=['work','living','seating','classroom','bedroom','lounge'].includes(req.role)
        const focus=m.refine?.[i]
        const revisit=focus&&req.role===adaptable&&!placed.some(o=>o.role===req.role)
        const blind=!req.open&&crossesSight(r)
        return (blind?32:0)+distance(center(r),revisit?focus:preferred)*1.5+dist*(req.role==='cafe'?.55:.09)
          +(anchor?distance(center(r),center(anchor))*.23:0)+facadeDistance(poly,r)*(window?1.2:.12)
      }
      if(m.brief.guidedVersion&&/caf[eé]/i.test(f.brief)&&['cafe','prep','service','receiving','washup','storage','washroom'].includes(req.role)){
        const counter=placed.find(p=>p.role==='cafe'),prep=placed.find(p=>p.role==='prep')
        if(!counter)return distance([r.x+3,r.z+1],m.concept==='neighbourhood'?center(bounds(poly)):source)+facadeDistance(poly,r)*.35
        const anchor=req.role==='prep'||!prep?[counter.x+4,counter.z+1.4]:req.role==='washroom'?center(counter):center(prep)
        return distance(center(r),anchor)+.16*dist+facadeDistance(poly,r)*.2
      }
      if(homeOrder){
        const edge=facadeDistance(poly,r),family=placed.find(o=>o.role==='living')
        const nearKitchen=placed.find(o=>o.role==='kitchen')
        if(req.role==='bedroom')return 4*edge-dist*.5
        if(req.role==='living')return dist+.6*edge
        if(req.role==='dining'&&family)return distance(center(r),center(family))
        if(req.role==='storage'&&nearKitchen)return distance(center(r),center(nearKitchen))
        return edge*2+dist*.25
      }
      const related=placed.find(p=>p.role===req.role || req.role==='waiting'&&p.role==='reception')
      const equipmentAccess=req.role==='diagnostics'&&lift?distance(center(r),center(lift))*.9:0
      if((m.brief.descriptions?.[i]?.text||m.brief.descriptions?.[i]?.structured)&&!clinicalFloor){
        if(m.brief.target&&['arrival','neighbourhood'].includes(m.concept)){
          const b=bounds(poly),central=[b.x+b.w/2,b.z+b.d/2],hub=placed.find(r=>r.role==='lounge')
          if(m.concept==='neighbourhood'){
            if(!['work','manager','lounge','meeting','reception'].includes(req.role)){
              const anchor=placed.find(p=>p.role===f.programme?.journeys.find(j=>j.use===req.tenant)?.near[req.role])
              return distance(center(r),central)*.55+facadeDistance(poly,r)+(anchor?distance(center(r),center(anchor))*.8:0)+(req.privacy===2?-.35:.25)*dist
            }
            if(req.role==='lounge')return distance(center(r),central)
            if(['manager','work'].includes(req.role)&&hub)return distance(center(r),center(hub))-.14*dist
            if(req.role==='meeting')return dist*.45+distance(center(r),central)*.22
          }
          if(req.role==='meeting'||req.role==='reception')return dist
        }
        if(m.concept&&['lounge','work','manager'].includes(req.role)){
          const face=Math.min(...rectPoints(r).map(p=>segmentDistance(p,...amenity)))
          if(req.role==='lounge')return face*30+dist*.2
          const last=placed.filter(p=>p.role==='work').at(-1)
          return facadeDistance(poly,r)*1.3-dist*(req.role==='manager'?.9:.32)+(last?distance(center(last),center(r))*.4:0)
        }
        if(req.role==='bedroom'&&/private|privacy|separate|alag/i.test(fieldValue(m.brief.descriptions[i],'privacy'))){
          return req.guestRoom?dist:-dist
        }
        const journey=f.programme?.journeys.find(j=>j.use===req.tenant)
        const anchor=placed.find(p=>p.role===journey?.near[req.role]&&p.tenant===req.tenant)
        return dist*(req.privacy===0?1:.22)+(anchor?distance(center(r),center(anchor))*.7:0)+facadeDistance(poly,r)*.19
      }
      if(['clinicalArrival','clinicalSpine'].includes(m.concept)){
        const box=bounds(poly),horizontal=box.w>=box.d
        const group=['consult','waiting','treatment'].includes(req.role)
        const peers=required.filter(o=>o.role===req.role),ordinal=peers.indexOf(template)
        const along=group?(ordinal+.5)/peers.length:.5
        const band=m.concept==='clinicalSpine'?(req.role==='waiting'?.45:.78):
          (req.role==='waiting'?.44:.69)
        const anchor=horizontal?[box.x+box.w*along,box.z+box.d*band]:[box.x+box.w*band,box.z+box.d*along]
        if(req.role==='reception')return dist
        if(group)return distance(center(r),anchor)+dist*(m.concept==='clinicalArrival'?.48:.12)+equipmentAccess
      }
      if(clinicalFloor){
        const landing=lift?[lift.x+lift.w/2,lift.z+lift.d+1]:source
        const anchor=placed.find(p=>p.role==='waiting')||placed.find(p=>p.role==='reception')
        return equipmentAccess+distance(center(r),i?landing:source)*.65+
          (anchor?distance(center(r),center(anchor))*.45:0)+(related?distance(center(r),center(related))*.3:0)+facadeDistance(poly,r)*facadeWeight
      }
      return equipmentAccess+facadeDistance(poly,r)*2.4+(req.privacy===2?-.17:.34)*dist+(related?distance(center(r),center(related))*.28:0)
    },packing?.fine)
    if(intent&&!packing){
      const exact=bounds(intent.polygon)
      if(Math.abs(exact.w-req.w)<.001&&Math.abs(exact.d-req.d)<.001&&encloses(poly,rectPoints(exact))&&!obstacles.some(o=>overlaps(o,exact,.15)))options.unshift(exact)
    }
    for(const r of options){
      checked++
      const choices=doorChoices(r,req.fixtures,source,!req.open&&(m.use==='Hospital'||m.brief.guidedVersion||m.brief.descriptions?.[i]?.text)?doorWidth:0)
      if(intent?.door)choices.sort((a,b)=>Number(b.side===intent.door[0])-Number(a.side===intent.door[0]))
      if(packing?.aisleDoors&&req.role==='classroom'){
        const side=vertical?(packing.reverse?'West':'East'):(packing.reverse?'North':'South')
        choices.sort((a,b)=>Number(b.side===side)-Number(a.side===side))
      }
      if(!choices.length)continue
      const trial=base.copy();reserve(trial,r);trial.flood(source)
      if(!targets.every(p=>trial.near(p,2)>=0))continue
      const door=choices.find(d=>trial.near(d.outside,2)>=0&&
        (!m.brief.planningVersion||m.brief.planningVersion<3||req.open||!obstacles.some(o=>o!==entryZone&&(overlaps(o,d.passage)||stacks.includes(o)&&overlaps(o,d.clearance)))))
      if(door){result={r,door};break}
    }
    if(m.concept)(f.placement??=[]).push({id:i+'-'+index,activity:req.name,candidates:options.length,tested:checked,selected:result?.r||null})
    if(!result){
      m.issues.push({floor:i,message:req.name+' ('+(req.w*req.d).toFixed(1)+' m²) could not fit with a clear approach. Reduce the quantity or setback, change the floor use, or enlarge the plot.'})
      continue
    }
    const {r,door}=result,key=f.id+'-r'+index
    const item={...r,id:key,requirement:i+'-'+index,type:'room',floor:f.id,number:(i?'L'+i:'G')+'-'+String(index+1).padStart(2,'0'),name:req.name,role:req.role,...(req.tenant?{tenant:req.tenant}:{})}
    if(intent?.arrangement)item.designIntent={arrangement:intent.arrangement,window:intent.window,adjacency:intent.near,wet:intent.wet}
    if(req.department)item.department=req.department
    if(req.assumption)item.assumption='Cedar suggestion · editable'
    if(req.activities)item.activities=req.activities
    if(req.open)Object.assign(item,{open:true,approach:door.outside,accessSide:door.side,accessAt:door.at})
    f.items.push(item)
    if(!req.open)f.openings.push({id:key+'-door',wall:key+'-'+door.side,leaf:true,type:'door',name:req.name+' door',at:door.at,size:doorWidth,hinge:intent?.door?.[1]||'Left',swing:intent?.door?.[2]||'In'})
    req.fixtures.forEach((o,j)=>f.items.push({...o,x:r.x+o.x,z:r.z+o.z,id:key+'-piece'+j,room:key}))
    obstacles.push(r);placed.push(item);targets.push(door.outside);reserve(base,r)
  }
}
function addWindows(m,i) {
  const f=m.floors[i],walls=wallList(m,i).filter(w=>w.exterior),openings=openingsOnPlan(m,i)
  const rooms=f.items.filter(r=>r.type==='room')
  for(const w of walls){
    const len=distance(w.p,w.q),n=Math.floor(len/4)
    for(let j=0;j<n;j++){
      const at=(j+.5)*len/n,mid=along(w.p,w.q,at),size=Math.min(1.6,len/n-.6)
      if(openings.some(o=>o.wall===w.id&&Math.abs(o.at-at)<(o.size+size)/2+.35))continue
      if(rooms.some(r=>rectPoints(r).some(p=>distance(p,mid)<size/2+.2)))continue
      if(m.brief.descriptions?.[i]?.text&&rooms.some(r=>['washroom','consult','ward'].includes(r.role)&&rectPoints(r).some((v,k,pts)=>segmentDistance(mid,v,pts[(k+1)%4])<.28)))continue
      f.openings.push({id:w.id+'-win'+j,type:'window',name:'Exterior window '+(j+1),wall:w.id,at,size})
    }
  }
}
// Intersect the arrival-to-counter sightline with the public face of reception.
function enquiryGlazing(m){
  const floor=m.floors[0],entry=entrancePoint(m),rooms=floor.items.filter(o=>o.type==='room')
  const reception=rooms.find(r=>r.role==='reception'),counter=floor.items.find(o=>o.room===reception?.id&&o.kind==='counter')
  if(!entry||!counter)return
  const target=center(counter),walls=wallList(m,0).filter(w=>w.owner===reception.id)
  for(const wall of walls){
    const axis=wall.p[0]===wall.q[0]?0:1,alongAxis=1-axis
    const t=(wall.p[axis]-entry[axis])/(target[axis]-entry[axis])
    if(!(t>0&&t<1))continue
    const hit=entry[alongAxis]+t*(target[alongAxis]-entry[alongAxis]),offset=hit-wall.p[alongAxis],length=distance(wall.p,wall.q)
    if(offset<.5||offset>length-.5)continue
    const size=Math.min(2.7,2*(offset-.15),2*(length-offset-.15))
    // Never open a view into another suite through its shared wall.
    const mid=along(wall.p,wall.q,offset)
    if(rooms.some(r=>r!==reception&&contains(rectPoints(r),mid)))continue
    const blocked=[...rooms.filter(r=>r!==reception),...m.stacks,...(m.core?[m.core]:[])]
    const steps=Math.ceil(distance(entry,mid)/.12)
    if(Array.from({length:steps},(_,j)=>along(entry,mid,j*distance(entry,mid)/steps)).some(p=>blocked.some(o=>contains(rectPoints(o),p))))continue
    floor.openings.push({id:reception.id+'-enquiry-window',type:'window',name:'Enquiry glazing',wall:wall.id,at:offset,size})
    if(openingError(m,0)){floor.openings.pop();continue}
    floor.programme.enquirySightline={from:entry,to:target,opening:floor.openings.at(-1).id}
    return
  }
}
function proposeStacks(m,source) {
  const poly=floorOutline(m,m.floors.length-1),b=bounds(poly),reserved=[pointBox(source,2.4),...(m.core?[m.core]:[])]
  if(m.core&&m.brief.target)reserved.push({x:m.core.x-.1,z:m.core.z-.1,w:m.core.w+.2,d:m.core.d+.2})
  const entry=openingsOnPlan(m,0).find(o=>o.entrance)
  if(entry){const band=bounds(entry.line);reserved.push({x:band.x-.5,z:band.z-.5,w:band.w+1,d:band.d+1})}
  const options=candidates(poly,.38,.38,reserved,r=>facadeDistance(poly,r))
  const anchors=rectPoints(b)
  for(const [i,p] of anchors.entries()){
    const r=options.filter(r=>!reserved.some(o=>overlaps(r,o,1))).sort((a,b)=>distance(center(a),p)-distance(center(b),p))[0]
    if(r) {const col={...r,id:'column-'+i,type:'column',name:'Column C'+(i+1),status:'Proposed'};m.stacks.push(col);reserved.push(col)}
  }
  for(const [i,col] of m.stacks.entries())col.grid=['A1','B1','B2','A2'][i]
  if((m.use==='Hospital'||m.brief.suggestedType==='Hospital')&&m.core){
    const clearance={x:m.core.x-.7,z:m.core.z-.7,w:m.core.w+1.4,d:m.core.d+1.4}
    const lift=candidates(poly,2.4,4.2,[...reserved,clearance],r=>distance(center(r),center(m.core)))[0]
    if(lift){
      const item={...lift,d:2.8,id:'lift',type:'lift',name:'Patient lift',status:'Proposed'}
      m.stacks.push(item);reserved.push(lift)
    }else m.issues.push({floor:null,message:'No aligned patient lift fits beside circulation. Review core and footprint.'})
  }
  const shaft=candidates(poly,.9,1.2,reserved,r=>facadeDistance(poly,r)+distance(center(r),source)*.1)[0]
  if(shaft){
    const riser={...shaft,id:'shaft',type:'shaft',name:'Service riser',status:'Proposed'}
    m.stacks.push(riser)
    const maintenance=m.use==='Hospital'?1.1:0
    const space=candidates(poly,1.45,1.2+maintenance,[...reserved,riser],r=>distance(center(r),center(riser)))[0]
    if(space)m.stacks.push({...space,d:1.2,maintenance,id:'plant',type:'equipment',floor:0,h:1.65,name:'AHU-01 · supply plant',status:'Proposed'})
  }
}
export function programmeCounts(m) {
  const placed={seats:0,consultations:0,bedrooms:0,workstations:0,meetings:0,students:0,shops:0}
  const roomsByRole={consult:'consultations',bedroom:'bedrooms',meeting:'meetings',retail:'shops'}
  for(const f of m.floors){
    const rooms=new Map(f.items.filter(o=>o.type==='room').map(o=>[o.id,o.role]))
    for(const r of rooms.values())if(roomsByRole[r])placed[roomsByRole[r]]++
    for(const o of f.items){
      if(rooms.get(o.room)==='waiting')placed.seats+=o.seats||0
      if(['work','manager'].includes(rooms.get(o.room)) && departmentList(f.brief).includes('Workplace') && o.kind==='desk')placed.workstations++
      if(rooms.get(o.room)==='training' && departmentList(f.brief).includes('Training'))placed.students+=o.seats||0
    }
  }
  return Object.entries(allocations).flatMap(([key,a])=>{
    const floors=m.brief.uses.flatMap((use,i)=>departmentList(use).some(u=>a.uses.includes(u))?[i]:[])
    if(!floors.length&&a.type!==m.use)return []
    const allocated=floors.reduce((sum,i)=>sum+(m.brief.floorNeeds?.[i]?.[key]||0),0)
    const requested=m.brief.buildingPlan&&key==='workstations'?m.brief.buildingPlan.totals.desks??placed.workstations:
      m.brief[key]==null&&!allocated?null:Math.max(allocated,m.brief[key]||0)
    return [{label:a.label.toLowerCase(),placed:placed[key],requested}]
  })
}
function variant(plot,brief,previous,concept,scale=1,upperAllowance=2.5,widePlate=false,refine) {
  const error=boundaryError(plot.points)
  if(error)throw Error(error)
  const b=bounds(plot.points)
  if(Math.max(b.w,b.d)>120)throw Error('The concept planner supports plots up to 120 m across. Check the units and boundary.')
  if(!Number.isFinite(brief.setback)||brief.setback<0) throw Error('Enter a setback of zero or more metres.')
  if(!['Road','Lane'].includes(plot.edges[plot.entrance]?.context))throw Error('Choose a road or lane side for the entrance.')
  const m=shell(structuredClone(plot),structuredClone(brief))
  if(refine)m.refine=refine
  const miss=message=>{m.issues.push({floor:null,message});return m}
  m.footprint=brief.target?.mode==='existing'?structuredClone(plot.points):siteEnvelope(plot,brief)
  if(!m.footprint.length)return miss('The setback leaves no single connected buildable footprint. Reduce the setback or revise the boundary. All requested spaces remain outstanding.')
  m.buildable=brief.target?.mode==='existing'?siteEnvelope(plot,brief):structuredClone(m.footprint)
  if(brief.target){
    const error=targetError({...brief.target,allowed:brief.target.mode==='existing'?plot.points:m.buildable});if(error)throw Error(error)
    if(brief.target.floors.length!==brief.uses.length)throw Error('Confirm a boundary for each floor.')
    m.concept=concept||'compact';m.footprint=structuredClone(brief.target.floors[0])
    m.floors.forEach((f,i)=>{
      const outline=brief.target.floors[i]
      if(i)f.outline=structuredClone(outline)
      if(brief.target.mode==='existing'&&(!m.buildable.length||!encloses(m.buildable,outline))){
        m.issues.push({floor:i,message:'Existing floor extends beyond the entered setback envelope. Verify existing-building permissions and applicable site rules.'})
      }
    })
  }else if(concept){m.concept=concept;m.footprint=outlineFor(m.buildable,plot,brief,concept,scale)}
  if(!brief.target&&previous&&previous.concept===concept&&previous.footprint.length&&JSON.stringify(previous.plot.points)===JSON.stringify(plot.points)&&previous.brief.setback===brief.setback&&previous.floors.length===brief.uses.length)m.footprint=structuredClone(previous.footprint)
  const entry=entranceWall(m.footprint,plot.points,plot.entrance)
  if(!entry || !concept&&entry.dist>brief.setback*3+.1)return miss('A 1.8 m entrance cannot fit on the selected frontage after setbacks. Choose another road edge. All requested spaces remain outstanding.')
  // Prefer the frontage position with the longest clear inward approach; ties favour its centre.
  const [a,b0]=pairs(m.footprint)[entry.index],span=distance(a,b0),sign=Math.sign(signedArea(m.footprint))
  const inward=[-(b0[1]-a[1])*sign/span,(b0[0]-a[0])*sign/span]
  let best=-Infinity
  const road=frontages(plot)[plot.entrance]
  const roadPoint=road.point((Math.max(road.s0,0)+Math.min(road.s1,road.span))/2)
  for(const at of [entry.at,projection(roadPoint,a,b0),span*.25,span*.75]){
    if(at<1.05||at>span-1.05)continue
    const p=along(a,b0,at);let clear=0
    const s=projection(p,plot.points[plot.entrance],plot.points[(plot.entrance+1)%plot.points.length])
    if(brief.guidedVersion&&(s<road.s0+.9||s>road.s1-.9))continue
    for(let d=.5;d<=5;d+=.5){if(!contains(m.footprint,[p[0]+d*inward[0],p[1]+d*inward[1]]))break;clear=d}
    if(clear>best){best=clear;entry.at=at}
  }
  if(best===-Infinity&&brief.guidedVersion)throw Error('Main entrance needs 1.8 m of road frontage. Adjust road endpoints.')
  m.floors[0].openings.push({id:'entrance',wall:'f0-outer-'+entry.index,at:entry.at,size:1.8,type:'door',name:'Main entrance',entrance:true,hinge:'Left'})
  for(const [key,allocation] of Object.entries(allocations)){
    const matching=brief.uses.flatMap((use,i)=>departmentList(use).some(u=>allocation.uses.includes(u))?[i]:[])
    if(!matching.length && brief.type===allocation.type && brief[key]>0){
      m.issues.push({floor:null,message:allocation.label+' requested: '+brief[key]+'. Assign a matching floor use ('+allocation.uses.join(' or ')+') or revise the quantity.'})
    }else if(matching.length && matching.every(i=>brief.floorNeeds?.[i]?.[key]!=null)){
      const sum=matching.reduce((n,i)=>n+brief.floorNeeds[i][key],0)
      if(sum<(brief[key]||0))m.issues.push({floor:null,message:allocation.label+': '+sum+' assigned across floors; '+(brief[key]-sum)+' still requested. Adjust the floor quantities or building total.'})
    }
  }
  const source=entrancePoint(m)
  if(!brief.target&&['park','courtyard'].includes(concept)&&m.floors.length===2&&brief.uses[1]==='Café'){
    const env=bounds(m.footprint),needed=programme(brief,1).reduce((a,r)=>a+r.w*r.d,0)*upperAllowance*scale+65
    const w=Math.min(env.w,Math.max(14,Math.ceil(widePlate?Math.sqrt(needed*1.55):needed/env.d))),d=Math.min(env.d,Math.max(14,Math.ceil(needed/w)))
    const plate=rectPoints({x:Math.max(env.x,Math.min(env.x+env.w-w,source[0]-w/2)),z:Math.max(env.z,Math.min(env.z+env.d-d,source[1]-d/2)),w,d})
    if(encloses(m.footprint,plate))m.floors[1].outline=plate
    if(previous?.concept===concept&&previous.floors[1]?.outline&&JSON.stringify(previous.footprint)===JSON.stringify(m.footprint))m.floors[1].outline=structuredClone(previous.floors[1].outline)
  }
  if(m.floors.length>1){
    m.core=stairCore(m,source)
    if(!m.core)m.issues.push({floor:null,message:'A connected 4 × 10 m stair with landings could not fit. Upper floors remain unplanned. Enlarge the footprint or use one floor.'})
  }
  const sharedFit=previous&&(m.floors.length===1||previous.core)&&m.floors.every((f,i)=>
    [...floorStacks(previous,i),...(previous.core?[previous.core]:[])].every(o=>encloses(floorOutline(m,i),rectPoints(o))))
  const retain=sharedFit&&previous.brief.buildingKind===brief.buildingKind&&(previous.concept===m.concept||brief.target)&&JSON.stringify(previous.footprint)===JSON.stringify(m.footprint)&&JSON.stringify({...previous.plot,edges:siteEdges(previous.plot)})===JSON.stringify({...m.plot,edges:siteEdges(m.plot)})&&previous.brief.setback===brief.setback&&previous.floors.length===m.floors.length&&!!previous.footprint.length
  if(retain){m.stacks=structuredClone(previous.stacks);m.core=structuredClone(previous.core);m.retainedFloors=[]}
  else proposeStacks(m,source)
  let pendingGroundWindows=false
  
  for(let i=0;i<m.floors.length;i++){
    const base=new WalkGrid(floorOutline(m,i));for(const [p,q] of pairs(floorOutline(m,i)))base.wall(p,q)
    const description=brief.descriptions?.[i]
    const old=previous?.floors[i],prior=previous?.brief.descriptions?.[i]
    const sameStrategy=previous?.concept===m.concept||!brief.guidedVersion&&(!old?.items.some(r=>['work','consult'].includes(r.role))||(!previous.brief.target&&brief.concept==null))
    const sameMachines=JSON.stringify((previous?.brief.machines||[]).filter(o=>o.floor===i))===JSON.stringify((brief.machines||[]).filter(o=>o.floor===i))
    const stableFloor=retain&&(previous.brief.planningVersion===brief.planningVersion||old.manualEdits)&&JSON.stringify(brief.proposal)===JSON.stringify(previous.brief.proposal)&&sameMachines&&JSON.stringify(floorOutline(m,i))===JSON.stringify(floorOutline(previous,i))&&sameStrategy
    if(stableFloor&&(!(description?.text||description?.structured)||JSON.stringify({...description,prepared:null,fieldStates:null})===JSON.stringify({...prior,prepared:null,fieldStates:null}))){
      m.floors[i]=structuredClone(old);m.retainedFloors.push(i)
      m.issues.push(...previous.issues.filter(o=>o.floor===i));continue
    }
    const sameUserInputs=prior&&description&&prior.text===description.text&&
      JSON.stringify(description.corrections||{})===JSON.stringify(prior.corrections||{})&&
      JSON.stringify(description.policies||{})===JSON.stringify(prior.policies||{})
    if(stableFloor&&sameUserInputs&&description.meetingRevision!==prior.meetingRevision){
      const f=m.floors[i]=structuredClone(old)
      for(const o of f.items.filter(o=>o.kind==='table'&&f.items.some(r=>r.id===o.room&&r.role==='meeting'))){
        if(f.manualEdits?.items?.[o.id])continue
        const x=o.x+o.w/2,z=o.z+o.d/2;o.shape=o.shape==='round'?'rectangle':'round';o.w=o.shape==='round'?1.25:1.9;o.d=o.shape==='round'?1.25:1;o.x=x-o.w/2;o.z=z-o.d/2
        o.designDecision='Cedar · delegated revision '+description.meetingRevision+' · '+o.shape
      }
      f.requirements=effective(description)
      validateGeometry(m,i)
      continue
    }
    if(i && !m.core)continue
    const required=programme(brief,i).map((r,slot)=>({...r,slot}))
    if(description?.text||description?.structured)m.floors[i].programme=spatialProgramme(description,required)
    if(m.use==='Hospital'){
      const original=structuredClone(m.floors[i]),prior=m.issues.slice(),options=[]
      for(const [weight,patientFirst] of [[.18,false],[1.6,false],...(i?[[.18,true],[1.6,true]]:[])]){
        m.floors[i]=structuredClone(original);m.issues=prior.slice()
        placeFloor(m,i,base,required,weight,patientFirst)
        const routes=[],lift=m.stacks.find(o=>o.type==='lift'),origin=i&&lift?[lift.x+lift.w/2,lift.z+lift.d+.75]:undefined
        const flags=assess(m,i,routes,origin)
        if(origin)flags.push(...assess(m,i))
        const clinical=new Set(m.floors[i].items.filter(o=>o.role==='treatment').map(o=>o.id))
        const travel=routes.reduce((n,r)=>n+(clinical.has(r.room)?3:1)*r.points.slice(1).reduce((n,p,j)=>n+distance(p,r.points[j]),0),0)
        options.push({floor:m.floors[i],issues:m.issues,score:1e5*(m.issues.length-prior.length+flags.length)+travel})
      }
      const best=options.sort((a,b)=>a.score-b.score)[0]
      m.floors[i]=best.floor;m.issues=best.issues
    }else if(brief.guidedVersion&&required.some(r=>r.role==='bedroom')){
      const initial=structuredClone(m.floors[i]),prior=m.issues.slice(),variants=[]
      const orders=[['living','kitchen','bedroom','washroom','storage','dining'],['bedroom','kitchen','living','washroom','storage','dining'],['bedroom','living','kitchen','dining','washroom','storage'],['living','bedroom','dining','kitchen','storage','washroom'],['dining','kitchen','living','bedroom','washroom','storage']]
      if(concept==='neighbourhood')orders.reverse()
      for(const order of orders){
        m.floors[i]=structuredClone(initial);m.issues=prior.slice()
        placeFloor(m,i,base,required,.18,false,order)
        const faults=assess(m,i)
        const score=(m.issues.length-prior.length)*10+faults.length
        variants.push({score,floor:m.floors[i],issues:m.issues})
        if(!score)break
      }
      const best=variants.sort((a,b)=>a.score-b.score)[0]
      m.floors[i]=best.floor;m.issues=best.issues
    }else if(brief.target&&brief.guidedVersion){
      // Reorder placement without changing the dimensions advertised to the
      // model. In particular a training reception must keep its waiting seats.
      const initial=structuredClone(m.floors[i]),prior=m.issues.slice()
      const byArea=(a,b)=>b.w*b.d-a.w*a.d
      const largest=required.slice().sort(byArea)
      const orders=[required,largest,required.slice().sort((a,b)=>Number(b.role==='classroom')-Number(a.role==='classroom'))]
      const attempts=orders.filter((order,i)=>!orders.slice(0,i).some(prior=>order.every((r,j)=>r===prior[j]))).map(order=>({order}))
      const strategies=[{},{perimeter:true}]
      // Use a finer lattice and try doors facing a common aisle only when
      // ordinary packing failed. Bound the search on large programmes.
      if(required.length<=12&&required.some(r=>r.role==='classroom')){
        strategies.push({perimeter:true,fine:true},{perimeter:true,fine:true,aisleDoors:true})
      }
      for(const strategy of strategies)for(const reverse of [false,true]){
        attempts.push({order:largest,packing:{...strategy,reverse}})
      }
      // The entrance reservation can also serve a centrally placed reception.
      // Try the service rooms at the perimeter before committing that lobby.
      if(strategies.some(s=>s.aisleDoors)&&largest.some(r=>r.role==='reception')){
        const lobbyLast=largest.slice().sort((a,b)=>Number(a.role==='reception')-Number(b.role==='reception'))
        for(const reverse of [false,true])attempts.push({order:lobbyLast,packing:{perimeter:true,fine:true,aisleDoors:true,reverse}})
      }
      let best,firstFault,tried=0
      for(const {order,packing} of attempts){
        tried++
        const floor=m.floors[i]=structuredClone(initial)
        m.issues=prior.slice()
        placeFloor(m,i,base,order,.18,false,null,packing)
        const missed=m.issues.length-prior.length
        if(best&&missed>best.missed)continue
        const doors=checkDoors(m,i,!old?.manualEdits)
        const faults=doors.length+assess(m,i).length
        if(!best)firstFault=missed?'placement':doors.length?'door':'access'
        if(!best||missed<best.missed||faults<best.faults)best={floor,issues:m.issues,missed,faults}
        if(!missed&&!faults)break
      }
      m.floors[i]=best.floor;m.issues=best.issues
      if(tried>1&&!best.missed&&!best.faults)best.floor.fitRepair={level:i,reason:firstFault,attempts:tried}
    }else if(description?.text&&required.some(r=>r.role==='classroom')){
      const initial=structuredClone(m.floors[i]),issueCount=m.issues.length
      placeFloor(m,i,base,required)
      if(m.issues.length>issueCount){
        const first=m.floors[i],missing=m.issues.splice(issueCount),priority=r=>['classroom','cafe','work'].includes(r.role)?0:r.role==='storage'?2:1
        const compact=required.map(r=>r.role==='reception'&&r.fixtures.some(o=>o.optional)?{...r,w:5,d:4,fixtures:r.fixtures.filter(o=>!o.optional)}:r).sort((a,b)=>priority(a)-priority(b))
        m.floors[i]=initial;placeFloor(m,i,base,compact)
        const seats=f=>f.items.filter(o=>o.role==='classroom').reduce((n,r)=>n+f.items.filter(o=>o.room===r.id&&o.kind==='chair').length,0)
        if(seats(first)>seats(initial)||seats(first)===seats(initial)&&missing.length<=m.issues.length-issueCount){m.floors[i]=first;m.issues.splice(issueCount,Infinity,...missing)}
      }
    }else if(concept&&required.some(r=>r.role==='work')){
      const initial=structuredClone(m.floors[i]),prior=m.issues.slice()
      placeFloor(m,i,base,required)
      if(m.issues.length>prior.length){
        const first=m.floors[i],missing=m.issues.slice()
        m.floors[i]=initial;m.issues=prior.slice()
        placeFloor(m,i,base,required.slice().sort((a,b)=>b.w*b.d-a.w*a.d))
        if(m.issues.length>missing.length){m.floors[i]=first;m.issues=missing}
      }
    }else placeFloor(m,i,base,required)
    if(description?.text||description?.structured){
      const f=m.floors[i]
      f.requirements=effective(description)
      const preference=i?fieldValue(description,'access')||'suggest':'ground'
      f.access={preference,public:preference==='suggest'?'unconfirmed':preference,source:preference==='suggest'?'unknown':i?f.requirements.access.source:'entrance',staff:'Within tenant suite',services:'Shared riser'}
      f.decisions=f.programme.journeys.map(j=>j.reason)
      for(const r of required.filter(r=>r.assumption))f.decisions.push(r.name+' · Cedar suggestion for spare capacity. Edit or remove in Plan.')
      if(fieldValue(description,'managers')&&!fieldValue(description,'cabins'))f.decisions.push('Manager desks are included in the total. Separate cabins are an optional alternative.')
      for(const a of description.programme||[])if(a.basis!=='optional'&&!required.some(r=>r.activities?.includes(a.activity)||r.name===a.activity))m.issues.push({floor:i,message:'Activity requires design review: '+a.activity})
      if(required.some(r=>r.role==='classroom'))f.decisions.push('Teaching faces the display wall. Proposed class sizes: '+classSplit(description).join(' + ')+'.')
      if(f.access.public==='independent')f.decisions.push('The shared stair has a public approach outside the downstairs suite.')

    }
    // A required independent entrance has priority over new automatic glazing.
    // Saved openings must already be present when we check a candidate door.
    if(i===0&&brief.guidedVersion&&!old?.manualEdits?.openings&&
       brief.descriptions.slice(1).some(d=>['independent','controlled'].includes(fieldValue(d,'access')))){
      pendingGroundWindows=true
    }else addWindows(m,i)
    if(i===0&&description?.text)enquiryGlazing(m)
    for(const r of m.floors[i].items.filter(o=>o.type==='room'))r.zone={id:r.id+'-zone',floor:m.floors[i].id,use:r.role,hours:fieldValue(description,'hours')||null,tenant:m.floors[i].brief,status:'Proposed'}
  }
  if(previous)for(const [i,f] of m.floors.entries())if(previous.floors[i]?.brief===f.brief&&!f.manualEdits&&!m.retainedFloors?.includes(i))restoreEdits(m,i,previous.floors[i])
  delete m.refine
  const envelope=bounds(m.footprint)
  // Reserve interior grid intersections only where the same footprint is clear on every floor.
  const occupied=[...m.stacks,...(m.core?[m.core]:[]),...m.floors.flatMap(f=>f.items.filter(o=>o.type==='room'))]
  m.structureReview=retain?structuredClone(previous.structureReview||[]):[]
  const bay=brief.guidedVersion?Math.max(3,Number(brief.technical?.['Planning bay target (m)'])||10):10
  for(let row=1;!retain&&row<Math.ceil(envelope.d/bay);row++)for(let col=1;col<Math.ceil(envelope.w/bay);col++){
    const r={x:envelope.x+col*bay,z:envelope.z+row*bay,w:.38,d:.38},grid='G'+col+'-'+row
    if(!m.floors.every((f,i)=>encloses(floorOutline(m,i),rectPoints(r))))continue
    const clash=occupied.find(o=>overlaps(r,o,.95))
    if(clash||distance(center(r),source)<2){
      m.structureReview.push({grid,x:r.x,z:r.z,status:'Unresolved',message:grid+' needs an alternative support position near '+(clash?.name||'the entrance')+'.'})
      continue
    }
    const item={...r,id:'column-'+grid,grid,name:'Column '+grid,type:'column',status:'Proposed'};m.stacks.push(item)
  }
  if(brief.guidedVersion&&!retain){
    const locked=previous?.stacks?.filter(o=>o.type==='column'&&(o.manual||o.locked))||[]
    for(const c of locked){
      if(m.floors.some((_,i)=>i>=(c.start??0)&&i<=(c.end??Infinity)&&!encloses(floorOutline(m,i),rectPoints(c))))throw Error('Locked support '+c.grid+' is outside the new boundary. Prior design retained.')
      m.stacks=m.stacks.filter(o=>o.id!==c.id)
      m.stacks.push(structuredClone(c))
    }
    proposeWallSupports(m)
  }
  if(brief.guidedVersion)proposeTenantEntry(m)
  if(pendingGroundWindows)addWindows(m,0)
  addCourtyard(m)
  storeSystems(m,retain||brief.guidedVersion?previous:undefined)
  if(concept)for(const [i,f] of m.floors.entries())checkActivities(m,i)
  return m
}

export function generate(plot,brief,previous=null,seedOnly=false){
  const described=brief.descriptions?.slice(0,brief.uses.length).some(f=>f.text||f.structured)
  if(!described)return variant(plot,brief,previous)
  const workplace=brief.uses.some(u=>/workplace|software house|office/i.test(u))
  function evaluate(key,scale,upperAllowance,widePlate,refine){
    const model=variant(plot,brief,previous,key,scale,upperAllowance,widePlate,refine)
    const flags=[...model.issues.map(x=>x.message),...(model.ruleAudit?.decisions||[]).filter(d=>d.status==='Failed').map(d=>d.id+' · '+d.element+' · '+d.reason)]
    for(const [i,f] of model.floors.entries()){
      const wanted=programme(brief,i),actual=f.items.filter(r=>r.type==='room')
      for(const r of wanted)if(!actual.some(o=>o.name===r.name))flags.push('Unplaced activity: '+r.name)
      const expected=wanted.flatMap(r=>r.fixtures)
      for(const kind of ['chair','desk','bed','sofa'])if(expected.filter(o=>o.kind===kind).length>f.items.filter(o=>o.kind===kind).length)flags.push('Insufficient '+kind+' positions.')
      const limit=fieldValue(brief.descriptions[i],'enclosed')
      if(limit&&actual.filter(r=>!r.open).length!==Number(limit))flags.push('Enclosed room count does not meet '+limit)
      for(const s of f.doorIssues||[])flags.push(s.message)
      for(const s of f.accessIssues||[])flags.push(s.message)
      for(const beam of f.beams||[])if(beam.conflict)flags.push('Beam '+beam.from+' to '+beam.to+' intersects '+beam.conflict+'.')
      for(const path of [...(f.hvac?.routes||[]),...(f.hvac?.returnAir?.routes||[]),...(f.hvac?.extract?.routes||[])])flags.push(...path.issues)
      if(f.access?.issue)flags.push(f.access.issue)
      flags.push(...(f.activityChecks?.flags||[]))
    }
    if(key==='courtyard'&&!model.courtyard)flags.push('No connected outdoor seating court fits.')
    const floors=model.floors.map((f,i)=>floorAreas(model,i))
    const travel=model.floors.reduce((sum,f)=>sum+(f.circulation||[]).reduce((n,r)=>n+r.points.slice(1).reduce((s,p,k)=>s+distance(r.points[k],p),0),0),0)
    let adjacency=0,daylight=0,privacy=0,proportions=0
    for(const [i,f] of model.floors.entries()){
      const rooms=f.items.filter(r=>r.type==='room')
      for(const r of rooms){
        const target=f.programme?.journeys.find(j=>j.use===r.tenant)?.near[r.role]
        const other=rooms.find(o=>o.role===target)
        if(other)adjacency+=distance(center(r),center(other))
        proportions+=Math.max(0,Math.max(r.w/r.d,r.d/r.w)-2.5)
        if(['work','lounge','cafe','consult','waiting'].includes(r.role))daylight+=facadeDistance(floorOutline(model,i),r)
        const publicRoom=rooms.find(o=>o.role==='reception')
        if(publicRoom&&['manager','consult'].includes(r.role))privacy+=Math.max(0,7-distance(center(r),center(publicRoom)))
      }
    }
    const residualPockets=floors.reduce((sum,a)=>sum+Math.max(0,a.unassigned-(a.largestUnassigned??a.unassigned)),0)
    const vacancies=brief.planningVersion>=3?floors.reduce((s,a)=>s+.65*a.largestUnassigned+Math.max(0,a.circulation-.22*a.enclosed)*2+(.1*(a.blankInterior||0)),0):0
    const score=vacancies+proportions+residualPockets*.025+travel*.2+floors.reduce((s,a)=>s+a.unassigned,0)*.13+adjacency*.25+daylight*.7+privacy
    const measures=model.floors.map(f=>({desks:f.items.filter(o=>o.kind==='desk').length,seats:f.items.filter(o=>o.kind==='chair').length,enclosedRooms:f.items.filter(o=>o.type==='room'&&!o.open).length,routes:f.activityChecks?.routes.map(r=>r.name)||[]}))
    model.floors.forEach((f,i)=>{
      measures[i].waitingSeats=f.items.filter(o=>f.items.some(r=>r.id===o.room&&r.role==='waiting')).reduce((n,o)=>n+(o.seats||0),0)
      measures[i].reachableDestinations=new Set(f.circulation?.map(r=>r.room)).size
    })
    const blockers=brief.target?layoutFindings(model).length+model.issues.length:0
    return {model,key,measures,name:!workplace&&!clinical&&brief.guidedVersion?(/caf[eé]/i.test(brief.uses.join(' '))?(key==='arrival'?'Counter first':'Dining first'):(key==='arrival'?'Entrance courtyard':'Perimeter rooms')):conceptNames[key],feasible:!flags.length,flags,blockers,score,travel,adjacency,daylight,privacy,proportions,residualPockets,floors}
  }
  const clinical=brief.target&&brief.uses.some(u=>/OPD|Clinic|Consultation/i.test(u))
  const keys=clinical?['clinicalArrival','clinicalSpine']:workplace?(brief.target?['arrival','neighbourhood']:['park','courtyard']):brief.guidedVersion?['arrival','neighbourhood']:['compact']
  const candidates=keys.map(key=>{
    if(brief.target){
      const first=evaluate(key,1,2.5,false)
      if(brief.planningVersion<3||!brief.planningVersion||brief.proposal||!first.model.footprint.length)return first
      const focus=first.floors.map((a,i)=>a.largestUnassigned>.18*a.enclosed&&!first.model.retainedFloors?.includes(i)?floorAreas(first.model,i,true).labelPoint:null)
      if(!focus.some(Boolean))return first
      const second=evaluate(key,1,2.5,false,focus)
      if(second.blockers!==first.blockers)return second.blockers<first.blockers?second:first
      return second.flags.length<first.flags.length||second.flags.length===first.flags.length&&second.score<first.score?second:first
    }
    let best
    const steppedCafe=workplace&&brief.uses.length===2&&brief.uses[1]==='Café'&&!previous
    for(const scale of [1,1.12,1.27,1.45,1.6]){
      for(const [allowance,wide] of steppedCafe?[[1.25,true],[1.25,false],[1.65,true],[1.65,false],[2.05,true],[2.05,false],[2.5,false]]:[[2.5,false]]){
        const option=evaluate(key,scale,allowance,wide)
        if(!best||option.flags.length<best.flags.length||option.flags.length===best.flags.length&&option.score<best.score)best=option
      }
      if(best.feasible||previous?.concept===key)break
    }
    return best
  })
  if(seedOnly){
    return candidates.map(({key,model,flags})=>({
      optionId:key,issues:flags.length,
      conflicts:layoutFindings(model),adjustments:model.floors.flatMap(f=>f.fitRepair?[f.fitRepair]:[]),
      core:[model.core,...model.stacks.filter(o=>['lift','shaft'].includes(o.type))].filter(Boolean).map(({id,x,z,w,d})=>({id,x,z,w,d})),
      zones:model.floors.flatMap((f,i)=>f.items.filter(r=>r.type==='room').map(r=>({
        id:r.requirement??i+'-'+r.id.split('-r').at(-1),x:r.x,z:r.z,side:r.accessSide||f.openings.find(o=>o.id===r.id+'-door')?.wall.split('-').at(-1)
      })))
    }))
  }
  candidates.sort((a,b)=>a.blockers-b.blockers||Number(b.feasible)-Number(a.feasible)||a.flags.length-b.flags.length||
    Number(b.key===brief.concept)-Number(a.key===brief.concept)||a.score-b.score)
  const retained=!brief.proposal&&previous&&previous.brief.concept===brief.concept&&candidates.find(c=>c.key===previous.concept&&c.model.retainedFloors?.length)
  const requested=brief.target&&candidates.find(c=>c.key===brief.concept&&c.blockers===candidates[0].blockers&&(c.feasible||!candidates.some(o=>o.feasible)))
  const preference=brief.descriptions?.find(d=>d.intent)?.intent?.preferred
  const preferred=clinical?({arrival:'clinicalArrival',neighbourhood:'clinicalSpine'}[preference]):preference
  const endorsed=candidates.find(c=>c.key===preferred&&c.feasible)
  const chosen=(requested||retained||endorsed||candidates[0]).model
  if(chosen.brief.designTrace&&brief.proposal){
    const plan=brief.proposal.options?.find(p=>p.optionId===chosen.concept)
    chosen.brief.designTrace={...chosen.brief.designTrace,modelReservations:plan?.routes,coordination:'Storeys share one stair and lift layout. Screened support, supply and pedestrian paths are computed locally.',selected:chosen.concept,requested:brief.proposal.optionId,
      placement:(brief.proposal.options?.find(o=>o.optionId===chosen.concept)||brief.proposal).zones.map(z=>{
        const [level,index]=z.id.split('-').map(Number)
        const floor=chosen.floors[level],room=floor.items.find(r=>r.id===floor.id+'-r'+index)
        const intent=bounds(z.polygon)
        return {id:z.id,intent:[intent.x,intent.z],actual:room?[room.x,room.z]:null,usedAsPreference:!!brief.proposal.options||chosen.concept===brief.proposal.optionId,arrangement:room?.designIntent?.arrangement,proposedDoor:z.door,proposedWindow:z.window,door:floor.openings.find(o=>o.id===room?.id+'-door'),repair:!room?'Unplaced':distance([intent.x,intent.z],[room.x,room.z])>.01?'Relocated for fit, access or locks':'Position retained'}
      })}
  }
  chosen.concepts=candidates.map(({model,...summary})=>({...summary,structure:{lines:model.stacks.filter(o=>o.type==='column').length,maxSpanM:Math.max(0,...model.floors.flatMap(f=>(f.beams||[]).map(b=>b.span))),conflicts:model.structureReview?.length,loadPath:model.supportOptions}}))
  return chosen
}
