import {bounds,signedArea} from './geometry.js'
import {frontages} from './frontage.js'
import {effective,fieldValue} from './brief-text.js'
import {newArea,readMessage,compileLevels,keys,definition,briefPatch,floorProblem} from './guided-brief.js'
import {designGuidance,planningRules} from './pakistan.js'
import {proposeTarget,targetError} from './floor-target.js'
import {types} from './building-icons.js'
import {floorName} from './design.js'

export const isOffice=a=>a.type==='Software House'
const numeric=x=>x!==''&&x!=null&&Number.isFinite(+x)?+x:null
const sum=(items,f)=>items.reduce((n,item)=>n+f(item),0)
const floorWords=['ground','first','second','third','fourth','fifth','sixth','seventh']
const normalize=text=>text.toLowerCase().replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776))
  .replace(/\b(?:gorund|groudn|groud)\b/g,'ground').replace(/\b(?:peopel|peopwel|peopwe?l|pepole|peopels|peoples)\b/g,'people')
  .replace(/\b(?:softw[a-z]*|sofwtare|spfwtare)\s+(?:hou?se|hosue|osue)\b/g,'software house')
  .replace(/\b(\d+)\s*(?:band[ae]y?|bandon|afraad|mulazimeen|logon)\b/g,'$1 people')
  .replace(/\b(?:do not want|do not add)\b/g,'no')
  .replace(/\b(ek|aik|one|do|two|teen|three)\b/g,v=>({ek:1,aik:1,one:1,do:2,two:2,teen:3,three:3})[v])
  .replace(/ٹیم لیڈ/g,'team lead').replace(/گراؤنڈ فلور/g,'ground floor').replace(/پہلی منزل/g,'first floor')
  .replace(/ملازمین|افراد/g,'people').replace(/میٹنگ روم/g,'meeting room')
// Only safe planning vocabulary and counts leave this device. The original
// message is used locally for parsing and for the editable draft.
const allowedWord=/^(?:[0-9]{1,3}|employees?|members?|people|managers?|team|leads?|log|staff|working|workers?|afrad|students?|workstations?|meetings?|chairs?|seats?|tables?|desks?|visitors?|cabins?|offices?|rooms?|training|classes|classrooms?|computer|lab|bootcamp|projector|it|equipment|clinic|hospital|opd|consultations?|doctors?|patients?|beds?|retail|shop[s]?|restaurant|caf[eé]|coffee|dining|kitchen|washrooms?|bedrooms?|bathrooms?|house|home|family|lounge|parking|shared|dedicated|private|separate|quiet|focus|open|closed|modern|storage|server|pantry|booths?|calls?|reception|waiting|entrance|recreation|gaming|studio|desks?|workspace|software|building|floors?|ground|first|second|third|fourth|fifth|sixth|seventh|level|upper|stairs?|lift|access|light|daylight|independent|same|above|total|including|include|whole|only|all|no|without|and|plus|per|har|alag|upar|ground|neeche|nahi|sirf|poori|puri|ki|ka|ke|par|aur|ma|mein|bhi|chahiye|mujhe|mujha|bana|ho|hai|laptops?|cooling|air|conditioning|hvac|west|east|north|south)$/iu
export function safeMessage(text){
  return (normalize(text.replace(/(?:https?:\/\/|\S+@|sk-|AIza|AQ\.)\S+/gi,' ')).match(/[\p{L}\p{N}]+/gu)||[]).filter(w=>allowedWord.test(w)).slice(0,300).join(' ')
}
export function siteContext(plot,b,previous){
  const {floors,buildable}=b.target
  const t=b.technical||{}
  return {units:'m',polygon:plot.points,buildable,north:plot.north,entrance:plot.entrance,
    edges:frontages(plot).map(({e,s0,s1,span})=>({use:['Road','Lane','Park','Open Ground','Open space','Neighbouring building','Mosque'].includes(e.context)?e.context:'Other',span,s0,s1,width:numeric(e.width)})),
    floors:floors.map(points=>({points,areaM2:+Math.abs(signedArea(points)).toFixed(2),bounds:bounds(points)})),
    setback:b.setbackKnown?b.setback:null,confirmed:!!b.confirmed,
    declaredLimits:{heightM:numeric(t['Height limit (m)']),coveragePercent:numeric(t['Coverage limit (%)']),
      sideSetbacksM:plot.edges.map((_,i)=>numeric(t['Side '+(i+1)+' Setback (m)'])),basis:'User inputs. Verify separately.'},
    roof:['Maintenance','Terrace','Solar','Water tank','Occupied roof'].includes(t['Roof use'])?t['Roof use']:null,
    futureFloors:numeric(t['Future floors']),
    structure:{sharedStair:floors.length>1?[4,10]:null,imposedKNm2:numeric(t['Imposed kN/m²']),loadSourceDeclared:!!t['Floor load assumptions and sources'],
      reserved:[previous?.core,...(previous?.stacks||[])].filter(Boolean).map(({x,z,w,d})=>[x,z,w,d])},
    equipment:(b.loads||[]).map(({level,count,mass,w,d,x,z})=>({level:/^(Ground floor|Level \d+|Roof)$/.test(level)?level:null,count,mass,w,d,x,z})),
    hvac:['Split cooling','Mixed','Ducted','Natural ventilation'].includes(t.HVAC)?t.HVAC:null,
    locked:previous?.floors.map(f=>[...f.items,...f.openings].filter(o=>f.manualEdits?.items?.[o.id]||f.manualEdits?.openings?.[o.id]).map(({x,z,w,d,at,size})=>({x,z,w,d,at,size})))}
}
function sections(text,n){
  const split=Array(n).fill(''),marks=[...text.matchAll(/\b(ground|first|second|third|fourth|fifth|sixth|seventh)(?:\s+floor)?\b|\b(?:level|floor)\s*(\d+)\b/gi)]
  for(const [j,m] of marks.entries()){
    const i=m[2]?+m[2]:floorWords.indexOf(m[1])
    if(i>=n)throw Error('Level '+i+' ke liye Building step par floors ki tadaad check karein.')
    split[i]+=' '+text.slice(m.index+m[0].length,marks[j+1]?.index??text.length)
  }
  return {global:text.slice(0,marks[0]?.index??text.length),split}
}
function extract(text,type){
  const a=newArea(type)
  a.text=text;readMessage(a)
  const fields=Object.fromEntries(Object.entries(a.fields).filter(([k])=>keys(type,1).includes(k)))
  const found=(k,re)=>{const n=text.match(re)?.[1];if(n!=null)fields[k]={value:n,source:'explicit'}}
  if(isOffice(a)){
    found('booths',/(\d+)\s*call booths?/)
    found('cabins',/(\d+)\s*(?:private )?cabins?/)
    found('meetingSeats',/meeting room(?:\s+(?:with|for|ke liye|mein|ki))?\s*(\d+)\s*(?:chairs?|seats?|log|people)/)
    if(/\breception\b/.test(text))fields.reception={value:/(?:no|without) reception|reception nahi/.test(text)?'No':'Yes',source:'explicit'}
    if(/\blounge\b/.test(text))fields.lounge={value:/(?:no|without) (?:team )?lounge|lounge nahi/.test(text)?'No':'Yes',source:'explicit'}
  }
  if(type==='Retail')found('shops',/(\d+)\s*shops?/)
  return fields
}
function inferredUse(s){
  for(const [use,re] of [['Software House',/software|office/],['Training Centre',/training|classroom|students|bootcamp/],['Café',/caf[eé]|restaurant|coffee/],['Retail',/shops?|retail/],['Clinic',/clinic|opd|hospital/],['House',/residence|bedroom|house/]])if(re.test(s))return use
}
const safeFacts=a=>Object.fromEntries(Object.entries(effective(a)).flatMap(([k,v])=>{
  if(!keys(a.type,1).includes(k))return []
  const raw=String(v.value)
  const safe=/^\d{1,3}$/.test(raw)||definition(k).enum?.includes(raw)?raw:safeMessage(raw)
  return safe?[[k,safe]]:[]
}))
const locked=(a,k)=>!!a.corrections[k]||a.policies[k]==='locked'||a.fields[k]?.source==='explicit'
export function prepareBuilding(plot,source,message,previous){
  const brief=structuredClone(source),n=brief.levels.length
  delete brief.proposal;delete brief.designTrace
  const text=normalize(message.trim())
  if(!text)throw Error('Building ka istemal aur zarooriyat likhein.')
  const floors=text.match(/\b(\d+)\s*(?:floors?|storeys?|manzil)\b/)
  if(floors&&+floors[1]!==n)throw Error('Building step mein '+n+' floors hain. Matn mein '+floors[1]+' hain. Pehle tadaad confirm karein.')
  const {global,split}=sections(text,n)
  const oldScope=brief.levels.flatMap(l=>l.areas).find(a=>a.scope==='building')
  const wholeOffice=extract(global,'Software House')
  const deskBasis=!wholeOffice.people&&wholeOffice.desks&&!oldScope&&!split.some(t=>extract(t,'Software House').people)
  if(deskBasis)wholeOffice.people=wholeOffice.desks
  let total=+(wholeOffice.people?.value||fieldValue(oldScope,'people')||0)
  if(!total&&/\b(?:whole|poori|puri|entire) building\b/.test(text))total=+(extract(text,'Software House').people?.value||0)
  const departments=[]
  // Keep whole-building quantities separate from any explicit floor requests.
  const assigned=split.map(t=>extract(t,'Software House'))
  const unassigned={}
  for(const k of ['managers','leads','meetings','cabins']){
    if(!wholeOffice[k])continue
    const rest=+wholeOffice[k].value-sum(assigned,v=>+(v[k]?.value||0))
    if(rest<0)throw Error('Floor par '+k+' ki tadaad building ke total se zyada hai.')
    unassigned[k]=rest
  }
  const allOffice=brief.levels.every(l=>l.areas.length&&l.areas.every(isOffice))
  const sharedStudents=allOffice?0:+(extract(global,'Training Centre').students?.value||0)
  for(const [i,level] of brief.levels.entries()){
    if(!level.areas.length){
      const type=inferredUse(split[i])||inferredUse(global)
      if(!type)throw Error(floorName(i)+' par use chunein ya uska naam brief mein likhein.')
      level.areas=[newArea(type)];level.index=0
    }
    for(const [j,a] of level.areas.entries()){
      // Replace inferred fields from the last accepted building proposal only.
      for(const [k,v] of Object.entries(a.buildingFields||{}))if(a.fields[k]?.source===v.source&&!a.corrections[k])delete a.fields[k]
      delete a.buildingFields
      if(a.scope==='building'){
        // An explicit change of scope transfers the entered count into the
        // building total. Other manually entered floor counts remain locked.
        delete a.corrections.people;delete a.policies.people
        delete a.fields.people
        if(!a.corrections.desks&&+fieldValue(a,'desks')===total&&a.fields.desks?.source!=='explicit')delete a.fields.desks
        a.scope='floor';a.fromBuilding=true
      }
      if(!a.text.trim()||a.fromBuilding){
        a.text=split[i].trim()
        a.fromBuilding=true
      }
      const local=extract(split[i],a.type),shared=extract(global,a.type)
      if(isOffice(a)){
        for(const [k,n] of Object.entries(unassigned)){
          if(!n)delete shared[k]
          else if(!i){
            shared[k]={value:String(n)}
            if(local[k])local[k]={value:String(n+ +local[k].value)}
          }
        }
      }
      for(const [k,v] of Object.entries({...(!i?shared:{}),...local})){
        if(!keys(a.type,i).includes(k)||isOffice(a)&&((k==='people'&&total&&(!local.people||oldScope===a))||(k==='desks'&&wholeOffice.desks&&!local.desks))||
            a.type==='Training Centre'&&k==='students'&&sharedStudents&&!local.students)continue
        if(locked(a,k)&&fieldValue(a,k)!==v.value)throw Error(floorName(i)+' · '+k+' ki pehle se tay value aur brief alag hain. Pehle floor par check karein.')
        if(!locked(a,k))a.fields[k]={...v,source:'Building · specified'}
      }
      a.manual=true
      departments.push({id:i+'-'+j,level:i,use:a.type==='Custom'?'Other':a.type,allowed:keys(a.type,i),facts:safeFacts(a),
        locks:keys(a.type,i).filter(k=>locked(a,k)||a.fields[k]?.source==='Building · specified'),
        extra:(a.custom||[]).filter(c=>['room','equipment','chairs'].includes(c.kind)).map(c=>({kind:c.kind,quantity:numeric(c.value),purpose:safeMessage(c.name)}))})
    }
  }
  compileLevels(brief)
  brief.target=proposeTarget(plot,brief,brief.mode,previous)
  const error=targetError(brief.target)
  if(error)throw Error(error)
  const offices=departments.filter(d=>d.use==='Software House')
  if(!offices.length)total=0
  if(total>500)throw Error('500 se zyada employees ka brief support nahi hota.')
  const totals={...(total?{people:total}:{}),...(sharedStudents?{students:sharedStudents}:{}),...Object.fromEntries(['managers','leads','meetings','desks','cabins'].filter(k=>offices.length&&wholeOffice[k]).map(k=>[k,+wholeOffice[k].value]))}
  if(total&&((totals.managers||0)+(totals.leads||0)>total))throw Error('Manager aur team lead total employees mein shamil hain. Counts check karein.')
  const fieldTypes=Object.fromEntries([...new Set(departments.flatMap(d=>d.allowed))].map(k=>[k,definition(k).enum||definition(k).type]))
  const context={version:1,fieldTypes,revision:brief.revision,building:types.includes(brief.buildingKind)?brief.buildingKind:'Other',language:/[\u0600-\u06ff]/.test(message)?'Urdu':/\b(ma|mein|chahiye|mujhe|mujha|par|poori|hai|ha|bana)\b/.test(text)?'Roman Urdu':'English',
    brief:safeMessage(message),totals,site:siteContext(plot,brief,previous),departments,regulations:planningRules(brief),
    designGuidance:brief.uses.map(use=>designGuidance[use]||'Keep entrances, stairs and activity routes clear.'),
    constraints:'Fields in locks are fixed. Whole building totals count once. One shared reception for the same company. Use exact departments and allowed keys. Avoid duplicating shared visitor facilities. Do not change any boundary.'}
  return {brief,context,deskBasis:!!deskBasis}
}

export function applyAllocation(prepared,proposal){
  const {context}=prepared,b=structuredClone(prepared.brief)
  if(proposal){
    if(proposal.version!==1||proposal.revision!==context.revision||!proposal.reason?.trim()||!Array.isArray(proposal.allocations)||proposal.allocations.length!==context.departments.length||
       !Array.isArray(proposal.ruleIds)||proposal.ruleIds.some(id=>!context.regulations.constraints.some(c=>c.id===id)))throw Error('Invalid building proposal or rule ID.')
    for(const d of context.departments){
      const a=b.levels[d.level].areas[+d.id.split('-')[1]],row=proposal.allocations.find(o=>o.id===d.id)
      if(!Array.isArray(row?.fields)||new Set(row.fields.map(o=>o.key)).size!==row.fields.length)throw Error('Missing or duplicate department data.')
      const raw={}
      for(const {key,value} of row.fields){
        if(!d.allowed.includes(key)||typeof value!=='string'||!value.trim())throw Error('Unsupported field in building proposal.')
        if(d.locks.includes(key)||isOffice(a)&&context.totals.people&&key==='people'||a.type==='Training Centre'&&context.totals.students&&key==='students')continue
        if(isOffice(a)&&['managers','leads','meetings','cabins'].includes(key)&&context.departments.some(x=>x.use===d.use&&x.locks.includes(key)))continue
        if(isOffice(a)&&['managers','leads','desks','meetings','cabins'].includes(key)&&key in context.totals)continue
        if(isOffice(a)&&context.totals.people&&key==='desks'&&!context.totals.desks)continue
        if(definition(key).type==='integer'&&value==='0'&&!['meetings','managers','leads','cabins','booths','desks','visitors','staff','bathrooms','offices','waitingSeats'].includes(key))continue
        raw[key]=value
      }
      const patch=briefPatch(a,raw,d.level)
      if(patch.review.length)throw Error('AI ki field check karein · '+patch.review.join(', '))
      for(const [k,v] of Object.entries(patch.fields))a.fields[k]={value:v,source:'Building · AI'}
    }
  }
  const offices=b.levels.flatMap((l,i)=>l.areas.flatMap((a,j)=>isOffice(a)?[{a,i,id:i+'-'+j}]:[]))
  const put=(a,k,value)=>{if(fieldValue(a,k)===''&&!locked(a,k))a.fields[k]={value:String(value),source:'Building · suggested'}}
  for(const [j,{a}] of offices.entries()){
    put(a,'reception',j?'No':'Yes')
    put(a,'meetings',j||context.totals.meetings!=null||offices.some(o=>fieldValue(o.a,'meetings')!=='')?0:1)
    if(+fieldValue(a,'meetings'))put(a,'meetingSeats',4)
    put(a,'lounge','Yes')
  }
  if(offices.length){
    const total=context.totals.people
    const given=offices.filter(({a})=>fieldValue(a,'people')!=='')
    if(!total&&!given.length&&!offices.some(({a})=>fieldValue(a,'desks')))throw Error('Software House mein kul kitne log kaam karenge? Employees ki tadaad likhein.')
    if(total){
      const fixed=sum(given,({a})=>+fieldValue(a,'people')),free=offices.filter(o=>!given.includes(o))
      const left=total-fixed
      if(left<free.length||!free.length&&left!==0)throw Error('Floor counts aur poori building ke '+total+' employees match nahi karte. Locked counts check karein.')
      const preferred=free.map(o=>{
        const v=proposal?.allocations.find(r=>r.id===o.id)?.fields.find(f=>f.key==='people')?.value
        return /^\d{1,3}$/.test(v)?Number(v):0
      })
      const valid=preferred.every(n=>Number.isInteger(n)&&n>0)&&sum(preferred,x=>x)===left
      const assigned=free.map(({a})=>Math.max(1,+fieldValue(a,'managers') + +fieldValue(a,'leads'),+fieldValue(a,'cabins')))
      if(left<sum(assigned,n=>n))throw Error('Team aur manager ki tadaad floor totals se zyada hai.')
      const weights=free.map(o=>context.site.floors[o.i].areaM2)
      for(let rest=left-sum(assigned,n=>n);rest>0;rest--){
        const pressure=assigned.map((v,j)=>v/weights[j])
        assigned[pressure.indexOf(Math.min(...pressure))]++
      }
      free.forEach(({a},j)=>{
        put(a,'people',valid&&preferred.every((v,k)=>v>=Math.max(1,+fieldValue(free[k].a,'managers') + +fieldValue(free[k].a,'leads')))?preferred[j]:assigned[j])
      })
    }
    for(const {a} of offices)if(!total&&!fieldValue(a,'people')&&fieldValue(a,'desks'))put(a,'people',fieldValue(a,'desks'))
    const freeDesks=offices.filter(({a})=>fieldValue(a,'desks')===''&&fieldValue(a,'people')!=='')
    let desks=context.totals.desks-sum(offices,({a})=>+fieldValue(a,'desks'))
    let staff=sum(freeDesks,({a})=>+fieldValue(a,'people'))
    for(const {a} of freeDesks){
      const people=+fieldValue(a,'people'),n=Number.isFinite(desks)?Math.round(desks*people/staff):people
      if(n<1)throw Error('Har working floor ke desks check karein.')
      put(a,'desks',n)
      desks-=n;staff-=people
    }
    if(Number.isFinite(desks)&&desks!==0)throw Error('Floor ke desks aur building ka total alag hain.')
  }
  if(context.totals.students){
    const classes=b.levels.flatMap(l=>l.areas.filter(a=>a.type==='Training Centre'))
    const free=classes.filter(a=>!fieldValue(a,'students'))
    let remaining=context.totals.students-sum(classes,a=>+fieldValue(a,'students'))
    if(remaining<free.length||!free.length&&remaining)throw Error('Students ka total aur floor counts check karein.')
    for(const [i,a] of free.entries()){
      const n=Math.ceil(remaining/(free.length-i))
      put(a,'students',n);remaining-=n
    }
  }
  for(const l of b.levels)for(const a of l.areas){
    if(a.type==='Training Centre'&&fieldValue(a,'students'))put(a,'teaching','Classroom')
    if(a.type==='Café')put(a,'serviceModel','Dine-in')
    const error=floorProblem({areas:[a]})
    if(error)throw Error(error)
  }
  b.buildingPlan={deskBasis:prepared.deskBasis,requested:{...context.totals},totals:{...context.totals},version:1,ruleVersion:context.regulations.version,ruleIds:proposal?.ruleIds||[]}
  compileLevels(b)
  return b
}
