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
  return (joint:Vector3,length:number,radius:number,spread:number,wanted:number,open:number,thumb=false)=>{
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
}
