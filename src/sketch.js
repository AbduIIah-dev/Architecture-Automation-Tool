import {anchors,dragStreet,exteriorDrawing,frontages,migratePlot,reversePlot,resizeStreet,siteExtent,street} from './frontage.js'
import {spacePan,pinchViewport} from './gestures.js'
import {along,boundaryError,bounds,distance,pairs,round,signedArea} from './geometry.js'
import {id} from './design.js'
import {$,esc,format,options,svgPoint} from './ui.js'
export const blankPlot=()=>({points:[],edges:[],closed:false,entrance:null,north:0,unit:'m',snap:true})
const newEdge=()=>({id:id(),context:'Unspecified',width:null})
export function siteSketch(plot,changed) {
  migratePlot(plot)
  let rectangle=false,selected=0,edge=0,context=false,pan=false,gesture=null,cursor=null
  let view=[-4,-4,40,32],undo=[],redo=[]
  const svg=$('site-canvas'),factor=()=>plot.unit==='ft'?1/.3048:1,show=n=>format(n*factor())
  function track(){undo.push(structuredClone(plot));if(undo.length>80)undo.shift();redo=[]}
  function rememberRemoved(edges){
    for(const e of edges)if(e?.context&&e.context!=='Unspecified'){
      plot.removedContexts??=[];plot.removedContexts.push(e.context+(e.width?' ('+e.width+' m)':''))
    }
  }
  function edited(){selected=Math.min(selected,Math.max(0,plot.points.length-1));edge=Math.min(edge,Math.max(0,plot.edges.length-1));changed();render()}
  function restore(from,to){if(!from.length)return;to.push(structuredClone(plot));const saved=from.pop();for(const key of Object.keys(plot))delete plot[key];Object.assign(plot,saved);edited()}
  function setView(v){view=v;draw()}
  function fit(){
    const b=bounds(context?siteExtent(plot):plot.points),space=Math.max(3,b.w*.13,b.d*.13)
    setView(plot.points.length>1?[b.x-space,b.z-space,Math.max(8,b.w+2*space),Math.max(8,b.d+2*space)]:[-4,-4,40,32])
  }
  function zoom(scale,anchor=[view[0]+view[2]/2,view[1]+view[3]/2]){
    if(view[2]*scale<4||view[2]*scale>400)return
    setView([anchor[0]+(view[0]-anchor[0])*scale,anchor[1]+(view[1]-anchor[1])*scale,view[2]*scale,view[3]*scale])
  }
  const local=e=>svgPoint(svg,e).map(n=>plot.snap?Math.round(n*2)/2:round(n))
  const lines=()=>plot.closed?pairs(plot.points):pairs(plot.points).slice(0,-1)
  function facing(a,b){
    const angle=Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI+(signedArea(plot.points)<0?180:0)-plot.north
    return ['North','North-East','East','South-East','South','South-West','West','North-West'][(Math.round(angle/45)%8+8)%8]
  }
  const hasEntrance=()=>street(plot.edges[plot.entrance])
  const sideOptions=()=>lines().map(([a,b],i)=>
    `<option value="${i}" ${i===edge?'selected':''}>Side ${i+1} · ${facing(a,b)} · ${show(distance(a,b))} ${plot.unit}</option>`).join('')
  function setUse(index,use){
    track()
    edge=index
    const e=plot.edges[edge]
    e.context=use
    if(street(e))Object.assign(e,anchors(e,distance(...lines()[edge])))
    else{
      for(const k of ['pin','s0','s1','offset','extent','roadLength','markings'])delete e[k]
      e.width=null
    }
    if(!hasEntrance())plot.entrance=street(e)?edge:plot.edges.findIndex(street)
    edited()
  }
  function chooseEntrance(proceed){
    const picker=$('entrance-picker'),side=$('entrance-edge')
    side.innerHTML=sideOptions()
    side.onchange=()=>{
      const use=plot.edges[+side.value].context
      $('entrance-note').textContent=use==='Unspecified'?
        'Building par jaane ke liye is side ka raasta chunein.':
        `Is side par abhi “${use}” hai. Raasta chunne se sirf is side ki setting badlegi aur Building khulegi.`
    }
    side.onchange()
    $('cancel-entrance').onclick=()=>picker.close()
    for(const button of picker.querySelectorAll('[data-street]'))button.onclick=()=>{
      picker.close()
      setUse(+side.value,button.dataset.street)
      proceed()
    }
    picker.showModal()
  }
  function draw(){
    const pts=plot.points
    svg.setAttribute('viewBox',view.join(' '))
    const unit=svg.getScreenCTM()?.a||12,px=1/Math.max(.1,unit)
    const t=(x,y,s,sz=12)=>'<text x="'+x+'" y="'+y+'" text-anchor="middle" dominant-baseline="central" fill="#314c51" stroke="#f2f6f1" stroke-width="'+3*px+'" paint-order="stroke" font-size="'+sz*px+'">'+esc(s)+'</text>'
    let html='<defs><pattern id="smallgrid" width="1" height="1" patternUnits="userSpaceOnUse"><path d="M1 0H0V1" class="gridline"/></pattern><pattern id="biggrid" width="5" height="5" patternUnits="userSpaceOnUse"><rect width="5" height="5" fill="url(#smallgrid)"/><path d="M5 0H0V5" class="gridmajor"/></pattern></defs><rect x="-10000" y="-10000" width="20000" height="20000" fill="url(#biggrid)"/>'
    const surroundings=context?exteriorDrawing(plot,px,edge):null
    if(surroundings)html+=surroundings.shapes
    if(!pts.length)html+=t(view[0]+view[2]/2,view[1]+view[3]/2,'⊕   Pehla kona lagayein',17)
    if(plot.closed)html+='<polygon points="'+pts.map(p=>p.join(',')).join(' ')+'" fill="#c9ddd2" fill-opacity=".6"/>'
    lines().forEach(([a,b],i)=>{
      const road=['Road','Lane'].includes(plot.edges[i]?.context),focus=edge===i&&plot.closed,mid=along(a,b,distance(a,b)/2)
      html+='<g data-edge="'+i+'"><line x1="'+a[0]+'" y1="'+a[1]+'" x2="'+b[0]+'" y2="'+b[1]+'" stroke="'+(focus?'#007d70':road?'#b36a31':'#35595a')+'" stroke-width="'+(road?5:3)*px+'"/><line x1="'+a[0]+'" y1="'+a[1]+'" x2="'+b[0]+'" y2="'+b[1]+'" stroke="transparent" stroke-width="'+26*px+'"/>'+t(mid[0],mid[1]-11*px,(i+1)+' · '+(plot.closed?facing(a,b)+' ':'')+show(distance(a,b))+' '+plot.unit+(context?' · '+plot.edges[i].context+(plot.entrance===i?' · Entry':''):''))+'</g>'
    })
    if(cursor&&!context&&!plot.closed&&pts.length&&!pan){
      const a=pts.at(-1),b=cursor
      html+='<path d="M'+a+' L'+b+'" stroke="#638b83" stroke-dasharray="'+4*px+' '+4*px+'" vector-effect="non-scaling-stroke"/>'+t((a[0]+b[0])/2,(a[1]+b[1])/2-12*px,show(distance(a,b))+' '+plot.unit)
    }
    if(!context)pts.forEach(([x,z],i)=>{
      html+='<g data-point="'+i+'"><circle cx="'+x+'" cy="'+z+'" r="'+(i===selected?8:6)*px+'" fill="'+(i===selected?'#087a6b':'white')+'" stroke="#315952" stroke-width="'+2*px+'"/><circle cx="'+x+'" cy="'+z+'" r="'+(matchMedia('(pointer:coarse)').matches?22:16)*px+'" fill="transparent"/></g>'
    })
    if(context){const x=view[0]+view[2]*.1,y=view[1]+view[3]*.15;html+='<g transform="translate('+x+' '+y+') rotate('+plot.north+')"><path d="M0 -1.2L-.3 0 0 -.2 .3 0Z" fill="#25544b"/>'+t(0,-1.65,'N')+'</g>'}
    svg.innerHTML=html+(surroundings?.grips||'')
  }
  function panel(){
    const p=plot.points[selected],line=lines()[edge],e=plot.edges[edge],unit=plot.unit
    $('site-fields').innerHTML=context?'<h3>Side context</h3><label>Selected side<select id="edge-list">'+sideOptions()+'</select></label><label>Neighbouring use<select id="edge-context">'+options(['Unspecified','Road','Lane','Neighbouring building','Open space','Open Ground','Garden','Park','Mosque','School','Drain'],e?.context).replace('>Road<',' value="Road">Main Road<')+'</select></label>'+
      (['Road','Lane'].includes(e?.context)?'<label>Road width · '+unit+' <small>(street geometry)</small><input id="road-width" type="number" min="0" step="any" placeholder="Unknown" value="'+(e.width==null?'':show(e.width))+'"></label><button type="button" id="entry-side" '+(plot.entrance===edge?'disabled':'')+'>'+(plot.entrance===edge?'Preferred entrance side':'Use for entrance')+'</button>':'')+
      (e?.context==='Neighbouring building'?'<label>Indicative neighbour height · m<input id="neighbour-height" type="number" min="1" max="100" step=".1" placeholder="6 m suggested" value="'+(e.height??'')+'"></label>':'')+
      '<label>North clockwise from plan top · °<input id="north" type="number" min="0" max="359" value="'+plot.north+'"></label><small>Road access sets the entrance. Marked surroundings appear in the exterior view.</small>':
      '<h3>Boundary</h3><p>Tap to place a corner. Tap the first corner to close the plot. Drag a corner to adjust it.</p>'+
      (p?'<label>Corner<select id="corner-list">'+plot.points.map((_,i)=>'<option value="'+i+'" '+(selected===i?'selected':'')+'>Corner '+(i+1)+'</option>').join('')+'</select></label><div class="pair"><label>X · '+unit+'<input id="corner-x" type="number" step="any" value="'+show(p[0])+'"></label><label>Y · '+unit+'<input id="corner-z" type="number" step="any" value="'+show(p[1])+'"></label></div>':'')+
      (line?'<label>Side length · '+unit+'<input id="side-length" type="number" step="any" min=".01" value="'+show(distance(...line))+'"></label><small>Side '+(edge+1)+' moves corner '+((edge+1)%plot.points.length+1)+'. Corner '+(edge+1)+' stays fixed.</small>':'')+
      '<details><summary>Rectangle quick-start</summary><div class="pair"><label>Width · '+unit+'<input id="rect-w" type="number" step="any" value="'+show(32)+'"></label><label>Depth · '+unit+'<input id="rect-d" type="number" step="any" value="'+show(24)+'"></label></div><button type="button" id="rectangle">'+(p?'Replace with rectangle':'Draw rectangle')+'</button></details>'
    if(context&&street(e)){
      const road=frontages(plot)[edge]
      $('road-width').closest('label').insertAdjacentHTML('afterend',`
        <label>Road length · ${unit}<input id="road-length" type="number" step="any" min=".05" value="${show(road.s1-road.s0)}"></label>
        <div class="choices">${['start','centre','end','full'].map(k=>'<button data-pin="'+k+'" aria-pressed="'+(road.pin===k)+'">'+(k==='full'?'Full side':k)+'</button>').join('')}</div>
        <div class="pair">${['s0','s1'].map((k,j)=>'<label>'+(j?'End':'Start')+' · '+unit+'<input type="number" step="any" id="'+k+'" value="'+show(road[k])+'"></label>').join('')}</div>
        <label><input type="checkbox" id="markings" ${e.markings===false?'':'checked'}> Lane markings</label>
        <small>Peeli pin apni jagah rahegi. Neelay handles se siray aur width badlein. Road ko beech se khisakayein.</small>`)
      for(const b of $('site-fields').querySelectorAll('[data-pin]'))b.onclick=()=>{
        track()
        if(b.dataset.pin==='full')Object.assign(e,{s0:0,s1:road.span,pin:'start'})
        else e.pin=b.dataset.pin
        edited()
      }
      $('markings').onchange=ev=>{track();e.markings=ev.target.checked;edited()}
      $('road-length').onchange=ev=>{
        const length=ev.target.valueAsNumber/factor()
        if(!(length>=.05&&length<=2000))return panel()
        track();Object.assign(e,resizeStreet(road,length));edited()
      }
      for(const key of ['s0','s1'])$(key).onchange=ev=>{
        const value=ev.target.valueAsNumber/factor()
        if(!Number.isFinite(value)||Math.abs(value)>2000||(key==='s0'?road.s1-value:value-road.s0)<.05)return panel()
        track();e[key]=value;edited()
      }
    }
    if(!context){
      $('site-fields').insertAdjacentHTML('afterbegin',`<div class="draw-modes"><button id="free" aria-pressed="${!rectangle}"><svg viewBox="0 0 100 55"><path d="M14 18L63 6L86 32L14 46Z"/></svg>Draw plot</button><button id="exact" aria-pressed="${rectangle}"><svg viewBox="0 0 100 55"><path d="M13 12H87V46H13Z M13 3V8 M87 3V8 M13 5H87"/></svg>Enter size</button></div>`)
      const sizes=$('site-fields').querySelector('details')
      sizes.open=rectangle
      $('free').onclick=()=>{rectangle=false;pan=false;render()}
      $('exact').onclick=()=>{rectangle=true;pan=false;render();$('rect-w').select()}
      if(line&&plot.closed){
        $('site-fields').insertAdjacentHTML('beforeend','<button id="split-side">Split side at midpoint</button><button id="reverse-sides">Reverse plot direction</button>')
        $('reverse-sides').onclick=()=>{
          track();reversePlot(plot);edge=plot.edges.length-1-edge
          selected=(plot.points.length-selected)%plot.points.length;edited()
        }
        $('split-side').onclick=()=>{
          track()
          const half=distance(...line)/2,next={...e,id:id()}
          if(plot.entrance>edge)plot.entrance++
          if(street(e)){
            const {s0,s1}=anchors(e,2*half)
            Object.assign(e,{s0,s1:Math.min(s1,half)})
            Object.assign(next,{s0:Math.max(0,s0-half),s1:s1-half})
            if(s1<=half)Object.assign(next,newEdge())
            if(s0>=half){Object.assign(e,newEdge());if(plot.entrance===edge)plot.entrance=edge+1}
          }
          plot.points.splice(edge+1,0,along(...line,half))
          plot.edges.splice(edge+1,0,next)
          edited()
        }
      }
    }
    const on=(key,ev,fn)=>{if($(key))$(key)[ev]=fn}
    on('corner-list','onchange',e=>{selected=+e.target.value;edge=Math.min(selected,lines().length-1);render()})
    for(const [j,key] of ['corner-x','corner-z'].entries())on(key,'onchange',e=>{if(e.target.value===''||!e.target.validity.valid)return;track();p[j]=round(+e.target.value/factor());edited()})
    on('side-length','onchange',e=>{if(!(e.target.value>0)||distance(...line)<.001)return;track();plot.points[(edge+1)%plot.points.length]=along(...line,+e.target.value/factor()).map(round);edited()})
    on('rectangle','onclick',()=>{const w=+$('rect-w').value/factor(),d=+$('rect-d').value/factor();if(w<=0||d<=0)return;track();rememberRemoved(plot.edges);plot.points=[[0,0],[w,0],[w,d],[0,d]];plot.closed=true;plot.edges=plot.points.map(newEdge);plot.entrance=null;edge=selected=0;fit();edited()})
    on('edge-list','onchange',ev=>{edge=+ev.target.value;render()})
    on('edge-context','onchange',ev=>setUse(edge,ev.target.value))
    on('road-width','onchange',ev=>{if(!ev.target.validity.valid||ev.target.value!==''&&!(+ev.target.value>0))return;track();e.width=ev.target.value===''?null:+ev.target.value/factor();edited()})
    on('neighbour-height','onchange',ev=>{if(ev.target.validity.valid){track();e.height=ev.target.value?+ev.target.value:null;edited()}})
    on('entry-side','onclick',()=>{track();plot.entrance=edge;edited()})
    on('north','onchange',ev=>{if(!ev.target.validity.valid)return;track();plot.north=+ev.target.value;edited()})
  }
  function render() {
    const b=bounds(plot.points),err=boundaryError(plot.points,plot.closed)
    $('site-size').textContent=plot.points.length?show(b.w)+' × '+show(b.d)+' '+plot.unit+(plot.closed?'   ·   '+format(Math.abs(signedArea(plot.points))*factor()**2)+' '+plot.unit+'²':''):'No corners placed'
    $('site-error').textContent=err||(context?(hasEntrance()?'Entrance on side '+(plot.entrance+1):'Next par main gate ki side chunein.'):'Closed boundary')
    $('site-error').classList.toggle('err',!!err&&plot.closed)
    $('site-unit').value=plot.unit;$('plot-undo').disabled=!undo.length;$('plot-redo').disabled=!redo.length
    $('remove-point').disabled=!plot.points.length;$('remove-point').hidden=context;$('plot-snap').hidden=context
    $('plot-pan').classList.toggle('active',pan);$('plot-snap').setAttribute('aria-pressed',String(plot.snap));$('plot-snap').classList.toggle('active',plot.snap)
    $('wizard-next').disabled=!!err
    if(plot.removedContexts?.length)$('site-error').textContent+=' · Removed side context to review: '+plot.removedContexts.join(', ');panel();draw()
  }
  $('site-unit').onchange=e=>{plot.unit=e.target.value;edited()}
  $('plot-snap').onclick=()=>{plot.snap=!plot.snap;edited()}
  $('plot-pan').onclick=()=>{pan=!pan;render()}
  $('fit-plot').onclick=fit;$('zoom-in').onclick=()=>zoom(.8);$('zoom-out').onclick=()=>zoom(1.25)
  $('plot-undo').onclick=()=>restore(undo,redo);$('plot-redo').onclick=()=>restore(redo,undo)
  $('remove-point').onclick=()=>{track();if(plot.closed)rememberRemoved(plot.edges.slice(-2));else rememberRemoved(plot.edges.slice(-2,-1));plot.points.pop();plot.edges.pop();if(plot.edges.length)plot.edges[plot.edges.length-1]=newEdge();plot.closed=false;if(plot.entrance>=plot.points.length)plot.entrance=null;edited()}
  svg.onwheel=e=>{e.preventDefault();zoom(e.deltaY>0?1.12:1/1.12,svgPoint(svg,e))}
  svg.onpointerdown=e=>{
    if(gesture)return
    const corner=e.target.closest('[data-point]'),side=e.target.closest('[data-edge]'),start=svgPoint(svg,e)
    gesture={pointer:e.pointerId,start,screen:[e.clientX,e.clientY],view:view.slice(),idx:corner?+corner.dataset.point:null,edge:side?+side.dataset.edge:null,pan:spacePan()||pan||e.button===1,dragged:false}
    const part=e.target.closest('[data-road]')?.dataset.road
    if(context&&!gesture.pan&&part){gesture.road=frontages(plot)[gesture.edge];gesture.part=part}
    if(!context&&!gesture.pan&&!plot.points.length)gesture.box=true
    svg.setPointerCapture(e.pointerId)
  }
  svg.onpointermove=e=>{
    if(!gesture){cursor=local(e);draw();return}
    if(gesture.pointer!==e.pointerId)return
    const scale=svg.getScreenCTM().a,dx=e.clientX-gesture.screen[0],dz=e.clientY-gesture.screen[1]
    if(Math.hypot(dx,dz)<4&&!gesture.dragged)return
    if(gesture.road){
      if(!gesture.dragged)track()
      edge=gesture.edge
      Object.assign(plot.edges[edge],dragStreet(gesture.road,gesture.part,dx/scale,dz/scale))
      draw()
    }else if(gesture.box){
      const [a,b]=gesture.start,[x,z]=local(e)
      if(!gesture.dragged)track()
      plot.points=[[a,b],[x,b],[x,z],[a,z]]
      plot.closed=true;plot.edges=plot.points.map(newEdge);draw()
    }else if(gesture.pan||gesture.idx===null){setView([gesture.view[0]-dx/scale,gesture.view[1]-dz/scale,...gesture.view.slice(2)])}
    else if(gesture.idx!==null&&!context){if(!gesture.dragged)track();selected=gesture.idx;plot.points[selected]=local(e);draw()}
    gesture.dragged=true
  }
  svg.onpointerleave=()=>{cursor=null;if(!gesture)draw()}
  svg.onpointerup=e=>{
    if(!gesture||e.pointerId!==gesture.pointer)return
    const g=gesture;gesture=null;cursor=null
    if(!g.pan&&!g.dragged){
      if(!context&&g.idx!==null){selected=g.idx;edge=Math.min(selected,Math.max(0,lines().length-1));if(!plot.closed&&g.idx===0&&plot.points.length>=3){track();plot.closed=true}}
      else if(g.edge!==null&&(context||plot.closed))edge=g.edge
      else if(!context&&!plot.closed){track();plot.points.push(local(e));plot.edges.push(newEdge());selected=plot.points.length-1;edge=Math.max(0,selected-1)}
    }
    edited()
    if(!context&&g.edge!=null&&!g.dragged)$('side-length')?.select()
  }
  svg.onpointercancel=()=>{if(gesture?.dragged&&(gesture.road||gesture.box||gesture.idx!==null)&&!gesture.pan)restore(undo,redo);gesture=null;draw()}
  const clearPinch=pinchViewport(svg,()=>view,setView,()=>svg.onpointercancel())
  const resize=new ResizeObserver(draw);resize.observe(svg)
  fit();render()
  return {hasEntrance,chooseEntrance,setContext(value){context=value;pan=false;render();if(value)fit()},fit,destroy(){clearPinch();resize.disconnect()}}
}
