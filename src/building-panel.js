import {bounds} from './geometry.js'
import {frontages} from './frontage.js'
import {occupancy,planningRules} from './pakistan.js'
import {area} from './floor-target.js'
import {floorName} from './design.js'
import {esc,format,options} from './ui.js'
import './building-panel.css'

export function locationClasses(b){
  const t=b.technical||{}
  return b.levels.flatMap((l,i)=>l.areas.map((a,j)=>{
    const {choices,label}=occupancy(a.type,i,a)
    if(!choices.length)return ''
    const k=a.id+'-'+a.type
    return '<label>'+floorName(i)+' · '+esc(label)+'<select data-class="'+esc(k)+'"><option value="">Unconfirmed</option>'+options(choices,b.zoneClasses?.[k]??b.zoneClasses?.[i+'-'+j]??t['Occupancy class'])+'</select></label>'
  })).join('')
}
export function locationFields(b){
  const t=b.technical||{}
  const field=(k,type='text')=>'<label>'+k+'<input data-tech="'+k+'" type="'+type+'" value="'+esc(t[k])+'" placeholder="Optional"></label>'
  return `<section class="panel jurisdiction"><h2>Project location · Pakistan</h2>
    <div class="place-fields">${field('City')}<label>Authority<select name="authority">${options(['Unknown','SBCA','CDA','LDA','Other'],b.authority)}</select></label>${field('Society or cantonment')}${field('Project date','date')}</div>
    <details><summary>Rules ki tasdeeq</summary><div class="place-fields">${field('Land agency')}${field('Scope evidence')}<label>Exceptions<select data-tech="Exceptions">${options(['','Reviewed · none applicable','Special conditions'],t.Exceptions)}</select></label></div>
    <div class="place-fields" id="location-classes">${locationClasses(b)}</div>
    <label><input type="checkbox" name="scopeConfirmed"  ${b.scopeConfirmed?'checked':''}> Scheme aur applicable edition ki tasdeeq ki hai</label></details>
    <small>Jin rules ki tasdeeq baqi hai woh reference ke taur par dikhenge. Site par bhi yeh details badal sakte hain.</small></section>`
}
export function diagram(plot,target){
  const box=bounds(plot.points),pad=Math.max(box.w,box.d)*.12
  const view=[box.x-pad,box.z-pad,box.w+2*pad,box.d+2*pad].join(' ')
  const edge=frontages(plot)[plot.entrance]
  const mid=edge?.point((edge.s0+edge.s1)/2)
  const polygons=target.floors.filter((p,i,all)=>all.findIndex(q=>JSON.stringify(p)===JSON.stringify(q))===i)
  return `<div class="site-mini">
    <svg viewBox="${view}" aria-label="Plot and floor boundaries" role="img">
    <polygon points="${plot.points.join(' ')}" fill="#e6ede7" stroke="#73958c" stroke-dasharray="4 3"/>
    ${polygons.map(p=>'<polygon points="'+p.join(' ')+'" fill="#b4dcd1" fill-opacity=".7" stroke="#256a63" stroke-width="2"/>').join('')}
    ${edge?`<polyline points="${edge.point(edge.s0)} ${edge.point(edge.s1)}" stroke="#b86223" stroke-width="5"/><circle cx="${mid[0]}" cy="${mid[1]}" r="${pad*.28}" fill="#b86223" stroke="white" stroke-width="2"/>`:''}
    </svg><span>${format(box.w)} × ${format(box.d)} m</span></div>
    <div class="mini-row"><span>Plot</span><strong>${format(area(plot.points))} m²</strong></div>
    <div class="mini-row"><span class="road-key">Entrance</span><strong>Side ${plot.entrance+1} · ${esc(edge?.e.context)}</strong></div>
    ${target.floors.map((p,i)=>'<div class="mini-row"><span>'+floorName(i)+'</span><strong>'+format(area(p))+' m²</strong></div>').join('')}`
}
export function rulesPanel(b){
  const r=planningRules(b)
  return `<details class="brief-rules"><summary>Pakistan rules · ${esc(r.authority)}</summary>
    <p>${r.constraints.length?r.constraints.length+' applicable checks':'Numerical rules ki tasdeeq baqi hai.'} Legal aur engineering review zaroori hai.</p>
    ${r.constraints.map(c=>`<p><strong>${floorName(c.level)} · ${esc(c.id)}</strong><br>${esc(c.role||c.classification)} · ${c.minimumKNm2?format(c.minimumKNm2)+' kN/m²':c.clearAreaFt2+' ft² · '+c.clearWidthFt+' ft'}<br>${esc(c.condition)}</p>`).join('')}
    ${r.references.map(s=>'<p><strong>'+esc(s.id)+'</strong> · '+esc(s.status)+'<br>'+esc(s.clause)+' '+esc(s.note)+'</p>').join('')}
    <small>${esc(r.version)}</small></details>`
}
