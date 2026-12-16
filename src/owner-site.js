import {esc,options} from './ui.js'
import {floorName} from './design.js'
import {technicalForm} from './technical-form.js'
import {occupancy} from './pakistan.js'

const surfaces={Sand:'Ret ya chhotay danay',Clay:'Chikni mitti',Gravel:'Bajri',Rock:'Pathar',Fill:'Bharao',Mixed:'Mili juli satah'}

const items=['Water tank','Generator','Server rack','Battery bank','HVAC plant','Solar','Aquarium','Safe','Gym equipment','Heavy storage','Medical machine','Other']
const select=(values,v)=>'<option value="">Pata nahi</option>'+options(values,v)
const num=(n)=>Number.isFinite(n)?Number(n.toFixed(5)):''
export function loadProblem(loads,floors){
  const seen=new Set()
  for(const o of loads){
    if(!o.id||seen.has(o.id))return 'Duplicate equipment ID. Review the items.'
    seen.add(o.id)
    if(!o.type?.trim()||!['Roof',...floors.map((_,i)=>floorName(i))].includes(o.level))return 'Select the equipment and a current floor.'
    if(!Number.isInteger(o.count)||o.count<1||o.count>500)return 'Quantity must be between 1 and 500.'
    if(o.mass!=null&&(!Number.isFinite(o.mass)||o.mass<=0||!Number.isFinite(o.mass*o.count)))return 'Operating mass must be above zero. Leave it blank for unknown.'
    if((o.x==null)!==(o.z==null)||[o.x,o.z].some(n=>n!=null&&!Number.isFinite(n)))return 'Give both position coordinates, or leave both blank.'
    if([o.w,o.d].some(n=>n!=null&&(!Number.isFinite(n)||n<=0)))return 'Footprint dimensions must be positive.'
  }
}
export function loadTotal(o){
  return o.mass>0&&o.count>0&&Number.isInteger(o.count)?num(o.mass*o.count)+' kg · '+num(o.mass*o.count*.00980665)+' kN operating weight':'Operating weight unknown'
}
export function loadCard(o,j,b){
  const attr=k=>' data-load="'+k+'" data-row="'+j+'"'
  const input=(k,title,kind='number',v=o[k])=>`<label>${title}<input ${attr(k)} type="${kind}" ${kind==='number'?'step="'+(k==='count'?'1':'any')+'" '+(['x','z'].includes(k)?'':'min="'+(k==='count'?1:0)+'"'):'maxlength="120"'} value="${esc(v)}" placeholder="Unknown"></label>`
  return `<section class="load-card"><div class="choices"><b>Heavy item ${j+1}</b><button type="button" data-remove-load="${j}">Remove</button></div>
    <div class="owner-grid">${input('type','Item','text')}<label>Floor<select ${attr('level')}>${options(['Roof',...b.uses.map((_,i)=>floorName(i))],o.level)}</select></label>
    ${input('count','Quantity')}<div class="unit-pair">${input('mass','Full operating mass each','number',num(o.massUnit==='t'&&o.mass!=null?o.mass/1000:o.mass))}<label>Unit<select ${attr('massUnit')}>${options(['kg','t'],o.massUnit)}</select></label></div></div>
    <output data-total="${j}">${loadTotal(o)}</output>
    <div class="owner-grid">${input('x','X position (m)')}${input('z','Z position (m)')}</div>
    <details><summary>Contact & mounting</summary><div class="owner-grid">${input('w','Width (m)')}${input('d','Depth (m)')}${input('mounting','Mounting','text')}</div></details>
    <div data-load-warning="${j}" role="status">${esc(loadProblem([o],b.uses))}</div></section>`
}
export function siteForm(b,plot,project){
  const t=b.technical
  const field=(key,values,title=key)=>`<label>${title}${Array.isArray(values)?'<select data-tech="'+key+'">'+select(values,t[key])+'</select>':'<input data-tech="'+key+'" type="'+(values||'text')+'" min="0" value="'+esc(t[key])+'" placeholder="Optional">'}</label>`
  const types=b.levels.map((l,i)=>l.areas.map(a=>occupancy(a.type,i,a)))
  const modes=[['proposed','Poora floor design karein'],['compact','Chhota layout compare karein'],...(project?[['saved','Maujooda naqsha rakhein']]:[]),['existing','Har floor ki boundary edit karein']]
  const unit=t.waterUnit||'m',water=t['Groundwater depth (m)']
  const waterValue=water==null||water===''?'':num(+water/(unit==='ft'?.3048:1))
  return `<h1>Site aur services</h1>
    <div class="owner-site"><div>
    <section><h2>Jagah</h2><div class="owner-grid">${field('City')}${field('Society or cantonment',null,'Neighbourhood / society')}</div></section>
    <section><h2>Zameen</h2>${field('Surface observation',Object.keys(surfaces),'Satah kaisi hai?')}
    <small id="ground-hint">${surfaces[t['Surface observation']]||'Agar maloom nahi to khaali chhorein.'}</small>
    <div class="unit-pair"><label>Zameen ki satah se neeche pani kitni gehraai par mila?<input id="water-depth" type="number" step="any" min="0" value="${waterValue}" placeholder="Pata nahi"></label>
    <label>Unit<select id="water-unit">${options(['m','ft'],unit)}</select></label></div>
    <details><summary>Soil report · optional</summary><input type="file" accept=".pdf" aria-label="Soil report" data-tech="Soil report"><small>${esc(t['Soil report']?.name)}</small></details></section>
    <section><h2>Chhat aur bhaari cheezen</h2><div class="owner-grid">${field('Roof use',['Maintenance','Terrace','Solar','Water tank','Occupied roof'])}${field('Future floors','number')}</div>
    <details class="add-items"><summary>Add heavy item</summary><div class="choices">${items.map(k=>'<button type="button" data-add-load="'+k+'">'+(({'Water tank':'Full water tank','HVAC plant':'AC plant','Other':'Custom equipment'})[k]||k)+'</button>').join('')}</div></details>
    ${b.loads.map((o,i)=>loadCard(o,i,b)).join('')}</section>
    <details><summary>Budget, style aur cooling</summary><div class="owner-grid">${field('Total budget','number')}${field('Currency',['PKR','USD'])}${field('Style preferences')}${field('HVAC',['Cedar suggest','Natural ventilation','Split cooling','Ducted','Mixed'])}${field('Heating',['Required','Not required'])}</div></details>
    </div><div>
    <section><h2>Kitni jagah design karni hai?</h2><label>Floor outline<select name="boundaryMode">${modes.map(([k,label])=>'<option value="'+k+'" '+(b.mode===k?'selected':'')+'>'+label+'</option>').join('')}</select></label>
    ${b.mode==='existing'?b.uses.map((_,i)=>'<label>'+floorName(i)+' · X,Z in metres, separate corners with ; <textarea data-outline="'+i+'">'+esc(b.drawnFloors?.[i]??'')+'</textarea></label>').join(''):''}
    <div id="target"></div><label class="confirm"><input type="checkbox" id="confirm-boundary" ${b.confirmed?'checked':''}> In floor boundaries ko confirm karein</label></section>
    <section><h2>Building use</h2>${types.map((list,i)=>'<p>'+floorName(i)+'<br><b>'+list.map(c=>esc(c.label)).join(' + ')+'</b></p>').join('')}<small>Yeh proposed use hai. Legal classification ki tasdeeq baqi hai.</small></section>
    <details><summary>What the AI receives</summary><label class="check"><input type="checkbox" id="local-only"> Use local planner only</label><pre id="context"></pre></details></div></div>
    <details class="engineer-site"><summary>Engineer ki details</summary><div class="owner-grid">
    <label>Authority<select name="authority">${options(['Unknown','SBCA','CDA','LDA','Other'],b.authority)}</select></label>
    <label>Setback · m<input name="setback" type="number" min="0" step="any" placeholder="Unknown" value="${b.setbackKnown?b.setback:''}"></label>
    ${field('Land agency')}${field('Project date','date')}${field('Scope evidence')}${field('Exceptions',['Reviewed · none applicable','Special conditions'])}
    ${field('Owner observations')}${field('Foundation recommendation')}</div>
    <label><input type="checkbox" name="scopeConfirmed" ${b.scopeConfirmed?'checked':''}> Scheme aur applicable edition ki tasdeeq ki hai</label>
    ${types.map((list,i)=>list.map((c,j)=>!c.choices.length?'<p>'+esc(c.label)+' · No reviewed load row</p>':'<label>'+floorName(i)+' · '+esc(c.label)+' · structural occupancy<select data-class="'+esc(b.levels[i].areas[j].id+'-'+b.levels[i].areas[j].type)+'">'+select(c.choices,b.zoneClasses?.[b.levels[i].areas[j].id+'-'+b.levels[i].areas[j].type]??b.zoneClasses?.[i+'-'+j]??t['Occupancy class'])+'</select></label><small>'+esc(c.note)+'</small>').join('')).join('')}
    ${technicalForm(b,plot,true)}</details>
    <div id="generation-note" role="status" aria-live="polite" tabindex="-1"></div>`
}
export function siteInput(t,b){
  const d=t.dataset,v=b.technical
  if(d.class){(b.zoneClasses??={})[d.class]=t.value}
  if(d.tech==='Surface observation')document.querySelector('#ground-hint').textContent=surfaces[t.value]||'Bearing strength unknown.'
  if(t.id==='water-depth'){
    v['Groundwater depth (m)']=t.value===''?'':String(+t.value*(v.waterUnit==='ft'?.3048:1))
    if(t.value!=='')v['Groundwater reference level']='Ground surface'
  }
  if(t.id==='water-unit'){
    v.waterUnit=t.value
    const n=v['Groundwater depth (m)']
    document.querySelector('#water-depth').value=n==null||n===''?'':num(+n/(t.value==='ft'?.3048:1))
  }
  if(d.load){
    const row=b.loads[+d.row]
    if(d.load==='massUnit'){
      row.massUnit=t.value
      document.querySelector('[data-load="mass"][data-row="'+d.row+'"]').value=num(row.mass==null?null:row.mass/(t.value==='t'?1000:1))
    }else{
      row[d.load]=t.type==='number'?(t.value===''?null:t.valueAsNumber*(d.load==='mass'&&row.massUnit==='t'?1000:1)):t.value
      row.provenance='Owner entry'
    }
    document.querySelector('[data-total="'+d.row+'"]').textContent=loadTotal(row)
    document.querySelector('[data-load-warning="'+d.row+'"]').textContent=loadProblem([row],b.uses)||''
  }
}

