export const W=19,D=13,H=3.8
const programme=[
 ['Reception','Client lounge','Operations','Cafe'],
 ['Design studio','Engineering','Product team','Breakout'],
 ['Boardroom','Meeting suite','Training','Executive office']
]
export const building={name:'Cedar Works',use:'Software house',floors:programme.map((names,i)=>({
 entrance:i===0,name:['Ground floor','First floor','Second floor'][i],rooms:names.map((name,j)=>({
 id:'r'+j,name,x:(j%2)*7,z:j<2?0:8,w:7,d:5,door:3.5,width:1.5,kind:[['reception','lounge','desk','lounge'],['desk','desk','desk','lounge'],['meeting','meeting','desk','desk']][i][j]
 }))
}))}
export function editDoor(room,offset){
 if(!Number.isFinite(offset))return
 room.door=Math.min(room.w-room.width/2-.3,Math.max(room.width/2+.3,offset))
}
export function splitRooms(floor,index,width){
 const start=index-index%2,left=floor.rooms[start],right=floor.rooms[start+1]
 if(!Number.isFinite(width))return
 left.w=Math.min(8.5,Math.max(5.5,index%2?14-width:width))
 right.x=left.w;right.w=14-left.w
 for(const room of [left,right])editDoor(room,room.door)
}
export function newProject(type){
 const model=structuredClone(building)
 if(type==='training'){
  model.name='Cedar Learning Centre';model.use='Commercial training centre'
  const spaces=[
   [['Reception','reception'],['Admissions','desk'],['Student lounge','lounge'],['Cafe','lounge']],
   [['Classroom A','meeting'],['Computer lab','desk'],['Classroom B','meeting'],['Tutors','desk']],
   [['Seminar room','meeting'],['Group study','meeting'],['Faculty','desk'],['Reading lounge','lounge']]]
  model.floors.forEach((f,i)=>f.rooms.forEach((r,j)=>{[r.name,r.kind]=spaces[i][j]}))
 }
 return model
}
export function walls(f){
 const result=[]
 const line=(x,z,a,b,exterior=false)=>result.push({x,z,a,b,exterior})
 line(0,0,W,0,true);line(0,D,W,D,true);if(f.entrance){line(0,0,0,5.6,true);line(0,7.4,0,D,true)}else line(0,0,0,D,true);line(W,0,W,D,true)
 for(const r of f.rooms){
  const z=r.z===0?r.d:r.z
  line(r.x,z,r.x+r.door-r.width/2,z)
  line(r.x+r.door+r.width/2,z,r.x+r.w,z)
  line(r.x+r.w,r.z,r.x+r.w,r.z+r.d)
 }
 return result
}
export function furnishing(r){
 const items=[]
 const add=(type,x,z,w,d,h)=>items.push({type,x:r.x+x*r.w/7,z:r.z+z,w:w*r.w/7,d,h})
 if(r.kind==='meeting'){add('table',3.5,2.5,3.4,1.1,.76);for(const x of [2.2,3.5,4.8])for(const z of [1.55,3.45])add('chair',x,z,.52,.53,.48)}
 else if(r.kind==='lounge'){add('sofa',1.45,2.4,1,2.5,.48);add('sofa',5.55,2.4,1,2.5,.48);add('table',3.5,2.4,1.2,1,.4)}
 else if(r.kind==='reception'){add('counter',3.5,2,3.1,.85,1.05);add('chair',3.5,1.1,.55,.55,.48)}
 else {for(const x of [1.8,5.1]){add('desk',x,2.4,2.1,.88,.76);add('chair',x,3.25,.55,.55,.48)}}
 add('plant',.7,.7,.48,.48,.85)
 return items
}
export function flight(i){return {x:15+(i%2)*2,z:i%2?10:2,dir:i%2?-1:1}}
export function surfaces(x,z,levels){
 if(x<0||x>W||z<0||z>D)return []
 if(x<15||z<=2||z>=10)return Array.from({length:levels},(_,i)=>i*H)
 const ys=[]
 for(let i=0;i<levels-1;i++){const s=flight(i);if(x>=s.x&&x<=s.x+2)ys.push(H*(i+(z-s.z)*s.dir/8))}
 return ys
}
export function advance(model,pos,dx,dz){
 const x=pos.x+dx,z=pos.z+dz,levels=model.floors.length
 const targets=surfaces(x,z,levels).filter(v=>Math.abs(v-pos.y)<.22)
 if(!targets.length)return pos
 const y=targets.sort((a,b)=>Math.abs(a-pos.y)-Math.abs(b-pos.y))[0]
 if(x<.3||z<.3||x>W-.3||z>D-.3)return pos
 const floor=model.floors[Math.min(levels-1,Math.floor((y+.18)/H))]
 for(const s of walls(floor)){
 const nx=Math.max(Math.min(s.x,s.a),Math.min(x,Math.max(s.x,s.a)))
 const nz=Math.max(Math.min(s.z,s.b),Math.min(z,Math.max(s.z,s.b)))
 if(Math.hypot(x-nx,z-nz)<.31)return pos
 }
 for(const r of floor.rooms)for(const it of furnishing(r)){
 if(Math.abs(x-it.x)<it.w/2+.23&&Math.abs(z-it.z)<it.d/2+.23)return pos
 }
 return {x,y,z}
}
