import {contains,rectPoints,distance,segmentDistance} from './geometry.js'
import {openingsOnPlan} from './design.js'

// Steady-state design point, SI. All conductances and internal gains are inputs,
// not inferred code rates. No diversity, thermal storage or equipment selection.
export function heatBalance(v){
  const inputs=['shellWK','summerC','winterC','coolC','heatC','solarW','lightingW','equipmentW','peopleSensibleW','peopleLatentW','outsideLs','infiltrationLs','humidityDelta','exhaustLs']
  const missing=inputs.filter(k=>!Number.isFinite(v[k])||(!k.endsWith('C')&&k!=='humidityDelta'&&v[k]<0))
  if(missing.length)return {missing,status:'Missing evidence'}
  const mass=1.2*(v.outsideLs+v.infiltrationLs)/1000
  const ua=v.shellWK+mass*1006
  const gains=v.solarW+v.lightingW+v.equipmentW+v.peopleSensibleW
  return {status:'Estimated',heatingW:Math.max(0,ua*(v.heatC-v.winterC)),sensibleW:Math.max(0,ua*(v.summerC-v.coolC)+gains),
    latentW:Math.max(0,mass*2501000*v.humidityDelta+v.peopleLatentW),outsideLs:v.outsideLs,exhaustLs:v.exhaustLs}
}
export function climateReview(m,i,air){
  const f=m.floors[i],t=m.brief.technical||{},system=t.HVAC||'Cedar suggest'
  const issues=[...(air.ceilingCheck?.issues||[])]
  const openings=openingsOnPlan(m,i).filter(o=>o.type==='window'&&o.wallObject.exterior)
  const zones=f.items.filter(r=>r.type==='room').map(r=>{
    const supply=air.routes.find(o=>o.room===r.id)
    const windows=openings.filter(o=>o.line.some(p=>rectPoints(r).some((a,j,pts)=>segmentDistance(p,a,pts[(j+1)%4])<.2)))
    const exposed=windows.map(o=>({id:o.id,width:o.size,bearing:(Math.atan2(o.wallObject.q[1]-o.wallObject.p[1],o.wallObject.q[0]-o.wallObject.p[0])*180/Math.PI-m.plot.north+360)%360}))
    const intake=air.intake,oa=intake?.routes.find(o=>o.room===r.id)
    const feed=intake?.links.find(l=>l.id===oa?.chain?.[0])
    const fresh=!!(feed&&feed.from==='OA'&&feed.to===supply?.source&&feed.points?.length&&!feed.clashes.length&&intake.nodes.some(n=>n.id===feed.from&&distance(n.point,feed.points[0])<.01)&&intake.nodes.some(n=>n.id===feed.to&&distance(n.point,feed.points.at(-1))<.01))
    if(!fresh)issues.push(r.id+' · missing outside air path')
    if(['prep','washup','washroom','treatment','diagnostics','ward'].includes(r.role)&&!air.extract?.routes.some(o=>o.room===r.id&&o.connected))issues.push(r.id+' · separate exhaust required for review')
    const sources=[supply,air.returnAir?.routes.find(o=>o.room===r.id),air.extract?.routes.find(o=>o.room===r.id)].filter(Boolean)
    if(!supply?.connected)issues.push(r.name+' · unserved supply terminal')
    for(const graph of [air.pipe,air.drain]){
      const run=graph?.routes.find(o=>o.room===r.id)
      if(run)issues.push(...run.issues.map(s=>r.name+' · '+graph.purpose+' · '+s))
    }
    if(system==='Natural ventilation'&&!windows.length)issues.push(r.name+' · no exterior window for direct ventilation.')
    for(const route of sources){
      issues.push(...route.issues)
      const at=route.target||route.points?.[0]
      if(at&&f.items.some(o=>o.type==='furniture'&&o.h>=2.8&&contains(rectPoints(o),at)))issues.push(r.name+' · blocked grille')
    }
    const room=m.brief.levels?.[i]?.areas.find(a=>a.id===r.department)
    const schedule=room?.corrections.hours?.value||room?.fields.hours?.value||r.zone?.hours||'Unknown'
    const separate=f.access?.public==='independent'||f.access?.public==='controlled'
    return {id:r.id,name:r.name,tenant:r.tenant||f.brief,schedule,control:separate?'Independent tenant control':'Local zone',exposed,
      fresh,connected:!!supply?.connected&&sources.every(s=>s.connected),
      balance:!t.City||!t['Weather source']||!t['Envelope and shading']||!t['Ventilation design source']||schedule==='Unknown'||!Number.isFinite(m.brief.floorPeople?.[i])?
        {status:'Missing evidence',missing:['City, design weather, envelope and shading, ventilation basis, schedule and occupancy']}:
        heatBalance(f.climateInputs?.[r.id]||{}),
      outsideAir:'Rate and intake separation unverified',specialist:['consult','ward','diagnostics','treatment','emergency','prep'].includes(r.role)}
  })
  if(zones.some(z=>z.specialist))issues.push('Separate specialist exhaust, pressure control and filtration need review.')
  if(air.pipe){
    issues.push('Split units recirculate air. Mechanical outside air is a separate proposal. Verify intake and exhaust rates.')
    issues.push('Verify outdoor unit anchors, clearances, operating mass, refrigerant limits, drain slope and final discharge.')
  }
  if(system==='Natural ventilation')issues.push('Verify operable window area, cross-flow and wind exposure before omitting mechanical supply.')
  if(!air.intake?.links.length||air.intake.links.some(l=>l.clashes.length))issues.push('Outdoor intake route unresolved.')
  if(!t.City||!t['Weather source'])issues.push('City and design weather evidence required.')
  if(!t['Envelope and shading'])issues.push('Envelope conductance, glazing and shading evidence missing.')
  if(f.access?.public==='independent')issues.push('Confirm separate tenant plant and isolation of returns.')
  const plant=m.stacks.find(o=>o.id==='plant'),point=plant&&[plant.x+plant.w/2,plant.z+plant.d/2]
  const record=m.brief.loads?.find(o=>o.type==='HVAC plant')
  if(record&&(!point||record.level!==m.floors[0].name||![record.x,record.z].every(Number.isFinite)||distance(point,[record.x,record.z])>.01))issues.push('plant · align AHU location with the structural load in Site.')
  if(!plant?.maintenance)issues.push('plant · reserve maintenance access and verify required clearance.')
  const checks=[
    ['Sizing',zones.length&&!zones.some(o=>o.balance.missing)?'Estimated design point':'Missing inputs','Add design weather, schedules and zone loads'],
    ['Ventilation',zones.length&&zones.every(o=>o.fresh)?'Intake proposed · rates pending':'Missing outdoor air','Check intake, exhaust separation and L/s'],
    ['Connectivity',zones.every(o=>o.connected)&&zones.length?'Supply connected':'Disconnected','Review highlighted terminal, riser and AHU'],
    ['Maintenance',plant?.maintenance?'Access reserved · verify':'Unknown','Check plant service bay and manufacturer clearances'],
    ['Clashes',issues.some(s=>/crosses|clash|blocked|align AHU/i.test(s))?'Conflict':'No modelled clash','Coordinate grille, branch, structure and ceiling']
  ]
  return {checks,unit:plant?{id:plant.id,point,level:0}:null,system,routeBasis:air.system,zones,issues:[...new Set(issues)],sizing:zones.some(z=>z.balance.missing)?'Missing evidence':'Estimated · design points only'}
}
