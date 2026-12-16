import {extractedFields} from './brief-assist.js'
import {effective,resolvedAreas,fieldValue,attendance,briefError,labels,namedUses} from './brief-text.js'
import {kinds,names,numeric} from './floor-fields.js'
import {types,marks} from './building-icons.js'
import {esc} from './ui.js'
import {id} from './design.js'

const extras={
  House:'people bedrooms bathrooms kitchen pantry privacy guestNeeds parking',
  'Software House':'people shifts peakStaff workMode managers leads desks workPattern furniture workstationDevice cabins booths meetings meetingSeats meetingLayout conference conferenceSeats reception waitingSeats lounge pantry cafeteria prayer recreation serverRoom storage washrooms',
  'Training Centre':'students batches batchSize classes teaching labs computers instructors offices reception waitingSeats equipment projectors storage washrooms',
  Café:'cafeSeats serviceModel kitchen deliveries',Retail:'people shops deliveries',
  OPD:'people consultations clinicians waitingSeats staff equipment',
  Diagnostics:'staff equipment diagnostics',Treatment:'staff treatmentStations equipment',
  Wards:'beds wardRooms bedsPerRoom staff equipment',Pharmacy:'staff counters visitors',
  Emergency:'staff treatmentStations waitingSeats equipment',Custom:'people activities equipment'
}
export const captions={workstationDevice:'Workstation equipment',shifts:'Shifts per day',peakStaff:'Peak on-site employees',workMode:'Attendance',batches:'Batches per day',batchSize:'Largest batch',labs:'Computer labs',computers:'Student computers',instructors:'Instructors',projectors:'Projectors',conference:'Conference rooms',conferenceSeats:'Seats per conference room',cafeteria:'Cafeteria seats',prayer:'Prayer room',recreation:'Recreation room',storage:'Storage room',washrooms:'Washroom cubicles',leads:'Team leads',meetingSeats:'Seats per meeting room',reception:'Reception',lounge:'Team lounge',serverRoom:'Server room',booths:'Call booths',bathrooms:'Bathrooms',pantry:'Pantry',desks:'Desks',meetings:'Meeting rooms',tenure:'Upper floor use',daily:'Daily visitors',shops:'Shops',counters:'Counters',diagnostics:'Diagnostic rooms',exclusions:'Kya nahin chahiye?',...labels,...names}
const counts=new Set([...numeric,...'shifts peakStaff batches batchSize labs computers instructors projectors conference conferenceSeats cafeteria washrooms'.split(' '),'leads','meetingSeats','booths','bathrooms','desks','meetings','daily','shops','counters','diagnostics','offices','cabins','bedsPerRoom'])
const choices={workstationDevice:['Laptop','Desktop'],workMode:['On site','Hybrid'],storage:['Yes','No'],prayer:['Yes','No'],recreation:['Yes','No'],reception:['Yes','No'],lounge:['Yes','No'],serverRoom:['Yes','No'],tenure:['Same household','Rental','Business','Another use'],access:['shared','independent','controlled'],pantry:['Yes','No'],teaching:['Computer lab','Classroom','Workshop','Bootcamp'],kitchen:['Open','Closed','Hot kitchen','None'],serviceModel:['Takeaway','Dine-in','Counter service']}
const aliases={Hospital:'OPD',Clinic:'OPD',Bungalow:'House',Residence:'House',Training:'Training Centre',Workplace:'Software House','Hospital/Clinic':'OPD','Café/Retail':'Café'}
export const canonical=t=>kinds[t]||t
const group=t=>extras[aliases[t]||t]||extras.Custom
export const keys=(t,i)=>[...new Set((group(t)+(t==='Training Centre'||t==='Café'?'':' people')+' visitors daily hours accessibility exclusions'+(i?' access'+(['House','Bungalow','Residence'].includes(t)?' tenure':''):'')).split(' '))]
const value=(v,source='explicit')=>({value:String(v),source})
export function readMessage(a){
  delete a.classFit
  delete a.keepClassCount
  const text=a.text.replace(a.generatedText||'','').replace(/مینیجرز?|منیجرز?/g,' managers').replace(/عملہ|اسٹاف|سٹاف/g,' staff').replace(/ڈیسک/g,' desks').replace(/میٹنگ روم/g,' meeting room').replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776)).replace(/بیڈ روم|کمرے/g,' bedrooms').replace(/افراد|لوگ/g,' people').replace(/باتھ روم/g,' bathrooms')
  const fields=extractedFields(text,a.type)
  const previous=a.buildingFields
  const find=(k,re)=>{const m=text.match(re);if(m)fields[k]=value(m[1])}
  find('people',/(\d+)\s*(?:working\s+)?(?:peop(?:le|el|wel|els?|ewl)|persons?|workers?|employees?|afrad|logon?)\b/i)
  find('leads',/(\d+)\s*(?:team\s*leads?|leads?\s+of\s+(?:the\s+)?team)\b/i)
  find('meetingSeats',/(\d+)\s*(?:seats?|chairs?)\s*(?:per|in|ka|ki|wali)?\s*meeting/i)
  if(/server room/i.test(text))fields.serverRoom=value(/no server room/i.test(text)?'No':'Yes')
  find('people',/(\d+)\s*(?:team\s+)?members?\b/i)
  if(/\d+\s+(?:private\s+)?manager(?:s|['’]s)?\s+(?:private\s+)?(?:rooms?|cabins?|offices?)/i.test(text)){
    find('cabins',/(\d+)\s+(?:private\s+)?manager(?:s|['’]s)?\s+(?:private\s+)?(?:rooms?|cabins?|offices?)/i)
    delete fields.managers
    find('managers',/(\d+)\s+managers?\b(?!\s+(?:private\s+)?(?:rooms?|cabins?|offices?))/i)
  }
  if(/(?:another|one more|ek aur|aik aur)\s+meeting room/i.test(text))fields.meetings=value(1)
  if(/(?:do|two|2)\s+(?:call\s+)?booths?/i.test(text))fields.booths=value(2)
  find('booths',/(\d+)\s+(?:call\s+)?booths?/i)
  find('bathrooms',/(\d+)\s*(?:bathrooms?|baths?|washrooms?)/i)
  find('desks',/(\d+)\s*(?:desks?|workstations?)/i)
  find('meetings',/(\d+)\s*meeting rooms?/i)
  find('consultations',/(\d+)\s*consultations?(?: rooms?)?/i)
  find('cafeSeats',/(\d+)\s*(?:café |cafe )?seats?/i)
  find('daily',/(\d+)\s*daily visitors?/i)
  if(/pantry/i.test(text))fields.pantry=value(/no pantry|pantry nahi/i.test(text)?'No':'Yes')
  if(/open kitchen|کھلا کچن/i.test(text))fields.kitchen=value('Open')
  if(/kiray|rent|کرایہ/i.test(text))fields.tenure=value('Rental')
  if(/entrance alag|alag (?:raa?sta|entrance|entry)|separate (?:entrance|entry)|الگ (?:دروازہ|راستہ)/i.test(text))fields.access=value('independent')
  if(/no meeting|without meeting/i.test(text))fields.meetings=value(0)
  const allowed=keys(a.type,1)
  a.fields=Object.fromEntries(Object.entries(fields).filter(([k])=>allowed.includes(k)||['roomCounts','style','split','enclosed'].includes(k)))
  if(previous)for(const [k,v] of Object.entries(previous))a.fields[k]??=v
  a.fields.uses=value(a.type==='Custom'?a.name:canonical(a.type))
}
export function newArea(type,name=type){
  const a={id:id(),type,name,text:'',manual:false,fields:{},corrections:{},policies:{},custom:[],added:[]}
  readMessage(a)
  return a
}
export function newLevel(kind){
  return {id:id(),index:0,areas:['Mixed Use','Other',''].includes(kind)?[]:[newArea(kind)],removed:[]}
}
export function migrateLevels(brief){
  if(brief.levels)return brief.levels
  return brief.uses.map((use,i)=>{
    const f=brief.descriptions?.[i]
    const uses=f&&namedUses(f).length?namedUses(f):use.split(' + ')
    return {id:id(),index:0,removed:[],areas:uses.map(u=>{
      const a=newArea(aliases[u]||u,u)
      if(f){
        for(const k of ['text','fields','corrections','policies','research','meetingRevision'])if(f[k]!=null)a[k]=structuredClone(f[k])
        delete a.corrections.uses
        a.fields.uses=value(u)
        for(const [k,v] of Object.entries(f.locked||{}))if(v)a.policies[k]='locked'
      }
      a.manual=true
      return a
    })}
  })
}
export function compileLevels(brief){
  brief.guidedVersion=2
  brief.planningVersion??=3
  const resolved=resolvedAreas(brief)
  brief.descriptions=brief.levels.map((level,i)=>{
    const l={...level,areas:resolved[i]}
    const fields={},policies={},corrections={},fieldStates={}
    for(const a of l.areas){
      Object.assign(fields,a.fields);Object.assign(corrections,a.corrections);Object.assign(policies,a.policies)
      for(const [k,v] of Object.entries(effective(a))){
        fieldStates[a.id+'/'+k]={...v,project:brief.projectId,revision:brief.revision,floor:l.id,department:a.id,field:k,policy:a.policies[k]||'delegate'}
      }
    }
    if(!i)for(const k of ['access','tenure']){
      delete fields[k];delete policies[k];delete corrections[k]
      for(const field of Object.keys(fieldStates))if(field.endsWith('/'+k))delete fieldStates[field]
    }
    fields.uses=value(l.areas.map(a=>a.fields.uses.value).join(', '))
    return {custom:l.areas.flatMap(a=>a.custom||[]),deskGroup:l.areas[0]?.deskGroup,classFit:l.areas.length===1?l.areas[0].classFit:undefined,
      sharedTeam:!!i&&l.areas.some(a=>a.type==='Software House'&&!fieldValue(a,'people')&&!fieldValue(a,'desks'))&&brief.levels.slice(0,i).some(f=>f.areas.some(a=>a.type==='Software House')),text:l.areas.map(a=>a.text).join('\n').trim(),structured:true,fields,corrections,policies,fieldStates,method:'local',research:l.areas.flatMap(a=>a.research||[])}
  })
  brief.uses=brief.descriptions.map(f=>namedUses(f).join(' + '))
  brief.floorPeople=resolved.map(areas=>{
    const counts=areas.map(a=>attendance(a)).filter(x=>x>0)
    return counts.length?counts.reduce((n,x)=>n+Number(x),0):null
  })
  if(!brief.uses.some(u=>/OPD|clinic|consultation|public reception|ward|diagnostic|treatment/i.test(u))){
    for(const k of ['consultations','reception','seats'])delete brief[k]
  }
  if(brief.buildingPlan?.totals){
    const offices=resolved.flat().filter(a=>a.type==='Software House')
    if(offices.length){
      const totals={...brief.buildingPlan.totals}
      for(const k of ['people','desks','managers','leads','meetings'])totals[k]=offices.reduce((n,a)=>n+Number(fieldValue(a,k)),0)
      brief.buildingPlan.totals=totals
    }
  }
  brief.type=brief.uses.some(u=>/OPD|Wards|Diagnostics|Emergency/.test(u))?'Hospital':brief.buildingKind
}
export function floorProblem(l){
  if(!l.areas.length)return 'Pehle is floor ka use chunein.'
  for(const a of l.areas){
    if(!(a.text.trim()||a.manual))return a.name+' ke liye total ya form ki details dein.'
    if(fieldValue(a,'managers')!==''&&fieldValue(a,'cabins')!==''&&+fieldValue(a,'cabins')>+fieldValue(a,'managers'))return 'Private manager rooms exceed managers.'
    if(fieldValue(a,'people')!==''&&Number(fieldValue(a,'managers'))+Number(fieldValue(a,'leads'))>Number(fieldValue(a,'people')))return 'Managers aur team leads total logon mein shamil hain. Tadaad check karein.'
    if(fieldValue(a,'desks')!==''&&Number(fieldValue(a,'managers'))+Number(fieldValue(a,'leads'))>Number(fieldValue(a,'desks')))return 'Managers aur team leads ke liye desks kam hain.'
    if(fieldValue(a,'meetingSeats')!==''&&(+fieldValue(a,'meetingSeats')<2||+fieldValue(a,'meetingSeats')>24))return 'Har meeting room ke liye 2 se 24 seats chunein.'
    for(const c of a.custom||[])if(c.kind&&c.kind!=='note'&&(!/^\d+$/.test(c.value)||+c.value<1||+c.value>50))return c.name+' ke liye 1 se 50 tak tadaad dein.'
    if(+fieldValue(a,'conference')&&fieldValue(a,'conferenceSeats')!==''&&(+fieldValue(a,'conferenceSeats')<2||+fieldValue(a,'conferenceSeats')>24))return 'Conference room ke liye 2 se 24 seats chunein.'
    for(const key of ['shifts','batches','peakStaff','batchSize','desks','washrooms']){
      const v=fieldValue(a,key)
      if(v!==''&&(+v<1||(['shifts','batches'].includes(key)&&+v>12)))return captions[key]+' ki valid tadaad dein.'
    }
    if(fieldValue(a,'people')&&+fieldValue(a,'peakStaff')>+fieldValue(a,'people'))return 'On-site employees total se zyada hain.'
    if(fieldValue(a,'students')&&+fieldValue(a,'batchSize')>+fieldValue(a,'students'))return 'Batch students ke total se bara hai.'
    if(+fieldValue(a,'batchSize')&&+fieldValue(a,'batchSize')*(+fieldValue(a,'batches')||1)<+fieldValue(a,'students'))return 'Batches mein sab students ke liye jagah nahi hai.'
    if(attendance(a)&&+fieldValue(a,'classes')>attendance(a))return 'Classes ek waqt mein students se zyada hain.'
    if(attendance(a)&&+fieldValue(a,'managers') + +fieldValue(a,'leads')>attendance(a))return 'Managers aur leads peak staff se zyada hain.'
    if(+fieldValue(a,'labs')>(+fieldValue(a,'classes')||1))return 'Labs ke liye simultaneous classrooms barhayein.'
    if(+fieldValue(a,'projectors')>(+fieldValue(a,'classes')||1))return 'Har classroom mein ek projector ki jagah hai.'
    if(attendance(a)&&+fieldValue(a,'computers')>attendance(a))return 'Student computers batch se zyada hain.'
    if(a.type==='Software House'&&!a.text.trim()&&fieldValue(a,'desks')!==''&&attendance(a)>+fieldValue(a,'desks'))return 'Peak staff ke liye desks kam hain. Desks barhayein ya asal peak attendance dein.'
    if(a.type==='Software House'&&fieldValue(a,'workMode')!=='Hybrid'&&+fieldValue(a,'peakStaff')&&attendance(a)*(+fieldValue(a,'shifts')||1)<+fieldValue(a,'people'))return 'Sab employees ke liye shifts ya peak attendance barhayein, ya Hybrid chunein.'
    const error=briefError(a)
    if(error)return error
    for(const key of counts){
      const v=fieldValue(a,key)
      if(v!==''&&(!/^\d+$/.test(v)||+v>500))return (captions[key]||key)+' ki tadaad check karein.'
    }
    if(fieldValue(a,'desks')!==''&&+fieldValue(a,'desks')<+fieldValue(a,'managers'))return 'Manager positions exceed the desk count.'
  }
}
export function definition(k){
  return choices[k]?{type:'string',enum:choices[k]}:{type:counts.has(k)?'integer':'string'}
}
export function briefPatch(a,raw,i,requested=keys(a.type,i)){
  const fields={},review=[]
  const entry=v=>{
    const n=v.toLowerCase().replace(/[\s_-]+/g,' ').trim()
    if(/^(?:shared(?: entry| entrance| access| lobby)?|mushtarka|مشترکہ)$/.test(n))return 'shared'
    if(/^(?:(?:independent|private|separate)(?: entry| entrance| access)?|alag raa?sta|الگ راستہ)$/.test(n))return 'independent'
    if(/^(?:controlled(?: access| entry| entrance)?|restricted access)$/.test(n))return 'controlled'
    return ''
  }
  for(const k of keys(a.type,i)){
    if(!requested.includes(k)||a.corrections[k]||a.policies[k]==='locked'||!Object.hasOwn(raw,k))continue
    const x=raw[k]
    if(x==null||typeof x==='string'&&/^(?:unknown|unsure|pata nahi|not sure|n\/a)?$/i.test(x.trim()))continue
    let v=typeof x==='string'?x.trim():counts.has(k)&&Number.isSafeInteger(x)?String(x):''
    if(k==='access')v=entry(v)
    if(!v||v.length>200||choices[k]&&!choices[k].includes(v)||counts.has(k)&&(!/^\d+$/.test(v)||+v>500))review.push(k)
    else fields[k]=v
  }
  const error=suggestionError(a,fields,i)
  if(error)throw Error(error)
  return {fields,review}
}
export function suggestDefaults(a,i){
  const n=Number(fieldValue(a,'people'))
  const suggestions=Object.hasOwn(extras,aliases[a.type]||a.type)?({
    'Software House':{...(n>0?{desks:n}:{}),workPattern:'Focused work',meetings:n>12?2:1},
    'Training Centre':{teaching:'Classroom',classes:1},
    House:{kitchen:'Open',pantry:'Yes',privacy:'Family privacy'},
    Café:{serviceModel:'Dine-in',kitchen:'Hot kitchen'}
  })[aliases[a.type]||a.type]:null
  for(const [k,v] of Object.entries(suggestions||{accessibility:'Step-free approach'})){
    if(!a.corrections[k]&&a.policies[k]!=='locked'&&!a.fields[k]&&keys(a.type,i).includes(k))a.fields[k]=value(v,'Cedar assumption · editable')
  }
  a.manual=true
}
export function suggestionError(a,fields,i){
  const check=structuredClone(a)
  for(const [k,v] of Object.entries(fields)){
    if(!keys(a.type,i).includes(k)||a.corrections[k]||a.policies[k]==='locked')return 'Unexpected or locked field.'
    if(typeof v!=='string'||!v.trim()||v.length>200||choices[k]&&!choices[k].includes(v))return 'Invalid suggestion for '+k
    check.fields[k]=value(v,'AI suggestion')
  }
  check.manual=true
  return floorProblem({areas:[check]})
}
export function buildingForm(brief,undo){
  return '<h1>Kya banana hai?</h1><p>Har floor is type se shuru hoga. Agle step mein har floor ka use alag badal sakte hain.</p><div class="build-grid">'+types.map((t,i)=>'<button type="button" data-kind="'+t+'" aria-pressed="'+(t===brief.buildingKind)+'"><svg viewBox="0 0 32 32"><path d="'+marks[i]+'"/></svg>'+t+'</button>').join('')+'</div>'+
    (brief.buildingKind?'<div class="panel pair"><label>Project name<input name="name" maxlength="70" required value="'+esc(brief.name)+'"></label><label>Kitne floors? Ground mila kar<input name="count" type="number" min="1" max="8" required value="'+brief.levels.length+'"></label></div>':'')+
    (undo?'<button type="button" data-undo-kind>Undo type change</button>':'')
}
