import {svgPoint} from './ui.js'
let space=false
export const spacePan=()=>space
for(const type of ['keydown','keyup'])window.addEventListener(type,e=>{
  if(e.code!=='Space'||e.target.closest('input,textarea,select,[contenteditable]'))return
  e.preventDefault();space=type==='keydown';document.body.classList.toggle('space-pan',space)
})
window.addEventListener('blur',()=>{space=false;document.body.classList.remove('space-pan')})

// Capture the second touch before the one-pointer edit handler can commit.
export function pinchViewport(svg,getView,setView,cancel){
  const touches=new Map()
  let gesture,consume=false
  const pair=()=>{const [a,b]=touches.values();return {clientX:(a.x+b.x)/2,clientY:(a.y+b.y)/2,span:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))}}
  function handle(e){
    if(e.pointerType!=='touch')return
    if(e.type==='pointerdown'||e.type==='pointermove'){
      if(e.type==='pointermove'&&!touches.has(e.pointerId))return
      touches.set(e.pointerId,{x:e.clientX,y:e.clientY})
      if(touches.size===2){
        const mid=pair()
        if(!gesture){cancel();gesture={mid,anchor:svgPoint(svg,mid),view:getView().slice()};consume=true;svg.setPointerCapture(e.pointerId)}
        const {view,anchor}=gesture,k=Math.max(.15,Math.min(6,gesture.mid.span/mid.span))
        setView([view[0],view[1],view[2]*k,view[3]*k])
        const here=svgPoint(svg,mid)
        setView([view[0]+anchor[0]-here[0],view[1]+anchor[1]-here[1],view[2]*k,view[3]*k])
      }
    }else touches.delete(e.pointerId)
    if(consume){e.preventDefault();e.stopImmediatePropagation()}
    if(touches.size<2)gesture=null
    if(!touches.size)consume=false
  }
  const events=['pointerdown','pointermove','pointerup','pointercancel']
  events.forEach(type=>svg.addEventListener(type,handle,true))
  return ()=>events.forEach(type=>svg.removeEventListener(type,handle,true))
}
