import {frontages} from './frontage.js'
import * as T from 'three'
import {rectPoints,signedArea,subtractPolygons} from './geometry.js'
import {siteEdges} from './public-route.js'
import {openingsOnPlan} from './design.js'
export function signPanel(group,text,x,y,z,n,width,height){
  const c=document.createElement('canvas');c.width=1024;c.height=160
  const ctx=c.getContext('2d');ctx.fillStyle='#193c35';ctx.fillRect(0,0,c.width,c.height)
  ctx.fillStyle='#f9f0da';ctx.font='600 66px sans-serif';ctx.textBaseline='middle';ctx.textAlign='center'
  ctx.fillText(text,512,80,970)
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace
  const sign=new T.Mesh(new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({map}));sign.userData.sign=true
  sign.position.set(x,y,z);sign.rotation.y=Math.atan2(n[0],n[1]);group.add(sign)
}
export function buildStreet(group,model,box,sun){
  const edges=siteEdges(model.plot)
  const contexts=frontages(model.plot)
  for(const [index,e] of edges.entries()){
    const [x,z]=e.p.map((v,k)=>(v+e.q[k])/2),angle=-Math.atan2(e.q[1]-e.p[1],e.q[0]-e.p[0])
    const strip=(offset,y,w,h,d,color,along=0)=>{
      const cx=x+e.n[0]*offset+along*Math.cos(angle),cz=z+e.n[1]*offset-along*Math.sin(angle)
      const outline=rectPoints({x:cx-w/2,z:cz-d/2,w,d,rotation:-angle*180/Math.PI})
      const paths=subtractPolygons(outline,[model.plot.points])
      const area=paths.reduce((sum,p)=>sum+Math.abs(signedArea(p.outer))-p.holes.reduce((v,h)=>v+Math.abs(signedArea(h)),0),0)
      if(area<.001)return
      const mesh=box(group,cx,y,cz,w,h,d,color)
      if(Math.abs(area-w*d)<.015)mesh.rotation.y=angle
      else{
        const points=ps=>ps.map(([u,v])=>new T.Vector2(u-cx,cz-v))
        const shapes=paths.map(p=>{const shape=new T.Shape(points(p.outer));shape.holes=p.holes.map(hole=>new T.Path(points(hole)));return shape})
        mesh.geometry=new T.ExtrudeGeometry(shapes,{depth:h,bevelEnabled:false})
        mesh.geometry.rotateX(-Math.PI/2);mesh.geometry.translate(0,-h/2,0);mesh.scale.set(1,1,1);mesh.userData.slab=true
      }
      mesh.userData.siteEdge=e.id;mesh.userData.context=e.context
    }
    if(['Road','Lane'].includes(e.context)){
      const {s0,s1,depth}=contexts[index]
      const shift=(s0+s1-e.length)/2,length=s1-s0
      if(!depth)continue
      strip(depth/2,-.12,length,.1,depth,'#555b5b',shift)
      for(const d of [.06,depth-.06])strip(d,-.055,length,.07,.12,'#bbbcb5',shift)
      if(e.markings!==false&&depth>3)for(let t=-length/2+1.2;t<length/2-1.1;t+=5)
        strip(depth/2,-.063,2.1,.01,.11,'#e9ddaa',shift+t)
      if(depth>5&&length>16){
        strip(1.7,.36,4.1,.79,1.72,'#9aadaf',shift-4)
        strip(1.7,.93,2.4,.55,1.52,'#486064',shift-4)
      }
    }else if(e.context==='Neighbouring building'){
      const h=e.height||6;strip(7,h/2-.15,e.length*.8,h,9,'#c3b7a7')
    }else if(['Open space','Open Ground','Garden','Park'].includes(e.context)){
      strip(5,-.14,e.length,.08,10,['Garden','Park'].includes(e.context)?'#829365':'#c6bc9f')
      if(['Garden','Park'].includes(e.context))for(const t of [-.25,0,.25]){
        strip(5,.5,2,1.2,1.5,'#6b855c',e.length*t)
      }
    }
  }
  const facade=edges[model.plot.entrance],door=openingsOnPlan(model,0).find(o=>o.entrance)
  if(!door||!facade)return
  const n=facade.n,mid=door.line[0].map((v,k)=>(v+door.line[1][k])/2)
  const names=model.floors.map(f=>f.brief).filter(Boolean)
  const office=model.brief?.buildingKind==='Software House'&&names.every(name=>name==='Workplace')
  const title=office?model.name:(names[0]||model.name)+(model.floors[0].items.some(r=>r.role==='reception')?'  /  Reception':'')
  signPanel(group,title,mid[0]+n[0]*.14,2.83,mid[1]+n[1]*.14,n,3.9,.48)
  if(names[1])signPanel(group,office?'Team studios  ↑  Stairs':names.slice(1).join(' / ')+'  ↑  Public stair',mid[0]+n[0]*.14,3.37,mid[1]+n[1]*.14,n,3.6,.39)
  const canopy=box(group,mid[0]+n[0]*.65,3.66,mid[1]+n[1]*.65,4.5,.14,1.45,'wood');canopy.rotation.y=Math.atan2(n[0],n[1])
  const north=model.plot.north*Math.PI/180
  sun.position.set(mid[0]+Math.cos(north)*18+Math.sin(north)*16,20,mid[1]+Math.sin(north)*18-Math.cos(north)*16);sun.target.position.set(...[mid[0],0,mid[1]])
}
