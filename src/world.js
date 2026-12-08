import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {W,D,H,walls,flight,furnishing,advance} from './model.js'

import {edges,slabs,siteFlight,advanceSite,spawnSite} from './site.js'

function timber(){
 const c=document.createElement('canvas');c.width=512;c.height=256
 const g=c.getContext('2d');let seed=9
 const random=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296)
 for(let row=0;row<8;row++){
  for(let col=-1;col<3;col++){
   const x=col*256+(row%2)*128,y=row*32
   g.fillStyle='hsl(33 34% '+(61+random()*8)+'%)';g.fillRect(x,y,255,31)
   for(let k=0;k<36;k++){g.fillStyle='rgba(81,48,21,.08)';g.fillRect(x+random()*230,y+random()*31,12+random()*68,.6)}
  }
 }
 const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(3,2);t.colorSpace=T.SRGBColorSpace;return t
}
export function createWorld(el,model,onFloor){
 const custom=model.version===2,width=custom?model.width:W,depth=custom?model.depth:D
 const segmentCache=[]
 const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'})
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.22;el.append(renderer.domElement)
 const scene=new T.Scene();scene.background=new T.Color('#e4ece9');scene.fog=new T.FogExp2('#e4ece9',.013)
 const cam=new T.PerspectiveCamera(53,1,.04,180), orbit=new OrbitControls(cam,renderer.domElement)
 orbit.enableDamping=true;orbit.maxPolarAngle=Math.PI*.48;orbit.maxDistance=Math.max(65,width*3,depth*3);orbit.minDistance=4
 scene.add(new T.HemisphereLight(0xfffbeb,0xb6b5aa,2.1))
 const sun=new T.DirectionalLight(0xffebcc,3.1);sun.position.set(-8,19,14);sun.target.position.set(10,3,6);scene.add(sun,sun.target)
 sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-22,right:22,top:22,bottom:-22});sun.shadow.normalBias=.035
 const materials=new Map(),wood=timber()
 function mat(color){if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial(color==='wood'?{map:wood,roughness:.71}:{color,roughness:.75}));return materials.get(color)}
 const cube=new T.BoxGeometry(1,1,1),ball=new T.SphereGeometry(.5,12,10)
 function mesh(group,geo,x,y,z,w,h,d,color){
  const m=new T.Mesh(geo,mat(color));m.position.set(x,y,z);m.scale.set(w,h,d);m.castShadow=m.receiveShadow=true;group.add(m);return m
 }
 const box=(g,x,y,z,w,h,d,c)=>mesh(g,cube,x,y,z,w,h,d,c)
 const egg=(g,x,y,z,w,h,d,c)=>mesh(g,ball,x,y,z,w,h,d,c)
 box(scene,width/2,-.22,depth/2,width+70,.2,depth+70,'#b5c6af')
 for(let i=0;i<12;i++){
  const x=-4+(i%6)*6,z=i<6?-5:depth+5
  box(scene,x,1,z,.25,2,.25,'#776247');egg(scene,x,3,z,2.3,3,2.5,'#759675')
 }
 const glass=new T.MeshPhysicalMaterial({color:0xc2e2df,transparent:true,opacity:.16,roughness:.13,metalness:.15,depthWrite:false})
 function furniture(g,it){
  const {x,z,w,d,h,type}=it
  if(type==='plant'){box(g,x,.22,z,w,.45,d,'#cabda7');for(let k=0;k<7;k++){const a=k*2.4;const leaf=egg(g,x+Math.cos(a)*.14,.65+k*.045,z+Math.sin(a)*.13,.19,.53,.17,'#486c43');leaf.rotation.z=Math.cos(a)*.5}return}
  if(type==='sofa'||type==='chair'){
   const col=type==='sofa'?'#819b87':'#526c64'
   box(g,x,h*.72,z,w,h*.58,d,col);box(g,x,h+.18,z+d*.43,w,.5,.13,col)
   for(const side of [-1,1])box(g,x+side*w*.39,h*.21,z,.09,h*.42,d*.82,'#534f42')
   return
  }
  box(g,x,h-.05,z,w,.1,d,'wood')
  if(type==='counter')box(g,x,h*.46,z,w*.94,h*.92,d*.93,'#a78a65')
  else for(const a of [-1,1])for(const b of [-1,1])box(g,x+a*w*.42,h*.46,z+b*d*.36,.07,h*.92,.07,'#364542')
  if(type==='desk'){box(g,x,h+.16,z,.1,.32,.1,'#404845');box(g,x,h+.43,z,.78,.43,.055,'#293738')}
 }
 const floors=[],obstacles=[]
 function build(){
  for(const g of floors)scene.remove(g)
  floors.length=0;obstacles.length=0
  for(const [i,f] of model.floors.entries()){
   const g=new T.Group();floors.push(g);g.position.y=i*H;scene.add(g)
   if(custom){for(const tile of slabs(model))box(g,tile.x,-.08,tile.z,tile.w,.16,tile.d,'wood')}else{box(g,7.5,-.08,D/2,15,.16,D,'wood');box(g,17,-.08,1,4,.16,2,'wood');box(g,17,-.08,11.5,4,.16,3,'wood')}
   segmentCache[i]=custom?edges(model,i):walls(f)
   for(const s of segmentCache[i]){
    const horizontal=s.z===s.b,len=Math.abs(s.a-s.x)+Math.abs(s.b-s.z)
    const piece=(y,h,c,width=len,off=0)=>box(g,(s.x+s.a)/2+(horizontal?off:0),y,(s.z+s.b)/2+(horizontal?0:off),horizontal?width:.13,h,horizontal?.13:width,c)
    if(s.exterior){
     piece(.37,.74,'#ddd9c9');piece(H-.24,.48,'#dedfd2')
     const pane=piece(2,2.52,'#aecdc4');pane.material=glass;pane.castShadow=false
     for(let k=0;k<len;k+=2)piece(2,2.52,'#38564e',.09,k-len/2)
    }else{piece(1.38,2.76,'#e7e0d1');piece(.065,.13,'#988a74')}
   }
   for(const r of f.rooms??[]){
    const doorZ=r.z===0?r.d:r.z,c=r.x+r.door
    box(g,c,2.52,doorZ,r.width,.48,.13,'#e7e0d1')
    for(const side of [-1,1])box(g,c+side*r.width/2,1.14,doorZ,.08,2.28,.18,'wood')
    box(g,c,2.28,doorZ,r.width+.08,.08,.18,'wood')
    if(r.kind==='meeting'||r.kind==='lounge')box(g,r.x+3.5,.015,r.z+2.5,5.4,.03,3.5,'#c5c6b5')
    for(const item of furnishing(r))furniture(g,item)
    box(g,r.x+3.5,2.26,r.z===0?.13:D-.13,2.1,.78,.1,'#64887a')
   }
   if(i<model.floors.length-1&&(!custom||model.core)){
    const s=custom?siteFlight(model,i):flight(i)
    for(let n=0;n<24;n++){const z=s.z+(n+.5)*8/24*s.dir,y=(n+1)*H/24;box(g,s.x+1,y-.09,z,2,.18,8/24+.01,'wood')
     if(n%4===0)box(g,s.x+.08,y+.45,z,.055,.9,.055,'#48655c')}
    const rail=box(g,s.x+.08,H/2+.93,s.z+4*s.dir,.08,.08,Math.hypot(8,H),'#40594f');rail.rotation.x=-s.dir*Math.atan(H/8)
   }
   g.traverse(o=>{if(o.isMesh)obstacles.push(o)})
  }
 }
 build()
 const avatar=new T.Group();scene.add(avatar)
 egg(avatar,0,1.12,0,.48,.65,.31,'#2e6658');egg(avatar,0,1.63,0,.29,.36,.28,'#ab775a');egg(avatar,0,1.77,-.015,.3,.16,.28,'#3e352e')
 const limbs=[]
 for(const side of [-1,1]){
  const leg=new T.Group();avatar.add(leg);leg.position.set(.12*side,.89,0);egg(leg,0,-.39,0,.19,.8,.21,'#33424b');box(leg,0,-.81,.04,.19,.13,.31,'#303633')
  const arm=new T.Group();avatar.add(arm);arm.position.set(side*.255,1.34,0);egg(arm,0,-.17,0,.14,.35,.16,'#2e6658');egg(arm,0,-.42,0,.11,.29,.13,'#ab775a')
  limbs.push({leg,arm,side})
 }
 let mode='orbit',level=0,first=false,all=false,pos={x:1.1,y:0,z:6.5},yaw=Math.PI/2,last=performance.now(),phase=0
 const keys=new Set(), ray=new T.Raycaster()
 function visibility(){floors.forEach((g,i)=>g.visible=mode==='walk'||all||i===level);avatar.visible=mode==='walk'&&!first;orbit.enabled=mode==='orbit'}
 function setView(m,i){mode=m;level=i;keys.clear();if(m==='walk'){pos=custom?spawnSite(model,i):{x:1.1,y:i*H,z:6.5};yaw=Math.PI/2}else{const size=Math.max(width,depth);cam.position.set(width/2+size,i*H+size,depth/2+size);orbit.target.set(width/2,i*H+1,depth/2)}visibility()}
 function key(k,on){if(on)keys.add(k);else keys.delete(k)}
 window.addEventListener('blur',()=>keys.clear())
 const resize=new ResizeObserver(()=>{if(el.clientWidth&&el.clientHeight){renderer.setSize(el.clientWidth,el.clientHeight);cam.aspect=el.clientWidth/el.clientHeight;cam.updateProjectionMatrix()}});resize.observe(el)
 let drag=null
 renderer.domElement.onpointerdown=e=>{if(mode==='walk'){drag=e.clientX;renderer.domElement.setPointerCapture(e.pointerId)}}
 renderer.domElement.onpointermove=e=>{if(drag!==null){yaw-=(e.clientX-drag)*.008;drag=e.clientX}}
 renderer.domElement.onpointerup=renderer.domElement.onpointercancel=()=>drag=null
 const move=custom?(m,p,x,z)=>advanceSite(m,p,x,z,segmentCache):advance
 function frame(now){
  const dt=Math.min(.04,(now-last)/1000);last=now
  if(!el.clientWidth)return
  if(mode==='walk'){
   yaw+=((keys.has('ArrowLeft')?1:0)-(keys.has('ArrowRight')?1:0))*dt*2
   const f=Number(keys.has('w')||keys.has('ArrowUp'))-Number(keys.has('s')||keys.has('ArrowDown')),s=Number(keys.has('a'))-Number(keys.has('d'))
   const speed=dt*2.6/Math.max(1,Math.hypot(f,s))
   pos=move(model,pos,(f*Math.sin(yaw)+s*Math.cos(yaw))*speed,0);pos=move(model,pos,0,(f*Math.cos(yaw)-s*Math.sin(yaw))*speed)
   const i=Math.round(pos.y/H);if(i!==level){level=i;onFloor(i)}
   const marker=document.getElementById('location-dot')
   marker?.setAttribute('cx',pos.x);marker?.setAttribute('cy',pos.z)
   avatar.position.set(pos.x,pos.y,pos.z);avatar.rotation.y=yaw
   phase+=dt*9;for(const l of limbs){l.leg.rotation.x=(f||s)?Math.sin(phase)*.42*l.side:0;l.arm.rotation.x=-l.leg.rotation.x}
   const eye=new T.Vector3(pos.x,pos.y+1.6,pos.z),dir=new T.Vector3(Math.sin(yaw),0,Math.cos(yaw))
   if(first){cam.position.copy(eye);cam.lookAt(eye.clone().add(dir))}
   else{const back=dir.clone().multiplyScalar(-1).add(new T.Vector3(0,.23,0)).normalize();ray.set(eye,back);ray.far=2.7
    const hit=ray.intersectObjects(obstacles,false)[0];cam.position.copy(eye).addScaledVector(back,hit?Math.max(.12,hit.distance-.16):2.7);cam.lookAt(eye.clone().addScaledVector(dir,.45))}
  }else orbit.update()
  renderer.render(scene,cam)
 }
 renderer.setAnimationLoop(frame)
 return {setView,key,build:()=>{build();visibility()},camera:()=>{first=!first;visibility();return first},whole:()=>{all=!all;visibility();return all}}
}
