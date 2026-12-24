import {interference,type Surroundings} from './limbContact.ts'
import {Euler,Quaternion,type Matrix4,type Vector3} from 'three'
import {M,V,X,Y,Z,child} from '../gpu/geometry.ts'
import {neckBase} from './neckRing.ts'
import {clamp,TAU,smooth,mix,angle} from '../flight/math.ts'
import {SuitSpace,armSkin,trunkGap,suitedArm,gesturing,workBalance,type Gesture,type Leaning,type Prior,type Guard} from './armature.ts'
import {clearance,type Panel,type Lift} from './gloveContact.ts'
import type {Solid} from './contactGeometry.ts'
import {closeFingers,type Shaft} from './glove.ts'
import {supportTrunk} from './trunk.ts'
import type {WornCamera} from './dataCamera.ts'
import {ankleHeight,releasedSole,swingOverSurface} from './overshoe.ts'
import {armFloor} from './access.ts'
import {adrift,type Drift} from './float.ts'
import {headFollows} from './heads.ts'
import {supportLimit} from '../flight/soleSupport.ts'
import {ground} from '../flight/terrain.ts'
import {body as B,limits,mass,legPhase,markers,footWidth,EARTH_WALK,EVA_WALK} from '../flight/locomotion.ts'
import type {Stride} from '../flight/steps.ts'
import type {Clothing} from '../flight/clothing.ts'
import type {Print} from '../flight/state.ts'

/** A bar that hangs from the closed fingers of a man on his feet. */
export type Hook={
  /** Where he holds it, m: to his side and ahead in the frame he walks in, and its distance from the shoulder. */
  side:number,ahead:number,length:number
  /** The bar's direction, a unit vector in the scene. */
  axis:Vector3
  /** A place in the scene to bring the bar to, and how far he has. */
  at?:Vector3,aim?:number
  /** The fingers: 0 open, 1 shut round the bar. */
  shut:number}
/** Middle of the bar in a shut hand, in the glove's frame (models/flightWear.mjs). */
export const fist=V(0,-.0865,.0407)

/** What his weight is given to. A job that begins or ends, a hand that takes
 * hold or lets go: each changes this at once in the script, but a man needs
 * a moment to shift his weight. */
/** Without `balance` the hips go where the hands ask at once. */
export type Ease={carry:number,drive:number,balance?:Leaning,posture:Posture}
/** Seated and on Earth there is none: the skeletons share one type. */
const kept=(ease:Ease):{ease?:Ease}=>({ease})
export const easeOf=(body?:object):Ease|undefined=>body&&'ease' in body?body.ease as Ease:undefined
/** The parts of a pose that are his own posture, and how fast each can change
 * (its own unit in a second). The scripts ask for no smooth move so fast. */
const neckTurn=1.2 // rad to either side that a neck turns at most, an estimate
const postureRate={crouch:4,reach:5,trunkYaw:3,shift:1,neckPitch:4}
type Posture={[k in keyof typeof postureRate]:number}
const postures=Object.keys(postureRate) as (keyof Posture)[]
/** His posture now: what is asked, or as near as he can have come to it. */
function settle(pose:Pose):Posture{
  const last=pose.ease,now={} as Posture
  for(const k of postures){
    const asked=pose[k]??0
    now[k]=last?toward(last.was.posture[k],asked,postureRate[k]*last.dt):asked
  }
  return now
}
const openHand=.5 // curl up to which the fingers hold nothing
const besideHold=.005 // m off his hold: more than a finger's give
const cleared=.0001 // m of overlap that counts as none
const shiftRate=4 // of the whole weight in a second
const toward=(from:number,to:number,most:number)=>from+clamp(to-from,-most,most)
export interface Pose{
  /** How his weight stood a moment ago (dt seconds). Without it he stands
   * at once as the pose asks, as after a seek. */
  ease?:{was:Ease,dt:number}
  step:number
  stride?:Stride
  /** Fixed work uses the stance of the tool or the ladder. */
  work?:boolean
  /** Restore ballistic hip height and arm swing as a hand leaves the bench. */
  gaitRelease?:number
  /** Fraction of a shared load that still calls for a second hand. */
  sharedLoad?:number
  /** Hips back by dz metres and trunk pitched by da radians for a load
   * held in front of the chest. Replaces the reactive balance by weight. */
  poise?:{dz:number,da:number,weight:number}
  /** In the couch, without a helmet: his head lies on the pad of the headrest. */
  headrest?:boolean
  /** How much of this frame's stance is his own idle business, 0 to 1. */
  life?:number
  stroke?:{height:number,weight:number}
  /** Transfer the planted suit flexion and balance onto the first tread. */
  departure?:number
  /** Speed in metres per second. */
  move:number
  eva:boolean
  /** The gold visor of the outer helmet: 1 up under the hood, 0 or none down. */
  visor?:number
  /** Palm centres and handle axes in the two LM workstations. */
  controls?:{right:Matrix4,left:Matrix4,specificForce?:number}
  airborne?:number
  crouch?:number
  climb?:number
  treads?:Matrix4[]
  reach?:number
  look?:number
  neckPitch?:number
  watchGround?:number
  leanForward?:number
  trunkYaw?:number
  trunkRoll?:number
  shift?:number
  utility?:number
  utilityCloth?:import('../cloth/utilityFlap.ts').FabricFlap
  utilityFrame?:import('./stereoParts.ts').Utility
  stereoFilm?:boolean
  pocket?:boolean
  pocketFrame?:Matrix4
  guards?:Guard[]
  partnerChest?:Matrix4
  fitGripRight?:boolean
  obstaclesRight?:Surroundings
  obstaclesLeft?:Surroundings
  panels?:Panel[]
  rightPanels?:Panel[]
  lift?:Lift
  /** The staff or handle against which the individual fingers close. */
  shaft?:Shaft
  shaftRight?:Shaft
  shaftLeft?:Shaft
  facesRight?:Solid[]
  facesLeft?:Solid[]
  takeLeft?:{current:Matrix4,handle:import('./handLoad.ts').Handle}
  takeRight?:{current:Matrix4,handle:import('./handLoad.ts').Handle}
  /** Arc over an obstacle while the fingers move onto a handle. */
  handArc?:{x?:number,y?:number,z?:number}
  /** Lock a long handle's shaft more tightly as the fingers close. */
  /** Fraction of the current grip supported in a relaxed carrying posture. */
  carrying?:number
  axisWeight?:number
  axisWeightLeft?:number
  axisWeightRight?:number
  /** Require positive glove X to follow this hand's axis rather than its inverse. */
  signedRight?:boolean
  signedLeft?:boolean
  /** Where a reversible handle will point at the end of this lift.
   * Evaluate both grips while the glove is still open. */
  finishRight?:Vector3
  finishLeft?:Vector3
  /** Desired palm normal (+Z) in world coordinates. */
  palmRight?:Vector3
  palmLeft?:Vector3
  /** A hand on its way to his own helmet and back, over whatever else it does. */
  gestureRight?:Gesture
  gestureLeft?:Gesture
  twistGrip?:number
  /** Freedom to rotate each airborne sole about the ankle. */
  freeFoot?:number[]
  rail?:boolean
  aperture?:{cabin:Matrix4,door:Matrix4,active:number,still:number}
  reachLeft?:number
  reachRight?:number
  /** Finger curl at each contact, from open palm (0) to grasp (1). */
  gripLeft?:number
  pinchRight?:boolean
  pinchLeft?:boolean
  gripRight?:number
  /** Outer radii of held shafts or straps, metres. */
  radiusLeft?:number
  radiusRight?:number
  direct?:boolean
  /** The data camera on the chest bracket, or on its way to or from it. */
  camera?:WornCamera
  cameraGrips?:number
  nearCameras?:Matrix4[]
  seated?:boolean
  clothing?:Clothing
  /** Pad crew: white coveralls, black shoes and a cloth cap. */
  team?:'member'|'leader'
  clipMic?:boolean
  /** What the eyes attend to, in world coordinates. */
  gaze?:Vector3
  variant?:number
  centerSeat?:boolean
  /** Unbelted and floating off the couch. */
  drift?:Drift
  deck?:boolean
  deckLean?:number
  deckSetback?:number
  left?:Vector3
  right?:Vector3
  /** Axes of the physical handles trapped between the thumb and fingers. */
  leftAxis?:Vector3
  hookLeft?:Hook
  hookRight?:Hook
  rightAxis?:Vector3
  phase?:number
  taskSway?:{t:number,weight:number}
  contacts?:{marks:Print[],id:number,x:number,z:number}
  /** Torso and pelvic orientations for the head-first crawl through the
   * hatch. Shoulders and hips still drive the regular limb IK chains. */
  crawl?:{pelvis:Matrix4,chest:Matrix4,tuck:number,clear:number,brace?:number,press?:number,cycle?:number,knee?:number,closing?:number,cabin?:Matrix4,door?:Matrix4}
}
const vOf=(m:Matrix4)=>V().setFromMatrixPosition(m)
const range=(x:number,key:keyof typeof limits)=>clamp(x,...limits[key] as [number,number])
const link=(frame:Matrix4,x:number,y:number,z:number)=>V(x,y,z).applyMatrix4(frame)
const pairs=[-1,1] as const
const maxLeg=B.thigh+B.shin
const fullArm=B.humerus+B.forearm
const palm=.096
const plss=38.1
const movingMass=mass.torso+mass.pelvis+2*(mass.humerus+mass.radius+mass.ulna+mass.hand+mass.femur+mass.tibia+mass.calcn+mass.talus+mass.patella+mass.toes)

// Segment masses from the same OpenSim fit as the joint lengths,
// with distributed suit, overshoes and the pack. Centres within
// each segment are estimated. Only relative masses enter this solve.
function gravityCentre(pelvis:Matrix4,chest:Matrix4,arms:{basis:Matrix4,elbow:Matrix4}[],
  boots:{sole:Matrix4}[],legs:{leg:{upper:Matrix4,lower:Matrix4}}[]){
  let m=0,y=0
  function take(frame:Matrix4,kg:number,up=0,ahead=0){
    const e=frame.elements
    m+=kg;y+=kg*(e[13]+e[5]*up+e[9]*ahead)
  }
  take(pelvis,mass.pelvis+3)
  take(chest,mass.torso+11,.375)
  take(chest,plss,.431,-.281)
  for(let i=0;i<2;i++){
    const {upper,lower}=legs[i].leg
    take(upper,mass.femur+.75,-.19)
    take(lower,mass.tibia+.65,-.183)
    take(boots[i].sole,mass.calcn+mass.talus+mass.toes+.55,.071)
    const {basis,elbow}=arms[i]
    take(basis,mass.humerus+.51,-.139)
    take(elbow,mass.radius+mass.ulna+.65,-.12)
    take(elbow,mass.hand+.24,-B.forearm-.065)
  }
  return y/m
}

/** Hinge chain with an anatomical pole vector. Solve the elbow or knee
 * from the desired endpoint and the angle bounds of the reference model.
 * Local bones both descend along -Y at zero flexion. */
export function chain(root:Vector3,goal:Vector3,pole:Vector3,proximal:number,distal:number,leg:boolean){
  const u=goal.clone().sub(root)
  const length=u.length()
  if(length<1e-7)u.set(0,-1,0)
  else u.divideScalar(length)
  const c=(length*length-proximal*proximal-distal*distal)/(2*proximal*distal)
  const bend=range(Math.acos(clamp(c,-1,1)),leg?'knee_angle':'elbow_flex')
  const radius=Math.sqrt(proximal*proximal+distal*distal+2*proximal*distal*Math.cos(bend))
  const dx=(radius*radius+proximal*proximal-distal*distal)/(2*radius)
  const dy=Math.sqrt(Math.max(0,proximal*proximal-dx*dx))
  const side=pole.clone().addScaledVector(u,-u.dot(pole))
  if(side.lengthSq()<1e-10){
    side.copy(Math.abs(u.z)<.99?V(0,0,1):V(0,1,0))
    side.addScaledVector(u,-u.dot(side))
  }
  side.normalize()
  const y=u.clone().multiplyScalar(-dx/proximal).addScaledVector(side,-dy/proximal).normalize()
  const x=side.cross(u).normalize().multiplyScalar(leg?1:-1)
  const z=x.clone().cross(y)
  const upper=M().makeBasis(x,y,z).setPosition(root)
  const flex=leg?bend:-bend
  const lower=child(upper,0,-proximal,0,flex)
  return {upper,lower,flex,end:link(lower,0,-distal,0)}
}

// Build the actual boot pose first, including toe clearance. During stance
// the world-space position is fixed at the print unless the player pivots.
function boot(base:Matrix4,pose:Pose,k:number,blend:number){
  const {step,move,eva}=pose
  const p=legPhase(step,k,move,eva),signal=markers(p)
  if(pose.treads){
    const sole=pose.treads[k===1?1:0]
    return {sole,ankle:link(sole,0,ankleHeight,0),k,signal,phase:p}
  }
  const air=pose.airborne??0,reach=pose.reach??0
  const ladder=pose.climb??0
  const lift=p.lift*blend
  const amount=clamp((signal('lift')+.054)/.215)
  const swing=lift*(.066+.082*amount+(eva?.033:.003)+.022*p.lope)
  const extension=p.z+lift*(signal('ankle')-p.z)*.36
  let z=extension*blend+air*(.123*k+.034)-.047*(pose.crouch??0)+.043*reach*k+-ladder*.074
  let x=k*(footWidth+.023*air+.016*reach+.43*signal('width')*lift)
  let yaw=k*.075
  const contacts=pose.contacts
  if(contacts&&blend>.22&&p.swing<.21&&!ladder&&air===0){
    const print=contacts.marks.findLast(v=>v.crew===contacts.id&&v.foot===k)
    if(print){
      const origin=base.elements,heading=Math.atan2(origin[8],origin[10])
      const u=contacts.x+print.x-origin[12],v=contacts.z+print.z-origin[14]
      const lx=origin[0]*u+origin[2]*v,lz=origin[8]*u+origin[10]*v
      const delta=angle(print.yaw-heading)
      const lock=(1-smooth(.27,.51,Math.abs(lz-z)))*(1-smooth(.35,1.16,Math.abs(delta)))*(1-smooth(.015,.21,p.swing))*blend
      if(k*lx>.068&&Math.hypot(lx,lz)<.46){
        x=mix(x,lx,lock);z=mix(z,lz,lock);yaw=mix(yaw,delta,lock)
      }
    }
  }
  const at=(dx:number,dz:number)=>{
    const point=link(base,x+dx,0,z+dz)
    return ground(point.x,point.z)
  }
  const planted=eva&&!ladder?1-air:0
  const floor=planted?planted*(at(0,0)-ground(base.elements[12],base.elements[14])):0
  const slope=planted?Math.atan2(at(0,-.113)-at(0,.113),.226)*planted:0
  const bank=planted?Math.atan2(at(.084,0)-at(-.084,0),.168)*planted:0
  const rock=clamp(-signal('sole')*.45,-.28,.44)*lift+.211*air
  const pitch=slope*(1-lift)+rock
  const roll=range(bank,'subtalar_angle')*(1-lift)
  const deck=pose.deck?armFloor(link(base,x,0,z).x)-armFloor(base.elements[12]):0
  const height=deck+floor+swing+air*(.111+.05*k)+Math.abs(rock)*.094
  const sole=child(base,x,height,z,pitch,yaw,roll)
  return {sole,ankle:link(sole,0,ankleHeight,0),k,signal,phase:p}
}

// The man in the middle couch has no stick. His hands lie on his thighs, m to the side of its middle, out
// from its back and towards his head. The elbows point outwards, or both arms would lie in his belly.
// `palm` turns the wrist, rad, until the palm is down.
const lapHand={side:.22,along:1,above:.16,elbow:1.2,palm:2.2,curl:.35}
// The seat frame is fixed to the spacecraft. Both soles rest on the foot
// pan. The same anatomical lengths and hinge limits used on EVA connect
// the shoulders to the two side controllers and the feet to the pelvis.
function seated(base:Matrix4, time:number,center=false) {
  const pelvis=base.clone().multiply(M(0,.727,-.03)).multiply(X(Math.PI*.5)).multiply(Y(Math.PI))
  const lumbar=child(pelvis,0,B.lumbarY,B.lumbarZ)
  const chest=child(pelvis,0,.002*Math.sin(2.12*time),0,-.084)
  const helmet=child(chest,0,.624,0,.428+.025*Math.sin(time),.093*Math.sin(time*.59))
  const limbs=pairs.map(k=>{
    const hip=link(pelvis,k*B.hip,0,0)
    // Shoulder girdle protraction takes up the final reach to the stick.
    const shoulder=link(chest,k*B.shoulder,B.shoulderY-(center?0:.037),B.shoulderZ+(center?0:.045))
    const ankle=link(base,-k*.115,1.064,-.518)
    const leg=chain(hip,ankle,V(-k*.082,1,.186).transformDirection(base),B.thigh,B.shin,true)
    const sole=base.clone().multiply(X(Math.PI*.5)).multiply(Y(Math.PI)).setPosition(ankle).multiply(M(0,-ankleHeight,0))
    // Outer hands curl around the two controller sticks. Solve the
    // wrist joint from the palm seat, then use the real forearm length.
    const grip=base.clone().multiply(M().makeBasis(V(0,k,0),V(0,0,1),V(k,0,0)).setPosition(-k*.247,.946,-.065))
    const goal=center?link(base,-k*lapHand.side,lapHand.along,lapHand.above):link(grip,0,.089,-.06)
    const elbow=V(-k*(center?lapHand.elbow:.23),-1,-.93)
    const arm=chain(shoulder,goal,elbow.clone().transformDirection(base),B.humerus,B.forearm,false)
    const wrist=child(arm.lower,0,-B.forearm,0)
    const glove=center?child(wrist,0,0,0,-.257,-k*lapHand.palm,-k*.085):grip.setPosition(arm.end)
    return {k,hip,leg,ankle,sole,shoulder,arm,elbow,wrist,glove,curl:center?lapHand.curl:1,radius:.012,holding:!center}
  })
  return {pelvis,lumbar,chest,helmet,limbs}
}

export type Seated=ReturnType<typeof seated>

/** Retarget the measured marker curves to the fitted astronaut. All limbs
 * use one hierarchy. The head and pack attach to the thorax, which rotates
 * about the lumbar joint relative to the load-bearing pelvis. */
type PreviousArms=Prior
/** Feet, pelvis and thorax, before either arm is solved. A carried object
 * takes its motion from this trunk. `held` selects the loaded gait before
 * any hand target has been set. */
export function solveTrunk(base:Matrix4,asked:Pose,time:number,held=false){
  // A ladder, a leap or a crawl is one stroke of the whole body.
  const afoot=asked.eva&&!asked.climb&&!asked.rail&&!asked.crawl&&!asked.stroke
  const posture=settle(afoot?asked:{...asked,ease:undefined})
  const pose=afoot&&asked.ease?{...asked,...posture}:asked
  const {eva}=pose
  const walking=eva&&pose.stride&&!pose.work&&!pose.climb&&!pose.rail&&!pose.crawl&&!pose.departure&&!pose.stroke?pose.stride:undefined
  // Ground speed changes abruptly at an obstacle, while the torso retains
  // its momentum. Use the same integrated velocity for both views.
  const inertial=walking?.vertical?.lean
  const move=inertial?.speed??pose.move
  const idle=time+(pose.phase??0)
  const air=pose.airborne??0,crouch=pose.crouch??0,reach=pose.reach??0
  const ladder=pose.climb??0
  const m=smooth(.018,eva?.478:EARTH_WALK*.74,move)*(1-air)
  const boots=pairs.map(k=>boot(base,pose,k,m))
  const g=pose.stride
  // Derive pelvic rotation from the actual stance in the travel frame.
  // A lateral shuffle must not inherit the flexion of a forward stride.
  const relative=boots[1].ankle.clone().sub(boots[0].ankle)
  const travel=clamp(relative.dot(V(0,0,1).transformDirection(base)),-.723,.723)
  const stance=g&&(g.cadence>0||g.pads.some(p=>p.moving))?g:undefined
  const loading=stance?smooth(.019,1.084,g!.cadence):pose.deck&&pose.treads ? .875*m : 0
  // Do not drop the pelvis-to-chest load balance as a second hand
  // leaves a shared tool. Let its support fade with grip pressure.
  const was=pose.ease?.was,most=shiftRate*(pose.ease?.dt??0)
  const both=pose.sharedLoad??Number(!!pose.rightAxis&&!!pose.leftAxis)
  const carried=was?toward(was.carry,both,most):both
  const free=eva&&!pose.work&&!pose.rail&&!pose.climb&&!pose.crawl&&
    !pose.right&&!pose.left&&!held
  const released=free?1:pose.gaitRelease??0
  // A leap or a ladder has its own stroke and hands the hips over itself.
  const travelWeight=was&&!pose.rail&&!pose.climb&&!pose.crawl?toward(was.drive,released,most):released
  const motion=travelWeight?g?.vertical:undefined,stroke=travelWeight?pose.stroke:undefined
  const transfer=stroke?.weight??0
  const drive=travelWeight*mix(motion?.weight??0,1,transfer)
  // The ladder and the pad use explicit feet. Bring the loaded knee
  // flexion back during release, before ordinary walk polling resumes.
  const onSoil=pose.departure==null?Number(!!g&&!pose.climb):1-pose.departure
  const elastic=eva?onSoil*(1-.9*Math.max(crouch,reach)):0
  const [reference]=boots
  const signal=reference.signal
  const still=pose.aperture?.still??0
  // Brace for precision work. Blend the actual oscillations, never
  // clock values. A player may pause, look around or take any amount
  // of time before moving to the same fastener.
  const task=pose.taskSway
  const rhythm=(rate:number,bias=0,gain=.26)=>{
    const ambient=Math.sin(rate*idle+bias)
    return task?mix(ambient,gain*Math.sin(rate*(task.t+(pose.phase??0))+bias),task.weight):ambient
  }
  const inhale=(1-still)*rhythm(2.18,0,.86)
  const extra=eva?plss:0
  // A backpack shifts the combined centre of mass backwards. Tilt the
  // trunk to carry the resultant load over the supporting foot.
  const compensation=Math.atan2(.281*extra,(movingMass+extra)*.913)
  const weightShift=walking?.7*walking.roll+.3*walking.balance:g?.balance??0
  const side=(pose.shift??0)+(g?.058*weightShift*(1-.63*g.lope):0)-(walking?.093:g?.26:1)*signal('sway')*m+.009*rhythm(.94)*(1-m)*(1-still)
  const surge=signal('surge')*m+.03*reach-.055*crouch-(pose.deckSetback??0)
  const turn=inertial?.turn??g?.turn??0
  const yaw=g?-.181*travel*loading-.028*turn:-signal('pelvisYaw')*m
  const roll=g?.048*g.balance-.162*signal('pelvisRoll')*m:-signal('pelvisRoll')*m
  const tilt=.048+.061*m+.14*crouch+.16*reach+.064*elastic
  const pelvis=child(base,side,0,surge,tilt,yaw,roll)
  const upright=V(0,1,0).transformDirection(base)
  let height=maxLeg+ankleHeight-.017-.012*m+signal('hipHeight')*.84*m-.167*crouch-.171*reach-.087*ladder
  if(g||elastic){
    // Flexed knees absorb support loading. During the flight portion
    // of a lope, use the constant-g arc computed by the foot planner.
    const support=.033*((g?.load??0)-.41)*loading
    height+=elastic*(-.042+support+.21*signal('hipHeight')*m+(g?.rise??0))
  }
  const basis=base.elements
  const ax=inertial?.x??g?.ax??0,az=inertial?.z??g?.az??0
  const longAccel=ax*basis[8]+az*basis[10]
  const sideAccel=ax*basis[0]+az*basis[2]
  let lean=compensation+.063+.131*m+reach*.476+crouch*.262-air*.128+ladder*.334+signal('chestPitch')*m+
    elastic*(.114-.068*m+.024*longAccel-carried*.054+.028*(g?.lope??0))
  const twist=(pose.trunkYaw??0)+(g?(.114*travel*loading+.054*turn)*(1-.56*carried):-signal('chestYaw')*m)+.032*rhythm(.69)*(1-m)*(1-still)
  const balance=(g?-.054*g.roll-.029*sideAccel:-signal('chestRoll')*m)+.016*rhythm(.84)*(1-still)
  // A7L lateral torso flexion, NASA-CR-102765 vol. II, table 4-1.
  const sway=pose.trunkRoll==null?balance:clamp(balance+pose.trunkRoll,-Math.PI/36,Math.PI/36)
  if(pose.deckLean)lean+=pose.deckLean
  if(still)lean=mix(lean,.5,still)
  const hips=workBalance(base,pelvis,pose,height,lean,twist,sway,was?.balance,pose.ease?.dt)
  lean+=hips.bend
  const ease:Ease={carry:carried,drive:travelWeight,balance:hips,posture}
  const chest=child(base,0,0,0,lean,twist,sway)
  if(eva&&!pose.crawl)supportTrunk(pelvis,chest)
  // Both legs must admit a common hip height. When the boots straddle a
  // crater rim, an upright pelvis may leave the upper knee past its flexion
  // limit. Transfer the weight toward the lower boot along the gradient of
  // the contact constraints before solving either leg.
  let top=Infinity,bottom=-Infinity
  const shortest=Math.sqrt(B.thigh**2+B.shin**2+2*B.thigh*B.shin*Math.cos(limits.knee_angle[1]-.013))
  if(walking&&pose.treads&&!walking.liftoff&&walking.pads.some(p=>p.moving)){
    // The swing arc is a clearance request, not a second ground contact.
    // Fit the airborne sole to the knee's reachable interval before the
    // common-pelvis solve. Previously a high swing could pull a loaded
    // hip 100 mm across a rim and push it back a few frames later.
    const positive=(x:number,w=.112)=>x>=w?x:x<=-w?0:(x+w)**2/(4*w)
    const span=boots.map(({ankle,k})=>{
      const u=link(pelvis,B.hip*k,0,0).sub(ankle)
      const y=-u.dot(upright),r2=u.addScaledVector(upright,y).lengthSq()
      // Smooth the planning bound near the folded-knee singularity. The
      // hard limits are applied in the full pose solve below.
      return {min:y+Math.sqrt(positive(shortest**2-r2,.024)),max:y+Math.sqrt(Math.max(.001,(maxLeg-.0015)**2-r2))}
    })
    const bounded=(value:number,cap:number)=>cap>0?value*cap/Math.pow(value**4+cap**4,.25):0
    const upper=span[0].min>span[1].min?0:1,lower=1-upper
    const margin=span[lower].max-span[upper].min
    const want=positive(.049-margin,.117)
    if(want>0){
      const adjust=(i:number,dy:number)=>{
        const boot=boots[i]
        boot.sole=boot.sole.clone()
        boot.sole.elements[13]+=dy
        boot.ankle.y+=dy
      }
      const high=boots[upper].sole.elements,up=walking.pads[upper],down=walking.pads[lower]
      let drop=0
      if(up.moving){
        const arc=Math.sin(Math.PI*up.u)**2
        const limit=supportLimit(boots[upper].sole,ground(high[12],high[14])+.018*arc)
        const spare=Math.max(0,high[13]-limit)
        drop=bounded(want,bounded(.525*arc,spare))
        adjust(upper,-drop)
      }
      if(down.moving)adjust(lower,bounded(want-drop,.217*Math.sin(Math.PI*down.u)**2))
    }
  }
  if(!pose.crawl)for(let iteration=0;iteration<7;iteration++){
    let min=-Infinity,max=Infinity,spread=Infinity
    const low=V(),high=V()
    for(const {ankle,k} of boots){
      const hip=link(pelvis,B.hip*k,0,0)
      const delta=hip.sub(ankle),y=-delta.dot(upright)
      delta.addScaledVector(upright,y)
      const r2=delta.lengthSq()
      const long=Math.sqrt(Math.max(.001,(maxLeg-.0015)**2-r2))
      const short=Math.sqrt(Math.max(0,shortest*shortest-r2))
      spread=Math.abs(max-(y+long))
      if(y+long<max){max=y+long;high.copy(delta).multiplyScalar(-1/long)}
      if(y+short>min){min=y+short;low.copy(delta).multiplyScalar(-1/Math.max(.07,short))}
    }
    if(min<=max||iteration===6){
      bottom=Math.min(min,max);top=max
      if(g||elastic||pose.deck&&pose.treads){
        // Start yielding before a straight-knee stop. Its derivative
        // stays continuous through the transition from full support.
        // Round the changeover as the trailing leg takes support. Both
        // links remain inside their reach constraint. At rest this term
        // vanishes so leaning over a tool uses the full fitted range.
        const reserve=.114
        const lower=Math.max(0,reserve-spread)**2/(4*reserve)
        max=Math.min(max,Math.max(min,max-loading*(lower+.009)))
        const blend=.046+.024*loading
        const h=Math.max(0,blend-Math.abs(max-height))
        height=Math.min(max,height)-(h*h/(4*blend)+.004)*(1-(pose.departure??0))
      }
      height=clamp(height,Math.min(max,min),max)
      break
    }
    const gradient=high.sub(low)
    const shift=Math.min(.063,(min-max+.002)/Math.max(.05,gradient.length()))
    gradient.normalize().multiplyScalar(shift)
    pelvis.setPosition(vOf(pelvis).add(gradient))
  }
  pelvis.setPosition(vOf(pelvis).addScaledVector(upright,height))
  const lumbar=child(pelvis,0,B.lumbarY,B.lumbarZ)
  chest.setPosition(vOf(lumbar))
    .multiply(M(0,-B.lumbarY+.003*inhale,-B.lumbarZ))
  if(pose.crawl){
    pelvis.copy(pose.crawl.pelvis)
    lumbar.copy(child(pelvis,0,B.lumbarY,B.lumbarZ))
    chest.copy(pose.crawl.chest)
  }
  const gaze=(pose.look??0)+(.089*Math.sin(.86*idle)+.046*Math.sin(1.62*idle))*(.84-.49*m)
  // On EVA the LEVA latches around the pressure helmet at the neck ring.
  // Gaze changes inside it. The collar, PLSS and shell move with the trunk.
  const headPitch=(pose.neckPitch??0)-lean*.68+.014*inhale+reach*.41+.022*Math.sin(1.17*idle)
  // Flex at the upper neck inside the bubble. Rotating a cranial shell
  // from the neck ring sweeps the cap out through the shell when ducking.
  const nod=(yaw:number)=>pose.deck?
    child(chest,0,.755,0,clamp(headPitch,-.524,.47),yaw,-sway*.83).multiply(M(0,-.131,0)):
    child(chest,0,.624,0,headPitch,yaw,-sway*.83)
  const turned=gaze-twist*.64
  let helmet=eva?child(chest,0,.624,0):nod(turned)
  // What would be too far to the side for his eyes, his neck turns to.
  if(pose.gaze&&!eva)helmet=nod(clamp(turned+headFollows(helmet,pose.gaze),-neckTurn,neckTurn))
  const lowerBody=()=>boots.map(({ankle,k})=>{
    const hip=link(pelvis,k*B.hip,0,0)
    const pole=V(k*.142,0,1).transformDirection(pelvis)
    // At the porch the hip-to-ankle line passes through the usual
    // knee pole. Transport the flexion plane on the lateral chest axis.
    if(pose.crawl?.knee){
      const ahead=ankle.clone().sub(hip).cross(V(1).transformDirection(chest)).normalize()
      ahead.addScaledVector(V(1).transformDirection(chest),k*.103)
      pole.lerp(ahead,pose.crawl.knee)
    }
    const leg=chain(hip,ankle,pole,B.thigh,B.shin,true)
    return {hip,leg,ankle}
  })
  const plans=boots.map(({k,phase,signal:track})=>{
    const idleSwing=.026*rhythm(1.19,k)
    const pump=g?(-k*mix(.376,.076,drive)*travel*loading+mix(.112,.037,drive)*track('arm')*g.forward-.087*g.forward):track('arm')*m
    const swing=range(pump-.145+(pose.deck ? .937*lean : 0)-.125*crouch+.391*air+.351*reach+idleSwing,'arm_flex')
    const abduction=range(.404+(g?-.058*m+.12*Math.abs(g.lateral)-.069*k*g.roll:.058*m)+.339*air+.133*crouch+.036*rhythm(1.29,k+Math.PI/2)+track('hand')*m,'arm_add')
    const desiredFlex=range(.678+(g?.242*g.lope+.161*loading+.42*track('elbow')*m:.23*phase.lope+track('elbow')*m)+.168*air+.32*reach+.042*rhythm(1.72,k),'elbow_flex')
    const basis=child(chest,k*B.shoulder,B.shoulderY,B.shoulderZ,-swing,-k*.246,k*abduction)
    const elbow=child(basis,0,-B.humerus,0,-desiredFlex)
    return {basis,elbow}
  })
  let legs=lowerBody()
  if(drive){
    // Follow the vertical trajectory of the *whole* suited figure.
    // Lifting one boot lifts its leg. The pelvis must yield by a few
    // millimetres even if the centre of mass is on a ballistic arc.
    // Correct before the arm solve so the same thigh, shoulder and
    // wrist geometry enters the swept checks and the rendered suit.
    const target=base.elements[13]+mix(motion?.height??1.043,stroke?.height??0,transfer)
    const lateral=g?Math.hypot(g.lateral,.281*g.turn):0
    const margin=.006+.075*smooth(.133,.59,lateral)
    const limit=top-.002
    let desired=0
    for(let iter=0;iter<2;iter++){
      const h=gravityCentre(pelvis,chest,plans,boots,legs)
      if(!iter)desired=mix(h,target,drive)
      // Approximately 87% of each pelvic displacement translates
      // the combined mass. The second iteration corrects that estimate.
      const proposal=height+(desired-h)/.873
      const h0=Math.max(0,margin-Math.abs(limit-proposal))
      const revised=clamp(Math.min(proposal,limit)-h0*h0/(4*margin),bottom,top)
      const delta=revised-height
      if(Math.abs(delta)<.000001||!Number.isFinite(delta))break
      height=revised
      for(const frame of [pelvis,lumbar,chest,helmet])frame.elements[13]+=delta
      for(const {basis,elbow} of plans){
        basis.elements[13]+=delta
        elbow.elements[13]+=delta
      }
      legs=lowerBody()
    }
  }
  if(pose.freeFoot)for(const [i,b] of boots.entries()){
    const turn=pose.rail||pose.crawl?releasedSole:swingOverSurface
    b.sole=turn(b.sole,b.ankle,legs[i].leg.lower,pose.freeFoot[i])
  }
  return {eva,m,air,pelvis,lumbar,chest,helmet,boots,legs,plans,ease}
}
// The weight draws the shoulder down, and a reach in front brings it forward.
const shoulderSag=.018,forward=.045 // both m, both estimates
// How far the sleeve sinks into the side of the suit where an arm just hangs, m, from the
// middle of the upper arm to the wrist: measured on the men who walk the access arm.
const pressed=[.09,.055,.02,0,0]
// The elbow swings out from behind him, about the line from shoulder to hand, no farther than
// `most` radians and no more than keeps the sleeve out of his trunk. `ease` is what a radian of
// it weighs against a metre of depth: small, but it keeps the elbow from wandering.
const swivel={most:2.2,steps:22,ease:.012,blend:5e-6}
/** Which way the elbow of a carrying arm points: back, or out to the side as far as the trunk asks. */
function elbowRoom(shoulder:Vector3,goal:Vector3,pole:Vector3,chest:Matrix4,k:number){
  const line=goal.clone().sub(shoulder).normalize(),inside=chest.clone().invert(),still=M()
  const at=shoulder.clone().applyMatrix4(inside),turned=(a:number)=>pole.clone().applyAxisAngle(line,a)
  const out=V(k,0,0).transformDirection(chest)
  const back=pole.clone().addScaledVector(line,-pole.dot(line)).normalize()
  const way=Math.sign(line.clone().cross(back).dot(out))||1
  const cost=(i:number)=>{
    const a=i*swivel.most/swivel.steps,{lower,end}=chain(shoulder,goal,turned(way*a),B.humerus,B.forearm,false)
    const skin=armSkin(at,vOf(lower).applyMatrix4(inside),end.clone().applyMatrix4(inside),still)
    let sum=(swivel.ease*a)**2
    for(let n=0;n<pressed.length;n++)sum+=Math.max(0,skin[n].r-pressed[n]-trunkGap(skin[n].p))**2
    return sum
  }
  const costs=Array.from({length:swivel.steps+1},(_,i)=>cost(i))
  // Every place counts by how good it is, so that the elbow moves smoothly between the steps.
  const best=Math.min(...costs)
  let sum=0,all=0
  costs.forEach((c,i)=>{const w=Math.exp((best-c)/swivel.blend);sum+=w*i;all+=w})
  return turned(way*sum/all*swivel.most/swivel.steps)
}
/** An arm that hangs from the shoulder with a load in the fist. The bar is the fixed
 * point: the hand lies along it, in line with the forearm, and the wrist follows. */
function carryingArm(base:Matrix4,chest:Matrix4,shoulder:Vector3,elbow:Matrix4,hook:Hook,k:number,grip:number){
  shoulder.y-=shoulderSag*grip
  const bar=V(k*hook.side,0,hook.ahead).applyMatrix4(base)
  bar.y=shoulder.y-Math.sqrt(hook.length**2-(bar.x-shoulder.x)**2-(bar.z-shoulder.z)**2)
  if(hook.at)bar.lerp(hook.at,hook.aim??1)
  // The shoulder blade glides forward round the ribs with a hand that comes in front of him.
  const front=bar.clone().applyMatrix4(chest.clone().invert())
  shoulder.addScaledVector(V(0,0,1).transformDirection(chest),forward*grip*smooth(.32,.1,k*front.x)*smooth(.1,.35,front.z))
  const pole=V(k*.3,0,-1).transformDirection(base)
  const free=link(elbow,0,-B.forearm,0)
  // The palm faces him.
  const x=hook.axis.clone().multiplyScalar(k*Math.sign(hook.axis.dot(V(0,0,1).transformDirection(base))||1))
  const along=shoulder.clone().sub(bar)
  const glove=M()
  let arm!:ReturnType<typeof chain>
  // The forearm sets the slope of the hand, and the hand sets the place of the wrist.
  for(let i=0;i<3;i++){
    const y=along.clone().addScaledVector(x,-along.dot(x)).normalize()
    glove.makeBasis(x,y,x.clone().cross(y))
    const wrist=bar.clone().sub(fist.clone().applyMatrix4(glove))
    const goal=free.clone().lerp(wrist,grip)
    arm=chain(shoulder,goal,elbowRoom(shoulder,goal,pole,chest,k),B.humerus,B.forearm,false)
    along.setFromMatrixColumn(arm.lower,1)
  }
  const wrist=child(arm.lower,0,-B.forearm,0)
  if(grip<1){
    const loose=new Quaternion().setFromRotationMatrix(child(wrist,0,0,0,-.115,k*-1.19))
    glove.makeRotationFromQuaternion(loose.slerp(new Quaternion().setFromRotationMatrix(glove),grip))
  }
  return {arm,wrist,glove:glove.setPosition(arm.end),curl:1}
}
// Inside the pressure helmet, which is fixed to the suit, there is room for the head and its cap and
// little more (models/pressure.mjs). He sits low in it and a little ahead, turns his head about a point
// high in the neck, and hardly nods: the eyes do the rest. m and radians: the most that keeps cap,
// nose and microphones of all three men off the glass (tests/pressure-dome.test.ts).
export const helmetRoom={low:.025,ahead:.004,pivot:.13,nod:.055,turn:.5,tilt:.02}
const sightRange=1.5 // m, how far away the eyes look for what the head would have turned to
// Of the way that the head cannot go, the share that the eyes make good: all of it, in the couch, would
// lower the lids until he looks asleep. By eye.
const sightShare=.45
const bearing=new Euler(),within=(x:number,most:number)=>most*Math.tanh(x/most)
/** A head in the pressure helmet, for the way it would stand free. */
export function headInHelmet(chest:Matrix4,free:Matrix4){
  const {low,ahead,pivot,nod,turn,tilt}=helmetRoom
  bearing.setFromRotationMatrix(chest.clone().invert().multiply(free),'YXZ')
  bearing.set(within(bearing.x,nod),within(bearing.y,turn),within(bearing.z,tilt))
  return child(chest,0,neckBase+pivot-low,ahead).multiply(M().makeRotationFromEuler(bearing)).multiply(M(0,-pivot,0))
}
/** A suited man who is not on the Moon wears the pressure helmet alone. */
const sealedIn=(pose:Pose)=>!pose.eva&&!pose.team&&(!pose.clothing||pose.clothing==='sealed')
export function solvePose(base:Matrix4,pose:Pose,time:number,previous?:PreviousArms,dt=0){
  const body={sight:undefined as Vector3|undefined,...solveBody(base,pose,time,previous,dt)}
  return sealedIn(pose)?heldBack(body):body
}
/** His head as the helmet holds it, and what his eyes look at instead of his whole head. */
function heldBack<T extends {helmet:Matrix4,chest:Matrix4}>(body:T){
  const ahead=V(0,helmetRoom.pivot,sightRange),helmet=headInHelmet(body.chest,body.helmet)
  return {...body,helmet,sight:ahead.clone().applyMatrix4(helmet).lerp(ahead.applyMatrix4(body.helmet),sightShare)}
}
function solveBody(base:Matrix4,pose:Pose,time:number,previous?:PreviousArms,dt=0){
  if(pose.seated){
    const upright=seated(base,time+(pose.phase??0),pose.centerSeat)
    // The pad is as high as the helmet holds the back of his head.
    const rest=pose.headrest?heldBack(upright):upright
    return pose.drift?adrift(rest,base,pose.drift,time+(pose.phase??0)):rest
  }
  const {eva,m,air,pelvis,lumbar,chest,helmet,boots,legs,plans,ease}=solveTrunk(base,pose,time)
  const space=eva?new SuitSpace(chest,legs,previous,dt,pose):undefined
  const limbs=boots.map(({sole,ankle,k,signal:track},index)=>{
    const {hip,leg}=legs[index]
    // +Z is the front of this rig. The wearer's right hand is -X.
    const goal=k===-1?pose.right:pose.left
    const grip=(k===-1?pose.reachRight:pose.reachLeft)??1
    const {elbow}=plans[index]
    // Model pronation separately from elbow flexion. This keeps the thumb
    // forward as both palms turn inwards during arm swing.
    const rest=link(elbow,0,-B.forearm-palm,0)
    if(pose.controls){
      // The IVA glove closes across the spine of a grip. Fit the wrist
      // to that contact before solving the shoulder and elbow. Neither
      // the position nor the bearing depends on the camera eye.
      const handle=k===1?pose.controls.left:pose.controls.right
      const glove=handle.clone().multiply(M().makeBasis(V(0,k,0),V(0,0,1),V(k,0,0))).multiply(X(.41))
      const goal=link(glove,0,.093,-.049)
      const shoulder=link(chest,k*B.shoulder,B.shoulderY-.018,B.shoulderZ)
      const pole=V(k*.178,-.3,-1).transformDirection(base)
      const arm=chain(shoulder,goal,pole,B.humerus,B.forearm,false)
      const wrist=child(arm.lower,0,-B.forearm,0)
      glove.setPosition(arm.end)
      return {k,hip,leg,ankle,sole,shoulder,arm,wrist,glove,curl:1,radius:.018,holding:true}
    }
    if(space){
      const axis=k===-1?pose.rightAxis:pose.leftAxis
      const neutral=child(elbow,0,-B.forearm,0,-.115+.18*track('arm')*m,-k*range(1.19-air*.19+track('hand')*m,'pro_sup'),-k*.064)
      let gripPose=suitedArm(space,pose,k,rest,neutral)
      const curl=closeFingers(k<0?pose.gripRight:pose.gripLeft,!!axis,grip)
      const radius=(k<0?pose.radiusRight:pose.radiusLeft)??.012
      const pinch=k<0?pose.pinchRight:pose.pinchLeft
      const faces=k<0?pose.facesRight:pose.facesLeft
      const shaft=(k<0?pose.shaftRight:pose.shaftLeft)??pose.shaft
      // A free grasp point may slide along folded material as a finger
      // loads it. Keep the constrained target separate from the IK result
      // so that reach error is measurable even if an arm hits a stop.
      let contactOffset:Vector3|undefined
      const panels=k>0?pose.panels:pose.rightPanels
      const obstacles=k<0?pose.obstaclesRight:pose.obstaclesLeft
      if(panels||obstacles){
        const lift=k>0?pose.lift:undefined
        const checkPose=(arm:typeof gripPose)=>{
          const touch=obstacles&&interference(obstacles,arm)
          if(!panels)return touch!
          const leather=clearance({...arm,k,curl,radius,shaft,faces,pinch},panels,lift)
          return touch&&touch.depth>leather.depth?touch:leather
        }
        const result=checkPose(gripPose)
        const rotation=space.inv.clone().setPosition(0,0,0)
        /** Push the glove out of what it is in, by as little as will do. */
        const back=(start:typeof gripPose,from:Vector3,at:typeof result)=>{
          const best={arm:start,skin:space.now[index],check:{depth:at.depth,push:at.push.clone()},off:from.clone()}
          const shift=from.clone()
          let move=at.push
          for(let i=0;i<6&&best.check.depth>cleared;i++){
            shift.addScaledVector(move.applyMatrix4(rotation),1.18)
            if(shift.lengthSq()>(obstacles?.095:.04)**2)break
            const next=suitedArm(space,pose,k,rest,neutral,shift)
            const check=checkPose(next)
            move=check.push
            if(check.depth<best.check.depth){best.arm=next;best.skin=space.now[index];best.check=check;best.off.copy(shift)}
          }
          return best
        }
        let found=back(gripPose,V(),result)
        const clears=(way:typeof found)=>way.check.depth<=Math.max(cleared,found.check.depth)
        if(curl>openHand&&found.off.length()>besideHold){
          // Pushed off what he holds. The arm gives way in any direction it
          // can, if that brings the hand nearer.
          space.yielded=true
          const arm=suitedArm(space,pose,k,rest,neutral),other=back(arm,V(),checkPose(arm))
          space.yielded=false
          if(clears(other)&&other.off.length()<found.off.length())found=other
        }
        gripPose=found.arm
        space.now[index]=found.skin
        if(found.off.lengthSq()>0)contactOffset=found.off.applyMatrix4(chest.clone().setPosition(0,0,0))
      }
      const gesture=k<0?pose.gestureRight:pose.gestureLeft
      const under=gesture&&gripPose
      let fingers=curl
      if(gesture){
        fingers=mix(curl,closeFingers(gesture.grip,false,1),smooth(0,.15,gesture.weight))
        gripPose={...gripPose,...gesturing(chest,k,gripPose,gesture)}
        space.keep(index,gripPose)
      }
      return {k,hip,leg,ankle,sole,...gripPose,under,contactOffset,curl:fingers,radius,shaft,faces,pinch,holding:!gesture&&!!axis&&grip>.63}
    }
    const shoulder=link(chest,k*B.shoulder,B.shoulderY,B.shoulderZ)
    // The scapula glides on the rib cage at full reach. Move the shoulder
    // girdle into the task, preserving bone lengths and elbow limits.
    if(goal){
      const toward=goal.clone().sub(shoulder),d=toward.length()
      const margin=d-fullArm-.114
      const out=.028*smooth(-.031,.023,margin)
      if(out>0)shoulder.addScaledVector(toward,grip*out/d)
    }
    const hook=k<0?pose.hookRight:pose.hookLeft
    if(hook&&grip>0)return {k,hip,leg,ankle,sole,shoulder,...carryingArm(base,chest,shoulder,elbow,hook,k,grip),radius:.013,holding:true,shut:hook.shut}
    const palmGoal=goal?rest.lerp(goal,grip):rest
    const pole=vOf(elbow).sub(shoulder).normalize()
    if(goal){
      const tuck=pose.crawl?.tuck??0
      const hold=k===1?pose.crawl?.clear??0:0
      const outward=mix(k*mix(.86,.187,tuck),-.153,hold)
      pole.lerp(V(outward,-1,mix(mix(-.56,.38,tuck),-.54,hold)).transformDirection(chest),grip)
    }
    const axis=k===-1?pose.rightAxis:pose.leftAxis
    const arm=chain(shoulder,palmGoal,pole,B.humerus,B.forearm+(axis?mix(palm,.114,grip):palm),false)
    const wrist=child(arm.lower,0,-B.forearm,0)
    const supination=-range(1.19-air*.19+track('hand')*m,'pro_sup')
    let glove=child(wrist,0,0,0,range(-.115+.18*track('arm')*m,'wrist_flex'),k*supination,range(-k*.064,'wrist_dev'))
    if(axis){
      // Resolve the handle into the forearm frame. The same shaft can
      // pass through either side of the glove, so choose the nearer roll.
      const dir=axis.clone().transformDirection(wrist.clone().invert())
      const roll=Math.atan2(-dir.z,dir.x)
      const twist=k*supination+.5*angle(2*(roll-k*supination))
      glove=wrist.clone().multiply(Y(mix(supination*k,twist,grip))).multiply(X(.618*grip))
    }
    const curl=closeFingers(k<0?pose.gripRight:pose.gripLeft,!!axis,grip)
    const radius=(k<0?pose.radiusRight:pose.radiusLeft)??.012
    return {k,hip,leg,ankle,sole,shoulder,arm,wrist,glove,curl,radius,holding:!!axis&&grip>.63}
  })
  return {pelvis,lumbar,chest,helmet,limbs,guards:pose.guards,...kept(ease)}
}
export type Skeleton=ReturnType<typeof solvePose>
