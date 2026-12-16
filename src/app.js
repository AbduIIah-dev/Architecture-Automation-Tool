import './style.css'
import {newProject,splitRooms,W,D,H,walls,editDoor,furnishing,flight} from './model.js'
const $=id=>document.getElementById(id)
const requested=new URLSearchParams(location.search).get('template')
let type=requested==='training'?'training':'software'
try{
 if(requested==='software'||requested==='training')localStorage.setItem('cedar-project',type)
 else if(localStorage.getItem('cedar-project')==='training')type='training'
}catch{}
document.querySelector('[data-template="'+type+'"]').setAttribute('aria-current','page')
let model=newProject(type),level=0,selected=0,mode='plan',world
try{
 const stored=JSON.parse(localStorage.getItem('cedar-v1-'+type)??(type==='software'?localStorage.getItem('cedar-v1'):null))
 if(Array.isArray(stored))model.floors.forEach((f,i)=>f.rooms.forEach((r,j)=>{
  const data=stored[i]?.[j]
  if(j%2===0&&Number.isFinite(data?.roomWidth))splitRooms(f,j,data.roomWidth)
  if(data&&Number.isFinite(data.width))r.width=Math.min(2.4,Math.max(.85,data.width))
  editDoor(r,typeof data==='number'?data:data?.door)
 }))
}catch{}
const f=()=>model.floors[level],r=()=>f().rooms[selected]
function button(name,active,click){const b=document.createElement('button');b.textContent=name;b.classList.toggle('active',active);b.onclick=click;return b}
function plan(){
 const rect=(x,z,w,h,fill,extra='')=>'<rect x="'+x+'" y="'+z+'" width="'+w+'" height="'+h+'" fill="'+fill+'" '+extra+'/>'
 const txt=(x,z,t,size=.31)=>'<text x="'+x+'" y="'+z+'" text-anchor="middle" font-size="'+size+'" font-family="Arial" fill="#24443a">'+t+'</text>'
 let data=rect(0,0,W,D,'#f5f2e9')
 for(const [j,room] of f().rooms.entries()){
  data+=rect(room.x,room.z,room.w,room.d,j===selected?'#c6e4d4':'#e4eae0','data-room="'+j+'"')
  for(const it of furnishing(room))data+=rect(it.x-it.w/2,it.z-it.d/2,it.w,it.d,it.type==='plant'?'#739678':'#bbac91','pointer-events="none" rx=".07"')
  data+=txt(room.x+room.w/2,room.z+4.48,room.name)
 }
 for(const s of walls(f()))data+='<line x1="'+s.x+'" y1="'+s.z+'" x2="'+s.a+'" y2="'+s.b+'" stroke="#354c42" stroke-width=".115"/>'
 for(const room of f().rooms){
  const x=room.x+room.door-room.width/2,z=room.z===0?5:8,sign=room.z===0?-1:1
  data+='<path d="M '+x+' '+z+' v '+sign*room.width+' A '+room.width+' '+room.width+' 0 0 '+(sign<0?1:0)+' '+(x+room.width)+' '+z+'" fill="none" stroke="#759786" stroke-width=".045"/>'
 }
 for(const i of [level-1,level].filter(i=>i>=0&&i<model.floors.length-1)){const s=flight(i);data+=rect(s.x,2,2,8,'#d5d8ce');for(let n=0;n<24;n++)data+=rect(s.x,2+n/3,2,.025,'#849487')}
 data+=txt(7,6.68,'MAIN CORRIDOR',.27)+txt(16.9,11.4,'STAIR HALL',.27)+txt(9.5,-.55,'19.00 m',.32)+txt(9.5,14.02,'Floor elevation  +'+(level*H).toFixed(2)+' m',.3)
 $('plan').innerHTML='<svg viewBox="-2 -1.5 23 16.4" role="img" aria-label="Dimensioned floor plan">'+data+'</svg>'
 $('plan').querySelectorAll('[data-room]').forEach(el=>el.onclick=()=>{selected=Number(el.dataset.room);render()})
}
function render(){
 $('levels').replaceChildren(...model.floors.map((floor,i)=>button('0'+i+'   '+floor.name,i===level,()=>{level=i;selected=0;world?.setView(mode,level);render()})))
 $('rooms').replaceChildren(...f().rooms.map((room,j)=>button(room.name,j===selected,()=>{selected=j;render()})))
 $('project').textContent=model.name;$('use').textContent=model.use+' · '+model.floors.length+' levels';$('title').textContent=f().name
 $('minimap').querySelector('path').setAttribute('d',walls(f()).map(s=>'M'+s.x+' '+s.z+'L'+s.a+' '+s.b).join(' '))
 $('roomwidth').value=r().w;$('roomwidthval').textContent=r().w.toFixed(2)+' m'
 $('roomtitle').textContent=r().name;$('offset').textContent=r().door.toFixed(2)+' m'
 $('slider').min=r().width/2+.3;$('slider').max=r().w-r().width/2-.3;$('slider').value=r().door
 $('width').value=r().width;$('widthval').textContent=r().width.toFixed(2)+' m'
 $('readout').textContent=(r().w*r().d).toFixed(2)+' m² room · '+r().width.toFixed(2)+' m opening · '+H+' m floor height'
 $('help').textContent=mode==='walk'?'W/S to walk, A/D to sidestep, arrows to steer. Drag to look around.':mode==='orbit'?'Drag to orbit. Scroll or pinch to zoom.':'Adjust a room or its door. The adjoining room shares the moving wall.'
 document.querySelectorAll('[data-mode]').forEach(b=>b.classList.toggle('active',b.dataset.mode===mode))
 $('plan').hidden=mode!=='plan';$('world').hidden=mode==='plan';$('controls').hidden=mode!=='walk'
 $('whole').hidden=mode!=='orbit';$('minimap').toggleAttribute('hidden',mode!=='walk')
 if(mode==='plan')plan()
}
const whole=button('Show all floors',false,()=>{const all=world.whole();whole.textContent=all?'Isolate floor':'Show all floors'});whole.id='whole';whole.style.cssText='position:absolute;bottom:12px;right:12px';$('stage').append(whole)
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=async()=>{
 mode=b.dataset.mode;render()
 if(mode!=='plan'&&!world){try{const {createWorld}=await import('./world.js');world??=createWorld($('world'),model,i=>{level=i;selected=0;render()})}catch{mode='plan';render();$('status').textContent='3D requires WebGL2. Enable hardware acceleration or try a compatible browser.';return}}
 world?.setView(mode,level)
})
$('slider').oninput=e=>{dirty=true;editDoor(r(),Number(e.target.value));world?.build();render()}
$('width').oninput=e=>{dirty=true;r().width=Number(e.target.value);editDoor(r(),r().door);world?.build();render()}
$('roomwidth').oninput=e=>{dirty=true;splitRooms(f(),selected,Number(e.target.value));world?.build();render()}
$('template').addEventListener('click',e=>{
 const link=e.target.closest('[data-template]')
 if(!link)return
 if(link.dataset.template===type&&!e.ctrlKey&&!e.metaKey){e.preventDefault();return}
 try{save()}catch{if(dirty){e.preventDefault();$('status').textContent='Your edits could not be saved on this device.'}}
})
let dirty=false
function save(){localStorage.setItem('cedar-v1-'+type,JSON.stringify(model.floors.map(f=>f.rooms.map(r=>({door:r.door,width:r.width,roomWidth:r.w})))));dirty=false}
$('save').onclick=()=>{try{save();$('status').textContent='Model edits saved on this device.'}catch{$('status').textContent='Browser storage unavailable.'}}
$('camera').onclick=e=>{e.target.textContent=world.camera()?'Third-person view':'Eye-level view'}
$('reset').onclick=()=>{level=0;world.setView('walk',0);render()}
for(const ev of ['keydown','keyup'])window.addEventListener(ev,e=>{if(mode==='walk'&&e.target.tagName!=='INPUT'&&['w','s','a','d','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();world?.key(e.key,ev==='keydown')}})
document.querySelectorAll('[data-key]').forEach(b=>{b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);world?.key(b.dataset.key,true)};b.onpointerup=b.onpointercancel=()=>world?.key(b.dataset.key,false)})
render()
