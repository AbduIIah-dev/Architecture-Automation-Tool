import {effective,namedUses} from './brief-text.js'
import {esc} from './ui.js'
export const kinds={Hospital:'OPD',Clinic:'OPD','Café':'Café',Retail:'Retail','Mixed Use':'','Software House':'Workplace','House':'Residence','Bungalow':'Residence','Hospital/Clinic':'OPD','Training Centre':'Training','Café/Retail':'Café','Other':''}
const clinical=['uses','people','clinicians','consultations','waitingSeats','staff','visitors','accessibility','equipment']
const groups={
  Hospital:clinical,Clinic:clinical,Retail:['uses','people','deliveries','hours'],Café:['uses','cafeSeats','serviceModel','kitchen','deliveries','hours'],
  'Software House':['people','managers','visitors','workPattern','meetingLayout','furniture'],
  'Hospital/Clinic':clinical,
  'Training Centre':['students','classes','teaching','equipment'],
  House:['people','bedrooms','guestNeeds','privacy','parking','accessibility'],Bungalow:['people','bedrooms','guestNeeds','privacy','parking','accessibility'],
  'Café/Retail':['uses','cafeSeats','hours'],Other:['uses','people','activities'],'Mixed Use':['uses','people']
}
export const names={consultations:'Consultation room target',waitingSeats:'Waiting seats',staff:'Peak staff',teaching:'Teaching type',parking:'Parking spaces',accessibility:'Access needs',deliveries:'Deliveries',serviceModel:'Service model',kitchen:'Kitchen needs',uses:'Floor uses (separate multiple uses with commas)',people:'Total people',managers:'Manager positions',visitors:'Peak visitors',workPattern:'Work pattern',meetingLayout:'Meeting arrangement',furniture:'Furniture selection',clinicians:'Clinicians',beds:'Beds',wardRooms:'Ward rooms',treatmentStations:'Treatment stations',equipment:'Equipment / teaching type',students:'Students',classes:'Simultaneous classes',bedrooms:'Bedrooms',guestNeeds:'Guests',privacy:'Privacy preference',cafeSeats:'Café seats',hours:'Operating hours',activities:'Activities'}
const useKinds=[
  [/^(?:workplace|software house|office)$/i,'Software House'],
  [/^(?:residence|house|bungalow)$/i,'House'],
  [/^(?:opd|clinic|consultation|wards|treatment|diagnostics|hospital)$/i,'Hospital/Clinic'],
  [/^(?:IT training|training|training centre)$/i,'Training Centre'],
  [/^(?:café|cafe)$/i,'Café'],
  [/^(?:retail|bookstore)$/i,'Retail']
]
function keysFor(f,kind){
  const uses=namedUses(f)
  if(!uses.length)return groups[kind]||groups.Other
  const keys=uses.flatMap(use=>{
    const match=useKinds.find(([pattern])=>pattern.test(use))
    return groups[match?.[1]||kind]||groups.Other
  })
  if(uses.some(u=>/wards/i.test(u)))keys.push('beds','wardRooms','bedsPerRoom')
  if(uses.some(u=>/treatment/i.test(u)))keys.push('treatmentStations')
  keys.unshift('uses')
  return [...new Set(keys)]
}
export function fieldStates(f,kind){
  const values=effective(f)
  return Object.fromEntries(keysFor(f,kind).map(key=>{
    const v=values[key],policy=f.policies?.[key]||(v?.source==='explicit'?'specified':'delegate')
    const state=policy==='locked'?'locked':!v?.value?'unknown':v.source==='explicit'||v.source==='confirmed'?'specified':v.source
    return [key,{value:v?.value??'',policy,state,units:numeric.has(key)?'count':'text',scope:'floor',origin:v?.source||'unknown',reason:v?.reason||'',source:v?.provider||v?.source||null}]
  }))
}
export const numeric=new Set('people clinicians consultations visitors staff waitingSeats beds wardRooms bedsPerRoom treatmentStations students classes cafeSeats managers bedrooms parking'.split(' '))
export function migrateDecisions(f){
  f.policies??={}
  for(const [key,v] of Object.entries({...f.letCedarDecide,...f.policies})){
    if(typeof v==='boolean')f.policies[key]=v?'delegate':'specified'
  }
  for(const [k,v] of Object.entries(f.locked||{}))if(v===true)f.policies[k]='locked'
}
export function floorControls(f,i,kind){
  const states=fieldStates(f,kind)
  return '<div class="field-controls"><details><summary>Decision sources and locks</summary><small>A locked value is retained during regeneration. Each suggestion is editable before acceptance.</small></details>'+Object.entries(states).map(([key,{value:val,policy:mode}])=>{
    const attrs=' data-floor="'+i+'"'
    return '<div class="decision"><label>'+esc(names[key]||key)+'<input data-input="'+key+'"'+attrs+(numeric.has(key)?' type="number" min="0" max="500" step="1"':' maxlength="240"')+' value="'+esc(val)+'" placeholder="Unknown"></label><button type="button" data-suggest="'+key+'"'+attrs+'>Let Cedar suggest</button><label>Decision<select data-policy="'+key+'"'+attrs+'>'+[['delegate','Delegated'],['specified','User specified'],['locked','Lock value']].map(([v,l])=>'<option value="'+v+'" '+(v===mode?'selected':'')+'>'+l+'</option>').join('')+'</select></label><div role="status" data-offer="'+i+'-'+key+'"></div></div>'
  }).join('')+'</div>'
}
