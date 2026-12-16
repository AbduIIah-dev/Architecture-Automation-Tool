// Isolated load case checks for externally calculated design actions.
// SI base units (m, kN, kN m, kPa). No resistance factors are inferred.
const positive=x=>Number.isFinite(x)&&x>0
export function checkCase(r){
  const checks=[]
  function compare(name,action,limit,units,basis){
    if(!Number.isFinite(action)||!positive(limit))return
    checks.push({name,action,limit,units,basis,status:action>limit?'Needs attention':'Checked for listed cases'})
  }
  compare('Axial compression',r.demandKN,r.capacityKN,'kN','Reported case only')
  const v=r.verification
  if(!v?.source||!positive(r.demandKN)||v.case!==r.case)return checks
  const N=r.demandKN
  // Elastic Euler eigenvalue for a pin-ended effective length. Not a design capacity.
  if(positive(v.minEI)&&positive(v.effectiveLength))
    compare('Ideal elastic buckling',N,Math.PI**2*v.minEI/v.effectiveLength**2,'kN','Euler, supplied weak-axis EI (kN m²) and effective length (m). Slender elastic prismatic member only.')
  // Interpolate only inside a supplied monotone branch of a uniaxial envelope.
  const curve=v.compressionBranch
  if(Number.isFinite(v.momentKNm)&&Array.isArray(curve)&&curve.length>=2&&curve.every((p,i)=>
    Array.isArray(p)&&p.length===2&&p.every(n=>Number.isFinite(n)&&n>=0)&&(!i||curve[i-1][0]<p[0]&&curve[i-1][1]>=p[1]))){
    for(let j=1;j<curve.length;j++){
      const [n1,m1]=curve[j-1],[n2,m2]=curve[j]
      if(N>=n1&&N<=n2){
        compare('N–M interaction',Math.abs(v.momentKNm),m1+(N-n1)*(m2-m1)/(n2-n1),'kN m','Linear interpolation of reported [kN, kN m] capacities for this axis and case only.')
        break
      }
    }
  }
  for(const [name,key,unit] of [['Storey drift','drift','ratio'],['Beam deflection','deflection','mm'],['Beam shear','shear','kN'],['Slab punching stress','punching','kPa'],['Settlement','settlement','mm']]){
    const item=v[key]
    if(item?.unit===unit&&Number.isFinite(item.action))compare(name,Math.abs(item.action),item.limit,unit,'External action and limit · verify report')
  }
  const f=v.footing
  if(r.level===0&&f?.soilReference&&positive(f.width)&&positive(f.depth)&&positive(f.serviceKN)&&Number.isFinite(f.serviceMomentKNm)&&positive(f.allowableKPa)){
    const e=Math.abs(f.serviceMomentKNm)/f.serviceKN
    if(e>f.width/6)checks.push({name:'Footing contact',status:'Needs attention',basis:'Outside middle third. Partial contact needs a different analysis.'})
    else compare('Peak contact pressure',f.serviceKN/(f.width*f.depth)*(1+6*e/f.width),f.allowableKPa,'kPa','Uniaxial eccentricity, linear full-contact rigid rectangular footing. Enter gross service actions including footing weight.')
  }
  return checks
}
