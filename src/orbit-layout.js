import * as T from 'three'
import {measurements} from './measurements.js'
import {esc} from './ui.js'
import {bounds} from './geometry.js'

export function orbitLayout(el,cam,hooks){
  const overlay=document.createElementNS('http://www.w3.org/2000/svg','svg')
  overlay.classList.add('layout-overlay');el.append(overlay)
  const ray=new T.Raycaster(),v=new T.Vector3()
  let previousModel,previousLevel,measures=[]
  let grip=null,signature='',state
  function ground(e){
    const b=el.getBoundingClientRect()
    ray.setFromCamera({x:2*(e.clientX-b.left)/b.width-1,y:1-2*(e.clientY-b.top)/b.height},cam)
    const point=ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),-state.height),v)
    return point?[point.x,point.z]:null
  }
  function project(x,y,z){
    v.set(x,y,z).project(cam)
    return [(1+v.x)*el.clientWidth/2,(1-v.y)*el.clientHeight/2]
  }
  const coord=p=>p.map(x=>x.toFixed(1)).join(' ')
  function update(next){
    state=next
    const {dimensions,editing,active,room,model,height}=state
    overlay.style.display=active&&(dimensions||editing)?'block':'none'
    if(!active||!dimensions&&!editing)return
    if(previousModel!==model||previousLevel!==state.level||state.revision!==update.revision){
      measures=measurements(model,state.level);previousModel=model;previousLevel=state.level;update.revision=state.revision
    }
    const measured=measures.find(a=>a.id===(state.measure||state.selected))||measures[0]
    const b=room||bounds(model.footprint),y=height+3.36
    const a=project(b.x,y,b.z),c=project(b.x+b.w,y,b.z),d=project(b.x+b.w,y,b.z+b.d)
    const middle=project(b.x+b.w/2,y,b.z+b.d/2)
    const dot=p=>'<circle cx="'+p[0]+'" cy="'+p[1]+'" r="3"/>'
    const label=(p,t)=>'<text x="'+p[0]+'" y="'+(p[1]-6)+'">'+esc(t)+'</text>'
    const points=measured.points.map(([x,z])=>project(x,y,z))
    overlay.classList.toggle('invalid-layout',!!state.invalid)
    let html=dimensions?'<path d="M'+points.map(coord).join(' L')+'"/>'+points.map(dot).join('')+label([points[1][0],points[1][1]-(editing?24:0)],measured.text):''
    const conflict=state.conflict&&model.floors[state.level].items.concat(model.stacks).find(o=>o.id===state.conflict)
    if(conflict){
      const {x,z,w,d}=conflict,ps=[[x,z],[x+w,z],[x+w,z+d],[x,z+d]].map(([x,z])=>coord(project(x,y,z)))
      html+='<path class="clash" d="M'+ps.join(' L')+'Z"/>'
    }
    if(editing&&room)for(const [action,p] of [['Move',middle],['Width',[Math.max(c[0],middle[0]+48),c[1]]],['Depth',[d[0],Math.max(d[1],middle[1]+26)]]]){
      html+='<g data-grip="'+action+'" transform="translate('+coord(p)+')"><rect x="-20" y="-10" width="40" height="20" rx="5"/><text y="4">'+action+'</text></g>'
    }
    if(html!==signature){overlay.innerHTML=signature=html}
  }
  overlay.onpointerdown=e=>{
    const handle=e.target.closest('[data-grip]');if(!handle)return
    const start=ground(e);if(!start)return
    e.preventDefault();e.stopPropagation();overlay.setPointerCapture(e.pointerId);grip={start,action:handle.dataset.grip}
  }
  overlay.onpointermove=e=>{
    if(!grip)return
    const point=ground(e);if(point)hooks.preview(grip.action,point[0]-grip.start[0],point[1]-grip.start[1])
  }
  overlay.onpointerup=()=>{grip=null}
  overlay.onpointercancel=()=>{grip=null;hooks.cancel()}
  el.addEventListener('pointerdown',e=>{
    if(!state?.active||!state.editing||e.target!==el.querySelector('canvas'))return
    const p=ground(e);if(!p)return
    const room=state.model.floors[state.level].items.find(r=>r.type==='room'&&p[0]>=r.x&&p[0]<=r.x+r.w&&p[1]>=r.z&&p[1]<=r.z+r.d)
    hooks.pick(room?.id)
  },true)
  return update
}
