import {$} from './ui.js'
export function initViewer(getWorld){
  const wrapper=$('viewer'),button=$('fullscreen')
  let fallback=false,restore
  const native=()=>document.fullscreenElement===wrapper
  const sync=()=>{
    const active=native()||fallback
    wrapper.classList.toggle('maximized',fallback)
    wrapper.classList.toggle('immersive',active)
    const title=fallback?'Exit maximized view':active?'Exit fullscreen':'Fullscreen'
    button.textContent=(active?'⊟ ':'⛶ ')+title
    button.title=title
    button.setAttribute('aria-label',title)
    button.setAttribute('aria-pressed',String(active))
    getWorld()?.pause()
    if(!active&&restore){
      const {x,y,focus}=restore
      restore=null
      focus.focus({preventScroll:true})
      window.scrollTo(x,y)
    }
    requestAnimationFrame(()=>getWorld()?.fit())
  }
  const denied=()=>{if(restore&&!native()){fallback=true;sync()}}
  const exit=async()=>{
    if(native())await document.exitFullscreen().catch(sync)
    else{fallback=false;sync()}
  }
  button.onclick=async()=>{
    if(fallback||native())return exit()
    restore={x:scrollX,y:scrollY,focus:button}
    if(!document.fullscreenEnabled||!wrapper.requestFullscreen)return denied()
    try{await wrapper.requestFullscreen();sync()}catch{denied()}
  }
  document.addEventListener('fullscreenchange',sync)
  wrapper.addEventListener('fullscreenerror',denied)
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&fallback)exit()})
  document.addEventListener('visibilitychange',()=>{getWorld()?.pause();if(!document.hidden)getWorld()?.fit()})
  document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement)getWorld()?.pause()})
  window.addEventListener('resize',()=>getWorld()?.fit())
  sync()
  return {exit,active:()=>fallback||native()}
}
