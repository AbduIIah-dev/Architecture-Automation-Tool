import './editor.css'
import {createSite,outline,edges,validate} from './site.js'
const $=id=>document.getElementById(id)
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const id=()=>crypto.randomUUID()
const initial=()=>createSite({name:'Untitled workspace',use:'Commercial office',width:24,depth:18,shape:'rect',road:'North',briefs:['','','']})
let archive
try{archive=JSON.parse(localStorage.getItem('cedar-sites-v2'))}catch{}
if(!archive?.list?.[archive.active]){const k=id();archive={active:k,list:{[k]:initial()}}}
let m=archive.list[archive.active],level=0,selection=null,tool=null,mode='plan',world,loading,drag,step=1
const history=[]
const floor=()=>m.floors[level]
const items=()=>[...floor().items,...(m.core?[m.core]:[])]
const picked=()=>items().find(v=>v.id===selection)
const snap=n=>Math.round(n*4)/4
function notice(message,error=false){$('hint').textContent=message;$('hint').classList.toggle('err',error)}
function save(){try{localStorage.setItem('cedar-sites-v2',JSON.stringify(archive));$('saveState').textContent='Saved on this device';return true}catch{$('saveState').textContent='Device storage unavailable';return false}}
function commit(fn){
 const previous=structuredClone(m)
 try{fn();history.push(previous);if(history.length>40)history.shift();save();world?.build();render();return true}
 catch(e){notice(e.message,true);return false}
}
function nav(el,values,action){
 $(el).replaceChildren(...values.map(([title,key,active])=>{const b=document.createElement('button');b.textContent=title;b.classList.toggle('active',active);b.onclick=()=>action(key);return b}))
}
function render(){
 $('name').textContent=m.name;$('use').textContent=m.use;$('brief').value=floor().brief
 $('projects').innerHTML=Object.entries(archive.list).map(([k,p])=>'<option value="'+esc(k)+'">'+esc(p.name)+'</option>').join('');$('projects').value=archive.active
 nav('levels',m.floors.map((f,i)=>[f.name,i,i===level]),i=>{level=i;selection=null;tool=null;world?.setView(mode,i);render()})
 nav('objects',items().map(r=>[r.name,r.id,r.id===selection]),k=>{selection=k;tool=null;render()})
 $('undo').disabled=!history.length
 document.querySelectorAll('[data-mode]').forEach(b=>b.classList.toggle('active',b.dataset.mode===mode))
 document.querySelectorAll('[data-add]').forEach(b=>{b.classList.toggle('active',tool===b.dataset.add);b.disabled=mode!=='plan'||b.dataset.add==='stair'&&(!!m.core||m.floors.length<2)})
 $('drawing').hidden=mode!=='plan';$('world').hidden=mode==='plan';$('whole').hidden=mode!=='orbit';$('walkcontrols').hidden=mode!=='walk'
 draw();inspector()
 notice(tool?'Click the plan to place the top-left corner. The grid snaps to 0.25 m.':mode==='plan'?'Select an object to edit it. Drag it on the plan to move it.':mode==='walk'?'W/S to walk, A/D to sidestep. Drag to look around or use the arrow controls.':'Drag to orbit. Scroll or pinch to zoom.')
}
function draw(){
 const svg=$('drawing'),w=m.width,d=m.depth
 svg.setAttribute('viewBox',[-3,-3,w+6,d+6].join(' '))
 let body='<defs><pattern id="grid" width="1" height="1" patternUnits="userSpaceOnUse"><circle cx=".5" cy=".5" r=".035" fill="#9aa99a"/></pattern></defs>'
 const polygon=outline(m).map(p=>p.join(',')).join(' ')
 body+='<polygon points="'+polygon+'" fill="#fafaf2"/><polygon points="'+polygon+'" fill="url(#grid)"/>'
 const text=(x,z,t,size=.48)=>'<text x="'+x+'" y="'+z+'" font-size="'+size+'" fill="#365643" text-anchor="middle" pointer-events="none">'+esc(t)+'</text>'
 for(const r of items()){
 const selected=r.id===selection,color=selected?'#a2cbb3':r.type==='stair'?'#cbbbb0':'#dbe7d9'
 body+='<g data-id="'+r.id+'"><rect x="'+(r.x-(r.w?0:.25))+'" y="'+(r.z-(r.d?0:.25))+'" width="'+(r.w||.5)+'" height="'+(r.d||.5)+'" fill="'+color+'"/>'
 if(r.type==='stair')for(let j=0;j<24;j++)body+='<path d="M '+r.x+' '+(r.z+1+j/3)+' h 4" stroke="#9c8976" stroke-width=".045"/>'
 body+='</g>'+text(r.x+r.w/2,r.z+r.d/2,r.name,Math.min(.48,(r.w||4)*1.45/Math.max(1,r.name.length)))
 }
 for(const s of edges(m,level))body+='<line x1="'+s.x+'" y1="'+s.z+'" x2="'+s.a+'" y2="'+s.b+'" stroke="'+(s.exterior?'#294c3b':'#456b53')+'" stroke-width=".15" pointer-events="none"/>'
 body+=text(w/2,-1.05,w+' m')+text(-1.3,d/2,d+' m',.45)
 const l=m.shape==='L'?.25:.5
 const road={North:[w/2,-.3],East:[w+1,d*l],South:[w*l,d+1],West:[-1,d*.65]}[m.road]
 body+=text(...road,m.road.toUpperCase()+' ROAD',.36)
 svg.innerHTML=body
}
const input=(title,key,value,type='number')=>'<label>'+title+'<input name="'+key+'" type="'+type+'" '+(type==='number'?'step=".05" required':'maxlength="60" required')+' value="'+esc(value)+'"></label>'
const select=(title,key,options,value)=>'<label>'+title+'<select name="'+key+'">'+options.map(v=>'<option '+(v===value?'selected':'')+'>'+v+'</option>').join('')+'</select></label>'
function inspector(){
 const el=$('details'),r=picked()
 if(!r){
 el.innerHTML='<h2>Site overview</h2><dl><dt>Plot shape</dt><dd>'+(m.shape==='L'?'L-shaped':'Rectangular')+'</dd><dt>Footprint</dt><dd>'+m.width*m.depth*(m.shape==='L'?.75:1)+' m²</dd><dt>Road</dt><dd>'+m.road+'</dd><dt>Levels</dt><dd>'+m.floors.length+'</dd></dl><h3>'+esc(floor().name)+'</h3><p>'+esc(floor().brief||'No requirements entered for this level.')+'</p>';return}
 let fields=input('Object name','name',r.name,'text')+'<div class="pair">'+input('X · m','x',r.x)+input('Y on plan · m','z',r.z)+'</div>'
 if(r.type==='room')fields+='<div class="pair">'+input('Width · m','w',r.w)+input('Depth · m','d',r.d)+'</div>'
 if(r.type==='wall')fields+=select('Direction','axis',['Horizontal','Vertical'],r.w?'Horizontal':'Vertical')+input('Length · m','length',r.w||r.d)
 if(r.door){fields+='<h3>Door opening</h3>';if(r.type==='room')fields+=select('Wall','side',['North','South','East','West'],r.door.side)
 fields+=input('Centre from wall start · m','at',r.door.at)+input('Opening width · m','size',r.door.size)}
 el.innerHTML='<h2>'+esc(r.name)+'</h2><form id="props">'+fields+'<button class="primary">Apply changes</button></form>'+(r.type==='stair'?'<p>This stair core connects all levels.</p>':'<button id="door">'+(r.door?'Remove door':'Add door')+'</button>')+'<button id="remove">Remove object</button>'
 $('props').onsubmit=e=>{e.preventDefault();const data=new FormData(e.target),n=k=>Number(data.get(k)),next={...r,name:data.get('name').trim(),x:n('x'),z:n('z')}
 if(!next.name){notice('Give the object a name.',true);return}
 if(r.type==='room'){next.w=n('w');next.d=n('d')}
 if(r.type==='wall'){next.w=data.get('axis')==='Horizontal'?n('length'):0;next.d=next.w?0:n('length')}
 if(r.door)next.door={at:n('at'),size:n('size'),side:data.get('side')||'North'}
 update(next)}
 if($('door'))$('door').onclick=()=>update({...r,door:r.door?null:{side:'North',size:1,at:(r.w||r.d)/2}})
 $('remove').onclick=()=>commit(()=>{if(r.type==='stair')m.core=null;else floor().items=floor().items.filter(a=>a.id!==r.id);selection=null})
}
$('drawing').onpointermove=e=>{
 if(!drag)return
 const p=point(e),g=$('drawing').querySelector('[data-id="'+drag.r.id+'"]')
 g?.setAttribute('transform','translate('+(p.x-drag.start.x)+' '+(p.z-drag.start.z)+')')
}
function update(r){return commit(()=>{validate(m,level,r);if(r.type==='stair')m.core=r;else floor().items[floor().items.findIndex(v=>v.id===r.id)]=r})}
function point(e){const p=new DOMPoint(e.clientX,e.clientY).matrixTransform($('drawing').getScreenCTM().inverse());return {x:snap(p.x),z:snap(p.y)}}
$('drawing').onpointerdown=e=>{
 const p=point(e)
 if(tool){
 const r={id:id(),type:tool,name:({room:'Room',wall:'Wall',stair:'Stair core'})[tool],...p,w:4,d:tool==='room'?3:tool==='wall'?0:10,door:tool==='room'?{side:'North',at:2,size:1}:null}
 commit(()=>{validate(m,level,r);if(tool==='stair')m.core=r;else floor().items.push(r);selection=r.id;tool=null});return
 }
 selection=e.target.closest('[data-id]')?.dataset.id??null
 const r=picked();if(r){drag={r,start:p};$('drawing').setPointerCapture(e.pointerId)}render()
}
$('drawing').onpointerup=e=>{if(!drag)return;const {r,start}=drag,p=point(e);drag=null;if(p.x!==start.x||p.z!==start.z){if(!update({...r,x:snap(r.x+p.x-start.x),z:snap(r.z+p.z-start.z)}))draw()}else draw()}
$('drawing').onpointercancel=()=>{drag=null;draw()}
document.querySelectorAll('[data-add]').forEach(b=>b.onclick=()=>{tool=tool===b.dataset.add?null:b.dataset.add;render()})
$('undo').onclick=()=>{Object.assign(m,history.pop());selection=null;tool=null;save();world?.build();render()}
$('brief').onchange=e=>commit(()=>{floor().brief=e.target.value})
$('projects').onchange=e=>{archive.active=e.target.value;if(save())location.reload();else archive.active=Object.keys(archive.list).find(k=>archive.list[k]===m)}
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=async()=>{
 mode=b.dataset.mode;tool=null;render()
 if(mode!=='plan'&&!world){try{loading??=import('./world.js');const {createWorld}=await loading;world??=createWorld($('world'),m,i=>{level=i;selection=null;render()})}
 catch{mode='plan';render();notice('3D needs a browser with WebGL2 enabled.',true);return}}
 world?.setView(mode,level)
})
$('whole').onclick=e=>e.target.textContent=world.whole()?'Isolate level':'Show all levels'
$('eye').onclick=e=>e.target.textContent=world.camera()?'Third-person view':'Eye-level view'
for(const ev of ['keydown','keyup'])window.addEventListener(ev,e=>{if(mode==='walk'&&!e.target.matches('input,textarea,select')&&['a','d','w','s','ArrowLeft','ArrowRight','ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();world?.key(e.key,ev==='keydown')}})
document.querySelectorAll('[data-key]').forEach(b=>{b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);world?.key(b.dataset.key,true)};b.onpointerup=b.onpointercancel=()=>world?.key(b.dataset.key,false)})
function wizardStep(n){step=n;$('step1').hidden=n!==1;$('step2').hidden=n!==2;$('back').hidden=n===1;$('next').textContent=n===1?'Next · Floor requirements':'Create blank building'}
$('new').onclick=()=>{$('setup').reset();$('briefs').replaceChildren();wizardStep(1);$('wizard').showModal()}
$('close').onclick=()=>$('wizard').close()
$('back').onclick=()=>wizardStep(1)
$('setup').onsubmit=e=>{
 e.preventDefault();const data=new FormData(e.target)
 if(step===1){const prior=[...$('briefs').querySelectorAll('textarea')].map(t=>t.value)
 $('briefs').innerHTML=Array.from({length:Number(data.get('count'))},(_,i)=>'<label>'+(i?'Level '+i:'Ground floor')+'<textarea maxlength="1200" placeholder="Required spaces and uses">'+esc(prior[i]||'')+'</textarea></label>').join('');wizardStep(2);return}
 try{const project=createSite({name:data.get('name'),use:data.get('use'),width:Number(data.get('width')),depth:Number(data.get('depth')),road:data.get('road'),shape:data.get('shape'),briefs:[...$('briefs').querySelectorAll('textarea')].map(t=>t.value)})
 const k=id(),previous=archive.active;archive.list[k]=project;archive.active=k;if(save())location.reload();else{delete archive.list[k];archive.active=previous;throw Error('Browser storage is unavailable.')}}
 catch(err){$('wizard').close();notice(err.message,true)}
}
render()
