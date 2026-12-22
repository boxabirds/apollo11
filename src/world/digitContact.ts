import {Quaternion,type Matrix4,type Vector3} from 'three'
import {V} from '../gpu/geometry.ts'
import {DEG} from '../flight/math.ts'
import {proximity,type Solid} from './contactGeometry.ts'

/** Each gloved phalanx is a short padded link. Stop each joint at first
 * contact with the motor case, shutter lever, folded tab, etc. Its child
 * then starts *there*, free to curl around a corner. The hinge angle is
 * the only correction. Link lengths and the knuckle stay fixed. */
export function digitLimits(glove:Matrix4,k:number,solids:Solid[]){
  const inv=glove.clone().invert(),turn=new Quaternion().setFromRotationMatrix(inv)
  const parts=solids.map(b=>({...b,center:b.center.clone().applyMatrix4(inv),
    rotation:turn.clone().multiply(b.rotation)})).filter(p=>p.center.length()<p.reach+.233)
  if(!parts.length)return
  const tip=V(),normal=V(),point=V(),base=V()
  function stop(joint:Vector3,length:number,radius:number,spread:number,wanted:number,open:number,thumb=false){
    base.copy(joint)
    base.x*=-k
    const x=Math.sin(spread),z=Math.cos(spread)
    const gap=(a:number)=>{
      const c=Math.cos(a),s=Math.sin(a)
      tip.set(-k*x*(thumb?s:c),thumb?-c:-z*c,thumb?z*s:s).multiplyScalar(length)
      let d=.01
      for(const b of parts){
        if(base.distanceToSquared(b.center)>(length+radius+b.reach+.01)**2)continue
        for(let i=4;i>=1;i--){
          point.copy(base).addScaledVector(tip,i/4)
          d=Math.min(d,proximity(point,b,normal)-radius)
        }
      }
      return d
    }
    // Retract only as far as necessary. The opposing thumb opens in
    // the opposite direction. At the range stop choose least compression.
    let depth=gap(wanted),best=wanted
    if(depth>=0)return wanted
    const n=Math.ceil(Math.abs(open-wanted)/(8*DEG))
    let last=wanted
    for(let i=1;i<=n;i++){
      const a=wanted+(open-wanted)*(i/n),d=gap(a)
      if(d>=0){
        let safe=a
        for(let j=0;j<6;j++){
          const m=(last+safe)/2
          if(gap(m)<0)last=m
          else safe=m
        }
        return safe
      }
      if(d>depth){best=a;depth=d}
      last=a
    }
    return best
  }
  /** An independently legal metacarpal can box in the thumb tip.
   * Retract the chain together, preserving the phalanx lengths. */
  function thumb(root:Vector3,segments:number[],radius:number,lift:number[],sweep:number[]){
    const tolerance=0.0009
    const up=[79,83,81],out=[-58,-24,4]
    function space(flex:number,spread:number){
      point.copy(root);point.x*=-k
      let min=1
      for(let j=0;j<3;j++){
        const a=lift[j]+flex*(up[j]*DEG-lift[j]),b=sweep[j]+spread*(out[j]*DEG-sweep[j])
        tip.set(-k*Math.sin(b)*Math.sin(a),-Math.cos(a),Math.cos(b)*Math.sin(a)).multiplyScalar(segments[j]/4)
        for(let i=0;i<4;i++){
          point.add(tip)
          for(const part of parts){
            if(point.distanceToSquared(part.center)>(part.reach+radius+.006)**2)continue
            min=Math.min(min,proximity(point,part,normal)-radius)
          }
        }
      }
      return min
    }
    let gap=space(0,0)
    if(gap>=-tolerance)return false
    let bend=0,open=0,cost=Infinity
    for(let r=1;r<=8;r++){
      for(let i=0;i<=r;i++)for(const across of [false,true]){
        if(across&&i===r)continue
        const u=(across?r:i)/8,v=(across?i:r)/8
        const energy=u*u+v*v
        if(energy>=cost)continue
        const g=space(u,v)
        if(g<0&&g<=gap)continue
        gap=g
        bend=u;open=v
        if(g>=0)cost=energy
      }
      if((r/8)**2>=cost)break
    }
    for(let j=0;j<3;j++){
      lift[j]+=bend*(up[j]*DEG-lift[j])
      sweep[j]+=open*(out[j]*DEG-sweep[j])
    }
    return true
  }
  // If the last joint reaches its extension stop against an edge,
  // back the whole finger off. A legal hinge at each knuckle alone
  // can leave the distal phalanx inside a flat housing.
  function finger(root:Vector3,lengths:number[],radius:number,lift:number[],spread:number){
    const x=-k*Math.sin(spread),z=Math.cos(spread)
    function space(pressure:number){
      point.copy(root);point.x*=-k
      let gap=.01
      for(let j=0;j<3;j++){
        const a=pressure*lift[j],c=Math.cos(a)
        tip.set(x*c,-z*c,Math.sin(a)).multiplyScalar(lengths[j]*.25)
        for(let step=0;step<4;step++){
          point.add(tip)
          for(const part of parts){
            if(point.distanceToSquared(part.center)>(part.reach+radius+.005)**2)continue
            gap=Math.min(gap,proximity(point,part,normal)-radius)
          }
        }
      }
      return gap
    }
    let best=space(1),scale=1
    if(best>=-0.0006)return false
    for(let i=1;i<=12;i++){
      const t=1-i/12,d=space(t)
      if(d>best){scale=t;best=d}
      if(d>=0){
        let near=t+1/12
        for(let s=0;s<5;s++){
          const mid=(near+scale)/2
          if(space(mid)<0)near=mid
          else scale=mid
        }
        break
      }
    }
    if(scale===1)return false
    for(let j=0;j<3;j++)lift[j]*=scale
    return true
  }
  return {stop,thumb,finger}
}
