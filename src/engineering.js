import {attendance,resolvedAreas} from './brief-text.js'
import {checkCase} from './case-checks.js'
import {projectFrame} from './frame.js'
import {checkDoors} from "./sweeps.js"
import {assess} from './navigation.js'
import {floorStacks,floorName,wallPieces,openingsOnPlan} from './design.js'
import {along,projection,bounds,contains,distance,encloses,floorAreas,floorOutline,overlaps,rectPoints,segmentDistance} from './geometry.js'
import {ruleVersion,occupancy as inferOccupancy} from './pakistan.js'

// Simply supported Euler-Bernoulli line element, constant EI, static vertical loads.
// Units kN, m, kN/m, kN m². No restraint, redistribution or capacity is inferred.
export function beamCase(span,udl,points=[],EI=null){
  if(!(span>0)||!Number.isFinite(span)||!Number.isFinite(udl)||udl<0||
     points.some(p=>!Number.isFinite(p.x)||p.x<0||p.x>span||!Number.isFinite(p.kN)||p.kN<0))throw Error('Invalid beam load or span')
  const total=udl*span+points.reduce((n,p)=>n+p.kN,0)
  const moment=udl*span**2/2+points.reduce((n,p)=>n+p.kN*p.x,0)
  const right=moment/span,left=total-right
  const breaks=[0,...points.map(p=>p.x),span].sort((a,b)=>a-b)
  const section=x=>left*x-udl*x*x/2-points.reduce((n,p)=>n+p.kN*Math.max(0,x-p.x),0)
  const positions=[...breaks]
  if(udl)for(const [j,start] of breaks.slice(0,-1).entries()){
    const shearRoot=(left-points.filter(p=>p.x<=start).reduce((n,p)=>n+p.kN,0))/udl
    if(shearRoot>start&&shearRoot<breaks[j+1])positions.push(shearRoot)
  }
  let midspanM=null
  if(Number.isFinite(EI)&&EI>0){
    midspanM=5*udl*span**4/(384*EI)
    for(const p of points){
      const a=Math.min(p.x,span-p.x)
      midspanM+=p.kN*a*(.75*span**2-a*a)/(12*EI)
    }
  }
  return {solver:'Cedar simple beam 1.0',leftKN:left,rightKN:right,totalKN:total,
    peakKNm:Math.max(...positions.map(section)),midspanM,forceResidualKN:left+right-total,momentResidualKNm:right*span-moment}
}
export function wallFit(o,walls){
  const p=[o.x+o.w/2,o.z+o.d/2]
  let best=null
  for(const wall of walls.filter(w=>w.kind==='solid')){
    const len=distance(wall.p,wall.q)
    if(len<.001)continue
    const half=(Math.abs(wall.p[1]-wall.q[1])*o.w+Math.abs(wall.p[0]-wall.q[0])*o.d)/(2*len)
    const offset=segmentDistance(p,wall.p,wall.q),thickness=wall.thickness??.15
    if(offset>half+thickness/2+.001)continue
    const projectionM=Math.max(0,offset+half-thickness/2)
    if(!best||projectionM<best.projectionM)best={projectionM,thickness,fit:projectionM<.001?'Fully concealed':'Partly projecting'}
  }
  return best||{fit:'Freestanding',projectionM:null}
}
// Schedule entries use the top-left plan origin, the same section datum as
// f.supports. A document reference records provenance, never authenticates it.
export function supportTrace(m,id){
  const column=m.stacks.find(o=>o.id===id&&o.type==='column')
  const levels=m.floors.map((f,i)=>{
    const s=f.supports?.find(o=>o.column===id),below=m.floors[i-1]?.supports?.find(o=>o.column===id)
    const offset=s&&below?Math.hypot(s.x-below.x,s.z-below.z):null
    const transfers=(f.beams||[]).filter(o=>o.from===id||o.to===id).map(o=>o.from+' → '+o.to)
    const issue=!s?'Missing segment':!column||!encloses(floorOutline(m,i),rectPoints({...column,...s}))?'Outside floor':
      i&&!below?'No support below':offset>.01?'Offset · transfer needed':!transfers.length?'No framing link':null
    return {level:i,segment:s?.id,offset,issue,transfers}
  })
  const roof=levels.at(-1)
  return {id,levels,roof:roof?.segment&&m.floors.at(-1).roofLinks?.includes(id)?'Proposed roof connection':'Missing roof link',
    base:levels[0]?.segment?'Footing design and connection pending':'Missing base segment'}
}

export function checkSchedule(m,s){
  const issues=[],seen=new Set(),counts=new Map()
  if(s?.origin!=='plot'||!['m','ft'].includes(s.units)||!Array.isArray(s.rows)||!s.rows.length)return ['Supply origin plot, units (m or ft) and schedule rows.']
  if(s.axes!=='x-east,z-south'||s.forceUnits!=='kN'||s.scope!=='axial'||!s.reference?.trim?.())issues.push('Document axes x-east,z-south, forceUnits kN, scope axial and reference.')
  if(s.revision!==m.analysis?.revision||s.designId!==m.analysis?.designId||!s.designId)issues.push('Outdated or missing design revision')
  if(!s.case||s.case!==m.analysis?.frame?.caseId&&s.case!==m.brief.technical?.['Combination ID'])issues.push('No matching documented case')
  for(const r of s.rows){
    if(!r||typeof r!=='object'){issues.push('Invalid row');continue}
    const key=[r.id,r.level,r.case].join('/'),scale=s.units==='ft'?.3048:1
    if(!r.case||r.case!==s.case)issues.push(key+' · missing or unmatched load case')
    if(!r.id||seen.has(key))issues.push(key+' · missing or duplicate ID')
    seen.add(key)
    counts.set(r.level,(counts.get(r.level)||0)+1)
    const f=m.floors[r.level],line=f?.supports?.find(o=>o.id===r.id),col=m.stacks.find(o=>o.id===line?.column)
    if(!Number.isInteger(r.level)||!f||![r.x,r.z,r.w,r.d].every(Number.isFinite)||r.w<=0||r.d<=0||
      !encloses(floorOutline(m,r.level),rectPoints({x:r.x*scale,z:r.z*scale,w:r.w*scale,d:r.d*scale})))issues.push(key+' · outside or invalid location')
    if(!line||!col||Math.hypot(line.x-r.x*scale,line.z-r.z*scale,col.w-r.w*scale,col.d-r.d*scale)>.001)issues.push(key+' · unmatched segment ID or geometry')
    if(![r.demandKN,r.capacityKN].every(v=>Number.isFinite(v)&&v>=0)||r.capacityKN===0)issues.push(key+' · missing demand or capacity in kN')
    else if(r.demandKN>r.capacityKN)issues.push(key+' · demand exceeds reported capacity')
    for(const result of checkCase(r).slice(1))if(result.status==='Needs attention')issues.push(key+' · '+result.name+' · over limit or unsupported response')
    const path=col&&supportTrace(m,col.id)
    if(path&&(path.levels[r.level].issue||path.roof==='Missing roof link'))issues.push(key+' · '+(path.levels[r.level].issue||path.roof))
    if(r.level>0&&!s.rows.some(b=>b?.case===r.case&&b.level===r.level-1&&Math.hypot(b.x-r.x,b.z-r.z)*scale<.01&&(!line||b.id===m.floors[r.level-1]?.supports?.find(o=>o.column===line.column)?.id)))issues.push(key+' · no aligned support below')
  }
  for(const [i,f] of m.floors.entries())if(counts.get(i)!==f.supports?.length)issues.push(f.name+' · reported count differs from proposed count')
  return issues
}

// Entered factors only. No assumption that this is the governing combination.
export function combineLoads(rows,t){
  const id=t['Combination ID'],terms=[]
  if(!id||!t['Combination source'])return null
  for(const row of rows){
    const factor=number(t[row.caseId+' factor'])
    if(row.kN==null||factor==null||factor<0)return null
    terms.push({source:row.source,caseId:row.caseId,factor,kN:row.kN*factor})
  }
  return {id,reference:t['Combination source'],terms,kN:terms.reduce((n,r)=>n+r.kN,0),scope:'Factored entered components only. Other actions and combinations pending.'}
}
export function pillarSize(col){
  const length=3.8,density=number(col.density)
  const mass=density>0?col.w*col.d*length*density:null
  return {length,clear:2.88,mass,weight:mass===null?null:mass*.00980665}
}
export function setPillar(m,v,i){
  const current=m.stacks.find(o=>o.id===v.id&&o.type==='column')
  if(current?.locked)throw Error('Engineer geometry is locked.')
  const w=+v.w,d=+v.d,start=+v.start,end=+v.end
  let x=+v.x,z=+v.z
  if(![w,d,x,z].every(Number.isFinite)||w<=0||d<=0||!Number.isInteger(start)||!Number.isInteger(end)||start<0||start>end||end>=m.floors.length)throw Error('Check section and floor range.')
  if(v.snap){
    const pt=[x+w/2,z+d/2],lines=wallPieces(m,i).filter(w=>w.kind==='solid')
    const l=lines.sort((a,b)=>segmentDistance(pt,a.p,a.q)-segmentDistance(pt,b.p,b.q))[0]
    if(!l)throw Error('No solid wall available')
    const p=along(l.p,l.q,Math.max(0,Math.min(distance(l.p,l.q),projection(pt,l.p,l.q))))
    x=p[0]-w/2;z=p[1]-d/2
  }
  const n=1+m.stacks.filter(o=>o.type==='column').length
  const column=current||{id:'pillar-'+crypto.randomUUID(),type:'column',grid:'P'+n,name:'Pillar P'+n,status:'Proposed'}
  Object.assign(column,{w,d,x,z,start,end,density:number(v.density),material:v.material,basis:'Editable preliminary section · capacity unknown',manual:true})
  if(!current)m.stacks.push(column)
  for(let j=start;j<=end;j++){
    const f=m.floors[j],obstacles=[m.core,...floorStacks(m,j),...f.items.filter(o=>o.type==='furniture')].filter(o=>o&&o.id!==column.id)
    const hit=obstacles.find(o=>overlaps(bounds(rectPoints(o)),column,.03))
    if(hit||!encloses(floorOutline(m,j),rectPoints(column)))throw Error(f.name+' · '+(hit?'Clear '+hit.name:'Outside floor'))
    if(checkDoors(m,j).some(o=>o.other===column.id))throw Error(f.name+' · keep the door clear.')
    if(f.circulation?.some(r=>r.points.slice(1).some((p,k)=>segmentDistance([x+w/2,z+d/2],r.points[k],p)<Math.max(w,d)/2+.45)))throw Error(f.name+' · keep circulation clear.')
  }
  return column.id
}

const number=v=>v==null||v===''||!Number.isFinite(+v)?null:+v
export function register(m,i){
  const f=m.floors[i],b=m.brief,t=b.technical||{},outline=floorOutline(m,i),top=i===m.floors.length-1
  const area=floorAreas(m,i),walls=wallPieces(m,i),rows=[],issues=[]
  const add=(source,type,quantity,units,rate,rateUnits,caseId)=>{
    if(rate<0){issues.push(source+' · negative gravity rate excluded');rate=null}
    const kN=rate==null||quantity==null?null:quantity*rate
    rows.push({source,type,quantity,units,rate,rateUnits,kN,caseId})
  }
  for(const key of ['Slab','Finishes','Fixed services','Imposed']){
    add(key+' · '+f.brief,'area',area.slab??area.buildable,'m²',number(t[key+' kN/m²']),'kN/m²',key==='Imposed'?'L':'D')
  }
  const length=walls.filter(w=>w.kind==='solid').reduce((n,w)=>n+distance(w.p,w.q),0)
  add('Solid wall runs','line',length,'m',number(t['Wall kN/m']),'kN/m','D')
  if(top)add('Roof · '+(t['Roof use']||'unknown'),'area',area.enclosed??area.buildable,'m²',number(t['Roof kN/m²']),'kN/m²','Roof')
  const equipment=f.items.filter(o=>o.equipment).map(o=>({...o,count:o.quantityConfirmed===false?null:1,type:o.name,x:o.x+o.w/2,z:o.z+o.d/2}))
  const items=[...equipment,...(b.loads||[]).filter(o=>o.level===floorName(i)||top&&o.level==='Roof')]
  for(const o of items){
    const known=number(o.mass)>0&&number(o.count)>0&&Number.isInteger(number(o.count))
    add(o.type,'point',known?o.mass*o.count:null,'kg',.00980665,'kN/kg',o.level==='Roof'?'Roof':'Equipment')
    const row=rows.at(-1)
    row.id=o.id;row.position=[o.x,o.z];row.footprint=[o.w,o.d]
    if(!known)issues.push(o.type+' · full mass or count missing')
    if(![o.x,o.z].every(Number.isFinite)||!contains(outline,row.position))issues.push(o.type+' · position missing or outside floor')
    else{
      const nearest=[...f.supports].sort((a,b)=>distance([a.x,a.z],row.position)-distance([b.x,b.z],row.position))[0]
      row.nearest=nearest?.column
      if(o.w&&o.d&&!encloses(outline,rectPoints({x:o.x-o.w/2,z:o.z-o.d/2,w:o.w,d:o.d})))issues.push(o.type+' · footprint outside floor')
    }
    if(!o.w||!o.d||!o.mounting)issues.push(o.type+' · verify footprint and mounting')
  }
  const lines=(f.supports||[]).map(s=>{
    const col=m.stacks.find(o=>o.id===s.column)
    const below=m.floors[i-1]?.supports?.find(o=>o.column===s.column)
    const above=m.floors[i+1]?.supports?.find(o=>o.column===s.column)
    if(!col||i&&(!below||Math.hypot(below.x-s.x,below.z-s.z)>.01))issues.push(s.grid+' · disconnected or offset support')
    if(!f.beams?.some(o=>o.from===s.column||o.to===s.column))issues.push(s.grid+' · framing connection unresolved')
    if(i&&below&&Math.hypot(below.x-s.x,below.z-s.z)>.01)issues.push(s.id+' · eccentricity '+Math.hypot(below.x-s.x,below.z-s.z).toFixed(3)+' m')
    return {...s,basis:col?.basis||"Grid reservation · geometry only",...wallFit({...col,...s},walls),below:below?.id,above:above?.id,affected:rows.filter(o=>o.nearest===s.column).map(o=>o.source)}
  })
  for(const span of f.rejectedSpans||[])issues.push(span.from+' → '+span.to+' · unsupported span at '+span.reason)
  const beamRate=number(t['Beam case kN/m']),EI=number(t['Beam EI kN m²'])
  const beams=(f.beams||[]).map(o=>{
    const start=lines.find(s=>s.column===o.from),end=lines.find(s=>s.column===o.to)
    const centre=s=>{
      const col=m.stacks.find(c=>c.id===s.column)
      return [s.x+(col?.w||0)/2,s.z+(col?.d||0)/2]
    }
    if(o.conflict||!start||!end||!o.p||!o.q||distance(centre(start),o.p)>.01||distance(centre(end),o.q)>.01||!encloses(outline,[o.p,o.q])){
      issues.push(o.from+' → '+o.to+' · unsupported span');return {...o,result:null}
    }
    if(o.span>(number(t['Planning bay target (m)'])||10))issues.push(o.from+' → '+o.to+' · long span '+o.span.toFixed(2)+' m, verify alternative support. Planning target only.')
    return {...o,result:beamRate==null?null:beamCase(o.span,beamRate,[],EI)}
  })
  if(!beams.length||beamRate==null)issues.push('Beam reactions need supported spans and a documented line-load case.')
  for(const r of rows)if(r.rate==null)issues.push(r.source+' · missing '+r.rateUnits+' and source')
  if(!t['Report reference']||!t['Reported allowable bearing (kPa)'])issues.push('Foundation response · soil report and bearing evidence required.')
  if(!t['Floor load assumptions and sources'])issues.push('Missing source for entered assembly and load cases.')
  if(+t['Future floors'])issues.push('Future floors · recheck foundation, vertical loads and riser capacity.')
  if(i===0&&m.stacks.some(o=>o.id==='plant')&&!items.some(o=>o.type==='HVAC plant'))issues.push('AHU operating weight and support not entered.')
  for(const line of lines){
    const col=m.stacks.find(o=>o.id===line.column)
    if(!col)continue
    const dims=pillarSize(col)
    if(dims.mass!=null){
      add(line.grid+' self-weight','member',dims.mass,'kg',.00980665,'kN/kg','D')
      rows.at(-1).column=line.column
    }else if(!issues.includes('Member self-weight · density missing'))issues.push('Member self-weight · density missing')
    if(top&&!f.roofLinks?.includes(col.id))issues.push(line.grid+' · missing roof link')
    if(!encloses(outline,rectPoints({...col,...line})))issues.push(line.grid+' · outside floor')
  }
  if(!t['Roof load assumptions and sources']&&top)issues.push('Roof load basis missing.')
  if(!(t['Floor load assumptions and sources']&&t['Combination source']))issues.push('Documented assembly and load combination required.')
  if(+t['Overhead tank capacity (L)']&&top&&!items.some(o=>/tank/i.test(o.type)))issues.push('Tank mass and location missing.')
  const distributed=rows.filter(o=>o.type==='area'&&o.kN!=null)
  const areaSum=lines.reduce((sum,line)=>sum+line.supportedAreaM2,0)
  for(const line of lines){
    line.tributaryCases=distributed.map(row=>({
      caseId:row.caseId,source:row.source,
      kN:areaSum?row.kN*line.supportedAreaM2/areaSum:null
    }))
    line.pointLoads=rows.filter(o=>o.nearest===line.column).map(o=>({id:o.id,kN:o.kN}))
    line.assumption='Slab area fractions and nearest-support point-load screening only. Wall and frame transfer not resolved.'
  }
  const present=b.floorPeople?.[i]??null
  const occupancy=(b.levels?resolvedAreas(b)[i]||[]:[]).map(a=>{
    const get=k=>a.corrections?.[k]?.value??a.fields?.[k]?.value
    return {classification:inferOccupancy(a.type,i,a),use:a.type,tenure:get('tenure')||null,present:attendance(a)||null,peakVisitors:number(get('visitors')),
      staff:number(get('staff')),seats:number(get('cafeSeats')),separateHousehold:get('tenure')==='Rental',dailyVisitors:number(get('daily')),hours:get('hours')||null,designCategory:'Unconfirmed · classification and exclusions required'}
  })
  return {level:i,use:f.brief,combination:combineLoads(rows,t),present,occupancy,ventilationOccupancy:null,evacuationOccupancy:null,designBasis:'Verify use classification and concentrated loads · PEC 1607.1. No reduction or additional ordinary contents.',
    rows,lines,beams,issues,knownKN:rows.some(r=>r.kN!=null)?rows.reduce((n,o)=>n+(o.kN??0),0):null,
    rooms:f.items.filter(o=>o.type==='room').map(r=>({id:r.id,role:r.role,areaM2:r.w*r.d,case:'Included in floor area; verify use separately'}))}
}
export const pendingChecks=['Code combinations and reductions','Wind and seismic actions','Material and member strength','Frame stability and drift','Beam-column joints and load transfers','Slab bending and punching','Foundation bearing and settlement','Serviceability and deflection limits','Fire, exits and accessible egress']
export function coordination(m,previous){
  const prior=previous?.analysis
  const levels=m.floors.map((_,i)=>register(m,i))
  const changed=[]
  for(const l of levels){
    const before=prior?.levels[l.level]
    for(const old of before?.rows||[])if(old.id&&!l.rows.some(r=>r.id===old.id))changed.push(old.source+' removed · recheck '+floorName(l.level)+' · support '+(old.nearest||'?'))
    if(before&&JSON.stringify(before.occupancy)!==JSON.stringify(l.occupancy))changed.push(floorName(l.level)+' · occupancy, classification, egress and ventilation')
    if(before&&before.use!==l.use)changed.push(floorName(l.level)+' · use changed, reclassify imposed loads')
    for(const r of l.rows.filter(r=>r.id)){
      const old=before?.rows.find(o=>o.id===r.id)
      if(!old&&prior)changed.push(r.source+' added · '+floorName(l.level)+' · slab and support path')
      if(old&&JSON.stringify(old)!==JSON.stringify(r))changed.push(r.source+' · '+floorName(l.level)+' · slab and reactions '+(old.nearest||'?')+' → '+(r.nearest||'?')+' through foundation')
    }
  }
  if(previous&&previous.brief.technical?.['Future floors']!==m.brief.technical?.['Future floors'])changed.push('Future floors · all supports, foundation and vertical services')
  // Accumulate each level's individual contribution exactly once. Never add
  // an isolated beam test or an already cumulative reaction to this ledger.
  for(let i=levels.length-1;i>=0;i--){
    const level=levels[i]
    for(const line of level.lines){
      const upper=levels[i+1]?.lines.find(o=>o.column===line.column)
      const components=[...line.tributaryCases,...line.pointLoads,...level.rows.filter(o=>o.type==='member'&&o.column===line.column)].filter(o=>o.kN!=null)
      const path=supportTrace(m,line.column)
      const valid=(!upper||Math.hypot(line.x-upper.x,line.z-upper.z)<.01)&&path.roof!=='Missing roof link'&&path.levels.slice(i).every(o=>o.segment&&!o.issue&&(o.offset??0)<=.01)
      line.traceIssue=path.levels[i].issue||(i===levels.length-1&&path.roof==='Missing roof link'?path.roof:null)
      line.offsetM=path.levels[i].offset
      const local=components.reduce((n,c)=>n+c.kN,0)
      line.knownLocalKN=components.length?local:null
      line.knownThroughKN=valid&&(components.length||upper?.knownThroughKN!=null)?local+(upper?.knownThroughKN||0):null
      if(!valid)level.issues.push(line.grid+' · incomplete load path, transfer unresolved')
    }
    const assigned=level.lines.reduce((n,l)=>n+(l.knownLocalKN||0),0)
    const included=level.rows.filter(o=>o.type==='area'||o.type==='member'||o.nearest).reduce((n,r)=>n+(r.kN||0),0)
    level.balance={includedKN:included,assignedKN:assigned,residualKN:included-assigned,scope:'Area loads, located point loads and member self-weight only. Wall and beam transfers excluded.'}
    if(Math.abs(assigned-included)>.001)level.issues.push('Unassigned modelled gravity force · check load path.')
  }
  if(previous)for(const [i,f] of m.floors.entries()){
    const prev=previous.floors[i]
    if(!prev)continue
    if(JSON.stringify(prev.supports)!==JSON.stringify(f.supports))changed.push(f.name+' · supports changed, check tributaries and transfers')
    if(JSON.stringify(prev.items)!==JSON.stringify(f.items)||JSON.stringify(prev.openings)!==JSON.stringify(f.openings))changed.push(f.name+' · layout or openings changed')
    if(JSON.stringify(prev.climateInputs)!==JSON.stringify(f.climateInputs))changed.push(f.name+' · HVAC sizing changed')
  }
  const revision=(prior?.revision||0)+1
  m.analysis={revision,designId:crypto.randomUUID(),solver:"Cedar gravity screen 2 · frame 1",ruleVersion,levels,changed,scope:'Preliminary · entered unfactored loads and isolated simply supported beams',
    history:prior?[...(prior.history||[]),{revision:prior.revision,state:'Outdated',frame:prior.frame?{caseId:prior.frame.caseId,status:prior.frame.status,balance:prior.frame.balance}:null,knownKN:prior.levels.map(l=>l.knownKN),checks:prior.levels.map(l=>l.issues),ruleVersion:prior.ruleVersion}].slice(-12):[]}
  m.frameInputs??=previous?.frameInputs
  if(m.frameInputs){
    try{m.analysis.frame=projectFrame(m,levels,m.frameInputs)}
    catch(e){m.analysis.frame={status:'Needs attention',issue:e.message}}
  }
  if(previous?.schedule&&!m.schedule)m.schedule=structuredClone(previous.schedule)
  if(previous?.reviewRecord)m.reviewRecord={...previous.reviewRecord,status:'Outdated'}
  if(previous?.schedule&&JSON.stringify(previous.schedule)===JSON.stringify(m.schedule))m.scheduleStatus='Outdated'
}
export function proposeWallSupports(m){
  const walls=m.floors.map((_,i)=>wallPieces(m,i).filter(o=>o.kind==='solid'))
  const obstacles=[m.core,...m.stacks,...m.floors.flatMap((f,i)=>[
    ...f.items.filter(o=>o.type==='furniture').map(o=>bounds(rectPoints(o))),
    ...openingsOnPlan(m,i).map(o=>bounds(o.line))])].filter(Boolean)
  const equipment=[...(m.brief.loads||[]),...m.floors.flatMap(f=>f.items.filter(o=>o.equipment).map(o=>({...o,count:1,x:o.x+o.w/2,z:o.z+o.d/2})))]
    .filter(o=>[o.x,o.z,o.mass,o.count].every(Number.isFinite)&&o.mass>0&&o.count>0)
    .map(o=>({point:[o.x,o.z],kN:o.mass*o.count*.00980665,id:o.id}))
  const spacing=Number(m.brief.technical?.['Planning bay target (m)'])||7
  const candidates=walls[0].flatMap(w=>[w.p,w.q]).map(([x,z])=>({x:x-.19,z:z-.19,w:.38,d:.38}))
  // Rank nearby wall points by reduction in known point-load travel (kN m).
  // This proxy is neither a bending moment nor a capacity calculation.
  const columns=m.stacks.filter(o=>o.type==='column')
  const centre=c=>[c.x+c.w/2,c.z+c.d/2]
  for(const load of equipment){
    load.current=Math.min(...columns.map(c=>distance(centre(c),load.point)))
    for(const w of walls[0]){
      const s=projection(load.point,w.p,w.q)
      if(s<=0||s>=distance(w.p,w.q))continue
      const [x,z]=along(w.p,w.q,s)
      candidates.push({x:x-.19,z:z-.19,w:.38,d:.38})
    }
  }
  // Compare the two geometric schemes on actual known operating loads.
  function travel(){
    const cols=m.stacks.filter(o=>o.type==='column')
    return equipment.length&&cols.length?equipment.reduce((sum,o)=>sum+o.kN*Math.min(...cols.map(c=>distance(centre(c),o.point))),0):null
  }
  const before=travel()
  // Keep the access paths found before placing optional wall supports.
  // A column at a clear wall corner can still close another floor's aisle.
  const paths=[]
  if(m.brief.target)for(const [i] of m.floors.entries()){
    const routes=[]
    assess(m,i,routes)
    for(const route of routes)for(const [j,p] of route.points.entries()){
      paths.push(bounds([route.points[j-1]||p,p]))
    }
  }
  for(const r of candidates){
    r.priority=equipment.reduce((sum,l)=>sum+l.kN*Math.max(0,l.current-distance(centre(r),l.point)),0)
  }
  if(columns.length)candidates.sort((a,b)=>b.priority-a.priority)
  for(const r of candidates){
    if(obstacles.some(o=>overlaps(r,o,.65))||!m.floors.every((_,i)=>encloses(floorOutline(m,i),rectPoints(r))))continue
    const closest=Math.min(...m.stacks.filter(o=>o.type==='column').map(c=>distance([r.x,r.z],[c.x,c.z])))
    if(closest<spacing*.7)continue
    if(paths.some(path=>overlaps(r,path,.26)))continue
    if(m.floors.some((f,i)=>!walls[i].some(w=>segmentDistance([r.x+.19,r.z+.19],w.p,w.q)<.25)&&
      f.items.some(o=>o.type==='room'&&overlaps(o,r))))continue
    const n=m.stacks.filter(o=>o.type==='column').length+1
    const {priority,...section}=r
    const col={...section,basis:priority>0&&Number.isFinite(priority)?'Shorter path to known equipment · screening only':'Wall continuity and spacing · geometry only',id:'wall-column-'+n,grid:'W'+n,name:'Wall support W'+n,type:'column',status:'Estimated · indicative 380 mm section'}
    if(m.floors.some((f,i)=>!walls[i].some(w=>segmentDistance(centre(col),w.p,w.q)<.25)&&openingsOnPlan(m,i).some(o=>o.type==='door'&&segmentDistance(centre(col),...o.line)<o.size+.25)))continue
    m.stacks.push(col);obstacles.push(col)
  }
  m.supportOptions={initialLines:columns.length,coordinatedLines:m.stacks.filter(o=>o.type==='column').length,pointTravelBeforeKNm:before,pointTravelAfterKNm:travel(),scope:'Sum of operating forces times nearest support distance. Comparison only, no bending or capacity inferred.'}
}
