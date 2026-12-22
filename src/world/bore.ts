import {Quaternion,Matrix4,type Vector3} from 'three'
import {M,V} from '../gpu/geometry.ts'
import {handPress,hammerEnergy,penetration,tipForce,workToDepth,type tubeDrive} from '../flight/coring.ts'
import {ground} from '../flight/terrain.ts'
import {clamp} from '../flight/math.ts'
import {pos,between} from './fieldKit.ts'
import type {HandLoad} from './handLoad.ts'
import type {HandSpace} from './handSpace.ts'
import {drum,locate} from './contactGeometry.ts'

const up=V(0,1),strikeAxis=V(1)
export const socketHeight=.366
export const face=drum(.019,.009,new Matrix4().makeRotationZ(-Math.PI/2).setPosition(.062,.391,0))
export const anvil=drum(.0166,.006,M(0,.604,0))
const tip=(at:Matrix4)=>pos(at,0,-socketHeight,0)

export class Bore{
  depth=0
  mark?:Vector3
  energy=0
  strikes=0
  speed=0
  armed=false
  private manual=0
  private cut=0
  constructor(readonly id:number){}
  get force(){return tipForce(this.id,this.depth-this.manual)}
  seed(d:ReturnType<typeof tubeDrive>,at:Matrix4){
    this.depth=d.depth
    this.manual=Math.min(handPress,d.depth)
    this.energy=workToDepth(this.id,d.depth-this.manual)
    this.strikes=d.impacts
    this.armed=d.hand>0&&d.angle>.008
    this.cut=Math.max(0,-d.travel)
    if(this.cut>0)this.mark=tip(at).setY(ground(tip(at).x,tip(at).z))
  }
  get inserted(){return this.cut}
  floor=(x:number,z:number)=>ground(x,z)-(this.mark&&Math.hypot(this.mark.x-x,this.mark.z-z)<.048?this.depth+.004:0)
  // Only the cutting edge may enter the ground. Constrain the shaft
  // in the hole, retaining twist and the free upward stroke.
  constrain(body:HandLoad,step:number,held:boolean){
    const at=body.frame(),p=tip(at)
    const h=this.mark?.y??ground(p.x,p.z)
    const sink=h-p.y
    if(!this.cut&&(sink<=0||!held||this.depth>.001||up.clone().transformDirection(at).y<.986))return
    this.mark??=p.clone().setY(h)
    const axis=up.clone().transformDirection(at)
    if(held&&sink>this.depth&&this.manual<handPress){
      const push=Math.min(handPress-this.manual,.173*step,sink-this.depth)
      this.manual+=push
      this.depth+=push
    }
    if(sink>this.depth)body.impact(p,up,sink-this.depth)
    if(sink<-.002){this.cut=0;return}
    this.cut=clamp(sink,.000001,this.depth)
    const radial=this.mark.clone().sub(p).setY(0)
    body.center.add(radial)
    const foot=body.at(tip(body.frame()))
    body.velocity.x-=foot.x;body.velocity.z-=foot.z
    if(this.cut>.004){
      const correction=axis.cross(up)
      const weight=clamp(this.cut/.025)
      const error=correction.length()
      if(error>1e-7){
        const before=tip(body.frame())
        body.rotation.premultiply(new Quaternion().setFromAxisAngle(correction.divideScalar(error),Math.asin(error)*weight))
        body.center.add(before.sub(tip(body.frame())))
      }
      body.spin.x*=1-weight;body.spin.z*=1-weight
    }
    if(!held&&this.cut>.043)body.stop()
  }
  private last?:Matrix4
  private approaching=0
  blow(hammer:HandLoad,shaft:HandLoad,space:HandSpace,seat:Vector3){
    if(!this.cut)return
    const stock=shaft.frame(),at=hammer.frame()
    const n=up.clone().transformDirection(stock),a=pos(stock,0,.610,0)
    const p=pos(at,.071,.391,0),r=p.clone().sub(a)
    const gap=r.dot(n)
    const earlier=this.last,prior=this.approaching
    this.last=at
    const closing=this.approaching=shaft.at(a).sub(hammer.at(p)).dot(n)
    if(gap>.062){this.armed=true;return}
    if(!this.armed||gap>.015||closing<=0||strikeAxis.clone().transformDirection(at).dot(n)>-.77)return
    const hit=locate(anvil,stock)
    // At 6 m/s the face travels 50 mm in one 120 Hz substep.
    // Query along the swept stroke so a thin button cannot tunnel.
    const count=earlier?clamp(Math.ceil(pos(earlier,.071,.391,0).distanceTo(p)/.006),1,15):1
    for(let j=1;j<=count;j++){
      const sample=earlier?between(earlier,at,j/count):at
      const contact=space.query(locate(face,sample),hit)
      if(!contact){if(j===count)return;continue}
      const offset=pos(sample,.071,.391,0).sub(a)
      if(offset.addScaledVector(n,-offset.dot(n)).lengthSq()>.034**2)return
      break
    }
    this.speed=Math.max(closing,prior)
    if(this.speed<.43)return
    hammer.strike(p,n,Math.max(0,-gap),seat,shaft.at(a),.024)
    this.armed=false
    this.strikes++
    this.energy+=hammerEnergy(this.speed)
    this.depth=this.manual+penetration(this.id,this.energy)
  }
}
