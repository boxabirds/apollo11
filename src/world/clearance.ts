import type {Matrix4,Vector3} from 'three'
import {V} from '../gpu/geometry.ts'
import {proximity,type Solid} from './contactGeometry.ts'
import type {Control} from './handling.ts'
import {origin} from './fieldKit.ts'

/** Keep a moving grip clear of the surrounding equipment. A rigid bar
 * transmits the correction at its far end to every supporting hand.
 * The same point on a bar can see the opposite side of a thin panel on
 * successive frames. Start from the previous safe side. This changes
 * the reach goal only. The actual contact solve still runs afterwards. */
export class Clearance{
  private tracking=false
  private bias=V()
  constructor(private readonly points:Vector3[],private readonly margin:number){}
  steer(c:Control,at:Matrix4,obstacles:Solid[]){
    const {dt,paused}=c.bench
    const bias=this.bias
    if(!paused){
      const free=this.tracking?bias.clone().multiplyScalar(Math.exp(-dt*21)):V()
      const n=V(),p=V()
      for(let pass=0;pass<2;pass++)for(const point of this.points){
        p.copy(point).applyMatrix4(at).add(free)
        for(const obstacle of obstacles){
          if(p.distanceToSquared(obstacle.center)>(this.margin+obstacle.reach)**2)continue
          const step=this.margin-proximity(p,obstacle,n)
          if(step<=0)continue
          free.addScaledVector(n,step)
          p.addScaledVector(n,step)
        }
      }
      free.clampLength(0,.155)
      if(this.tracking)bias.add(free.sub(bias).clampLength(0,dt*1.28))
      else bias.copy(free)
      this.tracking=true
    }
    at.setPosition(origin(at).add(bias))
  }
}
// A joint handover needs a clear route over the equipment. Feed the
// actual upper surface back to both wrists, including a chest camera
// moving as its wearer leans over the work table.
export class Overpass{
  private y:number
  constructor(nominal:number){this.y=nominal}
  height(c:Control,frame:Matrix4,x0:number,x1:number,z:number,pad:number){
    if(c.bench.paused||!c.bench.dt)return this.y
    const inv=frame.clone().invert()
    let high=.55
    for(const {owner,shape} of c.space.fixtures){
      if(!owner.includes('case')&&!owner.includes('camera')&&!owner.includes('table')&&!owner.includes('blanket'))continue
      const {center,reach,rotation,shape:s}=shape
      const p=center.clone().applyMatrix4(inv),range=reach+pad
      if(p.x<x0-range||p.x>x1+range||Math.abs(p.z-z)>range)continue
      const q=rotation.clone().invert()
      const bound=(axis:Vector3)=>{
        const n=axis.transformDirection(frame).applyQuaternion(q)
        return s.kind==='box'?Math.abs(n.x)*s.x+Math.abs(n.y)*s.y+Math.abs(n.z)*s.z:
          Math.abs(n.y)*s.half+s.radius*(s.kind==='capsule'?1:Math.hypot(n.x,n.z))
      }
      if(Math.abs(p.z-z)>bound(V(0,0,1))+pad)continue
      const width=bound(V(1))+pad
      if(p.x<x0-width||p.x>x1+width)continue
      const half=bound(V(0,1))
      if(p.y-half>this.y+pad)continue // The previous path clears underneath.
      high=Math.max(high,p.y+half+pad)
    }
    const step=c.bench.dt
    const rate=(high-this.y)*(high>this.y?17:4)
    this.y+=Math.max(-.25,Math.min(.62,rate))*step
    return this.y
  }
}
export const longTool=(length:number,radius:number)=>{
  const count=Math.ceil(length/.035)
  return new Clearance(Array.from({length:count+1},(_,i)=>V(0,length*i/count)),radius+.036)
}
