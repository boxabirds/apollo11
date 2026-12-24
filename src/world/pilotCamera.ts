import {controller} from '../data/rcu.ts'
import {hoseGap} from './suitContact.ts'
import {cameraHand,braceCamera} from './cameraContact.ts'
import {windPhoto} from '../flight/windTimes.ts'
import {framingEagle} from '../flight/crater.ts'
import type {Matrix4,Vector3} from 'three'
import {M,V,Y,child} from '../gpu/geometry.ts'
import {smooth} from '../flight/math.ts'
import {job} from '../flight/jobs.ts'
import {dataCamera,handOver,pilotMount,pilotPrint,pilotShoot,pilotTake} from '../flight/dataCamera.ts'
import {bulkLegs,printPatch} from '../flight/errands.ts'
import {offloadPhotos,deploymentPhotos,surveyActive,surveyTime} from '../flight/scienceSurvey.ts'
import {descentPhotos,elapsedOutside,firstMinutes} from '../flight/firstMinutes.ts'
import {exchanges,exposures,inspectingEagle,takeCamera} from '../flight/inspection.ts'
import type {State} from '../flight/state.ts'
import {taken} from './film.ts'
import {railPath,chestMount} from './dataCamera.ts'
import {chestOf,withBody} from './carried.ts'
import {between,origin,place,pos,type Actor} from './fieldKit.ts'
import {solvePose} from './body.ts'

// The pilot's turn with the data camera in the bulk sample (errands.ts,
// flight/dataCamera.ts): in his right glove, as the 16 mm film shows him
// from 110:25:17, then on his chest, then held out to the commander.
const hold=(t:number,a:number,b:number,c:number,d:number)=>smooth(a,b,t)*(1-smooth(c,d,t))
const chestHigh=1.08 // m above the soil where the camera changes hands
// Beside the line between the two men, m, and turned across it, rad: so each arm has a side of its own.
const toTheSide=.15,across=1.4
// Where the camera is held, in his own frame (x to his left, z ahead),
// for the soil ahead and for his own boot beside him. Ours.
const soilEye=[-.12,1.14,.3] as const,bootEye=[-.32,1,.12] as const
// In the hand at his side, lens ahead and a little down.
const carriedAt=[-.409,1.119,.369] as const,carriedPitch=.291
// His boot set beyond the first print (errands.ts): aim between them.
const bootAim=.22
// The arc of the boot over the soil, and the bend of the standing knee.
const stepLift=.1,bend=.18
/** Camera frame at `eye` with the lens (+z) on `target` and its top up. */
function aimed(eye:Vector3,target:Vector3,down?:Matrix4){
  const z=target.clone().sub(eye).normalize()
  // When looking straight down, hold the long side across the
  // shoulders. A horizon-based roll is singular as the lens passes
  // the nadir and would twist the trigger through the forearm.
  const x=down?V(1).transformDirection(down):V(0,1,0).cross(z)
  x.addScaledVector(z,-x.dot(z)).normalize()
  return M().makeBasis(x,z.clone().cross(x),z).setPosition(eye)
}
// The pilot uses his right glove and the commander his left. Both of
// them can reach the same grip height from the two different grades.
/** Which of the two handovers this is. */
export const passing=(s:State)=>Number(s.astronaut.workAt>=exchanges[1].offer[0])
export function handoverFrame(s:State){
  // Between the two men as they stand, not between the marks they were to stand on.
  const {x:cx,z:cz,partnerX,partnerZ}=s.astronaut
  const p=place(s.descent,{x:partnerX,z:partnerZ}),c=place(s.descent,{x:cx,z:cz})
  const x=p.clone().sub(c).setY(0).normalize(),y=V(0,1,0)
  const mid=p.clone().lerp(c,.5)
  mid.y=Math.max(p.y,c.y)+chestHigh
  mid.addScaledVector(x.clone().cross(y),-toTheSide)
  return M().makeBasis(x,y,x.clone().cross(y)).multiply(Y(across)).setPosition(mid)
}
const exposureTime=.967
// The same exposure drives the lens and the trigger hand. The turn for a
// panorama belongs to the feet, with the camera level on each stop.
export function inspectionPhoto(s:State,actor:Actor,pilot:boolean){
  const a=s.astronaut
  const back=!pilot&&framingEagle(a)
  const drive=!pilot&&a.gold&&a.work===job.coreA&&!a.staging
  const early=!pilot&&firstMinutes(s)
  const science=!pilot&&surveyActive(s.astronaut)
  const foil=!pilot&&windPhoto(a,exposureTime)
  if(!foil&&!early&&!science&&!back&&!drive&&!inspectingEagle(a))return
  const t=foil?a.windAt!:back?a.gold!.frame:early?elapsedOutside(s):science?surveyTime(a):a.workAt
  // 5962 looks back at Eagle. 5963–64 show the first core being
  // driven, before extraction (ALSJ closeout, 111:15:13–46).
  type Plate={frame:number,t:number,target?:{x:number,y:number,z:number}}
  const shots:readonly Plate[]=foil?[foil]:back?[{frame:5962,t:1.83,target:{x:0,z:0,y:3}}]:
    drive?[{frame:t<13?5963:5964,t:t<13?10.96:14.32,target:{x:a.partnerX,z:a.partnerZ,y:1.13}}]:
    science?a.work===job.fetch?offloadPhotos:deploymentPhotos:early?descentPhotos:
    exposures.filter(e=>e.pilot===pilot)
  const active=shots.filter(e=>Math.abs(t-e.t)<exposureTime)
  if(!active.length)return
  // Keep the glove closed between closely spaced exposures. The pilot
  // turns his whole body through a panorama without dropping his arms
  // each time the shutter closes.
  const {pose,frame}=actor
  const first=active[0],gap=Math.abs(first.t-t)
  const previous=shots.findLast(p=>p.t<=t),next=shots.find(p=>p.t>t)
  const along=previous&&next&&next.t-previous.t<exposureTime*2
  const q=along?1:1-smooth(.103,.437,gap)
  // He lets go once the camera has clipped onto his chest, not before.
  const item=actor.control?.bench.items.get('camera')
  const unclipped=q===0&&!!item&&!item.stand&&item.joints[pilot?2:0].holding
  const reach=along||unclipped?1:1-smooth(.49,exposureTime,gap)
  if(!reach)return
  braceCamera(actor,reach)
  const worn=chestMount(chestOf(actor))
  const setup=(shot:Plate)=>{
    const earth=shot.frame===5923||shot.frame===5924
    const high=shot.target&&shot.target.y>2.5
    const down=shot.target&&shot.target.y<.5
    const eye=pos(frame,-.177,earth?1.69:down?1.035:1.32,down?.47:.565)
    const target=shot.target?place(s.descent,shot.target):pos(frame,-.145,1.32,10)
    if(shot.target)target.y+=shot.target.y
    return {target,at:aimed(eye,target),pitch:earth?-.44:high?-.31:down?.38:-.04}
  }
  const p=setup(along?previous:first),r=along?setup(next):p
  const turn=along?smooth(previous.t+.103,next.t-.103,t):0
  const shot=between(p.at,r.at,turn)
  // Clear the slide before turning the camera. Once out, keep the
  // sight on the subject as the eye moves towards the firing position.
  const out=V(0,0,1).transformDirection(worn)
  const eye=V().setFromMatrixPosition(worn).lerp(V().setFromMatrixPosition(shot),q)
    .addScaledVector(out,.19*q*(1-q))
  const tracking=back||drive
  const camera=tracking?between(worn,aimed(eye,p.target),smooth(.023,.159,q)):between(worn,shot,q)
  camera.setPosition(eye)
  cameraHand(actor,camera,reach)
  pose.neckPitch=(p.pitch+(r.pitch-p.pitch)*turn)*q
  const exposure=active.find(e=>Math.abs(t-e.t)<.061)?.frame
  pose.camera={exposure,mount:1-smooth(0,.19,q),held:reach,turn:0,hand:-1,other:camera,magazine:true}
}
const sleeveRoom=.1 // m out from his chest, half way across
const sleeveLift=.25 // m up
const commanderLeft=1,pilotRight=2 // the numbers of the hands that meet, among the four
const fingersOpen=.12,handDrawn=[.08,.68] as const // s after the commander has the camera
/** For how long, s, both of them have had hold of it. He opens his hand only then, not by the clock. */
function sinceShared(s:State,pilot:Actor,cq:number,seconds:number){
  const bench=pilot.control?.bench,camera=bench?.items.get('camera'),t=s.astronaut.workAt
  if(!bench||!camera)return seconds*(cq-handOver.pilot)
  const both=bench.keep('both hold the camera '+passing(s),()=>({from:Infinity}))
  if(camera.joints[commanderLeft].holding&&camera.joints[pilotRight].holding)both.from=Math.min(both.from,t)
  return t-both.from
}
function inspectPilot(s:State,holder:Matrix4,pilot:Actor){
  const {pose}=pilot,t=s.astronaut.workAt,plan=dataCamera(s)
  const worn=chestMount(chestOf(pilot))
  const reach=t-takeCamera
  if(inspectingEagle(s.astronaut)&&reach>=0&&reach<=3.35){
    const lift=smooth(...pilotTake.lift,reach),path=railPath(holder,worn,lift)
    const grip=hold(reach,...pilotTake.reach,2.69,3.35)
    braceCamera(pilot,lift*grip)
    if(pose.poise)pose.poise.dz=-.078*(1-smooth(.533,.927,lift))
    cameraHand(pilot,path,grip)
    pose.reach=.55*grip*(1-smooth(.045,.687,lift))
    pose.crouch=.18*grip*(1-lift)
    pose.neckPitch=.28*grip
    const held=smooth(...pilotTake.close,reach)
    if(!held)return false
    pose.camera={mount:smooth(2.38,2.69,reach),held,turn:0,hand:-1,other:path,magazine:true}
    return true
  }
  const exchange=inspectingEagle(s.astronaut)&&exchanges.find(e=>t>=e.offer[0]&&t<e.take[1])
  if(exchange){
    const q=smooth(exchange.offer[0],exchange.offer[1],t)
    const cq=plan.from==='pilot'&&plan.to==='chest'?plan.u:0
    braceCamera(pilot,smooth(0,.14,q)*(1-smooth(.24,.65,q)))
    // His own forearm crosses behind the camera as it turns round. Lifted
    // over and held out from his chest it passes. Straight across, its back
    // caught on his sleeve, stayed there, and fell when he let go.
    const swing=smooth(.26,.74,q),arch=4*swing*(1-swing),path=between(worn,handoverFrame(s),swing,sleeveLift)
    path.setPosition(origin(path).addScaledVector(V(0,0,1).transformDirection(worn),sleeveRoom*arch))
    const after=sinceShared(s,pilot,cq,exchange.take[1]-exchange.take[0])
    const weight=smooth(0,.14,q)*(1-smooth(...handDrawn,after))
    cameraHand(pilot,path,weight)
    pose.neckPitch=.12*weight
    if(after>0){
      pose.reachRight=smooth(0,.83,weight)
      pose.gripRight=.1+.9*(1-smooth(0,fingersOpen,after))
    }
    if(taken(s,pilot,cq))return true
    pose.camera={mount:1-smooth(.16,.32,q),held:1,turn:0,hand:-1,other:path,magazine:true}
    return true
  }
  if(plan.to!=='pilot')return false
  pose.camera={mount:1,held:0,turn:1,hand:-1,magazine:true}
  inspectionPhoto(s,pilot,true)
  return true
}
// Hold the line of sight while moving the eye point. Find room for
// the motor, trigger hand and magazine while looking down. The grip
// can otherwise end up behind a projecting oxygen hose. Keep testing
// the actual shoulder frame as the operator leans towards his hand.
function shootingPose(pilot:Actor,carried:Matrix4,eye:Vector3,target:Vector3,raise:number){
  if(raise<=0)return carried
  const {width,height,y:centre,depth,z:front}=controller
  const chest=chestOf(pilot),back=chest.clone().invert()
  const out=V(0,0,1).transformDirection(chest)
  const clear=(pose:Matrix4)=>{
    const here=back.clone().multiply(pose)
    let extra=0
    for(const [y,z,r] of [[-.219,.017,.048],[-.174,.017,.065],[-.128,.012,.056],[-.061,-.076,.062]]){
      const p=V(0,y,z).applyMatrix4(here)
      extra=Math.max(extra,r-hoseGap(p))
      const edge=Math.max(Math.abs(p.x)-width/2,Math.abs(p.y-centre)-height/2)
      if(edge<r)extra=Math.max(extra,front+depth/2+.0025+r-p.z)
    }
    return extra
  }
  let pose=aimed(eye,target,pilot.frame)
  for(let i=0;i<6;i++){
    const distance=clear(pose)
    if(distance<.0002)break
    eye.addScaledVector(out,Math.min(distance,.055))
    pose=aimed(eye,target,pilot.frame)
  }
  return between(carried,pose,raise)
}

/** Poses the pilot for his camera work. True while he has the camera, so
 * that it is drawn with him and not on the table. */
export function pilotCamera(s:State,holder:Matrix4,pilot?:Actor){
  const a=s.astronaut
  if(!pilot)return false
  if(a.done===job.bulk)return inspectPilot(s,holder,pilot)
  if(a.work!==job.bulk||a.staging)return false
  const e=a.errand,spot=e&&!e.spot?bulkLegs[e.leg]:undefined,t=e?.t??0,task=t>0?spot?.camera:undefined
  const {pose}=pilot
  const carried=withBody(pilot,child(pilot.frame,...carriedAt,carriedPitch),-1)
  const grip=(path:Matrix4,w:number)=>{
    cameraHand(pilot,path,w)
    if(w>0)pose.palmRight=V(1,0,-.498).normalize().transformDirection(path)
  }
  if(task==='take'){
    // Reach over the table, close the glove on it, lift it out to his side.
    const reach=smooth(...pilotTake.reach,t)
    const lift=smooth(...pilotTake.lift,t)
    const path=railPath(holder,carried,lift)
    grip(path,reach)
    pose.gripRight=1-.9*(smooth(pilotTake.reach[0],pilotTake.reach[1],t)-smooth(...pilotTake.close,t))
    pose.reach=.55*reach*(1-lift)
    pose.crouch=.18*reach*(1-lift)
    pose.neckPitch=.28*reach
    const held=a.pilotCamera?1:smooth(...pilotTake.close,t)
    if(held<=0)return false
    pose.camera={mount:0,held,turn:0,hand:-1,other:path,magazine:true}
    return true
  }
  if(!a.pilotCamera)return false
  if(a.pilotCamera===2){
    pose.camera={mount:1,held:0,turn:1,hand:-1,magazine:true}
    return true
  }
  let other=carried
  if(task==='shoot'||task==='boot'){
    // Raised in the right glove, aimed at the soil or at his boot. The
    // pictures are taken while it is up (errands.ts gives their numbers).
    const boot=task==='boot',stay=spot!.stay
    const raise=boot?hold(t,...pilotShoot.raise,pilotMount[0]-.8,pilotMount[0]-.1):hold(t,...pilotShoot.raise,stay-pilotShoot.lower,stay-.3)
    const at=place(s.descent,{x:printPatch.x+(boot?bootAim:0),z:printPatch.z})
    const [ex,ey,ez]=boot?bootEye:soilEye
    other=shootingPose(pilot,carried,pos(pilot.frame,ex,ey,ez),at,raise)
    // The trigger stays in the same closed hand between exposures.
    pose.neckPitch=.42*raise
    if(boot&&t>pilotMount[0]){
      // Then onto the bracket on his chest, as the commander wore it.
      const q=smooth(...pilotMount,t),turn=smooth(.26,.74,q)
      braceCamera(pilot,turn*(1-smooth(.84,1,q)))
      const path=between(carried,chestMount(chestOf(pilot)),turn)
      grip(path,1-smooth(.84,1,q))
      pose.camera={mount:smooth(.68,.84,q),held:1,turn:0,hand:-1,other:path,magazine:true}
      return true
    }
  }else if(task==='print'){
    // The right boot forward onto the undisturbed patch, pressed in and
    // back again: "his right leg comes into view as he plants his right
    // boot deliberately" (110:26:05). The left boot stays where it was.
    const w=smooth(...pilotPrint.out,t)*(1-smooth(...pilotPrint.back,t))
    if(w>0){
      const planted=solvePose(pilot.frame,pose,0).limbs
      const rest=planted[0].sole,on=rest.clone().setPosition(place(s.descent,printPatch))
      pose.treads=[between(rest,on,w,stepLift),planted[1].sole]
      pose.crouch=bend*w
    }
    pose.neckPitch=.45*smooth(0,.6,t)
  }
  grip(other,1)
  pose.camera={mount:0,held:1,turn:0,hand:-1,other,magazine:true}
  return true
}
