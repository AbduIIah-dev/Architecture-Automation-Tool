import {migratePlot} from './frontage.js'
import {createSite} from './site.js'
import {editDoor,furnishing,newProject,splitRooms} from './model.js'
import {id,legacyProject} from './design.js'
export const libraryKey='cedar-sites-v3'
export const snapshot=m=>structuredClone(Object.fromEntries(Object.entries(m).filter(([k])=>k!=='sheets')))
function oldTemplate(type,rows) {
  const old=newProject(type)
  const m=legacyProject(createSite({name:old.name,use:old.use,width:19,depth:13,shape:'rect',road:'West',briefs:old.floors.map(f=>f.name)}))
  m.core={id:'stair',type:'stair',name:'Stair core',x:15,z:1,w:4,d:10}
  old.floors.forEach((f,i)=>{
    const dest=m.floors[i];dest.name=f.name
    f.rooms.forEach((r,j)=>{
      const data=rows[i]?.[j]
      if(j%2===0&&Number.isFinite(data?.roomWidth))splitRooms(f,j,data.roomWidth)
      if(Number.isFinite(data?.width))r.width=Math.min(2.4,Math.max(.85,data.width))
      editDoor(r,typeof data==='number'?data:data?.door)
      const key=dest.id+'-'+r.id
      dest.items.push({id:key,type:'room',name:r.name,x:r.x,z:r.z,w:r.w,d:r.d})
      dest.openings.push({id:key+'-door',name:r.name+' door',type:'door',wall:key+'-'+(r.z===0?'South':'North'),at:r.door,size:r.width,hinge:'Left'})
      furnishing(r).forEach((o,n)=>dest.items.push({...o,id:key+'-item'+n,type:'furniture',kind:o.type,name:o.type,room:key,x:o.x-o.w/2,z:o.z-o.d/2,rotation:0}))
    })
  })
  return m
}
export function readLibrary(store) {
  const existing=store.getItem(libraryKey)
  if(existing){const a=JSON.parse(existing);if(!a.list?.[a.active])throw Error('The project library could not be read.');for(const m of Object.values(a.list))migratePlot(m.plot);return {archive:a,fresh:false}}
  const old=JSON.parse(store.getItem('cedar-sites-v2')||'null')
  const list={}
  for(const [key,m] of Object.entries(old?.list||{}))list[key]=legacyProject(m)
  for(const type of ['software','training']){
    const data=store.getItem('cedar-v1-'+type)||(type==='software'?store.getItem('cedar-v1'):null)
    if(data){const rows=JSON.parse(data);if(Array.isArray(rows))list['template-'+type]=oldTemplate(type,rows)}
  }
  const fresh=!Object.keys(list).length
  if(fresh)list[id()]=legacyProject(createSite({name:'Untitled workspace',use:'Building project',width:24,depth:18,shape:'rect',road:'North',briefs:['']}))
  return {archive:{list,active:old?.active&&list[old.active]?old.active:Object.keys(list)[0]},fresh}
}
