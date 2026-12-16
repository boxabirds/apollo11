import type {Matrix4} from 'three'
import {Y,child,V} from '../gpu/geometry.ts'
import {smooth,random,TAU,clamp} from '../flight/math.ts'
import {ground} from '../flight/terrain.ts'
import {samplerPath,samplerPosition,samplerSeconds,samplerLength,sweepCenters,hoopLayer,hoopRadius,bites} from '../flight/fieldwork.ts'
import {survey,receivingPouch} from '../world/contingency.ts'
import {poseAt} from '../world/fieldKit.ts'
import type {State} from '../flight/state.ts'
import {Clod,ToolFrame,Bed,floor} from './granular.ts'
import {Fragment,Material,Stage,total,type SimOptions} from './simulation.ts'
import {buried} from './loads.ts'

// Contingency bag, JSC 12522 table 2, grams. Individual identification
// from the 16 mm window film is tentative. Locations of small fragments
// in the five cuts are reconstructed. Positive values are basalt.
const pieces=[
  [-250,-8.59,-9.3],[-3.53], [95.59,-8.87,-1.81], [68.12,5.53],[-66,2.7,3.13]
]
export class PouchFragment extends Fragment{
  station=0
  inBag=false
}
export function hoopMotion(s:State,t:number){
  const {frame,grip,present}=survey(s,t)
  return receivingPouch(frame,t,child(grip,0,-samplerLength,0),present).bag
}
export function hoopSites(s:State){
  return survey(s,5).rocks.map(({at,index,rest})=>{
    const matrix=poseAt(rest).multiply(Y(samplerPath(at).heading))
    return {at,index,matrix,inv:matrix.clone().invert()}
  })
}
// Circular segment inside the mouth. Integrate measured width at
// each depth, then use the same profile for collision and rendering.
export function volumeAt(i:number){
  let sum=0
  for(let j=0;j<512;j++){
    const y=hoopRadius-hoopLayer(i,0,(j+.5)/512)
    sum+=hoopRadius**2*Math.acos(y/hoopRadius)-y*Math.sqrt(hoopRadius**2-y*y)
  }
  return sum*.421/512
}
export function pouchBed(i:number,bulkDensity=1500){
  const rng=random((i+15)*90173)
  const make=(kg:number,kind:Material)=>{const q=new PouchFragment(kg,kind);q.station=i;return q}
  const list=pieces[i].map((g,j)=>{
    const p=make(.001*Math.abs(g),g<0?Material.Breccia:Material.Basalt)
    const z=j===0?-.012:j===1?-.092:i===4?-.131:.065
    const x=j?-.005:.001
    p.p.set(x,p.r-.45*hoopLayer(i,x,(z+.213)/.421),z)
    return p
  })
  let soilVolume=volumeAt(i)
  for(const p of list)soilVolume-=buried(p.r,p.r-p.p.y)
  const quadrature=[]
  let weight=0
  for(let j=0;j<19;j++)for(let k=0;k<3;k++){
    const z=.421*((j+.26+.48*rng())/19)-.213
    const x=(k-1+.41*rng()-.205)*.015
    const h=hoopLayer(i,x,(z+.213)/.421)
    if(h<.0004||list.some(g=>(g.p.x-x)**2+(g.p.z-z)**2<(g.r+.002)**2))continue
    const w=h*(.65+.7*rng())
    quadrature.push({x,z,w,h})
    weight+=w
  }
  for(const {x,z,w,h} of quadrature){
    const p=make(soilVolume*bulkDensity*w/weight,Material.Soil)
    p.p.set(x,p.r-.61*h,z)
    list.push(p)
  }
  for(const p of list){
    p.rotation.setFromAxisAngle(V(rng()-.5,rng()-.5,rng()-.5).normalize(),rng()*TAU)
  }
  return list
}

export type PouchFrame={time:number,t:number,particles:PouchFragment[],tray:ToolFrame,sites:ReturnType<typeof hoopSites>}
export function pouchCuts(s:State,observe?:(frame:PouchFrame)=>void,options:SimOptions&{density?:number}={}){
  const {hz=180,iterations=4,until=22.8}=options,dt=1/hz
  const sites=hoopSites(s),tray=new ToolFrame()
  const particles=sites.flatMap(({matrix,index})=>pouchBed(index,options.density).map(q=>{
    q.p.applyMatrix4(matrix)
    const h=ground(q.p.x,q.p.z)-matrix.elements[13]
    q.p.y+=h
    return q
  }))
  const bed=new Bed(particles),temp=V()
  let time=samplerSeconds(8.115),t=samplerPosition(time)-4,last=hoopMotion(s,t)
  let closure=0
  const walls=(q:Clod)=>{
    const p=q as PouchFragment
    let count=p.touches
    tray.pouch(p,closure)
    if(p.touches>count)p.panHits++
    const site=sites[p.station]
    if(p.p.y>site.matrix.elements[13]+.28)return
    temp.copy(p.p).applyMatrix4(site.inv)
    const u=clamp((temp.z+.213)/.421)
    const edge=.421*smooth(site.at-.387,site.at+.478,t)-.213
    const d=Math.max(0,hoopLayer(p.station,temp.x,u)-Math.max(0,temp.z-edge))
    count=p.touches
    floor(p,ground(p.p.x,p.p.z)-d)
    if(p.touches>count)p.bedHits++
  }
  let peak=0,speed=0,min=1
  for(let k=0;t<until;k++){
    time=samplerSeconds(8.115)+dt*k
    t=samplerPosition(time)-4
    closure=smooth(21.418,22.788,t)
    const pose=hoopMotion(s,t)
    speed=Math.max(speed,V().setFromMatrixPosition(last).distanceTo(temp.setFromMatrixPosition(pose))*hz)
    tray.set(pose,last,dt)
    last=pose
    for(const p of particles)if(p.stage===Stage.Dormant&&t>sweepCenters[p.station]-.433&&tray.point(p).z<p.r+.0035){
      p.stage=Stage.Sweep
      p.active=true
      p.start=time
    }
    bed.step(dt,walls,iterations)
    for(const p of particles)if(p.active){
      const pt=tray.point(p)
      const deep=pt.z<0&&pt.z>-.165
      p.inBag=deep&&pt.x*pt.x+pt.y*pt.y<.048**2
      if(p.inBag){
        p.stage=Stage.Carried
        p.caught=Math.min(p.caught,time)
        min=Math.min(min,pt.z)
      }else if(pt.lengthSq()>.24**2&&t>sweepCenters[p.station]+.48){
        p.stage=Stage.Free
        if(p.v.lengthSq()<.0004&&p.bedHits&&++p.sleep>.094*hz){
          p.active=false
          p.parked=time
          p.stage=Stage.Deposited
        }
      }
      peak=Math.max(peak,p.v.lengthSq())
    }
    observe?.({time,t,particles,tray,sites})
  }
  const retained=particles.filter(p=>p.inBag)
  return {particles,retained,sites,peak:Math.sqrt(peak),speed,min,loose:total(particles),weighed:total(retained)}
}
