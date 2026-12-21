import {Matrix4,Vector3,Quaternion} from 'three'
import {smooth} from '../flight/math.ts'
import {peelStart,peelEnd} from '../flight/flagProgram.ts'
import {MOON_G} from '../flight/dynamics.ts'
import {ground} from '../flight/terrain.ts'
import {carrier} from '../data/flagKit.ts'
import {Fabric} from './fabric.ts'

const width=.130,h=37,w=9,pitch=(carrier.height-.088)/(h-1)
const x0=-.009,y0=carrier.height-.044,z0=.048
const anchorRow=3,center=4
const loopY=y0-anchorRow*pitch
const frameTime=1/90
// The pull tab is folded flush while enclosed. The turn-out and diagonal
// pull take the wrapper to the astronaut's left, clear of the bare tubes.
export function stripPose(t:number){
  // The loop springs away from the facing as the case comes off.
  // Its seam stays fixed until the glove has taken the load.
  const lift=smooth(4.837,6.79,t)
  const pull=smooth(peelStart,peelEnd+.332,t)
  const side=smooth(peelStart+.735,peelEnd+.38,t)
  return new Matrix4().makeRotationX(.661-.829*lift).setPosition(
    x0-.493*side,loopY-.513*pull,z0+.251*pull)
}

/** Thermally insulated pouch. Releasing a row removes its attachment to
 * the backing, leaving the material subject to XPBD and lunar gravity.
 * Positions are kept in the bracket frame even after release. */
export class FlagLiner extends Fabric{
  private bed=new Matrix4()
  private inverse=new Matrix4()
  private down=new Vector3()
  private at=new Vector3()
  private time=-1
  private readonly heights=new Map<number,number>()
  private maxY=0
  constructor(){
    super(w,h)
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const crease=.00097*Math.sin(2.476*j+3.174*i)+.00138*Math.sin(.819*i+j*1.12)
      this.point(i,j,x0+width*(i-center)/(w-1),y0-j*pitch,z0+crease)
    }
    this.build(7.3e-8,.000107,.00121,true)
  }
  private setup(bed:Matrix4){
    this.bed.copy(bed)
    this.inverse.copy(bed).invert()
    this.down.set(0,-1,0).transformDirection(this.inverse).multiplyScalar(MOON_G)
    this.p.set(this.rest);this.prev.set(this.rest);this.weight.fill(0)
    this.heights.clear()
    const origin=this.at.setFromMatrixPosition(bed)
    this.maxY=ground(origin.x,origin.z)+.66
    this.clock=peelStart-.447
  }
  // Bilinear contact heights at centimetre spacing under the released
  // blanket. Cache only the cells in its actual footprint.
  private surface(x:number,z:number){
    const step=.01
    const px=x/step,pz=z/step
    const i=Math.floor(px),j=Math.floor(pz)
    const sample=(a:number,b:number)=>{
      const key=a*1048576+b
      let height=this.heights.get(key)
      if(height===undefined){height=ground(a*step,b*step);this.heights.set(key,height)}
      return height
    }
    const q=px-i,u=pz-j
    return (1-u)*((1-q)*sample(i,j)+q*sample(i+1,j))+u*((1-q)*sample(i,j+1)+q*sample(i+1,j+1))
  }
  private resist(){
    const p=this.p,past=this.prev
    for(let k=0;k<p.length;k+=3){
      if(!this.weight[k/3])continue
      const x=p[k],y=p[k+1],z=p[k+2]
      // The rod bundle, clamps and bracket stay behind the peeling face.
      if(x>-.081&&x<.079&&y>0&&y<1.362&&z<.044&&z>-.026){
        const dist=Math.min(x+.081,.079-x,y,1.362-y,z+.026,.044-z)
        if(dist===x+.081)p[k]=-.081
        else if(dist===.079-x)p[k]=.079
        else if(dist===y)p[k+1]=0
        else if(dist===1.362-y)p[k+1]=1.362
        else p[k+2]=dist===z+.026?-.026:.044
      }
      const q=this.at.fromArray(p,k).applyMatrix4(this.bed)
      if(q.y>this.maxY)continue
      const level=this.surface(q.x,q.z)+.003
      if(q.y>=level)continue
      q.y=level
      q.applyMatrix4(this.inverse).toArray(p,k)
      for(let axis=k;axis<k+3;axis++)past[axis]+=.68*(p[axis]-past[axis])
    }
  }
  private frame(held?:Matrix4){
    const t=this.clock+frameTime,m=held??stripPose(t)
    const n=(w-1)/2,free=5*smooth(peelStart-.446,peelStart+.062,t)+(h-5)*smooth(peelStart,peelEnd-.63,t)
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const id=j*w+i
      const taped=j===anchorRow&&Math.abs(i-n)<=1&&t<peelEnd
      const fixed=j>=Math.max(0,free)
      this.weight[id]=taped||fixed?0:1
      if(taped)this.at.set((i-n)*width/(w-1),0,0).applyMatrix4(m).toArray(this.p,3*id)
      else if(fixed){
        for(let k=3*id;k<3*id+3;k++)this.p[k]=this.rest[k]
      }
    }
    const {x,y,z}=this.down
    this.integrate(frameTime,1.92,x,y,z)
    for(let j=0;j<5;j++){
      this.relax(frameTime,j%2!==0)
      if(j===1||j===4)this.resist()
    }
    // Seat the warp and weft after the bending pass. The fabric is
    // particularly stiff in-plane where it folds over a rocky patch.
    const p=this.p,rest=this.rest,inv=this.weight
    for(let pass=0;pass<9;pass++){
      for(let j=1;j<this.n;j++)for(let n=0;n<2;n++){
        const i=j-(n?1:w)
        if(i<0||n&&j%w===0)continue
        const m=inv[i]+inv[j]
        if(!m)continue
        const a=3*i,b=j*3
        const x=p[a]-p[b],y=p[a+1]-p[b+1],z=p[a+2]-p[b+2]
        const X=rest[a]-rest[b],Y=rest[a+1]-rest[b+1],Z=rest[a+2]-rest[b+2]
        const step=(1-Math.sqrt((X*X+Y*Y+Z*Z)/Math.max(1e-12,x*x+y*y+z*z)))/m
        if(inv[i]){p[a]-=x*step;p[a+1]-=y*step;p[a+2]-=z*step}
        if(inv[j]){p[b]+=x*step;p[b+1]+=y*step;p[b+2]+=z*step}
      }
      if(pass===3||pass===6)this.resist()
    }
    this.resist()
  }
  update(t:number,bed:Matrix4,held?:Matrix4){
    if(this.time<0||Math.max(0,t)<this.time||!this.bed.equals(bed))this.setup(bed)
    this.time=Math.max(0,t)
    const stop=Math.min(peelEnd+4.748,t)
    while(this.clock+frameTime<=stop+1e-6)this.frame(held)
    if(t<peelEnd)return held??stripPose(t)
    // After release, carry the loop with the same three rows of the
    // moving pouch. This works on a seek as well as sequential playback.
    const p=(i:number,j:number)=>new Vector3().fromArray(this.p,3*(j*w+i))
    const dx=p(center+1,anchorRow).sub(p(center-1,anchorRow)).normalize()
    const dy=p(center,anchorRow-1).sub(p(center,anchorRow+1))
    const dz=dx.clone().cross(dy).normalize()
    dy.crossVectors(dz,dx)
    const flap=new Matrix4().makeBasis(dx,dy,dz).setPosition(p(center,anchorRow))
    const u=smooth(peelEnd,peelEnd+.199,t)
    const tab=stripPose(peelEnd)
    const root=p(center,anchorRow)
    // Tab straightens against the metalized fabric as the pouch settles.
    const fold=smooth(peelEnd+.1,peelEnd+.811,t)
    const m=flap.multiply(new Matrix4().makeRotationX(.661*fold))
    const q=new Quaternion().setFromRotationMatrix(tab).slerp(new Quaternion().setFromRotationMatrix(m),u)
    return tab.makeRotationFromQuaternion(q).setPosition(root)
  }
}
