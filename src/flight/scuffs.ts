import gear from '../data/spacecraft.json'
import {MOON} from './dynamics.ts'
import {sensorHeight,sensorOffset,sensorOutboard} from './landing.ts'
import {localDatum} from './lunarGravity.ts'
import {clamp,DEG} from './math.ts'
import type {State} from './state.ts'
import {fromCompass,ground,LEG_RADIUS} from './terrain.ts'
import {restYaw} from './eagle.ts'

type Point={x:number,y:number,z:number}
type Segment=[number,number,number,number]
export type Furrow={active:boolean,lines:Segment[]}
export type Marks={probes?:Furrow[],drift?:[number,number]}
export type Prints={pads?:Segment[],tips?:Point[]}

// Shared with the three animated probe switches. Follow the outboard
// rotation of the simplified rigid feeler until it clears the local bed.
// No gouge where a switch is off the ground.
export function probePosition(mount:Point,up:Point,radial:Point){
  function at(angle:number){
    const a=Math.sin(angle),b=Math.cos(angle)
    const h=-gear.probeDrop*b+sensorOffset*a,r=gear.probeDrop*a+sensorOffset*b
    return {x:mount.x+up.x*h+radial.x*r,y:mount.y+up.y*h+radial.y*r,z:mount.z+up.z*h+radial.z*r}
  }
  const free=(p:Point)=>p.y>=ground(p.x,p.z)
  if(free(at(0)))return
  let lo=0,hi=Math.PI*.75
  for(let j=0;j<10;j++){
    const mid=(lo+hi)*.5
    if(free(at(mid)))hi=mid
    else lo=mid
  }
  return {angle:hi,tip:at(hi)}
}

// Keep up to five linked or separate grooves per probe. Merge adjacent
// segments with the smallest lateral deviation first. If repeated hops
// leave six separate contacts, drop the shortest rather than joining
// unrelated contacts through the air.
export function drag(path:Furrow,p?:Point){
  if(!p){path.active=false;return}
  const lines=path.lines,last=lines.at(-1)
  if(last&&path.active){
    if(p.x===last[2]&&p.z===last[3])return
    lines.push([last[2],last[3],p.x,p.z])
  }else lines.push([p.x,p.z,p.x,p.z])
  path.active=true
  if(lines.length<=5)return
  let best=Infinity,pair=-1,shortest=Infinity,drop=0
  for(let i=0;i<lines.length;i++){
    const a=lines[i],b=lines[i+1]
    const u=a[2]-a[0],v=a[3]-a[1],d=u*u+v*v
    if(d<shortest){shortest=d;drop=i}
    if(!b||a[2]!==b[0]||a[3]!==b[1])continue
    const dx=b[2]-a[0],dz=b[3]-a[1],t=clamp((u*dx+v*dz)/Math.max(1e-12,dx*dx+dz*dz))
    const e=(u-t*dx)**2+(v-t*dz)**2
    if(e<best){pair=i;best=e}
  }
  if(pair<0)lines.splice(drop,1)
  else {
    const a=lines[pair],b=lines[pair+1]
    lines.splice(pair,2,[a[0],a[1],b[2],b[3]])
  }
}

// Deployed frame Z(−x/R) X(z/R) Y(yaw) Z(tilt) X(roll), using the same
// signs and datum as the independent landing-gear contact test. The yaw
// is what remains of the turn onto the site frame, zero near the ground.
export function bedFrame(s:State){
  const d=s.descent
  const {x,z,roll,tilt}=d
  const y=s.orbit.r-localDatum-(x*x+z*z)/(2*s.orbit.r)
  const a=tilt*DEG,b=roll*DEG
  const ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b)
  const cr=Math.cos(x/MOON.radius),sr=Math.sin(x/MOON.radius)
  const cz=Math.cos(z/MOON.radius),sz=Math.sin(z/MOON.radius)
  const turn=(restYaw-(d.yaw??restYaw))*DEG,ct=Math.cos(turn),st=Math.sin(turn)
  function align(i:number,j:number,k:number){
    const up=cb*j-sb*k,right=sb*j+cb*k
    const forward=i*ca-sa*up,vertical=i*sa+ca*up
    const west=forward*ct-right*st,north=forward*st+right*ct
    const h=vertical*cz-north*sz
    return {x:cr*west+sr*h,y:cr*h-sr*west,z:vertical*sz+north*cz}
  }
  return {x,z,y,align}
}

export function traceTips(s:State,marks:Marks,body:ReturnType<typeof bedFrame>){
  const d=s.descent
  if(d.h>=4&&!marks.probes)return
  const paths=marks.probes??=Array.from({length:3},()=>({active:false,lines:[]}))
  if(d.h>=4){for(const p of paths)drag(p);return}
  const {x,z,y,align}=body
  const up=align(0,1,0),r=LEG_RADIUS+sensorOutboard
  for(let k=0;k<3;k++){
    const dir=align(k===1?-1:0,0,k-1)
    const mount={x:x+r*dir.x+up.x*sensorHeight,y:y+r*dir.y+up.y*sensorHeight,z:z+r*dir.z+up.z*sensorHeight}
    drag(paths[k],probePosition(mount,up,dir)?.tip)
  }
  if(d.h<=0){const v=fromCompass(d.vx,d.dz);marks.drift=[v.x,v.z]}
}

// Shoe cuts use the intersection of the same revolved dish profile as
// padHit. The displaced rim is asymmetric under lateral motion.
export function seatedFoot(p:Point):Segment{
  const sink=clamp(ground(p.x,p.z)-p.y-.002,0,.13)
  const radius=.289+.069*clamp(sink/.025)+.055*clamp((sink-.025)/.04)+.056*clamp((sink-.065)/.07)
  return [p.x,p.z,radius,sink]
}

// Fixed-size contact window in the otherwise unused terrestrial sky
// columns. Three local bounding discs dismiss distant probe fragments.
export function contactWindow(data:Float32Array,history:Marks,frame:Prints){
  if(!history.probes&&!frame.pads)return
  const [u,v]=history.drift??[0,0]
  const v0=Math.hypot(u,v)
  data.set([u/Math.max(.2,v0),v/Math.max(.2,v0),frame.pads?.length??0,1],252)
  // Most fragments are far from the LM. Enclose the support of both
  // height and shading, including sloped banks and the whole drag path.
  let west=Infinity,east=-Infinity,south=Infinity,north=-Infinity
  frame.pads?.forEach((p,i)=>{
    data.set(p,160+i*4)
    const [x,z,r]=p,extent=r+.24
    west=Math.min(west,x-extent);east=Math.max(east,x+extent)
    south=Math.min(south,z-extent);north=Math.max(north,z+extent)
  })
  for(let k=0;k<3;k++){
    const line=history.probes?.[k],tip=frame.tips?.[k]
    if(!line?.lines.length&&!tip)continue
    const path:Furrow={active:line?.active??false,lines:line?.lines.slice()??[]}
    if(tip)drag(path,tip)
    let minX=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity
    const a=176+24*k
    path.lines.forEach(([x,z,r,t],i)=>{
      data.set([x,z,r,t],a+4+i*4)
      minX=Math.min(minX,x,r);maxX=Math.max(maxX,x,r)
      minZ=Math.min(minZ,z,t);maxZ=Math.max(maxZ,z,t)
    })
    data.set([.5*(minX+maxX),.5*(minZ+maxZ),(.5*Math.hypot(maxX-minX,maxZ-minZ)+.14)**2,path.lines.length],a)
    west=Math.min(west,minX-.14);east=Math.max(east,maxX+.14)
    south=Math.min(south,minZ-.14);north=Math.max(north,maxZ+.14)
  }
  if(west<=east)data.set([west,south,east,north],248)
}
