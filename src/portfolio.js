import {dayRoute,samplePath} from './study-environment.js'
import {planMarkup,planView} from './plan.js'
import {floorAreas} from './geometry.js'
import {geometryKey,rooms,desks,seats} from './study-checks.js'
import {esc} from './ui.js'
import {visitorRoute} from './public-route.js'

export function sheet(model,i,view=planView(model),highlight=[]){
  const layers={architecture:true,furniture:true}
  return '<svg viewBox="'+view.join(' ')+'">'+planMarkup(model,i,{layers,printing:true,alertIds:highlight})+'</svg>'
}
export function portfolio(m,baseline,images,video){
  const key=geometryKey(m)
  if(!baseline||!images.length)throw Error('Save a baseline and capture an orbit first.')
  const use=m.floors.map(f=>esc(f.brief)).join(' / ')
  const page=(name,content)=>`<article class="folio"><header><b>Cedar Studio</b><span>Concept study · ${key}</span></header><h2>${name}</h2>${content}<footer>Measured geometry in metres · Provisional plan · Site, structure and services need professional review</footer></article>`
  const cover=page('Building portfolio',`<h3>${use}</h3><p>${m.floors.length} floor(s) · ${m.plot.points.length} sides · North ${+m.plot.north}° · Entrance side ${+m.plot.entrance+1}</p><div class="folio-pair">${images.map(src=>'<img alt="Interactive model capture" src="'+src+'">').join('')}</div><p>${video?'Separate walkthrough · Cedar-'+key+'.webm':'Video not included'} · Based on saved floor uses and furnished zones. Floor quantities exclude double-counted fixtures. Daylight and occupancy are conceptual.</p>`)
  return cover+m.floors.map((f,i)=>{
    const a=floorAreas(m,i),base=baseline.floors[i],v=planView(m)
    const delta=base?desks(f)-desks(base):null
    const zones=Object.entries(rooms(f).reduce((o,r)=>{o[r.role||'room']=(o[r.role||'room']||0)+1;return o},{})).map(([k,n])=>esc(k)+' × '+n).join(' · ')
    return page(esc(f.name)+' · '+esc(f.brief),`<p>${zones}</p>
      <div class="folio-pair"><section><h3>Chosen baseline</h3>${base?sheet(baseline,i,v):'No earlier level'}</section><section><h3>Current revision</h3>${sheet(m,i,v)}</section></div>
      <p>${desks(f)} desks · ${seats(f)} seats · ${delta==null?'New level':(delta>=0?'+':'')+delta+' desks vs baseline'}</p>
      <p>Occupied ${(a.rooms+(a.openZones||0)).toFixed(1)} m² · circulation ${a.circulation.toFixed(1)} m² · unused ${a.unassigned.toFixed(1)} m². Verify access before fitting out spare space.</p>`)
  }).join('')
}
export const painted=()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok(true))))
export async function captureViews(app){
  const {mode,m}=app.state(),key=geometryKey(m)
  await app.view('orbit');await painted()
  const {world}=app.state()
  if(!world)throw Error('WebGL unavailable')
  const images=[world.capture()]
  if(m.plot.edges?.length)images.push(world.capture(true))
  await app.view(mode)
  if(key!==geometryKey(m))throw Error('Revision changed · capture again')
  return images
}
export async function recordWalk(app,signal,progress){
  const {m,i,mode}=app.state(),key=geometryKey(m)
  if(!window.VideoEncoder)throw Error('WebCodecs unavailable. Use Chrome on localhost.')
  const room=rooms(m.floors[i]).find(r=>visitorRoute(m,i,r))
  if(!room)throw Error('No reachable room for a walkthrough.')
  const path=dayRoute(m,i,{hour:9,people:1,officeClose:18,publicClose:23,destination:room.id})
  if(!path.length)throw Error(path.reason)
  const {BufferTarget,CanvasSource,Output,WebMOutputFormat}=await import('mediabunny')
  const target=new BufferTarget(),output=new Output({format:new WebMOutputFormat(),target})
  const canvas=document.createElement('canvas')
  canvas.width=960;canvas.height=540
  const ctx=canvas.getContext('2d',{alpha:false})
  const stream=new CanvasSource(canvas,{codec:'vp8',bitrate:2200000})
  const fps=12,count=6*fps
  output.addVideoTrack(stream,{frameRate:fps})
  await app.view('walk');await painted()
  const {world}=app.state()
  if(!world)throw Error('WebGL unavailable')
  try{
    await output.start()
    for(let n=0;n<count;n++){
      signal.throwIfAborted()
      if(app.state().mode!=='walk'||key!==geometryKey(m))throw Error('View changed. Start a new capture.')
      const d=n/count*path.length
      const frame=world.renderWalk(samplePath(path,d),samplePath(path,d+1.6),canvas.width/canvas.height)
      ctx.drawImage(frame,0,0,canvas.width,canvas.height)
      await stream.add(n/fps,1/fps)
      if(n%6===0){progress('Walkthrough · '+n+' / '+count+' frames');await new Promise(ok=>setTimeout(ok,0))}
    }
    await output.finalize()
    const link=document.createElement('a')
    link.href=URL.createObjectURL(new Blob([target.buffer],{type:'video/webm'}))
    link.download='Cedar-'+key+'.webm';link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),30000)
    return key
  }finally{
    if(output.state==='started')await output.cancel()
    if(app.state().mode==='walk')await app.view(mode)
  }
}
