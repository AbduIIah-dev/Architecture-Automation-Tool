import {bounds,floorAreas,floorOutline,overlaps,signedArea} from './geometry.js'
import {validateGeometry,wallList} from './design.js'
import {programme} from './programme.js'
import {assess} from './navigation.js'

export function planFailure(level,reason,id){
  return Object.assign(Error(reason),{level,entity:id,stage:'layout'})
}

// Do not reject on a circulation estimate. Only a physical lower bound can
// rule out placement before trying real doors and routes.
export function spaceProblem(brief,i){
  const poly=brief.target.floors[i],box=bounds(poly),rooms=programme(brief,i)
  const tooBig=rooms.find(r=>r.w>box.w+1e-6||r.d>box.d+1e-6)
  if(tooBig)return {level:i,id:i+'-'+rooms.indexOf(tooBig),role:tooBig.role,
    message:tooBig.name+' ('+ +tooBig.w.toFixed(2)+' × '+ +tooBig.d.toFixed(2)+' m) is floor ki had '+ +box.w.toFixed(2)+' × '+ +box.d.toFixed(2)+' m mein fit nahi hota.'}
  const multi=brief.levels.length>1
  if(multi&&(box.w<4||box.d<10))return {level:i,message:'Cedar ki 4 × 10 m seerhi ke liye mushtarka jagah nahi hai.'}
  const required=rooms.reduce((n,r)=>n+r.w*r.d,multi?40:0),area=Math.abs(signedArea(poly))
  if(required>area+.01)return {level:i,message:'Raaston se pehle bhi '+required.toFixed(1)+' m² chahiye. Is floor par '+area.toFixed(1)+' m² hain. '+(required-area).toFixed(1)+' m² kam hain. '+(brief.levels[i].areas.some(a=>a.type==='Software House')?'Floor distribution ya asal shifts check karein.':brief.levels[i].areas.some(a=>a.type==='Training Centre')?'Floor distribution ya batches check karein.':'Kuch kamray doosre floor par rakhne par ghour karein.')}
}

// Report stable programme IDs, not project text or custom furniture names.
export function layoutFindings(m){
  return m.floors.flatMap((f,level)=>{
    const roomId=id=>{
      const match=/^f(\d+)-r(\d+)(?:-|$)/.exec(id)
      return match&&+match[1]===level?level+'-'+match[2]:undefined
    }
    const finding=(issue,o={})=>{
      const id=roomId(o.id)||roomId(o.other)
      const blockedBy=roomId(o.other)
      return {level,issue,id,...(blockedBy&&id!==blockedBy?{blockedBy}:{}),
        ...(o.id==='entrance'||o.other==='entrance'?{opening:'entrance'}:{})}
    }
    return [
      ...(f.placement||[]).filter(p=>!p.selected).map(p=>({level,id:p.id,issue:'unplaced room'})),
      ...(f.doorIssues||[]).map(o=>finding('door sweep blocked',o)),
      ...(f.access?.issue?[finding('public entry unresolved')]:[]),
      ...(f.accessIssues||[]).map(o=>finding('obstructed approach or collision',o)),
      ...(f.activityChecks?.flags||[]).map(flag=>{
        const item=f.items.find(o=>o.type==='furniture'&&flag.startsWith(o.name+' '))
        return finding('activity route or approach blocked',item||{})
      })]
  })
}

export function repairContext(c,issues,attempt){
  const rooms=new Map(c.rooms.map(r=>[r.id,r]))
  const seen=new Set(),problems=[]
  for(const issue of issues){
    const {id,level,blockedBy,opening}=issue,r=rooms.get(id)
    const key=[level,id,issue.issue,blockedBy,opening].join('/')
    if(seen.has(key))continue
    seen.add(key)
    const prior=attempt?.zones?.find(z=>z.id===id)
    problems.push({level,id,issue:issue.issue,blockedBy,opening,role:r?.role,
      size:r?[r.width,r.depth]:undefined,previous:prior?[prior.x,prior.z,prior.arrangement]:undefined,
      candidates:r?c.fitSeeds?.flatMap(s=>{
        const z=s.zones.find(o=>o.id===id)
        return z?[{option:s.optionId,x:z.x,z:z.z,side:z.side}]:[]
      }):undefined})
  }
  return {instruction:'Repair these conflicts in both options. Reposition rooms and change interior orientation to clear the entrance, doors, landings and activity routes. Preserve other valid placements, all IDs, dimensions, counts, locks, cores and floor boundaries. Return both complete options.',
    option:attempt?.optionId,problems}
}

// IDs are immutable slots within one (revision, floor) programme. Furniture,
// windows and doors are dependent entities, never independent model requests.
export function checkBuilt(m,brief){
  if(!m.floors.length||m.floors.length!==brief.levels.length)throw planFailure(0,'Storey count changed.')
  if(m.floors.length>1&&!m.core)throw planFailure(0,'Stair core ke liye dono floors par mushtarka jagah chahiye.')
  return m.floors.map((f,i)=>{
    const expected=programme(brief,i),rooms=f.items.filter(r=>r.type==='room')
    const fail=(msg,id)=>{throw planFailure(i,msg,id)}
    if(!rooms.length||!f.items.some(o=>o.room))fail('Furnished activities ke liye jagah nahi mili.')
    if(JSON.stringify(floorOutline(m,i))!==JSON.stringify(brief.target.floors[i]))fail('Confirmed floor boundary changed.')
    const ids=[...f.items,...f.openings].map(o=>o.id)
    if(new Set(ids).size!==ids.length)fail('Duplicate item ID.')
    const walls=new Set(wallList(m,i).map(w=>w.id))
    for(const o of f.openings)if(!walls.has(o.wall))fail('Opening needs an existing wall.',o.id)
    const placed=[]
    for(const [j,r] of expected.entries()){
      const id=i+'-'+j,room=rooms.find(o=>o.id===f.id+'-r'+j)
      if(!room||room.role!==r.role||room.requirement&&room.requirement!==id)fail(r.name+' · '+r.w+' × '+r.d+' m aur khula raasta chahiye.',id)
      const objects=f.items.filter(o=>o.room===room.id)
      for(const kind of new Set(r.fixtures.filter(o=>!o.optional).map(o=>o.kind))){
        if(objects.filter(o=>o.kind===kind).length<r.fixtures.filter(o=>o.kind===kind&&!o.optional).length)fail(r.name+' · insufficient '+kind+' positions.',id)
      }
      placed.push(id)
    }
    try{validateGeometry(m,i)}catch(e){fail(e.message)}
    const problem=[...(f.doorIssues||[]),...assess(m,i)][0]
    if(problem)fail(problem.message,problem.id)
    if(f.access?.issue)fail(f.access.issue)
    const a=floorAreas(m,i,true)
    const accounted=a.rooms+a.openZones+a.walls+a.circulation+a.core+a.unassigned
    if(Math.abs(accounted-a.enclosed)>.02)fail('Room and circulation areas do not reconcile.')
    return {floor:f.id,expected:expected.map((_,j)=>i+'-'+j),placed,validated:placed,
      mapped:placed.map(id=>f.id+'-r'+id.split('-')[1]),furniture:f.items.filter(o=>o.room).map(o=>o.id),openings:f.openings.map(o=>o.id),
      area:{confirmed:a.enclosed,occupied:a.rooms+a.openZones,openZones:a.openZones,void:a.void,coreIncludingVoid:a.core,
        overlap:rooms.some((r,j)=>rooms.slice(j+1).some(s=>overlaps(r,s)))?null:0,walls:a.walls,circulation:a.circulation,unused:a.unassigned,largest:a.largestUnassigned}}
  })
}

// Require the proven dimensions and coordinates of the actual room. A
// duplicate, unknown ID or an empty option can never be patched as an omission.
export function recoverMissing(value,c){
  const repairs=[]
  if(!c.compactReply||!Array.isArray(value?.options))return repairs
  for(const option of value.options){
    if(!Array.isArray(option?.zones)||!option.zones.length)continue
    const ids=new Set(option.zones.map(z=>z?.id))
    if(ids.size!==option.zones.length||[...ids].some(id=>!c.rooms.some(r=>r.id===id)))continue
    const seed=c.fitSeeds?.find(s=>s.optionId===option.optionId)
    for(const room of c.rooms){
      if(ids.has(room.id)||!room.role)continue
      const z=seed?.zones.find(o=>o.id===room.id)
      if(!z)continue
      option.zones.push({id:room.id,x:z.x,z:z.z,arrangement:'original'})
      repairs.push({option:option.optionId,id:room.id})
    }
  }
  return repairs
}
