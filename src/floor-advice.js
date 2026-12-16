import {fieldValue,attendance} from './brief-text.js'
import {definition} from './guided-brief.js'
import {headcount,fixed,peopleKey} from './people.js'

// Selects are bounded even for old free-text attributes. Previously saved
// values can still be displayed, but are never offered to a model as choices.
const presets={
  workPattern:['Team clusters','Focused work','Pair programming'],
  furniture:['Standard desk','Adjustable desk','Compact desk'],meetingLayout:['Face-to-face','Round table'],
  guestNeeds:['Occasional','Regular','Dedicated room'],privacy:['Family privacy','Open plan','Private rooms'],
  accessibility:['Step-free access','Wheelchair access','Assisted access'],deliveries:['Separate entrance','Shared entrance','Scheduled'],
  hours:['Daytime','Evening','Two shifts','24 hours'],activities:['Studio','Workshop','Community space','Office'],
  exclusions:['No optional rooms'],equipment:['Display','Computers','Workshop benches','Storage cabinets']
}
export function fieldOptions(a,k){
  if(k==='equipment'&&['Hospital','Clinic','OPD','Wards','Treatment','Diagnostics','Emergency'].includes(a.type))
    return ['Examination couch','Ultrasound','ECG','X-ray','Patient monitor']
  return definition(k).enum||presets[k]
}
export function boundsFor(k){
  const min=['meetingSeats','conferenceSeats'].includes(k)?2:
    'people students cafeSeats shifts peakStaff batches batchSize classes desks washrooms clinicians consultations bedrooms bedsPerRoom'.split(' ').includes(k)?1:0
  const max=({shifts:12,batches:12,classes:30,meetingSeats:24,conferenceSeats:24,bedsPerRoom:8})[k]||500
  return {min,max}
}
export function advice(a,k,level){
  const get=key=>fieldValue(a,key),num=key=>Number(get(key)),total=headcount(a)
  const n=attendance(a)
  const groups=num('classes')||1
  const lab=get('teaching')==='Computer lab'||get('equipment')==='Computers'
  const managers=Math.min(n,Math.max(num('cabins'),Math.ceil(n/12)))
  const leads=Math.max(0,Math.min(n-(get('managers')===''?managers:num('managers')),Math.ceil(n/8)))
  const baseline={
    shifts:1,batches:1,peakStaff:Math.ceil(total/(num('shifts')||1)),batchSize:Math.ceil(total/(num('batches')||1)),
    managers:Math.min(managers,Math.max(0,n-num('leads'))),leads,desks:n,
    cabins:Math.min(2,get('managers')===''?managers:num('managers')),meetings:Math.ceil(n/24),
    meetingSeats:n>40?8:n>12?6:4,conference:n>=40?1:0,conferenceSeats:n>75?16:10,
    booths:Math.floor(n/20),cafeteria:Math.ceil(n/4),waitingSeats:get('visitors')!==''?num('visitors'):Math.ceil(n/8),
    classes:Math.max(num('labs'),num('projectors'),Math.ceil(n/20)),labs:lab?groups:0,
    computers:num('labs')||lab?n:0,projectors:groups,instructors:groups,offices:Math.ceil(groups/3),
    washrooms:Math.ceil(n/30),visitors:Math.ceil(n/8),daily:Math.max(num('visitors'),Math.ceil(n/4)),
    reception:level?'No':'Yes',serverRoom:level?'No':'Yes',recreation:n>30?'Yes':'No',lounge:n>10?'Yes':'No',
    bedrooms:Math.ceil(n/2),bathrooms:Math.ceil(n/4),parking:Math.ceil(n/4),
    shops:Math.max(1,Math.ceil(n/20)),staff:Math.ceil(n/6),clinicians:Math.ceil(n/8),consultations:num('clinicians')||Math.ceil(n/8),
    beds:n,wardRooms:Math.ceil((num('beds')||n)/(num('bedsPerRoom')||4)),bedsPerRoom:4,treatmentStations:Math.ceil(n/4),
    counters:Math.ceil(n/12),diagnostics:Math.ceil(n/8),equipment:lab?'Computers':undefined
  }
  const choices=fieldOptions(a,k),{min,max}=boundsFor(k)
  const v=baseline[k]??choices?.[0]
  if(k===peopleKey(a)||v==null)return
  if(!n&&!choices&&!['shifts','batches'].includes(k))throw Error('Pehle is floor ke Total people likhein.')
  const value=String(choices?choices.includes(v)?v:choices[0]:Math.min(max,Math.max(min,v)))
  const exact=['desks','batchSize','peakStaff'].includes(k)
  const reason=({
    desks:n+' on-site · har shakhs ke liye 1 desk aur 1 task chair. Managers aur leads shamil hain.',
    batchSize:total+' students ÷ '+(num('batches')||1)+' batches, upar round kiya.',
    peakStaff:total+' employees ÷ '+(num('shifts')||1)+' shifts. Barabar shifts ka andaza.',
    meetings:n+' on-site · taqreeban har 24 logon ke liye 1 meeting room.',
    classes:n+' students ek waqt mein · har group mein taqreeban 20 seats.',
    washrooms:'Planning estimate · 30 logon par 1 cubicle. Local rules ki tasdeeq baqi hai.',
    instructors:groups+' simultaneous classes · har class ke liye 1 instructor.',
    projectors:groups+' simultaneous classes · har class ke liye 1 projector.',
    managers:'Har 12 on-site employees par taqreeban 1 manager, total mein shamil.',
    leads:'Har 8 on-site employees par taqreeban 1 lead, managers ke ilawa.',
    cafeteria:'Ek waqt mein team ka taqreeban chautha hissa.',
    booths:'Har 20 on-site employees par 1 call booth.',
    waitingSeats:get('visitors')!==''?'Peak visitors ke liye ek seat har shakhs ko.':'8 logon par 1 visitor ka andaza.',
    shifts:'Sab employees ke liye ek shift se shuru karein.',batches:'Sab students ke liye ek batch se shuru karein.'
  })[k]||a.type+' · '+(n?n+' on-site ke liye ':'')+'ibtidai andaza. Apni zaroorat ke mutabiq badlein.'
  return {value,reason,exact,choices,min:exact?+value:min,max:exact?+value:max}
}
export function applySuggestion(a,k,item){
  if(fixed(a,k))throw Error('Manual value mehfooz hai. Pehle Reset karein.')
  a.suggestionUndo??={}
  a.suggestionUndo[k]={field:a.fields[k]||null,manual:a.manual}
  a.fields[k]={...item,suggested:true}
  a.manual=true
}
export function undoSuggestion(a,k){
  const undo=a.suggestionUndo?.[k]
  if(!undo||fixed(a,k))return
  if(undo.field)a.fields[k]=undo.field
  else delete a.fields[k]
  delete a.suggestionUndo[k]
  a.manual=undo.manual||Object.keys(a.corrections).length>0||Object.keys(a.fields).some(key=>key!=='uses')
}
// Only derived estimates follow later edits. A user's explicit override
// remains pinned. Never attribute a recalculated local value to the model.
export function refreshEstimates(b){
  const linked=['peakStaff','batchSize','desks','managers','leads','cabins','meetings','meetingSeats','conference','conferenceSeats','booths','cafeteria','classes','labs','computers','projectors','instructors','offices','visitors','daily','waitingSeats','washrooms']
  for(const [i,l] of b.levels.entries())for(const a of l.areas)for(const k of linked){
    const old=a.fields[k]
    if(!old?.suggested||fixed(a,k))continue
    if(!headcount(a)){delete a.fields[k];continue}
    const next=advice(a,k,i)
    if(old.basis===next.value&&old.basisReason===next.reason)continue
    a.fields[k]={suggested:true,source:'Cedar · updated',value:next.value,reason:next.reason,basis:next.value,basisReason:next.reason}
  }
}
