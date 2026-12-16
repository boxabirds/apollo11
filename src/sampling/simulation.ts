// Offline contact integration for scripted cuts. The same rigid
// transforms drive the visible scoop, the handles and the contacts.
// This module is also used by the independent replay and sensitivity tests.
import type {Matrix4} from 'three'
import {random,clamp,smooth,TAU} from '../flight/math.ts'
import {startBulk,cycle,scoops,sweepProgress,meanDepth,depthAt,bulkCrew,
  grainDensity,bagClamp,bladeWidth as width,sweepLength as length} from '../flight/bulk.ts'
import {ground} from '../flight/terrain.ts'
import type {State} from '../flight/state.ts'
import {M,V,Y,child} from '../gpu/geometry.ts'
import {station} from '../world/fieldKit.ts'
import {sampling} from '../world/bulk.ts'
import {Clod,Bed,ToolFrame,PriorLoad,floor,bag} from './granular.ts'
import {BagSupport,relativeSpeed2} from './bagSupport.ts'
import {hard,radius,buried} from './loads.ts'

export const enum Stage { Dormant, Sweep, Carried, Free, Receiver, Deposited }
export const enum Material { Soil, Basalt, Breccia, Chip }
export class Fragment extends Clod {
  stage=Stage.Dormant
  localZ=0
  start=Infinity
  entering=Infinity
  caught=Infinity
  parked=Infinity
  sleep=0
  panHits=0
  rimHits=0
  bedHits=0
  finalSpeed2=0
  constructor(mass:number,readonly material:Material){
    super(radius(mass),mass)
    this.active=false
  }
}
export const total=(grains:Clod[])=>grains.reduce((s,p)=>s+p.mass,0)
export function bladeLayer(n:number,x:number,z:number) {
  const h=depthAt(n,clamp(z/length+.5))
  const edge=.006+.64*h
  return h*(1-smooth(width*.5-edge,width*.5+edge,Math.abs(x)))
}
/** Stratified quadrature of the uncut surface. Each parcel represents
 * an equal planform cell weighted by local acquired depth. A coarse
 * stone occupies part of the cut before the lip passes under it. */
export function swathBed(n:number){
  const rng=random((n+13)*175539)
  const stone=new Fragment(hard[n],n%3===1?Material.Breccia:Material.Basalt)
  const z0=(-.132+.129*rng())*length,x0=(rng()-.5)*.017
  const at=bladeLayer(n,x0,z0)
  const soil=grainDensity*(length*width*meanDepth(n)-buried(stone.r,at))
  stone.p.set(x0,stone.r-Math.min(stone.r*.81,at-.002),z0)
  const cols=6,rows=27
  const entries=[]
  let sum=0
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const z=length*((j+.28+.44*rng())/rows-.5)
    const x=(width-.011)*((i+.23+.54*rng())/cols-.5)
    const h=bladeLayer(n,x,z)
    const d=(x-x0)**2+(z-z0)**2
    if(d<(stone.r+.004)**2)continue
    const weight=h*(.59+rng()*.82)
    entries.push({x,z,h,weight})
    sum+=weight
  }
  const objects=[stone]
  for(const {x,z,h,weight} of entries){
    const q=new Fragment(soil*weight/sum,Material.Soil)
    q.p.set(x,q.r+.002-h,z)
    objects.push(q)
  }
  for(const q of objects)q.rotation.setFromAxisAngle(V(rng()-.5,rng()-.5,rng()-.5).normalize(),rng()*TAU)
  return objects
}

export type SimOptions={hz?:number,iterations?:number,mu?:number,until?:number,preload?:number}
/** Sampling observer receives coordinates in the fixed upper hoop frame.
 * Preserve rotation and translation of the pan separately for local playback. */
export function bulkCut(s:State,n:number,pile:PriorLoad,observe?:(frame:BulkFrame)=>void,options:SimOptions={}){
  const {hz=240,iterations=4,mu=.45,until=23.00}=options,dt=1/hz
  const particles=swathBed(n),site=scoops[n],bed=new Bed(particles),tray=new ToolFrame()
  tray.mu=mu
  const table=station(s),rim=child(table,...bagClamp),inv=rim.clone().invert()
  const x=s.descent.x+site.x,z=s.descent.z+site.z
  const plane=M(x,ground(x,z),z).multiply(Y(site.heading))
  const frame=inv.clone().multiply(plane)
  const local=frame.clone().invert(),level=frame.elements[13]
  for(const q of particles){
    q.localZ=q.p.z
    q.p.applyMatrix4(plane)
    q.p.y+=ground(q.p.x,q.p.z)-plane.elements[13]
    q.p.applyMatrix4(inv)
  }
  const start=startBulk+cycle*n
  const pose=(t:number)=>{
    const at=start+Math.min(t,cycle-.00001)
    const a=bulkCrew(at),x=s.descent.x+a.x,z=s.descent.z+a.z
    const actor={frame:M(x,ground(x,z),z).multiply(Y(a.heading)),pose:{move:0,step:0,eva:true}}
    return sampling(s,at,table,M(),actor).pan.premultiply(inv)
  }
  const pLocal=V(),pWorld=V()
  const settled=new PriorLoad(),support=new BagSupport(options.preload??total(pile.bodies))
  let edge=-length*.5,time=7.264
  const walls=(q:Clod)=>{
    const p=q as Fragment
    let pre=p.touches
    tray.tray(p)
    if(p.touches>pre)p.panHits++
    const y=p.p.y
    if(time>16&&y<.056){
      pre=p.touches
      bag(p,-.42,support)
      if(p.touches>pre&&y>-.03)p.rimHits++
      if(y<0&&Math.abs(p.p.x)<.11&&Math.abs(p.p.z)<.075){
        pile.collide(p,support)
        settled.collide(p,support)
      }
    }
    if(y<Math.max(level,-.845)+.27){
      pLocal.copy(p.p).applyMatrix4(local)
      pWorld.copy(p.p).applyMatrix4(rim)
      const h=Math.max(0,bladeLayer(n,pLocal.x,pLocal.z)-Math.max(0,pLocal.z-edge+.005))
      pre=p.touches
      floor(p,ground(pWorld.x,pWorld.z)-rim.elements[13]-h)
      if(p.touches>pre)p.bedHits++
    }
  }
  let last=pose(time),peak=0,spin=0,carry=0,peakTurn=0
  for(let k=0;k<=Math.round((until-7.264)*hz);k++){
    time=7.264+k*dt
    const pan=time>cycle?last:pose(time)
    tray.set(pan,last,dt)
    if(k&&time<cycle)peakTurn=Math.max(peakTurn,V().setFromMatrixPosition(pan).distanceTo(V().setFromMatrixPosition(last))*hz)
    last=pan
    edge=length*(sweepProgress(start+time)-.5)
    if(time<9)for(const p of particles)if(p.stage===Stage.Dormant&&edge>p.localZ-p.r-.001){
      p.active=true
      p.stage=Stage.Sweep
      p.start=time
    }
    if(time>16)support.step(dt)
    bed.step(dt,walls,iterations)
    const stopping:Clod[]=[]
    for(const p of particles)if(p.active){
      peak=Math.max(peak,p.v.lengthSq())
      spin=Math.max(spin,p.spin.lengthSq())
      if(time>9.9&&time<17.41&&p.p.y>level+.18)p.stage=Stage.Carried
      if(time>17.41){
        if(p.stage===Stage.Carried&&tray.point(p).z>.076+p.r)p.stage=Stage.Free
        if(p.p.y<0&&Math.abs(p.p.x)<.11&&Math.abs(p.p.z)<.075){
          p.entering=Math.min(p.entering,time)
          if(p.p.y<-p.r){
            p.caught=Math.min(p.caught,time)
            p.stage=Stage.Receiver
          }
        }
      }
      // Body can sleep only after the last arrival. Count both
      // translational and angular motion in the speed threshold.
      if(time>cycle&&p.stage===Stage.Receiver&&p.touches&&
         relativeSpeed2(p,support)<.00018){
        if(++p.sleep>=.16*hz){
          p.finalSpeed2=relativeSpeed2(p,support)
          p.active=false
          p.parked=time
          stopping.push(p)
        }
      }else if(time>9&&p.bedHits&&p.p.y<Math.max(level,-.845)+.22&&p.v.lengthSq()<.00025){
        if(++p.sleep>=hz*.13){
          p.stage=Stage.Deposited
          p.active=false
          p.parked=time
        }
      }else p.sleep=0
    }
    if(time<17.41)carry=total(particles.filter(p=>p.stage===Stage.Carried))
    observe?.({time,particles,tray,local,plane,rim,support})
    if(stopping.length){
      for(const q of stopping)support.settle(q)
      settled.add(stopping)
    }
  }
  const retained=particles.filter(p=>p.stage===Stage.Receiver&&p.p.y>-.424&&p.p.y<0&&Math.abs(p.p.x)<.11&&Math.abs(p.p.z)<.075)
  pile.add(retained)
  return {n,particles,retained,carry,loose:total(particles),weighed:total(retained),peak:Math.sqrt(peak),
    spin:Math.sqrt(spin),peakTurn,level,height:pile.height+.42,support}
}
export type BulkFrame={time:number,particles:Fragment[],tray:ToolFrame,local:Matrix4,plane:Matrix4,rim:Matrix4,support:BagSupport}

