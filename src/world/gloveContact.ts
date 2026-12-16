import type {Matrix4,Vector3} from 'three'
import {V} from '../gpu/geometry.ts'
import {pocketDimensions as pocket} from '../data/pocket.ts'
import {handMatrices} from './glove.ts'
import hull from '../data/gloveHull.json' with {type:'json'}

/** Folded collector in its lift frame, with a movable T-grip on pin 1. */
export interface Lift {inverse:Matrix4;hook:number;first:number}
export interface Panel {matrix:Matrix4;half:Vector3;round?:boolean;loop?:number;run?:number}
export const panel=(pose:Matrix4,x:number,y:number,z:number):Panel=>({matrix:pose.clone().invert(),half:V(x,y,z)})
// Short cylinders and pin loops use the same unilateral constraints
// as flat lids, but their contact normal follows the metal surface.
export const rodPanel=(pose:Matrix4,radius:number,half:number):Panel=>
  ({matrix:pose.clone().invert(),half:V(radius,half,radius),round:true})
export const ringPanel=(pose:Matrix4,major:number,radius:number,run=0):Panel=>
  ({matrix:pose.clone().invert(),half:V(radius,run+major+radius,major+radius),loop:major,run})
type Hand=Parameters<typeof handMatrices>[0]
// Scratch is reused on the render thread. Each row of the support table
// covers a thin slice of the cuff or a single digit articulation.
const surface=new Float32Array(hull.length)
const vertex=V(),second=V()
const skin=(hand:Hand)=>{
  const bones=handMatrices(hand)
  let i=0
  while(i<hull.length){
    const end=i+1+hull[i++]
    while(i<end){
      const x=hull[i]*.0001,y=hull[i+1]*.0001,z=hull[i+2]*.0001,code=hull[i+3],b=code>>11
      vertex.set(x,y,z).applyMatrix4(bones[b])
      if(code&2047)vertex.lerp(second.set(x,y,z).applyMatrix4(bones[b+1]),(code&2047)/2048)
      surface[i]=-hand.k*vertex.x
      surface[i+1]=vertex.y
      surface[i+2]=vertex.z
      i+=4
    }
  }
}
// Project the independently flexed knuckles against the faces of each
// stiffened cloth panel. For each small hull pick the nearest separating
// face, then solve the unilateral contact inequalities in world space.
export function clearance(hand:Hand,panels:Panel[],lift?:Lift){
  const push=V(),normal=V()
  let skinned=false,depth=0
  if(lift){
    skin(hand);skinned=true
    const {inverse,first,hook}=lift
    const basis=inverse.clone().multiply(hand.glove).elements
    const h=pocket.foldRadius
    const angle=-Math.min(first,.595)*Math.PI
    const ty=-.193+.193*Math.cos(angle)+h*Math.sin(angle)
    const tz=h+.193*Math.sin(angle)-h*Math.cos(angle)
    // The supporting knuckles seat on the two clevis pins and tube
    // ends. Measure the translation along local Y to close that contact.
    // Test the moving T separately as the first hinge comes away.
    let i=0,d=-.014
    while(i<hull.length){
      const end=i+1+hull[i++]
      for(;i<end;i+=4){
        const u=surface[i],v=surface[i+1],w=surface[i+2]
        const y=basis[1]*u+basis[5]*v+basis[9]*w+basis[13]
        if(y>.042)continue
        const x=Math.abs(basis[0]*u+basis[4]*v+basis[8]*w+basis[12])
        const z=basis[2]*u+basis[6]*v+basis[10]*w+basis[14]
        for(let n=3;n<=7;n+=4){
          const q=.0067**2-Math.max(0,x-.011)**2-(z-n*h)**2
          if(q>=0)d=Math.max(d,.015+Math.sqrt(q)-y)
        }
        if(x<.0101)for(let n=2;n<=8;n+=2){
          if(x*x+(z-h*n)**2<.0101**2)d=Math.max(d,(n===8?.019:.0155)-y)
        }
        const t=.0075**2-Math.max(0,x-.05)**2-(z-tz)**2
        if(t>=0)d=Math.max(d,ty+Math.sqrt(t)-y)
      }
    }
    if(d<0)d*=hook
    const e=inverse.elements
    push.set(e[1],e[5],e[9]).multiplyScalar(d)
    depth=Math.abs(d)
  }
  for(const {matrix,half,round,loop,run=0} of panels){
    const basis=matrix.clone().multiply(hand.glove).elements
    if(Math.max(Math.abs(basis[12])-half.x,Math.abs(basis[13])-half.y,Math.abs(basis[14])-half.z)>.244)continue
    if(!skinned){skin(hand);skinned=true}
    if(round||loop){
      let index=0
      const e=matrix.elements
      while(index<hull.length){
        const end=index+1+hull[index++]
        let strongest=0,mx=0,my=0,mz=0
        for(;index<end;index+=4){
          const s=surface[index],v=surface[index+1],t=surface[index+2]
          const x=basis[0]*s+basis[4]*v+basis[8]*t+basis[12]
          if(Math.abs(x)>half.x+.0005)continue
          const y=basis[1]*s+basis[5]*v+basis[9]*t+basis[13]
          if(Math.abs(y)>half.y+.0005)continue
          const z=basis[2]*s+basis[6]*v+basis[10]*t+basis[14]
          if(Math.abs(z)>half.z+.0005)continue
          let u=y,w=z
          if(loop){
            u=y-Math.max(-run,Math.min(y,run))
            const fraction=1-loop/Math.sqrt(Math.max(1e-16,u*u+z*z))
            u*=fraction;w*=fraction
          }else u=0
          const length=Math.sqrt(x*x+u*u+w*w)
          const d=half.x+.00035-length
          const cap=loop?Infinity:half.y+.00035-Math.abs(y)
          if(Math.min(d,cap)<=strongest||length<1e-9)continue
          strongest=Math.min(d,cap)
          if(cap<d){mx=mz=0;my=Math.sign(y)}
          else{mx=x/length;my=u/length;mz=w/length}
        }
        if(strongest>0){
          normal.set(mx*e[0]+my*e[1]+mz*e[2],mx*e[4]+my*e[5]+mz*e[6],mx*e[8]+my*e[9]+mz*e[10])
          push.addScaledVector(normal,Math.max(0,strongest-normal.dot(push)))
          depth=Math.max(depth,strongest)
        }
      }
      continue
    }
    const w=half.x+.0017,h=half.y+.0017,d=half.z+.0017
    let i=0
    while(i<hull.length){
      const end=i+1+hull[i++]
      let x0=1,y0=1,z0=1,x1=-1,y1=-1,z1=-1
      for(;i<end;i+=4){
        const u=surface[i],v=surface[i+1],t=surface[i+2]
        const x=basis[0]*u+basis[4]*v+basis[8]*t+basis[12]
        const y=basis[1]*u+basis[5]*v+basis[9]*t+basis[13]
        const z=basis[2]*u+basis[6]*v+basis[10]*t+basis[14]
        x0=Math.min(x0,x);x1=Math.max(x1,x)
        y0=Math.min(y0,y);y1=Math.max(y1,y)
        z0=Math.min(z0,z);z1=Math.max(z1,z)
      }
      const penetration=Math.min(w-x0,w+x1,h-y0,h+y1,d-z0,d+z1)
      if(penetration<=0)continue
      const axis=penetration===w-x0?0:penetration===h-y0?1:penetration===d-z0?2:
        penetration===w+x1?3:penetration===h+y1?4:5
      const c=axis%3,e=matrix.elements
      normal.set(e[c],e[c+4],e[c+8])
      if(axis>=3)normal.negate()
      push.addScaledVector(normal,Math.max(0,penetration-normal.dot(push)))
      depth=Math.max(depth,penetration)
    }
  }
  return {push,depth}
}
