import {bounds,boundaryError,encloses,siteEnvelope,signedArea} from './geometry.js'
import {outlineFor} from './concepts.js'

export const area=polygon=>Math.abs(signedArea(polygon))
export function proposeTarget(plot,brief,mode,previous){
  const allowed=siteEnvelope(plot,brief)
  const saved=previous?.brief.target
  const retained=mode==='saved'&&previous?.footprint?.length
  // Derive demand from the same programme as the larger envelope. A previous
  // boundary must not change the proposed size on the second preview.
  const demandBrief={...brief,target:{mode,floors:brief.uses.map(()=>allowed)}}
  const ground=retained?previous.footprint:mode==='existing'?plot.points:mode==='compact'?outlineFor(allowed,plot,demandBrief,'courtyard'):allowed
  const floors=brief.uses.map((_,i)=>{
    const drawing=brief.drawnFloors?.[i]?.trim()
    if(mode==='existing'&&drawing){
      const points=drawing.split(/[;\n]+/).filter(v=>v.trim()).map(row=>row.trim().split(/[\s,]+/).map(Number))
      return points.every(p=>p.length===2&&p.every(Number.isFinite))?points:[]
    }
    return structuredClone(retained?(previous.floors[i]?.outline||ground):ground)
  })
  return {mode:retained?(saved?.mode||'saved'):mode,floors,buildable:structuredClone(allowed),allowed:structuredClone((mode==='existing'||retained&&saved?.mode==='existing')?plot.points:allowed)}
}
export function targetError(target){
  if(!target?.floors?.length)return 'Confirm a floor boundary.'
  for(const [i,p] of target.floors.entries()){
    if(!p?.length||boundaryError(p)||!encloses(target.allowed,p))return 'Floor '+(i+1)+' needs a valid polygon inside the allowed boundary.'
    if(i&&!encloses(target.floors[i-1],p))return 'Upper floor extends beyond its supporting floor. Review the boundary.'
  }
  return ''
}
export function targetDrawing(plot,target){
  const b=bounds(plot.points),pad=Math.max(b.w,b.d)*.07
  const polygon=(p,fill,stroke,dash='')=>'<polygon points="'+p.map(q=>q.join(',')).join(' ')+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="2" vector-effect="non-scaling-stroke" stroke-dasharray="'+dash+'"/>'
  const view=[b.x-pad,b.z-pad,b.w+pad*2,b.d+pad*2].join(' ')
  const groups=[]
  for(const [i,floor] of target.floors.entries()){
    const previous=groups.find(g=>JSON.stringify(g.floor)===JSON.stringify(floor))
    if(previous)previous.levels.push(i)
    else groups.push({floor,levels:[i]})
  }
  return groups.map(({floor,levels})=>{
    const caption=levels.map(i=>i?'Level '+i:'Ground floor').join(' / ')+' · '+area(floor).toFixed(1)+' m²'
    return '<figure style="margin:.5rem 0"><figcaption>'+caption+'</figcaption><svg aria-label="'+caption+' boundary" viewBox="'+view+'" style="width:100%;height:150px">'+
      polygon(plot.points,'#e5ebdc','#809079')+polygon(floor,'#aacbc28c','#276254')+polygon(target.buildable||target.allowed,'none','#957343','6 4')+'</svg></figure>'
  }).join('')+'<small>Site · light green &nbsp; Buildable envelope · dashed line &nbsp; Floor · teal</small>'
}
