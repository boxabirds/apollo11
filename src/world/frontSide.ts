import {Vector3} from 'three'
import {angle,clamp,mix,smooth} from '../flight/math.ts'
import {eagleBetween} from './crewCamera.ts'

/** A man in a shot: where his boots are and the way he faces, rad. */
export type Man={at:Vector3,facing:number}
// The front of the helmet shows from this far round to his side, as the
// cosine of the angle off his nose, and well enough from the second on.
const sideOn=-.1,wellShown=.45
const bestFace=.7 // share of the man who shows best. The others have the rest.
const aroundCost=.3 // of a whole face, to stand opposite the shot's own bearing
const hides=3,inTheWay=.8 // cost of Eagle, and of one man in front of the other
const manWide=.7 // m
// Something else in front of him, such as the flag or a load being carried.
const behind=1.5,chest=1.2,head=1.7,lensHigh=2.1 // cost, and m above his boots
const better=.3 // how much more another side must be worth before the lens sets out
const sides=36,lookEvery=.2 // bearings tried, and s between looks
// A man who turns round for a moment does not send the lens round him.
const attention=1.4 // s
// The walk round: a spring without overshoot, and no faster than a stroll.
const pull=1.15,fastest=.62 // per s, rad/s
const longestFrame=.1,absent=1 // s
const eye=new Vector3(),from=new Vector3(),to=new Vector3()
/** Does a man who stands here hide the point from the lens, load and all? */
export function inLine(lens:Vector3,point:Vector3,man:Vector3){
  const dx=lens.x-point.x,dz=lens.z-point.z,d=Math.hypot(dx,dz)||1
  const ox=man.x-point.x,oz=man.z-point.z,along=(ox*dx+oz*dz)/d
  return along>0&&along<d&&Math.abs(ox*dz-oz*dx)/d<manWide
}
/** Walks the lens round to where the men can be seen from in front, as near
 * as possible to the bearing the shot was composed for, with Eagle not
 * between. It gives the turn to add to that bearing, rad. */
export class FrontSide{
  /** Is something large between the lens and this point? */
  covers?:(eye:Vector3,at:Vector3)=>boolean
  private last=-1
  private looked=-1
  private shot=''
  private extra=0
  private rate=0
  private goal=0
  private faces:{x:number,z:number}[]=[]
  reset(){this.last=-1}
  /** `shot` names the shot. A new one starts on its best side, for its weight
   * is still small, or with `carryOn` on the bearing it was composed for. */
  turn(shot:string,nominal:number,aim:Vector3,range:number,men:readonly Man[],lm:{x:number,z:number},clock:number,carryOn=false){
    const gap=clock-this.last,fresh=this.last<0||gap<0||gap>absent||shot!==this.shot||men.length!==this.faces.length
    const dt=fresh?0:Math.min(gap,longestFrame)
    this.last=clock;this.shot=shot
    const k=fresh?1:1-Math.exp(-dt/attention)
    if(fresh)this.faces=men.map(()=>({x:0,z:0}))
    men.forEach((m,i)=>{
      const f=this.faces[i]
      f.x=mix(f.x,Math.sin(m.facing),k);f.z=mix(f.z,Math.cos(m.facing),k)
    })
    if(fresh||clock-this.looked>=lookEvery){
      this.looked=clock
      if(fresh){this.extra=this.rate=0;this.goal=this.best(nominal,0,aim,range,men,lm,0)}
      else this.goal=this.best(nominal,this.goal,aim,range,men,lm,better)
      if(fresh&&!carryOn)this.extra=this.goal
    }
    return this.step(dt)
  }
  /** Ends the move it is on, without another look at the men. */
  finish(clock:number){
    const dt=clamp(clock-this.last,0,longestFrame)
    this.last=clock
    return this.step(dt)
  }
  private step(dt:number){
    const wish=clamp((this.goal-this.extra)*pull*pull-2*pull*this.rate,-fastest*pull*2,fastest*pull*2)
    this.rate=clamp(this.rate+wish*dt,-fastest,fastest)
    this.extra+=this.rate*dt
    return this.extra
  }
  private worth(yaw:number,nominal:number,aim:Vector3,range:number,men:readonly Man[],lm:{x:number,z:number}){
    eye.set(aim.x+Math.sin(yaw)*range,aim.y,aim.z+Math.cos(yaw)*range)
    let most=0,sum=0,cost=0
    men.forEach((m,i)=>{
      const dx=eye.x-m.at.x,dz=eye.z-m.at.z,d=Math.hypot(dx,dz)||1,f=this.faces[i]
      const face=smooth(sideOn,wellShown,(dx*f.x+dz*f.z)/d/(Math.hypot(f.x,f.z)||1))
      most=Math.max(most,face);sum+=face
      if(eagleBetween(m.at,Math.atan2(dx,dz),d,lm))cost+=hides
      else if(this.covers){
        from.set(eye.x,m.at.y+lensHigh,eye.z)
        if(this.covers(from,to.set(m.at.x,m.at.y+chest,m.at.z))||this.covers(from,to.set(m.at.x,m.at.y+head,m.at.z)))cost+=behind
      }
      for(const other of men){
        if(other===m)continue
        const ox=other.at.x-m.at.x,oz=other.at.z-m.at.z,along=(ox*dx+oz*dz)/d
        if(along>0&&along<d)cost+=inTheWay*(1-smooth(manWide*.6,manWide*1.3,Math.abs(ox*dz-oz*dx)/d))
      }
    })
    return bestFace*most+(1-bestFace)*sum/men.length-cost-aroundCost*(1-Math.cos(yaw-nominal))/2
  }
  /** The turn to go for. `margin` is what keeps the present one. */
  private best(nominal:number,now:number,aim:Vector3,range:number,men:readonly Man[],lm:{x:number,z:number},margin:number){
    let goal=now,most=this.worth(nominal+now,nominal,aim,range,men,lm)+margin
    for(let i=0;i<sides;i++){
      const yaw=nominal+i*2*Math.PI/sides,w=this.worth(yaw,nominal,aim,range,men,lm)
      if(w<=most)continue
      most=w
      // The short way round from where it stands, unless Eagle is there.
      const short=angle(yaw-nominal-this.extra)
      let way=short
      const blocked=(turn:number)=>[.25,.5,.75].some(u=>men.some(m=>{
        const at=nominal+this.extra+turn*u,dx=aim.x+Math.sin(at)*range-m.at.x,dz=aim.z+Math.cos(at)*range-m.at.z
        return eagleBetween(m.at,Math.atan2(dx,dz),Math.hypot(dx,dz),lm)
      }))
      const long=short-Math.sign(short||1)*2*Math.PI
      if(blocked(short)&&!blocked(long))way=long
      goal=this.extra+way
    }
    // Never wound up by more than one turn.
    return Math.abs(goal)>2*Math.PI?goal-Math.sign(goal)*2*Math.PI:goal
  }
}
