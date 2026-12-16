// HZ=30, 60 or 120. COLD=1 ignores the prior solution to check seek/restore.
// DETAIL=down-cdr writes per-frame data for one direction and crew member.
import {readFileSync} from 'node:fs'
import {Frame,V} from '../src/gpu/geometry.ts'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {DEG,clamp} from '../src/flight/math.ts'
import {lead,assistant,equipment} from '../src/world/moonwalk.ts'
import {solvePose} from '../src/world/body.ts'
import {jointAngles} from '../src/world/handPose.ts'
import {surfaceFrame} from '../src/world/lander.ts'
import {job,boardSite,buddyReturn,ladderTime,padApproach,pilotPorch,secondExit,secondPorch,crawlTime} from '../src/flight/fieldwork.ts'
import {returnCrew} from '../src/flight/closeout.ts'
import {offAt,padAt} from '../src/flight/firstStep.ts'
import e from '../src/data/egress.json' with {type:'json'}
import glove from '../src/data/glove.json' with {type:'json'}

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const hz=Number(process.env.HZ||60),dt=1/hz
const p=(m,x=0,y=0,z=0)=>V(x,y,z).applyMatrix4(m)
const turn=(a,b)=>{
  const q=a.clone().invert().multiply(b).elements
  return Math.acos(clamp(.5*(q[0]+q[5]+q[10]-1),-1,1))/DEG
}
const rounded=n=>Number(n.toFixed(4))
const vector=v=>v.toArray().map(rounded)
for(const pilot of [false,true])for(const inbound of [false,true]){
  const key=(inbound?'up-':'down-')+(pilot?'lmp':'cdr')
  if(process.env.ONLY&&!key.match(process.env.ONLY))continue
  const s=Mission.start('eva','easy').s,a=s.astronaut,f=new Frame(new Map())
  Object.assign(a,{flag:inbound,foilTime:inbound?26.661:0,seismic:inbound,laser:inbound,sample:inbound,core:inbound,done:inbound?job.seal:0,work:inbound?job.board:0,staging:false,x:boardSite.x,z:boardSite.z,partnerX:buddyReturn.x,partnerZ:buddyReturn.z,
    heading:-Math.PI/2,partnerAngle:-Math.PI/2,exitTime:offAt,ladder:1,pilotAt:42})
  const inv=surfaceFrame(s.descent.x,s.descent.floor,s.descent.z).invert()
  const start=pilot?padApproach:secondExit
  const duration=inbound?(pilot?pilotPorch:secondPorch)-start+crawlTime:pilot?ladderTime:offAt
  let prev
  const peaks={},speeds={},last={},positions={},supports=new Set(),counts={}
  const spike=(id,v,t,side)=>{
    if(!Number.isFinite(v))throw Error([id,v,t,side].join(' '))
    if(!peaks[id]||v>peaks[id][0])peaks[id]=[v,t,side]
    if(v>0)counts[id]=(counts[id]||0)+1
  }
  const velocity=(id,x,t,k)=>{
    const name=id+k,q=positions[name]
    positions[name]=x
    if(!q)return
    const d=x.clone().sub(q).multiplyScalar(hz)
    spike(id+'-speed',d.length(),t,k)
    if(speeds[name])spike(id+'-accel',d.distanceTo(speeds[name])*hz,t,k)
    speeds[name]=d
  }
  for(let frame=inbound?-Math.floor(padApproach*hz):0;frame<=duration*hz;frame++){
    const t=frame*dt
    if(inbound){
      a.workAt=start+t
      s.age=900+a.workAt
      Object.assign(a,returnCrew(a.workAt))
    }else if(pilot)s.age=a.pilotAt+t
    else{
      a.pilotAt=-1
      a.exitTime=s.age=t
      a.ladder=t/offAt
    }
    const c=lead(s),l=assistant(s)
    if(inbound)equipment(s,f,c,l)
    const actor=pilot?l:c
    const b=solvePose(actor.frame,actor.pose,s.age,process.env.COLD?undefined:prev,dt)
    const pose=actor.pose
    const chest=p(b.chest).applyMatrix4(inv)
    velocity('chest',chest,t,0)
    const data=[rounded(t),vector(chest)]
    let holding=0
    for(const [i,q] of b.limbs.entries()){
      const k=q.k,prior=prev?.limbs[i],old=last[i]
      const hand=p(q.glove,...glove.anchor),goal=k>0?pose.left:pose.right
      const full=((k>0?pose.reachLeft:pose.reachRight)??1)>.9999
      const axis=k>0?pose.leftAxis:pose.rightAxis
      const yaw=axis?Math.acos(clamp(Math.abs(axis.dot(V(1).transformDirection(q.glove))),0,1))/DEG:0
      const error=goal&&full?hand.distanceTo(goal)*1000:0
      const sole=p(q.sole).applyMatrix4(inv)
      const rung=Math.round((sole.y-e.bottom)/e.rise)+1
      const on=rung>=1&&rung<=9&&Math.abs(sole.y-e.bottom-(rung-1)*e.rise)<.00001
      if(on)supports.add(rung)
      const angles=jointAngles(b.chest,q)
      const firmly=!!goal&&full&&q.curl>.989
      holding+=Number(firmly)
      velocity('glove',p(q.glove),t,k)
      velocity('knee',p(q.leg.lower),t,k)
      velocity('boot',sole,t,k)
      spike('anchorMM',error,t,k)
      spike('legMM',q.leg.end.distanceTo(q.ankle)*1000,t,k)
      if(firmly)spike('axis',yaw,t,k)
      if(prior){
        spike('gloveDeg',turn(q.glove,prior.glove),t,k)
        spike('humerusDeg',turn(q.arm.upper,prior.arm.upper),t,k)
        spike('wristDeg',Math.abs(angles.roll-old.angles.roll)/DEG,t,k)
        if(on&&old.on)spike('bootMM',sole.distanceTo(old.sole)*1000,t,k)
        if(firmly&&old.firmly)spike('holdMM',hand.distanceTo(old.hand)*1000,t,k)
      }
      last[i]={angles,sole,on,hand,firmly}
      data.push([vector(sole),vector(hand.clone().applyMatrix4(inv)),rounded(yaw),rounded(q.curl),rounded(angles.roll/DEG),rounded(q.leg.flex/DEG),rounded(error)])
    }
    if(!holding&&!pose.crawl)counts.unheld=(counts.unheld||0)+1
    if(key===process.env.DETAIL)console.log(JSON.stringify(data))
    prev=b
  }
  console.log(key,hz,rounded(duration),[...supports].join(''),JSON.stringify(peaks,(k,v)=>typeof v==='number'?rounded(v):v),counts.unheld)
}
