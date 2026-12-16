import {H} from './model.js'

// Linear plane frame, 3 degrees of freedom per node (u, v, theta). Each
// prismatic member has axial EA and Euler-Bernoulli EI, no end releases.
// Global +y points up. Positive rotations and moments are counterclockwise.
const dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0)
const matrix=n=>Array.from({length:n},()=>new Float64Array(n))
function solve(K,b){
  const n=b.length,L=matrix(n)
  const scale=Math.max(...K.map((row,i)=>row[i]))
  for(let i=0;i<n;i++)for(let j=0;j<=i;j++){
    let s=K[i][j]
    for(let k=0;k<j;k++)s-=L[i][k]*L[j][k]
    if(i===j&&!(s>scale*1e-12))throw Error('Unrestrained or ill-conditioned frame. Check connectivity and stiffness.')
    L[i][j]=i===j?Math.sqrt(s):s/L[j][j]
  }
  const x=b.slice()
  for(let i=0;i<n;i++){
    for(let j=0;j<i;j++)x[i]-=L[i][j]*x[j]
    x[i]/=L[i][i]
  }
  for(let i=n-1;i>=0;i--){
    for(let j=i+1;j<n;j++)x[i]-=L[j][i]*x[j]
    x[i]/=L[i][i]
  }
  return x
}
export function solveFrame(nodes,members){
  if(!nodes.length||!members.length||nodes.length>120)throw Error('Frame requires members and 1–120 joints.')
  const index=new Map(nodes.map((o,i)=>[o.id,i]))
  if(index.size!==nodes.length||new Set(members.map(o=>o.id)).size!==members.length)throw Error('Duplicate joint or member ID.')
  const size=nodes.length*3,K=matrix(size),F=new Float64Array(size),free=[]
  for(const [i,n] of nodes.entries()){
    if(!n.id||!Array.isArray(n.load)||n.load.length!==3||![n.x,n.y,...n.load].every(Number.isFinite))throw Error('Missing joint coordinates or load vector.')
    F.set(n.load,i*3)
    for(let j=0;j<3;j++)if(!n.fixed?.[j])free.push(3*i+j)
  }
  const components=members.map(({id,from,to,EA,EI,q=0})=>{
    const i=index.get(from),j=index.get(to),a=nodes[i],b=nodes[j]
    if(!a||!b||!id||![EA,EI,q].every(Number.isFinite)||EA<=0||EI<=0)throw Error('Missing frame connection or positive stiffness.')
    const dx=b.x-a.x,dy=b.y-a.y,h=Math.hypot(dx,dy)
    if(h<.001)throw Error('Coincident frame joints.')
    const c=dx/h,s=dy/h
    const T=[[c,s,0,0,0,0],[-s,c,0,0,0,0],[0,0,1,0,0,0],[0,0,0,c,s,0],[0,0,0,-s,c,0],[0,0,0,0,0,1]]
    const A=EA/h,B=12*EI/h**3,C=6*EI/h**2,D=4*EI/h,E=D/2
    const k=[[A,0,0,-A,0,0],[0,B,C,0,-B,C],[0,C,D,0,-C,E],[-A,0,0,A,0,0],[0,-B,-C,0,B,-C],[0,C,E,0,-C,D]]
    const f=[0,q*h/2,q*h*h/12,0,q*h/2,-q*h*h/12]
    const map=[3*i,3*i+1,3*i+2,3*j,3*j+1,3*j+2]
    for(const [r,row] of map.entries())for(let u=0;u<6;u++){
      if(!T[u][r])continue
      F[row]+=T[u][r]*f[u]
      for(const [l,col] of map.entries())for(let v=0;v<6;v++)K[row][col]+=T[u][r]*k[u][v]*T[v][l]
    }
    return {id,map,k,T,f}
  })
  const delta=solve(free.map(i=>free.map(j=>K[i][j])),free.map(i=>F[i]))
  const displacements=new Float64Array(size)
  free.forEach((v,i)=>displacements[v]=delta[i])
  const balance=[0,0,0]
  let residual=0
  const joints=nodes.map((n,i)=>{
    const d=Array.from(displacements.slice(i*3,i*3+3))
    const forces=[0,1,2].map(j=>{
      const at=i*3+j,force=dot(K[at],displacements)-F[at]
      if(n.fixed?.[j])return force
      residual=Math.max(residual,Math.abs(force))
      return 0
    })
    const [x,y,r]=forces.map((v,j)=>v+F[3*i+j])
    balance[0]+=x;balance[1]+=y;balance[2]+=r+n.x*y-n.y*x
    return {id:n.id,dxM:d[0],dyM:d[1],thetaRad:d[2],reactionXKN:forces[0],reactionYKN:forces[1],reactionKNm:forces[2]}
  })
  if(![...delta,residual,...balance].every(Number.isFinite)||Math.max(...balance.map(Math.abs),residual)>1e-5)throw Error('Frame equilibrium residual exceeds tolerance.')
  const ends=components.map(({id,map,k,T,f})=>{
    const u=T.map(row=>dot(row,map.map(i=>displacements[i])))
    return {id,localEndActions:k.map((row,i)=>dot(row,u)-f[i])}
  })
  return {solver:'Cedar plane frame 1.0',joints,ends,balance,scope:'First-order elastic response only. Actions per end in kN, kN, kN m. Balance in kN, kN, kN m.'}
}

// Build only the selected vertical plane, using beams actually connected on
// each storey. Never apply a whole-building lateral action to a single plane.
export function projectFrame(m,levels,input){
  const {column,axis,base,caseId}=input
  const values=['columnEA','columnEI','beamEA','beamEI','lineLoad']
  if(!caseId?.trim()||!['x','z'].includes(axis)||!['fixed','pinned'].includes(base)||
      values.some(k=>input[k]==null||input[k]===''||!Number.isFinite(+input[k])||+input[k]<0||k!=='lineLoad'&&+input[k]===0))
    throw Error('Provide the frame case, axis, support condition, positive EA and EI, and beam line load.')
  const lateral=String(input.lateral??'').split(',').map(s=>s.trim())
  if(lateral.length!==levels.length||lateral.some(x=>!x||!Number.isFinite(+x)))throw Error('Enter one signed in-plane lateral force (kN) per storey, starting at Ground.')
  const columns=m.stacks.filter(o=>o.type==='column')
  const centre=(o,k)=>o[k]+(k==='x'?o.w:o.d)/2
  const selected=columns.find(o=>o.id===column),other=axis==='x'?'z':'x'
  if(!selected)throw Error('Select an existing column line.')
  const row=columns.filter(o=>Math.abs(centre(o,other)-centre(selected,other))<.001).sort((a,b)=>centre(a,axis)-centre(b,axis))
  if(row.length<2)throw Error('No second aligned column. Choose a different axis or pillar.')
  const nodes=[],members=[],id=(o,j)=>o.id+'@'+j
  for(const o of row){
    nodes.push({id:id(o,0),x:centre(o,axis),y:0,fixed:[true,true,base==='fixed'],load:[0,0,0]})
    for(const [j,l] of levels.entries()){
      const line=l.lines.find(s=>s.column===o.id)
      if(!line||Math.hypot(line.x-o.x,line.z-o.z)>.001)throw Error('Column offset or missing at '+o.grid+' · level '+j)
      nodes.push({id:id(o,j+1),x:centre(o,axis),y:(j+1)*H,load:[o===selected?+lateral[j]:0,0,0]})
      members.push({id:'column-'+id(o,j),from:id(o,j),to:id(o,j+1),EA:+input.columnEA,EI:+input.columnEI})
    }
  }
  for(const [j,l] of levels.entries())for(let k=1;k<row.length;k++){
    const a=row[k-1],b=row[k]
    const beam=l.beams.find(r=>r.from===a.id&&r.to===b.id)
    if(!beam||beam.conflict||l.issues.some(s=>s===a.id+' → '+b.id+' · unsupported span'))throw Error('No connected span '+a.grid+' → '+b.grid+' · level '+j)
    members.push({id:'beam-'+id(a,j),from:id(a,j+1),to:id(b,j+1),EA:+input.beamEA,EI:+input.beamEI,q:-input.lineLoad})
  }
  const result=solveFrame(nodes,members)
  const dx=new Map(result.joints.map(o=>[o.id,o.dxM]))
  const drift=row.flatMap(o=>levels.map((_,j)=>({column:o.grid,level:j,ratio:(dx.get(id(o,j+1))-dx.get(id(o,j)))/H})))
  return {...result,caseId,axis,base,drift,inputs:input,status:'Analysed for listed checks',scope:result.scope+' Entered beam UDL and lateral forces only, applied to the named plane at storey tops. Excludes the gravity register, second-order effects and foundation flexibility.'}
}
