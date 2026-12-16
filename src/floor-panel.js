import {esc,options} from './ui.js'
import {diagram,rulesPanel} from './building-panel.js'
import {types} from './building-icons.js'
import {captions,keys} from './guided-brief.js'
import {fieldValue,attendance} from './brief-text.js'
import {boundsFor,fieldOptions} from './floor-advice.js'
import {sharedOffice,peopleKey,peopleLabel,totalCount,headcount,fixed,pinned,allocationError} from './people.js'
import {floorName} from './design.js'
import './floor-panel.css'

const floorTypes=[...types.slice(0,-2),'OPD','Wards','Diagnostics','Treatment','Pharmacy','Emergency','Custom']
const groups=[
  ['Team & workstations','shifts workMode peakStaff managers leads desks workPattern furniture workstationDevice cabins'],
  ['Classes & equipment','batches batchSize classes teaching labs computers instructors projectors equipment offices'],
  ['Meetings & calls','meetings meetingSeats meetingLayout conference conferenceSeats booths'],
  ['Home & privacy','bedrooms bathrooms kitchen pantry guestNeeds privacy parking'],
  ['Care & staffing','consultations clinicians staff treatmentStations diagnostics beds wardRooms bedsPerRoom counters equipment'],
  ['Service & operations','serviceModel shops deliveries activities'],
  ['Arrival & visitors','reception visitors waitingSeats daily access tenure accessibility hours'],
  ['Facilities','pantry cafeteria lounge prayer recreation serverRoom storage washrooms exclusions']
]
const notes={desks:'1 desk + 1 task chair',peakStaff:'Ek waqt mein, managers aur leads mila kar',batchSize:'Ek student ke liye 1 chair',managers:'Total mein shamil',leads:'Total mein shamil',classes:'Ek waqt mein',labs:'Simultaneous classes mein shamil',waitingSeats:'Workstations se alag'}
const button=(action,label)=>'<button type="button" data-'+action+'>'+label+'</button>'
const name=i=>i===1?'First floor · Level 1':floorName(i)
const label=(a,k)=>k==='equipment'&&a.type==='Training Centre'?'Classroom equipment':captions[k]||k
function row(a,k){
  const v=fieldValue(a,k),choices=fieldOptions(a,k),{min,max}=boundsFor(k)
  const attr=`id="field-${k}" data-input="${k}"`
  const control=choices?`<select ${attr}><option value="">Select</option>${options(v&&!choices.includes(v)?[v,...choices]:choices,v)}</select>`:
    `<input ${attr} type="number" min="${min}" max="${max}" placeholder="—" value="${esc(v)}">`
  return `<div class="floor-row"><label for="field-${k}">${esc(label(a,k))}${notes[k]?'<small>'+notes[k]+'</small>':''}</label>
    ${control}<div class="row-action">
    ${button('suggest="'+k+'"','Suggest')}${button('reset="'+k+'"','Reset')}${button('undo-suggestion="'+k+'"','Undo')}</div>
    <div class="estimate"><span data-source="${k}"></span> <span data-reason="${k}"></span></div></div>`
}
function sections(a,i){
  const todo=new Set(keys(a.type,i))
  todo.delete(peopleKey(a))
  const result=[]
  for(const [title,fields] of groups){
    if(title.startsWith('Home')&&!['House','Bungalow','Residence'].includes(a.type))continue
    if(title.startsWith('Classes')&&a.type!=='Training Centre')continue
    const rows=fields.split(' ').filter(k=>todo.delete(k))
    if(rows.length)result.push([title,rows])
  }
  if(todo.size)result.push(['Other details',[...todo]])
  return result.map(([title,fields],j)=>`<details class="floor-group" data-group="${j}" ${j?'':'open'}><summary>${title}</summary>${fields.map(k=>row(a,k)).join('')}</details>`).join('')
}
function counts(b,a,i){
  const plan=b.peoplePlan,k=peopleKey(a)
  const select=`<label>People kis ke liye hain?<select data-scope>
    <option value="building" ${plan?'selected':''}>Poori building</option>
    ${b.levels.map((l,j)=>`<option value="${j}" ${!plan&&i===j?'selected':''}>${name(j)}</option>`).join('')}</select></label>`
  return `<section class="floor-counts">
    <div class="people-head"><label>Total people ${plan?'':'· '+peopleLabel(a)}
    <input type="number" min="1" max="${plan?500*b.levels.length:500}" placeholder="Tadaad likhein" ${plan?'data-total-people':'data-input="'+k+'"'} value="${esc(plan?plan.total:fieldValue(a,k))}"></label>${select}</div>
    ${plan?`<div class="share-intro"><strong>Floor distribution</strong>${button('redistribute','Redistribute')}</div>
    <small>Auto taqseem floor area, use aur shifts ke hisaab se hai. Apna hissa likhein to baqi log Auto floors mein bant jayenge.</small>
    ${b.levels.map((l,j)=>l.areas.map((v,d)=>`<div class="allocation"><label for="allocation-${j}-${d}">${name(j)}<small>${esc(v.name)} · ${peopleLabel(v)}</small></label>
      <input type="number" min="1" max="500" data-allocation="${j}" data-dept="${d}" id="allocation-${j}-${d}" value="${esc(fieldValue(v,peopleKey(v)))}">
      <button type="button" data-auto-level="${j}" data-dept="${d}">Auto</button></div>`).join('')).join('')}
      <div id="share-check" role="status"></div>`:'<small>Sirf is floor ki tadaad hai. Sab floors mein baantne ke liye Poori building chunein.</small>'}
  </section>`
}
function extras(a){
  return `<section class="floor-extras"><div class="share-intro"><strong>Custom items</strong>${button('custom','+ Add item')}</div>
  ${a.custom.map((c,j)=>`<div class="custom-line"><span>${esc(c.name)}</span>
  ${!c.kind||c.kind==='note'?'<span>'+esc(c.value)+'</span>':`<select aria-label="Item type" data-custom-kind="${j}">${options(['room','chairs','equipment'],c.kind)}</select>
  <input aria-label="Item quantity" type="number" min="1" max="50" required data-custom-value="${j}" value="${esc(c.value)}">`}
  ${button('remove-custom="'+j+'"','Remove')}</div>`).join('')}</section>`
}
export function floorForm(b,i,plot,target,profile){
  const level=b.levels[i],a=level.areas[level.index]
  const tabs=b.levels.map((l,j)=>`<button type="button" data-goto="${j}" aria-pressed="${i===j}">${name(j)}</button>`).join('')
  const choices=floorTypes.map(t=>button('choose="'+t+'"',t==='Custom'?'Other':t)).join('')
  const picker=`<section class="floor-counts"><h2>Floor ka use chunein</h2><div class="choices">${choices}${a?button('cancel-use','Cancel'):''}</div></section>`
  const selector=a?`<div class="use-selector"><label>Floor type<select data-floor-type>${options(floorTypes.includes(a.type)?floorTypes:[a.type,...floorTypes],a.type)}</select></label>
    ${button('add-use','+ Add use')}<details class="manage-use"><summary>Manage</summary><div class="choices">${button('rename','Rename')}${button('remove-use','Remove')}</div></details></div>`:''
  return `<div class="floors-top"><h1>Floor details</h1><div class="floor-tabs">${tabs}</div></div>
    <div class="floors-grid"><div class="floor-sheet">
    ${level.areas.length>1?'<div class="choices">'+level.areas.map((v,j)=>`<button type="button" data-department="${j}" aria-pressed="${level.index===j}">${esc(v.name)}</button>`).join('')+'</div>':''}
    ${level.removed.length?button('restore-use','Restore removed use'):''}
    ${selector}${!a||level.adding?picker:counts(b,a,i)+sections(a,i)+extras(a)}
    </div><div class="floor-overview"><div class="floor-summary">
      <h2>${floorName(i)}${a?' · '+esc(a.name):''}</h2><div id="summary"></div>
      <small class="model-info">Suggest · ${esc(profile?.model||'Cedar local')} · estimates</small>
      <div id="brief-note" role="status"></div><div id="fit-note" role="status"></div>
    </div><div class="floor-site">${diagram(plot,target)}${rulesPanel(b)}</div></div></div>`
}
export function syncFloor(form,b,i){
  const l=b.levels[i],a=l.areas[l.index]
  if(!a)return
  const find=q=>form.querySelector(q)
  const update=(el,v)=>{if(el!==document.activeElement&&el.value!==v)el.value=v}
  for(const input of form.querySelectorAll('[data-allocation]')){
    const v=b.levels[+input.dataset.allocation].areas[+input.dataset.dept]
    update(input,fieldValue(v,peopleKey(v)))
    const btn=input.nextElementSibling
    btn.disabled=!pinned(v);btn.textContent=pinned(v)?'Use Auto':'Auto'
    btn.title=pinned(v)?'Manual tadaad ko khud taqseem karein':'Floor area, use aur shifts ke hisaab se andaza'
  }
  if(find('#share-check')){
    const error=allocationError(b)
    find('#share-check').textContent=error||totalCount(b)+' / '+b.peoplePlan.total+' log taqseem ho gaye.'
    find('#share-check').classList.toggle('warning',!!error)
  }
  for(const input of form.querySelectorAll('[data-input]')){
    const k=input.dataset.input,v=fieldValue(a,k),f=a.fields[k],locked=fixed(a,k)
    update(input,v)
    const parent=input.closest('.floor-row')
    if(!parent)continue
    parent.querySelector('[data-suggest]').hidden=locked
    parent.querySelector('[data-reset]').hidden=!locked
    parent.querySelector('[data-undo-suggestion]').hidden=locked||!a.suggestionUndo?.[k]
    parent.querySelector('[data-source]').textContent=locked||!v?'':f?.source||''
    parent.querySelector('[data-reason]').textContent=locked||!v?'':f?.reason||''
    parent.querySelector('.estimate').hidden=locked||!v
  }
  const n=attendance(a),line=(label,v)=>`<div class="mini-row"><span>${label}</span><strong>${esc(v)}</strong></div>`
  const desks=fieldValue(a,'desks')||n
  const shared=sharedOffice(b,i)
  const display=v=>headcount(a)?v:'—'
  find('#summary').innerHTML=line('Poori building',totalCount(b)||'—')+line('Is floor par · '+peopleLabel(a),headcount(a)||'—')+
    (a.type==='Software House'?line('Peak on-site',n||'—')+line('Desks + task chairs',desks?desks+' + '+desks:'—')+
    line('Meeting seats',display(+(fieldValue(a,'meetings')||(shared&&!fieldValue(a,'meetingSeats')&&!fieldValue(a,'meetingLayout')?0:1))*(+fieldValue(a,'meetingSeats')||4))):
    a.type==='Training Centre'?line('Student chairs',n||'—')+line('Simultaneous classes',display(fieldValue(a,'classes')||1)):'')+
    (shared?'<small>Reception aur meeting rooms Ground floor par share kar sakte hain. Alag chahiye to isi floor par select karein.</small>':'')
}
