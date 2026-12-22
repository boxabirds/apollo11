import type {Matrix4} from 'three'
import {M,V,Y,child,type Frame} from '../gpu/geometry.ts'
import {clamp,smooth} from '../flight/math.ts'
import {ground,terrainRevision} from '../flight/terrain.ts'
import {samplerPath,samplerSeconds,sweepCenters,scoopTime,earlyMass} from '../flight/fieldwork.ts'
import {strokeTime,cycle,startBulk,scoops,sweepProgress,sweepLength,sealBulk} from '../flight/bulk.ts'
import type {State} from '../flight/state.ts'
import {cache,finished,massAt,pose,poured,readKey,started,ticks,type Track,type Clips} from '../sampling/trace.ts'
import {separateFraction} from '../sampling/loads.ts'
import {depth} from '../cloth/sampleBag.ts'
import {poseAt} from './fieldKit.ts'

const appearance=['soilCharge','basalt','breccia','looseGrain'] as const
const angular=V(),local=M(),drawn=M()
// Keep the distant approximation in one instance batch, contiguous
// with loose grains of the same mesh. Reuse scratch storage.
const far:Matrix4[]=[],value:number[]=[]
let pending=0
function flush(f:Frame,early=0){
  for(let i=0;i<pending;i++)f.draw('looseGrain',far[i],value[i],early)
  pending=0
}
// Frame.draw copies each instance immediately. Material-major submission
// keeps most parcels in one indexed draw even after the last traverse.
function show(f:Frame,m:Matrix4,p:Track,exposed=1,k=Infinity){
  if(!exposed)return
  const wobble=(p.first%53)/52
  const r=p.r*exposed*(p.splitOff!==65535&&k<p.splitOff?Math.cbrt(1/(1-separateFraction)):1)
  const stone=p.kind===1||p.kind===2
  if(stone)angular.set(r*1.065,r*1.16,r)
  else angular.set(r*(1.01+.11*wobble),r*(.96+.1*wobble),r*(1.06-.13*wobble))
  // Drop the attached facets below a few pixels, but keep the same
  // radius and track. Unresolved loose grains retain their mass.
  const e=m.elements,eye=f.cam.eye
  const d2=(e[12]-eye.x)**2+(e[13]-eye.y)**2+(e[14]-eye.z)**2
  if(p.kind===3&&r*r<1.55e-7*d2)return
  const low=!p.kind&&r*r<.0000068*d2
  const shade=stone?.94:1.337+.286*wobble
  if(low||p.kind===3){
    ;(far[pending]??=M()).copy(m).scale(angular)
    value[pending++]=shade
    return
  }
  f.draw(appearance[p.kind],drawn.copy(m).scale(angular),shade,Number(p.early))
}

const resting=new WeakMap<Track,{x:number,z:number,revision:number,before?:Matrix4,after?:Matrix4}>()
// A save may have landed elsewhere. Reuse the spill trajectory relative
// to the surveyed site, then seat the final rest point on its local bed.
function atRest(c:Clips,p:Track,site:Matrix4,done:boolean,origin:Origin){
  const k=site.elements,x=k[12],z=k[14]
  let q=resting.get(p)
  if(!q||q.x!==x||q.z!==z||q.revision!==terrainRevision)resting.set(p,q={x,z,revision:terrainRevision})
  const label=done?'after':'before'
  if(q[label])return q[label]!
  const mat=done?readKey(c.data,p.last,M()):M().makeRotationFromQuaternion(p.initial).setPosition(p.nominal)
  const e=mat.premultiply(site).elements
  const x0=c.x+x-origin.x,z0=c.z+z-origin.z
  e[13]+=ground(e[12],e[14])-k[13]-ground(x0+e[12]-x,z0+e[14]-z)+ground(x0,z0)
  q[label]=mat
  return mat
}

type Origin=State['descent']
type TraceCut={at:number,index:number,rest:ReturnType<typeof V>}
const pouchWalls=new Float32Array(4*360)
export function earlySoil(s:State,f:Frame,rocks:TraceCut[],elapsed:number,frame:Matrix4,visible:boolean,cuts?:Set<number>){
  const c=cache
  if(!c)return {fill:0,support:undefined}
  const k=ticks(c,true,samplerSeconds(elapsed))
  const lifted=scoopTime(elapsed)>sweepCenters.at(-1)!+.69
  let mass=0,count=0
  for(const {index,at,rest} of rocks){
    const site=poseAt(rest).multiply(Y(samplerPath(at).heading))
    const cut=!cuts||cuts.has(index)
    for(const p of c.early[index]){
      if(!cut||!started(c.data,p,k)){
        if(p.kind===1||p.kind===2)show(f,atRest(c,p,site,false,s.descent),p)
        continue
      }
      if(!p.carried){
        if(finished(c.data,p,k))show(f,atRest(c,p,site,true,s.descent),p)
        else show(f,pose(c,p,k,local).premultiply(site),p)
        continue
      }
      pose(c,p,k,local)
      const e=local.elements
      // The retained tracks can briefly rise above the hoop and land
      // back inside as the load turns. Count the whole collected mass
      // after lift-off, but only clasts below the mouth support the film.
      const inside=e[14]<0&&e[12]**2+e[13]**2<.048**2
      if(inside||lifted)mass+=massAt(c,p,k)
      if(inside){
        pouchWalls[count++]=e[12]
        pouchWalls[count++]=e[13]
        pouchWalls[count++]=e[14]
        pouchWalls[count++]=p.r
      }
      if(visible&&elapsed<36)show(f,local.premultiply(frame),p,1,k)
    }
  }
  flush(f,1)
  return {fill:5*clamp(mass/earlyMass),support:count?pouchWalls.subarray(0,count):undefined}
}

export function bulkSoil(f:Frame,origin:Origin,at:number,current:number,pan:Matrix4,rim:Matrix4,base:Matrix4,height:number,trips=false){
  const c=cache
  const selected=M()
  if(!c)return selected
  const fill=child(base,0,depth,0)
  for(const kind of [0,3,1,2])for(const site of scoops){
    const i=site.n,t=strokeTime(at,i,trips),k=ticks(c,false,t)
    // The continuous bed represents uncut fines. Resolve its clods as
    // the moving lip cuts each cell from the surface. Grains detached
    // by a pour are sub-pixel and obscured inside the previous load.
    if((kind===0||kind===3)&&t<7.264)continue
    const edge=(sweepProgress(at,i)-.5)*sweepLength
    const x=origin.x+site.x,z=origin.z+site.z
    const frame=M(x,ground(x,z),z).multiply(Y(site.heading))
    for(const p of c.byKind[i][kind]){
      if(p.carried&&(at>sealBulk+1.625||kind===3&&i<current&&finished(c.data,p,k)))continue
      const stone=kind===1||kind===2
      let m
      if(!started(c.data,p,k)){
        if(!stone)continue
        m=atRest(c,p,frame,false,origin)
      }else if(!p.carried){
        if(finished(c.data,p,k))m=atRest(c,p,frame,true,origin)
        else m=pose(c,p,k,local).premultiply(frame)
      }else if(poured(c.data,p,k)){
        pose(c,p,k,local)
        // The solved trajectory already includes the moving floor.
        // Only after sleep convert the terminal point to hoop-relative
        // coordinates, preserving displacement at the instant of capture.
        if(finished(c.data,p,k)){
          local.elements[13]+=p.seat
          if(i<current&&local.elements[13]+p.r<height-depth-.117)continue
          m=local.premultiply(fill)
        }else m=local.premultiply(rim)
      }else m=pose(c,p,k,local).premultiply(pan)
      if(i===current&&stone)selected.copy(m)
      show(f,m,p,kind===0&&t<8.49?smooth(-p.r-.001,p.r,edge-p.nominal.z):1,k)
    }
  }
  flush(f)
  return selected
}
