// Coordinates are metres. The L-shaped plot removes its south-east quarter.
export function createSite({name,use,width,depth,shape,road,briefs}){
 if(!name.trim()||![width,depth].every(v=>Number.isFinite(v)&&v>=12&&v<=60)||!briefs.length||briefs.length>8)throw Error('Choose a name, 12–60 m sides and 1–8 levels.')
 return {version:2,name:name.trim(),use,width,depth,shape,road,core:null,floors:briefs.map((brief,i)=>({name:i?'Level '+i:'Ground',brief,items:[]}))}
}
export function outline(m){
 const {width:w,depth:d}=m
 return m.shape==='L'?[[0,0],[w,0],[w,d/2],[w/2,d/2],[w/2,d],[0,d]]:[[0,0],[w,0],[w,d],[0,d]]
}
export function inside(m,x,z){
 return x>=0&&z>=0&&x<=m.width&&z<=m.depth&&!(m.shape==='L'&&x>m.width/2&&z>m.depth/2)
}
const overlaps=(a,b,gap=0)=>a.x<b.x+b.w+gap&&a.x+a.w>b.x-gap&&a.z<b.z+b.d+gap&&a.z+a.d>b.z-gap
export function validate(m,i,item){
 const {x,z,w,d,type}=item
 if(![x,z,w,d].every(Number.isFinite)||w<0||d<0)throw Error('Enter valid dimensions.')
 if(type==='room'&&(w<2||d<2)||type==='wall'&&(Math.max(w,d)<2||Math.min(w,d)!==0))throw Error('Rooms and walls need at least 2 m.')
 if(type==='stair'&&(m.floors.length<2||w!==4||d!==10))throw Error('The 4 × 10 m stair core needs two or more levels.')
 if(!inside(m,x-.35,z-.35)||!inside(m,x+w+.35,z+d+.35))throw Error('Keep the item inside the plot with space around its edges.')
 if(item.door){
 const span=type==='wall'?Math.max(w,d):['North','South'].includes(item.door.side)?w:d
 const {at,size}=item.door
 if(![at,size].every(Number.isFinite)||size<.85||size>3||at-size/2<.12||at+size/2>span-.12)throw Error('The door must fit on its wall. Adjust its width or offset.')
 }
 const others=type==='stair'?m.floors.flatMap(f=>f.items):[...m.floors[i].items,...(m.core?[m.core]:[])]
 for(const other of others){
  if(other.id===item.id)continue
  if(type==='stair'||other.type==='stair'){
   if(overlaps(item,other,.65))throw Error('Leave 0.65 m of clearance around the stair core on every floor.')
  }else if(type==='room'&&other.type==='room'&&overlaps(item,other)){
   throw Error('Room interiors overlap. Align their edges to share a wall.')
  }
 }
}
export function perimeter(m){
 const p=outline(m)
 return p.map(([x,z],i)=>({x,z,a:p[(i+1)%p.length][0],b:p[(i+1)%p.length][1],exterior:true}))
}
export function edges(m,i){
 const lines=new Map()
 function edge(x,z,a,b,door,exterior=false){
  const horizontal=z===b,axis=horizontal?z:x,start=horizontal?x:z,end=horizontal?a:b
  const key=[horizontal,axis,exterior].join('|')
  if(!lines.has(key))lines.set(key,{axis,horizontal,exterior,spans:[],openings:[]})
  const line=lines.get(key)
  line.spans.push([start,end])
  if(door)line.openings.push([start+door.at-door.size/2,start+door.at+door.size/2])
 }
 for(const s of perimeter(m)){
 const side=s.z===s.b?(s.z===0?'North':s.z===m.depth?'South':''):(s.x===0?'West':s.x===m.width?'East':'')
 const length=Math.hypot(s.a-s.x,s.b-s.z)
 edge(Math.min(s.x,s.a),Math.min(s.z,s.b),Math.max(s.x,s.a),Math.max(s.z,s.b),i===0&&side===m.road?{at:length/2,size:1.8}:null,true)
 }
 for(const r of m.floors[i].items){
 const {x,z,w,d,door}=r
 if(r.type==='wall'){edge(x,z,x+w,z+d,door);continue}
 const opening=side=>door?.side===side?door:null
 edge(x,z,x+w,z,opening('North'));edge(x,z+d,x+w,z+d,opening('South'))
 edge(x,z,x,z+d,opening('West'));edge(x+w,z,x+w,z+d,opening('East'))
 }
 const result=[]
 for(const {axis,horizontal,exterior,spans,openings} of lines.values()){
  const stops=[...new Set([...spans,...openings].flat())].sort((a,b)=>a-b)
  for(let k=1;k<stops.length;k++){
   const lo=stops[k-1],hi=stops[k],middle=(lo+hi)/2
   const covers=([start,end])=>middle>=start&&middle<=end
   if(spans.some(covers)&&!openings.some(covers))result.push(horizontal?
    {x:lo,z:axis,a:hi,b:axis,exterior}:{x:axis,z:lo,a:axis,b:hi,exterior})
  }
 }
 return result
}
export function slabs(m){
 const c=m.core
 const xs=[0,m.width/2,m.width],zs=[0,m.depth/2,m.depth]
 if(c){xs.push(c.x,c.x+4);zs.push(c.z+1,c.z+9)}
 const sort=a=>[...new Set(a)].sort((u,v)=>u-v)
 const X=sort(xs),Z=sort(zs),parts=[]
 for(let j=1;j<X.length;j++)for(let k=1;k<Z.length;k++){
 const x=(X[j]+X[j-1])/2,z=(Z[k]+Z[k-1])/2
 if(inside(m,x,z)&&!(c&&x>c.x&&x<c.x+4&&z>c.z+1&&z<c.z+9))parts.push({x,z,w:X[j]-X[j-1],d:Z[k]-Z[k-1]})
 }
 return parts
}
export function siteFlight(m,i){
 const c=m.core
 return {x:c.x+(i%2)*2,z:c.z+(i%2?9:1),dir:i%2?-1:1}
}
export function advanceSite(m,p,dx,dz,segments){
 const x=p.x+dx,z=p.z+dz
 if(!inside(m,x-.25,z-.25)||!inside(m,x+.25,z+.25))return p
 const c=m.core,H=3.8
 let y=Math.round(p.y/H)*H
 if(c&&x>c.x&&x<c.x+4&&z>c.z+1&&z<c.z+9){
 const possible=[]
 for(let i=0;i<m.floors.length-1;i++){
 const s=siteFlight(m,i)
 if(x>=s.x&&x<=s.x+2)possible.push((i+(z-s.z)*s.dir/8)*H)
 }
 y=possible.sort((a,b)=>Math.abs(a-p.y)-Math.abs(b-p.y))[0]
 }
 if(!Number.isFinite(y)||Math.abs(y-p.y)>.22)return p
 const floor=Math.round(y/H)
 for(const s of segments?.[floor]??edges(m,floor)){
 const nx=Math.max(Math.min(s.x,s.a),Math.min(x,Math.max(s.x,s.a))),nz=Math.max(Math.min(s.z,s.b),Math.min(z,Math.max(s.z,s.b)))
 if(Math.hypot(x-nx,z-nz)<.3)return p
 }
 return {x,z,y}
}
export function spawnSite(m,i){
 const p={x:.32,z:.32,y:i*3.8}
 for(let z=.5;z<m.depth;z+=.5)for(let x=.5;x<m.width;x+=.5){
 if(m.core&&overlaps({x,z,w:0,d:0},m.core,.3))continue
 if(m.floors[i].items.some(r=>overlaps({x,z,w:0,d:0},r,.32)))continue
 if(advanceSite(m,{x,z,y:p.y},0,0).x===x&&inside(m,x+.31,z+.31))return {x,z,y:p.y}
 }
 return p
}
