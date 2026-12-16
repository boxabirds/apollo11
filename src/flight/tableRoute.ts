import {clamp,mix} from './math.ts'

type Point={x:number,z:number}

// Leave the table along the free side, round the commander, then aim
// for the site. Sample the curve by arc length so the outside of the
// turn uses the same gait and step speed as the straight stretch.
export function fieldPath(p:Point,a:Point,b:Point,q:Point){
  function sample(t:number){
    const u=1-t
    const at=(k:keyof Point)=>u*u*u*p[k]+3*u*t*(u*a[k]+t*b[k])+t*t*t*q[k]
    const tangent=(k:keyof Point)=>u*u*(a[k]-p[k])+2*u*t*(b[k]-a[k])+t*t*(q[k]-b[k])
    return {x:at('x'),z:at('z'),heading:Math.atan2(tangent('x'),tangent('z'))}
  }
  const n=96
  const lengths=new Float64Array(n+1)
  let last=p
  for(let i=1;i<=n;i++){
    const next=sample(i/n)
    lengths[i]=lengths[i-1]+Math.hypot(next.x-last.x,next.z-last.z)
    last=next
  }
  const length=lengths[n]
  function along(progress:number){
    const s=clamp(progress)*length
    let start=0,end=n
    while(start+1<end){
      const mid=(start+end)>>1
      if(lengths[mid]<s)start=mid
      else end=mid
    }
    const part=(s-lengths[start])/(lengths[end]-lengths[start])
    return sample(mix(start,end,part)/n)
  }
  return {length,along}
}
