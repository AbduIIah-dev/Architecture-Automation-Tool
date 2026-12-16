import {floorAreas,floorOutline,distance,signedArea} from './geometry.js'
import {wallPieces} from './design.js'
import {compileLevels} from './guided-brief.js'
import {geometryKey,desks,rooms,seats} from './study-checks.js'
import {assess} from './navigation.js'
import {checkDoors} from './sweeps.js'

export const measures={floor:'m²',wall:'m',window:'m²',furniture:'items'}
export const tiers=['Economy','Standard','Premium']
export function quantities(m){
  const totals={floor:0,wall:0,window:0,furniture:0}
  for(const [i,f] of m.floors.entries()){
    totals.floor+=floorAreas(m,i).slab??Math.abs(signedArea(floorOutline(m,i)))
    totals.furniture+=f.items.filter(o=>o.type==='furniture').length
    for(const w of wallPieces(m,i)){
      if(w.kind==='solid')totals.wall+=distance(w.p,w.q)
      if(w.kind==='window')totals.window+=distance(w.p,w.q)*1.82
    }
  }
  return totals
}
export function price(q,rates={},budget){
  const dated=!!(rates.source?.trim()&&/^\d{4}-\d{2}-\d{2}$/.test(rates.date))
  return tiers.map(tier=>{
    let subtotal=0
    const missing=[],lines={}
    for(const [k,n] of Object.entries(q)){
      const rate=rates[tier+k]
      if(n&&(!dated||!Number.isFinite(rate)||rate<0)){missing.push(k);continue}
      lines[k]=n*(rate||0);subtotal+=lines[k]
    }
    return {tier,subtotal,lines,missing,remaining:!missing.length&&Number.isFinite(budget)?budget-subtotal:null}
  })
}
export function scenarioRequest(m,i,n){
  const brief=structuredClone(m.brief)
  const a=brief.levels?.[i]?.areas.find(a=>/software|workplace/i.test(a.type))
  if(!a||!brief.target)throw Error('Choose a guided Software House floor with a confirmed outline.')
  if(['people','desks'].some(k=>(a.policies[k]==='locked'||a.corrections[k])&&+a.corrections[k]?.value!==n))throw Error('Manual headcount or desks locked. Scenario left unbuilt.')
  if(+((a.corrections.managers||a.fields.managers)?.value||0)>n)throw Error('Manager count exceeds scenario.')
  for(const k of ['people','desks'])a.fields[k]={value:String(n),source:'Expansion study · 1 desk per person'}
  a.scope='floor'
  delete brief.designTrace;delete brief.proposal
  brief.revision++;compileLevels(brief)
  return {plot:m.plot,brief,previous:{...m,studies:undefined,sheets:[]}}
}
export function scenarioResult(m,i,n,next){
  const f=next.floors[i],base=m.floors[i]
  const issues=[...next.issues.map(o=>o.message),...next.floors.flatMap((floor,j)=>[...assess(next,j),...checkDoors(next,j)].map(x=>x.message).concat(floor.access?.issue||[]))]
  const positions=desks(f)
  if(positions<n)issues.push((n-positions)+' desks unmet')
  const changes=(model,l)=>{
    const area=floorAreas(model,i)
    return {desks:desks(l),seats:seats(l),partitions:wallPieces(model,i).filter(w=>!w.exterior&&w.kind==='solid').reduce((s,w)=>s+distance(w.p,w.q),0),
      occupied:area.rooms+(area.openZones||0),doors:l.openings.filter(o=>o.type==='door').length,
      serviceRoutes:l.hvac?.routes?.length??null,accessible:l.circulation?.length??null}
  }
  return {floor:i,count:n,base:geometryKey(m),source:'Local solver · 1 desk per person',issues,
    before:changes(m,base),after:changes(next,f),layout:compactPlan(next)}
}
// Store only geometry needed by a study, without credentials, text drafts,
// project uploads, nested alternatives or engineering annotations.
export function compactPlan(m){
  return structuredClone({version:m.version,plot:m.plot,concept:m.concept,width:m.width,depth:m.depth,footprint:m.footprint,buildable:m.buildable,
    stacks:m.stacks,core:m.core,brief:{planningVersion:m.brief.planningVersion},courtyard:m.courtyard,
    floors:m.floors.map(({name,id,outline,items,openings,brief,circulation})=>({name,id,outline,items,openings,brief,circulation}))})
}
