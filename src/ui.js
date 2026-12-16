export const $=id=>document.getElementById(id)
export const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
export const options=(list,current)=>list.map(v=>'<option '+(v===current?'selected':'')+'>'+esc(v)+'</option>').join('')
export function svgPoint(svg,event){
  const p=new DOMPoint(event.clientX,event.clientY).matrixTransform(svg.getScreenCTM().inverse())
  return [p.x,p.y]
}
export const format=n=>Number(n.toFixed(2)).toString()
