import {floorForm,syncFloor} from './floor-panel.js'
import {advice,applySuggestion,undoSuggestion,refreshEstimates} from './floor-advice.js'
import {migratePeople,distributePeople,headcount,totalCount,peopleContext,peopleKey,setCount,fixed} from './people.js'
import {snapshotContext} from './writing.js'
import {checkBuilt,planFailure,layoutFindings,repairContext,spaceProblem} from './plan-contract.js'
import {autoSplit,buildingTotalProblem,canReflow,classGrids,clearClassFit,countProblem,roomProblem,splitCandidate,undoGrid,verifiedFit,fitMessage,failureMessage} from './planning-help.js'
import './guided.css'
import {locationFields,locationClasses} from './building-panel.js'
import {siteContext} from './building-brief.js'
import {planMarkup,planView} from './plan.js'
import {blankPlot,siteSketch} from './sketch.js'
import {attendance,classSplit,fieldValue} from './brief-text.js'
import {defaultBrief,estimateFloor} from './programme.js'
import {siteForm,siteInput,loadProblem} from './owner-site.js'
import {buildingForm,captions,compileLevels,floorProblem,migrateLevels,newArea,newLevel} from './guided-brief.js'
import {technicalForm,technicalIssues,technicalSuggestion,saveAttachment} from './technical-form.js'
import {proposeTarget,targetDrawing,targetError,area} from './floor-target.js'
import {floorName,id} from './design.js'
import {esc,$,options} from './ui.js'
import {assistant,compactContext,designRequest,modelTask,selectedModel,designProposal} from './models.js'
import {siteEdges} from './public-route.js'


export const steps=['Plot','Sides','Building','Floors','Site','Plan','Engineering','Review']
export function progress(n){
  return steps.map((name,i)=>'<button type="button" aria-label="'+name+'" data-step="'+(i+1)+'" '+(i+1===n?'aria-current="step"':'')+'><b>'+(i+1<n?'✓':i+1)+'</b><span>'+name+'</span></button>').join('')
}
const setupPrefix='cedar-setup-'
export const isNewDraft=key=>key==='new'||key?.startsWith('new:')
function readDraft(key){
  for(const store of [sessionStorage,localStorage]){
    try{
      const d=JSON.parse(store.getItem(setupPrefix+key))
      if(d?.brief&&Array.isArray(d.plot?.points))return d
    }catch{} // A damaged entry should not block opening another project.
  }
}
export function unfinishedProjects(){
  const drafts=[]
  for(const name of new Set([...Object.keys(sessionStorage),...Object.keys(localStorage)])){
    if(!name.startsWith(setupPrefix))continue
    const key=name.slice(setupPrefix.length)
    if(!isNewDraft(key))continue
    const d=readDraft(key)
    if(!d||(!d.plot.points.length&&!d.brief.buildingKind))continue
    const time=d.updated??0
    const when=time?' · '+new Date(time).toLocaleString(undefined,{dateStyle:'short',timeStyle:'short'}):''
    const label=(d.brief.name||'Untitled building')+' · '+steps[d.step-1]+' · '+d.plot.points.length+' corners'+when
    drafts.push({key,label,time})
  }
  return drafts.sort((a,b)=>b.time-a.time)
}
export function openSetup(project,done,key,start){
  // Only a reload, Resume draft or Edit site and brief supplies a storage key.
  // Keep the original "new" slot readable for existing unfinished projects.
  const draft=key?readDraft(key):null
  if(!key){
    const occupied=sessionStorage.getItem(setupPrefix+'new')||localStorage.getItem(setupPrefix+'new')
    key=occupied?'new:'+id():'new'
  }
  const storeKey=setupPrefix+key,dialog=$('wizard'),form=$('brief-form')
  form.replaceChildren()
  const plot=draft?.plot??(project?structuredClone(project.plot):blankPlot())
  const source=draft?.brief||project?.brief
  let b={...defaultBrief(),...structuredClone(source||{})}
  const kind=b.buildingKind??(source?b.type:'')
  b.buildingKind=({'Mixed-use':'Mixed Use',Office:'Software House','Software house':'Software House','Training centre':'Training Centre','Hospital/Clinic':'Hospital','Café/Retail':'Café'})[kind]||kind
  b.levels=source?migrateLevels(b):[newLevel('')]
  b.projectId??=project?key:id()
  if(project&&project.brief?.scheme&&!b.technical?.['Society or cantonment']&&!draft)(b.technical??={})['Society or cantonment']=project.brief.scheme
  b.revision??=0;b.technical??={};b.loads??=[];b.machines??=[];for(const o of b.loads)o.id??=id();b.mode=draft?.brief.mode||(project?'saved':'proposed')
  b.setbackKnown??=!!source?.setback
  let step=start??draft?.step??1,active=Math.min(draft?.active??0,b.levels.length-1),prior=draft?.prior
  let affected,sketch,request,epoch=0,preview,previewProfile,localOnly=draft?.localOnly===true
  migratePeople(b)
  const level=()=>b.levels[active],current=()=>level().areas[level().index]
  function updateSummary(){syncFloor(form,b,active)}
  function floorTarget(){
    const temp=structuredClone(b)
    compileLevels(temp)
    return proposeTarget(plot,temp,b.mode,project)
  }
  function rebalance(){
    if(b.peoplePlan)distributePeople(b,floorTarget())
    refreshEstimates(b)
  }
  const contextForFloor=()=>{
    const draftBrief=structuredClone(b)
    compileLevels(draftBrief)
    draftBrief.target=proposeTarget(plot,draftBrief,b.mode,project)
    return {...snapshotContext(draftBrief,active),peoplePlan:peopleContext(b),
      allFloors:snapshotContext(draftBrief,b.levels.length-1).floors,site:siteContext(plot,draftBrief,project),buildingTotals:b.buildingPlan?.totals}
  }
  let lastSaved
  function remember(){
    lastSaved=JSON.stringify({version:2,plot,brief:b,step,active,prior,localOnly,wholeText:draft?.wholeText,updated:Date.now()})
    try{sessionStorage.setItem(storeKey,lastSaved);localStorage.setItem(storeKey,lastSaved);sessionStorage.setItem('cedar-editing',key)}
    catch{status('Device storage full · draft could not be saved.')}
  }
  function status(msg){
    $('site-error').textContent=step<4?msg:''
    const el=$(step===4?'brief-note':'generation-note')
    if(el){
      el.textContent=msg
      if(msg&&step===5&&!preview)el.scrollIntoView({block:'nearest'})
    }else if(msg)$('site-error').textContent=msg
  }
  function failed(e){
    const match=(e.entity||e.message).match(/\b(\d+)-\d+\b/)
    affected=e.level??(match&&b.levels[+match[1]]?+match[1]:active)
    status(failureMessage(e,b,affected,match?.[0])+(project?' Aapka pichla plan mehfooz hai.':''))
    const el=$('generation-note')
    el.insertAdjacentHTML('beforeend','<details><summary>Technical details</summary>'+esc([e.diagnostic?.stage||e.stage||'proposal',e.entity,e.diagnostic?.id,e.message].filter(Boolean).join(' · '))+'</details>')
    el.insertAdjacentHTML('beforeend','<div class="choices"><button type="button" data-retry>Retry</button><button type="button" data-return-brief>Edit brief</button><button type="button" data-use-local>Use local planner</button></div>')
    if(b.levels.length>1&&b.levels[affected]?.areas.some(a=>a.type==='Software House'))el.insertAdjacentHTML('beforeend','<button type="button" data-rebalance="'+affected+'">'+'Adjust across floors'+'</button>')
    el.focus()
  }
  function compute(seedOnly=false,brief=b,signal=request.signal,extra={}){
    signal.throwIfAborted()
    const localWorker=new Worker(new URL('./layout-worker.js',import.meta.url),{type:'module'})
    return new Promise((resolve,reject)=>{
      const stop=()=>{localWorker.terminate();signal.removeEventListener('abort',abort)}
      const abort=()=>{stop();reject(new DOMException('Cancelled','AbortError'))}
      signal.addEventListener('abort',abort,{once:true})
      localWorker.onerror=e=>{stop();reject(Error(e.message))}
      localWorker.onmessage=({data})=>{stop();data.error?reject(Error(data.error)):resolve(data.project)}
      localWorker.postMessage({...extra,seedOnly,plot:{...plot,edges:siteEdges(plot)},brief:seedOnly?{...brief,proposal:null,designTrace:null}:brief,previous:project&&project.brief.buildingKind===brief.buildingKind?{...project,sheets:[]}:null})
    })
  }
  let reviewTimer,reviewRequest,cachedFit
  const adviceTimes=[]
  function stopReview(){
    clearTimeout(reviewTimer);reviewRequest?.abort();reviewRequest=null
  }
  function note(message,warning=false){
    const box=$('fit-note')
    if(!box)return
    box.classList.toggle('warning',warning)
    box.textContent=message
  }
  const autoAttempts=new Set()
  function fitActions(i,undo=''){
    const box=$('fit-note')
    if(!box)return
    const buttons=document.createElement('div')
    buttons.className='fit-actions'
    if(!localOnly&&canReflow(b,i))buttons.innerHTML='<button type="button" class="primary" data-fix-ai="'+i+'">Fix by AI</button>'
    if(undo)buttons.insertAdjacentHTML('beforeend','<button type="button" data-undo-'+undo+'="'+i+'">Undo</button>')
    if(buttons.childElementCount)box.append(buttons)
  }
  function showSplit(i=step===4?active:b.levels.findIndex(l=>l.areas.some(a=>a.classFit||autoSplit(a)))){
    const a=b.levels[i]?.areas.find(a=>a.classFit||autoSplit(a))
    if(!a)return false
    const total=fieldValue(a,'students'),groups=classSplit(a),fit=a.classFit
    const message=fit?'AI · '+fit.model+' ne '+groups.length+' classroom'+(groups.length===1?'':'s')+' mein har row mein '+fit.columns+' tak seats rakhi hain.':
      'Cedar ne '+groups.length+' classrooms mein '+groups.join(' + ')+' seats rakh di hain.'
    note(floorName(i)+' · '+total+' students. '+message+(b.levels.some(floorProblem)?' Baqi floors ki details ke baad poora plan dobara check hoga.':''))
    fitActions(i,fit?'grid':'split')
    return true
  }
  function refreshClassCount(a){
    const input=form.querySelector('[data-input="classes"]')
    if(input&&a.policies.classes!=='locked'){
      input.value=fieldValue(a,'classes')
      form.querySelector('[data-source="classes"]').textContent=a.fields.classes?.source||'Optional'
    }
  }
  function saveFit(){
    b.revision++;delete b.proposal;delete b.designTrace
    compileLevels(b)
    if(step===4){refreshClassCount(current());updateSummary()}
    if(step===5)targetPanel()
    remember()
  }
  // Work on a copy, keeping every storey and its outline for the common core.
  // Unfinished or invalid inputs on other floors are never written back.
  function fitBrief(){
    const brief=structuredClone(b)
    for(const l of brief.levels)if(floorProblem(l))l.areas=[]
    compileLevels(brief)
    brief.target=proposeTarget(plot,brief,b.mode,project)
    return brief
  }
  async function measure(brief,signal,problem,partialLevel){
    let trial=brief
    const splits=[]
    if(problem){
      if(project||brief.mode==='compact')return {problem}
      // Navigation can interrupt a live check. Resolve all remaining oversized
      // classes together before committing any changes to a complete brief.
      for(const i of partialLevel==null?brief.levels.keys():[partialLevel]){
        const issue=spaceProblem(trial,i)
        if(!issue)continue
        const split=splitCandidate(trial,issue)
        if(!split)return {problem:issue}
        splits.push({level:i,field:split.field})
        trial=split.trial
      }
    }
    const seeds=await compute(true,trial,signal)
    signal.throwIfAborted()
    if(splits.length){
      if(!verifiedFit(seeds,trial,partialLevel))return {problem}
      for(const {level,field} of splits)b.levels[level].areas[0].fields.classes=field
      saveFit()
      showSplit(splits.some(v=>v.level===active)?active:splits[0].level)
    }
    if(partialLevel==null)cachedFit={revision:b.revision,seeds}
    return {seeds,split:splits.length>0}
  }
  function offerRepair(i){
    if(localOnly||!canReflow(b,i))return
    if(!$('fit-note').querySelector('[data-fix-ai]'))fitActions(i)
    const profile=selectedModel(),a=b.levels[i].areas[0]
    if(step!==4||i!==active||project||!profile?.tested||profile.offline||a.keepClassCount||a.classFit||autoAttempts.has(a.id))return
    while(adviceTimes.length&&adviceTimes[0]<Date.now()-60000)adviceTimes.shift()
    if(adviceTimes.length>=2)return
    $('fit-note').querySelector('.fit-actions').insertAdjacentHTML('beforeend','<button type="button" data-stop-fit="'+i+'">Cancel auto-fix</button>')
    reviewTimer=setTimeout(()=>fixClass(i,true),1200)
  }
  async function fixClass(i,automatic=false){
    if(localOnly||!canReflow(b,i))return
    const profile=selectedModel()
    if(!profile?.tested||profile.offline){
      dialog.querySelector('[data-settings]').click()
      return
    }
    const a=b.levels[i].areas[0],revision=b.revision
    autoAttempts.add(a.id)
    // Drop any previous design preview before a new layout can be applied.
    // Otherwise the Site button could save geometry from the old revision.
    cancel()
    if(step===5){
      $('wizard-next').textContent='Generate 2D plan'
      status('')
      $('fit-note').scrollIntoView({block:'nearest'})
    }
    const {signal}=reviewRequest=new AbortController()
    function progress(message){
      note(floorName(i)+' · '+message)
      $('fit-note').insertAdjacentHTML('beforeend','<button type="button" data-stop-fit="'+i+'">Cancel</button>')
    }
    try{
      const brief=fitBrief(),boundary=targetError(brief.target)
      if(boundary)throw Error(boundary)
      const partialLevel=b.levels.some(floorProblem)?i:undefined
      progress('Seats, darwazay aur raaste check ho rahe hain…')
      const verified=[]
      for(const option of classGrids(brief,i).slice(0,4)){
        const seeds=await compute(true,option.trial,signal)
        signal.throwIfAborted()
        if(verifiedFit(seeds,option.trial,partialLevel))verified.push({...option,seeds})
        if(verified.length===2)break
      }
      if(!verified.length)throw Error('Is had mein doosri tarteeb aur khula raasta nahi mila. Floor ki details check karein.')
      progress(profile.model+' seating ki tarteeb chun raha hai…')
      if(automatic)adviceTimes.push(Date.now())
      const reply=await assistant('fields',{
        version:2,requested:['layout'],projectContext:snapshotContext(brief,i),
        facts:{purpose:fieldValue(a,'teaching')==='Bootcamp'||/\bb[o0p]{1,3}t\s*camp/i.test(a.text)?'bootcamp':'training',
          goal:'Choose the best classroom seating grid for teaching visibility and access. Return the exact id of one candidate as fields.layout. Preserve the student total and locked class counts.',
          students:attendance(a),floorBoundary:brief.target.floors[i],entranceSide:plot.entrance,
          provisional:partialLevel!=null,previousClassCountInferred:autoSplit(a),candidates:verified.map(v=>v.layout)}
      },signal,seconds=>progress('AI provider masroof hai. '+seconds+' seconds baad dobara koshish hogi…'))
      if(signal.aborted||b.revision!==revision||profile.ref!==selectedModel()?.ref)return
      const chosen=verified.find(v=>v.layout.id===reply.value?.fields?.layout)
      if(!chosen)throw Error('AI ne check ki hui tarteeb nahi chuni. Dobara koshish karein.')
      const previous=a.classFit?a.classFit.previous:a.fields.classes
      a.classFit={columns:chosen.layout.columns,model:profile.model,previous}
      if(!a.corrections.classes&&a.policies.classes!=='locked'&&(!a.fields.classes||autoSplit(a)))
        a.fields.classes={value:String(chosen.layout.groups.length),source:'AI · '+profile.model}
      saveFit()
      if(partialLevel==null)cachedFit={revision:b.revision,seeds:chosen.seeds}
      showSplit(i)
      if(step===5)status('Tarteeb badal gayi. Generate 2D plan se poora plan check karein.')
    }catch(e){
      if(signal.aborted||b.revision!==revision)return
      if(!showSplit(i)){
        const draft=fitBrief()
        note(floorName(i)+' · '+(targetError(draft.target)||spaceProblem(draft,i)?.message||'Seating ki tarteeb nahi badli.'),true)
        fitActions(i)
      }
      const error=document.createElement('small')
      error.textContent='AI fix apply nahi hua. '+e.message
      $('fit-note').append(error)
    }
  }
  async function explain(issue,signal){
    const profile=!localOnly&&selectedModel()
    if(!profile?.tested||profile.offline||!issue)return
    while(adviceTimes.length&&adviceTimes[0]<Date.now()-60000)adviceTimes.shift()
    if(adviceTimes.length>=2)return
    adviceTimes.push(Date.now())
    try{
      const reply=await assistant('explain',{finding:issue,projectContext:contextForFloor(),language:'Roman Urdu'},signal)
      if(signal.aborted||profile.ref!==selectedModel()?.ref||!reply.value?.explanation)return
      const hint=document.createElement('small')
      hint.textContent='AI · '+reply.value.explanation
      $('fit-note')?.append(hint)
    }catch{ /* The measured warning remains visible without a provider. */ }
  }
  function reviewForm(){
    stopReview()
    if(!$('fit-note'))return
    note('')
    const {signal}=reviewRequest=new AbortController()
    if(step===4){
      for(const t of form.querySelectorAll('[data-input][aria-invalid]'))t.removeAttribute('aria-invalid')
      const a=current()
      if(!a||!a.text.trim()&&!a.manual)return
      const conflict=countProblem(a),error=conflict?.message||floorProblem({areas:[a]})
      if(error){
        note(error,true)
        if(conflict){
          for(const key of [conflict.small,conflict.large]){
            const input=form.querySelector('[data-input="'+key+'"]')
            if(input)input.setAttribute('aria-invalid','true')
          }
          reviewTimer=setTimeout(()=>explain({issue:'Conflicting counts',...conflict},signal),1200)
        }
        return
      }
    }else{
      const error=loadProblem(b.loads,b.uses)||technicalIssues(b.technical).find(v=>v.startsWith('Verify layer'))
      if(error)return note(error,true)
    }
    const totals=buildingTotalProblem(b)
    if(totals){note(totals,true);return}
    showSplit()
    const incomplete=b.levels.some(f=>floorProblem(f))
    reviewTimer=setTimeout(async()=>{
      try{
        if(incomplete&&floorProblem(level()))return
        const brief=fitBrief()
        const boundary=targetError(brief.target)
        if(boundary)return note(boundary,true)
        const problem=incomplete?spaceProblem(brief,active):roomProblem(brief)
        if(incomplete&&!problem)return
        if(problem){
          note(floorName(problem.level)+' · '+problem.message,true)
          if(problem.role==='classroom')fitActions(problem.level)
        }
        const cached=!incomplete&&cachedFit?.revision===b.revision
        if(!problem&&!cached&&!$('fit-note').textContent)note('Kamron ki jagah aur raaste check ho rahe hain…')
        const result=cached?cachedFit:await measure(brief,signal,problem,incomplete?active:undefined)
        if(signal.aborted)return
        if(result.split){
          if(autoSplit(current()))offerRepair(active)
          return
        }
        if(result.problem){
          const issue=result.problem
          note(floorName(issue.level)+' · '+issue.message,true)
          if(issue.role==='classroom'&&canReflow(b,issue.level))offerRepair(issue.level)
          else {officeFix(issue.level);await explain({level:issue.level,role:issue.role,issue:'Room or programme exceeds floor dimensions'},signal)}
          return
        }
        const fit=fitMessage(brief,result.seeds)
        note(fit?.message||'',!!fit?.warning)
        if(fit?.warning&&fit.role==='classroom'&&canReflow(b,fit.level))offerRepair(fit.level)
        else if(fit?.warning){officeFix(fit.level);await explain({level:fit.level,role:fit.role,issue:fit.issue},signal)}
        else showSplit()
      }catch(e){if(!signal.aborted)note('Fit check · '+e.message,true)}
    },650)
  }
  const buildingProfile=()=>localOnly?null:selectedModel()
  function startDistribution(){
    if(b.peoplePlan)return
    const total=totalCount(b)
    b.peoplePlan={total:total?String(total):''}
    // A single number entered immediately before the scope switch now
    // describes the whole building. Existing multi-floor allocations stay.
    if(total&&headcount(current())===total)setCount(current(),'')
    rebalance()
  }
  function switchType(type){
    const l=level(),a=current()
    if(type===a.type)return
    const previous=(l.savedTypes??={})
    const dept=a.slot||a.id
    const saved=previous[dept]??={}
    let name=type
    if(type==='Custom'&&!saved[type]){
      name=prompt('Department name')?.trim()
      if(!name){show();return}
    }
    const next=saved[type]||newArea(type,name)
    delete saved[type]
    saved[a.type]=a
    next.slot=dept
    if(!headcount(next)&&headcount(a)){
      if(fixed(a,peopleKey(a)))setCount(next,String(headcount(a)))
      else if(!b.peoplePlan){next.fields[peopleKey(next)]={value:String(headcount(a)),source:'Floor allocation'};next.manual=true}
    }
    l.areas[l.index]=next;l.adding=false
    b.scopeConfirmed=false
    rebalance();change();show()
  }
  function clearEstimate(a,k){
    if(['students','classes','batches','batchSize','teaching','equipment','labs','computers'].includes(k))clearClassFit(a)
  }
  function updateFields(allocate=false){
    if(allocate)rebalance()
    else refreshEstimates(b)
    change();updateSummary();reviewForm()
  }
  async function suggest(k,local=false){
    const a=current(),profile=!local&&buildingProfile()
    if(fixed(a,k))return
    cancel()
    const token=epoch,signal=(request=new AbortController()).signal
    const parent=form.querySelector('[data-input="'+k+'"]').closest('.floor-row')
    const btn=parent.querySelector('[data-suggest]')
    let asked=false
    parent.querySelector('.row-warning')?.remove()
    try{
      const proposal=advice(a,k,active)
      if(['shifts','batches'].includes(k)&&headcount(a)){
        const trial=structuredClone(b),areaTarget=floorTarget()
        const available=area(areaTarget.floors[active])
        trial.target=areaTarget
        let matched=false
        for(let count=1;count<=Math.min(headcount(a),12);count++){
          const row=trial.levels[active].areas[level().index]
          row.fields[k]={value:String(count),source:'Estimate'}
          refreshEstimates(trial);compileLevels(trial)
          if(floorProblem(trial.levels[active]))continue
          const need=estimateFloor(trial,active,available).demand
          if(need>available||spaceProblem(trial,active))continue
          matched=true
          proposal.value=String(count)
          proposal.min=count
          proposal.reason=attendance(row)+' ek waqt mein · '+Math.ceil(need)+' m² ka andaza. Asal shifts aur raaste check karein.'
          break
        }
        if(!matched)throw Error('Sirf '+k+' badalne se jagah ka masla hal nahi hua. Manual counts aur floor distribution dekhein.')
      }
      if(!proposal)return
      let {value,reason}=proposal,source='Cedar local'
      if(profile){
        asked=true;btn.disabled=true;btn.textContent='Asking…'
        status('AI · '+captions[k]+' ki suggestion aa rahi hai…')
        const context={...contextForFloor(),recommendation:proposal}
        const result=await modelTask(structuredClone(a),k,profile,signal,active,level().id,b.revision,context)
        if(signal.aborted||epoch!==token||profile.ref!==selectedModel()?.ref||current()!==a)return
        value=result.fields[k]
        if(!value||!proposal.choices&&(+value<proposal.min||+value>proposal.max)||proposal.exact&&value!==proposal.value||proposal.choices&&!proposal.choices.includes(value))throw Error('Model ne valid value nahi di.')
        source='AI · '+profile.model;reason=result.reason
      }
      clearEstimate(a,k)
      applySuggestion(a,k,{value,reason,source,basis:proposal.value,basisReason:proposal.reason})
      updateFields()
    }catch(e){
      if(epoch!==token||signal.aborted)return
      status(e.message)
      const warning=document.createElement('div')
      warning.className='row-warning';warning.textContent=e.message+' '
      if(asked){
        const retry=document.createElement('button')
        retry.type='button';retry.dataset.localSuggest=k;retry.textContent='Use local suggestion'
        warning.append(retry)
      }
      parent.append(warning)
      reviewForm()
    }finally{
      if(epoch===token){btn.disabled=false;btn.textContent='Suggest'}
    }
  }
  function officeFix(i){
    const a=current()
    if(step===4&&active===i&&a&&headcount(a)){
      const k=a.type==='Software House'?'shifts':a.type==='Training Centre'?'batches':null
      if(k&&!fixed(a,k))$('fit-note')?.insertAdjacentHTML('beforeend','<button type="button" data-capacity="'+k+'">Suggest '+k+'</button>')
    }
    if(b.levels.length>1&&b.levels[i]?.areas.some(a=>a.type==='Software House')){
      $('fit-note')?.insertAdjacentHTML('beforeend','<div class="fit-actions"><button type="button" data-rebalance="'+i+'">'+'Floor distribution dekhein'+'</button></div>')
    }
  }
  function cancel(){
    stopReview()
    $('wizard-back').textContent='Back'
    $('design-choices')?.remove()
    if($('brief-note')){$('brief-note').textContent='';form.querySelectorAll('[data-suggest]').forEach(btn=>{btn.disabled=false;btn.textContent='Suggest'})}
    epoch++;request?.abort();preview=null
    form.inert=false;if(step>2)$('wizard-next').disabled=false
  }
  function change(){
    cancel();b.revision++;delete b.proposal;delete b.designTrace
    if(step<=2)b.confirmed=false
    remember()
  }
  const target=()=>proposeTarget(plot,b,b.mode,project)
  function targetPanel(){
    b.scheme=b.technical['Society or cantonment']??b.scheme??''
    const t=target()
    $('target').innerHTML=targetDrawing(plot,t)+'<small>'+(b.setbackKnown?'Entered setback · '+b.setback+' m':'Setback maloom nahi. Yeh aarzi had hai, legal approval baqi hai.')+'</small>'+b.uses.map((_,i)=>{
      const a=area(t.floors[i]),need=estimateFloor({...b,target:t},i,a).demand
      return '<p><b>'+floorName(i)+' · '+a.toFixed(1)+' m²</b><br>Andaza '+need.toFixed(1)+' m² · '+Math.abs(a-need).toFixed(1)+' m² '+(a<need?'kam':'ziyada')+'</p>'
    }).join('')+'<small>Asal khaali jagah plan banne ke baad maapi jayegi.</small>'
    if(targetError(t)){$('context').textContent=targetError(t);return}
    $('context').textContent=localOnly?'Local only · nothing sent':JSON.stringify(designRequest(plot,{...b,target:t},project),null,2)
  }
  function show(){
    cancel();status('')
    dialog.dataset.step=step;$('guide-steps').innerHTML=progress(step)
    $('site-step').hidden=step>2;form.hidden=step<=2;$('wizard-back').hidden=step===1
    $('step-count').textContent=(!project&&step===1&&!plot.points.length?'New project · ':'')+'Step '+step+' of 8'
    $('wizard-title').textContent=step===1?'Apna plot banayein':'Har side par kya hai?'
    $('guide-help').textContent=step===1?'Grid par shape banayein ya plot ki lambai aur chaurai likhein.':'Har side ka istemal batayein. Main gate wali side par Main Road ya Lane chunein.'
    $('wizard-next').textContent=step===5?'Generate 2D plan':'Next · '+steps[step]+' ›'
    if(step<=2)sketch.setContext(step===2)
    if(step===3)form.innerHTML=buildingForm(b,prior)+(b.buildingKind?locationFields(b):'')
    if(step===4){
      const temp=structuredClone(b)
      compileLevels(temp)
      form.innerHTML=floorForm(temp,active,plot,proposeTarget(plot,temp,b.mode,project),buildingProfile())
      updateSummary()
    }
    if(step===5){
      compileLevels(b);form.innerHTML=siteForm(b,plot,project);$('local-only').checked=localOnly;targetPanel()

    }
    if(step===5)$('target').insertAdjacentHTML('beforebegin','<div id="fit-note" role="status"></div>')
    form.scrollTop=0;remember()
    if(step===4||step===5)reviewForm()
  }
  function nextError(){
    if(step<=2&&$('wizard-next').disabled)return $('site-error').textContent
    if(step===3&&!b.buildingKind)return 'Building ki type chunein.'
    if(step===4){
      if(buildingTotalProblem(b))return buildingTotalProblem(b)
      for(let i=0;i<b.levels.length;i++){
        const error=floorProblem(b.levels[i])
        if(error){
          active=i
          const level=b.levels[i]
          level.index=Math.max(0,level.areas.findIndex(a=>floorProblem({areas:[a]})))
          level.adding=false
          show();return floorName(i)+' · '+error}
      }
    }
    if(step===4||step===5){
      const totals=buildingTotalProblem(b)
      if(totals)return totals
    }
    if(step===5){
      if(!b.confirmed)return 'Floor boundaries confirm karein.'
      const error=loadProblem(b.loads,b.uses);if(error)return error
      if(b.machines.some(o=>o.floor>=b.levels.length||o.count!=null&&(!Number.isInteger(o.count)||o.count<1||o.count>500)))return 'Check equipment level and quantity.'
      return targetError(target())||technicalIssues(b.technical).find(s=>s.startsWith('Verify layer'))
    }
  }
  function navigate(n){
    if(step===4&&n>step){
      const invalid=form.querySelector('input:invalid,select:invalid')
      if(invalid?.closest('details'))invalid.closest('details').open=true
    }
    if(n>step&&(!form.hidden&&!form.reportValidity()||$('wizard-next').disabled))return
    if(n>step){
      const problem=nextError()
      if(problem)return status(problem)
      if(n>step+1)return status('Pehle yeh step mukammal karein.')
      if(step===2&&!sketch.hasEntrance())return sketch.chooseEntrance(()=>navigate(n))
    }
    if(n===6)return generate()
    if(n===4&&step===3){active=0;if(b.peoplePlan&&buildingTotalProblem(b)){rebalance();change()}}
    step=n;show()
  }
  function finish(model){
    try{
      for(const l of model.brief.levels)l.removed=[]
      delete model.brief.shelved
      done(model)
      localStorage.removeItem(storeKey);sessionStorage.removeItem(storeKey);sessionStorage.removeItem('cedar-editing')
      dialog.close()
    }catch(e){status(e.message)}
  }
  async function generate(choice){
    if(form.inert)return
    if(preview)return finish(preview)
    stopReview()
    note('');showSplit()
    compileLevels(b);b.target=target();plot.edges=siteEdges(plot)
    const token=++epoch
    request=new AbortController()
    $('wizard-back').textContent='Cancel'
    form.inert=true;$('wizard-next').disabled=true
    try{
      const profile=!localOnly&&selectedModel()
      const job={retries:1,attempts:[],
        onBusy:seconds=>status('AI provider abhi masroof hai. '+seconds+' seconds baad khud dobara koshish hogi…'),
        onRepair:()=>status('AI ko masla aur floor ki had bhej kar layout dobara check kar rahe hain…')}
      let context
      const prepare=async()=>{
        const c=designRequest(plot,b,project)
        status('Har floor ke liye fit aur raaste check ho rahe hain…')
        const seeds=cachedFit?.revision===b.revision?structuredClone(cachedFit.seeds):await compute(true)
        if(token!==epoch)throw Error('Cancelled')
        c.fitSeeds=seeds
        for(const seed of seeds){
          const expected=new Set(c.rooms.map(r=>r.id))
          for(const z of seed.zones)if(!expected.delete(z.id))throw planFailure(+z.id.split('-')[0]||0,'Unexpected saved room. Check manual edits.',z.id)
          seed.unplaced=[...expected]
        }
        c.keepClear=[...c.keepClear,...seeds[0].core.filter(o=>!c.keepClear.some(k=>k.id===o.id))]
        if(seeds.every(s=>s.conflicts.length))c.repair=repairContext(c,seeds.flatMap(s=>s.conflicts))
        $('context').textContent=JSON.stringify(c,null,2)
        return c
      }
      for(const a of b.levels.flatMap(l=>l.areas).filter(a=>a.type==='Custom'&&!a.research?.length)){
        const generic=(a.name.match(/ceramic conservation|laboratory|archive|library|museum|workshop|theatre|bakery|gallery|studio|atelier/i)||[])[0]
        let reference
        if(!localOnly&&generic){
          try{
            const reply=await fetch('/api/research',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({uses:[generic],region:'Pakistan'}),signal:request.signal})
            reference=(await reply.json()).sources[0]
          }catch{if(token!==epoch)return}
        }
        if(token!==epoch)return
        a.research=[{...(reference||{status:'Reference unavailable · generic activity space assumed',question:'Which activity most changes this room?'}),use:a.name}]
      }
      compileLevels(b)
      const physical=roomProblem(b)
      if(physical){
        status('Floor ki had mein doosri tarteeb check ho rahi hai…')
        const checked=await measure(b,request.signal,physical)
        if(epoch!==token)return
        if(checked.problem){
          const issue=checked.problem
          if(issue.role==='classroom'){note(floorName(issue.level)+' · '+issue.message,true);fitActions(issue.level)}
          throw planFailure(issue.level,issue.message,issue.id)
        }
      }
      if(profile&&(previewProfile!==profile.ref||!b.proposal?.options?.some(o=>o.optionId===b.concept&&b.proposal.revision===b.revision))){
        context=await prepare()
        status('Model se spatial proposal aa rahi hai…')
        const response=await designProposal(context,profile,request.signal,job)
        if(token!==epoch)return
        previewProfile=profile.ref;b.proposal=response.proposal;b.designTrace=response.trace;b.concept=b.proposal.optionId
      }else if(!profile){delete b.proposal;delete b.designTrace}
      let result,ledger
      for(let pass=0;pass<2;pass++){
        status('Rooms, circulation aur service routes check ho rahe hain…')
        result=await compute()
        if(epoch!==token)return
        if(!result.footprint.length)throw planFailure(result.issues[0]?.floor??0,result.issues[0]?.message||'Revise boundary.')
        const violations=layoutFindings(result)
        const shortage=result.issues.find(x=>/could not fit|cannot fit|unplaced|stair core|still requested/i.test(x.message))
        let failure
        if(shortage)failure=planFailure(shortage.floor??0,shortage.message,violations.find(v=>v.issue==='unplaced room'&&v.level===shortage.floor)?.id)
        if(!failure){
          try{ledger=checkBuilt(result,b)}
          catch(e){failure=e}
        }
        if(!profile){if(failure)throw failure;break}
        if(!violations.length&&!failure)break
        if(!violations.length){
          if(!failure.entity||!/^(?:\d+-\d+|f\d+-r\d+)/.test(failure.entity))throw failure
          const id=failure.entity.replace(/^f(\d+)-r(\d+).*$/,'$1-$2')
          violations.push({level:failure.level,id,issue:'room or required furniture missing'})
        }
        const v=violations[0]
        if(pass||!job.retries)throw failure||planFailure(v.level,v.issue,v.id)
        job.retries--;context??=await prepare()
        const selected=b.proposal.options?.find(o=>o.optionId===result.concept)||b.proposal
        const repair=repairContext(context,violations,selected)
        status(floorName(v.level)+' · AI raasta aur kamron ki jagah dobara dekh raha hai…')
        const revised=await designProposal({...compactContext(context),repair},profile,request.signal,job)
        if(epoch!==token)return
        b.proposal=revised.proposal;b.concept=choice||b.proposal.optionId
        b.designTrace={...revised.trace,repaired:violations}
      }
      const ruleFailure=result.ruleAudit?.decisions.find(d=>d.status==='Failed')
      if(ruleFailure)throw planFailure(ruleFailure.level,'Site · '+ruleFailure.id+' · '+ruleFailure.reason)
      if(profile)result.brief.designTrace.ledger=ledger
      if(project?.floors.some(f=>f.manualEdits)&&result.floors.some(f=>f.doorIssues?.length&&!project.floors.find(o=>o.id===f.id)?.doorIssues?.length))throw Error('New door conflict. Your previous design is preserved.')
      if(profile&&(!result.brief.designTrace||result.floors.some(f=>f.doorIssues?.length)||result.issues.length))throw Error('Unresolved geometry · '+(result.issues[0]?.message||result.floors.flatMap(f=>f.doorIssues||[])[0]?.message||'check project constraints'))
      if(choice&&result.concept!==choice)throw Error('Selected option could not fit. The accepted design has been kept.')
      if(project||profile){
        preview=result
        result.generationSource=profile?(result.brief.designTrace.recovered?.length?'Mixed · Cedar fit + ':'')+result.brief.designTrace.provider+' · '+result.brief.designTrace.model:'Local planner'
        $('design-choices')?.remove()
        $('target').insertAdjacentHTML('afterend','<div id="design-choices"><h3>Design options · '+esc(result.generationSource)+'</h3>'+result.concepts.map(c=>'<button type="button" data-choose="'+esc(c.key)+'" '+(c.key===result.concept||!c.feasible&&result.concepts.some(o=>o.feasible)?'disabled':'')+'>'+esc(c.name)+(c.key===result.concept?' · preview':!c.feasible?' · review fit':'')+'</button> '+esc(b.proposal?.options?.find(o=>o.optionId===c.key)?.reason||'')+'<p>'+c.flags.length+' findings · '+c.floors.map(f=>f.unassigned.toFixed(1)+' m² unresolved').join(' / ')+'</p>').join('')+'</div>')
        const pick=document.createElement('select')
        pick.setAttribute('aria-label','Preview level')
        pick.replaceChildren(...result.floors.map((f,j)=>new Option(f.name,j)))
        const figure=document.createElement('div')
        pick.onchange=()=>{
          const j=+pick.value
          figure.innerHTML='<svg aria-label="Design preview" viewBox="'+planView(result,true,j).join(' ')+'">'+planMarkup(result,j,{layers:{architecture:true,furniture:true},printing:true})+'</svg>'
        }
        $('design-choices').append(pick,figure);pick.onchange()
        const trace=result.brief.designTrace
        const fixes=[]
        if(trace?.repaired?.length||trace?.repairs?.length)fixes.push('AI ne maslay ki tafseel dekh kar naya layout diya.')
        const moved=trace?.placement?.filter(z=>z.actual&&z.repair!=='Position retained').length
        if(moved)fixes.push('Cedar ne '+moved+' kamron ki jagah adjust ki.')
        else if(trace?.recovered?.length||result.floors.some(f=>f.fitRepair))fixes.push('Cedar ne kamron ki tarteeb adjust ki.')
        if(fixes.length)$('design-choices').querySelector('h3').insertAdjacentHTML('afterend','<p class="fit-repairs">'+esc(fixes.join(' '))+' Fit aur raaste dobara check kiye.</p>')
        if(trace?.placement){
          const adjusted=new Set(trace.recovered?.filter(r=>r.option===result.concept).map(r=>r.id))
          const kept=trace.placement.filter(z=>!adjusted.has(z.id)&&z.repair==='Position retained').length
          $('design-choices').insertAdjacentHTML('beforeend','<details><summary>AI positions retained · '+kept+' / '+trace.placement.length+'</summary>'+trace.placement.map(z=>'<p>'+esc(z.id+' · '+(adjusted.has(z.id)?'Cedar fit · ':'')+z.intent.join(', ')+' → '+(z.actual?.join(', ')||'unplaced')+' m · '+z.repair+' · '+(z.arrangement||''))+'</p>').join('')+'</details>')
        }
        $('design-choices').onclick=e=>{e.stopPropagation();if(e.target.dataset.choose){preview=null;b.concept=e.target.dataset.choose;$('wizard-next').textContent='Generate 2D plan';generate(b.concept)}}
        $('design-choices').scrollIntoView({block:'nearest'})
        $('wizard-next').textContent='Apply preview'
        status('Draft preview · '+result.floors.map(f=>f.name+' '+f.items.filter(o=>o.type==='room').length+' rooms').join(' / ')+' · '+result.issues.length+' issues. Undo available.')
      }else {result.generationSource='Local planner';finish(result)}
    }catch(e){if(epoch===token){preview=null;previewProfile=null;failed(e)}}
    finally{if(epoch===token){$('wizard-back').textContent='Back';form.inert=false;if(step>2)$('wizard-next').disabled=false}}
  }
  form.onsubmit=e=>e.preventDefault()
  form.oninput=e=>{
    const t=e.target,d=t.dataset,a=current()
    if(t.closest('#design-choices')||t.type==='file')return
    if(t.id==='local-only')localOnly=t.checked
    if(t.name==='name')b.name=t.value
    if(t.name==='count'&&t.value!==''&&t.validity.valid){
      while(b.levels.length<+t.value)b.levels.push(b.shelved?.pop()||newLevel(b.buildingKind))
      while(b.levels.length>+t.value)(b.shelved??=[]).push(b.levels.pop())
      active=Math.min(active,b.levels.length-1);b.confirmed=false
      $('location-classes').innerHTML=locationClasses(b)
    }
    if(step===4){
      if('scope'in d){
        if(t.value==='building')startDistribution()
        else {delete b.peoplePlan;active=Number(t.value)}
        change();show();return
      }
      if('floorType'in d)return switchType(t.value)
      if('totalPeople'in d){
        b.peoplePlan.total=t.value
        return updateFields(true)
      }
      if('allocation'in d){
        const item=b.levels[+d.allocation].areas[+d.dept]
        clearClassFit(item)
        setCount(item,t.value)
        return updateFields(true)
      }
      if(d.input){
        const k=d.input
        clearEstimate(a,k)
        delete a.fields[k]
        if(a.suggestionUndo)delete a.suggestionUndo[k]
        if(t.value===''){delete a.corrections[k];delete a.policies[k]}
        else {a.corrections[k]={value:t.value,source:'manual'};a.policies[k]='locked';a.manual=true}
        form.querySelectorAll('.row-warning').forEach(node=>node.remove())
        return updateFields()
      }
    }
    if(d.customKind!=null){
      const item=a.custom[+d.customKind];item.kind=t.value
      if(!item.value&&item.kind!=='note')item.value='1'
      updateFields();return
    }
    if(d.customValue!=null)a.custom[d.customValue].value=t.value
    if(t.name==='boundaryMode'){
      if(t.value==='existing'&&!b.drawnFloors)b.drawnFloors=target().floors.map(poly=>poly.map(p=>p.join(', ')).join('; '))
      b.mode=t.value
    }
    if(t.name==='setback'){b.setbackKnown=t.value!=='';b.setback=+t.value}
    if(t.name==='authority')b.authority=t.value
    if(t.name==='scopeConfirmed')b.scopeConfirmed=t.checked
    if(d.tech)b.technical[d.tech]=t.value
    if(d.tech==='Society or cantonment')b.scheme=t.value
    if(t.name==='authority'||['City','Society or cantonment','Land agency','Project date','Scope evidence','Exceptions'].includes(d.tech)){
      b.scopeConfirmed=false
      const check=form.querySelector('[name=scopeConfirmed]')
      if(check)check.checked=false
    }
    if(d.outline!=null)(b.drawnFloors??=[])[d.outline]=t.value
    if(step===3&&d.class)(b.zoneClasses??={})[d.class]=t.value
    if(step===5)siteInput(t,b)
    if(d.machine){
      const row=(d.load?b.loads:b.machines)[+d.row]
      row[d.load||d.machine]=t.type==='number'?(t.value===''?null:t.valueAsNumber):d.machine==='floor'?Number(t.value):t.value
    }
    if(t.name==='boundaryMode'||t.name==='setback'||d.outline!=null||d.tech?.includes('Setback')){
      b.confirmed=false;$('confirm-boundary').checked=false
    }
    if(t.id==='confirm-boundary')b.confirmed=t.checked
    if(preview)$('wizard-next').textContent='Generate 2D plan'
    change()
    if(step===4)updateSummary()
    if(step===5&&t.name!=='boundaryMode'){status('');targetPanel()}
    if(step===4||step===5)reviewForm()
  }
  form.onchange=async e=>{
    const t=e.target
    if(t.name==='boundaryMode')show()
    if(t.type==='file'&&t.files[0]){
      const file=t.files[0],ticket=epoch
      try{
        const ref=await saveAttachment(file)
        if(epoch===ticket){b.technical[t.dataset.tech]={id:ref,name:file.name,status:'Unverified attachment'};change();status('Saved on device.')}
      }catch{status('Attachment could not be saved.')}
    }
  }
  form.onclick=async e=>{
    const button=e.target.closest('button')
    if(!button)return
    const d=button.dataset,l=level(),a=current()
    if('goto'in d){active=+d.goto;show();return}
    if('rebalance'in d){
      step=4;active=+d.rebalance
      if(!b.peoplePlan){startDistribution();change()}
      show();form.querySelector('[data-total-people]')?.focus();return
    }
    if('autoLevel'in d){
      setCount(b.levels[+d.autoLevel].areas[+d.dept],'')
      return updateFields(true)
    }
    if('redistribute'in d){
      rebalance();change();updateSummary();reviewForm()
      if(b.levels.every(l=>l.areas.every(a=>fixed(a,peopleKey(a)))))status('Sab counts manual hain. Jis floor ka hissa badal sakta hai us par Use Auto dabayein.')
      else status('Area, istemal aur shifts ke hisaab se Auto counts dobara check ho gaye. Manual counts mehfooz hain.')
      return
    }
    if(d.capacity){
      const input=form.querySelector('[data-input="'+d.capacity+'"]')
      input.closest('details').open=true;input.scrollIntoView({block:'center'})
      return suggest(d.capacity)
    }
    if(d.suggest||d.localSuggest)return suggest(d.suggest||d.localSuggest,!!d.localSuggest)
    if(d.undoSuggestion){
      clearEstimate(a,d.undoSuggestion)
      undoSuggestion(a,d.undoSuggestion)
      return updateFields()
    }
    if(d.reset){
      clearEstimate(a,d.reset)
      delete a.fields[d.reset];delete a.corrections[d.reset];delete a.policies[d.reset]
      if(a.suggestionUndo)delete a.suggestionUndo[d.reset]
      return updateFields()
    }
    if('fixAi'in d)return fixClass(+d.fixAi)
    if('stopFit'in d){
      autoAttempts.add(b.levels[+d.stopFit].areas[0].id)
      reviewForm()
      return
    }
    if('undoGrid'in d){
      const area=b.levels[+d.undoGrid].areas[0]
      if(area.classFit){
        undoGrid(area)
        if(!fieldValue(area,'classes'))area.keepClassCount=true
        autoAttempts.add(area.id)
        change();show()
      }
      return
    }
    if('undoSplit'in d){
      const area=b.levels[+d.undoSplit].areas.find(o=>o.fields.classes?.source==='Cedar assumption · floor fit')
      if(area){delete area.fields.classes;area.keepClassCount=true;change();show()}
      return
    }
    if('retry'in d)return navigate(6)
    if('returnBrief'in d){active=Math.min(affected??active,b.levels.length-1);return navigate(4)}
    if('useLocal'in d){localOnly=true;$('local-only').checked=true;change();targetPanel();return navigate(6)}
    if(d.kind){
      if(d.kind===b.buildingKind)return
      prior=structuredClone(b)
      b={...b,buildingKind:d.kind,levels:b.levels.map(()=>newLevel(d.kind)),confirmed:false,scopeConfirmed:false}
      delete b.shelved;delete b.buildingPlan;delete b.peoplePlan;active=0
    }else if('undoKind'in d){b=prior;prior=null;active=0;migratePeople(b)}
    else if('removeCustom'in d)a.custom.splice(+d.removeCustom,1)
    else if('department'in d){l.index=+d.department;l.adding=false}
    else if('addUse'in d)l.adding=true
    else if('cancelUse'in d)l.adding=false
    else if(d.choose){
      const type=d.choose,name=type==='Custom'?prompt('Department name')?.trim():type
      if(!name)return status('Custom activity ka naam dein.')
      l.areas.push(newArea(type,name));l.index=l.areas.length-1;l.adding=false
    }else if('removeUse'in d){l.removed.push(l.areas.splice(l.index,1)[0]);l.index=0;l.adding=false}
    else if('restoreUse'in d){l.areas.push(l.removed.pop());l.index=l.areas.length-1;l.adding=false}
    else if('rename'in d){
      a.name=prompt('Department name',a.name)?.trim()||a.name
      if(a.type==='Custom')a.fields.uses.value=a.name
    }else if('custom'in d){
      const name=prompt('Item name')?.trim()
      if(!name)return
      a.custom.push({name,kind:'room',value:'1'});a.manual=true
      change();show();form.querySelector('.floor-extras').scrollIntoView({block:'nearest'});return
    }else if(d.addLoad||'removeLoad'in d||'addMachine'in d||'removeMachine'in d){
      if(d.addLoad||'removeLoad'in d){
        if(d.addLoad)b.loads.push({id:id(),type:d.addLoad,level:d.addLoad==='Water tank'?'Roof':floorName(active),massUnit:'kg',count:1,mass:null})
        else b.loads.splice(+d.removeLoad,1)
        change();show()
        const el=d.addLoad?form.querySelectorAll('[data-load="type"]').item(b.loads.length-1):form.querySelector('.add-items summary')
        el.focus();el.scrollIntoView({block:'nearest'})
        return
      }
      const details=button.closest('details')
      const row=Array.from(form.querySelectorAll('details')).indexOf(details)
      if('addMachine'in d)b.machines.push({name:'',floor:active,count:null,mass:null})
      if('removeMachine'in d)b.machines.splice(+d.removeMachine,1)
      change();show()
      const el=form.querySelectorAll('details')[row]
      for(let p=el;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true
      el.scrollIntoView();return
    }else if(d.fact||d.measureHelp){
      const help=technicalSuggestion(d.fact||d.measureHelp)
      status(help.reason)
      if(help.value&&confirm(help.value+' · '+help.reason)){
        const input=button.parentElement.querySelector('[data-tech]')
        input.value=help.value;input.dispatchEvent(new Event('input',{bubbles:true}))
      }
      return
    }else if('editSite'in d||'editEdge'in d){navigate(2);if(d.editEdge!=null){$('edge-list').value=d.editEdge;$('edge-list').dispatchEvent(new Event('change'))}return}
    else return
    if(step===4&&('removeUse'in d||'restoreUse'in d||d.choose)){b.scopeConfirmed=false;rebalance()}
    change();show()
  }
  dialog.querySelector('.brand').innerHTML=document.querySelector('header .brand').innerHTML
  dialog.showModal();plot.closed??=true;sketch=siteSketch(plot,change)
  const invalidate=()=>{previewProfile=null;delete b.proposal;delete b.designTrace;cancel();if(step===4)return show();if(step===5){$('wizard-next').textContent='Generate 2D plan';targetPanel()}if(step===4||step===5)reviewForm()}
  window.addEventListener('cedar-profile',invalidate)
  dialog.onclose=()=>{
    cancel();sketch.destroy();window.removeEventListener('cedar-profile',invalidate)
    sessionStorage.removeItem('cedar-editing')
    if(!project&&!plot.points.length&&!b.buildingKind){
      for(const store of [sessionStorage,localStorage]){
        if(store.getItem(storeKey)===lastSaved)store.removeItem(storeKey)
      }
    }
  }
  $('close-wizard').onclick=()=>{sessionStorage.removeItem('cedar-editing');dialog.close()}
  $('guide-steps').onclick=e=>{const n=e.target.closest('button')?.dataset.step;if(n)navigate(+n)}
  $('wizard-back').onclick=()=>{if(form.inert){cancel();status('Generation cancelled. Draft saved.')}else navigate(step-1)}
  $('wizard-next').onclick=()=>navigate(step+1)
  show()
}
