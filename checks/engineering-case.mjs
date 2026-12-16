import {compileLevels,newArea,readMessage} from '../src/guided-brief.js'
import {generate} from '../src/generator.js'
import {defaultBrief} from '../src/programme.js'
import {proposeTarget} from '../src/floor-target.js'
import {floorAreas} from '../src/geometry.js'
import {writeFileSync} from 'node:fs'
export function cafeCase(n=8,mode='proposed'){
  // Reconstructed from displayed edge dimensions. No original project assumed.
  const plot={points:[[4,2],[22.5,2],[46,1.5],[46.5,19],[4,18]],unit:'m',north:0,entrance:0,closed:true,
    edges:Array.from({length:5},(_,i)=>({id:'e'+i,context:i?'Unspecified':'Road',width:null,...(i?{}:{s0:0,s1:41.73,pin:'start'})}))}
  const levels=Array.from({length:n},(_,i)=>{
    const a=newArea('Café');a.text='12 seats';readMessage(a)
    return {id:'l'+i,areas:[a],removed:[],index:0}
  })
  const b={...defaultBrief(),technical:{City:'Karachi'},authority:'SBCA',projectId:'synthetic',name:'Harbour Café',buildingKind:'Café',levels,revision:1,loads:[]}
  compileLevels(b);b.target=proposeTarget(plot,b,mode)
  const m=generate(plot,b)
  return m
}
if(process.argv[1]?.endsWith('/engineering-case.mjs')){
 const m=cafeCase(8,process.argv[3])
 const {residualRegions,largestRegion,...areas}=floorAreas(m,1,true)
 console.log({areas,pockets:residualRegions.map(o=>o.area),seats:m.floors[1].items.filter(o=>o.name==='Café seat').length,columns:m.floors[1].supports.length,issues:m.issues.slice(0,2),candidates:m.concepts.map(c=>[c.key,c.flags.length])})
 writeFileSync(process.argv[2],JSON.stringify(m))
}
