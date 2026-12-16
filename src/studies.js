import {esc,$,svgPoint} from './ui.js'
import {floorAreas,bounds,distance} from './geometry.js'
import {review,geometryKey,rooms,chairFix,privacy,verifyChange,meetingChange,editIntent} from './study-checks.js'
import {agents,dayRoute,sunStudy,indoor} from './study-environment.js'
import {quantities,price,tiers,measures,scenarioResult,scenarioRequest,compactPlan} from './study-options.js'
import {planningRules} from './pakistan.js'
import {assistant,selectedModel} from './models.js'
import {sheet,portfolio,recordWalk,captureViews} from './portfolio.js'
import {planView} from './plan.js'
import './studies.css'

const titles=['AI Design Review','Selective edit','Simulate a Day','Privacy / Guest View','Sunlight & temperature','Future expansion','PKR budget','Architecture portfolio']
const btn=(action,name)=>`<button type="button" data-study="${action}">${name}</button>`
const input=(name,label,value,type='number')=>`<label>${esc(label)}<input name="${name}" type="${type}" ${type==='number'?'step="any"':''} value="${esc(value??'')}"></label>`
const num=n=>n==null?'Unknown':Number(n.toFixed(2)).toLocaleString('en-PK')
const poly=(pts,color='#e27929')=>`<polyline points="${pts.map(p=>p.slice(0,2).join(',')).join(' ')}" fill="none" stroke="${color}" stroke-width=".16"/>`
const rect=r=>`<rect x="${r.x}" y="${r.z}" width="${r.w}" height="${r.d}" fill="#df943a44" stroke="#b95c11" stroke-width=".16"/>`
const read=form=>Object.fromEntries([...form.elements].filter(o=>o.name).map(o=>[o.name,o.type==='number'?Number.isFinite(o.valueAsNumber)?o.valueAsNumber:null:o.value]))
const options=(arr,v)=>arr.map(([k,t])=>`<option value="${esc(k)}" ${String(k)===String(v)?'selected':''}>${esc(t)}</option>`).join('')
function compare(m,i,layout,highlight=[]){
  const v=planView(m)
  return '<div class="comparison"><strong>Current</strong>'+sheet(m,i,v)+'<strong>Study · same scale</strong>'+sheet(layout,i,v,highlight)+'</div>'
}
function scenario(req,signal){
  return new Promise((ok,fail)=>{
    signal.throwIfAborted()
    const worker=new Worker(new URL('./layout-worker.js',import.meta.url),{type:'module'})
    const stop=()=>{worker.terminate();signal.removeEventListener('abort',abort)}
    function abort(){stop();fail(Error('Cancelled'))}
    worker.onmessage=({data})=>{stop();data.error?fail(Error(data.error)):ok(data.project)}
    worker.onerror=()=>{stop();fail(Error('Cannot compute this scenario.'))}
    signal.addEventListener('abort',abort)
    worker.postMessage(req)
  })
}
export function initStudies(app){
  const dock=$('studies'),toggle=$('open-studies')
  let tab=0,base,editRevision=0,frame,ctrl,proposal,region,findings,video,sunlight=false,working=false
  const find=s=>dock.querySelector(s)
  const out=()=>find('.study-output')
  const note=msg=>{if(find('[role=status]'))find('[role=status]').textContent=msg}
  function stop(){
    ctrl?.abort();cancelAnimationFrame(frame)
    app.state().world?.crowd([])
    if(sunlight)app.state().world?.sunlight(null)
    sunlight=false;working=false;proposal=region=null
  }
  function close(){
    stop();dock.hidden=true;toggle.setAttribute('aria-expanded','false')
    dock.replaceChildren()
  }
  const key=()=>{const {i,revision}=app.state();return [revision,i].join('/')}
  function update(){
    if(dock.hidden)return
    if(toggle.hidden)return close()
    if(base!==key())show()
  }
  function show(){
    stop();ctrl=new AbortController()
    base=key();dock.hidden=false;toggle.setAttribute('aria-expanded','true')
    const {m,i,selection}=app.state(),f=m.floors[i],data=m.studies||{},day=data.day||{},sun=data.sun||{},rates=data.rates||{}
    const body=[
      ()=>btn('review','Recheck design')+'<p>Measured on this floor. AI explanations use the finding type and anonymous measurements only.</p>',
      ()=>`<label>Allowed space<select name="room">${options([['','Draw a region below'],...rooms(f).map(r=>[r.id,r.name])],selection)}</select></label>
        <div class="scope-map">${sheet(m,i)}</div><small>Drag on the plan to set a clear area. Existing walls and locked items stay fixed.</small>
        <label>Change<textarea name="instruction" rows="3" placeholder="Yahan meeting room add karo, meri 24 seats kam na hon."></textarea></label>${btn('preview','Preview edit')} ${btn('cancel','Cancel')}`,
      ()=>`<div class="study-grid"><label>Time<select name="hour">${options([[9,'09:00 Arrival'],[13,'13:00 Lunch'],[18,'18:00 Close'],[21,'21:00 Café']],day.hour)}</select></label>
        ${input('people','People',day.people??8)}${input('officeClose','Office closes',day.officeClose??18)}${input('publicClose','Public closes',day.publicClose??23)}</div>
        <label>Destination<select name="destination">${options([['','By time of day'],...rooms(f).map(o=>[o.id,o.name])],day.destination)}</select></label>
        <label>Door closed at selected time<select name="door">${options([['','Use opening hours'],...m.floors.slice(0,i+1).flatMap(l=>l.openings.filter(o=>o.type==='door').map(o=>[o.id,l.name+' · '+o.name]))],day.door)}</select></label>
        <p>Owner assumptions · 1.15 m/s, 0.95 m spacing, one group. Switch between 2D and 3D to follow the route.</p>${btn('day','Run simulation')} ${btn('cancel','Stop')}`,
      ()=>'<details><summary>Known neighbouring viewpoint</summary><p>Optional surveyed eye point outside the site, same storey. Coordinates in plan metres.</p><div class="study-grid">'+input('viewX','X',data.guest?.viewX)+input('viewZ','Z',data.guest?.viewZ)+'</div>'+input('survey','Measurement source',data.guest?.survey,'text')+'</details>'+btn('privacy','Check sightlines')+' '+btn('screen','Compare screen')+'<p>1.6 m eye level · open doors and clear glass. Opaque walls and tall furniture block the view.</p>',
      ()=>`${btn('sample','Karachi example')}<div class="study-grid">${[['lat','Latitude'],['lon','Longitude'],['utc','UTC offset · h'],['north','North clockwise · °'],['date','Date','date'],['hour','Local hour']].map(([k,label,t])=>input(k,label,sun[k]??(k==='north'?m.plot.north:null),t)).join('')}</div>
        <details><summary>Thermal inputs</summary><div class="study-grid">${[['outdoor','Weather °C'],['ua','Envelope UA W/K'],['airflow','Ventilation W/K'],['occupants','People'],['watts','Heat W/person'],['gains','Other gains W'],['source','Input source','text']].map(([k,label,t])=>input(k,label,sun[k],t)).join('')}</div></details>${btn('sun','Calculate & show shadows')}`,
      ()=>`<p>One desk per person on this floor. Both alternatives are saved separately from the current design.</p>${btn('expand','Compare 20 and 50 staff')} ${btn('cancel','Cancel')}`,
      ()=>`<p>Net wall length, modelled glazing, slabs and furniture. Excludes foundations, MEP, taxes and labour outside rates.</p>
        ${input('source','Rate source or quotation',rates.source,'text')}<div class="study-grid">${input('date','Rate date',rates.date,'date')}${input('budget','Owner budget · PKR',rates.budget??(m.brief.technical?.Currency==='PKR'?m.brief.technical['Total budget']:null))}</div>
        ${tiers.map((tier,j)=>'<details '+(!j?'open':'')+'><summary>'+tier+'</summary><div class="study-grid">'+Object.entries(measures).map(([k,u])=>input(tier+k,k+' · PKR/'+u,rates[tier+k])).join('')+'</div></details>').join('')}
        ${btn('rates','Save rates')}`,
      ()=>`<p>Save today's plan before editing, or choose a saved expansion as baseline. Only furnished drawings, measured summaries and 3D captures are printed.</p>
        ${btn('baseline','Save current baseline')}<label>Compare with<select name="baseline">${options([...(data.baseline?[['base','Saved · '+data.baseline.key]]:[]),...(data.scenarios||[]).flatMap((o,j)=>o.layout?[[j,o.count+' staff study']]:[])])}</select></label>
        ${btn('video','Export walkthrough')} ${btn('print','Preview portfolio')}`
    ][tab]()
    dock.innerHTML=`<div class="study-heading"><strong>Design studies</strong>${btn('close','Close')}</div><select aria-label="Study" id="study-type">${options(titles.map((s,j)=>[j,s]),tab)}</select><p class="study-tag">${esc(f.name)} · Concept only · ${geometryKey(m)}</p><form>${body}</form><p role="status"></p><div class="study-output"></div>`
    find('form').onsubmit=e=>e.preventDefault()
    find('#study-type').onchange=e=>{tab=+e.target.value;show()}
    dock.scrollTop=0
    if(tab===2||tab===3||tab===4||tab===7)find('form').oninput=()=>{
      cancelAnimationFrame(frame);app.state().world?.crowd([])
      if(sunlight){app.state().world?.sunlight(null);sunlight=false}
      out().replaceChildren();note('')
    }
    if(tab===0)report()
    if(tab===1)drawScope()
    if(tab===3)guest(false)
    if(tab===5)expanded()
    if(tab===6){
      const q=quantities(m)
      const refresh=()=>{
        const v=read(find('form'))
        out().innerHTML='<p>'+Object.keys(q).map(k=>num(q[k])+' '+measures[k]+' '+k).join(' · ')+'</p>'+price(q,v,v.budget).map(t=>`<section><b>${t.tier} · PKR ${num(t.subtotal)}</b><p>${t.missing.length?'Partial · missing dated rates for '+t.missing.join(', '):t.remaining==null?'No owner budget':(t.remaining<0?'Over by ':'Remaining ')+num(Math.abs(t.remaining))}</p></section>`).join('')
      }
      find('form').oninput=refresh;refresh()
    }
  }
  function drawScope(){
    const svg=find('.scope-map svg')
    let start
    svg.onpointerdown=e=>{editRevision++;start=svgPoint(svg,e);region=null;svg.setPointerCapture(e.pointerId);find('[name=room]').value='';proposal=null;out().replaceChildren()}
    svg.onpointermove=e=>{
      if(!start)return
      region=bounds([start,svgPoint(svg,e)])
      svg.querySelector('[data-box]')?.remove()
      svg.insertAdjacentHTML('beforeend','<g data-box>'+rect(region)+'</g>')
      note(num(region.w)+' × '+num(region.d)+' m')
    }
    svg.onpointerup=svg.onpointercancel=()=>{start=null}
    find('form').oninput=()=>{editRevision++;proposal=null;out().replaceChildren()}
  }
  function report(){
    const {m,i}=app.state()
    findings=review(m,i)
    out().innerHTML=`<h3>${findings.length} observations</h3>`+findings.map((o,n)=>`<section><b>${o.kind} · ${esc(o.id)}</b><p>${esc(o.reason)}</p>${btn('find-'+n,'Show on Plan')} ${o.fix?btn('fix-'+n,'Suggest Fix'):''} ${selectedModel()?btn('explain-'+n,'Explain with AI'):''}<div data-explain="${n}"></div></section>`).join('')
  }
  function guest(screen){
    const {m,i}=app.state(),survey=read(find('form'))
    const g=privacy(m,i,screen,survey.survey?.trim()?[survey.viewX,survey.viewZ]:null)
    const overlay=g.rays.slice(0,50).map(r=>poly([r.a,r.b],g.visible.includes(r)?'#c85637':'#438275')).join('')+(g.divider?poly([g.divider.p,g.divider.q],'#182e42'):'')
    out().innerHTML=sheet(m,i).replace('</svg>',overlay+'</svg>')+'<p>'+(g.assessed?g.rays.length+' sampled sightlines · '+g.visible.length+' visible':'Unassessed · no private target or origin')+'</p><p>'+(g.route?'Guest route sampled':'Guest route unknown')+(i?g.tenant?' · Separate tenant route found':' · Separate tenant route unverified':'')+'</p><small>'+(g.outside?'Surveyed eye point included. ':'Neighbour eye positions unknown. ')+'Screen is a visual study only. Verify access before placing it.</small>'
  }
  function expanded(){
    const {m}=app.state()
    out().innerHTML=(m.studies?.scenarios||[]).map((s,j)=>`<section><b>${s.count} staff · ${s.base===geometryKey(m)?'Saved':'Outdated'}</b><p>${esc(s.issues[0]||'No unmet desks detected')}</p>${s.layout?Object.keys(s.before).map(k=>k+' '+num(s.before[k])+' → '+num(s.after[k])).join('<br>')+btn('study-'+j,'Open comparison'):''}</section>`).join('')+'<div id="saved-comparison"></div>'
  }
  function runDay(v){
    const {m,i}=app.state()
    v.hour=+v.hour
    if(!Number.isInteger(v.people)||v.people<1||v.people>100||[v.officeClose,v.publicClose].some(t=>!Number.isFinite(t)||t<0||t>24))throw Error('Enter 1–100 people and hours from 0 to 24.')
    app.record({day:{...v,source:'Owner simulation assumption'}})
    cancelAnimationFrame(frame);app.state().world?.crowd([])
    const path=dayRoute(m,i,{...v,closed:v.door?[v.door]:[]})
    if(path.reason){out().textContent=v.people+' waiting · '+path.reason;return}
    out().innerHTML='<p>'+esc(path.target.name)+' · '+num(path.length)+' m</p><span id="queue"></span>'+sheet(m,i).replace('</svg>',poly(path.points.filter(p=>Math.round(p[2])===i))+'<g id="agents"></g></svg>')
    const start=performance.now()
    function tick(now){
      const elapsed=(now-start)/1000,points=agents(path,elapsed)
      const dots=points.filter(p=>Math.round(p[2])===i).map(([x,z])=>`<circle cx="${x}" cy="${z}" r=".32" fill="#056c65" stroke="white" stroke-width=".07"/>`).join('')
      if(!find('#agents'))return
      find('#agents').innerHTML=dots
      find('#queue').textContent=Math.max(0,v.people-1-Math.floor(elapsed*1.15/.95))+' waiting · single-file route'
      app.state().world?.crowd(points)
      if(elapsed*1.15<path.length+v.people*.95)frame=requestAnimationFrame(tick)
    }
    frame=requestAnimationFrame(tick)
  }
  window.addEventListener('cedar-profile',()=>{if(!dock.hidden)show()})
  toggle.onclick=()=>dock.hidden?show():close()
  dock.onclick=async e=>{
    const action=e.target.closest('[data-study]')?.dataset.study
    if(!action)return
    if(action==='close')return close()
    if(action==='cancel')return show()
    if(working)return
    const {m,i,revision}=app.state(),v=read(find('form')),signal=ctrl.signal
    const [cmd,n]=action.split('-'),o=findings?.[n]
    const check=()=>{signal.throwIfAborted();if(revision!==app.state().revision||i!==app.state().i)throw Error('Plan changed · run again')}
    try{
      working=true;note('')
      if(cmd==='review')return report()
      if(cmd==='find'){
        await app.view('plan')
        app.focus(o.id)
        if(o.id===m.floors[i].id&&o.kind==='Unused'){
          const area=floorAreas(m,i,true)
          const d=(area.largestRegion||[]).map(r=>'M'+r.map(p=>p.join(',')).join('L')+'Z').join('')
          $('drawing').insertAdjacentHTML('beforeend','<path pointer-events="none" d="'+d+'" fill="#db913044" fill-rule="evenodd" stroke="#b06e25" stroke-width=".1"/>')
        }
        return
      }
      if(cmd==='fix'){
        if(o.fix==='screen'){tab=3;show();guest(true);return}
        if(o.fix==='reserve'){tab=1;show();note('Draw a clear part of the unused area to test a meeting room.');return}
        const next=chairFix(m,i,o.id)
        if(!next)throw Error('No clear unlocked chair position found. Review room layout.')
        proposal={next,base:geometryKey(m)}
        find('[data-explain="'+n+'"]').innerHTML=compare(m,i,next,[o.id])+btn('apply','Apply move')+btn('cancel','Cancel')
      }
      if(cmd==='explain'){
        const reply=await assistant('explain',{regulations:planningRules(m.brief||{}),category:o.kind,measurements:o.reason.match(/\b\d+(\.\d+)? (m²|m)\b/g)||[],level:i},signal)
        check();find('[data-explain="'+n+'"]').textContent=reply.value.explanation
      }
      if(cmd==='preview'){
        if(!v.instruction.trim())throw Error('Describe the requested change.')
        const requestRevision=editRevision
        const intent=editIntent(v.instruction)
        if(selectedModel()){
          const request=(v.instruction.match(/meeting|room|seats?|desks?|add|yahan|karo|kam|na|hon|chairs?|\d+/gi)||[]).slice(0,40)
          const result=await assistant('edit',{request,regulations:planningRules(m.brief||{}),scope:v.room?'room':'region'},signal)
          check()
          if(requestRevision!==editRevision||read(find('form')).instruction!==v.instruction)throw Error('Instruction changed · retry.')
          intent.action=result.value.action;intent.minSeats=Math.max(intent.minSeats,result.value.minSeats)
        }
        proposal=meetingChange(m,i,v.room||region,intent)
        proposal.next.studies={...m.studies,edit:{source:selectedModel()?'Provider intent + local geometry':'Local intent and geometry',floor:i,minSeats:intent.minSeats,room:proposal.room.id}}
        const {next,room,door,routes,before,after}=proposal
        out().innerHTML=`<p>${selectedModel()?'AI intent + local fit':'Local fit'} · ${before} → ${after} seats · new ${door.size} m door · ${routes.length} routes checked.</p>`+
          sheet(m,i).replace('</svg>',rect(room)+routes.map(r=>poly(r.points)).join('')+'</svg>')+compare(m,i,next,[room.id])+btn('apply','Apply')+' '+btn('cancel','Cancel')
      }
        if(cmd==='preview')out().scrollIntoView({block:'nearest'})
      if(cmd==='apply'){
        if(!proposal||proposal.base!==geometryKey(m))throw Error('Stale preview · run again.')
        verifyChange(m,proposal.next,i)
        if(!app.apply(proposal.next))throw Error('Could not apply · check locks and other floors.')
        note('Saved · use Undo to revert.')
      }
      if(cmd==='day')runDay(v)
      if(cmd==='privacy'||cmd==='screen'){app.record({guest:v});guest(cmd==='screen')}
      if(cmd==='sample'){
        for(const [k,value] of Object.entries({lat:24.86,lon:67.01,utc:5,date:'2026-06-21',hour:9}))find('[name="'+k+'"]').value=value
        note('Example coordinates and local time only. Enter measured weather for temperature.')
      }
      if(cmd==='sun'){
        const result=sunStudy(m,i,v)
        if(!result)throw Error('Enter location, north, date, UTC offset and hour.')
        app.record({sun:{...v,method:'NOAA approximation · owner inputs'}})
        const t=indoor(v)
        await app.view('orbit');check()
        app.state().world?.sunlight(result.sun);sunlight=true
        out().innerHTML=`<h3>Sun altitude ${num(result.sun.elevation)}°</h3><p>Roof samples in sun · ${num(result.roof)}%<br>${result.unknown} neighbours with unknown height excluded. Neighbour massing uses the street scene.</p><p>${t.missing?'Temperature unassessed · '+t.missing.join(', '):'Steady state · '+num(t.value)+' °C, no active cooling or thermal storage'}</p>`+result.zones.map(z=>'<p>'+esc(z.name)+' · '+z.count+' sunlit window sightlines. '+(z.count?'Check exterior shade.':'Review window aspect and obstructions.')+'</p>').join('')
      }
      if(cmd==='expand'){
        const scenarios=[]
        for(const count of [20,50]){
          note('Checking '+count+' staff…')
          try{const next=await scenario(scenarioRequest(m,i,count),signal);check();scenarios.push(scenarioResult(m,i,count,next))}
          catch(err){check();scenarios.push({count,base:geometryKey(m),issues:[err.message]})}
        }
        app.record({scenarios});expanded();note('Studies saved on this device.')
      }
      if(cmd==='study'){
        const s=m.studies.scenarios[n]
        find('#saved-comparison').innerHTML=compare(m,s.floor,s.layout,rooms(s.layout.floors[s.floor]).filter(r=>!m.floors[s.floor]?.items.some(o=>o.id===r.id&&o.x===r.x&&o.z===r.z&&o.w===r.w&&o.d===r.d)).map(o=>o.id))
      }
      if(cmd==='rates'){app.record({rates:v});note('Saved owner rates · PKR')}
      if(cmd==='baseline'){
        if(m.studies?.baseline&&!confirm('Replace the portfolio baseline?'))return
        app.record({baseline:{key:geometryKey(m),layout:compactPlan(m)}});show();note('Baseline saved.')
      }
      if(cmd==='video'){
        note('Recording the connected approach…')
        video=await recordWalk(app,signal,note);note('WebM exported for '+video)
      }
      if(cmd==='print'){
        const baseline=v.baseline==='base'?m.studies?.baseline?.layout:m.studies?.scenarios?.[v.baseline]?.layout
        if(!baseline)throw Error('Save or choose a baseline first.')
        note('Capturing current model…')
        const images=await captureViews(app);check()
        const html=portfolio(m,baseline,images,video===geometryKey(m))
        $('print-root').innerHTML=html
        out().innerHTML=btn('pdf','Print / Save PDF')+'<div class="folio-preview">'+html+'</div>'
        note('Portfolio ready. Check the pages before printing.')
      }
      if(cmd==='pdf')window.print()
    }catch(err){if(!signal.aborted)note(err.message)}
    finally{if(!signal.aborted)working=false}
  }
  return {update,close}
}
