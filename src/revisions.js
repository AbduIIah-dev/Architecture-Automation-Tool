import {validateGeometry} from './design.js'

// Record edits at object/property granularity so an unrelated redesign can retain them.
export function rememberEdits(m,before){
  for(const [i,f] of m.floors.entries()){
    if(!before.floors[i])continue
    for(const key of ['items','openings']){
      const old=new Map(before.floors[i][key].map(o=>[o.id,o])),current=new Map(f[key].map(o=>[o.id,o]))
      const changes=f.manualEdits??={}
      for(const id of new Set([...old.keys(),...current.keys()])){
        const a=old.get(id),b=current.get(id)
        if(JSON.stringify(a)===JSON.stringify(b))continue
        const edits=changes[key]??={}
        if(!b)edits[id]={deleted:true}
        else if(!a||edits[id]?.added)edits[id]={added:structuredClone(b)}
        else{
          const changed=Object.fromEntries(Object.entries(b).filter(([k,v])=>JSON.stringify(v)!==JSON.stringify(a[k])))
          edits[id]={baseRole:a.role||a.kind||a.type,values:{...edits[id]?.values,...changed}}
        }
      }
    }
  }
}
export function restoreEdits(m,i,old){
  if(!old?.manualEdits)return
  const f=m.floors[i]
  for(const [key,changes] of Object.entries(old.manualEdits)){
    for(const [id,edit] of Object.entries(changes)){
      const index=f[key].findIndex(o=>o.id===id)
      if(edit.deleted){if(index>=0)f[key].splice(index,1)}
      else if(edit.added){if(index>=0)throw Error('New design conflicts with a manually added object. Your saved design is preserved.');f[key].push(structuredClone(edit.added))}
      else{
        const o=f[key][index]
        if(!o||edit.baseRole!==(o.role||o.kind||o.type))throw Error('The revised brief changes a manually edited object. Your saved design is preserved.')
        Object.assign(o,structuredClone(edit.values))
      }
    }
  }
  f.manualEdits=structuredClone(old.manualEdits)
  validateGeometry(m,i)
}
