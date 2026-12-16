import {floorStacks} from './design.js'
import {floorOutline} from './geometry.js'
import {catalogType,installFurniture,fitLounge,displayMaterial} from './interior-assets.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {buildStreet,signPanel} from './site-scene.js'
import {visitorRoute,visitorStop,siteEdges,floorRoute,streetApproach} from './public-route.js'
import {orbitLayout} from './orbit-layout.js'
import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {W,D,H,walls,flight,furnishing,advance} from './model.js'

import {edges,slabs,siteFlight,advanceSite,spawnSite} from './site.js'

import {bounds,distance,slabPaths,subtractPolygons} from './geometry.js'
import {doorApproach,positionFree,openingsOnPlan,spawnDesign,wallPieces} from './design.js'
import {network} from './services.js'
import {advanceDesign} from './walk.js'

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
// One repeat is a metre across on shape/extrusion UVs, including on an irregular slab.
function mineralFinish(ceiling){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=192
 const ctx=canvas.getContext('2d'),pixels=ctx.createImageData(192,192)
 let state=17
 for(let y=0;y<192;y++)for(let x=0;x<192;x++){
   state=(Math.imul(1664525,state)+1013904223)>>>0
   const shade=(ceiling?222:174)+(state/4294967296-.5)*(ceiling?10:23)-(x<2||y<2?(ceiling?16:20):0)
   const j=4*(192*y+x)
   pixels.data.set([shade+4,shade+2,shade-2,255],j)
 }
 ctx.putImageData(pixels,0,0)
 const map=new T.CanvasTexture(canvas);map.wrapS=map.wrapT=T.RepeatWrapping;map.colorSpace=T.SRGBColorSpace
 return new T.MeshStandardMaterial({map,roughness:ceiling?.96:.62,bumpMap:map,bumpScale:.007,side:T.DoubleSide})
}
export function createWorld(el,model,onFloor,hooks){
 const design=model.version===3,custom=design||model.version===2,width=custom?model.width:W,depth=custom?model.depth:D
 const site=()=>design?bounds(model.plot.points):{x:0,z:0,w:width,d:depth}
 const segmentCache=[]
 const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'})
 const gl=renderer.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info')
 const software=info&&/swiftshader|llvmpipe|software/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))
 renderer.setPixelRatio(Math.min(devicePixelRatio,software ? .85 : 1.6));renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;el.append(renderer.domElement)
 const scene=new T.Scene();scene.background=new T.Color('#e4ece9');scene.fog=new T.FogExp2('#e4ece9',Math.min(.013,.24/Math.max(width,depth)))
 const cam=new T.PerspectiveCamera(53,1,.04,180), orbit=new OrbitControls(cam,renderer.domElement)
 orbit.enableDamping=true;orbit.maxPolarAngle=Math.PI*.48;orbit.maxDistance=Math.max(65,width*3,depth*3);orbit.minDistance=4
 scene.add(new T.HemisphereLight(0xfffbeb,0x928474,1.6))
 const sun=new T.DirectionalLight(0xffebcc,3.1);sun.position.set(-8,19,14);sun.target.position.set(10,3,6);scene.add(sun,sun.target)
 sun.castShadow=true;sun.shadow.mapSize.set(software?512:1024,software?512:1024);Object.assign(sun.shadow.camera,{left:-22,right:22,top:22,bottom:-22});sun.shadow.normalBias=.035
 const materials=new Map(),wood=timber(),stoneFloor=mineralFinish(false),acousticCeiling=mineralFinish(true)
 const weaveData=new Uint8Array(16*16)
 for(let j=0;j<16;j++)for(let i=0;i<16;i++)weaveData[j*16+i]=((i%4<2)!==(j%4<2))?175:105
 const weave=new T.DataTexture(weaveData,16,16,T.RedFormat);weave.wrapS=weave.wrapT=T.RepeatWrapping;weave.repeat.set(28,18);weave.needsUpdate=true
 function mat(color){
  if(!materials.has(color)){
   const surface=color==='wood'?{map:wood,roughness:.71}:{color,roughness:.75}
   if(['#809b8d','#708b7f','#738f80','#657c77','#536c65'].includes(color))Object.assign(surface,{bumpMap:weave,bumpScale:.009,roughness:.95})
   if(['#48534f','#858c89','#364542'].includes(color))Object.assign(surface,{metalness:.55,roughness:.38})
   materials.set(color,new T.MeshStandardMaterial(surface))
  }
  return materials.get(color)
 }
 const keyboardCanvas=document.createElement('canvas');keyboardCanvas.width=256;keyboardCanvas.height=96
 const keyboard=keyboardCanvas.getContext('2d');keyboard.fillStyle='#64706e';keyboard.fillRect(0,0,256,96)
 keyboard.fillStyle='#242d30'
 for(let row=0;row<4;row++)for(let col=0;col<12;col++)keyboard.fillRect(3+col*21,3+row*23,17,18)
 const keymap=new T.CanvasTexture(keyboardCanvas);keymap.colorSpace=T.SRGBColorSpace
 materials.set('keyboard',new T.MeshStandardMaterial({map:keymap,roughness:.75}))
 materials.set('teaching-screen',displayMaterial(true));materials.set('student-screen',displayMaterial(false))
 const loader=new T.TextureLoader(),tabletop=mat('wood')
 for(const [slot,file] of [['map','color'],['roughnessMap','roughness']]){
   loader.load('./materials/wood-'+file+'.jpg',texture=>{
     if(slot==='map')texture.colorSpace=T.SRGBColorSpace
     tabletop[slot]=texture;tabletop.needsUpdate=true
   },undefined,()=>{})
 }
 const cube=new T.BoxGeometry(1,1,1),ball=new T.SphereGeometry(.5,12,10)
 function mesh(group,geo,x,y,z,w,h,d,color){
  const m=new T.Mesh(geo,mat(color));m.position.set(x,y,z);m.scale.set(w,h,d);m.castShadow=m.receiveShadow=true;group.add(m);return m
 }
 const box=(g,x,y,z,w,h,d,c)=>mesh(g,cube,x,y,z,w,h,d,c)
 const egg=(g,x,y,z,w,h,d,c)=>mesh(g,ball,x,y,z,w,h,d,c)
 box(scene,site().x+width/2,-.22,site().z+depth/2,width+70,.2,depth+70,'#b5c6af')
 for(let i=0;!design&&i<12;i++){
  const x=-4+(i%6)*6,z=i<6?-5:depth+5
  box(scene,x,1,z,.25,2,.25,'#776247');egg(scene,x,3,z,2.3,3,2.5,'#759675')
 }
 const glass=new T.MeshPhysicalMaterial({color:0xc2e2df,transparent:true,opacity:.16,roughness:.13,metalness:.15,depthWrite:false})
 const roundTop=new T.CylinderGeometry(.5,.5,1,36)
 const rounded=new RoundedBoxGeometry(1,1,1,software?1:2,.15)
 const cushion=(g,x,y,z,w,h,d,c)=>mesh(g,rounded,x,y,z,w,h,d,c)
 function furniture(g,it){
  const {x,z,w,d,h,type}=it
  if(it.name==='Teaching display'){
    if(it.projector){
      box(g,x,2.12,z,w+.1,.1,.14,'#394645')
      box(g,x,1.5,z,w,1.15,.04,'#f3f5ee')
      box(g,x,.92,z,w,.04,.05,'#455454')
      box(g,x,2.97,z+1.9,.08,.65,.08,'#455454')
      box(g,x,2.58,z+1.9,.42,.15,.3,'#e6e9e9')
      box(g,x,2.58,z+1.74,.1,.1,.04,'#394645')
      return
    }
    box(g,x,1.4,z,w,.96,.12,'#293434');box(g,x,1.4,z+.07,w*.94,.85,.02,'teaching-screen');return
  }
  if(type==='rack'){
   box(g,x,h/2,z,w,h,d,'#2b3940')
   for(let row=0;row<12;row++){
    const y=h*(.09+row*.075)
    box(g,x,y,z+d/2,w*.86,h*.062,.022,'#506069')
    box(g,x-w*.33,y,z+d/2+.012,.045,.018,.008,row%4?'#7ecdac':'#ffbf62')
   }
   return
  }
  if(['bed','couch','cabinet','shelf','wc','basin','stove'].includes(type)){
   const soft=type==='bed'||type==='couch';box(g,x,h/2,z,w,h,d,soft?'#89ada0':'#c1bba9');if(soft)box(g,x,h+.07,z+d*.28,w*.86,.14,d*.32,'#e8e7d6');return
  }
  if(type==='plant'){box(g,x,.22,z,w,.45,d,'#cabda7');for(let k=0;k<7;k++){const a=k*2.4;const leaf=egg(g,x+Math.cos(a)*.14,.65+k*.045,z+Math.sin(a)*.13,.19,.53,.17,'#486c43');leaf.rotation.z=Math.cos(a)*.5}return}
  if(type==='sofa'){
    box(g,x,.14,z,w*.93,.17,d*.92,'wood')
    for(let j=0;j<3;j++)cushion(g,x+(j-1)*w*.29,.38,z-.035,w*.285,.22,d*.77,'#809b8d')
    for(let j=0;j<3;j++){const back=cushion(g,x+(j-1)*w*.29,.68,z+d*.32,w*.285,.49,.15,'#708b7f');back.rotation.x=.11}
    for(const side of [-1,1])cushion(g,x+side*(w/2-.06),.47,z,.12,.46,d,'#738f80')
    return
  }
  if(type==='chair'&&it.name==='Task chair'){
    cushion(g,x,.45,z,w*.88,.11,d*.75,'#536c65')
    const back=cushion(g,x,.73,z+d*.34,w*.79,.47,.075,'#354741');back.rotation.x=.11
    box(g,x,.23,z,.07,.35,.07,'#858c89')
    for(let n=0;n<5;n++){
      const a=n*Math.PI*2/5,leg=box(g,x+Math.sin(a)*.12,.12,z+Math.cos(a)*.12,.04,.034,.235,'#48534f')
      leg.rotation.y=a;egg(g,x+Math.sin(a)*.23,.058,z+Math.cos(a)*.23,.084,.095,.084,'#343d3b')
    }
    for(const side of [-1,1]){
      box(g,x+side*w*.42,.53,z,.03,.2,.03,'#48534f')
      cushion(g,x+side*w*.42,.635,z,.067,.042,d*.44,'#354741')
    }
    return
  }
  if(type==='chair'){
    cushion(g,x,.45,z,w,.1,d,'#657c77')
    const back=cushion(g,x,.69,z+d*.42,w*.95,.47,.085,'#536c65');back.rotation.x=.09
    for(const a of [-1,1])for(const b of [-1,1])box(g,x+a*w*.37,.21,z+b*d*.37,.035,.42,.035,'#48534f')
    return
  }
  if(it.shape==='round')mesh(g,roundTop,x,h-.035,z,w,.07,d,'wood');else box(g,x,h-.05,z,w,.1,d,'wood')
  if(type==='counter'){
    box(g,x,h*.47,z,w*.94,h*.9,d*.85,'#886c54')
    for(let j=0;j<14;j++)box(g,x+w*(j/14-.46),h*.46,z+d*.44,.047,h*.80,.036,'wood')
    if(it.name==='Reception counter'){box(g,x+.32,h+.07,z,.24,.12,.16,'#35403c');const monitor=box(g,x+.32,h+.24,z,.48,.29,.03,'#324940');monitor.rotation.x=-.13}
  }
  else for(const a of [-1,1])for(const b of [-1,1])box(g,x+a*w*.42,h*.46,z+b*d*.36,.07,h*.92,.07,'#364542')
  if(it.laptop){
    box(g,x,h+.024,z,.37,.035,.25,'#858c89');box(g,x,h+.045,z-.025,.31,.008,.12,'keyboard')
    const screen=box(g,x,h+.15,z-.105,.37,.23,.014,'#333c3a');screen.rotation.x=-.14
    const lit=box(g,x,h+.15,z-.095,.345,.198,.012,'student-screen');lit.rotation.x=-.14
  }else if(type==='desk'&&!it.noDevice){box(g,x,h+.16,z,.1,.32,.1,'#404845');box(g,x,h+.43,z,.78,.43,.055,'#293738')}
 }
 let layers={architecture:true,furniture:true,structure:true,services:true}
 const surroundings=new T.Group();scene.add(surroundings)
 const floors=[],obstacles=[],fixtureLights=[]
 const lightPool=design?Array.from({length:3},()=>{const light=new T.PointLight(0xffffff,0,10);scene.add(light);return light}):[]
 function illuminate(position,walkLevel){
   const near=fixtureLights.filter(l=>walkLevel==null||l.floor===walkLevel).map(l=>({l,d:l.position.distanceToSquared(position)})).sort((a,b)=>a.d-b.d)
   lightPool.forEach((light,j)=>{
     const source=near[j]?.l;light.intensity=source?.intensity||0
     if(source){light.position.copy(source.position);light.color.setHex(source.color)}
   })
 }
 function plaque(g,room,door){
   const side=door.wallObject.side,n={North:[0,-1],South:[0,1],East:[1,0],West:[-1,0]}[side]
   if(!n)return
   const canvas=document.createElement('canvas');canvas.width=768;canvas.height=144
   const c=canvas.getContext('2d');c.fillStyle='#173e3d';c.fillRect(0,0,768,144)
   c.fillStyle='#fffbed';c.font='bold 60px sans-serif';c.textAlign='center';c.textBaseline='middle'
   c.fillText((room.number||room.id)+' · '+room.name,384,72,738)
   const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace
   const sign=new T.Mesh(new T.PlaneGeometry(1.9,.36),new T.MeshBasicMaterial({map}))
   sign.position.set((door.line[0][0]+door.line[1][0])/2+n[0]*.09,2.52,(door.line[0][1]+door.line[1][1])/2+n[1]*.09)
   sign.rotation.y=Math.atan2(n[0],n[1]);sign.userData.sign=true;g.add(sign)
 }
 function build(){
  for(const g of [...floors,surroundings]){g.traverse(o=>{if(o.isInstancedMesh)o.dispose();if(o.userData.slab)o.geometry.dispose();if(o.userData.sign){o.material.map.dispose();o.material.dispose();o.geometry.dispose()}});if(g===surroundings)g.clear();else scene.remove(g)}
  floors.length=0;obstacles.length=0;fixtureLights.length=0
  for(const [i,f] of model.floors.entries()){
   const g=new T.Group();g.userData.floorId=f.id||i;floors.push(g);g.position.y=i*H;scene.add(g)
   if(design){
    if(!i)segmentCache.street=null
    if(!i)buildStreet(surroundings,model,box,sun)
    const outline=pts=>pts.map(([x,z])=>new T.Vector2(x,-z))
    const style=f.requirements?.style?.value||''
    const floorFinish=/industrial|minimal/i.test(style)?'#b5b6af':/rustic|traditional/i.test(style)?'wood':'#dfd4b9'
    for(const slab of slabPaths(floorOutline(model,i),model.core,i,model.stacks.find(o=>o.type==="lift"))){
     const shape=new T.Shape(outline(slab.outer));shape.holes=slab.holes.map(h=>new T.Path(outline(h)))
     const geometry=new T.ExtrudeGeometry(shape,{depth:.14,bevelEnabled:false})
     geometry.rotateX(-Math.PI/2);geometry.translate(0,-.14,0)
     const tile=new T.Mesh(geometry,f.requirements&&floorFinish==='#dfd4b9'?stoneFloor:mat(floorFinish));tile.receiveShadow=true;tile.userData.slab=true;g.add(tile)
     if(f.requirements){
       const ceilingGeometry=new T.ShapeGeometry(shape);ceilingGeometry.rotateX(-Math.PI/2)
       const ceiling=new T.Mesh(ceilingGeometry,acousticCeiling);ceiling.position.y=2.88;ceiling.userData.ceiling=true
       ceiling.receiveShadow=true;g.add(ceiling)
     }
    }
    if(f.requirements){
      const above=model.floors[i+1],poly=floorOutline(model,i)
      const roofs=above?subtractPolygons(poly,[floorOutline(model,i+1)]):[{outer:poly,holes:[]}]
      for(const part of roofs){
        const shape=new T.Shape(outline(part.outer));shape.holes=part.holes.map(h=>new T.Path(outline(h)))
        const geometry=new T.ExtrudeGeometry(shape,{depth:.18,bevelEnabled:false})
        geometry.rotateX(-Math.PI/2);const roof=new T.Mesh(geometry,mat('#9eaa9f'))
        roof.position.y=H-.18;roof.userData.slab=roof.userData.roof=true;roof.receiveShadow=roof.castShadow=true;g.add(roof)
      }
    }
    for(const beam of f.beams||[]){
      if(beam.conflict)continue
      const [x,z]=beam.p,[a,b]=beam.q
      const mesh=box(g,(x+a)/2,H-.23,(z+b)/2,beam.span,.16,.14,'#347e82');mesh.material=mesh.material.clone();mesh.material.transparent=true;mesh.material.opacity=.58;mesh.material.depthWrite=false;mesh.castShadow=false;mesh.userData.beam=true;mesh.rotation.y=-Math.atan2(b-z,a-x);mesh.userData.layer='structure'
    }
    for(const area of f.corridors||[]){
      const shape=new T.Shape(outline(area.outer));shape.holes=area.holes.map(h=>new T.Path(outline(h)))
      const geometry=new T.ShapeGeometry(shape);geometry.rotateX(-Math.PI/2)
      const surface=new T.Mesh(geometry,mat('#b5c5ae'));surface.position.y=.008;surface.receiveShadow=true;surface.userData.slab=true;g.add(surface)
    }
    for(const door of openingsOnPlan(model,i).filter(o=>o.type==='door'&&o.wallObject.owner)){
      const room=f.items.find(r=>r.id===door.wallObject.owner&&r.type==='room')
      if(room)plaque(g,room,door)
    }
    const catalog=[]
    segmentCache[i]=wallPieces(model,i)
    for(const s of segmentCache[i]){
     const [x,z]=s.p,[a,b]=s.q
     const piece=(y,h,color)=>{const panel=box(g,(x+a)/2,y,(z+b)/2,distance(s.p,s.q),h,.15,color);panel.rotation.y=-Math.atan2(b-z,a-x);panel.userData.id=s.opening||s.wall;return panel}
     if(f.requirements&&s.exterior)piece((H+3.14)/2,H-3.14,'#a8a796')
     if(s.kind==='leaf'){
       const leaf=piece(1.06,2.12,'wood');leaf.scale.z=.055
       if(f.requirements){
         const handle=piece(.99,.04,'#48534f');handle.scale.x=.14;handle.scale.z=.095
         handle.position.x+=(a-x)*.34;handle.position.z+=(b-z)*.34
       }
     }
     else if(s.kind==='door'){piece(2.72,.84,'#dddccd')}
     else if(s.kind==='window'){piece(.44,.88,'#d5d9ca');piece(2.92,.44,'#d5d9ca');const pane=piece(1.79,1.82,'#a7c7c4');pane.material=glass;pane.castShadow=false;if(f.requirements){piece(.9,.055,'#48534f');piece(2.68,.055,'#48534f');const mullion=piece(1.79,1.82,'#48534f');mullion.scale.x=.045}}
     else{
       piece(1.57,3.14,s.exterior?'#d6d8cf':'#ece8dd')
       if(f.requirements){const trim=piece(.055,.11,'#ada796');trim.scale.z=.174}
     }
     if(f.requirements&&['leaf','window'].includes(s.kind)){
       const isWindow=s.kind==='window',group=new T.Group()
       group.position.set((x+a)/2,isWindow?.88:0,(z+b)/2);group.rotation.y=-Math.atan2(b-z,a-x)
       group.userData.layer='architecture';g.add(group);g.updateMatrixWorld(true)
       const overlays=g.children.filter(o=>o.isMesh&&o.userData.id===(s.opening||s.wall)&&Math.abs(o.position.x-group.position.x)<distance(s.p,s.q)/2+.06&&Math.abs(o.position.z-group.position.z)<distance(s.p,s.q)/2+.06&&
         (isWindow?(o.position.y===1.79||o.position.y===.9||o.position.y===2.68):o.position.y===1.06||o.position.y===.99))
       for(const o of overlays)group.attach(o)
       catalog.push({group,type:isWindow?'windowPanel':'doorLeaf',item:{w:distance(s.p,s.q),d:.15,fitHeight:isWindow?1.82:2.12}})
     }
     if(f.requirements&&['door','window'].includes(s.kind)){
       for(const point of [s.p,s.q]){const jamb=piece(s.kind==='door'?1.06:1.78,s.kind==='door'?2.12:1.8,'#535950');jamb.position.x=point[0];jamb.position.z=point[1];jamb.scale.x=.045;jamb.scale.z=.18}
       const head=piece(s.kind==='door'?2.12:2.68,.055,'#535950');head.scale.z=.18
     }
    }
    for(const r of f.items.filter(o=>o.open)){
      box(g,r.x+r.w/2,.012,r.z+r.d/2,r.w,.015,r.d,r.role==='lounge'?'#aaad8d':r.role==='manager'?'#c0b4a2':'#cabfa9')
    }
    if(!i&&model.courtyard){const c=model.courtyard
      box(g,c.x+c.w/2,-.025,c.z+c.d/2,c.w,.04,c.d,'#b6b999')
      for(const it of c.items){const group=new T.Group();group.position.set(it.x+it.w/2,0,it.z+it.d/2);group.rotation.y=-it.rotation*Math.PI/180;g.add(group);furniture(group,{...it,type:it.kind,x:0,z:0})}
    }
    for(const it of f.items.filter(o=>o.type==='furniture')){
     const group=new T.Group();group.position.set(it.x+it.w/2,0,it.z+it.d/2);group.rotation.y=-it.rotation*Math.PI/180;group.userData.id=it.id;group.userData.layer='furniture';g.add(group)
     furniture(group,{...it,type:it.kind,x:0,z:0})
     const type=catalogType(it);if(type){group.userData.catalog=true;catalog.push({type,item:it,group})}
     if(it.asset==='lounge-sofa'||it.name==='Admissions waiting sofa'){
       group.userData.detailedSofa=true;fitLounge(group,it,()=>{renderer.shadowMap.needsUpdate=true})
     }
    }
    installFurniture(g,catalog,()=>{visibility();renderer.shadowMap.needsUpdate=true})
    // Generated tenant fit-outs reuse geometry and material batches across desks and seating.
    if(f.requirements){
      const batches=new Map(),objects=g.children.filter(o=>o.userData.layer==='furniture'&&!o.userData.detailedSofa&&!o.userData.catalog)
      for(const group of objects){
        group.updateMatrix()
        for(const part of group.children){
          part.updateMatrix()
          const key=part.geometry.uuid+part.material.uuid
          if(!batches.has(key))batches.set(key,{part,matrices:[]})
          batches.get(key).matrices.push(group.matrix.clone().multiply(part.matrix))
        }
        g.remove(group)
      }
      for(const {part,matrices} of batches.values()){
        const inst=new T.InstancedMesh(part.geometry,part.material,matrices.length)
        matrices.forEach((matrix,j)=>inst.setMatrixAt(j,matrix));inst.userData.layer='furniture';inst.castShadow=inst.receiveShadow=true;g.add(inst)
      }
      for(const r of f.items.filter(o=>['classroom','reception','cafe','work','lounge','consult','waiting'].includes(o.role))){
        const windows=segmentCache[i].filter(w=>w.exterior&&w.kind==='window')
        const cx=r.x+r.w/2,cz=r.z+r.d/2
        const nearest=windows.map(w=>[(w.p[0]+w.q[0])/2,(w.p[1]+w.q[1])/2]).filter(([x,z])=>x>=r.x-.2&&x<=r.x+r.w+.2&&z>=r.z-.2&&z<=r.z+r.d+.2).sort((a,b)=>distance(a,[cx,cz])-distance(b,[cx,cz]))[0]
        if(nearest){
          fixtureLights.push({floor:i,color:0xd4e7ff,intensity:13,position:new T.Vector3(nearest[0]*.94+cx*.06,i*H+2.05,nearest[1]*.94+cz*.06)})
        }
        if(r.role==='reception'&&r.open&&model.brief.buildingKind==='Software House'){
          // Only mount a sign on a continuous wall behind the open desk.
          const z=r.z+r.d
          const wall=segmentCache[i].find(s=>s.kind==='solid'&&s.p[1]===z&&s.q[1]===z&&
            Math.min(s.p[0],s.q[0])<=cx-1.8&&Math.max(s.p[0],s.q[0])>=cx+1.8)
          if(wall){
            const panel=new T.Group()
            panel.userData.layer='furniture';g.add(panel)
            box(panel,cx,1.53,z-.087,3.6,2.85,.02,'#584438')
            for(let j=-16;j<=16;j++)box(panel,cx+j*.108,1.53,z-.11,.071,2.85,.032,'wood')
            signPanel(panel,model.name,cx,1.95,z-.14,[0,-1],3.04,.49)
          }
        }
        if(r.role==='reception'&&!r.open){
          const northOpening=openingsOnPlan(model,i).some(o=>o.wallObject.owner===r.id&&o.wallObject.side==='North')
          const height=northOpening? .63 : 2.94
          const face=box(g,r.x+r.w/2,northOpening?2.81:1.53,r.z+.115,r.w-.24,height,.09,'#3c5b50')
          face.userData.layer='furniture'
          signPanel(g,'Admissions   /   Enquiries',r.x+r.w/2,northOpening?2.81:2.17,r.z+.18,[0,1],3.15,.49)
        }
        box(g,r.x+r.w/2,2.855,r.z+r.d/2,1.6,.035,.26,'#fff1cd')
        fixtureLights.push({floor:i,color:r.role==='cafe'?0xffd8ac:0xfff2dd,intensity:10,position:new T.Vector3(cx,i*H+2.78,cz)})
      }
    }
    const serviceLayer=new T.Group();serviceLayer.userData.layer='services';g.add(serviceLayer)
    for(const o of model.brief.loads||[]){
      const roof=o.level==='Roof'
      if((roof?i===model.floors.length-1:o.level===f.name)&&[o.x,o.z,o.w,o.d].every(Number.isFinite)){
        const obj=box(serviceLayer,o.x,(roof?H:0)+.45,o.z,o.w,.9,o.d,'#669492')
        obj.userData.loadId=o.id
      }
    }
    const air=network(model,i)
    for(const [system,graph,colour,height,width] of [
      ['pipe',air.pipe,'#a34c83',.045,.045],['drain',air.drain,'#358576',.04,.04],['intake',air.intake,'#5caa99',.1,.15],['supply',air,'#8ba6ab',.14,.18],['return',air.returnAir,'#a99ab1',.12,.16],['extract',air.extract,'#af7755',.14,.18]
    ]){
      if(!graph)continue
      for(const link of graph.links){
        const a=graph.nodes.find(n=>n.id===link.from),b=graph.nodes.find(n=>n.id===link.to)
        if(!a||!b)continue
        const vertical=a.floor!==b.floor
        const owner=system==='extract'?a.floor:Math.max(a.floor,b.floor)
        if(owner!==i)continue
        const ductColour=link.clashes?.length?'#ad7157':colour
        const part=new T.Group();part.userData.airLink=system+'/'+link.id;serviceLayer.add(part)
        const y=a.elevation-i*H
        if(vertical){
          box(part,a.point[0],(a.elevation+b.elevation)/2-i*H,a.point[1],width,Math.abs(a.elevation-b.elevation),width,ductColour)
        }else for(let j=1;j<link.points.length;j++){
          const p=link.points[j-1],q=link.points[j],len=distance(p,q)
          if(len>.01)box(part,(p[0]+q[0])/2,y,(p[1]+q[1])/2,len,height,width,ductColour).rotation.y=-Math.atan2(q[1]-p[1],q[0]-p[0])
        }
      }
      if(system==='pipe')for(const end of graph.nodes.filter(o=>o.kind==='outdoor unit')){
        const unit=box(serviceLayer,end.point[0],end.elevation-i*H,end.point[1],.86,.55,.42,'#ccd6d5')
        unit.userData.airLink='pipe/'+graph.links.find(l=>l.to===end.id)?.id
      }
      if(system==='drain')continue
      for(const route of graph.routes){
        const n=graph.nodes.find(n=>n.id===route.id);if(!n||n.floor!==i)continue
        const diffuser=box(serviceLayer,n.point[0],2.855,n.point[1],.39,.045,.39,colour)
        diffuser.userData.airTerminal=n.id
      }
    }
    for(const o of [...floorStacks(model,i),...f.items.filter(o=>o.type==='equipment')]){
      if(o.id==='plant'&&i>0)continue
      if(o.type==='lift'){
        const shaft=new T.Group();shaft.userData.id=o.id;shaft.userData.layer='architecture';g.add(shaft)
        for(const x of [o.x,o.x+o.w])box(shaft,x,H/2,o.z+o.d/2,.14,H,o.d,'#c3c8bc')
        box(shaft,o.x+o.w/2,H/2,o.z,o.w,H,.14,'#c3c8bc')
        box(shaft,o.x+o.w/2,H-.55,o.z+o.d,o.w,1.1,.14,'#c3c8bc')
        for(const side of [-1,1])box(shaft,o.x+o.w/2+side*o.w/4,1.28,o.z+o.d,o.w/2-.025,2.56,.11,'#879998')
      }else{
        const h=o.h||H,obj=box(g,o.x+o.w/2,h/2,o.z+o.d/2,o.w,h,o.d,o.type==='column'?'#a98470':'#719397')
        obj.userData.id=o.id;obj.userData.layer=o.type==='column'?'structure':'services'
        if(o.type==='equipment'&&o.maintenance){
          const access=box(serviceLayer,o.x+o.w/2,.026,o.z+o.d+o.maintenance/2,o.w,.025,o.maintenance,'#d1b077')
          access.userData.maintenance=o.id
        }
      }
    }
   }else if(custom){for(const tile of slabs(model))box(g,tile.x,-.08,tile.z,tile.w,.16,tile.d,'wood')}else{box(g,7.5,-.08,D/2,15,.16,D,'wood');box(g,17,-.08,1,4,.16,2,'wood');box(g,17,-.08,11.5,4,.16,3,'wood')}
   if(!design)segmentCache[i]=custom?edges(model,i):walls(f)
   for(const s of design?[]:segmentCache[i]){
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
   if(f.requirements){
     const batches=new Map()
     for(const mesh of [...g.children]){
       if(mesh.geometry!==cube||mesh.material.transparent||mesh.userData.siteEdge||mesh.userData.layer||mesh.userData.roof)continue
       const key=mesh.material.uuid
       if(!batches.has(key))batches.set(key,[])
       batches.get(key).push(mesh)
     }
     for(const parts of batches.values()){
       if(parts.length<3)continue
       const batch=new T.InstancedMesh(cube,parts[0].material,parts.length)
       parts.forEach((part,n)=>{part.updateMatrix();batch.setMatrixAt(n,part.matrix);g.remove(part)})
       batch.castShadow=batch.receiveShadow=true;g.add(batch)
     }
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
 let mode='orbit',level=0,first=false,all=false,pos={x:1.1,y:0,z:6.5},yaw=Math.PI/2,pitch=0,last=performance.now(),phase=0
 const keys=new Set(), ray=new T.Raycaster()
 let movingResolution=false
 function traceAir(roomId,floorIndex){
   const traced=new Map(),terminals=new Set()
   if(roomId&&design&&model.floors[floorIndex]){
     const air=network(model,floorIndex)
     for(const [kind,net,colour] of [['pipe',air.pipe,'#d83091'],['drain',air.drain,'#088569'],['intake',air.intake,'#42b593'],['supply',air,'#1675a2'],['return',air.returnAir,'#9755be'],['extract',air.extract,'#c46530']]){
       const route=net?.routes.find(r=>r.room===roomId)
       if(!route)continue
       terminals.add(route.id)
       for(const link of route.chain||[])traced.set(kind+'/'+link,colour)
     }
   }
   for(const floor of floors){
     const service=floor.children.find(o=>o.isGroup&&o.userData.layer==='services')
     for(const item of service?.children||[]){
       const colour=traced.get(item.userData.airLink)||(terminals.has(item.userData.airTerminal)?'#156d76':null)
       item.traverse(o=>{if(!o.isMesh)return
         if(colour){o.userData.originalMaterial??=o.material;o.material=mat(colour)}
         else if(o.userData.originalMaterial){o.material=o.userData.originalMaterial;delete o.userData.originalMaterial}
       })
     }
   }
 }
 function visibility(){surroundings.visible=layers.architecture&&layers.surroundings!==false;renderer.shadowMap.needsUpdate=true;floors.forEach((g,i)=>{g.visible=mode==='walk'||all||i===level;if(design)for(const o of g.children)o.visible=(!o.userData.beam||mode!=='walk')&&layers[o.userData.layer||'architecture']&&(!o.userData.roof||mode==='walk'||all)&&(!o.userData.ceiling||mode==='walk'&&!layers.services)});avatar.visible=mode==='walk'&&!first;orbit.enabled=mode==='orbit'}
 let tour=null,visited=null
 function walkRoute(id){
   const court=id==='court'&&!level&&model.courtyard
   const r=model.floors[level].items.find(o=>o.type==='room'&&(court?o.role==='lounge':o.id===id)),route=visitorRoute(model,level,r)
   if(!route)return null
   visitorStop(model,level,r,route)
   let outdoorLeg=null
   if(court){
     const door=openingsOnPlan(model,0).find(o=>o.id===court.door)
     if(!door)return null
     const inside=doorApproach(door.wallObject,door,.65),outside=doorApproach(door.wallObject,door,-.85)
     const toDoor=floorRoute(model,0,route.legs.at(-1).points.at(-1),inside,r.id)
     if(!toDoor)return null
     route.legs.push({floor:0,kind:'walk',points:toDoor})
     outdoorLeg={floor:0,kind:'walk',points:[inside,outside]}
     route.look=[court.x+court.w/2,court.z+court.d/2]
   }
   const direct=visited?.level===level && floorRoute(model,level,[pos.x,pos.z],route.legs.at(-1).points.at(-1),visited.room,r.id)
   let legs=route.legs
   if(direct)legs=[{kind:'walk',points:direct}]
   else{const [x,z]=route.legs[0].points[0];pos={x,z,y:0};level=0;onFloor(0)}
   if(outdoorLeg){route.legs.push(outdoorLeg);if(direct)legs.push(outdoorLeg)}
   first=true;pitch=0;visibility();visited=route
   tour={points:legs.flatMap(l=>l.points.map(p=>({p,kind:l.kind}))),room:r,look:route.look};el.dataset.tour='walking';return r.name
 }
 function returnStreet(){
   if(!visited||tour)return false
   const legs=visited.legs
   tour={points:legs.flatMap(l=>l.points.map(p=>({p,kind:l.kind}))).reverse(),room:null}
   visited=null;el.dataset.tour='walking';return true
 }
 function streetArrival(){
   const approach=streetApproach(model);if(!approach)return
   const [start,door]=approach.points
   tour=visited=null;level=0;first=true;pos={x:start[0],z:start[1],y:0}
   yaw=Math.atan2(door[0]-pos.x,door[1]-pos.z);pitch=.16;onFloor(0);visibility()
 }
 function streetView(index=model.plot.entrance){
   const e=siteEdges(model.plot)[index],mid=e.p.map((v,k)=>(v+e.q[k])/2),b=site()
   all=true;visibility();const scale=Math.max(b.w,b.d)
   cam.position.set(mid[0]+e.n[0]*scale*.95-e.n[1]*scale*.55,scale*.55,mid[1]+e.n[1]*scale*.95+e.n[0]*scale*.55);orbit.target.set(b.x+b.w/2,2,b.z+b.d/2)
 }
 function jumpRoom(roomId,approach=false){
   tour=visited=null
  if(!design)return
  pitch=0
  let [x,z]=spawnDesign(model,level,roomId);pos={x,z,y:level*H}
  const door=openingsOnPlan(model,level).find(o=>roomId?o.wallObject.owner===roomId&&o.type==='door':o.entrance)
  if(door&&approach){
    const side=door.wallObject.side,n={North:[0,-1],South:[0,1],East:[1,0],West:[-1,0]}[side]
    if(n)for(let step=1;step<=26;step++){
      const d=step*.1
      const point=door.line[0].map((v,k)=>(v+door.line[1][k])/2+n[k]*d)
      if(!positionFree(model,level,point,segmentCache[level]))break
      ;[x,z]=point;pos={x,z,y:level*H};pitch=Math.min(.54,.72/d)
    }
    first=true;visibility()
  }
  if(door){const mid=[(door.line[0][0]+door.line[1][0])/2,(door.line[0][1]+door.line[1][1])/2];yaw=Math.atan2(mid[0]-x,mid[1]-z)+(roomId?0:Math.PI)}
  else yaw=0
 }
 const cameras=new Map()
 function setView(m,i,resume=false){
  const k=m+i
  if(resume&&mode!==m)cameras.set(mode+level,{pos:{...pos},yaw,pitch,eye:cam.position.clone(),target:orbit.target.clone()})
  if(resume&&mode!==m&&cameras.has(k)){
    const saved=cameras.get(k)
    tour=null;mode=m;level=i;keys.clear()
    pos={...saved.pos};yaw=saved.yaw;pitch=saved.pitch
    cam.position.copy(saved.eye);orbit.target.copy(saved.target)
    visibility();return
  }
  if(!resume)cameras.clear()
  tour=null;mode=m;level=i;keys.clear()
  if(m==='walk'){if(design)jumpRoom(null);else{pos=custom?spawnSite(model,i):{x:1.1,y:i*H,z:6.5};yaw=Math.PI/2}}
  else{const b=site(),size=Math.max(b.w,b.d),x=b.x+b.w/2,z=b.z+b.d/2;cam.far=Math.max(180,size*6);cam.updateProjectionMatrix();cam.position.set(x+size*.73,i*H+size*.83,z+size*.73);orbit.target.set(x,i*H+1,z)}
  visibility()
 }
 function key(k,on){if(on)keys.add(k);else keys.delete(k)}
 function pause(){keys.clear();drag=null;tour=null;last=performance.now()}
 window.addEventListener('blur',pause)
 function fit(){
   if(!el.clientWidth||!el.clientHeight)return
   const ratio=Math.min(devicePixelRatio,software?(movingResolution?.6:.85):1.6)
   if(renderer.getPixelRatio()!==ratio)renderer.setPixelRatio(ratio)
   const size=renderer.getSize(new T.Vector2())
   if(size.x!==el.clientWidth||size.y!==el.clientHeight)renderer.setSize(el.clientWidth,el.clientHeight)
   cam.aspect=el.clientWidth/el.clientHeight;cam.updateProjectionMatrix()
 }
 const resize=new ResizeObserver(fit);resize.observe(el)
 let drag=null
 renderer.domElement.onpointerdown=e=>{if(mode==='walk'){drag=e.clientX;renderer.domElement.setPointerCapture(e.pointerId)}}
 renderer.domElement.onpointermove=e=>{if(drag!==null){yaw-=(e.clientX-drag)*.008;drag=e.clientX}}
 renderer.domElement.onpointerup=renderer.domElement.onpointercancel=()=>drag=null
 const move=design?(m,p,x,z)=>advanceDesign(m,p,x,z,segmentCache):custom?(m,p,x,z)=>advanceSite(m,p,x,z,segmentCache):advance
 const updateOverlay=hooks?orbitLayout(el,cam,hooks):null
 const people=[]
 function crowd(list){
   while(people.length<list.length){
     const g=new T.Group()
     egg(g,0,1.08,0,.48,.8,.42,'#076c65');egg(g,0,1.63,0,.3,.34,.3,'#d2a17b')
     for(const x of [-.12,.12])box(g,x,.41,0,.16,.82,.2,'#203952')
     scene.add(g);people.push(g)
   }
   people.forEach((g,j)=>{
     const p=list[j];g.visible=!!p&&(all||mode==='walk'||Math.round(p[2])===level)
     if(p)g.position.set(p[0],p[2]*H,p[1])
   })
 }
 let manualSun
 function sunlight(vector){
   if(!manualSun)manualSun={pos:sun.position.clone(),power:sun.intensity}
   if(!vector){sun.position.copy(manualSun.pos);sun.intensity=manualSun.power;manualSun=null}
   else{
     sun.position.copy(sun.target.position).addScaledVector(new T.Vector3(vector.x,vector.up,vector.z),35)
     sun.intensity=vector.up>0?3.1:0
   }
   renderer.shadowMap.needsUpdate=true
 }
 function renderWalk(point,look,aspect){
   const eye=cam.clone()
   eye.aspect=aspect;eye.updateProjectionMatrix()
   eye.position.set(point[0],point[2]*H+1.6,point[1])
   eye.lookAt(look[0],look[2]*H+1.6,look[1])
   const visible=avatar.visible
   avatar.visible=false
   try{renderer.render(scene,eye);return renderer.domElement}finally{avatar.visible=visible}
 }
 function capture(exterior=false){
   const before={position:cam.position.clone(),rotation:cam.quaternion.clone(),target:orbit.target.clone(),all}
   try{
     if(exterior){streetView();cam.lookAt(orbit.target)}
     fit();renderer.render(scene,cam)
     return renderer.domElement.toDataURL('image/jpeg',.9)
   }finally{
     all=before.all;cam.position.copy(before.position);cam.quaternion.copy(before.rotation);orbit.target.copy(before.target);visibility()
   }
 }
 function frame(now){
  const elapsed=Math.min(.36,(now-last)/1000),dt=Math.min(.04,elapsed);last=now
  if(!el.clientWidth)return
  if(software){
    const moving=mode==='walk'&&!!(tour||keys.size)
    if(moving!==movingResolution){movingResolution=moving;renderer.setPixelRatio(Math.min(devicePixelRatio,moving ? .6 : .85))}
  }
  if(mode==='walk'){
   for(let step=0;tour && step<Math.max(1,Math.ceil(elapsed/.04));step++){
     if(keys.size){tour=visited=null;el.dataset.tour='stopped'}
     else{
       const {p}=tour.points[0],dx=p[0]-pos.x,dz=p[1]-pos.z,len=Math.hypot(dx,dz)
       if(len<.025){
         tour.points.shift()
         if(!tour.points.length){const r=tour.room,look=tour.look||(r?[r.x+r.w/2,r.z+r.d/2]:null);yaw=look?Math.atan2(look[0]-pos.x,look[1]-pos.z):yaw+Math.PI;pitch=r?.role==='classroom'?-.07:r?-.16:.05;tour=null;el.dataset.tour='arrived'}
       }else{
         yaw=Math.atan2(dx,dz);const k=Math.min(1,Math.max(.04,dt*4)/len)
         const next=move(model,pos,dx*k,dz*k)
         if(next===pos){tour=null;el.dataset.tour='blocked'}else pos=next
       }
     }
   }
   const turn=Number(keys.has('ArrowLeft'))-Number(keys.has('ArrowRight'))
   const f=Number(keys.has('w')||keys.has('ArrowUp'))-Number(keys.has('s')||keys.has('ArrowDown')),s=Number(keys.has('a'))-Number(keys.has('d'))
   // Preserve walking speed on slower renderers while checking collisions at
   // the same short intervals as on a high frame-rate device.
   if(f||s||turn){
     const steps=Math.max(1,Math.ceil(elapsed/.04)),seconds=elapsed/steps
     const distance=seconds*2.6/Math.max(1,Math.hypot(f,s))
     for(let step=0;step<steps;step++){
       yaw+=turn*seconds*2
       if(!f&&!s)continue
       pos=move(model,pos,(f*Math.sin(yaw)+s*Math.cos(yaw))*distance,0)
       pos=move(model,pos,0,(f*Math.cos(yaw)-s*Math.sin(yaw))*distance)
     }
   }
   const i=Math.round(pos.y/H);if(i!==level){level=i;onFloor(i)}
   if(design){el.dataset.walkX=pos.x.toFixed(3);el.dataset.walkZ=pos.z.toFixed(3)}
   const marker=document.getElementById('location-dot')
   marker?.setAttribute('cx',pos.x);marker?.setAttribute('cy',pos.z)
   avatar.position.set(pos.x,pos.y,pos.z);avatar.rotation.y=yaw
   phase+=dt*9;for(const l of limbs){l.leg.rotation.x=(f||s)?Math.sin(phase)*.42*l.side:0;l.arm.rotation.x=-l.leg.rotation.x}
   const eye=new T.Vector3(pos.x,pos.y+1.6,pos.z),dir=new T.Vector3(Math.sin(yaw),0,Math.cos(yaw))
   if(first){if(f||s)pitch=Math.max(0,pitch-dt*.55);cam.position.copy(eye);cam.lookAt(eye.clone().add(dir).add(new T.Vector3(0,pitch,0)))}
   else{const back=dir.clone().multiplyScalar(-1).add(new T.Vector3(0,.23,0)).normalize();ray.set(eye,back);ray.far=2.7
    const hit=ray.intersectObjects(obstacles,false)[0];cam.position.copy(eye).addScaledVector(back,hit?Math.max(.12,hit.distance-.16):2.7);cam.lookAt(eye.clone().addScaledVector(dir,.45))}
  }else orbit.update()
  if(updateOverlay){
    const s=hooks.state();orbit.enabled=mode==='orbit'&&!s.editing
    updateOverlay({...s,model,level,height:level*H,active:mode==='orbit',room:model.floors[level].items.find(r=>r.id===s.selected&&r.type==='room')})
  }
  if(fixtureLights.length)illuminate(cam.position,mode==='walk'?level:null)
  renderer.render(scene,cam)
 }
 renderer.setAnimationLoop(frame)
 return {renderWalk,capture,crowd,sunlight,fit,pause,streetArrival,streetView,walkRoute,returnStreet,traceAir,preview:next=>{model=next;build();visibility()},setView,key,jumpRoom,setLayers:value=>{layers={...value};visibility()},build:()=>{build();visibility()},camera:()=>{first=!first;visibility();return first},whole:()=>{all=!all;visibility();return all}}
}
