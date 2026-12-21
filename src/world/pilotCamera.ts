import {windPhoto} from '../flight/windTimes.ts'
import {framingEagle} from '../flight/crater.ts'
import type {Matrix4,Vector3} from 'three'
import {M,V,child} from '../gpu/geometry.ts'
import {smooth} from '../flight/math.ts'
import {job} from '../flight/jobs.ts'
import {dataCamera,handOver,pilotMount,pilotPrint,pilotShoot,pilotTake} from '../flight/dataCamera.ts'
import {bulkLegs,printPatch} from '../flight/errands.ts'
import {sciencePhoto,surveyActive,surveyTime} from '../flight/scienceSurvey.ts'
import {descentPhotos,elapsedOutside,firstMinutes} from '../flight/firstMinutes.ts'
import {exchanges,exposures,inspectingEagle,takeCamera} from '../flight/inspection.ts'
import type {State} from '../flight/state.ts'
import {railPath,cameraGrip,chestMount} from './dataCamera.ts'
import {chestOf} from './carried.ts'
import {between,grasp,place,pos,type Actor} from './fieldKit.ts'
import {solvePose} from './body.ts'

// The pilot's turn with the data camera in the bulk sample (errands.ts,
// flight/dataCamera.ts): in his right glove, as the 16 mm film shows him
// from 110:25:17, then on his chest, then held out to the commander.
const hold=(t:number,a:number,b:number,c:number,d:number)=>smooth(a,b,t)*(1-smooth(c,d,t))
const chestHigh=1.08 // m above the soil where the camera changes hands
// Where the camera is held, in his own frame (x to his left, z ahead),
// for the soil ahead and for his own boot beside him. Ours.
const soilEye=[-.12,1.14,.3] as const,bootEye=[-.32,1,.12] as const
// In the hand at his side, lens ahead and a little down.
const carriedAt=[-.26,.98,.28] as const,carriedPitch=.35
// His boot set beyond the first print (errands.ts): aim between them.
const bootAim=.22
// The arc of the boot over the soil, and the bend of the standing knee.
const stepLift=.1,bend=.18
/** Camera frame at `eye` with the lens (+z) on `target` and its top up. */
function aimed(eye:Vector3,target:Vector3){
  const z=target.clone().sub(eye).normalize()
  const x=V(0,1,0).cross(z).normalize()
  return M().makeBasis(x,z.clone().cross(x),z).setPosition(eye)
}
// The pilot uses his right glove and the commander his left. Both of
// them can reach the same grip height from the two different grades.
export function handoverFrame(s:State){
  const pass=exchanges[Number(s.astronaut.workAt>=exchanges[1].offer[0])]
  const p=place(s.descent,pass.pilot),c=place(s.descent,pass.commander)
  const x=c.clone().sub(p).setY(0).normalize(),y=V(0,1,0)
  const mid=p.clone().lerp(c,.5)
  mid.y=Math.max(p.y,c.y)+chestHigh
  return M().makeBasis(x,y,x.clone().cross(y)).setPosition(mid)
}
// The same exposure drives the lens and the trigger hand. The turn for a
// panorama belongs to the feet, with the camera level on each stop.
export function inspectionPhoto(s:State,actor:Actor,pilot:boolean){
  const a=s.astronaut
  const back=!pilot&&framingEagle(a)
  const drive=!pilot&&a.gold&&a.work===job.coreA&&!a.staging
  const early=!pilot&&firstMinutes(s)
  const science=!pilot&&surveyActive(s.astronaut)
  const foil=!pilot&&windPhoto(a)
  if(!foil&&!early&&!science&&!back&&!drive&&!inspectingEagle(a))return
  const t=foil?a.windAt!:back?a.gold!.frame:early?elapsedOutside(s):science?surveyTime(a):a.workAt
  // 5962 looks back at Eagle. 5963–64 show the first core being
  // driven, before extraction (ALSJ closeout, 111:15:13–46).
  const shot=foil|| (back?{frame:5962,t:1.83,target:{x:0,z:0,y:3}}:
    drive?{frame:t<13?5963:5964,t:t<13?10.96:14.32,target:{x:a.partnerX,z:a.partnerZ,y:1.13}}:
    science?sciencePhoto(a):early?descentPhotos.find(e=>Math.abs(t-e.t)<.58):
    exposures.find(e=>e.pilot===pilot&&Math.abs(t-e.t)<.58))
  if(!shot||Math.abs(t-shot.t)>=.58)return
  const q=1-smooth(.095,.58,Math.abs(t-shot.t))
  // On the first frame of a reach, easing can round to zero.
  // Keep the camera mounted until a glove actually begins to move.
  if(!q)return
  const {pose,frame}=actor
  const worn=chestMount(chestOf(actor))
  const earth=shot.frame===5923||shot.frame===5924
  const high=shot.target&&shot.target.y>2.5
  const down=shot.target&&shot.target.y<.5
  const eye=pos(frame,-.145,earth?1.69:down?1.07:1.32,.455)
  const target=shot.target?place(s.descent,shot.target):pos(frame,-.145,1.32,10)
  if(shot.target)target.y+=shot.target.y
  const camera=between(worn,aimed(eye,target),q)
  grasp(actor,true,camera,[...cameraGrip],V(0,1,0),q,.03)
  pose.neckPitch=(earth?-.44:high?-.31:down?.38:-.04)*q
  pose.camera={mount:1-q,held:1,turn:0,hand:-1,other:camera,magazine:true}
}
function inspectPilot(s:State,holder:Matrix4,pilot:Actor){
  const {pose}=pilot,t=s.astronaut.workAt,plan=dataCamera(s)
  const worn=chestMount(chestOf(pilot))
  const reach=t-takeCamera
  if(inspectingEagle(s.astronaut)&&reach>=0&&reach<=3.35){
    const lift=smooth(...pilotTake.lift,reach),path=railPath(holder,worn,lift)
    const grip=hold(reach,...pilotTake.reach,2.69,3.35)
    grasp(pilot,true,path,[...cameraGrip],V(0,1,0),grip,.03)
    pose.reach=.55*grip*(1-lift)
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
    const path=between(worn,handoverFrame(s),smooth(.26,.74,q))
    const weight=smooth(0,.2,q)*(1-smooth(...handOver.pilot,cq))
    grasp(pilot,true,path,[...cameraGrip],V(0,1,0),weight,.03)
    pose.neckPitch=.12*weight
    if(cq>=handOver.pilot[0])pose.gripRight=1-.9*smooth(...handOver.pilot,cq)
    if(cq>handOver.commander[0])return true
    pose.camera={mount:1-smooth(.16,.32,q),held:1,turn:0,hand:-1,other:path,magazine:true}
    return true
  }
  if(plan.to!=='pilot')return false
  pose.camera={mount:1,held:0,turn:1,hand:-1,magazine:true}
  inspectionPhoto(s,pilot,true)
  return true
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
  const carried=child(pilot.frame,...carriedAt,carriedPitch)
  const grip=(path:Matrix4,w:number)=>grasp(pilot,true,path,[...cameraGrip],V(0,1,0),w,.03)
  if(task==='take'){
    // Reach over the table, close the glove on it, lift it out to his side.
    const reach=hold(t,...pilotTake.reach,...pilotTake.release)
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
    const [ex,ey,ez]=boot?bootEye:soilEye,aim=aimed(pos(pilot.frame,ex,ey,ez),at)
    other=between(carried,aim,raise)
    grip(aim,raise)
    pose.neckPitch=.42*raise
    if(boot&&t>pilotMount[0]){
      // Then onto the bracket on his chest, as the commander wore it.
      const q=smooth(...pilotMount,t),turn=smooth(.26,.74,q)
      const path=between(carried,chestMount(chestOf(pilot)),turn)
      grip(path,hold(q,0,.2,.84,1))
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
  pose.camera={mount:0,held:1,turn:0,hand:-1,other,magazine:true}
  return true
}
