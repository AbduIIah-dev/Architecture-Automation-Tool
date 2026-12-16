import {localFields} from './brief-text.js'

export const example='Ground par 3 doctors ki OPD hai. First floor par 2 doctors, ek treatment room aur 12 waiting seats chahiye.'
export function splitDescription(text){
  const re=/\b(ground(?:\s+floor)?|first(?:\s+floor)?|second(?:\s+floor)?|third(?:\s+floor)?|(?:floor|level)\s*[0-7])\b/gi
  const markers=[...text.matchAll(re)]
  if(!markers.length)return {0:text}
  const out={}
  markers.forEach((m,j)=>{
    const n=/ground/i.test(m[0])?0:/first/i.test(m[0])?1:/second/i.test(m[0])?2:/third/i.test(m[0])?3:Number(m[0].match(/\d+/)[0])
    const part=text.slice(j===0?0:m.index,markers[j+1]?.index??text.length).trim()
    out[n]=[out[n],part].filter(Boolean).join(' ')
  })
  return out
}
export function extractedFields(text,kind){
  const fields=localFields(text)
  if(['Hospital','Clinic','Hospital/Clinic'].includes(kind)&&fields.clinicians){
    const uses=fields.uses?.source==='explicit'?fields.uses.value.split(', '):[]
    fields.uses={value:[...new Set(['OPD',...uses])].join(', '),source:'explicit'}
  }
  const treatment=text.match(/(\d+|ek|one)\s+treatment rooms?/i)
  if(treatment)fields.treatmentStations={value:/ek|one/i.test(treatment[1])?'1':treatment[1],source:'explicit'}
  return fields
}
export async function providerTask(task,body={}){
  const r=await fetch('/api/form',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({task,...body}),signal:AbortSignal.timeout(125000)})
  if(!r.ok)throw Error(r.status===503||r.status===404?'Offline fallback':'Provider error')
  const value=await r.json()
  if(value.status!=='Live request succeeded')throw Error('Provider error')
  return value
}
