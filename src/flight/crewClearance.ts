import {clamp,smooth} from './math.ts'

// Horizontal swept envelopes for the pressurised suits. Both spans
// include the rear pack and hoses. Close work at the table has a
// reserved position for each crew member, 0.917 m apart.
export const tableSpace=.897, walkingSpace=1.03
export interface Offset{x:number;z:number}
export function tangentDrive(x:number,z:number,dx:number,dz:number,radius:number,side=1):Offset{
  const r=Math.hypot(x,z)
  const v=Math.hypot(dx,dz)
  if(r<1e-6||v<1e-6)return {x:dx,z:dz}
  const nx=x/r,nz=z/r
  const along=(nx*dx+nz*dz)/v,cross=(nx*dz-nz*dx)/v
  // Choose a tangent to the circle out in front of the walker, before
  // reaching the wall. Once the goal is visible take the direct route.
  const ratio=clamp(radius/r)
  const radial=r<radius?clamp((radius-r)*2.52,0,.87):-Math.sqrt(1-ratio*ratio)
  if(along>=radial)return {x:dx,z:dz}
  const sign=Math.abs(cross)<.025?side:Math.sign(cross)
  const tangential=Math.sqrt(Math.max(0,1-radial*radial))*sign
  return {x:v*(nx*radial-nz*tangential),z:v*(nz*radial+nx*tangential)}
}

/** Only remove motion into a suit. Movement away from contact or
 * tangential to it remains possible, even if a legacy save overlaps. */
export function avoidOverlap(x:number,z:number,dx:number,dz:number,radius:number):Offset{
  const u=x+dx,v=z+dz,r=Math.hypot(u,v)
  const limit=Math.min(Math.hypot(x,z),radius)
  if(r>=limit)return {x:dx,z:dz}
  if(r<1e-9)return {x:0,z:0}
  return {x:limit*u/r-x,z:limit*v/r-z}
}

export function keepDistance(x:number,z:number,dx:number,dz:number,radius:number){
  if(Math.hypot(x,z)>radius+1.46)return {x:dx,z:dz}
  const r=Math.hypot(x,z)
  const margin=.108*smooth(radius,radius+.49,r)
  return tangentDrive(x,z,dx,dz,radius+margin)
}

type Disc=Offset&{r:number}
function clear(a:Offset,b:Offset,disks:Disc[]){
  const dx=b.x-a.x,dz=b.z-a.z,den=Math.max(1e-12,dx*dx+dz*dz)
  for(const c of disks){
    const x=a.x-c.x,z=a.z-c.z
    const t=clamp(-(x*dx+z*dz)/den)
    if((x+t*dx)**2+(z+t*dz)**2<c.r*c.r-.00001)return false
  }
  return true
}
// When the work table, a crew member and a leg of Eagle line up, a
// single local tangent can reverse at every tick. A small visibility
// graph accounts for both obstacles at once and picks a clear route.
export function navigate(start:Offset,end:Offset,disks:Disc[]){
  const active:Disc[]=[]
  for(const c of disks){
    const r=Math.min(c.r,Math.hypot(c.x-start.x,c.z-start.z),Math.hypot(c.x-end.x,c.z-end.z))
    if(r>.12)active.push({...c,r})
  }
  const delta=(p:Offset)=>({x:p.x-start.x,z:p.z-start.z})
  if(clear(start,end,active))return delta(end)
  const pos=[start,end]
  for(const c of active){
    const n=c.r>2?24:14
    const r=c.r/Math.cos(Math.PI/n)+.021
    for(let j=0;j<n;j++){
      const a=j*Math.PI*2/n
      const p={x:c.x+Math.sin(a)*r,z:c.z+Math.cos(a)*r}
      if(clear(p,p,active))pos.push(p)
    }
  }
  const costs=new Float64Array(pos.length).fill(Infinity),via=new Int32Array(pos.length),visited=new Uint8Array(pos.length)
  costs[0]=0
  for(let j=0;j<pos.length;j++){
    let min=Infinity,i=-1
    for(let k=0;k<pos.length;k++)if(!visited[k]&&costs[k]<min){min=costs[k];i=k}
    if(i<0)break
    if(i===1)return delta(pos[via[1]])
    visited[i]=1
    const a=pos[i]
    for(let k=1;k<pos.length;k++){
      if(visited[k])continue
      const b=pos[k]
      const value=min+Math.hypot(a.x-b.x,a.z-b.z)
      if(value>=costs[k]||!clear(a,b,active))continue
      costs[k]=value
      via[k]=i===0?k:via[i]
    }
  }
  // When touching two obstacles at once, even the first clearance
  // waypoint on each polygon can be hidden by the other. Step a short
  // way along the exterior bisector, then rebuild from the new point.
  let nx=0,nz=0,hits=0
  for(const c of active){
    const x=start.x-c.x,z=start.z-c.z,r=Math.hypot(x,z)
    if(r>c.r+.074)continue
    nx+=x/r;nz+=z/r;hits++
  }
  if(hits){
    if(Math.hypot(nx,nz)<.05){
      const a=active[0],x=start.z-a.z,z=a.x-start.x
      const side=Math.sign(x*(end.x-start.x)+z*(end.z-start.z))||1
      nx=side*x;nz=side*z
    }
    const d=.145/Math.hypot(nx,nz)
    const point={x:start.x+nx*d,z:start.z+nz*d}
    if(clear(start,point,active))return delta(point)
  }
  return {x:0,z:0}
}

// Some movements carry physical equipment keyed to the pilot's own
// clock. Slow that clock, including the gear and supporting footprints,
// if the commander steps into the route. Never pull the pilot sideways
// off a support or advance an experiment while its carrier is waiting.
export function clearTime(c:Offset,at:(t:number)=>Offset,start:number,end:number,radius:number){
  const dt=end-start
  if(dt<=0)return end
  const distance=(t:number)=>{
    const p=at(t)
    return Math.hypot(p.x-c.x,p.z-c.z)
  }
  const before=distance(start)
  if(before>=radius+1.17+2*dt)return end
  const after=distance(end)
  if(after>=before-1e-10)return end
  const margin=Math.max(0,before-radius)
  const step=Math.min(margin,dt*Math.sqrt(2*1.21*margin))
  const amount=clamp(step/(before-after))
  const t=start+amount*dt
  // Check the actual curve as well as the linear estimate. At contact
  // the pilot resumes as soon as the other astronaut clears the route.
  return amount===1||distance(t)>=radius?t:start
}
