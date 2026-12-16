import {allocationError} from './people.js'
import {attendance,classSplit,fieldValue} from './brief-text.js'
import {compileLevels,floorProblem} from './guided-brief.js'
import {spaceProblem} from './plan-contract.js'
import {floorName} from './design.js'
import {programme} from './programme.js'

const rules=[
  ['classes','students','Classes ki tadaad students se zyada hai.'],
  ['managers','people','Managers ki tadaad total logon se zyada hai.'],
  ['cabins','managers','Private manager rooms ki tadaad managers se zyada hai.'],
  ['managers','desks','Managers ke liye desks kam hain.']
]
export function countProblem(a){
  for(const [small,large,reason] of rules){
    const x=fieldValue(a,small),y=fieldValue(a,large)
    if(x!==''&&y!==''&&+x>+y)return {small,large,message:reason+' '+x+' aur '+y+' ki tadaad check karein.'}
  }
}

// Repair only inferred values. A contradiction between two owner inputs
// always stays visible until the owner chooses which one to revise.
export function correctSuggestion(a){
  const conflict=countProblem(a)
  if(!conflict)return
  const {small,large}=conflict
  for(const key of [small,large]){
    const old=a.fields[key]
    if(!old||a.policies[key]==='locked'||a.corrections[key]||!/^AI · |^Cedar assumption|^suggested/.test(old.source))continue
    const trial=structuredClone(a)
    trial.manual=true
    delete trial.fields[key]
    if(floorProblem({areas:[trial]}))continue
    delete a.fields[key]
    return {key,old,message:conflict.message}
  }
}

export function buildingTotalProblem(b){
  if(b.formVersion)return allocationError(b)
  const all=b.levels.flatMap(l=>l.areas)
  const requested=b.buildingPlan?.requested
  for(const k of ['people','students']){
    if(requested?.[k]==null)continue
    const total=all.filter(a=>a.type===(k==='people'?'Software House':'Training Centre')).reduce((n,a)=>n+Number(fieldValue(a,k)),0)
    if(total!==requested[k])return 'Poori building mein '+requested[k]+' '+k+' hain. Floors mein '+total+' hain. Poori building khol kar dobara taqseem karein.'
  }
  for(const a of all.filter(o=>o.scope==='building')){
    const others=all.filter(v=>v!==a&&v.type===a.type)
    const qty=(v,k)=>Number(fieldValue(v,k))
    if(others.some(v=>v.scope==='building')||qty(a,'people')<others.reduce((n,v)=>n+qty(v,'people'),0)+Math.max(qty(a,'managers'),qty(a,'cabins')))
      return 'Poori building ka total aur har floor ke log dobara check karein.'
  }
}

export function roomProblem(brief){
  for(let i=0;i<brief.levels.length;i++){
    const problem=spaceProblem(brief,i)
    if(problem)return problem
  }
}

// A missing class count can be inferred from the available floor depth.
// Test the resulting arrangement in the real solver before offering it.
export function splitCandidate(brief,problem){
  if(problem?.role!=='classroom')return
  const i=problem.level,{areas}=brief.levels[i],a=areas[0]
  if(areas.length!==1||a.type!=='Training Centre'||a.keepClassCount||a.classFit||
    ['classes','split'].some(k=>a.corrections[k]||a.policies[k]==='locked'||a.fields[k]?.value)||
    /\b(?:class(?:es|rooms?)?|sirf|only)\b/i.test(a.text))return
  const students=attendance(a)
  const trial=structuredClone(brief)
  for(let n=2;n<=Math.min(students,30);n++){
    const field={value:String(n),source:'Cedar assumption · floor fit'}
    trial.levels[i].areas[0].fields.classes=field
    compileLevels(trial)
    if(!spaceProblem(trial,i))return {trial,field,level:i,students}
  }
}

export const autoSplit=a=>a.fields.classes?.source==='Cedar assumption · floor fit'&&!a.corrections.classes&&a.policies.classes!=='locked'
export function undoGrid(a){
  if(!a.classFit)return
  if(a.classFit.previous)a.fields.classes=a.classFit.previous
  else delete a.fields.classes
  delete a.classFit
}
export function clearClassFit(a){
  undoGrid(a)
  if(autoSplit(a))delete a.fields.classes
  delete a.keepClassCount
}
export function canReflow(brief,i){
  const areas=brief.levels[i]?.areas
  return areas?.length===1&&areas[0].type==='Training Centre'&&+fieldValue(areas[0],'students')>1&&
    !floorProblem(brief.levels[i])&&brief.mode!=='compact'
}

// Test alternate grids against the original boundary. A local, inferred
// split may be replaced with one group. Owner-supplied counts never change.
export function classGrids(brief,i){
  if(!canReflow(brief,i))return []
  const base=structuredClone(brief),a=base.levels[i].areas[0]
  if(autoSplit(a))delete a.fields.classes
  const groups=classSplit(a),max=Math.max(...groups)
  const options=[]
  for(let columns=2;columns<=Math.min(max,12);columns++){
    if(columns===a.classFit?.columns)continue
    const trial=structuredClone(base)
    trial.levels[i].areas[0].classFit={columns}
    compileLevels(trial)
    if(spaceProblem(trial,i))continue
    const rooms=programme(trial,i).filter(r=>r.role==='classroom')
    if(rooms.length!==groups.length)continue
    const sizes=rooms.map(r=>[+r.w.toFixed(2),+r.d.toFixed(2)])
    const score=sizes.reduce((n,[w,d])=>n+w*d+Math.abs(w-d)*2,0)
    options.push({trial,score,layout:{id:'grid-'+columns,columns,rows:groups.map(n=>Math.ceil(n/columns)),groups,sizes}})
  }
  return options.sort((x,y)=>x.score-y.score)
}

// An unfinished storey can reserve the common stair but cannot verify the
// entire building. Check every required room on the edited storey instead.
export function verifiedFit(seeds,brief,partialLevel){
  if(partialLevel==null)return seeds.some(s=>!s.issues&&!s.conflicts.length)
  const ids=programme(brief,partialLevel).map((_,j)=>partialLevel+'-'+j)
  return ids.length>0&&seeds.some(s=>s.core.some(o=>o.id==='stair')&&
    !s.conflicts.some(c=>c.level===partialLevel)&&ids.every(id=>s.zones.some(z=>z.id===id)))
}

export function fitMessage(brief,seeds){
  const best=seeds.slice().sort((a,b)=>a.conflicts.length-b.conflicts.length||a.issues-b.issues)[0]
  const problem=best.conflicts[0]
  if(problem){
    const i=problem.level,slot=problem.id&&programme(brief,i)[+problem.id.split('-')[1]]
    const where=floorName(i)+(slot?' · '+slot.name:'')
    const message=problem.issue==='unplaced room'?'kamray ki jagah nahi mili':
      problem.issue==='door sweep blocked'?'darwaza poora nahi khulta':'raasta clear nahi mila'
    return {warning:true,level:i,issue:problem.issue,role:slot?.role,message:where+' par '+message+'. Floor ki requirements aur entry check karein.'}
  }
  if(best.adjustments.length){
    const floors=best.adjustments.map(o=>floorName(o.level)).join(', ')
    return {message:floors+' par pehli tarteeb mein jagah ya raaste ka masla tha. Cedar ne kamron ki tarteeb badal kar dobara check kar li.'}
  }
}

export function failureMessage(error,brief,level,id){
  const slot=id&&programme(brief,level)?.[+id.split('-')[1]]
  const detail=error.message
  const label=floorName(level)+(slot?' · '+slot.name+' ('+ +slot.w.toFixed(2)+' × '+ +slot.d.toFixed(2)+' m)':'')
  let reason
  if(/outside floor/i.test(detail))reason='Kamra floor ki had se bahar tha.'
  else if(/overlap/i.test(detail))reason='Jagah doosre kamray ya reserved hisse se takra rahi hai.'
  else if(/missing (geometry|zones)/i.test(detail))reason='Model ne har kamray ki position nahi di.'
  else if(/duplicate options/i.test(detail))reason='Model ne do alag layouts nahi diye.'
  else if(/door sweep|swing or passage/i.test(detail))reason='Darwaza khulne ki jagah band hai.'
  else if(/unplaced room|could not fit/i.test(detail))reason='Kamray aur us ke raaste ke liye jagah nahi mili.'
  else if(/obstructed approach|activity route|public entry/i.test(detail))reason='Raasta clear nahi mila.'
  else return error.stage==='layout'?label+' · '+detail:detail
  return label+' · '+reason+' Requirements aur floor ki had check karein.'
}
