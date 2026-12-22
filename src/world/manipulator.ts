import type {Vector3} from 'three'
import {smooth} from '../flight/math.ts'
import {V} from '../gpu/geometry.ts'
import {glove,type Control} from './handling.ts'
import type {Pose} from './body.ts'
import type {Solid} from './contactGeometry.ts'
import {gripSeat} from './glove.ts'
import {ReachMotor,type Reach} from './reachMotor.ts'

export type Request=Reach&{
  pinch?:boolean
  faces?:Solid[]
  /** On direct entry only. An already carried load still has to
   * pass the finger/handle contact check in the first physics step. */
  carrying?:boolean
}
type Aim={point:Vector3,axis:Vector3,curl:number,radius:number,pinch?:boolean}

/** One controller per hand. The previous pose supplies the measured
 * position. If a shoulder hits its limit we never feed back an imagined
 * successful reach. Keep the same controller between adjacent tasks. */
export class Manipulator{
  private motor=new ReachMotor()
  private aim?:Aim
  private release=0
  private pinch?:boolean
  get busy(){return !!this.aim}
  constructor(readonly id:number){}
  drive(control:Control,pose:Pose,request?:Request,withdraw?:Vector3,follow?:Vector3){
    const {bench:{dt},hands,space}=control
    const hand=glove(hands,this.id)
    const left=!!(this.id&1)
    const clear=withdraw?.length()?.17:0
    let reach=1
    if(control.bench.paused){
      // Repeated draws of one instant leave the motor untouched.
      if(this.release)reach=1-smooth(clear,clear?.52:.72,this.release)
    }else if(request){
      if(this.pinch!==request.pinch||!this.aim)this.motor.reset(hand?.curl)
      this.release=0
      this.pinch=request.pinch
      const {handle,pinch,faces}=request
      const point=hand?V(...gripSeat(pinch)).applyMatrix4(hand.glove):handle.point.clone().applyMatrix4(request.current)
      if(hand&&'contactOffset' in hand&&hand.contactOffset&&hand.shaft&&request.seat)point.sub(hand.contactOffset.clone().clampLength(0,0.019))
      // The flexible pad may compress by one thickness when a pinch
      // meets the housing. Preserve larger errors at a reach limit.
      if(this.aim&&request.seat&&pinch&&this.aim.pinch)
        point.add(this.aim.point.clone().sub(point).clampLength(0,0.012))
      const drive=this.motor.step(dt,point,request,space.query)
      if(!hand)drive.curl=request.carrying&&!request.open?1:.09
      // Closing on a thin tab needs an opposed thumb. On a miss, ask
      // the wrist solver for another physically reachable orientation.
      if(pinch&&!request.held&&drive.curl>0.56)
        pose[left?'takeLeft':'takeRight']={current:request.current,handle}
      this.aim={...drive,pinch,radius:handle.radius}
      if(faces)pose[left?'facesLeft':'facesRight']=faces
    }else if(this.aim){
      // Lift the fingers clear before the arm returns to the side.
      // A toss opens the glove in motion. Brake the free hand over
      // its own stopping distance, preserving speed at separation.
      if(follow?.lengthSq()){
        const v=follow.length()
        const h=Math.min(v/7.4,dt)
        this.aim.point.addScaledVector(follow,h*(1-.5*7.4*h/v))
        follow.setLength(Math.max(0,v-7.4*h))
      }
      this.aim.curl=Math.max(.09,this.aim.curl-7.1*dt)
      if(this.aim.curl<.43){
        const before=this.release
        this.release+=dt
        if(clear)this.aim.point.addScaledVector(withdraw!,smooth(0,clear,this.release)-smooth(0,clear,before))
        reach=1-smooth(clear,clear?.52:.72,this.release)
        if(reach<=0)this.aim=undefined
      }
    }
    if(!this.aim)return
    const other=this.id<2?'pilot':'commander'
    if(dt){
      const shapes=space.obstacles(n=>n.startsWith('camera ')||n.startsWith(other+' ')&&
        (n.includes('palm')||n.includes('arm')||n.includes('suit')||n.includes('hose')))
      pose[left?'obstaclesLeft':'obstaclesRight']={shapes,query:space.query}
    }
    const {point,axis,radius,curl,pinch}=this.aim
    pose[left?'left':'right']=point
    pose[left?'leftAxis':'rightAxis']=axis
    pose[left?'reachLeft':'reachRight']=reach
    pose[left?'gripLeft':'gripRight']=curl
    pose[left?'axisWeightLeft':'axisWeightRight']=20
    pose[left?'radiusLeft':'radiusRight']=radius
    pose[left?'pinchLeft':'pinchRight']=pinch
  }
}
