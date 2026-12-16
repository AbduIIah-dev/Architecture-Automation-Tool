import {effective,namedUses} from './brief-text.js'

// The role order names the destinations, and adjacency pairs guide placement within each suite.
const patterns=[
  {match:/training|classroom|computer lab/i,actors:['Admission visitors','Students','Instructors'],activities:['Enquiry','Wait between classes','Attend class','Teach'],sequence:['reception','waiting','classroom'],near:{waiting:'reception',classroom:'waiting',work:'reception',storage:'classroom'},reason:'Enquiry at the public approach and shared waiting keep arrivals outside the teaching rooms.'},
  {match:/caf[eé]|coffee shop/i,actors:['Café guests','Kitchen staff'],activities:['Order','Prepare food','Collect orders','Dine'],sequence:['cafe','prep','storage'],near:{prep:'cafe',storage:'prep'},reason:'Guests order and collect at the dining counter. Staff use the preparation room and stock store.'},
  {match:/clinic|consult|opd|ward|diagnostic|treatment/i,actors:['Patients','Clinicians'],activities:['Check in','Wait','Receive private care'],sequence:['reception','waiting','consult'],near:{waiting:'reception',consult:'waiting',treatment:'consult'},reason:'Waiting and consultation are linked so patients can reach a private room after checking in.'},
  {match:/workplace|office/i,actors:['Staff','Meeting visitors'],activities:['Meet clients','Work at desks'],sequence:['meeting','work'],near:{work:'meeting',server:'work'},reason:'Meeting visitors use the public end of the suite. Staff workstations and equipment stay together.'},
  {match:/residence|house/i,actors:['Residents','Guests'],activities:['Receive guests','Prepare meals','Dine','Sleep'],sequence:['living','kitchen','dining','bedroom'],near:{kitchen:'living',dining:'kitchen',bedroom:'living'},reason:'Guests arrive in the living space. The kitchen shares its approach and bedrooms have individual doors.'},
  {match:/bookstore|bookshop|retail/i,actors:['Customers','Sales staff'],activities:['Browse','Pay'],sequence:['bookstore','retail'],near:{bookstore:'cafe'},reason:'Browsing and payment share a public room.'}
]
export function fixtureCapacity(room){
  const count=kind=>room.fixtures.filter(o=>o.kind===kind).length
  const seats=room.fixtures.reduce((n,o)=>n+(o.seats??(o.kind==='chair'?1:0)),0)
  const beds=count('bed'),examStations=count('couch'),desks=count('desk')
  if(beds)return {count:beds,unit:'beds',seats}
  if(examStations)return {count:examStations,unit:'examination stations',seats}
  if(['work','manager'].includes(room.role))return {count:desks,unit:'work positions',seats}
  if(room.role==='classroom')return {count:count('chair'),unit:'student places',seats}
  return {count:seats||null,unit:seats?'seats':'unspecified',seats}
}
export function spatialProgramme(description,rooms){
  const fields=effective(description),roles=new Set(rooms.map(r=>r.role))
  const journeys=namedUses(description).map(use=>{
    const pattern=patterns.find(p=>p.match.test(use))
    const source=description.research?.find(s=>s.use===use&&s.designAssumptions)
    if(!pattern&&source){const a=source.designAssumptions;return {use,actors:['Staff','Receiving visitors'],activities:a.journey.split(' → '),sequence:['Arrival',...a.journey.split(' → ')],near:{},reason:source.impact,reference:source.url,privacy:a.privacy}}
    if(!pattern)return {use,actors:['Visitors','Staff'],activities:[fields.activities?.value||use],sequence:['Entrance',use],near:{},reason:'The named activity has a dedicated space on the public circulation route.'}
    const sequence=pattern.sequence.filter(r=>roles.has(r))
    return {use,actors:pattern.actors,activities:pattern.activities,sequence:['Entrance',...sequence],near:pattern.near,reason:pattern.reason}
  })
  const activities=rooms.map(r=>({activity:r.name,role:r.role,form:r.open?'open zone':'enclosed room',privacy:r.privacy===2?'private':r.privacy===0?'public':'shared',hours:fields.hours?.value||'Unspecified',basis:'inferred',near:journeys.find(j=>j.use===r.tenant)?.near[r.role]||'common approach'}))
  return {journeys,activities,provider:description.method,interpreterProgramme:description.programme||[],explicit:Object.fromEntries(Object.entries(fields).filter(([,v])=>v.value!=null&&['explicit','confirmed','specified','locked'].includes(v.source))),
    suggestions:rooms.map(r=>({name:r.name,role:r.role,area:r.w*r.d})),assumptions:Object.fromEntries(Object.entries(fields).filter(([,v])=>v.source==='suggested')),
    optional:rooms.flatMap(r=>r.fixtures.filter(o=>o.optional).map(o=>({name:o.name,room:r.name}))),
    actors:[...new Set(journeys.flatMap(j=>j.actors))],visitorSequence:journeys.flatMap(j=>j.sequence)}
}
