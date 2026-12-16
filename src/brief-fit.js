import {applyAllocation,isOffice} from './building-brief.js'
import {compileLevels,floorProblem} from './guided-brief.js'
import {fieldValue} from './brief-text.js'
import {checkBuilt,layoutFindings} from './plan-contract.js'
import {classGrids,roomProblem,splitCandidate} from './planning-help.js'
import {generate} from './generator.js'
import {floorName} from './design.js'

const offices=b=>b.levels.flatMap(l=>l.areas.filter(isOffice))
const sum=(rows,k)=>rows.reduce((n,r)=>n+(+r[k]||0),0)
const adjustable=(a,k)=>!a.corrections[k]&&a.policies[k]!=='locked'&&/^Building · (suggested|AI)$/.test(a.fields[k]?.source)
const flexible=a=>adjustable(a,'people')&&adjustable(a,'desks')&&fieldValue(a,'people')===fieldValue(a,'desks')
const minPeople=a=>Math.max(1,+fieldValue(a,'managers') + +fieldValue(a,'leads'),+fieldValue(a,'cabins'))

// Search the brief, not the boundary. A fixed count, even on just one
// department, must survive every trial. Prefer the provider's split first.
function* alternatives(base,context){
  yield base
  for(const i of base.levels.keys()){
    for(const {trial} of classGrids(base,i).slice(0,3))yield trial
  }
  const split=splitCandidate(base,roomProblem(base))
  if(split)yield split.trial
  if(!offices(base).length)return
  const rows=offices(base).filter(flexible)
  const weights=rows.map(a=>context.site.floors[base.levels.findIndex(l=>l.areas.includes(a))].areaM2)
  const counts=rows.map(minPeople)
  for(let n=rows.reduce((n,a)=>n+ Number(fieldValue(a,'people')),0)-counts.reduce((a,b)=>a+b,0);n>0;n--){
    const ratio=counts.map((c,i)=>c/weights[i])
    counts[ratio.indexOf(Math.min(...ratio))]++
  }
  for(const [offset,group,share] of [[0,0],[-2,0],[2,0],[-1,0],[-4,0],[0,6],[0,4],[0,0,1],[-2,0,1],[-4,0,1],[2,0,1],[0,6,1],[-2,4,1],[-6,0,1]]){
    if(offset&&rows.length<2)continue
    const trial=structuredClone(base),all=offices(trial)
    const fit=all.filter(flexible)
    const target=counts.slice()
    if(offset){
      target[0]+=offset
      for(let i=0;i<Math.abs(offset);i++)target[1+i%(fit.length-1)]-=Math.sign(offset)
    }
    if(fit.some((a,j)=>target[j]<minPeople(a)))continue
    fit.forEach((a,j)=>{
      for(const k of ['people','desks'])a.fields[k].value=String(target[j])
    })
    for(const [j,a] of all.entries()){
      if(group&&!fieldValue(a,'workPattern'))a.deskGroup=group
      if(share){
        if(j&&adjustable(a,'reception'))a.fields.reception.value='No'
        if(j&&adjustable(a,'meetings'))a.fields.meetings.value='0'
        if(adjustable(a,'lounge'))a.fields.lounge.value='No'
        for(const k of ['pantry','serverRoom','booths','visitors','cabins'])if(adjustable(a,k))delete a.fields[k]
      }
    }
    compileLevels(trial)
    yield trial
  }
}
function measuredFloor(f,level,area,i){
  const rooms=f.items.filter(o=>o.type==='room')
  const deskRooms=new Set(rooms.filter(r=>['work','manager'].includes(r.role)).map(r=>r.id))
  const count=(kind,where=()=>true)=>f.items.filter(o=>o.kind===kind&&where(o)).length
  const team=o=>deskRooms.has(o.room)
  const qty=k=>level.areas.reduce((n,a)=>n+Number(fieldValue(a,k)),0)
  const people=qty('people'),managers=qty('managers'),leads=qty('leads')
  const desks=count('desk',team),taskChairs=count('chair',team),chairs=count('chair')
  const covers=count('chair',o=>o.name==='Café seat')
  const meetings=rooms.filter(r=>r.role==='meeting').length
  const meetingChairs=count('chair',o=>o.name==='Meeting chair')
  if(level.areas.some(isOffice)&&(desks!==qty('desks')||taskChairs<desks))throw Error(floorName(i)+' ke desks aur task chairs dobara check karein.')
  const text=[floorName(i)+' · '+level.areas.map(a=>a.name).join(' + ')+' · '+area.confirmed.toFixed(1)+' m²',
    people?people+' log'+(managers||leads?' (in mein '+managers+' manager aur '+leads+' team lead)':''):'',
    qty('students')?qty('students')+' students':'',covers?covers+' café seats':'',
    desks?desks+' desks aur '+taskChairs+' task chairs':'',
    meetings?meetings+' meeting room · '+meetingChairs+' meeting chairs':'',
    chairs?'Kul '+chairs+' chairs':'',count('table')?count('table')+(count('table')===1?' table':' tables'):'',
    rooms.map(r=>r.name+' ('+ +r.w.toFixed(2)+' × '+ +r.d.toFixed(2)+' m)').join(', ')].filter(Boolean).join('. ')
  return {people,desks,taskChairs,chairs,covers,managers,leads,meetings,meetingChairs,area,text}
}
export function fitBuilding(plot,prepared,proposal,previous){
  const base=applyAllocation(prepared,proposal)
  const tried=new Set()
  let first
  for(const b of alternatives(base,prepared.context)){
    const key=JSON.stringify(b.levels)
    if(tried.has(key))continue
    tried.add(key)
    const problem=roomProblem(b)
    if(problem){first??=Error(floorName(problem.level)+' · '+problem.message);continue}
    const error=b.levels.map(floorProblem).find(Boolean)
    if(error){first??=Error(error);continue}
    let m,ledger,metrics
    try{
      m=generate(plot,b,previous)
      ledger=checkBuilt(m,b)
      const blocked=layoutFindings(m)[0]
      if(blocked)throw Error(floorName(blocked.level)+' · '+blocked.issue)
      metrics=m.floors.map((f,i)=>measuredFloor(f,b.levels[i],ledger[i].area,i))
    }catch(e){first??=e;continue}
    const failures=m.ruleAudit?.decisions.filter(d=>d.status==='Failed')||[]
    if(failures.length)throw Error('Site par check karein · '+failures[0].id+' · '+failures[0].reason)
    const plan=b.buildingPlan
    plan.totals={...plan.totals}
    if(offices(b).length){
      for(const k of ['people','desks','leads','managers','meetings']){
        const actual=k==='people'?offices(b).reduce((n,a)=>n+Number(fieldValue(a,k)),0):sum(metrics,k)
        if(plan.requested[k]!=null&&plan.requested[k]!==actual)throw Error('Building aur floor ke '+k+' match nahi karte.')
        plan.totals[k]=actual
      }
    }
    // Keep model advice separate from measured quantities and audit results.
    const reason=proposal?.reason?.trim()
    if(reason&&!/\d|(?:safe|approv|compli|certif|verified|passed|kan[oū]+n|manzoor|tasdeeq|https?:|@)/i.test(reason))plan.advice=reason
    plan.metrics=metrics
    plan.adjusted=tried.size>1
    for(const [i,l] of b.levels.entries())for(const a of l.areas){
      a.buildingFields=Object.fromEntries(Object.entries(a.fields).filter(([,v])=>v.source?.startsWith('Building ·')))
      delete a.filled;delete a.stale
      a.generatedText=metrics[i].text
    }
    const overview=offices(b).length?'Poori building mein '+plan.totals.people+' employees, '+plan.totals.desks+' workstations aur '+sum(metrics,'chairs')+' chairs.':''
    const summary=[overview,plan.deskBasis?'Har desk par ek shakhs ka andaza hai. Staff ki tadaad confirm karein.':'',...metrics.map(m=>m.text),plan.advice,b.levels.length>1?'Floors ke darmiyan mushtarka seerhi aur entry ke raaste khule rakhein.':'Entry aur kamron ke raaste khule rakhein.'].filter(Boolean).join('\n\n')
    return {levels:b.levels,buildingPlan:plan,summary}
  }
  throw first||Error('Floor par jagah aur raasta check karein.')
}
