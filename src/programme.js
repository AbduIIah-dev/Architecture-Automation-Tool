import {sharedOffice} from './people.js'
import {bounds,signedArea} from './geometry.js'
import {attendance,resolvedAreas,namedUses,fieldValue,classSplit,briefError} from './brief-text.js'
export const buildingTypes=['House','Clinic','Hospital','Office','Other','Software house','Training centre','Retail','Mixed-use']
export const uses=['Public reception','Consultation','Administration / training','Clinic','Residence','Workplace','Training','Retail']
export const departments=['OPD','Diagnostics','Treatment','Diagnostics and treatment','Wards','Administration']
export function departmentList(use){
  return (use||'').split(' + ').flatMap(u=>u==='Diagnostics and treatment'?['Diagnostics','Treatment']:[u])
}
export function wardCapacity(need={}){
  const perRoom=Math.max(1,Math.min(8,need.bedsPerRoom??4))
  if(need.wardBasis==='Ward rooms')return (need.wardRooms??1)*perRoom
  if(need.wardBasis==='Ward units')return (need.wardUnits??1)*(need.roomsPerUnit??2)*perRoom
  return need.beds??4
}
export function estimateFloor(brief,i,area){
  const rooms=programme(brief,i).reduce((n,r)=>n+r.w*r.d,0)
  const core=(brief.uses.length>1?40:0)+(brief.type==='Hospital'&&brief.uses.length>1?10:0)+5
  const demand=rooms*1.35+core
  return {rooms,core,demand,shortfall:Math.max(0,demand-area)}
}
export function floorOptions(type){
  return {Hospital:departments,House:['Residence'],Clinic:['Clinic','Public reception','Consultation','Administration / training'],Office:['Workplace','Administration / training'],'Software house':['Workplace','Training','Administration / training'],'Training centre':['Training','Administration / training'],Retail:['Retail']}[type]||[...uses,...departments]
}
export function defaults(type,count) {
  const byType={Hospital:['OPD','Diagnostics and treatment','Wards'],Office:['Workplace'],Other:['Workplace'],'House':['Residence'],'Clinic':['Public reception','Consultation','Administration / training'],'Software house':['Workplace'],'Training centre':['Training'],'Retail':['Retail'],'Mixed-use':['Retail','Workplace','Residence']}
  const options=byType[type]||['Workplace']
  if(type==='Clinic'&&count===1)return ['Clinic']
  return Array.from({length:count},(_,i)=>options[Math.min(i,options.length-1)])
}
export const allocations={
  seats:{label:'Waiting seats',uses:['Clinic','Public reception'],type:'Clinic'},
  consultations:{label:'Consultation rooms',uses:['Clinic','Consultation'],type:'Clinic'},
  bedrooms:{label:'Bedrooms',uses:['Residence'],type:'House'},
  workstations:{label:'Workstations',uses:['Workplace'],type:'Software house'},
  meetings:{label:'Meeting rooms',uses:['Workplace'],type:'Software house'},
  students:{label:'Training seats',uses:['Training'],type:'Training centre'},
  shops:{label:'Sales floors / shops',uses:['Retail'],type:'Retail'}
}
export const defaultBrief=()=>({name:'Untitled building',type:'Clinic',uses:defaults('Clinic',3),setback:0,
  people:null,staff:null,visitors:null,machines:[],seats:6,consultations:3,reception:true,bedrooms:3,
  accessible:false,workstations:12,meetings:1,server:false,students:12,shops:2,advanced:{}})
const spec={
  chair:[.64,.64,.49],sofa:[1.85,.8,.48],desk:[1.45,.74,.78],table:[1.9,1,.75],counter:[2,.78,1.05],
  couch:[.82,1.95,.72],cabinet:[.95,.46,1.35],bed:[1.55,2,.55],rack:[.75,.95,1.85],shelf:[1.5,.55,1.55],basin:[.62,.48,.84],wc:[.52,.72,.46],stove:[.8,.65,.9]
}
const fixture=(kind,name,x,z,extra={})=>({type:'furniture',kind,name,x,z,w:spec[kind][0],d:spec[kind][1],h:spec[kind][2],rotation:0,...extra})
const room=(role,name,w,d,fixtures,privacy=1)=>({role,name,w,d,fixtures,privacy})
// Only the seating grid changes. Each seat keeps its pitch, centre aisle and
// teaching space, including in saved projects and subsequent design requests.
function gridColumns(n,standard,columns){
  if(Number.isInteger(columns)&&columns>=2&&columns<=12)return Math.min(n,columns)
  return Math.min(standard,Math.max(1,Math.ceil(Math.sqrt(n))))
}
function seats(n,training=false,columns) {
  const blocks=[]
  if(training){for(let i=0;i<n;i++)blocks.push('chair')}
  else{for(let i=0;i<Math.floor(n/3);i++)blocks.push('sofa');for(let i=0;i<n%3;i++)blocks.push('chair')}
  const cols=gridColumns(blocks.length,training?5:3,columns), rows=Math.ceil(blocks.length/cols), pitch=training?1.35:2.2
  const furnishings=blocks.map((kind,i)=>fixture(kind,kind==='sofa'?'Waiting sofa':training?'Training chair':'Waiting chair',.7+(i%cols)*pitch+(i%cols>=Math.ceil(cols/2)?1:0),.85+Math.floor(i/cols)*1.6,{seats:kind==='sofa'?3:1}))
  const w=Math.max(4.5,cols*pitch+2.4),d=Math.max(4,rows*1.6+(training?3:1.6))
  if(training)furnishings.push(fixture('desk','Instructor desk',.9,d-1.45))
  return room(training?'training':'waiting',training?'Training room':'Public waiting',w,d,furnishings,training?1:0)
}
// A waiting bay has seating on two sides of a shared approach. Split the
// requested capacity across call points without adding spare seats.
function waitingBays(total) {
  const count=Math.ceil(total/8),bays=[]
  for(let i=0;i<count;i++){
    const n=Math.floor(total/count)+(i<total%count?1:0),pieces=[]
    let row=0
    for(let left=n;left>0;row++){
      const places=Math.min(3,left),right=row%2===1
      const x=right?3.6:.65,z=.75+Math.floor(row/2)*1.85
      if(places===3)pieces.push(fixture('sofa','Waiting sofa',x,z,{seats:3,rotation:right?180:0}))
      else for(let k=0;k<places;k++)pieces.push(fixture('chair','Waiting chair',x+k*.82,z,{seats:1,rotation:right?180:0}))
      left-=places
    }
    bays.push({...room('waiting',i?'Waiting bay '+(i+1):'Public waiting',5.95,Math.max(3.6,Math.ceil(row/2)*1.85+.8),pieces,0),open:true})
  }
  return bays
}
function desks(n,name='Work studio',columns) {
  const cols=gridColumns(n,4,columns),rows=Math.ceil(n/cols)
  const fixtures=[]
  for(let i=0;i<n;i++){
    const x=.7+i%cols*2.15+(i%cols>=Math.ceil(cols/2)?1:0),z=.75+Math.floor(i/cols)*2.45
    fixtures.push(fixture('desk','Workstation '+(i+1),x,z),fixture('chair','Task chair',x+.4,z+.94))
  }
  return room('work',name,Math.max(4,cols*2.15+2.2),Math.max(3.8,rows*2.45+1.3),fixtures,1)
}
const reception=()=>room('reception','Reception',5,4,[fixture('counter','Reception counter',.85,.95),fixture('chair','Reception chair',1.5,2)],0)
const consult=(n,hospital=false)=>hospital?room('consult','Consultation '+n,5.8,5,[
  fixture('couch','Examination couch',.65,.8),fixture('desk','Consultation desk',3.5,1.7),
  fixture('chair','Clinician chair',3.9,.7,{rotation:180}),fixture('chair','Patient chair',3.9,2.7),
  fixture('basin','Clinical basin',.65,3.8),fixture('cabinet','Medical storage',2.1,4.0)],2):room('consult','Consultation '+n,5,4.5,[fixture('couch','Examination couch',1.28,.75),fixture('desk','Consultation desk',2.55,.65),fixture('chair','Clinician chair',3,1.65),fixture('cabinet','Medical storage',2.65,3.2)],2)
const meeting=n=>room('meeting','Meeting room '+n,5,4.4,[fixture('table','Meeting table',1.5,1.55),...[[1.66,.65],[2.64,.65],[1.66,2.75],[2.64,2.75]].map(([x,z])=>fixture('chair','Meeting chair',x,z))],2)
function meetingFor(n,count){
  if(!count||count===4)return meeting(n)
  const columns=Math.ceil(count/2),width=columns*1.15
  const pieces=[fixture('table','Meeting table',1.5,1.7,{w:width,d:1.1})]
  for(let j=0;j<count;j++)pieces.push(fixture('chair','Meeting chair',1.72+Math.floor(j/2)*1.15,j%2?.78:3.07,{rotation:j%2?180:0}))
  return room('meeting','Meeting room '+n,width+3,4.65,pieces)
}
function workplace(f,brief,level){
  const managers=Number(fieldValue(f,'managers')||0),cabins=Number(fieldValue(f,'cabins')||0)
  const specified=fieldValue(f,'roomCounts').match(/(\d+) workstations?/i)
  const total=f.sharedTeam&&!managers&&!cabins?0:Math.max(managers,cabins,Number(fieldValue(f,'desks')||specified?.[1]||attendance(f)||fieldValue(f,'staff')||(managers||brief.workstations)||12))
  const rooms=[],open=r=>({...r,open:true})
  const shared=sharedOffice(brief,level)
  const sharedLobby=shared||level>0&&/^(workplace|office|software house)$/i.test(brief.uses[0])&&
    /\b(?:use|share) (?:the )?ground[ -]floor reception\b/i.test(f.text)
  const waiting=fieldValue(f,'waitingSeats')
  if(fieldValue(f,'reception')==='Yes'||fieldValue(f,'reception')!=='No'&&!sharedLobby&&(!f.sharedTeam||/reception/i.test(f.text)))rooms.push(open({...reception(),name:'Visitor reception',fixtures:[...reception().fixtures,...(waiting===''?[fixture('chair','Visitor waiting chair',3.6,1.25)]:[])]}))
  const meetings=Number(fieldValue(f,'meetings')||fieldValue(f,'roomCounts').match(/(\d+) meeting rooms?/i)?.[1]||(f.sharedTeam||shared&&!fieldValue(f,'meetingSeats')&&!fieldValue(f,'meetingLayout')?0:brief.meetings||1))
  for(let i=0;i<meetings;i++){
    const group=meetingFor(i+1,+fieldValue(f,'meetingSeats')),decision=fieldValue(f,'meetingLayout')||f.intent?.meetingGroup||'face-to-face'
    const table=group.fixtures[0],round=/round|gol/i.test(decision)!==Boolean((f.meetingRevision||0)%2)
    if(round&&group.fixtures.length===5)Object.assign(table,{shape:'round',x:1.82,z:1.45,w:1.25,d:1.25})
    table.designDecision=(fieldValue(f,'meetingLayout')?'User':f.intent?f.intent.provider:'Cedar')+' · '+decision;rooms.push(group)
  }
  if(+waiting)rooms.push(...waitingBays(+waiting))
  else if(waiting===''&&Number(fieldValue(f,'visitors'))>1)rooms.push(seats(Number(fieldValue(f,'visitors'))))
  for(let j=1;j<=+fieldValue(f,'conference');j++){
    const group=meetingFor(j,+fieldValue(f,'conferenceSeats')||10)
    rooms.push({...group,role:'conference',name:'Conference room '+j})
  }
  for(let left=+fieldValue(f,'cafeteria'),j=1;left>0;left-=8,j++){
    const group=meetingFor(j,Math.min(left,8))
    for(const o of group.fixtures)o.name=o.kind==='chair'?'Cafeteria chair':'Dining table'
    rooms.push(open({...group,name:'Cafeteria table '+j,role:'dining'}))
  }
  if(fieldValue(f,'storage')==='Yes')rooms.push(room('storage','Office storage',3.8,3.6,[fixture('shelf','Storage shelves',.8,1)],2))
  if(fieldValue(f,'prayer')==='Yes')rooms.push(room('prayer','Prayer room',4.8,4.5,[fixture('shelf','Shoe shelf',.7,.5)],2))
  if(fieldValue(f,'recreation')==='Yes')rooms.push(room('recreation','Recreation room',5.8,4.8,[fixture('table','Game table',1.9,1),fixture('sofa','Sofa',1.9,3)]))

  if(fieldValue(f,'pantry')==='Yes')rooms.push(room('refresh','Staff pantry',4.4,3.8,[
    fixture('counter','Tea counter',.65,.72),fixture('basin','Pantry sink',3,.72)],1))
  if(fieldValue(f,'lounge')!=='No')rooms.push(open(room('lounge','Project lounge',6,4.8,[
    fixture('sofa','Project sofa',1.45,2.6,{asset:'lounge-sofa',seats:2}),
    fixture('table','Laptop coffee table',1.72,1.84,{w:1.25,d:.55,h:.46}),
    fixture('chair','Discussion chair',1.55,.75,{rotation:180}),fixture('chair','Discussion chair',2.7,.75,{rotation:180})])))
  if(f.sharedTeam)rooms.push(open(room('quiet','Quiet work area',4.8,4.2,[fixture('table','Shared worktable',1.4,1.45),fixture('chair','Focus seat',1.9,2.75)])))
  for(let j=0;j<Number(fieldValue(f,'booths'));j++)rooms.push(room('booth','Call booth '+(j+1),3.2,3.6,[fixture('chair','Call chair',1.2,1.15)],2))
  for(let i=0;i<cabins;i++)rooms.push({...desks(1,'Private manager room '+(i+1)),role:'manager'})
  if(managers>cabins)rooms.push(open({...desks(managers-cabins,'Manager work area'),role:'manager'}))
  const pattern=fieldValue(f,'workPattern')
  const groupSize=[4,6,8].includes(f.deskGroup)?f.deskGroup:/pair programming/i.test(pattern)?2:/individual focus|focused work/i.test(pattern)?4:8
  for(let n=0;n<total-Math.max(cabins,managers);n+=groupSize){
    const count=Math.min(groupSize,total-Math.max(cabins,managers)-n),columns=Math.ceil(count/2),pieces=[]
    for(let j=0;j<count;j++){
      const x=.7+Math.floor(j/2)*1.65+(j>=4?.85:0),reverse=j%2===0
      pieces.push(fixture('desk','Team workstation',x,reverse?1.84:2.59,{rotation:reverse?180:0}),fixture('chair','Task chair',x+.4,reverse?.91:3.49,{rotation:reverse?180:0}))
    }
    rooms.push(open(room('work','Team '+(1+Math.floor(n/groupSize)),1.4+columns*1.65+(columns>2?.85:0),5.2,pieces)))
  }
  if(fieldValue(f,'serverRoom')==='Yes'||fieldValue(f,'serverRoom')!=='No'&&(brief.server||/\b(?:1|one) (?:dedicated )?server room\b/i.test(f.text)))rooms.push(room('server','Server room',3.3,3.5,[fixture('rack','Server rack',.7,.8)],2))
  let leads=+fieldValue(f,'leads')
  for(const r of rooms)for(const o of r.fixtures)if(o.kind==='desk')
    Object.assign(o,{laptop:fieldValue(f,'workstationDevice')!=='Desktop',...(fieldValue(f,'furniture')==='Compact desk'?{w:1.25}:fieldValue(f,'furniture')==='Adjustable desk'?{h:.9}:{}),name:r.role==='manager'?'Manager workstation':leads-->0?'Team lead workstation':'Team workstation'})
  return rooms
}
function distribute(total,indices,i) {
  if(!indices.includes(i))return 0
  return Math.floor(total/indices.length)+(indices.indexOf(i)<total%indices.length?1:0)
}
function describedProgramme(brief,i,f){
  if(briefError(f))return []
  const result=[],uses=namedUses(f)
  const storage=name=>room('storage',name,3.8,3.6,[fixture('shelf','Supplies shelving',.8,1)],2)
  for(const use of uses){
    const start=result.length
    if(/training|classroom|computer lab/i.test(use)){
      const admissions=room('reception','Reception',6.6,4.8,[...reception().fixtures,fixture('sofa','Admissions waiting sofa',3.45,1.1,{seats:3,rotation:180,asset:'lounge-sofa',optional:true})],0)
      const students=attendance(f)||12
      const waiting=Number(fieldValue(f,'waitingSeats')||Math.min(12,Math.max(3,Math.ceil(students/5))))
      const hasReception=fieldValue(f,'reception')!=='No'
      if(hasReception)result.push(admissions)
      if(fieldValue(f,'waitingSeats')!==''){
        admissions.fixtures.pop()
        if(waiting)result.push(...waitingBays(waiting))
      }else if(students>12||waiting>3||!hasReception)result.push(seats(waiting))
      else admissions.fixtures.at(-1).optional=false
      const it=/\bIT\b|computer|laptop/i.test(use+' '+fieldValue(f,'equipment')+' '+fieldValue(f,'teaching'))
      const groups=classSplit(f),labs=Number(fieldValue(f,'labs')||(it?groups.length:0))
      const instructors=Number(fieldValue(f,'instructors')||groups.length)
      let computers=Number(fieldValue(f,'computers')||groups.slice(0,labs).reduce((n,v)=>n+v,0))
      groups.forEach((n,j)=>{
        if(!n)return
        const columns=f.classFit?.columns,labRoom=j<labs,hasDesks=labRoom||computers>0||fieldValue(f,'equipment')==='Workshop benches'
        const lab=hasDesks?desks(n,'Classroom',columns):seats(n,true,columns)
        if(!hasDesks)lab.fixtures=lab.fixtures.filter(o=>o.name!=='Instructor desk')
        lab.role='classroom';lab.name=(labRoom?'IT classroom ':'Classroom ')+(j+1)
        lab.fixtures.forEach(o=>{o.z+=2.2;if(o.kind==='desk'){o.laptop=computers>0;if(o.laptop)computers--;else o.noDevice=true}})
        lab.d+=2.2
        const projector=j<+fieldValue(f,'projectors')
        lab.fixtures.push(fixture('cabinet','Teaching display',lab.w/2-1,.24,{w:2,d:.17,h:1.65,...(projector?{projector:true}:{})}))
        if(j<instructors)lab.fixtures.push(fixture('desk','Instructor workstation',.7,.85,{laptop:labRoom}))
        result.push(lab)
      })
      if(instructors>groups.length)result.push(desks(instructors-groups.length,'Instructor workroom'))
      if(fieldValue(f,'storage')!=='No')result.push(storage('Teaching materials'))
      for(let n=0;n<Number(fieldValue(f,'offices')||0);n++)result.push(desks(1,'Admin office '+(n+1)))
    }else if(/caf[eé]|coffee shop/i.test(use)){
      const n=Number(fieldValue(f,'cafeSeats')||12),tables=Math.ceil(n/2)
      let cols=Math.min(4,Math.ceil(Math.sqrt(tables)))
      const generous=brief.guidedVersion&&brief.target?.floors[i]&&Math.abs(signedArea(brief.target.floors[i]))>Math.max(380,18*n)&&uses.length===1&&brief.levels[i].areas.length===1
      const takeaway=/takeaway|counter service|take.out/i.test(fieldValue(f,'serviceModel'))
      const fixtures=generous?[fixture('counter','Order & payment',1.4,1.4),fixture('counter','Pickup',4.9,1.4)]:[fixture('counter',takeaway?'Order and takeaway counter':'Order and pickup',1,1.1)]
      const spread=generous&&brief.target.mode!=='compact'&&brief.planningVersion>=3&&n>=8&&n<=32&&!takeaway&&
        Math.abs(signedArea(brief.target.floors[i]))>Math.max(500,23*n)&&!fieldValue(f,'exclusions')
      // Retain the covers and spacing. On a shallow plate a four-column
      // grid can be deeper than the entire building.
      if(!spread&&brief.target?.floors[i]?.length){
        const box=bounds(brief.target.floors[i])
        const maxCols=Math.floor((box.w-1.6)/(generous?3.05:2.25))
        const maxRows=Math.floor((box.d-(generous?4.4:3.5))/3.6)
        if(maxRows>0&&maxCols>=2){
          const minCols=Math.ceil(tables/maxRows)
          if(minCols<=maxCols)cols=Math.max(minCols,Math.min(cols,maxCols))
        }
      }
      const rows=Math.ceil(tables/cols)
      for(let j=0;j<(spread?2:tables);j++){
        const x=1+j%cols*(generous?3.05:2.25),z=(generous?5.1:3.7)+Math.floor(j/cols)*3.6
        const joined=n>=8&&j<2
        if(!joined||j===0)fixtures.push(fixture('table',joined?'Shared café table':'Café table '+(j+1),x,z,{shape:generous&&!joined&&j%2?'round':'rectangle',w:joined?(generous?4.15:3.35):1.1,d:.7,h:.73}))
        fixtures.push(fixture('chair','Café seat',x+.2,z-.78,{seats:1,rotation:180}))
        if(j*2+1<n)fixtures.push(fixture('chair','Café seat',x+.2,z+.83,{seats:1}))
      }
      if(generous){
        result.push({...room('cafe','Public café',spread?7.6:cols*3.05+1.6,spread?7.6:rows*3.6+4.4,fixtures,0),open:true},
          room('prep','Café preparation',6,4.8,[fixture('counter','Preparation bench',.7,.6),fixture('basin','Handwash',3.25,.75),fixture('cabinet','Cold storage',4.5,.6)],2),
          room('service','Staff & lockers',4.5,4,[fixture('cabinet','Staff lockers',.45,.5,{w:2.2}),fixture('table','Staff table',1,2,{w:1.2,d:.7}),fixture('chair','Staff chair',1.2,1.24,{rotation:180})],2),
          room('receiving','Delivery & sorting',4.5,4.3,[fixture('counter','Goods check',.65,.5),fixture('shelf','Delivery racks',2.7,1.5)],2),
          room('washup','Wash-up',4.25,3.8,[fixture('basin','Rinse sink',spread?3.05:.55,.6),fixture('counter','Drying bench',spread?.5:1.6,.6)],2),
          room('storage','Café stock',4.25,3.8,[fixture('shelf','Dry stock',.45,.55),fixture('shelf','Supplies',2.2,.55)],2))
      }else result.push(room('cafe','Public café',cols*2.25+1.6,rows*3.6+3.5,fixtures,0),room('prep','Café preparation',5,4,[fixture('counter','Preparation bench',.8,.7),fixture('basin','Wash station',3.45,.8)],2),storage('Café stock'))
      if(spread){
        // Keep four places at the communal table. Redistribute the remaining
        // covers, including an odd last seat, without adding capacity.
        for(let j=0;j<tables-2;j++){
          const quiet=j%2===0
          const pieces=[fixture('table',quiet?'Round café table':'Window table',1.57,1.8,{w:1.2,d:.85,h:.73,shape:quiet?'round':'rectangle'}),
            fixture('chair','Café seat',1.8,.99,{seats:1,rotation:180,w:quiet?.68:.88})]
          if(2*j+5<n)pieces.push(fixture('chair','Café seat',1.8,2.8,{seats:1,w:.68}))
          result.push({...room('seating',(quiet?'Quiet table ':'Window nook ')+(j+1),4.45,4.6,pieces,0),open:true})
        }
        if(!fieldValue(f,'enclosed')&&Math.abs(signedArea(brief.target.floors[i]))>600){
          result.push(room('drinks','Espresso & drinks',4.8,4.3,[fixture('counter','Espresso bar',.6,.6),fixture('basin','Bar sink',3.25,.6),fixture('shelf','Cups & supplies',.55,2.7)],1),
            room('cold','Cold store',3.9,3.8,[fixture('cabinet','Refrigeration',.5,.5,{w:1.3}),fixture('shelf','Chilled goods',2,.5)],2),
            room('waste','Waste & cleaning',3.8,3.7,[fixture('basin','Service sink',.8,.8),fixture('cabinet','Recycling bins',1.7,.6,{w:1.45})],2))
        }
      }
      if(spread)for(const r of result.filter(r=>['drinks','waste','cold'].includes(r.role)))r.assumption=true
      if(/hot|cook|full kitchen/i.test(fieldValue(f,'kitchen')))result.find(r=>r.role==='prep').fixtures.push(fixture('stove','Cooking range',2.2,2.4))
    }else if(/^(?:workplace|office|software house)$/i.test(use)){
      result.push(...workplace(f,brief,i))
    }else if(use==='Pharmacy'){
      for(let n=0;n<Number(fieldValue(f,'counters')||1);n++)result.push(room('pharmacy','Pharmacy '+(n+1),4.4,4,[fixture('counter','Dispensing counter',.7,1.6),fixture('shelf','Medicines',.7,.3)],1))
    }else if(use==='Emergency'){
      for(let n=0;n<Number(fieldValue(f,'treatmentStations')||1);n++)result.push(room('emergency','Emergency bay '+(n+1),4.4,4.5,[fixture('couch','Examination couch',.7,.7),fixture('basin','Handwash',3,.5)],2))
    }else if(/bookstore|bookshop/i.test(use)){
      result.push(room('bookstore',use,5,4.8,[fixture('shelf','Bookshelves',.8,.8),fixture('shelf','Bookshelves',.8,2.4),fixture('counter','Book counter',2.7,1)],1))
    }else{
      const recognized={'public reception':'Public reception',consultation:'Consultation',clinic:'Clinic',office:'Workplace',workplace:'Workplace',house:'Residence',residence:'Residence',opd:'OPD',wards:'Wards',treatment:'Treatment',diagnostics:'Diagnostics',retail:'Retail'}[use.toLowerCase()]
      if(recognized){
        const needs={...brief.floorNeeds?.[i]}
        for(const [label,key] of Object.entries({bedroom:'bedrooms','consultation room':'consultations',workstation:'workstations','meeting room':'meetings',shop:'shops'})){
          const amount=fieldValue(f,'roomCounts').match(new RegExp('(\\d+)\\s+'+label+'s?\\b','i'))
          if(amount&&+amount[1]<=500)needs[key]=+amount[1]
        }
        for(const [k,n] of [['bedrooms','bedrooms'],['clinicians','consults'],['treatmentStations','treatment']])if(fieldValue(f,k))needs[n]=Number(fieldValue(f,k))
        for(const key of ['beds','wardRooms','bedsPerRoom','shops','diagnostics'])if(fieldValue(f,key))needs[key]=Number(fieldValue(f,key))
        if(fieldValue(f,'consultations')!=='')needs.consults=Number(fieldValue(f,'consultations'))
        if(needs.consultations!=null&&fieldValue(f,'consultations')==='')needs.consults=needs.consultations
        if(fieldValue(f,'waitingSeats')!=='')needs.seats=Number(fieldValue(f,'waitingSeats'))
        if(needs.wardRooms!=null)needs.wardBasis='Ward rooms'
        const local={...brief,staff:fieldValue(f,'staff')?Number(fieldValue(f,'staff')):brief.staff,descriptions:null,uses:[recognized],floorNeeds:[needs],floorPeople:[brief.floorPeople?.[i]??null],machines:floorMachines(brief,i).map(o=>({...o,floor:0}))}
        const suite=programme(local,0).filter(r=>r.role!=='washroom')
        const privacySource=f.research?.find(ref=>ref.use===use&&ref.action==='private-consult')
        if(privacySource)for(const r of suite.filter(r=>r.role==='consult')){
          // A narrow movable screen shields the examination couch from the public entrance.
          r.d+=.9 // Rear aisle connects the exam couch to the handwash point with the screen fitted.
          r.fixtures.push(fixture('cabinet','Examination privacy screen',.45,.3,{w:1.45,d:.12,h:1.64,reference:privacySource.url}))
        }
        if(recognized==='Workplace')suite.sort((a,b)=>Number(b.role==='meeting')-Number(a.role==='meeting'))
        if(recognized==='Residence'){
          const kitchen=suite.find(r=>r.role==='kitchen')
          if(kitchen&&fieldValue(f,'kitchen')==='Open')kitchen.open=true
          if(kitchen&&fieldValue(f,'kitchen')==='None')suite.splice(suite.indexOf(kitchen),1)
          if(fieldValue(f,'pantry')==='Yes')suite.push({...room('storage','Pantry',2,2,[fixture('shelf','Pantry shelf',.25,.25)]),open:true})
          if(brief.guidedVersion)for(const r of suite){
            if(r.role==='living')Object.assign(r,{open:true,w:4.4,d:4})
            if(r.role==='kitchen')Object.assign(r,{w:3.8,d:3.1})
            if(r.role==='bedroom')Object.assign(r,{w:3.45,d:3.45,fixtures:[fixture('bed','Bed',.5,.6),fixture('cabinet','Wardrobe',2.35,.6)]})
          }
          const guest=fieldValue(f,'guestNeeds'),bedrooms=suite.filter(r=>r.role==='bedroom')
          if(bedrooms.length&&/overnight|guest bedroom|guest room|meh?maan|meh?man/i.test(guest)){
            bedrooms[0].name='Guest bedroom'
            bedrooms[0].guestRoom=true
          }
          const people=Number(fieldValue(f,'people'))
          if(people>0){
            const places=Math.min(people,8),columns=Math.ceil(places/2),width=Math.max(1.2,columns*.83)
            const fixtures=[fixture('table','Family dining table',1.05,1.7,{w:width,d:.85})]
            for(let n=0;n<places;n++)fixtures.push(fixture('chair','Dining chair',1.13+Math.floor(n/2)*.83,n%2?2.75:.83,{rotation:n%2?0:180,seats:1}))
            suite.push({...room('dining','Family dining',width+(brief.guidedVersion?2.1:2.3),brief.guidedVersion?3.65:4.5,fixtures),open:true})
          }
          suite.sort((a,b)=>Number(a.role==='bedroom')-Number(b.role==='bedroom'))
        }
        result.push(...suite.filter(r=>!result.some(previous=>previous.name===r.name)))
      }else {
        const specialist=room('custom',use,5.6,5,[fixture('table','Activity table',1.2,1.4)],1)
        const finding=f.research?.find(r=>r.use===use&&r.action==='padded-handling')
        if(finding)specialist.fixtures.push(fixture('counter','Padded handling bench',.7,3.45),fixture('cabinet','Padded transport box storage',3.85,3.4))
        if(f.research?.some(r=>r.use===use&&r.action==='secure-storage'))specialist.fixtures.push(fixture('cabinet','Lockable staff storage',3.85,3.4))
        const action=f.research?.find(r=>r.use===use)?.action
        if(action==='handwashing')specialist.fixtures.push(fixture('basin','Staff wash point',3.8,3.4))
        if(action==='inspection')specialist.fixtures.push(fixture('counter','Inspection bench',.7,3.4))
        result.push(specialist)
      }
    }
    // Budget useful support activities only after requested rooms, the shared
    // sanitary bay, a possible stair and clear routes. Owner exclusions win.
    const plate=brief.target?.floors[i]
    const capacity=plate?Math.abs(signedArea(plate)):0
    const budget=(capacity-(brief.uses.length>1?45:5))*.68-16-result.reduce((n,o)=>n+o.w*o.d,0)
    if(brief.planningVersion>=3&&brief.target?.mode!=='compact'&&uses.length===1&&brief.levels[i].areas.length===1&&budget>48&&
      !fieldValue(f,'exclusions')&&!fieldValue(f,'enclosed')&&!/only|sirf|صرف/i.test(f.text)){
      const add=(role,name,w,d,pieces)=>result.push({...room(role,name,w,d,pieces,1),open:true,assumption:true})
      if(/^(workplace|office|software house)$/i.test(use)){
        if(!fieldValue(f,'pantry'))add('refresh','Tea point',4.4,3.85,[fixture('counter','Tea counter',.65,.75),fixture('basin','Sink',3,.75),fixture('cabinet','Supplies',.65,2.5)])
        if(budget>78&&fieldValue(f,'storage')!=='No')add('print','Print & supplies',4.1,3.55,[fixture('cabinet','Print station',.65,.7,{w:1.35}),fixture('shelf','Paper and supplies',2.2,.7)])
        if(budget>140&&Number(fieldValue(f,'people'))>=10)add('review','Standing project review',5.2,4.15,[fixture('cabinet','Project display',1.4,.4,{w:2.4,d:.2,h:1.65}),fixture('table','Standing review table',1.3,1.85,{w:2.6,d:.85,h:1.05})])
      }
      if(/^(residence|house|bungalow)$/i.test(use)){
        add('utility','Laundry & linen',3.8,3.45,[fixture('basin','Utility sink',.55,.6),fixture('cabinet','Linen cupboard',1.65,.6,{w:1.5})])
        if(budget>60)add('entry','Entry storage',3.4,3.2,[fixture('cabinet','Coat cupboard',.6,.6,{w:1.9}),fixture('shelf','Shoe rack',.65,2.15)])
      }
      if(/training|classroom|computer lab/i.test(use)){
        add('resources','Resource library',4.8,4.5,[fixture('shelf','Reference books',.75,.6),fixture('shelf','Handouts',2.5,.6),fixture('table','Resource counter',1.4,2.5)])
      }
    }
    for(const r of result.slice(start))r.tenant=use
  }
  // Old free-text custom fields remain notes. Only explicitly spatial items
  // reserve geometry. They go through the same placement and access checks.
  for(const item of f.custom||[]){
    const n=Number(item.value),name=item.name?.trim()
    if(!name||!Number.isInteger(n)||n<1||n>50)continue
    if(item.kind==='room')for(let j=0;j<n;j++){
      result.push(room('activity',name+(n>1?' '+(j+1):''),4.8,4.2,[fixture('table','Activity table',1.3,1.35),fixture('chair','Activity chair',1.85,2.6)]))
    }
    if(item.kind==='chairs')result.push({...seats(n,true),role:'seating',name,fixtures:seats(n,true).fixtures.filter(o=>o.kind==='chair').map(o=>({...o,name:name+' chair'}))})
    if(item.kind==='equipment')for(let j=0;j<n;j++)result.push(room('equipment',name+(n>1?' '+(j+1):''),3.6,3.4,[fixture('cabinet',name,1.15,1,{equipment:true,mass:null})]))
  }
  const loose=floorMachines(brief,i).filter(machine=>!result.some(r=>r.fixtures.some(o=>o.equipment&&o.name===machine.name)))
  for(const machine of loose){
    const qty=machine.count??1
    if(!qty||!machine.name)continue
    const w=machine.w||1.4,d=machine.d||1.2,cols=Math.ceil(Math.sqrt(qty))
    const fixtures=Array.from({length:qty},(_,n)=>fixture('cabinet',machine.name,1+n%cols*(w+1.2),1+Math.floor(n/cols)*(d+1.2),{equipment:true,w,d,mass:machine.mass??null,quantityConfirmed:machine.count!=null}))
    result.push(room('equipment','Equipment · '+machine.name,1.5+cols*(w+1.2),1.5+Math.ceil(qty/cols)*(d+1.2),fixtures,1))
  }
  const peak=attendance(f)||12
  const bays=+fieldValue(f,'washrooms')||Math.max(1,Math.min(8,Math.ceil(peak/30)))
  const sanitary=[]
  for(let n=0;n<bays;n++)sanitary.push(fixture('wc','WC '+(n+1),.75+n*1.65,.85))
  sanitary.push(fixture('basin','Washbasin',.75+bays*1.65,.7))
  if(brief.guidedVersion&&uses.includes('Residence')){
    for(let n=0;n<Number(fieldValue(f,'bathrooms')||1);n++)
      result.push(room('washroom','Bathroom '+(n+1),2.45,2.6,[fixture('wc','WC',.35,.4),fixture('basin','Basin',1.4,.4)],2))
  }else if(bays>8){
    for(let j=0;j<bays;j+=6){
      const n=Math.min(bays-j,6)
      result.push(room('washroom','Shared washroom '+(1+j/6),2+n*1.65,3.8,[...sanitary.slice(0,n),fixture('basin','Washbasin',.75+n*1.65,.7)],2))
    }
  }else result.push(room('washroom','Shared washroom',2+bays*1.65,3.8,sanitary,2))
  for(const a of f.programme||[]){
    if(a.basis==='optional'||!a.activity)continue
    const words=(a.activity+' '+a.form).toLowerCase()
    const matches={reception:/reception|check.in|arrival|enquiry/,work:/coding|software|desk work|team work/,manager:/manag/,meeting:/meeting|client discussion/,lounge:/lounge|informal|collaborat/,waiting:/wait/,washroom:/washroom|toilet/,consult:/consult|examin/,cafe:/dining|dine|coffee|pickup|order/,prep:/prepar|cook/,storage:/stor/,classroom:/teach|learn|classroom/}
    const match=result.find(r=>matches[r.role]?.test(words)||words.includes(r.name.toLowerCase()))
    if(match){(match.activities??=[]).push(a.activity);continue}
    if(/outdoor/i.test(a.form))continue
    const q=room('activity',a.activity.slice(0,65),5.2,4.6,[fixture('table','Activity worktable',1.35,1.65),fixture('chair','Activity seat',1.85,2.9)],/quiet|private/i.test(a.privacy)?2:1)
    q.open=!/enclosed/i.test(a.form);q.activities=[a.activity];result.push(q)
  }
  const limit=Number(fieldValue(f,'enclosed'))
  if(limit){
    const priority=r=>['washroom','manager','consult','ward','treatment','bedroom'].includes(r.role)?0:r.role==='meeting'?1:2
    const ordered=result.filter(r=>!r.open).sort((a,b)=>priority(a)-priority(b))
    const privateRoles=['washroom','consult','ward','treatment','bedroom']
    for(const r of ordered.slice(limit)){
      if(privateRoles.includes(r.role)||r.role==='manager'&&fieldValue(f,'cabins'))continue
      r.open=true
    }
    const extra=result.filter(r=>r.open && !['reception','lounge'].includes(r.role))
    for(const r of extra.slice(0,Math.max(0,limit-ordered.length)))r.open=false
  }
  return result
}
export function programme(brief,i,use=brief.uses[i]) {
  const areas=brief.levels?.[i]?.areas
  if(areas?.length>1&&brief.descriptions){
    const result=[]
    for(const a of resolvedAreas(brief)[i]){
      const rooms=describedProgramme(brief,i,a)
      for(const r of rooms){
        if(['reception','washroom','equipment'].includes(r.role)&&result.some(o=>o.name===r.name))continue
        if(result.some(o=>o.name===r.name))r.name=a.name+' · '+r.name
        r.department=a.id
        result.push(r)
      }
    }
    return result
  }
  if(brief.descriptions?.[i]?.text||brief.descriptions?.[i]?.structured)return describedProgramme(brief,i,brief.descriptions[i])
  const selected=departmentList(use)
  if(selected.length>1&&!selected.every(d=>departments.includes(d))){
    const merged=new Map()
    for(const d of selected)for(const room of programme(brief,i,d))merged.set(room.name,room)
    return [...merged.values()]
  }
  const spaces=[],indices=(...kinds)=>brief.uses.flatMap((s,j)=>departmentList(s).some(d=>kinds.includes(d))?[j]:[])
  const qty=(key,...kinds)=>{
    const matching=indices(...kinds),specified=brief.floorNeeds||[]
    if(specified[i]?.[key]!=null)return specified[i][key]
    const fixed=matching.reduce((total,j)=>total+(specified[j]?.[key]||0),0)
    return distribute(Math.max(0,(brief[key]??0)-fixed),matching.filter(j=>specified[j]?.[key]==null),i)
  }
  const addN=(n,fn)=>{for(let j=0;j<n;j++)spaces.push(fn(j+1))}
  const occupancy=brief.floorPeople?.[i]??distribute(brief.people??((brief.staff??0)+(brief.visitors??0)),brief.uses.map((_,j)=>j),i)
  if(selected.some(u=>departments.includes(u))){
    const need=brief.floorNeeds?.[i]||{}
    if(i===0||selected.some(u=>['OPD','Treatment'].includes(u)))spaces.push(reception())
    if(selected.includes('OPD')){
      const demand=need.seats??Math.max(3,Math.ceil(occupancy*.5))
      if(brief.target)spaces.push(...waitingBays(demand));else if(demand)spaces.push(seats(demand))
      addN(need.consults??need.doctors??2,n=>consult(n,true))
    }
    if(selected.includes('Diagnostics')){
      const machines=(brief.machines||[]).filter(o=>o.floor===i)
      // A single indicative object is shown for an unknown quantity.
      const count=Math.max(1,machines.reduce((n,o)=>n+(o.count??1),0))
      const fixtures=[],pitchX=Math.max(2.5,...machines.map(o=>(Number(o.w)||1.4)+1.1)),pitchZ=Math.max(2.5,...machines.map(o=>(Number(o.d)||1.2)+1.1))
      for(const machine of machines)for(let k=0;k<(machine.count??1);k++){
        const j=fixtures.length
        fixtures.push({...fixture('cabinet',machine.name||'Diagnostic equipment',1+(j%3)*pitchX,1+Math.floor(j/3)*pitchZ),equipment:true,mass:machine.mass,quantityConfirmed:machine.count!=null,dimensionStatus:machine.w&&machine.d?'User-entered footprint':'Indicative planning envelope · confirm manufacturer dimensions',w:machine.w||1.4,d:machine.d||1.2})
      }
      if(!fixtures.length)fixtures.push(fixture('desk','Diagnostic bench',1,1))
      addN(need.diagnostics??1,n=>room('diagnostics','Diagnostics '+n,Math.max(5,2+Math.min(count,3)*pitchX),Math.max(4.8,2+Math.ceil(count/3)*pitchZ),n===1?fixtures:[fixture('desk','Diagnostic bench',1,1)],0))
    }
    if(selected.includes('Treatment')&&!selected.includes('OPD')&&!brief.target)spaces.push(seats(Math.max(3,Math.ceil(occupancy*.12))))
    if(selected.includes('Treatment'))spaces.push(room('storage','Clinical store',3.6,3.4,[fixture('shelf','Clean supplies',.6,.6)],1))
    if(selected.includes('Treatment'))addN(need.treatment??1,n=>room('treatment','Treatment '+n,5.5,5,[fixture('couch','Treatment couch',1.3,1),fixture('basin','Washbasin',3.7,1),fixture('cabinet','Clinical supplies',3.7,3)],1))
    if(selected.includes('Wards')){
      const total=wardCapacity(need),perRoom=Math.min(8,Math.max(1,need.bedsPerRoom??4))
      for(let start=0;start<total;start+=perRoom){
        const count=Math.min(perRoom,total-start),beds=Array.from({length:count},(_,j)=>fixture('bed','Patient bed '+(start+j+1),1+(j%2)*3.4,1+Math.floor(j/2)*3.5))
        const wardName=need.wardBasis==='Ward units'?'Unit '+(1+Math.floor(start/perRoom/(need.roomsPerUnit??2)))+' · Ward ':'Ward '
        spaces.push(room('ward',wardName+(1+start/perRoom),7,1.3+Math.ceil(count/2)*3.5,[...beds,...beds.map((b,j)=>fixture('cabinet','Bedside locker '+(j+1),b.x+1.6,b.z,{w:.45,d:.45,h:.65}))],2))
      }
      spaces.push(desks(1,'Nursing station'))
    }
    if(selected.includes('Administration'))spaces.push(desks(need.desks??3,'Administration'))
  }
  if(['Public reception','Clinic'].includes(use)){
    if(brief.reception && i===indices('Public reception','Clinic')[0]) spaces.push(reception())
    const n=qty('seats','Public reception','Clinic');if(n)spaces.push(seats(n))
  }
  if(['Consultation','Clinic'].includes(use))addN(qty('consultations','Consultation','Clinic'),consult)
  if(use==='Administration / training') spaces.push(desks(Math.max(2,Math.ceil((brief.staff||4)/2)),'Administration'),seats(brief.floorNeeds?.[i]?.students??Math.max(6,occupancy),true))
  if(use==='Residence'){
    spaces.push(room('living','Living room',Math.max(5,Math.ceil(Math.sqrt(Math.max(occupancy,brief.family||0)*1.7))),4.5,[fixture('sofa','Family sofa',1,2.9,{asset:'lounge-sofa'}),fixture('table','Coffee table',1.3,1.35,{w:1.15,d:.55,h:.46})],0))
    addN(qty('bedrooms','Residence'),n=>room('bedroom','Bedroom '+n,4.5,4.2,[fixture('bed','Bed',.7,.72),fixture('cabinet','Wardrobe',3.05,.8)],2))
    spaces.push(room('kitchen','Kitchen',4.2,3.8,[fixture('counter','Kitchen worktop',.6,.6),fixture('stove','Cooktop',2.75,.6)],1))
  }
  if(use==='Workplace'){
    const n=qty('workstations','Workplace');if(n)spaces.push(desks(n))
    addN(qty('meetings','Workplace'),meeting)
    if(brief.server && i===indices('Workplace')[0])spaces.push(room('server','Server room',3.3,3.5,[fixture('rack','Server rack',.7,.8)],2))
  }
  if(use==='Training') spaces.push(seats(Math.max(1,qty('students','Training')),true))
  if(use==='Retail')addN(qty('shops','Retail'),n=>room('retail','Sales floor '+n,Math.max(5,Math.ceil(Math.sqrt(occupancy*1.8))),5.6,[fixture('shelf','Display shelf',.7,.7),fixture('shelf','Display shelf',.7,2.1),fixture('counter','Sales counter',2.6,3.7)],0))
  spaces.push(room('washroom',brief.accessible?'Accessible washroom concept':'Washroom',brief.accessible?3.6:2.8,brief.accessible?3.8:3.2,[fixture('wc','WC',.5,.55),fixture('basin','Washbasin',1.65,.6)],2))
  if(occupancy>0 && ['Workplace','Consultation','Public reception','Clinic','Training','Administration / training'].includes(use)){
    const publicSpace=spaces.find(r=>['waiting','work','training','consult'].includes(r.role))
    if(publicSpace)publicSpace.d=Math.max(publicSpace.d,Math.ceil(occupancy*1.4/publicSpace.w))
  }
  return spaces
}
export function floorMachines(brief,i){
  const saved=(brief.machines||[]).filter(o=>Number(o.floor)===i)
  const f=brief.descriptions?.[i]
  if(!f||!namedUses(f).some(use=>/^(?:OPD|Clinic|Hospital|Wards|Treatment|Diagnostics|Consultation)$/i.test(use)))return saved
  const records=[...saved]
  for(const raw of fieldValue(f,'equipment').split(/[;\n]+/)){
    const text=raw.trim()
    if(!text||/^(none|unknown|unspecified|koi nahi)$/i.test(text))continue
    const mass=text.match(/\s*(?:@|at|of|weighing)\s*(\d+(?:[.,]\d+)?)\s*kg(?: each)?$/i)
    const title=mass?text.slice(0,mass.index).trim():text
    const quantity=title.match(/^(\d+)\s*(?:[x×]\s*|\s+)(.+)$/i)
    const name=quantity?quantity[2]:title
    if(!name||records.some(r=>r.name?.toLowerCase()===name.toLowerCase()))continue
    records.push({floor:i,name,count:quantity?Number(quantity[1]):null,mass:mass?Number(mass[1].replace(',','.')):null})
  }
  return records
}
export function loadBrief(m,i) {
  const machines=[...floorMachines(m.brief,i),...(m.brief.loads||[]).filter(o=>o.level===m.floors[i].name)
    .map(o=>({...o,name:o.type,mass:o.mass>0?o.mass:null}))]
  return {occupancy:m.brief.floorPeople?.[i]??null,machines,knownMass:machines.reduce((n,e)=>n+(e.mass!=null&&e.count!=null?e.mass*e.count:0),0),unknown:machines.some(e=>e.count==null||e.mass==null)}
}
