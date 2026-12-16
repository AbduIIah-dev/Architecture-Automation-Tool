import {fieldOptions} from './floor-advice.js'
import {planningRules} from './pakistan.js'
import {effective,resolvedAreas} from './brief-text.js'
import {signedArea} from './geometry.js'
import {esc} from './ui.js'
import {captions,keys} from './guided-brief.js'

const office=t=>/software|workplace|office/i.test(t)
const words=/^(?:\d{1,3}|mujha|muje|mujhe|members?|team|people|staff|visitors?|manager[s]?|room[s]?|cabins?|students?|desks?|meeting|software|house|quiet|private|reception|clinic|pharmacy|ward|emergency|kitchen|work|bedrooms?|family|screen|door|guest|storage|pantry|washrooms?|entrance|waiting|shared|controlled|alag|independent|home|public|parking|noise|floor|upper|ground|upar|neeche|sirf|kya|bhi|wohi|chahiye|banaun|nahi|no|without|separate|calls?|booths?|video|lounge|café|cafe|library|workshop|studio|laboratory|bakery|archive|ceramic|museum|gallery|school|shop|hospital|office|do|aik|ek|same|including|total|log|beds?|seats?|classrooms?|ward|مریض|افراد|بیڈ|کمرے|اسٹاف)$/iu
const filtered=s=>(s?.match(/[\p{L}\p{N}]+/gu)||[]).filter(t=>words.test(t)).slice(-65).join(' ')
const uses=/^(?:House|Software House|Workplace|Hospital|Clinic|Emergency|OPD|Wards|Pharmacy|Diagnostics|Treatment|Café|Retail|Training Centre|Mixed Use|Other)$/
export function snapshotContext(b,i,polys=b.target?.floors){
  const resolved=resolvedAreas(b),l=b.levels[i],a=resolved[i][l.index]
  const encode=(item,j)=>{
    const fields={},locks=[]
    for(const [k,v] of Object.entries(effective(item))){
      if(!keys(item.type,j).includes(k)||!v?.value)continue
      const raw=String(v.value)
      const data=/^\d{1,3}$/.test(raw)?+raw:fieldOptions(item,k)?.includes(raw)?raw:filtered(raw)
      if(data!=='')fields[k]=data
      if(item.corrections[k]||item.policies[k]==='locked')locks.push(k)
    }
    const draft=b.formVersion?'':filtered(item.text)
    return {use:uses.test(item.type)?item.type:filtered(item.name)||'Custom',fields,locks,scope:item.scope||'floor',
      confirmed:!!item.filled,accepted:!!item.accepted,draft:locks.length?draft.replace(/\b\d+\b/g,''):draft}
  }
  const current=a?encode(a,i):{fields:{},locks:[],draft:'',use:'Other'}
  const floors=b.levels.slice(0,i+1).map((f,j)=>({level:j,areaM2:polys?.[j]?.length?Math.round(Math.abs(signedArea(polys[j]))):null,
    uses:resolved[j].slice(0,12).map(item=>encode(item,j))}))
  const below=floors.slice(0,i).flatMap(f=>f.uses)
  const shared=below.filter(u=>office(u.use))
  const remaining=shared.some(u=>u.fields.meetings)?'Protect quiet work from shared meeting area':'Consider shared collaboration and quiet work'
  const language=/[\u0600-\u06FF]/.test(a?.text)?'Urdu':!a?.text||/muj|\b(?:bhi|upar|neeche|kya|hai?|chahiye|rakho|mein)\b/i.test(a.text)?'Roman Urdu':'English'
  return {version:1,regulations:planningRules(b),revision:b.revision,building:uses.test(b.buildingKind)?b.buildingKind:'Other',floor:i,department:l.index,language,current,floors,
    shared:{offices:shared.length,meetings:shared.reduce((n,u)=>n+(+u.fields.meetings||0),0),cabins:shared.reduce((n,u)=>n+(+u.fields.cabins||0),0)},
    circulation:i?'Stair landing to department, confirm shared or separate entry':'Keep entrance and any stair approach clear',
    remaining:office(current.use)?remaining:'Check visitor and service separation',rules:'Fields and locks override drafts. No new headcount unless explicit.'}
}
export function localWriting(c){
  const {current:u,shared:s,language}=c,area=c.floors.at(-1).areaM2
  const en=language==='English',tight=area&&area<105
  let suffix,reason
  if(office(u.use)){
    if(c.floor&&s.offices){
      const existing=[s.meetings&&'meeting room',s.cabins&&'manager rooms'].filter(Boolean).join(' aur ')
      const prefix=existing?'Neeche '+existing+' hain. ':''
      suffix=en?(tight?'Keep one quiet work corner beside a clear landing.':'Give the same team quiet work space, two call booths and a break lounge upstairs.'):
        prefix+(tight?'Landing khuli rakh kar wohi team ke liye quiet corner rakho.':'Upar quiet work area, video calls ke liye do booths aur pantry ke paas lounge rakho. Wohi team use karegi.')
      reason=en?'Keep call noise away from focused work.':(tight?'Kam jagah mein seedha raasta zaroori hai.':'Calls ka shor focused work se door rahega.')
    }else{
      suffix=en?'Put visitor waiting near reception and keep a clear path to the pantry away from focused desks.':'Entrance ke paas reception aur visitor waiting rakho. Team desks ko meeting ke shor se door aur pantry ka raasta khula rakho.'
      reason=en?'Visitors need a direct route without crossing desks.':'Mehmanon ka raasta team ki privacy se alag rahega.'
    }
  }else if(/café|retail/i.test(u.use)){
    suffix=en?'Give visitors a separate entry and keep the counter queue clear of the stairs.':'Customers ke liye alag raasta rakho aur counter ki line stairs se door ho.'
    reason=en?'Public access may be needed after office hours.':'Office band ho tab bhi public access chahiye.'
  }else if(/house|residence/i.test(u.use)){
    suffix=en?'Screen the bedrooms from the entrance and place guest seating near the door.':'Mehmanon ki baithak entrance ke paas aur bedrooms nazar se door rakho.'
    reason=en?'Protect family privacy.':'Family ki privacy behtar rahegi.'
  }else if(/OPD|clinic|hospital|wards|treatment|emergency|pharmacy|diagnostics/i.test(u.use)){
    suffix=en?'Separate patient waiting from staff access and keep a clear route to treatment.':'Patients ki waiting staff ke raaste se alag aur treatment tak raasta seedha rakho.'
    reason=en?'Separate patient and service flows.':'Rush mein bhi patient access khula rahega.'
  }else{
    suffix=en?'Keep a clear entry, work area and separate supplies storage.':'Entry se kaam ki jagah tak khula raasta aur samaan ke liye alag storage rakho.'
    reason=en?'Keep deliveries outside the main activity.':'Samaan ki aamad se kaam disturb nahi hoga.'
  }
  if(language==='Urdu'){suffix=office(u.use)?'کام کی جگہ کو شور سے دور رکھیں اور راستہ کھلا رکھیں۔':'داخلی راستہ کھلا اور سامان کی جگہ الگ رکھیں۔';reason='آمد و رفت آسان رہے گی۔'}
  return {suffix,reason:(area?area+' m² · ':'')+reason}
}
export function summary(a,i,multi){
  const fields=effective(a),n=+fields.people?.value,m=+fields.managers?.value
  const lines=keys(a.type,i).filter(k=>fields[k]?.value).map(k=>esc(captions[k]||k)+' '+esc(fields[k].value)+(a.corrections[k]?' (locked)':/assum/i.test(fields[k].source)?' (assumed)':''))
  if(!lines.length&&!a.filled&&!a.stale)return ''
  return '<div class="understood"><strong>Humne yeh samjha</strong><span>'+lines.join(' · ')+'</span>'+
    (a.stale?'<small>Neeche ka brief badal gaya hai. Upar ka matn mehfooz hai. Suggestions dobara check karein.</small>':'')+
    (a.accepted?'<small>Accepted text shamil hai.</small>':'')+
    (office(a.type)&&n&&multi?'<label>Yeh '+n+' log kis ke liye hain? <select data-scope><option value="floor">Sirf '+(i?'Level '+i:'Ground')+'</option><option value="building" '+(a.scope==='building'?'selected':'')+'>Poori building</option></select></label>':'')+
    (n&&m>=0&&n>=m?'<small>'+m+' managers + '+(n-m)+' baqi log</small>':'')+
    (a.filled?'<button type="button" data-undo-fill>Undo fill</button>':'')+'</div>'
}

const usage=[]
export function writingHelp(box,getContext,profile,ask,accepted){
  const placeholder=box.placeholder
  const wrap=box.parentElement,ghost=wrap.querySelector('.ghost'),tip=wrap.nextElementSibling,add=tip.querySelector('button'),note=tip.querySelector('span')
  let timer,controller,seq=0,shown,composing=false,ignore='',last='',extra=0
  function clear(){
    seq++;clearTimeout(timer);timer=null;controller?.abort();controller=null;shown=null;
    if(extra){box.style.height=extra;extra=0}
    box.placeholder=placeholder;ghost.replaceChildren();tip.hidden=true
  }
  const end=()=>document.activeElement===box&&box.selectionStart===box.value.length&&box.selectionEnd===box.value.length&&!composing
  const sync=()=>{ghost.style.width=box.clientWidth+'px';ghost.style.height=box.clientHeight+'px';ghost.scrollTop=box.scrollTop;ghost.scrollLeft=box.scrollLeft}
  const resize=new ResizeObserver(sync);resize.observe(box)
  function schedule(force=false){
    clear()
    if(force){box.focus();box.setSelectionRange(box.value.length,box.value.length)}
    if(!end()||!force&&(!box.value.trim()||ignore===box.value||last===box.value))return
    const id=seq,original=box.value,p=profile()
    timer=setTimeout(async()=>{
      timer=null;if(id!==seq||!end())return
      const c=getContext()
      const valid=()=>id===seq&&box.isConnected&&end()&&original===box.value&&p?.ref===profile()?.ref&&c.revision===getContext().revision
      try{
        let result=localWriting(c),source='Local'
        if(p){
          while(usage.length&&usage[0]<Date.now()-60000)usage.shift()
          if(usage.length>=6)throw Error('Writing limit · aik minute baad dobara koshish karein.')
          usage.push(Date.now())
          controller=new AbortController()
          const reply=await ask('complete',c,controller.signal)
          result=reply.value;source=reply.model||p.model
        }
        if(!valid()||!result?.suffix?.trim())return
        if(c.floor&&c.shared.offices&&!c.current.fields.people&&/\b\d+\s*(?:new |additional )?(people|members?|staff|employees|log)\b/i.test(result.suffix))throw Error('Team ka count confirm karein. Suggestion dobara mangwa sakte hain.')
        const suffix=(original&&!/\s$/.test(original)?' ':'')+result.suffix.trim()
        if((original+suffix).length>box.maxLength||original.endsWith(result.suffix.trim()))return
        last=original
        ghost.dir=getComputedStyle(box).direction
        const span=document.createElement('span');span.textContent=original
        ghost.replaceChildren(span,document.createTextNode(suffix))
        box.placeholder='';sync()
        const more=ghost.scrollHeight-box.scrollTop-box.clientHeight
        if(more>0){
          extra=box.style.height||'auto'
          box.style.height=box.offsetHeight+Math.min(more+2,140)+'px'
          sync()
        }
        shown={valid,suffix,original}
        tip.hidden=false;add.hidden=false
        note.textContent=source+' · '+result.reason+' · Tab se add karein'
        add.setAttribute('aria-description',suffix)
        const spoken=document.createElement('span')
        spoken.className='read-suffix';spoken.textContent=suffix
        note.append(spoken)
      }catch(e){if(valid()){tip.hidden=false;add.hidden=true;note.textContent=e.message}}
    },force?0:510)
  }
  function accept(){
    if(!shown||!shown.valid())return
    const {original,suffix}=shown
    clear();ignore=original+suffix
    if(!document.execCommand?.('insertText',false,suffix)){
      box.setRangeText(suffix);box.dispatchEvent(new Event('input',{bubbles:true}))
    }
    accepted(suffix)
  }
  box.addEventListener('keydown',e=>{
    if(e.isComposing||composing)return
    if(e.key==='Escape'&&(shown||timer||controller)){e.preventDefault();e.stopPropagation();clear();controller=null}
    if(e.key==='Tab'&&!e.shiftKey&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&shown?.valid()){
      e.preventDefault();accept()
    }
  })
  box.oncompositionstart=()=>{composing=true;clear()}
  box.oncompositionend=()=>{composing=false;schedule()}
  box.onselectionchange=()=>{if(document.activeElement!==box)return;if(!end()){clear();last=''}else if(!shown&&!timer&&ignore!==box.value)schedule()}
  box.onfocus=()=>{if(box.value.trim()&&!shown)schedule()}
  box.onblur=e=>{if(e.relatedTarget!==add){clear();last=''}}
  box.onscroll=sync
  add.onpointerdown=e=>e.preventDefault()
  add.onclick=e=>{e.stopPropagation();box.focus();accept()}
  return {clear,schedule,destroy(){clear();resize.disconnect()}}
}
