import {siteEdges} from './public-route.js'
import {esc} from './ui.js'
// One canonical unit per measured field. Blank values stay unknown.
const groups={
  'Analysis inputs · documented cases only':{'Combination ID':'text','Combination source':'text','D factor':'number','L factor':'number','Roof factor':'number','Equipment factor':'number','Weather source':'text','Envelope and shading':'text','Ventilation design source':'text','Slab kN/m²':'number','Finishes kN/m²':'number','Fixed services kN/m²':'number','Wall kN/m':'number','Imposed kN/m²':'number','Roof kN/m²':'number','Beam case kN/m':'number','Beam EI kN m²':'number','Planning bay target (m)':'number','Local rule evidence':'file'},
  'Plot and levels':{'Slope (%)':'number','Downslope direction':'text','Site elevation above road (m)':'signed','Trees, poles and obstructions':'text'},
  'Ground and soil':{'Soil type':'text','Report reference':'text','Report date':'date','Borehole depth (m)':'number','Soil layers (from m, to m, material per line)':'layers','Reported allowable bearing (kPa)':'number','Groundwater depth (m)':'number','Groundwater reference level':'text','Observation date':'date','Proposed excavation depth (m)':'number','Basement intent':'text','Engineer proposed founding depth (m)':'number','Soil report':'file'},
  'Authority and limits':{'City':'text','Society or cantonment':'text','Permitted land use':'text','Height limit (m)':'number','Coverage limit (%)':'number','Parking provision':'text','Fire provisions':'text','Seismic information':'text','Applicable document, clause and conditions':'text'},
  'Needs and loads':{'Parking spaces':'integer','Future floors':'integer','Floor load assumptions and sources':'text','Roof load assumptions and sources':'text','Structural system':'text'},
  'Budget and style':{'Total budget':'number','Currency':'text','Style preferences':'text','Priorities':'text','Reference image':'file'},
  'Services':{'Overhead tank capacity (L)':'number','Overhead tank location':'text','Underground tank capacity (L)':'number','Underground tank location':'text','Bore water':'text','Solar':'text','Generator':'text','UPS':'text','HVAC':'text','Power':'text','Plumbing':'text','Drainage':'text'}
}
const technicalChoices={
  'Style preferences':['Durable, washable finishes','A practical starting point for cleaning and maintenance.'],
  Priorities:['Accessible routes and low maintenance','These priorities can be reviewed before choosing a fit-out.'],
  Drainage:['Separate rainwater and sanitary routes','Reserve routes for both networks pending an engineer’s levels and discharge survey.'],
  Plumbing:['Group wet fixtures near service risers','Shorter routes simplify coordination across levels.'],
  HVAC:['Separate operating zones by floor use','Independent controls can support different hours. Confirm system capacity with the engineer.'],
  Power:['Separate essential and general circuits','Identify critical equipment before selecting supplies.'],
  UPS:['Back up essential controls and IT','Confirm equipment demand and runtime before specifying capacity.'],
  Solar:['Reserve an accessible roof area','Confirm shading, roof loads and connections before specifying an array.'],
  Generator:['Review essential-load standby supply','The operator and electrical engineer should agree which loads require backup.'],
  'Basement intent':['No basement in the initial concept','Confirm the brief before reserving excavation or a ramp.']
}
export function technicalSuggestion(key){
  const choice=technicalChoices[key]
  if(choice)return {value:choice[0],reason:choice[1]}
  if(/tank|generator|UPS|equipment|mass|footprint/i.test(key))return {reason:'Use the equipment schedule and manufacturer data. Confirm the location with the project engineer.'}
  if(/soil|layer|borehole|bearing|groundwater|founding|observation|report/i.test(key))return {reason:'Use the dated geotechnical report. Record its units, test or observation reference, and author.'}
  if(/setback|height limit|coverage|authority|fire|parking provision|land use|seismic/i.test(key))return {reason:'Check the applicable authority document, scheme and amendments. Record the clause and its applicability.'}
  if(/budget|currency|priorit|parking spaces|future floors/i.test(key))return {reason:'Confirm this programme or budget decision with the owner.'}
  return {reason:'Confirm against the site survey or responsible project specialist and record its source.'}
}
export function technicalIssues(v={}){
  const errors=[]
  const ranges=[]
  for(const line of (v['Soil layers (from m, to m, material per line)']||'').split('\n').filter(x=>x.trim())){
    const parts=line.split(',').map(x=>x.trim()),a=+parts[0],b=+parts[1]
    if(!parts[0]||!parts[1]||!parts[2]||!Number.isFinite(a+b)||a<0||b<=a||ranges.some(([x,y])=>a<y&&b>x))errors.push('Verify layer depths, units in metres and overlapping layers.')
    else ranges.push([a,b])
  }
  if(v['Groundwater depth (m)']&&!v['Groundwater reference level'])errors.push('Groundwater measurement needs a reference level.')
  if(v['Groundwater depth (m)']&&!v['Observation date'])errors.push('Groundwater observation date outstanding.')
  if(v['Reported allowable bearing (kPa)']&&!v['Report reference'])errors.push('Bearing pressure needs its report reference.')
  return [...new Set(errors)]
}
export function technicalSummary(v={}){
  const important=['Report reference','Borehole depth (m)','Reported allowable bearing (kPa)','Groundwater depth (m)','Applicable document, clause and conditions','Roof load assumptions and sources']
  return [...technicalIssues(v),...important.filter(k=>!v[k]).map(k=>k+' unknown')]
}
export function technicalForm(brief,plot,guided=false){
  const v=brief.technical||{}
  const edgeSummary=siteEdges(plot).map((edge,i)=>{
    const prev=plot.points[(i+plot.points.length-1)%plot.points.length],p=edge.p,q=edge.q
    const a=[prev[0]-p[0],prev[1]-p[1]],b=[q[0]-p[0],q[1]-p[1]]
    const angle=Math.atan2(Math.abs(a[0]*b[1]-a[1]*b[0]),a[0]*b[0]+a[1]*b[1])*180/Math.PI
    const direction=['N','NE','E','SE','S','SW','W','NW'][Math.round(edge.bearing/45)%8]
    return '<p><button type="button" data-edit-edge="'+i+'">Side '+(i+1)+' · '+direction+'</button> '+edge.length.toFixed(2)+' m · angle between sides '+angle.toFixed(1)+'° · '+esc(edge.context)+'</p>'
  }).join('')
  const control=(k,type)=>{
    const key=esc(k),attrs=' data-tech="'+key+'"',value=esc(v[k]?.name??v[k]??'')
    const input=type==='layers'?'<textarea'+attrs+'>'+value+'</textarea>':type==='file'?'<input type="file" '+attrs+' accept="'+(/report|evidence/i.test(k)?'.pdf':'image/*')+'"><small>'+value+' · Local attachment, interpretation pending</small>':'<input'+attrs+' type="'+(['signed','integer'].includes(type)?'number':type)+'" '+(['number','integer'].includes(type)?'min="0" ':'')+(type==='integer'?'step="1"':'step="any"')+' value="'+value+'" placeholder="Unknown">'
    return '<div><label>'+key+input+'</label><button type="button" data-fact="'+key+'">Let Cedar suggest</button><div role="status" data-tech-offer></div></div>'
  }
  const owner=new Set(['City','Society or cantonment','Groundwater depth (m)','Soil report','Future floors','Total budget','Currency','HVAC','Style preferences'])
  return '<fieldset>'+(guided?'':'<legend>Site, soil &amp; engineering details</legend><output data-tech-summary>'+esc(technicalSummary(v).join(' · ')||'Report verification pending')+'</output>')+'<p>'+plot.points.length+' entered corners · north '+esc(plot.north)+'° <button type="button" data-edit-site>Edit plot and surroundings</button></p><details><summary>Measured sides and angles</summary>'+edgeSummary+'</details>'+
    Object.entries(groups).map(([name,fields])=>{
      const content=Object.entries(fields).filter(([k])=>!guided||!owner.has(k)).map(([k,t])=>control(k,t)).join('')
      return guided?'<h3>'+name+'</h3><div class="owner-grid">'+content+'</div>':'<details><summary>'+name+'</summary>'+content+'</details>'
    }).join('')+
    (!guided||brief.machines?.length||/Hospital|Clinic/.test(brief.buildingKind)?equipmentForm(brief):'')+'<details><summary>Surroundings and per-edge restrictions</summary><small>Entered setbacks change the buildable envelope. Other restrictions are recorded for review.</small>'+plot.edges.map((edge,i)=>'<p>Side '+(i+1)+' · '+esc(edge.context)+' · '+esc(edge.width??'unknown')+' m road width</p>'+['Setback (m)','Noise, drain and privacy'].map(k=>control('Side '+(i+1)+' '+k,k.startsWith('Setback')?'number':'text')).join('')).join('')+'</details><p role="status" data-fact-help></p></fieldset>'
}
export async function saveAttachment(file){
  const db=await new Promise((resolve,reject)=>{
    const r=indexedDB.open('cedar-project-attachments',1)
    r.onupgradeneeded=()=>r.result.createObjectStore('files')
    r.onerror=()=>reject(r.error);r.onsuccess=()=>resolve(r.result)
  })
  const id=crypto.randomUUID()
  try{await new Promise((resolve,reject)=>{const txn=db.transaction('files','readwrite');txn.objectStore('files').put(file,id);txn.oncomplete=resolve;txn.onabort=()=>reject(txn.error)})}finally{db.close()}
  return id
}
export function equipmentForm(brief){
  return '<details><summary>Heavy equipment by level · load input</summary>'+ (brief.machines||[]).map((o,i)=>'<fieldset><legend>Equipment '+(i+1)+'</legend><label>Level<select data-machine="floor" data-row="'+i+'">'+brief.uses.map((_,j)=>'<option value="'+j+'" '+(o.floor===j?'selected':'')+'>'+(j?'Level '+j:'Ground')+'</option>').join('')+'</select></label>'+Object.entries({name:'Name',count:'Quantity',mass:'Mass per unit (kg)',location:'Location or room',w:'Footprint width (m)',d:'Footprint depth (m)'}).map(([k,label])=>'<label>'+label+'<input data-machine="'+k+'" data-row="'+i+'" '+(['name','location'].includes(k)?'maxlength="140"':'type="number" min="'+(k==='mass'?0:k==='count'?1:.01)+'" step="'+(k==='count'?1:'any')+'"')+' value="'+esc(o[k]??'')+'" placeholder="Unknown"></label><button type="button" data-measure-help="'+esc(label)+'">Let Cedar suggest</button>').join('')+'<button type="button" data-remove-machine="'+i+'">Remove equipment entry</button></fieldset>').join('')+'<button type="button" data-add-machine>Add equipment</button></details>'
}
