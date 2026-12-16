import {example,splitDescription,extractedFields,providerTask} from './brief-assist.js'
import {technicalForm,technicalSummary,technicalIssues,technicalSuggestion,saveAttachment} from './technical-form.js'
import {area,proposeTarget,targetDrawing,targetError} from './floor-target.js'
import {floorControls,fieldStates,kinds,numeric,migrateDecisions} from './floor-fields.js'
import {pilotRules} from './pakistan.js'
import {esc} from './ui.js'
import {siteEdges} from './public-route.js'
import {floorName} from './design.js'
import {fixtureCapacity,spatialProgramme} from './spatial-programme.js'
import {estimateFloor,programme} from './programme.js'
import {briefError,effective,fieldValue,labels,localFields,namedUses} from './brief-text.js'

const examples=['40 students ka IT training centre chahiye. Do classes ek saath hoti hain aur ek office chahiye.','30 seats ka public café chahiye. Shaam ko training centre band hone ke baad bhi khula rahega.']
const accessNames={independent:'Haan, independent public access',shared:'Shared lobby theek hai',suggest:'App munasib option suggest kare'}
const blank=()=>({text:'',fields:{},corrections:{},method:'local'})
export function floorBriefForm(form,brief,plot,project,remember){
  const legacy=project?.brief
  brief.descriptions??=Array.from({length:project?brief.uses.length:1},blank)
  brief.buildingKind??='Mixed Use'
  let mode=project?'saved':brief.target?.mode||'full'
  const proposal=()=>proposeTarget(plot,brief,mode,project)
  const refreshTarget=()=>{
    const t=proposal(),same=JSON.stringify(t.floors)===JSON.stringify(brief.target?.floors)&&JSON.stringify(t.allowed)===JSON.stringify(brief.target?.allowed)&&JSON.stringify(t.buildable)===JSON.stringify(brief.target?.buildable||brief.target?.allowed)&&t.mode===brief.target?.mode
    form.querySelector('[data-target]').innerHTML=targetDrawing(plot,t)+'<p>Site '+area(plot.points).toFixed(1)+' m² · buildable '+area(t.buildable).toFixed(1)+' m² · '+t.floors.map((p,i)=>floorName(i)+' '+area(p).toFixed(1)+' m²').join(' · ')+'</p>'
    form.querySelector('#confirm-boundary').checked=same
    const overview=form.querySelector('[data-area-review]')
    if(overview)overview.textContent=brief.descriptions.slice(0,count).map((f,i)=>{
      const target=area(t.floors[i]||[]);if(!namedUses(f).length||briefError(f))return floorName(i)+' · complete floor programme'
      const estimate=estimateFloor(brief,i,target)
      return floorName(i)+' · '+estimate.demand.toFixed(1)+' m² estimated / '+target.toFixed(1)+' m² boundary'
    }).join(' | ')

  }
  for(const f of brief.descriptions)migrateDecisions(f)
  let active=0,revision=0,timer,last='',undo=null,status='',pending=null,offerVersion=0
  const instance=Symbol();form.cedarInstance=instance
  let count=brief.descriptionCount??brief.descriptions.length
  let available=false,providerMessage='AI availability check ho rahi hai…'
  function sync(){
    for(const f of brief.descriptions.slice(0,count)){
      const kind=kinds[brief.buildingKind],u=f.fields?.uses
      if(kind&&(!u?.value||u.source==='suggested'||u.source==='inferred'))f.fields.uses={value:kind,source:'inferred'}
      else if(!kind&&u?.source==='inferred')f.fields=localFields(f.text)
    }
    for(const f of brief.descriptions.slice(0,count))f.fieldStates=fieldStates(f,brief.buildingKind)
    brief.descriptionCount=count
    brief.uses=brief.descriptions.slice(0,count).map((f,i)=>namedUses(f).join(' + ')||legacy?.uses?.[i]||'')
    if(!project||brief.descriptions.slice(0,count).every(f=>f.text.trim()||f.structured))brief.type=brief.uses.some(u=>/Wards|OPD|Diagnostics/.test(u))?'Hospital':'Mixed-use'
    brief.descriptions.slice(0,count).forEach((f,i)=>{
      if(!f.text&&!f.structured)return
      brief.floorPeople??=[];brief.floorPeople[i]=fieldValue(f,'people')?Number(fieldValue(f,'people')):null
    })
    remember()
  }
  const legacyInfo=i=>!legacy?.descriptions?.[i]?.text&&legacy?.uses?.[i]&&!brief.descriptions[i].text?'Purane project ki saved settings · '+[legacy.uses[i],legacy.floorPeople?.[i]!=null?'Peak '+legacy.floorPeople[i]:null,...Object.entries(legacy.floorNeeds?.[i]||{}).filter(([,v])=>v!=null).map(([k,v])=>k+' '+v)].filter(Boolean).join(' · '):''
  function summary(i){
    const f=brief.descriptions[i],entries=effective(f)
    const show=Object.entries(labels).filter(([k])=>k!=='access'&&entries[k]?.value)
    const targetArea=area(proposal().floors[i]||[])
    const estimate=briefError(f)?null:estimateFloor(brief,i,targetArea)
    return floorControls(f,i,brief.buildingKind)+'<p>'+esc(legacyInfo(i)||[...show.map(([k,l])=>l+' '+entries[k].value+' ('+entries[k].source+')')].join(' · ')||'Abhi requirements maloom nahi.')+'</p>'+
      '<small>'+esc(f.method==='ai'?'AI interpretation · corrections neeche editable hain.':providerMessage+' Local text rules · AI result nahi.')+'</small>'+
      (f.prepared&&f.method==='local'?'<button type="button" data-retry="'+i+'">Retry AI for this floor</button>':'')+
      '<details><summary>Requirement summary edit karein</summary><div class="pair">'+Object.entries(labels).filter(([k])=>k!=='access').map(([k,l])=>'<label>'+esc(l)+'<input data-correct="'+k+'" data-floor="'+i+'" value="'+esc(entries[k]?.value||'')+'" placeholder="Unknown"></label>').join('')+'</div></details>'+
      (estimate?'<details><summary>Jagah ka andaza</summary><p>Rooms '+estimate.rooms.toFixed(1)+' m² · circulation allowance '+(estimate.rooms*.35).toFixed(1)+' m² (35%) · core/services '+estimate.core+' m² · total '+estimate.demand.toFixed(1)+' m² · available '+targetArea.toFixed(1)+' m². Actual fit generation par check hoga.</p></details>':'')
  }
  function card(i){
    const f=brief.descriptions[i],question=i===0?'Ground floor par kya banana chahte hain?':i===1?'First floor kis kaam ke liye hoga?':floorName(i)+' kis kaam ke liye hoga?'
    return '<fieldset class="floor-card" id="floor-card-'+i+'"><legend>'+floorName(i)+'</legend><label>'+question+'<textarea maxlength="5000" data-text="'+i+'" ' +''+'>'+esc(f.text)+'</textarea></label><small>Misaal · '+esc(examples[Math.min(i,1)])+'</small>'+
    (i?'<label>Kya is floor par log neeche wale business se guzre baghair aa sakein?<select data-access="'+i+'">'+Object.entries(accessNames).map(([k,v])=>'<option value="'+k+'" '+(k===(fieldValue(f,'access')||'suggest')?'selected':'')+'>'+v+'</option>').join('')+'</select></label>':'')+
    (namedUses(f).some(u=>/opd|treatment|ward|diagnostic|clinic/i.test(u))||['Hospital','Clinic','Hospital/Clinic'].includes(brief.buildingKind)?'<label>Departments<select multiple data-depts="'+i+'">'+['OPD','Diagnostics','Treatment','Wards','Administration'].map(d=>'<option '+(namedUses(f).includes(d)?'selected':'')+'>'+d+'</option>').join('')+'</select></label>':'')+'<h4>Floor programme</h4><div data-summary="'+i+'">'+summary(i)+'</div>'+(project&&namedUses(f).includes('Workplace')?'<button type="button" data-meeting="'+i+'">Regenerate delegated meeting furniture</button>':'')+'</fieldset>'
  }
  function render(){
    const types=['House','Bungalow','Software House','Hospital','Clinic','Training Centre','Café','Retail','Mixed Use','Other']
    form.innerHTML='<div role="group" aria-label="Building type" class="kind-cards">'+types.map(k=>'<button type="button" data-kind="'+k+'" aria-pressed="'+(brief.buildingKind===k)+'">'+k+'</button>').join('')+'</div><label>Building type<select name="buildingKind">'+Object.keys(kinds).map(k=>'<option '+(k===brief.buildingKind?'selected':'')+'>'+esc(k)+'</option>').join('')+'</select></label>'+(brief.buildingKind==='Other'?'<label>Custom building use<input name="customKind" value="'+esc(brief.customKind||'')+'"></label>':'')+'<label>Describe your building<textarea name="buildingDescription" maxlength="5000" placeholder="'+esc(example)+'">'+esc(brief.buildingDescription||'')+'</textarea></label><small>'+esc(example)+'</small><div><button type="button" data-fill>Fill form from description</button> <button type="button" data-undo-fill '+(undo?'':'disabled')+'>Undo prefill</button> <button type="button" data-check>Check AI connection</button></div><output role="status" aria-live="polite" data-provider>'+esc(status||providerMessage)+'</output><div class="brief-heading"><label>Ground samet kul kitne floors?<input name="count" type="number" min="1" max="8" required value="'+count+'"></label><label>Project name<input name="name" maxlength="70" required value="'+esc(brief.name)+'"></label></div>'+'<nav aria-label="Floor cards">'+Array.from({length:count},(_,i)=>'<button type="button" data-goto="'+i+'">'+floorName(i)+'</button>').join('')+'</nav>'+Array.from({length:count},(_,i)=>card(i)).join('')+
      '<label>Additional requirements<textarea name="additional" maxlength="2500">'+esc(brief.additional||'')+'</textarea></label>'+technicalForm(brief,plot)+'<button type="button" data-save-draft>Save incomplete brief</button>'+
      '<fieldset><legend>Design boundary</legend><select aria-label="Floor boundary source" name="boundaryMode">'+(project?'<option value="saved">Keep saved floor outlines</option>':'')+'<option value="full">Plot · full buildable envelope</option><option value="existing">Existing floor · use the drawn polygon</option><option value="compact">Plot · propose a smaller footprint</option></select>'+(mode==='existing'?Array.from({length:count},(_,i)=>'<label>'+floorName(i)+' outline coordinates · x,z in metres, one corner per line<textarea data-outline="'+i+'" placeholder="Use drawn site polygon">'+esc(brief.drawnFloors?.[i]||'')+'</textarea></label>'+(i?'<label><input type="checkbox" data-terrace="'+i+'" '+(brief.terraceLevels?.[i]?'checked':'')+'> Mark the exposed roof immediately below as terrace · access requires review</label>':'')).join(''):'')+'<div data-target></div><label><input id="confirm-boundary" type="checkbox" required> I confirm these floor boundaries</label></fieldset>'+
      '<label>Design concept<select name="concept"><option value="auto">Compare available layouts</option><option value="arrival">Visitor-facing workplace</option><option value="neighbourhood">Team neighbourhoods</option><option value="clinicalArrival">OPD · reception and consultation groups</option><option value="clinicalSpine">OPD · central clinical route</option></select></label>'+
      
      '<details><summary>Pakistan jurisdiction and scheme</summary><label>Authority<select name="authority">'+['Unknown','LDA','CDA','SBCA','Other'].map(k=>'<option '+(brief.authority===k?'selected':'')+'>'+k+'</option>').join('')+'</select></label><label>Applicable scheme<input name="scheme" value="'+esc(brief.scheme||'')+'"></label><label><input type="checkbox" name="scopeConfirmed" '+(brief.scopeConfirmed?'checked':'')+'> Verified LDA 2019 through 28-01-2020 applies to this scheme and use, including applicable amendments</label></details><details><summary>Plot aur technical details</summary><label>Uniform setback · m (geometry)<input type="number" min="0" max="30" step=".1" name="setback" value="'+brief.setback+'"></label>'+['City / society rules','Soil report reference','Future floors','Budget / style','HVAC requirements'].map(k=>'<label>'+k+' · engineering review<input data-note="'+k+'" maxlength="300" value="'+esc(brief.advanced?.[k]||'')+'"></label>').join('')+'</details><fieldset><legend>Review and area estimate</legend><output aria-live="polite" data-area-review></output></fieldset><p data-preview></p>'
    form.elements.buildingDescription.addEventListener('blur',()=>{if(brief.buildingDescription)fillDescription()})
    form.elements.concept.value=['arrival','neighbourhood','clinicalArrival','clinicalSpine'].includes(brief.concept)?brief.concept:'auto';form.elements.boundaryMode.value=mode;refreshTarget()
  }
  function refresh(i){form.querySelector('[data-summary="'+i+'"]').innerHTML=summary(i);const a=form.querySelector('[data-access="'+i+'"]');if(a)a.value=fieldValue(brief.descriptions[i],'access')||'suggest'}
  const notice=msg=>{status=msg;const el=form.querySelector('[data-provider]');if(el)el.textContent=msg}
  const live=()=>form.cedarInstance===instance&&form.closest('dialog')?.open&&!form.hidden
  function fillDescription(){
    clearTimeout(timer)
    const text=brief.buildingDescription?.trim(),kind=brief.buildingKind
    if(!text||last===text+'|'+kind)return pending
    const ticket=revision,snapshot=structuredClone(brief.descriptions)
    const scoped=splitDescription(text)
    last=text+'|'+kind
    notice('Processing description…')
    pending=(async()=>{
      let facts=[],origin='Offline fallback'
      if(available)try{facts=(await providerTask('extract',{text,kind})).floors;origin='Live request succeeded'}catch{origin='Provider error · local extraction'}
      if(!live()||ticket!==revision){if(last===text+'|'+kind)last='';return}
      undo={floors:snapshot,count}
      const levels=new Set([...Object.keys(scoped).map(Number),...facts.map(f=>Number(f.level))])
      for(const i of levels){
        if(!Number.isInteger(i)||i<0||i>7)continue
        count=Math.max(count,i+1)
        while(brief.descriptions.length<count)brief.descriptions.push(blank())
        const f=brief.descriptions[i],raw=scoped[i]||''
        const extracted=extractedFields(raw,kind)
        for(const item of facts.filter(o=>+o.level===i))if(!extracted[item.field]||extracted[item.field].source!=='explicit')extracted[item.field]={value:item.value,source:'inferred'}
        f.text=raw;f.fields=extracted;f.structured=true;delete f.prepared
      }
      undo.applied=structuredClone(brief.descriptions);sync();status=origin+' · Review extracted floor fields.';render()
    })()
    return pending
  }
  form.oninput=e=>{
    const t=e.target
    revision++;offerVersion++
    if(t.name==='buildingDescription'){brief.buildingDescription=t.value;last='';clearTimeout(timer);timer=setTimeout(fillDescription,1200)}
    if(t.dataset.machine){const o=brief.machines[+t.dataset.row],k=t.dataset.machine;o[k]=['location','name'].includes(k)?t.value:t.value===''?null:Number(t.value);brief.descriptions[o.floor].structured=true}
    if(t.name==='additional')brief.additional=t.value
    if(t.name==='customKind'){brief.customKind=t.value;brief.descriptions[0].corrections.uses={value:t.value,source:'specified'};brief.descriptions[0].structured=true;sync()}
    if(t.dataset.tech&&t.type!=='file'){brief.technical??={};brief.technical[t.dataset.tech]=t.value;brief.technicalMeta??={};brief.technicalMeta[t.dataset.tech]={scope:'site',origin:'user',state:t.value===''?'unknown':'specified',unit:t.dataset.tech.match(/\(([^)]+)\)$/)?.[1]||null};if(t.dataset.tech.endsWith('Setback (m)'))refreshTarget();form.querySelector('[data-tech-summary]').textContent=technicalSummary(brief.technical).join(' · ')}
    if(t.dataset.terrace!=null){brief.terraceLevels??={};brief.terraceLevels[+t.dataset.terrace]=t.checked}
    if(t.dataset.outline!=null){brief.drawnFloors??=[];brief.drawnFloors[+t.dataset.outline]=t.value;refreshTarget()}
    if(t.dataset.text!=null){const i=+t.dataset.text,f=brief.descriptions[i];delete f.programme;delete f.intent;delete f.research;delete f.prepared;f.text=t.value;f.fields=localFields(t.value);f.method='local';sync();refresh(i);refreshTarget()}
    if(t.dataset.correct){
      const f=brief.descriptions[+t.dataset.floor],k=t.dataset.correct
      f.policies??={};if(f.policies[k]!=='locked')f.policies[k]='specified'
      f.corrections[k]={value:t.value,source:f.policies[k]};sync()
    }
    if(t.name==='scheme'){brief.scheme=t.value;brief.scopeConfirmed=false;form.elements.scopeConfirmed.checked=false}
    if(t.name==='authority'){brief.authority=t.value;brief.scopeConfirmed=false;form.elements.scopeConfirmed.checked=false}
    if(t.name==='scopeConfirmed')brief.scopeConfirmed=t.checked
    if(t.dataset.input){const f=brief.descriptions[+t.dataset.floor],k=t.dataset.input;f.structured=true;f.policies??={};if(f.policies[k]!=='locked')f.policies[k]='specified';f.corrections[k]={value:t.value,source:f.policies[k]};form.querySelector('[data-policy="'+k+'"][data-floor="'+t.dataset.floor+'"]').value=f.policies[k];sync()}
    if(t.name==='concept')brief.concept=t.value
    if(t.name==='name')brief.name=t.value
    if(t.name==='setback'&&t.validity.valid)brief.setback=+t.value
    if(t.dataset.note){brief.advanced??={};brief.advanced[t.dataset.note]=t.value}
    remember()
  }
  form.onchange=e=>{
    const t=e.target
    if(t.name==='boundaryMode'){mode=t.value;render()}
    if(t.id==='confirm-boundary'){if(t.checked)brief.target=proposal();else delete brief.target;remember()}
    if(t.name==='buildingKind'){revision++;offerVersion++;last='';brief.buildingKind=t.value;for(const f of brief.descriptions){if(!f.text&&!f.corrections.uses)f.fields={};f.structured=true}sync();render()}
    if(t.dataset.depts!=null){const f=brief.descriptions[+t.dataset.depts];f.structured=true;f.corrections.uses={value:[...t.selectedOptions].map(o=>o.value).join(', '),source:'specified'};sync();render()}
    if(t.dataset.tech&&t.type==='file'&&t.files[0]){const file=t.files[0],k=t.dataset.tech;saveAttachment(file).then(id=>{brief.technical??={};brief.technical[k]={id,name:file.name,status:'Unverified attachment'};remember();notice('Attachment saved on this device.')}).catch(()=>notice('Attachment could not be saved on this device.'))}
    if(t.dataset.input){refreshTarget();const i=+t.dataset.floor,est=estimateFloor(brief,i,area(proposal().floors[i]||[]));notice(floorName(i)+' · estimated programme '+est.demand.toFixed(1)+' m². Review dependent decisions before generation.');if(t.dataset.input==='uses')render()}
    if(t.dataset.policy){const f=brief.descriptions[+t.dataset.floor],k=t.dataset.policy;f.policies??={};f.policies[k]=t.value;if(t.value==='delegate')delete f.corrections[k];else f.corrections[k]={value:fieldValue(f,k),source:t.value};sync();refresh(+t.dataset.floor)}
    if(t.name==='count'&&t.validity.valid){count=+t.value;while(brief.descriptions.length<count)brief.descriptions.push(blank());sync();render()}
    if(t.dataset.access!=null){const i=+t.dataset.access;brief.descriptions[i].corrections.access={value:t.value,source:'confirmed'};sync();refresh(i)}
    if(t.dataset.correct)refresh(+t.dataset.floor)
    if(t.name==='setback')render()
  }
  form.onclick=async e=>{
    const t=e.target
    if(t.dataset.measureHelp){notice('Use the manufacturer schedule, surveyed footprint or confirmed equipment location for '+t.dataset.measureHelp+'. Leave unconfirmed values unknown.');return}
    if(t.hasAttribute('data-add-machine')||t.dataset.removeMachine!=null){
      brief.machines??=[]
      if(t.dataset.removeMachine!=null)brief.machines.splice(+t.dataset.removeMachine,1)
      else brief.machines.push({floor:active,name:'',count:null,mass:null})
      remember();render();form.querySelector('[data-add-machine]').closest('details').open=true;return
    }
    if(t.dataset.kind){form.elements.buildingKind.value=t.dataset.kind;form.elements.buildingKind.dispatchEvent(new Event('change',{bubbles:true}));return}
    if(t.dataset.goto!=null){revision++;offerVersion++;active=+t.dataset.goto;form.querySelector('#floor-card-'+active).scrollIntoView({block:'start'});return}
    if(t.hasAttribute('data-fill')){await fillDescription();return}
    if(t.hasAttribute('data-undo-fill')&&undo){revision++;const restored=undo.floors;let retainedCount=undo.count
      brief.descriptions.forEach((f,i)=>{const applied=undo.applied[i];if(!applied)return
        if(JSON.stringify(f.corrections)!==JSON.stringify(applied.corrections)||f.text!==applied.text){
          if(!restored[i])restored[i]=blank()
          Object.assign(restored[i],{corrections:f.corrections,policies:f.policies,structured:true})
          if(f.text!==applied.text){restored[i].text=f.text;restored[i].fields=f.fields}
          retainedCount=Math.max(retainedCount,i+1)
        }})
      brief.descriptions=restored;count=retainedCount;undo=null;last='';sync();render();notice('Prefill undone.');return}
    if(t.hasAttribute('data-save-draft')){form.dispatchEvent(new Event('cedar-save-draft'));notice('Incomplete brief saved on this device.');return}
    if(t.dataset.editEdge!=null){const edge=t.dataset.editEdge;document.getElementById('wizard-back').click();const picker=document.getElementById('edge-list');picker.value=edge;picker.dispatchEvent(new Event('change'));return}
    if(t.hasAttribute('data-edit-site')){document.getElementById('wizard-back').click();return}
    if(t.dataset.fact){
      const key=t.dataset.fact,host=t.parentElement.querySelector('[data-tech-offer]'),proposal=technicalSuggestion(key)
      host.textContent=proposal.reason
      if(proposal.value){
        const field=t.parentElement.querySelector('[data-tech]'),initial=field.value
        host.innerHTML='<label>Proposal<input data-proposed-value value="'+esc(proposal.value)+'"></label><small>Local design guidance · '+esc(proposal.reason)+'</small><button type="button" data-use-tech>Accept</button> <button type="button" data-edit-tech>Edit</button> <button type="button" data-dismiss-tech>Dismiss</button>'
        const edit=host.querySelector('[data-proposed-value]')
        host.querySelector('[data-edit-tech]').onclick=()=>edit.focus()
        host.querySelector('[data-dismiss-tech]').onclick=()=>host.replaceChildren()
        host.querySelector('[data-use-tech]').onclick=()=>{
          if(field.value!==initial){host.textContent='Field changed. Request a fresh proposal.';return}
          if(!edit.value.trim())return
          field.value=edit.value.trim();field.dispatchEvent(new Event('input',{bubbles:true}))
          Object.assign(brief.technicalMeta[key],{origin:'Local design guidance',state:'confirmed',reason:proposal.reason})
          remember();host.textContent='Accepted for engineering review.'
        }
      }
      return
    }
    if(t.hasAttribute('data-check')){notice('Checking connection…');try{const v=await providerTask('check');if(live())notice(v.status+' · '+v.provider+' / '+v.model)}catch(err){if(live())notice(err instanceof TypeError?'Backend offline · Offline fallback':err.message==='Offline fallback'?'Offline fallback':'Provider error')}return}
    if(t.dataset.suggest){
      const field=t.dataset.suggest,i=+t.dataset.floor,f=brief.descriptions[i],ticket=++offerVersion
      const host=form.querySelector('[data-offer="'+i+'-'+field+'"]')
      const current=fieldValue(f,field)
      if(f.policies?.[field]==='locked'){host.textContent='Unlock this field to request a change.';return}
      host.textContent='Preparing suggestion…'
      const choices={consultations:fieldValue(f,'clinicians'),waitingSeats:'6',clinicians:'1',classes:'1',teaching:'Instructor-led',serviceModel:'Counter service',workPattern:'Focused work',privacy:'Separate guest access',meetingLayout:'Round table',accessibility:'Step-free arrival',furniture:'Grouped seating',parking:'1',staff:'1',access:'shared',guestNeeds:'Occasional daytime guests',bedrooms:'2',hours:'Daytime',visitors:'2',equipment:'Confirm equipment schedule',uses:kinds[brief.buildingKind],people:'4',treatmentStations:'1',managers:'1',students:'12',cafeSeats:'12',beds:'2',wardRooms:'1',deliveries:'Separate service window',kitchen:'Preparation counter'}
      let value=current||choices[field]||(numeric.has(field)?'1':'Confirm with operator'),reason='Editable starting point for '+floorName(i)+'; confirm against the operating brief.',source='Local rules'
      if(available)try{const result=await providerTask('suggest',{field,kind:brief.buildingKind,current,context:Object.fromEntries(Object.entries(effective(f)).filter(([k])=>numeric.has(k)))});value=result.value;reason=result.reason;source=result.provider}catch{source='Provider error · local suggestion'}
      if(!live()||ticket!==offerVersion||!host.isConnected)return
      host.innerHTML='<label>Proposal<input value="'+esc(value)+'" '+(numeric.has(field)?'type="number" min="0" max="500" step="1"':'')+'></label><small>'+esc(source+' · '+reason)+'</small> <button type="button" data-accept>Accept</button> <button type="button" data-edit-offer>Edit</button> <button type="button" data-dismiss>Dismiss</button>'
      const input=host.querySelector('input')
      host.querySelector('[data-edit-offer]').onclick=()=>input.focus()
      host.querySelector('[data-dismiss]').onclick=()=>host.replaceChildren()
      host.querySelector('[data-accept]').onclick=()=>{if(!input.value.trim()||!input.reportValidity()||!host.isConnected)return;f.structured=true;f.corrections[field]={value:input.value,source:'confirmed',reason,provider:source};(f.policies??={})[field]='specified';sync();refresh(i);notice('Proposal accepted. Review the floor area and dependent layout before generation.')}
      return
    }
    if(e.target.hasAttribute('data-retry')){
      const i=Number(e.target.dataset.retry);delete brief.descriptions[i].prepared
      e.target.textContent='AI retry requested for generation';remember();return
    }
    if(e.target.hasAttribute('data-meeting')){
      const f=brief.descriptions[Number(e.target.dataset.meeting)]
      if(f&&fieldStates(f,brief.buildingKind).meetingLayout?.policy==='delegate'){f.meetingRevision=(f.meetingRevision||0)+1;e.target.textContent='Meeting furniture revision '+f.meetingRevision+' ready to preview';remember()}
      else e.target.textContent='Delegate the meeting arrangement on a workplace floor first.'
      return
    }
  }
  sync();render()
  const ready=fetch('/api/brief/status',{cache:'no-store'}).then(r=>r.json()).then(r=>{available=!!r.available;providerMessage=available?'Configured':'Offline fallback'}).catch(()=>{providerMessage='Backend offline · Offline fallback'}).finally(()=>{
    if(live()&&!status)notice(providerMessage)
    if(form.querySelector('[data-summary]'))for(let i=0;i<count;i++)refresh(i)
  })
  const validate=()=>{sync();if(brief.machines?.some(o=>o.floor>=count||o.floor<0||o.count!=null&&(!Number.isInteger(o.count)||o.count<1||o.count>500)))return 'Check equipment floor and quantity (1–500).';if(technicalIssues(brief.technical).some(v=>v.startsWith('Verify layer')))return technicalIssues(brief.technical)[0];if(!form.querySelector('#confirm-boundary').checked||targetError(proposal()))return 'Confirm a valid floor boundary.';brief.target=proposal();for(let i=0;i<count;i++){const f=brief.descriptions[i];if(!f.text&&!f.structured&&!legacyInfo(i))return floorName(i)+' ka brief dein.';if(Object.values(f.fieldStates).some(s=>s.policy==='locked'&&!s.value.trim()))return floorName(i)+' · Enter a value before locking the field.';if((f.text||f.structured)&&!namedUses(f).length)return floorName(i)+' ka desired use summary mein likhein.';if(briefError(f))return briefError(f)}return ''}
  // An interpreter upgrade must not reinterpret an unrelated, already-saved floor.
  function interpretationInputs(b,i,site,polygon){
    const d=b.descriptions[i]
    return JSON.stringify([d.text,d.corrections||{},d.policies||{},b.uses[i],b.uses.length,b.buildingKind,
      polygon,site.points,site.edges,site.entrance,site.north,b.authority,b.scheme,b.scopeConfirmed,b.advanced,b.additional||'',(b.machines||[]).filter(o=>o.floor===i)])
  }
  validate.prepare=async()=>{
    await ready
    await fillDescription()
    // Local providers may serialize inference. Start the next timeout only
    // after the previous floor has finished processing.
    const prepareFloor=async(f,i)=>{
      if(!f.text&&!f.structured)return
      if(project?.brief.descriptions?.[i]&&f.prepared&&
        interpretationInputs(brief,i,plot,brief.target.floors[i])===interpretationInputs(project.brief,i,project.plot,project.floors[i]?.outline||project.footprint))return
      const region=[brief.authority].filter(Boolean).join(' · ')||'unspecified'
      const extracted=extractedFields(f.text,brief.buildingKind)
      if(!extracted.uses&&kinds[brief.buildingKind])extracted.uses={value:kinds[brief.buildingKind],source:'inferred'}
      const seed={...f,fields:extracted,programme:[],intent:null},rooms=programme({...brief,descriptions:brief.descriptions.map((d,n)=>n===i?seed:d)},i)
      const layout=spatialProgramme(seed,rooms)
      const activityOptions=layout.activities.map((a,n)=>({...a,actor:layout.journeys.find(j=>j.use===rooms[n].tenant)?.actors.join(' / ')||'Floor occupants',capacity:fixtureCapacity(rooms[n]),furniture:[...new Set(rooms[n].fixtures.map(item=>item.kind))].join(', ')}))
      const context={activityOptions,journeys:layout.journeys,explicitRequirements:effective(seed),text:f.text||brief.uses[i],additional:brief.additional||'',locks:f.corrections,policies:f.policies||{},kind:brief.buildingKind,uses:brief.uses,floor:i,area:area(brief.target.floors[i]),siteEdges:siteEdges(plot).map((e,n)=>({context:e.context,bearing:Math.round(e.bearing),entrance:n===plot.entrance})),guidance:layout.journeys.map(j=>j.reason),applicableRules:brief.authority==='LDA'&&brief.scopeConfirmed&&brief.scheme?pilotRules.filter(r=>r.use==='Residence'&&namedUses(f).includes('Residence')||r.use==='Retail shop'&&namedUses(f).includes('Retail')):[],furniture:['desk','table','chair','sofa','bed','couch','counter','basin','cabinet','shelf','wc','rack','stove']}
      const signature=JSON.stringify([context,region])
      if(f.prepared===signature)return
      const post=async(path,body)=>{
        const res=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
        if(!res.ok)throw Error()
        return res.json()
      }
      const uses=namedUses(f).filter(u=>!/^(Café|IT training|Training|Bookstore|Residence|Retail|Public reception)$/i.test(u))
      try{f.research=uses.length?(await post('/api/research',{uses,region,activities:f.text+' '+fieldValue(f,'activities')})).sources:[]}
      catch{f.research=uses.map(use=>({use,status:'Research unavailable',question:'Which activity or equipment most changes this layout?'}))}
      if(!available){f.fields=extracted;f.method='local';delete f.intent;delete f.programme}
      if(available){
        try{
          const result=await post('/api/brief',{...context,references:f.research})
          const extracted=extractedFields(f.text,brief.buildingKind)
          f.fields={...extracted,...result.fields,...Object.fromEntries(Object.entries(extracted).filter(([,v])=>v.source==='explicit'))}
          f.programme=result.programme;f.intent={relationships:result.relationships,spaces:result.spaces,meetingGroup:result.meetingGroup,preferred:result.preferred,concepts:result.concepts,provider:result.provider,model:result.model}
          f.method='ai'
        }catch{f.method='local';f.fields=extractedFields(f.text,brief.buildingKind);delete f.intent;delete f.programme}
      }
      f.prepared=signature;refresh(i)
    }
    for(const [i,f] of brief.descriptions.slice(0,count).entries()){
      if(!live())return
      document.getElementById('site-error').textContent='Preparing '+floorName(i)+' · floor '+(i+1)+' of '+count
      await prepareFloor(f,i)
    }
    sync()
  }
  return validate
}
