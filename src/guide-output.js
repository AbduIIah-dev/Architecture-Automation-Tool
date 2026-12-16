import {checkCase} from './case-checks.js'
import {esc,options,format} from './ui.js'
import {ruleAudit} from './pakistan.js'
import {proposeTarget,area} from './floor-target.js'
import {checkSchedule,pendingChecks,supportTrace,pillarSize} from './engineering.js'
import {floorAreas} from './geometry.js'


const list=lines=>'<ul>'+lines.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ul>'
const details=(title,html)=>'<details><summary>'+esc(title)+'</summary>'+html+'</details>'
const json=value=>'<pre>'+esc(JSON.stringify(value,null,2))+'</pre>'
const button=(action,label,v='')=>'<button data-'+action+'="'+esc(v)+'">'+esc(label)+'</button>'
const num=n=>Number.isFinite(n)?format(n):'Unknown'
function comparison(m){
  if(!m.concepts)return ''
  return '<h3>Alternatives · generation snapshot</h3>'+m.concepts.map(c=>'<div class="panel"><strong>'+esc(c.name)+'</strong> '+(m.concept===c.key?'· Current':button('alternative','Apply option',c.key))+
    '<p>Travel '+num(c.travel)+' m · adjacency distance '+num(c.adjacency)+' m · façade distance '+num(c.daylight)+' m · privacy penalty '+num(c.privacy)+'</p>'+
    c.floors.map((f,i)=>'<p>'+esc(m.floors[i]?.name)+' · '+num(f.unassigned)+' m² unassigned · '+num(f.largestUnassigned)+' m² largest · '+num(c.measures?.[i]?.reachableDestinations)+' destinations</p>').join('')+
    (c.flags.length?details(c.flags.length+' fit or circulation findings',list(c.flags)):'<p>Modelled fit checks completed. Accessible egress and buildability need review.</p>')+'</div>').join('')
}
function framePanel(m,selected){
  const v=m.frameInputs||{},result=m.analysis?.frame
  const fields={columnEA:'Column EA · kN',columnEI:'Column EI · kN m²',beamEA:'Beam EA · kN',beamEI:'Beam EI · kN m²',lineLoad:'Downward beam load · kN/m'}
  return details('Plane frame · '+(result?.status||'Missing evidence'),
    '<p>Engineer inputs for one aligned row and a single load case. First-order elastic analysis with rigid joints. The gravity register is separate. Use one signed force for each level, starting at Ground. Forces act at the selected column at each storey top.</p>'+
    '<form id="frame-case"><div class="quantities"><label>Case and source<input name="caseId" required maxlength="100" value="'+esc(v.caseId)+'"></label><label>Column<select name="column">'+
    m.stacks.filter(o=>o.type==='column').map(o=>'<option value="'+esc(o.id)+'" '+(o.id===(selected?.column||v.column)?'selected':'')+'>'+esc(o.grid)+'</option>').join('')+
    '</select></label><label>Axis<select name="axis" required><option value="">Choose</option>'+options(['x','z'],v.axis)+'</select></label><label>Base restraint<select name="base" required><option value="">Unknown</option>'+options(['fixed','pinned'],v.base)+'</select></label>'+
    Object.entries(fields).map(([k,label])=>'<label>'+label+'<input type="number" min="0" step="any" required name="'+k+'" value="'+esc(v[k])+'"></label>').join('')+
    '<label>Lateral forces on this frame · kN, comma separated<input name="lateral" required value="'+esc(v.lateral)+'"></label></div><button>Analyse frame case</button></form>'+
    (result?'<p>'+esc(result.issue||result.scope)+'</p>'+json(result):'<p>No frame case supplied. Member capacities and allowable drifts require separate checks.</p>'))
}
const kv=(a,b)=>'<div class="kv"><span>'+esc(a)+'</span><b>'+esc(b)+'</b></div>'
const metric=(a,b)=>'<div><small>'+esc(a)+'</small><strong>'+esc(b)+'</strong></div>'
const unique=arr=>Array.from(new Set(arr))
function ruleDrawer(m){
  const audit=ruleAudit(m)
  return '<details class="rules"><summary>Rules used</summary><strong>'+(audit.evaluated?audit.evaluated+' scoped comparisons':'No verified rules applied')+'</strong>'+
    ['Applied','Failed','Missing evidence','Out of scope','Superseded','Reference only'].map(status=>{
      const matches=audit.decisions.filter(d=>d.status===status)
      return details(status+' · '+matches.length,matches.map(r=>'<p><b>'+esc(r.id)+'</b> '+esc(r.reason)+'</p>'+(r.element?jump(r.level,r.element,r.element):'')).join(''))
    }).join('')+details('See details · rule evidence',audit.sources.map(r=>'<p><a target="_blank" rel="noreferrer" href="'+esc(r.url)+'">'+esc(r.id+' · '+r.clause)+'</a></p>').join('')+json(audit))+'</details>'
}
const jump=(i,key,label,tab='plan')=>'<button data-jump="'+i+'" data-focus="'+esc(key)+'" data-dest="'+tab+'">'+esc(label)+'</button>'
function structure(m,i,scope){
  const a=m.analysis,ls=scope==='all'?a.levels:[a.levels[i]],rows=ls.flatMap(l=>l.rows).filter(r=>scope==='all'||(scope==='roof')===(r.caseId==='Roof'))
  const known=rows.filter(r=>Number.isFinite(r.kN)),lines=unique(ls.flatMap(l=>l.lines.map(o=>o.column)))
  const issues=unique(ls.flatMap(l=>l.issues)).concat(pendingChecks)
  const issue=issues.find(s=>s.includes('soil report'))?'Soil report missing':issues.find(s=>s.includes('offset'))?'Check vertical connections':'Load evidence pending'
  const longest=Math.max(0,...m.floors.flatMap(f=>(f.beams||[]).filter(o=>!o.conflict).map(o=>o.span)))
  const target=Number(m.brief.technical?.['Planning bay target (m)'])||10
  const breakdown=['D','L','Roof','Equipment'].map((k,j)=>{
    const values=rows.filter(r=>r.caseId===k)
    return values.length?kv(['Permanent','Occupancy','Roof & plant','Equipment'][j],values.some(r=>r.kN!=null)?num(values.reduce((a,r)=>a+(r.kN||0),0))+' kN'+(values.some(r=>r.kN==null)?' partial':''):'Missing data'):''
  }).join('')
  const loads=(m.brief.loads||[]).filter(o=>scope==='roof'?o.level==='Roof':o.level===m.floors[i].name)
  return '<h2>Structural overview</h2><div class="metrics">'+metric('Known load',known.length?num(known.reduce((s,r)=>s+r.kN,0))+' kN':'Unknown')+metric('Support lines',lines.length)+'</div><p>Preliminary · '+known.length+' of '+rows.length+' entries known. Design demand pending.</p>'+
    '<div class="attention"><b>'+issue+'</b><p>Engineer ki report aur load sources Site mein lagayein.</p>'+(issue==='Soil report missing'?button('edit','Add report',5):'<button data-edit="5" data-tech="Slab kN/m²">Review site inputs</button>')+'</div>'+
    (loads.length?'<label>Move load on plan<select id="locate-load"><option value="">Choose item</option>'+loads.map(o=>'<option value="'+esc(o.id)+'">'+esc(o.type)+'</option>').join('')+'</select></label>':'')+
    (longest>target?'<div id="span-review"><p>Longest building span · '+num(longest)+' m</p>'+button('shorter','Compare shorter spans')+'<div id="span-output" role="status"></div></div>':'')+
    '<h3>Load contributions</h3>'+breakdown+
    details('See details · calculation basis',list(issues)+json(ls.map(l=>({level:l.level,occupancy:l.occupancy,rows:l.rows,combination:l.combination||'Documented factors missing',balance:l.balance,beams:l.beams}))))+
    details('Support alternatives · geometric screen',json(m.supportOptions||'Original layout retained')+list((m.concepts||[]).map(c=>c.name+' · '+num(c.structure?.lines)+' lines · maximum proposed span '+num(c.structure?.maxSpanM)+' m')))+
    framePanel(m)+details('Review history',json({solver:a.solver,designId:a.designId,revision:a.revision,history:a.history,record:m.reviewRecord}))+
    details('Engineer schedule and review','<p>Axial JSON with designId, revision, case, reference, scope axial, origin plot, axes x-east,z-south, units m or ft and forceUnits kN. Rows use segment id, level, case, x, z, w, d, demandKN, capacityKN.</p><input type="file" accept=".json" data-schedule>'+
      (m.schedule?esc(m.scheduleStatus)+list(checkSchedule(m,m.schedule))+json(m.schedule):'')+
      '<p>Signed scope PDF · reviewer identity, signature and currency require independent verification.</p><input type="file" data-record accept=".pdf">'+(m.reviewRecord?json(m.reviewRecord):''))+
    button('download','Export engineer handoff','engineering')
}
function pillarForm(m,c){
  const field=(name,title,value,extra='')=>'<label>'+title+'<input type="number" step="any" name="'+name+'" value="'+esc(value)+'" '+extra+'></label>'
  return '<form class="pillar-form" data-column="'+esc(c?.id)+'"><div class="quantities">'+
    field('x','X · m',c?.x,'required')+field('z','Z · m',c?.z,'required')+field('w','Width · m',c?.w??.38,'required min="0.01"')+field('d','Depth · m',c?.d??.38,'required min="0.01"')+
    ['start','end'].map((k,j)=>'<label>'+(j?'Up to':'From')+'<select name="'+k+'">'+m.floors.map((f,i)=>'<option value="'+i+'" '+(i===(c?.[k]??(j?m.floors.length-1:0))?'selected':'')+'>'+esc(f.name)+'</option>').join('')+'</select></label>').join('')+
    '<label>Material<input name="material" maxlength="55" value="'+esc(c?.material)+'"></label>'+field('density','Density · kg/m³',c?.density,'min="1"')+'</div><label class="check"><input type="checkbox" name="snap"> Snap centre to nearest solid wall</label><button>'+(c?'Update assumption':'Add pillar')+'</button></form>'
}
function statusOf(m,l){
  if(m.scheduleStatus!=='Outdated'&&m.schedule?.rows?.some(r=>r?.id===l.id&&r.demandKN>r.capacityKN))return ['!','Conflict','#a94328']
  if(l.traceIssue||m.analysis.levels.some(level=>level.lines.some(line=>line.column===l.column&&line.traceIssue))||m.floors.some(f=>f.doorIssues?.some(d=>d.other===l.column)))return ['!','Conflict','#a94328']
  if(m.scheduleStatus==='Outdated')return ['↺','Outdated','#81548d']
  if(m.analysis.frame?.drift?.some(r=>r.column===l.grid))return ['✓','Analysed','#18569a']
  if(m.schedule&&m.scheduleStatus!=='Checked for listed cases · reported axial only')return ['?','Missing evidence','#9b6318']
  return ['○','Proposed','#00786e']
}
export function overlay(m,i,tab,selection,scope){
  const points=m.floors[i].outline||m.footprint
  const top=scope==='roof',all=scope==='all'
  let svg=top||all?'<polygon points="'+points.join(' ')+'" stroke="#35645e" stroke-width=".12" fill="#f6f8f5"/><text x="'+points[0][0]+'" y="'+(points[0][1]-.7)+'" font-size=".65">'+(top?'Roof surface':'Building overlay')+'</text>':''
  if(all)for(const f of m.floors)svg+='<polygon points="'+(f.outline||m.footprint).join(' ')+'" stroke="#749692" stroke-dasharray=".35 .2" stroke-width=".07" fill="none"/>'
  for(const o of m.brief.loads||[])if((all||o.level===(top?'Roof':m.floors[i].name))&&[o.x,o.z].every(Number.isFinite))svg+='<circle cx="'+o.x+'" cy="'+o.z+'" r=".44" fill="#b07038"><title>'+esc(o.type)+'</title></circle>'
  if(tab==='hvac'){
    if(all||top)for(const [j,f] of m.floors.entries())for(const n of [f.hvac,f.hvac?.extract].filter(Boolean))for(const l of n.links)if(all||n.nodes.find(a=>a.id===l.to)?.kind==='roof discharge')svg+='<polyline points="'+l.points.join(' ')+'" fill="none" stroke="#38869e" stroke-width=".1"/>'
    return svg
  }
  const seen=new Set()
  for(const l of (all?m.analysis.levels.flatMap(l=>l.lines):m.analysis.levels[i].lines)){
    const c=m.stacks.find(o=>o.id===l.column)
    if(!c||seen.has(c.id))continue
    seen.add(c.id)
    const [symbol,state,color]=statusOf(m,l),on=c.id===selection
    const x=l.x+c.w/2,z=l.z+c.d/2
    svg+='<g data-id="'+esc(c.id)+'" tabindex="0" role="button" aria-label="'+esc(l.grid+' '+state)+'" transform="translate('+x+' '+z+')"><title>'+esc(l.grid+' · '+state)+'</title><circle r=".69" stroke="'+(on?'#e49940':'white')+'" stroke-width="'+(on?.2:.09)+'" fill="'+color+'"/><text text-anchor="middle" y=".14" font-size=".4" font-weight="bold" fill="white">'+esc(l.grid)+'</text><text y="-.54" x=".52" font-size=".48" fill="'+color+'">'+symbol+'</text></g>'
  }
  return svg
}
function pillars(m,i,selected,scope){
  const a=m.analysis,lines=a.levels[i].lines,l=lines.find(o=>o.column===selected)||lines[0]
  const count=unique(a.levels.flatMap(l=>l.lines.map(o=>o.column))).length
  const absent=selected&&m.stacks.some(o=>o.id===selected&&o.type==='column')&&!lines.some(o=>o.column===selected)
  const base='<h2>Pillars</h2><p>'+count+' vertical lines · '+lines.length+' segments on '+esc(m.floors[i].name)+'</p>'+details('Add pillar',pillarForm(m))+
    '<p class="key">○ Proposed &nbsp; ✓ Analysed &nbsp; ! Conflict<br>? Missing evidence &nbsp; ↺ Outdated</p>'
  if(absent)return base+'<p class="attention">× Missing segment · '+esc(selected)+'</p>'+supportTrace(m,selected).levels.map(r=>jump(r.level,selected,m.floors[r.level].name+' · '+(r.issue||'Proposed'),'pillars')).join('')
  if(!l)return base+'No segment. Review support paths.'
  const c=m.stacks.find(o=>o.id===l.column),path=supportTrace(m,l.column),dim=pillarSize(c)
  const row=m.schedule?.rows?.find(r=>r?.id===l.id),valid=row&&!checkSchedule(m,m.schedule).length
  const status=statusOf(m,l)
  return base+'<label>Selected pillar<select id="pillar-select">'+lines.map(o=>'<option value="'+esc(o.column)+'" '+(l===o?'selected':'')+'>'+esc(o.grid)+'</option>').join('')+'</select></label>'+
    '<h3>'+esc(l.grid+' · '+status[1])+'</h3><p>'+esc(l.traceIssue||l.fit)+' · '+(valid?'Axial demand within reported capacity only.':'Capacity unverified. Check connections and engineer schedule.')+'</p>'+
    details('Trace to foundation','<p>'+path.roof+'</p>'+path.levels.reverse().map(r=>jump(r.level,c.id,m.floors[r.level].name+' · '+(r.issue?'× '+r.issue:'↓ aligned')+' · '+(r.offset==null?'—':num(r.offset)+' m offset'),'pillars')+'<small>'+esc(r.transfers.join(', ')||'Transfer unverified')+'</small>').join('')+'<p>'+path.base+'</p>')+
    (m.schedule?.rows?.some(r=>r?.id===l.id&&r.demandKN>r.capacityKN)?'<p class="attention">Axial demand exceeds reported capacity. Refer to the engineer.</p>':'')+
    kv('Tributary area',num(l.supportedAreaM2)+' m²')+kv('This level',num(l.knownLocalKN)+' kN')+kv('Through load · partial',num(l.knownThroughKN)+' kN')+
    details('See details · '+l.grid,kv('Start / end',(c.start??0)+' – '+(c.end??m.floors.length-1))+kv('Position',num(l.x)+' / '+num(l.z)+' m')+
      kv('Section · indicative',num(c.w*1000)+' × '+num(c.d*1000)+' mm')+kv('Clear / member · model',dim.clear+' / '+dim.length+' m')+kv('Material',c.material||'Unknown')+kv('Self-mass',dim.mass==null?'Enter density':num(dim.mass)+' kg')+kv('Self-weight',num(dim.weight)+' kN')+
      kv('Projection',l.projectionM==null?'No wall':num(l.projectionM*1000)+' mm')+kv('Controlling case','Unverified')+
      (row?kv('Reported '+row.case+' · demand / capacity',num(row.demandKN)+' / '+num(row.capacityKN)+' kN')+(m.scheduleStatus==='Outdated'?'<p>Outdated</p>':json(checkCase(row))):'<p>Demand and capacity require a matching case.</p>')+json(l))+
    (c.locked?'<p>Locked by engineer</p>':details('Edit preliminary section',pillarForm(m,c)))
}
function climate(m,i,selected){
  const f=m.floors[i],c=f.climate,a=f.hvac
  if(!c)return '<p>Regenerate this legacy floor to create an engineering concept.</p>'
  const z=c.zones.find(o=>o.id===selected)||c.zones[0]
  const nets=[a,a.returnAir,a.extract,a.intake,a.pipe,a.drain].filter(Boolean)
  const paths=[a,a.returnAir,a.extract,a.intake,a.pipe,a.drain].map((net,j)=>{
    const r=net?.routes.find(o=>o.room===z?.id)
    return r?{...r,label:['Supply','Return','Extract','Outside air','Refrigerant','Condensate'][j]}:null
  }).filter(Boolean)
  const section=nets.map((net,j)=>{
    const run=net.routes.find(o=>o.room===z?.id)
    const links=net.links.filter(l=>run?.chain?.includes(l.id))
    return links.map(l=>{
      const n=net.nodes.find(n=>n.id===l.from),end=net.nodes.find(n=>n.id===l.to)
      if(!n||!end)return ''
      const pos=n=>[20+440*(n.point[0]-Math.min(...m.plot.points.map(p=>p[0])))/m.width,200-175*n.elevation/(3.8*m.floors.length+.7)]
      return '<path d="M'+pos(n)+' L'+pos(end)+'" stroke="'+['#1675a2','#9755be','#c46530','#42b593','#a34c83','#358576'][j]+'" stroke-width="3"/>'
    }).join('')
  }).join('')
  const fields={shellWK:'Envelope UA (W/K)',summerC:'Summer °C',winterC:'Winter °C',coolC:'Cooling setpoint °C',heatC:'Heating setpoint °C',solarW:'Shaded solar W',lightingW:'Lighting W',equipmentW:'Equipment W',peopleSensibleW:'People sensible W',peopleLatentW:'People latent W',outsideLs:'Outdoor air L/s',infiltrationLs:'Infiltration L/s',humidityDelta:'Humidity difference kg/kg',exhaustLs:'Exhaust L/s'}
  return '<h2>'+esc(c.system==='Cedar suggest'?c.routeBasis:c.system)+'</h2><p>'+esc(c.unit?'AHU-01 · Ground · '+c.unit.point.map(num).join(' / ')+' m':'Plant pending')+'</p>'+
    (c.checks||[]).map(([name,state,action])=>details(name+' · '+state,'<p>'+esc(action)+'</p>'+'<button data-edit="5" data-tech="Weather source">Review HVAC inputs</button>')).join('')+'<p>'+c.zones.filter(z=>z.connected).length+' / '+c.zones.length+' supply terminals connected · proposed air routes</p>'+
    '<label>Served zone<select id="zone-select">'+c.zones.map(o=>'<option data-zone="'+esc(o.id)+'" value="'+esc(o.id)+'" '+(z===o?'selected':'')+'>'+esc(o.name)+'</option>').join('')+'</select></label>'+
    (z?'<h3>'+esc(z.name)+' · '+esc(z.control)+'</h3><p>'+esc(z.schedule)+' · '+esc(z.outsideAir)+'</p>'+kv('Heat / sensible / latent',[z.balance.heatingW,z.balance.sensibleW,z.balance.latentW].map(num).join(' / ')+' W')+kv('Outdoor / exhaust',[z.balance.outsideLs,z.balance.exhaustLs].map(num).join(' / ')+' L/s')+details('Connected paths',list(paths.map(r=>r.label+' · '+(r.source?[r.source,...[...(r.chain||[])].reverse(),r.id]:[r.id,...(r.chain||[]),r.endpoint]).filter(Boolean).join(' → '))))+
      details('Section · air paths, refrigerant and condensate','<svg viewBox="0 0 480 220" aria-label="Service elevations">'+m.floors.map((f,j)=>'<path d="M20 '+(200-175*j*3.8/(m.floors.length*3.8+.7))+'h440" stroke="#b0c3bf"/>').join('')+section+'</svg>')+
      details('Zone heat balance · SI design point','<form id="zone-inputs" data-id="'+esc(z.id)+'"><div class="quantities">'+Object.entries(fields).map(([k,label])=>'<label>'+label+'<input type="number" step="any" name="'+k+'" value="'+esc(f.climateInputs?.[z.id]?.[k])+'"></label>').join('')+'</div><button>Recalculate zone</button></form>'+json(z.balance)):'')+
    details('Needs attention · '+c.issues.length,list(c.issues))+details('Service coordination',json(c))
}
function review(m,i){
  const a=floorAreas(m,i,true),f=m.floors[i],changes=m.analysis?.changed||[]
  const findings=m.floors.flatMap((f,j)=>[
    ...(f.activityChecks?.flags||[]).map(msg=>jump(j,'',f.name+' · '+msg)),
    ...[...(f.doorIssues||[]),...(f.accessIssues||[]),...m.issues.filter(e=>(e.floor??0)===j)].map(o=>jump(j,o.id,f.name+' · '+o.message)),
    ...(m.analysis?.levels[j]?.lines||[]).filter(l=>l.traceIssue).map(l=>jump(j,l.column,f.name+' · '+l.grid+' · '+l.traceIssue,'pillars')),
    ...(f.climate?.zones||[]).filter(z=>!z.connected||!z.fresh).map(z=>jump(j,z.id,f.name+' · '+z.name+' · check air path','hvac'))])
  const compact=a.unassigned>35&&m.brief.guidedVersion?proposeTarget(m.plot,m.brief,'compact'):null
  const alt=compact&&area(compact.floors[i])
  const assumptions=f.items.filter(o=>o.assumption).map(r=>r.name+' · '+r.assumption)
  return '<h2>Design review</h2><small>'+esc(m.generationSource||'Saved design')+'</small>'+(assumptions.length?details('Editable assumptions',list(assumptions)):'')+'<p>'+esc(f.name+' · '+f.brief)+'</p><div class="metrics">'+metric('Rooms & zones',num(a.rooms+(a.openZones||0))+' m²')+metric('Unassigned',num(a.unassigned)+' m²')+'</div>'+
    '<p>'+num(a.residualPercent)+'% unresolved · largest pocket '+num(a.largestUnassigned)+' m².</p>'+
    (a.remainingUnallocated>35?'<div class="attention"><b>Abhi jagah baqi hai</b><p>Di hui zarooriyat ke baad bhi jagah bachti hai. Yahan aur kaunsa kaam hona chahiye?</p>'+button('edit','Floor ki zarooriyat badlein',4)+'</div>':'')+
    (a.interior?details('Inside rooms & zones',kv('Furniture',num(a.interior.furniture)+' m²')+kv('Route band',num(a.interior.approach)+' m²')+kv('Activity clearance',num(a.interior.activity)+' m²')+kv('Beyond these footprints',num(a.blankInterior)+' m²')+kv('Unreachable residual · grid estimate',num(a.unreachableM2)+' m²')+'<p>Estimated within named spaces using 0.8 m around furniture and 0.9 m route bands. No accessibility certification.</p>'):'')+
    (a.reserve?'<p>Owner reserve · '+num(a.reserve)+' m². '+num(a.remainingUnallocated)+' m² aur khaali hai.</p>'+button('reserve','Remove expansion reserve'):a.largestUnassigned>35?button('reserve','Reserve largest pocket for later · '+num(a.largestUnassigned)+' m²'):'')+
    (alt&&alt<a.enclosed-.1?button('compact','Preview compact boundary · '+num(alt)+' m²'):'')+
    details('Floor uses & area ledger',m.floors.map((f,j)=>jump(j,'',f.name+' · '+f.brief)+json(floorAreas(m,j))).join(''))+
    '<h3>What changed</h3>'+(changes.length?list(changes):'<p>Revision '+(m.analysis?.revision||1)+' · '+esc(m.concepts?.find(c=>c.key===m.concept)?.name||'Saved plan')+'</p>')+
    '<h3>Needs checking</h3>'+kv('Access',f.access?.issue||f.access?.public||'Verify egress')+
    jump(i,'','Structure · capacity pending','structure')+jump(i,'','HVAC · '+(f.climate?.sizing||'Pending'),'hvac')+
    details('Access and coverage',list(m.floors.map(f=>f.name+' · '+(f.access?.issue||f.access?.public||'Review access')).concat(m.floors.length>1&&!m.stacks.some(o=>o.type==='lift')?['No lift proposed. Verify step-free access.']:[],['Fire exits, travel limits, shaft seals, clear widths and turning spaces require review.'])))+
    (findings.length?details('Findings · '+findings.length,findings.join('')):'<p>Accessible exit and fire strategy need review.</p>')+
    (!m.ruleAudit?.evaluated?'<h3>No verified rules applied</h3>':'')+ruleDrawer(m)+
    details('See details · design record',list(m.brief.levels?.flatMap(l=>l.areas.flatMap(a=>(a.research||[]).map(o=>[o.status,o.section,o.url,o.question].filter(Boolean).join(' · '))))||[])+json(m.brief.designTrace||'Local planner')+comparison(m)+button('download','Export versioned concept','concept'))
}
function simpleReport(m,i,tab,selection,scope){
  const all=scope==='all',roof=scope==='roof',ls=all?m.analysis.levels:[m.analysis.levels[i]]
  const floors=m.floors.map((f,j)=>({f,j})).filter(o=>all||o.j===i)
  const lines=ls.flatMap(l=>l.lines),ids=unique(lines.map(l=>l.column))
  const missing=lines.filter(l=>l.traceIssue)
  const issues=unique(ls.flatMap(l=>l.issues))
  const conflict=lines.filter(l=>statusOf(m,l)[1]==='Conflict')
  const stale=m.scheduleStatus==='Outdated'||m.reviewRecord?.status==='Outdated'
  const label=(title,copy,action='')=>'<section class="finding"><h3>'+esc(title)+'</h3><p>'+esc(copy)+'</p>'+action+'</section>'
  const critical=floors.flatMap(({f,j})=>[...(f.doorIssues||[]),...(f.accessIssues||[])].map(o=>jump(j,o.id,o.message)))
  const failures=(m.ruleAudit?.decisions||[]).filter(d=>d.status==='Failed'&&(all||d.level==null||d.level===i))
  let out=stale?label('↺ Outdated','Tabdeeli ke baad purani report dobara check karein.',button('report','Check evidence','expert')):''
  if(failures.length)out+=details('! '+failures.length+' failed rule checks',list(unique(failures.map(d=>d.reason))))
  if(critical.length)out+=details('! '+critical.length+' door or access conflicts',critical.join(''))
  if(tab==='hvac'){
    const zones=floors.flatMap(({f,j})=>(f.climate?.zones||[]).map(z=>({...z,j})))
    const gaps=zones.filter(z=>!z.connected||!z.fresh)
    const airIssues=unique(floors.flatMap(({f})=>f.climate?.issues||[]))
    if(!zones.length)return out+label('Air routes pending','Served rooms aur plant ki details chahiye.',button('report','Engineer view','expert'))
    if(gaps.length)out+=label('! '+gaps.length+' rooms · check air path','In kamron tak supply ya bahar ki hawa ka raasta poora nahi hai.',gaps.map(z=>jump(z.j,z.id,'Show on plan · '+z.name,'hvac')).join(''))
    else out+=label('Air routes proposed',zones.some(z=>z.balance.missing)?'Hawa ka raasta dikh raha hai. AC ki capacity ka hisaab baqi hai.':'Zone estimates maujood hain. Equipment selection aur sizing verify karein.',button('report','See required information','expert'))
    if(airIssues.length)out+=details('! '+airIssues.length+' air & service findings',list(airIssues))
    return out
  }
  const failedSpans=floors.flatMap(({f})=>(f.beams||[]).filter(b=>b.conflict))
  const omitted=unique(floors.flatMap(({f})=>(f.rejectedSpans||[]).map(b=>b.from+' → '+b.to+' · '+b.reason)))
  if(omitted.length)out+=details('! '+omitted.length+' unsupported connections',list(omitted))
  if(failedSpans.length)out+=details('! '+failedSpans.length+' support conflicts',list(unique(failedSpans.map(b=>b.from+' → '+b.to+' · '+b.conflict))))
  if(conflict.length)out+=label('! Support conflict',missing.length?'Neeche sahare tak load ka raasta mukammal nahi hai.':'Support position ya reported capacity check karein.',button('report','See conflicts','expert'))
  const selected=lines.find(l=>l.column===selection)||lines[0]
  const count=ids.length
  out+=label(count+' proposed support lines',count?'Inki load uthane ki salahiyat ki mukammal tasdeeq baqi hai.':'Saharon ki jagah tay karna baqi hai.',selected?jump(m.analysis.levels.findIndex(l=>l.lines.includes(selected)),selected.column,'Show on plan · '+selected.grid,'pillars'):'')
  if(tab==='pillars'&&selected)out+=label(selected.grid+' · '+statusOf(m,selected)[1],selected.traceIssue||'Is line ke floor connections aur foundation ko verify karein.',button('report','Trace to foundation','expert'))
  const rows=ls.flatMap(l=>l.rows).filter(r=>all||roof===(r.caseId==='Roof'))
  const known=rows.filter(r=>Number.isFinite(r.kN))
  const complete=rows.length&&known.length===rows.length
  out+=label(complete?'Listed weights available':'Building ka poora wazan abhi maloom nahi',known.length?num(known.reduce((a,r)=>a+r.kN,0))+' kN listed weight · design demand pending.':'Wazan ke liye load aur source ki maloomat chahiye.',
    details(known.length+' of '+rows.length+' entries known · see items',rows.map(r=>kv(r.source,Number.isFinite(r.kN)?num(r.kN)+' kN':'Missing')).join(''))+button('edit','Site inputs',5))
  const tech=m.brief.technical||{}
  if(!tech['Report reference']||!tech['Reported allowable bearing (kPa)'])out+=label('Foundation check pending',tech['Soil report']||tech['Report reference']?'Report ki bearing value aur source ki tasdeeq baqi hai.':'Zameen ki report nahi mili. Foundation ka check baqi hai.',button('edit','Add report',5)+details("I don’t have one",'<p>Concept par kaam jaari rakh sakte hain. Foundation ka faisla report ke baad hoga.</p>'))
  const spans=floors.flatMap(({f,j})=>(f.beams||[]).map((b,k)=>({...b,j,k}))).filter(b=>!b.conflict&&b.p&&b.q&&Math.abs(Math.hypot(b.p[0]-b.q[0],b.p[1]-b.q[1])-b.span)<.01)
  const longest=spans.sort((a,b)=>b.span-a.span)[0]
  if(longest)out+=label('Longest proposed span · '+longest.span.toFixed(2)+' m','Do saharon ke darmiyan yeh fasla engineer ko check karna hai.',button('span','Highlight span',longest.j+'-'+longest.k))
  if(issues.length)out+=details('Other checks · '+issues.length,list(issues))
  if(m.scheduleStatus||m.reviewRecord)out+=details('Engineer evidence',list([m.scheduleStatus,m.reviewRecord?.status].filter(Boolean)))
  return out
}
export function guideOutput(m,i,step,tab,selection,scope,report='simple'){
  if(step===6)return '<button data-hide>Close</button>'+comparison(m)+ruleDrawer(m)
  if(step===8)return review(m,i)
  if(!m.analysis)return '<h2>Engineering</h2><p>Open Site and confirm floor boundaries to coordinate this legacy project.</p>'+button('edit','Edit Site',5)
  const tabs=['Structure','Pillars','HVAC'].map(name=>'<button aria-pressed="'+(name.toLowerCase()===tab)+'" data-discipline="'+name.toLowerCase()+'">'+name+'</button>').join('')
  let html='<div class="disciplines">'+tabs+'</div><small>Revision '+m.analysis.revision+' · '+esc(scope==='all'?'Whole building':scope==='roof'?'Roof':m.floors[i].name)+'</small>'
  html+='<div class="report-switch">'+['simple','expert'].map((v,j)=>'<button data-report="'+v+'" aria-pressed="'+(v===report)+'">'+(j?'Engineer view':'Simple report')+'</button>').join('')+'</div>'
  if(report==='simple')return html+simpleReport(m,i,tab,selection,scope)
  if(tab==='hvac'&&scope!=='floor')return html+'<h2>'+(scope==='roof'?'Roof outlets':'Building services')+'</h2>'+m.floors.map((f,j)=>jump(j,'',f.name+' · '+(scope==='roof'?(f.hvac?.extract?.routes?.length||0)+' extract connections':(f.climate?.zones.length||0)+' zones'),'hvac')).join('')
  return html+(tab==='hvac'?climate(m,i,selection):tab==='pillars'?pillars(m,i,selection,scope):structure(m,i,scope))+ruleDrawer(m)
}
