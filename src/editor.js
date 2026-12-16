import {initStudies} from './studies.js'
import {initViewer} from './viewer.js'
import {guideOutput,overlay} from './guide-output.js'
import {saveAttachment} from './technical-form.js'
import {checkSchedule,setPillar} from './engineering.js'
import {initModels} from './models.js'
import {rememberEdits} from './revisions.js'
import {ruleVersion,ruleAudit} from './pakistan.js'
import {checkActivities} from './concepts.js'
import {siteEdges} from './public-route.js'
import {measurements} from './measurements.js'
import {spacePan,pinchViewport} from './gestures.js'
import './editor.css'
import {$,esc,format,options,svgPoint} from './ui.js'
import {contains,floorOutline,overlaps,floorAreas,bounds,distance,projection,round,signedArea} from './geometry.js'
import {floorStacks,roomClear,emptyLayers,id,moveOpening,objectById,shiftPartition,translateRoom,validateGeometry,wallList} from './design.js'
import {blueprint,planMarkup,planView} from './plan.js'
import {programmeCounts} from './generator.js'
import {network,services,storeSystems,ventilationReview} from './services.js'
import {assess} from './navigation.js'
import {wardCapacity,departmentList,programme,loadBrief} from './programme.js'
import {libraryKey,readLibrary,snapshot} from './library.js'
import {openSetup,progress,isNewDraft,unfinishedProjects} from './setup.js'
import './workspace.css'
import './generation.css'

let library,fresh=false,persisted
try{const result=readLibrary(localStorage);library=result.archive;fresh=result.fresh;persisted=localStorage.getItem(libraryKey)}
catch(e){$('saveState').textContent='Library unavailable';$('hint').textContent='Saved data could not be opened. '+e.message;throw e}
// An explicit project link opens its saved, editable copy on subsequent visits.
// Leave the user's other projects and unfinished wizard drafts intact.
const entryURL=new URL(location.href)
let entryError
if(entryURL.searchParams.get('project')==='juniper'){
  const key='juniper-software-house-v1',previous=library
  try{
    const list=fresh?{}:{...library.list}
    if(!list[key]){
      const response=await fetch('./projects/juniper.json')
      if(!response.ok)throw Error('Juniper project is unavailable.')
      const project=await response.json()
      if(project.version!==3||project.floors?.length!==2)throw Error('Invalid Juniper project.')
      project.floors.forEach((_,i)=>validateGeometry(project,i))
      list[key]=project
    }
    library={...library,list,active:key}
    save()
    fresh=false
    sessionStorage.removeItem('cedar-editing')
    sessionStorage.removeItem('cedar-view-'+key)
    entryURL.searchParams.delete('project')
    window.history.replaceState(null,'',entryURL)
  }catch(error){library=previous;entryError=error.message}
}
let m=library.list[library.active],level=0,selection=null,tool=null,mode='plan',world,loading,drag,architect=false,issueFocus=null
let layers={...emptyLayers(),surroundings:true},history=[],future=[],issues=[],planViewport=null,planPan=false
const guidedKey='cedar-view-'+library.active
const viewer=initViewer(()=>world)
const savedView=JSON.parse(sessionStorage.getItem(guidedKey)||'{}')
let spanPreview,spanWorker,studies
let report=savedView.report==='expert'?'expert':'simple',highlight=null
let stage=savedView.stage||6,tab=savedView.tab||(savedView.hvac?'hvac':'structure'),scope=savedView.scope||'floor',optionsOpen=false,seenEngineering=stage===7
level=Math.min(savedView.level||0,m.floors.length-1)
if(stage===7)layers[tab==='hvac'?'services':'structure']=true
const floor=()=>m.floors[level],picked=()=>objectById(m,level,selection),getWall=()=>wallList(m,level).find(w=>w.id===selection)
const layerOf=o=>o.type==='furniture'?'furniture':o.type==='column'?'structure':['equipment','shaft'].includes(o.type)?'services':'architecture'
function notice(message,error=false){$('hint').textContent=message;$('hint').classList.toggle('err',error)}
function save(){
  if(localStorage.getItem(libraryKey)!==persisted)throw Error('This library changed in another tab. Reload to open the latest saved design.')
  const raw=JSON.stringify(library)
  try{localStorage.setItem(libraryKey,raw)}catch{throw Error('Device storage is full or unavailable. The project could not be saved.')}
  persisted=raw;$('saveState').textContent='Saved on this device'
}
function replace(next){const sheets=m.sheets;for(const k of Object.keys(m))delete m[k];Object.assign(m,next,{sheets})}
function refresh(){sceneRevision++;level=Math.min(level,m.floors.length-1);issues=assess(m,level);world?.build();render()}
function commit(fn,{validate=true,all=false}={}){
  const previous=snapshot(m)
  try{
    fn()
    if(validate&&previous.stacks.some(o=>o.locked&&JSON.stringify(o)!==JSON.stringify(m.stacks.find(c=>c.id===o.id))))throw Error('Engineer geometry is locked.')
    if(validate){if(all)for(let i=0;i<m.floors.length;i++)validateGeometry(m,i);else validateGeometry(m,level)}
    if(validate)rememberEdits(m,previous)
    if(!validate&&m.brief?.guidedVersion&&m.analysis?.designId===previous.analysis?.designId&&previous.brief?.designTrace)m.brief.designTrace={...m.brief.designTrace,engineering:'Recalculated after proposal · verify changed inputs'}
    storeSystems(m,previous);if(m.concept)for(let i=0;i<m.floors.length;i++)checkActivities(m,i);m.status=m.sheets.length?'Revised draft':'Draft';save();history.push(previous);if(history.length>50)history.shift();future=[];refresh();return true
  }catch(e){replace(previous);render();notice(e.message,true);return false}
}
function restore(from,to){
  if(!from.length)return
  const previous=snapshot(m),next=from.at(-1)
  replace(structuredClone(next))
  if(m.sheets.length)m.status='Revised draft'
  try{save();from.pop();to.push(previous);selection=tool=issueFocus=null;refresh();world?.setView(mode,level)}
  catch(e){replace(previous);notice(e.message,true)}
}
const mobile=matchMedia('(max-width:760px)')
function inspectorSheet(open){
  $('inspector').classList.toggle('sheet-open',open)
  $('open-inspector').setAttribute('aria-expanded',String(open))
}
function arrangeTools(){ $('workspace-tools').open=!mobile.matches;if(!mobile.matches)inspectorSheet(false) }
mobile.addEventListener('change',arrangeTools);arrangeTools()
$('open-inspector').onclick=()=>inspectorSheet(true);$('close-inspector').onclick=()=>inspectorSheet(false)
function setLevel(i){world?.traceAir(null,i);measure=null;cancelLayout();inspectorSheet(false);level=i;selection=tool=issueFocus=null;issues=assess(m,i);world?.setView(mode,i);render()}
function select(key){world?.traceAir(layers.services?key:null,level);measure=null;cancelLayout();selection=key;issueFocus=null;tool=null;render();if(key&&stage===6){tools(false);inspectorSheet(true)}}
function buttonList(el,list,onClick) {
  $(el).replaceChildren(...list.map(({value,title,active})=>{const b=document.createElement('button');b.textContent=title;b.className=active?'active':'';b.onclick=()=>onClick(value);return b}))
}
function draw(model=m,invalid=false) {
  const stage=$('drawing')
  stage.setAttribute('viewBox',(planViewport||planView(model)).join(' '))
  const engineering=document.body.dataset.stage==='7'&&model.analysis
  const drawingModel=engineering&&spanPreview?{...model,floors:model.floors.map((f,i)=>({...f,beams:spanPreview.beams[i]}))}:model
  stage.innerHTML=(!engineering||scope==='floor'?planMarkup(drawingModel,level,{layers,selected:selection,alertIds:issueFocus?[issueFocus]:[],architect,invalid}):'')+
    (engineering?overlay(model,level,tab,selection,scope):'')+
    (engineering&&highlight&&floor().beams?.includes(highlight)?'<g id="span-highlight" pointer-events="none"><polyline points="'+[highlight.p,highlight.q].join(' ')+'" stroke="#c73f16" stroke-width=".32" fill="none"/>'+[highlight.p,highlight.q].map(p=>'<circle cx="'+p[0]+'" cy="'+p[1]+'" r=".86" stroke="#c73f16" stroke-width=".16" fill="none"/>').join('')+'</g>':'')+
    (engineering&&spanPreview?spanPreview.added.map(o=>'<g pointer-events="none" transform="translate('+(o.x+o.w/2)+' '+(o.z+o.d/2)+')"><circle r=".72" fill="#fff8e6" stroke="#b36e0e" stroke-width=".12"/><text text-anchor="middle" y=".15" fill="#814c03" font-size=".43">'+esc(o.grid)+'</text></g>').join(''):'')
}
const field=(title,key,v,type='number')=>'<label>'+esc(title)+'<input name="'+key+'" type="'+type+'" '+(type==='number'?'step="any"':'maxlength="70"')+' required value="'+esc(v)+'"></label>'
function zoomPlan(scale,at){
  const v=planViewport||planView(m),base=planView(m)
  if(v[2]*scale<base[2]/6||v[2]*scale>base[2]*2)return
  const p=at||[v[0]+v[2]/2,v[1]+v[3]/2]
  planViewport=[p[0]+(v[0]-p[0])*scale,p[1]+(v[1]-p[1])*scale,v[2]*scale,v[3]*scale];draw()
}
$('plan-zoom-in').onclick=()=>zoomPlan(.72);$('plan-zoom-out').onclick=()=>zoomPlan(1/.72)
$('fit-building').onclick=()=>{planViewport=planView(m,true,level);draw()}
$('plan-fit').onclick=()=>{planViewport=null;draw()}
$('plan-pan').onclick=()=>{planPan=!planPan;$('plan-pan').classList.toggle('active',planPan)}
$('drawing').onwheel=e=>{e.preventDefault();zoomPlan(e.deltaY<0?.85:1/.85,svgPoint($('drawing'),e))}
function details() {
  const r=picked(),host=getWall(),el=$('details')
  if(!r && host?.owner){
    el.innerHTML='<h3>'+esc(host.side)+' partition</h3><form id="partition-form">'+field('Move perpendicular to wall · m','delta',0)+'<button>Move partition</button></form><p>Positive offsets move east or down the plan. Adjoining rooms resize together.</p><label><input type="checkbox" id="bearing-wall" '+(floor().bearingWallIds?.includes(host.id)?'checked':'')+'> Proposed load-bearing wall</label>'
    $('bearing-wall').onchange=e=>{const on=e.target.checked;commit(()=>{const ids=new Set(floor().bearingWallIds||[]);if(on)ids.add(host.id);else ids.delete(host.id);floor().bearingWallIds=[...ids]})}
    $('partition-form').onsubmit=e=>{e.preventDefault();commit(()=>shiftPartition(m,level,host,+new FormData(e.target).get('delta')))}
    return
  }
  if(!r){
    const b=bounds(m.plot.points)
    el.innerHTML='<h3>Site overview</h3><dl><dt>Plot area</dt><dd>'+format(Math.abs(signedArea(m.plot.points)))+' m²</dd><dt>'+(m.brief.guidedVersion&&!m.brief.setbackKnown?'Provisional site':'Buildable')+'</dt><dd>'+format(Math.abs(signedArea(m.buildable||m.footprint)))+' m²</dd><dt>Building</dt><dd>'+format(Math.abs(signedArea(m.footprint)))+' m²</dd><dt>Extent</dt><dd>'+format(b.w)+' × '+format(b.d)+' m</dd><dt>Entrance</dt><dd>Side '+(m.plot.entrance+1)+'</dd></dl><h3>'+esc(floor().name)+'</h3><p>'+esc(floor().brief||'Open the site and brief to generate a plan.')+'</p>'
    if(m.plot.edges.some(o=>o.context==='Road'&&!o.width)){
      el.insertAdjacentHTML('beforeend','<button id="set-road-width">Set width</button>')
      $('set-road-width').onclick=()=>editBrief(2)
    }
    return
  }
  let html='<h3>'+esc(r.name)+'</h3>'
  if(r.type==='door'||r.type==='window'){
    html+='<p>Slide along the highlighted wall.</p><form id="props">'+field('Centre from wall start · m','at',format(r.at))+field('Opening width · m','size',r.size)
    if(r.type==='door')html+='<div class="pair"><label>Hinge<select name="hinge">'+options(['Left','Right'],r.hinge)+'</select></label><label>Swing<select name="swing">'+options(['Normal','Reverse'],r.swing||'Normal')+'</select></label></div>'
    html+='<button>Apply opening</button></form>'
  }else{
    html+='<p>'+esc(r.status||({furniture:'Floor furnishing',room:roomClear(r)+' clear · '+format(r.w*r.d)+' m² gross',stair:'Connects all floors',wall:'Standalone wall'}[r.type]||''))+'</p>'
    const approach=floor().liftRoutes?.find(a=>a.room===r.id)
    if(approach)html+='<p>Lift landing → '+esc(r.name)+' · '+format(approach.points.slice(1).reduce((n,p,i)=>n+distance(p,approach.points[i]),0))+' m pedestrian route</p>'
    if(r.zone){
      const route=services(m,level).find(v=>v.room===r.id)
      if(route)html+='<p>Central supply · AHU-01, ground floor. Connectivity: '+(route.connected?'connected':'disconnected')+'. Clearance: '+esc(route.clearance)+'. Sizing: engineering review required.</p>'
      const extract=network(m,level).extract?.routes.find(t=>t.room===r.id)
      const ret=network(m,level).returnAir?.routes.find(t=>t.room===r.id)
      if(ret)html+='<p>Return grille → AHU inlet · '+esc(ret.chain.join(' → '))+' · '+esc(ret.issues.join(' ')||'Connected, proposed at 3.24 m above floor')+'</p>'
      if(extract)html+='<p>Washroom extract → '+esc(extract.chain?.join(' → '))+' → roof discharge EX-01. '+esc(extract.issues.join(' '))+'</p>'
      if(route)html+='<button type="button" id="trace-room">Trace airflow</button><p>Supply path · '+esc([route.id,...route.chain,route.source].filter(Boolean).join(' → '))+'</p><p>'+esc(route.issues.join(' ')||'Connected · proposed')+'</p>'
    }
    if(r.type==='column')html+='<p>Grid '+esc(r.grid||r.name)+' · '+esc(floor().name)+' · '+format(r.x)+', '+format(r.z)+' m</p>'
    if(r.type==='furniture')html+='<button id="rotate">Rotate 90°</button>'
    if(m.stacks.includes(r)||r===m.core){
      html+='<p>Moving this object changes all '+m.floors.length+' floors.</p><details><summary>Related floors</summary>'
      html+=m.floors.map((f,i)=>{
        const messages=[...assess(m,i).filter(a=>a.id===r.id).map(a=>a.message),...services(m,i).flatMap(z=>z.issues.filter(msg=>msg.includes(r.name)))]
        return '<button type="button" data-related="'+i+'">'+esc(f.name)+'</button><small> '+esc(messages.join(' ')||'Aligned at this position')+'</small>'
      }).join('<br>')+'</details>'
    }
    html+='<details><summary>Exact properties</summary><form id="props">'+field('Name','name',r.name,'text')+'<div class="pair">'+field('X · m','x',format(r.x))+field('Y · m','z',format(r.z))+'</div>'
    if(['room','wall'].includes(r.type))html+='<div class="pair">'+field('Width · m','w',format(r.w))+field('Depth · m','d',format(r.d))+'</div>'
    html+='<button>Apply properties</button></form></details>'
    if(r.type==='room'||r.type==='wall')html+='<details><summary>Architect openings</summary><label>Host wall<select id="host-wall">'+wallList(m,level).filter(w=>w.owner===r.id).map(w=>'<option value="'+esc(w.id)+'">'+esc(w.side||r.name)+'</option>').join('')+'</select></label><button id="add-door">Add door</button></details>'
  }
  if(!r.entrance)html+='<button class="subtle" id="remove">Remove object</button>'
  el.innerHTML=html
  el.querySelectorAll('[data-related]').forEach(b=>b.onclick=()=>{setLevel(+b.dataset.related);select(r.id)})
  if($('trace-room'))$('trace-room').onclick=()=>{layers.services=true;render();world?.setLayers(layers);world?.traceAir(selection,level)}
  if($('rotate'))$('rotate').onclick=()=>commit(()=>{r.rotation=(r.rotation+90)%360})
  if($('add-door'))$('add-door').onclick=()=>commit(()=>{
    const wall=wallList(m,level).find(w=>w.id===$('host-wall').value),o={id:id(),wall:wall.id,type:'door',name:r.name+' door',size:1.2,at:distance(wall.p,wall.q)/2,hinge:'Left'}
    floor().openings.push(o);selection=o.id
  })
  $('props').onsubmit=e=>{
    e.preventDefault();const data=new FormData(e.target),n=k=>Number(data.get(k))
    commit(()=>{
      if(r.type==='door'||r.type==='window'){
        r.size=n('size');moveOpening(m,level,r,n('at'))
        if(r.type==='door'){r.hinge=data.get('hinge');r.swing=data.get('swing')}
      }else{
        r.name=data.get('name').trim();if(!r.name)throw Error('Enter an object name.')
        if(r.type==='room')translateRoom(floor(),r,n('x'),n('z'));else Object.assign(r,{x:n('x'),z:n('z')})
        if(data.has('w')){r.w=n('w');r.d=n('d')}
      }
    },{all:m.stacks.includes(r)||m.core===r})
  }
  if($('remove'))$('remove').onclick=()=>commit(()=>{
    if(r===m.core)m.core=null
    m.stacks=m.stacks.filter(o=>o.id!==r.id)
    const walls=wallList(m,level).filter(w=>w.owner===r.id).map(w=>w.id)
    floor().items=floor().items.filter(o=>o.id!==r.id&&o.room!==r.id)
    floor().openings=floor().openings.filter(o=>o.id!==r.id&&!walls.includes(o.wall))
    selection=null
  })
}
function areaTable(areas){
  const labels={plot:'Plot',buildable:'Allowed buildable area',enclosed:'Enclosed envelope',rooms:'Enclosed rooms',openZones:'Open furnished zones',circulation:'Common circulation',walls:'Walls',core:'Core and services (includes void)',unassigned:'Unassigned enclosed',largestUnassigned:'Largest connected unassigned region (part of unassigned)',slab:'Actual slab',void:'Vertical openings',terrace:'Open terrace · access to review',roofBelow:'Other roof below',courtyard:'Ground courtyard',openLand:'Other open land'}
  return '<table class="area-table"><thead><tr><th>Area</th><th>m²</th></tr></thead><tbody>'+Object.entries(labels).filter(([k])=>areas[k]!=null).map(([k,label])=>'<tr><th scope="row">'+label+'</th><td>'+areas[k].toFixed(1)+'</td></tr>').join('')+'</tbody></table>'
}
function review(){
  const f=floor(),load=loadBrief(m,level),brief=m.brief,rows=[...m.issues.filter(a=>a.floor===null||a.floor===level),...issues]
  if(layers.structure)for(const o of m.structureReview||[])rows.push({message:o.message})
  for(const route of services(m,level))for(const message of route.issues)rows.push({id:route.room,message,service:true})
  if(!m.core&&m.floors.length>1&&!rows.some(r=>r.message.includes('stair')))rows.push({message:'No stair links these levels.'})
  let html=m.use==='Hospital'?'<p>'+esc(f.brief)+' ventilation · '+esc(ventilationReview(f.brief))+' Engineering review required.</p>':''
  html+='<p>'+f.items.filter(o=>o.type==='room'&&!o.open).length+' enclosed rooms · '+f.items.filter(o=>o.open).length+' open zones · '+f.items.filter(o=>o.type==='furniture').length+' furnishings · Engineering review required</p>'
  if(m.brief.target){
    const a=floorAreas(m,level),assigned=a.enclosed-a.unassigned
    html+='<h3>Confirmed floor · '+a.enclosed.toFixed(1)+' m²</h3><p>'+assigned.toFixed(1)+' m² assigned · '+a.unassigned.toFixed(1)+' m² surplus interior · '+a.openLand.toFixed(1)+' m² other outdoor land.</p>'
    html+='<details><summary>Pakistan planning checks</summary>'+ruleAudit(m).decisions.filter(r=>r.level===level).map(r=>'<p>'+esc(r.status+' · '+r.reason)+(r.reference?' <a href="'+esc(r.reference)+'" target="_blank" rel="noreferrer">'+esc((r.authority||brief.authority||'Source')+' '+(r.clause||''))+'</a>':'')+'</p>').join('')+'</details>'
    if(f.requirements)html+='<p>'+esc(m.brief.descriptions[level]?.intent?.provider||'Local rules')+' interpretation · '+esc(f.items.find(o=>o.designDecision)?.designDecision||'Local furniture programme')+'</p>'
  }
  if(m.concepts&&!m.brief.guidedVersion){html+='<h4>'+esc(m.concepts.find(c=>c.key===m.concept)?.name||'Concept')+'</h4>'+m.concepts.map(c=>'<details><summary>'+esc(c.name)+' · '+(c.feasible?'Passed at generation':'Review required')+'</summary><p>'+esc(c.flags.join(' '))+'</p>'+(c.key.startsWith('clinical')&&c.measures?.[level]?'<p>'+c.measures[level].waitingSeats+' waiting seats · '+c.measures[level].reachableDestinations+' reachable destinations</p>':'')+(c.measures?.[level]?'<p>'+c.measures[level].desks+' desks · '+c.measures[level].seats+' chairs · '+c.measures[level].enclosedRooms+' enclosed rooms · '+c.travel.toFixed(1)+' m combined access routes</p>':'')+areaTable(c.floors[level]||{})+'</details>').join('')}
  const description=m.brief.descriptions?.[level]
  if(description?.intent)html+='<details><summary>Model decisions · '+esc(description.intent.model)+'</summary>'+description.intent.concepts.map(c=>'<p>'+esc(c.strategy+' · '+c.reason)+'</p>').join('')+f.items.filter(o=>o.designDecision).map(o=>'<p>'+esc(o.name+' · '+o.designDecision+' · '+format(o.w)+' × '+format(o.d)+' m')+'</p>').join('')+'</details>'
  for(const source of description?.research||[])html+='<p>'+esc(source.use+' · '+source.status+' · '+(source.impact||source.question||''))+(/^https:\/\//i.test(source.url||'')?' <a target="_blank" rel="noreferrer" href="'+esc(source.url)+'">'+esc(source.section)+'</a>':'')+'</p>'
  if(description?.intent?.relationships){
    const names={simultaneousUse:'Simultaneous use',sharedSupport:'Shared support',independentRoute:'Route separation',outdoorRelationship:'Outdoor relationship'}
    html+='<details><summary>Proposed activity relationships</summary>'+Object.entries(names).map(([key,label])=>'<p><b>'+label+'</b> · '+esc(description.intent.relationships[key])+'</p>').join('')+'</details>'
  }
  if(description?.programme)html+='<details><summary>AI activity programme</summary>'+description.programme.map(a=>'<p>'+esc(Object.values(a).join(' · '))+'</p>').join('')+'</details>'
  if(f.requirements){
    const names=new Set(f.items.filter(o=>o.role==='classroom').map(o=>o.id))
    const counts=[['students','student places',f.items.filter(o=>names.has(o.room)&&o.kind==='chair').length],['classes','classrooms',names.size],['cafeSeats','café seats',f.items.filter(o=>o.name==='Café seat').length]]
    html+='<p>'+counts.filter(([k])=>f.requirements[k]?.value).map(([k,label,n])=>n+' / '+esc(f.requirements[k].value)+' '+label).join(' · ')+'</p>'
  }else if(!m.legacy)html+='<p>'+programmeCounts(m).filter(q=>q.requested!=null).map(q=>q.placed+' / '+q.requested+' '+q.label).join(' · ')+'</p>'
  html+=rows.map((r,j)=>'<div class="issue">'+esc(r.message)+(r.id?'<button data-issue="'+j+'">Show object</button>':'')+'</div>').join('')
  html+='<details><summary>Occupancy and equipment</summary><p>Peak floor occupancy: '+esc(load.occupancy??'Unknown')+'. Building peak: '+esc(brief.people??'Unknown')+'; staff: '+esc(brief.staff??'Unknown')+'; visitors: '+esc(brief.visitors??'Unknown')+'.</p>'+
    load.machines.map(o=>'<p>'+esc(o.name)+' · '+esc(o.count??'?')+' × '+esc(o.mass??'?')+' kg = '+(o.count==null||o.mass==null?'unknown':(o.count*o.mass).toLocaleString()+' kg')+'</p>').join('')+
    '<p>Known equipment mass '+load.knownMass.toLocaleString()+' kg'+(load.unknown?' (incomplete)':'')+'. Slab capacity requires engineering review.</p></details>'
  const areas=floorAreas(m,level)
  if(m.use==='Hospital'){
    const required=programme(brief,level),counts=items=>items.reduce((n,o)=>(n[o.role]=(n[o.role]||0)+1,n),{})
    const wanted=counts(required),placed=counts(f.items.filter(o=>o.type==='room'))
    html+='<p>Requested / placed / shortfall · '+Object.entries(wanted).map(([role,n])=>esc(role)+' '+n+' / '+(placed[role]||0)+' / '+Math.max(0,n-(placed[role]||0))).join(' · ')+'</p>'
    if(departmentList(brief.uses[level]).includes('Wards')){const beds=f.items.filter(o=>o.kind==='bed').length,n=f.requirements?required.flatMap(r=>r.fixtures).filter(o=>o.kind==='bed').length:wardCapacity(brief.floorNeeds?.[level]);html+='<p>Beds '+n+' / '+beds+' / '+Math.max(0,n-beds)+'</p>'}
  }
  html+='<details><summary>Current floor area</summary>'+areaTable(areas)+'</details>'
  if(m.use==='Hospital')html+='<p>Jurisdiction / local requirements · '+esc(m.brief.advanced?.['City / society rules']||'Unspecified — engineering review required')+'</p>'
  if(f.hvac?.ceilingCheck){const c=f.hvac.ceilingCheck;html+='<details><summary>HVAC ceiling clearance · '+esc(c.status)+'</summary><p>'+format(c.clearHeightM)+'–'+format(c.soffitM)+' m above this floor. '+esc(c.scope)+'</p>'+c.issues.map(msg=>'<p>'+esc(msg)+'</p>').join('')+'</details>'}
  if(f.structuralBasis)html+='<details><summary>Structural calculation inputs</summary><p>Longest proposed span '+format(f.structuralBasis.maximumModelledSpanM)+' m. Known equipment gravity load '+format(f.structuralBasis.knownEquipmentDeadLoadKN)+' kN. '+esc(f.structuralBasis.assumption)+' Soil: '+esc(f.structuralBasis.soil)+'. Section capacity unverified.</p></details>'
  if(f.structuralBasis?.missingChecks)html+='<details><summary>Load path and outstanding checks</summary><p>'+esc(f.structuralBasis.checkStatus)+'</p>'+f.supports.map(o=>'<p>'+esc(o.loadPath?.join(' → '))+' · '+format(o.supportedAreaM2||0)+' m² nearest-support slab area</p>').join('')+'<p>'+esc(f.structuralBasis.missingChecks.join(' · '))+'</p></details>'
  if(areas.largestUnassigned>0)html+='<p>Largest residual region '+format(areas.largestUnassigned)+' m². '+(m.issues.some(v=>v.floor===level)?'Review placement shortfalls before assigning more activities.':'The fitted programme and circulation use only part of the confirmed floor.')+' Keep as reserve, change the brief, or explicitly choose a compact boundary.</p>'
  for(const wall of f.structuralBasis?.wallSupports||[])html+='<p>'+esc(wall.id+' · '+wall.status+' · verify opening lintels and foundation reactions')+'</p>'
  if(f.rejectedSpans?.length)html+='<p>Structure review · '+f.rejectedSpans.map(b=>esc(b.from+' to '+b.to+' omitted at '+b.reason)).join(' · ')+'. Alternative load paths require engineering.</p>'
  if(layers.structure&&f.beams?.length)html+='<p>'+f.beams.length+' proposed beam spans · review with structural engineer. '+esc(f.beams.filter(b=>b.conflict).map(b=>b.from+' to '+b.to+' crosses '+b.conflict).join('. '))+'</p>'
  for(const key of ['future','budget','style','hvac'])if(f.requirements?.[key]?.value)html+='<p>'+esc(key+' · '+f.requirements[key].value)+'</p>'
  if(f.hvac?.operation?.hours)html+='<p>'+esc([f.hvac.operation.hours,f.hvac.operation.afterHoursControl].filter(Boolean).join(' · '))+'</p>'
  if(f.activityChecks)html+='<details><summary>Activity routes</summary>'+f.activityChecks.routes.map(r=>'<p>'+esc(r.name)+' · '+r.stops.length+' stops checked</p>').join('')+f.activityChecks.flags.map(v=>'<p>'+esc(v)+'</p>').join('')+'</details>'
  if(f.programme?.journeys)html+='<details><summary>Users, activities and routes</summary>'+f.programme.journeys.map(j=>'<p><b>'+esc(j.use)+'</b> · '+esc(j.actors.join(', '))+'<br>'+esc(j.activities.join(' · '))+'<br>'+esc(j.sequence.join(' → '))+'</p>').join('')+'</details>'
  if(f.decisions)html+='<h3>Design decisions</h3>'+f.decisions.map(d=>'<p>'+esc(d)+'</p>').join('')+'<p>'+esc(f.access.issue||'Public route checked with other tenant rooms closed.')+'</p>'
  $('review-body').innerHTML=html
  $('review-body').querySelectorAll('[data-issue]').forEach(b=>b.onclick=()=>{const row=rows[+b.dataset.issue];issueFocus=selection=row.id;if(row.service)layers.services=true;const o=picked();if(o){layers[layerOf(o)]=true;if(o.w&&o.d)planViewport=[o.x-4,o.z-4,o.w+8,o.d+8]}mode='plan';world?.setView(mode,level);render();$('board').scrollIntoView({block:'nearest'})})
}
function render(){
  $('name').textContent=m.name;$('use').textContent=m.use;$('plan-caption').textContent=floor().name+' / '+(floor().brief||'Plan')
  $('projects').innerHTML=Object.entries(library.list).map(([k,v])=>'<option value="'+esc(k)+'">'+esc(v.name)+'</option>').join('');$('projects').value=library.active
  document.body.dataset.stage=stage
  const extended=stage===7&&mode==='plan'
  if(!extended)scope='floor'
  $('levels').replaceChildren(...(extended?[new Option('Whole building','all')]:[]),...m.floors.map((f,i)=>new Option(f.name,i)),...(extended?[new Option('Roof','roof')]:[]))
  $('levels').value=scope==='floor'?String(level):scope
  $('layers').innerHTML=Object.entries({architecture:'Architecture',furniture:'Furniture',structure:'Proposed structure',services:'HVAC / services',surroundings:'Surroundings'}).map(([k,title])=>'<label class="check"><input type="checkbox" data-layer="'+k+'" '+(layers[k]?'checked':'')+'>'+title+'</label>').join('')
  $('layers').querySelectorAll('input').forEach(c=>c.onchange=()=>{layers[c.dataset.layer]=c.checked;world?.setLayers(layers);select(null)})
  buttonList('objects',[...floor().items,...floor().openings,...floorStacks(m,level),...(m.core?[m.core]:[])].filter(o=>layers[layerOf(o)]).map(o=>({value:o.id,title:o.name,active:selection===o.id})),select)
  $('undo').disabled=!history.length;$('redo').disabled=!future.length
  document.querySelectorAll('[data-mode]').forEach(b=>{b.classList.toggle('active',b.dataset.mode===mode);b.disabled=b.dataset.mode!=='plan'&&!m.footprint.length})
  document.querySelectorAll('[data-add]').forEach(b=>{b.classList.toggle('active',tool===b.dataset.add);b.disabled=mode!=='plan'||b.dataset.add==='stair'&&(!!m.core||m.floors.length<2)})
  $('open-studies').hidden=stage!==6
  studies?.update()
  $('fullscreen').hidden=mode==='plan'
  $('measurement').hidden=!dimensions
  if(mode==='orbit'&&dimensions){
    const values=measurements(m,level)
    $('measurement').replaceChildren(...values.map(v=>new Option(v.name,v.id)))
    $('measurement').value=values.some(v=>v.id===(measure||selection))?(measure||selection):'floor'
  }
  $('orbit-tools').hidden=mode!=='orbit';$('layout-mode').setAttribute('aria-pressed',editing);
  $('plan-tools').hidden=mode!=='plan';$('drawing').toggleAttribute('hidden',mode!=='plan');$('world').hidden=mode==='plan';$('whole').hidden=mode!=='orbit';$('walkcontrols').hidden=mode!=='walk';$('camera-tools').hidden=mode==='plan';$('approach').hidden=$('jump').hidden=$('jump-room').hidden=mode!=='walk'
  $('camera-actions').hidden=mode!=='walk'
  $('visit-court').hidden=mode!=='walk'||level!==0||!m.courtyard
  $('street-arrival').hidden=$('return-street').hidden=$('visitor-walk').hidden=mode!=='walk'||!floor().access; $('site-view').hidden=$('street-view').hidden=mode!=='orbit';
  if(mode==='orbit'){
    const angles=['North','North-east','East','South-east','South','South-west','West','North-west']
    const current=$('site-view').value
    $('site-view').innerHTML=siteEdges(m.plot).map((edge,i)=>'<option value="'+i+'">'+angles[Math.round(edge.bearing/45)%8]+' · '+esc(edge.context)+'</option>').join('')
    $('site-view').value=current||String(m.plot.entrance)
  }
  $('jump-room').innerHTML=floor().items.filter(o=>o.type==='room').map(o=>'<option value="'+esc(o.id)+'">'+esc(o.name)+'</option>').join('')
  const unresolved=m.floors.reduce((n,f)=>n+(f.doorIssues?.length||0),0)
  $('revision').textContent=m.status+' · Engineering review required'+(unresolved?' · '+unresolved+' unresolved door checks':'')
  $('finalize').textContent=unresolved?'Save draft edition':'Save edition'
  $('editions').replaceChildren(...m.sheets.map(s=>{const b=document.createElement('button');b.textContent='Open edition '+s.edition;b.onclick=()=>showSheets(s);return b}))
  $('finalize').disabled=!m.footprint.length||(!m.legacy&&(!floor().items.length||m.issues.length>0))||(m.status.startsWith('Finalized')&&JSON.stringify(layers)===JSON.stringify(m.sheets.at(-1)?.layers))
  spanPreview=null;spanWorker?.terminate();spanWorker=null
  draw();details();review()
  renderGuide()
  const vacancy=stage===6&&mode==='plan'&&!selection&&!tool&&m.brief.target?floorAreas(m,level):null
  notice(vacancy?.remainingUnallocated>.35*vacancy?.enclosed?
    (m.generationSource||'Saved draft')+' · '+format(vacancy.remainingUnallocated)+' m² abhi khaali hai. Review mein activity, reserve ya chhota layout chunein.':stage===7?(tab==='hvac'?'Choose a zone to trace its air paths.':'Select a support to inspect its vertical path.'):tool?'Tap the top-left corner for the new '+tool+'.':mode==='plan'?'Select a room or furnishing. Drag a door or window along its wall.':mode==='walk'?'W/S to walk, A/D to sidestep. Drag to turn, or use the arrow buttons.':'Drag to orbit. Scroll or pinch to zoom.')
}
function renderGuide(){
  sessionStorage.setItem(guidedKey,JSON.stringify({stage,tab,scope,level,mode,report}))
  $('editor-steps').innerHTML=progress(stage)
  $('guide-back').textContent=stage===6?'Back · Site':stage===8?'Back · HVAC':'Back · '+({structure:'Plan',pillars:'Structure',hvac:'Pillars'}[tab])
  $('guide-next').textContent=stage===6?'Next · Engineering':stage===8?'View print sheets':({structure:'Continue to pillars',pillars:'Continue to HVAC',hvac:'Next · Review'}[tab])
  const panel=$('guide-panel')
  panel.hidden=stage===6&&!optionsOpen
  $('alternatives').hidden=stage!==6||!m.concepts
  $('tool-options').hidden=$('alternatives').hidden
  panel.innerHTML=panel.hidden?'':guideOutput(m,level,stage,tab,selection,scope,report)
  document.body.dataset.stage=stage
}
function guideTo(n,discipline='structure'){
  if(n<6)return editBrief(n)
  if(n===7&&stage!==7){
    mode='plan'
    if(!seenEngineering)planViewport=planView(m,true,level)
    seenEngineering=true
  }
  highlight=null;stage=n;tab=discipline;tool=null;optionsOpen=false
  if(n!==7)scope='floor'
  layers.structure=n===7&&tab!=='hvac'
  layers.services=n===7&&tab==='hvac'
  if(n===7&&tab==='hvac'&&!floor().climate?.zones.some(z=>z.id===selection))selection=floor().climate?.zones[0]?.id
  if(n===7&&tab==='pillars'&&!m.stacks.some(o=>o.id===selection&&o.type==='column'))selection=floor().supports?.[0]?.column
  inspectorSheet(false);tools(false);world?.setLayers(layers);world?.setView(mode,level);render()
  $('guide-panel').scrollTop=0
}
function tools(open){
  $('tool-drawer').hidden=!open
  $('toggle-tools').setAttribute('aria-expanded',String(open))
}
$('toggle-tools').onclick=()=>{tools($('tool-drawer').hidden);$('workspace-tools').open=true}
$('close-tools').onclick=()=>tools(false)
$('tool-options').onclick=()=>{tools(false);$('alternatives').click();$('guide-panel').scrollIntoView({block:'nearest'})}
$('alternatives').onclick=()=>{optionsOpen=!optionsOpen;renderGuide()}
$('edit-site').onclick=()=>editBrief(5)
$('go-review').onclick=()=>guideTo(8)
$('levels').onchange=e=>{
  const v=e.target.value
  scope=['all','roof'].includes(v)?v:'floor'
  setLevel(v==='roof'?m.floors.length-1:v==='all'?0:+v)
}
document.addEventListener('click',e=>{
  if(e.target.closest('#open-library'))return
  for(const id of ['project-menu','more'])if(!$(id).contains(e.target)||e.target.closest('button'))$(id).open=false
})
document.addEventListener('keydown',e=>{
  if(document.querySelector('dialog[open]'))return
  if(e.key==='Escape'){
    inspectorSheet(false);tools(false);optionsOpen=false;tool=null
    $('project-menu').open=$('more').open=false;renderGuide()
  }
  if(e.key==='Enter'&&e.target.closest('#drawing [data-id]'))select(e.target.closest('[data-id]').dataset.id)
})
$('guide-back').onclick=()=>stage===8?guideTo(7,'hvac'):stage===7&&tab!=='structure'?guideTo(7,tab==='hvac'?'pillars':'structure'):guideTo(stage-1)
$('guide-next').onclick=()=>stage===8?$('print-draft').click():stage===7&&tab!=='hvac'?guideTo(7,tab==='structure'?'pillars':'hvac'):guideTo(stage+1)
$('editor-steps').onclick=e=>{const b=e.target.closest('[data-step]');if(b)guideTo(+b.dataset.step)}
$('guide-panel').onclick=e=>{
  const d=e.target.closest('button')?.dataset
  if(!d)return
  if(d.report){report=d.report;renderGuide();$('guide-panel').scrollTop=0;return}
  if(d.span){
    const [i,j]=d.span.split('-').map(Number)
    scope='floor';mode='plan';setLevel(i);guideTo(7,'structure')
    highlight=floor().beams[j];planViewport=planView(m,true,level);draw();return
  }
  if('hide' in d){optionsOpen=false;renderGuide()}
  if('jump' in d){
    scope='floor';setLevel(+d.jump);mode='plan'
    guideTo(d.dest==='plan'?6:7,d.dest)
    select(d.focus||null)
    const o=picked()
    if(o?.w&&o.d){planViewport=[o.x-4,o.z-4,o.w+8,o.d+8];draw()}
    return
  }
  if('shorter' in d){
    if(mode!=='plan')return notice('Choose 2D plan to compare proposed positions.',true)
    const output=$('span-output'),task=new Worker(new URL('./layout-worker.js',import.meta.url),{type:'module'})
    spanWorker=task
    e.target.disabled=true
    output.textContent='Checking spans, openings and access on every floor…'
    const finish=({option,error})=>{
      task.terminate()
      if(task!==spanWorker||!output.isConnected)return
      spanWorker=null
      if(!option||option.designId!==m.analysis.designId){
        output.textContent=error||'No shorter clear alternative found. Review the framing with an engineer.'
        return
      }
      spanPreview=option
      e.target.hidden=true
      output.innerHTML='<p>Preview · '+format(option.before)+' → '+format(option.after)+' m with '+option.added.length+' extra lines. Gold markers show proposed 380 mm square sections. The '+format(option.target)+' m target is a planning preference. Capacity unknown.</p><button data-span-apply>Apply support option</button> <button data-span-dismiss>Cancel</button>'
      draw()
      output.scrollIntoView({block:'nearest'})
    }
    task.onmessage=({data})=>finish(data)
    task.onerror=()=>finish({error:'Could not compare supports. Current design kept.'})
    task.postMessage({spanModel:snapshot(m)})
    return
  }
  if('spanDismiss' in d){render();return}
  if('spanApply' in d){
    const choice=spanPreview
    if(!choice||choice.designId!==m.analysis.designId)return notice('Design changed. Compare spans again.',true)
    if(commit(()=>{
      m.stacks.push(...choice.added)
      m.supportOptions={...m.supportOptions,spanComparison:{beforeM:choice.before,afterM:choice.after,added:choice.added.map(o=>o.id),scope:'Planning geometry only. Verify sections, gravity, lateral system and foundations.'}}
    },{all:true})){selection=choice.added[0].id;guideTo(7,'pillars')}
    return
  }
  if('reserve' in d){
    const a=floorAreas(m,level,true)
    if(a.largestUnassigned<=0)return
    commit(()=>{
      if(a.reserve)delete floor().expansionReserve
      else floor().expansionReserve={rings:a.largestRegion,source:'Owner selection'}
    },{validate:false})
    return
  }
  if('compact' in d){
    editBrief(5)
    const select=document.querySelector('[name=boundaryMode]')
    select.value='compact'
    for(const type of ['input','change'])select.dispatchEvent(new Event(type,{bubbles:true}))
    document.querySelector('[name=boundaryMode]').scrollIntoView({block:'center'})
    return
  }
  if(d.edit){guideTo(+d.edit);if(+d.edit===4)document.querySelector('[data-goto="'+level+'"]')?.click();if(+d.edit===5){const field=document.querySelector('[data-tech="'+(d.tech||'Report reference')+'"]');if(field){for(let p=field;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;field.focus()}}}
  if(d.discipline)guideTo(7,d.discipline)
  if(d.column||d.zone){select(d.column||d.zone);inspectorSheet(false)}

  if(d.download){
    const copy=structuredClone(m)
    for(const l of copy.brief.levels||[])delete l.removed
    delete copy.brief.shelved
    copy.sheets=[]
    const data=d.download==='engineering'?{version:1,revision:m.analysis?.revision,units:'m',origin:'plot',analysis:m.analysis,ruleAudit:m.ruleAudit,stacks:m.stacks,levels:m.floors.map(f=>({id:f.id,supports:f.supports,services:f.climate})),schedule:m.schedule}:copy
    const link=document.createElement('a')
    link.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
    link.download='Cedar-'+d.download+'-r'+(m.analysis?.revision||1)+'.json'
    link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000)
  }
  if(d.alternative){
    const worker=new Worker(new URL('./layout-worker.js',import.meta.url),{type:'module'})
    const token=sceneRevision
    notice('Checking alternative…')
    worker.onmessage=({data})=>{
      worker.terminate()
      if(token!==sceneRevision)return notice('The design changed. Choose the option again.')
      if(data.error||data.project.concept!==d.alternative)return notice(data.error||'Option has unresolved fit constraints.',true)
      commit(()=>{replace(snapshot(data.project));selection=null},{validate:false})
    }
    worker.onerror=()=>{worker.terminate();notice('Could not fit this option.',true)}
    worker.postMessage({plot:m.plot,brief:{...m.brief,concept:d.alternative},previous:snapshot(m)})
  }
}
$('guide-panel').onsubmit=e=>{
  e.preventDefault()
  const form=e.target
  if(form.matches('.pillar-form')){
    const values=Object.fromEntries(new FormData(form))
    let key
    if(commit(()=>{key=setPillar(m,{...values,id:form.dataset.column},level)},{all:true}))select(key)
    return
  }
  if(form.id==='frame-case'){
    const inputs=Object.fromEntries(new FormData(form))
    commit(()=>{m.frameInputs=inputs},{validate:false})
    const result=m.analysis.frame
    if(result)notice(result.issue||result.status,!!result.issue)
    return
  }
  const inputs=Object.fromEntries([...new FormData(form)].filter(([,v])=>v!=='').map(([k,v])=>[k,+v]))
  commit(()=>{(floor().climateInputs??={})[form.dataset.id]=inputs},{validate:false})
}
$('guide-panel').onchange=async e=>{
  const t=e.target,file=t.files?.[0]
  if(t.id==='zone-select'||t.id==='pillar-select'){select(t.value);return}
  if(!file)return
  const token=sceneRevision
  try{
    if('schedule'in t.dataset){
      const data=JSON.parse(await file.text())
      if(data.origin!=='plot'||!Array.isArray(data.rows)||data.rows.length>3000)throw Error('Expected schedule origin plot and bounded rows.')
      const errors=checkSchedule(m,data)
      if(token===sceneRevision){
        const prior=snapshot(m)
        m.schedule=data;m.scheduleStatus=errors.length?'Needs attention':'Checked for listed cases · reported axial only'
        try{save();history.push(prior);future=[];render()}catch(e){replace(prior);throw e}
        notice(errors.join(' · ')||'Imported schedule · verification pending',!!errors.length)
      }
    }else if('record'in t.dataset){
      const ref=await saveAttachment(file)
      if(token!==sceneRevision)return
      m.reviewRecord={ref,revision:m.analysis?.revision,scope:tab==='hvac'?'HVAC':'Structure',status:'Missing evidence · reviewer identity and signature unverified'}
      save();render()
    }
  }catch(error){notice(error.message,true)}
}
function showSheets(s){
  $('sheet-title').textContent=m.name+' / Edition '+s.edition
  const pick=$('sheet-level')
  pick.replaceChildren(new Option('All floors','all'),...s.model.floors.map((f,i)=>new Option(f.name,i)))
  pick.onchange=()=>{
    const pages=s.model.floors.map((_,i)=>pick.value==='all'||+pick.value===i?blueprint(s.model,i,s.layers):'').join('')
    $('sheet-preview').innerHTML=$('print-root').innerHTML=pages
  }
  pick.onchange();if(!$('sheet-dialog').open)$('sheet-dialog').showModal()
}
$('close-sheets').onclick=()=>$('sheet-dialog').close()
$('print-draft').onclick=()=>showSheets({edition:'Draft',model:m,layers})
$('print-sheets').onclick=()=>window.print()
$('finalize').onclick=()=>{
  const problems=m.floors.flatMap((_,i)=>assess(m,i).map(problem=>({...problem,floor:i})))
  if(problems.length){$('sheet-dialog').close();const issue=problems[0];setLevel(issue.floor);selection=issueFocus=issue.id;const obj=picked();if(obj)layers[layerOf(obj)]=true;render();notice('Review '+floor().name+' before finalizing. '+issue.message,true);return}
  const status=m.status,edition=m.sheets.length+1;m.status=(m.floors.some(f=>f.doorIssues?.length)?'Draft edition ':'Finalized edition ')+edition
  const s={edition,model:snapshot(m),layers:{...layers}}
  m.sheets.push(s)
  try{save();render();showSheets(s)}catch(e){m.sheets.pop();m.status=status;notice(e.message,true)}
}
$('undo').onclick=()=>{cancelLayout();restore(history,future)};$('redo').onclick=()=>{cancelLayout();restore(future,history)}
$('projects').onchange=e=>{const previous=library.active;library.active=e.target.value;try{save();location.reload()}catch(error){library.active=previous;render();notice(error.message,true)}}
$('import-project').onclick=()=>$('project-file').click()
$('project-file').onchange=async e=>{
  const previous=library.active,k=id()
  try{
    const project=JSON.parse(await e.target.files[0].text())
    if(project.version!==3||!project.floors?.length||!Array.isArray(project.sheets))throw Error('Choose a Cedar Studio v3 project.')
    for(const [i] of project.floors.entries()){assess(project,i);planMarkup(project,i,{layers})}
    if(project.brief?.guidedVersion){
      // Re-evaluate imported results from geometry. Imported professional
      // claims cannot supply a local analysis or authenticate a signature.
      const snapshotBefore=snapshot(project)
      delete snapshotBefore.analysis
      delete project.analysis
      storeSystems(project,snapshotBefore)
      if(project.schedule)project.scheduleStatus='Outdated'
      if(project.reviewRecord)project.reviewRecord.status='Outdated'
    }
    library.list[k]=project;library.active=k;save();sessionStorage.removeItem('cedar-editing');location.reload()
  }catch(error){library.active=previous;delete library.list[k];notice(error.message,true)}
}
function saveNewProject(project){
  const previous=library.active,k=id();library.list[k]=project;library.active=k
  try{save();location.reload()}catch(e){library.active=previous;delete library.list[k];throw e}
}
$('new').onclick=()=>openSetup(null,saveNewProject)
$('project-menu').ontoggle=()=>{
  if(!$('project-menu').open)return
  const drafts=unfinishedProjects(),picker=$('resume-draft')
  picker.replaceChildren(new Option('Resume draft…',''),...drafts.map(d=>new Option(d.label,d.key)))
  picker.hidden=!drafts.length
}
$('resume-draft').onchange=e=>{
  const key=e.target.value
  if(!isNewDraft(key))return
  $('project-menu').open=false
  openSetup(null,saveNewProject,key)
}
function editBrief(start){openSetup(m,project=>{
  if(!commit(()=>{replace({...snapshot(project),studies:m.studies});level=Math.min(level,m.floors.length-1);selection=null;stage=6;scope='floor';planViewport=null},{validate:false}))throw Error($('hint').textContent)
  world?.setView(mode,level)
},library.active,start)}
$('edit-brief').onclick=()=>editBrief(1)
document.querySelectorAll('[data-add]').forEach(b=>b.onclick=()=>{tool=tool===b.dataset.add?null:b.dataset.add;render()})
document.querySelector('[data-add]').closest('details').ontoggle=e=>{architect=e.target.open;draw()}
function actOnDrag(model,g,p){
  const r=objectById(model,level,g.key),snap=n=>Math.round(n*20)/20,dx=p[0]-g.start[0],dz=p[1]-g.start[1]
  if(!r){const wall=wallList(model,level).find(w=>w.id===g.key);shiftPartition(model,level,wall,snap(['East','West'].includes(wall.side)?dx:dz));return}
  if(['door','window'].includes(r.type)){
    const w=wallList(model,level).find(w=>w.id===r.wall);moveOpening(model,level,r,g.at+projection(p,w.p,w.q)-projection(g.start,w.p,w.q));return
  }
  const x=snap(g.x+dx),z=snap(g.z+dz)
  if(r.type==='room')translateRoom(model.floors[level],r,x,z);else Object.assign(r,{x,z})
}
$('drawing').onpointerdown=e=>{
  if(drag||mode!=='plan')return
  const p=svgPoint($('drawing'),e)
  const node=e.target.closest('[data-id],[data-wall]')
  const load=m.brief.loads?.find(o=>o.id===$('locate-load')?.value)
  if(stage===7&&!spacePan()&&!planPan){
    if(load){
      if(!contains(floorOutline(m,level),p))return notice('Choose a position inside the floor.',true)
      commit(()=>{[load.x,load.z]=p.map(round);m.brief.revision++;delete m.brief.proposal;delete m.brief.designTrace},{validate:false});return
    }
    if(node?.dataset.id){
      const id=node.dataset.id
      if(m.stacks.some(o=>o.id===id&&o.type==='column')){tab='pillars';layers.structure=true;layers.services=false}
      select(floor().items.find(o=>o.id===id)?.room||id);return
    }
  }
  if(spacePan()||planPan||(!node&&!tool)){
    drag={pan:true,pointer:e.pointerId,view:(planViewport||planView(m)).slice(),screen:[e.clientX,e.clientY]}
    $('drawing').classList.add('panning');$('drawing').setPointerCapture(e.pointerId);return
  }
  if(tool){
    drag={place:true,pointer:e.pointerId,start:p,screen:[e.clientX,e.clientY]};$('drawing').setPointerCapture(e.pointerId);return
  }
  selection=node?.dataset.id??node?.dataset.wall??null;issueFocus=null
  const r=picked(),w=getWall()
  if(r?.locked){notice('Engineer geometry is locked.',true);return}
  if(r||w){drag={pointer:e.pointerId,key:selection,start:p,x:r?.x,z:r?.z,at:r?.at,screen:[e.clientX,e.clientY]};$('drawing').setPointerCapture(e.pointerId)}
  render()
}
$('drawing').onpointermove=e=>{
  if(!drag||drag.pointer!==e.pointerId)return
  if(drag.place){drag.moved||=Math.hypot(e.clientX-drag.screen[0],e.clientY-drag.screen[1])>4;return}
  if(drag.pan){const k=$('drawing').getScreenCTM().a;planViewport=[drag.view[0]-(e.clientX-drag.screen[0])/k,drag.view[1]-(e.clientY-drag.screen[1])/k,...drag.view.slice(2)];draw();return}
  if(!drag.moved&&Math.hypot(e.clientX-drag.screen[0],e.clientY-drag.screen[1])<3)return
  drag.moved=true
  const preview=snapshot(m)
  try{actOnDrag(preview,drag,svgPoint($('drawing'),e));validateGeometry(preview,level);const reports=assess(preview,level),report=reports.find(a=>a.id===selection)||reports.find(a=>!issues.some(prior=>prior.id===a.id&&prior.message===a.message))
    draw(preview,!!report);notice(report?.message||'Release to save this position.',!!report)}
  catch(err){draw(preview,true);notice(err.message,true)}
}
$('drawing').onpointerup=e=>{
  if(!drag||drag.pointer!==e.pointerId)return
  const g=drag;drag=null;$('drawing').classList.remove('panning')
  if(g.place){
    if(g.moved)return
    const p=g.start
    const key=id(),r={id:key,type:tool,name:{room:'Room',wall:'Wall',stair:'Stair core'}[tool],x:round(p[0]),z:round(p[1]),w:4,d:tool==='wall'?0:tool==='stair'?10:3}
    commit(()=>{if(tool==='stair')m.core=r;else floor().items.push(r);if(tool==='room')floor().openings.push({id:key+'-door',name:'Room door',leaf:true,type:'door',wall:key+'-North',at:2,size:1.2,hinge:'Left'});selection=key;tool=null},{all:r.type==='stair'});return
  }
  if(!g.pan&&!g.moved&&stage===6)inspectorSheet(true)
  if(g.moved)commit(()=>actOnDrag(m,g,svgPoint($('drawing'),e)),{all:m.stacks.includes(picked())||m.core===picked()})
}
const cancelPlan=()=>{drag=null;$('drawing').classList.remove('panning');draw()}
$('drawing').onpointercancel=cancelPlan
pinchViewport($('drawing'),()=>planViewport||planView(m),v=>{planViewport=v;draw()},cancelPlan)
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=async()=>{
  if(b.dataset.mode==='plan'&&viewer.active())await viewer.exit()
  cancelLayout();editing=false;mode=b.dataset.mode;tool=null;render()
  if(mode!=='plan'&&!world){try{loading??=import('./world.js');const {createWorld}=await loading;world??=createWorld($('world'),m,i=>{level=i;selection=null;issues=assess(m,i);render()},layoutHooks)}
  catch(e){mode='plan';render();notice('3D requires WebGL2. '+e.message,true);return}}
  world?.setLayers(layers);world?.setView(mode,level,true);world?.traceAir(layers.services?selection:null,level)
})
let dimensions=false,editing=false,pending=null,sceneRevision=0,measure=null
function cancelLayout(){
  if(pending)world?.preview(m)
  delete $('board').dataset.layoutFeedback;pending=null;$('cancel-layout').hidden=$('apply-layout').hidden=true
}
function previewLayout(action,dx,dz){
  const draft=snapshot(m),r=objectById(draft,level,selection)
  if(!r||r.type!=='room')return
  const snap=n=>Math.round(n*10)/10
  let error=''
  try{
    if(action==='Move'){
      const adjacent=floor().items.find(o=>o.type==='room'&&o.id!==r.id&&overlaps(o,r,.001))
      if(adjacent)throw Error('Shared partition with '+adjacent.name+'. Resize the shared wall instead.')
      translateRoom(draft.floors[level],r,snap(r.x+dx),snap(r.z+dz))
    }else shiftPartition(draft,level,wallList(draft,level).find(w=>w.owner===r.id&&w.side===(action==='Width'?'East':'South')),snap(action==='Width'?dx:dz))
    validateGeometry(draft,level)
    const hit=floorStacks(draft,level).find(o=>overlaps(o.type==='lift'?{...o,d:o.d+1.4}:o,r))
    if(hit)throw Error(r.name+' conflicts with '+hit.name+' or its approach.')
    const access=assess(draft,level).find(a=>!issues.some(old=>old.id===a.id&&old.message===a.message))
    if(access)throw Error(access.message)
    const routes=model=>{const g=network(model,level);return [...g.routes,...(g.extract?.routes||[])].flatMap(r=>r.issues)}
    const previous=new Set(routes(m))
    const clash=routes(draft).find(issue=>!previous.has(issue))
    if(clash)throw Error(clash)
  }catch(e){error=e.message}
  pending={draft,error,conflict:error&&floor().items.concat(m.stacks).find(o=>o.id!==r.id&&error.includes(o.name))?.id};world.preview(draft)
  $('board').dataset.layoutFeedback=error||roomClear(r)+' clear';
  $('cancel-layout').hidden=$('apply-layout').hidden=false;$('apply-layout').disabled=!!error
  notice(error||r.name+' · '+roomClear(r)+' clear · Apply to save.',!!error)
}
const layoutHooks={state:()=>({dimensions,editing,selected:selection,measure,invalid:!!pending?.error,conflict:pending?.conflict,revision:sceneRevision}),preview:previewLayout,cancel:cancelLayout,pick:key=>{cancelLayout();select(key)}}
$('measurement').onchange=e=>{measure=e.target.value;const r=objectById(m,level,measure);if(r)select(r.id)}
$('dimensions').onclick=()=>{dimensions=!dimensions;$('dimensions').setAttribute('aria-pressed',dimensions);render()}
$('layout-mode').onclick=()=>{cancelLayout();editing=!editing;render();if(editing)notice('Select a room, then drag Move, Width or Depth.')}
$('cancel-layout').onclick=()=>{cancelLayout();render()}
$('apply-layout').onclick=()=>{if(!pending||pending.error)return;const draft=pending.draft;cancelLayout();commit(()=>replace(draft))}
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&pending){cancelLayout();render()}})
$('street-view').onclick=()=>{world?.streetView();$('site-view').value=String(m.plot.entrance)}
$('site-view').onchange=e=>world?.streetView(Number(e.target.value))
$('visit-court').onclick=()=>{if(!world?.walkRoute('court'))notice('No clear approach to the courtyard door.',true)}
$('street-arrival').onclick=()=>world?.streetArrival()
$('return-street').onclick=()=>{if(!world?.returnStreet())notice('Visit a room first to trace its route back to the street.',true)}
$('visitor-walk').onclick=()=>{const result=world?.walkRoute($('jump-room').value);notice(result?'Street approach → '+result:'No clear street route to this room.',!result)}
$('approach').onclick=()=>world?.jumpRoom($('jump-room').value,true)
$('jump').onclick=()=>world?.jumpRoom($('jump-room').value)
$('reset-camera').onclick=()=>world?.setView(mode,level)
$('whole').onclick=e=>e.target.textContent=world.whole()?'Isolate level':'Show all levels'
$('eye').onclick=e=>e.target.textContent=world.camera()?'Third person':'Eye level'
for(const ev of ['keydown','keyup'])window.addEventListener(ev,e=>{if(mode==='walk'&&!e.target.matches('input,textarea,select')&& !$('wizard').open&& !$('sheet-dialog').open&&['a','d','w','s','ArrowLeft','ArrowRight','ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();world?.key(e.key,ev==='keydown')}})
document.querySelectorAll('[data-key]').forEach(b=>{b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);world?.key(b.dataset.key,true)};b.onpointerup=b.onpointercancel=()=>world?.key(b.dataset.key,false)})
initModels()
studies=initStudies({
  state:()=>({m,i:level,selection,mode,world,revision:sceneRevision}),
  view:async next=>{if(next!==mode)await document.querySelector('[data-mode="'+next+'"]').onclick()},
  focus:key=>{selection=issueFocus=key;layers.architecture=layers.furniture=true;const o=picked();if(o?.w)planViewport=[o.x-3,o.z-3,o.w+6,o.d+6];else planViewport=null;render()},
  apply:next=>commit(()=>replace(next),{all:true}),
  record:data=>{
    const before=m.studies
    try{m.studies={...before,...data};save()}
    catch(e){m.studies=before;throw e}
  }
})
if(m.brief.guidedVersion&&(!m.analysis||m.analysis.ruleVersion!==ruleVersion||!m.ruleAudit))storeSystems(m,snapshot(m))
else if(m.brief.guidedVersion)m.ruleAudit=ruleAudit(m)
issues=assess(m,level);render()
try{if(!fresh)$('saveState').textContent='Saved on this device'}catch(e){notice(e.message,true)}
$('open-library').onclick=()=>{$('wizard').close();$('project-menu').open=true;$('projects').focus()}
const resume=sessionStorage.getItem('cedar-editing')
if(isNewDraft(resume))openSetup(null,saveNewProject,resume)
else if(fresh)openSetup(null,saveNewProject,unfinishedProjects()[0]?.key)
else if(resume===library.active)editBrief()
else if(['orbit','walk'].includes(savedView.mode))document.querySelector('[data-mode="'+savedView.mode+'"]').click()
if(entryError)notice(entryError,true)
