import {Matrix4,Quaternion,Vector3} from 'three'
import type {Shot} from './cameraTrace.ts'

// How the picture moves, as a viewer sees it. Travel is measured from the
// craft the camera rides with, or from the ground, and divided by the
// distance to the subject: 1 per second moves the camera one whole distance.
// Turning is in radians and zoom in e-foldings of the size of the subject.
export type Motion={
  wall:number,shot:Shot,
  travel:Vector3,turn:Vector3,zoom:number,
  /** Change of travel and turn, per second. */
  push:number,twist:number,
  /** Change of push and twist, per second. */
  jerk:number,
  speed:number,roll:number
}
const lander=new Set(['undock','doi','low','pdi','brake','approach','final','landed','return','rise','rendezvous'])
const place=(m?:Matrix4)=>m?new Vector3().setFromMatrixPosition(m):undefined
function anchors(q:Shot):(Vector3|undefined)[]{
  if(q.phase==='eva'||q.phase==='arm')return [new Vector3()]
  const c=place(q.columbia),e=place(q.eagle)
  return lander.has(q.phase)?[e??c]:[c??e]
}
const all=(q:Shot)=>[place(q.columbia),place(q.eagle),q.eagle||q.columbia?undefined:new Vector3()]
const cabin=(q:Shot)=>lander.has(q.phase)?q.eagle??q.columbia:q.columbia??q.eagle
/** From inside, everything the eye can judge its motion by is the cabin. */
function aboard(q:Shot){
  const m=cabin(q)
  if(!m)return
  const back=m.clone().invert(),axes=new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(m)).invert()
  return {eye:q.eye.clone().applyMatrix4(back),turn:axes.multiply(q.turn)}
}
const nearest=1 // m, to the fittings of a cabin
const range=(q:Shot)=>{
  const m=q.inside?cabin(q):undefined
  return m?Math.max(nearest,q.eye.distanceTo(place(m)!)):q.distance
}
/** Metres moved from a to b beside the craft. A change of craft or of axes
 * counts only as far as the picture itself moves. */
function moved(a:Shot,b:Shot){
  if(a.inside||b.inside){
    const p=aboard(a),q=aboard(b)
    if(p&&q)return q.eye.sub(p.eye)
  }
  const step=(p?:Vector3,q?:Vector3)=>p&&q?b.eye.clone().sub(q).sub(a.eye.clone().sub(p)):undefined
  if(a.phase===b.phase){const v=step(anchors(a)[0],anchors(b)[0]);if(v)return v}
  const pa=all(a),pb=all(b)
  return [step(pa[0],pb[0]),step(pa[1],pb[1]),step(new Vector3(),new Vector3())]
    .filter(v=>v!==undefined).sort((x,y)=>x.length()-y.length())[0]
}
function rotated(a:Shot,b:Shot){
  if(a.inside||b.inside){
    const p=aboard(a),q=aboard(b)
    if(p&&q)return turned(p.turn,q.turn)
  }
  return turned(a.turn,b.turn)
}
function turned(a:Quaternion,b:Quaternion){
  const q=b.clone().multiply(a.clone().invert())
  if(q.w<0)q.set(-q.x,-q.y,-q.z,-q.w)
  const s=Math.hypot(q.x,q.y,q.z)
  return new Vector3(q.x,q.y,q.z).multiplyScalar(s>1e-12?2*Math.atan2(s,q.w)/s:2)
}
/** Differences are taken over a few frames, about the blur of the eye. */
const window=3
export class MotionMeter{
  private shots:Shot[]=[]
  private rates:{travel:Vector3,turn:Vector3,zoom:number,shot:Shot}[]=[]
  private last?:{push:Vector3,twist:Vector3}
  add(q:Shot):Motion|undefined{
    this.shots.push(q)
    if(this.shots.length<2)return
    const [a,b]=this.shots.slice(-2)
    if(this.shots.length>2)this.shots.shift()
    const dt=b.wall-a.wall
    this.rates.push({shot:b,travel:moved(a,b).divideScalar(dt*Math.sqrt(range(a)*range(b))),turn:rotated(a,b).divideScalar(dt),
      zoom:Math.log(range(b)*b.tangent/(range(a)*a.tangent))/dt})
    if(this.rates.length<2*window)return
    if(this.rates.length>2*window)this.rates.shift()
    const mean=(from:number)=>{
      const travel=new Vector3(),turn=new Vector3();let zoom=0
      for(const r of this.rates.slice(from,from+window)){travel.add(r.travel);turn.add(r.turn);zoom+=r.zoom}
      return {travel:travel.divideScalar(window),turn:turn.divideScalar(window),zoom:zoom/window}
    }
    const before=mean(0),now=mean(window),k=1/(window*dt)
    const push=now.travel.clone().sub(before.travel).multiplyScalar(k),twist=now.turn.clone().sub(before.turn).multiplyScalar(k)
    const jerk=this.last?(push.distanceTo(this.last.push)+twist.distanceTo(this.last.twist))/dt:0
    this.last={push,twist}
    const mid=this.rates[window].shot
    const right=new Vector3(1,0,0).applyQuaternion(mid.turn)
    return {wall:mid.wall,shot:mid,...now,push:push.length(),twist:twist.length(),jerk,
      speed:Math.max(now.travel.length(),now.turn.length(),Math.abs(now.zoom)),roll:Math.asin(Math.max(-1,Math.min(1,right.y)))}
  }
}
