import {Matrix4,Quaternion,Vector3} from 'three'
import {clamp,smooth} from '../flight/math.ts'
import {hoopLayer,samplerPosition,sweepCenters} from '../flight/fieldwork.ts'
import {sweepLength,startBulk,cycle,sweepProgress} from '../flight/bulk.ts'
import {ground} from '../flight/terrain.ts'
import {relativeSpeed2} from './bagSupport.ts'
import {Clod,ToolFrame,Bed,PriorLoad,wall,floor,bag,type Support} from './granular.ts'
import {Fragment,Material,Stage,bladeLayer} from './simulation.ts'
import {chipRatio} from './loads.ts'
import {bulkBegin,pouchBegin} from './trace.ts'

const v=()=>new Vector3(),origin=v(),arm=v(),omega=v(),inverse=new Quaternion()
const delta=v(),still=v()
const lockWall=(p:Fragment,s:Support)=>{
  // A parcel wedged between a large clast and the cloth must stay
  // on its side of the panel even after a correction > one diameter.
  if(p.stage!==Stage.Receiver||p.p.y>-.004)return
  const {x,y,z}=p.p
  if(.109-Math.abs(x)<p.r)wall(p,delta.set(-Math.sign(x),0,0),.109-Math.abs(x),still,.4,.08)
  if(.074-Math.abs(z)<p.r)wall(p,delta.set(0,0,-Math.sign(z)),.074-Math.abs(z),still,.4,.08)
  if(y<-.42-s.drop+p.r)floor(p,-.42-s.drop,s)
}
/** A small fraction of the unconfined fines sheds from a tumbling
 * clod. Three opposite pairs have zero net relative momentum. The
 * six points form an isotropic shell. Match the detached mass's
 * share of the sphere's angular momentum, and allocate the remaining
 * kinetic energy between separation and internal dissipation. */
export function fracture(p:Fragment,w:Vector3,axes:Quaternion){
  const ratio=chipRatio,r=(1.004+ratio)*p.r
  const mass=p.mass*ratio**3
  const inertia=.4*p.r*p.r,orbital=2*r*r/3
  const factor=inertia/orbital
  const radial=.78*Math.sqrt(inertia*(1-factor))*w.length()
  const children=[]
  for(let i=0;i<3;i++)for(const side of [-1,1]){
    const chip=new Fragment(mass,Material.Chip)
    arm.set(0,0,0).setComponent(i,side).applyQuaternion(axes)
    chip.p.copy(p.p).addScaledVector(arm,r)
    chip.v.crossVectors(w,arm).multiplyScalar(r*factor).addScaledVector(arm,radial).add(p.v)
    chip.rotation.copy(axes)
    children.push(chip)
  }
  p.mass-=6*mass
  return children
}
export type Stream={p:Fragment;points:Float32Array;touch:Uint8Array;start:number;end:number}
type Moving=Stream&{motion:Float32Array,anchor:Matrix4,splitOff?:number,hitFrom?:number}
const moving=()=>({point:v(),speed:v(),r:0})
type Boundary=ReturnType<typeof moving>
const target=v()
function carry(q:Boundary,data:Moving,k:number,u=1){
  const j=data.end?Math.min(data.end,k):k
  q.r=data.p.r
  q.point.fromArray(data.points,j*7)
  if(j===k&&j>data.start&&u<1)q.point.lerp(target.fromArray(data.points,(j-1)*7),1-u)
  if(j===k)q.speed.fromArray(data.motion,j*6)
  else q.speed.set(0,0,0)
}
function pushFrom(p:Fragment,clods:Boundary[]){
  for(const q of clods){
    const r=q.r+p.r
    if(!q.r||Math.abs(q.point.y-p.p.y)>r)continue
    const d2=delta.subVectors(p.p,q.point).lengthSq()
    if(d2<r*r&&d2>1e-16)wall(p,delta.normalize(),Math.sqrt(d2)-q.r,q.speed,.67,.23)
  }
}
function attempt(data:Moving,clods:Boundary[],i:number,k:number,free?:(p:Fragment)=>boolean){
  const p=data.p,q=clods[i]
  omega.fromArray(data.motion,k*6+3)
  if(omega.length()*p.r<.004)return
  const before=p.p.clone(),speed=p.v.clone(),mass=p.mass
  p.p.copy(q.point);p.v.copy(q.speed)
  const newborn=fracture(p,omega,inverse.fromArray(data.points,k*7+3).normalize())
  p.p.copy(before);p.v.copy(speed)
  if(newborn.some(c=>clods.some((other,h)=>i!==h&&other.r>0&&c.p.distanceToSquared(other.point)<(c.r+other.r)**2)||free&&!free(c))){
    p.mass=mass
    return
  }
  data.splitOff=k
  return newborn
}
// Use the resolved trajectory as a moving collision boundary. Recoil
// of a detached population (under 0.6% of the passing clod) back onto
// those boundaries is neglected after separation.
const tipStart=(hz:number)=>Math.floor((17.66-bulkBegin)*hz)
export function shedGrains(paths:Moving[],frames:Matrix4[],rim:Matrix4,pile:PriorLoad,hz:number,returning:Stream[],shifts:number[],rates:number[]){
  const dt=1/hz,previous=new Matrix4(),tray=new ToolFrame()
  tray.mu=.45
  const clods=paths.map(moving)
  const pathsOut:Stream[]=[...returning]
  const grains:Fragment[]=returning.map(t=>t.p)
  const batch=new Bed(grains),resting=new PriorLoad()
  const support={drop:0,speed:0,mass:Infinity}
  const collide=(b:Clod)=>{
    const p=b as Fragment
    if(p.p.y>-.04)tray.tray(p)
    const old=p.touches
    lockWall(p,support)
    bag(p,-.42,support)
    if(p.touches>old&&p.p.y>-.02)p.rimHits++
    if(p.p.y<0&&Math.abs(p.p.x)<.11&&Math.abs(p.p.z)<.075){pile.collide(p,support);resting.collide(p,support)}
    pushFrom(p,clods)
    lockWall(p,support)
    if(p.p.y<-.60){
      origin.copy(p.p).applyMatrix4(rim)
      floor(p,ground(origin.x,origin.z)-rim.elements[13])
    }
  }
  const start=tipStart(hz)
  previous.copy(frames[start-1]).invert()
  let peak=0
  for(let k=start;k<frames.length;k++){
    const time=bulkBegin+k*dt
    const pan=frames[k].clone().invert()
    tray.set(pan,previous,dt)
    previous.copy(pan)
    support.drop=shifts[k];support.speed=rates[k]
    for(let i=0;i<paths.length;i++){
      const b=clods[i],path=paths[i]
      carry(b,path,k)
      if(path.end&&k>path.end){
        b.point.y+=shifts[path.end]-support.drop
        b.speed.y=-support.speed
      }
    }
    batch.step(dt,collide,3)
    for(let i=0;i<paths.length;i++){
      const data=paths[i],q=clods[i],p=data.p
      if(p.material!==Material.Soil||data.splitOff!=null||time>18.60)continue
      const local=origin.copy(q.point).applyMatrix4(frames[k])
      if(local.z<.075-.046*Math.max(0,local.y-.001)/.15+1.17*q.r)continue
      if(local.z>.21||Math.abs(local.x)>.07||q.point.y<.02)continue
      const newborn=attempt(data,clods,i,k)
      if(!newborn)continue
      for(const a of newborn){
        a.active=true
        a.stage=Stage.Free
        a.start=time
        grains.push(a)
        pathsOut.push({p:a,points:new Float32Array(7*frames.length),touch:new Uint8Array(frames.length),start:k,end:0})
      }
    }
    const sleep:Clod[]=[]
    for(const item of pathsOut){
      const {p,points}=item
      if(!p.active)continue
      p.p.toArray(points,k*7);p.rotation.toArray(points,k*7+3)
      item.touch[k]=+!!p.touches
      peak=Math.max(peak,p.v.lengthSq())
      if(p.p.y<-p.r&&Math.abs(p.p.x)<.11&&Math.abs(p.p.z)<.075){
        p.caught=Math.min(p.caught,time)
        p.stage=Stage.Receiver
      }
      // Allow tiny separations between successive contacts, but
      // capture only in contact and after a sustained low relative speed.
      if(p.p.y<-.015&&relativeSpeed2(p,support)<.00051){
        if(++p.sleep>=.084*hz&&p.touches){
          p.finalSpeed2=relativeSpeed2(p,support)
          p.active=false;item.end=k;p.parked=time
          if(p.stage===Stage.Receiver){p.p.y+=support.drop;sleep.push(p)}
        }
      }else p.sleep=0
    }
    if(sleep.length)resting.add(sleep)
  }
  return {traces:pathsOut,retained:grains.filter(p=>p.stage===Stage.Receiver&&p.p.y>-.425),peak:Math.sqrt(peak)}
}

type Escaped=Stream&{anchor:Matrix4}
/** Shear at an open edge. A tumbling parcel that has touched the lip
 * and is crossing the cheek can release part of its surface. Only
 * detach when there is actual clearance from bed, tool and neighbours.
 * Released grains can hit the plate again, the other moving parcels or
 * one another before settling in or around the same cut. */
export function shear(paths:Moving[],frames:Matrix4[],rim:Matrix4|undefined,n:number,hz:number){
  const tray=new ToolFrame(),site=v(),local=v(),relative=v()
  const early=!rim,origin=rim??new Matrix4(),base=origin.elements[13]
  const dt=1/hz
  const guides=paths.map(moving),traces:Escaped[]=[]
  const grains:Fragment[]=[]
  const batch=new Bed(grains),rest=new PriorLoad()
  const source=new Map<Fragment,Moving>(),touches=new Set<Fragment>()
  let time=0,sweep=0
  const height=(p:Fragment,r:Moving)=>{
    const q=site.copy(p.p).applyMatrix4(r.anchor)
    if(q.y>.3)return -Infinity
    const body=r.p as Fragment&{station:number}
    const layer=early?hoopLayer(body.station,q.x,clamp((q.z+.213)/.421)):bladeLayer(n,q.x,q.z)
    const edge=early?.421*smooth(sweepCenters[body.station]-.387,sweepCenters[body.station]+.478,sweep)-.213:sweepLength*(sweep-.5)-.005
    local.copy(p.p).applyMatrix4(origin)
    return ground(local.x,local.z)-base-Math.max(0,layer-Math.max(0,q.z-edge))
  }
  const tool=(p:Fragment)=>{
    if(early)tray.pouch(p,smooth(21.418,22.788,sweep))
    else tray.tray(p)
  }
  const strike=(b:Clod)=>{
    const p=b as Fragment
    tool(p)
    pushFrom(p,guides)
    rest.collide(p)
    const hits=p.touches
    floor(p,height(p,source.get(p)!))
    if(hits<p.touches)touches.add(p)
  }
  if(!early)tray.mu=.45
  const from=early?pouchBegin:bulkBegin
  const to=early?20:9.38
  const prev=new Matrix4(),pan=new Matrix4(),at=new Matrix4()
  const a=new Quaternion(),b=new Quaternion(),q=new Quaternion(),start=v(),end=v(),point=v()
  const limit=early?frames.length:tipStart(hz)
  const struck=new Set<Clod>()
  for(let k=1;k<limit;k++){
    time=from+k*dt
    sweep=early?samplerPosition(time)-4:sweepProgress(startBulk+n*cycle+time,n)
    if((early?sweep:time)>to&&grains.every(c=>!c.active))break
    prev.copy(frames[k-1]).invert()
    pan.copy(frames[k]).invert()
    start.setFromMatrixPosition(prev);end.setFromMatrixPosition(pan)
    a.setFromRotationMatrix(prev);b.setFromRotationMatrix(pan)
    const travel=start.distanceTo(end)+.18*a.angleTo(b)
    const sub=grains.some(g=>g.active)?clamp(Math.ceil(travel/.0013),1,12):1
    touches.clear();struck.clear()
    for(let j=1;j<=sub;j++){
      const u=j/sub
      at.makeRotationFromQuaternion(q.slerpQuaternions(a,b,u)).setPosition(point.lerpVectors(start,end,u))
      tray.set(at,prev,dt/sub);prev.copy(at)
      for(let h=0;h<paths.length;h++){
        const r=paths[h]
        if(k>=r.start)carry(guides[h],r,k,u)
      }
      batch.step(dt/sub,strike,3)
      for(const p of batch.active)if(p.touches)struck.add(p)
    }
    for(let h=0;h<paths.length;h++){
      const r=paths[h],q=guides[h]
      if(r.p.material!==Material.Soil||r.splitOff!=null||r.hitFrom==null||k<r.hitFrom||k-r.hitFrom>hz*.42||q.speed.lengthSq()<.066**2)continue
      const point=local.copy(q.point).applyMatrix4(frames[k])
      const motion=relative.copy(q.speed).transformDirection(frames[k])
      if(Math.abs(point.x)<(early?.019:.039)||point.x*motion.x<.009)continue
      const release=attempt(r,guides,h,k,c=>{
        if(c.p.y-height(c,r)<c.r-.00017)return false
        tool(c)
        return !c.touches
      })
      if(!release)continue
      for(const c of release){
        c.active=true
        c.stage=Stage.Free
        c.start=time
        Object.assign(c,{station:(r.p as Fragment&{station:number}).station})
        source.set(c,r)
        grains.push(c)
        traces.push({p:c,anchor:r.anchor,start:k,end:0,points:new Float32Array(7*frames.length),touch:new Uint8Array(frames.length)})
      }
    }
    const sleep:Clod[]=[]
    for(const r of traces)if(r.p.active){
      const p=r.p
      p.p.toArray(r.points,k*7)
      p.rotation.toArray(r.points,k*7+3)
      r.touch[k]=+struck.has(p)
      if(early){
        const inner=tray.point(p)
        if(inner.z<0&&inner.z>-.165&&inner.x*inner.x+inner.y*inner.y<.048**2){
          p.caught=Math.min(p.caught,time)
          p.stage=Stage.Carried
        }else p.stage=Stage.Free
      }
      if(touches.has(p)&&p.v.lengthSq()+.4*p.r*p.r*p.spin.lengthSq()<.0004){
        if(++p.sleep>.096*hz){
          p.active=false;p.stage=Stage.Deposited;p.parked=time
          r.end=k;sleep.push(p)
        }
      }else p.sleep=0
    }
    if(sleep.length)rest.add(sleep)
  }
  return traces
}

