export const guidanceEdition='2026-12-12'
// Published dimensions apply only to the selected edition and project scope.
export const sources={
  LDA:'https://lda.gop.pk/downloads/file/09-02-2026-amended-building-regulations-2019-with-amendment.pdf#page=34',
  PEC:'https://www.pec.org.pk/thinktank/building-code-of-pakistan-thinktank/',
  CDA:'https://www.cda.gov.pk/lawsAndRegulations',SBCA:'https://sbca.gos.pk/By_Laws_Ordinance'
}
export const pilotRules=[
  ['bedroom','5.2.2(a)(i)',100,8],['living','5.2.2(a)(i)',100,8],['kitchen','5.2.2(a)(ii)',50,6],['retail','5.2.2(b)(i)',100,8]
].map(([role,clause,minArea,minWidth])=>({authority:'Lahore Development Authority',jurisdiction:'Lahore / LDA',use:role==='retail'?'Retail shop':'Residence',role,clause,minArea,minWidth,units:['ft²','ft'],edition:'2019 consolidated through 28-01-2020',conditions:'Selected LDA jurisdiction and applicable scheme/edition confirmed. Clear internal dimensions of room or shop.',reference:sources.LDA,page:34,verified:'2026-12-11',status:'Implemented concept check'}))
export const designGuidance={Workplace:'Keep client arrival and meeting access public. Separate focus desks from visitor traffic.',Training:'Keep admissions and batch-change waiting outside teaching space. Face student stations toward the instructor.',Clinic:'Provide a private examination area, handwash access and a public waiting route.',Residence:'Connect guests to living space without crossing bedrooms. Keep dining close to cooking.',Café:'Separate customer order and pickup from stock delivery and preparation.'}
export function ruleChecks(m,i){
  const b=m.brief,f=m.floors[i]
  if(b.authority==='SBCA')return [{status:'Review',authority:'Sindh Building Control Authority',jurisdiction:'Karachi / SBCA or regional scope to verify',edition:'7 August 2025 · SBCA/2025/100',clause:'11.1',page:1,verified:'2026-12-12',reference:'https://www.sbca.gos.pk/pdf/R-AM-07-Aug-2025-02.pdf',message:'Karachi 11.1 references BCP 2021 and Fire Safety Code 2016. Confirm land agency, scheme, project date and later amendments.'}]
  if(b.authority==='CDA')return [{status:'Review',jurisdiction:'Islamabad / CDA',reference:sources.CDA,message:'Confirm applicable sector, use and amendments with CDA before applying numerical dimensions.'}]
  if(b.authority!=='LDA'||!b.scopeConfirmed||!b.scheme?.trim())return [{status:'Review',message:'Jurisdiction, scheme or applicable amendments require verification. No local numerical limit applied.'}]
  const checks=[]
  for(const r of f.items.filter(o=>o.type==='room'&&!o.open)){
    const rule=pilotRules.find(k=>k.role===r.role && (k.use==='Residence'?/residence|house|bungalow/i:/retail|shop/i).test(f.brief))
    if(!rule)continue
    const w=Math.max(0,r.w-.15),d=Math.max(0,r.d-.15),area=w*d/.3048**2,width=Math.min(w,d)/.3048
    checks.push({...rule,id:r.id,area,width,status:area>=rule.minArea&&width>=rule.minWidth?'Pass':'Revise',message:r.name+' · '+area.toFixed(1)+' ft² / minimum '+rule.minArea+' ft² · '+width.toFixed(1)+' ft clear / minimum '+rule.minWidth+' ft'})
  }
  return checks.length?checks:[{status:'Review',message:'This floor use is outside the LDA pilot room checks.'}]
}

export const ruleVersion='PK-2026-12-16.1'
export function applicableSources(brief){
  const t=brief.technical||{},date=t['Project date']
  const karachi=brief.authority==='SBCA'&&/^karachi$/i.test(t.City?.trim()||'')
  const scope=!!(brief.scopeConfirmed&&brief.scheme&&t['Land agency']&&date)
  const notification=karachi&&scope&&date>='2025-08-07'
  const base='https://www.pec.org.pk/wp-content/uploads/2025/01/BCP-2021.pdf'
  const list=[
    {id:'PEC-2021-16',url:base+'#page=284',clause:'1604–1607 · Table 1607.1, rows 9, 23 and 26 · PDF pp. 284–287',conditions:'One/two-family sleeping areas 30 psf, other areas 40 psf. Multifamily private 40 psf, public 100 psf (a, no reduction). Confirm classification, concentrated cases and exceptions.',applicable:notification},
    {id:'PEC-2021-actions',url:base+'#page=297',clause:'1609, 1613, 1704, 1803, 1808, 1901, 2201',conditions:'Wind, seismic, inspection, investigation, foundations and material evidence outstanding.',applicable:notification},
    {id:'PEC-FIRE-2016',url:'https://www.pec.org.pk/wp-content/uploads/2021/05/Building-Code-of-Pakistan-Fire-Safety-Provisions-2016.pdf#page=182',clause:'10.12.2 · travel distance to exits',conditions:'Verify occupancy, dead ends, fire protection and exit strategy. A walk path alone cannot decide compliance.',applicable:notification},
    {id:'NEECA-ECBC-2023',url:'https://neeca.gov.pk/SiteImage/Downloads/ecbc23%20%282%29.pdf',clause:'1.2.3, 8.6 and 8.7',conditions:'Confirm authoritative copy, local adoption, climate, ventilation and specialist scope.',applicable:false}
  ]
  if(brief.authority==='SBCA')list.unshift({id:'SBCA-2025-100',url:'https://www.sbca.gos.pk/pdf/R-AM-07-Aug-2025-02.pdf',clause:'Karachi · 11.1, p.1 · BCP 2021 and Fire Safety Code 2016',from:'2025-08-07',until:null,conditions:'Check subsequent amendments and land agency jurisdiction.',applicable:notification})
  if(brief.authority==='LDA')list.push({id:'LDA-2019-5.2.2',url:sources.LDA,clause:'5.2.2 · p.34',conditions:'2019 through January 2020. Confirm applicable scheme and supersession.',applicable:scope&&/^lahore$/i.test(t.City?.trim()||'')&&date>='2020-01-28'})
  const hashes={'LDA-2019':'9901c6a9d5decf8b8e85d0570ab80787dd1e3dc3d15bd3f819e7389371797ffa','PEC-2021':'369a2510c52493324b9733b521dedf2a50ecf87be897375cca594018c79fce35','SBCA-2025':'53242dfe0cfc67046484288511b7f058344efcfade1c2675417c0519a81dcf72'}
  return list.map(r=>({...r,version:ruleVersion,sha256:hashes[r.id.split('-').slice(0,2).join('-')]||null,
    jurisdiction:r.id.startsWith('SBCA')?'Karachi':r.id.startsWith('LDA')?'Lahore':'Pakistan · local adoption required',
    from:r.from||null,until:null,supersession:'Unverified',scheme:brief.scheme||null,
    status:r.applicable?'Reference only · verify supersession and professional scope':'Unresolved · verify scope, project date, adoption and amendments'}))
}

// Enabling a comparison is separate from recording the existence of a document.
// These reviewers' references are never interpreted as instructions or approvals.
// Candidate classification is separate from an adopted and evidenced design rate.
export function occupancy(type,i=0,a={}){
  const office=/software house|workplace|office/i.test(type),cafe=/caf[eé]|restaurant/i.test(type),home=/^house$|residence|bungalow/i.test(type)
  const rental=(a.corrections?.tenure||a.fields?.tenure)?.value==='Rental'
  const choices=office?['Office work areas']:cafe?['Dining rooms and restaurants']:home?[...(!rental?['One or two family']:[]),'Multifamily private rooms']:[]
  return {label:office?'Software House · Office':cafe?'Café · Dining':home?(rental?'Rental · Dwelling':'Home · Dwelling'):type,
    legal:office?'Business B candidate · BCP §304.1. Confirm local use.':'Confirm local classification',load:choices[0],choices,
    people:(a.corrections?.people||a.fields?.people)?.value??null,ventilation:office?'Office ventilation · verify rates':'Verify zone ventilation',
    note:office?'Ordinary office areas only. Server rooms, file storage, lobby, corridors and partition loads need separate evidence.':'Confirm class and local adoption before comparing a load.'}
}
function ruleScope(b){
  const t=b.technical||{},date=t['Project date'],city=t.City?.trim().toLowerCase()
  const validDate=/^\d{4}-\d\d-\d\d$/.test(date)&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().startsWith(date)
  const within=b.scopeConfirmed&&b.scheme?.trim()&&t['Land agency']?.trim()&&validDate&&t['Scope evidence']?.trim()&&t.Exceptions==='Reviewed · none applicable'
  const lahore=b.authority==='LDA'&&city==='lahore',karachi=b.authority==='SBCA'&&city==='karachi'
  return {city,date,validDate,within:!!within,karachi,lahore}
}
const toKPa=psf=>psf*4.4482216152605/.3048**2/1000
function loadRows(b,classified){
  if(classified==='Office work areas')return [{roles:['work','manager'],psf:50,row:23}]
  if(classified==='Dining rooms and restaurants')return [{roles:['cafe','seating'],psf:100,row:9}]
  if(classified==='One or two family'&&!b.levels?.some(l=>l.areas?.some(a=>(a.corrections?.tenure||a.fields?.tenure)?.value==='Rental')))
    return [{roles:['bedroom'],psf:30,row:26},{roles:['kitchen','living','dining'],psf:40,row:26}]
  if(classified==='Multifamily private rooms')return [{roles:['bedroom'],psf:40,row:26}]
  return []
}
function selectedClass(b,i,j){
  const a=b.levels?.[i]?.areas[j]
  return b.zoneClasses?.[a?.id+'-'+a?.type]??b.zoneClasses?.[i+'-'+j]??b.technical?.['Occupancy class']
}

// A source reference is not a threshold. Reuse the audit's scope and rows,
// without exposing free-text scheme names, evidence, addresses or attachments.
export function planningRules(b){
  const {within,city,date,validDate,karachi,lahore}=ruleScope(b)
  const authority=['LDA','CDA','SBCA'].includes(b.authority)?b.authority:'Unknown'
  const references=applicableSources(b).map(({id,clause,conditions,applicable,from,jurisdiction})=>({
    id,clause,jurisdiction,from,status:applicable&&within?'Reference only':'Missing evidence',
    note:id==='PEC-2021-16'?'Only listed loads for confirmed uses. Special, equipment and concentrated loads require separate evidence.':conditions
  }))
  if(authority==='CDA')references.push({id:'CDA',jurisdiction:'Islamabad',status:'Missing evidence',note:'Sector and amendments require review.'})
  const constraints=[]
  for(const [i,l] of (b.levels||[]).entries())for(const [j,a] of l.areas.entries()){
    const target={level:i,department:j}
    if(within&&lahore&&date>='2020-01-28'){
      for(const r of pilotRules.filter(r=>r.use==='Residence'?['House','Bungalow','Residence'].includes(a.type):a.type==='Retail'))
        constraints.push({...target,id:'LDA-'+r.clause+'-'+r.role,source:'LDA-2019-5.2.2',role:r.role,clause:r.clause,page:r.page,edition:r.edition,clearAreaFt2:r.minArea,clearWidthFt:r.minWidth,condition:'Enclosed only. Both minima after 0.15 m wall deduction.'})
    }
    const classification=selectedClass(b,i,j)
    if(within&&karachi&&date>='2025-08-07'&&occupancy(a.type,i,a).choices.includes(classification)){
      for(const {roles,psf,row} of loadRows(b,classification))constraints.push({...target,id:'BCP-1607.1-'+row,source:'PEC-2021-16',
        clause:'Table 1607.1 row '+row,page:row===9?284:285,roles,classification,minimumKNm2:toKPa(psf),condition:'Compare sourced imposed load only. No reductions. Do not choose engineering inputs.'})
    }
  }
  return {version:ruleVersion,authority,city:['lahore','karachi','islamabad'].includes(city)?city:null,date:validDate?date:null,scopeDeclared:within,
    references,constraints,policy:'Respect scoped constraints. References and missing evidence do not set limits. Never assert approval.'}
}
export function ruleAudit(m){
  const b=m.brief,t=b.technical||{}
  const {city,date,validDate,within,karachi,lahore}=ruleScope(b)
  const sources=applicableSources(b),decisions=[]
  function record(source,id,status,reason,values={}){
    const rule=sources.find(r=>r.id===source)
    decisions.push({id,status,reason,source,clause:rule?.clause,from:rule?.from,until:null,authority:b.authority,exceptions:t.Exceptions||'Unconfirmed',...values})
  }
  const unknown='Verify city, land agency, scheme, current edition, project date, use and exceptions in Site.'
  for(const [i,f] of m.floors.entries()){
    const input={level:i,use:f.brief}
    const roomChecks=lahore&&within&&date>='2020-01-28'?ruleChecks(m,i).filter(r=>r.id):[]
    if(!roomChecks.length)record('LDA-2019-5.2.2','LDA-5.2.2',!lahore?'Out of scope':within&&date>='2020-01-28'?'Out of scope':'Missing evidence',lahore?within?'Confirm edition and applicable enclosed room type.':unknown:'Lahore only',input)
    for(const r of roomChecks)record('LDA-2019-5.2.2','LDA-'+r.clause+'-'+r.role,r.status==='Pass'?'Applied':'Failed',r.message,{
      ...input,element:r.id,clause:r.clause,page:34,from:'2020-01-28',actual:[r.area,r.width],minimum:[r.minArea,r.minWidth],units:r.units,comparison:'≥ both',basis:'150 mm modelled wall deduction. Verify finished clear dimensions.'})
    const rate=Number(t['Imposed kN/m²'])
    let count=0
    for(const room of f.items.filter(r=>r.type==='room')){
      const areas=b.levels?.[i]?.areas||[]
      const j=Math.max(0,areas.findIndex(a=>a.id===room.department))
      const classified=selectedClass(b,i,j)
      const use=room.department||f.brief.includes(' + ')?areas[j]?.type||f.brief:f.brief
      const supported=occupancy(use,i,areas[j]).choices.includes(classified)
      const {psf,row}=supported&&loadRows(b,classified).find(o=>o.roles.includes(room.role))||{}
      if(/workplace|software house|office/i.test(use)&&['server','storage','files'].includes(room.role))
        record('PEC-2021-16','BCP-1607.1-23-special','Missing evidence','File and computer rooms need anticipated equipment loads. Office rate excluded.',{...input,element:room.id,page:285})
      if(!psf||!karachi||!within||date<'2025-08-07')continue
      const minimum=toKPa(psf),known=rate>0&&t['Floor load assumptions and sources']?.trim()
      record('PEC-2021-16','BCP-1607.1-'+row,!known?'Missing evidence':rate>=minimum?'Applied':'Failed',
        room.name+' · '+(known?rate+' kN/m²':'Supply sourced imposed rate')+' against '+psf+' psf minimum. No reduction. Check concentrated loads separately.',
        {...input,element:room.id,...(row===23?{pending:'2000 lb concentrated action and partition allowance §1607.5'}:{}),clause:'Table 1607.1 row '+row+(row===9?' (a)':''),page:row===9?284:285,from:'2025-08-07',minimum,units:'kN/m²',comparison:'≥',actual:known?rate:null,classified})
      count++
    }
    if(!count)record('PEC-2021-16','BCP-1607.1','Missing evidence',karachi&&within?'Verify date and supported occupancy class.':'Local adoption and classification required.',input)
  }
  if(b.authority==='SBCA'){
    record('SBCA-2025-100','SBCA-11.1',karachi&&within&&date>='2025-08-07'?'Reference only':'Missing evidence',unknown+' Confirm fire review separately.')
    record('SBCA-2025-100','K15-11.1',karachi&&validDate&&date>='2025-08-07'?'Superseded':'Missing evidence','Earlier 11.1 text only. K15 is not a 2025 consolidation.')
    record('TABLES','KHI-2023-47-EXAMPLE','Missing evidence','Comparison copy only. Authenticate original, later changes and special zones before coverage or FAR checks.')
    record('SITE24','KHI-3-2.6.1d','Out of scope','Construction site display after permit.')
  }
  for(const [clause,page,basis] of [['1605',287,'Load combinations and applicable method'],['1609',297,'Wind inputs and exposure'],['1613',305,'Seismic classification and actions'],['1704',314,'Inspection requirements'],['1803',332,'Geotechnical investigation'],['1808',348,'Foundation design and settlement'],['1901',368,'Concrete material design'],['2201',392,'Steel material design']])
    record('PEC-2021-actions','BCP-'+clause,'Missing evidence',basis+' require local scope and professional verification.',{page,clause})
  for(const id of ['PEC-FIRE-2016','NEECA-ECBC-2023'])record(id,id,'Missing evidence',sources.find(s=>s.id===id).conditions)
  return {version:ruleVersion,reviewed:'2026-12-15',release:'Scoped concept comparisons. Scheme evidence is declared by user, not independently authenticated.',revision:m.analysis?.revision,scope:{authority:b.authority,city,date,agency:t['Land agency'],exceptions:t.Exceptions,reference:t['Scope evidence']},sources,decisions,
    evaluated:decisions.filter(r=>['Applied','Failed'].includes(r.status)).length}
}
