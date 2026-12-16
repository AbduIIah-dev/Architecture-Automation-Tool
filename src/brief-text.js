export const labels={visitors:'Peak visitors',workPattern:'Work pattern',meetingLayout:'Meeting arrangement',furniture:'Furniture selection',guestNeeds:'Guest needs',privacy:'Privacy preference',clinicians:'Clinicians',bedrooms:'Bedrooms',treatmentStations:'Treatment stations',uses:'Uses',activities:'Activities',roomCounts:'Room requests',beds:'Beds kul',wardRooms:'Ward rooms',bedsPerRoom:'Beds per ward room',managers:'Manager positions',cabins:'Private manager rooms',enclosed:'Enclosed room limit',people:'Peak people',staff:'Staff',students:'Students kul',classes:'Simultaneous classes',split:'Students per class',offices:'Offices',cafeSeats:'Café seats',waitingSeats:'Waiting seats',equipment:'Equipment',hours:'Operating hours',access:'Public access',style:'Style',budget:'Budget',future:'Future floors',hvac:'HVAC preference'}
const numbers={ek:1,one:1,do:2,two:2,teen:3,three:3,chaar:4,four:4}
const digit=s=>s.toLowerCase().replace(/\b(ek|one|do|two|teen|three|chaar|four)\b/g,w=>numbers[w])
const types=[['IT training',/\bIT\s+training|computer lab/i],['Training',/training|classrooms?/i],['Café',/caf[eé]|coffee shop/i],['Bookstore',/book\s*store|bookshop/i],['Event space',/event space/i],['Ceramics studio',/ceramic[s]? studio|pottery studio/i],['Public reception',/public reception|reception and waiting/i],['Consultation',/consultation/i],['Clinic',/\bclinics?\b/i],['Retail',/\b(?:retail|shops?)\b/i],['Residence',/\b(?:house|ghar|bungalow)\b/i],['Workplace',/software house/i],['Workplace',/office|workplace/i],['Wards',/\b(?:wards?|beds?)\b/i],['OPD',/\bOPD\b/i],['Treatment',/treatment/i],['Diagnostics',/diagnostic/i]]
export function localFields(text){
  const fields={}
  const put=(k,v,source='explicit')=>{if(v!=null&&v!=='')fields[k]={value:String(v),source}}
  const clauses=text.split(/[.!?;\n]|\s+(?:but|lekin)\s+/i)
  const positive=clauses.map(s=>s.replace(/(?:no|without|do not want|don't want)\s+(?:an?\s+)?[\wé -]+?(?=,|\sand\s|$)/gi,'').replace(/[\wé-]+\s+(?:nahi|nahin|nhi)\s*(?:chahiye)?/gi,'')).join('. ')
  const useText=positive.replace(/training cent(?:re|er) (?:band|closes|is closed)[^.,]*/gi,'')
  const uses=types.filter(([,re])=>re.test(useText)).map(([u])=>u)
    .filter(u=>!(u==='Residence'&&/software house/i.test(positive))&&!(u==='Consultation'&&/clinic|\bOPD\b/i.test(positive))&&!(u==='Training'&&/IT training|computer lab/i.test(positive))&&!(u==='Workplace'&&/training/i.test(positive)))
  // Preserve named activities accompanying a recognised tenant, including unfamiliar specialist uses.
  for(const chunk of useText.split(/,|\band\b|\baur\b|ke saath/i)){
    const title=chunk.match(/(?:^|\b(?:a|an|small|chhoti|chhota)\s+)([a-z][a-z -]{1,65}?\s+(?:atelier|studio|workshop|archive|library|gallery|laboratory|theatre|theater))\b/i)?.[1]
    if(title&&!types.some(([,re])=>re.test(title)))uses.push(title.replace(/^(?:a|an|small|chhoti|chhota)\s+/i,'').trim())
  }
  if(!uses.length&&/\bhospital\b/i.test(positive))uses.push('OPD')
  if(!uses.length&&/\bmanagers?\b/i.test(positive))uses.push('Workplace')
  if(uses.includes('Residence')&&!/hospital|ward|clinic|OPD/i.test(useText)){
    const wardIndex=uses.indexOf('Wards')
    if(wardIndex>=0)uses.splice(wardIndex,1)
  }
  if(uses.includes('Café')&&!/retail|bookshop|retail shop/i.test(useText)&&/coffee shop/i.test(useText)){
    const shopIndex=uses.indexOf('Retail')
    if(shopIndex>=0)uses.splice(shopIndex,1)
  }
  if(uses.length)put('uses',[...new Set(uses)].join(', '))
  else if(positive.trim()&&!/nahi|without|don't want|do not want|\bno\b/i.test(text))put('uses',positive.trim().replace(/[., ]+$/,'').slice(0,120),'suggested')
  const s=digit(positive)
  for(const [k,re] of Object.entries({bedsPerRoom:/(\d+)\s*beds? per (?:ward )?room/i,wardRooms:/(\d+)\s*(?:separate )?ward rooms?/i,beds:/(\d+)\s*beds?\b(?! per)/i,staff:/(\d+)\s*(?:staff|employees)/,students:/(\d+)\s*students?/,classes:/(\d+)\s*(?:simultaneous\s+)?class(?:es|rooms?)?/,offices:/(\d+)\s*offices?/,cafeSeats:/(\d+)[ -]*seats?/,people:/(\d+)\s*(?:total\s+)?(?:people|log|persons|staff|employees|workers)/i,managers:/(\d+)\s+(?:private\s+)?managers?\b/i,cabins:/(\d+)\s+(?:private manager|manager private)\s+(?:rooms?|cabins?)/i,enclosed:/(?:exactly|only|sirf)\s+(\d+)\s+(?:enclosed|band)\s+(?:rooms?|kamr[ae]y?)/i}))put(k,s.match(re)?.[1])
  for(const [k,re] of Object.entries({visitors:/(\d+) visitors?/i,clinicians:/(\d+) (?:clinicians?|doctors?)/i,bedrooms:/(\d+) bedrooms?/i,treatmentStations:/(\d+) treatment stations?/i}))put(k,s.match(re)?.[1])
  if(uses.includes('Residence')){
    put('people',s.match(/(?:family|household) of (\d+)|(?:ghar|family) (?:mein|main) (\d+) (?:afrad|log)/)?.slice(1).find(Boolean))
    put('guestNeeds',s.match(/(?:overnight guests?|guest bedroom|mehmaan ke liye kamra|mehman ke liye kamra)/)?.[0])
    put('privacy',s.match(/(?:private family area|family privacy|separate guest (?:area|access)|alag guest area)/)?.[0])
  }
  put('workPattern',s.match(/(?:hybrid work|pair programming|individual focus|focused work)/)?.[0])
  put('meetingLayout',s.match(/(?:round[ -]table|face[ -]to[ -]face) meetings?|(?:meeting room|meeting) with (?:a )?(round table)/)?.[0])
  const counts=s.match(/\b\d+\s+(?:bedrooms?|consultation rooms?|workstations?|meeting rooms?|shops?|offices?|ward rooms?)\b/gi)
  if(counts)put('roomCounts',counts.join(', '))
  const activities=s.match(/(?:computer training|IT training|teaching|admissions|patient consultation|book sales|events|takeaway|dine-in)/gi)
  if(activities)put('activities',activities.join(', '))
  if(!uses.includes('Café'))delete fields.cafeSeats
  put('waitingSeats',s.match(/(\d+)\s+waiting seats?/i)?.[1])
  if(/shaam|evening|after hours/i.test(s))put('hours','Evening')
  if(/independent|separate (?:evening )?access|alag khula|guzre baghair|apn[ia] (?:public )?entry/i.test(s))put('access','independent')
  else if(/shared lobby/i.test(s))put('access','shared')
  else if(fields.hours&&uses.includes('Café'))put('access','independent','suggested')
  if(fields.students&&fields.classes){const n=+fields.students.value,c=+fields.classes.value;if(c>0&&c<=30&&n>=c)put('split',Array.from({length:c},(_,i)=>Math.floor(n/c)+(i<n%c?1:0)).join(', '),'suggested')}
  for(const [k,re] of Object.entries({style:/\b(modern|minimalist|industrial|rustic|traditional)\b/i,equipment:/\b(laptops?|computers?|kilns?|projectors?)\b/i,budget:/\bbudget\s*[^.;\n]{1,55}/i,future:/[^.,;]*(?:future floor|future mein|additional floor)[^.,;]*/i,hvac:/[^.,;]*(?:HVAC|air conditioning|ventilation)[^.,;]*/i}))put(k,text.match(re)?.[0]?.trim())
  const clinical=/clinic|hospital|opd|diagnostic|ward|treatment/i.test(uses.join(' '))
  if(clinical){
    const devices=s.match(/(?:\d+\s*(?:[x×]\s*)?)?(?:MRI(?: scanner)?|CT scanner|ultrasound(?: machine)?|X-ray(?: machine)?|dialysis machine)s?\b(?:\s*(?:@|at|of|weighing)\s*\d+(?:[.,]\d+)?\s*kg(?: each)?)?/gi)
    if(devices?.length)put('equipment',devices.join('; '))
  }
  return fields
}
export function effective(f){
  const out={...f?.fields,...f?.corrections}
  const n=Number(out.batchSize?.value)||Math.ceil(Number(out.students?.value)/Math.max(1,+out.batches?.value||1)),c=Number(out.classes?.value)
  if(!f?.corrections?.split && (!out.split?.value||out.split.source==='suggested') && Number.isInteger(n)&&Number.isInteger(c)&&c>0&&c<=30&&n>=c)
    out.split={value:Array.from({length:c},(_,i)=>Math.floor(n/c)+(i<n%c?1:0)).join(', '),source:'suggested'}
  return out
}
export const fieldValue=(f,k)=>effective(f)[k]?.value??''
export const namedUses=f=>fieldValue(f,'uses').split(',').map(u=>u.trim()).filter(Boolean)
// Only a declared shift or batch arrangement changes attendance.
export function attendance(f){
  const training=f.type==='Training Centre'||!!fieldValue(f,'students')
  const n=Number(fieldValue(f,training?'students':'people')||fieldValue(f,'cafeSeats'))
  const shifts=Number(fieldValue(f,training?'batches':'shifts'))||1
  return Number(fieldValue(f,training?'batchSize':'peakStaff'))||Math.ceil(n/Math.max(1,shifts))
}
export function classSplit(f){
  const total=attendance(f)||12,count=Number(fieldValue(f,'classes')||1)
  const split=fieldValue(f,'split').split(',').map(Number)
  if(split.length===count&&split.every(x=>Number.isInteger(x)&&x>0)&&split.reduce((a,b)=>a+b,0)===total)return split
  return Array.from({length:count},(_,i)=>Math.floor(total/count)+(i<total%count?1:0))
}
export function briefError(f){
  for(const k of ['consultations','parking','clinicians','bedrooms','visitors','treatmentStations','managers','cabins','enclosed','students','classes','people','staff','offices','cafeSeats','beds','wardRooms','bedsPerRoom','waitingSeats']){
    const raw=fieldValue(f,k);if(raw!==''&&(!/^\d+$/.test(raw)||+raw>(k==='classes'?30:500)||+raw<(['parking','waitingSeats','visitors','staff','managers','offices','cabins','beds','treatmentStations','wardRooms'].includes(k)?0:1)))return labels[k]+' ki valid tadaad dein.'
  }
  if(namedUses(f).some(use=>/^(?:OPD|Clinic|Hospital|Wards|Treatment|Diagnostics|Consultation)$/i.test(use))){
    for(const line of fieldValue(f,'equipment').split(/[;\n]+/)){
      const quantity=line.trim().match(/^(\d+)\s*(?:[x×]\s*|\s+)(.+)$/i)
      if(quantity&&(+quantity[1]<1||+quantity[1]>500))return 'Equipment quantity must be between 1 and 500 per entry.'
    }
  }
  if(+fieldValue(f,'managers')>+(fieldValue(f,'people')||500))return 'Manager positions exceed the total headcount. Revise either quantity.'
  if(fieldValue(f,'enclosed') && +fieldValue(f,'cabins')+1>+fieldValue(f,'enclosed'))return 'Private manager rooms and the enclosed washroom exceed the room limit.'
  if(/\b\d+\s+wards?\b/i.test(f.text||'')&&!fieldValue(f,'beds')&&!fieldValue(f,'wardRooms'))return 'Beds kul chahiye ya alag ward rooms? Requirement summary mein tadaad dein.'
  if(+fieldValue(f,'bedsPerRoom')>8)return 'Ek ward room ke liye 1 se 8 beds dein.'
  if(+fieldValue(f,'classes')>+(fieldValue(f,'students')||500))return 'Students aur classes ki tadaad check karein.'
  if(f.corrections?.split?.value){const parts=fieldValue(f,'split').split(',').map(Number);if(parts.join()!==classSplit(f).join())return 'Split ka total students aur classes se milna chahiye.'}
  return ''
}

// Legacy drafts can store the whole company's total on a single floor. Resolve
// it once, without overwriting the original message or any explicit floor counts.
export function resolvedAreas(b){
  const levels=b.levels.map(l=>l.areas.slice())
  for(const group of levels.flat().filter(a=>a.scope==='building'&&fieldValue(a,'people'))){
    const peers=levels.flat().filter(a=>a.type===group.type)
    const available=peers.filter(a=>a===group||!fieldValue(a,'people'))
    const total=+fieldValue(group,'people')
    let left=total-peers.filter(a=>!available.includes(a)).reduce((s,a)=>s+Number(fieldValue(a,'people')),0)
    const minima=available.map(a=>Math.max(1,+fieldValue(a,'managers') + +fieldValue(a,'leads'),+fieldValue(a,'cabins')))
    const allocation=minima.slice()
    left-=minima.reduce((n,x)=>n+x,0)
    if(left<0||left>500)continue
    while(left-->0)allocation[allocation.indexOf(Math.min(...allocation))]++
    available.forEach((a,index)=>{
      const floor=levels.find(row=>row.includes(a)),n=String(allocation[index])
      const corrections={...a.corrections,people:{value:n,source:'Building allocation'}}
      if(a===group&&+fieldValue(a,'desks')===total&&!a.corrections.desks&&a.policies.desks!=='locked')corrections.desks={value:n,source:'Building allocation'}
      floor[floor.indexOf(a)]={...a,scope:'floor',corrections}
    })
  }
  return levels
}
