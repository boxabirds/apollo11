import type {Matrix4} from 'three'
import {smooth} from '../flight/math.ts'
import {body} from '../flight/locomotion.ts'
import type {Frame} from '../gpu/geometry.ts'

/** Compress the exposed part of the thermal sleeve where it bears
 * against the jacket. The upper rows are sewn under the shoulder cap,
 * the last rows attach to the rigid wrist bearing. The torso profile
 * follows the superellipse in garment.ts, including the average loft.
 * One normal projection of its convex implicit surface leaves a little
 * give in the cloth. The pressure restraint uses the same deformation
 * with less padding in the vertex shader. Both poses are arm-local. */
export function shapeSleeve(p:Float32Array,start:number,w:number,h:number,upperToChest:Matrix4){
  const m=upperToChest.elements,first=start*3,span=body.humerus+body.forearm
  let peak=0
  for(let row=2;row<h;row++){
    const along=span*row/(h-1)
    if(along>=.465)break
    const support=.972*smooth(.062,.146,along)*(1-smooth(.377,.465,along))
    if(!support)continue
    for(let i=first+3*w*row,end=i+3*w;i<end;i+=3){
      const a=p[i],b=p[i+1],c=p[i+2]
      const x=m[0]*a+m[4]*b+m[8]*c+m[12]
      const y=m[1]*a+m[5]*b+m[9]*c+m[13]-.331
      const z=m[2]*a+m[6]*b+m[10]*c+m[14]+.003
      if(Math.abs(x)>.275||Math.abs(z)>.21||Math.abs(y)>.304)continue
      const X=x/.263,Y=Math.sign(y)*Math.max(0,Math.abs(y)-.153)/.137,Z=z/.197
      const u=X*Math.abs(X),v=Y*Math.abs(Y),r=Z*Math.abs(Z)
      const distance=u*X+v*Y+r*Z
      if(distance>=1.21||distance<1e-9)continue
      const gx=u/.263,gy=v/.137,gz=r/.197
      const len=Math.sqrt(gx*gx+gy*gy+gz*gz)
      const radial=Math.cbrt(distance)
      const d=(1-radial)*radial*radial/len
      // Smooth contact within 8 mm, then limit crush near the seam.
      const blend=Math.max(0,.008-Math.abs(d))
      const normal=Math.max(d,0)+blend*blend/.032
      if(!normal)continue
      const cap=Math.max(0,.01-Math.abs(normal-.061))
      const push=support*(Math.min(normal,.061)-cap*cap/.04)
      const f=push/len
      p[i]+=f*(m[0]*gx+m[1]*gy+m[2]*gz)
      p[i+1]+=f*(m[4]*gx+m[5]*gy+m[6]*gz)
      p[i+2]+=f*(m[8]*gx+m[9]*gy+m[10]*gz)
      peak=Math.max(peak,push)
    }
  }
  return peak
}

/** Work on the presented geometry, preserving the unconstrained
 * history for the next solve and for the second camera in a frame. */
export function fitArmpit(f:Frame,first:number,grid:{w:number,h:number},upper:Matrix4,chest:Matrix4){
  const relative=chest.clone().invert().multiply(upper)
  const active=shapeSleeve(f.fabrics,f.texels-grid.w*grid.h,grid.w,grid.h,relative)
  if(!active||f.names[first]!=='arm')return
  const start=f.texels
  if((start+4)*3>f.fabrics.length)throw Error('Sleeve contact frame capacity exceeded')
  // One affine frame per contacting arm. more.y stays zero, since
  // this instance is the solid restraint behind the fabric grid.
  f.instances[first*24+20]=start+1
  const m=relative.elements
  for(let j=0;j<4;j++){
    const i=(start+j)*3
    f.fabrics[i]=m[j*4]
    f.fabrics[i+1]=m[j*4+1]
    f.fabrics[i+2]=m[j*4+2]
  }
  f.texels+=4
}
