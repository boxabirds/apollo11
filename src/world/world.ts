import {ShotCamera} from './shotCamera.ts'
import {onTrueClock} from '../flight/trueClock.ts'
import {CrewDirector} from '../flight/crewDirector.ts'
import {pictureEnd} from '../flight/ceremonyTimes.ts'
import {takingWind} from '../flight/windTimes.ts'
import {deployingTv} from '../flight/tvTimes.ts'
import {settingUp} from '../flight/coreSetup.ts'
import {cdrStation} from '../flight/mesa.ts'
import {CrewViews,followsOne,helmetView,pilotView,view} from '../flight/crewViews.ts'
import {bearing,eyes,FollowSuit,gaze,HelmetAim,MoonMove,PairSide} from './crewCamera.ts'
import {farthest,lensRange,nearest} from './lensLimits.ts'
import {neutral,type Held,type View} from './leash.ts'
import {siteEarth,ascentEarth,arrivalEarth,moonEclipse,lunarEarth,returnEarth} from './earthrise.ts'
import {SuitContact} from './clothContact.ts'
import {FlagLiner} from '../cloth/flagLiner.ts'
import {clearEagle,fieldCamera,SurveyLens} from './fieldCamera.ts'
import {afterFirstPrint,eyeLevel,Onset,type Man} from './eyeLevel.ts'
import {blocked,ClearView,type Solids} from './clearView.ts'
import type {Actor} from './fieldKit.ts'
import {unveiling} from '../flight/plaque.ts'
import {inLine} from './frontSide.ts'
import {detour,ElbowRoom} from './elbowRoom.ts'
import {FlagRoom} from './flagRoom.ts'
import {Chase,dolly,panReach,softPan,standClear,walkOffset} from './chase.ts'
import {job,inMacro,secondPorch} from '../flight/fieldwork.ts'
import {meanDepth} from '../flight/bulk.ts'
import {crawlTime} from '../flight/ladder.ts'
import {footSite} from '../flight/firstStep.ts'
import {footWidth} from '../flight/locomotion.ts'
import {stepCamera,composeView,type Tracking} from './firstCamera.ts'
import g from '../data/spacecraft.json'
import {orbitalJets,descentJets} from './rcs.ts'
import {coupler,booster,ships,stowedAntenna,splitAt,discardedRing,serviceJets,serviceView} from './vehicles.ts'
import {ingressHatch,boardingCamera} from './boarding.ts'
import {eagle,lowerStage,siteTurn,surfaceFrame} from './lander.ts'
import {GET} from '../flight/transfer.ts'
import {burnBank,burnPitch,leveling} from '../flight/guidance.ts'
import {DPS,descentYaw,landingYaw} from '../flight/eagle.ts'
import {inCabin, cabinView, drawCabin} from './cabin.ts'
import {inEagle,lmParallax,lmView} from './lmCabin.ts'
import {WindowFlight,ownHead,sight} from './windowFlight.ts'
import {armShot,pastHim} from './armShot.ts'
import {BoardingMove,padCabin,throughHatch} from './boardingMove.ts'
import {commandJets} from './commandJets.ts'
import {shieldLight} from '../flight/shock.ts'
import {returnPose,returnShot,serviceRemnant,plasmaLayer} from './reentry.ts'
import {separationDebris,liftoffDebris} from './debris.ts'
import {pacific} from '../flight/sea.ts'
import {earthView,lunarView,transferView,sitePosition,separationSky,sunlitStarLimit} from "./celestial.ts"
import {armLevel,armPivot} from './access.ts'
import {gantryWalk} from './gantryWalk.ts'
import {leanFromTower} from './towerLean.ts'
import {WhiteRoomCrew} from './whiteRoomCrew.ts'
import {emblem} from './suitPatches.ts'
import {Matrix4,type Vector3} from 'three'
import {Frame,M,V,Z,Y,X,child,Mesh,Vertices,gridIndices} from '../gpu/geometry.ts'
import {between,isMoon,isDock,type State} from '../flight/state.ts'
import {angle,DEG,TAU,mix,smooth,smoother as ease,clamp} from '../flight/math.ts'
import {EARTH,MOON,MOON_G,ROT} from '../flight/dynamics.ts'
import {SEP1,SEP2,ESCAPE,RING,towerDrift} from '../flight/saturn.ts'
import {complex,stack,hatch,engines,padLight,showroom} from './launcher.ts'
import {boostPose,discardPose,discarded} from './discard.ts'
import {sunrise} from './sunrise.ts'
import {frameLaunch} from './launchFrame.ts'
import {reading} from './fieldCamera.ts'
import {BodyRoom} from './bodyRoom.ts'
import {lapse,Operator} from './operator.ts'
import {launchAir} from '../flight/launchAir.ts'
import {jet,stageVfx,vents,iceShower,flameGlow,trenchLight,deckSpray,machCollar,retroRockets,retroSmoke,baseGlow} from './plumes.ts'
import {cloudCeiling,padCameraCeiling,flameExposure} from './launchCloud.ts'
import {keepAbove} from './padFloor.ts'
import {bedView} from '../flight/scour.ts'
import {stonesFrom} from '../flight/rocks.ts'
import {SunwardLens,facingSun,opened} from './sunward.ts'
import {filmSurroundings} from './filmSurroundings.ts'
import {ground,SITE,footprint} from '../flight/terrain.ts'
import {EARTH_WALK} from '../flight/locomotion.ts'
import {bayView} from './mesaRelease.ts'
import {television,televisionView} from './television.ts'
import {nextView,tvAvailable,tvTurned} from '../flight/television.ts'
import {approachView,DustTrail} from './approach.ts'
import {dust,lead,seismicStation,surfaceMission,poseSurface,equipment,storedPayload} from './moonwalk.ts'
import {Bench,beginWork} from './handling.ts'
import {approach} from './approachWork.ts'
import {surfaceWork} from './surfaceWork.ts'
import {HandSpace} from './handSpace.ts'
import {FlagWork} from './flagWork.ts'
import {LooseScene} from './loose.ts'
import {tasks,boardTime} from '../flight/eva.ts'
import {CrewMember} from './astronaut.ts'
import {grid} from '../cloth/grid.ts'
import {LunarFlag,flagDuration,flagStart} from '../cloth/flag.ts'
import {FlagThread} from '../cloth/flagThread.ts'
import {Collector,collectorSlot} from '../cloth/collector.ts'
import {Pouch} from '../cloth/pouch.ts'
import {SampleBag} from '../cloth/sampleBag.ts'
import {Recovery} from './recovery.ts'
import {dockingCamera,separationView} from './dockingCamera.ts'

export const cameras=['Tracking','Chase','Onboard']
// Batch nearby stones by bearing within each shape. The physical rock field,
// original IDs and poses stay in survey order. Close to, a stone is drawn in
// one of three worn looks carved just inside the shape boots meet. Farther
// off, that plain shape does for a few pixels.
const closeRock=30,looks=3 // m, and per kind (models/surface.mjs)
// Past this many metres of distance to a metre of rock its shadow is lost.
const shadowReach=170,shadowSure=16
// One rock in six stands on edge (flight/rocks.ts) and looked set upright by
// hand. Those are drawn deeper in the soil: by this share of their radius, and
// never by so much that a sole on the solid shape seems to float.
const settled=.4,settledMost=.05 // m
let batch:ReturnType<typeof stonesFrom>|undefined
let grouped:{r:ReturnType<typeof stonesFrom>[number],look:string,cast:boolean,matrix:Matrix4}[]=[]
function rockBatches(x:number,z:number){
  const field=stonesFrom(x,z)
  if(field!==batch){
    batch=field
    grouped=field.map(r=>{
      const dx=r.x-x,dz=r.z-z
      const wedge=Math.floor(Math.atan2(dx,dz)*4),d=dx*dx+dz*dz
      const e=r.matrix.elements,onEdge=Math.abs(e[9])>Math.abs(e[5])
      const matrix=onEdge?r.matrix.clone():r.matrix
      if(onEdge)matrix.elements[13]-=Math.min(settledMost,settled*r.radius)
      return {r,matrix,wedge,d,cast:Math.sqrt(d)<shadowSure+shadowReach*r.radius,look:d<closeRock*closeRock?r.kind+(1+Math.floor(r.id/looks)%looks):r.kind}
    }).sort((a,b)=>a.look!==b.look?a.look<b.look?-1:1:a.cast!==b.cast?+b.cast-+a.cast:a.wedge-b.wedge||a.d-b.d)
  }
  return grouped
}

// Around both men in one shot, m.
// The seismometer and the reflector, where they were drawn for this picture.
const pallets=(f:Frame)=>['seismic','reflector'].flatMap(name=>{
  const k=f.names.indexOf(name)
  return k>=0&&k<f.count?[new Matrix4().fromArray(f.instances,k*24)]:[]
})
const withHim=4,chestUp=1.2 // m: the pilot is in the walking shot too, and his chest above his boots
const helmetNear=2.5 // m from the boots: farther off it is from another time
const shadowRoom=5,widestShadow=46
/** To read the plaque the lens comes in between his gloves and the ladder: share of the room it gives up. */
const nearby=.65
export class World{
  readonly windows=new WindowFlight()
  readonly boarding=new BoardingMove()
  riseView=false
  lens=new SurveyLens()
  studyOrbit?:{zoom:number;yaw:number;pitch:number;panX:number;panY:number;reset:()=>void}
  get orbitInput():Pick<World,'zoom'|'yaw'|'pitch'|'panX'|'panY'>{
    return this.studyOrbit??(this.lens.active?this.lens:this.lens.work.grip>0?this.lens.work:this)
  }
  yaw=0
  pitch=0
  zoom=1
  panX=0
  panY=0
  mode=0
  readonly views=new CrewViews()
  readonly crewDirector=new CrewDirector()
  get fieldView(){return this.mode===view.director?this.crewDirector?.shot??view.director:this.mode}
  readonly moonMove=new MoonMove()
  private readonly followSuit=new FollowSuit()
  private readonly pairSide=new PairSide()
  private readonly clearView=new ClearView()
  private readonly levelling=new Onset()
  private readonly elbows=new ElbowRoom()
  private readonly flagRoom=new FlagRoom()
  /** The same for the lens itself, which goes slower than what is asked and by another way. */
  private readonly flagGuard=new FlagRoom(this.flagRoom)
  private filmed?:State
  /** The player is dragging, pinching or scrolling the camera. */
  holding=false
  /** The point the director chose to look at, before the player's offsets. */
  readonly subject=V()
  /** On the Moon: the commander's chest, which the player's zoom closes in on (chase.ts). */
  body?:Vector3
  // The director's own distance from him this frame, m.
  private own=Infinity
  readonly chase=new Chase()
  private readonly helmetAim=new HelmetAim()
  private readonly sunward=new SunwardLens()
  visorHeading?:number
  shake=true
  flag?:Mesh
  nylon?:LunarFlag
  private thread=new FlagThread()
  pendingNylon?:Promise<void>
  private bannerContact=new SuitContact(49,31)
  private wrapContact=new SuitContact(9,37)
  liner?:{shape:FlagLiner,mesh:Mesh}
  collector?:{shape:Collector,mesh:Mesh}
  pouch?:{shape:Pouch,mesh:Mesh}
  bag?:{shape:SampleBag,mesh:Mesh}
  bulkBag?:{shape:SampleBag,mesh:Mesh}
  aspect=1
  elapsed=0
  private trail=new DustTrail()
  private playback=1
  private shots=new ShotCamera()
  /** Carries out the Director's shots with a camera that has weight. */
  readonly operator=new Operator()
  private readonly bodyRoom=new BodyRoom()
  /** The mission on screen, and the craft that the shot travels with. */
  private flying?:State
  private readonly ride=V()
  private hardDockAt=-1e4
  private dockingGuard=0
  private approachOrigin?:{yaw:number,pitch:number,zoom:number,panX:number,panY:number,settled:number}
  recovery:Recovery
  crew:CrewMember[]
  readonly padCrew:WhiteRoomCrew
  private seating?:{state:State,since:number}
  /** Loose objects a boot can kick (loose.ts). Previews leave them scripted. */
  readonly hands=new HandSpace()
  readonly equipment=new Bench()
  readonly staffWork=new FlagWork()
  readonly loose=new LooseScene()
  livePhysics=true
  constructor(readonly device:GPUDevice){
    this.recovery=new Recovery(device)
    this.crew=([[emblem.commander,'commander'],[emblem.aldrin,'lander'],[emblem.collins,'pilot']] as const).map(([name,head])=>new CrewMember(device,name,head))
    this.padCrew=new WhiteRoomCrew(device)
  }
  /** The men on the Moon for the Director's shots: the boots now, the helmet in the last picture. */
  private men(lead:Vector3,buddy:Actor|undefined,clock:number):Man[]{
    // The same men for every picture of one instant.
    if(this.seenMen?.clock===clock&&this.seenMen.men.length===(buddy?2:1))return this.seenMen.men
    const helmet=(k:number,at:Vector3)=>{
      const m=this.crew?.[k]?.skeleton?.helmet,p=m&&V(0,.16,.02).applyMatrix4(m)
      return p&&p.distanceTo(at)<helmetNear?p:undefined
    }
    const all:Man[]=[{at:lead,helmet:helmet(0,lead)}]
    if(buddy){const at=V().setFromMatrixPosition(buddy.frame);all.push({at,helmet:helmet(1,at)})}
    this.seenMen={clock,men:all}
    return all
  }
  private seenMen?:{clock:number,men:Man[]}
  /** The planted flag, by three corners of its cloth. */
  private sheet(pivot:Matrix4){
    const c=this.nylon
    if(!c)return
    const at=(i:number,j:number)=>V().fromArray(c.p,(j*c.w+i)*3).applyMatrix4(pivot),corner=at(0,0)
    return {corner,across:at(c.w-1,0).sub(corner),down:at(0,c.h-1).sub(corner)}
  }
  reset(full=true){
    this.operator?.reset();this.rehearsed=undefined
    this.lens.reset();this.lens.work.reset();this.lens.active=false
    this.yaw=this.pitch=0;this.zoom=1;this.riseView=false
    this.dockingGuard=0;this.approachOrigin=undefined;this.hardDockAt=-1e4
    this.panX=this.panY=0
    this.visorHeading=undefined
    this.helmetAim?.reset();this.sunward?.reset()
    if(full){this.mode=0;this.views?.reset();this.moonMove?.reset();this.crewDirector?.reset()}
    this.followSuit?.reset();this.pairSide?.reset();this.clearView?.reset();this.levelling?.reset();this.elbows?.reset();this.bodyRoom?.reset();this.flagRoom?.reset();this.flagGuard?.reset()
  }
  changeMoonView(mode:number,f:Frame){
    this.moonMove.begin(f.cam,f.cameraClock??f.clock)
    this.reset(false)
    this.mode=mode
    if(mode!==view.director)this.crewDirector?.reset()
  }
  syncMoonView(s:State,f:Frame,held=false){
    const from=this.views.group,mode=this.views.sync(s,this.mode)
    if(s.phase!=='eva'){
      this.moonMove.reset()
      this.crewDirector.reset()
      if(mode!==this.mode)this.reset()
      return
    }
    const director=this.crewDirector,before=director.shot
    if(mode===view.director&&director.delay)
      director.update(s,this.views.group,f.cameraClock??f.clock,held||this.holding||this.moonMove.progress<1)
    if(before!==director.shot||mode!==this.mode||mode===view.together&&from!==this.views.group&&(from==='solo'||this.views.group==='solo'))this.changeMoonView(mode,f)
  }
  next(tv=false){this.reset(false);this.mode=nextView(this.mode,tv)}
  // No limit while the player holds the camera. The director takes it back.
  strafe(dx:number,dy:number,height:number){
    const inv=1/Math.max(1,height)
    const w=this.orbitInput
    w.panX-=dx*inv
    w.panY+=dy*inv
  }
  /** Everything the player can turn, zoom or pan, each with the picture it
   * returns to. From the seat that is the director's sightline, and in the
   * helmet the way the suit faces. */
  held(s:State,sight?:View):Held[]{
    const helmet=s.phase==='eva'&&this.visorHeading!=null?{...neutral,yaw:angle(this.visorHeading-Math.PI)}:undefined
    const own=helmetView(this.mode)?helmet??sight??neutral:neutral
    return [{view:this,rest:own},{view:this.lens.work,rest:neutral},{view:this.lens,rest:neutral}]
  }
  // Translate the whole camera in its own image plane. Store the offset
  // in frame heights so it follows the lens as the tracking shot tightens.
  frameCamera(f:Frame,s?:State){
    if(s?.phase==='eva')this.note(f,s)
    if(this.windows?.framed(f))return
    const hand=this.lens.work
    const panX=mix(this.panX*(1-hand.amount)+hand.panX*hand.grip,this.lens.panX,f.examine)
    const panY=mix(this.panY*(1-hand.amount)+hand.panY*hand.grip,this.lens.panY,f.examine)
    if(!panX&&!panY)return
    const c=f.cam
    const scale=2*c.eye.distanceTo(c.target)*Math.tan(c.fov*DEG*.5)
    const offset=c.right.clone().multiplyScalar(panX*scale).addScaledVector(c.up,panY*scale)
    if(s){
      if(inEagle(s,this.mode))lmParallax(c.eye,offset,this.crew[0]?.skeleton?.chest,this.pitch)
      else if(inCabin(s,this.mode))offset.clampLength(0,.29)
      if(s.phase==='arm'&&this.mode!==1)offset.clampLength(0,.38)
      if(s.phase==='eva'&&helmetView(this.mode))offset.clampLength(0,.16)
      if(this.body&&(!this.mode||followsOne(this.mode))){
        // Recompute from the softly limited pan, which keeps him in the middle part.
        offset.copy(c.right).multiplyScalar(softPan(panX,panReach*this.aspect)*scale).addScaledVector(c.up,softPan(panY)*scale)
      }
      if(between(s.phase,'final','return')||s.phase==='rise'&&f.mode===3){
        offset.y=Math.max(offset.y,ground(c.eye.x+offset.x,c.eye.z+offset.z)+mix(.12,.006,f.examine)-c.eye.y)
      }
    }
    c.eye.add(offset);c.target.add(offset)
    this.clearWater(f)
    if(f.site)keepAbove(c,f.site)
    c.build(this.aspect)
  }
  clearWater(f:Frame){
    const c=f.cam,w=f.water
    if(!w||f.altitude+c.eye.y>4)return
    const h=pacific().surface(w.x+c.eye.x,w.z+c.eye.z,w.seconds).h
    c.eye.y=Math.max(c.eye.y,h+.45-f.altitude)
  }
  /** The player's zoom as the picture uses it: a job's own lens hands it
   * back as the job ends (fieldCamera.ts), and the inspection lens has its own. */
  zoomed(f?:Frame){
    const hand=this.lens?.work,own=1-(hand?.amount??0),grip=hand?.grip??0
    const zoom=grip?Math.pow(this.zoom,own)*Math.pow(hand.zoom,grip):this.zoom
    return f?mix(zoom,1,f.examine):zoom
  }
  look(f:Frame,at:Vector3,from:Vector3,fov:number,automatic=true){
    const cam=f.cam
    this.subject?.copy(at) // absent on the bare worlds some tests build
    if(automatic&&this.operator&&this.flying&&!f.menu){
      const mode=this.flying.phase==='eva'?this.fieldView:this.mode
      const round=this.flying.phase==='eva'&&!f.examine&&this.mode===view.director
      if(round&&this.flagRoom?.clear(from,this.flying.astronaut,f.clock))this.operator.reset()
      fov=this.operator.follow(at,from,fov,this.ride,this.flying,mode,f.clock,this.playback)
      // The lens over a rock (f.examine) is made for less.
      if(this.flying.phase==='eva'&&!f.examine){
        if(round){
          // The men are drawn after the lens is placed: this is where they were in the last picture.
          const men=this.crew.slice(0,2).flatMap(({skeleton:k})=>k?[{chest:k.chest,helmet:k.helmet,ankles:k.limbs.map(l=>l.ankle)}]:[])
          const steady=1-smooth(1,lapse,this.playback)
          this.bodyRoom?.clear(from,at,men,f.clock,steady*(1-nearby*reading(this.flying.astronaut)))
          this.flagGuard?.guard(from,this.flying.astronaut,f.clock,steady)
        }
        this.elbows?.clear(from)
        if(round)detour(from,this.flying.astronaut)
      }
    }
    cam.target.copy(at)
    cam.eye.copy(from)
    if(automatic){
      at=at.clone()
      const offset=cam.eye.sub(at)
      const el=Math.asin(offset.y/offset.length())
      const hand=this.lens?.work
      const own=1-(hand?.amount??0),grip=hand?.grip??0
      const yaw=grip?angle(this.yaw)*own+hand.yaw*grip:this.yaw
      const pitch=grip?this.pitch*own+hand.pitch*grip:this.pitch
      const a=Math.atan2(offset.x,offset.z)+yaw*(1-f.examine)
      // Zooming in on the Moon closes in on the commander (chase.ts).
      const close=this.zoomed(f)
      const length=dolly(at,this.body,offset.length(),close)
      cam.target.copy(at)
      const p=clamp(el+pitch*(1-f.examine),-1.51,1.51)
      cam.eye.set(Math.sin(a)*Math.cos(p),Math.sin(p),Math.cos(a)*Math.cos(p)).multiplyScalar(length).add(at)
      this.own=this.body?from.distanceTo(this.body):Infinity
      standClear(cam.eye,this.body,close,this.own)
    }
    cam.fov=2*Math.atan(Math.tan(fov*DEG*.5)*Math.max(1,.78/this.aspect))/DEG
    this.clearWater(f)
    if(f.site)keepAbove(cam,f.site)
    cam.build(this.aspect)
  }
  preview(f:Frame,id:number,aspect:number,study=false){
    this.aspect=aspect;this.body=undefined;this.dockingGuard=0;this.approachOrigin=undefined
    f.menu=true
    if(!id){
      showroom(f,aspect)
      if(study){
        f.cam.shift=0
        this.look(f,V(0,79,0),V(-44,43,108),62)
      }
      return
    }
    f.cam.shift=study?0:aspect<1?.49:.354
    if(id===1) {
      // Columbia alone after leaving the S-IVB, over the Gulf of Mexico at 003:20.
      // Earth fills 51° below. The exposure for the sunlit globe holds no stars.
      separationSky(f)
      if(f.light>sunlitStarLimit)f.params[138]=1
      const body=Z(-1.13).multiply(Y(f.clock*.05))
      this.look(f,V(),V(6,17,8),44,study)
      this.csm(f,body);coupler(f,body)
    }else{
      lunarView(f)
      this.look(f,V(0,3,0),V(-7,2,13),44,study)
      eagle(f,M(),true,2,0,true)
      this.terrain(f)
    }
  }
  draw(f:Frame,s:State,aspect:number,elapsed:number,playback=1){
    this.pendingNylon=undefined
    if(s.phase!=='eva')this.thread?.close()
    f.menu=false;this.playback=playback;this.body=undefined
    this.flying=s;this.ride?.set(0,0,0)
    this.aspect=aspect;this.elapsed=elapsed
    // The television picture exists only while the camera is working.
    if(this.mode===3&&!tvAvailable(s))this.mode=0
    if(!this.dockingGuard)this.approachOrigin=undefined
    this.dockingGuard=0
    if(this.windows?.draw(this,f,s,aspect))return
    const entering=s.phase==='hatch'&&!this.mode?this.boarding?.progress(f,s):undefined
    if(inCabin(s,this.mode)){
      cabinView(f,s,this.crew,aspect,this.yaw,this.pitch,this.zoom,this.shake,this.boardingNow(f,s),
        entering!=null&&entering>=throughHatch?()=>this.boarding.place(f.cam,sight(f.cam),entering,aspect):undefined)
      // Geometry behind the glazing follows the very same moving origin
      // and attitude used in the tracking shot. Keep the panel, crew and
      // onboard camera in pressure-vessel coordinates, in metres.
      const out=f.beginOutside()
      const cm=between(s.phase,'hatch','separate')?this.launch(out,s,true):
        between(s.phase,'service','splash')?this.reentry(out,s,true):this.orbit(out,s,true)
      // Exposure for a sunlit disc through the CM window is too
      // short to record the background stars. The soil slot is free here.
      if((s.phase==='outward'||s.phase==='inward')&&!out.params[139])out.params[138]=1
      if(s.time>=ESCAPE)out.draw(between(s.phase,'orient','splash')?'recovered':'command',cm!)
      f.finishOutside(cm!)
      if(entering!=null)this.enter(f,s,entering)
    }
    else if(between(s.phase,'arm','separate'))this.launch(f,s)
    else if(between(s.phase,'service','complete'))this.reentry(f,s)
    else if(between(s.phase,'pdi','rise')){
      if(s.phase==='eva')this.rehearse(f,s)
      this.descent(f,s)
    }
    else this.orbit(f,s)
    if(!inCabin(s,this.mode))this.sunlitSky(f,s)
  }
  private rehearsed?:State
  /** What the lens keeps clear of, and where the helmets are, is known from the picture
   * before. After a jump there is none. So draw this one first where nobody sees it. */
  private rehearse(f:Frame,s:State){
    if(this.rehearsed===s)return
    this.rehearsed=s
    if(this.operator?.follows(s))return
    const {clock,cameraClock}=f
    this.descent(f,s)
    this.note(f,s)
    f.reset();f.clock=clock;f.cameraClock=cameraClock
    this.body=undefined;this.seenMen=undefined
    // Whoever chose a place without that knowledge chooses again.
    this.operator?.reset();this.clearView?.reset();this.levelling?.reset()
    this.lens.front?.reset();this.lens.pair?.reset();this.pairSide?.reset();this.followSuit?.reset()
  }
  private note(f:Frame,s:State){
    const {done,work}=s.astronaut
    this.elbows?.note(f,f.cam.eye,work)
    this.flagRoom?.note(f,done>=job.flag,done>=job.station&&done<job.coreB);this.flagGuard?.note(f,done>=job.flag,done>=job.station&&done<job.coreB)
  }
  // Wall time since the commander climbed in. The flight clock stands still here.
  boardingNow(f:Frame,s:State){
    if(s.phase!=='hatch')return
    if(this.seating?.state!==s||f.clock<this.seating.since)this.seating={state:s,since:f.clock}
    return {waited:f.clock-this.seating.since,crew:this.padCrew}
  }
  // The exposure for sunlit hardware, Earth or Moon is too short to record stars. Armstrong first
  // recognised constellations on the trip at 071:59:20, with the craft clear of the glare (Flight Journal).
  private sunlitSky(f:Frame,s:State){
    // The descent and the climb are over ground in full sunlight.
    if(between(s.phase,'pdi','rise')){if(f.mode===2&&f.sun.y>0)f.params[138]=1;return}
    if((f.mode===1||f.mode===2)&&f.light>sunlitStarLimit)f.params[138]=1
  }
  // Both scenes are lit for their own camera. Change over while the
  // frame is filled by the cabin, which is common to both of them.
  private enter(f:Frame,s:State,progress:number){
    if(progress>=throughHatch){
      if(this.boarding.outside(progress))ownHead(this,f,s)
      return
    }
    const seat=sight(f.cam)
    f.reset()
    this.launch(f,s,false,true)
    this.boarding.place(f.cam,seat,progress,this.aspect,padCabin)
  }
  earth(f:Frame,s:State){earthView(f,s)}
  csm(f:Frame,m:Matrix4,sm=true,separated=90){
    f.draw('command',m)
    hatch(f,m)
    if(sm){
      f.draw('service',m)
      stowedAntenna(f,m,separated)
    }
  }
  launch(f:Frame,s:State,windows=false,arm=s.phase==='arm'){
    const t=s.time,o=s.orbit,e=s.telemetry,cam=f.cam
    const h=Math.max(0,o.r-EARTH.radius)
    if(arm){
      padLight(f,t)
      const walking=Math.abs(s.armSpeed??0)
      const {base:suit,pose:gait,x,y,duck:fraction}=gantryWalk(s.armPosition,walking)
      if(this.livePhysics)this.loose.begin(s,armLevel)
      const walker=WhiteRoomCrew.commander(s.armPosition,suit,gait,this.loose.world)
      f.mode=5;f.shadowAt.set(x-2.3,99,0);f.shadowWidth=17;f.shadowDepth=65
      const yaw=this.yaw+(this.mode===2?Math.PI:0)
      const down=-.119-.28*fraction,dir=V(-1,down,0).applyMatrix4(Z(-this.pitch)).applyMatrix4(Y(yaw))
      if(this.mode===1){
        // Travel backwards through the 1.24 m doorway in front of the
        // crew, then turn into the recess above the starboard worktop.
        const turn=smooth(6.32,4.261,x),steps=smooth(4.55,3.23,x)
        const across=mix(.408,1.176,smooth(6.274,4.905,x))+.224*steps
        const eye=V(mix(x-2.437,4.677-steps*1.143,turn),y+1.419+.201*turn-.372*steps-.145*smooth(.49,1.2,y-armLevel),across)
        this.look(f,V(x+.226*(1-turn),y+.926-.124*fraction,0),eye,52+27*turn-4*steps)
        this.crew[0].render(f,suit,walker)
      }else{
        const director=!this.mode
        this.crew[0].render(f,suit,director&&s.armPosition>pastHim?walker:{...walker,direct:true})
        const head=V(0,.174,.083).applyMatrix4(this.crew[0].skeleton!.helmet)
        const bob=clamp(walking/EARTH_WALK)
        // The eyes ride on the head. Reduce high-frequency motion to
        // account for gaze stabilisation. Keep the camera within the hatch.
        cam.eye.set(mix(x-.129,head.x,.49-.28*bob),mix(y+1.711-.797*fraction,head.y,.42-.25*fraction),head.z*.63)
        cam.target.copy(cam.eye).add(dir)
        let lens=34*DEG
        if(director){
          const shot=armShot(s.armPosition,{x,y,duck:fraction},{eye:cam.eye.clone(),yaw:0,pitch:Math.atan(down),fov:2*lens/DEG})
          cam.eye.copy(shot.eye);lens=shot.fov*DEG/2
          cam.target.set(-Math.cos(shot.pitch),Math.sin(shot.pitch),0)
            .applyMatrix4(Z(-this.pitch)).applyMatrix4(Y(yaw+shot.yaw)).add(cam.eye)
        }
        cam.fov=2*Math.atan(Math.tan(lens)*clamp(this.zoom,...lensRange))/DEG
        cam.near=.022
        cam.build(this.aspect)
      }
      this.padCrew.draw(f,s,walking,this.crew[0],this.crew[2],this.crew[1],this.loose)
      stack(f,M(),t,true);complex(f,M(),t)
      if(x<6.6){
        drawCabin(f,s,padCabin)
        this.padCrew.inside(f,s,padCabin,V(x,y+1.6,0))
      }
      vents(f,M(),-30)
      if(s.phase==='arm')this.boarding?.watch(f,s)
      return
    }
    this.earth(f,s)
    const air=1-smooth(6900,32800,h)
    f.air=air;f.mode=h>20000?1:0
    const azimuth=72.058*DEG
    // Fixed site axes are north, vertical, east. During ascent the flight
    // frame is downrange, vertical, crossrange. AS-506 roll from 90° to
    // 72.058° starts at 13.2 s GET and ends at 31.1 s.
    const roll=(Math.PI/2-azimuth)*smooth(13.2,31.1,t)-Math.PI*smooth(11103.9,11440,t)
    f.skyYaw=.10-Math.atan2(f.sun.x,-f.sun.z)/TAU
    const t1=smooth(SEP1,SEP1+9,t),t2=smooth(SEP2,SEP2+9,t)
    const center=55+t1*18+t2*15.6
    const pitch=e.pitch*DEG
    const base=leanFromTower(t,azimuth).multiply(Z(pitch-Math.PI/2)).multiply(Y(azimuth+roll)).multiply(M(0,-center,0))
    const downrange=(o.theta-ROT*Math.max(t-.3,0))*EARTH.radius
    f.params.set([downrange,center,azimuth,0],120)
    const site=M(-downrange,-h-center,0).multiply(Y(azimuth)).multiply(M(towerDrift(t),0,0))
    // The outside cameras stay above the pad while it is near. The cabin view never leaves the stack.
    if(!windows&&h<padCameraCeiling)f.site=site
    if(windows){
      if(h<770)complex(f,site,t)
      if(s.phase==='hatch')f.draw('whiteRoom',child(site,armPivot,armLevel,0))
      if(h<cloudCeiling)f.cloud={time:t,matrix:site}
      if(t<ESCAPE+discarded.escape.visible)f.draw('escape',boostPose(base,t-ESCAPE))
      return child(base,0,g.commandDatum,0,0,Math.PI*.5)
    }
    const distance=155-56*t1-53*t2
    const target=V(),eye=V(-.28,.178,1).normalize().multiplyScalar(distance)
    let fov=49
    const onboard=this.mode===2
    if(!this.mode){
      const mixA=smooth(3,26,Math.max(0,t)),zoom=smooth(15,49,t)
      const near=V(-40,-h-48,97)
      near.y=Math.max(-88,near.y)
      const track=V(-27,-26,112)
      const far=V(40,46,143)
      eye.copy(near.lerp(track,mixA).lerp(far,zoom)).multiplyScalar(distance/155)
      const reveal=smooth(-4.3,7.8,t)*(1-smooth(117,173,t))
      target.y=-12*(1-mixA)-11*reveal
      eye.multiplyScalar(1+.174*reveal+.163*reveal*(1-smooth(27,55,t)))
      fov=mix(59,51,zoom)
      if(t>590){
        const coast=smooth(590,698,t)
        const injection=smooth(9802,9856,t)
        const opening=V(-.542,.287,.79)
        const dawn=V(.086,.222,.981)
        const orientation=V(-.48,.444,.757).lerp(opening,injection)
          .lerp(dawn,smooth(9940,10147,t))
        const back=4.75*injection
        target.x-=back
        eye.lerp(orientation.normalize().multiplyScalar(distance+4*injection),coast)
        eye.x-=back
        fov=mix(fov,48,coast)
      }
    }else if(this.mode===1){
      eye.set(-.62,.36,.78).normalize().multiplyScalar(distance*.89)
      fov=57
    }else{
      eye.set(0,100,4.04).applyMatrix4(base)
      target.set(0,center,8.13).applyMatrix4(base)
      cam.vertical.set(1,0,0).transformDirection(base)
      fov=74
    }
    if(!onboard&&s.phase==='separate'){
      const q=smooth(10222,GET.csm-55,t)
      const lm=child(base,0,g.landerDatum,0)
      const end=separationView(lm,this.aspect)
      if(this.mode===1){
        const cm=child(base,0,g.commandDatum,0,0,Math.PI*.5)
        end.at.set(0,6.3,0).applyMatrix4(lm)
        end.eye.set(3.3,1.1,5.67).applyMatrix4(cm).sub(end.at)
        end.fov=48
      }
      target.lerp(end.at,q)
      eye.lerp(end.eye.add(end.at),q)
      fov=mix(fov,end.fov,q)
    }
    if(!onboard)eye.applyMatrix4(Y(azimuth*(1-smooth(22,127,t))))
    if(!this.mode&&s.phase==='tli'){
      const view={at:target,eye,fov}
      sunrise(view,f,t,this.aspect)
      fov=view.fov
    }
    if(!onboard)frameLaunch(target,eye,base,t,fov,this.aspect)
    const shake=this.shake?clamp(e.thrust/3e7)*.13:0
    this.look(f,target,eye,fov,!onboard)
    if(shake){
      cam.target.add(V(Math.sin(f.clock*90),Math.sin(f.clock*71),Math.cos(f.clock*86)).multiplyScalar(shake))
      cam.build(this.aspect)
    }
    f.shadowAt.set(0,0,0);f.shadowWidth=171-68*t1-32*t2
    if(h<2700)complex(f,site,t)
    stack(f,base,t)
    if(t>=SEP1&&t<SEP1+discarded.first.visible){
      const d=t-SEP1
      const m=discardPose(base,'first',d)
      f.draw('first',m);engines(f,m,true)
      retroRockets(f,m,'first',d);retroSmoke(f,m,d)
    }
    if(t>=RING&&t<RING+discarded.interstage.visible){
      const d=t-RING
      f.draw('interstage',discardPose(base,'interstage',d))
    }
    if(t>=ESCAPE&&t<ESCAPE+discarded.escape.visible){
      const d=t-ESCAPE
      f.draw('escape',boostPose(base,d))
    }
    if(t>=SEP2&&t<SEP2+discarded.second.visible){
      const d=t-SEP2
      const m=discardPose(base,'second',d)
      f.draw('second',m);engines(f,m,false)
      retroRockets(f,m,'second',d)
    }
    if(t<1)vents(f,site,t)
    if(h<cloudCeiling)f.cloud={time:t,matrix:site}
    f.exposure*=flameExposure(t)
    if(t<SEP1){
      machCollar(f,base,t,e.mach,h)
      baseGlow(f,base,launchAir(h).p,clamp(e.thrust/3e7))
    }
    if(t>=-6.4)stageVfx(f,base,t,launchAir(h).p)
    if(h<padCameraCeiling)trenchLight(f,site,t)
    if(h<padCameraCeiling)f.late=deckSpray(f,site,t)+iceShower(f,site,t)+flameGlow(f)
  }
  terrain(f:Frame,x=0,z=0){
    f.draw('terrain',M())
    for(const {r,look,cast,matrix} of rockBatches(x,z))f.draw(look,matrix,r.shade,0,cast)
  }
  private intermediate?:Frame
  /** A display hitch must not skip the instant a hand closes or releases.
   * Run the same equipment pass on intervening mission steps without
   * uploading cloth, rendering a new view or advancing the Director. */
  advanceSurface(s:State,frame:Frame){
    if(!this.livePhysics||s.phase!=='eva')return
    const f=this.intermediate??=new Frame(frame.meshes)
    f.reset()
    f.clock=s.age
    this.fieldStep(f,s,lead(s),true,undefined,true)
  }
  private fieldStep(f:Frame,s:State,actor:ReturnType<typeof lead>|undefined,live:boolean,craft?:ReturnType<typeof M>,unseen=false){
    if(live&&actor&&this.equipment.needsStart(s)){
      let probe:Frame|undefined
      for(const earlier of approach(s)){
        probe??=new Frame(f.meshes)
        probe.reset()
        probe.clock=earlier.age
        this.equipmentStep(probe,earlier,lead(earlier),true)
      }
      if(probe){
        this.equipment.resume(s)
        this.loose.resume(s)
      }
    }
    return this.equipmentStep(f,s,actor,live,craft,unseen)
  }
  private equipmentStep(f:Frame,s:State,actor:ReturnType<typeof lead>|undefined,live:boolean,craft?:ReturnType<typeof M>,unseen=false){
    if(live){
      this.loose.begin(s,undefined,unseen)
      beginWork(s,this.equipment,this.hands,actor,this.crew.map(c=>c.skeleton))
    }
    const field=equipment(s,f,actor,undefined,this.bag?.shape,this.pouch?.shape,this.bulkBag?.shape,craft,!!(actor&&live))
    // Finish the pilot's hand and body poses before locating either eye.
    seismicStation(s,f,field.buddy)
    // Resolve weight and contact before either the Director or the
    // television feed reads the instruments' actual position.
    const prepared=live?poseSurface(f,this.crew,actor,field.buddy??field.inside):undefined
    if(prepared){
      const rigs=[prepared.first?.skeleton,field.buddy?prepared.second?.skeleton:undefined]
      surfaceWork(this,s,f,field,actor,rigs,this.loose.contact,this.pouch?.shape)
      // The prepared skeletons also drive the boots. Resolve joints
      // before a camera, a close-up or the TV reads this same frame.
      this.loose.end(rigs.flatMap(k=>k?k.limbs.map(l=>l.sole):[undefined,undefined]))
    }
    return {field,prepared}
  }
  descent(f:Frame,s:State){
    const d=s.descent,a=s.astronaut,ascent=s.phase==='rise'
    const h=ascent?s.orbit.r-MOON.radius:Math.max(0,d.h)
    const onFloor=between(s.phase,'landed','return')
    const site=sitePosition(s)
    // Move the lunar tangent frame onto the survey site before changing
    // meshes. At high gate the cabin is still 9 km east of the landing
    // area, enough to move the horizon several pixels in one frame.
    const pivot=smooth(3740,2320,h)*smooth(16200,9700,Math.hypot(site.x,site.z))
    const local=pivot===1
    lunarView(f,s,local,pivot)
    const {x,z,heading}=siteTurn(s,site,pivot)
    const y=h*pivot+(site.y-h)*pivot*pivot
    // Early saves fitted a vertical start. Keep those trajectories intact,
    // including the interpolated camera tilt, until their next liftoff.
    const lifting=ascent&&s.age<leveling.end&&s.burn?.pad?s.burn:null
    const tilt=s.phase==='pdi'?89.679695:ascent?(s.age>0&&!lifting?s.telemetry.pitch-90:0):d.tilt
    // The ascent cabin starts at the exact tilt of the landing gear.
    // As the APS lifts it clear, settle onto the flight director attitude.
    const settling=s.phase==='landed'&&this.elapsed<1.5
    const bed=settling||ascent&&!lifting&&s.age<6?footprint(d.x,d.z):undefined
    // At first contact the highest shoe carries the stack. Let the
    // cabin roll onto all four feet as the crushable struts take load.
    const depth=settling&&bed?Math.max(0,(d.impact?.firstY??bed.highest)-y):0
    const sink=Math.max(0,-s.stats.landingV)
    const pivotDrop=Math.max(0,depth-(d.impact?.drop??0))
    const duration=(Math.sqrt(sink*sink+2*MOON_G*pivotDrop)-sink)/MOON_G+(d.impact?.seconds??.14)
    const compression=settling?smooth(0,duration,this.elapsed):1
    const level=settling?compression:bed?1-smooth(.15,6,s.age):0
    const bank=ascent?0:d.roll*DEG
    const craft=onFloor&&!settling?surfaceFrame(x,y,z):M(x,y+depth*(1-compression),z)
      .multiply(Z(mix(-x/MOON.radius,Math.atan(bed?.dx??0),level)))
      .multiply(X(mix(z/MOON.radius,-Math.atan(bed?.dz??0),level)))
      // Pitch and bank act about the cabin's own axes. Its heading in the
      // turning tangent frame is zero once it stands on the surface.
      .multiply(Y(heading))
      .multiply(Z(lifting?(burnPitch(lifting,s.age)-90)*DEG:tilt*DEG*(settling?1-compression:1)))
      .multiply(X(lifting?burnBank(lifting,s.age)*DEG:bank*(1-level))).multiply(Y(descentYaw(s.time-GET.pdi)))
    if(local){
      this.terrain(f,x,z)
      if(s.phase==='final'||onFloor||ascent)f.scour=bedView(s,this.elapsed)
    }
    f.shadowAt.set(x,y+3,z)
    this.ride?.set(x,y,z)
    if(ascent&&local)lowerStage(f,surfaceFrame(d.x,d.floor,d.z),2,0,true,d.impact)
    if(ascent&&local)liftoffDebris(f,surfaceFrame(d.x,d.floor,d.z),s.time-GET.liftoff)
    const mode=s.phase==='eva'?this.fieldView:this.mode
    const interior=inEagle(s,mode)
    if(!interior){
      const support=settling&&d.impact?{sink:d.impact.sink,settled:compression}:d.impact
      eagle(f,craft,!ascent,2,h,onFloor,s.phase==='eva'&&ingressHatch(s),false,support)
    }
    else {
      f.draw('upper',craft)
      if(!ascent){
        f.draw('descent',craft,1,0,true,0,true)
        f.draw('mesaCase',craft,1,0,true,0,true)
      }
    }
    let at=V(0,3.45,0).applyMatrix4(craft)
    let eye=at.clone().add(V(11,4.11,13))
    const eva=s.phase==='eva'
    this.lens.active=false
    this.lens.work.track(s,mode)
    let lens=58
    if(local&&(onFloor||ascent||h<42))f.tracks={marks:a.prints,x:d.x,z:d.z,
      detail:eva?{x:d.x+footSite-.05,z:d.z+footWidth}:undefined}
    const actor=eva?lead(s):undefined
    if(h<240&&!this.bag){
      const shape=new SampleBag()
      this.bag={shape,mesh:grid(this.device,shape,51,(_,j)=>j===1||j===17?0xc8c3b7:0xe8e4dd)}
    }
    if(h<240&&!this.bulkBag){
      const shape=new SampleBag()
      this.bulkBag={shape,mesh:grid(this.device,shape,51,(_,j)=>j===1||j===17?0xc8c3b7:0xe8e4dd)}
    }
    if(actor&&!this.pouch){
      const shape=new Pouch()
      this.pouch={shape,mesh:grid(this.device,shape,51,(_,j)=>j===0?0xaf9a84:0xe6e3d4)}
    }
    if(!inMacro(s))this.lens.reset()
    f.inspectionLamp=this.lens.light
    const live=this.livePhysics&&h<240&&(onFloor||ascent)
    const {field,prepared}=h<240&&(onFloor||ascent)?this.fieldStep(f,s,actor,live,ascent?undefined:craft):{}
    // Once the pole has taken its load, the cloth and both pressure
    // suits are independent until the final collision projection.
    let nylon:Promise<void>|undefined
    if(local&&field&&live&&this.staffWork?.flag){
      const {clock,pivot,hinge,span}=field.flag
      if(clock<=flagStart+flagDuration)this.thread?.warm()
      else this.thread?.close()
      this.nylon??=new LunarFlag()
      nylon=this.nylon.carried(clock,pivot,hinge,span,s.age,this.thread?.run)
    }else this.thread?.close()
    const helmet=eva&&helmetView(mode)
    const pilot=pilotView(mode)&&field?.buddy
    if(a.work===job.bulk&&!a.staging&&field?.bulk&&f.tracks){
      // Reuse the core renderer’s small detail patch for the active
      // blade. Suppress remeshing during accelerated overhead traverses.
      const {site,local,sweep}=field.bulk
      const detailed=this.playback<1.5&&local>2.22&&local<11.16
      const x=d.x+site.x,z=d.z+site.z
      if(detailed)f.params[123]=meanDepth(site.n)
      f.tracks.detail=detailed?{x,z,cut:{x,z,yaw:site.heading,progress:-sweep}}:undefined
    }
    if(actor){
      if(s!==this.filmed){
        // A seek lands on the shot itself, with no move left over.
        this.filmed=s;this.seenMen=undefined
        this.clearView?.reset();this.levelling?.reset();this.elbows?.reset();this.bodyRoom?.reset();this.flagRoom?.reset();this.flagGuard?.reset()
        this.lens.front?.reset();this.lens.pair?.reset()
      }
      const center=V().setFromMatrixPosition(actor.frame)
      at=center.clone().add(V(0,1.03-.49*a.h,0))
      // What may stand between the lens and a man.
      const solids=():Solids=>({eagle:craft,flag:field&&a.done>=job.flag?this.sheet(field.flag.pivot):undefined,pallets:pallets(f)})
      let now:Solids|undefined,toEagle:Matrix4,toPallets:Matrix4[]|undefined
      const covers=(from:Vector3,to:Vector3)=>{
        if(!now){now=solids();toEagle=now.eagle.clone().invert();toPallets=now.pallets?.map(m=>m.clone().invert())}
        return blocked(from,to,now.flag,toEagle,toPallets)
      }
      // The walking shot follows the commander. The pilot may be in front of him.
      const pilotAt=field?.buddy&&V().setFromMatrixPosition(field.buddy.frame)
      const pilotChest=pilotAt&&pilotAt.distanceTo(center)<withHim?pilotAt.clone().add(V(0,chestUp,0)):undefined
      if(this.chase)this.chase.front.covers=(from,to)=>!!pilotAt&&inLine(from,to,pilotAt)||covers(from,to)||!!pilotChest&&covers(from,pilotChest)
      if(this.lens.front)this.lens.front.covers=covers
      // From a rear quarter, swinging in behind him as he walks (chase.ts).
      eye=at.clone().add(V(walkOffset.x,walkOffset.y,walkOffset.z).applyMatrix4(Y(this.chase?.follow(s,f.clock,center)??landingYaw)))
      if(!mode&&a.ladder>=1)this.body=center.clone().add(V(0,1.03-.49*a.h,0))
      // The over-shoulder shot returns to the walking view as the flag
      // photographer turns. Release the hand offset before that move.
      const leavingFlag=a.work===job.flag&&a.mobility&&a.workAt>=pictureEnd
      const task=a.work>0&&a.work<=job.reflector&&!leavingFlag
      const focus=task?smooth(0,.713,a.workAt)*(1-smooth(-.823,0,a.workAt-tasks[a.work-1].seconds)):0
      if(task&&mode===0){
        const reach=a.work===job.flag?.51:.32
        const close=.246*focus
        at.addScaledVector(V(Math.sin(a.heading)*reach,a.work===job.flag?.19:-.143,Math.cos(a.heading)*reach),focus)
        eye.lerp(at,close);eye.y+=.484*focus
      }
      let pair:ReturnType<PairSide['shot']>|undefined
      if(mode===view.together){
        if(field?.buddy&&(this.views?.group!=='solo'||this.mode===view.director)){
          const shot=this.pairSide.shot(actor,field.buddy,this.aspect,s.descent,f.clock)
          at=shot.at;eye=shot.eye;lens=shot.fov;pair=shot
        }else eye=at.clone().add(V(0,16,2))
      }
      if(followsOne(mode)){
        const shot=this.followSuit.shot(pilot||actor,s,f.clock,!!pilot)
        at=shot.at;eye=shot.eye;lens=shot.fov;this.body=at.clone()
      }
      if(helmet){
        const wearer=pilot||actor
        // Turn the helmet with the suit while preserving the player’s
        // independent look offset. A sidestep leaves both bearings alone.
        const heading=bearing(wearer)
        if(this.visorHeading==null)this.yaw=angle(heading-Math.PI)
        else this.yaw=angle(this.yaw+angle(heading-this.visorHeading))
        this.visorHeading=heading
        eye=eyes(wearer,f.clock)
        const {down,turn}=gaze(s,wearer,eye,!!pilot)
        // The hatch is below eye level inside the cabin. Follow the
        // pilot's glove as it draws the door in, keeping head turns live.
        const inboard=pilot?Number(!!pilot.pose.crawl):a.work===job.board?smooth(.743,.935,(a.workAt-secondPorch)/crawlTime):
          a.ladder<1?1-smooth(.071,.337,a.exitTime/crawlTime):0
        if(wearer.pose.crawl){
          const electric=Number(s.power.batteryBus>22)
          f.params.set([electric,Number(s.power.cabinLight)*electric,0,2],124)
          f.draw('lunarPanels',child(craft,0,5.318,.922,0,Math.PI),1,0,false)
        }
        const aim=this.helmetAim.follow(f.clock,heading+turn-.396*inboard,down+.623*inboard)
        const pitch=clamp(this.pitch-aim.down,-1.511,1.43)
        at=eye.clone().add(V(0,0,-1).applyMatrix4(X(pitch)).applyMatrix4(Y(this.yaw+aim.yaw-heading)))
        f.cam.near=.028
      }
      // Meter on the suited subject. The launch ladder is on the west
      // strut, inside the lander's long shadow at the first moonwalk.
      const subject=pilot?V().setFromMatrixPosition(pilot.frame):center
      const sx=subject.x-d.x,sz=subject.z-d.z
      const shade=(1-smooth(1.35,3.51,Math.abs(sz)))*(1-smooth(7,17,sx))*smooth(0,2.3,sx)
      f.exposure=1.14+1.53*shade
      if(pilot&&(settingUp(a)||takingWind(a)||deployingTv(a))){
        // The table sits in shade even with the suit sunlit. Let
        // the eye adapt as the pilot approaches the recessed bay.
        const bench=1-smooth(1.08,3.1,Math.hypot(sx-cdrStation.x,sz-cdrStation.z))
        f.exposure=mix(f.exposure,helmet?2.92:2.36,bench)
      }
      f.shadowAt.copy(mode===view.together?at:subject)
      f.shadowWidth=28
      if(pair&&pair.gap+2*shadowRoom>f.shadowWidth){
        // The man in front keeps his shadow however far off the other is.
        f.shadowWidth=Math.min(widestShadow,pair.gap+2*shadowRoom)
        f.shadowAt.copy(pair.front).lerp(at,Math.min(1,(f.shadowWidth-2*shadowRoom)/pair.gap))
      }
      if(!mode||inMacro(s)&&this.views?.group==='solo'){
        const shot:Tracking={at,eye,fov:lens}
        if(!mode){
          stepCamera(f,s,shot,this.aspect,center)
          if(a.ladder<1)bayView(shot,craft,a.exitTime,this.aspect)
        }
        if(field)fieldCamera(f,s,shot,this.aspect,actor,field,this.lens,mode!==0,this.playback)
        if(!mode&&onTrueClock(a))this.shots.apply(f,s,shot,this.aspect,actor,field?.buddy,!this.operator?.follows(s))
        if(!mode&&field)boardingCamera(f,s,shot,this.aspect,actor,field.buddy,field.station.activeBox,field.station.film?.back)
        // The walking shot has no share of the picture: move it within reach.
        if(!mode&&a.ladder>=1&&shot.full!==undefined)this.chase?.within(shot.full,d)
        // The plaque is read over the commander's shoulder, from above.
        if(!mode&&a.ladder>=1&&!unveiling(a)){
          eyeLevel(shot,this.men(center,field?.buddy,f.clock),afterFirstPrint(s),this.clearView,solids,f.clock,this.levelling)
        }
        lens=shot.fov
      }
    }
    if(actor&&!helmet){
      // Start on the parked Eagle before following the boots down.
      // Pull back to the same shot as the last crew member boards.
      const park=a.work===job.board?smooth(boardTime-3.61,boardTime-.04,a.workAt):1-smooth(0,3.64,a.exitTime)
      if(park>0){
        const shot={at,eye,fov:lens}
        const aim=V(0,3.45,0).applyMatrix4(craft)
        composeView(shot,aim,mode===1?V(0,16,2):V(11,4.11,13),47,park)
        lens=shot.fov
        f.shadowAt.lerp(V(x,y+3,z),park)
        f.shadowWidth=mix(f.shadowWidth,42,park)
        f.exposure=mix(f.exposure,1,park)
      }
    }
    if(s.phase==='final'&&!mode)approachView({at,eye,fov:47},craft,h,this.aspect)
    if(mode===1&&!actor)eye=at.clone().add(V(0,16,2))
    if(ascent&&!interior){
      const settle=ease(211,12,s.target-s.time)
      const shot={at,eye,fov:47}
      const aim=V(0,4.7,0).applyMatrix4(craft)
      if(!mode)ascentEarth(shot,f,s,this.aspect,aim)
      else composeView(shot,aim,V(0,16,2),47,settle)
      lens=shot.fov
    }
    const departure=!mode&&(ascent||s.phase==='return')
    if(departure){
      const view={at,eye,fov:ascent?lens:47}
      siteEarth(view,f,s,this.aspect,V(x,y,z))
      lens=view.fov
    }
    // Go round Eagle on purpose. The same rule below still holds for the player's turn.
    if(eva&&!helmet&&(!mode||followsOne(mode))&&a.ladder>=1)clearEagle(eye,at,d,1-this.lens.work.amount)
    if(interior)lmView(f,s,craft,this.crew,this.aspect,this.yaw,this.pitch,this.zoom,this.shake,this.windows?.resting(s))
    else this.look(f,at,eye,eva?helmet?mix(79*clamp(this.zoom,...lensRange),lens,f.examine):lens:departure?lens:47,!helmet&&mode!==2)
    if((s.phase==='final'||s.phase==='landed'||departure&&h<36)&&!interior){
      const eye=f.cam.eye
      const bottom=ground(eye.x,eye.z)+.147
      if(eye.y<bottom){eye.y=bottom;f.cam.build(this.aspect)}
    }
    if(eva&&!helmet){
      if((!mode||followsOne(mode))&&a.ladder>=1)clearEagle(f.cam.eye,f.cam.target,d,1-this.lens.work.amount)
      // Clearing Eagle draws the lens in. Not into the suit (chase.ts).
      standClear(f.cam.eye,this.body,this.zoomed(f),this.own)
      f.cam.eye.y=Math.max(f.cam.eye.y,ground(f.cam.eye.x,f.cam.eye.z)+mix(.17,.006,f.examine))
      f.cam.build(this.aspect)
    }
    if(mode===3){
      // The broadcast picture, a view the player chose: the camera's own
      // place, aim and lens. The renderer gives it the slow-scan look.
      const tv=televisionView(s,this.aspect)
      // Rendered the way the camera stands, upside down in the bay; the
      // stations turned that picture over until it came out (tvTurned).
      f.cam.eye.copy(tv.eye);f.cam.target.copy(tv.target);f.cam.fov=tv.fov;f.cam.vertical.copy(tv.up)
      f.cam.build(this.aspect)
      this.subject.copy(tv.target)
      f.television=1;f.televisionInverted=tvTurned(s.time)
    }
    if(eva&&this.moonMove){
      this.moonMove.update(f.cam,s,f.cameraClock??f.clock)
      f.television*=this.moonMove.progress
    }
    if(f.mode===3&&!interior){
      // Fades in below 240 m, where the flight's own exposure hands over.
      // The television camera set its own gain, which its picture has already.
      const facing=this.sunward.follow(f.clock,facingSun(f.cam.eye,f.cam.target,f.sun))
      f.exposure=opened(f.exposure,facing*(1-smooth(60,240,h))*(1-f.television))
      f.metered=eva&&!f.television
    }
    if(h<240){
      if(!interior)television(f,s,ascent?undefined:craft)
      if(field){
        let direct=helmet?Number(!!pilot):-1
        if(actor&&this.moonMove?.progress<1){
          // The camera is still outside for most of the move. Hide the
          // shell only as the eye actually passes inside the wearer.
          const within=(person:typeof actor)=>eyes(person,f.clock).distanceTo(f.cam.eye)<.39
          direct=within(actor)?0:field.buddy&&within(field.buddy)?1:-1
        }
        surfaceMission(f,s,this.crew,actor,direct,field.buddy??field.inside,prepared)
      }
      if(local&&field){
        const {clock,pivot,hinge,span,extension}=field.flag
        const {bed,elapsed}=field.flag.carrier
        if(!this.liner){
          const shape=new FlagLiner()
          this.liner={shape,mesh:grid(this.device,shape,1,(i,j)=>i===4?0xe3ded1:i===0||i===8||!j?0xbb813d:0xbabebf)}
        }
        const release=live?this.staffWork?.kit:undefined
        const linerTime=release&&!release.peeled?release.stripTime:elapsed
        const loop=this.liner.shape.update(linerTime,bed,release?.handle)
        const first=actor?this.crew[0].skeleton:undefined
        const second=field.buddy?this.crew[1].skeleton:undefined
        const blanket=elapsed>7.53?this.wrapContact.fit(this.liner.shape,bed,f.clock,first,second):this.liner.shape
        f.cloth(this.liner.mesh,bed,blanket,1,0,true,'flagLiner')
        f.draw('flagStrip',bed.clone().multiply(loop))
        this.nylon??=new LunarFlag()
        const cloth=this.nylon
        this.flag??=grid(this.device,cloth,10)
        if(!live||!this.staffWork?.flag)cloth.deploy(clock,hinge,span,extension)
        const fitted=()=>elapsed>11?this.bannerContact.fit(cloth,pivot,f.clock,first,second):cloth
        const offset=f.texels*3
        f.cloth(this.flag,pivot,nylon?cloth:fitted(),1,0,true,'flag')
        if(nylon)this.pendingNylon=nylon.then(()=>{f.fabrics.set(fitted().p,offset)})
      }
      const kit=field??(!interior?storedPayload(s,f,craft,this.bag?.shape,this.bulkBag?.shape):undefined)
      if(kit){
        if(!this.collector){
          const shape=new Collector()
          // Only the wind collector carries SUN, SHADE and the test patches.
          this.collector={shape,mesh:grid(this.device,shape,98,(_,j)=>j===0||j===shape.h-1?0x939396:0xdad9d3,collectorSlot)}
        }
        const {reel,sheet}=kit.wind
        this.collector.shape.unroll(sheet,kit.wind.bow)
        f.cloth(this.collector.mesh,reel,this.collector.shape,1,0,true,'windFoil')
      }
      if(kit?.bulk&&this.bulkBag)f.cloth(this.bulkBag.mesh,kit.bulk.rim,this.bulkBag.shape)
      if(kit&&this.bag)f.cloth(this.bag.mesh,kit.sample.rim,this.bag.shape)
      if(actor&&field&&this.pouch)f.cloth(this.pouch.mesh,field.early.pouch,this.pouch.shape,1,0,true,'pocket')
      if(eva)dust(f,s)
      this.trail.draw(f,s,craft,this.elapsed)
    }
    f.fieldLight=local&&onFloor&&!f.erosion
    if(local)filmSurroundings(f,ascent?surfaceFrame(d.x,d.floor,d.z):craft,ground(x,z),!ascent,[actor?.frame,field?.buddy?.frame])
    if(eva){
      // Follow the moving lens through a handover. Looking at the
      // horizon must still keep the nearest ground in the fine map.
      const a=f.cam.eye,b=f.cam.target
      f.shadowAt.copy(a).lerp(b,Math.min(1,4.8/Math.max(.01,Math.hypot(a.x-b.x,a.z-b.z))))
      const floor=ground(f.shadowAt.x,f.shadowAt.z)
      f.shadowAt.y=clamp(f.shadowAt.y,floor,floor+2.55)
    }
    descentJets(f,s,craft,this.playback)
    if(s.telemetry.thrust>0)jet(f,V(0,ascent?2.545:.383,0).applyMatrix4(craft),V(0,-1,0).transformDirection(craft),ascent?.478:.764,ascent?6.1:8.4,4,ascent?1:d.throttle,1,1)
  }
  orbit(f:Frame,s:State,windows=false){
    const p=s.phase,d=s.docking
    if(isMoon(p))lunarView(f,s,false)
    else if((p==='inward'||p==='outward')&&s.path)transferView(f,s)
    else this.earth(f,s)
    const {cm,lm,root,gap,pull,compression}=ships(s)
    const dock=isDock(p),lmOnly=between(p,'doi','rendezvous'),cmOnly=between(p,'tei','inward')
    const third=p==='transpose'||p==='extract'||p==='outward'&&pull<260
    const lower=!between(p,'rise','tei')
    const rv=p==='rendezvous'&&s.encounter
    const range=rv?V().setFromMatrixPosition(cm).length():0
    const visibleCM=rv&&range<8100
    const releasing=p==='tei'
    if(windows){
      f.shadowWidth=19;f.shadowDepth=45
      f.shadowAt.set(0,1,0).applyMatrix4(cm)
      if(!cmOnly||releasing&&s.time<=GET.finalSep){
        eagle(f,lm,lower,p==='undock'&&s.gear?s.age:0,Infinity,false,false,releasing)
        if(releasing)f.draw('releaseRing',discardedRing(lm))
      }
      if(third)booster(f,lm,p==='transpose'?s.age:999,pull)
      if(third)separationDebris(f,child(lm,0,-g.landerDatum-pull,0),s.time-GET.csm)
      // The probe shows at the foot of the window as the ships close.
      if(dock)coupler(f,cm,compression)
      orbitalJets(f,s,cm,lm,this.playback)
      return cm
    }
    const releaseView=releasing?1-ease(16,52,s.age):0
    const toMoon=p==='outward'?ease(GET.loi-5800,GET.loi-170,s.time):0
    const toEarth=p==='inward'?ease(GET.sm-6700,GET.sm-212,s.time):0
    const lunar=isMoon(p)
    let at=V(0,0,-2-gap*.5).applyMatrix4(root)
    if(lmOnly)at.set(0,lower?3.4:4.7,0).applyMatrix4(lm)
    if(cmOnly)at.set(0,-2,0).applyMatrix4(cm)
    let eye=V(-12,10,21).normalize().multiplyScalar(25)
    if(lunar)eye.set(9,4.7,27.5)
    if(p==='capture'||p==='loi'||p==='orbit'){
      const window=ease(GET.loi-1,GET.loi+300,s.time)*(1-ease(GET.loi+370,GET.loi+500,s.time))
      const coast=p==='orbit'&&s.leg!==1?ease(GET.loi+369,GET.loi+660,s.time)*
        (1-ease(GET.loi2-1110,GET.loi2-424,s.time))+ease(GET.loi2+22,GET.loi2+270,s.time):0
      // Look across the nozzle against space during powered flight.
      // Dip back toward the surface when the engine is quiet.
      eye.set(9+window*4,5+window*.79,28.6).lerp(V(11,14,22),coast)
      at.addScaledVector(V(0,1,0).transformDirection(cm),-1.35*(1-coast))
    }
    if(dock||p==='extract'||p==='outward'){
      const withdraw=ease(7,122,s.age)
      const showStage=third?(p==='outward'?1-withdraw:1):0
      const near=Math.max(0,gap)
      const center=p==='outward'?ease(0,22,s.age)*(1-withdraw):0
      at.addScaledVector(V(0,0,-1).transformDirection(root),7.6*showStage+2.7*center)
      const radius=(25+near*.86+showStage*(16+center*5))*Math.max(1,1.2/Math.max(.78,this.aspect))
      const start=V(-.148,.815,.574).normalize()
      const final=V(.22,.926,.326).normalize()
      if(p==='transpose')start.lerp(final,ease(2,124,s.age))
      else start.copy(final)
      if(lunar)start.set(-.407,.524,-.738)
      if(p==='outward')start.lerp(V(-.24,.635,.73),withdraw)
      eye.copy(start).normalize().multiplyScalar(radius)
    }
    if(p==='undock'){
      const open=ease(0,23,s.age)
      eye.set(8-open*7,7+open*4,-17-gap*1.18)
    }
    if(lmOnly){
      const leadIn=ease(GET.pdi-670,GET.pdi-16,s.time)
      eye.set(-7,5.46,19.1).lerp(V(11,4.11,13),leadIn)
      if(p==='low'||p==='doi')at.set(0,3.45,0).applyMatrix4(lm)
    }
    if(cmOnly)eye.set(-9,7,15)
    if(rv||p==='dock'||p==='link'||releasing){
      // Fit the two moving centres with room for the engine bell,
      // steerable antenna and docking sight. Maintain the same camera at
      // the transition from guidance to manual docking and hard capture.
      const command=V(0,-2.1,0).applyMatrix4(cm)
      const lander=V(0,4.7,0).applyMatrix4(lm)
      const separation=command.distanceTo(lander)
      const show=1-ease(80,270,separation)
      const leave=releasing?1-releaseView:0
      const close=clamp((separation-6)/19)
      // Stay to the side of the tunnel on the way back out as well.
      // Moving over the command module base would mask the connection.
      const facing=V(.376,.574,-.733).normalize()
      const padding=Math.max(1,1.02/Math.max(.78,this.aspect))
      const distance=(20.7+separation*1.18-4*close)*padding
      const start=eye.set(-8.3,5.8,-13).length()
      // Open at a constant apparent scale rather than a constant number
      // of metres per frame. Pan in proportion to the space just made
      // in the image, keeping Eagle visible until both ships fit.
      const scale=Math.exp(show*Math.log(distance/start))
      const follow=(scale-1)/(distance/start-1)
      at.copy(lander).lerp(command,(.697-.101*close)*follow).lerp(command,leave)
      eye.lerp(facing.multiplyScalar(distance),follow).lerp(V(-11,6.2,-14),leave)
    }
    if(p==='depart'||p==='inward'||releasing){
      const slew=releasing?ease(GET.tei-920,GET.tei-72,s.time):1
      if(!releasing)eye.set(9,5.3,-19)
      else eye.lerp(V(9,5.3,-19),slew)
      at.lerp(V(0,-3.3,0).applyMatrix4(cm),slew)
    }
    let lens=lmOnly?47:48
    if(rv)lens+=ease(GET.station,GET.station+350,s.time)
    let span=Math.max(29,third?54+gap:rv?Math.min(160,eye.length()*1.12):29+gap*(releasing?releaseView:1))
    if(dock&&d.contactAge>=0||p==='link'&&!s.running&&s.age<.1)this.hardDockAt=f.clock
    if(!this.mode&&(rv||p==='dock'||p==='link'||releasing)){
      const view={at,eye:eye.add(at),fov:lens}
      returnEarth(view,f,s,this.aspect,V(0,4.7,0).applyMatrix4(lm),V(0,-2.1,0).applyMatrix4(cm))
      eye.sub(at);lens=view.fov
    }
    if(!this.mode&&(dock||p==='extract'||p==='link'||p==='outward'||releasing)){
      const shot=dockingCamera(s,cm,lm,this.aspect,{at,eye,fov:lens,shadow:span},f.clock-this.hardDockAt)
      at=shot.at;eye=shot.eye;lens=shot.fov;span=shot.shadow
      this.dockingGuard=shot.guard??0
      // The command module shades both collars. Expose for the
      // shadow as it fills the lens without altering either light.
      if(lunar)f.exposure*=1+this.dockingGuard*(.45+2.47*ease(5.2,.32,gap))
    }
    // Build all orbital shots as an offset from the target. Interpolate
    // the bearing and elevation, so an azimuth change never crosses the
    // vehicle or dives through it while switching reference origins.
    const move=(target:Vector3,offset:Vector3,fov:number,q:number)=>{
      if(q<=0)return
      const shot={at,eye:eye.add(at),fov:lens}
      composeView(shot,target,offset,fov,q)
      lens=shot.fov;eye.sub(at)
    }
    const approach=p==='orbit'&&s.leg===2?ease(GET.undock-2950,GET.undock-110,s.time):0
    const leave=p==='undock'&&s.leg===1?ease(splitAt-666,splitAt+36,s.time):0
    if(approach||leave){
      if(approach)move(at.clone(),V(8,7,-17),48,approach)
      if(leave)move(V(0,3.45,0).applyMatrix4(lm),V(-7,5.46,19.1),47,leave)
    }
    if(this.mode===1){
      const orbitOffset=V(-7,19,-12)
      if(rv){
        // Track the cabin at the head of the sight line until the camera
        // reaches Columbia. A midpoint between the two vehicles would
        // leave both outside the image during the turn on narrow screens.
        at.set(0,4.7,0).applyMatrix4(lm)
        const axis=V().setFromMatrixPosition(cm).sub(at).normalize()
        const side=V().crossVectors(axis,V(0,0,1)).normalize()
        eye=V(0,16,2)
        move(at.clone(),axis.multiplyScalar(-12).addScaledVector(side,1.75).add(V(0,0,1.7)),47,ease(0,2020,s.age))
      }else if(p==='undock'){
        at.set(0,3.45,0).applyMatrix4(lm)
        eye.set(-8,8.7,11)
        lens=mix(48,47,leave)
      }else eye=orbitOffset.clone()
      if(approach||p==='doi'||p==='low'){
        move(V(0,3.45,0).applyMatrix4(lm),V(-8,8.7,11),p==='doi'||p==='low'?47:48,approach||1)
        if(p==='low')move(at.clone(),V(0,16,2),47,ease(GET.pdi-640,GET.pdi-22,s.time))
      }
      // Keep the port sight from the final formation roll through
      // latching and release. Hand tracking back to the CSM as it clears.
      const port=rv&&s.leg===5?ease(GET.station+44,s.target-23,s.time):
        p==='outward'?1-ease(2,49,s.age):releasing?releaseView:dock||p==='extract'||p==='link'?1:0
      if(port){
        const aim=V(0,6.3,0).applyMatrix4(lm)
        const settle=(p==='dock'||p==='link'||releasing)?ease(18,6.5,gap):0
        if(settle)aim.lerp(V(0,g.commandRing,0).applyMatrix4(cm),.5*settle)
        const ride=V(3.3,1.1,5.67).applyMatrix4(cm).sub(aim)
        ride.multiplyScalar(mix(1,Math.max(1,1.14/Math.max(.78,this.aspect)),settle))
        move(aim,ride,48,port)
      }
    }
    if(toMoon)move(V(0,0,-.65).applyMatrix4(root),this.mode===1?V(-7,19,-12):V(9,5,28.6),48,toMoon)
    if(!this.mode&&(p==='outward'||p==='orbit'||p==='undock'||p==='low'||this.riseView)){
      const view={at,eye:eye.add(at),fov:lens}
      if(p==='outward')arrivalEarth(view,f,s,this.aspect)
      else lunarEarth(view,f,s,this.aspect,this.riseView)
      if(p==='low')sunrise(view,f,s.time,this.aspect,true)
      eye.sub(at);lens=view.fov
    }
    if(toEarth){
      const view=serviceView(cm,this.mode,this.aspect)
      move(view.at,view.eye.sub(view.at),view.fov,toEarth)
    }
    eye.add(at)
    if(inEagle(s,this.mode)){
      if(visibleCM){
        this.csm(f,cm)
        coupler(f,cm)
      }
      f.draw('upper',lm)
      lmView(f,s,lm,this.crew,this.aspect,this.yaw,this.pitch,this.zoom,this.shake)
      return
    }
    if(this.mode===1&&(p==='dock'||p==='link'||releasing)){
      this.dockingGuard=p==='dock'?smooth(14,6,gap):releasing?releaseView:1
      f.exposure*=1+this.dockingGuard*.55
    }
    if(this.dockingGuard&&!this.approachOrigin){
      const {yaw,pitch,zoom,panX,panY}=this
      this.approachOrigin={yaw:angle(yaw),pitch,zoom,panX,panY,settled:0}
    }
    // Remove only the offset that predated the approach. It mustn't
    // swing the camera back into the roof during the later pullback.
    // Scale it down rather than subtract it, so that it never passes zero
    // when the leash (leash.ts) has already taken some of it back. Never
    // while the player holds the camera.
    const entry=this.approachOrigin
    if(entry&&entry.settled<this.dockingGuard){
      const keep=this.holding?1:(1-this.dockingGuard)/(1-entry.settled)
      this.yaw=angle(this.yaw)*keep;this.pitch*=keep;this.zoom=Math.pow(this.zoom,keep)
      this.panX*=keep;this.panY*=keep
      entry.settled=this.dockingGuard
    }
    this.look(f,at,eye,lens)
    if(!this.mode&&p==='outward')moonEclipse(f,s,this.aspect,at,{yaw:this.yaw,pitch:this.pitch,zoom:this.zoom,panX:0,panY:0})
    f.shadowAt.copy(at);f.shadowWidth=span
    if(!lmOnly||visibleCM){
      this.csm(f,cm,true,Math.max(0,s.time-GET.csm))
      if(!cmOnly)coupler(f,cm,rv?0:compression)
      else f.draw('forwardHatch',cm)
    }
    if(!cmOnly||releasing&&s.time<=GET.finalSep){
      const deploy=p==='undock'?(s.gear?s.age:0):between(p,'doi','rendezvous')?2:0
      eagle(f,lm,lower,deploy,Infinity,false,false,releasing)
      if(releasing)f.draw('releaseRing',discardedRing(lm))
    }
    if(third)booster(f,lm,p==='transpose'?s.age:999,pull)
    if(third)separationDebris(f,child(lm,0,-g.landerDatum-pull,0),s.time-GET.csm)
    orbitalJets(f,s,cm,lm,this.playback)
    if(p==='tei'&&s.leg===2||p==='inward'&&s.path?.pulse)serviceJets(f,cm)
    else if(!rv&&s.telemetry.thrust>0){
      if(p==='doi')jet(f,V(0,.383,0).applyMatrix4(lm),V(0,-1,0).transformDirection(lm),.764,8,4,clamp(s.telemetry.thrust/DPS.thrust),1,1)
      else jet(f,V(0,-7.59,0).applyMatrix4(cm),V(0,-1,0).transformDirection(cm),1.24,18,4,clamp(s.telemetry.thrust/91190),1,1)
    }
  }
  reentry(f:Frame,s:State,windows=false){
    this.earth(f,s)
    const h=f.altitude
    const b=s.sea,a=s.heat
    const splash=between(s.phase,'splash','complete')
    const t=splash?b.elapsed:0
    const {cm,seconds,x,z,y,v,lift,separation,approachPose}=returnPose(s,h)
    if(h<41600){f.air=1-smooth(8300,41600,h);f.mode=4}
    f.exposure=1-.327*a.plasma+.09*smooth(2700,0,h)
    const temperature=a.layers[0]
    if(temperature>800){
      // Use the exposed column for camera adaptation. Full profiles supply
      // local emission in thermalSkin. The RGB fallback covers old saves.
      const [red,green,blue]=shieldLight(temperature,a.virgin[0])
      if(!a.profile)f.source.set(red,green,blue)
      f.exposure/=Math.sqrt(1+.45*green)
    }
    f.heat=Math.max(smooth(1050,2430,temperature),.42*a.plasma)
    if(h<41600)f.params.set([seconds,x,z,b.marker<0?-1:b.clock-b.marker],120)
    if(h<18500){
      f.water={cm,seconds,x,z,contact:splash?t:-1,trace:b.cuts}
      if(splash&&b.cuts?.length)f.params[127]=4
    }
    if(!windows){
      const shot=returnShot(s,this.mode,this.aspect,h,cm,y)
      this.look(f,shot.at,shot.eye,shot.fov)
    }
    f.shadowWidth=12+6*smooth(0,6,s.age)
    f.shadowAt.set(0,.615,0)
    if(s.phase==='service'){
      if(!windows)this.csm(f,cm)
      f.draw('forwardHatch',cm)
      return cm
    }
    serviceRemnant(f,s,separation)
    this.recovery.draw(f,s,cm,t,windows)
    commandJets(f,s,cm,this.playback,approachPose)
    plasmaLayer(f,s,cm,v,lift)
    return cm
  }
}
