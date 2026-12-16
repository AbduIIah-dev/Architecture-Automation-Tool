import {fieldValue,attendance,resolvedAreas} from './brief-text.js'
import {signedArea} from './geometry.js'

export const peopleKey=a=>a.type==='Training Centre'?'students':a.type==='Café'?'cafeSeats':'people'
export const peopleLabel=a=>a.type==='Software House'?'employees':a.type==='Training Centre'?'students':a.type==='Café'?'customers':'people'
export const headcount=a=>+fieldValue(a,peopleKey(a))
export const levelCount=l=>l.areas.reduce((n,a)=>n+headcount(a),0)
export const totalCount=b=>b.levels.reduce((n,l)=>n+levelCount(l),0)
export const fixed=(a,k)=>!!a.corrections[k]||a.policies[k]==='locked'||['explicit','Building · specified'].includes(a.fields[k]?.source)
export const pinned=a=>fixed(a,peopleKey(a))
export function setCount(a,value){
  const k=peopleKey(a)
  if(value===''){
    delete a.corrections[k];delete a.policies[k];delete a.fields[k]
  }else{
    a.corrections[k]={value:String(value),source:'manual'}
    a.policies[k]='locked';a.manual=true
  }
}
export function migratePeople(b){
  if(b.formVersion)return
  // Realize older scoped counts once, never on every draft reload. Keep
  // the original brief for history, independent of the new floor inputs.
  const scoped=b.levels.flatMap(l=>l.areas).find(a=>a.scope==='building')
  if(scoped){
    const resolved=resolvedAreas(b)
    const total=fieldValue(scoped,'people')
    for(const [i,l] of b.levels.entries())for(const [j,a] of l.areas.entries()){
      const copy=resolved[i][j]
      if(a===scoped){a.legacyTotal=total;a.scope='floor'}
      for(const k of ['people','desks']){
        if(copy.corrections[k]?.source!=='Building allocation')continue
        delete a.corrections[k];delete a.policies[k]
        a.fields[k]={...copy.corrections[k],source:'Floor allocation'}
        a.manual=true
      }
    }
    if(b.levels.every(l=>l.areas.length&&l.areas.every(a=>a.type===scoped.type)))b.peoplePlan={total}
  }
  if(!b.peoplePlan&&b.buildingPlan?.requested&&b.levels.every(l=>l.areas.length&&l.areas.every(a=>headcount(a)))){
    const wanted=b.buildingPlan.requested
    if(wanted.people||wanted.students)b.peoplePlan={total:String(totalCount(b))}
  }
  b.formVersion=1
}

// These are relative planning weights, not occupancy limits. The layout
// worker checks actual dimensions, paths and the common stair separately.
function weight(a,plate){
  const factors={'Software House':6,'Training Centre':fieldValue(a,'teaching')==='Computer lab'?6:3.5,
    'Café':4,House:22,Bungalow:22,Hospital:10,Clinic:10,Retail:5}
  const shifts=a.type==='Software House'?+fieldValue(a,'shifts'):a.type==='Training Centre'?+fieldValue(a,'batches'):1
  return Math.max(1,plate)*Math.max(1,Math.min(shifts,12))/(factors[a.type]||6)
}
export function allocationError(b){
  const p=b.peoplePlan
  if(!p)return ''
  if(!/^\d+$/.test(p.total)||+p.total<1||+p.total>500*b.levels.length)return 'Poori building ke liye valid tadaad likhein.'
  if(b.levels.some(l=>!l.areas.length))return 'Har floor ka use chunein.'
  const n=totalCount(b)
  if(n!==+p.total)return 'Total '+p.total+' hai aur floors par '+n+' hain. Manual counts badlein ya Auto chunein.'
  if(b.levels.some(l=>l.areas.some(a=>headcount(a)<1||headcount(a)>500)))return 'Har use ke liye 1 se 500 log chunein. Manual counts check karein.'
  return ''
}
export function distributePeople(b,target){
  if(!b.peoplePlan)return
  const total=Number(b.peoplePlan.total),free=[]
  let left=total
  for(const [i,l] of b.levels.entries()){
    const area=Math.abs(signedArea(target.floors[i]||[]))-(b.levels.length>1?40:0)
    for(const a of l.areas){
      if(pinned(a)){left-=headcount(a);continue}
      const owner=k=>fixed(a,k)?+fieldValue(a,k):0
      const min=Math.max(1,owner('managers')+owner('leads'),owner('cabins'),owner('peakStaff'),owner('batchSize'))
      free.push({a,n:min,weight:weight(a,area/l.areas.length)})
      left-=min
    }
  }
  if(!Number.isSafeInteger(total)||total<1||total>500*b.levels.length)return
  for(;left>0;left--){
    let best
    for(const r of free)if(r.n<500&&(!best||r.n/r.weight<best.n/best.weight))best=r
    if(!best)break
    best.n++
  }
  for(const {a,n} of free){
    const k=peopleKey(a)
    if(headcount(a)!==n){
      if(a.classFit?.previous)a.fields.classes=a.classFit.previous
      else if(a.classFit&&!a.corrections.classes)delete a.fields.classes
      delete a.classFit
      if(a.fields.classes?.source==='Cedar assumption · floor fit')delete a.fields.classes
    }
    a.fields[k]={value:String(n),source:'Floor allocation'}
    a.manual=true
  }
}
export function peopleContext(b){
  return {total:b.peoplePlan?+b.peoplePlan.total:totalCount(b),scope:b.peoplePlan?'building':'individual',
    levels:b.levels.map((l,level)=>({level,total:levelCount(l),uses:l.areas.map(a=>({
      category:peopleLabel(a),assigned:headcount(a),simultaneous:attendance(a)||null,locked:pinned(a)}))}))}
}

// A building-wide office can share its visitor zone. Mixed tenancies with
// independent entrances and owner-specified amenities retain their own.
export function sharedOffice(b,i){
  const floor=b.levels?.[i]?.areas
  if(!b.peoplePlan||!i||floor?.length!==1||floor[0].type!=='Software House'||fieldValue(floor[0],'access')==='independent')return false
  return b.levels[0].areas.length===1&&b.levels[0].areas[0].type==='Software House'
}
