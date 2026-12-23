import {bagTime,takingWind} from '../flight/windTimes.ts'
import {closeFingers} from './glove.ts'
import {bailLift,bailFrame,drawBails,barHeight,barRadius} from './srcBail.ts'
import {firstBoxX,lockFilm,liftAt,secondLift} from '../flight/closeout.ts'
import {brace,supportedBox} from './carried.ts'
import {filmTransfer} from './film.ts'
import {conveyor,stowed,transferBox} from './boarding.ts'
import {Quaternion,type Matrix4,type Vector3} from 'three'
import type {State} from '../flight/state.ts'
import {job,tasks,stationSite,tableYaw,secondExit,pilotInside} from '../flight/fieldwork.ts'
import {mix,smooth} from '../flight/math.ts'
import {ground} from '../flight/terrain.ts'
import {M,V,Y,child,type Frame} from '../gpu/geometry.ts'
import type {Pose} from './body.ts'

// `gait` is the pose as locomotion alone left it, before any task set a
// hand target or a lean. Carried objects take the trunk's motion from it.
export type Actor={frame:Matrix4,pose:Pose,gait?:Pose,clock?:number,
  control?:import('./handling.ts').Control}
export const origin=(m:Matrix4)=>V().setFromMatrixPosition(m)
export const pos=(m:Matrix4,x:number,y:number,z:number)=>V(x,y,z).applyMatrix4(m)
export const place=(d:State['descent'],loc:{x:number,z:number})=>{
  const x=d.x+loc.x,z=d.z+loc.z
  return V(x,ground(x,z),z)
}
export const poseAt=(p:Vector3)=>M().setPosition(p)
export const phase=(s:State,key:number)=>s.astronaut.done>=key?tasks[key-1].seconds:
    s.astronaut.work===key&&!s.astronaut.staging?s.astronaut.workAt:0
export function between(a:Matrix4,b:Matrix4,u:number,lift=0){
  if(u<=0)return a.clone()
  if(u>=1)return b.clone()
  const p=origin(a).lerp(origin(b),u)
  p.y+=lift*4*u*(1-u)
  const rotation=new Quaternion().setFromRotationMatrix(a)
  rotation.slerp(new Quaternion().setFromRotationMatrix(b),u)
  return M().makeRotationFromQuaternion(rotation).setPosition(p)
}
// Transition the hand onto the handle before moving the object. FK
// resumes after the object has settled on the rack or the table.
export function grasp(a:Actor,right:boolean,m:Matrix4,q:number[],axis:Vector3,w=1,radius=.012){
  if(w<=0)return
  const pose=a.pose,point=right?'right':'left',orientation=right?'rightAxis':'leftAxis'
  const reach=right?'reachRight':'reachLeft',size=right?'radiusRight':'radiusLeft'
  const h=pos(m,q[0],q[1],q[2])
  const p=pose[point],normal=pose[orientation],grip=pose[reach]??0
  axis.transformDirection(m)
  // Blend overlapping assignments. A tiny approach weight must never
  // drop a loaded hand to rest before a second catch has taken the load.
  if(p&&normal&&grip){
    const u=w/(w+grip)
    h.lerp(p,1-u)
    // Either end of a handle defines the same grip. Staying in the
    // nearer hemisphere avoids an unnecessary half turn of the wrist.
    if(axis.dot(normal)<0)axis.negate()
    const rotation=new Quaternion().setFromUnitVectors(axis,normal)
    axis.applyQuaternion(new Quaternion().slerp(rotation,1-u))
    radius+=((pose[size]??.012)-radius)*(1-u)
  }
  pose[point]=h
  pose[orientation]=axis
  // Cross-fading two targets (one weight falling as the other rises)
  // must keep full control of the hand throughout the transfer.
  pose[reach]=Math.min(1,w+grip)
  pose[size]=radius
}
/** A holder on its rails in the MESA, m from its place: a glove pushes it from `from`, s, over `push`, m, and
 * lets it go. It runs on, slowed by the rails, and comes to rest at `stop`. The drag is an estimate. */
const railDrag=.5 // m/s²
export function shoved(from:number,push:number,stop:number){
  const speed=Math.sqrt(2*railDrag*(stop-push)),gain=speed*speed/(2*push),leaves=from+speed/gain,rests=leaves+speed/railDrag
  return {leaves,rests,at:(t:number)=>t<=from?0:t<leaves?.5*gain*(t-from)**2:t<rests?stop-.5*railDrag*(rests-t)**2:stop}
}
// Once the weigh bag hangs from the table he pushes its empty holder in, clear of the lid of the case.
export const mesaRack=shoved(10.72,.13,.356)
export function station(s:State){
  const p=place(s.descent,stationSite())
  p.y+=.841
  return poseAt(p).multiply(Y(tableYaw))
}
const hold=(t:number,a:number,b:number,c:number,d:number)=>smooth(a,b,t)*(1-smooth(c,d,t))
const unlock=(t:number)=>smooth(9.476,10.147,t)
const camPull=(t:number)=>hold(t,9.116,9.465,10.264,10.738)
const tabPull=(t:number)=>hold(t,10.827,11.071,12.891,13.304)
const raise=(t:number)=>smooth(11.114,12.703,t)
const barrel=.034
const sheet=.697
const rollAt=(q:number)=>Math.sqrt(.019**2+(.034**2-.019**2)*q)
export const peel=(t:number)=>smooth(.923,3.166,t)
export const level=(t:number)=>smooth(9.373,11.03,t)
const tableStop=-Math.PI/2
export function stationFrame(s:State){
  return panelAt(station(s),level(phase(s,job.station)))
}
export function panelAt(bench:Matrix4,q:number){
  return child(bench,0,-.054,.101,tableStop*(1-q))
}
// A loop over a fixed eye allows the suited pilot to raise the table
// without stooping under it. Material pays out one-for-one, first from
// the path to the table lip, then onto the keeper drum at the stop.
export function tableTape(bench:Matrix4,panel:Matrix4,x:number,t:number){
  const pull=hold(t,8.584,9.36,11.072,11.643)
  const edge=pos(panel,x,.019,-.335),eye=pos(bench,x,-.026,-.312)
  const run=.695-edge.distanceTo(eye)-.467*smooth(11.789,12.337,t)
  const dz=-.076*pull
  const grip=pos(bench,x,Math.sqrt(run*run-dz*dz)-.026,-.312+dz)
  return {edge,eye,grip}
}
export function tapeAt(from:Vector3,to:Vector3){
  const y=to.clone().sub(from),length=y.length()
  y.normalize()
  const x=V(Math.cos(tableYaw),0,-Math.sin(tableYaw))
  const z=x.clone().cross(y)
  return M().makeBasis(x,y,z).setPosition(from).scale(V(1,length,1))
}
export function loopFrames(box:Matrix4,lid:Matrix4,k:number,locked:number,pull:number,lift:number){
  const cam=child(box,k*.156,.071,-.159,2.34*(1-locked))
  const strip=child(cam,0,-.056,-.009,-2.34*(1-locked)-.791*(1-pull))
  const lip=box.clone().setPosition(pos(lid,k*.157,.188,-.146))
  const tab=child(lip,0,0,0,1.18*(1-lift))
  return {cam,strip,tab}
}
export function curtain(bench:Matrix4,q:number){
  const radius=rollAt(q),remaining=.071+(1-q)*sheet
  const z=-.285-radius,y=.852-remaining
  const handle=child(bench,.232,y,z)
  const wound=child(bench,.232,.852,-.285,2*q*sheet/(.019+radius))
  return {handle,roll:wound.scale(V(1,radius/barrel,radius/barrel)),blanket:handle.clone().scale(V(1,remaining,1))}
}
function uncover(s:State,f:Frame,bench:Matrix4,actor?:Actor,pilot?:Actor){
  const t=phase(s,job.station)
  const q=peel(t),{handle,roll,blanket}=curtain(bench,q)
  f.draw('mesaRoll',roll)
  f.draw('mesaBlanket',blanket)
  f.draw('mesaBar',handle)
  const panel=stationFrame(s)
  f.draw('sampleTable',panel)
  // The slides and the stop lengths are reconstructed.
  f.draw('mesaRack',child(bench,0,0,mesaRack.at(bagTime(s.astronaut,t))))
  const support=hold(t,8.182,8.577,11.641,12.361)
  for(const x of [-.651,-.366]){
    const {edge,eye,grip}=tableTape(bench,panel,x,t)
    f.draw('mesaTape',tapeAt(edge,eye))
    f.draw('mesaTape',tapeAt(eye,grip))
    const tab=bench.clone().setPosition(grip)
    f.draw('mesaTab',tab)
    if(pilot&&support)grasp(pilot,x<-.5,tab,[0,.011,0],V(1,0,0),support,.006)
  }
  if(pilot&&t>7.71&&t<19.18){
    const guards=pilot.pose.guards??=[]
    guards.push({a:pos(bench,-.79,-.481,-.206),b:pos(bench,-.79,.472,-.206),r:.018,solid:true})
  }
  if(pilot&&t>7.7&&t<15.538){
    pilot.pose.handArc={x:-.05,y:.085,z:-.075+.07*level(t)}
  }
  if(pilot&&support){
    pilot.pose.reach=(.661-.606*level(t))*support
    pilot.pose.neckPitch=.279*support
  }
  if(!actor)return
  if(takingWind(s.astronaut))return
  if(t>13.89){
    // Clear the sealed second case and the extended bag frame before
    // turning to walk past the front edge of the bench.
    const past=hold(t,22.85,24.076,26.269,27.414)
    if(past){
      // Tuck the elbow as the right hip passes the suspended bag.
      actor.pose.right=pos(actor.frame,-.325,1.018,.212)
      actor.pose.reachRight=past
      actor.pose.gripRight=.397
      actor.pose.handArc={x:-.044,y:.048,z:-.008}
    }
    const clear=hold(t,27.425,28.435,29.877,31.263)
    if(clear){
      actor.pose.left=pos(actor.frame,.38,1.267,.217)
      actor.pose.reachLeft=clear
      actor.pose.gripLeft=.593-.28*clear
      actor.pose.handArc={x:-.029,y:.122,z:-.063}
    }
    return
  }
  const hands=hold(t,.16,.891,3.172,4.097)
  if(!hands)return
  const lower=hold(t,3.066,3.344,3.847,4.129)
  actor.pose.handArc={x:-.058+.114*q,y:.055,z:-.103+.136*q+.081*lower}
  actor.pose.shift=-.168*hands
  actor.pose.neckPitch=.202*hands
  actor.pose.reach=(.561-.53*q)*hands-.15*lower
  for(const k of [-1,1])grasp(actor,k<0,handle,[k*.159,0,-.08],V(1,0,0),hands,.008)
}

// The second case stays sealed until after the experiments. One hand
// for each cam, then transfer both to the tabs on the front of the lid.
function openDocumented(t:number,bench:Matrix4,box:Matrix4,lid:Matrix4,actor:Actor){
  const operate=hold(t,8.392,9.067,12.753,13.868)
  const lift=smooth(10.193,10.812,t)
  if(!operate)return
  const withdraw=hold(t,12.54,12.87,13.64,13.89)
  actor.pose.handArc={x:-.058+.04*withdraw,y:.114-.209*raise(t)+.154*withdraw,z:-.103+.067*raise(t)+.084*withdraw}
  // Start slightly turned towards the near pull, shoulders back.
  // The loose loops permit the wrists to turn before the lid rises.
  actor.pose.shift=-.174*operate-.07*withdraw
  actor.pose.axisWeight=mix(19,93,lift)*(1-withdraw*(1-operate**3))
  actor.pose.trunkYaw=-.053*withdraw-.093*operate*(1-lift)
  actor.pose.neckPitch=.202*operate
  actor.pose.reach=(.074+.031*lift+.411*raise(t))*operate-.144*withdraw
  // Transfer weight to the heels as the short cam loops come in.
  // This clears the left thumb past the suit’s lower electrical lead.
  const cam=hold(t,8.895,9.346,9.977,10.516)
  actor.pose.reach-=.01*cam
  actor.pose.shift-=.008*cam
  actor.pose.trunkYaw-=.021*cam
  actor.pose.deckSetback=.063*cam
  for(const k of [-1,1]){
    const {strip,tab}=loopFrames(box,lid,k,1-unlock(t),camPull(t),tabPull(t))
    const bar=child(strip,0,0,-.079),lip=child(tab,0,0,-.079)
    const grip=between(bar,lip,lift,.038)
    const out=.052*Math.sin(Math.PI*lift)+.197*smooth(12.768,13.271,t)
    // The weigh bag hangs to the left of the case. Withdraw the
    // glove towards the middle until the cuff clears the wire hoop.
    const leave=k>0?4*(1-operate)*hold(t,13.086,13.306,13.625,13.858):0
    const pull=pos(bench,-.158*leave,.035*leave,-out-.04*leave).sub(origin(bench))
    grip.setPosition(origin(grip).add(pull))
    grasp(actor,k<0,grip,[0,0,0],V(1,0,0),operate,.007)
    actor.pose[k<0?'gripRight':'gripLeft']=mix(.44+.56*operate-.64*Math.sin(Math.PI*lift),closeFingers(undefined,true,operate)*.161,smooth(12.656,12.754,t))
  }
}
// Existing saves and a skipped excursion keep the shared opening.
const secondLid=(s:State)=>8.53+(s.astronaut.boxPrep??phase(s,job.coreA))
export function workBox(s:State,actor?:Actor){
  const t=phase(s,job.seal),u=phase(s,job.board)
  const table=station(s)
  const legacy=s.astronaut.legacyTransfer
  // Both boxes and their lids remain distinct from the first appearance
  // on the workbench to the final two deck positions. No substitute prop
  // at the ladder. Every attachment inherits its own box transform.
  function loaded(first:boolean){
    const mount=child(table,first?firstBoxX:.232,.049,-.081)
    const tau=u-(legacy?liftAt(u,true):first?pilotInside:secondLift)
    if(tau>=stowed)return transferBox(s,tau,undefined,first)
    const time=first?t-12.88:legacy?t-8.86:u-lockFilm-1.91
    if(time<-.786||!actor)return mount
    const off=smooth(0,1.791,time),overhead=smooth(-.64,.52,tau)
    brace(actor,off*(1-overhead))
    const carry=supportedBox(actor)
    const over=child(actor.frame,-.011,1.148,.514)
    const box=between(between(mount,carry,off,.148),over,overhead)
    const result=tau>.79?transferBox(s,tau,box,first):box
    const reach=smooth(-.766,-.004,time)*(1-smooth(.737,1.197,tau))
    if(reach>0){
      actor.pose.reach=(first?.764:.658)*(1-off)*reach
      actor.pose.shift=(first?.021:-.087)*(1-off)*reach
      actor.pose.handArc=tau>.587?{x:.101,y:.042,z:.017}:{x:first?.046:.108,y:.219,z:-.079}
      actor.pose.axisWeight=31+(first?102*hold(time,-.717,-.361,.466,1.374):0)
      for(const k of [-1,1]){
        const loop=bailFrame(tau>.787?over:result,k,bailLift(time,tau))
        const wrap=first?smooth(-.171,-.004,time):smooth(-.626,-.271,time)
        actor.pose[k<0?'gripRight':'gripLeft']=.154+.846*wrap*(1-smooth(.683,.984,tau))
        actor.pose[k<0?'shaftRight':'shaftLeft']={a:pos(loop,-.071,barHeight,0),b:pos(loop,.071,barHeight,0),r:barRadius}
        grasp(actor,k<0,loop,[-k*.007,barHeight,0],V(1,0,0),reach,barRadius)
      }
    }
    return result
  }
  const box=loaded(false)
  const bulkBox=legacy?box:loaded(true)
  const closed=1-raise(secondLid(s))+smooth(5.26,7.22,t)
  const lid=child(box,0,.169,.139,1.477*(1-closed)).multiply(M(0,-.169,-.139))
  return {table,box,lid,bulkBox}
}
/** Hold each lid down first. Slide to the cam lever and rotate it
 * about its physical pin as the four straps take up the seal load. */
export type Closure={box:Matrix4,lid:Matrix4,closed:number,pull:number,lift:number}
const cases=new WeakMap<Frame,Closure[]>()
export function closures(f:Frame){return cases.get(f)??[]}
export function lockBox(f:Frame,actor:Actor|undefined,box:Matrix4,lid:Matrix4,grip:number,take:number,closed:number,pull=0,lift=0,release=0){
  cases.get(f)?.push({box,lid,closed,pull,lift})
  for(const k of [-1,1]){
    const {cam:lever,strip,tab}=loopFrames(box,lid,k,closed,pull,lift)
    f.draw('rockCam',lever)
    f.draw('mesaLoop',strip)
    f.draw('mesaLoop',tab)
    if(actor&&grip){
      // Hold the red tab clear of the upper edge, then slide the palm
      // onto the lower pull loop. Releasing a latch reverses this path.
      const slide=Math.sin(Math.PI*take)
      const pressed=child(tab,0,0,-.079)
      const shifted=child(strip,0,0,-.079)
      const hand=between(pressed,shifted,take)
      hand.setPosition(pos(hand,0,0,-.087*slide))
      const gripFrame=box.clone().setPosition(origin(hand))
      grasp(actor,k<0,gripFrame,[0,0,0],V(1,0,0),grip,.007)
      // Reach with the glove open. Clear the first loop before
      // closing around the other one.
      actor.pose[k<0?'gripRight':'gripLeft']=closeFingers(undefined,true,grip)*(.99-.714*slide)*(1-.88*release)
      actor.pose[k<0?'shaftRight':'shaftLeft']={a:pos(gripFrame,-.055,0,0),b:pos(gripFrame,.055,0,0),r:.007}
    }
  }
}
// The wrist carries on along this arc after the lever is shut.
export const leverRelease={x:.098,y:.024,z:-.036}
export function showStation(s:State,f:Frame,actor?:Actor,buddy?:Actor){
  cases.set(f,[])
  const {table,box,lid,bulkBox}=workBox(s,actor)
  const t=phase(s,job.seal),opening=secondLid(s)
  const reach=smooth(4.55,4.998,t)*(1-smooth(7.987,8.654,t))
  const taking=smooth(7.224,7.468,t),closed=1-unlock(opening)+smooth(7.672,7.949,t)
  lockBox(f,actor,box,lid,reach,taking,closed,camPull(opening)+hold(t,7.479,7.651,8.049,8.298),
    tabPull(opening)+hold(t,5.016,5.208,7.223,7.476),smooth(7.909,7.993,t))
  if(actor&&reach>0){
    actor.pose.signedLeft=actor.pose.signedRight=true
    actor.pose.leftAxis?.negate()
    actor.pose.rightAxis?.negate()
    actor.pose.axisWeight=24
    const approach=hold(t,4.483,4.801,5.26,5.9)
    const push=hold(t,5.969,6.625,7.91,8.33)
    // Keep the shoulders up until the descending lid is clear of
    // the visor, then lean into both seal levers together.
    const upright=hold(t,5.119,5.729,6.32,7.16)
    actor.pose.reach=(.786-.243*taking)*reach-.193*approach-.333*upright
    actor.pose.handArc={x:.024-.044*push,y:.069,z:-.122+.066*approach}
    actor.pose.trunkYaw=.049*push
    actor.pose.shift=(-.102-.071*push)*reach
    if(t>7.881){
      // The lever has bottomed out. Ease both gloves open and pull
      // back toward the wearer before bringing the arms to rest.
      actor.pose.handArc=leverRelease
      actor.pose.axisWeight=24*reach**4
      actor.pose.reach-=0.141*smooth(7.881,8.201,t)*reach
    }
  }
  uncover(s,f,table,actor,buddy)
  const operator=s.astronaut.boxPrep==null?actor:buddy
  if(operator&&opening>8.53&&opening<13.89)openDocumented(opening,table,box,lid,operator)
  f.draw('mesa',station(s))
  const u=phase(s,job.board),old=s.astronaut.legacyTransfer
  drawBails(f,lid,bailLift(old?t-8.86:u-lockFilm-1.91,u-(old?liftAt(u,true):secondLift)))
  f.draw('rockBox',box)
  f.draw('rockLid',lid)
  const a=s.astronaut
  const activeBox=liftAt(a.workAt,a.legacyTransfer)===pilotInside?bulkBox:box
  conveyor(f,s,activeBox,actor,buddy)
  const film=filmTransfer(s,f,table,bulkBox,box,actor,buddy)
  return {table,box,lid,bulkBox,activeBox,film}
}
