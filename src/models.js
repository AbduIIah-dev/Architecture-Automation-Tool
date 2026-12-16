import {peopleContext} from './people.js'
import {fieldOptions} from './floor-advice.js'
import {snapshotContext} from './writing.js'
import {recoverMissing,repairContext} from './plan-contract.js'
import {$,esc,options} from './ui.js'
import {effective,resolvedAreas} from './brief-text.js'
import {keys,definition,briefPatch,floorProblem} from './guided-brief.js'
import {programme} from './programme.js'
import {boundaryError,encloses,rectPoints,bounds,overlaps,contains,entranceWall,pairs,along} from './geometry.js'
import {frontages} from './frontage.js'
import {applicableSources} from './pakistan.js'

const registry=['OpenAI','Claude','Gemini','Ollama','Compatible']
const stored=storage=>JSON.parse(storage.getItem('cedar-profiles-v1')||'[]')
const profiles=()=>[...stored(localStorage),...stored(sessionStorage)]
const unavailable=new Set()
const activeRef=()=>sessionStorage.getItem('cedar-active')??localStorage.getItem('cedar-active')
const verified=new Map()
export function selectedModel(){
  const ref=activeRef()
  if(!ref)return null
  const p=profiles().find(p=>p.ref===ref)
  return !p||unavailable.has(ref)?{...p,ref,offline:true,model:p?.model||'Saved model'}:p
}
async function busyDelay(error,signal,onBusy){
  const wait=error.diagnostic?.retryAfterSeconds||5
  if(!Number.isInteger(wait)||wait<1||wait>15)throw error
  onBusy?.(wait)
  signal?.throwIfAborted()
  await new Promise((resolve,reject)=>{
    const cancel=()=>{clearTimeout(timer);reject(signal.reason)}
    const timer=setTimeout(()=>{signal?.removeEventListener('abort',cancel);resolve()},wait*1000)
    signal?.addEventListener('abort',cancel,{once:true})
  })
}
export async function assistant(task,context,signal,onBusy){
  const p=selectedModel()
  if(!p||p.offline)throw Error('AI models → Reconnect')
  const send=()=>api({task,context,ref:p.ref},signal)
  let reply
  try{reply=await send()}
  catch(e){
    if(!onBusy||signal?.aborted||e.code!=='HTTP_503')throw e
    await busyDelay(e,signal,onBusy)
    if(p.ref!==selectedModel()?.ref)throw Error('Profile changed')
    reply=await send()
  }
  if(p.ref!==selectedModel()?.ref)throw Error('Profile changed')
  recordAttempt(reply.diagnostic)
  return reply
}
async function api(data,signal){
  const timeout=AbortSignal.timeout(95000)
  try{
    const r=await fetch('/api/models',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:signal?AbortSignal.any([timeout,signal]):timeout})
    const v=await r.json()
    if(!r.ok){
      if(data.task!=='remove'&&['Missing profile','Session expired','Missing credential'].includes(v.error)&&data.ref&&activeRef()===data.ref){
        unavailable.add(data.ref);verified.clear();refreshModels()
        throw Error('Saved profile unavailable · AI models → Reconnect')
      }
      if(v.code==='HTTP_429'){
        const seconds=v.diagnostic?.retryAfterSeconds
        v.error='Rate limited by provider. '+(Number.isSafeInteger(seconds)&&seconds>0?'Retry after '+seconds+'s.':'Check quota or try again later.')
      }
      if(v.code==='HTTP_503'){
        const seconds=v.diagnostic?.retryAfterSeconds
        v.error='Provider temporarily unavailable (503). '+(Number.isSafeInteger(seconds)&&seconds>0?'Retry after '+seconds+'s.':'Try again shortly.')
      }
      throw Object.assign(Error(v.error||'Provider error'),{code:v.code,diagnostic:v.diagnostic})
    }
    return v
  }catch(e){
    if(e.name==='TimeoutError')throw Error('Timeout')
    if(e instanceof TypeError)throw Error('Backend offline')
    throw e
  }
}
const bases={OpenAI:'https://api.openai.com/v1',Claude:'https://api.anthropic.com/v1',Gemini:'https://generativelanguage.googleapis.com/v1beta',Ollama:'http://127.0.0.1:11434',Compatible:''}
export const detectProvider=key=>/^sk-ant-/.test(key)?'Claude':/^sk-(proj|svcacct)-/.test(key)?'OpenAI':/^(?:AIza|AQ\.)/.test(key)?'Gemini':''
function refreshModels(){
  const p=selectedModel()
  for(const b of document.querySelectorAll('[data-settings]')){
    b.innerHTML='AI models <small>'+esc(p?p.model+(p.offline?' · Reconnect':''):'Local · offline')+'</small>'
    b.title=p?p.provider+' / '+p.model+' · '+(p.tested?'Last test passed':'Test required'):'Local planner · no AI requests'
  }
}
function activate(ref){
  const p=profiles().find(o=>o.ref===ref)
  if(!ref||p?.persist){
    localStorage.setItem('cedar-active',ref)
    sessionStorage.removeItem('cedar-active')
  }else sessionStorage.setItem('cedar-active',ref)
  verified.clear()
  refreshModels()
  window.dispatchEvent(new Event('cedar-profile'))
}
async function forget(p){
  const store=p.persist?localStorage:sessionStorage
  try{await api({task:'remove',ref:p.ref})}catch(e){if(e.message!=='Session expired')throw e}
  store.setItem('cedar-profiles-v1',JSON.stringify(stored(store).filter(o=>o.ref!==p.ref)))
  if(activeRef()===p.ref)activate('')
  verified.clear()
}
export function initModels(){
  const dialog=$('models')
  let request,temporaryRef,clock,expiryTimer
  function release(){
    if(temporaryRef)api({task:'remove',ref:temporaryRef}).catch(()=>{})
    temporaryRef=null
  }
  const stop=()=>{request?.abort();request=null;clearInterval(clock);clearTimeout(expiryTimer)}
  dialog.onclose=()=>{stop();release();dialog.replaceChildren()}
  function show(profile=selectedModel(),edit=false,rotate=false,message=''){
    stop();release()
    const compact=profile&&!edit,account=rotate?null:profile
    dialog.innerHTML='<div class="model-head"><h2>AI models</h2><button id="dismiss" aria-label="Close AI models">×</button></div><div class="model-body">'+
      (compact?'<h3>'+esc(profile.provider)+'</h3><b>'+esc(profile.model)+'</b><p>'+ (profile.offline?'Profile unavailable. Reconnect or choose another profile.':profile.tested?'Last connection test saved':'Unverified · test before use')+'</p><button id="change-model">'+(profile.offline?'Reconnect':'Change model')+'</button>':
      '<div id="model-key" '+(account?'hidden':'')+'><label for="secret">API key</label><div class="key-field">'+
      '<input type="password" id="secret" autocomplete="new-password" placeholder="Paste a key or use private configuration">'+
      '<span id="key-loaded" hidden>Key loaded for this session <button type="button" id="replace-key">Replace</button></span></div></div>'+
      '<div class="model-line"><label>Provider<select id="vendor"><option value="">Choose provider</option>'+options(registry,profile?.provider)+'</select></label><button id="change-provider">Change</button></div>'+
      '<small id="destination"></small><label class="check"><input type="checkbox" id="confirm-host"> Allow requests to this destination</label>'+
      '<div class="model-line"><label>Verified model<select id="discovered"><option value="">Choose model</option></select></label><button data-task="discover">Find models</button></div>'+
      '<button type="button" id="more-models" hidden>Check more</button>'+
      '<small class="model-cost">Up to 2 models and 6 checks per search. A test uses 3 calls plus one possible retry. Per minute, writing can use 6 calls and form explanations 2. Planning may retry once. Charges may apply.</small>'+
      '<details><summary>Advanced</summary><label hidden>Trusted endpoint<input id="endpoint" autocomplete="off"></label><label>Manual model ID<input id="model-id" autocomplete="off"></label><label>Input budget · bytes<input id="budget" type="number" value="'+esc(profile?.budget||32000)+'" min="1024" max="1000000"></label></details>'+
      '<label class="check"><input type="checkbox" id="persist" '+(profile?.persist?'checked':'')+'> Remember in private server storage</label>')+
      (profiles().length?'<details id="manage"><summary>Manage profiles</summary><button id="another">New connection</button>'+ (selectedModel()?'<button id="disconnect">Disconnect</button>':'')+
        profiles().map((p,i)=>'<div class="model-line"><button data-profile="'+i+'">'+esc(p.provider+' · '+p.model)+'</button><button data-rotate="'+i+'">Rotate</button><button data-remove="'+i+'">Remove</button></div>').join('')+'</details>':'')+
      '</div><div class="model-footer">'+
      (compact?'':'<div id="check-progress" hidden><div class="check-title"><strong id="check-model"></strong><span id="check-time"></span></div>'+
      '<ol aria-label="Model verification"><li>Writing</li><li>Form</li><li>2D plan</li></ol></div>')+
      '<output role="status">'+esc(message||(!compact?'Checks use a sample design. Session only by default.':''))+'</output>'+
      (compact?'':'<div class="model-line"><button data-task="test-design">Test connection</button><button data-task="save" class="primary" disabled>Save &amp; use</button><button id="cancel-api" hidden>Cancel</button></div>')+'</div>'
    if(!dialog.open)dialog.showModal()
    const out=dialog.querySelector('output')
    $('dismiss').onclick=()=>dialog.close()
    if($('change-model'))$('change-model').onclick=()=>show(profile,true,profile.offline)
    if($('another'))$('another').onclick=()=>show(null,true)
    if($('disconnect'))$('disconnect').onclick=()=>{activate('');show(null,true,false,'Local planner · offline')}
    dialog.querySelectorAll('[data-profile]').forEach(b=>b.onclick=()=>show(profiles()[b.dataset.profile],true))
    dialog.querySelectorAll('[data-rotate]').forEach(b=>b.onclick=()=>show(profiles()[b.dataset.rotate],true,true))
    dialog.querySelectorAll('[data-remove]').forEach(b=>b.onclick=async()=>{
      try{await forget(profiles()[b.dataset.remove]);show(selectedModel(),false,false,'Removed')}catch(e){out.textContent=e.message}
    })
    dialog.oninput=null
    if(compact)return
    const vendor=$('vendor'),secret=$('secret'),endpoint=$('endpoint'),manual=$('model-id'),models=$('discovered'),confirm=$('confirm-host')
    const task=name=>dialog.querySelector('[data-task="'+name+'"]')
    const progress=$('check-progress'),elapsed=$('check-time'),steps=[...progress.querySelectorAll('li')]
    const stages=['Checking access and writing','Checking form responses','Testing a two-floor plan']
    let corrected=!!profile,temporary,queue=[],activeStage=-1,checking=false
    const deferred=new Map()
    const more=$('more-models')
    const settings=()=>({provider:vendor.value,model:manual.value.trim()||models.value,base:endpoint.value.trim(),
      budget:Number($('budget').value),persist:$('persist').checked,ref:account?.ref||temporary})
    const cacheKey=p=>JSON.stringify(['planner-3',p.provider,p.base,p.model,p.ref,p.budget])
    const proofFor=p=>{
      const proof=verified.get(cacheKey(p))
      return proof?.expires>Date.now()?proof:null
    }
    const check=async (p,signal,report,send)=>{
      const recent=proofFor(p)
      if(recent)return recent
      const {checkModel}=await import('./model-check.js')
      signal.throwIfAborted()
      const proof=await checkModel(extra=>send({...p,...extra}),p.provider,report,signal)
      signal.throwIfAborted()
      const entry={...proof,expires:Date.now()+240000}
      verified.set(cacheKey(p),entry)
      return entry
    }
    function showSteps(model,stage,failed=false){
      activeStage=stage
      progress.hidden=stage<0
      $('check-model').textContent=model
      steps.forEach((step,i)=>{
        const status=i<stage?'passed':i>stage?'pending':failed?'failed':'running'
        step.dataset.status=status
        step.setAttribute('aria-label',step.textContent+' '+status)
      })
    }
    function showVerified(proof,prefix=''){
      showSteps(settings().model,steps.length)
      elapsed.textContent=''
      out.textContent=prefix+'Planner ready. '+(proof.adjustments?'Cedar fit adjustments · '+proof.adjustments+'. ':'')+'Select Save & use.'
    }
    function state(){
      const destination=endpoint.value.trim()
      $('destination').textContent=destination||'Choose provider before connecting'
      confirm.disabled=!destination
      const loaded=!!temporary&&vendor.value!=='Ollama'
      $('key-loaded').hidden=!loaded
      secret.placeholder=loaded?'••••••••••':'Paste a key or use private configuration'
      if(loaded)secret.setAttribute('aria-describedby','key-loaded')
      else secret.removeAttribute('aria-describedby')
      const ready=!!(destination&&confirm.checked&&vendor.value&&(!rotate||secret.value||temporary))
      $('persist').disabled=!!request&&!checking
      const proof=proofFor(settings())
      clearTimeout(expiryTimer)
      if(proof&&!request)expiryTimer=setTimeout(()=>{
        if(!dialog.open||!out.isConnected)return
        if(!proofFor(settings())){
          showSteps('',-1)
          out.textContent='Connection check expired. Select Test connection to verify again.'
        }
        state()
      },proof.expires-Date.now()+1)
      models.disabled=!!request||models.length===1
      models.options[0].textContent=checking?'Checking model…':'Choose model'
      task('discover').textContent=checking?'Checking…':'Find models'
      task('discover').disabled=!ready||!!request
      task('test-design').disabled=!ready||!!request||!(models.value||manual.value.trim())
      task('save').disabled=!ready||!!request||!proof
      $('cancel-api').hidden=!request
      more.hidden=!!request||!queue.length&&!deferred.size
      more.textContent=queue.length?'Check more ('+queue.length+')':'Retry checks'
      more.disabled=!ready||!!request
    }
    function resetHost(changed=true){
      release();queue=[];deferred.clear();temporary=null;verified.clear();confirm.checked=false
      secret.placeholder='Paste a key or use private configuration'
      models.replaceChildren(new Option('Choose model',''))
      manual.value=''
      if(changed)endpoint.value=profile?.provider===vendor.value?profile.base||bases[vendor.value]:bases[vendor.value]||''
      endpoint.parentElement.hidden=!!account||!['Compatible','Ollama'].includes(vendor.value)
      if(!endpoint.parentElement.hidden&&!endpoint.value)endpoint.closest('details').open=true
      $('model-key').hidden=!!account||vendor.value==='Ollama'
      vendor.disabled=!!account
      $('change-provider').hidden=!!account
    }
    resetHost()
    if(profile){manual.value=profile.model;manual.closest('details').open=true}
    state()
    $('change-provider').onclick=()=>{corrected=true;vendor.focus();vendor.showPicker?.()}
    $('replace-key').onclick=()=>{
      stop();checking=false;resetHost(false);showSteps('',-1);state()
      secret.focus();out.textContent='Enter the new key and confirm the destination.'
    }
    $('cancel-api').onclick=()=>{
      stop();checking=false;showSteps('',-1);state()
      out.textContent=temporary?'Check cancelled. Your key is still loaded.':'Cancelled'
    }
    dialog.oninput=({target:t})=>{
      // Remembering a key changes only the storage choice, not what is tested.
      if(t.id==='persist'){state();return}
      stop();checking=false;showSteps('',-1);out.textContent=''
      if(t===secret){if(!corrected)vendor.value=detectProvider(secret.value.trim());resetHost()}
      if(t===vendor){corrected=true;resetHost();if(vendor.value==='Ollama')secret.value=''}
      if(t===endpoint)resetHost(false)
      if(t.id==='budget'){verified.clear();queue=[];deferred.clear();manual.value=models.value||manual.value;models.replaceChildren(new Option('Choose model',''))}
      if(t===models)manual.value=''
      if(t===manual)models.value=''
      const proof=proofFor(settings())
      if(proof&&confirm.checked)showVerified(proof)
      state()
    }
    more.dataset.task='more'
    for(const el of dialog.querySelectorAll('[data-task]'))el.onclick=async()=>{
      const action=el.dataset.task
      const p=settings()
      const ctrl=request=new AbortController()
      checking=action!=='save'
      showSteps('',-1)
      out.textContent=checking?'Connecting…':'Saving profile…';state()
      const started=Date.now()
      let stageStarted=started
      const tick=()=>{
        const now=Date.now()
        elapsed.textContent=Math.floor((now-started)/1000)+'s elapsed'
        if(activeStage>=0&&now-stageStarted>=15000){
          out.textContent='Step '+(activeStage+1)+' of 3 · '+stages[activeStage]+'. Keep this window open.'
          stageStarted=Infinity
        }
      }
      if(checking){tick();clock=setInterval(tick,1000)}
      try{
        if(!account&&!temporary){
          const result=await api({task:'prepare',...p,secret:secret.value},ctrl.signal)
          ctrl.signal.throwIfAborted()
          temporary=temporaryRef=result.ref
          secret.value=''
          state()
        }
        const connection=settings()
        const report=message=>{if(!ctrl.signal.aborted)out.textContent=message}
        const stage=(model,index)=>{
          if(ctrl.signal.aborted)return
          stageStarted=Date.now()
          showSteps(model,index)
          report('Step '+(index+1)+' of 3 · '+stages[index]+'…')
        }
        let calls=0,retried=false
        const send=async data=>{
          calls++
          try{return await api(data,ctrl.signal)}
          catch(e){
            const delay=e.diagnostic?.retryAfterSeconds||5
            if(e.code!=='HTTP_503'||!e.diagnostic?.retryableStep||!data.ticket||retried||calls>=6||delay>15)throw e
            retried=true
            for(let seconds=delay;seconds>0;seconds--){
              ctrl.signal.throwIfAborted()
              report(data.provider+' is temporarily unavailable (503). Retrying step '+(activeStage+1)+' in '+seconds+'s…')
              await new Promise(resolve=>setTimeout(resolve,1000))
            }
            ctrl.signal.throwIfAborted()
            stage(data.model,activeStage)
            calls++
            return api(data,ctrl.signal)
          }
        }
        const verifyModel=model=>check({...connection,model},ctrl.signal,index=>stage(model,index),send)
        if(action==='discover'||action==='more'){
          if(action==='discover'){
            verified.clear();queue=[];manual.value=''
            models.replaceChildren(new Option('Checking model…',''))
            report('Loading the provider catalogue…')
            const result=await api({task:'discover',...connection},ctrl.signal)
            ctrl.signal.throwIfAborted()
            const ids=new Set(result.models)
            for(const [id,until] of deferred)if(!ids.has(id)||until<=Date.now())deferred.delete(id)
            queue=[...ids].filter(id=>!deferred.has(id)).sort((a,b)=>Number(b===p.model)-Number(a===p.model))
            if(!ids.size){report('No text generation models found. Check access or enter a model ID in Advanced.');return}
          }else if(!queue.length){
            for(const [id,until] of deferred)if(until<=Date.now()){
              queue.push(id);deferred.delete(id)
            }
          }
          const failures=[]
          let found
          for(let n=0;n<2&&queue.length&&calls<=3;n++){
            const model=queue[0]
            try{
              await verifyModel(model)
              ctrl.signal.throwIfAborted()
              models.add(new Option(model,model))
              queue.shift()
              found=model
              break
            }catch(e){
              ctrl.signal.throwIfAborted()
              if(/Authentication|Missing credential|Session expired|Reconnect|offline/i.test(e.message))throw e
              // Advance on every model-specific failure. Retry a limited model
              // only on a subsequent explicit action, after any provider delay.
              queue.shift()
              const wait=e.diagnostic?.retryAfterSeconds
              if(!/Unsupported model|Unsupported operation/.test(e.message))
                deferred.set(model,Date.now()+(Number.isSafeInteger(wait)&&wait>0?wait*1000:0))
              failures.push(model+' · '+(steps[activeStage]?.textContent||'Connection')+' · '+e.message)
            }
          }
          if(found){
            if(!models.value&&!manual.value)models.value=found
            const count=models.length-1,proof=proofFor(settings())
            const listed=count+' verified model'+(count===1?'':'s')+' listed. '
            if(proof)showVerified(proof,listed)
            else{showSteps('',-1);report(listed+found+' is available.')}
          }else{
            if(activeStage>=0)showSteps($('check-model').textContent,activeStage,true)
            const retry=queue.length?'Check more to try different models.':deferred.size?'Retry checks later or enter an exact ID in Advanced.':'Try an exact ID in Advanced.'
            const wait=deferred.size?Math.ceil((Math.min(...deferred.values())-Date.now())/1000):0
            report((failures.join(' · ')||'Rate limited. Retry after '+wait+'s.')+' '+retry)
          }
        }else if(action==='test-design'){
          const proof=await verifyModel(p.model)
          ctrl.signal.throwIfAborted()
          showVerified(proof)
        }else{
          const proof=proofFor(connection)
          if(!proof)throw Error('Connection check expired. Run Test connection again.')
          verified.delete(cacheKey(connection))
          const result=await api({task:'save',...connection,ticket:proof.ticket},ctrl.signal)
          ctrl.signal.throwIfAborted()
          const store=p.persist?localStorage:sessionStorage
          store.setItem('cedar-profiles-v1',JSON.stringify([...stored(store),{...p,ref:result.ref,tested:true}]))
          secret.value='';activate(result.ref)
          if(profile?.provider&&(rotate||account&&profile.persist===p.persist&&profile.model===p.model))await forget(profile).catch(()=>{})
          show(selectedModel(),false,false,'Active · '+(p.persist?'Private storage':'This session'))
        }
      }catch(e){if(!ctrl.signal.aborted){
        if(activeStage>=0)showSteps($('check-model').textContent,activeStage,true)
        const reason=/Authentication failed|Missing credential/.test(e.message)?e.message+'. Check the API key and provider.':e.message
        out.textContent=(steps[activeStage]?steps[activeStage].textContent+' check failed. ':'')+reason
      }}
      finally{if(ctrl===request){clearInterval(clock);request=null;checking=false;state()}}
    }
  }
  for(const b of document.querySelectorAll('[data-settings]'))b.onclick=()=>show()
  refreshModels()
  async function verify(){
    const p=selectedModel()
    if(!p)return
    let valid=false
    try{
      const v=await api({task:'status',ref:p.ref})
      valid=v.provider===p.provider&&v.model===p.model&&(!p.base||v.base===p.base)
    }catch{}
    if(p.ref!==activeRef())return
    if(valid&&p.persist&&localStorage.getItem('cedar-active')===null){
      localStorage.setItem('cedar-active',p.ref)
      sessionStorage.removeItem('cedar-active')
    }
    if(valid)unavailable.delete(p.ref)
    else{unavailable.add(p.ref);verified.clear();window.dispatchEvent(new Event('cedar-profile'))}
    refreshModels()
  }
  window.addEventListener('storage',e=>{
    if(['cedar-active','cedar-profiles-v1'].includes(e.key)){
      verified.clear();refreshModels();verify();window.dispatchEvent(new Event('cedar-profile'))
    }
  })
  verify()
}
const knownUses=new Set(['House','Residence','Bungalow','Clinic','Hospital','Training','Training Centre','Software House','Workplace','OPD','Diagnostics','Treatment','Wards','Pharmacy','Emergency','Retail','Café'])
const publicUse=a=>knownUses.has(a.type)?a.type:'Other'
const safeFields=(a,i=0)=>Object.fromEntries(Object.entries(effective(a)).filter(([k,v])=>
  keys(a.type,i).includes(k)&&(fieldOptions(a,k)?.includes(v.value)||(/^\d{1,5}$/.test(v.value)||/^(open|closed|yes|no|rental|business|independent|controlled|shared|evening|same household|computer lab|classroom|hot kitchen|takeaway|family privacy|pair programming|focused work)$/i.test(v.value)))).map(([k,v])=>[k,{value:v.value}]))
// Retain counts and task vocabulary only. Raw notes and names stay local.
const vocabulary=/^(?:\d{1,4}|members?|staff|total|people|including|managers?|students?|desks?|meeting|rooms?|offices?|cabins?|chairs?|seats?|workstations?|classrooms?|classes|bedrooms?|bathrooms?|visitors?|patients?|beds?|kitchen|open|closed|separate|entrance|access|private|shared|controlled|controlled|rental|upstairs|family|ground|floor|upper|alag|raasta|rasta|upar|hain|mein|jin|chahiye|nahi|no|without|afrad|log|اور|الگ|راستہ|عملہ|اسٹاف|ڈیسک|مینیجر|کمرے)$/iu
export const diagnostics=[]
export function recordAttempt(d,stage,field){
  if(!d)return
  const safe={...d,stage:stage||d.stage,field:field||d.field}
  diagnostics.push(safe)
  if(diagnostics.length>40)diagnostics.shift()
  return safe
}
export async function modelTask(a,field,p,signal,level=0,floorId='f'+level,revision=0,projectContext,repair){
  if(p.offline)throw Error('AI models → Reconnect')
  const recommendation=field&&projectContext?.recommendation
  const text=recommendation?'':a.text.trim()
  if(!text&&!field)throw Error('Pehle apni zarooriyat likhein, ya Cedar se suggestions lein.')
  const allowed=keys(a.type,level).filter(k=>!a.corrections[k]&&a.policies[k]!=='locked')
  if(field&&!allowed.includes(field))throw Error('Locked field · reset it first.')
  const requested=field?[field]:allowed
  const context={version:1,revision,projectContext,repair,level,floorId,areaId:a.id,use:publicUse(a),facts:safeFields(a,level),requested,
    redactedBrief:(text.match(/[\p{L}\p{N}]+/gu)||[]).filter(w=>vocabulary.test(w)).join(' '),
    definitions:Object.fromEntries(requested.map(k=>[k,definition(k)]))}
  if(recommendation){
    context.mode='recommend'
    const {min,max,choices}=recommendation
    context.definitions[field]=choices?{type:'string',enum:choices}:{type:'integer',minimum:min,maximum:max}
  }
  const reply=await api({task:'fields',context,ref:p.ref},signal).catch(e=>{recordAttempt(e.diagnostic);throw e})
  const {value,diagnostic}=reply
  for(const k of ['version','revision','floorId','areaId','use'])if(value?.[k]!==context[k]){
    recordAttempt(diagnostic,'scope',k)
    throw Error('Stale brief reply · '+k)
  }
  if(!value.fields||typeof value.fields!=='object'||Array.isArray(value.fields))throw Error('Invalid brief fields')
  if(!recommendation&&a.fields.cabins&&!a.fields.managers)delete value.fields.managers
  if(!recommendation&&!a.fields.desks&&a.fields.cabins)delete value.fields.desks
  if(!recommendation&&projectContext?.shared?.offices&&!a.fields.people&&!/\d/.test(a.text))for(const k of ['people','managers','desks','cabins','meetings'])if(!a.fields[k])delete value.fields[k]
  // Validate exactly the fields that will be applied. An echoed suggestion
  // must not override the owner's explicit count during validation either.
  for(const k of requested)if(['explicit','Building · specified'].includes(a.fields[k]?.source))delete value.fields[k]
  let result
  try{result=briefPatch(a,value.fields,level,requested)}
  catch(error){
    recordAttempt(diagnostic,'conflict')
    if(repair||signal?.aborted||floorProblem({areas:[{...a,manual:true}]}))throw error
    return modelTask(a,field,p,signal,level,floorId,revision,projectContext,{
      conflict:error.message,fields:requested.filter(k=>Object.hasOwn(value.fields,k)),
      constraint:'Reconcile with explicit facts and locked counts. Omit unsupported assumptions.'})
  }
  return {...result,repaired:!!repair,reason:value.reason,trace:recordAttempt(diagnostic,result.review.length?'partial':'accepted',result.review.join(',')||undefined)}
}
export function designRequest(plot,b,previous){
  const old=previous?.brief?.buildingKind===b.buildingKind&&previous.brief.uses?.join('|')===b.uses.join('|')?previous:null
  const rules=applicableSources(b)
  const levels=resolvedAreas(b).map((areas,i)=>areas.map((a,j)=>({id:i+'-'+j,use:publicUse(a),facts:safeFields(a,i),locked:Object.keys(a.corrections).filter(k=>keys(a.type,i).includes(k))})))
  const rooms=b.uses.flatMap((_,i)=>programme(b,i).map((r,j)=>({id:i+'-'+j,level:i,role:r.role,open:!!r.open,interior:r.fixtures.map(o=>[o.kind,o.x,o.z,o.w,o.d,o.rotation]),width:r.w,depth:r.d,privacy:r.privacy,fixtures:r.fixtures.reduce((counts,o)=>{counts[o.kind]=(counts[o.kind]||0)+1;return counts},{})})))
  const clinical=b.uses.some(u=>/OPD|Clinic|Consultation/i.test(u))
  const entry=entranceWall(b.target.floors[0],plot.points,plot.entrance)
  const numeric=x=>x!==''&&x!=null&&Number.isFinite(Number(x))?Number(x):null
  const heights=b.uses.map((_,level)=>({level,modelHeightM:3.8,below:level?level-1:null,above:level===b.uses.length-1?'roof':level+1}))
  const equipmentData=(b.machines||[]).map((o,j)=>({id:'machine-'+j,level:numeric(o.floor),count:numeric(o.count),mass:numeric(o.mass),width:numeric(o.w),depth:numeric(o.d)}))
  const ruleContext=old?.ruleAudit?.decisions.filter(o=>o.element&&o.minimum!=null).map(({element,level,minimum,comparison,units,id})=>({element,level,minimum,comparison,units,id}))
  return {version:2,revision:b.revision,peoplePlan:peopleContext(b),buildingTotals:b.buildingPlan?.totals,projectContext:snapshotContext(b,b.levels.length-1),floorIds:b.levels.map((_,i)=>'f'+i),
    openingsByLevel:old?.floors.map(f=>f.openings.map(({id,wall,at,size,type})=>({id,wall,at,size,type}))),
    holes:old?.floors.map((_,i)=>[...(i&&old.core?[old.core]:[]),...old.stacks.filter(o=>['lift','shaft'].includes(o.type))].map(o=>rectPoints(o)))||[],
    machineGeometry:equipmentData,priorChecks:ruleContext,
    openingNeeds:rooms.map(r=>({id:r.id,open:r.open,entranceWidthM:r.open?null:r.role==='diagnostics'?1.8:/residence|house|bungalow/i.test(b.uses[r.level])?1:1.4,private:r.privacy===2})),
    areaByLevel:b.uses.map((_,i)=>rooms.filter(r=>r.level===i).reduce((n,r)=>n+r.width*r.depth,0)),heights,interiorFormat:'kind,x,z,width,depth,rotation local metres / degrees',
    access:old?old.floors.map(f=>f.openings.filter(o=>o.entrance).map(({wall,at,size})=>({wall,at,size}))):null,
    nominalDoor:entry?{centre:along(...pairs(b.target.floors[0])[entry.index],entry.at),width:1.8}:null,
    setbacks:plot.edges.map((_,i)=>numeric(b.technical['Side '+(i+1)+' Setback (m)'])??(b.setbackKnown?b.setback:null)),
    loadRates:Object.fromEntries(['Imposed kN/m²','Finishes kN/m²','Slab kN/m²','Fixed services kN/m²','Wall kN/m','Roof kN/m²'].map(k=>[k,numeric(b.technical[k])])),
    questions:['Confirm local scope and exemptions','Verify structural and service reservations',...(!b.setbackKnown?['Setback unknown']:[])],
    checks:old?.ruleAudit?.decisions.map(({id,element,status,level})=>({id,element,status,level})),
    conflicts:old?.floors.map(f=>[...(f.doorIssues||[]),...(f.accessIssues||[])].map(({id,other})=>({id,other}))),units:'m',coordinateFrame:'x east, z south, north clockwise from plan top',north:plot.north,
    sitePolygon:plot.points,edgeEnvironments:frontages(plot).map(r=>({use:['Road','Lane','Park','Open Ground','Neighbouring building','Unspecified'].includes(r.e.context)?r.e.context:'Other',s0:r.s0,s1:r.s1,width:numeric(r.e.width)})),entrance:plot.entrance,
    legalEnvelope:null,enteredEnvelope:b.setbackKnown?b.target.buildable:null,floorBoundaries:b.target.floors,levels,rooms,
    options:clinical?['clinicalArrival','clinicalSpine']:['arrival','neighbourhood'],
    ruleIds:rules.filter(r=>r.applicable).map(r=>r.id),unresolvedRules:rules.filter(r=>!r.applicable).map(r=>r.id),
    applicableRules:rules.filter(r=>r.applicable).map(r=>({id:r.id,clause:r.clause,status:'Reference only. No numerical checks or approvals.'})),
    futureFloors:numeric(b.technical['Future floors']),budget:numeric(b.technical['Total budget']),hvac:['Split cooling','Mixed','Ducted','Natural ventilation'].includes(b.technical.HVAC)?b.technical.HVAC:null,
    currency:['PKR','USD'].includes(b.technical.Currency)?b.technical.Currency:null,
    roof:['Maintenance','Terrace','Solar','Water tank','Occupied roof'].includes(b.technical['Roof use'])?b.technical['Roof use']:null,
    equipment:b.loads.map(({level,count,mass,w,d,x,z},i)=>({id:'load-'+i,level:/^(Ground floor|Level \d+|Roof)$/.test(level)?level:null,count:numeric(count),mass:numeric(mass),w:numeric(w),d:numeric(d),x:numeric(x),z:numeric(z)})),
    frame:old?.analysis?.frame?{status:old.analysis.frame.status,drift:old.analysis.frame.drift,balance:old.analysis.frame.balance}:null,
    engineering:old?.analysis?.levels.map((l,i)=>({level:i,revision:old.analysis.revision,supportCount:l.lines.length,knownUnfactoredKN:l.knownKN,
      scope:'Previous concept only. Recheck all loads and geometry. Capacity unknown.',unresolvedChecks:l.issues.length,
      services:old.floors[i].climate?.zones.map(z=>({id:z.id,independent:z.control.startsWith('Independent'),specialist:z.specialist,sized:!z.balance.missing}))})),
    existing:old?.floors.map((f,i)=>({level:i,columns:f.supports?.map(({column,x,z})=>({column,x,z})),services:f.hvac?.ceilingCheck?.issues.length,
      locked:[...f.items,...f.openings].filter(o=>f.manualEdits?.items?.[o.id]||f.manualEdits?.openings?.[o.id]).map(({id,x,z,w,d,wall,at,size})=>({id,x,z,w,d,wall,at,size}))})),
    keepClear:[old?.core,...(old?.stacks||[])].filter(Boolean).map(({id,x,z,w,d})=>({id,x,z,w,d})),
    previousValidationFailures:old?.issues?.map(o=>({floor:o.floor,kind:'geometry or fit'}))||[]}
}
const narrative='adjacency circulation openings furniture facade services support tradeoffs assumptions questions'.split(' ')
export function validateProposal(p,c){
  if(!p||Object.keys(p).some(k=>!['version','revision','units','optionId','zones','ruleIds',...narrative].includes(k)))throw Error('Unexpected proposal field')
  for(const k of narrative)if(typeof p[k]!=='string'||!p[k].trim()||p[k].length>1200)throw Error('Invalid '+k)
  if(p.version!==1||p.units!=='m'||p.revision!==c.revision||!c.options.includes(p.optionId))throw Error('Invalid revision, option or units')
  if(!Array.isArray(p.ruleIds)||new Set(p.ruleIds).size!==p.ruleIds.length||p.ruleIds.some(k=>!c.ruleIds.includes(k)))throw Error('Unknown rule ID')
  const remaining=new Map(c.rooms.map(o=>[o.id,o])),placed=[]
  if(!Array.isArray(p.zones)||p.zones.length>remaining.size)throw Error('Invalid zone count')
  for(const z of p.zones){
    const r=remaining.get(z.id)
    if(!r||Object.keys(z).length!==2||!Array.isArray(z.polygon)||z.polygon.length>64||z.polygon.some(pt=>!Array.isArray(pt)||pt.length!==2||!pt.every(Number.isFinite))||boundaryError(z.polygon)||!encloses(c.floorBoundaries[r.level],z.polygon))throw Error('Unknown, duplicate or outside zone')
    const rect=bounds(z.polygon)
    if(Math.abs(rect.w-r.width)>.01||Math.abs(rect.d-r.depth)>.01||!encloses(z.polygon,rectPoints(rect)))throw Error('Room dimensions disagree for '+r.id)
    if(placed.some(other=>other.level===r.level&&overlaps(other,rect))||c.keepClear.some(o=>overlaps(o,rect)))throw Error('Zone overlaps room or core at '+r.id)
    remaining.delete(z.id);placed.push({...rect,level:r.level})
  }
  if(c.rooms.some(r=>!placed.some(o=>o.level===r.level)))throw Error('Missing level geometry')
  return p
}
export function validateLayouts(value,c){
  if(!value||Object.keys(value).some(k=>!['options','version','units','revision'].includes(k))||value.version!==2||value.revision!==c.revision||value.units!=='m'||!Array.isArray(value.options)||value.options.length!==c.options.length)throw Error('Invalid alternatives or revision')
  const cardinal=['North','South','East','West'],ids=new Set(c.options)
  const proposals=value.options.map(o=>{
    if(!o||Object.keys(o).some(k=>!['optionId','reason','zones','routes'].includes(k))||!Array.isArray(o.zones)||!ids.delete(o.optionId)||typeof o.reason!=='string'||o.reason.length>500||!o.reason.trim())throw Error('Unknown option or rationale')
    const rooms=new Map(c.rooms.map(r=>[r.id,r])),seen=new Set(),placed=[]
    if(rooms.size!==c.rooms.length||c.rooms.some(r=>!r.id.startsWith(r.level+'-')))throw Error('Invalid room scope')
    const zones=o.zones.map(z=>{
      const r=rooms.get(z.id)
      if(!r||Object.keys(z).some(k=>!['id','x','z','arrangement','near','wet','door','window'].includes(k))||seen.has(z.id)||![z.x,z.z].every(Number.isFinite))throw Error('Invalid or duplicate room ID')
      const box={x:z.x,z:z.z,w:r.width,d:r.depth},polygon=rectPoints(box)
      const conflict=message=>Object.assign(Error(message),{conflictingOption:o.optionId,entity:r.id,level:r.level})
      if(!encloses(c.floorBoundaries[r.level],polygon))throw conflict(z.id+' outside floor '+r.level)
      if((c.holes?.[r.level]||[]).some(h=>overlaps(box,bounds(h))))throw conflict(z.id+' overlaps a floor opening')
      const other=placed.find(p=>p.level===r.level&&overlaps(box,p))||c.keepClear.find(p=>overlaps(box,p))
      if(other)throw conflict(z.id+' overlaps '+other.id+' at '+z.x+','+z.z)
      if(!['original','mirror-x','mirror-z'].includes(z.arrangement))throw Error(z.id+' invalid arrangement')
      if(c.compactReply&&Object.keys(z).some(k=>!['id','x','z','arrangement'].includes(k)))throw Error(z.id+' unexpected compact field')
      if(!c.compactReply&&(!Array.isArray(z.door)||z.door.length!==3||!cardinal.includes(z.door[0])||!['Left','Right'].includes(z.door[1])||!['In','Reverse'].includes(z.door[2])||![...cardinal,'None'].includes(z.window)||typeof z.wet!=='boolean'||!Array.isArray(z.near)||z.near.some(id=>id===z.id||rooms.get(id)?.level!==r.level)))throw Error(z.id+' invalid adjacency, door or furnishing intent')
      seen.add(z.id);placed.push({...box,id:z.id,level:r.level})
      return {...z,polygon}
    })
    if(seen.size!==rooms.size)throw Error('Missing zones '+c.rooms.filter(r=>!seen.has(r.id)).map(r=>r.id))
    const levels=new Set(c.rooms.map(r=>r.level))
    if(c.compactReply){
      if(o.routes!==undefined&&(!Array.isArray(o.routes)||o.routes.length))throw Error('Unexpected compact routes')
      return {optionId:o.optionId,reason:o.reason,zones,routes:[]}
    }
    if(!Array.isArray(o.routes))throw Error('Missing level routes')
    for(const run of o.routes){
      if(!Number.isInteger(run.level)||!levels.delete(run.level)||Object.keys(run).sort().join()!=='area,level,lifts,services,stairs,supports,walk')throw Error('Invalid level or route keys')
      const area=c.rooms.filter(r=>r.level===run.level).reduce((s,r)=>s+r.width*r.depth,0)
      if(!Number.isFinite(run.area)||Math.abs(area-run.area)>.05)throw Error('Level '+run.level+' area must equal '+area.toFixed(4))
      for(const key of ['walk','services','stairs','lifts','supports']){
        const poly=c.floorBoundaries[run.level],pts=run[key]
        if(!Array.isArray(pts)||pts.length>128||pts.some(p=>!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)||!contains(poly,p))||
          ['walk','services'].includes(key)&&(pts.length<2||pts.slice(1).some((p,j)=>!encloses(poly,[pts[j],p]))))throw Error('Invalid '+key+' on '+run.level)
      }
    }
    if(levels.size)throw Error('Missing level routes')
    return {optionId:o.optionId,reason:o.reason,zones,routes:o.routes}
  })
  const signature=p=>JSON.stringify(p.zones.map(z=>[z.id,z.x,z.z,z.arrangement]).sort())
  if(signature(proposals[0])===signature(proposals[1]))throw Error('Duplicate options. Vary positions.')
  return {version:2,revision:c.revision,units:'m',...proposals[0],options:proposals}
}

// Use the same constraints for the connection test and the project. Preserve
// valid alternatives and record every change made to a conflicting option.
export function coordinateLayouts(v,c,recovered){
  recovered.push(...recoverMissing(v,c))
  const coordinated=new Set()
  while(true){
    try{return validateLayouts(v,c)}
    catch(error){
      const id=error.conflictingOption
      if(!id||!c.compactReply||!c.fitSeeds||coordinated.has(id))throw error
      const opt=v.options.find(o=>o.optionId===id)
      const seed=c.fitSeeds.find(s=>s.optionId===opt.optionId)
      if(!seed)throw error
      // Keep unaffected model positions where a single relocation is enough.
      const key=id+'/'+error.entity
      const single=!coordinated.has(key)&&seed.zones.some(z=>z.id===error.entity)
      for(const z of opt.zones){
        if(single&&z.id!==error.entity)continue
        const found=seed.zones.find(o=>o.id===z.id)
        if(!found||![z.x,z.z].every(Number.isFinite))throw error
        if(z.x!==found.x||z.z!==found.z){
          recovered.push({option:opt.optionId,id:z.id,reason:'Coordinated fit'})
          z.x=found.x;z.z=found.z
        }
      }
      coordinated.add(single?key:id)
    }
  }
}

// All proposals are validated as a whole. A malformed reply can be repaired
// once across the entire operation, including any floor slices.
export async function designProposal(context,profile,signal,job={retries:1,attempts:[]}){
  if(profile.offline)throw Error('AI models → Reconnect')
  async function propose(c){
    let repair=c.repair||''
    while(true){
      let result
      try{
        signal?.throwIfAborted()
        result=await api({task:'design',ref:profile.ref,context:{...c,repair}},signal)
        signal?.throwIfAborted()
        const v=result.value
        const recovered=[...(result.diagnostic?.recovered||[])]
        const proposal=v?.version===2?coordinateLayouts(v,c,recovered):!profile.tested?validateProposal(v,c):null
        if(!proposal)throw Error('Expected complete version 2 layout')
        const d=recordAttempt(result.diagnostic)
        if(d)job.attempts.push(d)
        return {proposal,trace:{provider:result.provider,model:result.model,revision:c.revision,requestVersion:c.version,
          recovered,repairs:job.repairs,attempts:job.attempts,attempt:job.attempts.length||1,zones:proposal.zones.map(z=>z.id)}}
      }catch(e){
        const d=recordAttempt(e.diagnostic||result?.diagnostic,result?'geometry':null,result?('$.options.zones.'+(e.message.match(/\b\d+-\d+\b/)?.[0]||'placement')):null)
        if(d)job.attempts.push(d)
        if(!signal?.aborted&&job.retries&&['OFFLINE','HTTP_503'].includes(e.code)){
          job.retries--
          await busyDelay(e,signal,job.onBusy)
          continue
        }
        if(signal?.aborted||!job.retries||!result&&!['NO_TEXT','ROOT','SCHEMA','MALFORMED'].includes(e.code))throw e
        job.retries--
        const message=e.message||'Invalid layout'
        const ids=[...new Set(message.match(/\b\d+-\d+\b/g)||[])].filter(id=>c.rooms.some(o=>o.id===id))
        const issue=/outside floor/.test(message)?'outside floor':/overlap/.test(message)?'overlap':
          /Missing (geometry|zones)/i.test(message)?'missing room':/Duplicate options/.test(message)?'duplicate options':'invalid response'
        const problems=ids.map(id=>({id,level:c.rooms.find(r=>r.id===id).level,issue}))
        const attempt=result?.value?.options?.find?.(o=>o?.optionId===e.conflictingOption)
        repair=problems.length?repairContext(c,problems,attempt):message.slice(0,180)
        ;(job.repairs??=[]).push({issue,ids})
        job.onRepair?.(issue,ids)
        c=compactContext(c)
      }
    }
  }
  if(profile.provider==='Gemini'&&profile.tested){
    context={...context,compactReply:true}
    if(profile.budget&&new TextEncoder().encode(JSON.stringify(context)).length+900>profile.budget)context=compactContext(context)
  }
  try{return await propose(context)}
  catch(e){
    if(!/context too long/i.test(e.message)&&e.code!=='TRUNCATED')throw e
    if(context.levels.length<2){
      if(e.code!=='TRUNCATED'||!job.retries)throw e
      job.retries--
      return propose({...context,compactReply:true})
    }
    if(e.code==='TRUNCATED')job.retries=0
  }
  const {rooms,...common}=compactContext(context)
  const summary=common.levels.map((_,i)=>rooms.filter(r=>r.level===i).map(r=>[r.id,r.role,r.width,r.depth]))
  const proposals=[]
  for(const [level] of common.levels.entries()){
    const local=rooms.filter(r=>r.level===level)
    if(!local.length)continue
    const fitSeeds=common.fitSeeds?.map(s=>({...s,zones:s.zones.filter(z=>local.some(r=>r.id===z.id))}))
    proposals.push(await propose({...common,fitSeeds,compactReply:!!profile.tested,stage:'Floor detail · shared fixed cores and entrance',level,summary,rooms:local}))
  }
  if(profile.tested){
    const options=common.options.map(optionId=>{
      const slices=proposals.map(p=>p.proposal.options.find(o=>o.optionId===optionId))
      return {...slices[0],zones:slices.flatMap(o=>o.zones.map(({id,x,z,arrangement})=>({id,x,z,arrangement}))),routes:[]}
    })
    const proposal=validateLayouts({version:2,revision:context.revision,units:'m',options},{...context,compactReply:true})
    return {proposal,trace:{...proposals[0].trace,perFloor:proposals.map(o=>o.trace),recovered:proposals.flatMap(o=>o.trace.recovered||[]),coordination:'Shared core, floor validation and local routing'}}
  }
  const zones=proposals.flatMap(p=>p.proposal.zones)
  const final=await propose({...common,stage:'Coordinate floors',floorProposals:zones,rooms:rooms.map(({interior,...r})=>r)})
  final.trace.perFloor=proposals.map(o=>o.trace)
  return final
}

// Bounded re-request. Keep the full manifest and constraints since validation
// is atomic, and leave local fixture coordinates and prior reports at home.
export function compactContext(c){
  const {openingNeeds,openingsByLevel,checks,existing,engineering,priorChecks,interiorFormat,...rest}=c
  return {...rest,locked:existing?.map(e=>e.locked)??rest.locked,rooms:c.rooms.map(({interior,...room})=>room)}
}
