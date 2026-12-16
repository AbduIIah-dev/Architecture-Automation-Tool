import {newLevel,compileLevels,readMessage} from './guided-brief.js'
import {defaultBrief} from './programme.js'
import {proposeTarget} from './floor-target.js'
import {designRequest,coordinateLayouts} from './models.js'

// Exercise the same worker as Site. Nothing in the current project is read.
function solve(plot,brief,seedOnly,signal){
  return new Promise((ok,fail)=>{
    signal.throwIfAborted()
    const worker=new Worker(new URL('./layout-worker.js',import.meta.url),{type:'module'})
    const timeout=setTimeout(()=>{stop();fail(Error('Local layout check timed out. Please retry.'))},30000)
    const stop=()=>{clearTimeout(timeout);worker.terminate();signal.removeEventListener('abort',abort)}
    const abort=()=>{stop();fail(signal.reason)}
    signal.addEventListener('abort',abort)
    worker.onmessage=({data})=>{stop();data.error?fail(Error(data.error)):ok(data.project)}
    worker.onerror=()=>{stop();fail(Error('Layout worker unavailable'))}
    worker.postMessage({plot,brief,seedOnly})
  })
}
export function example(){
  const plot={points:[[0,0],[25,0],[25,17],[0,17]],north:0,entrance:0,unit:'m',closed:true,edges:['Road','Park','Open Ground','Unspecified'].map((context,i)=>({id:'e'+i,context,width:i===0?7:null}))}
  const brief={...defaultBrief(),buildingKind:'Retail',technical:{},revision:1,levels:[newLevel('Retail'),newLevel('Retail')],loads:[]}
  for(const {areas:[a]} of brief.levels){a.text='1 shop with 7 people';readMessage(a);a.fields.shops={value:'1',source:'explicit'}}
  compileLevels(brief)
  brief.target=proposeTarget(plot,brief,'proposed')
  return {plot,brief}
}
export async function checkModel(send,provider,report,signal){
  const tasks=['test-access','test-fields','test-design']
  let proof,adjustments=0
  for(const [index,task] of tasks.entries()){
    report(index)
    let context,fixture
    if(task==='test-design'){
      fixture=example()
      const {plot,brief}=fixture
      context=designRequest(plot,brief)
      context.compactReply=provider==='Gemini'
      context.fitSeeds=await solve(plot,brief,true,signal)
      context.keepClear=context.fitSeeds[0].core
    }
    const reply=await send({task,ticket:proof,context})
    signal.throwIfAborted()
    proof=reply.ticket
    if(!proof)throw Error('Missing connection proof')
    if(task==='test-access'&&!reply.value?.suffix?.trim())throw Error('Writing check failed')
    if(task==='test-fields'&&String(reply.value?.fields?.people)!=='7')throw Error('Brief check failed')
    if(task==='test-design'){
      const recovered=[...(reply.diagnostic?.recovered||[])]
      const proposal=coordinateLayouts(reply.value,context,recovered)
      adjustments=recovered.length
      const built=await solve(fixture.plot,{...fixture.brief,proposal},false,signal)
      if(!built.core||built.issues.length||built.floors.length!==2||built.floors.some((f,i)=>f.doorIssues?.length||f.accessIssues?.length||
        !f.items.some(r=>r.room)||f.items.filter(o=>o.type==='room').length!==context.rooms.filter(r=>r.level===i).length))throw Error('Two-floor fit or access failed')
    }
  }
  return {ticket:proof,adjustments}
}
